# MAPEO · 0001 de la rama `reservas` → 0001 de `main`

Para quien porte el código TS de Reservas, Alta, Llenahuecos y Panel. **La 0001 de main no se cambió**: solo se le agregan cosas compatibles (`ADD COLUMN IF NOT EXISTS`, constraint nuevo si no existe, funciones nuevas o reemplazadas con la misma firma).

## Diferencias y cómo se resolvieron

| Tema | `reservas` (fuente) | `main` | Resolución |
|---|---|---|---|
| Dueño de tablas | `dueno_db` **sin** BYPASSRLS | `neondb_owner` **con** BYPASSRLS | Se respeta main. Las pruebas usan un dueño no superusuario **con** BYPASSRLS. Sin BYPASSRLS ya falla la semilla 0001 de main. Las funciones nuevas igual fijan, guardan y restauran `app.negocio_id`. |
| RLS de `negocio` | activado, **no** forzado; política `negocio_propio` | activado **y forzado**; política `solo_su_negocio` | Sin cambio. Las funciones `SECURITY DEFINER` encuentran el slug gracias al BYPASSRLS del dueño. |
| Nombre de las políticas | `<tabla>_por_negocio` | `solo_su_negocio` | Las tablas nuevas usan `solo_su_negocio`. |
| Permisos de app en `negocio` | solo `SELECT` + `UPDATE` de columnas (sin `slug`) | `SELECT, INSERT, UPDATE, DELETE` | **Resuelto en `0601_candado_negocio.sql` (T-014).** La app queda con `SELECT` + `UPDATE` solo de `nombre, giro, dueno_nombre, zona_horaria, vocabulario`: sin `INSERT`, sin `DELETE`, sin tocar `slug` ni `publicado_en`. Crear negocio: solo `crear_negocio_alta` (SECURITY DEFINER, nace sin publicar). Publicar: solo `publicar_alta`, que pasa a SECURITY DEFINER con la misma firma y busca el alta amarrada a `app.negocio_id` (el dueño se salta el RLS). Pruebas `T014` en `db/pruebas.mjs`. |
| Permisos de app en `alta` | — (tabla nueva de 0301) | 0301 daba `SELECT, INSERT, UPDATE` en toda la tabla | **Resuelto en `0602_candado_alta.sql` (T-015).** La app queda con `SELECT` + `UPDATE` solo de `paso, clientes_saltado, canal_ultimo` (lo que el TS escribe directo): sin `INSERT` ni `UPDATE` de `version`, `publicado_en` ni `negocio_id`. `paso` lo vigila el trigger `alta_candado_paso` (misma máquina de estados que `alta/pasos.ts`: avanzar uno, saltar clientes → revisión, volver atrás; nunca entrar ni salir de `publicado`). `alta_tomar_version` y `alta_registrar_archivo` pasan a SECURITY DEFINER amarradas a `app.negocio_id`. `publicar_alta` responde `AL423` si el negocio ya tiene `publicado_en`, si el alta ya lo tiene, o si está en pausa; el doble clic sigue dando `nuevo = false` sin escribir. Pruebas `T015`. |
| Tabla `dueno` | existe (nombre, teléfono, email) | no existe; está `negocio.dueno_nombre` | No se crea. El TS lee `negocio.dueno_nombre`; el login del dueño llega con T-021. |
| `negocio_publico` | `{slug, nombre, giro, zona_horaria, vocabulario, servicios, equipo[{id, nombre, servicios[]}], horarios}` | `{negocio{id, slug, nombre, giro, zona_horaria, vocabulario}, personas, lugares, servicios, persona_servicio, horarios}` | Se queda **la forma de main** (`NegocioPublicoEsquema`). 0301 solo agrega `AND publicado_en IS NOT NULL`. El TS que leía `equipo[].servicios` ahora cruza `persona_servicio`. |
| `negocio_id_por_slug` | en 0001 | no existe | 0301 la crea: solo devuelve negocios publicados. |
| `negocio.giro` | `DEFAULT ''` | `NOT NULL` sin default, texto libre ("barbería") | `crear_negocio_alta` manda `''` si llega NULL. Ojo: `GIROS` de `herramientas.ts` son claves (`barberia`) y la semilla guarda "barbería". El TS decide si guarda la clave o la etiqueta. |
| `vocabulario` | anidado `{cliente:{singular, plural}, equipo:{…}, lugar:{…}, servicio:{…}}` y default con las 4 llaves | plano `{cliente, clientes, persona, personas, lugar, lugares, servicio, servicios}` y default `{}` | Se usa la forma **plana** de main. `crear_negocio_alta` guarda tal cual lo que llega (`{}` si es NULL) y valida que sea un objeto. El TS valida con `VocabularioEsquema`. "equipo" pasa a ser "persona/personas". |
| `lugar` | sin `activo` ni nombre único | `activo` y `UNIQUE (negocio_id, nombre)` | Sin impacto en SQL. `alta_dato.tipo` y `alta.paso` aceptan ahora `lugar` y `lugares` (`guardar_dato` tiene el campo `lugar`). |
| `servicio` | duración 5–600 min, `moneda text` | duración 1–1440 min, `moneda char(3)` | Sin impacto. Ojo: `char(3)` viaja como texto de 3 letras. |
| `cliente.telefono` | 10 dígitos (CHECK) y `UNIQUE (negocio_id, telefono)` | texto libre ("+52 55 5501 0001"), sin único | Se agrega `cliente_negocio_id_telefono_uk` si no existe (en 0201 y también en 0401). Para encontrar a un cliente se comparan **los últimos 10 dígitos**; si no existe, se crea ya normalizado. `responder_oferta` manda a `reservar_publico` el teléfono reducido a 10 dígitos. |
| `UNIQUE (negocio_id, id)` | con nombre `<tabla>_negocio_id_id_uk` | sin nombre (`…_negocio_id_id_key`) | 0201 ya no los vuelve a crear (antes los duplicaba, porque buscaba por nombre). |
| Índice por `negocio_id` | lo cubría el UNIQUE compuesto | regla 1: índice B-Tree explícito | Las tablas nuevas lo llevan (`<tabla>_negocio_idx`). |
| Horario de la semilla | abre todos los días; personas Toño, Memo y Chuy | lunes a sábado, 10 a 20 h; personas Beto, Toño y Memo; **Toño no hace Barba** | Semillas reescritas con los ids fijos de main. En domingo no hay reservas (RS003). |
| Ids y slug de la semilla | `10010000-…`, slug `el-guero`, "Corte y barba" | `10000000-…-0001`, slug `el-guero-barberia`, "Corte + barba"; personas `20000000-…`, sillas `30000000-…`, servicios `40000000-…`, clientes `60000000-…` | Las semillas 0201 y 0401 usan los ids de main y no crean clientes. El segundo negocio de las pruebas es Uñas Lupita (`10000000-…-0002`, semilla 9001). |
| Semilla del dueño | `set_config` antes de escribir (RLS forzado) | escribe directo (BYPASSRLS) | Las semillas nuevas dejan el `set_config` (no estorba). |

