-- 0401_lista_espera_ejemplo · T-040 lista de espera de ejemplo en "El Güero Barbería" (R22).
-- Idempotente: ids fijos + ON CONFLICT DO NOTHING. Usa los ids fijos de 0001_ejemplo de main (no crea clientes).
-- Al cancelar Juan Carlos su corte de las 4 pm de hoy con Toño (semilla 0201), el aviso debe decir
-- "Luis puede a las 4, ¿le aviso?". Los otros dos entran pero no le ganan a Luis:
--   Luis Fernando Gómez · Corte (30) · con Toño  · hoy 15:00–18:00 → centro 16:30, a 30 min de las 4, llena el hueco
--   Miguel Ángel Torres · Barba (20) · quien sea · 15:00–18:00     → misma distancia, pero llena menos el hueco
--     (en main Toño no hace Barba, por eso "quien sea")
--   Jorge Morales       · Corte (30) · quien sea · 10:00–20:00     → centro 15:00, a 60 min de las 4

SELECT set_config('app.negocio_id', '10000000-0000-4000-8000-000000000001', false);

WITH base AS (
  SELECT n.id AS negocio_id, (now() AT TIME ZONE n.zona_horaria)::date AS hoy
    FROM negocio n WHERE n.id = '10000000-0000-4000-8000-000000000001'
), datos(id, cliente, servicio, persona, solo_hoy, desde, hasta, antiguedad_dias) AS (VALUES
  ('e0401000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000004', '40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', true,  time '15:00', time '18:00', 3),
  ('e0401000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000002', NULL,                                   false, time '15:00', time '18:00', 2),
  ('e0401000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000007', '40000000-0000-4000-8000-000000000001', NULL,                                   false, time '10:00', time '20:00', 1)
)
INSERT INTO lista_espera (id, negocio_id, cliente_id, servicio_id, persona_id, dias_semana, hora_desde, hora_hasta,
                          hasta_fecha, creado)
SELECT d.id::uuid, b.negocio_id, c.id, s.id, p.id,
       CASE WHEN d.solo_hoy THEN ARRAY[extract(dow FROM b.hoy)::int] ELSE '{0,1,2,3,4,5,6}'::int[] END,
       d.desde, d.hasta,
       CASE WHEN d.solo_hoy THEN b.hoy END,
       now() - make_interval(days => d.antiguedad_dias)
  FROM datos d
  JOIN base b ON true
  JOIN cliente c  ON c.negocio_id = b.negocio_id AND c.id = d.cliente::uuid
  JOIN servicio s ON s.negocio_id = b.negocio_id AND s.id = d.servicio::uuid
  LEFT JOIN persona p ON p.negocio_id = b.negocio_id AND p.id = d.persona::uuid
 WHERE d.persona IS NULL OR p.id IS NOT NULL
ON CONFLICT DO NOTHING;

RESET app.negocio_id;
