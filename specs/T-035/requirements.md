# T-035 · Finanzas del negocio — Requisitos (EARS)

**Dueño:** Eddy · **Depende de:** T-033 (tabla `historial`) · **Estado:** borrador, espera el sí de Eddy.
**Plan:** gratis (son sumas, sin IA). **Montos:** centavos enteros. **Datos:** cada negocio solo ve lo suyo (RLS forzado).

## Palabras que usamos (para no confundirnos)
| Palabra | Qué es |
|---|---|
| Ventas | Lo cobrado en el periodo: citas `atendida` × `precio_centavos` (igual que la vista Ventas de T-030). |
| Costos directos | Lo que se va por cada servicio: insumos y comisiones. |
| Gastos fijos | Lo que se paga aunque no venga nadie: renta, luz, agua, gas, sueldos, otros. |
| Margen bruto | Ventas − costos directos. |
| Impuestos estimados | IVA a pagar + ISR (RESICO) estimados. Nunca es asesoría fiscal. |
| Margen neto | Margen bruto − gastos fijos − impuestos estimados. |

## A. Gastos (registro)
- R1. El sistema debe guardar cada gasto con: nombre, categoría (`renta`, `luz`, `agua`, `gas`, `sueldos`, `insumos`, `comisiones`, `otros`), tipo (`directo` o `fijo`), periodicidad (`mensual`, `quincenal`, `semanal`, `unica`), desde cuándo aplica y si tiene factura.
- R2. Cuando el dueño registre un gasto de categoría `insumos` o `comisiones`, el sistema debe marcarlo `directo`; en las demás, `fijo`. En `otros`, el dueño puede cambiarlo.
- R3. El sistema debe aceptar un gasto como monto fijo en centavos (> 0) o, solo en `comisiones`, como porcentaje de las ventas (1–100 %, guardado en puntos base).
- R4. Cuando el dueño cambie el monto de un gasto que ya aplicaba en periodos pasados, el sistema debe cerrar el gasto viejo (fecha `hasta`) y abrir uno nuevo, para que los meses pasados no cambien.
- R5. Cuando el dueño borre un gasto, el sistema debe darlo de baja (fecha `hasta` = hoy), no borrarlo.
- R6. Cuando se cree, cambie o dé de baja un gasto, o cambie la configuración fiscal, el sistema debe anotarlo en `historial` (`entidad` = `gasto` o `fiscal`, `quien`, `canal` voz/clic/sistema, `antes` y `despues`).
- R7. Cuando el dueño deshaga desde el histórico un cambio de gasto, el sistema debe dejar el gasto como estaba en `antes`.
- R8. Si llega un monto que no es entero, es negativo o pasa de $10,000,000, entonces el sistema debe rechazarlo con un mensaje en palabras simples.
- R9. El sistema nunca debe dejar que un negocio lea, cree o cambie gastos o configuración fiscal de otro (RLS forzado; prueba con dos negocios).

## B. Paso "gastos" en el alta (saltable)
- R10. Cuando el alta termine el paso `horarios`, el sistema debe pasar al paso `gastos` antes de `clientes`.
- R11. Mientras el alta esté en `gastos`, el sistema debe preguntar una categoría a la vez ("¿Cuánto pagas de renta al mes?"), por voz o texto, en este orden: renta, luz, agua, gas, sueldos, insumos, comisiones, otros.
- R12. Cuando el dueño diga "no pago" o "después" a una categoría, el sistema debe pasar a la siguiente sin guardar nada.
- R13. Cuando el dueño elija "Lo lleno después", el sistema debe saltar el paso completo e ir a `clientes`, y el panel debe recordárselo una vez en Ventas.
- R14. Los gastos del alta deben guardarse directo en la tabla de gastos del negocio (son privados, no salen en la página de reservas) y anotarse en `historial` con canal `voz` o `clic`.
- R15. El paso `gastos` nunca debe bloquear la publicación: publicar con cero gastos es válido.

