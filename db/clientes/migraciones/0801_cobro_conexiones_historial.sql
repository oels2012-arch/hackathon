-- 0801_cobro_conexiones_historial · T-033 Plan del negocio (Stripe, modelo de T-032), conexiones (Composio) e histórico.
-- Idempotente. Requiere 0001_base y el rol app_stripe (db/roles.mjs --solo app_stripe) en la rama.
-- Base: specs/T-032/migracion-propuesta.sql (mismos nombres y firmas que usa src/plan/almacen.ts), ENDURECIDA:
--
--   plan_negocio      plan (gratis / pro / pro_recepcionista), ids de Stripe y créditos de IA del mes.
--                     app_clientes SOLO LEE la fila de su negocio. Nunca escribe el plan directo.
--   stripe_procesado  claves ya usadas (evento:, sesion:, paquete:, baja:). Nadie más que el dueño la ve.
--   stripe_*          activar / bajar / reiniciar mes: SOLO el rol app_stripe (la cadena DATABASE_URL_STRIPE que
--                     usa el webhook y la confirmación del pago). app_clientes NO puede llamarlas: una ruta con bug
--                     no regala Pro.
--   plan_gastar_creditos / plan_agregar_paquete: app_clientes, pero amarradas al negocio de la SESIÓN
--                     (app.negocio_id): si el uuid que mandan no es el de la sesión, fallan cerradas (PL403).
--   conexion          WhatsApp / Instagram vía Composio (specs/T-034/migracion-propuesta.sql). Sin tokens.
--   historial         cada cambio (quién, voz o clic, antes → después). Se anota y lee; no se borra ni se edita.
--
-- Errores: PL422 = datos inválidos (permanente: el webhook contesta 200 y lo registra), PL404 = el negocio no existe
-- (el webhook contesta error y Stripe reintenta), PL403 = no es el negocio de la sesión o no tiene plan de paga.
-- Todas las funciones: SECURITY DEFINER, search_path fijo, REVOKE de PUBLIC, EXECUTE solo al rol que la usa.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_stripe') THEN
    RAISE EXCEPTION 'Falta el rol app_stripe en esta rama: corre `node roles.mjs --solo app_stripe` antes de migrar.';
  END IF;
END $$;

-- ===========================================================================
-- 1. Plan del negocio (modelo T-032)
-- ===========================================================================
CREATE TABLE IF NOT EXISTS plan_negocio (
  negocio_id          uuid PRIMARY KEY REFERENCES negocio (id) ON DELETE CASCADE,
  plan                text NOT NULL DEFAULT 'gratis',
  stripe_cliente      text,
  stripe_suscripcion  text UNIQUE,
  desde               timestamptz NOT NULL DEFAULT now(),
  -- Créditos de IA del mes con TOPE: incluidos (180, en código) + extra. Al llegar al tope se pausa lo de IA.
  creditos_usados     int NOT NULL DEFAULT 0,
  creditos_extra      int NOT NULL DEFAULT 0,
  mensajes_usados     int NOT NULL DEFAULT 0,
  CONSTRAINT plan_negocio_plan_ck        CHECK (plan IN ('gratis', 'pro', 'pro_recepcionista')),
  CONSTRAINT plan_negocio_cliente_ck     CHECK (stripe_cliente IS NULL OR stripe_cliente ~ '^cus_[A-Za-z0-9_]{1,200}$'),
  CONSTRAINT plan_negocio_suscripcion_ck CHECK (stripe_suscripcion IS NULL OR stripe_suscripcion ~ '^sub_[A-Za-z0-9_]{1,200}$'),
  CONSTRAINT plan_negocio_creditos_ck    CHECK (creditos_usados >= 0 AND creditos_extra >= 0 AND mensajes_usados >= 0)
);

CREATE TABLE IF NOT EXISTS stripe_procesado (
  clave       text PRIMARY KEY,             -- 'evento:<evt_…>', 'sesion:<cs_…>', 'paquete:<clave>', 'baja:<sub_…>'
  negocio_id  uuid REFERENCES negocio (id) ON DELETE CASCADE,
  creado      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stripe_procesado_clave_ck CHECK (clave ~ '^(evento|sesion|paquete|baja):.{1,250}$')
);
CREATE INDEX IF NOT EXISTS stripe_procesado_negocio_idx ON stripe_procesado (negocio_id);

