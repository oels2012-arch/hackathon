# apps/panel — Panel del dueño

| | |
|---|---|
| **Dueño** | Eddy — salvo `src/alta/`, que es de Diego (alta platicada) |
| **Cuenta Cloudflare** | Deskathon clientes (`b6eb66af2e1bdaddd253ba9609509403`) |
| **Worker** | `deskathon-panel` (en `wrangler.jsonc`, con su `account_id`) |
| **Carril** | T-030 panel (`~/deskathon-wt/panel`, rama `t-030-panel`); `src/alta/` = T-021 alta (`~/deskathon-wt/alta`) |

**Qué va:** el panel del dueño del negocio: el orbe + 4 esquinas (agenda, clientes, lista de espera, ventas) y el aviso del llenahuecos. Vistas definidas en `apps/shared/src/vistas.ts`.

**Estado (T-030):** orbe + 4 esquinas + 4 vistas + respuesta del orbe + aviso del llenahuecos, con **datos de ejemplo** (`src/datos/ejemplo.ts`) mientras no existen las tablas de citas y lista de espera. Excepción al menú izquierdo: `adr/0005`.

```sh
npm run dev            # http://localhost:5173  (?negocio=unas-lupita para ver otro giro)
npm test               # catálogo del orbe, esquemas, sin palabras de giro
npm run build          # → dist/
```
- `src/datos/fuente.ts`: única puerta de datos (hoy `ejemplo`; después la API).
- `src/orbe/catalogo.ts`: el agente del panel (pregunta → consulta del catálogo → pantalla).
- `src/estilo/tokens.css`: tokens PROVISIONALES; se cambian por `design-system/tokens.css`.

**Reglas:** todo valor visual sale de los tokens de `design-system/`; los datos se validan con `@deskathon/shared`.
Antes de `npx wrangler deploy`: `npx wrangler whoami` y listar Workers de la cuenta para confirmar que el nombre no pisa nada.
