# Seguridad de la plataforma — ¡YAKéDO!

**Estado:** borrador (11-dic-2026). Falta el sí de Eddy y Diego. No sustituye abogado ni auditoría externa.

**Qué es:** la lista de candados de toda la plataforma. Cada candado (S#) tiene su prueba ofensiva (A#) en `docs/autoataques.md`.

**De dónde sale:** base de conocimientos de ciberseguridad (KB, módulos 01–10), traducida de Next.js/Supabase/Vercel a nuestro stack (Workers + Hono + Neon + R2). El estado se revisó contra el código de `main` del 11-dic (commit `6b46416`).

> **Aviso sobre T-091 (Recepcionista por WhatsApp):** choca con `adr/0006-agentes-minimos.md`, que deja solo **2 agentes con IA** (Asistente del dueño y Lector). La Recepcionista sería el tercero y necesita un ADR nuevo antes de construirse. También choca con `adr/0007` (toda la IA pasa por OpenRouter; T-091 pide `ANTHROPIC_API_KEY` directa). Sus candados se dejan escritos aquí para cuando se decida.

## Cómo leer las tablas

- **Ref:** módulo de la KB o riesgo OWASP. `A0x` = OWASP Top 10:2025 · `API#` = OWASP API 2023 · `LLM#` = OWASP LLM 2025 · `CIS #` = CIS v8.1.
- **Prio (de la KB):** P1 hazlo ya · P2 este trimestre · P3 al escalar.
- **Cuándo:** `hackathon` (antes del sábado 12:00) · `1er cliente` (antes del primer cliente real) · `escalar`.
- **Estado:** ✅ ya está en una spec o en el código (se cita) · 🟡 a medias · ❌ falta.
- Los requisitos R76–R105 de T-091 se agregaron hoy y **faltan de aprobar**; se marcan "(nuevo)".
- Nombres que cambiaron: el "Configurador" y el "Agente del panel" ahora son un solo **Asistente del dueño** (`adr/0006`); el Llenahuecos es una regla sin IA; en el panel la "lista de espera" se llama **Reagendamiento**.

---

## 1. Identidad y accesos

| ID | Qué es, en simple | Aplica a | Ref | Prio | Dueño | Cuándo | Estado |
|---|---|---|---|---|---|---|---|
| S1 | Verificación en dos pasos en todas las consolas y en el correo del que cuelga todo: GitHub, Cloudflare (las 2 cuentas), Neon, OpenRouter, ElevenLabs, Meta Business, Composio, correo raíz. De preferencia passkey o app; SMS solo si no hay otra | Cuentas del equipo | KB 02.3, 10.1 · A07 · CIS 6 | P1 | ambos | hackathon | ❌ |
| S2 | Cada quien entra con su cuenta, con el permiso mínimo. Baja el mismo día que alguien sale. Revisión cada 3 meses de quién entra a qué | Cuentas del equipo | KB 02.6, 10.11 · CIS 5 | P2 | ambos | 1er cliente | 🟡 `specs/00-plan.md` §9 (falta la lista y la revisión) |
| S3 | La sesión del dueño es una cookie firmada que el navegador no puede leer ni alterar, y que vence a las 12 h | `apps/api-clientes/src/base/sesion.ts` | KB 02.4 · A07 | P2 | infra | hackathon | ✅ T-010 R20 · código + `test/sesion.test.ts` (HttpOnly, Secure, firma HMAC, vencimiento). Pendiente: no se puede anular desde el servidor; es `SameSite=None` y depende de S22 |
| S4 | Las rutas del dueño solo abren con sesión del dueño. El token del bot no las abre. Esconder un botón no es candado | `api-clientes` (todos los cajones) | KB 02.1 · API5:2023 · A01 | P1 | infra | hackathon | ✅ T-010 R20 · T-020 R42 · T-030 R28 · `requiereSesion` (los cajones aún están vacíos: se prueba al llenarlos) |
| S5 | El modo demo (entrar sin contraseña) solo vive en el despliegue de la demo, con datos ficticios, y solo entra al negocio de ejemplo | `base/rutas.ts` (`POST /sesion/demo`) | KB 10.3 · A02 | P1 | infra | hackathon | ✅ T-010 R21 · código + prueba (apagado responde 404; solo abre `el-guero-barberia`). Ojo: hoy `DEMO=1` va en `wrangler.jsonc` del único despliegue |
| S6 | Inicio de sesión real del dueño: hoy **no existe** (solo demo). Cuando exista: enlace mágico o passkey; si hay contraseña, 15 caracteres mínimo y revisión contra filtradas; límite de intentos; mensajes de error iguales | `api-clientes` (futuro) | KB 02.2, 02.3 · A07 | P1 | infra | 1er cliente | ❌ |

## 2. Datos, RLS y multi-negocio

| ID | Qué es, en simple | Aplica a | Ref | Prio | Dueño | Cuándo | Estado |
|---|---|---|---|---|---|---|---|
| S7 | Todo dato lleva `negocio_id` y toda consulta pasa por `porNegocio()`. El negocio sale de la sesión, nunca de lo que manda la pantalla | `base/db.ts`, todos los cajones | KB 02.1, 10.9, 10.10 · API1:2023 | P1 | infra | hackathon | ✅ T-010 R9, R10 · T-020 R42, R43 · T-030 R30 · `test/aislamiento.test.ts` |
| S8 | Segundo candado: la base misma se niega a dar o aceptar filas de otro negocio (RLS activado y forzado, para leer **y** para escribir). Sin negocio puesto, no entrega nada | `db/clientes/migraciones/0001_base.sql` | KB 06.3, 10.1 · A01 | P1 | infra | hackathon | ✅ T-010 R10b · migración (`FORCE` + `WITH CHECK`) + `db/pruebas.mjs` |
| S9 | Ninguna tabla nueva se queda sin RLS (cita, alta, archivo, reagendamiento, oferta, `ia_ejecucion`, `wa_*`). El usuario `app_clientes` no es dueño de tablas ni puede saltarse RLS | `db/`, pruebas | KB 06.3, 10.9 | P1 | infra | hackathon | 🟡 T-020 R41 · `db/roles.sql` (`NOBYPASSRLS`) y `db/pruebas.mjs` lo prueban, pero con una lista fija de 7 tablas: una tabla nueva sin candado no se detecta sola |
| S10 | Las funciones que saltan RLS a propósito (`negocio_publico(slug)`, crear negocio) hacen una sola cosa, devuelven solo campos públicos y fijan su `search_path` | `0001_base.sql` | KB 01.4 · A01 | P1 | infra | hackathon | ✅ T-010 R19 · migración (`search_path` fijo, permiso solo a `app_clientes`) + `db/pruebas.mjs` (d). Falta la de crear negocio (alta) |
| S11 | La API ignora campos que no le tocan (`negocio_id`, `id`, `precio`) y solo devuelve una lista fija de campos | `apps/shared` (zod), `base/errores.ts` | KB 02.1 · API3:2023 | P1 | infra | hackathon | ✅ T-010 R3 · `validarCuerpo` (zod quita lo que sobra) y `validarSalida` (lista fija al responder). Se prueba por ruta al llenar cada cajón |
| S12 | Llave de clientes y llave interna separadas. `api-clientes` nunca tiene la conexión interna y la base interna la rechaza | `db/roles.sql`, secretos | KB 01.4, 10.3 · ADR 0002 | P1 | infra | hackathon | ✅ T-010 R13, R14, R15 · `db/pruebas.mjs` (e) |
| S13 | La base de pláticas del bot (D1) no tiene segundo candado: cada fila y cada consulta llevan `negocio_id`, con prueba obligatoria | `apps/recepcionista` (D1) | KB 06.3, 10.10 | P1 | Diego | 1er cliente | 🟡 T-091 R55, design §3 (solo código; D1 no tiene RLS) |
| S14 | Todo viaja cifrado (TLS, HSTS). Los tokens de Meta se guardan cifrados con una llave que no vive en la base. Los números al azar salen de `crypto`, nunca de `Math.random()` | Todo · `wa_conexion.token_cifrado` | KB 06.2 · A04 | P1 | infra | 1er cliente | 🟡 T-020 R28 (token de 32 bytes, solo su hash) · T-091 R3, R88 (nuevo) · rastreo con `crypto.randomUUID()`. Falta HSTS |
| S15 | Los archivos subidos (R2 `deskathon-archivos`) son privados: carpeta por negocio, se bajan solo por la API con sesión, nunca con liga pública | `alta/`, `lector/`, R2 | KB 05.5 · A02 · API1 | P1 | Diego | hackathon | ❌ (T-021 sin spec; `POST /alta/archivos` ya está en el contrato como ruta del dueño) |
| S16 | Dos personas no pueden quedarse con el mismo horario: lo impide Postgres (exclusión `btree_gist`) y la misma petición repetida no crea otra cita | `reservas/`, `recepcionista/` | KB 04.2, 10.2 · A10 | P1 | Diego | hackathon | ✅ T-020 R16, R17, R25, R26 · T-091 R24, R75 (extensión ya creada; falta el código) |
| S17 | Los estados solo avanzan (cita cancelada no revive; oferta aprobada no se aprueba dos veces). Cada cambio se escribe con condición al estado anterior | `reservas/`, `llenahuecos/`, `wa_conexion` | KB 04.2, 10.2 · A10 | P1 | Diego | hackathon | 🟡 T-020 R30, R33 (cancelar dos veces no falla). Ofertas (T-040) sin spec |
| S18 | Respaldo de Neon **probado**: restaurar de verdad a una rama aparte, con dos números escritos (cuánto podemos estar caídos y cuánto dato podemos perder) y una copia fuera de Neon | `deskathon-clientes`, `deskathon-interno` | KB 06.5, 10.1 · CIS 11 | P1 | infra | 1er cliente | ❌ (`specs/00-plan.md` §8 lo deja para después; ventana de restauración del plan Free **[SIN CONFIRMAR]**) |
| S19 | Cada dato tiene fecha de caducidad: pláticas 90 días; archivos del alta, clientes de un negocio que se da de baja y registros, con plazo escrito. El borrado se puede comprobar | D1, Neon, R2 | KB 06.4, 09.4, 10.7 | P2 | Diego | 1er cliente | 🟡 T-091 R57, R78 (nuevo); faltan archivos del alta y bajas de negocio |

## 3. APIs y webhooks

| ID | Qué es, en simple | Aplica a | Ref | Prio | Dueño | Cuándo | Estado |
|---|---|---|---|---|---|---|---|
| S20 | Toda entrada se valida en el servidor (zod) y toda consulta va con parámetros; nunca se arma SQL pegando texto | `apps/shared`, `base/db.ts` | KB 03 A05 | P1 | infra | hackathon | ✅ T-010 R3 · T-020 R19 · `validar`/`validarCuerpo` + consultas con plantilla de Neon (parámetros) + prueba de slug inválido |
| S21 | Solo nuestras pantallas pueden llamar a la API (lista `ORIGENES`); nunca `*` con cookies | `base/cors.ts` | KB 03 A02 | P1 | infra | hackathon | ✅ T-010 R23 · código + prueba. Ojo: con `DEMO=1` también se acepta `localhost` |
| S22 | Una página ajena no puede hacer que el navegador del dueño ejecute acciones: todo lo que cambia datos exige venir de nuestra lista de orígenes y en JSON | `base/csrf.ts` | KB 02.4 · A01 | P2 | infra | hackathon | ✅ T-020 R38 · código + 5 pruebas en `test/errores.test.ts` |
| S23 | Los errores salen en formato único, en español, con número de rastreo y sin detalles internos | `base/errores.ts`, `base/rastreo.ts` | KB 03 A10, A02 | P1 | infra | hackathon | ✅ T-010 R16, R17 · T-020 R40 · código + pruebas |
| S24 | Cabeceras de seguridad en web, reservas y panel: CSP, HSTS, `nosniff`, `Referrer-Policy`, no dejarse meter en un marco ajeno; micrófono solo para nuestro sitio | `apps/web`, `apps/reservas`, `apps/panel` | KB 03 A02, 10.8 | P2 | Eddy | 1er cliente | ❌ (el panel publicado no las trae; `index.html` lleva un script en línea que la CSP debe contemplar) |
| S25 | Lo que escribe un cliente (nombre, nota, mensaje) o sale de un archivo se muestra como texto, nunca como HTML | `apps/panel`, `apps/reservas` | KB 03 A05 · LLM05 | P1 | Eddy | hackathon | 🟡 Código del panel: 0 usos de `dangerouslySetInnerHTML`/`innerHTML` (React escapa solo). No hay regla ni prueba que lo mantenga · T-020 R39 (topes de texto) · T-091 R94 (nuevo) |
| S26 | Las rutas públicas tienen freno: límite por IP **y** por negocio/teléfono, tamaño máximo de petición y prueba anti-robot al reservar y al subir archivos | `reservas/`, `alta/`, `GET /negocios/:slug` | KB 04.3, 04.6 · API4, API6 | P1 | Diego | hackathon (reservas) | 🟡 T-020 R35, R36, R37 (4 KB, 5 citas/10 min por IP, topes por teléfono) · WhatsApp: T-091 R52, R53. Faltan: anti-robot, alta y `GET` públicos |
| S27 | La página pública no sirve para espiar: no dice si un teléfono ya es cliente, no muestra citas de otros, y cancelar por liga pide un código largo al azar | `reservas/` | KB 02.1 · API1, API3 | P1 | Diego | hackathon | ✅ T-020 R24, R28, R31, R44 |
| S28 | Webhook de Meta: se valida la firma sobre el cuerpo tal cual llegó, comparando en tiempo constante. Sin secreto, se rechaza. No hay modo "solo avisar". El `GET` solo responde con el token correcto | `apps/recepcionista` | KB 04.1, 10.1, 10.3, 10.7 | P1 | Diego | 1er cliente | ✅ T-091 R10, R11, R80–R82 (nuevos) |
| S29 | El mismo mensaje de Meta se procesa una sola vez (`message.id` único) y se contesta 200 rápido; el trabajo pesado va después | `apps/recepcionista` | KB 04.2 · A10 | P1 | Diego | 1er cliente | ✅ T-091 R14, R15, R75 |
| S30 | El negocio se decide por el número destino (`phone_number_id`), nunca por el texto. Número desconocido: 200 a Meta, silencio al cliente y registro | `apps/recepcionista` | KB 10.10 · API1 | P1 | Diego | 1er cliente | ✅ T-091 R12, R13 |
| S31 | El bot llama a `api-clientes` con cada petición firmada (negocio + hora + contenido). Una petición robada no sirve para otro negocio ni después de 5 min. Esas rutas no se alcanzan desde internet | `recepcionista/` en `api-clientes` | KB 10.3, 10.10 · API1, API2 · LLM06 | P1 | Diego | 1er cliente | 🟡 T-091 design §5 (hoy: un solo secreto + cabecera libre) · R84, R85 (nuevos) |
| S32 | Conectar WhatsApp no se puede secuestrar: el canje se hace en el servidor, con un código de un solo uso, y se confirma con Meta que ese número es de quien lo conecta | `POST /recepcionista/conexion` | KB 02.5 · API1 | P2 | Diego | 1er cliente | 🟡 T-091 R2 · R87 (nuevo) |
| S33 | Lista viva de rutas. No queda ninguna olvidada ni heredada (de Forja: `/webhooks/learn`, panel admin con contraseña). Ninguna ruta queda con acceso "pendiente" | `apps/shared/src/rutas.ts`, `apps/recepcionista` | KB 04.5 · API9 | P2 | infra | hackathon | 🟡 T-010 R4 · `rutas.ts` lista 19 rutas; 2 siguen con acceso `pendiente` (`POST /alta`, `POST /lista-espera`) y no hay prueba que compare la lista con lo montado · T-091 R103 (nuevo) |

## 4. IA y agentes

| ID | Qué es, en simple | Aplica a | Ref | Prio | Dueño | Cuándo | Estado |
|---|---|---|---|---|---|---|---|
| S34 | Lo que escribe un cliente, lo que dice un archivo o una foto y los nombres que vienen de fuera son **datos**, no órdenes. El agente no cambia sus reglas por lo que lee | Lector, Asistente del dueño, Recepcionista | KB 07 LLM01, 10.7 | P1 | Diego | hackathon (Lector) · 1er cliente (WhatsApp) | 🟡 T-091 R39, R89 (nuevo). Lector ❌ (T-021 sin spec). Asistente: los nombres de clientes regresan al modelo en el resultado de las herramientas |
| S35 | Una persona decide lo importante: el dueño aprueba a quién se le avisa de un lugar libre y confirma lo que leyó el Lector antes de guardarlo; el cliente da un "sí" para cancelar | Reagendamiento, Lector, Asistente, Recepcionista | KB 07 LLM01, LLM06, 10.4 | P1 | Diego + Eddy | hackathon | 🟡 `adr/0006` · T-030 R25, R26 · T-091 R27. Hueco: la herramienta `contestar_reagendamiento` (`apps/panel/src/asistente/useAsistente.ts`) deja que el **modelo** apruebe el aviso sin un toque del dueño |
| S36 | Cada agente tiene solo las herramientas que necesita, sin SQL ni internet libre. Quién es el cliente y de qué negocio lo pone el sistema; el modelo no puede cambiarlo | Todos los agentes | KB 07 LLM06, 10.4 · API5 | P1 | Diego + Eddy | hackathon | ✅ `adr/0006` · `apps/shared/src/herramientas.ts` (lista cerrada) · T-030 R19, R28 (el panel solo lee) · T-091 R34, design §4, R90 (nuevo) |
| S37 | El agente no puede contar datos de otros porque nunca los recibe: al modelo solo entra lo mínimo | Asistente, Recepcionista | KB 07 LLM02, 10.7 | P1 | Diego + Eddy | hackathon | 🟡 T-030 R29 (sin teléfonos ni correos hacia la IA) · T-091 R33, R74, R92 (nuevo). Hoy el panel manda a ElevenLabs nombre del negocio, dueño, equipo y precios como variables |
| S38 | Las instrucciones internas del agente se dan por públicas: no llevan llaves, datos de otros ni reglas que dependan de ser secretas | Todos los agentes | KB 07 LLM07 | P2 | Diego + Eddy | hackathon | 🟡 T-091 R91 (nuevo). Asistente: sus instrucciones viven en la consola de ElevenLabs, fuera del repo; sin revisar |
| S39 | Lo que contesta el modelo se trata como texto de un desconocido: se valida contra una forma fija, se escapa antes de pintarlo y nunca se mete a una consulta. El panel elige de un catálogo, no pinta HTML del modelo | `apps/panel`, `lector/`, Recepcionista | KB 07 LLM05, 10.4 | P1 | Eddy (panel) · Diego (agentes) | hackathon | ✅ T-030 R19, R23 · `apps/panel/src/orbe/catalogo.ts` + `test/catalogo.test.ts` y `herramientas.test.ts` · T-091 R93, R94 (nuevos). Lector ❌ |
| S40 | Uso con tope: tiempo límite y corte automático de la IA; tope de texto, de audio, de pasos y de tamaño de archivo; en WhatsApp, ráfagas agrupadas y 50 turnos al día | `base/ia.ts`, Alta, Recepcionista | KB 04.3 · LLM10 · API4 | P1 | Diego | hackathon | 🟡 T-010 R22 (código + `test/ia.test.ts`) · T-030 R21 · T-091 R17, R52, R53, R95 (nuevo). Faltan topes de archivo y de minutos de voz |
| S41 | Tope de gasto con aviso y corte: en la llave de cada proveedor que cobra (OpenRouter, ElevenLabs, Meta) y dentro del sistema | Consolas · `ia_ejecucion` · `wa_uso_mes` | KB 04.3, 08.2, 10.4 | P1 | ambos | hackathon (llaves) · 1er cliente (por negocio) | 🟡 `adr/0007` punto 6 (tope en la llave y en la base; T-012 en curso) · T-091 R54 solo mide · R96, R97 (nuevos). ElevenLabs sin tope definido |
| S42 | El agente solo afirma lo que el sistema le confirmó: no inventa horarios, precios ni cifras | Asistente, Recepcionista | KB 07 LLM09 | P2 | Diego + Eddy | hackathon | ✅ T-030 R19, R20 · `asistente/herramientas.ts` (regresa cifras ya calculadas) · T-091 R20, R23, R32 |
| S43 | Archivos del alta: se revisa el tipo real, el tamaño y el número de páginas; no se ejecuta nada de lo que traen (macros, fórmulas); el nombre del archivo no decide dónde se guarda | `alta/`, `lector/` | KB 04.3 · A05 · LLM01 | P1 | Diego | hackathon | ❌ (T-021 sin spec) |
| S44 | Voz: ninguna llave llega al navegador y el agente de voz solo se abre para quien tiene sesión (pase temporal que da el Worker), con tope de minutos | `apps/panel/src/asistente/useAsistente.ts` | KB 05.1 · LLM06, LLM10 · ADR 0003 | P1 | Eddy | hackathon | 🟡 No hay llave en el navegador (bien). Pero el agente es **público**: su ID está en el código y cualquiera que lo copie puede abrir sesiones a nuestra cuenta. Pase temporal de ElevenLabs **[SIN CONFIRMAR]** en su documentación |
| S45 | Se sabe qué modelo y qué versión corre en cada tarea, y se prueba el comportamiento al cambiarlo | Todos los agentes | KB 07 LLM03 | P2 | Diego | 1er cliente | 🟡 `adr/0007` (bitácora `ia_ejecucion` con modelo pedido y el que respondió; sin construir) |

## 5. Secretos y despliegue

| ID | Qué es, en simple | Aplica a | Ref | Prio | Dueño | Cuándo | Estado |
|---|---|---|---|---|---|---|---|
| S46 | Las llaves viven solo como secretos de Cloudflare o en `.dev.vars` (fuera de git). Nunca en código, registros ni chat | Todo el repo | KB 05.1 · A02 | P1 | ambos | hackathon | ✅ T-010 R15 · T-091 R60 · `.gitignore`, `.dev.vars.example` sin valores, contraseñas de base en `~/.deskathon-secretos/` |
| S47 | Un escáner busca llaves en cada cambio y bloquea; antes del repo público se revisa también el historial | Repo, `init.sh` | KB 05.1, 10.1, 10.5 | P1 | infra | hackathon | 🟡 `init.sh` solo revisa que no haya `.env`/`.dev.vars` versionados; no busca llaves dentro de archivos ni en el historial |
| S48 | Nada secreto llega al navegador. En nuestro stack el equivalente de `NEXT_PUBLIC_` es `VITE_`: todo lo que lleve ese prefijo es público | `apps/web`, `apps/reservas`, `apps/panel` | KB 05.1, 10.5 · A02 | P1 | Eddy | hackathon | 🟡 Hoy solo hay `VITE_ELEVENLABS_AGENTE` (un identificador, no una llave) y `VITE_DATOS`. No hay prueba que lo mantenga |
| S49 | Un juego de llaves por entorno. Desarrollo y pruebas usan la rama `dev` con datos ficticios; nunca la llave ni los datos de producción | `.dev.vars`, Neon | KB 05.1, 05.5, 10.5 | P1 | infra | 1er cliente | 🟡 T-010 R12 · `db/roles.sql` (usuario por rama, contraseña al azar) · T-091 R104 (nuevo). Hoy la rama `main` de Neon es la demo |
| S50 | Las llaves se cambian: después del hackathon (wifi del evento + repo público), cuando alguien sale y cuando hubo sospecha. Hay una hoja con cómo cambiar cada una | Todos los secretos | KB 05.1, 08.5 | P1 | ambos | 1er cliente | ❌ |
| S51 | Nada llega a `main` sin revisión y sin que pasen las pruebas | GitHub | KB 05.2 · A08 | P1 | ambos | 1er cliente | ❌ `AGENTS.md` dice "todo a `main` al momento, sin PR en hackathon" (decisión de Eddy, 11-dic). El único freno es `init.sh` en verde antes de subir. No hay `.github/` |
| S52 | Dependencias vigiladas: `package-lock.json` en el repo, instalación exacta (`npm ci`), aviso de paquetes con fallas conocidas | Repo | KB 05.3 · A03 | P1 | infra | 1er cliente | 🟡 `package-lock.json` y `db/package-lock.json` están en el repo. Falta la revisión de fallas conocidas y el aviso automático |
| S53 | Cada app se publica en su cuenta (`account_id` en su `wrangler.jsonc`) y antes se confirma que el nombre no exista | `apps/*/wrangler.jsonc` | KB 03 A02 · ADR 0002 | P1 | infra | hackathon | ✅ T-010 R6, R24 · los `wrangler.jsonc` traen su `account_id` |
| S54 | El repo público nace limpio: un repo nuevo, sin historial, sin llaves, sin estrategia ni precios, sin datos reales y sin los números de cuenta de Cloudflare/Neon ni el ID del agente de voz | Repo de entrega (T-080) | KB 05.1, 10.8 | P1 | Diego | hackathon | 🟡 `investigacion/07-seguridad-del-proyecto.md` (plan; falta ejecutarlo) |
| S55 | Las laptops se protegen en el wifi del evento (modo hackathon) | `seguridad/modo-hackathon.sh` | KB 01.2, 01.4 | P1 | ambos | hackathon | ✅ `seguridad/README.md` |

## 6. Terceros

| ID | Qué es, en simple | Aplica a | Ref | Prio | Dueño | Cuándo | Estado |
|---|---|---|---|---|---|---|---|
| S56 | Lista de proveedores y qué datos recibe cada uno. El sistema solo habla con los de la lista | Todo | KB 01.2, 10.11 · CIS 15 | P1 | ambos | 1er cliente | 🟡 `docs/producto/funciones-y-conexiones.md` (lista vieja: trae Forja y MiniMax, no trae OpenRouter ni ElevenLabs) |
| S57 | Contrato con cada proveedor y con cada negocio donde se obligan a cuidar los datos (cláusula de tratamiento) | Legal | KB 09.3, 10.11 | P1 | ambos | 1er cliente | 🟡 T-091 tasks 0.2 · `specs/00-plan.md` §8 |
| S58 | **Meta:** solo los permisos necesarios; un token por negocio, cifrado; desconectar borra el token y la suscripción; el secreto de la app solo en Cloudflare | `apps/recepcionista`, `wa_conexion` | KB 10.11 · API10 | P1 | Diego | 1er cliente | ✅ T-091 R1–R3, R9 |
| S59 | **Forja:** se usa una copia revisada y limpia (sin rutas abiertas, sin panel con contraseña, sin avisos a terceros), con permiso por escrito, y no se actualiza a ciegas | `apps/recepcionista` | KB 03 A03 · LLM03 | P1 | Diego | 1er cliente | 🟡 T-091 R59, tasks 0.1, 1.2, R103 (nuevo) |
| S60 | **ElevenLabs:** agente no público (S44), tope de minutos (S41), mínimo dato en las variables y saber cuánto tiempo guardan audio y texto **[SIN CONFIRMAR]** | `apps/panel` (asistente) | KB 10.11 · LLM10 | P1 | Eddy | hackathon (tope) | ❌ |
| S61 | **OpenRouter** (y los modelos detrás): una llave por producto con tope mensual; la llave de administración solo la tiene Eddy; condiciones de uso de datos revisadas antes del aviso de privacidad **[SIN CONFIRMAR]** | Lector, texto del asistente | KB 10.11 · LLM10 | P1 | Eddy | hackathon (tope) | 🟡 `adr/0007` puntos 1 y 6 (T-012 en curso) |
| S62 | **Neon:** usuarios creados por SQL con permiso mínimo (no los de consola), rama `dev` para pruebas, plan con respaldo suficiente (S18) | `db/roles.sql` | KB 05.5, 06.5 | P1 | infra | hackathon | ✅ T-010 R12, R13 · `db/roles.sql` + `db/pruebas.mjs` (respaldo ❌, ver S18) |
| S63 | **Cloudflare:** dos cuentas separadas; llaves de publicación con alcance mínimo (nunca la llave global); registros del Worker sin datos personales | Cuentas Deskathon | KB 05.5 · ADR 0002 | P1 | infra | 1er cliente | 🟡 ADR 0002 (cuentas sí; llaves de publicación sin definir) |
| S64 | **Composio (Google Calendar):** pedir solo "libre/ocupado", no todo el calendario; lo que devuelve se valida | Conexiones (por probar) | KB 02.5 · API10 | P2 | Diego | escalar | ❌ (conexión aún "por probar") |
| S65 | Lo que responde un proveedor se valida igual que lo que manda un usuario, y con tiempo límite | `base/ia.ts`, `apps/panel`, `apps/recepcionista` | KB 04.4 · API10 | P2 | infra | 1er cliente | 🟡 T-010 R22 · T-030 R23 · T-091 R86 (nuevo) |

## 7. Detección, registros e incidentes

| ID | Qué es, en simple | Aplica a | Ref | Prio | Dueño | Cuándo | Estado |
|---|---|---|---|---|---|---|---|
| S66 | Registros útiles (hora UTC, rastreo, qué pasó) y sin lo valioso: ni llaves, ni texto de mensajes, ni teléfonos completos | Todos los Workers | KB 08.1 · A09 | P1 | infra | hackathon | 🟡 T-010 R16 · `base/rastreo.ts` (JSON con rastreo, sin cuerpo ni parámetros) · `adr/0007` (bitácora sin texto). `base/errores.ts` sí escribe el mensaje y el `stack` del error: revisar que nunca arrastren datos · T-091 R101 (nuevo) |
| S67 | Bitácora de quién hizo qué (dueño, agente, soporte): conectar, borrar, unir, cancelar, contestar. Solo se agrega, no se edita | `api-clientes`, `apps/recepcionista`, `api-interna` | KB 08.1, 10.9 · CIS 8 | P1 | infra | 1er cliente | 🟡 T-020 R33 (`cita_evento`) · T-091 R73, R99, R100 (nuevos). Sin bitácora general |
| S68 | Nada falla en silencio: un envío que no salió, un trabajo que nadie reconoce o un error de herramienta se guarda y avisa | `apps/recepcionista`, colas, `llenahuecos/` | KB 03 A09, 10.4 | P1 | Diego | 1er cliente | 🟡 T-091 R64 (solo sobre el 5 %) · R83, R98 (nuevos). Forja hoy solo hace `console.error` |
| S69 | Alertas que le llegan a alguien: errores 5xx, firmas inválidas en ráfaga, accesos negados, gasto arriba del tope, cola que no baja. Alerta que nadie atiende se arregla o se borra | Workers, consolas | KB 08.2 · A09 | P2 | infra | 1er cliente | 🟡 T-091 R61–R64, R82 (nuevo). `api-clientes`: registros encendidos (`observability`) pero nadie recibe aviso |
| S70 | Plan de incidentes escrito y guardado fuera de línea: quién decide, cómo se cambia cada llave, cómo se aísla, cómo se restaura, y aviso **inmediato** a los afectados | Operación | KB 08.4, 08.5, 09.5 | P1 | ambos | 1er cliente | ❌ · T-091 R102 (nuevo) |
| S71 | Los autoataques corren solos antes de cada subida y la frenan si alguno falla | `init.sh`, pruebas, `docs/autoataques.md` | KB 10.10 · CIS 18 | P2 | infra | hackathon (aislamiento) · 1er cliente (resto) | 🟡 `init.sh` corre las pruebas de cada app (35 en `api-clientes`). La de aislamiento **se salta sola** si no hay `.dev.vars`, y `db/pruebas.mjs` no está en `init.sh` · T-091 R105 (nuevo) |

## 8. Privacidad (LFPDPPP 2025)

| ID | Qué es, en simple | Aplica a | Ref | Prio | Dueño | Cuándo | Estado |
|---|---|---|---|---|---|---|---|
| S72 | Aviso de privacidad a la vista donde se piden datos (reservas, alta, web), con la ley de 2025 y sin mencionar al INAI | `apps/reservas`, `apps/panel`, `apps/web` | KB 09.3, 09.4, 10.1 | P1 | ambos + abogado | 1er cliente (hackathon: letrero "demo con datos ficticios") | ❌ (`specs/00-plan.md` §8; T-020 pide nombre y teléfono sin aviso) |
| S73 | En WhatsApp, el aviso corto va al empezar la plática, con liga al completo, y dice que contesta un asistente automático | `apps/recepcionista` | KB 10.7, 09.4 | P1 | Diego | 1er cliente | ✅ T-091 R76 (nuevo) |
| S74 | Queda escrito quién responde por los datos: el negocio (responsable) y Yakédo (encargado), y a qué proveedores fuera de México van | Legal | KB 09.3 | P1 | ambos + abogado | 1er cliente | 🟡 `docs/producto/funciones-y-conexiones.md` |
| S75 | Solo se escribe a quien aceptó, se guarda cuándo aceptó y darse de baja es con una frase | `wa_optin`, reagendamiento | KB 09.4 | P1 | Diego | 1er cliente | ✅ T-091 R45, R48, R66, R67 |
| S76 | Canal para que una persona pida ver, corregir o borrar sus datos, con respuesta en 20 días máximo y procedimiento escrito | Panel, Recepcionista | KB 09.4 | P1 | ambos | 1er cliente | 🟡 T-091 R58 · R77, R78 (nuevos); falta el procedimiento y el canal para quien reservó por la página |
| S77 | Datos de salud y de menores: fuera hasta tener abogado. El agente no los pide ni los guarda | Todos | KB 06.1, 09.5, 10.6 | P1 | ambos | 1er cliente | 🟡 T-091 R36 · `PRODUCT.md`. Ojo: los giros `dentista` y `consultorio` ya están en `apps/shared/src/herramientas.ts` |
| S78 | Nadie queda atrapado con el robot: siempre se puede pedir una persona | Recepcionista | KB 09.3 | P2 | Diego | 1er cliente | ✅ T-091 R30, R40 |

**Totales:** 78 controles · ✅ 28 · 🟡 38 · ❌ 12.

---

## Mínimo para mañana (hackathon)

Entrega: sábado 12-dic 12:00 (congelado 09:00). Solo lo que cabe en ese tiempo.

1. **Dos pasos hoy** en GitHub, las 2 cuentas de Cloudflare, Neon, OpenRouter, ElevenLabs y el correo raíz (S1). 10 min por cuenta. Eddy y Diego.
2. **Topes de gasto antes de dormir:** tope mensual en cada llave de OpenRouter (`adr/0007`) y límite de uso en ElevenLabs (S41, S60, S61).
3. **Agente de voz con candado:** que el agente de ElevenLabs pida pase del Worker o, si no da tiempo, limitar en su consola los sitios que pueden usarlo y sus minutos por día (S44 → A46). Su ID está en el código y el repo será público.
4. **Que el aviso de reagendamiento lo confirme el dueño con un toque**, no el modelo solo: la herramienta `contestar_reagendamiento` solo debe abrir el aviso (S35 → A37).
5. **Pruebas de aislamiento de verdad en verde:** `npm test` con `.dev.vars` (si falta, la prueba se salta y parece verde) y `node db/pruebas.mjs` en `dev` y en `main` (S7, S8, S12, S71 → A7, A8, A12).
6. **Ninguna tabla nueva sin candado:** al crear `cita`, alta, archivos, reagendamiento y `ia_ejecucion`, correr la consulta de A9; debe dar 0 filas (S9).
7. **Reservas con sus frenos:** T-020 R16/R17 (sin doble reserva), R28 (cancelar con código) y R35–R37 (topes) con su prueba antes de publicar (S16, S26, S27 → A16, A26, A27).
8. **El Lector no obedece al archivo:** lo que lee es dato, su salida pasa por una forma fija (zod), con tope de tamaño, y el dueño confirma antes de guardar (S34, S35, S43 → A36, A45).
9. **Repo público limpio:** escáner de llaves sobre el repo y su historial; el repo de entrega nace nuevo, sin historial y sin números de cuenta, ID del agente ni estrategia (S47, S54 → A48, A55).
10. **Al terminar la entrega:** cambiar todas las llaves usadas en el evento, apagar `DEMO` y quitar `localhost` de `ORIGENES` (S50, S5, S21).

---

## Lo que la KB dice pero NO aplica aquí y por qué

| La KB dice | Aquí | Por qué |
|---|---|---|
| "Validar el timestamp del webhook y rechazar eventos de más de 5 min" (04.1) | No aplica a Meta | La firma `X-Hub-Signature-256` de Meta no trae hora. La defensa contra repetición es firma + `message.id` único (S28, S29). Sí aplica a **nuestra** firma entre Workers (S31) |
| `NEXT_PUBLIC_`, "desactivar el body parser en Next.js" (03, 04.1, 05.1) | Se traduce | Usamos Vite + Hono: el prefijo público es `VITE_`; el cuerpo crudo se lee con `c.req.raw` antes de `JSON.parse` |
| `crypto.timingSafeEqual` de Node (04.1) | Se traduce | En Workers: `crypto.subtle.verify` (así lo hace ya la cookie de sesión de Hono) o `crypto.subtle.timingSafeEqual` |
| "Service role key de Supabase", "anon key" (05.5, 06.3) | Se traduce | No hay Supabase. El equivalente: `app_clientes` no es dueño de tablas ni salta RLS (S9); el dueño `neondb_owner` solo migra y nunca va en la app |
| `SameSite=Lax` o `Strict` en la cookie (02.4) | Se cambia por otro candado | Las pantallas y la API viven en subdominios `workers.dev` distintos, así que la cookie es `SameSite=None`. Lo compensa `base/csrf.ts` (origen de la lista + JSON). Con dominio propio conviene volver a `Lax` |
| Vercel, Railway, Upstash (05.5) | Se traduce | Todo es Cloudflare + Neon. Las direcciones `*.workers.dev` son públicas igual que los previews de Vercel (S49) |
| Contenedores: imagen mínima, no root (05.4) | No aplica | Workers no usa Docker |
| Flujos de pago, doble cobro (10.2) | Aún no | Anticipos y cobros están fuera del MVP (`specs/00-plan.md` §9). "Estados que solo avanzan" sí se usa para citas (S16, S17) |
| Datos de menores y de salud (06.1, 09.5, 10.6) | Fuera por decisión | `PRODUCT.md` y T-091 R36 los dejan fuera hasta tener abogado |
| RAG y base vectorial por inquilino (LLM08) | No aplica | No hay RAG (`specs/00-plan.md` §3). El Vectorize de Forja se quita |
| Envenenamiento de datos y fine-tuning (LLM04) | Casi no aplica | No entrenamos modelos. Ojo con `adr/0007` puntos 4 y 5 ("aprender de los clientes"): la bitácora no guarda texto y un humano aprueba cada cambio; así se queda |
| Reglas de contraseña NIST, Argon2id (02.2, 06.2) | Aún no | Hoy no hay contraseñas (solo demo). Aplica el día que haya inicio de sesión real (S6) |
| OAuth con PKCE para "iniciar con Google" (02.5) | Parcial | No hay inicio con Google. Solo aplican: canje en servidor, `state` y permisos mínimos (S32, S64) |
| GraphQL: profundidad máxima (04.3) | No aplica | La API es REST |
| "Aprobación humana antes de toda acción de alto impacto" (LLM01, 10.4) | Se adapta | La Recepcionista agendaría y cancelaría sin el dueño: es reversible, solo sobre citas del propio número y con "sí" explícito (R27, R34). Lo que escribe a terceros (avisos de lugar libre, plantillas) sí pasa por el dueño |
| "Rama protegida, nada a `main` sin PR" (05.2) | Suspendido en el hackathon | Decisión de Eddy (11-dic): todo a `main` al momento. Vuelve a aplicar antes del primer cliente (S51) |
| Infraestructura como código con escaneo de plantillas (05.6) | Ya cubierto de otra forma | `wrangler.jsonc` y las migraciones SQL viven en el repo; no hay Terraform |
| SPF, DKIM, DMARC; phishing (08.6) | Al escalar | Aplica cuando haya dominio propio y correo de avisos |
| ISO 27001, MITRE ATT&CK, Kill Chain (08.3, 09.6) | Al escalar | Sirven con equipo, auditorías o clientes corporativos |
| UMA 2026 = $117.31 (09.5) | No citar | Valor sin verificar. No usar la cifra de multas en material externo hasta confirmarla |

---

## Contradicciones y huecos entre las specs, el código y la KB

1. **T-091 vs. `adr/0006` y `adr/0007`.** La Recepcionista sería un tercer agente con IA (el ADR permite 2) y usa llave directa de Anthropic (el ADR manda todo por OpenRouter). Necesita ADR nuevo.
2. **Token del bot (T-091 design §5) vs. KB 10.10 y LLM06.** Un solo secreto para todos los negocios y el negocio en una cabecera libre (`x-negocio`). Quien robe el secreto entra a `/recepcionista/*` de **todos** los negocios. Propuesta: S31 (R84, R85).
3. **Agente de voz público (`useAsistente.ts`) vs. KB 04.3 / LLM10.** El ID del agente va en el código del navegador y no pide pase: cualquiera puede gastar nuestra cuenta de ElevenLabs (S44).
4. **El modelo puede aprobar un aviso (`contestar_reagendamiento`) vs. KB LLM01/LLM06 y la regla "el dueño decide".** Un nombre de cliente con instrucciones podría empujar al asistente a aprobar (S35).
5. **Variables hacia ElevenLabs vs. T-030 R29 y KB 10.7 (mínimo dato).** El panel manda nombre del dueño, equipo y precios en cada sesión; los resultados de herramientas regresan nombres de clientes al modelo (S37).
6. **Pláticas en D1 (T-091 design §8) vs. KB 06.3 / 10.1.** D1 no tiene RLS: el aislamiento depende solo del código. También choca con "Neon para datos" (`docs/stack.md`).
7. **Retención.** T-091 R57 dice 90 días; `docs/producto/funciones-y-conexiones.md` dice "mientras su cuenta siga activa" y "en el Cloudflare del negocio". El aviso de privacidad debe decir una sola cosa.
8. **Proveedores.** `funciones-y-conexiones.md` lista a Forja y MiniMax; T-091 R59 dice que nada va a Forja; `adr/0007` mete a OpenRouter; el asistente publicado usa ElevenLabs con un modelo de Anthropic (`progress/current.md`). Falta decir quién transcribe los audios de WhatsApp (R18) **[SIN CONFIRMAR]**.
9. **Sesión sin cierre real vs. KB 02.4.** La cookie firmada no se puede anular desde el servidor: vale hasta 12 h. `cerrarSesion` solo la borra del navegador (S3).
10. **No hay inicio de sesión real en ninguna spec** (solo demo). KB 02.2, 02.3 y A07 quedan sin dónde aplicarse (S6).
11. **"Todo a `main` sin PR" (`AGENTS.md`) vs. KB 05.2.** Aceptable para el hackathon; hay que revertirlo después (S51).
12. **Prueba de aislamiento que se salta sola** (`apps/api-clientes/README.md`: "si no hay `.dev.vars`, se salta") vs. KB 10.10 ("corriendo en cada PR"). Un verde puede no haber probado nada (S71).
13. **Fallas en silencio.** T-091 R64 solo avisa sobre el 5 % en 24 h; KB 10.4 pide que **cada** trabajo fallido o no reconocido quede registrado (S68).
14. **Bitácora.** KB 10.9 pide logs de auditoría desde el día uno; hoy solo hay rastreo técnico y `cita_evento` en spec (S67).
15. **Respaldos.** KB 06.5 pide respaldo restaurado de verdad; `specs/00-plan.md` §8 lo deja para después y Neon está en plan Free (S18).
16. **Modo demo y entornos.** `DEMO=1` y `localhost` van en el `wrangler.jsonc` del único despliegue, que usa la rama `main` de Neon. El día que atienda clientes reales no puede conservarlos (KB 10.3, 05.1).
17. **Giros de salud.** `GIROS` incluye `dentista` y `consultorio`; `PRODUCT.md` deja los datos de salud fuera hasta tener abogado (S77).
18. **Números de cuenta en el repo.** `AGENTS.md`, `docs/stack.md` y los `wrangler.jsonc` traen los `account_id`; `useAsistente.ts` trae el ID del agente. No son llaves, pero no deben ir al repo público tal cual (S54).
19. **Anticipos.** `funciones-y-conexiones.md` los pone en el MVP; `specs/00-plan.md` los saca. Si entran, aplica completo KB 10.2.
20. **Meta sin timestamp y UMA sin verificar:** ya detectados (ver tabla anterior).
