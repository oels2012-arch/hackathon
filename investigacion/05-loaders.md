# 05 · Loaders: metodología para diseñar esperas que no castiguen

> Un loader es una promesa: "algo está pasando y ya casi". Si miente, aburre o retrasa a propósito, rompe la confianza en el primer segundo de la visita.

## Hallazgos clave

- **Los tres umbrales de NN/g (Jakob Nielsen) siguen mandando:**
  - **< 0.1 s:** se siente instantáneo. No hace falta loader; la respuesta misma es el feedback.
  - **≈ 1 s:** la persona nota la espera pero no pierde el hilo. Por debajo de 1 s, un loader suele estorbar más de lo que ayuda (parpadea).
  - **< 10 s:** límite para mantener la atención. Entre ~2 y 10 s funciona un indicador en loop (spinner, skeleton).
  - **> 10 s:** la persona se va mentalmente. Necesita progreso determinado (porcentaje, pasos, tiempo estimado) y la opción de hacer otra cosa.
- **Skeleton screens (NN/g):** ayudan a entender que la página carga *y* cómo se va a ver; bajan el tiempo percibido. Son para cargas de página o bloques completos, no para acciones puntuales (un botón de "guardar").
- **Spinner vs. barra vs. skeleton:** el spinner pone la atención en *esperar*; el skeleton la pone en *lo que viene*; la barra determinada es la más honesta porque mide el avance real.
- **Barras que aceleran al final se sienten más rápidas** que las que van parejas o frenan al final (investigación de Harrison et al., citada por NN/g). Nunca dejes una barra trabada en 99 %.
- **El loader de marca solo vale si dura lo justo.** Un loader inicial de web típico, bien hecho, vive entre **1.2 y 2.5 s**. Si la página ya cargó, no se retiene a la persona para "terminar el show".
- **La salida del loader es parte del hero.** El mejor loader no "desaparece": se transforma en el primer elemento de la página (el logo se vuelve el del nav, la cortina revela el titular, las partículas forman la imagen principal).
- **Las animaciones de loader deben respetar reduced-motion:** spinners rápidos, giros y vórtices son justo lo que Apple pide desactivar o cambiar cuando la persona prefiere menos movimiento.

## Tipos de loader y cuándo usarlos

| Tipo | Qué comunica | Mejor para | Evitar cuando |
|---|---|---|---|
| **Spinner** | "Estoy trabajando, no sé cuánto falta" | Acciones de 1–5 s (guardar, enviar, filtrar) | > 10 s o carga de página completa |
| **Barra indeterminada** | "Avanza, pero sin cifra" | Procesos de 2–10 s en una zona fija (arriba de un panel) | Cuando sí sabes el avance real |
| **Barra determinada** | "Vas en 60 %, falta poco" | > 10 s: subir archivos, exportar, procesar IA | Si el porcentaje es inventado y se traba |
| **Skeleton** | "Así se va a ver, ya viene" | Dashboards, tablas, tarjetas, feeds del SaaS | Acciones puntuales; esperas > 10 s |
| **Loader de marca / ilustrado** | "Esto tiene personalidad" | Carga inicial de la web (1.2–2.5 s) | Dentro del SaaS cada vez que cambias de vista |
| **Partículas que se arman** | "Se está construyendo algo para ti" | Marcas tech/IA, intro de scrollytelling | Laptops lentas sin fallback; reduced-motion |
| **Logo que se dibuja (stroke SVG)** | "Somos nosotros, con detalle" | Carga inicial, marcas con logo lineal | Logos muy complejos (tarda demasiado en trazarse) |
| **Contador de porcentaje** | "Mira el avance real" | Webs con muchos assets (3D, video) | Si no está conectado a la carga real |
| **Transición de cortina** | "Se abre el telón" | Salida del loader y cambios de página editoriales | Paneles SaaS de uso diario |
| **Texto de pasos ("Analizando… Generando…")** | "Sé exactamente qué está pasando" | Procesos de IA de 5–30 s | Esperas cortas (se leen a medias) |

