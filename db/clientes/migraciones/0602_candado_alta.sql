-- 0602_candado_alta · T-015 Cierra el hueco de permisos de app_clientes sobre alta (ver MAPEO.md,
-- fila "Permisos de app en alta"). Idempotente. Requiere 0301_alta y 0601_candado_negocio.
--
-- Antes: 0301 daba a app_clientes SELECT, INSERT, UPDATE sobre toda la tabla alta. Con eso el dueño (siempre en
-- su propio negocio; el RLS no se rompe) podía saltarse las reglas del alta: brincar a paso = 'revision', regresar
-- un alta ya publicada a revisión y publicar otra vez (duplica personas y servicios), tocar version (el candado
-- R9) o publicado_en, o crear un alta para un negocio ya publicado (los de la semilla no tienen alta).
--
-- Ahora:
--   * app_clientes en alta: SELECT + UPDATE solo de (paso, clientes_saltado, canal_ultimo), que es lo que el TS
--     actualiza directo (apps/api-clientes/src/alta/index.ts: /alta/datos, /avanzar, /saltar, /volver).
--     Sin INSERT (el alta solo nace en crear_negocio_alta), sin UPDATE de version, publicado_en, negocio_id, id,
--     creado ni cambiado.
--   * paso: el TS lo cambia con UPDATE directo, así que el permiso se queda y la regla la pone un trigger
--     (alta_candado_paso) que copia la máquina de estados de alta/pasos.ts: avanzar un paso, saltar solo
--     clientes → revision, volver solo hacia atrás; nunca salir de 'publicado' ni entrar a él (eso solo lo hace
--     publicar_alta). Aplica a cualquier rol sin BYPASSRLS (la app); el dueño de la base y las funciones
--     SECURITY DEFINER no pasan por la regla.
--   * version: alta_tomar_version y alta_registrar_archivo la suben; eran SECURITY INVOKER y pasan a SECURITY
--     DEFINER con la MISMA firma, resultado y errores. Como el dueño se salta el RLS, buscan el alta amarrada a
--     app.negocio_id (igual que publicar_alta en 0601). Sin sesión: AL404, igual que antes.
--   * publicar_alta (misma firma): además de lo de 0601, se niega con AL423 si el negocio ya tiene publicado_en
--     o el alta ya tiene publicado_en sin estar en 'publicado' (estado que solo se logra saltándose el candado),
--     y si el alta está publicada pero el negocio fue despublicado por nosotros. Publicar otra vez un alta
--     publicada (doble clic) sigue devolviendo lo mismo con nuevo = false SIN escribir nada (R27).

-- ---------------------------------------------------------------------------
-- Permisos sobre alta
-- ---------------------------------------------------------------------------
-- REVOKE a nivel tabla también quita los permisos por columna: correrlo otra vez deja lo mismo.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON alta FROM app_clientes;
GRANT SELECT ON alta TO app_clientes;
GRANT UPDATE (paso, clientes_saltado, canal_ultimo) ON alta TO app_clientes;

-- ---------------------------------------------------------------------------
-- Candado de paso (máquina de estados de apps/api-clientes/src/alta/pasos.ts)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION alta_candado_paso()
RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  -- Orden del CHECK alta_paso_ck de 0301 ('lugares' existe en la base aunque el TS hoy no lo usa).
  v_orden text[] := ARRAY['negocio','equipo','servicios','horarios','lugares','clientes','revision','publicado'];
  v_libre boolean;
BEGIN
  IF NEW.paso IS NOT DISTINCT FROM OLD.paso THEN
    RETURN NEW;
  END IF;
  -- current_user aquí es quien hace el UPDATE: la app (sin BYPASSRLS) o, dentro de una función SECURITY DEFINER
  -- (publicar_alta), el dueño de la base.
  SELECT r.rolsuper OR r.rolbypassrls INTO v_libre FROM pg_roles r WHERE r.rolname = current_user;
  IF coalesce(v_libre, false) THEN
    RETURN NEW;
  END IF;

  IF OLD.paso = 'publicado' THEN
    RAISE EXCEPTION 'Este negocio ya está publicado.' USING ERRCODE = 'AL423';
  END IF;
  IF NEW.paso = 'publicado' THEN
    RAISE EXCEPTION 'Solo se publica desde la revisión.' USING ERRCODE = 'AL422';
  END IF;
  -- Volver: a cualquier paso anterior.
  IF array_position(v_orden, NEW.paso) < array_position(v_orden, OLD.paso) THEN
    RETURN NEW;
  END IF;
  -- Avanzar un paso (horarios → clientes se brinca 'lugares', como en pasos.ts) o saltar clientes → revision.
  IF (OLD.paso, NEW.paso) IN (('negocio','equipo'), ('equipo','servicios'), ('servicios','horarios'),
                              ('horarios','lugares'), ('horarios','clientes'), ('lugares','clientes'),
                              ('clientes','revision')) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'No se puede pasar del paso "%" al paso "%".', OLD.paso, NEW.paso USING ERRCODE = 'AL422';
