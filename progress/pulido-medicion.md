# Pulido final del panel · medición de trabones (12 dic)

**Cómo se midió.** Build de producción (`vite build`) servido en local, Chromium de Playwright, `/pro?alta=no`, voz de
ElevenLabs bloqueada. En la página: contador de cuadros con `requestAnimationFrame` (cuadro perdido = cada 16.7 ms de
más) + `PerformanceObserver('longtask')` (tareas >50 ms). 3 s por momento. Escritorio 1440×900 sin freno; iPhone
390×844 con la CPU frenada ×4 (simula un celular). Antes = `main` (2f03b49); después = esta rama.
Se corrieron 4 rondas de cada uno; se tomó la **mediana** de las rondas válidas (3 antes / 2 después). Las otras
rondas salieron trabadas a 30 cuadros/s parejo en TODO (también en reposo y también en el build de antes): era la
máquina, no el panel, y se descartaron.
Para buscar las causas: perfil de CPU (CDP `Profiler`) y traza del hilo principal (`Tracing`).

## Resultado (mediana, antes → después)

| Momento | Cuadros perdidos | Peor cuadro (ms) | Tareas >50 ms | ms en tareas largas |
|---|---|---|---|---|
| 1440 · reposo (orbe solo) | 0 → 0 | 17 → 17 | 0 → 0 | 0 → 0 |
| 1440 · abrir Citas | 1 → 1 | 33 → 33 | 0 → 0 | 0 → 0 |
| 1440 · Citas→Ventas | 0 → 0 | 17 → 17 | 0 → 0 | 0 → 0 |
| 1440 · Ventas→Configuración | 0 → 0 | 17 → 17 | 0 → 0 | 0 → 0 |
| 1440 · "¿Cuál es mi margen?" | **7 → 0** | **133 → 17** | **1 → 0** | **146 → 0** |
| 1440 · "¿Qué citas hay hoy?" | 0 → 0 | 17 → 17 | 0 → 0 | 0 → 0 |
| 1440 · "Sube el corte a 250" | 0 → 0 | 17 → 17 | 0 → 0 | 0 → 0 |
| 390 cpu×4 · reposo (orbe solo) | 0 → 0 | 17 → 17 | 0 → 0 | 0 → 0 |
| 390 cpu×4 · abrir Citas | 11 → 9 | 167 → 142 | 1 → 1 | 128 → 114 |
| 390 cpu×4 · Citas→Ventas | 4 → 3.5 | 50 → 50 | 0 → 0 | 0 → 0 |
| 390 cpu×4 · Ventas→Configuración | 0 → 0 | 17 → 17 | 0 → 0 | 0 → 0 |
| 390 cpu×4 · "¿Cuál es mi margen?" | 8 → 7 | 133 → 133 | 1 → 2 | 127 → 144 |
| 390 cpu×4 · "¿Qué citas hay hoy?" | 2 → 2 | 50 → 50 | 1 → 0 | 50 → 0 |
| 390 cpu×4 · "Sube el corte a 250" | 5 → 5.5 | 83 → 92 | 1 → 1 | 86 → 92 |
| **Total del recorrido** | **38 → 28** | | **5 → 4** | **537 → 349** |

Perfil de CPU (390, CPU ×4, 2.5 s después de cada acción) — lo que más pesaba y quedó:

| Causa | Antes | Después |
|---|---|---|
| El orbe midiendo su lugar en cada cuadro (`getBoundingClientRect` → layout forzado) | 94–113 ms | ~10 ms |
| El fondo leyendo colores en el mismo commit de React (`getComputedStyle` → estilos forzados) | 41–76 ms | <1 ms |
| Crear el `AudioContext` en el Enter de la primera pregunta | 91 ms (una tarea) | 0 en el Enter (se crea al tocar la caja) |
| `Intl.NumberFormat` nuevo por cada cifra | 15–21 ms | solo la 1.ª vez |

## Qué se cambió
- **Orbe** (`orbe/OrbeParticulas.tsx`): mide su lugar cada 8 cuadros y su tamaño con `ResizeObserver` (no en cada
  cuadro); el cursor encima por eventos; **se pausa** si la pestaña no se ve o el orbe está fuera de pantalla; lee sus
  colores en el primer cuadro y no al montar.
- **Fondo** (`app/Fondo.tsx`): el cambio de color de sección se lee en el siguiente cuadro.
- **Audio** (`voz/desbloquear.ts` + `App.tsx`): el `AudioContext` se crea al primer toque/tecla sobre la caja de
  escribir, el micrófono o el orbe (sigue siendo gesto: Safari deja sonar). Tocar una sección no paga ese costo.
- **Cifras** (`palabras.ts`, `voz/respuestas.ts`): formateadores de dinero/números guardados y reusados.
- **Vidrios apilados** (`estilo/marco.css`, `edicion/edicion.css`): la barra de escribir y el aviso dentro del pie, el
  disco de la rueda de secciones y la ventana de edición ya no llevan su propio desenfoque (ya estaban sobre otro
  vidrio): mismo look, la mitad de desenfoques recalculándose con el fondo en movimiento.

## Lo que NO quedó resuelto / no se pudo medir
- 390 con CPU ×4: al abrir una respuesta sigue habiendo **una** tarea de ~100–140 ms (React arma la respuesta + el
  primer layout). En un iPhone real eso es ~30 ms. No se tocó: sería partir el armado de la respuesta.
- "Abrir Citas" la primera vez (~114 ms con CPU ×4): es montar la primera escena.
- El costo del **compositor/GPU** (desenfoques, halo `drop-shadow` del orbe al hablar) no se puede medir en Chromium
  sin pantalla: sus cuadros no se frenan por eso. Se quitaron los desenfoques repetidos; el halo del orbe se dejó
  (es el "brilla al hablar" que pidió Eddy). Si en el iPhone real se sigue sintiendo, ese es el siguiente candidato.
- No se midió en Safari/WebKit ni en un iPhone de verdad.

Scripts (scratchpad de la sesión, no versionados): `medir.mjs`, `perfil2.mjs`, `traza*.mjs`, `casos.mjs`.
