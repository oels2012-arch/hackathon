# 03 · Animación de elementos: qué comunica, cómo se siente y cómo no caer en lo genérico

> Para el hackathon: web con scrollytelling + paneles SaaS. La idea central es que cada movimiento tiene que responder "¿qué le estoy diciendo a la persona?". Si no dice nada, sobra.

## Hallazgos clave

- **La mayoría de las animaciones de UI vive entre 100 y 500 ms.** NN/g recomienda buscar la duración más corta que no se sienta brusca; es mucho más común pasarse de largo que quedarse corto. Feedback simple (checkbox, toggle) ≈ 100 ms; modales y cambios grandes ≈ 200–300 ms; 400 ms ya es "muy lento" y solo para movimientos grandes en pantallas grandes.
- **Emil Kowalski: casi todo por debajo de 300 ms y con ease-out.** El ease-out arranca rápido y frena al final: se siente que la interfaz respondió al instante. Ease-in en UI se siente lento porque retrasa justo el momento que la persona está viendo.
- **Lo que se repite muchas veces al día, se anima poco o nada.** Atajos de teclado, cambios de pestaña en un dashboard, filtros: si una persona lo ve 200 veces, una entrada de 500 ms se vuelve castigo.
- **La salida suele ser más rápida que la entrada** (≈ 60–80 % de la duración de entrada). Cuando algo se va, la persona ya decidió; no hay que hacerla esperar. Material usa "decelerate" (ease-out) para entrar y "accelerate" (ease-in) para salir.
- **IBM Carbon separa dos modos:** *productivo* (rápido, sutil, para tareas: tablas, formularios, menús) y *expresivo* (más lento y notorio, para momentos importantes: un hero, una confirmación de logro). Tokens de duración: 70, 110, 150, 240, 400 y 700 ms. Curvas: productiva `cubic-bezier(0.2, 0, 0.38, 0.9)`, expresiva `cubic-bezier(0.4, 0.14, 0.3, 1)`.
- **Más distancia o más tamaño = más tiempo** (Carbon). Un tooltip que aparece a 4 px no necesita lo mismo que un panel que cruza media pantalla.
- **Apple HIG:** el movimiento debe apoyar la experiencia sin opacarla, y cuando la persona activa "Reducir movimiento" hay que minimizarlo o quitarlo. Las animaciones personalizadas NO se adaptan solas: tú las tienes que cambiar.
- **Movimiento con propósito (Val Head, Rachel Nabors):** la animación sirve para 1) dar feedback ("te escuché"), 2) guiar la mirada ("mira aquí"), 3) mostrar relación espacial ("esto salió de aquel botón y regresa ahí"), 4) explicar un cambio de estado ("esto se convirtió en aquello"), 5) dar personalidad de marca. Si no cumple ninguna, se quita.
- **Los 12 principios de Disney aplicados a UI** que más sirven aquí: *timing* (duración = peso/importancia), *slow in & slow out* (easing; nada real se mueve lineal), *anticipación* (un micro-retroceso antes de una acción grande), *follow-through/overlapping* (los elementos hijos llegan un poco después que el padre → escalonado), *arcos* (movimientos curvos se ven orgánicos), *staging* (una sola cosa protagonista a la vez), *squash & stretch* (solo en marcas juguetonas, y muy sutil).
- **Rendimiento:** animar solo `transform` y `opacity` mantiene 60 fps porque no recalcula layout. Animar `top`, `width`, `margin`, `height` o `box-shadow` provoca tirones, sobre todo en laptops modestas del jurado.
- **Las animaciones deben poder interrumpirse.** Si alguien abre y cierra un menú rápido, debe revertir desde donde va, no terminar la animación y luego regresar (las transiciones CSS lo hacen; los keyframes no).

## Qué comunica y qué se siente: entradas vs. salidas

