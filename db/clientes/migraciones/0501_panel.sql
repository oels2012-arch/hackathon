-- 0501_panel · T-030 Panel del dueño: notas del cliente (con fecha), bitácora de marcas de cita e índices
-- de las vistas. Idempotente. Requiere 0001_base (main) y 0201_reservas. Portada a main: ver MAPEO.md.
-- Nota: 0001 de main ya trae cliente.notas (texto único); nota_cliente es el historial con fecha.
-- NO cambia columnas de cita, cliente ni lista_espera (son de otros productos): solo agrega tablas propias e índices para las consultas del panel.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS nota_cliente (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  cliente_id uuid NOT NULL,
  texto      text NOT NULL,
  creado     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT nota_cliente_cliente_fk FOREIGN KEY (negocio_id, cliente_id) REFERENCES cliente (negocio_id, id) ON DELETE CASCADE,
  CONSTRAINT nota_cliente_texto_ck CHECK (length(btrim(texto)) BETWEEN 1 AND 1000)
);

-- Bitácora: cada vez que el dueño marca una cita (quién: el dueño de la sesión; cuándo; de qué a qué).
-- cita no tiene UNIQUE (negocio_id, id) y no es de este producto: FK simple a cita(id) + RLS por negocio_id.
CREATE TABLE IF NOT EXISTS cita_marca (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  cita_id    uuid NOT NULL REFERENCES cita (id) ON DELETE CASCADE,
  de_estado  text NOT NULL,
  a_estado   text NOT NULL,
  por        text NOT NULL DEFAULT 'dueno',
  creado     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cita_marca_de_ck CHECK (de_estado IN ('confirmada', 'atendida', 'no_vino')),
  CONSTRAINT cita_marca_a_ck  CHECK (a_estado IN ('atendida', 'no_vino')),
  CONSTRAINT cita_marca_cambio_ck CHECK (de_estado <> a_estado)
);

-- ---------------------------------------------------------------------------
-- Índices (uno por consulta de vista)
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS nota_cliente_negocio_idx      ON nota_cliente (negocio_id);
CREATE INDEX IF NOT EXISTS cita_marca_negocio_idx        ON cita_marca (negocio_id);
CREATE INDEX IF NOT EXISTS panel_cita_estado_inicio_idx  ON cita (negocio_id, estado, inicio);          -- ventas, inicio
CREATE INDEX IF NOT EXISTS panel_cita_persona_inicio_idx ON cita (negocio_id, persona_id, inicio);      -- agenda/ventas por persona
CREATE INDEX IF NOT EXISTS panel_cita_cliente_inicio_idx ON cita (negocio_id, cliente_id, inicio DESC); -- ficha
CREATE INDEX IF NOT EXISTS panel_cliente_nombre_idx      ON cliente (negocio_id, lower(nombre), id);    -- lista de clientes
CREATE INDEX IF NOT EXISTS panel_nota_cliente_idx        ON nota_cliente (negocio_id, cliente_id, creado DESC);
CREATE INDEX IF NOT EXISTS panel_cita_marca_cita_idx     ON cita_marca (negocio_id, cita_id);

-- ---------------------------------------------------------------------------
-- RLS (igual que 0001, política solo_su_negocio: activado y forzado; sin negocio fijado no ve ni escribe nada)
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['nota_cliente', 'cita_marca'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS solo_su_negocio ON %I', t);
    EXECUTE format(
      'CREATE POLICY solo_su_negocio ON %I
         USING (negocio_id = nullif(current_setting(''app.negocio_id'', true), '''')::uuid)
         WITH CHECK (negocio_id = nullif(current_setting(''app.negocio_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;

-- Borrar nota es P1: por ahora solo leer y agregar.
GRANT SELECT, INSERT ON nota_cliente, cita_marca TO app_clientes;
