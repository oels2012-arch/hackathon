# Auditoría de skills para el hackathon

Criterio: ¿acelera el flujo de `docs/flujo-hackathon.md` sin bajar la calidad? (filtro 3R de tu guía: repetible, requisito, repartible).

## Recomendadas — por etapa
| Etapa | Skill | Qué hace (1 línea) | ¿Aprenderla? |
|---|---|---|---|
| 3 Referencias | `claude-in-chrome` / `playwright-cli` | Abrir las webs de referencia, tomar screenshots y grabar GIFs para comentarlas juntos | No — la opero yo |
| 5 Design system | Artifact **"Design System"** (claude.ai) | Página navegable con tokens, tipografías, componentes y recursos | Sí, solo verla — es donde vas a revisar el resultado |
| 8 Construcción | `superpowers-dispatching-parallel-agents` | Lanzar subagentes en paralelo en tareas independientes (web / panel / APIs) | No |
| 8 Construcción | `superpowers-systematic-debugging` | Encontrar la causa real de un bug antes de parchar | No |
| 8 Verificación | `playwright-cuando-usarlo` + `playwright-cli` | Decide qué navegador usar y toma screenshots en móvil/escritorio, revisa consola | No |
| 8 Verificación | `superpowers-verification-before-completion` | "Evidencia antes de decir listo" — coincide con tu *demostración forzada* | No |
| 9 Video | `skill-circuito-animado` | Motion graphics en Remotion con voz, música y SFX (estilo SaaS launch) | Ya la conoces |
| Contexto | `context7` | Documentación actual de librerías (GSAP, Hono, Neon, Wrangler) | No |

## Superpowers — evaluación a detalle
| Parte | Veredicto | Por qué |
|---|---|---|
| `brainstorming` | **Adaptar (versión corta)** | Sus preguntas de a una y "2–3 enfoques" ayudan, pero su compuerta dura (diseño aprobado por secciones + doc + commit + revisión) es lenta. Tu flujo (referencias → preguntas → design system) ya cubre ese papel. **Manda tu flujo.** |
| `writing-plans` | **Adaptar** | Útil para el paso 7, pero escribe planes enormes con código completo y TDD por tarea. Usamos su estructura (archivos + tareas atómicas) en formato `specs/` EARS de tu harness, de 1 página por módulo. |
| `subagent-driven-development` | **Usar con recorte** | Subagente limpio por tarea = tu "Implementer con 0% de contexto". Pero hace **dos revisiones por tarea** (spec + calidad): lo reducimos a una revisión por módulo. |
| `dispatching-parallel-agents` | **Usar** | Es la mayor ganancia de velocidad: web, panel y backends en paralelo. |
| `systematic-debugging` | **Usar** | Evita parches a ciegas que cuestan más tiempo. |
| `verification-before-completion` | **Usar** | Idéntico a tu Reviewer con demostración forzada. |
| `test-driven-development` | **Solo en lógica crítica** | TDD estricto (test primero en todo) es lento para UI y animación. Lo aplicamos solo a: cobros, permisos, separación de datos entre backends. |
| `using-git-worktrees` | **Descartar** | Aislamiento por ramas/worktrees: útil en equipos grandes; con 2 personas y carpetas separadas por app agrega fricción. |
| `executing-plans` | **Descartar** | Es para ejecutar en otra sesión; trabajamos en la misma. |
| `requesting-code-review` / `receiving-code-review` | **Descartar** (salvo 1 revisión final) | Ceremonia de PRs; no hay tiempo ni revisores externos. |
| `finishing-a-development-branch` | **Descartar** | Flujos de merge/PR; `closure.sh` ya cubre el cierre. |
| `writing-skills` | **Descartar** | No vamos a crear skills mañana. |
| `using-superpowers` | **Descartar su regla "1% = invoca la skill"** | Obliga a cargar skills antes de cualquier respuesta: gasta contexto y tiempo. Choca con tu regla de "menos es más" y "contexto < 40%". |

**Choques con tu flujo y quién manda:**
1. *Brainstorming exige aprobar un spec de diseño antes de tocar nada* vs. tu flujo de *referencias primero* → **manda tu flujo**: las referencias y el design system SON el diseño aprobado.
2. *Superpowers dice que sus skills mandan sobre el comportamiento por defecto* → sus propias reglas dicen que **las instrucciones del usuario (AGENTS.md) mandan sobre ellas**. Ya lo dejamos escrito en `AGENTS.md`.
3. *TDD en todo* vs. *velocidad* → **manda la velocidad**: tests solo donde un error cuesta dinero o seguridad; la UI se verifica con screenshots.
4. *Dos revisiones por tarea* vs. *tiempo* → una revisión por módulo + una revisión final con el checklist de `principios-diseno.md`.

## Descartadas (no aportan a este hackathon)
- **`ui-ux-pro-max` y `frontend-design` — eliminadas el 2026-12-10 por decisión de Eddy** (mala calidad). Quedan copias de `frontend-design` sincronizadas desde claude.ai y dentro de `claudekit-skills`; está prohibido usarlas.
- `21st-ui-review`, `21st-ui-explore`, `21st-ui-build` — la de revisión no elige componentes nuevos, pero sí marca como defecto no reutilizar los existentes y empuja a uniformar letra, esquinas y espacios. Cae en lo que Eddy no quiere.
- `skill-edicion-video-typegreen` — es para video grabado; el video del hackathon es con Circuito Animado.
- `ads`, `ads-*` (auditorías de campañas pagadas) y agentes `audit-*`, `copy-writer`, `creative-strategist`, `visual-designer`, `format-adapter` — son de publicidad, no de construcción. *Excepción:* `ads-landing` puede servir 5 min al final para revisar la web como página de conversión.
- `forja` — chatbots de su propio CLI; solo si el reto es literalmente un chatbot por giro de negocio.
- `21st-registry`, `21st-design-sync` — publicar componentes/temas en 21st; no aporta al entregable.
- `playwright-component-testing`, `playwright-trace` — pruebas profundas; excesivo para el tiempo.
- `pro-ads-studio`, `motion-graphics-producer`, `vox-motion-graphics` — se solapan con `skill-circuito-animado`, que ya está probada con casos de éxito.
- `claudekit-skills` (colección en `~/.claude/skills`) — redundante con lo anterior.
- `skill-presupuesto-maestro`, `skill-contenidos-exhibete`, `humanizer` — fuera del alcance (humanizer quizá para pulir textos de la web, opcional).
- Docs/Sheets/Slides/Gamma/Canva — solo si el hackathon pide un deck; entonces el Artifact "Slides".

## Lista final
**Usar:** flujo propio (AGENTS.md) → Chrome/Playwright → Design System de Claude → agentes en paralelo → `systematic-debugging` → `verification-before-completion` → `skill-circuito-animado`.
**Usar recortadas:** `brainstorming`, `writing-plans`, `subagent-driven-development`, `test-driven-development`.
**Descartar:** el resto.
