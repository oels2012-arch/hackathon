# Análisis de las 3 webs de referencia

*Cómo lo revisé:* descargué el código de cada página y sus archivos de estilo para sacar el texto, las letras que cargan, los colores y las herramientas de animación. También busqué si ganaron premios. **Lo que no pude ver es el movimiento en sí**, porque eso solo se aprecia en un navegador. Todo lo que diga de animaciones es lo que se deduce del código, y lo marco como **(por confirmar visualmente)**.

---

## 1. Genie Studio — geniestudio.app

### Qué es y a quién le habla
- **Qué es:** una herramienta con inteligencia artificial que aprende tu marca (colores, tono, estilo) y te genera imágenes para usar en tu web, redes, etc.
- **A quién le habla:** a diseñadores, equipos de marketing y fundadores de startups que necesitan imágenes "de su marca" rápido y sin empezar de cero.
- **Propósito:** **vender**. Es una página para que te registres. El botón "Sign up" (registrarte) aparece unas 5 veces.
- **Lugar en el embudo:** cubre todo el camino en una sola página. Primero te engancha, luego te explica cómo funciona, te muestra el precio, te convence con opiniones y al final te cierra con el registro.

### La historia de arriba a abajo
1. **Portada:** "Diseños / Diseñadores / Equipos… no tienen que empezar de cero". Es alivio: "ya no sufras con la hoja en blanco". Abajo dice "Get visuals true to your brand identity" (imágenes fieles a tu marca) y tiene el botón **Sign up**.
2. **"Start with style. Not a blank canvas."** Explica que Genie aprende tu marca y te arma un estilo. La emoción es confianza.
3. **"Create Like Magic"**, con letras separadas: C r e a t e / L i k e / M a g i c. Es el momento "wow", y casi seguro las letras se animan. Luego viene "Just tap, tweak, and poof, it's done" (toca, ajusta y listo). Aquí hay una biblioteca de estilos que se descubre al pasar el mouse.
4. **"There's more":** muestra funciones como tarjetas con mini pantallas falsas de la app. Puedes armar colecciones ("Website Assets, 32 images"), invitar a tu equipo ("Bukola, You, +4") y mejorar tus instrucciones (de "una moneda flotando" pasa a una descripción rica). Busca dar ganas: "mira lo fácil que es".
5. **Precio:** "One plan perfect for everyone", $9.99 USD al mes pagando el año (-25%), contra $15 al mes. Da claridad y quita miedo.
6. **Opiniones:** "Made for designers, loved by dreamers". Son 8 frases de gente real con su cargo, en dos filas que se deslizan solas (el texto viene repetido, que es la señal típica de una cinta infinita). Sirve como prueba social.
7. **Preguntas frecuentes:** si se puede usar en equipo, en qué formatos se descarga, si hay prueba gratis de 14 días, qué pasa si cancelas. Quita objeciones.
8. **Cierre:** "Let's Create Magic — Bring the idea. We'll bring the sparkles" (tú pon la idea, nosotros la chispa), con el botón **Sign up**.

- **Menú de arriba:** logo, "How it works", "Pricing" y el botón "Sign up".
- **Llamado a la acción:** "Sign up", siempre el mismo y repetido.

### Tipografías
- **Aeonik** (versión de prueba, el archivo se llama "AeonikTRIAL-Medium"). Es una letra sin adornos, geométrica y redonda, muy de startup de tecnología. Se siente amable, moderna y limpia.
- **Geist** (de Google Fonts, la letra de Vercel). Es una letra técnica, neutral y muy legible, para los textos chicos.
- **Qué comunican:** "somos tecnología, pero amigable". Nada serio ni corporativo.
- Ojo: usan la **versión de prueba** de Aeonik, que no se debe usar en un producto real sin pagar la licencia.

### Colores
| Color | Hex | Sentido |
|---|---|---|
| Azul eléctrico | `#0099FF` | Color principal: botones y acentos. Energía y tecnología |
| Azul marino muy oscuro | `#001F47` | Textos. Serio pero no negro puro, más suave |
| Blanco y grises azulados | `#FFFFFF`, `#F6F7F8`, `#EAF0F6`, `#D0DCE7` | Fondos limpios y aireados |
| Celestes | `#CCE7FF`, `#99CFFF`, `#5CBEFF` | Variantes suaves del azul |
| Pasteles de acento | `#FFF2BE` (amarillo), `#FFCFB4` (durazno), `#E4CCFF` (lila), `#A8ECC7` (menta) | Toques juguetones, la "magia" |

