-- 0001_base · Cimientos de la base de CLIENTES (deskathon-clientes) — T-010
-- Datos generales para cualquier negocio con citas (barbería, uñas, consultorio...).
-- Requisito previo: correr db/roles.mjs (crea app_clientes en esta rama).
--
-- Reglas para las migraciones de cada producto (02xx reservas, 03xx alta, 04xx llenahuecos):
--   1. Toda tabla del negocio lleva negocio_id uuid NOT NULL + índice B-Tree en negocio_id.
--   2. ENABLE + FORCE ROW LEVEL SECURITY y la política "solo_su_negocio" (copiar la de abajo).
--   3. GRANT SELECT, INSERT, UPDATE, DELETE ... TO app_clientes (nunca dueño, nunca ALL).
--
-- Seguridad por fila (RLS): la API abre una transacción y hace
--   select set_config('app.negocio_id', '<uuid>', true);
-- Sin ese valor, app_clientes ve 0 filas. El dueño (neondb_owner) tiene BYPASSRLS: solo migra.

CREATE EXTENSION IF NOT EXISTS btree_gist;  -- T-020: citas sin traslapes (EXCLUDE USING gist)

-- negocio ------------------------------------------------------------------
CREATE TABLE negocio (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug          text NOT NULL,
  nombre        text NOT NULL,
  giro          text NOT NULL,                              -- texto libre: "barbería", "uñas", ...
  dueno_nombre  text,                                       -- nombre visible del dueño; el login del dueño llega en T-021
  zona_horaria  text NOT NULL DEFAULT 'America/Mexico_City',
  vocabulario   jsonb NOT NULL DEFAULT '{}'::jsonb,         -- {persona:"barbero", lugar:"silla", ...}
  creado        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT negocio_slug_formato CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT negocio_vocabulario_objeto CHECK (jsonb_typeof(vocabulario) = 'object')
);
CREATE UNIQUE INDEX negocio_slug_idx ON negocio (slug);  -- B-Tree, búsqueda por slug

-- persona (equipo: barbero, manicurista, doctora...) -------------------------
CREATE TABLE persona (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id  uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  nombre      text NOT NULL,
  activo      boolean NOT NULL DEFAULT true,
  creado      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (negocio_id, id)  -- permite llaves foráneas compuestas que no crucen negocios
);
CREATE INDEX persona_negocio_idx ON persona (negocio_id);

-- lugar (silla, cabina, consultorio; opcional) -------------------------------
CREATE TABLE lugar (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id  uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  nombre      text NOT NULL,
  activo      boolean NOT NULL DEFAULT true,
  UNIQUE (negocio_id, id),
  UNIQUE (negocio_id, nombre)
);
CREATE INDEX lugar_negocio_idx ON lugar (negocio_id);

-- servicio ---------------------------------------------------------------------
CREATE TABLE servicio (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id       uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  nombre           text NOT NULL,
  duracion_min     integer NOT NULL CHECK (duracion_min > 0 AND duracion_min <= 24 * 60),
  precio_centavos  integer NOT NULL CHECK (precio_centavos >= 0),  -- dinero siempre en centavos
  moneda           char(3) NOT NULL DEFAULT 'MXN' CHECK (moneda ~ '^[A-Z]{3}$'),
  activo           boolean NOT NULL DEFAULT true,
  UNIQUE (negocio_id, id),
  UNIQUE (negocio_id, nombre)
);
CREATE INDEX servicio_negocio_idx ON servicio (negocio_id);

