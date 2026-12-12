# T-035 · Finanzas del negocio — Diseño técnico

- **Backend:** `api-clientes` (nunca `api-interna`). Sin IA, sin servicios nuevos.
- **Base:** Neon `deskathon-clientes`, migración nueva (número a confirmar con infraestructura; propuesta `0901_finanzas.sql`, después de la `0801` de T-033).

## 1. Datos

### Tabla `gasto`
| Columna | Tipo | Regla |
|---|---|---|
| `id` | uuid PK | `gen_random_uuid()` |
| `negocio_id` | uuid FK negocio | default `app.negocio_id`; índice `gasto_negocio_idx` |
| `nombre` | text | 1–80 caracteres ("Renta del local") |
| `categoria` | text | CHECK `renta, luz, agua, gas, sueldos, insumos, comisiones, otros` |
| `tipo` | text | CHECK `directo, fijo` |
| `forma` | text | CHECK `monto, porcentaje`; `porcentaje` solo si `categoria = 'comisiones'` |
| `monto_centavos` | integer null | `> 0` y `<= 1_000_000_000` cuando `forma = 'monto'`, si no NULL |
| `porcentaje_bp` | integer null | 1–10000 (40 % = 4000) cuando `forma = 'porcentaje'`, si no NULL |
| `periodicidad` | text | CHECK `mensual, quincenal, semanal, unica` (`porcentaje` → siempre `mensual`, no se prorratea) |
| `desde` | date | desde cuándo aplica (en `unica`, el día del gasto) |
| `hasta` | date null | fin exclusivo; NULL = sigue vigente. CHECK `hasta > desde` |
| `con_factura` | boolean | default false (cuenta su IVA como acreditable) |
| `creado`, `cambiado` | timestamptz | default now() |

Índice para el cálculo: `(negocio_id, desde, hasta)`.

### Tabla `negocio_fiscal` (una fila por negocio)
| Columna | Tipo | Regla |
|---|---|---|
| `negocio_id` | uuid PK FK | |
| `regimen` | text | CHECK `resico_pf, otro, no_se`; default `resico_pf` |
| `cobra_iva` | boolean | default true |
| `precios_con_iva` | boolean | default true |
| `cambiado` | timestamptz | |

Si no hay fila, la API usa los defaults (no se crea fila hasta que el dueño cambie algo).

### Cambios a `alta` (carril de Diego / infraestructura)
| Qué | Dónde |
|---|---|
| Paso `gastos` entre `horarios` y `clientes` | CHECK `alta_paso_ck` (0301), trigger `alta_candado_paso` (0602), `PASOS_ALTA` (`apps/shared/src/alta.ts`), `TRANSICIONES` (`alta/pasos.ts`) |
| Columnas `gastos_saltado boolean`, `gastos_respondidos text[]` | `alta` + `GRANT UPDATE` de esas dos columnas a `app_clientes` |
| Transiciones | Nuevas: `horarios → gastos`, `lugares → gastos` (avanzar) y `gastos → clientes` (avanzar y saltar). Se quitan: `horarios → clientes` y `lugares → clientes`. |

### Seguridad (igual que el resto)
- `ENABLE` + `FORCE ROW LEVEL SECURITY`, política `solo_su_negocio` en `gasto` y `negocio_fiscal`.
- `GRANT SELECT, INSERT, UPDATE ON gasto, negocio_fiscal TO app_clientes` — **sin DELETE** (se da de baja con `hasta`).
- El dueño nunca escribe `negocio_id` a mano: lo pone el default de la sesión y lo revisa la política.

### Histórico (tabla `historial` de T-033)
| Acción | `entidad` | `accion` | `antes` | `despues` |
|---|---|---|---|---|
| Alta de gasto | `gasto` | `crear` | null | fila nueva |
| Cambio de monto (R4) | `gasto` | `cambiar` | fila vieja | fila nueva (con id nuevo) |
| Cambio sin monto (nombre, factura) | `gasto` | `cambiar` | fila | fila |
| Baja | `gasto` | `dar_de_baja` | fila | fila con `hasta` |
| Fiscal | `fiscal` | `cambiar` | config | config |

