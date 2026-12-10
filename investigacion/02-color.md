# 02 · Color: emoción, paleta de marca y sistema para web narrativa + paneles SaaS

> Investigación para el hackathon. Público: mayormente latinoamericano y mexicano.
> Idea central: el color no "significa" algo por sí solo. Significa algo **en contexto**: con cierta saturación, con cierto brillo, en cierta cultura y junto a ciertos colores.

---

## Hallazgos clave

- **Las asociaciones color-emoción son bastante universales, pero no idénticas.** Un estudio con 4,598 personas de 30 países encontró un patrón compartido muy alto (r = .88). Aun así, el país predice diferencias, y los países vecinos o que comparten idioma se parecen más (Jonauskaite et al., 2020). Para México podemos partir de lo universal, pero hay que revisar lo local.
- **La evidencia científica es más modesta de lo que dicen los blogs.** Elliot y Maier (2014) concluyen que el color sí afecta emoción, pensamiento y conducta, pero que el efecto depende del contexto ("color-in-context theory"). Un rojo en un botón de "Pagar" no se siente igual que en un mensaje de error.
- **Saturación y brillo pesan tanto como el matiz.** Un azul saturado y brillante se siente enérgico y tech. Un azul oscuro y apagado se siente institucional y serio. Un azul pastel se siente suave o de salud. Al definir un color hay que pensar en sus tres ejes, no solo en "azul".
- **El color en México carga significado cívico y político.** El verde, blanco y rojo juntos se leen como patria o como "producto nacional". El guinda hoy se asocia fuertemente con un partido, igual que el naranja con otro y el azul rey con otro. El morado se liga al 8M y al feminismo, y también a la Cuaresma. El naranja-amarillo del cempasúchil remite al Día de Muertos, que es una fiesta, no un luto. El rosa mexicano es un orgullo de identidad. **Hay que revisar que la paleta no parezca propaganda por accidente.**
- **Una paleta real tiene muchos tonos.** Refactoring UI propone entre 8 y 10 grises, de 5 a 10 tonos por color primario y otros tantos por cada color de estado. Material 3 genera 13 tonos por cada color clave. Radix usa 12 pasos con un uso definido para cada uno.
- **Los neutros no deberían ser grises puros.** Un gris con un toque de matiz (frío hacia azul o cálido hacia amarillo/naranja) hace que la interfaz se sienta "de la marca". Las superficies oscuras de Material 3 van tintadas (por ejemplo `#1F1B16`, cálido).
- **OKLCH es el espacio correcto para construir escalas.** Su `L` es la luminosidad que *percibe* el ojo. En HSL, un amarillo y un azul con el mismo `l: 50%` se ven con brillos muy distintos. En OKLCH puedes fijar matiz y croma, mover solo `L` y obtener escalas parejas y un contraste predecible (Evil Martians).
- **Para el modo oscuro no basta con invertir colores.** Los acentos se desaturan un poco y se aclaran (por ejemplo `#2563EB` pasa a `#60A5FA`). El fondo debe ser un casi-negro tintado, no `#000`. La elevación se expresa con superficies más claras, no con sombras.
- **WCAG AA pide 4.5:1 para texto normal y 3:1 para texto grande** (≥ 24 px, o ≥ 18.5 px en negrita). También pide 3:1 para componentes de interfaz y gráficos (1.4.11). AAA pide 7:1.
- **La estética "hecha por IA" tiene un origen concreto.** El índigo por defecto de Tailwind UI, sumado a los degradados morado-azul de 2020-2021, se volvió el promedio estadístico de lo que aprendieron los modelos. Si no eliges un color con intención, el resultado se ve como todos los demás.

---

## Reglas prácticas

1. **Primero la emoción, después el color.** Escribe en tres palabras qué debe sentir la persona (por ejemplo "confianza, calidez, avance") y busca colores que lo expresen. No elijas "un azul bonito".
2. **Un color protagonista, no tres.** El color de marca se reserva para la acción principal y los momentos clave. Si todo es color de marca, nada destaca.
3. **La regla 60-30-10 es un punto de partida, no una ley.** Sirve como proporción visual: 60 % neutro de fondo, 30 % color de soporte (superficies, secciones) y 10 % acento (botones, datos clave). Tiene límites:
   - En un panel SaaS, la proporción real se parece más a **85-10-5**: mucho neutro, poco color, y el color se reserva para estado y acción.
   - En scrollytelling se rompe a propósito. Un capítulo puede ser 90 % color de marca para crear un "momento".
   - No cuenta los colores de estado ni las gráficas, que tienen su propio presupuesto.