| Momento | Qué comunica | Sentimiento que causa | Cómo hacerlo |
|---|---|---|---|
| Entrada rápida con ease-out | "Ya está aquí, listo para ti" | Eficiencia, control | 150–250 ms, opacidad + 8–16 px de desplazamiento |
| Entrada lenta con ease suave | "Esto es importante, tómate un segundo" | Calma, lujo, cuidado | 400–700 ms, solo en hero o momentos de marca |
| Entrada desde el origen (scale desde el botón) | "Esto salió de lo que tocaste" | Orientación, causalidad | `transform-origin` en el botón disparador |
| Salida rápida con ease-in | "Listo, ya no estorba" | Ligereza, respeto al tiempo | 100–200 ms, sin rebote |
| Salida hacia un destino (al carrito, a la bandeja) | "Se guardó allá" | Confianza, rastro | Movimiento en arco hacia el ícono destino |
| Rebote al llegar | "¡Lo lograste!" | Alegría, juego | Solo en logros puntuales, nunca en todo |
| Sacudida horizontal (shake) | "Algo está mal" | Alerta sin agresión | 300–400 ms, 3 oscilaciones cortas |

## Tabla de velocidades por tipo de elemento

| Elemento | Entrada | Salida | Curva sugerida | Nota |
|---|---|---|---|---|
| Micro-interacción (hover, toggle, checkbox, like) | 80–150 ms | 80–120 ms | ease-out | Debe sentirse instantáneo (<100 ms = manipulación directa, NN/g) |
| Botón (press, estado cargando, éxito) | 100–200 ms | 100–150 ms | ease-out; press con `scale(0.97)` | El "press" responde en el mousedown, no al soltar |
| Tooltip | 125–200 ms | 100 ms | ease-out | Sin delay en el segundo tooltip si ya hay uno abierto |
| Dropdown / menú | 150–250 ms | 120–180 ms | ease-out desde el disparador | Origen de escala en el botón |
| Toast / notificación | 200–300 ms | 150–200 ms | ease-out | Entra desde el borde donde vive |
| Modal / drawer | 200–350 ms | 150–250 ms | ease-out / Material "emphasized decelerate" | Fondo oscurece un poco más lento (Carbon usa 700 ms para dimming) |
| Cambio de sección / ruta en el SaaS | 250–400 ms | 150–250 ms | ease-in-out | Crossfade + 8–24 px; nunca deslizar toda la pantalla en un panel de trabajo |
| Elemento de scrollytelling (disparado al entrar) | 400–800 ms | — | ease-out expresiva | Aquí sí hay permiso para ser más lento: la persona vino a ver |
| Elemento ligado al scroll (scrub) | depende del scroll | — | lineal o `scrub: 0.5–1` (suavizado) | La duración la controla el dedo/rueda |
| Hero / momento de marca | 600–1200 ms total (con escalonado) | — | expresiva | Una vez por visita |

## Curvas de aceleración y su "personalidad"

| Curva | Personalidad | Cuándo sí | Cuándo no |
|---|---|---|---|
| **Lineal** | Mecánica, robótica, constante | Spinners que giran, barras de progreso, scroll-scrub, marquesinas | Cualquier cosa que "llega" o "se va" |
| **Ease-out** (`cubic-bezier(0.23, 1, 0.32, 1)`) | Responsiva, segura, premium cuando es suave | Entradas, hover, la mayoría de la UI | — (es el default sano) |
| **Ease-in** | Pesada, que "se lanza" | Solo salidas | Entradas (se siente lento) |
| **Ease-in-out** | Elegante, cinematográfica | Elementos que ya están en pantalla y se mueven de A a B | Micro-interacciones (se siente lento) |
| **Expresiva larga** (Carbon `0.4, 0.14, 0.3, 1`) | Lujo, calma, editorial | Hero, scrollytelling, marcas premium | Paneles de trabajo diario |
| **Spring / elástico con rebote** | Juguetona, amigable, viva | Apps de consumo, logros, marcas jóvenes | Finanzas, salud, B2B serio; nunca en todo |
| **Spring sin rebote** (critically damped) | Natural, física, "Apple" | Drag, gestos, paneles que se arrastran | — |
| **Steps()** | Retro, pixel, stop-motion | Marcas con ese guiño | Casi todo lo demás |

