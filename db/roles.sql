-- roles.sql · Usuario de aplicación con permiso SOLO a su base (R13).
-- Plantilla: db/roles.mjs reemplaza {{ROL}} y la corre como dueño en cada base/rama:
--   deskathon-clientes (ramas dev y main) -> app_clientes
--   deskathon-interno  (rama main)        -> app_interno
-- La contraseña NO vive aquí: roles.mjs la genera aleatoria y la guarda en
-- ~/.deskathon-secretos/ (fuera del repo) con ALTER ROLE ... PASSWORD.
-- En Neon los roles creados por SQL son por rama: hay que correrlo en cada rama.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '{{ROL}}') THEN
    CREATE ROLE {{ROL}} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
      CONNECTION LIMIT 50;
  END IF;
END
$$;

-- Nadie entra a esta base "por default"; solo el dueño y el usuario de la app.
DO $$
BEGIN
  EXECUTE format('REVOKE ALL ON DATABASE %I FROM PUBLIC', current_database());
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO {{ROL}}', current_database());
END
$$;

-- Puede usar el esquema, pero no crear objetos (no es dueño de nada).
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO {{ROL}};