## C. Cálculo (sin IA)
- R16. Cuando se pidan las finanzas de un periodo (hoy, semana, mes o rango), el sistema debe prorratear cada gasto a los días del periodo en que estuvo vigente (reglas en design.md §3).
- R17. El sistema debe calcular ventas, costos directos, margen bruto, gastos fijos, IVA estimado, ISR estimado, impuestos estimados y margen neto, todo en centavos enteros, redondeando una sola vez por gasto.
- R18. Donde el negocio cobre IVA y sus precios lo incluyan, el sistema debe estimar el IVA cobrado como ventas × 16/116 y restarle el IVA de los gastos con factura (monto × 16/116).
- R19. Donde el régimen sea RESICO personas físicas, el sistema debe estimar el ISR con la tabla mensual vigente sobre las ventas sin IVA (design.md §4).
- R20. Si el IVA estimado da negativo (más IVA de gastos que de ventas), entonces el sistema debe mostrar IVA a pagar = 0 y no sumarlo como ganancia.
- R21. Si el margen neto es negativo, entonces el sistema debe mostrarlo como pérdida, sin esconderlo.
- R22. Cada respuesta de finanzas debe traer los márgenes en porcentaje sobre ventas (entero) y una frase-insight; con ventas = 0, el porcentaje es `null`.

## D. Escena en Ventas (panel)
- R23. Cuando el dueño abra Ventas → "Ganancia" (o pregunte por ella), el sistema debe mostrar como protagonista la cifra del margen neto contando hasta su valor y una frase debajo.
- R24. Debajo, el sistema debe armar una cascada en este orden: ventas → − costos directos → − gastos fijos → − impuestos → = neto, cada barra entrando en secuencia (entrada y salida).
- R25. Toda cifra de impuestos debe llevar a la vista el sello "Estimado · no es asesoría fiscal".
- R26. Si el negocio no tiene gastos, entonces el sistema debe mostrar la cascada solo con ventas e impuestos y la frase "Aún no me dices tus gastos. Prueba: «la renta es de 8 mil»".
- R27. La escena debe usar solo tokens del design system, ser navegable con Tab y, con `prefers-reduced-motion`, cambiar sin movimiento fuerte (solo fundido; las cifras aparecen sin contar).
- R28. En Configuración debe existir la opción "Mis gastos" (lista, alta, cambio, baja) y "Impuestos" (régimen, ¿cobro IVA?, ¿mis precios ya traen IVA?).

## E. Voz sin IA (catálogo de frases de T-031)
- R29. Cuando el dueño diga una frase de consulta del catálogo ("¿cuánto gané este mes?", "¿cuál es mi margen?", "¿cuánto pago de impuestos?", "¿en qué se me va el dinero?"), el sistema debe abrir la escena que corresponde con el periodo dicho (hoy, esta semana, este mes; por omisión, este mes).
- R30. Cuando el dueño diga una frase de cambio ("la renta es de 8 mil", "pago 1,200 de luz al mes", "le doy 40 % a cada uno de comisión"), el sistema debe entender categoría, monto y periodicidad con reglas (sin IA), guardar el gasto con la animación de cambio de T-031 y anotarlo en `historial` con canal `voz`.
- R31. Si la frase de cambio no trae monto o categoría reconocibles, entonces el sistema debe responder "Eso todavía no lo sé hacer. Prueba con…" y 3 ejemplos, sin guardar nada.
- R32. La respuesta hablada debe salir de frases grabadas con huecos (voz IQUORA), p. ej. "Este mes te quedaron [12,400 pesos]".

## Criterio de término
- [ ] Pruebas del cálculo (prorrateo, IVA, ISR RESICO, negativo, ventas = 0) en verde.
- [ ] Prueba de RLS con dos negocios (no se ven gastos ni fiscal ajenos) en verde.
- [ ] Prueba: cada cambio de gasto deja fila en `historial` y deshacer lo regresa.
- [ ] Alta: se puede llenar, saltar categoría y saltar paso; publicar con 0 gastos funciona.
- [ ] Escena "Ganancia" con screenshots 390 px y 1440 px (con gastos, sin gastos y con pérdida).
- [ ] Las 6 frases de voz de ejemplo funcionan en la demo (barbería con 3 personas).
