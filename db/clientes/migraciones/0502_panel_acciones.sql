-- 0502_panel_acciones · T-108 Acciones del dueño que pide el panel (📣 de Eddy, 11 dic noche):
--   1. mover / reagendar una cita       → mover_cita_dueno (cancela la vieja y aparta la nueva en UNA función)
--   2. registrar venta con monto        → tabla venta + registrar_venta_dueno; las ventas del panel salen de aquí
--   3. agregar cliente directo          → sin SQL nuevo (INSERT … ON CONFLICT con el único por últimos 10 dígitos de 0201)
--   4. sillas del local (mapa)          → la tabla lugar de 0001 + persona_id, x, y; cita.lugar_id sin traslapes
-- Encima de 0001, 0201, 0401 y 0501. Solo AGREGA (columnas, constraint, tabla, funciones, trigger); idempotente.
-- Reglas de 0001: negocio_id + índice B-Tree, RLS ENABLE + FORCE con "solo_su_negocio", permisos mínimos a app_clientes.
--
-- SQLSTATE propios (la API los traduce en src/panel/acciones/errores.ts):
--   MV404 cita no existe · MV409 la cita ya no se puede mover (cancelada, marcada o ya empezó) · MV001 no cambia nada
--   RS002 la persona no hace ese servicio · RS003 fuera de horario · RS004 hora pasada · RS409 hora ocupada (como 0201)
--   LG404 silla no existe o está apagada · LG409 la silla ya está ocupada a esa hora
--   VT400 monto fuera de rango · VT404 cita no existe · VT409 cita cancelada · VT410 cita que no empieza · VT411 ya cobrada
--   VT40C/VT40P/VT40S cliente, persona o servicio que no es del negocio

