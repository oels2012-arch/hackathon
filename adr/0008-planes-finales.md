# ADR 0008 — Planes finales y modelo de IA

- **Estado:** aceptada por Eddy (11 dic 2026, noche).
- **Reemplaza:** los planes "Pro $299 + Recepcionista +$399" y "Con voz $349 / Negocio $899" de borradores anteriores.

## Decisión
| Plan | Precio (IVA incluido) | Qué trae | Límites |
|---|---|---|---|
| **Gratis** | $0 | Agenda, página de reservas, panel programado con la misma calidad visual (gráficas y animaciones), contesta **escrito**, recordatorios por correo | Sin IA ni voz. Oído: navegador primero, Whisper de respaldo (3 min/día por negocio y tope global = cuota gratis de Cloudflare). 1 sucursal, 3 personas |
| **Prueba Pro** | 14 días con tarjeta (trial de Stripe) | Todo Pro | Tope de gasto IA + voz $40 MXN |
| **Pro** | **$349/mes** | Voz IQUORA, IA (180 créditos), cobrar en línea, recordatorios por WhatsApp, actualizar lista de espera automático, "te extrañamos", reseñas, Google Calendar, alma y memoria | Hasta 3 personas |
| **Negocio** | **$899/mes** | Todo Pro + chatbot que contesta WhatsApp e Instagram (1,500 mensajes) + 350 créditos | Hasta 3 sucursales y 10 personas |

- **Créditos:** 1 crédito = costo máximo $0.10 MXN. Paquete extra 100 créditos = $119, a la siguiente factura. No se acumulan. Al tope se pausa la IA y lo gratis sigue.
- **Cobro:** solo pago mensual con Stripe (3.6% + $3 + IVA, +0.7% Billing). Sin meses sin intereses.
- **Margen objetivo:** ≥ 90% de lo que queda después de IVA y Stripe (Pro $349 → 91%; Negocio $899 → 91%).
- **Sin clientes el sistema cuesta $0/mes** (planes gratis de Cloudflare, Neon, Composio; IA y voz por uso).

## IA y voz en producción
- Cadena propia: **Whisper (Cloudflare) escucha → GLM 5.3 por OpenRouter piensa (Haiku 5.5 de respaldo si tarda > 2.5 s o falla) → ElevenLabs pone la voz IQUORA** (`5Fn67DOUB7bmJYb8tMaH`). Costo medido objetivo ≈ $0.15 MXN por pregunta hablada.
- El agente conversacional de ElevenLabs (cobra por minuto, medido ≈ $0.68 MXN por pregunta hablada) se usa solo en la demo del hackathon, con tope de $20 USD.
- WhatsApp/Instagram: cada negocio conecta su cuenta (Composio para conectar y mandar; recibir por webhook oficial de Meta). Los mensajes los paga el negocio a Meta.

## Nombres en pantalla
- "**Actualizar lista de espera**" (nunca "huecos" ni "llenahuecos").

## Detalle y cuentas
`investigacion/09-modelo-de-negocio.md`, `investigacion/11-modelo-creditos.md`, `PRODUCT.md`.
