# apps/interno — Panel interno

| | |
|---|---|
| **Dueño** | Diego |
| **Cuenta Cloudflare** | Deskathon Interno (`528eeef1d7ebe501acc0b5c2617cfbf6`) |
| **Worker** | `deskathon-interno` (en `wrangler.jsonc`, con su `account_id`) |
| **Carril** | T-060 interno (`~/deskathon-wt/interno`, rama `t-060-interno`) — 🟢 si alcanza |

**Qué va:** el panel de la operación interna (negocios registrados, eventos). Habla SOLO con `api-interna`.

**Estado:** solo esqueleto. El dueño instala Vite + React. El build va a `./dist`.

**Reglas:** todo valor visual sale de los tokens de `design-system/`; los datos se validan con `@deskathon/shared`.
Antes de `npx wrangler deploy`: `npx wrangler whoami` y listar Workers de la cuenta para confirmar que el nombre no pisa nada.
