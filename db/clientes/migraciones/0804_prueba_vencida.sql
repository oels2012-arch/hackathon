-- 0804_prueba_vencida · T-037 (revisión de dinero). Idempotente. Requiere 0803.
--
-- Hueco: una prueba de Pro cuyo fin (prueba_hasta) ya pasó seguía contando como Pro si Stripe no avisaba nada
-- (p. ej. tarjeta que se guarda pero rechaza el cargo: al día 15 la suscripción queda past_due y aquí no se entera).
-- Regla de Eddy: el plan solo sale de lo cobrado o de la suscripción leída en Stripe. Por eso, una fila en
-- estado 'prueba' con prueba_hasta <= now() CUENTA COMO GRATIS para gastar créditos y para la voz (la API también la
-- lee como Gratis). No se reescribe la fila: si llega la factura pagada (stripe_reiniciar_mes) pasa a 'activa'; si
-- Stripe avisa past_due/unpaid/cancelada (customer.subscription.updated/deleted), stripe_bajar_plan la pasa a Gratis.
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

-- Permisos (CREATE OR REPLACE no los cambia; se repiten por si acaso): solo app_clientes, con su sesión.
REVOKE ALL ON FUNCTION plan_gastar_creditos(uuid, int) FROM PUBLIC, app_stripe;
GRANT EXECUTE ON FUNCTION plan_gastar_creditos(uuid, int) TO app_clientes;
REVOKE ALL ON FUNCTION voz_reservar(uuid, int) FROM PUBLIC, app_stripe;
GRANT EXECUTE ON FUNCTION voz_reservar(uuid, int) TO app_clientes;
