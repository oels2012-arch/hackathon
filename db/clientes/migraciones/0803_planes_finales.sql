-- 0803_planes_finales · T-037 Planes finales de Eddy (PRODUCT.md "Cómo gana dinero") + tope de voz gratis (Whisper).
-- Idempotente. Requiere 0801 y el rol app_stripe. Mismo estilo endurecido que 0801:
--
--   plan_negocio.plan    gratis / pro / negocio. "pro_recepcionista" (y "recepcionista") se migran a "negocio":
--                        Recepcionista ya no es un extra, es parte de Negocio.
--   plan_negocio.estado  'activa' (ya paga) | 'prueba' (14 días de Pro con tarjeta, aún sin cobro).
--   prueba_hasta         fin de la prueba (trial_end de Stripe). prueba_usada_en: UNA prueba por negocio, para siempre.
--   stripe_activar_prueba  SOLO app_stripe. La API la llama después de leer la suscripción DESDE Stripe y comprobar
--                        que está en `trialing` con el precio de Pro. Aquí: una por negocio, nunca sobre un plan de paga.
--   stripe_reiniciar_mes factura del ciclo pagada → créditos a cero y, si venía de la prueba, estado 'activa'.
--   stripe_bajar_plan    cancelar (también dentro de la prueba) → Gratis.
--   plan_gastar_creditos tope por plan: Pro 180, Negocio 350 (+ extra). En la prueba: min(400, 180) y sin extra.
--                        400 = $40 MXN de tope de la prueba / $0.10 por crédito; nunca más que lo que trae el plan.
--   plan_agregar_paquete no en la prueba (PL403): el tope de $40 no se brinca comprando paquetes.
--   voz_consumo / voz_consumo_global + voz_reservar: segundos de Whisper por negocio y por día (America/Mexico_City)
--                        y total global del día. Gratis: 180 s (3 min) por negocio. De paga: sin tope por negocio.
--                        Global: 12,840 s (~214 min ≈ cuota gratis diaria de Workers AI). Atómico (candado de fila).
--
-- Errores: PL422 datos inválidos, PL404 negocio inexistente, PL403 no es el negocio de la sesión / no se permite.
-- Todas las funciones: SECURITY DEFINER, search_path fijo, REVOKE de PUBLIC, EXECUTE solo al rol que la usa.
-- Los topes de créditos viven también en apps/api-clientes/src/plan/precios.ts: si cambian, cambian en los dos.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_stripe') THEN
    RAISE EXCEPTION 'Falta el rol app_stripe en esta rama: corre `node roles.mjs --solo app_stripe` antes de migrar.';
  END IF;
END $$;

-- ===========================================================================
-- 1. Planes finales y prueba
-- ===========================================================================
ALTER TABLE plan_negocio ADD COLUMN IF NOT EXISTS estado          text NOT NULL DEFAULT 'activa';
ALTER TABLE plan_negocio ADD COLUMN IF NOT EXISTS prueba_hasta    timestamptz;
ALTER TABLE plan_negocio ADD COLUMN IF NOT EXISTS prueba_usada_en timestamptz;

ALTER TABLE plan_negocio DROP CONSTRAINT IF EXISTS plan_negocio_plan_ck;
UPDATE plan_negocio SET plan = 'negocio' WHERE plan IN ('pro_recepcionista', 'recepcionista');
ALTER TABLE plan_negocio ADD CONSTRAINT plan_negocio_plan_ck CHECK (plan IN ('gratis', 'pro', 'negocio'));

ALTER TABLE plan_negocio DROP CONSTRAINT IF EXISTS plan_negocio_estado_ck;
ALTER TABLE plan_negocio ADD CONSTRAINT plan_negocio_estado_ck CHECK (
  estado IN ('activa', 'prueba')
  AND (estado <> 'prueba' OR (plan = 'pro' AND prueba_hasta IS NOT NULL AND prueba_usada_en IS NOT NULL))
);

