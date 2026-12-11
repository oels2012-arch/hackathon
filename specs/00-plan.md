# Plan breve — ¡YAKéDO! (citas por voz) · Deskathon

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
- [x] Nombre del producto: ¡YAKéDO! (`adr/0004-nombre.md`).
- [ ] Aprobar este plan (Eddy y Diego).
- [x] Cuentas Cloudflare **Deskathon clientes** y **Deskathon Interno** creadas (vacías).
- [x] Frase: "La forma más fácil de llevar tu negocio."
- [x] Neon: Diego es Collaborator en la org Typegreen + Editor solo en deskathon-interno y deskathon-clientes (verificado: sin acceso a typegreen-interno).
- [x] Cloudflare: Diego invitado como Administrator solo en Deskathon clientes y Deskathon Interno (pendiente que acepte el correo).

## Productos y reparto (propuesta, 11 dic)
| Producto | Carpeta | Dueño propuesto |
|---|---|---|
| Web de presentación + página de reservas | `apps/web` | Eddy |
| Panel del cliente: pantallas (agenda, lista, gráfica, ficha, sillas, cifra) | `apps/panel` | Eddy |
| Panel del cliente: voz y agentes (alta, panel, llenahuecos, lector) | `apps/panel` (voz) + `apps/api-clientes` | Diego o Claude |
| api-clientes + base clientes | `apps/api-clientes` | Diego o Claude |
| Panel interno + api-interna | `apps/interno`, `apps/api-interna` | Al final, si alcanza |
| Design system + loader | `design-system/` | Eddy (o Diego) |
| Infra Cloudflare y Neon | — | Eddy |
| Video (~2 min, voz IQUORA) | `video/` | Eddy |
| Repo público, README, descripción | — | Diego |

Diego decide en qué ayuda cuando llegue. **Primero:** un acuerdo en `apps/shared` (qué pantallas existen, qué datos recibe cada una, rutas de la API) para que pantallas y voz se hagan en paralelo.

## Sesiones de trabajo (Warp / Claude Code)
Una sesión por producto, cada una en su carpeta y su rama. Al abrir: "Lee AGENTS.md, progress/current.md, PRODUCT.md y specs/<sesión>. Trabaja sólo en apps/<carpeta>."
0 Acuerdo (`apps/shared`) · 1 Infra · 2 Web y reservas · 3 Pantallas del panel · 4 api-clientes · 5 Voz y agentes · 6 Interno · 7 Video.

## Costo del MVP (menos de ~$25 USD)
Cloudflare y Neon: $0 (planes gratis). ElevenLabs Agents: ~$0.08 USD/min (Creator $22/mes; confirmar en su página). Claude para leer documentos: centavos. WhatsApp de prueba: $0.

## Después del hackathon (producción)
1. Revisar dominio y marca ¡YAKéDO!; logo final.
2. Cloudflare de pago ($5 USD/mes) y Neon por uso, con respaldos.
3. Trámite con Meta (Tech Provider, verificación, App Review): empezar la semana siguiente.
4. Cobros reales (Mercado Pago o Stripe).
5. Aviso de privacidad, términos, contrato de encargado: abogado.
6. Piloto con 5 barberías reales.
