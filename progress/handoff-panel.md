# Traspaso — sesión "panel cliente" (Eddy) · 11 dic, madrugada

Carpeta `~/deskathon-wt/panel` (rama `t-030-panel`). Regla: lo que funcione → `git pull --rebase origin main`, `bash init.sh` VERDE (leer el texto; si solo falla api-interna por tiempo, repetir) → `git push origin HEAD:main`.
Publicado: https://deskathon-panel.deskathon-clientes.workers.dev · demos **/gratis** y **/pro** (mismo código con interruptor). Worker `deskathon-panel`, cuenta Deskathon Clientes `b6eb66af2e1bdaddd253ba9609509403`.

## Decisiones vigentes (no re-discutir)
- Planes finales: `adr/0008-planes-finales.md` (Gratis $0 sin IA ni voz · Prueba Pro 14 días con tarjeta · Pro $349 · Negocio $899 con chatbot y sucursales). Precios con IVA; margen ≥ 90% de lo limpio.
- Producción: Whisper (Cloudflare) → GLM 5.3 por OpenRouter (Haiku 5.5 respaldo) → voz IQUORA ElevenLabs. Demo Pro usa el agente ElevenLabs `agent_2801m9kr7mgheqrvwst1360z4yk8` con tope $20 USD. Medido: agente de voz ≈ $0.68 MXN por pregunta hablada; texto ≈ $0.08.
- Gratis: oído del navegador + Whisper de respaldo (tope 3 min/día por negocio y global = cuota gratis), contesta escrito con la misma calidad visual. Pro siempre contesta HABLANDO (también si escribes).
- En pantalla: "Actualizar lista de espera" (nunca "huecos"). Aviso: "Toño quedó libre mañana a las 4 pm. Luis está en lista de espera. ¿Se lo doy?".
- AssemblyAI: después del hackathon.
- Composio NO avisa mensajes entrantes → recibir con webhook de Meta (montado). Meta app tarda días: en la demo solo flujo.

## En curso
- Agente de DISEÑO (lanzado): 15 cambios A–O de Eddy (botones laterales solo ícono, menú liquid glass sin círculos, orbe más grande que reacciona al mouse y a la voz, logo con manos, fondo de partículas diminutas, histórico sin botón, caja minimalista con escalera, aviso corto en voz, sin cards, Safari 100dvh, loader é-reloj, armado tipo motion graphics, "ventas de ayer" de punta a punta, Pro siempre con voz). Publica al final y deja capturas `progress/capturas/t038-*`.

- **T-039 orbe + voz + Safari (hecho, en main):** tocar el orbe (clic/Enter/Espacio) = hablar al instante (/pro agente ElevenLabs, /gratis oído del navegador); las secciones se abren con el botón de cuadritos a la izquierda de la caja. Partículas siguen el volumen real (micrófono y voz grabada), bajito; reduced motion = solo brillo. Safari: un solo AudioContext desbloqueado dentro del toque (`voz/desbloquear.ts`), 100vh de respaldo, sin zoom al enfocar la caja. Capturas `progress/capturas/t039-<nav>-<demo>-<pantalla>-<ancho>.png`. NO publicado en Cloudflare (no hay script de deploy del panel). Sin verificar: iPhone real, micrófono real, voz de ElevenLabs (bloqueada en las pruebas para no gastar). Pendiente ajeno: `<p class="barra__plan">` contiene el `<div>` de ContadorGasto (aviso de HTML inválido en /pro).

## Pendientes
1. **Llaves (Eddy):** Stripe nuevo y aislado de Typegreen (`sk_test`, `pk_test`), OpenRouter (asistente $10, lector $5), ElevenLabs. Secretas en `~/.deskathon-secretos/*.env` con `! (printf 'NOMBRE='; pbpaste; echo) > archivo`; `VITE_STRIPE_PK` en `apps/panel/.env`.
2. **Infraestructura** (mensaje ya dado a Eddy): subir llaves, webhook Stripe, migraciones en main, publicar api-clientes, GLM 5.3 + respaldo, Custom LLM de ElevenLabs por la pasarela.
3. **Onboarding con IA** (Eddy lo pidió): general → particular según giro, ~8 preguntas que se acortan, preguntar cómo cobra y sucursales, detectar dolores y funciones deseadas de forma indirecta, cierre "¿algo más que debamos saber?". Base: `specs/T-021/prompt-modo-alta.md`. Las preguntas nuevas necesitan campos de Diego.
4. Tipografía: 3 opciones retrofuturistas en https://claude.ai/artifact/4gEGWkZagV3dxtSUWgw2YP — falta que Eddy elija; aplicar solo en `--letra-*` de `apps/panel/src/estilo/tokens.css`.
5. Cadena propia de voz para producción (después de la entrega si no da tiempo).
