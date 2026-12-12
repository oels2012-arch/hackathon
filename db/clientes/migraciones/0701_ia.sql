-- 0701_ia · T-012 IA por OpenRouter: escalera de modelos, tope de gasto y bitácora SIN TEXTO. Idempotente.
-- Requiere 0001_base. (La spec la llamaba 0101; va en 0701 porque 0201–0601 ya existen y se aplican en orden.)
--
--   ia_escalera   qué modelos usa cada tarea (lector_foto, asistente). Cambiar una fila = cambiar de modelo sin desplegar.
--   ia_tope       límite de gasto en USD por producto (mes) y, opcional, por negocio al día.
--   ia_ejecucion  una fila por llamada: modelo, tokens, costo, latencia, resultado. NUNCA texto de prompt, respuesta
--                 ni archivo: no hay columna para eso y las de identificadores tienen CHECK de formato (R10).
--
-- Permisos de app_clientes: SELECT en escalera y tope; en la bitácora INSERT, SELECT y UPDATE solo de `aceptado`.
-- El gasto del mes es de TODOS los negocios (el RLS no deja verlo): se suma con ia_gasto(), SECURITY DEFINER, que
-- solo devuelve totales.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS ia_escalera (
  tarea       text PRIMARY KEY,
  escalon     text NOT NULL,
  modelos     text[] NOT NULL,
  actualizado timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ia_escalera_tarea_ck   CHECK (tarea ~ '^[a-z][a-z0-9_]{0,39}$'),
  CONSTRAINT ia_escalera_escalon_ck CHECK (escalon IN ('economico', 'medio', 'potente')),
  CONSTRAINT ia_escalera_modelos_ck CHECK (
    cardinality(modelos) BETWEEN 1 AND 4
    AND array_position(modelos, NULL) IS NULL
    -- cada modelo es una sola "palabra": juntos por espacios, salen tantos pedazos como modelos
    AND cardinality(string_to_array(array_to_string(modelos, ' '), ' ')) = cardinality(modelos)
    AND array_to_string(modelos, ' ') ~ '^[a-z0-9][a-z0-9._:/-]{0,99}( [a-z0-9][a-z0-9._:/-]{0,99}){0,3}$'
  )
);

CREATE TABLE IF NOT EXISTS ia_tope (
  producto               text PRIMARY KEY,
  limite_usd_mes         numeric(10,2) NOT NULL,
  limite_usd_dia_negocio numeric(10,4),
  CONSTRAINT ia_tope_producto_ck CHECK (producto IN ('asistente', 'lector')),
  CONSTRAINT ia_tope_mes_ck      CHECK (limite_usd_mes >= 0),
  CONSTRAINT ia_tope_dia_ck      CHECK (limite_usd_dia_negocio IS NULL OR limite_usd_dia_negocio >= 0)
);