-- Activar un plan PAGADO (el plan sale del cobro en la API). Misma firma que 0801; ahora gratis/pro/negocio y 'activa'.
CREATE OR REPLACE FUNCTION stripe_activar_plan(p_evento text, p_sesion text, p_negocio uuid, p_plan text, p_cliente text, p_suscripcion text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE n int;
BEGIN
  IF p_negocio IS NULL OR p_plan IS NULL OR p_plan NOT IN ('pro', 'negocio')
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

  INSERT INTO public.plan_negocio (negocio_id, plan, estado, stripe_cliente, stripe_suscripcion, desde)
  VALUES (p_negocio, p_plan, 'activa', p_cliente, p_suscripcion, now())
  ON CONFLICT (negocio_id) DO UPDATE SET plan = excluded.plan, estado = 'activa', prueba_hasta = NULL,
    stripe_cliente = excluded.stripe_cliente, stripe_suscripcion = excluded.stripe_suscripcion, desde = excluded.desde;
  RETURN 'activado';
END $$;

-- Activar la PRUEBA de Pro. 'activado' | 'repetido' (esa sesión ya se procesó) | 'cancelada' (esa suscripción ya se
-- dio de baja) | 'prueba_usada' (ese negocio ya tuvo su prueba) | 'ya_paga' (ya tiene un plan de paga).
-- Candado de fila del negocio primero: dos avisos a la vez del mismo negocio se forman y solo uno activa.
CREATE OR REPLACE FUNCTION stripe_activar_prueba(p_evento text, p_sesion text, p_negocio uuid, p_cliente text, p_suscripcion text, p_hasta timestamptz)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE v public.plan_negocio%ROWTYPE;
BEGIN
  IF p_negocio IS NULL
     OR p_sesion IS NULL OR p_sesion !~ '^cs_[A-Za-z0-9_]{1,200}$'
     OR (p_evento IS NOT NULL AND p_evento !~ '^evt_[A-Za-z0-9_]{1,200}$')
     OR p_cliente IS NULL OR p_cliente !~ '^cus_[A-Za-z0-9_]{1,200}$'
     OR p_suscripcion IS NULL OR p_suscripcion !~ '^sub_[A-Za-z0-9_]{1,200}$'
     OR p_hasta IS NULL OR p_hasta <= now() OR p_hasta > now() + interval '14 days 1 hour' THEN
    RAISE EXCEPTION 'Aviso de Stripe con datos inválidos.' USING ERRCODE = 'PL422';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.negocio WHERE id = p_negocio) THEN
    RAISE EXCEPTION 'El negocio del pago no existe.' USING ERRCODE = 'PL404';
  END IF;

  INSERT INTO public.plan_negocio (negocio_id) VALUES (p_negocio) ON CONFLICT DO NOTHING;   -- nace en gratis
  SELECT * INTO v FROM public.plan_negocio WHERE negocio_id = p_negocio FOR UPDATE;

  IF EXISTS (SELECT 1 FROM public.stripe_procesado WHERE clave = 'sesion:' || p_sesion) THEN
    IF p_evento IS NOT NULL THEN
      INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('evento:' || p_evento, p_negocio) ON CONFLICT DO NOTHING;
    END IF;
    RETURN 'repetido';
  END IF;
  IF EXISTS (SELECT 1 FROM public.stripe_procesado WHERE clave = 'baja:' || p_suscripcion) THEN RETURN 'cancelada'; END IF;
  IF v.prueba_usada_en IS NOT NULL THEN RETURN 'prueba_usada'; END IF;
  IF v.plan <> 'gratis' THEN RETURN 'ya_paga'; END IF;

  INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('sesion:' || p_sesion, p_negocio) ON CONFLICT DO NOTHING;
  IF p_evento IS NOT NULL THEN
    INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('evento:' || p_evento, p_negocio) ON CONFLICT DO NOTHING;
  END IF;
  UPDATE public.plan_negocio
     SET plan = 'pro', estado = 'prueba', prueba_hasta = p_hasta, prueba_usada_en = now(), desde = now(),
         stripe_cliente = p_cliente, stripe_suscripcion = p_suscripcion,
         creditos_usados = 0, creditos_extra = 0, mensajes_usados = 0
   WHERE negocio_id = p_negocio;
  RETURN 'activado';
