# Decisiones de diseño — ¡YAKéDO!

## Web (las 3 respuestas obligatorias)
1. **¿Vender o informar?** Vender/convertir. (Eddy, 11 dic)
2. **Embudo:** todo el camino en una página (descubrir → considerar → decidir), estilo Genie: convence con la historia y **al final el plan**.
   - **Botón principal:** lleva directo al producto en versión **gratis (freemium)** para que el dueño aprenda usándolo. Un solo botón, repetido.
3. **Segmento:** cualquier negocio que **agenda citas** (ya NO "negocios con sillas"). Falta: edad y dispositivo principal.

## Posicionamiento
- Para negocios que viven de citas. En el titular la palabra del negocio **cambia en su lugar** (no carrusel): barbería, consultorio, estética, dentista, spa, estudio de tatuajes, nutrióloga, veterinaria, psicóloga, fisioterapia, salón de uñas, entrenador personal, clases de música, taller mecánico, fotógrafo, abogada, maestra particular, masajes, lavado de autos, estudio de yoga…
- El cómo funciona se cuenta como **un video dentro del scroll**: la historia avanza al bajar, con pantallas de la app que se arman (experiencia inmersiva).

## Nombres (Eddy, 11 dic)
- "Llenahuecos" → **Reagendamiento automático**. Frases: "Nadie se queda sin su cita" / "Deja de perder citas".
- "Panel que se transforma" → **El panel se adapta a ti**.

## Marca: qué transmite
- Amigable con el cliente, colores de **confianza y cercanía**; letras que den **profesionalismo** (sobre todo en el panel).
- Muestrario para elegir: https://claude.ai/artifact/UKi58ADBEnQMS3gTGagmny (4 paletas, 3 parejas de letras).

## Storytelling (aprobado por Eddy, 11 dic)
- Orden: carga → portada (giro que cambia + Pruébalo gratis) → problema → así de fácil (video en scroll) → clientes reservan (+ calendario) → reagendamiento automático (momento grande) → el panel se adapta a ti → para todos los giros → precio → preguntas → cierre con logo gigante.
- **En pantalla NO van los nombres de sección ni números.** Solo se representa lo que cada una comunica.
- Paletas y letras del muestrario v1: **rechazadas todas**. Esperando el logo de Eddy para partir de ahí.

## Logo elegido (Eddy, 11 dic) → `recursos/logo-elegido.pdf`
- Letra del logo: **Archivo Black**. La é es un **reloj verde**. Manos en pistolita a los lados; la mano deja una estela de íconos atrás.
- Colores exactos (medidos del PDF): tinta `#092727` · verde reloj `#01A66E` · azul petróleo `#0E82B5` · uva `#6558B2` · rosa `#D45B90` · miel `#AB731D` · fondos menta `#FCFEFD` / `#EEF4F2` / `#DAE5E1`.
- Muestrario v2 (sale del logo): https://claude.ai/artifact/TebWoFsd16iDnK55xPt871

## Loader (aprobado por Eddy, 11 dic)
- Partículas que se arman: los íconos llegan volando y forman la estela. Ritmo medio (~2 s).
- La é-reloj gira sus manecillas según lo cargado. Al terminar: las manos señalan, aparece ¡YAKéDO! y se convierte en el titular.

## Negocio (en propuesta, 11 dic)
- Créditos por uso. 3 planes. Gratis = SIN IA (reglas + cambios en pantalla en tiempo real con sus datos). Planes con IA más grandes. Base: adr/0006 (IA solo en 3 momentos: platicar, leer archivo, responder en el panel).

## Negocio v2 (11 dic, correcciones de Eddy)
- Precios YA incluyen IVA y comisión de tarjeta (los absorbe el precio).
- Gastos fijos reales: Neon gratis + Cloudflare ~$5 USD/mes (~$90 MXN). (El "$1,500" anterior estaba mal: suponía Neon de pago.)
- Cada tarea con IA SIEMPRE se cobra con margen (≥3× su costo), aunque sea Haiku. 1 crédito ≈ $1 MXN.
  - 10 preguntas escritas (Haiku) = 1 crédito · leer foto/PDF = 1 crédito · 1 min de voz = 5 créditos.
- Planes: Gratis $0 (sin IA) · Con voz $349 (300 créditos, 3 personas) · Negocio $899 (900 créditos, 10 personas) · Recarga 200 créditos $199.

## Storytelling v2 (Eddy, 11 dic noche)
- Loader ~1 s: partículas → orbe con ojos (el personaje, como la nube de Genie) → portada.
- Portada: orbe + "El panel que se adapta a ti." (fuera "Tu {giro} ya quedó" como titular; los giros pasan a una cinta).
- Íconos tipo sticker (Genie): color plano vivo, borde blanco, inclinados. Fuera el 3D/vinil. Fondos pastel que cambian por momento.
- Componentes tipo Genie: frase con íconos entre palabras, botón que crece, palabras gigantes, bento con mini pantallas, cinta de giros, orbe asomándose al cierre.
- **Video de ejemplo dentro del scroll**: reproductor fijo con barra de progreso que avanza al bajar; historia de El Güero Barbería de punta a punta, narrada por el orbe.
- Efecto carril curvo arrastrable (WebGL) con capturas reales del panel. Efecto colección que se abre al bajar con 14 giros.

