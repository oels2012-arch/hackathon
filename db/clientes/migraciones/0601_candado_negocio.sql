-- 0601_candado_negocio · T-014 Cierra el hueco de permisos de app_clientes sobre negocio (ver MAPEO.md,
-- fila "Permisos de app en negocio"). Idempotente. Requiere 0001_base y 0301_alta.
--
-- Antes: app_clientes tenía SELECT, INSERT, UPDATE, DELETE sobre negocio. Con eso podía cambiar el slug de su
-- negocio (quedarse con una liga pública) y, con un app.negocio_id inventado, insertar un negocio que nacía
-- publicado (publicado_en DEFAULT now()) sin pasar por el alta.
--
-- Ahora:
--   * app_clientes: SELECT + UPDATE solo de (nombre, giro, dueno_nombre, zona_horaria, vocabulario).
--     Sin INSERT, sin DELETE, sin UPDATE de id, slug, creado ni publicado_en. El RLS no cambia.
--   * Crear negocio: solo crear_negocio_alta() (0301, SECURITY DEFINER, nace SIN publicar). No cambia.
--   * Publicar: solo publicar_alta() (0301). Era SECURITY INVOKER y escribía publicado_en con los permisos de
--     la app; aquí pasa a SECURITY DEFINER con la MISMA firma, resultado y cuerpo. Como el dueño se salta el
--     RLS, el alta se busca amarrada al negocio de la sesión (app.negocio_id); todo lo demás ya filtra por
--     v_alta.id / v_alta.negocio_id. Sin sesión no encuentra alta (AL404), igual que antes.

-- ---------------------------------------------------------------------------
-- Permisos sobre negocio
-- ---------------------------------------------------------------------------
-- REVOKE a nivel tabla también quita los permisos por columna: correrlo otra vez deja lo mismo.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON negocio FROM app_clientes;
GRANT SELECT ON negocio TO app_clientes;
GRANT UPDATE (nombre, giro, dueno_nombre, zona_horaria, vocabulario) ON negocio TO app_clientes;

-- ---------------------------------------------------------------------------
-- publicar_alta como SECURITY DEFINER (misma firma y resultado que 0301)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION publicar_alta(p_version integer)
RETURNS TABLE (negocio_id uuid, slug text, nombre text, giro text, nuevo boolean)
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_sesion   uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
  v_alta     alta%ROWTYPE;
  v_neg      jsonb;
  v_voc      jsonb;
  v_personas jsonb := '{}'::jsonb;   -- clave → persona.id
  v_pid      uuid;
  v_sid      uuid;
  v_nom      text;
  r          record;
