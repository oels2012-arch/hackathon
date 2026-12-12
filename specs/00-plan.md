# Plan de trabajo — ¡YAKéDO! · Deskathon

Estado: **acomodo por productos aprobado por Eddy (11 dic). Falta el sí de Diego.** Entrega: sábado 12 dic, 12:00 p.m.
Resumen para presentar: `docs/arranque-equipo.md` · Producto: `PRODUCT.md` · Decisiones: `adr/` · Tareas: `features.json`.

## 1. Productos (quien hace un producto lo hace completo: pantalla + API + tablas + agentes)
| # | Producto | Pantalla | API (cajón en `apps/api-clientes/src/`) | Tablas | Agentes | Quién | Prioridad |
|---|---|---|---|---|---|---|---|
| 0 | **Cimientos** | — | `base/` (router, BD, errores, correlation ID, sesión del dueño) | negocio, persona, servicio, horario, cliente | — | Claude (sesión infraestructura) | 🔴 primero |
| 1 | **Reservas** | `apps/reservas` | `reservas/` (disponibilidad, crear y cancelar cita) | cita (sin traslapes) | — | Diego | 🔴 |
| 2 | **Alta platicada** | `apps/panel/src/alta/` | `alta/`, `lector/` | alta (avance), archivo | Lector + Configurador | Eddy (pantalla + modo alta) · Diego (Lector) — cambio 11 dic | 🔴 |
| 3 | **Panel del cliente** | `apps/panel` (orbe + 4 esquinas) | `panel/` (vistas + pregunta → pantalla) | solo lee | Agente del panel | Eddy | 🔴 |
| 4 | **Actualizar lista de espera** (antes "llenahuecos"; solo planes de paga, adr/0008) | el aviso se ve en `apps/panel` (lo pinta Eddy) | `llenahuecos/` | lista_espera, oferta | Llenahuecos | Diego | 🔴 |
| 5 | **Web de presentación** | `apps/web` | — | — | — | Eddy | 🟡 |
| 6 | **Panel interno** | `apps/interno` | `apps/api-interna` (+ aviso firmado desde clientes) | negocio_registrado, evento (base interna) | — | Diego | 🟢 si alcanza |
| 7 | **Video** | `video/` | — | — | — | Eddy | 🔴 |

**Agentes mínimos (`adr/0006`, 11 dic): IA solo donde hay que entender algo.**
| Pieza | ¿IA? | Tipo | Qué hace | Quién | Sábado |
|---|---|---|---|---|---|
| **Asistente del dueño** — núcleo (voz/texto + ElevenLabs + enrutador de herramientas) | Sí | Externo (habla con el dueño) | Un solo agente; entiende y llama herramientas | **Eddy** | ✅ |
| Asistente — modo **panel** (herramientas: mostrar vista, responder cifra/gráfica/lista) | Sí (misma llamada) | Externo | La pregunta se vuelve pantalla | **Eddy** | ✅ |
| Asistente — modo **alta** (herramientas: guardar dato, pedir archivo, siguiente pregunta, aplicar plantilla de giro, avanzar/publicar T-105) | Sí (misma llamada) | Externo | Guía el alta; solo pregunta lo que falta | **Eddy** (herramientas de back T-105: Diego) | ✅ |
| **Lector** | Sí (foto/PDF); Excel sin IA | Interno | Saca servicios, precios, horarios y clientes de un archivo | **Diego** | ✅ |
| Lista "qué falta" del alta + plantillas por giro | No | Interno | Regla: compara la ficha con lo obligatorio; plantilla da palabras y ejemplos | **Diego** | ✅ |
| **Llenahuecos** | No | Interno (automatización) | Cancelación → candidatos de la lista de espera por servicio/horario/orden → el dueño aprueba | **Diego** (aviso lo pinta Eddy) | ✅ |
| Recordatorios | No | Interno | Mensaje un día antes | — | ❌ después (Meta) |
| Chatbot WhatsApp/Instagram (plan Negocio, adr/0008; antes "Recepcionista") | Sí | Externo (cliente final) | Contesta y agenda | Diego (T-090/T-091) | ❌ después; ADR nuevo por adr/0006 |
**Orden para construirlos sin cruzarse:** 1) contrato de herramientas en `apps/shared/src/herramientas.ts` (infraestructura, ya) → 2) Eddy: núcleo del asistente + modo panel en `apps/panel/src/asistente/` → 3) Diego: modo alta (sus herramientas en `apps/panel/src/alta/`) + Lector + reglas, enchufándose al núcleo. Un solo agente en ElevenLabs, dos modos.
Regla: los agentes proponen, el dueño decide lo importante.

