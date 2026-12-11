# Plan maestro del back — ¡YAKéDO!

Dueño: Diego (todo el back). Base: **la T-010 de Eddy en main** (aprobada y desplegada). Lo de la rama `t-020-reservas` se porta encima por fases.
Regla del 11 dic: **nada de APIs externas** (IA, voz, WhatsApp, Neon, Cloudflare) hasta que el back completo funcione en local.

## 1. Procesos de punta a punta
| # | Proceso | Qué pasa | Spec | Estado en `t-100-back` |
|---|---|---|---|---|
| P0 | Base común | Tablas generales, sesión del dueño, errores, rastreo, aislamiento por negocio | T-010 | main + base local (fase 1) |
| P1 | Alta platicada | El dueño cuenta su negocio y sube archivos → Lector extrae → pregunta solo lo que falta → confirma → negocio publicado | T-021 | fase 2 |
| P2 | Reservar | Cliente ve horas libres → aparta → recibe liga para cancelar | T-020 | **portado (fase 1)** |
| P3 | Cancelar y llenar | Cancela → hueco → candidatos → el dueño decide → el candidato acepta → cita nueva | T-020 + T-040 | cancelar portado; llenar en fase 2 |
| P4 | Panel del dueño | Vistas, pregunta → vista, atendida/no vino | T-030-api | fase 2 (solo datos) |
| P5 | Operación interna | api-clientes avisa firmado → api-interna guarda eventos | T-060 | fase 2 |
| P6 | Demo completa | Un test recorre P1 → P5 con "El Güero" | T-090 | después |

## 2. Cómo quedó la base unificada (fase 1)

### Base de datos: un solo camino, Neon o PGlite
- `porNegocio(c, (sql) => [...])` de main es la ÚNICA forma de leer/escribir datos de un negocio. Es un **lote** de consultas en una transacción **no interactiva** (driver HTTP de Neon): no se puede leer, decidir en TS y luego escribir en la misma transacción. Lo que necesite eso va en una función SQL (ej. `reservar_dueno`, `cancelar_dueno`).
- `sinSesion(c, (sql) => [...])` (nuevo): lote sin `app.negocio_id`, solo para llamar funciones públicas `SECURITY DEFINER`. Errores salen con su `code` de Postgres (p. ej. `RS409`).
- `publico(c, slug)` (main) sigue igual.
- **Fuente de la base:** `c.var.sql ?? env.DATABASE_URL` (`base/db.ts → fuenteDe`). En el Worker nadie pone `c.var.sql`: Neon como siempre.
- **Local y pruebas:** `crearBaseLocal()` (`base/simulados/bd-pglite.ts`) arranca PGlite en memoria con `btree_gist`, corre `db/roles.sql` (rol `app_clientes`) y aplica migraciones + semillas con `db/migrar.mjs` (el mismo núcleo que usa `db/aplicar.mjs` contra Neon). Devuelve `sql` con la forma del driver de Neon (`sql\`…\``, `sql.query`, `sql.transaction`). Cada consulta corre con `SET LOCAL ROLE app_clientes` → el RLS aplica de verdad. Las migraciones corren como superusuario de PGlite, que se salta el RLS igual que `neondb_owner` (BYPASSRLS) en Neon.
- `b.pg` es acceso crudo como dueño (preparar datos en pruebas). `reaplicar(pg, { forzarSemillas })` vuelve a correr migraciones/semillas.
- int8 y numeric llegan como texto (igual que Neon). Usa `::int` en conteos.

