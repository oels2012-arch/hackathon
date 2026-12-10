# 01 · Tipografías: qué comunican y cómo elegirlas con intención

> Para: hackathon de diseño web con scrollytelling (historias que avanzan al hacer scroll) y paneles SaaS (tableros de software).
> Regla del usuario: **prohibidas** Inter, Roboto, Arial, Helvetica, Open Sans, Lato, Montserrat, Poppins, Space Grotesk y system-ui (la letra por defecto del sistema). Son las que una IA pone "en automático" y hacen que todo se vea igual.

---

## Hallazgos clave

- **La letra se lee antes que el texto.** El cerebro registra la forma (redonda, filosa, ancha, apretada) antes de entender las palabras. Por eso la tipografía es tono de voz visual.
- **Redondo = amable, filoso = tenso.** Estudios de percepción (Velasco et al., 2015; Medved et al., 2023) encontraron que las letras redondeadas se asocian con "dulce", agradan más y se procesan con más facilidad; las angulosas se asocian con "amargo/ácido" y con sensación de amenaza o dureza.
- **Las condensadas (estrechas y altas) tienden a sentirse más serias, urgentes e incluso tristes**; las extendidas (anchas) se sienten estables, poderosas, "de marca premium tech".
- **El peso cambia la emoción tanto como la familia.** La misma letra en Black grita; en Light susurra. Elegir familia y peso son dos decisiones separadas.
- **El contraste entre trazos gruesos y finos (típico de las serif de moda o "didonas") = lujo, editorial, moda.** Poco contraste = honesto, funcional, cotidiano.
- **La altura de las minúsculas (x-height) define la legibilidad en tamaños chicos.** En paneles SaaS gana la letra con minúsculas altas y aperturas abiertas (la "c" y la "e" no se cierran).
- **Con 2 familias basta; 3 es el máximo** (display + texto + acento monoespaciada). Más que eso parece improvisado.
- **Lo distintivo vive en el titular.** El texto largo debe ser cómodo y casi invisible; la personalidad se pone en los títulos grandes, números y etiquetas.
- **Fontshare (de Indian Type Foundry) y Google Fonts tienen hoy decenas de alternativas gratuitas con personalidad** que sustituyen a las genéricas sin costo. Pangram Pangram es gratis solo para pruebas/uso personal; para publicar se paga licencia.

---

## Qué comunica cada familia

| Familia | Cómo es | Qué comunica | Úsala para | Cuidado con |
|---|---|---|---|---|
| **Serif clásica / de libro** | "Patitas" al final de los trazos | Tradición, confianza, cultura, autoridad | Texto largo editorial, finanzas, legal, periodismo | Verse anticuada si el resto es rígido |
| **Serif display / alto contraste** | Trazos muy gruesos vs. muy finos | Lujo, moda, drama, sofisticación | Titulares gigantes en scrollytelling, marcas premium | Ilegible en tamaños chicos |
| **Sans geométrica** | Construida con círculos y líneas rectas | Modernidad, orden, optimismo tech | Marcas de producto, hero de landing | Fría o infantil si es muy redonda |
| **Sans grotesca / neo-grotesca** | Sin patitas, sobria, algo irregular | Neutralidad, honestidad, "suizo", eficiencia | Interfaces, paneles, marcas directas | Es la zona más "genérica": elige una con carácter |
| **Sans humanista** | Basada en la caligrafía, trazos con ritmo | Cercanía, calidez, accesibilidad | Salud, educación, apps para gente no técnica | Puede verse "blanda" |
| **Display / experimental** | Formas exageradas, cortes raros | Actitud, cultura, rebeldía, evento | Solo titulares cortos, portadas, hero | Nunca para párrafos |
| **Monoespaciada (mono)** | Todas las letras miden lo mismo | Código, precisión, datos, "detrás de cámaras" | Números de dashboard, etiquetas, acentos | Cansa en texto largo |
| **Condensada** | Estrecha y alta | Urgencia, impacto, deporte, noticia | Titulares que deben caber en poco ancho, cifras grandes | Tristeza/seriedad; mala en texto |
| **Slab serif** | Patitas rectangulares gruesas | Robustez, industria, confianza "de obrero" | Marcas artesanales, retro, campañas | Pesada si abusas |
| **Script / manuscrita** | Parece escrita a mano | Intimidad, romance, juego, lo humano | Una palabra de acento, firma | Femenina/casual por estereotipo; ilegible en UI |

## Qué comunica cada peso

| Peso | Sensación | Cuándo |
|---|---|---|
| Thin / Light (100–300) | Elegancia, calma, lujo silencioso, fragilidad | Titulares enormes (60px+) sobre fondo limpio; nunca texto chico |
| Regular (400) | Neutral, lectura | Párrafos |
| Medium / Semibold (500–600) | Seguridad sin gritar | Botones, etiquetas, títulos de tarjetas en SaaS |
| Bold (700) | Énfasis, decisión | Subtítulos, cifras clave |
| Black / Heavy (800–900) | Urgencia, fuerza, agresividad, volumen alto | Una frase de impacto por pantalla, máximo |