4. **Los neutros llevan tinte de marca.** Toma el matiz de tu color principal y úsalo en los grises con croma muy bajo (0.005 a 0.02 en OKLCH).
5. **Separa el color de estado del color de marca.** Si tu marca es roja, el error no puede ser el mismo rojo. Mueve el matiz (marca carmesí, error rojo-naranja) o usa ícono y texto además del color.
6. **Nunca comuniques solo con color.** Acompaña cada estado con un ícono, una etiqueta o un patrón (WCAG 1.4.1). Alrededor del 8 % de los hombres tiene alguna deficiencia de visión de color.
7. **Mide el contraste, no lo adivines.** Mide cada pareja texto/fondo en los dos modos.
8. **Evita lo genérico de IA:**
   - el degradado morado→azul (índigo/violeta) en el hero
   - el fondo blanco puro con un solo azul `#3B82F6` para todo
   - el modo oscuro `#000` con acentos neón cian/magenta
   - grises puros de Tailwind (`slate`/`gray`) sin tocar
   - las "glow blobs" difuminadas de colores detrás del contenido
   - el verde menta + coral "startup 2019"

   Si alguna de estas sí sirve a la historia, úsala con intención: cambia el matiz, la saturación o la proporción.
9. **Elige un color que no tenga la competencia.** Revisa los 5 competidores directos. Si todos usan azul, un verde profundo, un terracota o un amarillo maíz te diferencian de inmediato.
10. **Prueba con contenido real.** Una paleta se ve distinta en una tabla densa, en una gráfica y en una foto de fondo.

---

## Emoción / objetivo → familias de color + marcas reales

| Emoción / objetivo | Familias de color (y matiz fino) | Ejemplo de marca real | Ojo con… |
|---|---|---|---|
| Confianza, seguridad, institución | Azul medio-oscuro, poco saturado; azul marino | BBVA México, Aeroméxico, Telcel | Es el color más usado: difícil diferenciarse |
| Cercanía, accesible, fintech amable | Azul cielo / celeste brillante | Mercado Pago | Con poca saturación se ve "hospital" |
| Energía, urgencia, apetito | Rojo saturado, rojo-naranja | Coca-Cola, OXXO, Banorte | Choca con el color de error; cansa en áreas grandes |
| Calidez, comunidad, juego, comida | Naranja, coral, terracota | Rappi, Natura | El naranja puro puede parecer de partido político en MX |
| Crecimiento, salud, sostenibilidad, dinero | Verde bosque/esmeralda (serio), verde lima (joven) | Spotify, Starbucks | Verde + rojo + blanco = bandera |
| Optimismo, atención, accesible/económico | Amarillo maíz, ámbar, mostaza | Bimbo (acentos), Mercado Libre | El texto sobre amarillo debe ser oscuro |
| Diferenciación, creatividad, premium joven | Morado profundo, violeta | Nu México | Es el color "IA genérico" si va en degradado con azul; en MX también es el color del 8M |
| Lujo, sobriedad, autoridad | Negro cálido, carbón, con dorado o crema | Corona (azul y dorado), Liverpool (rosa sobre neutros) | El dorado se ve barato si se satura |
| Orgullo mexicano, fiesta, identidad | Rosa mexicano, cempasúchil, azul añil, verde jade | Jarritos, Herdez | Puede volverse folclor o caricatura; úsalo con dosis |
| Calma, enfoque, productividad (paneles) | Neutros tintados + un acento sobrio (teal, índigo apagado) | Linear (neutros oscuros), Notion (casi monocromo) | El panel aburre si no hay color de sección |

*Los ejemplos ilustran familias de color. Los HEX exactos de cada marca hay que verificarlos en sus manuales.*

---

## Receta de paleta paso a paso