-- persona_servicio (quién hace qué) ----------------------------------------------
-- Lleva negocio_id para RLS; las FK compuestas garantizan que persona y servicio
-- sean del MISMO negocio (no se puede mezclar el barbero de A con el servicio de B).
CREATE TABLE persona_servicio (
  negocio_id   uuid NOT NULL,
  persona_id   uuid NOT NULL,
  servicio_id  uuid NOT NULL,
  PRIMARY KEY (persona_id, servicio_id),
  FOREIGN KEY (negocio_id, persona_id)  REFERENCES persona  (negocio_id, id) ON DELETE CASCADE,
  FOREIGN KEY (negocio_id, servicio_id) REFERENCES servicio (negocio_id, id) ON DELETE CASCADE
);
CREATE INDEX persona_servicio_negocio_idx ON persona_servicio (negocio_id);
CREATE INDEX persona_servicio_servicio_idx ON persona_servicio (servicio_id);

-- horario (por persona; 0 = domingo ... 6 = sábado, igual que extract(dow)) -----
CREATE TABLE horario (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id  uuid NOT NULL,
  persona_id  uuid NOT NULL,
  dia_semana  smallint NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
  abre        time NOT NULL,
  cierra      time NOT NULL,
  CHECK (cierra > abre),
  FOREIGN KEY (negocio_id, persona_id) REFERENCES persona (negocio_id, id) ON DELETE CASCADE,
  UNIQUE (persona_id, dia_semana, abre)
);
CREATE INDEX horario_negocio_idx ON horario (negocio_id);

-- cliente (cliente del negocio, no usuario del sistema) ----------------------------
CREATE TABLE cliente (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id  uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  nombre      text NOT NULL,
  telefono    text,
  email       text,
  notas       text,
  creado      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (negocio_id, id)
);
CREATE INDEX cliente_negocio_idx ON cliente (negocio_id);

-- Segundo candado: RLS activado y FORZADO -----------------------------------------
ALTER TABLE negocio          ENABLE ROW LEVEL SECURITY;
ALTER TABLE negocio          FORCE  ROW LEVEL SECURITY;
ALTER TABLE persona          ENABLE ROW LEVEL SECURITY;
ALTER TABLE persona          FORCE  ROW LEVEL SECURITY;
ALTER TABLE lugar            ENABLE ROW LEVEL SECURITY;
ALTER TABLE lugar            FORCE  ROW LEVEL SECURITY;
ALTER TABLE servicio         ENABLE ROW LEVEL SECURITY;
ALTER TABLE servicio         FORCE  ROW LEVEL SECURITY;
ALTER TABLE persona_servicio ENABLE ROW LEVEL SECURITY;
ALTER TABLE persona_servicio FORCE  ROW LEVEL SECURITY;
ALTER TABLE horario          ENABLE ROW LEVEL SECURITY;
ALTER TABLE horario          FORCE  ROW LEVEL SECURITY;
ALTER TABLE cliente          ENABLE ROW LEVEL SECURITY;
ALTER TABLE cliente          FORCE  ROW LEVEL SECURITY;

CREATE POLICY solo_su_negocio ON negocio
  USING (id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (id = nullif(current_setting('app.negocio_id', true), '')::uuid);
CREATE POLICY solo_su_negocio ON persona
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
CREATE POLICY solo_su_negocio ON lugar
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
CREATE POLICY solo_su_negocio ON servicio
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
CREATE POLICY solo_su_negocio ON persona_servicio
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
CREATE POLICY solo_su_negocio ON horario
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
CREATE POLICY solo_su_negocio ON cliente
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);

-- Lo público sin sesión: la página del negocio por slug -----------------------------
-- SECURITY DEFINER (dueño = neondb_owner, que ignora RLS), search_path fijo y
-- solo campos públicos: nada de clientes, teléfonos, notas ni dueño.
-- Devuelve NULL si el slug no existe.
CREATE FUNCTION negocio_publico(p_slug text)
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
  WHERE n.slug = p_slug;
$$;

-- Permisos mínimos para app_clientes (no es dueño de nada) ----------------------------
REVOKE ALL ON FUNCTION negocio_publico(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION negocio_publico(text) TO app_clientes;
GRANT USAGE ON SCHEMA public TO app_clientes;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON negocio, persona, lugar, servicio, persona_servicio, horario, cliente
  TO app_clientes;
