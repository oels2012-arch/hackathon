# Requerimientos — T-010 Cimientos

Qué es, en simple: lo que todos los productos comparten. El acuerdo de nombres y datos, las carpetas listas,
la base de datos común, las dos llaves separadas, la puerta de entrada (API base) publicada y un negocio de ejemplo.
Aprobado por Eddy (11 dic): acuerdo + segundo candado (RLS). Diego lo revisa al llegar; cambios con el sí de los dos.
Dueño: sesión infraestructura (Claude dirige subagentes). Riesgo: ALTO (datos de clientes y permisos).

**Principio:** el sistema sirve a cualquier negocio que trabaja con citas (alguien del equipo atiende a un cliente,
en un horario, durante un tiempo, por un precio). Nada lleva nombres de un giro. La barbería es solo el ejemplo.

## El acuerdo (contrato)
- R1. El sistema debe definir en un solo lugar (`apps/shared`) los datos generales: negocio, persona del equipo, lugar (opcional), servicio, horario, cliente, y la forma de los errores.
- R2. El sistema debe guardar por negocio su **vocabulario** (cómo llama a clientes, equipo, lugar y servicio), para que la pantalla diga "pacientes", "barberos" o "cabinas" sin cambiar los datos por dentro.
- R3. Cuando una pantalla o una API envíe o reciba datos, el sistema debe validarlos contra el acuerdo y rechazar lo que no cumpla con un error claro.
- R4. El acuerdo debe listar las rutas de la API y las vistas del panel que cada producto va a construir, para que todos trabajen en paralelo.

## Carpetas y cuentas
- R5. El sistema debe tener una carpeta por producto (`apps/web`, `apps/reservas`, `apps/panel`, `apps/api-clientes`, `apps/interno`, `apps/api-interna`, `apps/shared`), cada una con su dueño escrito.
- R6. Cada app que se publica debe apuntar a su cuenta: las de clientes a **Deskathon clientes**, las internas a **Deskathon Interno**. Nunca a una cuenta TYPEGREEN.
- R7. Cuando se corra `bash init.sh`, el sistema debe revisar tipos y pruebas de cada app y salir en verde.

## Base de datos de clientes
- R8. El sistema debe guardar negocios, personas del equipo, lugares, servicios (duración y precio), qué persona hace qué servicio, horarios por persona y clientes.
- R9. Todo dato de un negocio debe llevar a qué negocio pertenece.
- R10. Cuando se pidan datos, el sistema debe entregar solo los del negocio de la sesión. **Prueba obligatoria:** el negocio A no ve nada del negocio B.
- R10b. Además del código, la propia base debe negarse a entregar filas de otro negocio (seguridad por fila, RLS), aunque el código se equivoque. **Prueba obligatoria.**
- R11. El sistema debe permitir que cada producto agregue sus propias tablas (citas, alta, lista de espera) sin tocar las de otro.
- R12. Para desarrollo y pruebas, el sistema debe usar una rama de la base (`dev`), no la principal.

## Llaves separadas
- R13. La base de clientes y la interna deben tener cada una su propio usuario, con permiso solo a su base.
- R14. Si se intenta entrar a la base interna con la llave de clientes, entonces el sistema debe rechazarlo. **Prueba obligatoria.**
- R15. Las llaves deben vivir solo como secretos de Cloudflare o en `.dev.vars` (fuera de git). La API de clientes nunca tiene la llave interna.

## Puerta de entrada (API base)
- R16. Cuando llegue cualquier petición, el sistema debe asignarle (o respetar) un identificador de rastreo y ponerlo en sus registros y en la respuesta.
- R17. Si algo falla, el sistema debe responder con un error en formato único (código, mensaje en español, identificador de rastreo), sin mostrar detalles internos.
- R18. Cuando se pida `/salud`, el sistema debe responder si la puerta y la base funcionan.
- R19. Cuando se pida la información pública de un negocio por su nombre corto, el sistema debe entregar solo lo público (nombre, servicios, equipo, horarios, vocabulario).
- R20. Mientras el dueño tenga sesión, el sistema debe saber de qué negocio es y usar eso en toda consulta. Sin sesión válida, las rutas del dueño deben responder "no autorizado".
- R21. Donde el modo demo esté encendido, el sistema debe permitir entrar como el dueño del negocio de ejemplo sin contraseña. Apagado en cualquier otro caso.
- R22. El sistema debe dar a todos los agentes una forma común de llamar a la IA: con tiempo límite, hasta 2 reintentos con espera creciente y azar, y corte automático si falla seguido. Reservar o cancelar nunca deben esperar a la IA.
- R23. Las pantallas solo deben poder llamar a la API desde nuestras direcciones (y localhost en desarrollo).

## Publicación y ejemplo
- R24. La API de clientes debe quedar publicada como `deskathon-api-clientes` en la cuenta Deskathon clientes, verificando antes que el nombre no exista.
- R25. El sistema debe cargar un negocio de ejemplo: "El Güero Barbería" (dueño Don Beto, 3 personas, sus servicios con precio y duración, horarios y 10 clientes). Cada producto agrega después sus datos de ejemplo (citas, lista de espera).
- R26. Cuando se cargue el ejemplo dos veces, el sistema no debe duplicar datos.

## Criterio de término
- [ ] Contrato aprobado por Eddy y Diego.
- [ ] `bash init.sh` en verde con todas las apps.
- [ ] Pruebas pasan: aislamiento entre negocios (R10), llave de clientes no entra a interno (R14), errores y rastreo (R16–R17), corte de IA (R22).
- [ ] `/salud` responde OK en la liga publicada.
- [ ] El negocio de ejemplo se ve completo en la rama `dev` y en la principal.
- [ ] Registro en `progress/history.md` y aviso en `features.json`: T-020, T-021 y T-030 pueden programar.
