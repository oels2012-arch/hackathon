# Plan breve — Citas (nombre por definir) · Deskathon

Estado: **borrador, falta aprobación de Eddy y Diego.** Entrega: sábado 12 dic, 12:00 p.m.

## Qué es (una frase)
**"La forma más fácil de llevar tu negocio."** (elegida por Eddy, 11 dic)
Qué hace: lo das de alta hablando, tu panel te responde cuando le hablas y un agente cuida tu agenda (llena cancelaciones, manda recordatorios).

## Para quién
Negocios con sillas: barberías, uñas, tatuajes, estética, dentistas, clínicas. **Demo: barbería.**

## Lo "wow" (lo que se ve en el video)
1. **Alta hablada o escrita**: el dueño sube su lista de precios, foto o Excel; el agente lee y solo pregunta lo que falta.
2. **Llenahuecos**: alguien cancela → el agente avisa a la lista de espera → la silla se vuelve a llenar sola.
3. **Panel que cambia por voz**: "¿cuánto vendí esta semana?" y la pantalla se arma.

## Fuera del alcance (sábado)
- WhatsApp que contesta (servicio "Recepcionista"): requiere aprobación de Meta. Se muestra como "próximamente".
- Cobros reales y anticipos. Datos de salud reales (falta abogado).

## Modelo de negocio (hipótesis, `investigacion/08-benchmark-precios-citas.md`)
| Plan | Precio | Qué trae |
|---|---|---|
| Gratis | $0 | Página de citas, agenda, alta hablada, panel básico |
| Pro | $299 MXN/mes hasta 3 personas (+$79 c/u) | Recordatorios, llenahuecos, panel por voz libre |
| Recepcionista | +$399 MXN/mes | Bot de WhatsApp (después) |

## Piezas y dónde vive cada una
**Regla:** lo de los clientes y lo nuestro nunca comparten base, claves ni cuenta.

| Pieza | Quién la usa | Cloudflare | Neon |
|---|---|---|---|
| `deskathon-web` (web + página de citas) | Público y clientes del negocio | Cuenta **Deskathon Clientes** | — |
| `deskathon-panel` (panel del dueño) | El dueño de la barbería | Cuenta **Deskathon Clientes** | — |
| `deskathon-api-clientes` | Web y panel | Cuenta **Deskathon Clientes** | `deskathon-clientes` |
| `deskathon-api-interna` (+ admin nuestro) | Eddy y Diego | Cuenta **Deskathon Interno** | `deskathon-interno` |

- Si clientes necesita un dato interno: api-interna expone un endpoint mínimo con token firmado. Nunca acceso directo.
- Voz: ElevenLabs Agents con client tools (propuesta). Agente: Claude desde el Worker que corresponda.
- Frontend: Vite + React; animación GSAP + ScrollTrigger + Lenis.

## Orden de construcción
1. Referencias → preguntas → design system (Eddy).
2. Esqueletos de las dos APIs + usuarios de BD separados + prueba de aislamiento (Diego).
3. Alta hablada → agenda → llenahuecos → panel por voz.
4. Web con scrollytelling + loader.
5. Video (~2 min, voz IQUORA).

## Falta decidir
- [ ] Nombre del producto.
- [ ] Aprobar este plan (Eddy y Diego).
- [x] Cuentas Cloudflare **Deskathon clientes** y **Deskathon Interno** creadas (vacías).
- [x] Frase: "La forma más fácil de llevar tu negocio."
- [ ] Dar acceso a Diego (lo hace Eddy en la consola; la terminal no tiene permiso):
  - Neon: org Typegreen → People → Invite, rol **Collaborator** (no ve nada) → en cada proyecto deskathon-* Settings → Project permissions → **Editor**.
  - Cloudflare: en Deskathon clientes y Deskathon Interno, Access management → Members → Invite, rol **Administrator**. Nunca en las cuentas TYPEGREEN.
