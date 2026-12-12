-- 0201_citas_ejemplo · Citas de ejemplo de "El Güero Barbería" (hoy y mañana, hora del negocio). Va en dev y en main.
-- Idempotente: ids fijos + ON CONFLICT DO NOTHING (si se vuelve a correr otro día, no mueve las que ya están).
-- Corre como dueño (se salta el RLS). Usa los ids fijos de 0001_ejemplo; NO agrega clientes (los conteos de
-- db/pruebas.mjs no cambian).
--
-- Ids fijos: citas a0201000-0000-4000-8000-00000000000{1..6}. Tokens de cancelar "demo-*" (para el video y las pruebas).
--   1  hoy 16:00     Toño  Corte          Juan Carlos Ramírez   demo-carlos-corte-4pm   (la que se cancela en el video)
--   2  hoy 11:00     Toño  Corte + barba  José Luis Hernández   demo-hoy-jose
--   3  hoy 16:00     Memo  Corte          Miguel Ángel Torres   demo-hoy-miguel
--   4  mañana 10:00  Toño  Corte          Ricardo Sánchez       demo-man-ricardo
--   5  mañana 13:00  Memo  Corte + barba  Juan Carlos Ramírez   demo-man-carlos
--   6  mañana 17:00  Toño  Corte          Alejandro Flores      demo-man-alejandro
-- (Mismas filas que la 0201 de prueba de la rama t-102-sql, para que 0401/0501 encajen encima.)

WITH base AS (
  SELECT n.id AS negocio_id, n.zona_horaria AS zona, date_trunc('day', now() AT TIME ZONE n.zona_horaria) AS hoy_local
    FROM negocio n WHERE n.id = '10000000-0000-4000-8000-000000000001'
), datos (id, dia, hora, persona_id, servicio_id, cliente_id, token) AS (VALUES
  ('a0201000-0000-4000-8000-000000000001', 0, 16.0, '20000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 'demo-carlos-corte-4pm'),
  ('a0201000-0000-4000-8000-000000000002', 0, 11.0, '20000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000001', 'demo-hoy-jose'),
  ('a0201000-0000-4000-8000-000000000003', 0, 16.0, '20000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', 'demo-hoy-miguel'),
  ('a0201000-0000-4000-8000-000000000004', 1, 10.0, '20000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000005', 'demo-man-ricardo'),
  ('a0201000-0000-4000-8000-000000000005', 1, 13.0, '20000000-0000-4000-8000-000000000003', '40000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000002', 'demo-man-carlos'),
  ('a0201000-0000-4000-8000-000000000006', 1, 17.0, '20000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000006', 'demo-man-alejandro')
)
INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, estado, origen, token_cancelar, precio_centavos)
SELECT d.id::uuid, b.negocio_id, d.persona_id::uuid, s.id, d.cliente_id::uuid,
       (b.hoy_local + make_interval(days => d.dia, mins => (d.hora * 60)::int)) AT TIME ZONE b.zona,
       (b.hoy_local + make_interval(days => d.dia, mins => (d.hora * 60)::int + s.duracion_min)) AT TIME ZONE b.zona,
       'confirmada', 'web', d.token, s.precio_centavos
  FROM datos d
  JOIN base b ON true
  JOIN servicio s ON s.id = d.servicio_id::uuid AND s.negocio_id = b.negocio_id
ON CONFLICT DO NOTHING;
