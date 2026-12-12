# Requerimientos — T-046 · Alta dentro del panel (voz o texto, "para después", pendientes y archivos)
**Aprobado por Eddy (12 dic): "hacer todo esto".** Base: T-041 (alta platicada). Formato EARS.
Carril: `apps/panel/src/pendientes/` (nuevo), `apps/panel/src/alta/` (reuso de `archivo.ts`, `LoQueLei.tsx`, `useVozPlatica.ts`),
una línea en `apps/panel/src/app/App.tsx` para montarlo.

## Primera vez
- R1. Cuando el dueño entra al panel por primera vez (demo /pro, /gratis o panel normal), el sistema debe ofrecer terminar de armar su negocio y dejarle elegir **hablando** o **escribiendo**, o "ahora no".
- R2. Cuando el dueño elige "ahora no", el sistema debe guardar todo como pendiente y no volver a ofrecerlo solo.

## Cada pregunta
- R3. El sistema debe mostrar UNA pregunta a la vez, armada palabra por palabra al entrar y al salir (TextoArmado), con su campo o sus opciones y un botón **"Para después"**.
- R4. Cuando el dueño toca "Para después" (o lo dice por voz: "después", "luego", "paso", "no sé"), el sistema debe guardar la pregunta como pendiente y pasar a la siguiente.
- R5. En modo voz, el sistema debe decir la pregunta (voz IQUORA en /pro; en /gratis solo se muestra) y escuchar la respuesta con el navegador; si la voz no se puede abrir, debe seguir por escrito sin error técnico.
- R6. Las preguntas son genéricas por giro (vocabulario del negocio, sin palabras de un giro en el código).

## Pendientes en el panel
- R7. Mientras quede algo pendiente, el panel debe mostrar una partecita discreta ("Te faltan N cosas") que no tape la escena ni el dock.
- R8. Cuando el dueño la toca, toda la pantalla debe cambiar a modo onboarding (entrada y salida animadas) y preguntar SOLO lo pendiente.
- R9. Cuando ya no queda nada, la partecita debe desaparecer.

## Archivos
- R10. Cuando la pregunta necesita un archivo (lista de precios, foto del menú de servicios, logo), el sistema debe abrir una ventana emergente donde se pueda **arrastrar** archivos (escritorio) o **tocar para elegir** (celular).
- R11. El sistema debe revisar tipo y tamaño antes de aceptar (reusa `alta/archivo.ts`) y decirlo en una frase si no se puede.
- R12. En la demo, el archivo se queda en este navegador (nombre y tamaño); fuera de la demo, se manda al Lector (`/alta/archivos`) y, si leyó datos, se muestran con `LoQueLei`. Si el Lector falla, el archivo queda como recibido y se sigue.
- R13. La ventana debe cerrarse con "Listo", "Para después" o Escape, y regresar el foco a donde estaba.

## Calidad
- R14. Sin cards ni cajas pesadas ni círculos decorativos; todo valor visual sale de `estilo/tokens.css`; nada menor a 16 px.
- R15. Accesible con Tab (foco visible, foco atrapado en la ventana) y `prefers-reduced-motion` (solo fundidos).
- R16. Funciona en Safari iPhone (dvh, safe-area, selector de archivos nativo).
- R17. Si `localStorage` falla (modo privado), el sistema debe seguir funcionando en memoria.
- R18. Con `?alta=no` en la liga no se ofrece el onboarding (para capturas y video).

## Criterio de término
- [x] Tests de la lógica (`test/t046-pendientes.test.ts`): saltar, contestar, contar pendientes, archivos, almacenamiento roto.
- [x] `bash init.sh` verde; capturas 390 (webkit) y 1440 (chromium) en `progress/capturas/t046-*`.
