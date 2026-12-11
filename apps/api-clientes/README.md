# apps/api-clientes — API de clientes

| | |
|---|---|
| **Dueño** | Varios, por cajón (ver tabla) |
| **Cuenta Cloudflare** | Deskathon clientes (`b6eb66af2e1bdaddd253ba9609509403`) |
| **Worker** | `deskathon-api-clientes` (en `wrangler.jsonc`, con su `account_id`) |
| **Carril** | T-010 cimientos arma `base/`; cada producto llena su cajón en su rama |

**Qué va:** la única API cara al cliente: un Worker (Hono) con un cajón por producto en `src/`. Base Neon `deskathon-clientes` con el usuario `app_clientes`. Rutas declaradas en `apps/shared/src/rutas.ts`.

| Cajón (`src/`) | Dueño | Qué hace |
|---|---|---|
| `base/` | infraestructura (T-010) | router, rastreo, errores, sesión, BD (`porNegocio`), IA común, CORS, `/salud`, `/negocios/:slug`, `/yo`, `/sesion/demo` |
| `reservas/` | Diego | disponibilidad, crear/cancelar cita, listar citas |
| `alta/` | Diego | alta platicada (avance, archivos, faltantes) |
| `lector/` | Diego | agente que lee fotos, PDF o Excel |
| `llenahuecos/` | Diego | lista de espera y ofertas |
| `panel/` | Eddy | vistas del panel y el orbe (`/panel/preguntar`) |

**Secretos:** `DATABASE_URL`, `SESSION_SECRET` con `npx wrangler secret put`; en local, `.dev.vars` (copia de `.dev.vars.example`, fuera de git). Esta API JAMÁS tiene la llave de la base interna.
Toda consulta pasa por `porNegocio(c)` (filtra por el negocio de la sesión; RLS es el segundo candado).

**Reglas:** todo valor visual sale de los tokens de `design-system/`; los datos se validan con `@deskathon/shared`.
Antes de `npx wrangler deploy`: `npx wrangler whoami` y listar Workers de la cuenta para confirmar que el nombre no pisa nada.
