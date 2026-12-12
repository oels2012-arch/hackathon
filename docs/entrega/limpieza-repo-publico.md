# T-080 · Limpieza para el repo público (borrador de Diego, 11 dic noche)

El repo de entrega **nace nuevo y sin historial**: se copia una foto del código de `main` (no se hace público este repo).
Nadie crea el repo público ni lo publica sin el sí de Eddy y Diego.

## Escaneo de llaves (hecho, 11 dic 21:25)
- `gitleaks git` sobre 193 commits: 12 hallazgos, **todos secretos de prueba dentro de tests**
  (`SESSION_SECRET`, `SESSION_SECRET_INTERNO`, `SECRETO_PASARELA` en `apps/*/test/`). Ninguna llave real.
- `gitleaks dir` sobre la carpeta: 4 hallazgos, los mismos (tests).
- Coincide con la revisión de Eddy: "sin llaves reales, solo de prueba".

## Qué va
`apps/` (sin `node_modules`, sin `.dev.vars`), `db/`, `adr/`, `PRODUCT.md`, `DESIGN.md` (sin estrategia),
`design-system/` (tokens y recursos), `package.json`, `package-lock.json`, `tsconfig.base.json`, `init.sh`,
`docs/entrega/README-publico.md` → como `README.md`, `LICENSE` (decidir cuál).

## Qué NO va
| Qué | Por qué |
|---|---|
| `progress/`, `features.json`, `specs/`, `AGENTS.md`, `CLAUDE.md`, `closure.sh`, `.claude/` | Arnés interno y bitácora del equipo |
| `investigacion/`, `referencias/`, `docs/` (salvo entrega) | Estrategia, precios, benchmark, análisis de competencia |
| `seguridad/`, `docs/seguridad-plataforma.md`, `docs/autoataques.md` | Mapa de huecos abiertos: es guía para atacarnos |
| `docs/llaves-diego.md`, `docs/stack.md` | Nombres de llaves, cuentas y proyectos |
| `scripts/revisar-carril.sh`, `tests/e2e` (revisar) | Herramientas internas |

## Qué se reemplaza en lo que sí va
- `account_id` en los 6 `wrangler.jsonc` (`b6eb66af…`, `528eeef1…`) → `"<TU_ACCOUNT_ID>"` con nota en el README.
- ID del agente de ElevenLabs en `apps/panel/src/asistente/useAsistente.ts:15` → solo `VITE_ELEVENLABS_AGENTE`, sin valor por defecto.
  (Y antes de publicar: candado del agente — pase firmado o dominios permitidos + tope de minutos; ver S44/A46.)
- READMEs de `apps/*` que mencionan cuentas o IDs: revisar con `grep -rE "b6eb66af|528eeef1|agent_2801"`.
- Correos personales y nombres de usuario de GitHub: `grep -rE "@gmail|gorra2451"` debe dar 0.

## Pasos (los corre quien tenga el sí)
1. `git archive main | tar -x -C ~/yakedo-entrega` (foto sin historial).
2. Borrar lo de "Qué NO va"; aplicar los reemplazos; mover `docs/entrega/README-publico.md` a `README.md`.
3. `npm install && bash init.sh` dentro de la copia: debe quedar verde (si `init.sh` se fue, `npm test` por app).
4. `gitleaks dir --redact .` y los 3 `grep` de arriba: 0 hallazgos fuera de tests.
5. `git init` + primer commit + repo nuevo **con el sí de los dos**.

## Después de presentar (de docs/seguridad-plataforma.md, punto 10)
Cambiar todas las llaves usadas en el evento, apagar `DEMO` y con eso se cierra el localhost que aún deja pasar `base/cors.ts`.
