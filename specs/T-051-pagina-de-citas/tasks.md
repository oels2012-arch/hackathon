# Tareas — T-051 · Tu página de citas
- [x] `paginaCitas/liga.ts`: `ligaDeCitas`, `escaparHtml`, `fragmentoBoton` (solo http/https), `matrizQr`/`caminoQr` (uqr 0.1.3), `nombreArchivoQr`.
- [x] `paginaCitas/PaginaCitas.tsx` + `paginaCitas.css`: liga, QR + PNG, botón web + vista previa, 3 pasos; entrada en escalera y salida con `data-fase`.
- [x] `App.tsx`: estado `paginaCitas`; la opción 'reservas' la abre; se cierra al cambiar de escena, con respuesta del asistente o con Esc.
- [x] `acciones.ts` (`abrir: 'pagina-citas'`) + `useCerebro.ts` (`abrirPaginaCitas` en `procesar` y `mostrarSolo`).
- [x] Tokens `--qr-tinta` / `--qr-papel`.
- [x] Pruebas `test/t051-pagina-citas.test.ts` (liga, escape del fragmento, QR, voz → abrir).
- [x] Capturas WebKit 390 y Chromium 1440, /pro y /gratis (`progress/capturas/t051-*`); el QR descargado, leído con jsQR, da la liga.
