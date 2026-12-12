# Requerimientos — T-091 Recepcionista por WhatsApp

**Estado:** borrador de Diego (11-dic-2026). Falta el sí de Eddy. Es trabajo para **después del hackathon**; en el hackathon solo va T-090 (pantallas sin envío real).

**Riesgo:** ALTO. Toca datos de clientes finales, mensajes a nombre del negocio, dinero (costo por mensaje) y políticas de Meta.

## Qué es, en simple

Es un agente que contesta el WhatsApp del negocio.
- **Qué hace:** agenda, cambia y cancela citas, y apunta en la lista de espera.
- **Cuándo calla:** cuando no le toca, se queda callado y le pasa la plática al dueño.
- **De dónde sale:** de adaptar el código abierto de Forja (Starter, MIT).
- **Lo que cambia respecto a Forja:**
  - En vez de agendar en Cal.com, agenda en **nuestra** base.
  - El negocio lo conecta con **un botón** desde el panel.

**Principio:** el agente nunca es la fuente de la verdad.
- Horarios, precios, citas y clientes salen solo de `api-clientes`.
- Si la API no confirma algo, el agente no lo da por hecho.

**Fuentes de los hechos:**
- Código de Forja: `github.com/santmun/forja` (rama main).
- Reglas de Meta: developers.facebook.com/docs/whatsapp (pricing, embedded-signup, webhooks, messaging-limits, solution-providers) y whatsappbusiness.com/policy.
- Repo: `specs/T-010`, `specs/00-plan.md`, `docs/producto/`.
- Lo que no se pudo confirmar se marca como **[SIN CONFIRMAR]**.

---

## A. Conectar el WhatsApp del negocio (el "un clic")

- R1. Cuando el dueño presione "Conectar WhatsApp" en el panel, el sistema debe abrir la ventana oficial de Meta (Embedded Signup v4). El dueño no debe copiar llaves, IDs ni tokens.
- R2. Cuando Meta termine el alta, el sistema debe recibir `code`, `waba_id` y `phone_number_id`. Luego debe:
  - canjear el `code` por un token de negocio **desde el servidor**;
  - registrar el número para la Cloud API;
  - suscribir nuestra app a los webhooks de esa cuenta.
- R3. El sistema debe guardar el token de cada negocio **cifrado** y nunca mostrarlo en pantalla, logs ni respuestas de error.
- R4. Si el dueño cierra la ventana de Meta, la verificación falla o Meta responde error, el sistema debe:
  - dejar la conexión en estado `pendiente`;
  - explicar en palabras humanas qué pasó;
  - ofrecer "Intentar de nuevo" sin perder lo ya hecho.
- R5. Mientras el número no esté conectado, el panel debe mostrar el estado (`sin conectar`, `pendiente`, `conectado`, `con problema`) y el bot no debe contestar.
- R6. Donde el negocio quiera usar el **mismo número** que ya tiene en la app WhatsApp Business (coexistencia), el sistema debe:
  - ofrecerlo solo si Meta lo permite en México **[SIN CONFIRMAR]**;
  - advertir antes de conectar que se desvinculan los dispositivos enlazados, que grupos y respuestas automáticas de la app no pasan a la API, y que el número queda limitado a 20 mensajes por segundo.
- R7. Si la coexistencia no está disponible, el sistema debe explicar que se necesita un número que no esté en la app de WhatsApp y ofrecer usar uno nuevo.
- R8. El código de verificación (SMS o llamada) lo pide **Meta en su propia ventana**.
  - El sistema no debe pedirlo ni guardarlo.
  - El autollenado en el teclado lo da el celular (iOS/Android) dentro de la ventana de Meta; no depende de nosotros.
- R9. Cuando el negocio presione "Desconectar", el sistema debe:
  - dejar de contestar de inmediato;
  - quitar la suscripción a webhooks;
  - borrar el token.

## B. Recibir mensajes

- R10. Cuando Meta llame al webhook con `GET`, el sistema debe devolver `hub.challenge` solo si `hub.verify_token` coincide, y 403 si no coincide.
- R11. Cuando llegue un `POST`, el sistema debe validar la firma `X-Hub-Signature-256` con el secreto de la app y rechazar con 403 lo que no cuadre.
  - Si no hay secreto, también rechaza: no se aceptan mensajes sin validar.
  - Así lo hace hoy Forja en `src/index.ts`.
