# Stack técnico y arquitectura

## Verificación (2026-12-09)
| Pieza | Estado | Detalle |
|---|---|---|
| Node | ✓ | v24.19.0, npm/npx |
| Wrangler (Cloudflare CLI) | ✓ | v4.172.1 vía `npx wrangler`. Sesión OAuth activa con acceso a **3 cuentas**: `Ariasmichelleag…` (5990…), **TYPEGREEN Clientes** (`a1c275997b6a69d8f78bdc877d1ec77a`), **TYPEGREEN Interno** (`0c74bc0d1a08f2769e1a8211a12760e8`). Aviso menor: falta el permiso `billing:write` (no lo necesitamos). |
| R2 en TYPEGREEN Clientes | ✓ | Activo (buckets `iq-documentos`, `iq-documentos-pruebas`). |
| R2 en TYPEGREEN Interno | ✗ | "Please enable R2 through the Cloudflare Dashboard" — no está activado. Solo hace falta si el backend interno guarda archivos. |
| Neon CLI (`neonctl`) | ✓ | Sesión activa (cuenta Typegreen). Orgs: `unirc` y `Typegreen` (plan Free). |
| Neon SQL real | ✓ | Consulta ejecutada contra `typegreen-interno` → PostgreSQL 18.7. Driver `@neondatabase/serverless` funciona. |
| psql | ✗ | No instalado; no hace falta (usamos el driver o `neonctl`). |
| ffmpeg, gh, git | ✓ | |

**Regla:** como hay 3 cuentas de Cloudflare, cada comando lleva `CLOUDFLARE_ACCOUNT_ID=...` o `account_id` en `wrangler.jsonc`. Sin eso wrangler falla en modo no interactivo.

## Regla: todo nuevo, todo se llama Deskathon
- **Neon (11 dic, decisión de Eddy):** org `Typegreen` (org-mute-tooth-46943249), solo proyectos NUEVOS. Creados: `deskathon-interno` (`mute-field-35241328`) y `deskathon-clientes` (`steep-flower-06552566`), aws-us-east-2, Postgres 18. Falta: usuarios propios por SQL y probar el aislamiento.
- **Cloudflare (11 dic, decisión de Eddy):** dos cuentas nuevas. **Deskathon clientes** (`b6eb66af2e1bdaddd253ba9609509403`): web, panel, api-clientes. **Deskathon Interno** (`528eeef1d7ebe501acc0b5c2617cfbf6`): api-interna. Ambas vacías al 11 dic. Así una clave de despliegue filtrada del lado clientes no puede tocar lo interno (los permisos de Cloudflare son por cuenta, no por Worker). Cada `wrangler.jsonc` lleva el `account_id` de su cuenta.
- **Cloudflare:** cada recurso lleva el prefijo `deskathon-` y va SOLO en las cuentas Deskathon. Nunca TYPEGREEN Clientes/Interno ni Ariasmichelle.
- **No tocar** nada existente: `typegreen-interno`, `unir-c`, `my-first-project`, `iq-documentos`, `iq-documentos-pruebas` ni Workers ajenos. `wrangler deploy` sobrescribe si el nombre ya existe: revisar antes.
- 2026-12-11: creados los 2 proyectos de Neon. Cuenta Cloudflare `Deskathon` creada (vacía).

## Arquitectura recomendada
```
apps/
  web/           → Worker `deskathon-web`
  panel/         → Worker `deskathon-panel`
  api-clientes/  → Worker `deskathon-api-clientes` + base `clientes` (+ R2 `deskathon-imagenes` si hace falta)
  api-interna/   → Worker `deskathon-api-interna`  + base `interno`
  shared/        → tipos, validaciones, tokens del design system — SIN secretos ni acceso a datos
```
- Frontend: Vite + React (o Astro para la web si es casi todo contenido). Animación: GSAP + ScrollTrigger + Lenis (lo mismo que usan las 3 webs de referencia).
- Agentes: Cloudflare Agents SDK / Workers AI, o llamada a la API de Claude desde el Worker correspondiente.
- Despliegue: `npx wrangler deploy` por app. Secretos: `npx wrangler secret put DATABASE_URL`.

## Postura: dos backends aislados
**Tienes razón en el principio, con un matiz.** La buena práctica real es *aislar privilegios y datos* (que un fallo o una fuga en la parte de clientes no pueda tocar la operación interna). Separar en dos backends es la forma más clara de lograrlo, así que sí lo hacemos. El matiz:
1. **No son dos proyectos de código distintos ni microservicios.** Es un repo, dos Workers. Cada uno es un "monolito modular" pequeño (coincide con tu guía de buenas prácticas). Comparten solo tipos y validaciones en `shared/`.
2. **El aislamiento que importa:** dos bases con un usuario distinto cada una, secretos separados y despliegue separado. Los usuarios se crean **por SQL** con permiso solo a su base (los que crea la consola de Neon traen permisos amplios), y se prueba que el de clientes NO pueda entrar a `interno`. `api-clientes` nunca tiene la cadena de conexión interna. Para producción real convendría separar también proyectos o cuentas.
3. **Si clientes necesita un dato interno** (ej. estado de un pedido): `api-interna` expone un endpoint mínimo protegido con token firmado, o publica una copia solo de los campos públicos hacia la base de clientes. Nunca acceso directo.
4. **Cuándo NO valdría la pena:** si el producto del hackathon no tiene operación interna real (ej. solo una web + demo), un solo backend con roles bien hechos es suficiente y ahorra ~1 h. Lo decidimos en el paso 2 (plan breve).

## Comandos listos (sin ejecutar)
```bash
# 1. Confirmar que no existe
neonctl projects list --org-id org-mute-tooth-46943249
# 2. Crear lo nuevo
neonctl projects create --name Deskathon --org-id org-mute-tooth-46943249 --region-id aws-us-east-2
neonctl databases create --project-id <ID_NUEVO> --name interno
neonctl databases create --project-id <ID_NUEVO> --name clientes
# 3. Cloudflare (cuenta OELS). Una sola vez: Eddy inicia sesión y se amarra el perfil a esta carpeta
npx wrangler auth create deskathon
npx wrangler auth activate deskathon .
npx wrangler whoami   # debe decir la cuenta OELS
npx wrangler r2 bucket create deskathon-imagenes   # solo si se suben imágenes
npx wrangler deploy                                # desde apps/<app>, con name "deskathon-..."
```