Deshacer usa `historial_deshacer(id)` y la API restaura `antes`. Si `antes` es null (era un alta), el gasto se cierra con `hasta = desde`, así no cuenta en ningún periodo. En un `cambiar` con id nuevo, se cierra el nuevo y se reabre el viejo (`hasta` = el de `antes`).

## 2. API (`apps/api-clientes/src/finanzas/`, sesión del dueño)
| Ruta | Qué hace |
|---|---|
| `GET /panel/finanzas?periodo=hoy\|semana\|mes` o `desde&hasta` | Cálculo completo (§3–§5) |
| `GET /panel/gastos` | Gastos vigentes + totales por categoría al mes |
| `POST /panel/gastos` | Crea (R1–R3) + historial |
| `PATCH /panel/gastos/:id` | Cambia (R4) + historial |
| `POST /panel/gastos/:id/baja` | Da de baja (R5) + historial (POST porque el candado CSRF solo deja JSON) |
| `GET/PUT /panel/fiscal` | Régimen y banderas de IVA + historial |
| `POST /alta/gastos` · `POST /alta/gastos/saltar` | Paso del alta (usa la misma función de crear gasto) |

Contratos con zod en `apps/shared/src/finanzas.ts` (requiere el sí de los dos por ser `shared/`).

Respuesta de `/panel/finanzas` (`PanelFinanzasEsquema`), todo entero:
```
{ periodo, desde, hasta, moneda: 'MXN',
  ventas_centavos, costos_directos_centavos, margen_bruto_centavos,
  gastos_fijos_centavos, iva_cobrado_centavos, iva_acreditable_centavos, iva_a_pagar_centavos,
  isr_centavos, isr_tasa_bp, impuestos_centavos, margen_neto_centavos,
  margen_bruto_pct: int|null, margen_neto_pct: int|null,
  por_categoria: [{ categoria, tipo, centavos }],
  sin_gastos: boolean, regimen, frase_resumen, aviso: 'Estimado · no es asesoría fiscal' }
```

## 3. Prorrateo (reglas, una sola fórmula por periodicidad)
Para cada día `d` del periodo en que el gasto está vigente (`desde <= d < hasta`):

| Periodicidad | Aporta por día | Mes completo da |
|---|---|---|
| mensual | monto / días del mes de `d` | monto exacto |
| quincenal | 2 × monto / días del mes de `d` | 2 × monto |
| semanal | monto / 7 | monto × días/7 |
| unica | todo el monto el día `desde` | monto (solo si `desde` cae en el periodo) |
| porcentaje (comisiones) | — | ventas del periodo × `porcentaje_bp` / 10 000 |

Se suma en fracción exacta y se redondea **una vez por gasto** (`Math.round`, mitad hacia arriba). Fechas en la zona horaria del negocio; "semana" = lunes a domingo; "mes" = mes calendario (igual que `PeriodoPanel`).

## 4. Impuestos estimados (México) — "estimado, no es asesoría fiscal"
| Paso | Fórmula | Fuente | Estado |
|---|---|---|---|
| Tasa de IVA | 16 % | LIVA art. 1o, último párrafo (Cámara de Diputados, última reforma DOF 12-11-2021) | **Verificada** |
| IVA cobrado | si `cobra_iva` y `precios_con_iva`: ventas × 16/116; si `cobra_iva` y no `precios_con_iva`: ventas × 16/100; si no `cobra_iva`: 0 | LIVA art. 1o | Verificada (fórmula nuestra) |
| IVA acreditable | Σ gastos con factura × 16/116 | LIVA arts. 4o y 5o (requisitos de acreditamiento: CFDI, pagado, deducible) | Simplificado; requisitos completos **por confirmar** con contador |
| IVA a pagar | máx(0, cobrado − acreditable) | — | El saldo a favor no se muestra (R20) |
| Servicios médicos | exentos de IVA → plantilla de giros de salud propone `cobra_iva = false` | LIVA art. 15, fr. XIV (servicios profesionales de medicina con título, personas físicas) | Verificada la exención; **por confirmar** si aplica a cada giro de salud (dentista sí requiere título; estética/spa no) |
| ISR RESICO PF | (ventas − IVA cobrado) × tasa de la tabla mensual | LISR art. 113-E, TABLA MENSUAL (Cámara de Diputados, texto vigente con reforma DOF 13-11-2026) | **Verificada** |
| Otros regímenes | `otro` / `no_se`: ISR = 0 y la frase dice "No calculé ISR: dime tu régimen en Configuración" | — | Fuera de alcance |

