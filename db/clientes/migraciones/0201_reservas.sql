-- 0201_reservas · T-020 Reservas: tabla cita (sin traslapes) + funciones de reservar y cancelar.
-- Encima de 0001_base (main). Solo AGREGA: una columna en negocio, un índice único en cliente, la tabla cita
-- y funciones. No cambia nada de lo que 0001 ya tiene.
--
-- Reglas de 0001 que se siguen aquí: negocio_id + índice B-Tree; RLS ENABLE + FORCE con la política
-- "solo_su_negocio" (nullif); permisos mínimos a app_clientes; lo público solo por funciones SECURITY DEFINER
-- con search_path fijo. El dueño de las funciones (neondb_owner en Neon, superusuario en PGlite) se salta el RLS.
--
-- Funciones (SQLSTATE propios que la API traduce; ver apps/api-clientes/src/reservas/rutas.ts):
--   ocupado_publico(slug, desde, hasta)            horas ocupadas (persona, inicio, fin), sin datos de clientes
--   reservar_publico(slug, servicio, persona, inicio, nombre, telefono)    aparta desde la liga pública (origen web)
--   reservar_dueno(servicio, persona, inicio, nombre, telefono)            el dueño aparta a mano (origen panel);
--                                                   el negocio sale de app.negocio_id (porNegocio)
--   cancelar_publico(token)                        cancela con la liga privada
--   cancelar_dueno(cita_id)                        el dueño cancela; SECURITY INVOKER: corre bajo su RLS
--   RS409 hora ocupada · RS404 negocio no existe o sin publicar · RS001 servicio no es del negocio
--   RS002 la persona no hace ese servicio · RS003 fuera de horario · RS004 hora pasada · RS005 nombre/teléfono
-- Las funciones que fijan app.negocio_id lo REGRESAN a como estaba: no cambian el negocio de la transacción
-- de quien llama (p. ej. porNegocio).

CREATE EXTENSION IF NOT EXISTS btree_gist;  -- ya viene de 0001; por si acaso

-- Negocio publicado: los que se están dando de alta (T-021) tendrán NULL y no aceptan reservas.
-- Los que ya existen quedan publicados (DEFAULT now()).
ALTER TABLE negocio ADD COLUMN IF NOT EXISTS publicado_en timestamptz DEFAULT now();

-- Un teléfono = un cliente por negocio (R8). Se compara por los últimos 10 dígitos, así
-- "+52 55 5501 0001" (semilla) y "5555010001" (liga de reservas) son la misma persona.
-- Además el único "crudo" (negocio, teléfono) con el nombre que 0401 también agrega si falta (t-102-sql/MAPEO.md).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cliente_negocio_id_telefono_uk') THEN
    ALTER TABLE cliente ADD CONSTRAINT cliente_negocio_id_telefono_uk UNIQUE (negocio_id, telefono);
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS cliente_negocio_telefono10_uk
  ON cliente (negocio_id, (right(regexp_replace(telefono, '\D', '', 'g'), 10)));

-- cita ---------------------------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cita (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id       uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  persona_id       uuid NOT NULL,
  servicio_id      uuid NOT NULL,
  cliente_id       uuid NOT NULL,
  inicio           timestamptz NOT NULL,
  fin              timestamptz NOT NULL,
  estado           text NOT NULL DEFAULT 'confirmada',
  origen           text NOT NULL DEFAULT 'web',
  token_cancelar   text NOT NULL DEFAULT replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  precio_centavos  integer NOT NULL DEFAULT 0 CHECK (precio_centavos >= 0),  -- precio al reservar (dinero en centavos)
  creado           timestamptz NOT NULL DEFAULT now(),
  cancelada_en     timestamptz,
  cancelada_por    text,
  CONSTRAINT cita_token_uk UNIQUE (token_cancelar),
  CONSTRAINT cita_fin_despues_de_inicio CHECK (fin > inicio),
  CONSTRAINT cita_estado_ck CHECK (estado IN ('confirmada', 'cancelada', 'atendida', 'no_vino')),
  CONSTRAINT cita_origen_ck CHECK (origen IN ('web', 'panel', 'llenahuecos')),
  CONSTRAINT cita_cancelada_por_ck CHECK (cancelada_por IS NULL OR cancelada_por IN ('cliente', 'dueno')),
  -- FK compuestas: persona, servicio y cliente tienen que ser del MISMO negocio que la cita.
  CONSTRAINT cita_persona_fk  FOREIGN KEY (negocio_id, persona_id)  REFERENCES persona  (negocio_id, id),
  CONSTRAINT cita_servicio_fk FOREIGN KEY (negocio_id, servicio_id) REFERENCES servicio (negocio_id, id),
  CONSTRAINT cita_cliente_fk  FOREIGN KEY (negocio_id, cliente_id)  REFERENCES cliente  (negocio_id, id),
  -- R9: una persona no puede tener dos citas confirmadas que se encimen. La base decide quién gana.
  CONSTRAINT cita_sin_traslape EXCLUDE USING gist (
    persona_id WITH =,
    tstzrange(inicio, fin, '[)') WITH &&
  ) WHERE (estado = 'confirmada')
);
CREATE INDEX IF NOT EXISTS cita_negocio_inicio_idx ON cita (negocio_id, inicio);  -- B-Tree: agenda por rango
CREATE INDEX IF NOT EXISTS cita_persona_inicio_idx ON cita (persona_id, inicio);