**Truco de contraste:** combinar extremos (Black + Light) de la misma familia se siente intencional; pesos vecinos (500 vs 600) se ven como un error.

---

## Tabla maestra: emoción / caso de uso → tipografías NO genéricas

GF = Google Fonts (gratis, licencia abierta). FS = Fontshare (gratis para uso comercial; revisa la licencia en fontshare.com). VT = Velvetyne (libre, licencia abierta). PP = Pangram Pangram (de pago; prueba gratis). Klim / Grilli / Dinamo = de pago.

| Emoción / caso | Opciones (dónde · ¿gratis?) |
|---|---|
| **Agresiva / urgente** | Anton (GF · sí) · Big Shoulders Display (GF · sí) · Tanker (FS · sí) · Druk (Commercial Type · pago) |
| **Lujosa / editorial** | Instrument Serif (GF · sí) · Gambetta o Boska (FS · sí) · Playfair Display está muy usada: mejor Gloock (GF · sí) · PP Editorial New (PP · pago) |
| **Confiable / institucional** | Newsreader (GF · sí) · Source Serif 4 (GF · sí) · Zodiak (FS · sí) · Tiempos (Klim · pago) |
| **Juguetona / amable** | Bricolage Grotesque (GF · sí) · Chillax (FS · sí) · Fredoka (GF · sí) · Gochi Hand solo para acentos (GF · sí) |
| **Técnica / precisa** | JetBrains Mono (GF · sí) · IBM Plex Mono (GF · sí) · Geist Mono (GF · sí) · Departure Mono (gratis, departuremono.com) |
| **Moderna tech / producto SaaS** | Satoshi (FS · sí) · General Sans (FS · sí) · Geist (GF · sí) · Switzer (FS · sí) |
| **Fría, suiza, neutral con carácter** | Hanken Grotesk (GF · sí) · Schibsted Grotesk (GF · sí) · Familjen Grotesk (GF · sí) · PP Neue Montreal (PP · pago) |
| **Expresiva / cultura / evento** | Syne (GF · sí) · Clash Display (FS · sí) · Unbounded (GF · sí) · Basteleur o Karrik (VT · sí) |
| **Cálida / humanista (salud, educación)** | Figtree (GF · sí) · Onest (GF · sí) · Erode (FS · serif · sí) · Fraunces (GF · sí) |
| **Retro / industrial / artesanal** | Roboto Slab NO; mejor Zilla Slab (GF · sí) · Young Serif (GF · sí) · Bevan (GF · sí) |
| **Futurista / sci-fi** | Panchang (FS · sí) · Michroma (GF · sí) · Unbounded (GF · sí) |
| **Datos grandes en dashboards** | Geist Mono (GF) · Cabinet Grotesk con números tabulares (FS) · Big Shoulders (GF) · JetBrains Mono (GF) — todas gratis |

> Tip: Fraunces, Bricolage Grotesque, Geist y Big Shoulders son **variables** (un solo archivo con todos los pesos y, en algunos casos, ancho u "óptico"). Esto permite animar el peso y ahorra carga.

---

## Combinaciones probadas (pairings)

Fórmula: **Display (personalidad) + Texto (comodidad) + Acento mono (datos/etiquetas)**. Contrasta en una sola dimensión fuerte (serif vs sans, ancho vs estrecho) y empata en otra (altura de minúsculas, época).

| Proyecto / tono | Display | Texto | Acento | Todo gratis |
|---|---|---|---|---|
| Scrollytelling editorial de lujo | Instrument Serif | Satoshi | JetBrains Mono | Sí |
| Historia de datos tipo periódico | Newsreader (display, itálica) | Schibsted Grotesk | IBM Plex Mono | Sí |
| SaaS moderno y serio | General Sans (Semibold) | Switzer | Geist Mono | Sí |
| SaaS con alma cálida | Fraunces (suave, "SOFT" alto) | Figtree | Geist Mono | Sí |
| Campaña urgente / activista | Anton o Tanker | Hanken Grotesk | Departure Mono | Sí |
| Startup expresiva / cultura | Clash Display | Satoshi | JetBrains Mono | Sí |
| Marca juguetona | Bricolage Grotesque (ExtraBold, ancho) | Onest | — | Sí |
| Tech futurista | Unbounded | Geist | Geist Mono | Sí |
| Editorial premium (pago) | PP Editorial New | PP Neue Montreal | PP Fraktion Mono | No |

---

## Escala tipográfica y contraste (cómo dar jerarquía)

- **Escala = una proporción fija entre tamaños.** Partes de un tamaño base de texto y multiplicas.
  - **1.2 (tercera menor):** compacta → paneles SaaS, mucha información.
  - **1.25 (tercera mayor):** equilibrada → sitios de producto.
  - **1.333 – 1.5 (cuarta / quinta):** dramática → scrollytelling, landing.
  - Scrollytelling puede "romper" la escala a propósito: un titular de 120–200px junto a texto de 18px es el efecto buscado.
