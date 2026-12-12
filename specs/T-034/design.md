# T-034 — Diseño

## API (apps/api-clientes/src/conexiones/)
| Ruta | Acceso | Qué hace |
|---|---|---|
| `GET /conexiones` | dueño | Estado de whatsapp e instagram del negocio de la sesión. Si alguna está "conectando", le pregunta a Composio y actualiza. |
| `POST /conexiones/:app/iniciar` | dueño | Pide la liga a Composio (`POST /api/v3.1/connected_accounts/link`). Devuelve `{ app, liga, vence }`. Guarda "conectando" + `connected_account_id`. |

- `user_id` en Composio = `negocioId` de la cookie. Nunca viene del cuerpo ni de la URL.
- Puertos: `AlmacenConexiones` (hoy en memoria, separado por negocio) y `ClienteComposio` (fetch con `x-api-key`; en pruebas, uno falso).
- Variables: `COMPOSIO_API_KEY` (secreto), `COMPOSIO_AUTH_WHATSAPP`, `COMPOSIO_AUTH_INSTAGRAM` (ids `ac_...`, no secretos), `PANEL_URL` (vuelta).
- Registro: una línea `app.route('/', conexiones)` en `src/index.ts` (no es `src/base/`).
- Las rutas aún no están en `apps/shared/src/rutas.ts` (eso pide el sí de los dos). Esquemas locales en `conexiones/esquemas.ts`.
- Sin llave o con Composio caído: 503 con mensaje propio (se usa el código `IA_NO_DISPONIBLE` porque el catálogo compartido no tiene uno genérico de "servicio externo"; agregarlo a shared pide el sí de los dos).
- Migración propuesta para infraestructura: `migracion-propuesta.sql` (tabla `conexion` con RLS por negocio).

## Panel (apps/panel/src/conexiones/)
- `Conexiones.tsx`: desplegable (botón con ícono de enchufe → lista animada). Cada fila: ícono gráfico de la app,
  nombre, estado y una acción ("Conectar", loader "Conectando…", ✓ "Conectado", "Intentar de nuevo").
- WhatsApp usa `--tono-ventas`; Instagram un degradado `--tono-clientes → --tono-alerta → --tono-espera`. Sin colores sueltos.
- `fuente.ts`: `api` (fetch con cookie) y `ejemplo` (simula el viaje en ~1.6 s para la demo y las capturas).
- Al volver con `?conexion=<app>` refresca el estado y abre el desplegable.
- `demo.html`: página suelta para verlo y capturarlo sin tocar `App.tsx` (lo monta la sesión de Panel/Configuración).
