-- 0301_alta · T-021 Alta platicada: borrador del alta (alta, archivo, alta_dato), negocio.publicado_en
-- y crear_negocio_alta(). Idempotente. Requiere 0001_base (main) y db/roles.sql.
-- Portada a la 0001 de main: ver db/clientes/MAPEO.md.
--
-- alta_dato es un BORRADOR: jsonb a propósito (cambia de forma por tipo; se valida con zod al escribir).
-- Lo final vive normalizado en las tablas de 0001 y solo se copia al publicar, en una transacción.
-- Reglas de 0001: negocio_id NOT NULL + índice B-Tree, RLS activado y FORZADO con "solo_su_negocio",
-- FK compuestas (negocio_id, x_id) para no cruzar negocios.

-- ---------------------------------------------------------------------------
-- negocio.publicado_en (R3): NULL = en alta (no es público). El DEFAULT now() deja publicados los
-- negocios que ya existen y los que se insertan directo (semillas, pruebas); solo crear_negocio_alta()
-- crea negocios SIN publicar (publicado_en = NULL explícito). 0201 y 0401 también lo agregan (idempotente).
-- ---------------------------------------------------------------------------
ALTER TABLE negocio ADD COLUMN IF NOT EXISTS publicado_en timestamptz DEFAULT now();

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS alta (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id       uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  paso             text NOT NULL DEFAULT 'negocio',
  version          integer NOT NULL DEFAULT 0,
  clientes_saltado boolean NOT NULL DEFAULT false,
  canal_ultimo     text,
  creado           timestamptz NOT NULL DEFAULT now(),
  cambiado         timestamptz NOT NULL DEFAULT now(),
  publicado_en     timestamptz,
  CONSTRAINT alta_negocio_uk UNIQUE (negocio_id),              -- un alta por negocio
  CONSTRAINT alta_negocio_id_id_uk UNIQUE (negocio_id, id),
  CONSTRAINT alta_paso_ck CHECK (paso IN ('negocio','equipo','servicios','horarios','lugares','clientes','revision','publicado')),
  CONSTRAINT alta_version_ck CHECK (version >= 0),
  CONSTRAINT alta_canal_ck CHECK (canal_ultimo IS NULL OR canal_ultimo IN ('voz','texto'))
);

CREATE TABLE IF NOT EXISTS archivo (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id      uuid NOT NULL,
  alta_id         uuid NOT NULL,
  nombre          text NOT NULL,
  tipo            text NOT NULL,
  bytes           integer NOT NULL,
  llave           text NOT NULL,                              -- en el puerto Archivos: negocio_id/alta_id/uuid
  estado          text NOT NULL DEFAULT 'recibido',
  motivo_fallo    text,                                       -- en palabras simples, sin contenido del archivo
  filas_omitidas  integer NOT NULL DEFAULT 0,
  motivo_omitidas text,                                       -- agregado: "2 sin teléfono válido" (nunca los datos)
  creado          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT archivo_negocio_id_id_uk UNIQUE (negocio_id, id),
  CONSTRAINT archivo_alta_fk FOREIGN KEY (negocio_id, alta_id) REFERENCES alta (negocio_id, id) ON DELETE CASCADE,
  CONSTRAINT archivo_tipo_ck CHECK (tipo IN ('imagen','pdf','excel','csv')),
  CONSTRAINT archivo_estado_ck CHECK (estado IN ('recibido','leyendo','leido','fallo')),
  CONSTRAINT archivo_bytes_ck CHECK (bytes > 0 AND bytes <= 10485760),
  CONSTRAINT archivo_nombre_ck CHECK (length(nombre) BETWEEN 1 AND 200),
  CONSTRAINT archivo_omitidas_ck CHECK (filas_omitidas >= 0)
);

-- alta_normalizar: llave para comparar nombres ("Toño" = "tono", "Corte  y Barba" = "corte y barba").
-- IMMUTABLE (la usa la columna generada alta_dato.clave). translate antes de lower: en locale C lower() no baja acentos.
CREATE OR REPLACE FUNCTION alta_normalizar(p text)
RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE
SET search_path = pg_catalog
AS $$
  SELECT btrim(regexp_replace(lower(translate(coalesce(p, ''),
    'ÁÀÄÂÃÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇáàäâãéèëêíìïîóòöôõúùüûñç',
    'aaaaaeeeeiiiiooooouuuuncaaaaaeeeeiiiiooooouuuunc')), '\s+', ' ', 'g'))
