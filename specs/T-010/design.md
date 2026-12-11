# Diseño técnico — T-010 Cimientos

- Backend: **api-clientes** (y solo el usuario de BD en interno). api-interna queda para T-060.
- Stack (`docs/stack.md`): Cloudflare Workers + Hono, TypeScript, zod, `@neondatabase/serverless`, vitest. Monorepo con npm workspaces.
  Versiones exactas y APIs: el Implementer las confirma con Context7 antes de escribir código.

## Archivos
```
package.json                    workspaces: apps/*
apps/shared/                    (contrato, sin secretos ni acceso a datos)
  src/entidades.ts              zod: Negocio, Vocabulario, Persona, Lugar, Servicio, Horario, Cliente
  src/errores.ts                ErrorApi { error: { codigo, mensaje, rastreo } } + catálogo de códigos
  src/rutas.ts                  mapa de rutas por producto (método, ruta, entrada, salida, dueño)
  src/vistas.ts                 vistas del panel: agenda, clientes, lista_espera, ventas (+ forma de sus datos)
apps/api-clientes/
  wrangler.jsonc                name deskathon-api-clientes, account_id b6eb66af…9403, observability on
  .dev.vars.example             DATABASE_URL, SESSION_SECRET, DEMO, ORIGENES
  src/index.ts                  arma Hono y monta cajones: base/ (aquí), reservas/ alta/ lector/ panel/ llenahuecos/ (vacíos, con dueño)
  src/base/rastreo.ts           middleware: x-rastreo (genera UUID si falta), lo pone en c.var y en la respuesta
  src/base/errores.ts           onError: ErrorApi, log JSON con rastreo; nunca stack al cliente
  src/base/db.ts                cliente Neon por petición + helper porNegocio(c) que exige negocio_id
  src/base/sesion.ts            cookie firmada (HMAC, SESSION_SECRET) con negocio_id; middleware requiereSesion
  src/base/ia.ts                llamarIA(fn, {timeoutMs, reintentos:2}) con backoff + jitter y circuit breaker por isolate
  src/base/cors.ts              solo ORIGENES (+ localhost en dev)
  src/base/rutas.ts             GET /salud · GET /negocios/:slug (público) · GET /yo · POST /sesion/demo (solo DEMO=1)
  test/                         aislamiento.test.ts · errores.test.ts · ia.test.ts · llaves.test.ts
apps/web, apps/reservas, apps/panel, apps/interno, apps/api-interna
                                README.md (dueño, cuenta, qué va) + wrangler.jsonc con name y account_id correctos;
                                el framework lo instala su dueño (Vite + React, docs/stack.md)
db/clientes/migraciones/0001_base.sql
db/clientes/semilla/0001_ejemplo.sql     idempotente (ON CONFLICT DO NOTHING, ids fijos)
db/roles.sql                    crea app_clientes / app_interno con permiso solo a su base
db/aplicar.mjs                  aplica migraciones y semillas en orden contra DATABASE_URL (rama dev por defecto)
```

## Datos (3NF, generales, todo con negocio_id)
| Tabla | Campos clave |
|---|---|
| negocio | id uuid, slug único, nombre, giro (texto libre), zona_horaria, vocabulario jsonb, creado |
| persona | id, negocio_id, nombre, activo |
| lugar | id, negocio_id, nombre (opcional para negocios con sillas/cabinas) |
| servicio | id, negocio_id, nombre, duracion_min, precio_centavos, moneda |
| persona_servicio | persona_id, servicio_id (quién hace qué) |
| horario | id, negocio_id, persona_id, dia_semana 0–6, abre, cierra |
| cliente | id, negocio_id, nombre, telefono, email, notas |
**Segundo candado (RLS):** todas las tablas con `negocio_id` tienen RLS activado y forzado; política `negocio_id = current_setting('app.negocio_id')::uuid`.
El usuario `app_clientes` no es dueño de las tablas. `porNegocio(c)` abre una transacción que primero hace `set_config('app.negocio_id', …, true)`.
Lo público sin sesión (negocio por slug) pasa por una función `negocio_publico(slug)` SECURITY DEFINER que solo devuelve campos públicos.
Crear un negocio nuevo (T-021) también irá por función SECURITY DEFINER.

Índices B-Tree: `(negocio_id)` en todas; `negocio.slug`. Extensión `btree_gist` habilitada aquí para que T-020 ponga la restricción "citas sin traslapes".
Cada producto crea sus tablas en `db/clientes/migraciones/` con prefijo propio (`02xx_reservas`, `03xx_alta`, `04xx_llenahuecos`).

## Neon
- Proyecto `deskathon-clientes` (steep-flower-06552566): rama `main` (demo) y rama `dev` (desarrollo y pruebas).
- Proyecto `deskathon-interno` (mute-field-35241328): solo el usuario `app_interno` por ahora.
- Usuarios creados por SQL (`db/roles.sql`), no por consola. La prueba R14 usa la cadena de `app_clientes` contra el host de interno y espera rechazo.

## Tokens/componentes del design system
Ninguno (no hay pantalla).

## Riesgos
| Riesgo | Mitigación |
|---|---|
| Un cajón olvida filtrar por negocio | `porNegocio(c)` es la única forma de consultar; test de aislamiento; revisión en cada PR |
| Circuit breaker por isolate (Workers no comparten memoria) | Suficiente para el hackathon; anotar Durable Object para producción |
| Modo demo encendido en público | `DEMO` solo en `.dev.vars` y en el despliegue de la demo; se apaga después del hackathon |
| `btree_gist` no disponible en Neon | Verificar al aplicar 0001; si falla, T-020 usa chequeo en transacción + test |
| Publicar sobre algo existente | Listar Workers de la cuenta antes de `wrangler deploy` |
