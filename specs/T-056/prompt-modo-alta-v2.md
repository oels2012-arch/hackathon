# T-056 · Modo alta v2 (12 dic): una pregunta a la vez, sin adelantarse, sin repetir

Queja de Eddy: el onboarding con IA repite cosas, avanza solo y anticipa respuestas.

## Dónde vive el prompt
El prompt del modo alta NO está en la config del agente de ElevenLabs: va como override desde el panel
(`promptAlta()` en `apps/panel/src/pendientes/altaIA.ts`, override `agent.prompt.prompt` + `first_message`, ya habilitados).
Ya quedó cambiado en el código. No hay que tocar el prompt del agente.

## Qué cambió en el prompt
- Regla de oro: UNA sola pregunta por turno y esperar. Prohibido suponer, sugerir o adelantar la respuesta.
- Solo se guarda lo que el dueño dijo de verdad en su último mensaje.
- Ya no repite la respuesta en voz alta (la pantalla la muestra): confirma con 2 palabras y sigue.
- No repite el saludo ni vuelve a preguntar lo ya guardado.
- La herramienta, al guardar, ya solo dice LA siguiente pregunta (antes listaba todas y la IA se adelantaba).
- Al volver a abrir la plática (se colgó por silencio, o cambió de voz a texto) el saludo ya no dice "¡Hola!" otra vez: "Seguimos. <pregunta>".

## Candados en el código (aunque la IA se equivoque)
- `guardar_respuesta` no guarda si el dueño no ha dicho nada, o si lo que quiere guardar no sale de lo que dijo.
  Responde a la IA "No se guardó: el dueño todavía no lo ha dicho. Pregunta X una sola vez y espera".
- No re-guarda lo mismo dos veces ("Ya estaba guardado: no lo repitas").
- `para_despues` solo si el dueño lo pidió (o lo tocó en pantalla). `pedir_archivo` solo para la pregunta en turno.
- `terminar` no cierra mientras falte algo, salvo que el dueño pida parar.
- Pruebas: `apps/panel/test/t056-no-avanza-solo.test.ts`.

## Recomendación para el ORQUESTADOR (config del agente, no la cambié)
En `agent_2801m9kr7mgheqrvwst1360z4yk8` → `conversation_config.turn` hoy está:
`turn_eagerness: "eager"` y `speculative_turn: true`. Con eso el agente contesta en cuanto el dueño hace una pausa
corta: se siente como que "avanza solo" y "adelanta la respuesta" (le corta a media frase).
Sugerido: `turn_eagerness: "patient"` y `speculative_turn: false`. Ojo: es la misma config del asistente del panel
(también lo hace más paciente ahí). `turn_timeout: -1` y `silence_end_call_timeout: -1` ya están bien (no habla solo).

## Orbe sin marco (pendiente 2) — parche listo, NO aplicado (es carril orbe/ y estilo/)
Causa medida: el lienzo del orbe mide justo lo que la caja; al escuchar/hablar la ola lleva las partículas hasta
~105 px de radio con caja de 101 px (390 px de ancho) → se cortan en la orilla del lienzo (se ve un "marco" plano).
No se puede arreglar solo con CSS del onboarding (el dibujo escala con la caja). Parche: `specs/T-056/orbe-sin-marco.patch`
(`git apply`): el lienzo siempre 160 % de la caja (−30 % por lado) y se dibuja con ese margen. Probado: 0 píxeles en
la orilla. Capturas: `progress/capturas/onboarding-v2-voz-*.png` (sin parche, cortado) y
`onboarding-v2-con-parche-orbe-voz-*.png` (con parche, libre). Afecta también al orbe del panel (para bien).

## Voz del navegador (encargo extra)
- Quitada por completo de `apps/panel/src/alta/useVozPlatica.ts`: si no hay audio IQUORA, la frase queda solo en pantalla.
- /decir NO rechaza "¡" (test t053 + 200 audio/mpeg en deskathon-panel y deskathon-panel-demo; la 2.ª vez `x-cache: hit`).
- Causa: una sola falla de /decir (p. ej. la 1.ª vez sin caché, con 3–4 frases pedidas a la vez a ElevenLabs) prendía
  `ttsRoto` para TODA la plática → todo lo demás sonaba con el navegador. En local (vite) /decir no existe (404) → igual.
- Arreglo: /decir de una en una, tope 15 s, un reintento; la voz IQUORA solo se da por perdida tras 3 fallas seguidas.
- Pendiente fuera de mi carril: `vite.config.ts` sin proxy de /decir (en local no hay voz IQUORA, ahora queda en silencio).
