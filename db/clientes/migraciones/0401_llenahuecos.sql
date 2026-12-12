-- 0401_llenahuecos · T-040 Llenahuecos: lista de espera, huecos y ofertas + funciones públicas.
-- Idempotente. Requiere 0001_base (main), 0201_reservas (cita, reservar_publico) y db/roles.sql.
-- Portada a la 0001 de main: ver db/clientes/MAPEO.md.
--
-- SIN IA (adr/0006): el llenahuecos es una regla. razon, texto_dueno y texto_cliente se llenan con
-- plantillas en la API (p. ej. "Luis puede a las 4, ¿le aviso?"); pueden quedar vacíos.
-- RLS igual que 0001: política solo_su_negocio, activada y forzada.
-- Las funciones públicas guardan y restauran app.negocio_id (y app.oferta_token) como las de 0201.
-- Los cambios de estado siempre son UPDATE … WHERE estado = <esperado>: dos clics no avanzan dos veces.
-- Contrato con 0201 que se usa aquí: reservar_publico(text, uuid, uuid, timestamptz, text, text)
--   → (cita_id, …, precio_centavos, …) y SQLSTATE RS409 / RS003 / RS004.
-- Códigos de error (SQLSTATE) que la API mapea:
--   RS404 negocio no existe · RS001 servicio inválido · RS002 persona inválida / no hace el servicio
--   RS005 nombre/teléfono inválido · RS006 franja u horario inválido

