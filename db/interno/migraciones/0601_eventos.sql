-- T-060 · base INTERNA (Deskathon Interno). Sin RLS por negocio: aquí no hay dueños de negocio, solo equipo interno.
-- Sin columnas personales de clientes finales (R14): ni nombre, teléfono, correo ni notas. El nombre de
-- negocio_registrado es el de la EMPRESA cliente (R15). Idempotente: se puede aplicar dos veces.

CREATE TABLE IF NOT EXISTS negocio_registrado (
  negocio_id      uuid PRIMARY KEY,                 -- el mismo uuid que en la base de clientes
  slug            text NOT NULL UNIQUE,
  nombre          text NOT NULL,
  giro            text NOT NULL,
  plan            text NOT NULL DEFAULT 'gratis',
  registrado_en   timestamptz NOT NULL,
  dia_alta        date NOT NULL,                    -- día del alta en la zona del negocio (viene en el aviso)
  pendiente_datos boolean NOT NULL DEFAULT false    -- llegó un aviso de cita antes que el de alta (R12)
);

CREATE TABLE IF NOT EXISTS evento (
  evento_id       uuid PRIMARY KEY,                 -- la idempotencia (R8)
  tipo            text NOT NULL CHECK (tipo IN ('negocio_registrado', 'cita_creada', 'cita_cancelada', 'hueco_llenado')),
  negocio_id      uuid NOT NULL REFERENCES negocio_registrado (negocio_id) DEFERRABLE INITIALLY DEFERRED,
  ocurrio_en      timestamptz NOT NULL,
  dia             date NOT NULL,                    -- día en la zona del negocio; sirve para reconstruir metrica_dia
  recibido_en     timestamptz NOT NULL,
  cita_id         uuid,
  hueco_id        uuid,
  servicio_id     uuid,
  monto_centavos  integer CHECK (monto_centavos >= 0),
  moneda          text,
  rastreo         text
);
CREATE INDEX IF NOT EXISTS evento_negocio_ocurrio ON evento (negocio_id, ocurrio_en);
CREATE INDEX IF NOT EXISTS evento_tipo_ocurrio ON evento (tipo, ocurrio_en);

-- Tabla de resumen: las métricas leen de aquí, no recorren evento. Se actualiza en la misma transacción que el evento nuevo.
CREATE TABLE IF NOT EXISTS metrica_dia (
  dia                         date NOT NULL,
  negocio_id                  uuid NOT NULL REFERENCES negocio_registrado (negocio_id) DEFERRABLE INITIALLY DEFERRED,
  citas_creadas               integer NOT NULL DEFAULT 0,
  citas_canceladas            integer NOT NULL DEFAULT 0,
  huecos_llenados             integer NOT NULL DEFAULT 0,
  dinero_recuperado_centavos  bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, negocio_id)
);