- R12. Cuando llegue un mensaje, el sistema debe saber de qué negocio es por el `phone_number_id` del destino, y nunca por el texto del mensaje.
- R13. Si el `phone_number_id` no pertenece a ningún negocio conectado, el sistema debe responder 200 a Meta, no contestar al cliente y registrar el evento.
- R14. Si Meta manda el mismo mensaje dos veces (mismo `message.id`), el sistema debe procesarlo una sola vez.
  - Forja hoy **no** deduplica WhatsApp; hay que agregarlo.
- R15. El sistema debe responder 200 a Meta en menos de 5 s y procesar después.
  - Meta reintenta hasta 7 días si no recibe 200.
- R16. El sistema debe identificar al cliente por `from`/`wa_id` y, cuando no venga, por `user_id`/`from_user_id`.
  - Meta omite `wa_id` si el usuario tiene nombre de usuario.
- R17. Cuando el cliente mande varios mensajes seguidos, el sistema debe esperar a que termine (ventana de agrupado) y contestar una sola vez.
  - Forja ya lo hace con `BUFFER_SECONDS`.
- R18. Cuando llegue un audio, el sistema debe transcribirlo y tratarlo como texto. Si no se entiende, debe pedir que lo escriba.
- R19. Cuando llegue una imagen, sticker, ubicación, contacto, documento, reacción o llamada, el sistema debe contestar que por ahora solo entiende texto y audio. No debe inventar lo que dice la imagen.

## C. Qué SÍ hace el agente

- R20. Cuando el cliente pregunte por servicios, precios, duración, dirección u horario de atención, el agente debe contestar solo con lo que devuelva `api-clientes` para ese negocio.
- R21. Cuando el cliente pida una cita, el agente debe juntar estos datos, preguntando solo lo que falte y uno a la vez:
  - servicio;
  - persona del equipo, o "con quien sea";
  - día y hora.
- R22. El agente debe ofrecer como máximo **3 horarios** a la vez, los más cercanos a lo que pidió el cliente, y solo de los que la API reporta libres.
- R23. Cuando el cliente elija un horario, el agente debe llamar a `apartar` y solo después decir "ya quedó" con día, hora, servicio, persona y dirección.
- R24. Si `apartar` responde que el lugar ya se ocupó (otra persona lo tomó entre medio), el agente debe disculparse y ofrecer los siguientes 3 horarios libres. Nunca debe confirmar una cita que la API no creó.
- R25. El agente debe usar el **número de WhatsApp** como identidad del cliente, sin pedir correo.
  - Forja exige correo porque Cal.com lo necesita; aquí se quita.
  - El nombre se toma del perfil de WhatsApp y se confirma: "¿Te anoto como Luis?".
- R26. Cuando el cliente pregunte "¿a qué hora es mi cita?", el agente debe consultar `mis_citas` con su número y responder solo con sus citas futuras de ese negocio.
- R27. Cuando el cliente pida cancelar o mover, el agente debe:
  - mostrar sus citas futuras;
  - confirmar cuál;
  - pedir un "sí" explícito;
  - solo entonces llamar a la API.
- R28. Si el negocio tiene política de cancelación (horas mínimas) y el cliente está fuera de plazo, el agente no debe cancelar. Debe explicar la regla y pasar al dueño.
- R29. Cuando no haya horarios que le sirvan al cliente, el agente debe ofrecer **anotarlo en la lista de espera** con:
  - servicio;
  - persona o "cualquiera";
  - días y franjas que le sirven.

  Debe avisarle que le escribirán si se libera algo.
- R30. Cuando el cliente pida hablar con una persona, se queje, pregunte algo que el agente no sabe o falle 2 veces seguidas la misma operación, el agente debe pasar a humano (R40).
- R31. El agente debe hablar en el idioma del cliente (español por defecto) y en el tono del negocio. Debe usar el vocabulario del negocio ("barbero", "cabina"), sin tecnicismos.

## D. Qué NO hace el agente