-- ── Sillas (lugar de 0001) ─────────────────────────────────────────────────────────────────────────────────────
-- persona_id: la persona que suele atender ahí (el mapa pone su nombre). x, y: posición en el plano, 0–1.
ALTER TABLE lugar ADD COLUMN IF NOT EXISTS persona_id uuid;
ALTER TABLE lugar ADD COLUMN IF NOT EXISTS x real;
ALTER TABLE lugar ADD COLUMN IF NOT EXISTS y real;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lugar_persona_fk') THEN
    ALTER TABLE lugar ADD CONSTRAINT lugar_persona_fk FOREIGN KEY (negocio_id, persona_id) REFERENCES persona (negocio_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lugar_posicion_ck') THEN
    ALTER TABLE lugar ADD CONSTRAINT lugar_posicion_ck CHECK ((x IS NULL OR x BETWEEN 0 AND 1) AND (y IS NULL OR y BETWEEN 0 AND 1));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lugar_nombre_ck') THEN
    ALTER TABLE lugar ADD CONSTRAINT lugar_nombre_ck CHECK (length(btrim(nombre)) BETWEEN 1 AND 60) NOT VALID;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS lugar_persona_idx ON lugar (negocio_id, persona_id);

-- ── cita: silla y reagendada ───────────────────────────────────────────────────────────────────────────────────
-- lugar_id: en qué silla se atiende (opcional; sin silla, el mapa usa la silla de su persona).
-- reagendada_a: la cita vieja apunta a la nueva. Una cita reagendada NO cuenta como cancelación en el panel.
ALTER TABLE cita ADD COLUMN IF NOT EXISTS lugar_id uuid;
ALTER TABLE cita ADD COLUMN IF NOT EXISTS reagendada_a uuid;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cita_negocio_id_id_uk') THEN
    ALTER TABLE cita ADD CONSTRAINT cita_negocio_id_id_uk UNIQUE (negocio_id, id);  -- para FK compuestas (venta)
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cita_lugar_fk') THEN
    ALTER TABLE cita ADD CONSTRAINT cita_lugar_fk FOREIGN KEY (negocio_id, lugar_id) REFERENCES lugar (negocio_id, id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cita_reagendada_fk') THEN
    ALTER TABLE cita ADD CONSTRAINT cita_reagendada_fk FOREIGN KEY (negocio_id, reagendada_a) REFERENCES cita (negocio_id, id);
  END IF;
  -- Una silla no puede tener dos citas confirmadas encimadas (igual que una persona en 0201).
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cita_lugar_sin_traslape') THEN
    ALTER TABLE cita ADD CONSTRAINT cita_lugar_sin_traslape EXCLUDE USING gist (
      lugar_id WITH =,
      tstzrange(inicio, fin, '[)') WITH &&
    ) WHERE (estado = 'confirmada' AND lugar_id IS NOT NULL);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS cita_lugar_inicio_idx ON cita (negocio_id, lugar_id, inicio);

-- ── venta ──────────────────────────────────────────────────────────────────────────────────────────────────────
-- Dinero SIEMPRE en centavos enteros (integer) y moneda MXN. Una venta por cita (cita_id único); sueltas sin cita.
-- origen 'cita'   = automática: la cita pasó a 'atendida' (trigger de abajo), monto = precio copiado en la cita.
-- origen 'manual' = la registró el dueño con su monto (tope $50,000 = 5,000,000 centavos).
-- fecha = cuándo cuenta: inicio de la cita, o el momento del cobro si es suelta.
-- llave: opcional, la manda la pantalla por intento; repetir con la misma llave no duplica (doble clic, reintento).
CREATE TABLE IF NOT EXISTS venta (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id      uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  cita_id         uuid,
  cliente_id      uuid,
  persona_id      uuid,
  servicio_id     uuid,
  monto_centavos  integer NOT NULL,
  moneda          char(3) NOT NULL DEFAULT 'MXN',
  fecha           timestamptz NOT NULL,
  origen          text NOT NULL,
  llave           uuid,
  creado          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT venta_cita_uk UNIQUE (cita_id),
  CONSTRAINT venta_llave_uk UNIQUE (negocio_id, llave),
  CONSTRAINT venta_monto_ck CHECK (monto_centavos > 0),
  CONSTRAINT venta_tope_manual_ck CHECK (origen <> 'manual' OR monto_centavos <= 5000000),
  CONSTRAINT venta_moneda_ck CHECK (moneda = 'MXN'),
  CONSTRAINT venta_origen_ck CHECK (origen IN ('cita', 'manual')),
  CONSTRAINT venta_cita_fk     FOREIGN KEY (negocio_id, cita_id)     REFERENCES cita     (negocio_id, id) ON DELETE CASCADE,
  CONSTRAINT venta_cliente_fk  FOREIGN KEY (negocio_id, cliente_id)  REFERENCES cliente  (negocio_id, id),
  CONSTRAINT venta_persona_fk  FOREIGN KEY (negocio_id, persona_id)  REFERENCES persona  (negocio_id, id),
  CONSTRAINT venta_servicio_fk FOREIGN KEY (negocio_id, servicio_id) REFERENCES servicio (negocio_id, id)
);
CREATE INDEX IF NOT EXISTS venta_negocio_idx       ON venta (negocio_id);
CREATE INDEX IF NOT EXISTS venta_negocio_fecha_idx ON venta (negocio_id, fecha);
CREATE INDEX IF NOT EXISTS venta_cliente_idx       ON venta (negocio_id, cliente_id);

ALTER TABLE venta ENABLE ROW LEVEL SECURITY;
ALTER TABLE venta FORCE  ROW LEVEL SECURITY;
DROP POLICY IF EXISTS solo_su_negocio ON venta;
CREATE POLICY solo_su_negocio ON venta
  USING (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  WITH CHECK (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE ON venta TO app_clientes;  -- sin DELETE: solo el trigger quita la de una cita que deja de estar atendida

-- Trigger: la venta automática sigue al estado de la cita (marcar atendida / no vino, semillas, llenahuecos…).
-- SECURITY DEFINER para poder borrar (la app no tiene DELETE) y para que corra igual con o sin sesión.
CREATE OR REPLACE FUNCTION _venta_de_cita()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.estado = 'atendida' AND (TG_OP = 'INSERT' OR OLD.estado IS DISTINCT FROM 'atendida') AND NEW.precio_centavos > 0 THEN
    INSERT INTO public.venta (negocio_id, cita_id, cliente_id, persona_id, servicio_id, monto_centavos, fecha, origen)
    VALUES (NEW.negocio_id, NEW.id, NEW.cliente_id, NEW.persona_id, NEW.servicio_id, NEW.precio_centavos, NEW.inicio, 'cita')
    ON CONFLICT (cita_id) DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND OLD.estado = 'atendida' AND NEW.estado <> 'atendida' THEN
    DELETE FROM public.venta v WHERE v.cita_id = NEW.id;
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION _venta_de_cita() FROM PUBLIC;
DROP TRIGGER IF EXISTS cita_venta_trg ON cita;
CREATE TRIGGER cita_venta_trg AFTER INSERT OR UPDATE OF estado ON cita
  FOR EACH ROW EXECUTE FUNCTION _venta_de_cita();

-- Lo ya atendido antes de esta migración también es venta (mismo número que el panel mostraba).
INSERT INTO venta (negocio_id, cita_id, cliente_id, persona_id, servicio_id, monto_centavos, fecha, origen)
SELECT c.negocio_id, c.id, c.cliente_id, c.persona_id, c.servicio_id, c.precio_centavos, c.inicio, 'cita'
  FROM cita c
 WHERE c.estado = 'atendida' AND c.precio_centavos > 0
ON CONFLICT (cita_id) DO NOTHING;

-- ── mover_cita_dueno ───────────────────────────────────────────────────────────────────────────────────────────
-- Reagendar = la cita vieja queda 'cancelada' (cancelada_por 'dueno', reagendada_a = nueva) y se aparta una nueva con
-- el mismo cliente, servicio, precio, origen y LIGA de cancelar (el token pasa a la nueva). Mismas reglas que apartar:
-- persona activa que haga el servicio, dentro de su horario, duración del servicio, sin traslape (exclusión → RS409).
-- Si algo falla, la función lanza y se deshace TODO (la vieja sigue igual).
-- SECURITY INVOKER: corre como app_clientes con el RLS de la sesión; una cita de otro negocio "no existe".
-- p_cambiar_lugar = false → conserva la silla si la persona no cambia; si cambia de persona, la silla se suelta (NULL).
-- r_libera: la hora vieja quedó libre (falso si es la misma persona y el nuevo rango pisa el viejo).
CREATE OR REPLACE FUNCTION mover_cita_dueno(
  p_cita uuid, p_inicio timestamptz, p_persona uuid, p_cambiar_lugar boolean, p_lugar uuid, p_ahora timestamptz)
RETURNS TABLE (r_nueva uuid, r_persona uuid, r_inicio timestamptz, r_fin timestamptz, r_lugar uuid, r_servicio uuid,
               r_vieja uuid, r_negocio uuid, r_vieja_persona uuid, r_vieja_inicio timestamptz, r_vieja_fin timestamptz,
               r_libera boolean)
LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_c       public.cita%ROWTYPE;
  v_zona    text;
  v_dur     integer;
  v_persona uuid;
  v_inicio  timestamptz;
  v_fin     timestamptz;
  v_lugar   uuid;
  v_local   timestamp;
  v_nueva   uuid;
  v_con     text;
BEGIN
  SELECT * INTO v_c FROM public.cita c WHERE c.id = p_cita FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'cita no existe' USING ERRCODE = 'MV404';
  END IF;
  IF v_c.estado <> 'confirmada' OR v_c.inicio <= p_ahora THEN
    RAISE EXCEPTION 'la cita ya no se puede mover' USING ERRCODE = 'MV409';
  END IF;

  v_persona := coalesce(p_persona, v_c.persona_id);
  v_inicio  := coalesce(p_inicio, v_c.inicio);
  IF v_persona = v_c.persona_id AND v_inicio = v_c.inicio THEN
    RAISE EXCEPTION 'no cambia nada' USING ERRCODE = 'MV001';
  END IF;
  IF v_inicio <= p_ahora THEN
    RAISE EXCEPTION 'la hora ya paso' USING ERRCODE = 'RS004';
  END IF;
  v_lugar := CASE WHEN p_cambiar_lugar THEN p_lugar
                  WHEN v_persona = v_c.persona_id THEN v_c.lugar_id
                  ELSE NULL END;

  SELECT n.zona_horaria INTO v_zona FROM public.negocio n WHERE n.id = v_c.negocio_id;
  SELECT s.duracion_min INTO v_dur FROM public.servicio s WHERE s.id = v_c.servicio_id AND s.negocio_id = v_c.negocio_id;
  v_fin   := v_inicio + make_interval(mins => v_dur);
  v_local := v_inicio AT TIME ZONE v_zona;

  IF NOT EXISTS (
    SELECT 1 FROM public.persona p JOIN public.persona_servicio ps ON ps.persona_id = p.id AND ps.servicio_id = v_c.servicio_id
     WHERE p.id = v_persona AND p.negocio_id = v_c.negocio_id AND p.activo) THEN
    RAISE EXCEPTION 'persona no hace ese servicio' USING ERRCODE = 'RS002';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.horario h
     WHERE h.persona_id = v_persona AND h.negocio_id = v_c.negocio_id
       AND h.dia_semana = extract(dow FROM v_local)::int
       AND h.abre <= v_local::time
       AND h.cierra >= (v_local + make_interval(mins => v_dur))::time
       AND (v_local + make_interval(mins => v_dur))::date = v_local::date) THEN
    RAISE EXCEPTION 'fuera de horario' USING ERRCODE = 'RS003';
  END IF;
  IF v_lugar IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.lugar l WHERE l.id = v_lugar AND l.negocio_id = v_c.negocio_id AND l.activo) THEN
    RAISE EXCEPTION 'silla no existe' USING ERRCODE = 'LG404';
  END IF;

  -- La vieja se cancela y suelta su liga (token nuevo); la nueva hereda la liga del cliente.
  UPDATE public.cita c
     SET estado = 'cancelada', cancelada_en = now(), cancelada_por = 'dueno',
         token_cancelar = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')
   WHERE c.id = v_c.id;
  BEGIN
    INSERT INTO public.cita (negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, estado, origen,
                             token_cancelar, precio_centavos, lugar_id)
    VALUES (v_c.negocio_id, v_persona, v_c.servicio_id, v_c.cliente_id, v_inicio, v_fin, 'confirmada', v_c.origen,
            v_c.token_cancelar, v_c.precio_centavos, v_lugar)
    RETURNING id INTO v_nueva;
  EXCEPTION WHEN exclusion_violation THEN
    GET STACKED DIAGNOSTICS v_con = CONSTRAINT_NAME;
    IF v_con = 'cita_lugar_sin_traslape' THEN
      RAISE EXCEPTION 'silla ocupada' USING ERRCODE = 'LG409';
    END IF;
    RAISE EXCEPTION 'esa hora ya se ocupo' USING ERRCODE = 'RS409';
  END;
  UPDATE public.cita c SET reagendada_a = v_nueva WHERE c.id = v_c.id;

  RETURN QUERY SELECT v_nueva, v_persona, v_inicio, v_fin, v_lugar, v_c.servicio_id,
                      v_c.id, v_c.negocio_id, v_c.persona_id, v_c.inicio, v_c.fin,
                      NOT (v_persona = v_c.persona_id AND tstzrange(v_inicio, v_fin, '[)') && tstzrange(v_c.inicio, v_c.fin, '[)'));
END $$;

-- ── registrar_venta_dueno ──────────────────────────────────────────────────────────────────────────────────────
-- Con cita: la cita (que ya empezó y no está cancelada) pasa a 'atendida' con bitácora en cita_marca, y su venta queda
-- con el monto que dijo el dueño (si ya había venta automática, se reemplaza el monto; si ya había una manual → VT411).
-- Sin cita: venta suelta con cliente / persona / servicio opcionales (deben ser del negocio).
-- SECURITY INVOKER (RLS de la sesión). r_nuevo = false si la llave ya existía (no se escribe nada).
CREATE OR REPLACE FUNCTION registrar_venta_dueno(
  p_cita uuid, p_cliente uuid, p_persona uuid, p_servicio uuid, p_monto integer, p_llave uuid, p_ahora timestamptz)
RETURNS TABLE (r_id uuid, r_nuevo boolean)
LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_neg uuid := nullif(current_setting('app.negocio_id', true), '')::uuid;
  v_c   public.cita%ROWTYPE;
  v_id  uuid;
BEGIN
  IF v_neg IS NULL THEN
    RAISE EXCEPTION 'sin negocio en la sesion' USING ERRCODE = 'VT404';
  END IF;
  IF p_monto IS NULL OR p_monto <= 0 OR p_monto > 5000000 THEN
    RAISE EXCEPTION 'monto fuera de rango' USING ERRCODE = 'VT400';
  END IF;
  IF p_llave IS NOT NULL THEN
    SELECT v.id INTO v_id FROM public.venta v WHERE v.negocio_id = v_neg AND v.llave = p_llave;
    IF v_id IS NOT NULL THEN
      RETURN QUERY SELECT v_id, false;
      RETURN;
    END IF;
  END IF;

  IF p_cita IS NOT NULL THEN
    SELECT * INTO v_c FROM public.cita c WHERE c.id = p_cita AND c.negocio_id = v_neg FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'cita no existe' USING ERRCODE = 'VT404';
    END IF;
    IF v_c.estado = 'cancelada' THEN
      RAISE EXCEPTION 'cita cancelada' USING ERRCODE = 'VT409';
    END IF;
    IF v_c.inicio > p_ahora THEN
      RAISE EXCEPTION 'la cita no empieza' USING ERRCODE = 'VT410';
    END IF;
    INSERT INTO public.venta AS v (negocio_id, cita_id, cliente_id, persona_id, servicio_id, monto_centavos, fecha, origen, llave)
    VALUES (v_neg, v_c.id, v_c.cliente_id, v_c.persona_id, v_c.servicio_id, p_monto, v_c.inicio, 'manual', p_llave)
    ON CONFLICT (cita_id) DO UPDATE SET monto_centavos = EXCLUDED.monto_centavos, origen = 'manual', llave = EXCLUDED.llave
      WHERE v.origen = 'cita'
    RETURNING v.id INTO v_id;
    IF v_id IS NULL THEN
      RAISE EXCEPTION 'esa cita ya tiene venta' USING ERRCODE = 'VT411';
    END IF;
    IF v_c.estado <> 'atendida' THEN
      UPDATE public.cita c SET estado = 'atendida' WHERE c.id = v_c.id;
      INSERT INTO public.cita_marca (negocio_id, cita_id, de_estado, a_estado) VALUES (v_neg, v_c.id, v_c.estado, 'atendida');
    END IF;
    RETURN QUERY SELECT v_id, true;
    RETURN;
  END IF;

  IF p_cliente IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.cliente k WHERE k.id = p_cliente AND k.negocio_id = v_neg) THEN
    RAISE EXCEPTION 'cliente no es del negocio' USING ERRCODE = 'VT40C';
  END IF;
  IF p_persona IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.persona p WHERE p.id = p_persona AND p.negocio_id = v_neg) THEN
    RAISE EXCEPTION 'persona no es del negocio' USING ERRCODE = 'VT40P';
  END IF;
  IF p_servicio IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.servicio s WHERE s.id = p_servicio AND s.negocio_id = v_neg) THEN
    RAISE EXCEPTION 'servicio no es del negocio' USING ERRCODE = 'VT40S';
  END IF;
  INSERT INTO public.venta (negocio_id, cliente_id, persona_id, servicio_id, monto_centavos, fecha, origen, llave)
  VALUES (v_neg, p_cliente, p_persona, p_servicio, p_monto, p_ahora, 'manual', p_llave)
  ON CONFLICT (negocio_id, llave) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN  -- otra petición con la misma llave ganó por un instante
    SELECT v.id INTO v_id FROM public.venta v WHERE v.negocio_id = v_neg AND v.llave = p_llave;
    RETURN QUERY SELECT v_id, false;
    RETURN;
  END IF;
  RETURN QUERY SELECT v_id, true;
END $$;

REVOKE ALL ON FUNCTION mover_cita_dueno(uuid, timestamptz, uuid, boolean, uuid, timestamptz) FROM PUBLIC;
REVOKE ALL ON FUNCTION registrar_venta_dueno(uuid, uuid, uuid, uuid, integer, uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mover_cita_dueno(uuid, timestamptz, uuid, boolean, uuid, timestamptz) TO app_clientes;
GRANT EXECUTE ON FUNCTION registrar_venta_dueno(uuid, uuid, uuid, uuid, integer, uuid, timestamptz) TO app_clientes;
