# 10 · Motion graphics del panel: qué lo trababa y con qué se arma (T-049, 12 dic)

**Pregunta:** ¿por qué los cambios de sección "se medio traban" y qué tecnología usar para que cada respuesta se arme como un video?

## Qué medimos (Playwright + traza de Chrome; Pixel 7 con CPU 4×, 390 y 1440)
- **Fondo:** 3 degradados radiales de CSS a pantalla completa con colores `@property` en transición de 1.1 s, más un lienzo 2D de partículas. Cada cuadro del cambio **repinta toda la pantalla** (≈ 640–700 eventos de pintura en 2.2 s).
- **Texto armado:** cada palabra y cada letra era un componente de `motion` animado en JS. Una escena montaba cientos → **tarea larga de 70–270 ms** al entrar (CPU 4×) y 400–850 ms de JS en 2.2 s de transición.
- **Escena:** la "persiana" animaba `clip-path` de toda la escena (repinta la escena entera en cada cuadro).
- **Contadores:** `setState` en cada cuadro → React vuelve a pintar el componente 60 veces por segundo.
- **Fuera de este carril:** la primera pregunta crea el `AudioContext` de ElevenLabs dentro del toque: **tarea larga de 300–1 500 ms** en celular lento. Es el tirón más grande que queda (asistente/voz).

## Opciones (peso medido con esbuild, min + gzip)
| Opción | Peso extra | Rendimiento móvil | Calidad de armado |
|---|---|---|---|
| Three.js (escena mínima con un shader) | **≈ 131 KB** | GPU, bien | Igual que un shader propio para un fondo plano |
| Shader WebGL propio (sin librería) | **≈ 2 KB** | GPU, el navegador no repinta nada | Luces + partículas + parallax por sección |
| GSAP + SplitText + DrawSVG (3.15, gratis) | ≈ 33 KB | JS en cada cuadro (hilo principal) | Excelente para timelines |
| motion (ya instalado) | 0 KB | WAAPI en compositor si se anima `transform`/`opacity` | Variantes, resortes, `pathLength` |
| CSS (`@keyframes` + `linear()` de resorte) | 0 KB | Compositor, sin JS | Escalonado por variables `--t` |

## Decisión
1. **Fondo en WebGL propio, sin Three.js:** un triángulo a pantalla completa; el shader pinta base + 3 luces que flotan + polvo de 3 capas. El JS solo cambia 6 colores (viajan por OKLab, ~820 ms) y la posición de las luces por **subsección**. Three.js no aporta nada para un fondo plano y cuesta 65× más.
2. **Una sola librería de timelines: motion** (ya pagada). GSAP no se agrega: 33 KB y corre en el hilo principal, justo lo que se traba.
3. **Lo numeroso va en CSS:** palabras, letras, columnas, barras y renglones se arman con `@keyframes` (solo `transform`/`opacity`) y resortes `linear()` (`--curva-resorte` ≈ 12 % de rebote, `--curva-rebote` ≈ 23 %). Salida con `data-fase="sale"`.
4. **motion solo donde suma:** salida coordinada (AnimatePresence), trazos que se dibujan (`pathLength`) y piezas con resorte, animando `transform` en cadena (va al compositor).
5. **Contadores sin React:** escriben el texto directo en el nodo (curva expo, en pesos enteros).

## Resultado (mismo equipo, misma sesión)
- JS de hilo principal por transición (3 trazas c/u): Citas→Día **420 → 282 ms**, Citas→Config **368 → 295 ms**, Config→Ventas **375 → 273 ms**. Pintura: 32–69 → 26–52 ms. Reposo: 222 → 133 ms de JS cada 2.2 s.
- Peso: **+3.3 KB JS gzip, +1.3 KB CSS gzip**.
- Pendiente: el recálculo de estilo sube ~60 ms en transiciones con mucho texto (cientos de animaciones CSS vivas); si molesta, apagar `animation` al terminar el armado.
