# Modelo de negocio — ¡YAKéDO! (11 dic 2026, v2 corregida con Eddy)

> **⚠️ PLANES FINALES:** ver `adr/0008-planes-finales.md`. Pro **$349** y Negocio **$899** (el chatbot "Recepcionista" ya no es extra: es parte de Negocio). Las tablas de abajo con $299/$698 son el borrador anterior.
>
> | Por cliente al mes | Pro $349 | Negocio $899 |
> |---|---|---|
> | IVA | −$48.14 | −$124.01 |
> | Stripe | −$20.89 | −$48.32 |
> | Limpio | $279.97 | $726.67 |
> | IA + voz + Whisper (peor caso, cadena propia) | −$23.98 | −$63.00 |
> | **Ganancia** | **$256 (91%)** | **$664 (91%)** |


Tipo de cambio 19.92 MXN/USD (Banxico, 11 dic). **Precios con IVA incluido**: el precio se come IVA y Stripe.
Fuentes oficiales: Cloudflare (workers-ai/platform/pricing, workers/platform/pricing), ElevenLabs (pricing/api), Anthropic (pricing), Neon (pricing), Composio (pricing/platform), Stripe MX (stripe.com/mx/pricing).

## Sin clientes = $0 al mes
Todo es "de pago por uso" y se apaga solo cuando no hay tareas (Workers no corren si nadie los llama; Neon se duerme).
| Servicio | Sin clientes | Cuándo empieza a cobrar |
|---|---|---|
| Cloudflare (2 cuentas) | $0 plan gratis (100k peticiones/día; Whisper: 10k neurons/día gratis ≈ 214 min de audio al día) | Arriba de eso: US$5/mes |
| Neon (2 proyectos) | $0 plan gratis | Al crecer la base: pago por uso |
| Composio | $0 plan Hobby (100k llamadas, 50k avisos al mes) | Arriba: US$29/mes |
| Claude Haiku | $0 si no se usa (compra mínima única US$5) | Por uso |
| Stripe | $0 | Solo comisión por cobro |
| ElevenLabs | Grabar una vez las frases de la versión gratis: 1 mes Creator US$11 (1er mes) y se cancela | Creator US$22/mes cuando haya clientes Pro (alcanza para ~30) |

**Gasto único de arranque: ~US$16 (~$320 MXN). Mensual sin clientes: $0.**

## Plan Gratis nos cuesta $0
Lo único con costo es Whisper (US$0.0005/min). Un dueño que habla 2.5 min al día = 75 min/mes = $0.75 MXN, pero Cloudflare regala ~214 min diarios: cubre ~85 usuarios gratis activos. La voz es pregrabada ($0) y los datos son lecturas a la base (gratis a esta escala).

## Cuánto nos queda de cada plan (IVA y Stripe ya descontados)
| | Pro $299 | Pro + Recepcionista $698 |
|---|---|---|
| IVA (16% incluido) | −$41.24 | −$96.28 |
| Stripe (3.6% + $3 + IVA, + 0.7% Billing) | −$18.40 | −$38.30 |
| **Limpio para nosotros** | **$239.36** | **$563.42** |
| Tope de gasto en IA (créditos incluidos) | −$18 | −$43 |
| **Mínimo que nos queda (usando TODO)** | **$221 → 92%** | **$520 → 92%** |
| Uso normal (~40% de créditos) | $232 → 97% | $546 → 97% |

## Créditos (tope de gasto)
- **1 crédito = lo que nos cuesta como máximo $0.10 MXN.**
- Acción con IA con respuesta hablada (análisis, varias tareas en una frase) = 1 crédito (Haiku ~$0.013 + voz corta ~$0.08).
- Mensaje contestado por la recepcionista = 1/4 de crédito (Haiku ~$0.015; recibir por el webhook de Meta cuesta $0).
- **Pro: 180 créditos/mes** (≈180 acciones con IA). **Recepcionista: +250 créditos** (≈1,000 mensajes).
- Al llegar al tope se pausa lo de IA (lo gratis sigue). Paquete extra: **100 créditos = $119**, se suma a la siguiente factura (sin cobro aparte) → nos deja 90%.
- Los créditos no usados NO se acumulan.

## Qué trae cada plan
- **Gratis:** página de reservas, citas, panel por voz programado, actualizar lista de espera (el dueño confirma), alta platicada.
- **Pro ($299):** cobrar en línea (anticipos al reservar y pago con liga; le configuramos su pasarela con Stripe: el negocio llena sus datos en el formulario de Stripe), recordatorios automáticos por WhatsApp desde su número, actualizar lista de espera en automático, "te extrañamos" a quien no vuelve, pedir reseña en Google, sincronizar Google Calendar, análisis con IA, alma y memoria del asistente.
- **Pro + Recepcionista ($698):** contesta WhatsApp e Instagram 24/7 por el negocio, agenda/mueve/cancela desde el chat, manda liga de anticipo, pasa a humano cuando no sabe.
- WhatsApp: los mensajes los paga cada negocio a Meta (conecta su número). Meta cobra las respuestas arriba de 1,000 al mes por número.

## Escenario 1,000 negocios (80% gratis, 15% Pro, 5% Pro + Recepcionista)
- Limpio (sin IVA ni Stripe): 150 × $239 + 50 × $563 = **$64,100 MXN/mes**
- Costos: IA al 40% de uso (150 × $7 + 50 × $17 = $1,900) + fijos (Cloudflare $100, Neon ~$600, Composio $580, ElevenLabs Creator/Pro ~$2,000) ≈ **$5,200**
- **Margen antes de ISR: ~$59,000 (92%)**

## Equilibrio
Con 0 clientes gastamos $0. El primer cliente Pro paga el ElevenLabs Creator (US$22 ≈ $438) casi solo: con **2 clientes Pro** el sistema ya deja ganancia.

## Por confirmar
Tarifa oficial de WhatsApp México; si Stripe MX suma IVA a su comisión (supusimos que sí); costo de Stripe Connect para cobrar a nombre del negocio; límites exactos del plan gratis de Neon.
