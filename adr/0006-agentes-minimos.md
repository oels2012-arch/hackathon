# 0006 · Agentes mínimos: IA solo donde hay que entender algo
**Estado:** aceptada (Eddy, 11 dic 2026) · falta el sí de Diego

**Contexto:** feedback de mentores: no hacer agentes para todo; nuestros agentes son de uso ocasional (inferencia tras un evento), no activos todo el tiempo. Cada llamada a IA cuesta a nosotros y al usuario.

**Decisión:**
- De 4 agentes a **2**: **Asistente del dueño** (voz/texto, un solo agente con dos modos: *alta* y *panel*, resuelve con *tool calling*) y **Lector** (lee foto/PDF; Excel sin IA).
- **Llenahuecos** y **recordatorios** son reglas automáticas, sin IA. "Qué falta en el alta" es una lista de revisión, sin IA.
- Las herramientas del asistente se definen una vez en `apps/shared/src/herramientas.ts` como JSON Schema neutral al proveedor.
- El asistente corre en ElevenLabs Agents (`adr/0003`) con *client tools*: la pregunta del panel se resuelve en la misma inferencia de la voz (no hay segunda llamada a otro modelo). El backend solo entrega datos.

**Consecuencias:** IA solo en 3 momentos (platicar con el dueño, leer un archivo, responder en el panel). Reservar, cancelar y llenar huecos no gastan IA.
**Fase 2 (plan de negocio, no hackathon):** servidor propio con un modelo local cuantizado con *tool calling* (p. ej. familia DeepSeek/Qwen), GPU con VRAM según usuarios concurrentes; cobro por créditos propios. Como las herramientas ya son neutrales, se cambia el modelo sin reescribir el producto.