ALTER TABLE plan_negocio     ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_negocio     FORCE  ROW LEVEL SECURITY;
ALTER TABLE stripe_procesado ENABLE ROW LEVEL SECURITY;
ALTER TABLE stripe_procesado FORCE  ROW LEVEL SECURITY;   -- sin políticas: nadie más que el dueño de la base

DROP POLICY IF EXISTS solo_su_negocio ON plan_negocio;
CREATE POLICY solo_su_negocio ON plan_negocio FOR SELECT
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);

-- Activar (webhook checkout.session.completed o confirmación en pantalla, ambos con la sesión de pago leída de Stripe).
-- Devuelve 'activado', 'repetido' (esa sesión de pago ya activó) o 'cancelada' (la suscripción ya se dio de baja:
-- un aviso que llega tarde no revive un plan cancelado).
CREATE OR REPLACE FUNCTION stripe_activar_plan(p_evento text, p_sesion text, p_negocio uuid, p_plan text, p_cliente text, p_suscripcion text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE n int;
BEGIN
  IF p_negocio IS NULL OR p_plan IS NULL OR p_plan NOT IN ('pro', 'pro_recepcionista')
     OR p_sesion IS NULL OR p_sesion !~ '^cs_[A-Za-z0-9_]{1,200}$'
     OR (p_evento IS NOT NULL AND p_evento !~ '^evt_[A-Za-z0-9_]{1,200}$')
     OR (p_cliente IS NOT NULL AND p_cliente !~ '^cus_[A-Za-z0-9_]{1,200}$')
     OR (p_suscripcion IS NOT NULL AND p_suscripcion !~ '^sub_[A-Za-z0-9_]{1,200}$') THEN
    RAISE EXCEPTION 'Aviso de Stripe con datos inválidos.' USING ERRCODE = 'PL422';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.negocio WHERE id = p_negocio) THEN
    RAISE EXCEPTION 'El negocio del pago no existe.' USING ERRCODE = 'PL404';
  END IF;

  INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('sesion:' || p_sesion, p_negocio) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF p_evento IS NOT NULL THEN
    INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('evento:' || p_evento, p_negocio) ON CONFLICT DO NOTHING;
  END IF;
  IF n = 0 THEN RETURN 'repetido'; END IF;
  IF p_suscripcion IS NOT NULL AND EXISTS (SELECT 1 FROM public.stripe_procesado WHERE clave = 'baja:' || p_suscripcion) THEN
    RETURN 'cancelada';
  END IF;

  INSERT INTO public.plan_negocio (negocio_id, plan, stripe_cliente, stripe_suscripcion, desde)
  VALUES (p_negocio, p_plan, p_cliente, p_suscripcion, now())
  ON CONFLICT (negocio_id) DO UPDATE SET plan = excluded.plan, stripe_cliente = excluded.stripe_cliente,
    stripe_suscripcion = excluded.stripe_suscripcion, desde = excluded.desde;
  RETURN 'activado';
END $$;

