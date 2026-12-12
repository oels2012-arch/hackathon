# Requerimientos — T-021 · Pantalla del alta platicada (front + modo alta del asistente)
Formato EARS. El back (`/alta*`, Lector, `crear_negocio_alta`, `publicar_alta`) ya es de Diego: aquí solo se usa.
Carril: `apps/panel/src/alta/` + modo alta del asistente (`apps/panel/src/asistente/`, herramientas del agente
`agent_2801m9kr7mgheqrvwst1360z4yk8` en ElevenLabs, voz IQUORA `5Fn67DOUB7bmJYb8tMaH`).

## Entrar y hablar
- R1. Cuando un dueño nuevo abre `/alta` sin sesión, el sistema debe pedir solo el nombre del negocio y llamar `POST /alta` (crea negocio sin publicar + sesión).
- R2. Cuando el dueño ya tiene alta abierta, el sistema debe leer `GET /alta` y retomar en el paso donde se quedó.
- R3. El sistema debe mostrar el mismo orbe del panel; al tocarlo, abre la voz (sesión de ElevenLabs en modo alta).
- R4. Mientras el alta está abierta, el sistema debe dejar cambiar a escritura en cualquier momento sin perder el avance (misma sesión si hay voz: `sendUserMessage`).
- R5. Si ElevenLabs o el micrófono fallan, entonces el sistema debe seguir por escritura usando `/alta/siguiente` como guion (el alta nunca se queda muda).

## Preguntar solo lo que falta
- R6. Cuando cambie el avance, el sistema debe pedir `GET /alta/siguiente` y mostrar/decir solo `pregunta.pregunta` (con `opciones` como botones si vienen).
- R7. Cuando el dueño responde, el sistema debe guardar con la herramienta de `responder_con` (`guardar_dato` o `aplicar_plantilla`) mandando `base` + respuesta y la `version` leída.
- R8. Si la API responde 409 (otro canal cambió el avance), entonces el sistema debe releer `GET /alta` y repetir la pregunta vigente, sin mostrar error técnico.
- R9. Cuando `accion` sea `avanzar` o `publicar`, el sistema debe ofrecer ese paso (botón y, con la propuesta P1, también por voz).

## Subir archivo y ver lo que leyó el Lector
- R10. Cuando el dueño elige un archivo (imagen, PDF, Excel, CSV, ≤ 10 MB), el sistema debe mandarlo a `POST /alta/archivos` como JSON `{nombre, contenido_base64}`.
- R11. Si el archivo pasa de 10 MB o no es de esos tipos, entonces el sistema debe decirlo en una frase antes de subir.
- R12. Mientras el Lector lee, el sistema debe mostrar el loader del orbe (no un spinner suelto).
- R13. Cuando llega `ArchivoSubido`, el sistema debe mostrar las `nuevas` propuestas como motion graphics: textos cortos tipo insight ("12 servicios · 3 barberos"), cifras que cuentan, nombres que entran uno a uno; nada de párrafos ni cards.
- R14. Cuando el dueño confirma, corrige o descarta propuestas, el sistema debe usar `POST /alta/propuestas` (en bloque: "Todo bien" confirma todas).
- R15. Si el archivo queda en `fallo` o tiene `filas_omitidas`, entonces el sistema debe mostrar `mensaje` en palabras simples y seguir preguntando.

## Publicar (lógica crítica)
- R16. Cuando `accion = publicar`, el sistema debe mostrar el resumen de `GET /alta/revision` y publicar solo tras un sí explícito (botón o voz).
- R17. Cuando `POST /alta/publicar` responde, el sistema debe mostrar la `liga` de reservas y llevar al panel.
- R18. Si publicar falla (faltantes, 409, sin sesión), entonces el sistema no debe mostrar "publicado" y debe volver a la pregunta que falta.

## Diseño y acceso
- R19. El sistema debe usar solo tokens de `apps/panel/src/estilo/tokens.css`, texto ≥ 16 px, tipografía del panel (nada genérico).
- R20. El sistema debe ser usable solo con Tab (foco visible) y, con `prefers-reduced-motion`, cambiar animaciones por fundidos.
- R21. El sistema debe diseñarse móvil primero (390 px) y verse bien en 1440 px.

## Criterio de término
- [ ] Alta de punta a punta (barbería) por texto y por voz, con una foto de lista de precios, hasta la liga publicada.
- [ ] Typecheck y tests del panel en verde; tests de publicar y de 409/sin sesión.
- [ ] Capturas Playwright 390 y 1440: inicio, lectura del Lector, pregunta, revisión, publicado.