CREATE TABLE IF NOT EXISTS ia_ejecucion (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id       uuid REFERENCES negocio (id) ON DELETE SET NULL,  -- nulo: sin negocio (p. ej. pasarela sin pase)
  producto         text NOT NULL,
  tarea            text NOT NULL,
  escalon          text NOT NULL,
  modelo_pedido    text NOT NULL,
  modelo_respondio text,
  generacion_id    text,
  tokens_entrada   integer NOT NULL DEFAULT 0,
  tokens_salida    integer NOT NULL DEFAULT 0,
  costo_usd        numeric(12,8) DEFAULT 0,            -- NULL = desconocido (llamada cortada a medias)
  latencia_ms      integer NOT NULL DEFAULT 0,
  resultado        text NOT NULL,
  aceptado         boolean,
  creado           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ia_ejecucion_producto_ck  CHECK (producto IN ('asistente', 'lector')),
  CONSTRAINT ia_ejecucion_tarea_ck     CHECK (tarea ~ '^[a-z][a-z0-9_]{0,39}$'),
  CONSTRAINT ia_ejecucion_escalon_ck   CHECK (escalon IN ('economico', 'medio', 'potente')),
  CONSTRAINT ia_ejecucion_pedido_ck    CHECK (modelo_pedido ~ '^[a-z0-9][a-z0-9._:/-]{0,99}$'),
  CONSTRAINT ia_ejecucion_respondio_ck CHECK (modelo_respondio IS NULL OR modelo_respondio ~ '^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$'),
  CONSTRAINT ia_ejecucion_gen_ck       CHECK (generacion_id IS NULL OR generacion_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  CONSTRAINT ia_ejecucion_tokens_ck    CHECK (tokens_entrada >= 0 AND tokens_salida >= 0),
  CONSTRAINT ia_ejecucion_costo_ck     CHECK (costo_usd IS NULL OR costo_usd >= 0),
  CONSTRAINT ia_ejecucion_latencia_ck  CHECK (latencia_ms >= 0),
  CONSTRAINT ia_ejecucion_resultado_ck CHECK (resultado IN ('ok', 'error', 'tope', 'sin_saldo', 'tiempo', 'sin_base', 'sin_reintento'))
);

-- ---------------------------------------------------------------------------
-- Índices: tope del mes por producto y del día por negocio
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS ia_ejecucion_producto_creado_idx ON ia_ejecucion (producto, creado);
CREATE INDEX IF NOT EXISTS ia_ejecucion_negocio_creado_idx  ON ia_ejecucion (negocio_id, creado);

-- ---------------------------------------------------------------------------
-- RLS de la bitácora: cada negocio ve y marca solo lo suyo; se anota con el negocio de la sesión o sin negocio
-- (sin sesión → negocio_id nulo). Escalera y tope no son de un negocio: solo lectura, sin RLS.
-- ---------------------------------------------------------------------------
ALTER TABLE ia_ejecucion ENABLE ROW LEVEL SECURITY;
ALTER TABLE ia_ejecucion FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS solo_su_negocio ON ia_ejecucion;
CREATE POLICY solo_su_negocio ON ia_ejecucion FOR SELECT
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
DROP POLICY IF EXISTS ia_ejecucion_marcar ON ia_ejecucion;
CREATE POLICY ia_ejecucion_marcar ON ia_ejecucion FOR UPDATE
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
DROP POLICY IF EXISTS ia_ejecucion_anotar ON ia_ejecucion;
CREATE POLICY ia_ejecucion_anotar ON ia_ejecucion FOR INSERT
  WITH CHECK (negocio_id IS NOT DISTINCT FROM nullif(current_setting('app.negocio_id', true), '')::uuid);

-- ---------------------------------------------------------------------------
-- Gasto para el tope (R13, R14): solo totales, siempre "ahora" (now()): no se pueden consultar otros días.
-- Mes del producto en UTC (como el límite mensual de la llave de OpenRouter), de todos los negocios.
-- Día del negocio en hora de Ciudad de México ("hasta mañana"), y SOLO del negocio de la sesión
-- (app.negocio_id): un negocio no puede pedir el gasto de otro. Sin sesión, el gasto del día sale 0.
-- Costo NULL = desconocido (la llamada se cortó): no suma; el respaldo es el límite de la llave.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS ia_gasto(text, uuid, timestamptz);  -- solo por seguridad (esa firma nunca se aplicó en ninguna base)
CREATE OR REPLACE FUNCTION ia_gasto(p_producto text)
RETURNS TABLE (limite_usd_mes numeric, gasto_mes numeric, limite_usd_dia_negocio numeric, gasto_dia_negocio numeric)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH s AS (SELECT nullif(current_setting('app.negocio_id', true), '')::uuid AS negocio)
  SELECT t.limite_usd_mes,
         coalesce((SELECT sum(e.costo_usd) FROM public.ia_ejecucion e
                    WHERE e.producto = p_producto
                      AND e.creado >= date_trunc('month', now(), 'UTC')), 0),
         t.limite_usd_dia_negocio,
         CASE WHEN s.negocio IS NULL THEN 0 ELSE
           coalesce((SELECT sum(e.costo_usd) FROM public.ia_ejecucion e
                      WHERE e.negocio_id = s.negocio
                        AND e.producto = p_producto
                        AND e.creado >= date_trunc('day', now(), 'America/Mexico_City')), 0)
         END
    FROM public.ia_tope t, s
   WHERE t.producto = p_producto;
$$;

-- ---------------------------------------------------------------------------
-- Permisos
-- ---------------------------------------------------------------------------
REVOKE ALL ON ia_escalera, ia_tope, ia_ejecucion FROM app_clientes;
GRANT SELECT ON ia_escalera, ia_tope TO app_clientes;
GRANT SELECT, INSERT ON ia_ejecucion TO app_clientes;
GRANT UPDATE (aceptado) ON ia_ejecucion TO app_clientes;
REVOKE ALL ON FUNCTION ia_gasto(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ia_gasto(text) TO app_clientes;

-- ---------------------------------------------------------------------------
-- Semilla (design.md §3 y §5). No pisa lo que Eddy ya haya cambiado a mano.
-- ---------------------------------------------------------------------------
INSERT INTO ia_escalera (tarea, escalon, modelos) VALUES
  ('lector_foto', 'economico', ARRAY['qwen/qwen3.7-flash', 'anthropic/claude-haiku-5.5', 'anthropic/claude-sonnet-5.5']),
  ('asistente',   'medio',     ARRAY['anthropic/claude-haiku-5.5', 'openai/gpt-6-luna', 'anthropic/claude-sonnet-5.5'])
ON CONFLICT (tarea) DO NOTHING;

INSERT INTO ia_tope (producto, limite_usd_mes, limite_usd_dia_negocio) VALUES
  ('asistente', 10.00, 0.5000),
  ('lector',     5.00, 0.5000)
ON CONFLICT (producto) DO NOTHING;