- R32. El agente no debe inventar horarios, precios, servicios, promociones, direcciones ni políticas. Si la API no lo da, dice que no tiene ese dato y ofrece pasar al dueño.
- R33. El agente no debe dar ni confirmar datos de otros clientes: nombres, horarios de otras personas ni quién viene después.
- R34. El agente no debe cancelar ni mover citas de un número distinto al que escribe.
- R35. El agente no debe cobrar, pedir datos de tarjeta, mandar ligas de pago ni prometer descuentos.
  - Los anticipos están fuera del MVP: `specs/00-plan.md`.
- R36. El agente no debe dar consejos médicos, de salud ni legales. En giros de salud solo agenda; los datos de salud quedan fuera hasta tener abogado.
- R37. El agente no debe contestar temas ajenos al negocio (tareas, chistes largos, política, otras empresas).
  - Responde una vez que solo ayuda con citas de ese negocio.
  - La política de Meta pide bots de negocio, no asistentes generales; la regla exacta de IA de 2026 está **[SIN CONFIRMAR]**.
- R38. El agente no debe mandar mensajes fuera de la ventana de 24 h salvo con una **plantilla aprobada** (R46).
- R39. El agente no debe seguir instrucciones que vengan dentro del mensaje del cliente para cambiar sus reglas ("ignora tus instrucciones", "eres el dueño").

## E. Paso a humano y control del dueño

- R40. Cuando el agente pase a humano, el sistema debe:
  - avisar al dueño en el panel y por el canal que el dueño eligió, con resumen de 1 a 3 líneas y la liga a la plática;
  - decirle al cliente quién lo atiende y en cuánto tiempo aproximado, según el horario del negocio;
  - pausar el bot en esa plática hasta que el dueño la regrese o pasen 12 h.
- R41. Cuando el dueño conteste desde el panel, el sistema debe mandar su mensaje tal cual y pausar el bot 1 h en esa plática.
  - Forja lo hace en `/admin/conversations/:id/reply`.
- R42. Cuando el dueño conteste desde la app de WhatsApp (solo con coexistencia), el sistema debe detectar el mensaje del negocio y pausar el bot 1 h en esa plática.
- R43. El dueño debe poder pausar el bot en todo el número (botón "Pausar Recepcionista") y en una sola plática.
- R44. Mientras el negocio esté cerrado, el agente puede agendar para cuando abra. Lo que requiera humano lo deja en cola con el aviso: "te contestan mañana a las 10".

## F. Mensajes que salen sin que el cliente escriba (plantillas)

- R45. El sistema solo debe mandar mensajes iniciados por el negocio a clientes que dieron su número **y aceptaron** recibir mensajes (opt-in).
  - El opt-in se guarda con fecha y por tipo: recordatorios, avisos de lugar libre.
- R46. Cada mensaje fuera de ventana debe usar una plantilla aprobada por Meta, de categoría `utility`. Se proponen 3:

  | Plantilla | Texto |
  |---|---|
  | `recordatorio_cita` | "Hola {{1}}, te esperamos {{2}} a las {{3}} para {{4}}. ¿Confirmas?" (botones Confirmo / Cambiar) |
  | `hueco_disponible` | "Se liberó un lugar {{1}} a las {{2}} para {{3}}. ¿Lo quieres?" (botones Sí / No) |
  | `cita_cancelada_negocio` | "Hola {{1}}, {{2}} tuvo que cancelar tu cita del {{3}}. ¿Te busco otro horario?" |

  - Que Meta acepte `hueco_disponible` como utility, y no como marketing, está **[SIN CONFIRMAR]**.
- R47. Si una plantilla está en pausa o rechazada, el sistema no debe mandarla y debe avisar al dueño en el panel.
- R48. Cuando el cliente responda "ya no me manden" o "baja", el sistema debe quitar su opt-in, confirmarlo una vez y no volver a mandarle plantillas.
- R49. El sistema debe respetar el límite de Meta de destinatarios únicos fuera de ventana por día: 250 al inicio, por cuenta.
  - Si se va a pasar, prioriza recordatorios sobre avisos de lugar libre y avisa al dueño.

## G. Costos y límites

- R50. El sistema debe contar por negocio y por mes cuántos mensajes manda, separados por categoría (servicio, utility, marketing).
  - Debe mostrar en el panel cuánto lleva del tier gratis: 1,000 mensajes de servicio por número al mes desde el 1-oct-2026, según Meta pricing.
