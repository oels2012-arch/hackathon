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

## 0801 · Plan (Stripe, modelo de T-032), conexiones e historial (T-033)

Base: `specs/T-032/migracion-propuesta.sql` con los mismos nombres y firmas que usa `src/plan/almacen.ts`, endurecida.
**Antes de migrar una rama hay que crear el rol `app_stripe`** (`node roles.mjs --solo app_stripe`; hoy solo existe en dev).
La migración se detiene con un mensaje claro si falta.

| Tabla / función | Quién puede | Notas |
|---|---|---|
| `plan_negocio` | `app_clientes`: solo `SELECT` de su negocio (RLS) | `plan` ∈ gratis/pro/negocio (desde 0803; antes pro_recepcionista), ids de Stripe, créditos del mes. Nadie de la app lo escribe directo. |
| `stripe_procesado` | nadie (solo el dueño) | Claves `evento:`, `sesion:`, `paquete:`, `baja:` ya usadas (idempotencia y orden). |
| `stripe_activar_plan(evento, sesion, negocio, plan, cliente, suscripcion)` | **solo `app_stripe`** | `activado` / `repetido` (misma sesión de pago) / `cancelada` (esa suscripción ya se dio de baja: un aviso tardío no la revive). Datos raros `PL422`, negocio inexistente `PL404`. |
| `stripe_bajar_plan(evento, suscripcion)` | **solo `app_stripe`** | Solo la suscripción VIGENTE del negocio; una vieja = `sin_cambio`. Anota `baja:`. |
| `stripe_reiniciar_mes(evento, suscripcion)` | **solo `app_stripe`** | Mes nuevo de la suscripción vigente: créditos y mensajes a cero. |
| `plan_gastar_creditos(negocio, n)` | `app_clientes` | El uuid debe ser el de `app.negocio_id`; si no, o sin sesión, `PL403`. Tope por plan (0803): Pro 180 / Negocio 350 + extra; prueba 180 sin extra. |
| `plan_agregar_paquete(negocio, clave, creditos)` | `app_clientes` | Igual amarrada a la sesión (`PL403`); sin plan de paga `PL403`; 1–100 créditos; idempotente por clave. |
| `conexion` | `app_clientes`: `SELECT`, `INSERT`, `UPDATE (estado, cuenta_id, desde, actualizado)` | Sin `DELETE` (el código de `src/conexiones/` no borra). Política `solo_su_negocio` (en la propuesta se llamaba `conexion_del_negocio`). Sin tokens. |
| `historial` | `app_clientes`: `SELECT`, `INSERT (negocio_id, quien, canal, entidad, entidad_id, accion, antes, despues)` | `negocio_id` por defecto = sesión; `creado` lo pone la base. Sin `UPDATE` ni `DELETE`. `antes`/`despues` ≤ 8 KB. |
| `historial_deshacer(id, quien?, canal?)` | `app_clientes` | Solo lo del negocio de la sesión (`HI404`), una vez (`HI409`). Anota una fila `accion = 'deshacer'` y devuelve `entidad, entidad_id, accion, antes, deshecho_por_id`. |

**OJO con `historial_deshacer`:** devuelve el `antes` tal cual se anotó (JSON libre). La ruta que restaure la entidad
**debe validar con una lista permitida** (qué `entidad` y qué campos se pueden restaurar, con su esquema zod) y escribir
con `porNegocio`; nunca aplicar el JSON a ciegas.

**Webhook de Stripe (`src/plan/`):** usa la cadena `DATABASE_URL_STRIPE` (rol `app_stripe`, guardada en
`~/.deskathon-secretos/clientes-stripe-dev.env`). Sin ella responde 500 y Stripe reintenta. El plan sale del cobro
(moneda + total de una lista cerrada), el negocio de `client_reference_id`; `PL422` → 200 con registro, lo demás → error.

## 0803 · Planes finales (T-037) y voz gratis

Fuente: `PRODUCT.md` "Cómo gana dinero". Los topes viven en la base y se reflejan en `src/plan/precios.ts` y `src/voz/`.

