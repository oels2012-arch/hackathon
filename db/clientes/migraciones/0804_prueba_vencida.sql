-- 0804_prueba_vencida · T-037 (revisión de dinero). Idempotente. Requiere 0803.
--
-- Hueco: una prueba de Pro cuyo fin (prueba_hasta) ya pasó seguía contando como Pro si Stripe no avisaba nada
-- (p. ej. tarjeta que se guarda pero rechaza el cargo: al día 15 la suscripción queda past_due y aquí no se entera).
-- Regla de Eddy: el plan solo sale de lo cobrado o de la suscripción leída en Stripe. Por eso, una fila en
-- estado 'prueba' con prueba_hasta <= now() CUENTA COMO GRATIS para gastar créditos y para la voz (la API también la
-- lee como Gratis). No se reescribe la fila: si llega la factura pagada (stripe_reiniciar_mes) pasa a 'activa'; si
-- Stripe avisa past_due/unpaid/cancelada (customer.subscription.updated/deleted), stripe_bajar_plan la pasa a Gratis.
--
-- Hueco 2 (dos pagos de Pro/Negocio en dos pestañas): stripe_activar_plan pisaba la primera suscripción sin avisar y
-- dejaba dos cobrando. Ahora decide cuál QUEDA y le dice a la API cuál cancelar en Stripe (ver la regla abajo).
--
-- Se hace en migración nueva (no se edita 0803): 0803 pudo correr ya en ramas de desarrollo y bases locales, y
-- migrar.mjs se detiene si una migración aplicada cambia. Firmas, SECURITY DEFINER, search_path y permisos: iguales.

-- Gastar créditos: igual que 0803, pero una prueba vencida no gasta (cuenta como Gratis).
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
     AND NOT (estado = 'prueba' AND (prueba_hasta IS NULL OR prueba_hasta <= now()))
     AND creditos_usados + p_n <= CASE
           WHEN estado = 'prueba' THEN LEAST(400, CASE plan WHEN 'negocio' THEN 350 ELSE 180 END)
           ELSE CASE plan WHEN 'negocio' THEN 350 ELSE 180 END + creditos_extra
         END;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n = 1;
END $$;

-- Voz: igual que 0803, pero una prueba vencida tiene el tope de Gratis (180 s/día).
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
  SELECT CASE WHEN pn.estado = 'prueba' AND (pn.prueba_hasta IS NULL OR pn.prueba_hasta <= now()) THEN 'gratis' ELSE pn.plan END
    INTO v_plan FROM public.plan_negocio pn WHERE pn.negocio_id = v_sesion;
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

-- Hueco 2 · Activar un plan PAGADO sin dejar dos suscripciones cobrando. Misma firma y tipo que 0801/0803.
-- REGLA (cuál queda) cuando el negocio ya tiene OTRA suscripción vigente (de paga 'activa' o en 'prueba'):
--   1. Lo pagado gana a la prueba: si la que había es una prueba, queda la nueva pagada y se cancela la de la prueba.
--   2. Entre dos de paga, queda el plan MÁS ALTO (Negocio > Pro): de Pro a Negocio queda Negocio y sobra la de Pro.
--   3. Mismo plan (o el nuevo es más bajo): queda la PRIMERA (la que ya estaba); sobra la nueva.
--   (Bajar de Negocio a Pro no se hace pagando otro Checkout: se cancela y se contrata de nuevo.)
-- Resultado: 'activado' | 'repetido' | 'cancelada' (esa suscripción ya se dio de baja o ya sobró: la API la cancela
--   en Stripe por si acaso, es idempotente) | 'sobrante' (queda la de antes; la API cancela LA NUEVA) |
--   'reemplazado:<sub_vieja>' (queda la nueva; la API cancela LA VIEJA). Un aviso repetido de una sesión que reemplazó
--   vuelve a decir 'reemplazado:<sub_vieja>' (si el primer intento no alcanzó a cancelar, el reintento termina).
-- La sobrante queda marcada 'baja:<sub>': nunca revive aunque llegue tarde otro aviso suyo.
-- Candado de fila del negocio primero: dos avisos a la vez del mismo negocio se forman y deciden uno tras otro.
ALTER TABLE stripe_procesado DROP CONSTRAINT IF EXISTS stripe_procesado_clave_ck;
ALTER TABLE stripe_procesado ADD CONSTRAINT stripe_procesado_clave_ck
  CHECK (clave ~ '^(evento|sesion|paquete|baja|reemplazo):.{1,250}$');

