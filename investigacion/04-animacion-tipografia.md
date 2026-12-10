# 04 · Animación de texto: qué comunica cada movimiento

> Para: scrollytelling (la historia avanza con el scroll) y paneles SaaS. Idea central: **el movimiento es puntuación**. Bien usado, marca el ritmo de la lectura; mal usado, estorba y delata un diseño hecho "en automático".

---

## Hallazgos clave

- **Cada animación tiene un tono.** Lo que sube desde abajo se siente como revelación; lo que se desenfoca y enfoca, como un recuerdo o un sueño; lo que se "decodifica", como tecnología o secreto.
- **Animar por palabra o por línea casi siempre es mejor que por letra.** Por letra es lento, cansa y es el que peor tratan los lectores de pantalla (software que lee en voz alta para personas ciegas).
- **Entrar despacio, salir rápido.** Las salidas deben durar ~60–75% de la entrada: al usuario ya no le interesa lo que se va.
- **Duraciones útiles en interfaz: 150–400 ms.** En titulares de scrollytelling, 600–1200 ms en total. Más de 1.5 s se siente como espera.
- **El escalonado (stagger: cada pieza arranca un poquito después que la anterior) es lo que da "ritmo humano".** 20–40 ms entre letras, 60–120 ms entre palabras, 100–200 ms entre líneas.
- **La curva de velocidad (easing) cambia la emoción** más que la duración: frenado suave = elegante; rebote = juguetón; lineal = mecánico (solo para marquees y scroll).
- **GSAP SplitText ahora es gratis** (tras la compra de GSAP por Webflow) y fue reescrito con opciones de accesibilidad: pone el texto completo como etiqueta para lectores de pantalla y oculta las letras sueltas. Aun así, expertos en accesibilidad (Adrian Roselli, 2026) advierten que los lectores de pantalla se comportan de forma inconsistente: **pruébalo con VoiceOver/NVDA**.
- **Respetar "reducir movimiento" no es opcional.** Hay gente a la que el movimiento le causa mareo o náusea (trastornos vestibulares). El sistema operativo avisa esa preferencia y la web puede leerla.

---

## Catálogo: qué comunica cada animación

| Animación | Cómo se ve | Qué siente el usuario | Úsala en | Duración sugerida |
|---|---|---|---|---|
| **Aparición por línea** | Cada renglón aparece en orden | Calma, lectura guiada, narrador | Párrafos de scrollytelling, intros | 500–700 ms/línea, stagger 120 ms |
| **Aparición por palabra** | Palabra tras palabra | Voz hablada, énfasis, ritmo de discurso | Frases manifiesto, citas | 400–600 ms, stagger 60–100 ms |
| **Aparición por letra** | Letra tras letra | Detalle, artesanía, juego (o cansancio) | Solo palabras cortas (1–2) de impacto | 300–500 ms, stagger 20–35 ms |
| **Máscara / reveal desde abajo** | El texto sube desde detrás de una "ventana" invisible | Revelación, elegancia editorial, "telón que se abre" | Titulares hero, cambio de capítulo | 700–1000 ms, frenado fuerte |
| **Split (partir y separar)** | El texto se abre en dos o se dispersa | Ruptura, transición, antes/después | Cambios de sección, contrastes | 600–900 ms |
| **Scramble / decodificado** | Caracteres al azar que se "resuelven" en la palabra | Tecnología, secreto, IA, hackeo, misterio | Una palabra o cifra en productos tech | 600–1200 ms |
| **Typewriter (máquina de escribir)** | Aparece carácter por carácter con cursor | Conversación, terminal, confesión, "en vivo" | Demos de chat/IA, frases de terminal | 30–60 ms por carácter |
| **Blur-in (desenfoque a nítido)** | Pasa de borroso a claro | Sueño, memoria, enfoque, suavidad premium | Citas emotivas, marcas de bienestar o lujo | 600–900 ms |
| **Peso variable animado** | La letra engorda o adelgaza | Respiración, énfasis vivo, reacción | Hover en titulares, palabra clave al hacer scroll | 300–600 ms |
| **Kinetic / escala** | El texto crece, gira o llena la pantalla | Energía, impacto, publicidad, música | Hero de campaña, momentos clímax | 800–1500 ms o ligado al scroll |
| **Marquee (cinta que corre)** | Texto que se desplaza en bucle | Movimiento constante, noticias, festival, "mucho pasando" | Logos de clientes, avisos, decoración | Lento: 20–40 s por vuelta, velocidad constante |
| **Texto que sigue el scroll** | Se ilumina, mueve o rellena al ritmo del scroll | Control: el lector "dirige" la historia | Scrollytelling, frases largas que se van coloreando | Ligado al scroll (sin duración fija) |
| **Contador de números** | La cifra sube de 0 al valor | Logro, crecimiento, evidencia | KPIs en paneles, estadísticas de impacto | 800–1500 ms, frenando al final |
| **Highlight / subrayado que se dibuja** | Una línea o marcatexto aparece detrás de la palabra | "Esto es lo importante", nota humana | Palabra clave en párrafo o titular | 400–700 ms, tras el texto (delay 200 ms) |

