# T-022 · Diseño

**Reservas (`apps/reservas`)** — reemplaza el flujo de `pantallas/Reservar.tsx` por pasos: `Calendario → Horas → Pregunta(1..4) → Confirmar → Listo`.
- Días con lugar: `GET /negocios/:slug/disponibilidad?fecha=…&servicio=<más común>` por día visible (máx. 14 días hacia adelante, en paralelo, con caché). Sin cambios en la API.
- Servicios que caben: misma ruta por servicio para el día elegido; se muestran solo los que tienen esa hora.
- Preguntas salen del vocabulario del negocio (`negocio_publico`): "barbero/estilista/doctora…". Saltos de R4.
- Apartar: `POST /negocios/:slug/citas` (igual que hoy). 409 → R6.

**Panel demo (`apps/panel`)** — al cargar /pro o /gratis con la sesión de ejemplo, `GET /citas` (ya existe, con sesión) y se mezclan con los datos de ejemplo en `crearDatos` (marca `nueva: true`, origen "tu página"). Si la API falla, se queda solo con ejemplo (nunca se rompe).

Sin migraciones nuevas. Carril: `apps/reservas/src/`, `apps/panel/src/datos/` + donde se arme la fuente en `App.tsx`.
