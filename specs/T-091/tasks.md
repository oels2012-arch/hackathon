# Tareas — T-091 Recepcionista por WhatsApp

Orden obligatorio: cada fase empieza solo si la anterior cerró con su prueba. Las fases 0 y 1 pueden correr en paralelo.

## Fase 0 — Permisos y trámites (los hace una persona, no Claude)
- [ ] 0.1 Confirmar por escrito con Forja (Horizontes IA) que podemos usar y vender el Starter MIT dentro de Yakédo. **Prueba:** correo o mensaje guardado en `investigacion/`.
- [ ] 0.2 Abogado: aviso de privacidad, términos y contrato de encargado, con Meta, Cloudflare, Neon y la IA como proveedores. **Prueba:** documentos firmados.
- [ ] 0.3 Verificar la empresa en Meta Business. **Prueba:** estado "Verificado".
- [ ] 0.4 Crear la app de Meta y pedir App Review con acceso avanzado a `whatsapp_business_management` y `whatsapp_business_messaging` (Tech Provider). **Prueba:** permisos aprobados.
- [ ] 0.5 Confirmar si la coexistencia está disponible en México. **Prueba:** captura de la doc de Meta o alta de prueba exitosa.

## Fase 1 — Copiar y limpiar Forja
- [ ] 1.1 Copiar el Starter a `apps/recepcionista/`, conservando LICENSE y el aviso de copyright.
- [ ] 1.2 Borrar canales Twilio, ManyChat, IG, Messenger y Telegram; `/webhooks/learn`; admin con contraseña; `captureLead`; KB/Vectorize; catálogo R2. **Prueba:** build verde y `grep` sin restos.
- [ ] 1.3 `wrangler.jsonc` con `account_id` de Deskathon Clientes y nombre `deskathon-recepcionista`. Antes, listar y confirmar que el nombre no existe.
- [ ] 1.4 Secretos con `wrangler secret put`: `WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN`, `ANTHROPIC_API_KEY`, `RECEPCIONISTA_TOKEN`, `CLAVE_CIFRADO_TOKENS`.

## Fase 2 — Un bot para muchos negocios
- [ ] 2.1 Enrutar por `phone_number_id` → `negocio_id` (R12, R13).
- [ ] 2.2 Durable Object con id `negocio_id:cliente`.
- [ ] 2.3 Agregar `negocio_id` y `wa_message_id` único a D1; dedupe (R14).
- [ ] 2.4 Identidad por `wa_id` o `user_id` (R16).
- [ ] 2.5 **Pruebas:** aislamiento A/B; mismo `message.id` 3 veces da 1 respuesta.

## Fase 3 — Herramientas contra api-clientes
- [ ] 3.1 Rutas `/recepcionista/*` en `api-clientes` (design §5), reusando la disponibilidad de `reservas/`; token de máquina; RLS.
- [ ] 3.2 Migración `05xx_recepcionista` (design §6).
- [ ] 3.3 Reemplazar `scheduleAppointment`/`calcom.ts` por las 6 herramientas (design §4).
- [ ] 3.4 Nuevo prompt con reglas R20–R39, vocabulario y tono del negocio.
- [ ] 3.5 **Pruebas:** choque de horario (2 a la vez → 1 cita); `NO_ES_TUYA`; `FUERA_DE_PLAZO`; idempotencia de `apartar`.

## Fase 4 — Conectar con un botón
- [ ] 4.1 Botón en el panel → Embedded Signup v4 → `POST /recepcionista/conexion` (canje del code en servidor, registro del número y suscripción a webhooks).
- [ ] 4.2 Estados y errores en palabras humanas (R4, R5); desconectar (R9).
- [ ] 4.3 Ruta de coexistencia con sus advertencias (R6) o número nuevo (R7).
- [ ] 4.4 **Prueba:** alta de una barbería de prueba en menos de 5 min sin copiar llaves.

## Fase 5 — Dueño, plantillas y costos
- [ ] 5.1 Paso a humano: aviso en el panel, pausa de 12 h y respuesta del dueño que pausa 1 h (R40–R44).
- [ ] 5.2 Opt-in por tipo y baja con "ya no me manden" (R45, R48).
- [ ] 5.3 Enviar a aprobación las 3 plantillas utility (R46) y avisar si quedan pausadas (R47).
- [ ] 5.4 Recordatorio 24 h antes con botones Confirmo/Cambiar, conectado a la cita.
- [ ] 5.5 Llenahuecos (T-040) usa `hueco_disponible` solo con opt-in.
- [ ] 5.6 Contador de uso del mes y costo de IA en el panel (R50, R51, R54).

