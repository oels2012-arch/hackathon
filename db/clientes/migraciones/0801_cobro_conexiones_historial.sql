-- 0801_cobro_conexiones_historial · T-033 Plan del negocio (Stripe), conexiones (Composio) e histórico de cambios.
-- Idempotente. Requiere 0001_base.
--
--   negocio_plan   el plan de cada negocio (gratis / pro / recepcionista) y sus ids de Stripe.
--                  La app SOLO LEE. Escribir el plan directo regalaría Pro con un bug en cualquier ruta:
--                  solo se escribe con plan_guardar_cliente_stripe (sesión) y plan_desde_stripe (webhook firmado).
--   stripe_evento  ids de eventos de Stripe ya procesados (idempotencia). La app no la ve ni la toca.
--   conexion       WhatsApp / Instagram vía Composio (base: specs/T-034/migracion-propuesta.sql).
--                  Nunca guarda tokens: viven en Composio. Aquí solo el connected_account_id.
--   historial      cada cambio (quién, por voz o clic, antes → después). La app anota y lee; no borra ni edita.
--                  Deshacer solo con historial_deshacer(id), amarrada al negocio de la sesión.
--
-- Todas las funciones: SECURITY DEFINER, search_path fijo, REVOKE de PUBLIC, EXECUTE solo a app_clientes.

-- ===========================================================================
-- 1. Plan del negocio
-- ===========================================================================
CREATE TABLE IF NOT EXISTS negocio_plan (
  negocio_id             uuid PRIMARY KEY REFERENCES negocio (id) ON DELETE CASCADE,
  plan                   text NOT NULL DEFAULT 'gratis',
  stripe_cliente_id      text,
  stripe_suscripcion_id  text,
  estado                 text NOT NULL DEFAULT 'activa',
  vigente_hasta          timestamptz,
  stripe_evento_creado   timestamptz,           -- `created` del último evento aplicado (para no aplicar uno viejo)
  actualizado            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT negocio_plan_plan_ck        CHECK (plan IN ('gratis', 'pro', 'recepcionista')),
  CONSTRAINT negocio_plan_estado_ck      CHECK (estado IN ('activa', 'pendiente', 'cancelada', 'vencida')),
  CONSTRAINT negocio_plan_cliente_ck     CHECK (stripe_cliente_id IS NULL OR stripe_cliente_id ~ '^cus_[A-Za-z0-9]{1,100}$'),
  CONSTRAINT negocio_plan_suscripcion_ck CHECK (stripe_suscripcion_id IS NULL OR stripe_suscripcion_id ~ '^sub_[A-Za-z0-9]{1,100}$')
);
-- Un cliente de Stripe es de UN solo negocio (el webhook busca por aquí).
CREATE UNIQUE INDEX IF NOT EXISTS negocio_plan_cliente_uk ON negocio_plan (stripe_cliente_id) WHERE stripe_cliente_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS stripe_evento (
  id          text PRIMARY KEY,
  negocio_id  uuid REFERENCES negocio (id) ON DELETE CASCADE,
  procesado   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stripe_evento_id_ck CHECK (id ~ '^evt_[A-Za-z0-9]{1,100}$')
);
CREATE INDEX IF NOT EXISTS stripe_evento_negocio_idx ON stripe_evento (negocio_id);

ALTER TABLE negocio_plan  ENABLE ROW LEVEL SECURITY;
ALTER TABLE negocio_plan  FORCE  ROW LEVEL SECURITY;
ALTER TABLE stripe_evento ENABLE ROW LEVEL SECURITY;
ALTER TABLE stripe_evento FORCE  ROW LEVEL SECURITY;   -- sin políticas: nadie más que el dueño de la base

DROP POLICY IF EXISTS solo_su_negocio ON negocio_plan;
CREATE POLICY solo_su_negocio ON negocio_plan FOR SELECT
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);

