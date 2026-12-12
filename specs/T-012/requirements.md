# T-012 · IA por OpenRouter — Requisitos (EARS)

**Dueño:** Eddy (cimientos) · **Carril:** `apps/api-clientes/src/base/` (IA), `apps/api-clientes/src/ia/` (pasarela), `db/clientes/migraciones/0701_ia.sql` · **Estado:** aprobada por Eddy (11 dic). Decisiones: (1) en el hackathon "aceptado/corregido" solo se mide en el Lector; (2) el escalón potente es solo respaldo; (3) si ElevenLabs no funciona con OpenRouter, la voz del demo usa el modelo propio de ElevenLabs como respaldo aceptado.
**Viene de:** `adr/0006` (2 agentes) y `adr/0007` (OpenRouter). En el hackathon solo: escalera, bitácora, tope.

## A. Todo pasa por OpenRouter
- R1. Cuando el Lector lea una foto o PDF, el sistema debe pedirlo a OpenRouter con la llave `deskathon-lector`.
- R2. Cuando el asistente (ElevenLabs) necesite pensar una respuesta, el sistema debe pedirla a OpenRouter con la llave `deskathon-asistente`, pasando por la pasarela de `api-clientes`.
- R3. El sistema no debe tener llaves directas de Anthropic, OpenAI, Google ni otro proveedor (test que busca esas variables).
- R4. Las llaves de OpenRouter deben vivir solo como secretos del Worker (`wrangler secret put`) o en `.dev.vars`; nunca en código ni en la base.

## B. Escalera de modelos
- R5. Cuando llegue un pedido de IA, el sistema debe tomar de la tabla `ia_escalera` el escalón y la lista de modelos de esa tarea (`lector_foto`, `asistente`).
- R6. Cuando el sistema llame a OpenRouter, debe mandar `model` = primer modelo y `models` = la lista completa, para que OpenRouter pase al respaldo si el primero falla.
- R7. Si la tabla `ia_escalera` no responde, entonces el sistema debe usar la escalera por defecto escrita en código (la misma de la migración).
- R8. Cuando Eddy cambie una fila de `ia_escalera`, el sistema debe usar los modelos nuevos en menos de 1 minuto, sin desplegar.

## C. Bitácora `ia_ejecucion` (sin texto)
- R9. Cuando termine una llamada a IA (bien o mal), el sistema debe guardar una fila: tarea, escalón, modelo pedido, modelo que respondió, tokens de entrada y salida, costo real en USD (`usage.cost`), latencia, resultado y negocio.
- R10. El sistema no debe guardar en la bitácora ningún texto de la conversación, del prompt, de la respuesta ni del archivo (test que revisa las columnas y lo que se inserta).
- R11. Cuando el dueño acepte o corrija lo que leyó el Lector, el sistema debe marcar `aceptado` = sí/no en la fila de esa lectura.
- R12. Guardar la bitácora no debe retrasar la respuesta: se escribe en segundo plano (`waitUntil`).

## D. Tope de gasto
- R13. Antes de llamar a OpenRouter, el sistema debe sumar el costo del mes de ese producto en `ia_ejecucion`; si llegó a `ia_tope.limite_usd_mes`, no debe llamar y debe responder `IA_NO_DISPONIBLE` (motivo `tope`).
- R14. Donde `ia_tope.limite_usd_dia_negocio` tenga valor, si un negocio lo rebasó hoy, entonces el sistema debe cortarle la IA solo a ese negocio hasta mañana.
- R15. Si OpenRouter responde 402 (sin saldo) o 403 `Key limit exceeded`, entonces el sistema debe tratarlo como tope: no reintentar, guardar resultado `sin_saldo`/`tope` y responder `IA_NO_DISPONIBLE`.
- R16. Mientras la IA esté apagada por tope o sin saldo, reservar, cancelar, llenahuecos y recordatorios deben seguir funcionando igual (test).
- R17. Cuando la IA esté apagada, el Lector debe ofrecer cargar Excel o escribir a mano, y el asistente debe decir una frase fija ("Ahorita no puedo pensar; tus citas siguen funcionando").

## E. Pasarela del asistente (ElevenLabs → OpenRouter)
- R18. Cuando ElevenLabs llame a `POST /ia/v1/chat/completions` con la llave correcta (`Authorization: Bearer`), el sistema debe reenviar el pedido a OpenRouter en streaming (SSE) sin cambiar `messages` ni `tools`, y devolver los trozos tal cual.
- R19. Si el pedido llega sin llave o con llave equivocada, entonces el sistema debe responder 401 sin llamar a OpenRouter.
- R20. Cuando termine el stream, el sistema debe leer `usage` del último trozo y guardarlo en la bitácora (R9).
- R21. Donde el panel mande un pase firmado del negocio en `elevenlabs_extra_body`, el sistema debe anotar ese negocio en la bitácora y aplicar su tope diario; sin pase válido, debe anotar `negocio_id` vacío y aplicar solo el tope del mes.
- R22. La pasarela debe sumar menos de 150 ms al primer trozo (medido contra OpenRouter directo).
- R23. Si la pasarela falla, entonces Eddy debe poder apuntar ElevenLabs directo a OpenRouter cambiando solo la URL en la configuración del agente (plan B, sin código).

## Criterio de término
- [ ] `bash init.sh` verde; tests de tope, bitácora sin texto, escalera por defecto y pasarela (usage del SSE) verdes.
- [ ] Una lectura real de foto por OpenRouter deja fila en `ia_ejecucion` con costo > 0 y sin texto.
- [ ] El agente `agent_2801m9kr7mgheqrvwst1360z4yk8` contesta por la pasarela con sus 3 client tools; fila con costo en la bitácora.
- [ ] Con `limite_usd_mes = 0`: el Lector y el asistente dicen que no hay IA y una reserva se hace igual.
- [ ] Latencia medida y anotada en `progress/` (con y sin pasarela).
