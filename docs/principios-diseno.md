# Principios de diseño (anti-slop) — web, paneles, accesibilidad

## Regla de referencias (siempre primero)
- Antes de diseñar, muestro referencias según lo que vamos a hacer.
- Si ya tienes un proyecto con colores/marca: no empiezo de cero; te digo qué mejorar y aun así muestro referencias.
- **Por cada referencia pregunto qué quieres sacar de ella y qué quieres calcar.**
- Palabras humanas, claras y breves. Nada de jerga de componentes. Ej.: "la forma en que aparecen las fotos al bajar", no "reveal con clip-path on scroll".
- En video pregunto qué te llama la atención: animaciones · movimiento de cámara · velocidad · ritmo · calidad de imagen · textura de las animaciones.

## Web
**Antes de diseñar** (3 respuestas obligatorias en `design-system/decisiones.md`):
1. ¿La web es para **vender/convertir** o para **mostrar información**?
2. ¿Qué papel juega en el **embudo**? (descubrir → considerar → decidir → comprar)
3. ¿Qué **segmento** la ve? (edad, contexto, desde qué dispositivo, qué le preocupa)

**Scrollytelling**
- Al bajar aparecen los gráficos y componentes, con **entrada y salida**, responsive.
- Ritmo medio: ni rápido ni lento (ver `investigacion/03-animacion.md`).
- **Los gráficos son protagonistas** y comunican igual o más que las palabras.

**Tipografía:** prohibidas las genéricas (Inter, Roboto, Arial, Helvetica, Open Sans, Lato, Montserrat, Poppins, Space Grotesk, system-ui). Varias tipografías con intención (protagonista + texto + acento). Ver `investigacion/01-tipografias.md`.

**Redacción:** persuasiva; cada texto es un **insight**. **Prohibidísimo** el párrafo largo (la web no es un PDF). Máximo ~2 líneas por bloque en móvil. Los textos también entran y salen animados, con variantes según lo que comunican.

**Color:** varios tonos acordes a la marca (principal, secundarios, acentos, neutros con tinte). Ver `investigacion/02-color.md`.

**Cards:** nada de información en cards. Si hace falta una, ocasional y con estilo gráfico muy distintivo, parte de la historia.

**Storytelling (arco completo)**
- **Header:** comunica algo + **llamado a la acción**.
- **En medio:** guía con emociones, tranquiliza, resuelve dudas (objeciones respondidas en orden).
- **Footer:** el usuario llega con **confianza** en el producto y **certeza** de lo que compra (prueba social, garantía, CTA final).

## Paneles
- También llevan storytelling: entras, entiendes el estado general, bajas al detalle.
- Secciones claras, poca información pero relevante (la técnica, a un clic).
- **De lo general a lo particular:** cada clic lleva a algo más específico.
- **Menú izquierdo** con secciones → subsecciones (ej. *Agentes* → Marketing, Recursos Humanos, Código).
- **Color en la navegación:** cada sección tiene su tono y sus subsecciones lo heredan (mismo tono, distinta luz). Nunca colores sin relación entre sección y subsección.
- Móvil: el menú izquierdo se vuelve barra inferior o cajón; mismo orden y mismos colores.

## Componentes
- Entradas y salidas **no iguales, pero con el mismo enfoque y propósito** → se define un "lenguaje de movimiento" de 3–4 reglas en el design system.
- Responsivos, característicos, con protagonismo consistente en la navegación.
- **Siempre hay loader** al cargar. Antes de hacerlo pregunto: cómo construirlo, ritmo (lento/medio/rápido), qué es (figura, ícono, luz, partículas que se arman) y si se liga a la temática (ej. Chefi: sartén salteando verduras).

## Accesibilidad y responsive
- Todo navegable con **Tab**, con foco visible, aunque haya scrollytelling (los elementos animados existen en el orden del documento; el foco no queda atrapado ni en elementos invisibles).
- `prefers-reduced-motion`: misma historia, sin movimiento fuerte.
- Contraste AA (4.5:1 texto normal, 3:1 grande/controles).
- **Móvil primero** (más de la mitad entra desde el celular); luego tablet y escritorio. Verificación en 390, 768 y 1440 px.

## Checklist anti-slop antes de entregar
- [ ] ¿Alguna tipografía prohibida? ¿Degradado morado-azul genérico?
- [ ] ¿Algún párrafo de más de 2–3 líneas? ¿Información metida en cards?
- [ ] ¿Todo entra con el mismo fade-up? (debe haber variantes con propósito)
- [ ] ¿El header tiene mensaje + CTA? ¿El footer da certeza?
- [ ] ¿Tab recorre todo con foco visible? ¿Reduced motion funciona?
- [ ] ¿Se ve bien en 390 px?
