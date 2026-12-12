# ¡YAKéDO!

> Se dice "¡ya quedó!". Citas por voz para negocios que viven de su agenda: barberías, uñas, tatuajes, estéticas.

**Deskathon 2026 · tema "Agentes para todos".** Hecho por Eddy López y Diego Rosas.

## El problema
Una cancelación es una silla vacía: dinero perdido ese mismo día. Las agendas de hoy se configuran con menús largos,
y saber "¿cómo vamos?" exige aprender el sistema.

## Qué hace
| Producto | Para quién | Qué resuelve |
|---|---|---|
| **Reservas** | El cliente del negocio | Aparta su cita en una liga, sin cuenta: servicio → barbero o "con quien sea" → hora → nombre y teléfono. Cancela con su propia liga. |
| **Alta platicada** | El dueño | Da de alta su negocio platicando. Sube una foto de su lista de precios y el **Lector** propone servicios y precios; el dueño confirma. |
| **Panel que se adapta** | El dueño | Habla o escribe y la pantalla se vuelve la respuesta: agenda, clientes, ventas, sillas del local. |
| **Reagendamiento automático** | El dueño y su lista de espera | Si alguien cancela, propone quién de la lista de espera ocupa el lugar. El dueño aprueba con un toque. Sin IA: es una regla. |

**IA solo donde hay que entender algo** (`adr/0006`): platicar con el dueño, leer un archivo y responder en el panel.
Reservar, cancelar y llenar huecos no gastan IA.

## Cómo está hecho
- **Pantallas:** Vite + React + TypeScript (`apps/reservas`, `apps/panel`, `apps/web`).
- **API:** Cloudflare Workers + Hono + zod (`apps/api-clientes`), con un contrato compartido en `apps/shared`.
- **Datos:** Neon Postgres con **RLS forzado por negocio**: cada consulta corre dentro de `porNegocio()` y la base impide ver datos de otro negocio, aunque el código se equivoque.
- **Sin citas encimadas:** restricción de exclusión `btree_gist` por persona y por silla, probada con reservas simultáneas.
- **Voz:** ElevenLabs Agents con herramientas del lado del cliente. **IA de lectura:** OpenRouter con escalera de modelos por tarea, tope de gasto y bitácora sin texto (`adr/0007`).
- **Dos backends aislados:** los datos de clientes y el panel interno viven en cuentas y bases separadas (`adr/0002`).

## Seguridad
- Aislamiento entre negocios probado: el negocio A nunca ve ni cambia nada del negocio B (API y SQL directo).
- Sesión con cookie firmada, candado CSRF y lista cerrada de orígenes.
- Reservas idempotentes: un reintento por red caída no aparta dos citas.
- Lo que lee la IA es dato, nunca instrucción; su salida pasa por un esquema fijo y el dueño confirma antes de guardar.
- Sin llaves en el repo (escaneado con gitleaks; solo hay secretos de prueba dentro de los tests).

## Correrlo
```bash
npm install
bash init.sh                        # typecheck + tests de todas las apps
cd apps/reservas && npm run dev     # datos de ejemplo: http://localhost:5175/el-guero-barberia
```
Para usar la base real: copia `apps/api-clientes/.dev.vars.example` a `.dev.vars` con tu `DATABASE_URL` de Neon y corre `npx wrangler dev`.

## Ligas
- Panel: https://deskathon-panel.deskathon-clientes.workers.dev
- Reservas: [pendiente de publicar]
- Video (2 min): [pendiente]