END $$;

-- Bajar a gratis (también si cancela dentro de la prueba). Misma firma que 0801.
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
  UPDATE public.plan_negocio SET plan = 'gratis', estado = 'activa', prueba_hasta = NULL, desde = now()
   WHERE stripe_suscripcion = p_suscripcion AND plan <> 'gratis';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 0 THEN 'sin_cambio' ELSE 'bajado' END;
END $$;

-- Mes nuevo pagado (invoice.paid, subscription_cycle, monto > 0) de la suscripción VIGENTE: créditos y mensajes a cero
-- y, si venía de la prueba, queda 'activa' (pagó su primer mes). Misma firma que 0801.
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
  UPDATE public.plan_negocio SET creditos_usados = 0, creditos_extra = 0, mensajes_usados = 0, estado = 'activa', prueba_hasta = NULL
   WHERE stripe_suscripcion = p_suscripcion AND plan <> 'gratis';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 0 THEN 'sin_cambio' ELSE 'reiniciado' END;
END $$;

-- Gastar créditos del negocio de la SESIÓN con el tope de su plan. Misma firma que 0801.
--   Pro 180 + extra · Negocio 350 + extra · Prueba: LEAST(400, 180) sin extra
--   (400 = tope de $40 MXN de la prueba / $0.10 por crédito; la prueba nunca da más que el plan que se prueba).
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
   WHERE negocio_id = v_sesion AND plan <> 'gratis'
     AND creditos_usados + p_n <= CASE
           WHEN estado = 'prueba' THEN LEAST(400, CASE plan WHEN 'negocio' THEN 350 ELSE 180 END)
           ELSE CASE plan WHEN 'negocio' THEN 350 ELSE 180 END + creditos_extra
         END;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n = 1;
END $$;

-- Paquete extra para el negocio de la SESIÓN. Misma firma que 0801; ahora tampoco en la prueba (PL403).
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
  PERFORM 1 FROM public.plan_negocio WHERE negocio_id = v_sesion AND plan <> 'gratis' AND estado = 'activa' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Los créditos extra son para planes de paga (no en la prueba).' USING ERRCODE = 'PL403';
  END IF;
  INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('paquete:' || p_clave, v_sesion) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RETURN 'repetido'; END IF;
  UPDATE public.plan_negocio SET creditos_extra = creditos_extra + p_creditos WHERE negocio_id = v_sesion;
  RETURN 'agregado';
END $$;

REVOKE ALL ON FUNCTION stripe_activar_prueba(text, text, uuid, text, text, timestamptz) FROM PUBLIC, app_clientes;
GRANT EXECUTE ON FUNCTION stripe_activar_prueba(text, text, uuid, text, text, timestamptz) TO app_stripe;
-- (Las demás conservan los permisos de 0801: CREATE OR REPLACE no los cambia. Se repiten por si acaso.)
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
-- 2. Voz gratis (Whisper en el Worker del panel): segundos por negocio y por día, y total global del día.
--    Nadie de la app escribe estas tablas: solo voz_reservar (SECURITY DEFINER, amarrada a la sesión).
-- ===========================================================================
CREATE TABLE IF NOT EXISTS voz_consumo (
  negocio_id  uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  dia         date NOT NULL,                                  -- día en America/Mexico_City
  segundos    int  NOT NULL DEFAULT 0,
  PRIMARY KEY (negocio_id, dia),                              -- empieza con negocio_id: sirve de índice por negocio
  CONSTRAINT voz_consumo_segundos_ck CHECK (segundos >= 0)
);
CREATE TABLE IF NOT EXISTS voz_consumo_global (
  dia       date PRIMARY KEY,
  segundos  int  NOT NULL DEFAULT 0,
  CONSTRAINT voz_consumo_global_segundos_ck CHECK (segundos >= 0)
);

