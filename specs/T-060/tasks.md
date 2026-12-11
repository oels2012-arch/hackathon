# Tareas — T-060 Operación interna

Rama: `t-060-interno` (worktree `~/deskathon-wt/interno`). Subagentes con contexto limpio, cada uno en su carril. Sin red: todo con PGlite y puertos simulados.
Espera T-010 (puertos, rastreo, errores, sesión, `aplicar.mjs`). Prioridad 🟢: si el tiempo aprieta se recorta primero (plan: "si nos atrasamos").

## A — Contrato y firma (carril: `apps/shared/src/avisos.ts`, `firma.ts`, `vistas-internas.ts`) — se puede empezar ya, sin BD
- [ ] 1. `avisos.ts`: unión discriminada de los 4 tipos, `.strict()`, constantes.
- [ ] 2. `firma.ts` (firmar/verificar, tiempo constante) + tests: firma buena, firma mala, marca vieja, marca del futuro, cuerpo alterado.
- [ ] 3. `vistas-internas.ts`: forma de resumen, por día, por negocio.
- [ ] ⏸ Pausa: forma del aviso y de las métricas con el sí de Eddy y Diego.

## B — Base interna (carril: `db/interno/`, `db/aplicar.mjs` solo para leer esa carpeta)
- [ ] 4. `0601_eventos.sql`: tablas, checks, índices.
- [ ] 5. Semilla idempotente (El Güero + unos días de eventos). Correr dos veces: sin duplicados.
- [ ] 6. Test de esquema: ninguna columna personal en `information_schema`.

## C — api-interna (carril: `apps/api-interna/`)
- [ ] 7. Esqueleto Hono con puertos por contexto, rastreo, errores, `/salud`, `wrangler.jsonc` con la cuenta Interno.
- [ ] 8. `POST /avisos` en el orden de chequeos del diseño; guardar en transacción con UPSERT de `metrica_dia`.
- [ ] 9. Sesión interna (cookie, rol `interno`) y `/sesion/demo`.
- [ ] 10. Métricas: `/metricas/resumen`, `/por-dia`, `/por-negocio`, `/negocios` con rango.
- [ ] 11. Tests: firma mala (R6), marca vieja (R7), repetido (R8), dato personal (R14), rango inválido (R19), sin sesión (R20), sesión de dueño rechazada (R21).

## D — Emisor en api-clientes (carril: solo `apps/api-clientes/src/base/aviso.ts` + tabla `aviso_pendiente`)
- [ ] 12. Puerto `AvisoInterno` (versión simulada firma y llama a `app.request`) + reintentos + cola.
- [ ] 13. Test: api-interna caída → reservar responde igual y el aviso queda pendiente; al volver, se entrega una vez.
- [ ] 14. Test de aislamiento: grep del código (R23) y dos PGlite (R24).
- [ ] ⏸ Los puntos de disparo (T-020, T-021, T-040) los conecta el dueño de cada cajón con una línea; aquí solo se entrega el emisor.

## E — Revisor (no escribe código)
- [ ] 15. `init.sh` verde; todos los tests; revisar que ningún archivo tenga secretos y que ninguna ruta de interna escriba en clientes.
- [ ] 16. Probar a mano con `curl` en local: aviso bueno, firma mala, repetido, viejo.

## Cierre
- [ ] 17. PR → `main`. `features.json`: T-060 done. `progress/history.md`.
