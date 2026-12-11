# T-030 · Panel del cliente — Diseño

## 1. Piezas
| Pieza | Dónde | Qué |
|---|---|---|
| Pantalla | `apps/panel` (Vite + React, build a `dist/`, Worker `deskathon-panel`, cuenta Deskathon Clientes) | Orbe, 4 esquinas, vistas, respuesta, aviso |
| API | `apps/api-clientes/src/panel/` (Hono) | `GET /panel/vistas/:vista`, `POST /panel/preguntar` |
| Contrato | `apps/shared/src/vistas.ts` | Forma de datos de cada vista y de `respuesta.datos` (**cambio en shared: pide el sí de Diego**) |
| Voz | ElevenLabs Agents (adr/0003, aún propuesta) | Solo oído y voz; el cerebro es `/panel/preguntar` |

## 2. Pantalla
```
Escritorio (≥768)                    Celular (<768)
┌───────────────────────────────┐    ┌──────────────┐
│ Agenda              Clientes  │    │   [aviso]    │
│                               │    │              │
│            ( orbe )           │    │   ( orbe )   │
│   [ ¿Qué quieres saber? ]     │    │  [pregunta]  │
│                               │    │              │
│ Lista de espera       Ventas  │    ├──────────────┤
└───────────────────────────────┘    │ Ag Cl Le Ve  │ ← barra inferior
                                     └──────────────┘
```
- Estado en la URL (`/agenda`, `/ventas`, `/respuesta`) para que "atrás" funcione y se pueda grabar el video por escena.
- Transformación: el orbe se encoge a una esquina y la vista crece desde el atajo elegido (entrada y salida). Con reduced motion: fundido.
- Aviso del llenahuecos: franja arriba de todo, encima de cualquier vista.

## 3. Formas de datos (propuesta para `apps/shared`)
Todo dinero en centavos + moneda. Fechas ISO con zona del negocio.
| Vista | Forma |
|---|---|
| agenda | `{ dia, personas: [{ id, nombre, citas: [{ id, inicio, fin, cliente, servicio, estado }], huecos: [{ inicio, fin }] }] }` |
| clientes | `{ activos_mes, frecuentes: [{ id, nombre, visitas, ultima }], no_han_vuelto: [{ id, nombre, ultima }] }` |
| lista_espera | `{ ofertas_pendientes: n, personas: [{ id, nombre, servicio, desde }] }` |
| ventas | `{ periodo, total, total_anterior, por_dia: [{ dia, total }], por_persona: [...], por_servicio: [...] }` |
| respuesta.datos | `cifra`: `{ valor, unidad, comparacion? }` · `grafica`: `{ forma: 'barras'\|'linea', puntos: [{ etiqueta, valor }] }` · `lista`: `{ filas: [{ texto, detalle? }] }` |

**Dependencias:** agenda y ventas leen `cita` (T-020, Diego); lista de espera lee `lista_espera`/`oferta` (T-040, Diego). Mientras esas tablas no existan, la pantalla usa **datos de ejemplo** que pasan por los mismos esquemas zod (un interruptor `VITE_DATOS=ejemplo`). Cuando lleguen, se cambia a la API sin tocar la pantalla.

## 4. Agente del panel
```
pregunta (texto o voz→texto) → POST /panel/preguntar
  → Claude (llamarIA, 8 s, tool use) elige UNA consulta del catálogo + parámetros
  → el Worker corre esa consulta con porNegocio (SQL escrito por nosotros)
  → arma { tipo, titulo, frase, datos } con el vocabulario → valida → pantalla
```
Catálogo cerrado (genérico para cualquier giro):
| Consulta | Parámetros | Tipo |
|---|---|---|
| `ventas_total` | periodo (hoy, semana, mes) | cifra |
| `ventas_por` | por (persona, servicio, día), periodo | gráfica |
| `citas_del_dia` | día, persona? | lista |
| `huecos_libres` | día, persona? | lista |
| `cancelaciones` | periodo | cifra |
| `clientes_frecuentes` / `no_han_vuelto` | — | lista |
| `lista_espera` | servicio? | lista |
| `fuera_de_catalogo` | — | frase + 3 sugeridas |

- La IA solo ve: la pregunta, el vocabulario, nombres de personas y servicios, y la fecha de hoy. Nunca teléfonos/correos.
- La frase-insight la arma el Worker con plantilla + números reales (la IA no inventa cifras). Opcional si alcanza: la IA redacta la frase a partir de los números ya calculados.
- Secreto nuevo en api-clientes: `ANTHROPIC_API_KEY` (wrangler secret / .dev.vars).

### Voz
ElevenLabs Agent con una *client tool* `armar_pantalla({ pregunta })` que llama al mismo `/panel/preguntar` y regresa `frase` para que la voz la diga. Si ElevenLabs no está listo, plan B: dictado del navegador (Web Speech) → mismo camino. Se decide con Diego (adr/0003).

## 5. Aviso del llenahuecos
- Sondeo `GET /ofertas` cada 20 s (pausa si la pestaña no está visible). Más simple que sockets y suficiente para la demo.
- Texto con vocabulario: "{cliente} puede a las {hora} con {persona}. ¿Le aviso?" Botones Sí / No → aprobar/rechazar (rutas de Diego).
- Forma de la oferta: la define Diego en T-040; el panel se adapta.

## 6. Estructura de `apps/panel/src`
`app/` (rutas, sesión) · `orbe/` (orbe, entrada, voz) · `vistas/` (agenda, clientes, lista-espera, ventas, respuesta) · `graficas/` · `aviso/` · `datos/` (cliente API + datos de ejemplo) · `palabras.ts` (vocabulario) · `alta/` = Diego, no se toca.

## 7. Riesgos
| Riesgo | Plan |
|---|---|
| Design system no está listo | Armo estructura y lógica con tokens provisionales en un solo archivo; se reemplaza al llegar `design-system/tokens.css` |
| Tablas de Diego tardan | Datos de ejemplo con los mismos esquemas |
| La IA tarda en la demo | Tiempo límite + sugeridas; las preguntas del video se prueban antes |
| Cookie entre dominios workers.dev | Ya resuelto en T-010 (SameSite=None + ORIGENES); agregar el origen del panel |