## Tabla: tiempo de espera → loader

| Espera | Qué mostrar | Detalle |
|---|---|---|
| < 300 ms | Nada | Mostrar un loader aquí produce parpadeo. Retrasa su aparición ~300 ms. |
| 300 ms – 1 s | Feedback local mínimo | Botón en estado "cargando" (spinner dentro del botón, texto atenuado) |
| 1 – 3 s | Spinner o skeleton | Skeleton si es contenido; spinner si es acción |
| 3 – 10 s | Skeleton + shimmer, o barra indeterminada + texto | Agregar mensaje de qué está pasando |
| > 10 s | Barra determinada + pasos + tiempo estimado | Permitir cancelar o seguir trabajando; notificar al terminar |
| Carga inicial de la web | Loader de marca 1.2–2.5 s | Atado a la carga real; saltable; nunca > 4 s sin progreso visible |

## Ritmos y lo que siente la gente

| Ritmo | Ciclo aproximado | Sensación | Úsalo en |
|---|---|---|---|
| **Lento** | 1.5–3 s por ciclo | Calma, respiración, lujo, cuidado (pero puede parecer "trabado") | Salud, bienestar, moda premium |
| **Medio** | 0.8–1.5 s por ciclo | Confianza, trabajo constante, profesional | Finanzas, B2B, educación, logística |
| **Rápido** | 0.4–0.8 s por ciclo | Energía, velocidad, tecnología (pero también ansiedad si es muy rápido) | IA, gaming, deportes, delivery |

- Un spinner que gira a velocidad constante (lineal) se siente mecánico. Uno que acelera y frena en cada vuelta (ease-in-out, estilo Material) se siente vivo.
- Pulsos tipo "respiración" (escala 1 → 1.05 → 1, opacidad 0.6 → 1) calman. Parpadeos rápidos ponen nerviosa a la gente.
- Más de 2 velocidades distintas en el mismo loader = ruido.

## Conectar el loader con la temática de la marca

La fórmula: **objeto icónico de la industria + acción que significa "preparar" + ritmo según la personalidad de la marca.**

Ejemplo del usuario: **Chefi (cocina)** → un sartén salteando verduras; las verduras saltan en arco (principio de arcos de Disney) y caen. Ritmo medio, curva con rebote leve. Salida: las verduras caen al plato y el plato se vuelve la imagen del hero.

| Industria | Idea de loader | Ritmo / curva | Salida hacia el hero |
|---|---|---|---|
| **Finanzas** ("Monto", banca/inversión) | Una línea de gráfica que se traza de izquierda a derecha y termina subiendo; o monedas que se apilan en columnas | Medio, ease-in-out, sin rebote (seriedad) | La línea se convierte en el subrayado del titular o en la gráfica del dashboard |
| **Salud** ("Pulso", clínica/telemedicina) | Una línea de electrocardiograma que late 2 veces y se convierte en el logo; o una hoja que respira | Lento, respiración suave | El latido final empuja la cortina y aparece el hero en calma |
| **Logística** ("Ruta", envíos) | Un punto que recorre un mapa trazando la ruta entre dos pines; o una caja que se cierra y se sella | Medio-rápido, ease-out | El camión/punto llega al pin y el pin se vuelve el CTA "Rastrea tu envío" |
| **Educación** ("Aula", plataforma de cursos) | Un lápiz que escribe el nombre de la marca; o páginas de libro que se hojean | Medio, ease-in-out con arcos | La última página se abre y su contenido es el hero |
| **Moda** ("Hilo", e-commerce) | Un hilo que cose el logo en zigzag; o una tela que cae y se acomoda | Lento, ease-out muy suave (premium) | La tela se desliza como cortina y revela la foto de campaña |
| **IA** ("Nodo", asistente/SaaS de IA) | Partículas dispersas que se conectan en una red y forman el logo; o un cursor que "piensa" con puntos que se reordenan | Rápido con escalonado fino, ease-out | Las partículas se reacomodan para formar el titular o la ilustración del hero |

