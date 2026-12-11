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

## Cómo usar la base desde tu cajón
```ts
import { Hono } from 'hono';
import { porNegocio, requiereSesion, validarCuerpo, FalloApi, llamarIA, type Entorno } from '../base';
export const reservas = new Hono<Entorno>();
reservas.get('/citas', requiereSesion, async (c) => {
  const [citas] = await porNegocio(c, (sql) => [sql`select … from cita order by inicio`]); // RLS ya filtra
  return c.json(citas);
});
```
- Errores: `throw new FalloApi('CONFLICTO')` → forma única con rastreo. Entradas: `validar`/`validarCuerpo` con esquemas de shared.
- IA: `llamarIA((signal) => …, { timeoutMs })` (2 reintentos + corte). Nunca en el camino de reservar/cancelar.
- Pruebas: `npm test` (la de aislamiento usa la rama dev vía `.dev.vars`; si no hay, se salta).

## Publicar
```sh
npx wrangler whoami                                  # debe listar "Deskathon clientes"
npx wrangler deploy                                  # primero existe el Worker…
grep '^DATABASE_URL=' ~/.deskathon-secretos/clientes-main.env | cut -d= -f2- | npx wrangler secret put DATABASE_URL
openssl rand -hex 32 | npx wrangler secret put SESSION_SECRET   # …luego sus secretos
```
