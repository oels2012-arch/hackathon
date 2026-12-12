# Requerimientos — T-041 · Onboarding con IA (alta platicada Pro)
**Aprobado por Eddy por adelantado (12 dic): "arma todo ya".** Base: T-021 (sus R1–R21 siguen; R16–R18 sin cambio).
Formato EARS. Carril: `apps/api-clientes/src/alta/`, `apps/shared/src/alta-platica.ts`, `apps/panel/src/alta/`.

## Plática
- R1. Cuando el dueño contesta, el sistema debe mandar su respuesta a la IA (GLM 5.3 por OpenRouter, Haiku 5.5 de respaldo) en UNA llamada con herramientas, y guardar solo lo que pase las reglas de `guardar_dato` y del perfil.
- R2. El sistema debe preguntar de lo GENERAL a lo PARTICULAR: giro → sucursales → equipo → servicios → horarios → cómo cobra → qué pasa cuando alguien no llega → cómo le piden cita → "¿Algo más que debamos saber?" (~8 preguntas después del nombre).
- R3. Cuando una respuesta ya contesta otros temas (o el Lector llenó datos de una foto/PDF/Excel), el sistema debe saltarlos: cada tema se da por hecho por DATOS, no por turno.
- R4. El sistema debe detectar dolores y deseos de forma INDIRECTA y guardarlos como notas del negocio; nunca debe preguntar "¿qué te duele?".
- R5. Cuando la IA propone la siguiente pregunta, el sistema debe usarla solo si es del tema que dice el guion fijo; si no, la del guion.
- R6. Si no hay IA (sin llave, tope de gasto, falla o más de 20 s), entonces el sistema no debe guardar nada de ese turno y debe seguir con el guion fijo y las reglas sin IA (modo `sin_ia`).
- R7. El sistema debe ser genérico por giro: solo cambian preguntas, ejemplos y vocabulario (persona, lugar, servicio, cliente, cita).

## Cierre y dinero
- R8. Cuando no queda tema, el sistema debe ir a revisión y resaltar hasta 3 funciones Pro según lo detectado (recordatorios por WhatsApp, Actualizar lista de espera, cobro en línea, "te extrañamos", reseñas).
- R9. El sistema nunca debe publicar desde la plática: publicar solo con el sí explícito (botón "Sí, publicar"), como T-021 R16–R18.
- R10. Antes de cada llamada a la IA, el sistema debe revisar el tope del mes y del día por negocio; al llegar, no debe llamar.

## Pantalla y voz
- R11. El sistema debe mostrar el orbe como protagonista, la pregunta como insight corto armado palabra por palabra al entrar y salir, sin cards ni texto chico, móvil primero, con Tab y foco visible y `prefers-reduced-motion`.
- R12. Donde la voz esté disponible (demo Pro, bajo su tope), el sistema debe decir cada pregunta con la voz IQUORA y oír la respuesta; si falla, debe seguir por escrito.
- R13. En la demo, el dueño debe poder empezar sin cuenta con un toque ("El Güero Barbería").

## Criterio de término
- [ ] Tests: guardar solo lo válido, nunca publicar desde la plática, tope sin llamada (`test/alta/platica.test.ts`).
- [ ] `bash init.sh` verde; capturas 390 y 1440 del alta de barbería en `progress/capturas/t041-alta-*`.