---

## Easing (la curva de velocidad) en palabras simples

| Curva | Sensación | Para qué |
|---|---|---|
| **Ease-out** (arranca rápido, frena suave) | Natural, responde al instante | Entradas. La más útil. Ej. `cubic-bezier(0.22, 1, 0.36, 1)` |
| **Ease-in** (arranca lento, acelera) | Algo que se va | Salidas |
| **Ease-in-out** | Fluido, cinematográfico | Movimientos de un punto a otro, cambios de escena |
| **Expo/Quart out** (frenado muy fuerte) | Lujo, precisión, editorial | Reveals con máscara |
| **Spring / rebote** | Físico, juguetón, vivo | Marcas amables; nunca en finanzas o salud |
| **Linear** | Mecánico | Marquees y animaciones atadas al scroll |

---

## Reglas prácticas

1. **Decide primero qué debe sentir la frase** (revelación, urgencia, calma, tech) y luego elige la animación de la tabla. Nunca al revés.
2. **Una animación "firma" por sitio.** Ej.: todos los titulares entran con máscara desde abajo. La repetición crea identidad; la variedad crea ruido.
3. **Anima la jerarquía, no todo.** Titular sí; párrafo, como máximo un fade suave por bloque; botones y datos, casi nada.
4. **En paneles SaaS, la animación informa, no decora:** contador al cargar un KPI, resaltado breve cuando un dato cambia (200–300 ms). Nada de letras volando en un tablero de trabajo.
5. **Total por bloque ≤ 1.2 s.** Si el stagger hace que la última palabra llegue después de 1.5 s, reduce el stagger o anima por línea.
6. **Las animaciones de entrada se disparan una sola vez.** Que el titular vuelva a animarse cada vez que haces scroll arriba-abajo cansa.
7. **Mueve poco:** desplazamientos de 10–40px o el 100% de la línea dentro de una máscara. Movimientos grandes marean.
8. **Anima solo posición, opacidad, escala y desenfoque** (lo que la computadora mueve sin esfuerzo). Así no se traba en celulares.
9. **El texto debe ser legible al terminar y también si la animación falla:** nunca dejes texto invisible esperando un script.

### Accesibilidad

- **Reducir movimiento (`prefers-reduced-motion`):** es el ajuste del sistema operativo "reducir movimiento". Cuando esté activo, reemplaza desplazamientos, escalas y scramble por un simple fundido (fade) corto o ninguna animación. Marquees: detenerlos.
- **Texto partido en letras:** cada letra se vuelve una pieza separada y un lector de pantalla puede leer "H-o-l-a" en vez de "Hola". Solución: dejar la frase completa visible para el lector (etiqueta accesible o copia oculta solo para lectores) y ocultar las piezas. SplitText tiene la opción `aria` para esto; funciona mejor en titulares (h1, h2) que en párrafos o textos con links.
- **Mejor aún: no partas en letras si no hace falta.** Por palabra o línea da el mismo efecto con menos riesgo.
- **Nada que parpadee más de 3 veces por segundo** (riesgo de convulsiones, norma WCAG).
- **Contadores:** que el lector de pantalla anuncie solo el número final, no cada paso.
- **Marquee y movimiento automático de más de 5 s:** debe poder pausarse.

