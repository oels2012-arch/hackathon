-- 0603 · Revisor (mínimo privilegio): ninguna ruta borra metrica_dia; la reconstrucción se corre como dueño.
REVOKE DELETE ON metrica_dia FROM app_interno;