$$;

-- tipo = campos de guardar_dato (apps/shared/src/herramientas.ts): 'nombre' y 'zona_horaria' viajan
-- dentro de tipo 'negocio'; 'lugar' es la tabla lugar de 0001; 'cliente' lo propone el Lector.
-- clave (generada): nombre normalizado (persona, servicio, lugar) o teléfono en dígitos (cliente). Con ella
-- guardar_dato completa o confirma el dato que ya existe en vez de duplicarlo, y publicar cruza nombres.
CREATE TABLE IF NOT EXISTS alta_dato (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id   uuid NOT NULL,
  alta_id      uuid NOT NULL,
  tipo         text NOT NULL,
  datos        jsonb NOT NULL,
  estado       text NOT NULL DEFAULT 'propuesto',
  origen       text NOT NULL,
  archivo_id   uuid,
  confianza    numeric(3,2),
  reemplaza_id uuid,                                          -- R22: choca con este dato confirmado
  clave        text GENERATED ALWAYS AS (CASE
                 WHEN tipo IN ('persona', 'servicio', 'lugar') THEN alta_normalizar(datos ->> 'nombre')
                 WHEN tipo = 'cliente' THEN regexp_replace(coalesce(datos ->> 'telefono', ''), '\D', '', 'g')
               END) STORED,
  orden        bigint GENERATED ALWAYS AS IDENTITY,           -- orden de llegada (now() es igual en toda la transacción)
  creado       timestamptz NOT NULL DEFAULT now(),
  cambiado     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT alta_dato_negocio_id_id_uk UNIQUE (negocio_id, id),
  CONSTRAINT alta_dato_alta_fk FOREIGN KEY (negocio_id, alta_id) REFERENCES alta (negocio_id, id) ON DELETE CASCADE,
  CONSTRAINT alta_dato_archivo_fk FOREIGN KEY (negocio_id, archivo_id) REFERENCES archivo (negocio_id, id) ON DELETE SET NULL (archivo_id),
  CONSTRAINT alta_dato_reemplaza_fk FOREIGN KEY (negocio_id, reemplaza_id) REFERENCES alta_dato (negocio_id, id) ON DELETE SET NULL (reemplaza_id),
  CONSTRAINT alta_dato_tipo_ck CHECK (tipo IN ('negocio','vocabulario','persona','servicio','horario','lugar','cliente')),
  CONSTRAINT alta_dato_estado_ck CHECK (estado IN ('propuesto','confirmado','descartado')),
  CONSTRAINT alta_dato_origen_ck CHECK (origen IN ('formulario','respuesta','lector','sistema')),
  CONSTRAINT alta_dato_datos_ck CHECK (jsonb_typeof(datos) = 'object'),
  CONSTRAINT alta_dato_confianza_ck CHECK (confianza IS NULL OR confianza BETWEEN 0 AND 1)
);

-- Índices B-Tree por negocio (regla 1 de 0001) + los de cada consulta
CREATE INDEX IF NOT EXISTS alta_negocio_idx               ON alta (negocio_id);
CREATE INDEX IF NOT EXISTS archivo_negocio_idx            ON archivo (negocio_id);
CREATE INDEX IF NOT EXISTS alta_dato_negocio_idx          ON alta_dato (negocio_id);
CREATE INDEX IF NOT EXISTS archivo_alta_idx               ON archivo (alta_id);
CREATE INDEX IF NOT EXISTS alta_dato_alta_tipo_estado_idx ON alta_dato (alta_id, tipo, estado);
CREATE INDEX IF NOT EXISTS alta_dato_archivo_idx          ON alta_dato (archivo_id) WHERE archivo_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS alta_dato_alta_tipo_clave_idx  ON alta_dato (alta_id, tipo, clave) WHERE clave IS NOT NULL;

