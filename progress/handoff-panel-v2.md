# Handoff panel demo · v2 (12 dic 2026, tarde)

Estado: todo en `main` (16b4490) y publicado en https://deskathon-panel-demo.deskathon-clientes.workers.dev/pro (worker `deskathon-panel-demo`, cuenta Clientes b6eb66af…). `deskathon-panel` = ENSAYO (mismo código; probar ahí antes de publicar en panel-demo, que ve el jurado). La web (`deskathon-web`) ya manda "Pruébalo gratis" a panel-demo/pro.
Reglas firmes nuevas: SIN 3D/Three.js (memoria `sin-3d-en-panel`); texto palabra por palabra; sin cards/círculos/cajas; colores por tokens; orbe = protagonista.
Agente ElevenLabs `agent_2801m9kr7mgheqrvwst1360z4yk8` (voz IQUORA 5Fn67DOUB7bmJYb8tMaH, LLM por pasarela). Respaldos de su config en `~/.deskathon-respaldos/elevenlabs/`. Llave en `/Users/eddy/deskathon/.llaves.env` (nunca imprimir). Plan Creator con créditos.
Pruebas Playwright: chromium `~/Library/Caches/ms-playwright/chromium_headless_shell-1255/...`, webkit `webkit-2388/pw_run.sh`; bloquear elevenlabs en capturas.

## Pendientes de Eddy (en orden sugerido)
1. **Onboarding con IA** (pendientes/useAltaIA.ts, altaIA.ts, prompt modo alta): repite cosas, avanza solo y anticipa respuestas → una pregunta a la vez, esperar respuesta real, no inventar ni adelantar, no repetir lo ya dicho.
2. **Orbe en el onboarding**: tiene un marco que recorta las partículas → espacio libre total, sin marco.
3. **Orbe al hablar**: se pone opaco → debe brillar; partículas que se muevan con el sonido (claramente).
4. **Orbe protagonista que explica**: al presentar info se hace chico, SE MUEVE por la pantalla, se pone al lado del dato que explica, lo "selecciona" y lo resalta con color mientras lo dice; las palabras que dice aparecen en pantalla armándose palabra por palabra (karaoke) con componentes UI/UX claros.
5. **Armado smooth y claro**: sin trabones; sin sombras/degradados que se corten con los colores (todo integrado y suave).
6. **Más variedad** en cómo se muestran los datos (no siempre el mismo formato).
7. **Ediciones en vivo**: al pedir un cambio, abrir una ventana emergente (vidrio del color de la sección) donde se ve la sección editándose en tiempo real, rápido.
8. **Conexiones**: si preguntan por WhatsApp/Instagram → "Próximamente podrás conectar WhatsApp e Instagram" y mostrar las dos ventanas emergentes con los logos reales como protagonistas.
9. **Cada pregunta = protagonismo en pantalla** de lo que se preguntó; no responder con finanzas a todo: contestar lo que realmente se preguntó (revisar enrutamiento en App.tsx `preguntar`, catálogo y prompt).
10. **Saludo inicial**: esperar un momento y decir una frase de presentación para quien nunca ha usado la app (qué es y qué puede pedirle), no una pregunta directa.
11. Trabones ocasionales: medir y quitar (fps en cambios de sección y respuestas).
Hecho hoy (no rehacer): Reagendar ya no se sale; 3D eliminado; aviso compacto en móvil; configurar/registrar ventas; onboarding IA texto/voz; gastos/margen; tablas vivas; marco vidrio iPhone.