---

# Design system base (Diego; Eddy lo aprobó como base, 11 dic)
> Si algo de aquí choca con lo de arriba (decisiones de Eddy: loader, nombres, colores medidos del logo), **manda lo de arriba**.


> Borrador de Diego (11-dic-2026). Lo marcado **(propuesta)** salió de lo recomendado porque esa pregunta no se contestó; Eddy lo confirma o lo cambia.
> Valores en `tokens.css`. Muestra visual en `muestra.html` (se abre local).

## 0. Decisiones previas
- **Producto:** agenda por voz para negocios con sillas (barbería, uñas, tatuajes). El agente llena las cancelaciones con la lista de espera.
- **Segmento:** dueños con las manos ocupadas, de 25 a 50 años, que usan el celular entre cliente y cliente. Lo que les preocupa son las sillas vacías.
- **Web:** sirve para convertir y está en la etapa de decidir del embudo **(propuesta)**.
- **Emoción (3 palabras):** listo, confiable, de barrio.

## 1. Logo (cerrado)
- **Wordmark:** YAKéDO en Archivo Black. La e es un **reloj** de aro delgado con manecillas sueltas que marcan las 3. Es la cita que ya quedó.
- **Manos:** dos manos en "pistolita" que se apuntan entre sí, a los lados de la palabra. Sustituyen a los signos ¡ !, así que el texto no los lleva.
- **Movimiento:** la mano entra trazando en línea recta y deja detrás los íconos del producto, en un cono horizontal.
- **Versiones:**
  - Completa: mano + palabra + mano.
  - Solo palabra.
  - Solo la e-reloj, para el ícono de la app y el favicon.
  - Una sola tinta.
  - Modo oscuro.
- **Tamaño mínimo:** la palabra a 24 px de alto; la e-reloj sola a 16 px (favicon).
- **Área de respeto:** el alto de la e-reloj alrededor de todo el logo.
- **Cambio respecto a DESIGN.md:** ahí dice "¡ ! son las dos manos". Se respeta la idea: las manos siguen siendo los signos, solo que ya no se dibuja el ¡ !.

## 2. Tipografía
Preguntas **(propuestas)**:

| Pregunta | Respuesta |
|---|---|
| ¿Amigo, experto o rebelde? | Amigo que sabe lo que hace |
| ¿Qué se siente en 3 s? | Confianza y algo de urgencia ("ya quedó") |
| ¿Redonda o filosa? | Filosa y directa en titulares, amable en el texto |
| ¿Revista, app, periódico o festival? | Cartel de barrio con orden de app: brutalista |
| ¿Cuál encanta y cuál es de plantilla? | Ver referencias de Eddy; de plantilla: Inter y Poppins |

| Papel | Familia | Pesos | Licencia | Qué comunica |
|---|---|---|---|---|
| Protagonista | Archivo Black | 400 | OFL (Google Fonts) | Peso, cartel, "ya está" |
| Texto | Archivo | 400 · 500 · 700 | OFL | Misma familia: se lee limpio y no compite |
| Acento numérico | Space Mono | 700 | OFL | Horarios y precios, de máquina |

- **Escala:** 1.25 en el panel. En la web, los títulos crecen con `clamp()`.
- **Reglas:**
  - Titulares en MAYÚSCULAS con Archivo Black.
  - "Yakédo" en texto corrido.
  - Los números siempre van en Space Mono.

## 3. Color
Preguntas **(propuestas, salvo la 1)**:
1. **Colores a respetar:** menta como principal (decidido en el logo).
2. **Cómo se siente después:** tranquilo, en control, con la agenda llena.
3. **Color prohibido:** el naranja y el rojo como protagonistas, porque ya se descartaron.
4. **Inicio y final de la historia:** al inicio la tensión de las sillas vacías (petróleo oscuro); al final la calma (menta).
5. **Panel:** 4 secciones con un orbe al centro. La más importante es Agenda.

**Roles y contraste** (comprobado con fórmula WCAG sobre el fondo `#F7FBF9`):

| Rol | Token | Valor | Contraste | Uso |
|---|---|---|---|---|
| Menta | `--brand-500` | oklch(0.64 0.145 160) · #00A76C | 3.0 | Botón con texto tinta (5.2), gráficos |
| Menta texto | `--brand-700` | oklch(0.44 0.11 160) | ≥6 | Enlaces y texto en menta |
| Tinta | `--neutral-900` | oklch(0.24 0.03 190) · #0C2422 | 15.6 | Texto y bordes |
| Texto suave | `--neutral-600` | oklch(0.45 0.02 190) | 7.1 | Secundario |
| Fondo | `--neutral-50` | oklch(0.985 0.006 160) · #F7FBF9 | n/a | Fondo |