Sentido general: una web clara, fresca y optimista, con un azul que manda y pasteles que la hacen divertida.

### Movimiento y tecnología
- **Hecha con:** Astro, una forma de armar webs rápidas.
- **Animaciones con:** GSAP con ScrollTrigger (cosas que se mueven conforme bajas), GSAP Flip (elementos que cambian de lugar o tamaño con suavidad) y Lenis (hace que el scroll se sienta suave, como deslizarse).
- **Rive:** tienen una animación interactiva en la portada (archivo `hero.riv`). Rive sirve para animaciones tipo caricatura, ligeras, que reaccionan al mouse. Una reseña en Contra menciona un "avatar de genio animado". **(por confirmar visualmente)**
- Lo que se deduce, **(por confirmar visualmente)**:
  - Las letras de "Create Like Magic" probablemente aparecen una por una.
  - En la portada, las palabras "Designs / Designers / Teams" seguramente rotan.
  - Las tarjetas de funciones probablemente se arman al hacer scroll.
  - Las opiniones se deslizan en una cinta infinita.

### Qué vale la pena calcar
- Explicar el producto con **mini pantallas falsas de la app** en vez de texto largo. Se entiende en 2 segundos.
- Una sola acción repetida en toda la página (un solo botón, siempre el mismo).
- La fórmula completa de venta en orden: problema, cómo funciona, funciones, precio, opiniones, preguntas y cierre.
- Un azul fuerte con pasteles de acento: se ve alegre sin perder orden.
- Un personaje o ilustración animada en la portada que le da alma a la marca.

### Qué NO calcar
- Opiniones que suenan a "promesa" ("cuando Genie cumpla…") se ven débiles. Mejor usar resultados reales.
- La fuente en versión de prueba (problema legal).
- Es bastante "plantilla de startup": muy bonita, pero no tan memorable como las otras dos. Si el hackathon premia originalidad, hay que ponerle algo propio.

### 3 preguntas para ti sobre Genie
1. ¿Qué te gusta más de Genie: el genio animado de arriba, las mini pantallas de la app que explican las funciones o lo limpio y alegre de los colores?
2. ¿Te gustaría que tu página también tenga precio y botón de registro (para vender ya), o solo quieres que la gente se emocione y deje su correo?
3. ¿El tono "mágico" y juguetón ("poof, it's done") va con tu proyecto, o prefieres algo más serio o más elegante?

---

## 2. Savor — savor.it

### Qué es y a quién le habla
- **Qué es:** una empresa de comida que hace grasas reales (mantequilla, aceites) sin animales, sin granjas y sin fertilizantes, con un proceso a partir de carbono, agua y calor. Su promesa: "grasas de verdad, no un sustituto".
- **A quién le habla:** a gente curiosa por la comida del futuro, a la prensa, a inversionistas, a chefs y restaurantes, y a gente preocupada por el planeta. Hoy no le vende directamente a alguien que va al súper.
- **Propósito:** **mostrar y enamorar**, no vender. Es una web de marca. No hay botón de "comprar".
- **Lugar en el embudo:** la parte de arriba del embudo. Busca que la gente conozca la marca, le crea y se quede pendiente. La única acción es **suscribirse al boletín** ("Join now").
- **Reconocimiento:** la hizo la agencia **Resn**. Ganó **Sitio del Día en Awwwards** (10 sep 2025, con premio a desarrollo) y es **ganadora de los Webby 2026** en la categoría de Comida y Bebida. Es la más premiada de las tres.

### La historia de arriba a abajo
1. **Portada con video a pantalla completa:** "Pure, versatile, sustainably-made fats" (grasas puras, versátiles y sostenibles) y un botón "Watch Episode" (ver episodio). Busca intriga y apetito.
2. **Misión:** "Reviving an elemental process to produce food for us all while sustaining our planet" (revivimos un proceso elemental para alimentarnos a todos y cuidar el planeta). Da asombro y propósito.
3. **Proceso:** "From butter to palm oil — We craft delicious fats — Without depleting Earth's resources". La emoción es "¿cómo es posible?".
4. **La lista del "sin":** "Without… animals / hormones / antibiotics / farmland / or fertilizers". Casi seguro las palabras van cambiando o tachándose una por una al hacer scroll **(por confirmar visualmente)**. Busca alivio, porque te quita culpas.
5. **El futuro:** "We're talking about a future where there's more of the foods we love & more room for wild things in wild places". Es esperanza: una frase partida en dos que se completa con el scroll.
6. **"Real fats, real flavor. All our old favorites, just made a different way."** y "Our Foods": te muestra los productos. Da antojo y nostalgia.
7. **En la prensa:** logos de medios. Da credibilidad.
8. **Cierre:** "Hungry for more? Join our newsletter…" (¿te quedaste con hambre?) con el botón **Join now**, más el correo hello@savor.it.

