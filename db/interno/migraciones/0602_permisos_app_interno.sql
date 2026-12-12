-- 0602 · Permisos de app_interno (usuario de api-interna). 0601 creó las tablas pero no le dio acceso.
-- Mínimo necesario: leer las tres tablas, registrar eventos/negocios y recalcular metrica_dia.
-- Sin DELETE en evento ni negocio_registrado (la bitácora no se borra). Idempotente.
GRANT SELECT, INSERT ON evento TO app_interno;
GRANT SELECT, INSERT, UPDATE ON negocio_registrado TO app_interno;
GRANT SELECT, INSERT, UPDATE, DELETE ON metrica_dia TO app_interno;