Tabla mensual RESICO (ingresos cobrados sin IVA, sin deducciones):
| Hasta (pesos/mes) | Tasa |
|---|---|
| 25,000.00 | 1.00 % |
| 50,000.00 | 1.10 % |
| 83,333.33 | 1.50 % |
| 208,333.33 | 2.00 % |
| 3,500,000.00 (2026) · 5,000,000.00 (desde 1-ene-2027) | 2.50 % |

- La reforma DOF 13-11-2026 sube el tope anual de RESICO de 3.5 a **5 millones** y "entrará en vigor el 1 de enero de 2027" (transitorio Único del decreto). Las tasas no cambian.
- La tasa se escoge con las ventas sin IVA del **mes calendario** que contiene el fin del periodo (para "hoy" y "semana" se usa el mes a la fecha) y se aplica a las ventas sin IVA del periodo. Tabla en código como constante con fecha de vigencia.
- Suposiciones marcadas en pantalla: todo lo atendido se cobró y se facturó; persona física; no se calculan retenciones, PTU, IMSS ni ISR de sueldos.
- Fuentes: https://www.diputados.gob.mx/LeyesBiblio/pdf/LISR.pdf · https://www.diputados.gob.mx/LeyesBiblio/pdf/LIVA.pdf (leyes oficiales publicadas por la Cámara de Diputados). La guía RESICO del SAT (sat.gob.mx/minisitio/…/Guia_RESICO.pdf) no se pudo abrir: **por confirmar** contra el SAT.

## 5. Cálculo final
```
ventas          = Σ cita.precio_centavos (estado 'atendida', inicio en el periodo)   ← misma consulta que T-030
costos_directos = Σ gastos tipo 'directo' (§3, incluye comisiones %)
margen_bruto    = ventas − costos_directos
gastos_fijos    = Σ gastos tipo 'fijo' (§3)
impuestos       = iva_a_pagar + isr                                               (§4)
margen_neto     = margen_bruto − gastos_fijos − impuestos
*_pct           = round(100 × margen / ventas) ; null si ventas = 0
```
Nota: siguiendo la definición de Eddy, "ventas" va con IVA incluido y el IVA sale en "impuestos"; así la cascada cuadra con lo que entró a la caja.

Lógica pura en `apps/api-clientes/src/finanzas/calculo.ts` (sin BD) → pruebas unitarias. La BD solo entrega ventas por día y la lista de gastos.

## 6. Frases (sin IA, plantillas con huecos)
| Caso | Frase |
|---|---|
| Neto positivo | "Este mes te quedaron [12,400 pesos] de [45,000] que vendiste." |
| Pérdida | "Este mes perdiste [3,200 pesos]. Lo que más pesa es [la renta]." |
| Margen | "De cada 100 pesos que vendes, te quedan [27]." |
| Impuestos | "Calculo [3,900 pesos] de impuestos este mes. Es un estimado, no asesoría fiscal." |
| Gasto guardado | "Listo: [renta] en [8,000 pesos] al mes." |
| Sin gastos | "Aún no me dices tus gastos. Prueba: «la renta es de 8 mil»." |

Insight principal = el gasto más grande ("Lo que más pesa es…"). Montos hablados redondeados a pesos.