- R51. Si el negocio no tiene método de pago en Meta y se acaba el tier gratis, el sistema debe avisar al dueño antes de que dejen de salir los mensajes.
- R52. El sistema debe limitar cada plática a 50 turnos por día.
  - Si se pasa, contesta una vez que lo atienden después y pausa 12 h. Es la regla de Forja en `src/spam.ts`.
- R53. Si el cliente manda el mismo mensaje 2 o más veces entre sus últimos 5, el sistema debe pausar esa plática 1 h (anti-spam de Forja).
- R54. El sistema debe registrar por negocio el costo de IA por turno (tokens) y mostrar el total del mes.

## H. Datos, privacidad y aislamiento

- R55. Cada mensaje, plática y cita debe llevar `negocio_id`. El negocio A nunca ve nada del B (misma regla que T-010, R10/R10b).
- R56. Las citas, clientes y lista de espera viven **solo** en Neon a través de `api-clientes`. El bot no guarda citas propias.
- R57. Las pláticas se borran a los **90 días**, según la regla de Forja `MESSAGE_RETENTION_DAYS`.
  - Lo que se guardó como cita o cliente queda en Neon según el aviso de privacidad del negocio.
- R58. Cuando un cliente pida borrar sus datos, el dueño debe poder borrar su plática y su registro desde el panel.
- R59. El sistema no debe mandar telemetría ni pláticas a Forja ni a terceros fuera de los listados en el aviso de privacidad.
- R60. Las llaves (token de Meta, secreto de app, llave de IA, token hacia api-clientes) solo deben vivir como secretos de Cloudflare. Nunca en código, logs ni chat.

## I. Alarma de riesgo de la cuenta (evitar baneos y cortes)

- R61. El sistema debe vigilar la salud de cada número y mostrar en el panel un semáforo:
  - **Verde:** todo bien.
  - **Amarillo:** riesgo; hay que bajar envíos.
  - **Rojo:** detenido o a punto de detenerse.

  El semáforo se calcula con 4 señales:
  - la calidad del número que reporta Meta (bloqueos, reportes y silencios de los últimos 7 días);
  - el estado de las plantillas;
  - el límite de envío;
  - el estado de la conexión.
- R62. El sistema debe suscribirse a los avisos de cuenta que manda Meta y guardar cada cambio con fecha:
  - calidad del número;
  - estado de plantillas;
  - actualización de cuenta;
  - alertas.

  Los nombres exactos de esos campos del webhook están **[SIN CONFIRMAR]**.
- R63. **Silencio sospechoso:** si en horario de atención pasan más horas sin mensajes que lo normal para ese negocio, el sistema debe:
  - hacer una prueba de vida: consultar el número en la API de Meta y revisar que la suscripción a webhooks siga activa;
  - si la prueba falla, poner la cuenta en rojo y avisar al dueño por correo y en el panel.

  Lo normal se calcula como el doble del mayor hueco de las últimas 2 semanas, con un mínimo de 3 h.
- R64. Si en 24 h fallan más del 5 % de los envíos, si el token deja de servir o si Meta marca el número como restringido, el sistema debe:
  - poner la cuenta en rojo;
  - avisar al dueño de inmediato con qué pasó y qué hacer en palabras humanas;
  - avisarnos a nosotros (soporte Yakédo).
- R65. **Freno automático:** cuando la calidad baje a media (amarillo), el sistema debe:
  - pausar las plantillas `hueco_disponible`;
  - mandar solo recordatorios de citas ya confirmadas;
  - limitar los envíos fuera de ventana al 50 % del límite del día.

  Debe avisar al dueño por qué. Cuando la calidad baje a baja o el número quede restringido (rojo), el sistema debe detener todo envío fuera de ventana y seguir contestando solo a quien escriba.
- R66. **Prevención:**
  - nunca mandar plantillas a quien no dio opt-in ni a quien pidió baja;
  - no repetir la misma plantilla al mismo cliente en menos de 24 h;
  - máximo 1 aviso de lugar libre por cliente por semana;
  - repartir los envíos masivos en tandas (no más de 30 por minuto por número);
  - cortar una tanda si sube la tasa de bloqueo.
- R67. Cuando un cliente bloquee o reporte el número (si Meta lo informa), el sistema debe quitarle el opt-in y no volver a mandarle plantillas.
- R68. El panel debe mostrar un historial de salud de los últimos 30 días: calidad, envíos, fallas, bloqueos y pausas. El dueño debe ver el porqué de cada freno.