BEGIN
  -- SECURITY DEFINER: el RLS no filtra aquí. Solo el alta del negocio de la sesión.
  SELECT a.* INTO v_alta FROM alta a WHERE a.negocio_id = v_sesion FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este negocio no tiene un alta en curso.' USING ERRCODE = 'AL404';
  END IF;
  IF v_alta.paso = 'publicado' THEN
    RETURN QUERY SELECT n.id, n.slug, n.nombre, n.giro, false FROM negocio n WHERE n.id = v_alta.negocio_id;
    RETURN;
  END IF;
  IF v_alta.version <> p_version THEN
    RAISE EXCEPTION 'El avance cambió; vuelve a leerlo.' USING ERRCODE = 'AL409';
  END IF;
  IF v_alta.paso <> 'revision' THEN
    RAISE EXCEPTION 'Solo se publica desde la revisión.' USING ERRCODE = 'AL422';
  END IF;
  IF EXISTS (SELECT 1 FROM alta_dato d WHERE d.alta_id = v_alta.id AND d.estado = 'propuesto') THEN
    RAISE EXCEPTION 'Todavía hay datos por confirmar.' USING ERRCODE = 'AL422';
  END IF;

  SELECT d.datos INTO v_neg FROM alta_dato d
   WHERE d.alta_id = v_alta.id AND d.tipo = 'negocio' AND d.estado = 'confirmado' ORDER BY d.orden DESC LIMIT 1;
  IF v_neg IS NULL OR btrim(coalesce(v_neg ->> 'nombre', '')) = '' OR btrim(coalesce(v_neg ->> 'giro', '')) = '' THEN
    RAISE EXCEPTION 'Falta el nombre o el giro del negocio.' USING ERRCODE = 'AL422';
  END IF;
  SELECT d.datos INTO v_voc FROM alta_dato d
   WHERE d.alta_id = v_alta.id AND d.tipo = 'vocabulario' AND d.estado = 'confirmado' ORDER BY d.orden DESC LIMIT 1;

  -- Equipo: una persona por nombre (normalizado).
  FOR r IN
    SELECT DISTINCT ON (d.clave) d.clave, btrim(d.datos ->> 'nombre') AS nom
      FROM alta_dato d
     WHERE d.alta_id = v_alta.id AND d.tipo = 'persona' AND d.estado = 'confirmado'
     ORDER BY d.clave, d.orden
  LOOP
    INSERT INTO persona (negocio_id, nombre) VALUES (v_alta.negocio_id, r.nom) RETURNING id INTO v_pid;
    v_personas := v_personas || jsonb_build_object(r.clave, v_pid);
  END LOOP;
  IF v_personas = '{}'::jsonb THEN
    RAISE EXCEPTION 'Falta al menos una persona en el equipo.' USING ERRCODE = 'AL422';
  END IF;

  INSERT INTO lugar (negocio_id, nombre)
  SELECT DISTINCT ON (d.clave) v_alta.negocio_id, btrim(d.datos ->> 'nombre')
    FROM alta_dato d
   WHERE d.alta_id = v_alta.id AND d.tipo = 'lugar' AND d.estado = 'confirmado'
   ORDER BY d.clave, d.orden
  ON CONFLICT DO NOTHING;

  -- Servicios con quién los hace ([] o sin personas = todos).
  FOR r IN
    SELECT DISTINCT ON (d.clave) d.datos
      FROM alta_dato d
     WHERE d.alta_id = v_alta.id AND d.tipo = 'servicio' AND d.estado = 'confirmado'
     ORDER BY d.clave, d.orden DESC
  LOOP
    IF r.datos -> 'precio_centavos' IS NULL OR r.datos -> 'duracion_min' IS NULL THEN
      RAISE EXCEPTION 'Al servicio "%" le falta el precio o la duración.', r.datos ->> 'nombre' USING ERRCODE = 'AL422';
    END IF;
    INSERT INTO servicio (negocio_id, nombre, duracion_min, precio_centavos)
    VALUES (v_alta.negocio_id, btrim(r.datos ->> 'nombre'), (r.datos ->> 'duracion_min')::int, (r.datos ->> 'precio_centavos')::int)
    RETURNING id INTO v_sid;
    IF jsonb_typeof(r.datos -> 'personas') = 'array' AND jsonb_array_length(r.datos -> 'personas') > 0 THEN
      FOR v_nom IN SELECT jsonb_array_elements_text(r.datos -> 'personas') LOOP
        v_pid := (v_personas ->> alta_normalizar(v_nom))::uuid;
        IF v_pid IS NULL THEN
          RAISE EXCEPTION '"%" no está en el equipo.', v_nom USING ERRCODE = 'AL422';
        END IF;
        INSERT INTO persona_servicio (negocio_id, persona_id, servicio_id) VALUES (v_alta.negocio_id, v_pid, v_sid)
        ON CONFLICT DO NOTHING;
      END LOOP;
    ELSE
      INSERT INTO persona_servicio (negocio_id, persona_id, servicio_id)
      SELECT v_alta.negocio_id, e.value::uuid, v_sid FROM jsonb_each_text(v_personas) e;
    END IF;
  END LOOP;
  IF NOT EXISTS (SELECT 1 FROM servicio s WHERE s.negocio_id = v_alta.negocio_id) THEN
    RAISE EXCEPTION 'Falta al menos un servicio.' USING ERRCODE = 'AL422';
  END IF;

  -- Horarios (persona null = todos igual).
  FOR r IN
    SELECT d.datos FROM alta_dato d
     WHERE d.alta_id = v_alta.id AND d.tipo = 'horario' AND d.estado = 'confirmado' ORDER BY d.orden
  LOOP
    IF r.datos ->> 'persona' IS NOT NULL THEN
      v_pid := (v_personas ->> alta_normalizar(r.datos ->> 'persona'))::uuid;
      IF v_pid IS NULL THEN
        RAISE EXCEPTION '"%" no está en el equipo.', r.datos ->> 'persona' USING ERRCODE = 'AL422';
      END IF;
    END IF;
    INSERT INTO horario (negocio_id, persona_id, dia_semana, abre, cierra)
    SELECT v_alta.negocio_id, p.value::uuid, dia::smallint, (r.datos ->> 'abre')::time, (r.datos ->> 'cierra')::time
      FROM jsonb_each_text(v_personas) p, jsonb_array_elements_text(r.datos -> 'dias') dia
     WHERE r.datos ->> 'persona' IS NULL OR p.value::uuid = v_pid
    ON CONFLICT DO NOTHING;
  END LOOP;
  IF EXISTS (SELECT 1 FROM persona p WHERE p.negocio_id = v_alta.negocio_id
              AND NOT EXISTS (SELECT 1 FROM horario h WHERE h.persona_id = p.id)) THEN
    RAISE EXCEPTION 'Falta el horario de alguien del equipo.' USING ERRCODE = 'AL422';
  END IF;

  -- Clientes importados: un teléfono = un cliente (R31; únicos de 0201).
  INSERT INTO cliente (negocio_id, nombre, telefono, email)
  SELECT v_alta.negocio_id, btrim(d.datos ->> 'nombre'), d.datos ->> 'telefono', nullif(d.datos ->> 'email', '')
    FROM alta_dato d
   WHERE d.alta_id = v_alta.id AND d.tipo = 'cliente' AND d.estado = 'confirmado'
   ORDER BY d.orden
  ON CONFLICT DO NOTHING;

  UPDATE negocio n
     SET nombre = btrim(v_neg ->> 'nombre'),
         giro = btrim(v_neg ->> 'giro'),
         zona_horaria = coalesce(nullif(btrim(coalesce(v_neg ->> 'zona_horaria', '')), ''), n.zona_horaria),
         vocabulario = coalesce(v_voc, n.vocabulario),
         publicado_en = now()
   WHERE n.id = v_alta.negocio_id;
  UPDATE alta a SET paso = 'publicado', publicado_en = now(), version = a.version + 1, cambiado = now()
   WHERE a.id = v_alta.id;

  RETURN QUERY SELECT n.id, n.slug, n.nombre, n.giro, true FROM negocio n WHERE n.id = v_alta.negocio_id;
END $$;

REVOKE ALL ON FUNCTION publicar_alta(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION publicar_alta(integer) TO app_clientes;