## Tabla: sentimiento deseado → receta

| Quiero que se sienta… | Velocidad | Curva | Tipo de movimiento |
|---|---|---|---|
| Eficiente / profesional (SaaS) | Rápida (100–250 ms) | Ease-out productiva | Fade + 4–8 px, sin rebote |
| Premium / lujo | Media-lenta (400–700 ms) | Ease-out muy suave | Fade + blur que se aclara, escala 1.02→1 |
| Juguetón / joven | Media (250–400 ms) | Spring con 1 rebote leve | Escala 0.9→1, pequeñas rotaciones |
| Confiable / institucional | Media (200–300 ms) | Ease-in-out | Movimientos rectos, alineados a la retícula |
| Tecnológico / IA | Rápida con escalonado fino | Ease-out | Revelado por máscara, texto que se "escribe", líneas que se trazan |
| Orgánico / natural | Media-lenta | Ease-in-out con arcos | Trayectorias curvas, nada perfectamente recto |
| Urgente / alerta | Muy rápida (80–150 ms) | Lineal o ease-out duro | Shake, pulso de color |

## Escalonado y distancia

- **Escalonado (stagger):** 30–60 ms entre elementos de una lista; 80–120 ms en un hero expresivo. Tope total: que la lista completa termine en < 500 ms en UI y < 1 s en scrollytelling. Si son más de 6–8 elementos, escalona solo los primeros y el resto entra junto.
- **Orden del escalonado = jerarquía de lectura:** título → subtítulo → CTA → imagen. El ojo sigue el orden de llegada.
- **Distancia:** en UI, 4–16 px bastan. En scrollytelling, 24–60 px. Más de eso se ve "mareado" y cansa. Mayor distancia pide más duración (regla Carbon).
- **Escala:** entrar desde `scale(0.95)` y no desde `scale(0)`; nada en el mundo real aparece de la nada.

## Scrollytelling

- **Fijar (pin) mientras se escrolea:** con GSAP ScrollTrigger (`pin: true`) la sección se queda quieta y el contenido cambia dentro de ella. Ideal para "paso 1 / paso 2 / paso 3" o para que un producto gire mientras el texto avanza. Regla: que el pin dure entre 1 y 3 alturas de pantalla; más de eso se siente atrapado.
- **Ligado al scroll (scrub) vs. disparado al entrar (toggle):**
  - *Scrub* = la animación avanza y retrocede con el dedo. Da control y sensación de "yo lo estoy moviendo". Úsalo para narrativas, diagramas que se arman, números que crecen. `scrub: true` o un número (0.5–1) para suavizar.
  - *Disparado* = al cruzar un umbral (`start: "top 80%"`) se reproduce una vez. Úsalo para títulos, tarjetas, texto de apoyo. Que no se repita cada vez que la persona sube y baja (`once: true` o `toggleActions: "play none none none"`).
- **Parallax con moderación:** 1–2 capas, con diferencia de velocidad pequeña (0.8×–1.2×). El parallax multieje y de alta velocidad es justo lo que Apple señala como problemático para personas con sensibilidad vestibular.
- **Un protagonista por pantalla** (staging de Disney). Si todo se mueve a la vez, nada se lee.
- **No secuestres el scroll:** no cambies la velocidad nativa ni bloquees la rueda. Los "smooth scroll" agresivos frustran a quien usa trackpad o teclado.
- **El texto debe poder leerse sin animación.** Si alguien escrolea rápido, el contenido tiene que estar visible al llegar, no a medio fade.

## Lenguaje de movimiento de marca: "no iguales, pero con el mismo enfoque"

Define 3–4 reglas y todo lo demás sale de ahí. Ejemplo para un SaaS:

