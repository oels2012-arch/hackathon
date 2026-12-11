# apps/api-interna — API interna

| | |
|---|---|
| **Dueño** | Diego |
| **Cuenta Cloudflare** | Deskathon Interno (`528eeef1d7ebe501acc0b5c2617cfbf6`) |
| **Worker** | `deskathon-api-interna` (en `wrangler.jsonc`, con su `account_id`) |
| **Carril** | T-060 interno (`~/deskathon-wt/interno`) — 🟢 si alcanza |

**Qué va:** la API de la operación interna. Base Neon `deskathon-interno` con el usuario `app_interno`. Si clientes necesita avisar algo, llega por un endpoint mínimo con token firmado; nunca acceso directo a la base.

**Estado:** solo esqueleto (sin `src/`). El dueño instala Hono + zod con las mismas versiones que `api-clientes`.
**Secretos:** `DATABASE_URL` de interno con `npx wrangler secret put`. Nunca la llave de clientes ni la cuenta de clientes.

**Reglas:** todo valor visual sale de los tokens de `design-system/`; los datos se validan con `@deskathon/shared`.
Antes de `npx wrangler deploy`: `npx wrangler whoami` y listar Workers de la cuenta para confirmar que el nombre no pisa nada.