### Puertos (todo lo externo)
| Puerto | Para qué | Producción hoy (por defecto) | Simulado (`base/simulados/`) |
|---|---|---|---|
| `sql` | Base | Neon por `DATABASE_URL` | PGlite (`crearBaseLocal`) |
| `reloj` | "Ahora" | reloj del sistema | `RelojFijo` |
| `ia` | Redactar / extraer (lector) | **sin conectar** → 503 `IA_NO_DISPONIBLE` | `IASimulada` (programable) |
| `archivos` | Lo que sube el dueño | **sin conectar** → 500 | `ArchivosEnMemoria` |
| `mensajes` | Avisar al cliente | **sin conectar** → 500 | `BandejaMensajes` |
| `avisoInterno` | api-clientes → api-interna | log sin datos, no falla | `AvisoInternoEnMemoria` |
| segundo plano | `enSegundoPlano(c, nombre, tarea)` → `waitUntil` | ExecutionContext del Worker | `SegundoPlanoSimulado` (`await ec.esperar()`) |
- Los cajones piden puertos con `puertosDe(c)` (nunca importan un proveedor). Se inyectan con `crearApp(puertos)`; `crearApp()` sin nada = comportamiento de main.
- La IA siempre se llama dentro de `llamarIA` de main (tiempo límite, 2 reintentos, `Interruptor`).
- Armado típico de prueba:
  ```ts
  const b = await crearBaseLocal();                       // 0001 + 0201 + semillas (incluye 9001 Lupita)
  const p = crearPuertosSimulados({ sql: b.sql, reloj: new RelojFijo(new Date()) });
  const app = crearApp(p);
  app.request(ruta, init, entorno({ DEMO: '1', ORIGENES: 'http://localhost:5173' }), new SegundoPlanoSimulado());
  ```
- Ojo con el **candado CSRF de main**: todo POST/PUT/PATCH/DELETE necesita `Origin` de la lista y `Content-Type: application/json` (también las rutas de prueba y la cancelación con liga).

### Convenciones de main que manda (no las de la rama vieja)
| Tema | Main (manda) | Rama `t-020-reservas` (vieja) |
|---|---|---|
| Errores | `FalloApi('CONFLICTO' …)`, códigos en MAYÚSCULAS del catálogo de `shared/errores.ts` | `ErrorApi('hora_ocupada')` minúsculas |
| Validar | `validar`, `validarCuerpo`, `validarSalida` | `.parse()` directo |
| Contrato | `XEsquema` + `type X` | `X` (zod) |
| Público | `NegocioPublicoEsquema`: `{negocio{…}, personas, lugares, servicios, persona_servicio, horarios}` | `{…, equipo[{servicios[]}]}` |
| Vocabulario | plano (`persona`, `personas`, …) | anidado |
| Sesión | `abrirSesion` / `requiereSesion` / `c.get('negocioId')` | `crearSesion` |
| Teléfono | texto libre en `cliente`; se compara por **últimos 10 dígitos** | 10 dígitos exactos |
| Dueño | `negocio.dueno_nombre` (no hay tabla `dueno`) | tabla `dueno` |
| Semilla | ids `10000000-…`, slug `el-guero-barberia`; Beto, Toño, Memo; lun–sáb 10–20; Toño no hace Barba; 2º negocio Uñas Lupita (9001) | `10010000-…`, `el-guero`, Chuy |
Mapeo de SQL completo para 03xx–05xx: `deskathon-wt/p-sql/db/clientes/MAPEO.md` (rama `t-102-sql`).

### Migraciones
- `db/clientes/migraciones/NNNN_*.sql`, aplicadas en orden y registradas en `_migraciones` (checksum: una aplicada no se edita, se hace otra).
- `0201_reservas` solo agrega: `negocio.publicado_en DEFAULT now()` (NULL = en alta: no acepta reservas), únicos de teléfono (`cliente_negocio_id_telefono_uk` crudo y uno por últimos 10 dígitos), tabla `cita` (exclusión `btree_gist`, RLS `solo_su_negocio`, sin DELETE), funciones `ocupado_publico`, `negocio_publicado`, `reservar_publico`, `reservar_dueno`, `cancelar_publico`, `cancelar_dueno` y `_reservar` (interna, sin permiso para la app). Las que fijan `app.negocio_id` lo regresan a como estaba.
- Contrato que 0401 usa de 0201: `reservar_publico(text, uuid, uuid, timestamptz, text, text)` → `cita_id`, `precio_centavos`, …; errores `RS409/RS003/RS004`; `cita.origen` acepta `'llenahuecos'`. Verificado: 0301/0401/0501 de `t-102-sql` aplican encima sin cambios.