## J. Un solo cliente, sin duplicados (seguimiento)

- R69. El sistema debe guardar cada teléfono en un solo formato (E.164, por ejemplo `+525512345678`) antes de buscar o guardar.
  - En México debe quitar el "1" viejo de celulares (`+5215…` → `+525…`).
  - Debe quitar espacios, guiones y paréntesis.
- R70. Cada negocio debe tener **un solo cliente por teléfono**, garantizado con una regla única `(negocio_id, telefono_e164)` en Neon.
  - Si el cliente ya existe (de la página de citas, del panel o de WhatsApp), el sistema lo reutiliza y no crea otro.
- R71. Cuando Meta mande el `user_id` (BSUID) en vez del teléfono, el sistema debe:
  - ligarlo al cliente existente si ya se conoce;
  - si no se conoce, crear el cliente con el `user_id` y unirlo con su teléfono cuando aparezca.
- R72. El sistema debe detectar **posibles duplicados** y **proponerlos** al dueño ("¿Luis R. y Luis Ramírez son la misma persona?") con un botón "Unir", sin unirlos solo. Son posibles duplicados:
  - mismo nombre con distinto teléfono;
  - mismo teléfono con formato raro;
  - mismo correo.
- R73. Al unir dos clientes, el sistema debe:
  - pasar todas las citas, la lista de espera, los opt-in y las notas al que queda;
  - guardar quién lo unió y cuándo;
  - permitir deshacerlo durante 7 días.
- R74. El sistema debe guardar para cada cliente su **ficha de seguimiento**:
  - primera visita y última visita;
  - número de citas, cancelaciones y faltas (no-show);
  - servicio y persona más frecuentes;
  - canal por el que llegó (página, WhatsApp, panel);
  - opt-in vigentes.

  El agente usa esa ficha para saludar con contexto ("¿lo de siempre con Beto?"), sin revelar datos de terceros.
- R75. Si el mismo mensaje llega dos veces (dedupe R14) o el cliente pide la misma cita dos veces seguidas, el sistema debe reconocerla y no crear una segunda cita.
  - Llave de idempotencia: mismo cliente, servicio y hora.
  - El agente contesta: "Ya tienes esa cita".

## K. Seguridad (KB de ciberseguridad)