### Qué evitar (se ve "slop" de IA / plantilla)

- Todo entra con el mismo fade-up de 20px, en todas las secciones, sin intención.
- Typewriter con cursor parpadeante en un hero que no tiene nada que ver con chat ni terminal.
- Scramble en cada palabra del sitio (debería ser un acento, una vez).
- Gradiente animado dentro del texto + brillo ("shimmer") + rebote, todo junto.
- Letras que rebotan una por una en titulares largos.
- Contadores en números que no importan ("+1,000 clientes felices" contando desde 0).
- Animaciones lentas (2–3 s) que obligan a esperar para leer.
- Blur-in en todo: se vuelve borroso por defecto y cansa la vista.
- Repetir la animación en cada scroll.

---

## Herramientas web (una línea cada una)

- **GSAP + SplitText:** la librería profesional de animación; SplitText parte texto en líneas/palabras/letras y ahora es gratis, con opciones de accesibilidad y redivisión automática al cambiar el tamaño de pantalla. ScrollTrigger (también de GSAP) liga animaciones al scroll.
- **Motion (antes Framer Motion):** librería para React y JavaScript con animaciones de resorte ("spring") muy naturales y utilidades para animar texto y escalonar elementos.
- **CSS scroll-driven animations:** función nativa del navegador que ata una animación al avance del scroll sin librerías (`animation-timeline: scroll()` / `view()`); ideal para "texto que se rellena al hacer scroll". Revisa soporte en Safari/Firefox antes de depender de ella y deja un respaldo.
- **Lenis:** suaviza el scroll para que las animaciones ligadas a él se sientan fluidas (opcional, no abuses: puede sentirse "pesado").

---

## Banco de preguntas (para el usuario, antes de diseñar)

1. Cuando alguien lea tu titular, ¿quieres que sienta que se le revela un secreto, que le gritan algo importante o que le cuentan una historia con calma?
2. ¿Tu marca se mueve como un atleta (rápida, con fuerza), como un bailarín (fluida) o como un reloj suizo (precisa)?
3. ¿El público va a recorrer la página con tiempo, como una revista, o entra, busca un dato y se va?
4. ¿Qué es lo único que, si la gente recuerda, ya ganamos? (Eso es lo que merece la animación más fuerte).
5. ¿Hay números o logros que valga la pena "contar" frente al usuario?
6. ¿Prefieres que el movimiento se note mucho (protagonista) o casi nada (que solo se sienta pulido)?
7. ¿Tu producto tiene algo de tecnología, código o IA que quieras sugerir con el movimiento, o queremos alejarnos de eso?
8. ¿Hay algún sitio cuya animación te haya impresionado… y alguno que te haya mareado o desesperado?
9. ¿Lo van a ver más en celular o en computadora?

---

## Fuentes

- GSAP SplitText (documentación): https://gsap.com/docs/v3/Plugins/SplitText/
- GSAP 3.13 — SplitText reescrito y gratis: https://gsap.com/blog/3-13/
- Webflow — Adventures in text splitting: GSAP's SplitText rewrite: https://webflow.com/blog/gsap-splittext-rewrite
- GSAP — Accesibilidad: https://gsap.com/resources/a11y/
- Adrian Roselli — "You Know What? Just Don't Split Words into Letters" (2026): https://adrianroselli.com/2026/02/you-know-what-just-dont-split-words-into-letters.html
- CSS IRL — How to accessibly split text: https://css-irl.info/how-to-accessibly-split-text/
- Motion — Text animation: https://motion.dev/docs/text-animation
- MDN — CSS scroll-driven animations: https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_scroll-driven_animations
- MDN — prefers-reduced-motion: https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion
- Smashing Magazine — Designing with reduced motion for motion sensitivities: https://www.smashingmagazine.com/2020/09/design-reduced-motion-sensitivities/
- Nielsen Norman Group — Animation duration and motion characteristics: https://www.nngroup.com/articles/animation-duration/
- Material Design — Easing and duration: https://m3.material.io/styles/motion/easing-and-duration
- WCAG 2.2 — Pause, stop, hide y umbral de tres destellos: https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html