## 3. Reservas (fase 1, hecha)
| Ruta | Acceso | Cómo |
|---|---|---|
| `GET /negocios/:slug/disponibilidad` | público | lote: `negocio_publico` + `negocio_publicado` + `ocupado_publico` → `horasLibres` (TS puro) |
| `POST /negocios/:slug/citas` | público | lote: `reservar_publico` + `negocio_publico` (nombres) |
| `POST /citas/cancelar/:token` | público (liga) | `cancelar_publico` → aviso en segundo plano |
| `GET /citas` | dueño | `porNegocio` select con joins |
| `POST /citas` | dueño | lote: `reservar_dueno` + personas + servicio (origen `panel`) |
| `POST /citas/:id/cancelar` | dueño | `cancelar_dueno` (SECURITY INVOKER, RLS) → aviso en segundo plano |
Errores: `RS409` → 409 `CONFLICTO` "Esa hora ya se ocupó"; `RS001-005` → 400 `DATOS_INVALIDOS`; `RS404` → 404.
Al cancelar: `reservas/eventos.ts → alCancelar` (log + `avisoInterno`). **Fase 2 engancha aquí el Llenahuecos.**

## 4. Fase 2 (qué portar y cómo)
| Paso | Qué | Notas para portar |
|---|---|---|
| 2a | T-021 Alta + Lector | `0301` de `t-102-sql` (reemplaza `negocio_publico` para ocultar no publicados y agrega `negocio_id_por_slug`, `crear_negocio_alta`). Lector con `puertosDe(c).ia` dentro de `llamarIA`; archivos con `puertosDe(c).archivos`. Subir archivos: `contraCsrf({ tipos: ['multipart/form-data'] })`. Rutas en `RUTAS` (están `PENDIENTE`). |
| 2b | T-040 Llenahuecos | `0401` + semilla `0401`. Enganchar en `reservas/eventos.ts` (en un `finally`, para que corra aunque falle el aviso). Sin IA (adr/0006): textos con plantillas. |
| 2c | T-030 panel (solo datos) | `0501`. Vistas de `shared/vistas.ts` son de Eddy: llenar formas de datos con su sí. |
| 2d | T-060 api-interna | `EmisorAviso` (rama vieja `base/aviso.ts`) implementa `AvisoInterno`; se inyecta en `crearApp`/en el Worker con transporte `fetch` firmado. `firma.ts`/`avisos.ts` van a `apps/shared` (solo agregar). |
Reglas para cada paso: transacciones como **lotes** (sin leer-decidir-escribir en TS; eso va en SQL); toda prueba nueva con `crearBaseLocal` (sin `.dev.vars`, sin red); los tests de Neon de main se quedan saltándose sin `.dev.vars`.

## 5. Decisiones de fase 1 (Claude, por defecto; Diego puede cambiarlas)
| Duda | Decisión |
|---|---|
| Transacción interactiva (WebSocket de Neon) vs. lotes | Lotes: es lo que main tiene desplegado y probado. La lógica de varios pasos vive en funciones SQL |
| Código de "hora ocupada" | `CONFLICTO` del catálogo (no se agregó `HORA_OCUPADA`); el mensaje lo distingue |
| `/citas/:id/cancelar` estaba como público en `RUTAS` | Pasa a **dueño** (cancelar por id sin sesión no es seguro); la liga pública es `/citas/cancelar/:token`. **Falta el sí de Eddy (contrato)** |
| El dueño de un negocio sin publicar aparta a mano | Se permite (`reservar_dueno` no exige publicado) |
| Clientes nuevos por la liga | Se guardan con 10 dígitos; los de la semilla conservan su formato |
| `cita` sin DELETE para la app | Las citas se cancelan, no se borran |

## 6. Fuera del back por ahora
Voz (ElevenLabs), WhatsApp real, despliegue, cobros, Neon. Se conectan al final cambiando el puerto por defecto por el real.