- **Texto de lectura en web:** 16–20px, líneas de 45–90 caracteres, interlineado 1.4–1.6 (Butterick recomienda 120–145% del tamaño).
- **Titulares grandes:** interlineado más apretado (0.9–1.1) y letras un poco más juntas (tracking negativo, −1% a −3%).
- **Etiquetas en MAYÚSCULAS:** pequeñas (11–13px) y con más espacio entre letras (+5% a +12%).
- **Números en dashboards:** activa "números tabulares" (todos los dígitos del mismo ancho) para que las cifras no "bailen" al cambiar. Mono o grotesca con esa opción.
- **Contraste se logra con 5 palancas:** tamaño, peso, familia, color, espacio. Usa 2 a la vez, no las 5.
- **Contraste de color mínimo:** 4.5:1 para texto normal y 3:1 para texto grande (WCAG, la norma de accesibilidad web).

---

## Reglas prácticas

1. **Empieza por la emoción, no por la fuente.** Escribe 3 adjetivos de la marca (ej. "precisa, cálida, valiente") y busca letra que cumpla 2 de 3.
2. **Prueba con el texto real**, no con "Lorem ipsum": el titular verdadero, un número real del dashboard, la palabra más larga en español (acentos, ñ, ¿¡).
3. **Revisa que tenga español completo:** á é í ó ú ñ ü ¿ ¡ y comillas « ». Muchas display gratuitas fallan aquí.
4. **Una sola fuente "rara".** Si el titular es expresivo, el texto debe ser tranquilo. Dos protagonistas se pelean.
5. **Para SaaS prioriza:** minúsculas altas, números tabulares, buen Medium/Semibold, y que se lea a 12–14px.
6. **Para scrollytelling prioriza:** un display que aguante tamaño gigante, ojalá variable (para animar peso o ancho).
7. **Evita el "look IA":** Inter + degradado morado + tarjetas redondeadas es la firma del diseño genérico. Cambiar solo la letra ya rompe la mitad del efecto.
8. **Usa la itálica real de una serif** como acento emocional dentro de un titular sans ("Tus datos, *por fin* claros"). Es barato y se siente de estudio editorial.
9. **No más de 2–3 pesos por familia** en una página.
10. **Carga solo lo que usas:** pocos pesos y, si puedes, una versión variable. Tipografía pesada = página lenta.

---

## Banco de preguntas (para el usuario, antes de diseñar)

1. ¿Tu marca habla como un amigo, como un experto o como un rebelde?
2. Si tu marca fuera una persona entrando a una sala, ¿llega en traje, en sudadera o en chamarra de cuero?
3. ¿Qué quieres que la gente sienta en los primeros 3 segundos: confianza, emoción, urgencia, calma o curiosidad?
4. ¿Quién lo va a leer más: gente técnica que vive en el tablero todo el día, o público general que llega una sola vez?
5. ¿Hay mucho texto largo para leer o casi todo son titulares cortos y números?
6. ¿Prefieres que se vea "de revista", "de app moderna", "de periódico" o "de evento/festival"?
7. ¿Hay alguna marca o sitio cuya letra te encante… y alguno que te parezca aburrido o "de plantilla"?
8. ¿Tu marca es más redonda y amable, o más filosa y directa?
9. ¿Necesitamos que todo sea gratis, o hay presupuesto para una licencia de pago?
10. ¿Ya tienes logotipo o colores? ¿Qué letra usa tu logo?

---

## Fuentes

- Google Fonts Knowledge — Choosing type: https://fonts.google.com/knowledge/choosing_type
- Google Fonts Knowledge — Pairing typefaces: https://fonts.google.com/knowledge/choosing_type/pairing_typefaces
- Google Design — Choosing web fonts, a beginner's guide: https://design.google/library/choosing-web-fonts-beginners-guide
- Butterick's Practical Typography — Typography in ten minutes: https://practicaltypography.com/typography-in-ten-minutes.html
- Velasco et al. (2015), "Predictive packaging design: tasting shapes, typefaces…", i-Perception: https://pmc.ncbi.nlm.nih.gov/articles/PMC4934647
- Medved et al. (2023), letras redondas vs angulosas y emoción al leer, Frontiers in Psychology: https://www.frontiersin.org/articles/10.3389/fpsyg.2023.1107839
- Fast Company — The surprising psychology of fonts (estudio Monotype/Neurons, con matices): https://www.fastcompany.com/90757581/the-surprising-psychology-of-fonts
- Creative Bloq — 5 traits that define a typeface's personality: https://www.creativebloq.com/features/5-traits-that-define-a-typefaces-personality
- Purdue OWL — Font personality: https://owl.purdue.edu/owl/general_writing/visual_rhetoric/using_fonts_with_purpose/font_personality.html
- Fontshare (ITF, gratuitas): https://www.fontshare.com
- Pangram Pangram (pago, prueba gratis): https://pangrampangram.com
- Velvetyne (libres): https://velvetyne.fr
- Typewolf — tendencias y pairings: https://www.typewolf.com
- Fonts In Use — archivo de uso real: https://fontsinuse.com
- WCAG 2.2 contraste mínimo: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html