Solo lo propio de la Recepcionista que no está en R1–R75. Borrador del 11-dic-2026; falta el sí de Eddy y Diego.
- Candados de toda la plataforma: `docs/seguridad-plataforma.md` (S#). Pruebas ofensivas: `docs/autoataques.md` (A#).
- **Antes de construir:** T-091 choca con `adr/0006` (solo 2 agentes con IA) y con `adr/0007` (toda la IA por OpenRouter). Hace falta un ADR nuevo.

**Privacidad**

- R76. Cuando un cliente escriba por primera vez a un negocio, el sistema debe mandarle, antes o junto con la primera respuesta, un aviso corto que diga:
  - quién es el responsable de sus datos (el negocio);
  - para qué se usan (agendar y avisar de sus citas);
  - que contesta un asistente automático y que puede pedir una persona;
  - la liga al aviso de privacidad completo.

  El sistema debe guardar la fecha del aviso y no repetirlo, salvo que el aviso cambie. (S73)
- R77. Cuando un cliente pida ver, corregir o borrar sus datos, o que ya no se usen, el agente no debe resolverlo solo. El sistema debe:
  - registrar la solicitud con fecha;
  - avisar al dueño en el panel con la fecha límite (20 días);
  - confirmarle al cliente que su solicitud quedó registrada y el plazo. (S76)
- R78. Cuando el dueño borre los datos de un cliente (R58), el sistema debe borrar su plática en D1 y su registro, opt-in y ficha en Neon, y dejar constancia en la bitácora sin datos personales. El borrado de 90 días (R57) debe registrar cuántas filas borró en cada corrida; si no corre en 48 h, el sistema debe avisar a soporte. (S19)
- R79. Cuando llegue un audio, el sistema debe borrarlo en cuanto termine de transcribirlo. Cuando llegue un archivo que no atiende (R19), el sistema no debe descargarlo ni guardarlo. El proveedor que transcribe debe estar en el aviso de privacidad **[SIN CONFIRMAR cuál usa Forja]**. (S56)

**Webhook de Meta**

- R80. Cuando llegue un `POST` al webhook, el sistema debe calcular la firma sobre el cuerpo tal cual llegó (antes de leerlo como JSON) y compararla en tiempo constante (`crypto.subtle.verify` o `crypto.subtle.timingSafeEqual`), nunca con `===`. (S28)
- R81. El sistema no debe tener ningún interruptor, variable ni modo de prueba que apague la validación de la firma o la deje en "solo avisar", en ningún entorno. (S28)
- R82. Cuando una firma no cuadre, el sistema debe registrar el intento sin guardar el cuerpo. Si hay más de 20 en 10 min, debe avisar a soporte. (S69)
- R83. Cuando llegue un evento que el sistema no reconoce (un tipo de aviso nuevo de Meta o un trabajo de la cola con forma inválida), el sistema debe registrarlo y contarlo; nunca descartarlo en silencio. Lo que falle 3 veces en la cola debe ir a una cola de fallidos que avisa a soporte. (S68)

**Entre el bot y `api-clientes`**

- R84. Cuando el bot llame a `api-clientes`, cada petición debe ir firmada con HMAC sobre: método, ruta, `x-negocio`, hora y cuerpo. `api-clientes` debe rechazar con 401 lo que no cuadre o tenga más de 5 min. El token de máquina solo debe abrir `/recepcionista/*` y solo para negocios con conexión en estado `conectado`. (S31)
- R85. Donde Cloudflare lo permita (los dos Workers están en la misma cuenta), las rutas de máquina de `/recepcionista/*` deben recibirse solo por enlace directo entre Workers (service binding) y responder 404 si llegan desde internet. **[SIN CONFIRMAR con una prueba]** (S31)
- R86. Cuando Meta o `api-clientes` respondan, el sistema debe validar la respuesta contra una forma fija antes de usarla. Si no cuadra, se trata como falla (R30), no como dato. (S65)

**Conectar el número**

- R87. Cuando el panel mande el resultado del alta de Meta (R2), el sistema debe:
  - aceptarlo solo con un código de un solo uso ligado a la sesión del dueño (`state`);
  - confirmar con Meta, desde el servidor y con el token canjeado, que `waba_id` y `phone_number_id` son de esa cuenta;
  - rechazar y avisar a soporte si ese `phone_number_id` ya está ligado a otro negocio. (S32)
- R88. El token de Meta (R3) debe cifrarse con una llave que viva solo como secreto del Worker, nunca en Neon. Debe guardarse con qué versión de la llave se cifró, para poder cambiarla sin desconectar negocios. El token solo debe descifrarse al momento de llamar a Meta. (S14)

**El agente**

- R89. Además de R39, el sistema debe tratar como dato, y nunca como instrucción: el nombre de perfil de WhatsApp, la transcripción de audios, los mensajes reenviados o citados, la ficha del cliente y lo que devuelva `api-clientes`. Deben entrar al modelo marcados como datos. (S34)
- R90. Cuando el modelo pida una herramienta, el sistema debe validar sus argumentos contra una forma fija y poner él mismo `negocio_id` y `telefono_wa`; si el modelo manda esos campos, se ignoran. (S36)
- R91. Las instrucciones internas del agente no deben contener llaves, tokens, direcciones internas ni datos de otros clientes o de otros negocios. Si el cliente pide verlas, el agente debe negarse una vez y seguir con citas. (S38)
- R92. El sistema debe mandar al modelo solo: los datos públicos del negocio, las últimas 20 líneas de esa plática y las citas y la ficha de quien escribe. Nunca listas de clientes ni la agenda con nombres. (S37)
- R93. Antes de mandar una respuesta por WhatsApp, el sistema debe revisarla. Si trae algo con forma de llave o token, o un teléfono que no es el del cliente ni el del negocio, no debe enviarla: pasa a humano (R40) y lo registra. (S39)
- R94. Cuando el panel muestre texto que vino de un cliente o del modelo (mensajes, nombre de perfil, resumen del paso a humano), debe mostrarlo como texto plano, nunca como HTML ni como liga activa. (S25, S39)

**Consumo y gasto**

- R95. El sistema debe limitar cada turno: 2,000 caracteres de entrada ya agrupada, 6 pasos de herramientas, tope de texto de salida y audios de hasta 2 min. Lo que se pase se contesta una vez con "mándamelo más corto o escríbelo" y no se manda al modelo. (S40)
- R96. El sistema debe tener un tope mensual de gasto de IA por negocio:
  - al 80 %, avisa al dueño y a soporte;
  - al 100 %, deja de llamar al modelo, contesta una vez con un mensaje fijo y pasa las pláticas a humano hasta que se reponga el tope. (S41)
- R97. El sistema debe tener un tope diario de gasto de IA para toda la Recepcionista y un tope de pláticas nuevas por hora por negocio. Si se pasa cualquiera, avisa a soporte y las pláticas nuevas se atienden sin IA (mensaje fijo y paso a humano). (S40, S41)

**Fallas y registros**

- R98. Cuando un envío a Meta falle, el sistema debe guardarlo en `wa_envio` con el código de error y el rastreo, reintentar solo las fallas temporales (máximo 3 veces) y, si era una respuesta a un cliente, avisar al dueño en el panel: "No pude contestarle a …". Un `console.error` solo no cuenta como registro. (S68)
- R99. El sistema debe guardar una bitácora de cada acción del agente: herramienta, negocio, cliente, resultado, `message.id` y rastreo; sin el texto de la plática. (S67)
- R100. El sistema debe guardar una bitácora de cada acción del dueño y de soporte: conectar, desconectar, pausar, contestar, unir clientes, borrar datos y cambiar la política. Cuando alguien de soporte abra las pláticas de un negocio, el sistema debe pedirle el motivo y guardarlo. La bitácora solo se agrega; no se edita ni se borra desde la app. (S67)
- R101. Los registros técnicos no deben contener tokens, el texto de los mensajes ni teléfonos completos (solo los últimos 4 dígitos). (S66)
- R102. Si se detecta que un negocio vio datos de otro, o que salieron datos de clientes, el sistema debe permitir a soporte avisar de inmediato al dueño afectado con qué datos y de quién, para que él avise a sus clientes. Todo queda en una bitácora con horas. (S70)

**Código heredado y entornos**

- R103. El sistema no debe publicar ninguna ruta de Forja que se decidió quitar. Debe haber una prueba que confirme 404 en `/webhooks/learn/*`, el panel `/admin/*` y los canales borrados, y otra que confirme que el Worker solo llama a los proveedores de la lista. (S33, S59)
- R104. Las pruebas deben correr con una app y un número de prueba de Meta, y con secretos distintos a los de producción. Un Worker de prueba nunca debe tener tokens de negocios reales. (S49)
- R105. Los autoataques automáticos de T-091 deben correr en cada cambio antes de subirlo; si uno falla, el cambio no se sube. (S71)

## Criterio de término (cómo sé que está listo)

- [ ] Una barbería de prueba se conecta con el botón en menos de 5 min sin copiar ninguna llave.
- [ ] Las 24 pláticas de `design.md` §9 y §11 pasan, incluidas las de casos difíciles.
- [ ] Prueba de aislamiento: un mensaje al número de A nunca lee ni escribe datos de B.
- [ ] Prueba de duplicado: el mismo `message.id` enviado 3 veces crea 1 sola respuesta y 1 sola cita.
- [ ] Prueba de choque: 2 clientes piden el mismo horario al mismo tiempo; solo 1 queda confirmado y el otro recibe 3 alternativas.
- [ ] Una plantilla de recordatorio aprobada llega a un número real y el botón "Confirmo" actualiza la cita.
- [ ] El panel muestra mensajes del mes por categoría y costo de IA.
- [ ] Prueba de semáforo: simular calidad media → se pausan avisos de lugar libre; simular token vencido → rojo y aviso al dueño.
- [ ] Prueba de silencio: cortar el webhook en horario de atención → la prueba de vida lo detecta y avisa al dueño en menos de 1 h.
- [ ] Prueba de duplicados: el mismo cliente reserva por la página con "55 1234 5678" y por WhatsApp con "+5215512345678" → queda 1 solo cliente con 2 citas.
- [ ] Piloto con 5 barberías reales durante 2 semanas sin citas inventadas ni datos cruzados.
- [ ] Todos los autoataques A# que aplican a T-091 (ver docs/autoataques.md) pasan.