1. **Una curva madre:** todo usa la misma familia (p. ej. ease-out `0.23, 1, 0.32, 1`); solo cambia la duración.
2. **Una escala de duraciones:** 3 tokens (`--dur-rapido: 120ms`, `--dur-medio: 240ms`, `--dur-lento: 480ms`). Nadie inventa valores sueltos.
3. **Una dirección con significado:** p. ej. "lo nuevo entra desde abajo, lo que se va sale hacia arriba" o "todo crece desde su origen".
4. **Un gesto firma:** un detalle propio y reconocible, p. ej. "los botones primarios hacen un brillo diagonal al hover", "los íconos se trazan como línea antes de rellenarse".

Así, el botón primario (brillo diagonal + press 0.97), el secundario (subrayado que crece desde la izquierda) y el de ícono (rotación de 8° + press) son distintos, pero todos usan la misma curva, la misma duración base y responden en mousedown. Se sienten de la misma familia.

## Accesibilidad

- **`prefers-reduced-motion: reduce`:** no significa "cero animación", significa quitar desplazamientos, parallax, zoom y giros; cambiar por fades cortos (≤150 ms). En scrollytelling: quitar el scrub y el pin o mostrar los estados ya resueltos. En GSAP usa `gsap.matchMedia()` para tener dos versiones.
- **Nada que se mueva solo por más de 5 s sin botón de pausa** (WCAG 2.2.2). Aplica a carruseles, fondos animados y loops decorativos.
- **Nada parpadeando más de 3 veces por segundo** (WCAG 2.3.1).
- **Navegación con Tab aun con scrollytelling:** todo lo interactivo debe estar en el DOM en orden lógico, no solo "aparecer" con scroll. Si un elemento está oculto por animación (`opacity: 0`), que no reciba foco; si recibe foco, que se haga visible (`:focus-within` o listener de `focus` que fuerce el estado final y haga scroll a él).
- **Foco visible siempre:** `:focus-visible` con contorno de alto contraste (2–3 px, offset 2 px). Nunca `outline: none` sin reemplazo. Que la animación del foco sea instantánea o ≤100 ms.
- **Contenido pineado y lectores de pantalla:** el texto de cada paso debe existir como texto real, no solo como frames de un canvas.

## Rendimiento

- Solo `transform` (translate, scale, rotate) y `opacity`. `filter: blur()` con cuidado y en elementos pequeños.
- `will-change: transform` solo en lo que realmente va a animar y quítalo al terminar.
- En scrollytelling, usa ScrollTrigger o `IntersectionObserver`; nunca escuches `scroll` a pelo calculando estilos en cada evento.
- Pruébalo en el modo "CPU 4× slowdown" de Chrome DevTools antes de presentar.

## Qué se ve "slop de IA" (y qué hacer en su lugar)

| Se ve genérico | Mejor |
|---|---|
| Todo entra con el mismo fade-up de 20 px | Cada tipo de elemento con su receta: títulos con máscara, tarjetas con escala, números que cuentan |
| Todo rebota | Rebote solo en el momento de logro; el resto ease-out |
| Todo dura 600 ms "porque se ve smooth" | Escala de 3 duraciones según importancia y frecuencia |
| Escalonado infinito en una lista de 30 items | Escalonar los primeros 6, el resto junto |
| Gradientes que giran solos en el fondo | Un solo elemento vivo con propósito (p. ej. el dato que importa) |
| Hover que levanta la tarjeta con sombra gigante en todas | Hover distinto por jerarquía; las tarjetas secundarias casi no se mueven |
| Parallax en cada sección | Parallax solo en 1 escena clave |
| Animaciones que se repiten cada vez que subes y bajas | `once: true` en elementos de lectura |
| Ignorar reduced-motion | Versión reducida diseñada, no solo "apagada" |

## Reglas prácticas