ALTER TABLE cita ENABLE ROW LEVEL SECURITY;
ALTER TABLE cita FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS solo_su_negocio ON cita;
CREATE POLICY solo_su_negocio ON cita
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE ON cita TO app_clientes;  -- sin DELETE: las citas se cancelan, no se borran

-- ocupado_publico ------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION ocupado_publico(p_slug text, p_desde timestamptz, p_hasta timestamptz)
RETURNS TABLE (persona_id uuid, inicio timestamptz, fin timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_prev text := current_setting('app.negocio_id', true);
  v_neg  uuid;
BEGIN
  SELECT n.id INTO v_neg FROM public.negocio n WHERE n.slug = p_slug AND n.publicado_en IS NOT NULL;
  IF v_neg IS NULL THEN
    RETURN;
  END IF;
  PERFORM set_config('app.negocio_id', v_neg::text, true);
  RETURN QUERY
    SELECT c.persona_id, c.inicio, c.fin
      FROM public.cita c
     WHERE c.negocio_id = v_neg
       AND c.estado = 'confirmada'
       AND tstzrange(c.inicio, c.fin, '[)') && tstzrange(p_desde, p_hasta, '[)')
     ORDER BY c.inicio;
  PERFORM set_config('app.negocio_id', coalesce(v_prev, ''), true);
END $$;

-- negocio_publicado: ¿la liga pública acepta reservas? (negocio_publico de 0001 no lo dice) -------------------------
CREATE OR REPLACE FUNCTION negocio_publicado(p_slug text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.negocio n WHERE n.slug = p_slug AND n.publicado_en IS NOT NULL);
$$;

-- _reservar: el núcleo de las dos formas de apartar. NO se le da permiso a app_clientes. ---------------------------
CREATE OR REPLACE FUNCTION _reservar(
  p_neg uuid, p_servicio_id uuid, p_persona_id uuid, p_inicio timestamptz, p_nombre text, p_telefono text, p_origen text)
RETURNS TABLE (cita_id uuid, persona_id uuid, inicio timestamptz, fin timestamptz, precio_centavos integer, token_cancelar text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_prev     text := current_setting('app.negocio_id', true);
  v_zona     text;
  v_dur      integer;
  v_precio   integer;
  v_tel      text;
  v_cliente  uuid;
  v_fin      timestamptz;
  v_local    timestamp;
  v_persona  uuid;
  v_hubo     boolean := false;
  v_cita     uuid;
  v_token    text;
BEGIN
  SELECT n.zona_horaria INTO v_zona FROM public.negocio n WHERE n.id = p_neg;
  IF v_zona IS NULL THEN
    RAISE EXCEPTION 'negocio no existe' USING ERRCODE = 'RS404';
  END IF;

  v_tel := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
  IF length(v_tel) <> 10 THEN
    RAISE EXCEPTION 'telefono debe tener 10 digitos' USING ERRCODE = 'RS005';
  END IF;
  IF p_nombre IS NULL OR length(btrim(p_nombre)) = 0 THEN
    RAISE EXCEPTION 'nombre requerido' USING ERRCODE = 'RS005';
  END IF;
  IF p_inicio IS NULL OR p_inicio <= now() THEN
    RAISE EXCEPTION 'la hora ya paso' USING ERRCODE = 'RS004';
  END IF;

  SELECT s.duracion_min, s.precio_centavos INTO v_dur, v_precio
    FROM public.servicio s WHERE s.id = p_servicio_id AND s.negocio_id = p_neg AND s.activo;
  IF v_dur IS NULL THEN
    RAISE EXCEPTION 'servicio no existe en este negocio' USING ERRCODE = 'RS001';
  END IF;

  PERFORM set_config('app.negocio_id', p_neg::text, true);
  v_fin   := p_inicio + make_interval(mins => v_dur);
  v_local := p_inicio AT TIME ZONE v_zona;

  -- Mismo teléfono (últimos 10 dígitos) = mismo cliente; se respeta el nombre y formato que ya tenía.
  INSERT INTO public.cliente AS cl (negocio_id, nombre, telefono)
  VALUES (p_neg, btrim(p_nombre), v_tel)
  ON CONFLICT (negocio_id, (right(regexp_replace(telefono, '\D', '', 'g'), 10)))
  DO UPDATE SET telefono = cl.telefono
  RETURNING cl.id INTO v_cliente;

  -- Candidatas: la pedida, o todas las que hacen el servicio y trabajan a esa hora (gana la primera libre por nombre).
  FOR v_persona IN
    SELECT p.id
      FROM public.persona p
      JOIN public.persona_servicio ps ON ps.persona_id = p.id AND ps.servicio_id = p_servicio_id
     WHERE p.negocio_id = p_neg AND p.activo
       AND (p_persona_id IS NULL OR p.id = p_persona_id)
       AND EXISTS (
         SELECT 1 FROM public.horario h
          WHERE h.persona_id = p.id AND h.negocio_id = p_neg
            AND h.dia_semana = extract(dow FROM v_local)::int
            AND h.abre <= v_local::time
            AND h.cierra >= (v_local + make_interval(mins => v_dur))::time
            AND (v_local + make_interval(mins => v_dur))::date = v_local::date)
     ORDER BY p.nombre, p.id
  LOOP
    v_hubo := true;
    BEGIN
      INSERT INTO public.cita (negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, origen, precio_centavos)
      VALUES (p_neg, v_persona, p_servicio_id, v_cliente, p_inicio, v_fin, p_origen, v_precio)
      RETURNING cita.id, cita.token_cancelar INTO v_cita, v_token;
      PERFORM set_config('app.negocio_id', coalesce(v_prev, ''), true);
      RETURN QUERY SELECT v_cita, v_persona, p_inicio, v_fin, v_precio, v_token;
      RETURN;
    EXCEPTION WHEN exclusion_violation THEN
      CONTINUE; -- esa persona ya está ocupada a esa hora; prueba la siguiente
    END;
  END LOOP;

  IF v_hubo THEN
    RAISE EXCEPTION 'esa hora ya se ocupo' USING ERRCODE = 'RS409';
  END IF;
  IF p_persona_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM public.persona p JOIN public.persona_servicio ps ON ps.persona_id = p.id AND ps.servicio_id = p_servicio_id
        WHERE p.id = p_persona_id AND p.negocio_id = p_neg AND p.activo) THEN
    RAISE EXCEPTION 'persona no hace ese servicio' USING ERRCODE = 'RS002';
  END IF;
  RAISE EXCEPTION 'fuera de horario' USING ERRCODE = 'RS003';
END $$;

-- reservar_publico: la liga del negocio (sin sesión). Solo negocios publicados. ------------------------------------
CREATE OR REPLACE FUNCTION reservar_publico(
  p_slug text, p_servicio_id uuid, p_persona_id uuid, p_inicio timestamptz, p_nombre text, p_telefono text)
RETURNS TABLE (cita_id uuid, persona_id uuid, inicio timestamptz, fin timestamptz, precio_centavos integer, token_cancelar text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_neg uuid;
BEGIN
  SELECT n.id INTO v_neg FROM public.negocio n WHERE n.slug = p_slug AND n.publicado_en IS NOT NULL;
  IF v_neg IS NULL THEN
    RAISE EXCEPTION 'negocio no existe' USING ERRCODE = 'RS404';
  END IF;
  RETURN QUERY SELECT * FROM public._reservar(v_neg, p_servicio_id, p_persona_id, p_inicio, p_nombre, p_telefono, 'web');
END $$;

-- reservar_dueno: el dueño aparta a mano desde el panel (dentro de porNegocio). ---------------------------------
CREATE OR REPLACE FUNCTION reservar_dueno(
  p_servicio_id uuid, p_persona_id uuid, p_inicio timestamptz, p_nombre text, p_telefono text)
RETURNS TABLE (cita_id uuid, persona_id uuid, inicio timestamptz, fin timestamptz, precio_centavos integer, token_cancelar text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_neg uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
BEGIN
  IF v_neg IS NULL THEN
    RAISE EXCEPTION 'sin negocio en la sesion' USING ERRCODE = 'RS404';
  END IF;
  RETURN QUERY SELECT * FROM public._reservar(v_neg, p_servicio_id, p_persona_id, p_inicio, p_nombre, p_telefono, 'panel');
END $$;

-- cancelar_publico: con la liga privada. Devuelve el resultado y, si fue 'ok', lo mínimo de la cita
-- (sin cliente) para avisar en segundo plano (Llenahuecos, interno). ------------------------------------------
CREATE OR REPLACE FUNCTION cancelar_publico(p_token text)
RETURNS TABLE (resultado text, cita_id uuid, negocio_id uuid, persona_id uuid, servicio_id uuid, inicio timestamptz, fin timestamptz)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_prev text := current_setting('app.negocio_id', true);
  v_c    public.cita%ROWTYPE;
BEGIN
  IF p_token IS NULL OR length(p_token) = 0 THEN
    RETURN QUERY SELECT 'no_existe'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid, NULL::timestamptz, NULL::timestamptz;
    RETURN;
  END IF;
  SELECT * INTO v_c FROM public.cita c WHERE c.token_cancelar = p_token FOR UPDATE;
  IF v_c.id IS NULL THEN
    RETURN QUERY SELECT 'no_existe'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid, NULL::timestamptz, NULL::timestamptz;
  ELSIF v_c.estado = 'cancelada' THEN
    RETURN QUERY SELECT 'ya_cancelada'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid, NULL::timestamptz, NULL::timestamptz;
  ELSIF v_c.estado <> 'confirmada' OR v_c.inicio <= now() THEN
    RETURN QUERY SELECT 'ya_paso'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid, NULL::timestamptz, NULL::timestamptz;
  ELSE
    PERFORM set_config('app.negocio_id', v_c.negocio_id::text, true);
    UPDATE public.cita c SET estado = 'cancelada', cancelada_en = now(), cancelada_por = 'cliente' WHERE c.id = v_c.id;
    PERFORM set_config('app.negocio_id', coalesce(v_prev, ''), true);
    RETURN QUERY SELECT 'ok'::text, v_c.id, v_c.negocio_id, v_c.persona_id, v_c.servicio_id, v_c.inicio, v_c.fin;
  END IF;
END $$;

-- cancelar_dueno: SECURITY INVOKER (por defecto): corre como app_clientes, el RLS de la sesión decide qué ve.
-- Una cita de otro negocio simplemente "no existe". ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION cancelar_dueno(p_cita_id uuid)
RETURNS TABLE (resultado text, cita_id uuid, negocio_id uuid, persona_id uuid, servicio_id uuid, inicio timestamptz, fin timestamptz)
LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_c public.cita%ROWTYPE;
BEGIN
  SELECT * INTO v_c FROM public.cita c WHERE c.id = p_cita_id FOR UPDATE;
  IF v_c.id IS NULL THEN
    RETURN QUERY SELECT 'no_existe'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid, NULL::timestamptz, NULL::timestamptz;
  ELSIF v_c.estado = 'cancelada' THEN
    RETURN QUERY SELECT 'ya_cancelada'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid, NULL::timestamptz, NULL::timestamptz;
  ELSIF v_c.estado <> 'confirmada' OR v_c.inicio <= now() THEN
    RETURN QUERY SELECT 'ya_paso'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid, NULL::timestamptz, NULL::timestamptz;
  ELSE
    UPDATE public.cita c SET estado = 'cancelada', cancelada_en = now(), cancelada_por = 'dueno' WHERE c.id = v_c.id;
    RETURN QUERY SELECT 'ok'::text, v_c.id, v_c.negocio_id, v_c.persona_id, v_c.servicio_id, v_c.inicio, v_c.fin;
  END IF;
END $$;

-- Permisos mínimos: PUBLIC sin EXECUTE; app_clientes solo lo que la API usa (nunca _reservar). -------------------
REVOKE ALL ON FUNCTION ocupado_publico(text, timestamptz, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION negocio_publicado(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION _reservar(uuid, uuid, uuid, timestamptz, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION reservar_publico(text, uuid, uuid, timestamptz, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION reservar_dueno(uuid, uuid, timestamptz, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION cancelar_publico(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION cancelar_dueno(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION ocupado_publico(text, timestamptz, timestamptz) TO app_clientes;
GRANT EXECUTE ON FUNCTION negocio_publicado(text) TO app_clientes;
GRANT EXECUTE ON FUNCTION reservar_publico(text, uuid, uuid, timestamptz, text, text) TO app_clientes;
GRANT EXECUTE ON FUNCTION reservar_dueno(uuid, uuid, timestamptz, text, text) TO app_clientes;
GRANT EXECUTE ON FUNCTION cancelar_publico(text) TO app_clientes;
GRANT EXECUTE ON FUNCTION cancelar_dueno(uuid) TO app_clientes;
