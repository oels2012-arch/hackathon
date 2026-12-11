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

-- tipo = campos de guardar_dato (apps/shared/src/herramientas.ts): 'nombre' y 'zona_horaria' viajan
-- dentro de tipo 'negocio'; 'lugar' es la tabla lugar de 0001; 'cliente' lo propone el Lector.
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
