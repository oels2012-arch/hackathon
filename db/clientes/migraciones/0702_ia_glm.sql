-- 0702_ia_glm · T-012: el asistente (voz del panel /pro y redactar) usa GLM 5.3 de principal y Haiku 5.5 de respaldo.
-- Pedido de Eddy (11 dic 2026). Ids verificados en https://openrouter.ai/api/v1/models.
-- El código cae a Haiku si GLM falla o tarda más de 2.5 s (ESPERA_PRINCIPAL_MS en ia-escalera.ts; variable IA_ESPERA_MS).
-- Igual que ESCALERA_POR_DEFECTO.asistente en apps/api-clientes/src/base/ia-escalera.ts: si cambias una, cambia la otra.
-- lector_foto NO cambia. Idempotente: correrla otra vez deja la fila igual (no toca `actualizado` si ya está así).
-- Requiere 0701_ia.

INSERT INTO ia_escalera (tarea, escalon, modelos) VALUES
  ('asistente', 'medio', ARRAY['z-ai/glm-5.3', 'anthropic/claude-haiku-5.5'])
ON CONFLICT (tarea) DO NOTHING;

UPDATE ia_escalera
   SET modelos = ARRAY['z-ai/glm-5.3', 'anthropic/claude-haiku-5.5'], actualizado = now()
 WHERE tarea = 'asistente'
   AND modelos IS DISTINCT FROM ARRAY['z-ai/glm-5.3', 'anthropic/claude-haiku-5.5'];