| Tabla / función | Quién puede | Notas |
|---|---|---|
| `plan_negocio.plan` | — | gratis / pro / negocio. Las filas `pro_recepcionista` (o `recepcionista`) pasan a `negocio`. |
| `plan_negocio.estado` · `prueba_hasta` · `prueba_usada_en` | `app_clientes`: solo `SELECT` | `activa` o `prueba` (solo Pro). `prueba_usada_en` no se borra al cancelar: **una prueba por negocio**. |
| `stripe_activar_prueba(evento, sesion, negocio, cliente, suscripcion, hasta)` | **solo `app_stripe`** | La API la llama tras leer la suscripción **desde Stripe** (`trialing`, precio de Pro, ≤ 14 días). `activado` / `repetido` / `cancelada` / `prueba_usada` / `ya_paga`. Candado de fila del negocio. |
| `stripe_activar_plan` / `stripe_bajar_plan` / `stripe_reiniciar_mes` | **solo `app_stripe`** | Mismas firmas. Activar: pro/negocio → `activa`. Bajar (también en la prueba) → Gratis. Reiniciar (ciclo pagado) → `activa`. |
| `plan_gastar_creditos` / `plan_agregar_paquete` | `app_clientes` | Tope Pro 180, Negocio 350 (+ extra). Prueba: `LEAST(400, 180)` sin extra; paquete en la prueba → `PL403`. |
| `voz_consumo (negocio_id, dia, segundos)` | `app_clientes`: `SELECT` de su negocio (RLS) | Segundos de Whisper por día de México. Nadie de la app escribe. |
| `voz_consumo_global (dia, segundos)` | nadie (solo el dueño) | Total del día entre todos. |
| `voz_reservar(negocio, segundos)` | `app_clientes` | Amarrada a la sesión (`PL403`), 1–120 s (`PL422`). Gratis 180 s/día por negocio; de paga sin tope por negocio; global 12,840 s/día. Candado: fila global y luego la del negocio (`FOR UPDATE`), sin carrera. Devuelve `permitido, motivo (ok/tope_negocio/tope_global), segundos_hoy, tope_hoy`. |

## 0805 · Límite de personas (y sucursales) por plan (T-039)

Fuente: `adr/0008`. Gratis 3 personas / 1 sucursal · Pro 3 / 1 · Negocio 10 / 3. Prueba vigente = el plan guardado en `plan_negocio.plan`; vencida = Gratis (igual que 0804).

| Tabla / función | Quién puede | Notas |
|---|---|---|
| `plan_limites(negocio)` | nadie de la app (solo el trigger) | Devuelve `plan, personas, sucursales` del plan que cuenta. Única fuente de los topes en la base. |
| trigger `persona_limite_plan` en `persona` | corre para todos (también dentro de `publicar_alta`) | Antes de `INSERT` y de `UPDATE OF activo, negocio_id`. Solo cuentan las activas. Pasarse → `AL402` con mensaje para la pantalla ("Tu plan Gratis permite hasta 3 personas…"). La API lo da como `403 PROHIBIDO` con `campos: [{campo: 'plan', mensaje: 'limite_personas'}]`. Bajar de plan no borra a nadie. Candado: fila del negocio `FOR NO KEY UPDATE`. |
| Sucursales | — | **No existen en la base** (un negocio = una sucursal; `lugar` es silla/cabina). El tope queda en `plan_limites()` para cuando haya tabla. |

`publicar_alta`, `alta_candado_paso` y los permisos de 0601/0602 **no cambian**: si el trigger corta, toda la publicación se deshace.

## 0806 · Lector ↔ bitácora de IA (T-012 R11)

| Tabla / función | Quién puede | Notas |
|---|---|---|
| `ia_ejecucion.archivo_id` | `app_clientes`: lo escribe al anotar (INSERT); `UPDATE` sigue siendo solo de `aceptado` | uuid del archivo leído, sin llave foránea (la bitácora se escribe en segundo plano y puede llegar antes que la fila de `archivo`). CHECK: solo `producto = 'lector'`. |

`/alta/propuestas` marca `aceptado` en las filas `ok` del Lector de cada archivo: confirmar tal cual = sí; corregir o descartar algo = no (un no ya no vuelve a sí).
**Orden de despliegue:** aplicar 0806 ANTES de publicar la API (el INSERT de la bitácora ya manda `archivo_id`).
