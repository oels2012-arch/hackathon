# Llaves para Diego (api-clientes en tu Mac)

- **Qué archivo:** `.dev.vars` (sin `.example`). Lleva 4 datos: `DATABASE_URL`, `SESSION_SECRET`, `DEMO`, `ORIGENES`.
- **Dónde va:** `apps/api-clientes/.dev.vars`, junto a `wrangler.jsonc`.
- **Cómo se arma:** copia `apps/api-clientes/.dev.vars.example` a `.dev.vars` y pega los valores.
- **De dónde salen:** te los pasa Eddy por un medio privado (mensaje directo o gestor de contraseñas).
  Nunca por el chat del equipo, nunca en un commit, nunca pegados en Claude.
- `DATABASE_URL` es la rama `dev` de Neon `deskathon-clientes` (usuario `app_clientes`). Nunca la de interno.
- `.dev.vars` ya está en `.gitignore`: `git status` no debe mostrarlo. Si lo muestra, detente y avisa.
- Para producción no se usa este archivo: Eddy sube los secretos con `wrangler secret put`.