- **Secciones del panel:** cada una tiene su tono, y sus subsecciones heredan ese tono con otra luz.
  - Agenda: menta (160).
  - Clientes: lavanda (285).
  - Lista de espera: maíz (70).
  - Ventas: azul (235).
- **Íconos:**
  - Paleta de 6: menta, lavanda, maíz, petróleo, rosa y azul.
  - **Ojo:** maíz (3.9) y rosa (3.5) solo sirven para gráficos y texto grande, nunca para texto chico.
- **Modo oscuro:** sí. El fondo es oklch(0.20 0.02 190) y la menta sube a oklch(0.78 0.15 160) (9.6:1).

## 4. Forma y profundidad
- **Estilo:** brutalista amable.
  - Lo de marca: bordes de tinta de 2 px y una sombra dura desplazada, sin difuminar.
  - Lo que se toca: radios suaves.
- **Radios:**
  - 6 px: chips.
  - 12 px: botones y campos.
  - 20 px: fichas.
  - Píldora: botón de voz.
- **Espaciado:** base 4 (4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 128).

## 5. Animación
Preguntas **(propuestas)**:

| Pregunta | Respuesta |
|---|---|
| ¿Cómo camina la marca? | Apurada y precisa, como barbero con turno lleno |
| ¿Controla al bajar o aparece sola? | Aparece al llegar, con entrada y salida |
| ¿Momento más importante? | Cuando se confirma una cita: las manecillas marcan y las manos se apuntan |
| ¿Rebote o sobrio? | Sobrio, con un solo golpe seco al final (sin rebote) |
| ¿Gesto propio? | La mano que entra trazando y el reloj que marca |

**Lenguaje de movimiento: 4 reglas**
1. **Todo entra de lado, como la mano:** se desliza 24 px horizontal con la curva `--ease-in-hand` en 320 ms. Nada de subir y desvanecer genérico.
2. **Salir es más rápido que entrar:** 200 ms con `--ease-out-hand`, hacia el lado contrario.
3. **Confirmar = el reloj marca:** las manecillas giran y se detienen en 700 ms. Es exclusivo de "ya quedó" y no se usa para otra cosa.
4. **Escalonado de 40 ms entre elementos.** Con reduced motion solo queda el cambio de opacidad y el reloj aparece ya marcado.

## 6. Animación de texto
Preguntas **(propuestas)**:
1. **El titular:** grita algo importante.
2. **Cómo se mueve el texto:** como reloj suizo.
3. **Frase para recordar:** "Tú atiendes. Yakédo agenda." (pendiente de que la apruebe Eddy).
4. **Cuánto se nota:** que se sienta pulido, sin llamar la atención.
5. **Números a contar en pantalla:** sillas recuperadas y pesos recuperados en la semana.

## 7. Loader
Preguntas **(propuestas)**:
1. **Qué es:** un ícono, la e-reloj.
2. **Ritmo:** medio, 1.2 s por vuelta.
3. **Objeto o acción:** el reloj que marca la hora de la cita (como el sartén de Chefi).
4. **Construcción:**
   - El aro se dibuja como trazo y las manecillas giran.
   - Reacciona a la carga: el aro se cierra según el avance.
5. **En qué se convierte:** en el logo. Las manecillas se detienen en las 3, entran YAK y DO de los lados y luego las manos.

- **Construcción técnica:** SVG + CSS, sin librerías. La salida hacia la pantalla dura 600 ms como máximo.

## 8. Componentes (en `muestra.html`)
- **Botón:**
  - Primario: menta con texto tinta y borde tinta.
  - Secundario: contorno.
  - Fantasma.
  - Estados: normal, encima, foco (anillo de 3 px tinta), presionado (se hunde a la sombra), deshabilitado y cargando (mini reloj).
- **Horario:** chip en Space Mono. Al elegirlo se llena de menta.
- **Ficha de cita:**
  - Es la única tarjeta permitida.
  - Lleva borde tinta y sombra dura.
  - Contiene la hora en grande, el cliente y el servicio.
- **Botón de voz:**
  - Píldora tinta con el orbe menta.
  - Al escuchar, el orbe late.
- **Panel:** el orbe al centro con 4 esquinas en el color de su sección. En móvil se vuelve una barra inferior con el mismo orden y los mismos colores.

## 9. Recursos (`recursos/`)
- `e-reloj.svg`: favicon, en una tinta, con `currentColor`.
- `icono-app.svg`: la e-reloj sobre un cuadro menta, para 180/512.
- `mano.svg`: la mano del logo.
- **Pendiente:**
  - Pasar el logo completo a curvas para usarlo sin la fuente.
  - Generar los PNG 32/180/512.
  - Preparar la imagen OG.
  - Los elementos gráficos los hace Eddy.
