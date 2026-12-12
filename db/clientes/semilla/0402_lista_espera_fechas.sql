-- 0402_lista_espera_fechas · Renueva las fechas del ejemplo de El Güero (semillas 0201 y 0401) que ya vencieron.
-- NO edita 0201/0401 (ya aplicadas: cambiarlas detiene el aplicador). Corre como dueño (se salta el RLS).
-- Idempotente: todo se calcula desde now() en la zona del negocio (America/Mexico_City). Correrla dos veces el
-- mismo día deja lo mismo; correrla otro día (node aplicar.mjs --forzar-semillas) las vuelve a poner vigentes.
--
-- 1. Citas de ejemplo a0201000-…-00000000000{1..6}: SOLO las que quedaron en un día ANTERIOR a hoy se mueven a
--    hoy / mañana a su hora de siempre (ver 0201) y vuelven a 'confirmada', para que el panel tenga citas de hoy y de
--    mañana y la demo de "Carlos cancela las 4 pm" se pueda repetir. Su hueco viejo (y sus ofertas) se borra: si no,
--    hueco_cita_uk impediría el nuevo al cancelar. La venta automática de una que estaba 'atendida' la quita el
--    trigger de 0502. No se mueve una cita si chocaría con otra cita confirmada real de esa persona o de su silla
--    (cita_lugar_sin_traslape de 0502; se salta).
--    Las de hoy o futuras NO se tocan (no deshace una demo en curso).
-- 2. Lista de espera e0401000-…-00000000000{1..3}: vuelve a 'activa', con la misma antigüedad relativa (orden de
--    llegada), y Luis (que pedía "solo hoy") queda vigente unos días: todos los días hasta hoy + 3.
--    No se reactiva si ese cliente ya tiene otra fila activa para el mismo servicio y persona.

SELECT set_config('app.negocio_id', '10000000-0000-4000-8000-000000000001', true);

-- 1 · Citas ------------------------------------------------------------------------------------------------------
CREATE TEMP TABLE _demo_cita ON COMMIT DROP AS
WITH base AS (
  SELECT n.id AS negocio_id, n.zona_horaria AS zona, date_trunc('day', now() AT TIME ZONE n.zona_horaria) AS hoy_local
    FROM negocio n WHERE n.id = '10000000-0000-4000-8000-000000000001'
), datos (id, dia, hora) AS (VALUES
  ('a0201000-0000-4000-8000-000000000001'::uuid, 0, 16.0),
  ('a0201000-0000-4000-8000-000000000002'::uuid, 0, 11.0),
  ('a0201000-0000-4000-8000-000000000003'::uuid, 0, 16.0),
  ('a0201000-0000-4000-8000-000000000004'::uuid, 1, 10.0),
  ('a0201000-0000-4000-8000-000000000005'::uuid, 1, 13.0),
  ('a0201000-0000-4000-8000-000000000006'::uuid, 1, 17.0)
)
SELECT c.id, c.persona_id, c.lugar_id,
       (b.hoy_local + make_interval(days => d.dia, mins => (d.hora * 60)::int)) AT TIME ZONE b.zona AS inicio,
       (b.hoy_local + make_interval(days => d.dia, mins => (d.hora * 60)::int + s.duracion_min)) AT TIME ZONE b.zona AS fin
  FROM datos d
  JOIN base b ON true
  JOIN cita c ON c.id = d.id AND c.negocio_id = b.negocio_id
  JOIN servicio s ON s.id = c.servicio_id AND s.negocio_id = b.negocio_id
 WHERE c.inicio < b.hoy_local AT TIME ZONE b.zona;          -- solo las que quedaron en el pasado

DELETE FROM _demo_cita m                                    -- no pisar una cita confirmada real
 WHERE EXISTS (SELECT 1 FROM cita o
                WHERE o.persona_id = m.persona_id AND o.estado = 'confirmada'
                  AND o.id NOT IN (SELECT id FROM _demo_cita)
                  AND tstzrange(o.inicio, o.fin, '[)') && tstzrange(m.inicio, m.fin, '[)'));

DELETE FROM _demo_cita m                                    -- ni una silla ocupada (cita_lugar_sin_traslape)
 WHERE m.lugar_id IS NOT NULL
   AND EXISTS (SELECT 1 FROM cita o
                WHERE o.lugar_id = m.lugar_id AND o.estado = 'confirmada'
                  AND o.id NOT IN (SELECT id FROM _demo_cita)
                  AND tstzrange(o.inicio, o.fin, '[)') && tstzrange(m.inicio, m.fin, '[)'));

DELETE FROM hueco h USING _demo_cita m WHERE h.cita_cancelada_id = m.id;   -- sus ofertas se van en cascada

UPDATE cita c
   SET inicio = m.inicio, fin = m.fin, estado = 'confirmada',
       cancelada_en = NULL, cancelada_por = NULL, reagendada_a = NULL
  FROM _demo_cita m
 WHERE c.id = m.id;

-- 2 · Lista de espera --------------------------------------------------------------------------------------------
WITH base AS (
  SELECT n.id AS negocio_id, (now() AT TIME ZONE n.zona_horaria)::date AS hoy
    FROM negocio n WHERE n.id = '10000000-0000-4000-8000-000000000001'
), datos (id, unos_dias, antiguedad_dias) AS (VALUES
  ('e0401000-0000-4000-8000-000000000001'::uuid, true,  3),   -- Luis: antes "solo hoy"
  ('e0401000-0000-4000-8000-000000000002'::uuid, false, 2),
  ('e0401000-0000-4000-8000-000000000003'::uuid, false, 1)
)
UPDATE lista_espera l
   SET estado = 'activa',
       dias_semana = CASE WHEN d.unos_dias THEN '{0,1,2,3,4,5,6}'::int[] ELSE l.dias_semana END,
       hasta_fecha = CASE WHEN d.unos_dias THEN b.hoy + 3 ELSE NULL END,
       creado = now() - make_interval(days => d.antiguedad_dias)
  FROM datos d, base b
 WHERE l.id = d.id AND l.negocio_id = b.negocio_id
   AND NOT EXISTS (SELECT 1 FROM lista_espera o
                    WHERE o.negocio_id = l.negocio_id AND o.id <> l.id AND o.estado = 'activa'
                      AND o.cliente_id = l.cliente_id AND o.servicio_id = l.servicio_id
                      AND o.persona_id IS NOT DISTINCT FROM l.persona_id);
