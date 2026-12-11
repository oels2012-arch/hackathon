# apps/reservas — Reservas

| | |
|---|---|
| **Dueño** | Diego |
| **Cuenta Cloudflare** | Deskathon clientes (`b6eb66af2e1bdaddd253ba9609509403`) |
| **Worker** | `deskathon-reservas` (en `wrangler.jsonc`, con su `account_id`) |
| **Carril** | T-020 reservas (`~/deskathon-wt/reservas`, rama `t-020-reservas`) |

**Qué va:** la pantalla donde el cliente final ve huecos y aparta o cancela su cita. Habla con `api-clientes` (cajón `reservas/`).

**Estado:** solo esqueleto. El dueño instala Vite + React. El build va a `./dist`.

**Reglas:** todo valor visual sale de los tokens de `design-system/`; los datos se validan con `@deskathon/shared`.
Antes de `npx wrangler deploy`: `npx wrangler whoami` y listar Workers de la cuenta para confirmar que el nombre no pisa nada.