END $$;

REVOKE ALL ON FUNCTION alta_candado_paso() FROM PUBLIC;

DROP TRIGGER IF EXISTS alta_candado_paso ON alta;
CREATE TRIGGER alta_candado_paso
  BEFORE UPDATE ON alta
  FOR EACH ROW EXECUTE FUNCTION alta_candado_paso();

-- ---------------------------------------------------------------------------
-- alta_tomar_version como SECURITY DEFINER (misma firma, resultado y errores que 0301)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION alta_tomar_version(p_version integer)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_sesion uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
  v_nueva  integer;
  v_paso   text;
BEGIN
  -- SECURITY DEFINER: el RLS no filtra aquí. Solo el alta del negocio de la sesión.
  UPDATE alta a SET version = a.version + 1, cambiado = now()
   WHERE a.negocio_id = v_sesion AND a.version = p_version AND a.paso <> 'publicado'
  RETURNING a.version INTO v_nueva;
  IF v_nueva IS NOT NULL THEN
    RETURN v_nueva;
  END IF;
  SELECT a.paso INTO v_paso FROM alta a WHERE a.negocio_id = v_sesion;
  IF v_paso IS NULL THEN
    RAISE EXCEPTION 'Este negocio no tiene un alta en curso.' USING ERRCODE = 'AL404';
  ELSIF v_paso = 'publicado' THEN
    RAISE EXCEPTION 'Este negocio ya está publicado.' USING ERRCODE = 'AL423';
  END IF;
  RAISE EXCEPTION 'El avance cambió; vuelve a leerlo.' USING ERRCODE = 'AL409';
END $$;

REVOKE ALL ON FUNCTION alta_tomar_version(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION alta_tomar_version(integer) TO app_clientes;

-- ---------------------------------------------------------------------------
-- alta_registrar_archivo como SECURITY DEFINER (misma firma, resultado y errores que 0301)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION alta_registrar_archivo(
  p_id uuid, p_nombre text, p_tipo text, p_bytes integer, p_llave text, p_estado text,
  p_motivo_fallo text, p_omitidas integer, p_motivo_omitidas text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_sesion uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
  v_alta   alta%ROWTYPE;
BEGIN
  -- SECURITY DEFINER: el RLS no filtra aquí. Solo el alta del negocio de la sesión.
  SELECT a.* INTO v_alta FROM alta a WHERE a.negocio_id = v_sesion FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este negocio no tiene un alta en curso.' USING ERRCODE = 'AL404';
  END IF;
  IF v_alta.paso = 'publicado' THEN
    RAISE EXCEPTION 'Este negocio ya está publicado.' USING ERRCODE = 'AL423';
  END IF;
  IF (SELECT count(*) FROM archivo f WHERE f.alta_id = v_alta.id) >= 10 THEN
    RAISE EXCEPTION 'Ya subiste 10 archivos; es el máximo por alta.' USING ERRCODE = 'AL413';
  END IF;
  INSERT INTO archivo (id, negocio_id, alta_id, nombre, tipo, bytes, llave, estado, motivo_fallo, filas_omitidas, motivo_omitidas)
  VALUES (p_id, v_alta.negocio_id, v_alta.id, p_nombre, p_tipo, p_bytes, p_llave, p_estado, p_motivo_fallo,
          coalesce(p_omitidas, 0), p_motivo_omitidas);
  UPDATE alta a SET version = a.version + 1, cambiado = now() WHERE a.id = v_alta.id;
  RETURN p_id;
END $$;

REVOKE ALL ON FUNCTION alta_registrar_archivo(uuid, text, text, integer, text, text, text, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION alta_registrar_archivo(uuid, text, text, integer, text, text, text, integer, text) TO app_clientes;

-- ---------------------------------------------------------------------------
-- publicar_alta (misma firma y resultado que 0301/0601) + candado de "una sola vez"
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
  v_pub_neg  timestamptz;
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
  SELECT n.publicado_en INTO v_pub_neg FROM negocio n WHERE n.id = v_alta.negocio_id FOR UPDATE;

  IF v_alta.paso = 'publicado' THEN
    -- Despublicado por nosotros: el dueño no lo vuelve a publicar solo.
    IF v_pub_neg IS NULL THEN
      RAISE EXCEPTION 'Este negocio está en pausa; para volver a publicarlo, escríbenos.' USING ERRCODE = 'AL423';
    END IF;
    -- R27: publicar otra vez devuelve lo mismo con nuevo = false y no escribe nada.
    RETURN QUERY SELECT n.id, n.slug, n.nombre, n.giro, false FROM negocio n WHERE n.id = v_alta.negocio_id;
    RETURN;
  END IF;
  -- Ya publicado una vez (negocio o alta) y el alta no está en 'publicado': nunca se copia dos veces.
  IF v_pub_neg IS NOT NULL OR v_alta.publicado_en IS NOT NULL THEN
    RAISE EXCEPTION 'Este negocio ya está publicado.' USING ERRCODE = 'AL423';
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
