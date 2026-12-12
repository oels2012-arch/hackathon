# T-022 · Reserva estilo calendario (lo que ve el cliente) — requisitos (EARS)

Pedido de Eddy (12 dic, madrugada): más sencillo, una cosa a la vez, primero el calendario (tipo Calendly), luego máximo 4 preguntas sencillas según el negocio; la cita se guarda en la base del demo y se ve al entrar al panel demo.

- R1. Cuando el cliente abre la liga del negocio, el sistema debe mostrar primero un calendario del mes con los días que tienen lugar resaltados y los días sin lugar apagados.
- R2. Cuando el cliente toca un día, el sistema debe mostrar solo las horas libres de ese día (para el servicio más común del negocio, con cualquier persona).
- R3. Cuando el cliente elige hora, el sistema debe hacer las preguntas UNA POR PANTALLA, máximo 4, con las palabras del negocio (vocabulario del giro): 1) ¿Qué te vas a hacer? (servicio, botones; solo los que caben en esa hora) 2) ¿Con quién? (personas libres a esa hora + "Con quien esté libre") 3) ¿Cómo te llamas? 4) ¿Tu WhatsApp? (para recordarte).
- R4. Si el negocio tiene un solo servicio o una sola persona, el sistema debe saltarse esa pregunta.
- R5. Cuando el cliente confirma, el sistema debe apartar la cita en la base (misma API de hoy, `POST /negocios/:slug/citas` con llave de intento) y mostrar "¡Listo!" con día, hora, con quién y la liga para cancelar.
- R6. Si al confirmar esa hora ya se ocupó, el sistema debe decirlo en una frase y regresar a elegir hora sin perder las respuestas.
- R7. Siempre debe poder regresarse un paso; con Tab y foco visible; respeta `prefers-reduced-motion`; móvil primero; texto grande (nada de letra chica); tokens del design system.
- R8. Cuando el dueño entra al panel demo (/pro o /gratis), el sistema debe mostrar en su agenda las citas reales que se apartaron desde la página (además de las de ejemplo), marcadas como nuevas.
- R9. El sistema no debe mostrar datos de otros clientes en la página pública (solo horas libres), como hoy.