| Paso | Qué haces | Cómo (concreto) | Resultado |
|---|---|---|---|
| 1. Intención | Defines 3 emociones y 1 diferenciador | "Confiable, cálido, en avance" + "nadie en el sector usa verde" | Brief de color |
| 2. Color principal | Eliges matiz y croma en OKLCH | Por ejemplo `oklch(0.55 0.14 160)` (verde esmeralda). Verificas en oklch.com que esté dentro de sRGB | Color de marca, paso 500/600 |
| 3. Escala del principal | Generas de 50 a 950 moviendo sobre todo `L` | 50 ≈ L 0.97, 100 ≈ 0.93, 200 ≈ 0.87, 300 ≈ 0.78, 400 ≈ 0.68, 500 ≈ 0.58, 600 ≈ 0.50, 700 ≈ 0.42, 800 ≈ 0.35, 900 ≈ 0.28, 950 ≈ 0.20. Bajas el croma en los extremos (los tonos muy claros y muy oscuros no aguantan tanto croma) | 11 tonos parejos |
| 4. Secundario | Matiz análogo (±30°) o complementario dividido | Verde 160° → teal 190° o ámbar 75° | Apoyo para secciones e ilustración |
| 5. Acento | Un color que contraste con el principal y se use poco | Si el principal es frío, el acento es cálido (cempasúchil, coral) | Lo que llama la atención: CTA secundario, highlights |
| 6. Neutros tintados | Escala de 50 a 950 con el matiz de marca y croma de 0.005 a 0.02 | `oklch(0.98 0.005 160)` fondo … `oklch(0.20 0.015 160)` texto | Grises "de la marca" |
| 7. Estados | Éxito, alerta, error e info, cada uno con su escala corta (50, 100, 500, 600, 700) | Éxito verde (si tu marca es verde, muévelo hacia 145° y súbele el croma), alerta ámbar ~75°, error rojo ~25°, info azul ~250° | Semántica clara y separada de la marca |
| 8. Roles (tokens) | Nombras los colores por su uso, no por su matiz | `--bg`, `--surface`, `--surface-raised`, `--border`, `--text`, `--text-muted`, `--primary`, `--on-primary`, `--accent`, `--success`… (como los roles de Material 3 y los pasos de Radix) | El tema se cambia sin tocar componentes |
| 9. Modo oscuro | Reasignas los roles; no inviertes los colores | Fondo = neutro 950 tintado (no `#000`), superficies 900 y 800 para la elevación, texto = neutro 100, acentos un paso más claros y menos saturados | Dark mode cómodo |
| 10. Contraste | Mides cada pareja | Texto ≥ 4.5:1, texto grande y bordes de inputs, íconos y gráficas ≥ 3:1. En OKLCH, con L ≥ 0.87 casi cualquier matiz soporta texto negro | Paleta accesible |
| 11. Prueba | La aplicas a 3 pantallas reales: hero, tabla, gráfica | Revisas también en escala de grises y con simulador de daltonismo | Paleta validada |

**Uso de los pasos (adaptado de Radix):** del 50 al 100 para fondos de app y tarjetas. Del 100 al 200 para fondos de componentes y hover. Del 200 al 300 para bordes sutiles. Del 400 para bordes interactivos y anillo de foco. Del 500 al 600 para sólidos (botones), con el 600/700 como hover. Del 700 para texto de color de bajo contraste. Del 900 al 950 para texto de alto contraste.

```css
:root {
  --brand-h: 160;
  --primary: oklch(0.55 0.14 var(--brand-h));
  --primary-hover: oklch(from var(--primary) calc(l - 0.06) c h); /* color relativo */
  --bg: oklch(0.985 0.004 var(--brand-h));
  --text: oklch(0.22 0.015 var(--brand-h));
}
[data-theme="dark"] {
  --primary: oklch(0.72 0.11 var(--brand-h)); /* más claro, menos croma */
  --bg: oklch(0.17 0.012 var(--brand-h));
  --text: oklch(0.94 0.008 var(--brand-h));
}
```

---

## Color en paneles: que las subsecciones no se sientan aisladas

- **Una familia de matiz por sección principal.** Ejemplo: Ventas = ámbar 75°, Clientes = teal 190°, Finanzas = verde 150°. Usa matices de croma medio que convivan, no colores puros del arcoíris.
- **Mismo matiz y distinta luminosidad para la jerarquía.** La sección usa el paso 600 (ícono e indicador activo del menú). Sus subsecciones heredan ese matiz en pasos 100 a 200 (fondo del ítem activo, chips, encabezado de tarjeta). Así el ojo entiende "esto pertenece a Ventas" sin leer.
- **Acento heredado.** Defines `--section-h` en el contenedor de la sección. Todos los componentes de dentro (tabs, badge, línea de la gráfica, borde superior de la tarjeta) leen `oklch(... var(--section-h))`. Si cambias el matiz en un solo lugar, toda la rama cambia en conjunto.
- **El color de sección es una pista, no protagonista.** Un borde de 2 a 3 px, el ícono, el fondo del breadcrumb. El área de trabajo sigue en neutros, porque los datos son lo importante.
- **Los estados no se heredan.** Un error en Ventas sigue siendo rojo de error, no ámbar de sección.
- **Las gráficas usan una escala secuencial del color de sección** para una sola variable. Para comparar categorías se usa una paleta categórica aparte y probada en daltonismo.
- **Máximo de 5 a 7 colores de sección.** Si hay más secciones, agrúpalas por familia (todas las de operación en tonos fríos, todas las de negocio en cálidos).

## Color en scrollytelling: el fondo como narrador

