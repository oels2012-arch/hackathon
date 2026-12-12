# Tareas — T-046
1. [x] `pendientes/preguntas.ts` (guion fijo, genérico por giro) + `pendientes/estado.ts` (lógica pura + localStorage con try/catch).
2. [x] Tests `test/t046-pendientes.test.ts`.
3. [x] `useVozPlatica`: opción `boca` (en /gratis solo oído) y `paciencia` (no cortar la voz mientras la ventana de archivos está abierta).
4. [x] `pendientes/ModoAlta.tsx` (pantalla completa: elegir voz/texto, pregunta con "Para después", cierre) y `pendientes/VentanaArchivos.tsx` (arrastrar / tocar para elegir).
5. [x] `pendientes/AltaEnPanel.tsx` (oferta de primera vez + aviso discreto de pendientes) y montarlo en `App.tsx` (una línea).
6. [x] Capturas Playwright 390 webkit / 1440 chromium en `progress/capturas/t046-*`.
7. [x] `bash init.sh` verde; commit en la rama (sin push ni deploy).

Nota: no requiere cambios ni publicación de api-clientes (en demo todo vive en el navegador; fuera de demo usa `/alta/archivos`, que ya existe).