- **Menú:** Home, Process, Foods, Mission, Journal, Contact.
- **Llamado a la acción:** "Join now", para el boletín. El secundario es "Watch Episode".

### Tipografías
- **Roslindale Display Condensed**, de la fundidora David Jonathan Ross. Es una letra con remates (tipo "de libro"), alta y angosta, con versiones en cursiva. Comunica tradición, cocina, calidez y algo editorial, como revista de gastronomía. Se usa en los títulos grandes.
- **Suisse Intl**, de Swiss Typefaces. Es la letra suiza limpia y precisa para los textos. Comunica ciencia y seriedad.
- **Suisse Intl Mono:** letra de máquina de escribir para detalles chicos. Da un toque de laboratorio.
- **Qué comunican juntas:** "cocina de la abuela + ciencia de laboratorio". Es exactamente su mensaje (comida de siempre, hecha de forma nueva). Ambas son letras de pago.

### Colores
| Color | Hex | Sentido |
|---|---|---|
| Crema / mantequilla clara | `#FFF9EB` | Fondo principal. Cálido, como masa o mantequilla |
| Vino / chocolate muy oscuro | `#370808` | Textos y fondos oscuros. Más cálido y apetitoso que el negro |
| Beige | `#F0E7D7`, `#E2D4BC` | Capas y tarjetas, papel antiguo |
| Café rojizo | `#522925` | Tono intermedio |
| Amarillo mantequilla | `#F8E47D` | Acento: la grasa, la mantequilla, lo dorado |

Sentido general: **todo es comestible**. No hay ni un azul ni un gris frío. La paleta "sabe" a mantequilla, pan y chocolate.

### Movimiento y tecnología
- **Hecha con:** Vue (con Vite), y los textos e imágenes se administran desde Sanity, un panel para editar contenido.
- **Animaciones con:** GSAP con ScrollTrigger (lo que pasa al bajar), Lenis (scroll suave) y Rive (animaciones ilustradas e interactivas). También hay rastros de WebGL, que son gráficos avanzados dibujados por la computadora.
- Hay un componente llamado **"BubbleLoader"** y medidas de "burbujas" en el código. Se deduce una animación de **burbujas** (como grasa o aceite) mientras carga o en transiciones **(por confirmar visualmente)**.
- Video de fondo en la portada, que se reproduce solo y sin sonido.
- El texto partido ("Without… animals… hormones…", "more of… / room for…") es típico de frases que se arman conforme haces scroll **(por confirmar visualmente)**.
- La reseña de Awwwards destaca justo: "main scroll, storytelling, typography, scroll animations" (el scroll como narrador y la tipografía como protagonista).

### Qué vale la pena calcar
- **Una paleta 100% coherente con el producto.** Si tu proyecto es de comida, que los colores "sepan".
- **Pareja de letras con mensaje:** una con remates para la emoción y una limpia para la información.
- **Frases cortas que se arman con el scroll.** El texto mismo es el espectáculo y no necesitas mil fotos.
- **Pocas palabras por pantalla.** Cada pantalla dice una sola idea.
- La "lista de lo que NO tiene" como recurso visual poderoso.
- Un cierre simpático ("Hungry for more?") con una sola acción.

### Qué NO calcar
- No explica casi nada concreto: precios, dónde comprar, cómo funciona en detalle. Para un hackathon donde los jueces quieren entender rápido, puede quedar muy "poética".
- Video pesado más animaciones 3D más burbujas: es mucho trabajo y puede ir lento en un celular. En un hackathon con poco tiempo es arriesgado.
- Las fuentes son de pago. Habría que buscar alternativas gratis parecidas: por ejemplo, Fraunces o Playfair Display para los títulos, e Inter para los textos.

### 3 preguntas para ti sobre Savor
1. ¿Qué te gusta más de Savor: cómo las frases se van armando al bajar, el tono poético de los textos o los colores cremosos tipo mantequilla?
2. ¿Te gusta que la página casi no venda (solo pide el correo), o necesitas que la tuya sí lleve a comprar, registrarse o agendar?
3. ¿Te imaginas un video a pantalla completa en tu portada? Si sí, ¿ya tienes video o habría que crearlo?

---

## 3. Sage East — sageeast.com

