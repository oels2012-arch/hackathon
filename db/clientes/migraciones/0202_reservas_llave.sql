-- 0202_reservas_llave · T-020 Reservas: llave de intento (idempotencia) para POST /negocios/:slug/citas.
-- Encima de 0201. Idempotente. Solo AGREGA: una columna en cita, un índice único y una función.
--
-- Problema: si la red se cae justo después de que la cita quedó y el cliente reintenta "con quien sea",
-- se apartaba una segunda cita con otro barbero. Ahora la pantalla manda una llave (UUID) por intento y,
-- si esa llave ya existe en ese negocio, se regresa la MISMA cita (con su misma liga para cancelar).
--
-- Por qué una función nueva y no cambiar reservar_publico: 0401 (Llenahuecos) la llama con 6 argumentos y
-- 0201 se puede volver a correr a mano (es idempotente). Agregar un 7º argumento con DEFAULT dejaría dos
-- versiones y las llamadas serían ambiguas. reservar_publico y _reservar quedan igual.
--
--   reservar_publico_llave(slug, servicio, persona, inicio, nombre, telefono, llave)
--     llave NULL  → igual que reservar_publico (repetida = false).
--     llave nueva → reserva normal y guarda la llave en la cita (repetida = false).
--     llave usada → regresa la misma cita, sin crear otra (repetida = true). No se vuelve a validar la hora
--                   (ya pasó o ya no hay margen da igual: la cita ya existe).
--     RS006 → la llave ya se usó en este negocio para otra cita (otro servicio, otra hora u otra persona).
-- Sin carrera: candado de transacción por (negocio, llave) antes de buscar; el índice único es el respaldo.
-- El nombre y el teléfono no se comparan: si el cliente corrige un dígito y reintenta, recibe la cita que ya
-- quedó (con su liga para cancelar) en lugar de un choque.

ALTER TABLE cita ADD COLUMN IF NOT EXISTS llave_intento uuid;
CREATE UNIQUE INDEX IF NOT EXISTS cita_negocio_llave_uk ON cita (negocio_id, llave_intento) WHERE llave_intento IS NOT NULL;

CREATE OR REPLACE FUNCTION reservar_publico_llave(
  p_slug text, p_servicio_id uuid, p_persona_id uuid, p_inicio timestamptz, p_nombre text, p_telefono text, p_llave uuid)
RETURNS TABLE (cita_id uuid, persona_id uuid, inicio timestamptz, fin timestamptz, precio_centavos integer,
               token_cancelar text, repetida boolean)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_prev text := current_setting('app.negocio_id', true);
  v_neg  uuid;
  v_c    public.cita%ROWTYPE;
  v_r    record;
BEGIN
  IF p_llave IS NULL THEN
    RETURN QUERY SELECT r.cita_id, r.persona_id, r.inicio, r.fin, r.precio_centavos, r.token_cancelar, false
      FROM public.reservar_publico(p_slug, p_servicio_id, p_persona_id, p_inicio, p_nombre, p_telefono) r;
    RETURN;
  END IF;

  SELECT n.id INTO v_neg FROM public.negocio n WHERE n.slug = p_slug AND n.publicado_en IS NOT NULL;
  IF v_neg IS NULL THEN
    RAISE EXCEPTION 'negocio no existe' USING ERRCODE = 'RS404';
  END IF;

  -- Dos llamadas con la misma llave en el mismo negocio se forman aquí; la segunda espera a que la primera
  -- termine y, como cada sentencia ve lo ya confirmado, encuentra su cita en el SELECT de abajo.
  PERFORM pg_advisory_xact_lock(hashtextextended('cita_llave:' || v_neg::text || ':' || p_llave::text, 0));
  PERFORM set_config('app.negocio_id', v_neg::text, true);

  SELECT * INTO v_c FROM public.cita c WHERE c.negocio_id = v_neg AND c.llave_intento = p_llave;
  IF v_c.id IS NOT NULL THEN
    PERFORM set_config('app.negocio_id', coalesce(v_prev, ''), true);
    IF v_c.servicio_id <> p_servicio_id OR v_c.inicio <> p_inicio
       OR (p_persona_id IS NOT NULL AND v_c.persona_id <> p_persona_id) THEN
      RAISE EXCEPTION 'esa llave ya se uso para otra cita' USING ERRCODE = 'RS006';
    END IF;
    RETURN QUERY SELECT v_c.id, v_c.persona_id, v_c.inicio, v_c.fin, v_c.precio_centavos, v_c.token_cancelar, true;
    RETURN;
  END IF;

  -- reservar_publico regresa app.negocio_id a como lo dejamos (el del negocio) y aquí se restaura al final.
  SELECT * INTO v_r FROM public.reservar_publico(p_slug, p_servicio_id, p_persona_id, p_inicio, p_nombre, p_telefono);
  UPDATE public.cita c SET llave_intento = p_llave WHERE c.id = v_r.cita_id;
  PERFORM set_config('app.negocio_id', coalesce(v_prev, ''), true);
  RETURN QUERY SELECT v_r.cita_id, v_r.persona_id, v_r.inicio, v_r.fin, v_r.precio_centavos, v_r.token_cancelar, false;
END $$;

REVOKE ALL ON FUNCTION reservar_publico_llave(text, uuid, uuid, timestamptz, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION reservar_publico_llave(text, uuid, uuid, timestamptz, text, text, uuid) TO app_clientes;