Reglas para la metáfora: que se entienda en menos de 1 segundo, que funcione en 64 px de tamaño, que termine en un estado limpio (para poder salir de él) y que no tenga texto que haya que leer.

## Duración del loader inicial: no castigar al usuario

- **Mínimo ~800 ms–1.2 s** solo si quieres evitar el parpadeo (que aparezca y desaparezca en 200 ms se ve como error). Si la página carga en 300 ms, mejor ni mostrarlo o mostrar una versión de 600–800 ms.
- **Ideal 1.2–2.5 s** para un loader de marca completo (una sola "frase" de animación).
- **Máximo:** si a los 3–4 s aún no termina la carga real, cambia a progreso honesto (porcentaje o pasos) en vez de repetir el loop.
- **Atado a la carga real:** el loader termina cuando cargó lo crítico del hero (fuentes, imagen principal), no cuando termina un timer arbitrario. Usa `Promise.all([fuentes, imagenHero, timerMinimo])`.
- **Saltable:** clic, tecla o scroll lo terminan. Y en visitas repetidas (sessionStorage) se muestra una versión corta o nada.
- **Sin loop infinito decorativo:** si la animación de marca terminó y la carga no, entra un estado de espera discreto (pulso) en lugar de reiniciar el show.

## Cómo salir del loader hacia la página

| Técnica | Cómo funciona | Sensación |
|---|---|---|
| **Morph al nav** | El logo central se encoge y viaja a su posición en la barra de navegación (FLIP) | Continuidad, "es la misma marca" |
| **Cortina** | Uno o dos paneles se abren (vertical u horizontal) revelando el hero, 500–800 ms, ease-in-out | Teatro, estreno |
| **Máscara que crece** | Un círculo o la forma del logo crece hasta llenar la pantalla con el hero dentro | Inmersión, "entrar" a la marca |
| **Partículas → contenido** | Las partículas del loader se vuelven la ilustración o el texto del hero | Magia, tecnología |
| **Crossfade + escala** | El loader se desvanece mientras el hero entra de `scale(1.04)` a `1` | Premium, discreto |

Reglas de salida: dura 400–800 ms; el titular del hero aparece *dentro* de esa salida (no después, con otro fade-up); el foco del teclado queda al inicio del contenido; el scroll se habilita en cuanto empieza la salida.

## Herramientas (una línea cada una)

- **CSS / SVG:** lo más ligero y rápido de cargar; perfecto para spinners, skeletons, strokes de logo (`stroke-dasharray`) y cortinas.
- **Lottie:** animaciones exportadas de After Effects como JSON; ideal si el diseñador ya anima en AE y quieres un loader ilustrado fiel.
- **Rive:** animaciones interactivas con máquina de estados (cargando → éxito → error) en un archivo muy ligero; ideal si el loader reacciona al progreso real.
- **Canvas / WebGL (incl. Three.js):** para partículas y efectos con miles de elementos; potente pero pesado, siempre con fallback.
- **GSAP:** el "director de orquesta" para encadenar loader → salida → hero con timelines precisos.

## Accesibilidad

- Contenedor que carga con `aria-busy="true"`; se cambia a `false` al terminar.
- Mensaje de estado en una región `role="status"` (o `aria-live="polite"`) con texto real: "Cargando panel…" y luego "Panel listo". No anuncies cada porcentaje; como mucho cada 25 %.
- Barras determinadas con `role="progressbar"`, `aria-valuenow`, `aria-valuemin`, `aria-valuemax` y `aria-label`.
- La animación del loader es decorativa: SVG/canvas con `aria-hidden="true"`.
- **`prefers-reduced-motion`:** cambia giros, partículas y parallax por un pulso de opacidad suave o un logo estático + barra; la cortina se vuelve crossfade.
- Nada que parpadee más de 3 veces por segundo.
- Mientras el loader está en pantalla, el foco no debe quedar atrapado ni perderse detrás; al terminar, mándalo al inicio del contenido (o al `<main>`).

## Reglas prácticas

