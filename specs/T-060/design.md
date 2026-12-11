# Diseño técnico — T-060 Operación interna

- Backend: **api-interna** (`apps/api-interna`, Hono) + `db/interno/migraciones/`. Del lado clientes solo se toca el **emisor** de avisos (`apps/api-clientes/src/base/aviso.ts`), pequeño y sin acceso a interno.
- Pantalla: `apps/interno` la pinta Eddy con las formas de `apps/shared/src/vistas-internas.ts`. No entra aquí.
- Se apoya en T-010 (puertos, rastreo, errores, sesión) y en los avisos que disparan T-020, T-021 y T-040.
- Modo local: puerto `AvisoInterno` simulado = llamada directa en proceso, **pero pasando por la misma firma y validación** (se firma y se verifica de verdad; solo cambia el transporte). Así los tests prueban el camino real.

## Archivos
```
apps/shared/src/avisos.ts          zod: AvisoEvento (4 tipos, .strict()), cabeceras, constantes (VENTANA_MS = 5 min)
apps/shared/src/vistas-internas.ts forma de las métricas
apps/shared/src/firma.ts           firmar(secreto, marca, cuerpo) y verificar(...) con Web Crypto (sirve en Workers y Node); igualdad en tiempo constante
apps/api-clientes/src/base/aviso.ts  puerto AvisoInterno + emisor (firma, reintento 3x con backoff, cola de pendientes en BD de clientes)
apps/api-interna/
  wrangler.jsonc                   name deskathon-api-interna, account_id 528eeef1…2617cfbf6 (Deskathon Interno)
  .dev.vars.example                DATABASE_URL_INTERNA, AVISO_SECRETO, SESSION_SECRET_INTERNO, DEMO
  src/index.ts                     arma Hono; recibe puertos por contexto (BaseDatos, Reloj)
  src/base/                        rastreo, errores, db, sesion (rol 'interno'), reutiliza el formato de T-010
  src/avisos/ruta.ts               POST /avisos
  src/avisos/guardar.ts            transacción: INSERT evento ON CONFLICT DO NOTHING; si fue nuevo, aplica efecto
  src/metricas/consultas.ts        SQL agregadas
  src/metricas/rutas.ts            GET /metricas/...
  test/                            firma · repetidos · privacidad · aislamiento · metricas · sesion
db/interno/migraciones/0601_eventos.sql
db/interno/semilla/0601_ejemplo.sql   idempotente, ids fijos
```
Nota de carriles: `db/aplicar.mjs` ya existe (T-010); solo se le enseña a leer `db/interno/`.

## Datos — `db/interno/migraciones/0601_eventos.sql` (base interna, sin RLS por negocio: aquí no hay dueños de negocio, solo equipo interno)
| Tabla | Campos clave |
|---|---|
| negocio_registrado | negocio_id (pk, el mismo uuid de clientes), slug único, nombre, giro, plan (`gratis` por defecto), registrado_en, pendiente_datos bool |
| evento | evento_id uuid pk (la idempotencia), tipo (check de 4 valores), negocio_id, ocurrio_en, recibido_en, cita_id, hueco_id, servicio_id, monto_centavos int, moneda, rastreo |
| metrica_dia | dia date, negocio_id, citas_creadas, citas_canceladas, huecos_llenados, dinero_recuperado_centavos — pk (dia, negocio_id) |
Índices B-Tree: `evento (negocio_id, ocurrio_en)`, `evento (tipo, ocurrio_en)`.
`metrica_dia` se actualiza en la misma transacción que el evento nuevo (UPSERT con suma). Es una tabla de resumen: las métricas leen de ella y de `negocio_registrado`, no recorren `evento`. Si se corrompe, se reconstruye desde `evento` (script `reconstruir`, solo local).
El `dia` viene ya calculado por api-clientes con la zona horaria del negocio y viaja en el cuerpo del aviso, para no mezclar husos en interno.
Sin columnas de nombre, teléfono, correo ni notas de cliente final. Un test revisa el esquema (`information_schema`) y falla si aparece una columna con esos nombres.

## Aviso — forma (contrato)
```
{ evento_id, tipo, ocurrio_en, dia, negocio_id,
  negocio?: { slug, nombre, giro },                 // solo en negocio_registrado
  cita_id?, hueco_id?, servicio_id?,
  monto_centavos?, moneda? }                         // en cita_creada y hueco_llenado
```
`.strict()`: un campo extra (por ejemplo `cliente_nombre`) falla con 422. Los campos obligatorios dependen del tipo (unión discriminada).

