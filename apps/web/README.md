# apps/web — Web de presentación

| | |
|---|---|
| **Dueño** | Eddy |
| **Cuenta Cloudflare** | Deskathon clientes (`b6eb66af2e1bdaddd253ba9609509403`) |
| **Worker** | `deskathon-web` (en `wrangler.jsonc`, con su `account_id`) |
| **Carril** | T-050 web (`~/deskathon-wt/web`, rama `t-050-web`) |

**Qué va:** la página pública que presenta ¡YAKéDO! (scrollytelling, loader, móvil primero).

**Estado:** solo esqueleto. El dueño instala Vite + React (o Astro) y GSAP + ScrollTrigger + Lenis. El build va a `./dist`.

**Reglas:** todo valor visual sale de los tokens de `design-system/`; los datos se validan con `@deskathon/shared`.
Antes de `npx wrangler deploy`: `npx wrangler whoami` y listar Workers de la cuenta para confirmar que el nombre no pisa nada.
