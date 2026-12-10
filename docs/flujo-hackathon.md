# Flujo del día del hackathon

Prioridad: **velocidad sin perder calidad**. Cada paso deja un archivo; nada vive solo en el chat.

| # | Paso | Qué hago yo (Claude) | Qué entrega | Skill / herramienta |
|---|---|---|---|---|
| 1 | **Input** | Leo la grabación/transcripción de Wispr Flow (puedo leerla directo con el conector de Wispr Flow si está en tus notas, o pégala) | `progress/current.md` con tema y reto | Conector Wispr Flow |
| 2 | **Plan breve** | Qué se hace en cada etapa + cómo gana dinero el producto (quién paga, por qué, cuánto) | `specs/00-plan.md` (1 página) | — |
| 3 | **Referencias** | Te muestro referencias según lo que vamos a hacer y por cada una pregunto *qué quieres sacar de ella* | `referencias/*/elegidas.md` | Chrome (screenshots) |
| 4 | **Preguntas** | **5 preguntas por tema** (tipografía, color, animación, texto animado, loader): `investigacion/00-preguntas-clave.md` | respuestas en `design-system/decisiones.md` | En el chat, un tema a la vez |
| 5 | **Design system** | Plasmo todo: colores, tipografías, espacios, radios, sombras, componentes, recursos | `design-system/` + artifact Design System en claude.ai | Artifact "Design System" de Claude + `investigacion/` |
| 6 | **Componentes + loader** | Lenguaje de movimiento (entradas/salidas con el mismo propósito, no iguales), botones, navegación, loader temático | `design-system/componentes.md` + demo | `docs/principios-diseno.md` |
| 7 | **Plan de construcción** | Specs EARS por módulo, reparto Eddy/Diego en `features.json` | `specs/<modulo>/` | `writing-plans` (versión corta) |
| 8 | **Construcción** | Web, panel, api-interna, api-clientes. Subagentes en paralelo para módulos independientes. Verificación visual móvil + escritorio | `apps/*` desplegado en Cloudflare | `dispatching-parallel-agents`, `playwright-cli`, `systematic-debugging` |
| 9 | **Video** | Guion de pitch → voz IQUORA → motion graphics + demo del panel (`docs/video.md`) | MP4 final | `skill-circuito-animado` |

## Reglas de tiempo
- **Son 2 días** (horas exactas por confirmar):
  - **Día 1, mañana:** pasos 1–5 (input, plan, referencias, preguntas, design system). Diego arranca base de datos y backends en paralelo.
  - **Día 1, tarde:** componentes, loader, specs y primera versión web + panel publicada. Cerrar el día con algo que ya funcione.
  - **Día 2, mañana:** terminar e iterar; guion del pitch aprobado; congelar funciones a mediodía.
  - **Día 2, tarde:** grabar el panel, video, pruebas en celular, entrega con margen.
- 5 preguntas por tema, un tema a la vez. Si no respondes algo, elijo lo recomendado y lo digo.
- Paralelo desde el paso 7: Diego arranca backends mientras Eddy y yo cerramos web/panel.
- Cada 90 min o al pasar ~40% de contexto: `bash closure.sh` → `/clear` → handoff.