1. Antes de animar algo, escribe en una línea qué comunica (feedback, orientación, relación, estado, marca). Si no puedes, no lo animes.
2. Default: ease-out, < 300 ms en UI. Sube la duración solo en scrollytelling y momentos de marca.
3. Salidas más rápidas que entradas.
4. Lo que se ve muchas veces al día: casi sin animación (modo productivo). Lo que se ve una vez: puede lucirse (modo expresivo).
5. Una curva madre + tres duraciones + una dirección + un gesto firma = lenguaje de marca.
6. Solo `transform` y `opacity`.
7. Un protagonista por pantalla.
8. Diseña la versión con reduced-motion desde el inicio, no al final.
9. Prueba con teclado (Tab) todo el scrollytelling antes de presentar.

## Banco de preguntas (para el usuario antes de diseñar)

1. Si la marca fuera una persona caminando, ¿cómo camina: apurada y precisa, relajada y elegante, o brincando?
2. ¿Qué tres palabras quieres que la gente sienta al ver la web? (p. ej. "confianza, rapidez, calidez").
3. ¿Qué parte del SaaS usa la gente todo el día y qué parte ven una sola vez? (para separar modo productivo y expresivo).
4. En el scrollytelling, ¿quieres que la persona "controle" la historia con el scroll (scrub) o que las cosas aparezcan solas al llegar?
5. ¿Hay algún elemento de la marca (logo, ícono, forma) que pueda convertirse en el "gesto firma" del movimiento?
6. ¿Te late el rebote/juego o prefieres algo sobrio? ¿En qué momento específico sí celebrarías algo?
7. ¿Cuál es el momento más importante de la historia que contamos? Ahí va la animación más elaborada; el resto se calma.
8. ¿Quién es el público? (edad, si usan mucho teclado, si hay personas con sensibilidad al movimiento).
9. ¿En qué dispositivos se va a presentar y probar? (laptop del jurado, proyector, celular).
10. ¿Tienes referencias de webs cuyo movimiento te guste o te choque? ¿Qué te gusta exactamente?

## Fuentes

- NN/g — Executing UX Animations: Duration and Motion Characteristics: https://www.nngroup.com/articles/animation-duration/
- NN/g — The Role of Animation and Motion in UX: https://www.nngroup.com/articles/animation-purpose-ux/
- NN/g — Response Time Limits: https://www.nngroup.com/articles/response-times-3-important-limits/
- Emil Kowalski — Great Animations: https://emilkowal.ski/ui/great-animations
- Emil Kowalski — Animations on the Web (curso): https://animations.dev/
- IBM Carbon — Motion overview: https://carbondesignsystem.com/elements/motion/overview/
- IBM Carbon — Motion code / tokens: https://carbondesignsystem.com/elements/motion/code/
- Material Design 3 — Motion (easing & duration): https://m3.material.io/styles/motion/easing-and-duration
- Material Design (v1) — Duration & easing: https://m1.material.io/motion/duration-easing.html
- Apple HIG — Motion: https://developer.apple.com/design/human-interface-guidelines/motion
- Apple — Reduced Motion evaluation criteria: https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria
- Val Head — Designing Interface Animation (Rosenfeld Media): https://rosenfeldmedia.com/books/designing-interface-animation/
- Rachel Nabors — Animation at Work (A Book Apart): https://abookapart.com/products/animation-at-work
- Issara Willenskomer — Creating Usability with Motion: The UX in Motion Manifesto: https://medium.com/ux-in-motion/creating-usability-with-motion-the-ux-in-motion-manifesto-a87a4584ddc
- GSAP — ScrollTrigger docs: https://gsap.com/docs/v3/Plugins/ScrollTrigger/
- GSAP — gsap.matchMedia() (reduced motion): https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/
- MDN — prefers-reduced-motion: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- web.dev — Animations and performance: https://web.dev/articles/animations-guide
- WCAG 2.2 — 2.2.2 Pause, Stop, Hide: https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide
- WCAG 2.2 — 2.3.3 Animation from Interactions: https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions
