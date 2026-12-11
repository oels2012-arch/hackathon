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
