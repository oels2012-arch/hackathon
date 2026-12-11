# Tareas — T-010 Cimientos

Rama: `t-010-cimientos` (worktree `~/deskathon-wt/cimientos`). Subagentes con contexto limpio, carriles sin cruce.

## Subagente A — Contrato y esqueleto (carril: raíz `package.json`, `apps/shared`, README/wrangler de cada app)
- [ ] 1. Monorepo con npm workspaces; TypeScript y vitest compartidos.
- [ ] 2. `apps/shared`: entidades, vocabulario, errores, mapa de rutas y vistas (design.md). Exporta tipos y validadores.
- [ ] 3. Carpetas de cada app con README (dueño, cuenta, qué va) y `wrangler.jsonc` con name `deskathon-*` y account_id correcto.
- [ ] 4. `bash init.sh` en verde.
- [ ] ⏸ **Pausa: Eddy y Diego aprueban el contrato** antes de que B y C lo usen como definitivo.

## Subagente B — Base de datos (carril: `db/`)
- [ ] 5. Crear rama `dev` en `deskathon-clientes`.
- [ ] 6. `0001_base.sql` (tablas, índices, `btree_gist`) y `roles.sql` (app_clientes, app_interno).
- [ ] 7. `aplicar.mjs`; aplicar en `dev`, luego en `main`.
- [ ] 8. Semilla idempotente "El Güero Barbería" (Don Beto, 3 personas, servicios, horarios, 10 clientes). Correr dos veces: sin duplicados.
- [ ] 9. Prueba R14: la llave de clientes no entra a interno.

## Subagente C — API base (carril: `apps/api-clientes`)
- [ ] 10. Hono + middlewares: rastreo, errores, CORS, sesión.
- [ ] 11. `db.ts` con `porNegocio(c)`; rutas `/salud`, `/negocios/:slug`, `/yo`, `/sesion/demo`.
- [ ] 12. `ia.ts`: tiempo límite, 2 reintentos con backoff + jitter, circuit breaker.
- [ ] 13. Tests: aislamiento A/B (R10), errores + rastreo (R16–R17), corte de IA (R22).
- [ ] 14. Secretos con `wrangler secret put` (los teclea Eddy o se generan; nunca en chat). Listar Workers de la cuenta, luego `wrangler deploy`.

## Subagente D — Revisor (no escribe código)
- [ ] 15. Demostración forzada: `init.sh` verde, todos los tests, `/salud` OK en la liga pública, semilla visible en `dev` y `main`.
- [ ] 16. Revisar que ningún archivo tenga secretos y que cada consulta pase por `porNegocio`.

## Cierre
- [ ] 17. PR `t-010-cimientos` → `main`. `features.json`: T-010 done; T-020, T-021, T-030 desbloqueadas.
- [ ] 18. `progress/history.md` + aviso en `docs/arranque-equipo.md` de que ya se puede programar.
