# ¡YAKéDO!

> Se dice "¡ya quedó!". Así se escribe: **¡YAKéDO!** (é minúscula con acento). En texto corrido: Yakédo.

## Qué es
**La forma más fácil de llevar tu negocio.**
Un sistema de citas que se maneja hablando, para negocios con sillas. Si alguien cancela, el sistema propone quién de la lista de espera ocupa el lugar (Reagendamiento, regla automática sin IA).

## Un solo sistema, se adapta a cada giro
Se construye igual para todos. Solo cambian el **onboarding** y los **placeholders**: palabras (cliente/paciente, barbero/manicurista/terapeuta, silla/cabina/camilla), ejemplos de servicios y textos de ayuda.
Ejemplos de giros: barberías, uñas, pestañas y cejas, estéticas, spas, masajes, tatuajes, dentistas, consultorios. El alta elige o deduce el giro y aplica su plantilla; el dueño puede corregir cualquier palabra.

## Para quién
Barberías, uñas, tatuajes, estéticas, dentistas y consultorios. Dueños con las manos ocupadas.
**Demo:** una barbería ficticia con 3 barberos.

## El problema
- Una cancelación es una silla vacía: dinero perdido ese mismo día.
- Las agendas actuales se configuran con menús y formularios largos.
- Ver "¿cómo vamos?" exige saber moverse por el sistema.

## Lo que nadie más tiene
1. **Alta platicada:** un agente de voz guía con preguntas. Se cambia a escritura en cualquier momento.
2. **Lee lo que ya tienes:** lista de precios, Excel, fotos. Sólo pregunta lo que falta.
3. **Panel que se transforma:** preguntas y la pantalla se vuelve la respuesta. Orbe al centro, atajos en las esquinas.
4. **Reagendamiento:** cancelan → propone quién de la lista de espera ocupa el lugar.

## Productos
| Producto | Quién lo usa |
|---|---|
| Web de presentación | Dueños que llegan |
| Página de reservas | El cliente del negocio |
| Panel del cliente (el producto) | El dueño y su equipo |
| Asistente del dueño (alta y panel) y Lector, con IA; Reagendamiento, regla sin IA (adr/0006) | Trabajan detrás |
| Panel interno | Nosotros: monitorear todo |
| Video explicativo | Jurado y ventas |

## Cómo gana dinero (planes finales, Eddy, 11 dic)
Precios con IVA incluido (el precio absorbe IVA y Stripe). Detalle: `investigacion/09-modelo-de-negocio.md`.
| Plan | Precio | Qué trae | Límites |
|---|---|---|---|
| **Gratis** | $0 | Agenda, reservas, panel programado (sin IA ni voz IQUORA), recordatorios por correo, Whisper | Whisper 3 min/día por negocio + tope global diario = cuota gratis de Cloudflare (~214 min). 1 sucursal, 3 personas |
| **Prueba Pro** | 14 días con tarjeta (trial de Stripe) | Todo Pro | Tope de gasto IA + voz $40 MXN en la prueba |
| **Pro** | $349/mes | Voz IQUORA, IA (180 créditos), cobrar en línea, recordatorios WhatsApp, lista de espera automática, reseñas, Google Calendar, alma y memoria | Hasta 3 personas |
| **Negocio** | $899/mes | Todo Pro + chatbot WhatsApp/Instagram (1,500 mensajes) + 350 créditos | Hasta 3 sucursales y 10 personas |
- **Créditos:** 1 crédito = costo máximo $0.10 MXN. Paquete extra: 100 créditos por $119, a la siguiente factura. No se acumulan.
- "Recepcionista" ya no es un extra: es parte de Negocio.
- Comparativa: `investigacion/08-benchmark-precios-citas.md`.

## Fase 2 del negocio
Servidor propio con modelo local cuantizado con *tool calling*: baja el costo por uso y permite cobrar con créditos propios (`adr/0006`).

## Fuera del hackathon
WhatsApp real, cobros y anticipos reales, datos de salud (falta abogado).