Design system (`design-system/`, Eddy) va antes de las pantallas. Archivos subidos: R2 `deskathon-archivos` (cuenta clientes).

## 1b. Quién publica (Eddy, 12 dic madrugada)
- **Neon `main` (producción) y `deskathon-api-clientes`:** solo la sesión de infraestructura, desde `main`, antes del congelado de las 9:00, con `init.sh` verde y revisor independiente. Orden: rol `app_stripe` → migraciones 0001→0804.
- **Diego:** migra y prueba en Neon `dev`; publica `deskathon-reservas` (y su `apps/interno`/`api-interna` en la cuenta Interno).
- **Panel y web:** las sesiones de Eddy.

## 2. Dónde vive cada cosa
| Pieza | Cuenta Cloudflare | Base Neon |
|---|---|---|
| web, reservas, panel, api-clientes | Deskathon clientes | `deskathon-clientes` |
| interno, api-interna | Deskathon Interno | `deskathon-interno` |

**Datos generales:** sirve a cualquier negocio con citas (persona del equipo, lugar, servicio, cliente, cita) y cada negocio guarda su vocabulario. La barbería es solo el ejemplo.

## 3. Reglas de construcción (Claude las exige a cada subagente; fuente `docs/buenas-practicas-ia.md`)
| Regla | En ¡YAKéDO! |
|---|---|
| Spec antes de código | requirements EARS + design + tasks, aprobados por un humano |
| Contrato primero | `apps/shared`: tipos y validaciones (zod) de datos, vistas y rutas. Cambia solo con el sí de los dos |
| Monolito modular | Un Worker por API, un cajón por producto. Nada de microservicios |
| Citas sin traslapes | Restricción de exclusión en Postgres (`btree_gist`), no solo código. Test |
| Cada negocio ve lo suyo | Todo lleva `negocio_id`; toda consulta filtra. Test |
| IA aislada de lo crítico | Reservar/cancelar nunca espera a un modelo. IA con tiempo límite, 2 reintentos con espera creciente + jitter, circuit breaker |
| Agentes por pasos | Alta y llenahuecos = máquinas de estados con transiciones validadas |
| Correlation ID | En cada petición, logs y llamadas entre APIs |
| BD normalizada | 3NF, índices B-Tree en lo que se consulta (`negocio_id`, `inicio`) |
| Sin RAG por ahora | El lector manda el archivo directo a Claude. Si hay FAQ después: pgvector en el mismo Postgres |
| Secretos | `wrangler secret put` / `.dev.vars`. api-clientes nunca tiene la conexión interna |
| Demostración forzada | `init.sh` verde + tests críticos + screenshots 390 px y 1440 px |

## 4. Sesiones (una por frente, cada una en su copia de carpeta)
| Sesión | Persona | Productos | Carpeta de trabajo | Rama |
|---|---|---|---|---|
| infraestructura | Eddy (Claude dirige) | 0 Cimientos + contrato + revisión | `~/deskathon` | `main` (solo docs) / `t-010-cimientos` |
| panel | Eddy | 3 Panel (incluye pintar el aviso del llenahuecos) | `~/deskathon-wt/panel` | `t-030-panel` |
| web | Eddy | Design system + 5 Web | `~/deskathon-wt/web` | `t-050-web` |
| video | Eddy | 7 Video | `~/deskathon-wt/video` | `t-070-video` |
| principal | Diego | Coordinar, PRs | su clon `~/deskathon` | `main` |
| reservas | Diego | 1 Reservas + 4 Llenahuecos | `~/deskathon-wt/reservas` | `t-020-reservas` |
| alta | Diego | 2 Alta platicada | `~/deskathon-wt/alta` | `t-021-alta` |
| interno | Diego | 6 Panel interno | `~/deskathon-wt/interno` | `t-060-interno` |

