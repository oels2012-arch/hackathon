# Diseño — T-032

## Servidor (`apps/api-clientes/src/plan/`)
- `precios.ts` — catálogo único: compra → líneas (`price_data` en MXN, mensual) y total esperado. El navegador nunca manda montos.
- `firma.ts` — verifica `Stripe-Signature` (`t=…,v1=…`, HMAC-SHA256 de `t.cuerpo`, tolerancia 5 min, comparación en tiempo constante). WebCrypto, sin SDK.
- `pasarela.ts` — puerto `Pasarela` (crear sesión, leer sesión) con implementación `fetch` a la API de Stripe (`ui_mode=embedded_page`, `redirect_on_completion=never`, `mode=subscription`, metadata `negocio_id` + `compra`).
- `almacen.ts` — puerto `AlmacenPlan` (leer, activar idempotente por evento y por sesión de pago, bajar a gratis). Hoy: memoria. Mañana (T-033): Neon con `specs/T-032/migracion-propuesta.sql`.
- `activar.ts` — una sola regla para activar: pagado + monto/moneda esperados + modo prueba + metadata válida. La usan el webhook y la confirmación en pantalla.
- `index.ts` — `crearPlan(deps)` devuelve dos Hono:
  - `plan` (con sesión, pasa por CORS + candado CSRF): `GET /plan`, `POST /plan/pago`, `GET /plan/pago/:sesion`.
  - `stripeWebhook` (sin sesión): `POST /stripe/webhook`. Se registra en `src/index.ts` ANTES de CORS/CSRF (Stripe no manda Origin); su candado es la firma.

## Pantalla (`apps/panel/src/plan/`)
- `abrirPaywall(motivo)` monta un `<Paywall>` en un portal propio (no toca App.tsx). Devuelve una promesa con el plan final.
- Escenas: `planes` (fondo cambia → frase del motivo → 3 tarjetas entran una por una, Pro con estrella) → `pago` (Stripe embebido) → `listo` (estrella que se abre + "Ya eres Pro").
- Íconos SVG propios por beneficio. Tokens de `estilo/tokens.css`. Sin letra < 16 px.
- Config: `VITE_API` (URL de api-clientes) y `VITE_STRIPE_PK` (llave publicable de prueba). Sin llave: la escena de pago lo dice en una frase.
- Vista previa para capturas: `/src/plan/vista-previa.html`.
