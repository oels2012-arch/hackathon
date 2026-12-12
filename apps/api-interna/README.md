# apps/api-interna — API interna

| | |
|---|---|
| **Dueño** | Diego |
| **Cuenta Cloudflare** | Deskathon Interno (`528eeef1d7ebe501acc0b5c2617cfbf6`) |
| **Worker** | `deskathon-api-interna` (en `wrangler.jsonc`, con su `account_id`) |
| **Carril** | T-060 interno (`~/deskathon-wt/interno`) — 🟢 si alcanza |

**Qué va:** la API de la operación interna. Base Neon `deskathon-interno` con el usuario `app_interno`. Si clientes necesita avisar algo, llega por un endpoint mínimo con token firmado; nunca acceso directo a la base.

**Estado:** T-060 back portado de `t-020-reservas`: `POST /avisos` (firma HMAC + idempotencia), sesión interna, `/metricas/*`, `/negocios`. `src/index.ts` es la entrada del Worker (`export default` Hono con `fetch`; base = Neon por `DATABASE_URL_INTERNA`, `src/base/bd-neon.ts`). Las pruebas usan PGlite (`src/base/simulados/`). Comprobar build sin desplegar: `npx wrangler deploy --dry-run --outdir <carpeta>`. Base interna: `db/interno/` (`node db/aplicar.mjs --base interno`). Contrato del aviso y firma: `apps/shared/src/{avisos,firma,vistas-internas}.ts`. Emisor (sin conectar): `apps/api-clientes/src/base/aviso.ts`.
**Secretos** (ver `.dev.vars.example`): `AVISO_SECRETO` (igual en las dos cuentas), `SESSION_SECRET_INTERNO` (distinto al de clientes) y `DATABASE_URL_INTERNA`, con `npx wrangler secret put`. Nunca la llave de clientes ni la cuenta de clientes.

**Reglas:** todo valor visual sale de los tokens de `design-system/`; los datos se validan con `@deskathon/shared`.
Antes de `npx wrangler deploy`: `npx wrangler whoami` y listar Workers de la cuenta para confirmar que el nombre no pisa nada.