1. Elige el tipo de loader por el tiempo de espera, no por gusto.
2. No muestres nada en esperas < 300 ms; retrasa la aparición del loader.
3. En el SaaS: skeletons para contenido, spinner en botón para acciones, barra con pasos para procesos de IA largos.
4. El loader de marca vive solo en la carga inicial, dura 1.2–2.5 s, está atado a la carga real y se puede saltar.
5. Una metáfora de la industria, entendible en 1 s, que funcione en chico.
6. Diseña la salida antes que el loader: ¿en qué elemento del hero se convierte?
7. Ritmo según personalidad: lento = calma, medio = confianza, rápido = energía.
8. Progreso honesto: nunca una barra falsa trabada en 99 %.
9. Versión reduced-motion diseñada desde el inicio.

## Banco de preguntas (para el usuario antes de diseñar)

1. **¿Cómo lo queremos construir?** ¿CSS/SVG simple, Lottie (si alguien anima en After Effects), Rive (si debe reaccionar al progreso) o canvas con partículas?
2. **¿Qué ritmo te imaginas: lento (calma, lujo), medio (confianza) o rápido (energía, tecnología)?**
3. **¿Lo vemos como figura, ícono, luz o partículas?** (p. ej. una forma geométrica, un objeto de la industria, un destello/brillo, o puntos que se arman).
4. **¿Lo ligamos a la temática de la empresa?** ¿Qué objeto o acción representa mejor lo que hace la marca (como el sartén de Chefi)?
5. ¿El loader termina en el logo, en el titular o en la imagen principal del hero?
6. ¿Cuánto tarda de verdad en cargar la página? (si es muy rápida, ¿preferimos un loader corto o ninguno?).
7. ¿Debe poder saltarse? ¿Se muestra de nuevo si la persona regresa en la misma sesión?
8. Dentro del SaaS, ¿qué procesos tardan más de 10 segundos (exportar, generar con IA) y qué pasos podemos nombrarle a la persona?
9. ¿Qué tono emocional buscamos en la espera: que se sienta tranquila, emocionante o divertida?
10. ¿En qué dispositivos se va a presentar? (para decidir si nos arriesgamos con partículas/WebGL o vamos a lo seguro).

## Fuentes

- NN/g — Response Times: The 3 Important Limits: https://www.nngroup.com/articles/response-times-3-important-limits/
- NN/g — Progress Indicators Make a Slow System Less Insufferable: https://www.nngroup.com/articles/progress-indicators/
- NN/g — Skeleton Screens 101: https://www.nngroup.com/articles/skeleton-screens/
- NN/g — Skeleton Screens vs. Progress Bars vs. Spinners (video): https://www.nngroup.com/videos/skeleton-screens-vs-progress-bars-vs-spinners/
- NN/g — Website Response Times: https://www.nngroup.com/articles/website-response-times/
- Jakob Nielsen (UX Tigers) — Progress Indicators: https://www.uxtigers.com/post/progress-indicators
- Harrison, Amento, Kuznetsov, Bell — Rethinking the Progress Bar (UIST 2007): https://www.chrisharrison.net/projects/progressbars/ProgBarHarrison.pdf
- Material Design 3 — Progress indicators: https://m3.material.io/components/progress-indicators/overview
- IBM Carbon — Loading pattern: https://carbondesignsystem.com/patterns/loading-pattern/
- Apple HIG — Progress indicators: https://developer.apple.com/design/human-interface-guidelines/progress-indicators
- Apple — Reduced Motion evaluation criteria: https://developer.apple.com/help/app-store-connect/manage-app-accessibility/reduced-motion-evaluation-criteria
- Emil Kowalski — Great Animations: https://emilkowal.ski/ui/great-animations
- LottieFiles — Docs: https://lottiefiles.com/
- Rive — Docs (State Machine): https://rive.app/docs/
- GSAP — Timeline docs: https://gsap.com/docs/v3/GSAP/Timeline/
- MDN — ARIA: aria-busy: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-busy
- MDN — ARIA: status role: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/status_role
- MDN — ARIA: progressbar role: https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Roles/progressbar_role
- MDN — prefers-reduced-motion: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
