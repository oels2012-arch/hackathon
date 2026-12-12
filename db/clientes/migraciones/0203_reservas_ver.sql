-- 0203_reservas_ver · T-020 Reservas (P1): ver la cita antes de cancelar y reintento tardío con la llave.
-- Encima de 0201 y 0202. Idempotente. Solo AGREGA dos funciones; no cambia tablas ni funciones existentes.
--
--   ver_cita_publica(token)
--     Lo que ve el cliente en su liga ANTES de confirmar: negocio (nombre y zona), servicio, persona, inicio y
--     estado. Nunca el cliente (ni nombre ni teléfono), ni ids, ni precio. Sin fila si la liga no existe o el
--     negocio no está publicado. Busca igual que cancelar_publico: por token_cancelar (texto, índice único).
--
--   reintento_publico_llave(slug, servicio, persona, inicio, llave)
--     SOLO busca: si esa llave ya apartó una cita en ese negocio, la regresa (repetida = true) con su liga.
--     Sin fila si la llave no tiene cita. Nunca crea. La API la usa cuando la hora ya no tiene margen (30 min):
--     un reintento tardío recibe su cita en vez de un 400 "muy pronto". RS006 si la llave es de otra cita,
--     igual que reservar_publico_llave.

CREATE OR REPLACE FUNCTION ver_cita_publica(p_token text)
RETURNS TABLE (negocio text, zona_horaria text, servicio text, persona text, inicio timestamptz, estado text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_prev text := current_setting('app.negocio_id', true);
  v_c    public.cita%ROWTYPE;
BEGIN
  IF p_token IS NULL OR length(p_token) = 0 THEN
    RETURN;
  END IF;
  SELECT * INTO v_c FROM public.cita c WHERE c.token_cancelar = p_token;
  IF v_c.id IS NULL THEN
    RETURN;
  END IF;
  PERFORM set_config('app.negocio_id', v_c.negocio_id::text, true);
  RETURN QUERY
    SELECT n.nombre, n.zona_horaria, s.nombre, p.nombre, v_c.inicio, v_c.estado
      FROM public.negocio n
      JOIN public.servicio s ON s.negocio_id = n.id AND s.id = v_c.servicio_id
      JOIN public.persona p  ON p.negocio_id = n.id AND p.id = v_c.persona_id
     WHERE n.id = v_c.negocio_id AND n.publicado_en IS NOT NULL;
  PERFORM set_config('app.negocio_id', coalesce(v_prev, ''), true);
END $$;

CREATE OR REPLACE FUNCTION reintento_publico_llave(
  p_slug text, p_servicio_id uuid, p_persona_id uuid, p_inicio timestamptz, p_llave uuid)
RETURNS TABLE (cita_id uuid, persona_id uuid, inicio timestamptz, fin timestamptz, precio_centavos integer,
               token_cancelar text, repetida boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_neg uuid;
  v_c   public.cita%ROWTYPE;
BEGIN
  IF p_llave IS NULL THEN
    RETURN;
  END IF;
  SELECT n.id INTO v_neg FROM public.negocio n WHERE n.slug = p_slug AND n.publicado_en IS NOT NULL;
  IF v_neg IS NULL THEN
    RAISE EXCEPTION 'negocio no existe' USING ERRCODE = 'RS404';
  END IF;
  SELECT * INTO v_c FROM public.cita c WHERE c.negocio_id = v_neg AND c.llave_intento = p_llave;
  IF v_c.id IS NULL THEN
    RETURN;
  END IF;
  IF v_c.servicio_id <> p_servicio_id OR v_c.inicio <> p_inicio
     OR (p_persona_id IS NOT NULL AND v_c.persona_id <> p_persona_id) THEN
    RAISE EXCEPTION 'esa llave ya se uso para otra cita' USING ERRCODE = 'RS006';
  END IF;
  RETURN QUERY SELECT v_c.id, v_c.persona_id, v_c.inicio, v_c.fin, v_c.precio_centavos, v_c.token_cancelar, true;
END $$;

REVOKE ALL ON FUNCTION ver_cita_publica(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ver_cita_publica(text) TO app_clientes;
REVOKE ALL ON FUNCTION reintento_publico_llave(text, uuid, uuid, timestamptz, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION reintento_publico_llave(text, uuid, uuid, timestamptz, uuid) TO app_clientes;
