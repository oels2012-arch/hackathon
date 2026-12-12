-- PROPUESTA para infraestructura (T-033). NO aplicada. Sugerido: db/clientes/migraciones/0701_plan.sql
-- Guarda el plan de cada negocio y los avisos de Stripe ya procesados (para no cobrar/activar dos veces).
-- El webhook de Stripe llega SIN sesión de dueño, así que escribe solo por funciones SECURITY DEFINER
-- con reglas cerradas; app_clientes nunca escribe estas tablas directo.

-- plan del negocio (una fila por negocio; sin fila = gratis) -----------------------------------
CREATE TABLE plan_negocio (
  negocio_id          uuid PRIMARY KEY REFERENCES negocio(id) ON DELETE CASCADE,
  plan                text NOT NULL DEFAULT 'gratis' CHECK (plan IN ('gratis', 'pro', 'pro_recepcionista')),
  stripe_cliente      text,
  stripe_suscripcion  text UNIQUE,
  desde               timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE plan_negocio ENABLE ROW LEVEL SECURITY;
ALTER TABLE plan_negocio FORCE  ROW LEVEL SECURITY;
CREATE POLICY solo_su_negocio ON plan_negocio
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
GRANT SELECT ON plan_negocio TO app_clientes;   -- solo leer; escribir = funciones de abajo

-- avisos y pagos ya procesados (idempotencia) -----------------------------------------------
CREATE TABLE stripe_procesado (
  clave     text PRIMARY KEY,           -- 'evento:<evt_…>' o 'sesion:<cs_…>'
  negocio_id uuid,
  creado    timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE stripe_procesado ENABLE ROW LEVEL SECURITY;
ALTER TABLE stripe_procesado FORCE  ROW LEVEL SECURITY;   -- sin política: app_clientes no ve nada

-- Activar: devuelve 'activado' o 'repetido'. Repetido si el evento O la sesión de pago ya se usó.
CREATE FUNCTION stripe_activar_plan(p_evento text, p_sesion text, p_negocio uuid, p_plan text, p_cliente text, p_suscripcion text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE n int;
BEGIN
  IF p_plan NOT IN ('pro', 'pro_recepcionista') THEN RAISE EXCEPTION 'plan inválido'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.negocio WHERE id = p_negocio) THEN RAISE EXCEPTION 'negocio no existe'; END IF;
  INSERT INTO public.stripe_procesado(clave, negocio_id) VALUES ('sesion:' || p_sesion, p_negocio) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF p_evento IS NOT NULL THEN
    INSERT INTO public.stripe_procesado(clave, negocio_id) VALUES ('evento:' || p_evento, p_negocio) ON CONFLICT DO NOTHING;
  END IF;
  IF n = 0 THEN RETURN 'repetido'; END IF;
  INSERT INTO public.plan_negocio(negocio_id, plan, stripe_cliente, stripe_suscripcion, desde)
  VALUES (p_negocio, p_plan, p_cliente, p_suscripcion, now())
  ON CONFLICT (negocio_id) DO UPDATE SET plan = excluded.plan, stripe_cliente = excluded.stripe_cliente,
    stripe_suscripcion = excluded.stripe_suscripcion, desde = excluded.desde;
  RETURN 'activado';
END $$;

-- Bajar a gratis cuando Stripe cancela la suscripción. Devuelve 'bajado', 'repetido' o 'sin_cambio'.
CREATE FUNCTION stripe_bajar_plan(p_evento text, p_suscripcion text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE n int;
BEGIN
  INSERT INTO public.stripe_procesado(clave) VALUES ('evento:' || p_evento) ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 0 THEN RETURN 'repetido'; END IF;
  UPDATE public.plan_negocio SET plan = 'gratis', desde = now() WHERE stripe_suscripcion = p_suscripcion;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN CASE WHEN n = 0 THEN 'sin_cambio' ELSE 'bajado' END;
END $$;

REVOKE ALL ON FUNCTION stripe_activar_plan(text, text, uuid, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION stripe_bajar_plan(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION stripe_activar_plan(text, text, uuid, text, text, text) TO app_clientes;
GRANT EXECUTE ON FUNCTION stripe_bajar_plan(text, text) TO app_clientes;