-- ---------------------------------------------------------------------------
-- RLS (regla 2 de 0001: activado, forzado y política solo_su_negocio)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['alta', 'archivo', 'alta_dato'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS solo_su_negocio ON %I', t);
    EXECUTE format(
      'CREATE POLICY solo_su_negocio ON %I
         USING (negocio_id = nullif(current_setting(''app.negocio_id'', true), '''')::uuid)
         WITH CHECK (negocio_id = nullif(current_setting(''app.negocio_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;

-- Sin DELETE: el borrador se descarta con estado, no se borra.
GRANT SELECT, INSERT, UPDATE ON alta, archivo, alta_dato TO app_clientes;
-- Publicar = UPDATE negocio SET publicado_en = now() sobre su propio negocio. 0001 ya le da a app_clientes
-- UPDATE en negocio (todas las columnas) y la política solo_su_negocio lo limita al suyo.

-- ---------------------------------------------------------------------------
-- crear_negocio_alta (R1, R2): negocio SIN publicar + alta + borrador inicial, en un paso.
-- p_slug llega limpio desde alta/slug.ts. Aquí solo se pone el sufijo -2, -3… con el índice único
-- negocio_slug_idx como candado final (reintenta ante unique_violation).
-- p_vocabulario con la forma de 0001 (plana: {"persona":"barbero","personas":"barberos",...}).
-- Fija app.negocio_id ANTES de insertar el negocio: funciona aunque el dueño no tenga BYPASSRLS.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION crear_negocio_alta(
  p_nombre text, p_slug text, p_giro text, p_zona text, p_vocabulario jsonb)
RETURNS TABLE (negocio_id uuid, slug text, alta_id uuid)
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_prev   text := current_setting('app.negocio_id', true);
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_base   text := coalesce(p_slug, '');
  v_giro   text := btrim(coalesce(p_giro, ''));
  v_zona   text := coalesce(nullif(btrim(coalesce(p_zona, '')), ''), 'America/Mexico_City');
  v_voc    jsonb := coalesce(p_vocabulario, '{}'::jsonb);
  v_slug   text;
  v_neg    uuid := gen_random_uuid();
  v_alta   uuid;
  v_n      integer := 1;
  v_ok     boolean := false;
BEGIN
  IF length(v_nombre) = 0 OR length(v_nombre) > 200 THEN
    RAISE EXCEPTION 'nombre invalido' USING ERRCODE = '22023';
  END IF;
  IF v_base !~ '^[a-z0-9]+(-[a-z0-9]+)*$' OR length(v_base) > 40 THEN
    RAISE EXCEPTION 'slug base invalido' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(v_voc) <> 'object' THEN
    RAISE EXCEPTION 'vocabulario invalido' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.negocio_id', v_neg::text, true);
  LOOP
    v_slug := CASE WHEN v_n = 1 THEN v_base ELSE v_base || '-' || v_n END;
    IF NOT EXISTS (SELECT 1 FROM negocio n WHERE n.slug = v_slug) THEN
      BEGIN
        INSERT INTO negocio (id, slug, nombre, giro, zona_horaria, vocabulario, publicado_en)
        VALUES (v_neg, v_slug, v_nombre, v_giro, v_zona, v_voc, NULL);
        v_ok := true;
      EXCEPTION WHEN unique_violation THEN
        NULL; -- otro alta ganó ese slug entre la revisión y el insert: prueba el siguiente
      END;
      EXIT WHEN v_ok;
    END IF;
    v_n := v_n + 1;
    IF v_n > 10000 THEN
      RAISE EXCEPTION 'sin slug libre' USING ERRCODE = '23505';
    END IF;
  END LOOP;

  INSERT INTO alta (negocio_id) VALUES (v_neg) RETURNING id INTO v_alta;
  INSERT INTO alta_dato (negocio_id, alta_id, tipo, datos, estado, origen)
  VALUES (v_neg, v_alta, 'negocio',
          jsonb_build_object('nombre', v_nombre, 'giro', v_giro, 'zona_horaria', v_zona), 'confirmado', 'formulario');
  IF p_vocabulario IS NOT NULL THEN
    INSERT INTO alta_dato (negocio_id, alta_id, tipo, datos, estado, origen)
    VALUES (v_neg, v_alta, 'vocabulario', p_vocabulario, 'propuesto', 'sistema');
  END IF;
  PERFORM set_config('app.negocio_id', coalesce(v_prev, ''), true);

  RETURN QUERY SELECT v_neg, v_slug, v_alta;
END $$;

REVOKE ALL ON FUNCTION crear_negocio_alta(text, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION crear_negocio_alta(text, text, text, text, jsonb) TO app_clientes;

-- ---------------------------------------------------------------------------
-- R3: los negocios sin publicar no existen para el público. negocio_publico de 0001 con el MISMO
-- cuerpo y forma (NegocioPublicoEsquema) + `AND n.publicado_en IS NOT NULL`.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION negocio_publico(p_slug text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  -- Forma = NegocioPublicoEsquema (apps/shared/src/entidades.ts).
  SELECT jsonb_build_object(
    'negocio', jsonb_build_object(
      'id', n.id, 'slug', n.slug, 'nombre', n.nombre, 'giro', n.giro,
      'zona_horaria', n.zona_horaria, 'vocabulario', n.vocabulario),
    'personas', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre) ORDER BY p.nombre)
      FROM public.persona p WHERE p.negocio_id = n.id AND p.activo), '[]'::jsonb),
    'lugares', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', l.id, 'nombre', l.nombre) ORDER BY l.nombre)
      FROM public.lugar l WHERE l.negocio_id = n.id AND l.activo), '[]'::jsonb),
    'servicios', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', s.id, 'nombre', s.nombre, 'duracion_min', s.duracion_min,
               'precio_centavos', s.precio_centavos, 'moneda', s.moneda)
             ORDER BY s.precio_centavos, s.nombre)
      FROM public.servicio s WHERE s.negocio_id = n.id AND s.activo), '[]'::jsonb),
    'persona_servicio', coalesce((
      SELECT jsonb_agg(jsonb_build_object('persona_id', ps.persona_id, 'servicio_id', ps.servicio_id)
             ORDER BY ps.persona_id, ps.servicio_id)
      FROM public.persona_servicio ps
      JOIN public.persona p  ON p.id = ps.persona_id AND p.activo
      JOIN public.servicio s ON s.id = ps.servicio_id AND s.activo
      WHERE ps.negocio_id = n.id), '[]'::jsonb),
    'horarios', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'persona_id', h.persona_id, 'dia_semana', h.dia_semana,
               'abre', to_char(h.abre, 'HH24:MI'), 'cierra', to_char(h.cierra, 'HH24:MI'))
             ORDER BY h.persona_id, h.dia_semana, h.abre)
      FROM public.horario h JOIN public.persona p ON p.id = h.persona_id AND p.activo
      WHERE h.negocio_id = n.id), '[]'::jsonb)
  )
  FROM public.negocio n
  WHERE n.slug = p_slug AND n.publicado_en IS NOT NULL;
$$;

-- Para POST /sesion/demo: id del negocio PUBLICADO por slug (no devuelve nada más). No existía en main.
CREATE OR REPLACE FUNCTION negocio_id_por_slug(p_slug text)
RETURNS uuid
LANGUAGE sql SECURITY DEFINER STABLE
SET search_path = pg_catalog, public
AS $$ SELECT n.id FROM public.negocio n WHERE n.slug = p_slug AND n.publicado_en IS NOT NULL $$;

REVOKE ALL ON FUNCTION negocio_publico(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION negocio_id_por_slug(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION negocio_publico(text) TO app_clientes;
GRANT EXECUTE ON FUNCTION negocio_id_por_slug(text) TO app_clientes;

-- ===========================================================================
-- Escrituras del alta (fase 2). Cada ruta de la API manda UN lote (transacción no interactiva, driver HTTP
-- de Neon). La lógica que necesita leer y luego escribir vive aquí, no en TypeScript.
-- Todas son SECURITY INVOKER: corren como app_clientes dentro de porNegocio, así que el RLS (solo_su_negocio)
-- las limita al alta del negocio de la sesión. Errores con SQLSTATE propio (la API los traduce):
--   AL404 sin alta · AL409 el avance cambió (versión) · AL423 ya publicado · AL400 dato que ya no está
--   por confirmar · AL413 máximo de archivos · AL422 falta algo para publicar (mensaje en español).
-- ===========================================================================

-- R9: candado de versión. Va PRIMERO en cada lote de escritura: si otro canal (voz o pantalla) cambió el
-- avance desde que se leyó, falla y el lote entero se deshace. El UPDATE bloquea la fila: si llegan dos a la
-- vez, el segundo espera, ve otra versión y falla (409).
CREATE OR REPLACE FUNCTION alta_tomar_version(p_version integer)
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_nueva integer;
  v_paso  text;
BEGIN
  UPDATE alta SET version = version + 1, cambiado = now()
   WHERE version = p_version AND paso <> 'publicado'
  RETURNING version INTO v_nueva;
  IF v_nueva IS NOT NULL THEN
    RETURN v_nueva;
  END IF;
  SELECT a.paso INTO v_paso FROM alta a;
  IF v_paso IS NULL THEN
    RAISE EXCEPTION 'Este negocio no tiene un alta en curso.' USING ERRCODE = 'AL404';
  ELSIF v_paso = 'publicado' THEN
    RAISE EXCEPTION 'Este negocio ya está publicado.' USING ERRCODE = 'AL423';
  END IF;
  RAISE EXCEPTION 'El avance cambió; vuelve a leerlo.' USING ERRCODE = 'AL409';
END $$;

-- guardar_dato (herramienta del asistente): el dueño lo dijo → queda CONFIRMADO.
-- negocio: se combina con el confirmado anterior (nombre, giro y zona viajan por separado).
-- vocabulario: reemplaza al anterior. persona/servicio/lugar/cliente: si ya hay uno vivo con la misma clave
-- (confirmado o propuesto), se combina con él y lo reemplaza (completar la duración de "Corte" o confirmar
-- lo que propuso el Lector). Un propuesto idéntico (p. ej. un horario) queda confirmado sin duplicarse.
CREATE OR REPLACE FUNCTION alta_guardar(p_tipo text, p_datos jsonb, p_origen text)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_alta  alta%ROWTYPE;
  v_datos jsonb := p_datos;
  v_previo jsonb;
  v_clave text;
  v_id    uuid;
BEGIN
  SELECT * INTO v_alta FROM alta;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este negocio no tiene un alta en curso.' USING ERRCODE = 'AL404';
  END IF;
  IF v_alta.paso = 'publicado' THEN
    RAISE EXCEPTION 'Este negocio ya está publicado.' USING ERRCODE = 'AL423';
  END IF;

  IF p_tipo IN ('negocio', 'vocabulario') THEN
    IF p_tipo = 'negocio' THEN
      SELECT d.datos INTO v_previo FROM alta_dato d
       WHERE d.alta_id = v_alta.id AND d.tipo = 'negocio' AND d.estado = 'confirmado'
       ORDER BY d.orden DESC LIMIT 1;
      v_datos := coalesce(v_previo, '{}'::jsonb) || p_datos;
    END IF;
    UPDATE alta_dato d SET estado = 'descartado', cambiado = now()
     WHERE d.alta_id = v_alta.id AND d.tipo = p_tipo AND d.estado <> 'descartado';
  ELSIF p_tipo IN ('persona', 'servicio', 'lugar', 'cliente') THEN
    v_clave := CASE WHEN p_tipo = 'cliente' THEN regexp_replace(coalesce(p_datos ->> 'telefono', ''), '\D', '', 'g')
                    ELSE alta_normalizar(p_datos ->> 'nombre') END;
    SELECT d.datos INTO v_previo FROM alta_dato d
     WHERE d.alta_id = v_alta.id AND d.tipo = p_tipo AND d.clave = v_clave AND d.estado <> 'descartado'
     ORDER BY (d.estado = 'confirmado') DESC, d.orden DESC LIMIT 1;
    IF v_previo IS NOT NULL THEN
      v_datos := v_previo || p_datos;
      UPDATE alta_dato d SET estado = 'descartado', cambiado = now()
       WHERE d.alta_id = v_alta.id AND d.tipo = p_tipo AND d.clave = v_clave AND d.estado <> 'descartado';
    END IF;
  ELSE
    UPDATE alta_dato d SET estado = 'descartado', cambiado = now()
     WHERE d.alta_id = v_alta.id AND d.tipo = p_tipo AND d.estado = 'propuesto' AND d.datos = p_datos;
  END IF;

  INSERT INTO alta_dato (negocio_id, alta_id, tipo, datos, estado, origen)
  VALUES (v_alta.negocio_id, v_alta.id, p_tipo, v_datos, 'confirmado', p_origen)
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

-- Confirmar, corregir o descartar propuestos (R23). p_corregir = {"<id>": {datos ya validados}}.
-- Al confirmar: si reemplaza a un confirmado (R22) se combina con él y el viejo se descarta; negocio y
-- vocabulario solo tienen uno vigente.
CREATE OR REPLACE FUNCTION alta_decidir(p_confirmar uuid[], p_corregir jsonb, p_descartar uuid[])
RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_alta  alta%ROWTYPE;
  v_ids   uuid[];
  v_id    uuid;
  d       alta_dato%ROWTYPE;
  v_datos jsonb;
  v_previo jsonb;
  v_n     integer := 0;
BEGIN
  SELECT * INTO v_alta FROM alta;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Este negocio no tiene un alta en curso.' USING ERRCODE = 'AL404';
  END IF;
  v_ids := coalesce(p_confirmar, '{}') || coalesce(ARRAY(SELECT k::uuid FROM jsonb_object_keys(coalesce(p_corregir, '{}'::jsonb)) k), '{}');
  FOREACH v_id IN ARRAY v_ids LOOP
    SELECT * INTO d FROM alta_dato x WHERE x.id = v_id AND x.alta_id = v_alta.id FOR UPDATE;
    IF NOT FOUND OR d.estado <> 'propuesto' THEN
      RAISE EXCEPTION 'Ese dato ya no está por confirmar.' USING ERRCODE = 'AL400';
    END IF;
    v_datos := coalesce(p_corregir -> v_id::text, d.datos);
    IF d.reemplaza_id IS NOT NULL THEN
      SELECT x.datos INTO v_previo FROM alta_dato x WHERE x.id = d.reemplaza_id AND x.estado <> 'descartado';
      IF v_previo IS NOT NULL THEN
        v_datos := v_previo || v_datos;
      END IF;
      UPDATE alta_dato x SET estado = 'descartado', cambiado = now() WHERE x.id = d.reemplaza_id;
    END IF;
    IF d.tipo IN ('negocio', 'vocabulario') THEN
      UPDATE alta_dato x SET estado = 'descartado', cambiado = now()
       WHERE x.alta_id = v_alta.id AND x.tipo = d.tipo AND x.estado = 'confirmado' AND x.id <> d.id;
    END IF;
    UPDATE alta_dato x SET estado = 'confirmado', datos = v_datos, cambiado = now() WHERE x.id = d.id;
    v_n := v_n + 1;
  END LOOP;
  FOREACH v_id IN ARRAY coalesce(p_descartar, '{}') LOOP
    UPDATE alta_dato x SET estado = 'descartado', cambiado = now()
     WHERE x.id = v_id AND x.alta_id = v_alta.id AND x.estado = 'propuesto';
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Ese dato ya no está por confirmar.' USING ERRCODE = 'AL400';
    END IF;
    v_n := v_n + 1;
  END LOOP;
  RETURN v_n;
END $$;

-- Lector (R16–R21): registra el archivo (ya guardado en el puerto Archivos) y sube la versión sin exigir una
-- (el Lector corre en cualquier paso). Máximo 10 por alta. Lo extraído se inserta como PROPUESTO en el
-- mismo lote (la API nunca escribe en las tablas finales desde el Lector, R20).
CREATE OR REPLACE FUNCTION alta_registrar_archivo(
  p_id uuid, p_nombre text, p_tipo text, p_bytes integer, p_llave text, p_estado text,
  p_motivo_fallo text, p_omitidas integer, p_motivo_omitidas text)
RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_alta alta%ROWTYPE;
BEGIN
  SELECT * INTO v_alta FROM alta FOR UPDATE;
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

-- Publicar (R25–R27): copia lo confirmado a negocio, persona, lugar, servicio, persona_servicio, horario y
-- cliente en UNA transacción (la del lote): si algo falla, no entra nada. Publicar otra vez devuelve lo mismo
-- con nuevo = false (R27). Los nombres de personas se cruzan con alta_normalizar.
CREATE OR REPLACE FUNCTION publicar_alta(p_version integer)
RETURNS TABLE (negocio_id uuid, slug text, nombre text, giro text, nuevo boolean)
LANGUAGE plpgsql SECURITY INVOKER VOLATILE
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_alta     alta%ROWTYPE;
  v_neg      jsonb;
  v_voc      jsonb;
  v_personas jsonb := '{}'::jsonb;   -- clave → persona.id
  v_pid      uuid;
  v_sid      uuid;
  v_nom      text;
  r          record;
BEGIN
  SELECT * INTO v_alta FROM alta FOR UPDATE;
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

REVOKE ALL ON FUNCTION alta_tomar_version(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION alta_guardar(text, jsonb, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION alta_decidir(uuid[], jsonb, uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION alta_registrar_archivo(uuid, text, text, integer, text, text, text, integer, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION publicar_alta(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION alta_tomar_version(integer) TO app_clientes;
GRANT EXECUTE ON FUNCTION alta_guardar(text, jsonb, text) TO app_clientes;
GRANT EXECUTE ON FUNCTION alta_decidir(uuid[], jsonb, uuid[]) TO app_clientes;
GRANT EXECUTE ON FUNCTION alta_registrar_archivo(uuid, text, text, integer, text, text, text, integer, text) TO app_clientes;
GRANT EXECUTE ON FUNCTION publicar_alta(integer) TO app_clientes;