## 7. Voz sin IA (entradas al catálogo de T-031)
| Intención | Frases de ejemplo | Escena / acción |
|---|---|---|
| `finanzas.ganancia` | ¿cuánto gané este mes? · ¿cuánto me quedó? · ¿cómo voy de dinero? | Ganancia (cascada) |
| `finanzas.margen` | ¿cuál es mi margen? · ¿cuánto me queda de cada venta? | Ganancia, foco en % |
| `finanzas.impuestos` | ¿cuánto pago de impuestos? · ¿cuánto de IVA? | Ganancia, foco en barra de impuestos |
| `finanzas.gastos` | ¿en qué se me va el dinero? · ¿cuánto gasto al mes? | Barras por categoría |
| `gasto.fijar` | la renta es de 8 mil · pago 1,200 de luz al mes · el gas son 300 a la semana | Guarda/cambia gasto |
| `gasto.comision` | le doy 40 % de comisión | Gasto `comisiones` en porcentaje |

Reglas del entendedor: palabra clave → categoría (renta/local; luz/CFE; agua; gas; sueldo/nómina; insumos/material/productos; comisión); número → "8 mil", "8,000", "ocho mil", "8 mil 500"; periodicidad → "al mes" (omisión), "a la quincena", "a la semana", "una vez"; periodo → "hoy", "esta semana", "este mes" (omisión). Si la categoría ya tiene un gasto vigente, "la renta es de 8 mil" lo **cambia** (R4), no crea otro.

## 8. Escena "Ganancia" (Ventas, naranja)
| Momento | Qué pasa |
|---|---|
| Entra | Fondo naranja; cifra grande del neto cuenta desde 0 (verde-menta si gana, token de alerta si pierde); frase debajo |
| Cascada | 5 barras horizontales en secuencia: Ventas (llena) → Costos directos (se resta) → Gastos fijos → Impuestos (con sello "Estimado · no es asesoría fiscal") → Neto. Cada resta cae como bloque hacia abajo |
| Orbe | Vuela a la barra que más pesa y la señala mientras habla |
| Sale | Barras salen en orden inverso al cambiar de subsección |
| Móvil | Cascada vertical, cifra arriba, sin cards |

Tokens: los del design system (color de sección Ventas, alerta, tipografía display para la cifra, curvas y tiempos de coreografía). Sin colores sueltos. Componentes: cifra que cuenta, barra de cascada (nueva, va al design system), sello de aviso.

## 9. Riesgos
| Riesgo | Cómo se cubre |
|---|---|
| El dueño cree que es su declaración | Sello fijo + frase hablada "es un estimado" + régimen editable |
| Cambiar el alta rompe la máquina de estados de Diego | Cambio coordinado en 4 lugares (§1) + pruebas `T015` de `db/pruebas.mjs` actualizadas |
| T-033 (`historial`) aún no está en `main` | T-035 se monta después; si se retrasa, las rutas guardan sin historial detrás de una bandera y **no se cierra** la tarea |
| Comisión por persona (cada barbero distinto) | Fuera de alcance: una comisión % para todos. P1: por persona |
| Ventas = citas atendidas, no cobros reales | Igual que T-030; cuando exista "registrar venta" (T-031) se cambia la fuente en un solo lugar |

## 10. Objeciones
- OBJECIÓN: `apps/shared/src/alta.ts` dice que todo lo del alta vive como borrador (`alta_dato`) hasta publicar. Los gastos van directo a `gasto` (R14) porque son privados y no salen en la página de reservas; meterlos al borrador obligaría a tocar `publicar_alta`. Si Eddy o Diego prefieren el borrador, se agrega el tipo `gasto` a `alta_dato` y `publicar_alta` los copia.
- OBJECIÓN: en la base el alta tiene el paso `lugares` (CHECK de 0301 y trigger de 0602), pero `PASOS_ALTA` en `shared` no lo tiene. Al meter `gastos` hay que cambiar las dos listas a la vez y decidir si `lugares` existe en TS.