## Cambios hechos a 0201 (no van en esta rama: compárense con los de `t-100-back`)

La copia de prueba vive solo en el scratchpad. Cambios contra la 0201 de `reservas`:

1. Se quitó el bloque que agregaba `UNIQUE (negocio_id, id)` en `persona`, `servicio` y `cliente`: main ya los trae con otro nombre y se duplicaban.
2. Solo se agrega `cliente_negocio_id_telefono_uk` (si no existe).
3. La política de `cita` se llama `solo_su_negocio` (antes `cita_por_negocio`). Las políticas por token no cambian.
4. `reservar_publico` busca primero al cliente por los últimos 10 dígitos del teléfono. Si no lo encuentra, hace el `INSERT … ON CONFLICT` de siempre.
5. Encabezado actualizado. Igual que antes: `publicado_en` con `DEFAULT now()`, filtros por negocio publicado, exclusión `btree_gist` y guardar y restaurar `app.negocio_id`.
6. Semilla 0201: ids de main, sin clientes nuevos. Juan Carlos (`…0002`) tiene el corte de las 4 pm con Toño (token `demo-carlos-corte-4pm`); con Toño y Memo, hoy y mañana.

**Contrato que 0401 espera de 0201:** `reservar_publico(text, uuid, uuid, timestamptz, text, text)` devuelve `cita_id` y `precio_centavos` y lanza `RS409`, `RS003` y `RS004`. Además, la tabla `cita` debe tener `estado`, `origen` (acepta `'llenahuecos'`) e `id`.

## Llenahuecos sin IA (adr/0006)

`oferta.razon`, `texto_dueno` y `texto_cliente` se quedan (con `DEFAULT ''`). Los llena la API con plantillas y ninguna función SQL depende de IA.

## 0801 · Plan (Stripe), conexiones e historial (T-033)

| Tabla / función | La app (`app_clientes`) puede | Notas |
|---|---|---|
| `negocio_plan` | solo `SELECT` de su negocio (RLS) | `plan` ∈ gratis/pro/recepcionista, `estado` ∈ activa/pendiente/cancelada/vencida. Nunca escribe directo: un bug en una ruta no regala Pro. |
| `plan_guardar_cliente_stripe(cliente_id)` | `EXECUTE` | Para el negocio de la sesión; solo si aún no tiene cliente. Devuelve el que quedó (nunca pisa). Sin sesión `PL401`, formato malo `PL422`. Un `cus_…` no puede estar en dos negocios. |
| `plan_desde_stripe(cliente, suscripcion, plan, estado, vigente_hasta, evento_id, evento_creado?)` | `EXECUTE` (solo la llama el webhook firmado) | Busca por `stripe_cliente_id`. Devuelve `aplicado` / `repetido` / `viejo` / `otra_suscripcion` / `sin_negocio`. `plan` NULL = no lo cambia; `cancelada` → gratis. |
| `plan_efectivo()` | `EXECUTE` | El plan que cuenta para el paywall: el de la fila si está `activa` y no vencida; si no, `gratis`. |
| `stripe_evento` | nada | Ids `evt_…` ya procesados. |
| `conexion` | `SELECT`, `INSERT`, `UPDATE (estado, cuenta_id, desde, actualizado)` | Sin `DELETE` (el código de `src/conexiones/` no borra). Política `solo_su_negocio` (en la propuesta se llamaba `conexion_del_negocio`). Sin tokens. |
| `historial` | `SELECT`, `INSERT (negocio_id, quien, canal, entidad, entidad_id, accion, antes, despues)` | `negocio_id` por defecto = sesión; `creado` lo pone la base. Sin `UPDATE` ni `DELETE`. `antes`/`despues` ≤ 8 KB. |
| `historial_deshacer(id, quien?, canal?)` | `EXECUTE` | Solo lo del negocio de la sesión (`HI404`), una vez (`HI409`). Anota una fila `accion = 'deshacer'` y devuelve `entidad, entidad_id, accion, antes, deshecho_por_id`: la API restaura la entidad con ese `antes`. |
