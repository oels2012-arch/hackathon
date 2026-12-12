-- 0807 · Revisión de seguridad (12 dic). La sesión de demostración (POST /sesion/demo, abierta a cualquiera con
-- DEMO=1) ve la agenda y la lista de espera del negocio de ejemplo. Como "mismo teléfono = mismo cliente" respeta
-- el nombre que ya había, apartar o anotarse con el teléfono de alguien y un nombre inventado mostraba el nombre
-- real (y abría su ficha). La API llama esta revisión en el mismo lote, antes de apartar o anotar: solo en el
-- negocio de ejemplo, si el teléfono ya es de un cliente con otro nombre, falla con RS007 sin decir de quién es.
-- Fuera de la demo no hace nada. "Agregar cliente" no la usa: en la demo ya responde sin revelar (T-022).
CREATE OR REPLACE FUNCTION demo_revisar_telefono(p_slug text, p_nombre text, p_telefono text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_prev   text := current_setting('app.negocio_id', true);
  v_neg    uuid;
  v_tel    text := right(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), 10);
  v_nombre text;
BEGIN
  IF p_slug IS DISTINCT FROM 'el-guero-barberia' OR length(v_tel) <> 10 THEN
    RETURN true;
  END IF;
  SELECT n.id INTO v_neg FROM public.negocio n WHERE n.slug = p_slug;
  IF v_neg IS NULL THEN
    RETURN true;
  END IF;
  PERFORM set_config('app.negocio_id', v_neg::text, true);
  SELECT c.nombre INTO v_nombre
    FROM public.cliente c
   WHERE c.negocio_id = v_neg AND right(regexp_replace(coalesce(c.telefono, ''), '\D', '', 'g'), 10) = v_tel
   ORDER BY c.creado, c.id LIMIT 1;
  PERFORM set_config('app.negocio_id', coalesce(v_prev, ''), true);
  IF v_nombre IS NOT NULL
     AND lower(regexp_replace(btrim(v_nombre), '\s+', ' ', 'g')) <> lower(regexp_replace(btrim(coalesce(p_nombre, '')), '\s+', ' ', 'g')) THEN
    RAISE EXCEPTION 'telefono de otro cliente' USING ERRCODE = 'RS007';
  END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION demo_revisar_telefono(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION demo_revisar_telefono(text, text, text) TO app_clientes;
