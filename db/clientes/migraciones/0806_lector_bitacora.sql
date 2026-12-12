-- 0806_lector_bitacora · T-012 R11: liga cada lectura del Lector con su archivo. Idempotente. Requiere 0301 y 0701.
--
-- ia_ejecucion.archivo_id = el archivo que se mandó a leer (solo el id; nunca texto del archivo, R10).
-- SIN llave foránea a propósito: la bitácora se escribe en segundo plano y la fila de `archivo` se crea DESPUÉS de
-- leer (alta_registrar_archivo), así que la bitácora puede llegar primero. Un id que no exista no da acceso a nada:
-- la fila sigue amarrada a su negocio por RLS.
-- Con esto, cuando el dueño confirma (sí) o corrige/descarta (no) lo que propuso un archivo, la API marca `aceptado`
-- en las filas `ok` del Lector de ESE archivo (permiso UPDATE (aceptado) de 0701, política ia_ejecucion_marcar).

ALTER TABLE ia_ejecucion ADD COLUMN IF NOT EXISTS archivo_id uuid;
ALTER TABLE ia_ejecucion DROP CONSTRAINT IF EXISTS ia_ejecucion_archivo_ck;
ALTER TABLE ia_ejecucion ADD CONSTRAINT ia_ejecucion_archivo_ck CHECK (archivo_id IS NULL OR producto = 'lector');
CREATE INDEX IF NOT EXISTS ia_ejecucion_archivo_idx ON ia_ejecucion (archivo_id) WHERE archivo_id IS NOT NULL;

-- La app anota la columna al insertar (GRANT INSERT de 0701 es de toda la tabla: incluye columnas nuevas).
-- Se repite el permiso por si acaso; UPDATE sigue siendo solo de `aceptado`.
GRANT SELECT, INSERT ON ia_ejecucion TO app_clientes;