### Qué es y a quién le habla
- **Qué es:** el portafolio de Sage East, fotógrafa y directora entre Nueva York y Los Ángeles. Ha trabajado para Nike, Adidas, Google, Netflix, Ebony, Serena Williams, Simone Biles, Diana Ross e Issa Rae.
- **A quién le habla:** a directores de arte, agencias de publicidad, revistas y marcas que buscan a quién contratar para una campaña.
- **Propósito:** **mostrar trabajo**, que el portafolio hable solo. No vende un producto: vende a la persona.
- **Lugar en el embudo:** la parte de "evaluación". El cliente ya escuchó de ella y entra a ver si su estilo encaja. La acción final es contactarla o bajar su PDF.
- **Reconocimiento:** la hizo **The Blackpepper Studio** (desarrollador: Nkenna Amadi). Ganó **Sitio del Día en Awwwards** (29 feb 2024) y aparece en Lapa Ninja, Fonts In Use y UI/UX Showcase.

### La historia de arriba a abajo
1. **Pantalla de carga:** "Loading 0%", un contador que sube. Crea expectativa, como cuando se apagan las luces del cine.
2. **Presentación:** "VISUAL storyteller — PHOTOGRAPHER AND DIRECTOR" (narradora visual, fotógrafa y directora). Da identidad.
3. **La frase que la define:** "I don't shoot what it looks like, I shoot what it feels like" (no fotografío cómo se ve, fotografío cómo se siente). Es pura emoción y es la tesis de toda la web.
4. **El trabajo:** unos 12 proyectos (Serena Williams / RO, Nike x Warriors, Simone Biles / Powerade, Issa Rae, Diana Ross…), cada uno con su categoría (Advertising, Editorial, Motion). Muchos son **videos que se reproducen solos**. Busca impresionar y dar credibilidad con nombres famosos.
5. **Abajo hay 3 formas de ver el trabajo:** GRID (cuadrícula), LIST (lista) y SCROLL (desfile), además de un contador de 0% que parece medir tu avance. Te da control y te invita a jugar.
6. **Pie:** "© ALL RIGHTS RESERVED", Instagram, LinkedIn y "Site by The Blackpepper Studio".

- **Menú:** "Works +" (se abre con Advertising, Editorial, Diary, Motion y PDF), About y Contact.
- **Llamado a la acción:** suave. "Contact" y "PDF" (su portafolio descargable). No hay botón grande.

### Tipografías
- **Romie**, de la fundidora Margins Type. Es **una sola letra para toda la web**, con versión normal y cursiva. Romie es una letra con remates, elegante, con curvas muy marcadas y algo "de moda" o editorial, como portada de revista.
- **Qué comunica:** sofisticación, sensibilidad, arte. Usar una sola letra hace que todo se sienta muy cuidado y con personalidad (lo confirma Fonts In Use: "Romie como única familia tipográfica").
- Hay más de 60 textos preparados para animarse letra por letra (con la herramienta Splitting). O sea, los títulos aparecen letra por letra o palabra por palabra **(por confirmar visualmente)**.

### Colores
| Color | Hex | Sentido |
|---|---|---|
| Negro | `#000000` | Fondo o texto principal. Galería, cine, deja que las fotos brillen |
| Arena / ocre | `#B5650E` | Acento cálido, como piel o atardecer |
| Crema | `#DCCEB3` | Fondo suave, papel |
| Café profundo | `#743200` | Tono tierra |
| Rosa | `#EA8E91` | Detalle puntual |

Sentido general: tonos **tierra y piel** con negro. Es cálido, humano, elegante. Los colores están nombrados en el código como "sage-sand", "sage-cream" y "sage-brown", o sea, es una paleta hecha a medida para ella.

### Movimiento y tecnología
- **Hecha con:** Webflow (un constructor visual de webs) más código a la medida.
- **Animaciones con muchas herramientas a la vez:**
  - **GSAP con ScrollTrigger:** animaciones al hacer scroll.
  - **GSAP Flip:** cuando cambias entre GRID, LIST y SCROLL, las fotos probablemente "vuelan" a su nuevo lugar en vez de saltar **(por confirmar visualmente)**.
  - **GSAP Draggable:** algo se puede **arrastrar con el mouse**, quizá la galería **(por confirmar visualmente)**.
  - **Splitting:** letras que aparecen una por una.
  - **Barba:** transiciones suaves entre páginas, sin pantallazo blanco.
  - **Lenis:** scroll suave.
  - **Three.js:** gráficos 3D. Usa planos, partículas y detección del mouse, así que probablemente las fotos se deforman o tienen un efecto de "líquido" o partículas al pasar el mouse **(por confirmar visualmente)**.
