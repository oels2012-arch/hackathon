# Modelo de negocio — ¡YAKéDO! (11 dic 2026, precios oficiales)

Tipo de cambio: 19.92 MXN/USD (FIX Banxico, 11 dic). Precios de los planes **más IVA** (el IVA no es ingreso nuestro).

## Precios que pagamos (fuente oficial)
| Concepto | Precio | Fuente |
|---|---|---|
| Whisper (Cloudflare) | US$0.0005 por minuto de audio | developers.cloudflare.com/workers-ai/platform/pricing |
| Cloudflare Workers Paid | US$5/mes | developers.cloudflare.com/workers/platform/pricing |
| Voz ElevenLabs Flash | US$0.04 por 1,000 caracteres; plan Pro US$99 (2.475 M incluidos) | elevenlabs.io/pricing/api |
| Claude Haiku 5.5 | US$0.10 entrada / US$0.50 salida por millón de tokens | platform.claude.com/docs/en/about-claude/pricing |
| Neon | pago por uso, ~US$15–50/mes a esta escala | neon.com/pricing |
| Composio Pro | US$29/mes; US$0.0003 por llamada, US$0.003 por aviso (trigger) | composio.dev/pricing/platform |
| Stripe MX | 3.6% + $3 MXN (+IVA) por cobro; Billing +0.7% | stripe.com/mx/pricing |
| WhatsApp (Meta) | Lo paga **cada negocio** a Meta (conecta su propio número). Utilidad ≈ US$0.0085 (no oficial). Respuestas de servicio: 1,000 gratis al mes por número | developers.facebook.com/docs/whatsapp/pricing |

## Costo por negocio al mes (supuestos de uso)
| Plan | Cobramos | Nos cuesta | Nos queda |
|---|---|---|---|
| Gratis | $0 | ~$1.5 (Whisper 75 min + servidor; voz pregrabada = $0) | −$1.5 |
| Pro | $299 | ~$38 (voz IA 20k caracteres $16 · IA $1 · Stripe $18 · Composio y servidor $3) | **$261 (87%)** |
| Recepcionista (extra) | +$399 | ~$60 (IA 500 mensajes $6 · avisos de Composio $30 · Stripe $23) | **$339 (85%)** |

Costos fijos: ~US$183/mes ≈ **$3,650 MXN** (Cloudflare, Neon, ElevenLabs Pro, Composio Pro). Sin sueldos.

## Escenario 1,000 negocios (80% gratis, 15% Pro, 5% Pro + Recepcionista)
- Ingreso: 150 × $299 + 50 × $698 = **$79,750 MXN/mes**
- Costos: 800 × $1.5 + 200 × $38 + 50 × $60 + $3,650 = **$15,450**
- Margen antes de impuestos: **$64,300 (81%)**
- Margen neto (ISR ~30%): **~$45,000 (56%)**

## Punto de equilibrio
Cada negocio, en promedio, deja ~$68 al mes → con **~55 negocios** cubrimos los fijos.

## Riesgos
- Si se usa ElevenLabs Agents (voz en vivo por minuto, US$0.08/min + IA) en lugar de voz por texto, el costo de Pro sube ~$30.
- WhatsApp ya no es gratis arriba de 1,000 respuestas por número al mes (lo paga el negocio, pero puede frenar la venta).
- No confirmado: tarifa oficial de WhatsApp México; si la comisión de Stripe ya incluye IVA.