- **Cada capítulo tiene un "clima" de color.** Por ejemplo: problema (neutro frío, oscuro, poca saturación), conflicto (fondo cálido intenso, tensión), solución (claro, la marca con su croma completo), cierre o CTA (el color de marca sólido, que es el "momento").
- **Hay que hacer la transición, no un corte.** Interpola el fondo entre capítulos con el scroll (en OKLCH, con `color-mix(in oklch, …)`, el paso intermedio no se ensucia como en RGB).
- **Ilumina para la esperanza, oscurece para la gravedad.** La luminosidad marca más el ánimo que el matiz. Una historia que va de oscuro a claro se siente como un avance.
- **Ancla con un color constante.** El acento de marca aparece en todos los capítulos (subrayados, cifras clave) para que el cambio de fondo no rompa la identidad.
- **Revisa el contraste en cada estado del fondo**, incluido el punto medio de la transición. Ahí es donde suele fallar.
- **Respeta `prefers-reduced-motion`.** Si está activo, los cambios de fondo se hacen por corte suave en lugar de animación continua.

---

## Banco de preguntas (para hacerle al equipo o al cliente antes de diseñar)

1. Si tu marca fuera una persona, ¿cómo te gustaría que la gente se sintiera después de hablar con ella? Dame tres palabras.
2. ¿Ya tienen logo o colores que debamos respetar, o empezamos desde cero?
3. ¿Qué colores usan sus 3 o 4 competidores principales? ¿Queremos parecernos a ellos para inspirar confianza o distinguirnos?
4. ¿Hay algún color que **no** quieran por ningún motivo, ya sea por gusto, por política, por religión o porque se parece a otra marca?
5. ¿Quién va a usarlo y en qué momento? ¿Gente joven en el celular, de noche? ¿Equipos de oficina 8 horas frente al panel?
6. ¿La historia que contamos va de un problema hacia una solución? ¿Qué debe sentir la persona al inicio y qué al final?
7. ¿El panel necesita distinguir secciones o áreas del negocio? ¿Cuántas son y cuáles son las más importantes?
8. ¿Necesitan modo oscuro desde el día uno, o el modo claro es suficiente para el demo?
9. ¿Se va a ver en proyector o pantalla grande durante la presentación? (los proyectores lavan los colores claros y bajan el contraste)
10. ¿Hay algo mexicano o latino que quieran que se sienta, como calidez, fiesta, tradición u orgullo? ¿O prefieren algo más global y neutro?
11. ¿Qué es lo **único** que la persona debe hacer en cada pantalla? Ahí va el color de acento.

---

## Fuentes

- Jonauskaite, D. et al. (2020). *Universal Patterns in Color-Emotion Associations Are Further Shaped by Linguistic and Geographic Proximity.* Psychological Science 31(10). https://infoscience.epfl.ch/record/280269 · PDF: https://biopen.bi.no/bi-xmlui/bitstream/11250/2761614/1/Jonauskaite_etal_2020_PsychScience.pdf
- Elliot, A. J. y Maier, M. A. (2014). *Color Psychology: Effects of Perceiving Color on Psychological Functioning in Humans.* Annual Review of Psychology 65. https://pubmed.ncbi.nlm.nih.gov/23808916/
- Elliot, A. J. (2015). *Color and psychological functioning: a review of theoretical and empirical work.* Frontiers in Psychology. https://www.frontiersin.org/articles/10.3389/fpsyg.2015.00368/full
- SenseLatam 2020. *Colors listening: what are the colors telling us in Latin America?* (Argentina, Brasil, Colombia, México). https://proceedings.science/senselatam-2020/papers/colors-listening--what-are-the-colors-telling-us-in-latin-america-?lang=es
- Evil Martians. *OKLCH in CSS: why we moved from RGB and HSL.* https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl
- Selector y verificador de gama OKLCH: https://oklch.com
- Radix Colors. *Understanding the scale.* https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale
- Material Design 3. *Tone-based surface colors.* https://material.io/blog/tone-based-surface-color-m3 · Roles de color: https://m3.material.io/styles/color/roles
- Material Design 2. *Dark theme.* https://m2.material.io/design/color/dark-theme
- Refactoring UI. *Building your color palette.* https://www.refactoringui.com/previews/building-your-color-palette
- W3C WAI. *Understanding SC 1.4.3 Contrast (Minimum).* https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html · 1.4.11: https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
- Smashing Magazine. *A Complete Guide To Dark Mode On The Web.* https://www.smashingmagazine.com/2020/04/dark-mode-complete-guide/
- Tailscale. *The heart of dark mode.* https://tailscale.com/blog/heart-of-dark-mode
- Lea Verou. *Dark mode in 5 minutes, with inverted lightness variables.* https://lea.verou.me/2021/03/inverted-lightness-variables/
- Adobe Color (armonías y verificador de accesibilidad para daltonismo): https://color.adobe.com
- Sobre la estética "IA morada": https://dev.to/alanwest/why-every-ai-built-website-looks-the-same-blame-tailwinds-indigo-500-3h2p · https://www.youware.com/blog/how-we-escaped-the-purple-prison-of-ai-frontends
- Color y cultura (práctico, contrastar con lo académico): https://localizejs.com/articles/the-meaning-of-colors-across-cultures