-- Agregados compatibles que también hacen 0201/0301 (idempotentes): no depender del orden de los productos.
ALTER TABLE negocio ADD COLUMN IF NOT EXISTS publicado_en timestamptz DEFAULT now();
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cliente_negocio_id_telefono_uk') THEN
    ALTER TABLE cliente ADD CONSTRAINT cliente_negocio_id_telefono_uk UNIQUE (negocio_id, telefono);
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lista_espera (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id  uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  cliente_id  uuid NOT NULL,
  servicio_id uuid NOT NULL,
  persona_id  uuid,                         -- null = quien sea
  dias_semana int[] NOT NULL DEFAULT '{0,1,2,3,4,5,6}', -- 0 = domingo … 6 = sábado (local)
  hora_desde  time NOT NULL,
  hora_hasta  time NOT NULL,
  hasta_fecha date,                         -- último día local (inclusive); null = sin límite
  estado      text NOT NULL DEFAULT 'activa',
  creado      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT lista_espera_negocio_id_id_uk UNIQUE (negocio_id, id),
  CONSTRAINT lista_espera_estado_ck CHECK (estado IN ('activa', 'atendida', 'retirada', 'vencida')),
  CONSTRAINT lista_espera_franja_ck CHECK (hora_desde < hora_hasta),
  CONSTRAINT lista_espera_dias_ck CHECK (cardinality(dias_semana) > 0 AND dias_semana <@ '{0,1,2,3,4,5,6}'::int[]),
  CONSTRAINT lista_espera_cliente_fk  FOREIGN KEY (negocio_id, cliente_id)  REFERENCES cliente  (negocio_id, id) ON DELETE CASCADE,
  CONSTRAINT lista_espera_servicio_fk FOREIGN KEY (negocio_id, servicio_id) REFERENCES servicio (negocio_id, id) ON DELETE CASCADE,
  CONSTRAINT lista_espera_persona_fk  FOREIGN KEY (negocio_id, persona_id)  REFERENCES persona  (negocio_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS hueco (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id        uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  cita_cancelada_id uuid NOT NULL REFERENCES cita (id) ON DELETE CASCADE,
  persona_id        uuid NOT NULL,
  inicio            timestamptz NOT NULL,
  fin               timestamptz NOT NULL,
  estado            text NOT NULL DEFAULT 'buscando',
  creado            timestamptz NOT NULL DEFAULT now(),
  cambiado          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT hueco_cita_uk UNIQUE (cita_cancelada_id),       -- R6: idempotencia
  CONSTRAINT hueco_negocio_id_id_uk UNIQUE (negocio_id, id),
  CONSTRAINT hueco_estado_ck CHECK (estado IN ('buscando', 'con_candidatos', 'sin_candidatos', 'lleno', 'cerrado')),
  CONSTRAINT hueco_rango_ck CHECK (fin > inicio),
  CONSTRAINT hueco_persona_fk FOREIGN KEY (negocio_id, persona_id) REFERENCES persona (negocio_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS oferta (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  negocio_id      uuid NOT NULL REFERENCES negocio (id) ON DELETE CASCADE,
  hueco_id        uuid NOT NULL,
  lista_espera_id uuid NOT NULL,
  orden           integer NOT NULL,
  razon           text NOT NULL DEFAULT '',  -- plantilla, sin IA (adr/0006)
  texto_dueno     text NOT NULL DEFAULT '',  -- plantilla, sin IA
  texto_cliente   text NOT NULL DEFAULT '',  -- plantilla, sin IA
  token           text,                     -- liga privada; nace al "Avisarle" (R13)
  estado          text NOT NULL DEFAULT 'propuesta',
  cita_id         uuid REFERENCES cita (id) ON DELETE SET NULL,  -- la cita que llenó el hueco
  creado          timestamptz NOT NULL DEFAULT now(),
  cambiado        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT oferta_token_uk UNIQUE (token),
  CONSTRAINT oferta_hueco_orden_uk UNIQUE (hueco_id, orden),
  CONSTRAINT oferta_hueco_lista_uk UNIQUE (hueco_id, lista_espera_id),  -- a nadie se le ofrece dos veces el mismo hueco
  CONSTRAINT oferta_estado_ck CHECK (estado IN
    ('propuesta', 'enviada', 'aceptada', 'rechazada', 'vencida', 'perdida', 'saltada', 'descartada')),
  CONSTRAINT oferta_hueco_fk FOREIGN KEY (negocio_id, hueco_id) REFERENCES hueco (negocio_id, id) ON DELETE CASCADE,
  CONSTRAINT oferta_lista_fk FOREIGN KEY (negocio_id, lista_espera_id) REFERENCES lista_espera (negocio_id, id) ON DELETE CASCADE
);

-- Una sola oferta viva (propuesta o enviada) por hueco.
CREATE UNIQUE INDEX IF NOT EXISTS oferta_viva_por_hueco_uk ON oferta (hueco_id) WHERE estado IN ('propuesta', 'enviada');

CREATE INDEX IF NOT EXISTS lista_espera_negocio_idx          ON lista_espera (negocio_id);
CREATE INDEX IF NOT EXISTS hueco_negocio_idx                 ON hueco (negocio_id);
CREATE INDEX IF NOT EXISTS oferta_negocio_idx                ON oferta (negocio_id);
CREATE INDEX IF NOT EXISTS lista_espera_negocio_estado_idx   ON lista_espera (negocio_id, estado);
CREATE INDEX IF NOT EXISTS lista_espera_negocio_servicio_idx ON lista_espera (negocio_id, servicio_id);
CREATE INDEX IF NOT EXISTS hueco_negocio_estado_idx          ON hueco (negocio_id, estado);
CREATE INDEX IF NOT EXISTS oferta_negocio_estado_idx         ON oferta (negocio_id, estado);
CREATE INDEX IF NOT EXISTS oferta_lista_idx                  ON oferta (lista_espera_id);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['lista_espera', 'hueco', 'oferta'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS solo_su_negocio ON %I', t);
    EXECUTE format(
      'CREATE POLICY solo_su_negocio ON %I
         USING (negocio_id = nullif(current_setting(''app.negocio_id'', true), '''')::uuid)
         WITH CHECK (negocio_id = nullif(current_setting(''app.negocio_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;

-- Solo lectura por token (lo usan oferta_publica y responder_oferta para saber de qué negocio es).
-- Sin token fijado, current_setting(..., true) es NULL y no coincide con nada.
DROP POLICY IF EXISTS oferta_por_token_sel ON oferta;
CREATE POLICY oferta_por_token_sel ON oferta FOR SELECT
  USING (token IS NOT NULL AND token = current_setting('app.oferta_token', true));

GRANT SELECT, INSERT, UPDATE ON lista_espera, hueco, oferta TO app_clientes;

-- ---------------------------------------------------------------------------
-- Funciones públicas
-- ---------------------------------------------------------------------------

-- R1: un cliente se anota desde la página de reservas. Devuelve el id de su lugar en la lista.
-- Si ya estaba activo para ese servicio y persona, actualiza su franja (no duplica).
CREATE OR REPLACE FUNCTION anotar_lista_espera(
  p_slug text, p_servicio_id uuid, p_persona_id uuid, p_dias int[], p_desde time, p_hasta time,
  p_hasta_fecha date, p_nombre text, p_telefono text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_prev    text := current_setting('app.negocio_id', true);
  v_neg     uuid;
  v_tel     text;
  v_cliente uuid;
  v_id      uuid;
BEGIN
  SELECT n.id INTO v_neg FROM negocio n WHERE n.slug = p_slug AND n.publicado_en IS NOT NULL;
  IF v_neg IS NULL THEN
    RAISE EXCEPTION 'negocio no existe' USING ERRCODE = 'RS404';
  END IF;
  PERFORM set_config('app.negocio_id', v_neg::text, true);

  v_tel := regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g');
  IF length(v_tel) <> 10 OR p_nombre IS NULL OR length(btrim(p_nombre)) = 0 THEN
    RAISE EXCEPTION 'nombre o telefono invalido' USING ERRCODE = 'RS005';
  END IF;
  IF p_desde IS NULL OR p_hasta IS NULL OR p_desde >= p_hasta
     OR p_dias IS NULL OR cardinality(p_dias) = 0 OR NOT (p_dias <@ '{0,1,2,3,4,5,6}'::int[]) THEN
    RAISE EXCEPTION 'franja invalida' USING ERRCODE = 'RS006';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM servicio s WHERE s.id = p_servicio_id AND s.negocio_id = v_neg AND s.activo) THEN
    RAISE EXCEPTION 'servicio no existe en este negocio' USING ERRCODE = 'RS001';
  END IF;
  IF p_persona_id IS NOT NULL AND NOT EXISTS (
       SELECT 1 FROM persona p JOIN persona_servicio ps ON ps.persona_id = p.id AND ps.servicio_id = p_servicio_id
        WHERE p.id = p_persona_id AND p.negocio_id = v_neg AND p.activo) THEN
    RAISE EXCEPTION 'persona no hace ese servicio' USING ERRCODE = 'RS002';
  END IF;

  -- main guarda teléfonos con formato libre ("+52 55 5501 0001"): se busca por los últimos 10 dígitos
  -- y solo si no existe se crea (normalizado; el UNIQUE es el candado ante carreras). Igual que 0201.
  SELECT k.id INTO v_cliente FROM cliente k
   WHERE k.negocio_id = v_neg AND right(regexp_replace(coalesce(k.telefono, ''), '\D', '', 'g'), 10) = v_tel
   ORDER BY (k.telefono = v_tel) DESC, k.creado, k.id LIMIT 1;
  IF v_cliente IS NULL THEN
    INSERT INTO cliente (negocio_id, nombre, telefono)
    VALUES (v_neg, btrim(p_nombre), v_tel)
    ON CONFLICT (negocio_id, telefono) DO UPDATE SET telefono = EXCLUDED.telefono
    RETURNING id INTO v_cliente;
  END IF;

  UPDATE lista_espera l
     SET dias_semana = p_dias, hora_desde = p_desde, hora_hasta = p_hasta, hasta_fecha = p_hasta_fecha
   WHERE l.negocio_id = v_neg AND l.cliente_id = v_cliente AND l.servicio_id = p_servicio_id
     AND l.persona_id IS NOT DISTINCT FROM p_persona_id AND l.estado = 'activa'
  RETURNING l.id INTO v_id;
  IF v_id IS NULL THEN
    INSERT INTO lista_espera (negocio_id, cliente_id, servicio_id, persona_id, dias_semana, hora_desde, hora_hasta, hasta_fecha)
    VALUES (v_neg, v_cliente, p_servicio_id, p_persona_id, p_dias, p_desde, p_hasta, p_hasta_fecha)
    RETURNING id INTO v_id;
  END IF;

  PERFORM set_config('app.negocio_id', coalesce(v_prev, ''), true);
  RETURN v_id;
END $$;

-- R21: lo que ve el candidato en su liga (hora, servicio, negocio, persona). null si la liga no existe.
-- Vencimiento al leer: si el hueco ya empezó y seguía enviada, pasa a vencida.
CREATE OR REPLACE FUNCTION oferta_publica(p_token text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_prev_neg   text := current_setting('app.negocio_id', true);
  v_prev_token text := current_setting('app.oferta_token', true);
  v_id   uuid;
  v_neg  uuid;
  v_out  jsonb;
BEGIN
  IF p_token IS NULL OR length(p_token) = 0 THEN
    RETURN NULL;
  END IF;
  PERFORM set_config('app.oferta_token', p_token, true);
  PERFORM set_config('app.negocio_id', '', true);
  SELECT o.id, o.negocio_id INTO v_id, v_neg FROM oferta o WHERE o.token = p_token;
  PERFORM set_config('app.oferta_token', coalesce(v_prev_token, ''), true);
  IF v_id IS NULL THEN
    PERFORM set_config('app.negocio_id', coalesce(v_prev_neg, ''), true);
    RETURN NULL;
  END IF;
  PERFORM set_config('app.negocio_id', v_neg::text, true);

  UPDATE oferta o SET estado = 'vencida', cambiado = now()
    FROM hueco h
   WHERE o.id = v_id AND h.id = o.hueco_id AND o.estado = 'enviada' AND h.inicio <= now();

  SELECT jsonb_build_object(
           'estado', o.estado,
           'inicio', h.inicio,
           'fin', h.fin,
           'texto', o.texto_cliente,
           'negocio', jsonb_build_object('nombre', n.nombre, 'slug', n.slug, 'zona_horaria', n.zona_horaria),
           'servicio', jsonb_build_object('nombre', s.nombre, 'duracion_min', s.duracion_min,
                                          'precio_centavos', s.precio_centavos, 'moneda', s.moneda),
           'persona', jsonb_build_object('nombre', p.nombre))
    INTO v_out
    FROM oferta o
    JOIN hueco h        ON h.id = o.hueco_id
    JOIN lista_espera l ON l.id = o.lista_espera_id
    JOIN servicio s     ON s.id = l.servicio_id
    JOIN persona p      ON p.id = h.persona_id
    JOIN negocio n      ON n.id = o.negocio_id AND n.publicado_en IS NOT NULL
   WHERE o.id = v_id;

  PERFORM set_config('app.negocio_id', coalesce(v_prev_neg, ''), true);
  RETURN v_out;
END $$;

-- R16–R18: el candidato acepta o rechaza desde su liga.
-- resultado: 'aceptada' (crea la cita con origen llenahuecos por reservar_publico), 'rechazada',
--            'perdida' (la hora se ocupó), 'vencida' (el hueco ya empezó), 'ya_respondida', 'no_existe'.
DROP FUNCTION IF EXISTS responder_oferta(text, boolean);
CREATE FUNCTION responder_oferta(p_token text, p_acepta boolean)
RETURNS TABLE (resultado text, negocio_id uuid, hueco_id uuid, cita_id uuid, servicio_id uuid,
               precio_centavos integer, moneda text, inicio timestamptz, zona_horaria text)
LANGUAGE plpgsql SECURITY DEFINER VOLATILE
SET search_path = pg_catalog, public
AS $$
#variable_conflict use_column
DECLARE
  v_prev_neg   text := current_setting('app.negocio_id', true);
  v_prev_token text := current_setting('app.oferta_token', true);
  v_id      uuid;
  v_neg     uuid;
  v_estado  text;
  v_hueco   hueco%ROWTYPE;
  v_lista   lista_espera%ROWTYPE;
  v_slug    text;
  v_zona    text;
  v_nombre  text;
  v_tel     text;
  v_cita    uuid;
  v_precio  integer;
  v_moneda  text;
  v_res     text;
BEGIN
  IF p_token IS NULL OR length(p_token) = 0 OR p_acepta IS NULL THEN
    RETURN QUERY SELECT 'no_existe'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid, NULL::int, NULL::text, NULL::timestamptz, NULL::text;
    RETURN;
  END IF;
  PERFORM set_config('app.oferta_token', p_token, true);
  PERFORM set_config('app.negocio_id', '', true);
  SELECT o.id, o.negocio_id INTO v_id, v_neg FROM oferta o WHERE o.token = p_token;
  PERFORM set_config('app.oferta_token', coalesce(v_prev_token, ''), true);
  IF v_id IS NULL THEN
    PERFORM set_config('app.negocio_id', coalesce(v_prev_neg, ''), true);
    RETURN QUERY SELECT 'no_existe'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::uuid, NULL::int, NULL::text, NULL::timestamptz, NULL::text;
    RETURN;
  END IF;
  PERFORM set_config('app.negocio_id', v_neg::text, true);

  -- Candado de la fila: dos clics en "Acepto" se forman; el segundo ve el estado nuevo.
  SELECT o.estado INTO v_estado FROM oferta o WHERE o.id = v_id FOR UPDATE;
  SELECT * INTO v_hueco FROM hueco h WHERE h.id = (SELECT o.hueco_id FROM oferta o WHERE o.id = v_id);
  SELECT * INTO v_lista FROM lista_espera l WHERE l.id = (SELECT o.lista_espera_id FROM oferta o WHERE o.id = v_id);
  SELECT n.slug, n.zona_horaria INTO v_slug, v_zona FROM negocio n WHERE n.id = v_neg;

  IF v_estado <> 'enviada' THEN
    v_res := 'ya_respondida';
  ELSIF v_hueco.inicio <= now() THEN
    UPDATE oferta o SET estado = 'vencida', cambiado = now() WHERE o.id = v_id AND o.estado = 'enviada';
    v_res := 'vencida';
  ELSIF NOT p_acepta THEN
    UPDATE oferta o SET estado = 'rechazada', cambiado = now() WHERE o.id = v_id AND o.estado = 'enviada';
    v_res := 'rechazada';
  ELSE
    -- reservar_publico exige 10 dígitos; main puede tener "+52 55 …": se pasan los últimos 10.
    SELECT k.nombre, right(regexp_replace(coalesce(k.telefono, ''), '\D', '', 'g'), 10) INTO v_nombre, v_tel
      FROM cliente k WHERE k.id = v_lista.cliente_id;
    BEGIN
      -- Mismas reglas que una reserva normal (T-020): horario, traslapes, cliente por teléfono.
      SELECT r.cita_id, r.precio_centavos INTO v_cita, v_precio
        FROM reservar_publico(v_slug, v_lista.servicio_id, v_hueco.persona_id, v_hueco.inicio, v_nombre, v_tel) r;
      UPDATE cita c SET origen = 'llenahuecos' WHERE c.id = v_cita;
      v_res := 'aceptada';
    EXCEPTION
      WHEN SQLSTATE 'RS409' OR SQLSTATE 'RS003' THEN v_res := 'perdida';
      WHEN SQLSTATE 'RS004' THEN v_res := 'vencida';
    END;
    -- reservar_publico restaura app.negocio_id al que tenía (el de este negocio).
    IF v_res = 'aceptada' THEN
      UPDATE oferta o SET estado = 'aceptada', cita_id = v_cita, cambiado = now() WHERE o.id = v_id AND o.estado = 'enviada';
      UPDATE hueco h SET estado = 'lleno', cambiado = now() WHERE h.id = v_hueco.id AND h.estado = 'con_candidatos';
      UPDATE lista_espera l SET estado = 'atendida' WHERE l.id = v_lista.id AND l.estado = 'activa';  -- R3
      SELECT s.moneda INTO v_moneda FROM servicio s WHERE s.id = v_lista.servicio_id;
    ELSE
      UPDATE oferta o SET estado = v_res, cambiado = now() WHERE o.id = v_id AND o.estado = 'enviada';
    END IF;
  END IF;

  PERFORM set_config('app.negocio_id', coalesce(v_prev_neg, ''), true);
  RETURN QUERY SELECT v_res, v_neg, v_hueco.id, v_cita, v_lista.servicio_id, v_precio, v_moneda, v_hueco.inicio, v_zona;
END $$;

REVOKE ALL ON FUNCTION anotar_lista_espera(text, uuid, uuid, int[], time, time, date, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION oferta_publica(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION responder_oferta(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION anotar_lista_espera(text, uuid, uuid, int[], time, time, date, text, text) TO app_clientes;
GRANT EXECUTE ON FUNCTION oferta_publica(text) TO app_clientes;
GRANT EXECUTE ON FUNCTION responder_oferta(text, boolean) TO app_clientes;

-- ---------------------------------------------------------------------------
-- Función del dueño (SECURITY INVOKER: corre con el RLS del negocio fijado en app.negocio_id)
-- ---------------------------------------------------------------------------

-- R4–R11, R14, R18: la ÚNICA escritura del llenahuecos al proponer. La API lee (cita + lista), ordena a los
-- candidatos en TS (candidatos.ts, sin IA) y manda la lista ya ordenada con sus textos de plantilla; aquí, en
-- una sola sentencia atómica:
--   1. abre el hueco de esa cita si no existe (UNIQUE cita_cancelada_id → idempotente; solo citas canceladas);
--   2. si el hueco sigue abierto y no tiene oferta viva, crea la oferta del PRIMER candidato que siga activo y
--      que no haya tenido oferta para este hueco (orden = siguiente);
--   3. sin candidatos → hueco 'sin_candidatos'; con oferta → 'con_candidatos'.
-- Dos avisos de la misma cancelación (o dos clics en "otro") no crean dos huecos ni dos ofertas vivas:
-- el UNIQUE del hueco, el candado FOR UPDATE y el índice oferta_viva_por_hueco_uk lo impiden.
-- No se le escribe a nadie aquí: el mensaje al cliente solo sale cuando el dueño dice "avisar".
DROP FUNCTION IF EXISTS proponer_hueco(uuid, uuid[], text[], text[], text[]);
CREATE FUNCTION proponer_hueco(p_cita uuid, p_listas uuid[], p_razones text[], p_textos_dueno text[], p_textos_cliente text[])
RETURNS TABLE (r_hueco uuid, r_oferta uuid, r_nuevo boolean)
LANGUAGE plpgsql VOLATILE
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_cita  cita%ROWTYPE;
  v_h     hueco%ROWTYPE;
  v_nuevo uuid;
  v_o     uuid;
  i       int;
BEGIN
  SELECT * INTO v_cita FROM cita c WHERE c.id = p_cita;     -- RLS: solo del negocio fijado
  IF NOT FOUND OR v_cita.estado <> 'cancelada' THEN
    RETURN;
  END IF;

  INSERT INTO hueco (negocio_id, cita_cancelada_id, persona_id, inicio, fin)
  VALUES (v_cita.negocio_id, v_cita.id, v_cita.persona_id, v_cita.inicio, v_cita.fin)
  ON CONFLICT (cita_cancelada_id) DO NOTHING
  RETURNING id INTO v_nuevo;

  SELECT * INTO v_h FROM hueco h WHERE h.cita_cancelada_id = p_cita FOR UPDATE;
  IF v_h.estado NOT IN ('buscando', 'con_candidatos')
     OR EXISTS (SELECT 1 FROM oferta o WHERE o.hueco_id = v_h.id AND o.estado IN ('propuesta', 'enviada')) THEN
    RETURN QUERY SELECT v_h.id, NULL::uuid, v_nuevo IS NOT NULL;
    RETURN;
  END IF;

  FOR i IN 1 .. coalesce(cardinality(p_listas), 0) LOOP
    INSERT INTO oferta (negocio_id, hueco_id, lista_espera_id, orden, razon, texto_dueno, texto_cliente)
    SELECT v_h.negocio_id, v_h.id, l.id,
           (SELECT coalesce(max(o.orden), 0) + 1 FROM oferta o WHERE o.hueco_id = v_h.id),
           coalesce(p_razones[i], ''), coalesce(p_textos_dueno[i], ''), coalesce(p_textos_cliente[i], '')
      FROM lista_espera l
     WHERE l.id = p_listas[i] AND l.estado = 'activa'
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_o;
    EXIT WHEN v_o IS NOT NULL;
  END LOOP;

  IF v_o IS NOT NULL THEN
    UPDATE hueco h SET estado = 'con_candidatos', cambiado = now() WHERE h.id = v_h.id AND h.estado = 'buscando';
  ELSE
    UPDATE hueco h SET estado = 'sin_candidatos', cambiado = now() WHERE h.id = v_h.id AND h.estado IN ('buscando', 'con_candidatos');
  END IF;
  RETURN QUERY SELECT v_h.id, v_o, v_nuevo IS NOT NULL;
END $$;

REVOKE ALL ON FUNCTION proponer_hueco(uuid, uuid[], text[], text[], text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION proponer_hueco(uuid, uuid[], text[], text[], text[]) TO app_clientes;
