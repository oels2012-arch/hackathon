-- 0805_limites_plan · T-039 Límite de personas (y sucursales) por plan. Idempotente. Requiere 0801/0803/0804.
--
-- Límites de adr/0008:  Gratis 1 sucursal / 3 personas · Pro 1 sucursal / 3 personas · Negocio 3 sucursales / 10 personas.
-- Plan que cuenta = el mismo que usan 0804 (créditos y voz): sin fila → Gratis; prueba vencida (prueba_hasta ya pasó
-- o vacía) → Gratis; prueba vigente → Pro.
--
-- Dónde se aplica: un trigger en `persona` (antes de INSERT, y de UPDATE si una persona inactiva se vuelve a activar o
-- cambia de negocio). Así lo respeta TODO camino que agregue gente: publicar_alta (0602, SECURITY DEFINER), la app con
-- su permiso de INSERT sobre persona (0001) y cualquier ruta futura del panel. No se reescribe publicar_alta: los
-- candados de 0601/0602 quedan igual; si el trigger corta, toda la publicación se deshace (misma transacción).
-- Solo cuentan las personas ACTIVAS. Bajar de plan no borra a nadie: solo impide agregar más.
--
-- Sucursales: hoy NO existen en la base (un negocio = una sucursal; `lugar` es silla/cabina, no sucursal). El
-- límite queda escrito en plan_limites() para cuando exista la tabla; no hay nada que cortar todavía.
--
-- Error: AL402 "Tu plan Gratis permite hasta 3 personas…" (mensaje para la pantalla, sin datos internos).
-- Candado: fila del negocio con FOR NO KEY UPDATE (no choca con la llave foránea de persona): dos altas a la vez del
-- mismo negocio se forman y la segunda ya ve a la primera.

-- Límites por plan (fuente única en la base). Interna: sin EXECUTE para la app.
CREATE OR REPLACE FUNCTION plan_limites(p_negocio uuid)
RETURNS TABLE (plan text, personas int, sucursales int)
LANGUAGE plpgsql SECURITY DEFINER STABLE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_plan text;
BEGIN
  SELECT CASE WHEN pn.estado = 'prueba' AND (pn.prueba_hasta IS NULL OR pn.prueba_hasta <= now()) THEN 'gratis' ELSE pn.plan END
    INTO v_plan FROM public.plan_negocio pn WHERE pn.negocio_id = p_negocio;
  v_plan := CASE coalesce(v_plan, 'gratis') WHEN 'negocio' THEN 'negocio' WHEN 'pro' THEN 'pro' ELSE 'gratis' END;
  RETURN QUERY SELECT v_plan,
    CASE v_plan WHEN 'negocio' THEN 10 ELSE 3 END,
    CASE v_plan WHEN 'negocio' THEN 3 ELSE 1 END;
END $$;

REVOKE ALL ON FUNCTION plan_limites(uuid) FROM PUBLIC, app_clientes, app_stripe;

-- Trigger: corta a la persona que se pasa del límite del plan.
CREATE OR REPLACE FUNCTION persona_limite_plan()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_plan   text;
  v_tope   int;
  v_activas int;
BEGIN
  IF NOT NEW.activo THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.activo AND OLD.negocio_id = NEW.negocio_id THEN
    RETURN NEW;   -- ya contaba: cambiar el nombre no suma a nadie
  END IF;
  PERFORM 1 FROM public.negocio n WHERE n.id = NEW.negocio_id FOR NO KEY UPDATE;
  SELECT l.plan, l.personas INTO v_plan, v_tope FROM plan_limites(NEW.negocio_id) l;
  SELECT count(*) INTO v_activas FROM public.persona p
   WHERE p.negocio_id = NEW.negocio_id AND p.activo AND p.id <> NEW.id;
  IF v_activas + 1 > v_tope THEN
    RAISE EXCEPTION '%', CASE v_plan
        WHEN 'negocio' THEN format('Tu plan Negocio permite hasta %s personas en el equipo.', v_tope)
        WHEN 'pro'     THEN format('Tu plan Pro permite hasta %s personas en el equipo. Para tener más, cambia al plan Negocio.', v_tope)
        ELSE                format('Tu plan Gratis permite hasta %s personas en el equipo. Para tener más, cambia al plan Negocio.', v_tope)
      END
      USING ERRCODE = 'AL402';
  END IF;
  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION persona_limite_plan() FROM PUBLIC, app_clientes, app_stripe;

DROP TRIGGER IF EXISTS persona_limite_plan ON persona;
CREATE TRIGGER persona_limite_plan
  BEFORE INSERT OR UPDATE OF activo, negocio_id ON persona
  FOR EACH ROW EXECUTE FUNCTION persona_limite_plan();