ALTER TABLE voz_consumo        ENABLE ROW LEVEL SECURITY;
ALTER TABLE voz_consumo        FORCE  ROW LEVEL SECURITY;
ALTER TABLE voz_consumo_global ENABLE ROW LEVEL SECURITY;
ALTER TABLE voz_consumo_global FORCE  ROW LEVEL SECURITY;   -- sin políticas: nadie más que el dueño de la base
DROP POLICY IF EXISTS solo_su_negocio ON voz_consumo;
CREATE POLICY solo_su_negocio ON voz_consumo FOR SELECT
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);

-- Pide permiso para p_segundos de Whisper del negocio de la SESIÓN. Si alcanza, los cuenta y dice que sí; si no, no
-- cuenta nada. Candado: primero la fila global del día (FOR UPDATE), luego la del negocio → dos pedidos a la vez se
-- forman y nunca pasan del tope. motivo: 'ok' | 'tope_negocio' | 'tope_global'. tope_hoy NULL = sin tope por negocio.
CREATE OR REPLACE FUNCTION voz_reservar(p_negocio uuid, p_segundos int)
RETURNS TABLE (permitido boolean, motivo text, segundos_hoy int, tope_hoy int)
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  c_tope_gratis CONSTANT int := 180;      -- 3 min/día por negocio en Gratis
  c_tope_global CONSTANT int := 12840;    -- ~214 min/día entre todos ≈ cuota gratis diaria de Workers AI
  v_sesion uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
  v_dia    date := (now() AT TIME ZONE 'America/Mexico_City')::date;
  v_plan   text;
  v_tope   int;
  v_global int;
  v_mio    int;
BEGIN
  IF v_sesion IS NULL OR p_negocio IS DISTINCT FROM v_sesion THEN
    RAISE EXCEPTION 'Ese no es el negocio de la sesión.' USING ERRCODE = 'PL403';
  END IF;
  IF p_segundos IS NULL OR p_segundos NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Segundos de voz inválidos.' USING ERRCODE = 'PL422';
  END IF;
  SELECT pn.plan INTO v_plan FROM public.plan_negocio pn WHERE pn.negocio_id = v_sesion;
  v_tope := CASE WHEN coalesce(v_plan, 'gratis') = 'gratis' THEN c_tope_gratis ELSE NULL END;

  INSERT INTO public.voz_consumo_global (dia) VALUES (v_dia) ON CONFLICT DO NOTHING;
  SELECT g.segundos INTO v_global FROM public.voz_consumo_global g WHERE g.dia = v_dia FOR UPDATE;
  INSERT INTO public.voz_consumo (negocio_id, dia) VALUES (v_sesion, v_dia) ON CONFLICT DO NOTHING;
  SELECT vc.segundos INTO v_mio FROM public.voz_consumo vc WHERE vc.negocio_id = v_sesion AND vc.dia = v_dia FOR UPDATE;

  IF v_tope IS NOT NULL AND v_mio + p_segundos > v_tope THEN
    RETURN QUERY SELECT false, 'tope_negocio'::text, v_mio, v_tope; RETURN;
  END IF;
  IF v_global + p_segundos > c_tope_global THEN
    RETURN QUERY SELECT false, 'tope_global'::text, v_mio, v_tope; RETURN;
  END IF;
  UPDATE public.voz_consumo_global g SET segundos = g.segundos + p_segundos WHERE g.dia = v_dia;
  UPDATE public.voz_consumo vc SET segundos = vc.segundos + p_segundos WHERE vc.negocio_id = v_sesion AND vc.dia = v_dia;
  RETURN QUERY SELECT true, 'ok'::text, v_mio + p_segundos, v_tope;
END $$;

REVOKE ALL ON voz_consumo, voz_consumo_global FROM app_clientes, app_stripe;
GRANT SELECT ON voz_consumo TO app_clientes;
REVOKE ALL ON FUNCTION voz_reservar(uuid, int) FROM PUBLIC, app_stripe;
GRANT EXECUTE ON FUNCTION voz_reservar(uuid, int) TO app_clientes;