-- Guarda el cliente de Stripe del negocio de la SESIÓN, solo si aún no tiene uno. Devuelve el que quedó guardado
-- (el nuevo, o el que ya estaba: nunca lo pisa). Sin sesión: PL401.
CREATE OR REPLACE FUNCTION plan_guardar_cliente_stripe(p_cliente_id text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_sesion uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
  v_actual text;
BEGIN
  IF v_sesion IS NULL THEN
    RAISE EXCEPTION 'Sin sesión de negocio.' USING ERRCODE = 'PL401';
  END IF;
  IF p_cliente_id IS NULL OR p_cliente_id !~ '^cus_[A-Za-z0-9]{1,100}$' THEN
    RAISE EXCEPTION 'Cliente de Stripe inválido.' USING ERRCODE = 'PL422';
  END IF;
  INSERT INTO negocio_plan (negocio_id) VALUES (v_sesion) ON CONFLICT (negocio_id) DO NOTHING;
  SELECT stripe_cliente_id INTO v_actual FROM negocio_plan WHERE negocio_id = v_sesion FOR UPDATE;
  IF v_actual IS NOT NULL THEN
    RETURN v_actual;
  END IF;
  UPDATE negocio_plan SET stripe_cliente_id = p_cliente_id, actualizado = now() WHERE negocio_id = v_sesion;
  RETURN p_cliente_id;
END $$;

-- Aplica lo que dice Stripe (lo llama SOLO el webhook, después de verificar la firma; corre sin sesión).
-- Busca el negocio por stripe_cliente_id. Devuelve:
--   'aplicado'          se guardó
--   'repetido'          ese evento ya se procesó (Stripe reintenta): no hace nada
--   'viejo'             llegó después uno más nuevo: se anota como procesado y no cambia nada
--   'otra_suscripcion'  cancela una suscripción que ya no es la del negocio: se anota y no cambia nada
--   'sin_negocio'       ningún negocio tiene ese cliente: NO se anota (si luego aparece, el reintento sí aplica)
-- p_plan NULL = no cambia el plan. Estado 'cancelada' = el plan vuelve a 'gratis'.
CREATE OR REPLACE FUNCTION plan_desde_stripe(
  p_cliente_id     text,
  p_suscripcion_id text,
  p_plan           text,
  p_estado         text,
  p_vigente_hasta  timestamptz,
  p_evento_id      text,
  p_evento_creado  timestamptz DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_fila negocio_plan%ROWTYPE;
BEGIN
  IF p_cliente_id IS NULL OR p_cliente_id !~ '^cus_[A-Za-z0-9]{1,100}$'
     OR (p_suscripcion_id IS NOT NULL AND p_suscripcion_id !~ '^sub_[A-Za-z0-9]{1,100}$')
     OR p_evento_id IS NULL OR p_evento_id !~ '^evt_[A-Za-z0-9]{1,100}$'
     OR (p_plan IS NOT NULL AND p_plan NOT IN ('gratis', 'pro', 'recepcionista'))
     OR p_estado IS NULL OR p_estado NOT IN ('activa', 'pendiente', 'cancelada', 'vencida') THEN
    RAISE EXCEPTION 'Evento de Stripe con datos inválidos.' USING ERRCODE = 'PL422';
  END IF;

  SELECT * INTO v_fila FROM negocio_plan WHERE stripe_cliente_id = p_cliente_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN 'sin_negocio';
  END IF;

  INSERT INTO stripe_evento (id, negocio_id) VALUES (p_evento_id, v_fila.negocio_id) ON CONFLICT (id) DO NOTHING;
  IF NOT FOUND THEN
    RETURN 'repetido';
  END IF;

  IF p_evento_creado IS NOT NULL AND v_fila.stripe_evento_creado IS NOT NULL AND p_evento_creado < v_fila.stripe_evento_creado THEN
    RETURN 'viejo';
  END IF;
  IF p_estado = 'cancelada' AND p_suscripcion_id IS NOT NULL AND v_fila.stripe_suscripcion_id IS NOT NULL
     AND p_suscripcion_id <> v_fila.stripe_suscripcion_id THEN
    RETURN 'otra_suscripcion';
  END IF;

  UPDATE negocio_plan
     SET plan                  = CASE WHEN p_estado = 'cancelada' THEN 'gratis' ELSE coalesce(p_plan, plan) END,
         estado                = p_estado,
         stripe_suscripcion_id = coalesce(p_suscripcion_id, stripe_suscripcion_id),
         vigente_hasta         = coalesce(p_vigente_hasta, vigente_hasta),
         stripe_evento_creado  = greatest(stripe_evento_creado, p_evento_creado),
         actualizado           = now()
   WHERE negocio_id = v_fila.negocio_id;
  RETURN 'aplicado';
END $$;

-- El plan que de verdad cuenta para el negocio de la sesión (paywall): 'gratis' si no hay fila, si no está
-- activa o si ya venció. Sin sesión: 'gratis'.
CREATE OR REPLACE FUNCTION plan_efectivo()
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT coalesce((
    SELECT p.plan FROM public.negocio_plan p
     WHERE p.negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid
       AND p.estado = 'activa'
       AND (p.vigente_hasta IS NULL OR p.vigente_hasta > now())
  ), 'gratis');
$$;

REVOKE ALL ON negocio_plan, stripe_evento FROM app_clientes;
GRANT SELECT ON negocio_plan TO app_clientes;
REVOKE ALL ON FUNCTION plan_guardar_cliente_stripe(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION plan_desde_stripe(text, text, text, text, timestamptz, text, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION plan_efectivo() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION plan_guardar_cliente_stripe(text) TO app_clientes;
GRANT EXECUTE ON FUNCTION plan_desde_stripe(text, text, text, text, timestamptz, text, timestamptz) TO app_clientes;
GRANT EXECUTE ON FUNCTION plan_efectivo() TO app_clientes;

-- ===========================================================================
-- 2. Conexiones (T-034). Lo que usa src/conexiones/: leer (SELECT) y guardar (upsert por negocio + app).
--    Sin DELETE: el código no borra. Sin UPDATE de negocio_id ni app.
-- ===========================================================================
CREATE TABLE IF NOT EXISTS conexion (
  negocio_id   uuid        NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  app          text        NOT NULL,
  estado       text        NOT NULL,
  cuenta_id    text,                                  -- connected_account_id de Composio (ca_...); nunca un token
  desde        timestamptz NOT NULL DEFAULT now(),
  actualizado  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (negocio_id, app),                      -- el PK empieza con negocio_id: sirve de índice por negocio
  CONSTRAINT conexion_app_ck    CHECK (app IN ('whatsapp', 'instagram')),
  CONSTRAINT conexion_estado_ck CHECK (estado IN ('conectando', 'conectado', 'error')),
  CONSTRAINT conexion_cuenta_ck CHECK (cuenta_id IS NULL OR cuenta_id ~ '^[A-Za-z0-9_-]{1,100}$')
);

ALTER TABLE conexion ENABLE ROW LEVEL SECURITY;
ALTER TABLE conexion FORCE  ROW LEVEL SECURITY;
-- Sin app.negocio_id: nullif(...) = NULL → negocio_id = NULL es NULL → no ve ni escribe nada (falla cerrado).
DROP POLICY IF EXISTS conexion_del_negocio ON conexion;
DROP POLICY IF EXISTS solo_su_negocio ON conexion;
CREATE POLICY solo_su_negocio ON conexion
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);

REVOKE ALL ON conexion FROM app_clientes;
GRANT SELECT, INSERT ON conexion TO app_clientes;
GRANT UPDATE (estado, cuenta_id, desde, actualizado) ON conexion TO app_clientes;

-- ===========================================================================
-- 3. Histórico de cambios
-- ===========================================================================
CREATE TABLE IF NOT EXISTS historial (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id       uuid NOT NULL DEFAULT nullif(current_setting('app.negocio_id', true), '')::uuid
                     REFERENCES negocio (id) ON DELETE CASCADE,
  quien            text NOT NULL,
  canal            text NOT NULL,
  entidad          text NOT NULL,
  entidad_id       text,
  accion           text NOT NULL,
  antes            jsonb,
  despues          jsonb,
  creado           timestamptz NOT NULL DEFAULT now(),   -- lo pone la base (la app no tiene INSERT en esta columna)
  deshecho_en      timestamptz,
  deshecho_por_id  uuid REFERENCES historial (id),       -- la fila "deshacer" que lo revirtió
  CONSTRAINT historial_quien_ck      CHECK (char_length(btrim(quien)) BETWEEN 1 AND 60),
  CONSTRAINT historial_canal_ck      CHECK (canal IN ('voz', 'clic', 'sistema')),
  CONSTRAINT historial_entidad_ck    CHECK (entidad ~ '^[a-z][a-z_]{0,39}$'),
  CONSTRAINT historial_entidad_id_ck CHECK (entidad_id IS NULL OR char_length(entidad_id) BETWEEN 1 AND 100),
  CONSTRAINT historial_accion_ck     CHECK (accion ~ '^[a-z][a-z_]{0,39}$'),
  -- No llenar la base: antes y después, 8 KB cada uno como máximo.
  CONSTRAINT historial_antes_ck      CHECK (antes IS NULL OR octet_length(antes::text) <= 8192),
  CONSTRAINT historial_despues_ck    CHECK (despues IS NULL OR octet_length(despues::text) <= 8192),
  CONSTRAINT historial_deshecho_ck   CHECK ((deshecho_en IS NULL) = (deshecho_por_id IS NULL))
);
CREATE INDEX IF NOT EXISTS historial_negocio_idx ON historial (negocio_id, creado DESC);

ALTER TABLE historial ENABLE ROW LEVEL SECURITY;
ALTER TABLE historial FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS solo_su_negocio ON historial;
CREATE POLICY solo_su_negocio ON historial FOR SELECT
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
DROP POLICY IF EXISTS historial_anotar ON historial;
CREATE POLICY historial_anotar ON historial FOR INSERT
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);

-- Deshace un cambio del negocio de la SESIÓN: lo marca, anota la fila "deshacer" (antes y después al revés) y
-- devuelve el `antes` para que la API restaure la entidad. Ajeno o sin sesión: HI404. Ya deshecho: HI409.
CREATE OR REPLACE FUNCTION historial_deshacer(p_id uuid, p_quien text DEFAULT 'dueño', p_canal text DEFAULT 'clic')
RETURNS TABLE (entidad text, entidad_id text, accion text, antes jsonb, deshecho_por_id uuid)
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_sesion uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
  v_h      historial%ROWTYPE;
  v_nuevo  uuid;
BEGIN
  SELECT h.* INTO v_h FROM historial h WHERE h.id = p_id AND h.negocio_id = v_sesion FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ese cambio no existe.' USING ERRCODE = 'HI404';
  END IF;
  IF v_h.deshecho_en IS NOT NULL THEN
    RAISE EXCEPTION 'Ese cambio ya se deshizo.' USING ERRCODE = 'HI409';
  END IF;
  INSERT INTO historial (negocio_id, quien, canal, entidad, entidad_id, accion, antes, despues)
  VALUES (v_h.negocio_id, p_quien, p_canal, v_h.entidad, v_h.entidad_id, 'deshacer', v_h.despues, v_h.antes)
  RETURNING id INTO v_nuevo;
  UPDATE historial h SET deshecho_en = now(), deshecho_por_id = v_nuevo WHERE h.id = v_h.id;
  RETURN QUERY SELECT v_h.entidad, v_h.entidad_id, v_h.accion, v_h.antes, v_nuevo;
END $$;

REVOKE ALL ON historial FROM app_clientes;
GRANT SELECT ON historial TO app_clientes;
GRANT INSERT (negocio_id, quien, canal, entidad, entidad_id, accion, antes, despues) ON historial TO app_clientes;
REVOKE ALL ON FUNCTION historial_deshacer(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION historial_deshacer(uuid, text, text) TO app_clientes;