## Fase 5b — Alarma de riesgo y cliente único
- [ ] 5b.1 `normalizarTelefono()` en `apps/shared` con pruebas (formatos MX, con/sin país, con "1" viejo).
- [ ] 5b.2 Unicidad `(negocio_id, telefono_e164)` y `wa_user_id`; "buscar o crear" con `ON CONFLICT`. **Prueba:** 2 mensajes simultáneos dan 1 cliente.
- [ ] 5b.3 Cron de posibles duplicados + botón Unir/Descartar + deshacer 7 días (R72, R73).
- [ ] 5b.4 Vista `cliente_ficha` y su uso en el prompt (R74); cita repetida con `ya_existia` (R75).
- [ ] 5b.5 Suscripción a avisos de cuenta de Meta, tablas `wa_salud` y `wa_envio`, semáforo (R61, R62).
- [ ] 5b.6 Prueba de vida en horario de atención + cron diario de salud (R63).
- [ ] 5b.7 Freno en la cola de envíos según el semáforo, tandas de 30/min y corte por fallas (R65, R66).
- [ ] 5b.8 Avisos al dueño y a soporte en palabras humanas; historial de salud de 30 días en el panel (R64, R68).

## Fase 5c — Seguridad y autoataques
Candados en `docs/seguridad-plataforma.md` (S#); pruebas en `docs/autoataques.md` (A#). Todo se prueba en `wrangler dev`, la rama `dev` de Neon y el número de prueba de Meta; nunca en producción.
- [ ] 5c.0 ADR nuevo: la Recepcionista como tercer agente con IA y por dónde pasa su IA (choca con `adr/0006` y `adr/0007`). **Prueba:** ADR aceptado por Eddy y Diego.
- [ ] 5c.1 Firma del webhook sobre el cuerpo crudo, en tiempo constante y sin interruptor para apagarla (R80, R81; S28). **Prueba:** A28.
- [ ] 5c.2 Registro y aviso de firmas inválidas y de eventos no reconocidos; cola de fallidos (R82, R83; S68, S69). **Prueba:** A65, A66.
- [ ] 5c.3 Token de máquina firmado por petición + enlace directo entre Workers (R84, R85; S31). **Prueba:** A4, A31.
- [ ] 5c.4 Conexión que no se puede secuestrar: `state`, verificación con Meta y `phone_number_id` único (R87; S32). **Prueba:** A32.
- [ ] 5c.5 Cifrado del token con llave aparte y versión de llave (R88; S14). **Prueba:** A14, A59.
- [ ] 5c.6 Prompt con los datos marcados como datos, sin secretos, con contexto mínimo; argumentos de herramientas validados (R89–R92; S34, S36, S37, S38). **Prueba:** A34, A35, A38, A39, A40.
- [ ] 5c.7 Filtro de salida antes de enviar y texto plano en el panel (R93, R94; S25, S39). **Prueba:** A25, A41.
- [ ] 5c.8 Límites por turno, tope de gasto por negocio y tope diario global (R95–R97; S40, S41). **Prueba:** A42, A43.
- [ ] 5c.9 Envíos fallidos guardados y avisados; quitar el `console.error` mudo de Forja (R98; S68). **Prueba:** A65.
- [ ] 5c.10 Bitácora del agente, del dueño y de soporte; registros sin tokens, textos ni teléfonos completos (R99–R101; S66, S67). **Prueba:** A63, A64.
- [ ] 5c.11 Aviso de privacidad al iniciar la plática y solicitud ARCO por WhatsApp (R76, R77; S73, S76). **Prueba:** A70, A72.
- [ ] 5c.12 Borrado completo y comprobable: a 90 días, a petición y de audios (R78, R79; S19). **Prueba:** A19.
- [ ] 5c.13 Respuestas de Meta y de `api-clientes` validadas con forma fija (R86; S65). **Prueba:** A62.
- [ ] 5c.14 Limpieza de Forja comprobada: rutas quitadas dan 404 y el Worker solo llama a la lista de proveedores (R103; S33, S59). **Prueba:** A33, A57, A60.
- [ ] 5c.15 Entorno de prueba separado: app y número de prueba de Meta, secretos propios (R104; S49). **Prueba:** A50.
- [ ] 5c.16 Aislamiento de D1 por `negocio_id` con prueba A/B (R55; S13). **Prueba:** A13.
- [ ] 5c.17 Autoataques automáticos de T-091 en cada cambio (R105; S71). **Prueba:** A68 (romper un candado a propósito en una rama de prueba y ver que se pone en rojo).
- [ ] 5c.18 Hoja de incidentes de la Recepcionista: cómo cambiar cada llave, cómo pausar todo y a quién avisar (R102; S50, S70). **Prueba:** A51, A67.
- [ ] 5c.19 Correr a mano los autoataques manuales de T-091 (A34–A40, A44, A73, A74) con el número de prueba y guardar el registro de la corrida.

## Fase 6 — Pruebas y piloto
- [ ] 6.1 Correr las 24 pláticas de design §9 y §11 (automatizadas con un número de prueba).
- [ ] 6.2 Revisión de seguridad: firma, secretos, aislamiento, borrado a 90 días.
- [ ] 6.3 Piloto: 5 barberías durante 2 semanas. Medir costo por plática, citas creadas, pasos a humano y quejas.
- [ ] 6.4 Decidir el precio final de la Recepcionista con los números del piloto.
- [ ] Verificación: build + pruebas + screenshot del panel en móvil (390 px) y escritorio (1440 px).