## Firma
`firma = HMAC_SHA256(AVISO_SECRETO, marca + "." + cuerpo_crudo)` en hex. Se verifica sobre el **cuerpo crudo** (antes de parsear JSON). Orden de chequeos en `POST /avisos`: 1) cabeceras presentes → 2) marca dentro de ±5 min (con `Reloj`) → 3) firma (tiempo constante) → 4) JSON y zod → 5) `x-evento-id` = `evento_id` → 6) guardar. Todo rechazo antes del paso 6 no toca la BD.
Idempotencia: `INSERT … ON CONFLICT (evento_id) DO NOTHING RETURNING`; si no devuelve fila, responde 200 `{ya_recibido:true}` y **no** suma a `metrica_dia`.
Nota de diseño: dentro de la ventana de 5 min un atacante con una firma capturada solo puede repetir el mismo evento, y eso lo frena la idempotencia. No hace falta memoria de firmas.

## Rutas (se agregan a `apps/shared/src/rutas.ts` con el sí de los dos)
| Método | Ruta | Sesión | Qué hace |
|---|---|---|---|
| GET | `/salud` | no | R-base |
| POST | `/avisos` | firma (no cookie) | R1–R12 |
| POST | `/sesion/demo` | no, solo `DEMO=1` | R22 |
| GET | `/yo` | interno | quién soy |
| GET | `/metricas/resumen?desde&hasta` | interno | totales: negocios, citas, cancelaciones, huecos llenados, dinero recuperado |
| GET | `/metricas/por-dia?desde&hasta` | interno | serie diaria para gráficas |
| GET | `/metricas/por-negocio?desde&hasta` | interno | tabla por negocio |
| GET | `/negocios` | interno | lista de `negocio_registrado` |

## Aislamiento (cómo se prueba)
- **Código:** test que lee los archivos de `apps/api-clientes/src` y falla si encuentra `api-interna`, `db/interno` o `DATABASE_URL_INTERNA`; y viceversa para `api-interna` con la conexión de clientes.
- **Datos (local):** dos PGlite separados; el test escribe un negocio en clientes y confirma que interno no lo ve hasta que llega el aviso, y que interno no tiene tablas de `cliente`, `cita`, `lista_espera`.
- **Privacidad:** test del esquema interno (sin columnas personales) + test de contrato (aviso con teléfono = 422).
- **Producción (después):** `db/roles.sql` de T-010 (R14 de T-010: la llave de clientes no entra a interno).

## Emisor del lado clientes (mínimo)
`AvisoInterno.enviar(evento)`: arma cuerpo, firma con `AVISO_SECRETO`, `fetch` a `INTERNA_URL/avisos` (en local: llama a `app.request` de api-interna). 3 intentos con backoff + jitter (reusa `llamarIA`-style de T-010 sin IA). Si falla, `INSERT` en `aviso_pendiente` (tabla en base de clientes) y un reintento al arrancar y cada vez que se pida `/salud`. Se invoca con `waitUntil`. Sin `INTERNA_URL` configurada (modo local sin interna) el emisor no hace nada y no falla.
Dónde se dispara cada aviso: T-021 (`negocio_registrado` al publicar), T-020 (`cita_creada`, `cita_cancelada`), T-040 (`hueco_llenado` al aceptar la oferta).

## Tokens/componentes del design system
Ninguno (no hay pantalla en esta spec).

## Riesgos
| Riesgo | Mitigación |
|---|---|
| Se cuela un dato personal por descuido | Contrato `.strict()`, test de esquema y test de aviso con campo extra |
| Reloj distinto entre Workers → rechazo falso | Ventana de 5 min; el puerto `Reloj` permite fijarlo en tests; se registra la diferencia al rechazar |
| Aviso perdido si interno cae | Cola `aviso_pendiente` en clientes + reintento; idempotencia lo hace seguro |
| Métrica dobla un evento repetido | Se suma solo si el INSERT fue nuevo, en la misma transacción; test |
| Secreto compartido filtrado | Solo `wrangler secret put` en las dos cuentas; rotación = cambiar en ambos; documentado |
| Se pide a api-interna un dato personal "por comodidad" | Revisión en PR: cualquier campo nuevo del contrato lo aprueban los dos |
| Meter login real y perder tiempo | Solo demo por ahora; login real después del hackathon |