- Pantalla de carga con porcentaje.
- Videos en movimiento constante, sin sonido.

### Qué vale la pena calcar
- **Una frase poderosa que resume todo** ("no fotografío cómo se ve, sino cómo se siente").
- **Una sola tipografía con personalidad** para toda la web. Es fácil de aplicar y se ve de alto nivel.
- **Dejar que las imágenes y los videos sean protagonistas**, con fondo oscuro y poco texto.
- **Botones para cambiar la forma de ver el contenido** (cuadrícula, lista, desfile). Es interactivo y divertido para un jurado.
- La **pantalla de carga con porcentaje** como "telón de apertura".
- La **paleta con nombre propio** (arena, crema, café): da sensación de marca.

### Qué NO calcar
- Usa unas 8 herramientas de animación juntas más 3D. Es muchísimo trabajo para un hackathon, y difícil de terminar bien.
- Pantalla de carga más 12 videos pesados: puede tardar en abrir, sobre todo con el internet del evento.
- El contacto está muy escondido. Si tu proyecto necesita que la gente haga algo (registrarse, comprar), aquí no hay un botón claro.
- Depende de tener **material visual de altísima calidad**. Sin fotos o videos buenos, el diseño se cae.

### 3 preguntas para ti sobre Sage East
1. ¿Qué te gusta más de Sage East: la frase grande y emocional, los videos que se mueven solos o poder cambiar entre cuadrícula, lista y desfile?
2. ¿Tienes fotos o videos propios y buenos para tu proyecto, o habría que generarlos o conseguirlos?
3. ¿Te gusta el fondo negro tipo galería de arte, o te late más un fondo claro y cálido como el de Savor?

---

## Patrones en común (esto es tu gusto)

- **El scroll cuenta una historia.** Las tres te llevan de la mano pantalla por pantalla: una idea por pantalla, nada amontonado.
- **Scroll suave.** Las tres usan **Lenis** (bajar se siente como deslizarse) y las tres usan **GSAP** para animar conforme bajas. Es la misma "receta" técnica, y es buena señal para el hackathon porque está muy probada.
- **El texto también se mueve.** Frases partidas, letras que aparecen una por una, palabras que rotan. La tipografía es protagonista, no solo relleno.
- **Animaciones ilustradas o vivas.** Genie y Savor usan **Rive**, Sage usa **3D (Three.js)**. Te gusta que haya "algo vivo" en pantalla, no solo fotos quietas.
- **Paletas cortas y con intención.** De 3 a 5 colores, siempre con un fondo suave y un color oscuro que no es negro puro (azul marino, vino o café). Nada estridente.
- **Letras con personalidad.** Ninguna usa la letra genérica de siempre. Savor y Sage usan letras **con remates, elegantes y editoriales**; Genie usa una moderna y redonda. Las tres eligieron tipos de letra premium.
- **Frases cortas, emocionales y con gancho.** "Create like magic", "Real fats, real flavor", "I shoot what it feels like". Hablan de cómo te vas a sentir, no de datos técnicos.
- **Una sola acción clara (o casi ninguna).** Nada de 10 botones: "Sign up", "Join now" o "Contact". La experiencia va primero y la venta después.
- **Calidad de premio.** Dos de las tres ganaron Sitio del Día en Awwwards (Savor también un Webby). Tu gusto está en el nivel "web de agencia premiada": cuidada, con aire y con detalles finos.
- **Calidez humana.** Incluso la de tecnología (Genie) usa pasteles y un tono juguetón. Ninguna se siente fría ni corporativa.

---

### Fuentes consultadas
- Savor en Awwwards (Resn, Sitio del Día, 10 sep 2025): https://www.awwwards.com/inspiration/mobile-savor
- Savor en los Webby 2026: https://winners.webbyawards.com/2026/websites-and-mobile-sites/general-desktop-mobile-sites/food-drink/360412/savor
- Sage East y The Blackpepper Studio en Awwwards: https://www.awwwards.com/sites/the-blackpepper-studio
- Tipografía de Sage East (Romie) en Fonts In Use: https://fontsinuse.com/uses/62983/sage-east-branding-and-website
- Sage East en Lapa Ninja: https://www.lapa.ninja/elements/sageeast
- Genie Studio en Product Hunt: https://www.producthunt.com/products/geniestudio
- Animaciones de Genie en Contra: https://contra.com/p/3NQZQE2Q-genie-website-animations
