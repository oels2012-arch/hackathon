# Traspaso — sesión "panel cliente" (Eddy) · 11 dic noche

Carpeta: `~/deskathon-wt/panel`, rama `t-030-panel`. Regla: todo lo que funcione → `git rebase origin/main` + `init.sh` verde + `git push origin HEAD:main`.
Publicado: https://deskathon-panel.deskathon-clientes.workers.dev (Worker `deskathon-panel`, cuenta Deskathon clientes `b6eb66af…`; `npx vite build && npx wrangler deploy` desde `apps/panel`).

## Lo que ya existe
- Panel en `apps/panel/src`: orbe + 4 esquinas (Agenda, Clientes, **Reagendamiento**, Ventas), vistas, respuesta (cifra con estrella / gráfica / tabla), aviso de reagendamiento, modo día/noche, tokens en `src/estilo/tokens.css` (colores del logo, mínimo 16 px). Datos de EJEMPLO en el navegador (`src/datos/ejemplo.ts`, interfaz `src/datos/fuente.ts`).
- Asistente ElevenLabs `agent_2801m9kr7mgheqrvwst1360z4yk8` (voz "voz de ventas IQUORA" `5Fn67DOUB7bmJYb8tMaH`, LLM claude-haiku-5-5, es, público). Client tools: `responder_en_pantalla`, `mostrar_vista`, `contestar_reagendamiento` (ids tool_8701m9kr7…, tool_7601m9kr7…, tool_4001m9kr8…). Variables dinámicas: negocio, dueno, hoy, clientes, personas, persona, servicios, equipo, catalogo. Núcleo en `src/asistente/useAsistente.ts` (voz = sesión webrtc; texto = sesión textOnly; respaldo local sin red). A la voz se le mandan montos YA en pesos (con centavos se equivocaba).
- Diego (rama t-100-back, ya en main) hizo TODO el back: `/alta*` (4 herramientas del modo alta + Lector), `/panel/datos` y vistas (`apps/shared/src/panel.ts`), llenahuecos sin IA. Notas y pendientes suyos en `progress/current.md` ("Back de Diego unificado").

## Decisiones de Eddy (11 dic)
- El **alta la hace Eddy** (pantalla `apps/panel/src/alta/` + modo alta del asistente), usando el back de Diego. Hacerla con **un subagente** con contexto limpio.
- En el panel se dice **Reagendamiento**.
- Voz: **oír con Whisper** ("Wispr" = Whisper) y **contestar con la voz IQUORA**. Todo en la nube (funciona con la compu apagada).
- Las tipografías actuales (Archivo Black + Archivo) **no le gustan** con el diseño.
- No se nota que el orbe escucha ni que se mueve; **tarda mucho en cargar**.
- Las respuestas deben salir **como video de motion graphics**: gráficas y textos se arman en pantalla con animaciones de entrada (referencias: la estrellita y los ojos que mandó; logo en `design-system/recursos/logo-elegido.pdf`).

## Qué sigue (en orden)
1. **Alta por subagente** (lanzar primero, en segundo plano, carril SOLO `apps/panel/src/alta/` + herramientas del modo alta en ElevenLabs). Brief: leer `apps/shared/src/alta.ts`, rutas `/alta*` de `apps/shared/src/rutas.ts`, `db/clientes/MAPEO.md`; pantalla voz/texto con el mismo orbe y `useAsistente` (modo alta), subir archivo (JSON base64), mostrar lo que el Lector leyó, preguntar solo lo que falta, publicar. Contestar la duda de Diego: agregar herramienta `avanzar`/`publicar` al modo alta. Spec corta en `specs/T-021/` y DETENERSE a que Eddy apruebe antes de programar. Capturas 390/1440.
2. **Oído con Whisper en la nube**: Workers AI `@cf/openai/whisper-large-v3-turbo` (cuenta Deskathon clientes) detrás de una ruta del Worker `deskathon-panel` (convertirlo de solo-assets a Worker con `main` + binding `AI`; ver docs con Context7). El micrófono graba → Whisper → texto → `sendUserMessage` en la sesión de VOZ de ElevenLabs con el micrófono silenciado (`setMicMuted(true)`), así el asistente contesta HABLANDO con IQUORA y llama las mismas herramientas. Medir el tiempo total y reportarlo.
3. **Que se vea que escucha**: el orbe reacciona al volumen del micrófono (AnalyserNode propio, no solo el de ElevenLabs), anillo/ondas de "te escucho", texto en vivo de lo que dijo. **Carga rápida**: medir con Playwright (LCP) y bajar el JS (el bundle trae zod+shared completos, 360 KB); partículas con menos puntos en celular.
4. **Respuestas tipo motion graphics**: coreografía por escena (título entra por palabras, cifra cuenta, estrella gira y se arma, barras crecen en secuencia, tabla entra fila por fila, salida antes de la siguiente respuesta). Ritmo medio, `prefers-reduced-motion` = solo fundido. Ver `investigacion/03-animacion.md` y `04-animacion-tipografia.md`.
5. **Tipografía**: proponer a Eddy 3 parejas (titular + texto) que combinen con el logo (Archivo Black en la marca) en un artifact para elegir; prohibidas Inter, Roboto, Arial, Helvetica, Open Sans, Lato, Montserrat, Poppins, Space Grotesk, system-ui. Aplicar la elegida solo en `tokens.css`.
6. **Conectar datos reales**: cambiar `fuente.ts` a la API (`/panel/datos`, vistas de `apps/shared/src/panel.ts`, llenahuecos de Diego) con interruptor `VITE_DATOS`; los datos de ejemplo quedan para la demo.
7. Loader (respuestas ya decididas: é-reloj gira manecillas, partículas llegan y arman el orbe, abre los ojos, ~2 s). Candado de dominio del agente en ElevenLabs. Contestar a Diego los 5 puntos de contrato de `apps/shared` (necesitan el sí de Eddy).
