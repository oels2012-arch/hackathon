# T-034 — Conexiones (WhatsApp Business e Instagram vía Composio)
Formato EARS. Base: investigacion/10-composio-whatsapp-instagram.md.

**Límite confirmado:** Composio conecta y manda; NO avisa cuando llega un mensaje. La entrada de mensajes del
Recepcionista va por el webhook oficial de Meta (otra tarea). T-034 cubre solo **conectar y ver el estado**.

- R1. Cuando el dueño abre Configuración → Conexiones, el panel debe mostrar WhatsApp Business e Instagram con su estado: sin conectar, conectando, conectado o error.
- R2. Cuando el dueño toca "Conectar", el sistema debe pedir a Composio una liga con `user_id` = id del negocio de la sesión y `callback_url` = el panel, y abrirla.
- R3. Mientras se pide la liga o se confirma la conexión, el panel debe mostrar un loader en esa fila.
- R4. Cuando el dueño regresa al panel desde Meta, el sistema debe preguntar a Composio el estado y marcar "conectado" si está ACTIVE.
- R5. Si Composio responde FAILED, EXPIRED o INACTIVE, o no contesta, entonces el sistema debe marcar "error" y ofrecer "Intentar de nuevo".
- R6. El sistema debe responder las rutas de conexiones solo con sesión del dueño (401 sin sesión) y solo con las conexiones de SU negocio.
- R7. Si la cuenta que devuelve Composio pertenece a otro `user_id`, entonces el sistema debe ignorarla y marcar "error".
- R8. Si falta `COMPOSIO_API_KEY` o el auth config de esa app, entonces el sistema debe decir "aún no está lista" sin romper el panel.
- R9. El sistema debe guardar la llave de Composio solo como secreto del Worker; nunca en código, respuesta ni log.
- R10. El panel debe ser móvil primero, accesible con Tab (foco visible), respetar `prefers-reduced-motion` y no usar texto menor a 16 px.
- R12. Cuando Meta manda un aviso a `/meta/webhook`, el sistema debe verificar la firma `X-Hub-Signature-256` con el secreto de nuestra app y rechazar (403) si no cuadra.
- R13. Cuando el aviso trae mensajes de WhatsApp o Instagram, el sistema debe normalizarlos (app, cuenta, de, texto) y pasarlos al Recepcionista; estados y ecos se ignoran.
- R11. `api-clientes` no debe tocar la base interna; mientras no exista la tabla, las conexiones viven en un puerto en memoria.

## Criterio de término
- [ ] Typecheck y pruebas de rutas (incluye: un negocio no ve las conexiones de otro).
- [ ] `bash init.sh` verde.
- [ ] Capturas 390 y 1440 en progress/capturas/t034-*.png.