CREATE OR REPLACE FUNCTION stripe_activar_plan(p_evento text, p_sesion text, p_negocio uuid, p_plan text, p_cliente text, p_suscripcion text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v public.plan_negocio%ROWTYPE;
  v_previa text;
  v_rango_nuevo int := CASE p_plan WHEN 'negocio' THEN 2 ELSE 1 END;
  v_rango_viejo int;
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

  INSERT INTO public.plan_negocio (negocio_id) VALUES (p_negocio) ON CONFLICT DO NOTHING;   -- nace en gratis
  SELECT * INTO v FROM public.plan_negocio WHERE negocio_id = p_negocio FOR UPDATE;

  IF p_evento IS NOT NULL THEN
    INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('evento:' || p_evento, p_negocio) ON CONFLICT DO NOTHING;
  END IF;
  IF EXISTS (SELECT 1 FROM public.stripe_procesado WHERE clave = 'sesion:' || p_sesion) THEN
    -- Comparación exacta de la parte 'reemplazo:<cs>' (p_sesion ya se validó: no trae '>').
    SELECT split_part(clave, '>', 2) INTO v_previa
      FROM public.stripe_procesado WHERE split_part(clave, '>', 1) = 'reemplazo:' || p_sesion LIMIT 1;
    RETURN CASE WHEN v_previa IS NULL THEN 'repetido' ELSE 'reemplazado:' || v_previa END;
  END IF;
  IF p_suscripcion IS NOT NULL AND EXISTS (SELECT 1 FROM public.stripe_procesado WHERE clave = 'baja:' || p_suscripcion) THEN
    RETURN 'cancelada';
  END IF;

  -- ¿Hay OTRA suscripción vigente? (de paga 'activa', o una prueba: aunque esté vencida, su suscripción puede cobrar)
  IF v.plan <> 'gratis' AND v.stripe_suscripcion IS NOT NULL AND v.stripe_suscripcion IS DISTINCT FROM p_suscripcion THEN
    v_rango_viejo := CASE v.plan WHEN 'negocio' THEN 2 ELSE 1 END;
    IF v.estado = 'activa' AND v_rango_nuevo <= v_rango_viejo THEN
      -- Regla 3: queda la primera. La nueva sobra (la sesión no se marca: un reintento vuelve a decir 'cancelada').
      IF p_suscripcion IS NOT NULL THEN
        INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('baja:' || p_suscripcion, p_negocio) ON CONFLICT DO NOTHING;
      END IF;
      RETURN 'sobrante';
    END IF;
    -- Reglas 1 y 2: queda la nueva; la vieja sobra.
    v_previa := v.stripe_suscripcion;
    INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('baja:' || v_previa, p_negocio) ON CONFLICT DO NOTHING;
    INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('reemplazo:' || p_sesion || '>' || v_previa, p_negocio) ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO public.stripe_procesado (clave, negocio_id) VALUES ('sesion:' || p_sesion, p_negocio) ON CONFLICT DO NOTHING;
  -- Créditos del ciclo: un pago NUEVO desde Gratis o desde la prueba empieza en cero (lo gastado en la prueba o en un
  -- plan ya cancelado no se cobra al nuevo). De Pro a Negocio se CONSERVA lo usado: el tope sube, no regala un mes.
  UPDATE public.plan_negocio SET plan = p_plan, estado = 'activa', prueba_hasta = NULL,
         stripe_cliente = p_cliente, stripe_suscripcion = p_suscripcion, desde = now(),
         creditos_usados = CASE WHEN v.plan = 'gratis' OR v.estado = 'prueba' THEN 0 ELSE creditos_usados END,
         creditos_extra  = CASE WHEN v.plan = 'gratis' OR v.estado = 'prueba' THEN 0 ELSE creditos_extra END,
         mensajes_usados = CASE WHEN v.plan = 'gratis' OR v.estado = 'prueba' THEN 0 ELSE mensajes_usados END
   WHERE negocio_id = p_negocio;
  RETURN CASE WHEN v_previa IS NULL THEN 'activado' ELSE 'reemplazado:' || v_previa END;
END $$;

REVOKE ALL ON FUNCTION stripe_activar_plan(text, text, uuid, text, text, text) FROM PUBLIC, app_clientes;
GRANT EXECUTE ON FUNCTION stripe_activar_plan(text, text, uuid, text, text, text) TO app_stripe;

-- Permisos (CREATE OR REPLACE no los cambia; se repiten por si acaso): solo app_clientes, con su sesión.
REVOKE ALL ON FUNCTION plan_gastar_creditos(uuid, int) FROM PUBLIC, app_stripe;
GRANT EXECUTE ON FUNCTION plan_gastar_creditos(uuid, int) TO app_clientes;
REVOKE ALL ON FUNCTION voz_reservar(uuid, int) FROM PUBLIC, app_stripe;
GRANT EXECUTE ON FUNCTION voz_reservar(uuid, int) TO app_clientes;
