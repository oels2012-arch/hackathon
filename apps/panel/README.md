# apps/panel — Panel del dueño

| | |
|---|---|
| **Dueño** | Eddy — salvo `src/alta/`, que es de Diego (alta platicada) |
| **Cuenta Cloudflare** | Deskathon clientes (`b6eb66af2e1bdaddd253ba9609509403`) |
| **Worker** | `deskathon-panel` (en `wrangler.jsonc`, con su `account_id`) |
| **Carril** | T-030 panel (`~/deskathon-wt/panel`, rama `t-030-panel`); `src/alta/` = T-021 alta (`~/deskathon-wt/alta`) |

**Qué va:** el panel del dueño del negocio: el orbe + 4 esquinas (agenda, clientes, lista de espera, ventas) y el aviso del llenahuecos. Vistas definidas en `apps/shared/src/vistas.ts`.

**Estado:** solo esqueleto. El dueño instala Vite + React. El build va a `./dist`. Panel de lo general a lo particular; menú izquierdo con secciones de color emparentado.

**Reglas:** todo valor visual sale de los tokens de `design-system/`; los datos se validan con `@deskathon/shared`.
Antes de `npx wrangler deploy`: `npx wrangler whoami` y listar Workers de la cuenta para confirmar que el nombre no pisa nada.
