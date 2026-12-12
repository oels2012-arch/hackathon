# Funciones y conexiones de ¡YAKéDO!

## Funciones
**Las que llaman la atención (wow)**
1. Panel que se transforma con lo que pides (voz o texto), orbe al centro.
2. Alta platicada: el agente de voz hace las preguntas una por una. Se cambia a escritura en cualquier momento sin perder lo avanzado.
3. Lectura de documentos en el alta: lista de precios, foto del menú, Excel de clientes, captura de horarios.
4. Sólo pregunta lo que falta.
5. Lista de espera que llena cancelaciones (llenahuecos).

**Las del día a día**
6. Página de reservas propia (sin descargar app ni crear cuenta).
7. Agenda por servicio, persona y horario.
8. Anticipos al reservar.
9. Recordatorios por WhatsApp para confirmar o cambiar.
10. Ficha de cada cliente: historial, notas, fotos.
11. Cuentas del día y por empleado.
12. Recepcionista de WhatsApp (servicio aparte, de pago).

**Sábado (MVP):** 1 a 8. Recordatorios y recepcionista sólo en video, con el modo de prueba de Meta.

## Proceso de punta a punta
1. El dueño llega: "¿Quieres hablar o escribir?"
2. Cuenta su negocio. 3. Sube lo que tiene. 4. El agente pregunta lo que falta.
5. Ve su página y la corrige hablando. 6. Conecta WhatsApp, calendario y pagos con un botón.
7. Comparte su liga. 8. Su cliente reserva. 9. Recordatorio un día antes.
10. Si cancela: "Fulano puede a las 4, ¿le escribo?" 11. Al cerrar: "¿Cómo nos fue hoy?"

## Conexiones
| App | Para qué | Cómo | Estado |
|---|---|---|---|
| WhatsApp | Recordatorios y recepcionista | Conexión oficial de Meta (Embedded Signup v4). El negocio conserva su número y su app (coexistencia) | Requiere que Meta nos apruebe como Tech Provider. Sábado: entorno de prueba (90 días, 5 destinatarios) |
| Google Calendar | Que no choque con su agenda personal | Composio: el cliente conecta solo con un enlace | Por probar |
| Mercado Pago o Stripe | Anticipos a su propia cuenta | Su cuenta | Mercado Pago sin investigar |
| Instagram y Google Maps | Botón "Reservar" | Su liga | — |
| Excel, fotos, PDF | Traer datos en el alta | Subida de archivos + Claude lee | — |

**Ojo con Composio y WhatsApp:** puede enviar, pero NO avisa cuando llega un mensaje (su único trigger es de estado y regresa vacío). Un bot que contesta necesita la conexión oficial de Meta. Fuente: docs.composio.dev/toolkits/whatsapp.

## Datos de salud (dentistas, clínicas)
El consultorio es el responsable: pide permiso por escrito al paciente (LFPDPPP art. 8) y tiene su aviso de privacidad. Nosotros somos encargados: cuidamos y usamos sólo para el servicio. Los términos no nos eximen del todo (art. 53). Falta abogado.

## Recepcionista por WhatsApp con Forja (propuesta de Diego, 11-dic; falta el sí de Eddy)
- **Tres piezas:** el panel (dueño), la página de citas (cliente) y, como servicio aparte, el agente de WhatsApp: la "Recepcionista".
- **Proveedor:** Forja (forjabots.com, de Horizontes IA), con marca blanca incluida en Forja+ ($64 USD/mes).
- **Lo que hace el bot:** corre en el Cloudflare del negocio y agenda con Cal.com.
- **Hueco para conectarlo:** no tiene API pública. El webhook para Zapier, Make y n8n aparece como "próxima". Para que agende en Yakédo hay que modificar el código del bot y que llame a `api-clientes` con 4 acciones: ver horarios libres, apartar, cancelar y anotar en la lista de espera.
- **Número de WhatsApp:**
  - Forja no lo conecta por ti.
  - Usa la Cloud API oficial, Twilio o ManyChat.
  - El número no puede estar en la app de WhatsApp; no documenta coexistencia.
  - Hay que verificar el negocio con Meta. Al inicio el límite es de 250 conversaciones al día.
- **Costo por mensaje:** el cliente es quien escribe primero, así que la conversación entra como servicio (ventana de 24 h). Según la investigación (ronda 9c), son 1,000 mensajes de servicio gratis por número al mes. Los recordatorios que mandamos nosotros sí se cobran como plantilla.

### Para el aviso de privacidad (cuando lo haga el abogado)
- **Responsable:** cada negocio. **Encargado:** Yakédo.
- **Proveedores que reciben datos:**
  - Forja (Horizontes IA).
  - Meta (WhatsApp).
  - Cloudflare.
  - Neon.
  - Anthropic y MiniMax (la IA que usa Forja).
- **Transferencias fuera de México:** sí, a los proveedores de EE. UU. Se avisa al cliente y se pide su consentimiento.
- **Conversaciones:** se guardan en el Cloudflare del negocio mientras su cuenta siga activa.
- **Ojo:** el aviso de Forja dice que su app intermedia los mensajes, pero su página de membresía dice que no ve las conversaciones. Hay que pedirles que lo aclaren por escrito.