-- Bajar a gratis cuando Stripe borra la suscripción. Solo si es la VIGENTE del negocio (una vieja no cambia nada).
-- Deja anotada la baja para que un 'activar' que llegue tarde no la reviva. 'bajado' | 'repetido' | 'sin_cambio'.
CREATE OR REPLACE FUNCTION stripe_bajar_plan(p_evento text, p_suscripcion text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE n int;
BEGIN
  IF p_evento IS NULL OR p_evento !~ '^evt_[A-Za-z0-9_]{1,200}$' OR p_suscripcion IS NULL OR p_suscripcion !~ '^sub_[A-Za-z0-9_]{1,200}$' THEN
    RAISE EXCEPTION 'Aviso de Stripe con datos inválidos.' USING ERRCODE = 'PL422';
  END IF;
  INSERT INTO public.stripe_procesado (clave) VALUES ('evento:' || p_evento) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RETURN 'repetido'; END IF;
  INSERT INTO public.stripe_procesado (clave) VALUES ('baja:' || p_suscripcion) ON CONFLICT DO NOTHING;
  UPDATE public.plan_negocio SET plan = 'gratis', desde = now() WHERE stripe_suscripcion = p_suscripcion AND plan <> 'gratis';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 0 THEN 'sin_cambio' ELSE 'bajado' END;
END $$;

-- Mes nuevo (invoice.paid con billing_reason = subscription_cycle) de la suscripción VIGENTE: todo vuelve a cero.
CREATE OR REPLACE FUNCTION stripe_reiniciar_mes(p_evento text, p_suscripcion text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE n int;
BEGIN
  IF p_evento IS NULL OR p_evento !~ '^evt_[A-Za-z0-9_]{1,200}$' OR p_suscripcion IS NULL OR p_suscripcion !~ '^sub_[A-Za-z0-9_]{1,200}$' THEN
    RAISE EXCEPTION 'Aviso de Stripe con datos inválidos.' USING ERRCODE = 'PL422';
  END IF;
  INSERT INTO public.stripe_procesado (clave) VALUES ('evento:' || p_evento) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RETURN 'repetido'; END IF;
  UPDATE public.plan_negocio SET creditos_usados = 0, creditos_extra = 0, mensajes_usados = 0
   WHERE stripe_suscripcion = p_suscripcion AND plan <> 'gratis';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 0 THEN 'sin_cambio' ELSE 'reiniciado' END;
END $$;

-- Gastar créditos de IA del negocio de la SESIÓN respetando el tope (180 incluidos + extra). false = pausa.
CREATE OR REPLACE FUNCTION plan_gastar_creditos(p_negocio uuid, p_n int)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_sesion uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
  n int;
BEGIN
  IF v_sesion IS NULL OR p_negocio IS DISTINCT FROM v_sesion THEN
    RAISE EXCEPTION 'Ese no es el negocio de la sesión.' USING ERRCODE = 'PL403';
  END IF;
  IF p_n IS NULL OR p_n <= 0 THEN RETURN false; END IF;
  IF p_n > 1000 THEN RAISE EXCEPTION 'Demasiados créditos de una vez.' USING ERRCODE = 'PL422'; END IF;
  UPDATE public.plan_negocio SET creditos_usados = creditos_usados + p_n
   WHERE negocio_id = v_sesion AND plan <> 'gratis' AND creditos_usados + p_n <= 180 + creditos_extra;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n = 1;
END $$;

-- Paquete extra para el negocio de la SESIÓN (la API lo llama DESPUÉS de sumar el cargo a la siguiente factura).
-- Idempotente por clave. Sin plan de paga: PL403 (y no gasta la clave).
CREATE OR REPLACE FUNCTION plan_agregar_paquete(p_negocio uuid, p_clave text, p_creditos int)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_sesion uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
  n int;
BEGIN
  IF v_sesion IS NULL OR p_negocio IS DISTINCT FROM v_sesion THEN
    RAISE EXCEPTION 'Ese no es el negocio de la sesión.' USING ERRCODE = 'PL403';
  END IF;
  IF p_clave IS NULL OR char_length(p_clave) NOT BETWEEN 1 AND 200 OR p_creditos IS NULL OR p_creditos NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Paquete inválido.' USING ERRCODE = 'PL422';
  END IF;
  PERFORM 1 FROM public.plan_negocio WHERE negocio_id = v_sesion AND plan <> 'gratis' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Los créditos extra son para planes de paga.' USING ERRCODE = 'PL403';
  END IF;
  INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('paquete:' || p_clave, v_sesion) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RETURN 'repetido'; END IF;
  UPDATE public.plan_negocio SET creditos_extra = creditos_extra + p_creditos WHERE negocio_id = v_sesion;
  RETURN 'agregado';
END $$;

REVOKE ALL ON plan_negocio, stripe_procesado FROM app_clientes, app_stripe;
GRANT SELECT ON plan_negocio TO app_clientes;

REVOKE ALL ON FUNCTION stripe_activar_plan(text, text, uuid, text, text, text) FROM PUBLIC, app_clientes;
REVOKE ALL ON FUNCTION stripe_bajar_plan(text, text)                           FROM PUBLIC, app_clientes;
REVOKE ALL ON FUNCTION stripe_reiniciar_mes(text, text)                        FROM PUBLIC, app_clientes;
GRANT EXECUTE ON FUNCTION stripe_activar_plan(text, text, uuid, text, text, text) TO app_stripe;
GRANT EXECUTE ON FUNCTION stripe_bajar_plan(text, text)                           TO app_stripe;
GRANT EXECUTE ON FUNCTION stripe_reiniciar_mes(text, text)                        TO app_stripe;

REVOKE ALL ON FUNCTION plan_gastar_creditos(uuid, int)       FROM PUBLIC, app_stripe;
REVOKE ALL ON FUNCTION plan_agregar_paquete(uuid, text, int) FROM PUBLIC, app_stripe;
GRANT EXECUTE ON FUNCTION plan_gastar_creditos(uuid, int)       TO app_clientes;
GRANT EXECUTE ON FUNCTION plan_agregar_paquete(uuid, text, int) TO app_clientes;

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
