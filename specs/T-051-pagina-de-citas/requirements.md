# Requerimientos — T-051 · Configuración → Tu página de citas
**Aprobado por Eddy (12 dic).** Formato EARS. Carril: `apps/panel/src/paginaCitas/` (nuevo), una rama en
`app/App.tsx` (`elegirOpcion`), `app/acciones.ts` + `app/useCerebro.ts` (abrir por voz/texto), `estilo/tokens.css` (2 tokens del QR).

## Abrir
- R1. Cuando el dueño toca "Página de reservas" en Configuración, el sistema debe abrir "Tu página de citas" en el lugar de la escena (Gratis y Pro, sin paywall).
- R2. Cuando el dueño pide por voz o texto la liga, el link, el enlace o el QR, el sistema debe abrir la misma pantalla.
- R3. Cuando el dueño toca "← Configuración" o pulsa Escape, el sistema debe desarmar la pantalla (salida animada) y regresar a las opciones.

## Contenido (de lo general a lo particular)
- R4. El sistema debe mostrar la liga `${RESERVAS}/negocios/<slug>` en grande (slug de `slugDeLaLiga()`), con "Copiar liga" y "Ver mi página" (pestaña nueva).
- R5. Cuando el dueño copia, el sistema debe usar `navigator.clipboard` con respaldo (textarea + execCommand) y confirmar "Copiada" sin `alert()`; si no se pudo, decirlo en una línea.
- R6. El sistema debe dibujar el QR de la liga en el navegador (librería `uqr`) y, con "Descargar QR", bajar un PNG de 1024 px `qr-<slug>.png` en tinta oscura sobre blanco (igual de día y de noche).
- R7. El sistema debe mostrar un fragmento HTML `<a href target="_blank" rel="noopener" style>Reservar cita</a>` con colores de marca en literal, su vista previa y "Copiar código". La liga y el texto van escapados; solo se aceptan ligas http(s). Sin iframe y sin tocar `apps/reservas/public/_headers`.
- R8. El sistema debe mostrar tres pasos de una línea con ícono: Instagram, Google Maps, WhatsApp Business.

## Calidad
- R9. Sin cards; todo valor visual de `estilo/tokens.css`; nada menor a 16 px; sin scroll horizontal en 390.
- R10. Accesible con Tab (foco visible; el título recibe el foco al abrir) y `prefers-reduced-motion` (solo fundidos).
