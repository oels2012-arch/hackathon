-- 9001_prueba · SOLO rama dev. Segundo negocio "Uñas Lupita" para probar aislamiento (R10, R10b).
-- aplicar.mjs solo corre semillas 9xxx con --prueba y se niega a hacerlo en main.
-- Idempotente: ids fijos + ON CONFLICT DO NOTHING.

INSERT INTO negocio (id, slug, nombre, giro, dueno_nombre, zona_horaria, vocabulario) VALUES
  ('10000000-0000-4000-8000-000000000002', 'unas-lupita', 'Uñas Lupita', 'uñas',
   'Lupita', 'America/Mexico_City',
   '{"cliente":"clienta","clientes":"clientas","persona":"manicurista","personas":"manicuristas",
     "lugar":"mesa","lugares":"mesas","servicio":"servicio","servicios":"servicios"}')
ON CONFLICT DO NOTHING;

INSERT INTO persona (id, negocio_id, nombre) VALUES
  ('20000000-0000-4000-8000-000000000201', '10000000-0000-4000-8000-000000000002', 'Lupita'),
  ('20000000-0000-4000-8000-000000000202', '10000000-0000-4000-8000-000000000002', 'Karla')
ON CONFLICT DO NOTHING;

INSERT INTO lugar (id, negocio_id, nombre) VALUES
  ('30000000-0000-4000-8000-000000000201', '10000000-0000-4000-8000-000000000002', 'Mesa 1'),
  ('30000000-0000-4000-8000-000000000202', '10000000-0000-4000-8000-000000000002', 'Mesa 2')
ON CONFLICT DO NOTHING;

INSERT INTO servicio (id, negocio_id, nombre, duracion_min, precio_centavos, moneda) VALUES
  ('40000000-0000-4000-8000-000000000201', '10000000-0000-4000-8000-000000000002', 'Manicure',       45, 25000, 'MXN'),
  ('40000000-0000-4000-8000-000000000202', '10000000-0000-4000-8000-000000000002', 'Uñas acrílicas', 90, 45000, 'MXN')
ON CONFLICT DO NOTHING;

INSERT INTO persona_servicio (negocio_id, persona_id, servicio_id) VALUES
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000201', '40000000-0000-4000-8000-000000000201'),
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000201', '40000000-0000-4000-8000-000000000202'),
  ('10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000202', '40000000-0000-4000-8000-000000000201')
ON CONFLICT DO NOTHING;

-- Martes (2) a sábado (6), 11:00–19:00.
INSERT INTO horario (id, negocio_id, persona_id, dia_semana, abre, cierra)
SELECT md5('horario:' || p.id || ':' || d)::uuid, p.negocio_id, p.id, d, '11:00', '19:00'
FROM persona p CROSS JOIN generate_series(2, 6) AS d
WHERE p.negocio_id = '10000000-0000-4000-8000-000000000002'
ON CONFLICT DO NOTHING;

INSERT INTO cliente (id, negocio_id, nombre, telefono) VALUES
  ('60000000-0000-4000-8000-000000000201', '10000000-0000-4000-8000-000000000002', 'Daniela Ortiz',    '+52 55 5502 0001'),
  ('60000000-0000-4000-8000-000000000202', '10000000-0000-4000-8000-000000000002', 'Valeria Castillo', '+52 55 5502 0002'),
  ('60000000-0000-4000-8000-000000000203', '10000000-0000-4000-8000-000000000002', 'Ximena Vargas',    '+52 55 5502 0003')
ON CONFLICT DO NOTHING;
