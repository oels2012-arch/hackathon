# T-030 · Panel del cliente — Tareas

| # | Tarea | Requisitos | Depende de | Prueba |
|---|---|---|---|---|
| 1 | Formas de datos de las 4 vistas y de `respuesta.datos` en `apps/shared/src/vistas.ts` + tests | R11–R14, R23 | **sí de Diego** | tests shared |
| 2 | Esqueleto Vite + React en `apps/panel` (rutas, sesión demo, cliente API, tokens provisionales) | R4, R31 | — | typecheck + build |
| 3 | Orbe + 4 esquinas + barra inferior móvil + Tab/Escape + reduced motion | R6–R10 | 2 | screenshots 390/1440 |
| 4 | Datos de ejemplo validados con los esquemas (interruptor `VITE_DATOS`) | R16 | 1 | test |
| 5 | Vistas: Agenda, Clientes, Lista de espera, Ventas (cifra/gráfica protagonista + frase) | R11–R16, R1–R3 | 3, 4 | screenshots |
| 6 | Cajón `panel/`: `GET /panel/vistas/:vista` con `porNegocio` | R28, R30 | 1, T-020, T-040 | test aislamiento |
| 7 | Cajón `panel/`: `POST /panel/preguntar` (catálogo + Claude tool use + plantillas de frase) | R17, R19–R21, R23, R29 | 1, 6 | tests catálogo y fuera de catálogo |
| 8 | Vista "respuesta" (cifra, gráfica, lista) + estados del orbe | R17, R22 | 5, 7 | screenshots |
| 9 | Voz (ElevenLabs client tool o plan B dictado) | R18 | 8, adr/0003 | prueba manual grabada |
| 10 | Aviso del llenahuecos (sondeo, Sí/No, aria-live) | R24–R27 | T-040 (forma de oferta) | screenshots + Tab |
| 11 | Loader (tras las 5 preguntas) | R5 | design system | screenshot |
| 12 | Cambiar tokens provisionales por `design-system/tokens.css` | R31 | design system | screenshots |
| 13 | Test "sin palabras de giro en el código" | R2 | 5 | test |
| 14 | Publicar `deskathon-panel` (whoami + listar Workers antes) y evidencia en `progress/` | R32 | todo | URL + screenshots |

Orden: 2 → 3 → 4 → 5 (sin esperar a nadie) · 1 en cuanto Diego diga sí · 6–8 cuando haya `cita` · 10 cuando haya `oferta` · 11–12 cuando la sesión web entregue tokens.
