# apps/interno — Panel interno

| | |
|---|---|
| **Dueño** | Diego |
| **Cuenta Cloudflare** | Deskathon Interno (`528eeef1d7ebe501acc0b5c2617cfbf6`) |
| **Worker** | `deskathon-interno` (en `wrangler.jsonc`, con su `account_id`) |
| **Carril** | T-060 interno (`~/deskathon-wt/interno`, rama `t-060-interno`) — 🟢 si alcanza |

**Qué va:** el panel de la operación interna (negocios registrados, eventos). Habla SOLO con `api-interna`.

**Estado:** Vite + React. Entrada con sesión demo (`POST /sesion/demo`) → vista general: cifras clave, gráfica de eventos por día y lo más reciente. El build va a `./dist`.

**Correr:** `npm run dev -w @deskathon/interno` (puerto 5176, datos de ejemplo; `?simular=sin-red` o `?simular=lento` para capturas). Contra la API: `VITE_DATOS=api VITE_API_URL=<url de api-interna> npm run dev -w @deskathon/interno`. El build exige `VITE_API_URL` y nunca incluye los datos de ejemplo.
Rutas que usa: `POST /sesion/demo`, `GET /yo`, `GET /metricas/resumen`, `GET /metricas/por-dia`, `GET /negocios` (cookie, `credentials: 'include'`).

**Reglas:** todo valor visual sale de los tokens de `design-system/`; los datos se validan con `@deskathon/shared`.
Antes de `npx wrangler deploy`: `npx wrangler whoami` y listar Workers de la cuenta para confirmar que el nombre no pisa nada.
