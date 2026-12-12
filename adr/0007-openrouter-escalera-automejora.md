# 0007 · IA por OpenRouter: escalera de modelos, bitácora y auto-mejora
**Estado:** aceptada (Eddy, 11 dic 2026) · aceptada (Diego, 11 dic 2026)
**Viene de:** UNIR-C (`docs/planes/productos-ia.md` §6), adaptado al hackathon.

**Contexto:** cada llamada a IA nos cuesta. Queremos usar el modelo más barato que haga bien cada tarea, y aprender del uso real de los clientes para mejorar el producto.

**Decisión:**
1. **Todo pasa por OpenRouter.** Sin llaves directas de otros proveedores. Una llave por producto (`deskathon-asistente`, `deskathon-lector`) con tope mensual en USD, como secreto del Worker. La llave de administración se queda con Eddy.
2. **Escalera de modelos por tarea.** Cada tarea arranca en un modelo bueno y barato, con respaldo (`models: [principal, ...respaldo]`).
   | Tarea | Escalón inicial |
   |---|---|
   | Leer lista de precios / foto | económico |
   | Platicar en el alta, contestar en el panel | medio |
   | Lo raro o de varios pasos | potente |
   Los modelos exactos se eligen del catálogo de OpenRouter el día que se implemente.
3. **Bitácora de cada respuesta** (`ia_ejecucion`): tarea, modelo pedido y el que respondió, tokens, costo real (`usage`), latencia, si el dueño aceptó o corrigió. **Sin texto de conversaciones.**
4. **Auto-mejora (después del hackathon).** Cada semana lee la bitácora. Si un modelo más barato rinde igual, **propone** bajar de escalón con la evidencia. Un humano aprueba con un clic; nunca cambia solo.
5. **Aprender de los clientes (después del hackathon).** Con la misma bitácora: qué pregunta más el dueño, qué corrige del alta, dónde se atora → propuestas para plantillas por giro y atajos del panel.
6. **Tope de gasto.** En la base y en la llave de OpenRouter. Si se acaba el saldo, se apaga la IA; citas, cancelaciones y llenahuecos siguen (no usan IA).

**Por verificar antes de construir:** el asistente de voz corre en ElevenLabs Agents (`adr/0003`, `adr/0006`). Hay que confirmar que ElevenLabs puede usar OpenRouter como modelo propio. Si no, la voz queda en ElevenLabs y OpenRouter cubre el Lector y el texto.

**En el hackathon:** solo 1, 2, 3 y 6. Los puntos 4 y 5 se cuentan en el video como lo que sigue.

**Consecuencias:** cambiar de modelo es cambiar una fila, no código. Las herramientas ya son neutrales al proveedor (`adr/0006`).