Crear una copia de carpeta: `git worktree add ../deskathon-wt/<sesión> -b <rama>`. Nunca dos sesiones en la misma carpeta.

## 5. Horario
| Bloque | Diego | Eddy | Claude (infra) |
|---|---|---|---|
| Vie, comida | Sesiones escriben specs | Sesiones escriben specs | Cimientos (spec) + contrato borrador |
| Vie, tarde | Reservas | Design system + loader | Cimientos construidos + datos demo |
| Vie, noche | Alta (lector + configurador) + llenahuecos | Panel orbe + aviso del llenahuecos | Revisión de cada entrega |
| Sáb 07–09 | Integración y despliegue | Web + pruebas en celular | Despliegue y revisión |
| **Sáb 09:00** | 🧊 Se congelan funciones | 🧊 | 🧊 |
| Sáb 09–11:30 | Panel interno (si sobra) | Video | Repo público limpio |
| Sáb 11:30 | Entrega | Entrega | Entrega |

**Si nos atrasamos se recorta:** 1) panel interno, 2) web sencilla. Nunca: reservas, alta, panel, llenahuecos.

## 6. Fase 2 del negocio (no hackathon)
Servidor propio con modelo local cuantizado con *tool calling*; cobro por créditos propios; baja el costo por uso (`adr/0006`).

## 6b. Costo del MVP (menos de ~$25 USD)
Cloudflare y Neon: $0 (gratis). ElevenLabs Agents: ~$0.08 USD/min (Creator $22/mes; confirmar). Claude para leer documentos: centavos. WhatsApp de prueba: $0.

## 7. Modelo de negocio — PLANES FINALES (Eddy, 11 dic noche)
Fuente única: `PRODUCT.md` ("Cómo gana dinero") y `adr/0008-planes-finales.md`. Precios con IVA incluido.
| Plan | Precio | Qué trae |
|---|---|---|
| Gratis | $0 | Agenda, reservas, panel programado sin IA ni voz (contesta escrito), recordatorios por correo |
| Prueba Pro | 14 días con tarjeta | Todo Pro, tope de gasto $40 MXN |
| Pro | $349/mes | Voz IQUORA, IA 180 créditos, cobrar en línea, WhatsApp, lista de espera automática |
| Negocio | $899/mes | Todo Pro + chatbot WhatsApp/Instagram + hasta 3 sucursales y 10 personas |

## 8. Después del hackathon
1. Dominio y marca ¡YAKéDO!; logo final. 2. Cloudflare de pago ($5 USD/mes) y Neon por uso con respaldos.
3. Trámite con Meta (Tech Provider, verificación, App Review). 4. Cobros reales (Mercado Pago o Stripe).
5. Aviso de privacidad, términos, contrato de encargado: abogado. 6. Piloto con 5 barberías reales.

## 9. Decidido y pendiente
- [x] Nombre **¡YAKéDO!** · frase "La forma más fácil de llevar tu negocio." · acomodo por productos (Eddy).
- [x] Neon y Cloudflare separados clientes/interno. Diego: Editor en Neon (deskathon-*); Cloudflare Administrator (aceptar correos).
- [ ] Diego: sí al acomodo, a `adr/0003-voz-elevenlabs.md` y al contrato `apps/shared`.
- [ ] Anticipos: fuera del MVP (en `docs/producto/funciones-y-conexiones.md` aparecen dentro; manda este plan).
