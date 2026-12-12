# T-031 · Panel por secciones — propuesta para iterar con Eddy (borrador 2, 11 dic noche)

> Aún NO es spec aprobada. Cuando Eddy diga "sí", se parte en requirements/design/tasks y se reparte a agentes.

## La idea en una línea
La versión gratis es un **asistente tipo Siri de antes de la IA, pero muy bien programado**: todo lo que un dueño haría con clics lo hace hablando. Cada frase tiene su escena (orbe que vuela, gráfica o tabla que se arma, texto centrado que entra, voz IQUORA grabada). **Sin IA = casi sin costo para nosotros.** La IA queda para lo de paga.

## Cómo funciona la voz gratis (sin IA)
1. Micrófono → **Whisper en Cloudflare** → texto. (Es lo único que cuesta: centavos.)
2. El texto se compara con un **catálogo de frases** (sinónimos, números, nombres de barberos, días: "hoy", "mañana", "el viernes"). Ej. "¿cuántas citas tuve hoy?", "citas de hoy", "cuántos vinieron hoy" → misma escena.
3. La escena se arma con datos reales del back de Diego.
4. La voz contesta con **frases grabadas** con IQUORA + huecos que se llenan (números, nombres, horas). Se graban una vez; después cuestan cero.
   - Ej.: "Hoy tienes [8] citas. La siguiente es [Juan] a las [4:30]."
5. Si no entiende: "Eso todavía no lo sé hacer. Prueba con…" y salen 3 preguntas de ejemplo.

## Lo que está en pantalla siempre
- **Orbe** vivo: respira, sigue el cursor con los ojos, al pasar el cursor se acerca y brilla. Cuando explica algo **vuela hasta eso** y lo señala. Nunca habla de algo que no está en pantalla.
- **Dos botones a los lados:** Citas y Configuración. Todo lo demás, con la voz (o tocando el orbe sale un menú circular con las secciones).
- **Preguntas de ejemplo** abajo del orbe, pasando de una en una, cambian según la sección.
- **Fondo con profundidad:** capas que se mueven a distinto ritmo; cada sección pinta el fondo con su color y el cambio es un corte de video (barrido + zoom), no un salto.
- **Histórico** (botoncito abajo): al picarlo, loader de la é-reloj y luego la lista de cambios: qué cambió, antes → después, a qué hora, si lo hizo la voz o un clic. Se puede deshacer lo último.

## Cómo se ve un cambio (para dar confianza)
Cada cambio real tiene 4 tiempos:
1. **Va:** el orbe suelta una chispa que vuela hasta el lugar exacto (fila, barra, silla, número).
2. **Trabaja:** el elemento late y sale un anillo de progreso mientras el back responde.
3. **Queda:** el número cuenta al valor nuevo, la fila se desliza a su lugar, la silla cambia de color, la barra crece. Palomita ✓ y sonido corto.
4. **Se anota:** el cambio cae al histórico con una mini animación hacia el botón.

**Dos tareas a la vez** ("cancela la de Juan y avísale a Pedro"): el orbe suelta **dos chispas**; abajo aparece un **carril de tareas** con una línea por tarea (ícono + anillo de progreso). Cada una termina por su lado con su ✓. Si una falla, se pone roja y el orbe dice qué pasó; la otra sigue.

## Secciones y subsecciones (gratis)

### 1. Hoy — menta (color de la marca)
| Subsección | Qué se ve | Preguntas de ejemplo |
|---|---|---|
| Resumen del día | Cifra grande que cuenta (citas), debajo vendido y por atender | ¿Cuántas citas tengo hoy? · ¿Cómo vamos hoy? · ¿Cuánto llevo vendido hoy? |
| Sillas ahora | **Mapa del local** estilo futurista visto desde arriba: cada silla con su barbero. Rojo = ocupada ahora, amarillo = reservada, verde = disponible. Si se cancela una, se ve cómo pasa de amarillo a verde | ¿Cuántas sillas tengo ocupadas? · ¿Quién está libre ahorita? · ¿Qué silla se desocupa primero? |
| Siguiente cita | Tarjeta grande que entra: cliente, servicio, barbero, hora con cuenta regresiva | ¿Quién sigue? · ¿A qué hora es la siguiente? |

### 2. Citas — azul (botón a la izquierda)
| Subsección | Qué se ve | Preguntas / órdenes de ejemplo |
|---|---|---|
| Calendario de la semana | **Calendario bonito** que se arma día por día; las citas caen como bloques de color por barbero; el orbe recorre el día más lleno | ¿Cómo está mi calendario esta semana? · ¿Qué día tengo más citas? · ¿Qué tengo el viernes? |
| Agenda del día | Línea de tiempo por barbero (columnas = sillas) | ¿Qué tiene Luis hoy? · ¿Cuántas citas tuve hoy? |
| Agendar | El bloque nuevo aparece en el calendario con la animación de cambio | Agenda a Juan mañana a las 5 con Luis · Apártame un corte para Pedro el sábado |
| Reagendar | El bloque se levanta, viaja a la nueva hora y se asienta | Mueve la cita de Juan a las 6 · Pásala al jueves |
| Cancelaciones | Lista de canceladas y no-vinieron; al cancelar, la silla se pone verde y aparece "**¿Le aviso a alguien de la lista de espera?**" con la persona propuesta. La función se llama **"Actualizar lista de espera"** | ¿Cuántas citas me cancelaron? · Cancela la de las 4 · ¿Quién no vino esta semana? |
| Lista de espera | Fila de personas esperando lugar, con el servicio y barbero que quieren | ¿Quién está esperando lugar? · Anota a Mario para un corte con Ana |

> "Huecos" y "llenahuecos" ya no se dicen. La función se llama **"Actualizar lista de espera"**: "Se liberó un lugar a las 4 con Luis · ¿Actualizo la lista de espera?"

### 3. Clientes — ámbar
| Subsección | Qué se ve | Preguntas de ejemplo |
|---|---|---|
| Todos | Tabla que entra fila por fila, buscador por voz | Busca a Juan · ¿Cuántos clientes tengo? |
| Nuevos | Cifra + quiénes | ¿Cuántos clientes nuevos tuve esta semana? |
| Frecuentes | Ranking con barras | ¿Quién viene más seguido? · ¿Quién no ha venido en un mes? |
| Ficha | Ficha del cliente: visitas, último servicio, notas | ¿Qué se hizo Juan la última vez? · Anota que Juan prefiere degradado |

### 4. Ventas — naranja
| Subsección | Qué se ve | Preguntas / órdenes de ejemplo |
|---|---|---|
| Por día | Columnas que crecen en secuencia; la más alta con estrella | ¿Cuánto vendí esta semana? · ¿Qué día vendo más? |
| Por barbero | Barras por persona | ¿Qué barbero tuvo más citas? · ¿Cuánto vendió Luis este mes? |
| Por servicio | Barras por servicio | ¿Qué servicio se vende más? |
| Registrar | El número del día cuenta hacia arriba con la animación de cambio | Juan ya pagó · Registra un corte de $150 con Ana |

### 5. Equipo — violeta
| Subsección | Qué se ve | Preguntas de ejemplo |
|---|---|---|
| Ocupación | Anillo por barbero (% de su día lleno) | ¿Quién tiene la agenda más llena? · ¿Cómo va Ana hoy? |
| Horarios | Franja de horario por persona | ¿A qué hora entra Luis mañana? · Ana no viene el sábado |

### 6. Configuración — gris morado (botón a la derecha)
Al entrar salen **opciones grandes con ícono gráfico** (no listas):
| Opción (ícono) | Qué hace | Gratis / Pro |
|---|---|---|
| Mi negocio (local) | Nombre, dirección, horario, **mapa de sillas** | Gratis |
| Servicios y precios (tijeras) | Lista con precio y duración; se edita por voz | Gratis |
| Equipo (personas) | Barberos, sillas y horarios | Gratis |
| Página de reservas (liga) | Ver y compartir la liga, QR | Gratis |
| Alma del asistente (orbe) | Cómo habla, qué sabe del negocio, reglas ("no agendes después de las 8") | Pro |
| Conexiones (enchufe) | WhatsApp Business, Instagram, Google Calendar vía Composio | Pro / Recepcionista |
| Mi plan (estrella) | Plan actual y paywall | — |

## Lo que se paga (acciones con IA, no "plática")
**Pro — $299/mes**
- **Análisis con IA:** preguntas que no están en el catálogo ("¿por qué bajaron mis ventas en martes?", "¿a quién le debo mandar promo?"). La IA arma la misma escena con gráficas.
- **Varias tareas en una frase** con criterio ("reacomoda la tarde de Luis porque llega tarde y avísales a todos").
- **Avisar solos:** recordatorios y mensajes a clientes sin que el dueño apriete nada; cuando se libera un lugar, el sistema avisa solo a la lista de espera.
- **Memoria y alma:** el asistente aprende del negocio (quién llega tarde, qué prefiere cada cliente, horas fuertes) y el dueño puede ver y editar esa memoria ("Alma del asistente").

**Recepcionista — +$399/mes**
- **Contesta mensajes por el negocio** en WhatsApp Business e Instagram (agenda, mueve, cancela y anota en lista de espera), como Forja de Diego.
- **Cada negocio conecta SU WhatsApp y SU Instagram** desde Conexiones, con nuestro diseño, vía Composio (un solo proyecto nuestro en Composio; cada negocio es un usuario).
- ⚠️ Por revisar: el WhatsApp de Composio **manda** mensajes pero no hemos visto que **avise cuando llega uno** (eso es lo que necesita un recepcionista). Instagram: falta revisarlo. Si no avisa, la entrada de mensajes va con la conexión oficial de Meta y Composio queda para mandar.

## Paywall (Stripe de Eddy, modo prueba)
- Sale cuando pides algo de paga, en Mi plan y en Conexiones/Alma.
- Entrada como motion graphics: el orbe dice "eso es de Pro", el fondo cambia y entran los 2 planes.
- Pago **dentro de nuestra pantalla** (Stripe embebido); tarjeta de prueba 4242. Al confirmar, el panel se vuelve Pro con su animación.
- Llaves con `! npx wrangler secret put ...`. Guardar el plan del negocio toca la base → avisar a la sesión de infraestructura.

## Cómo se hacen los motion graphics (decidir)
- **Opción A — Remotion Player dentro del panel:** cada escena es una "composición" que recibe los datos reales y se reproduce como video. Ventaja: es la misma herramienta del video final (skill circuito animado) → mismas piezas en video y panel. Riesgo: pesa más y hay que cuidar la carga.
- **Opción B — Motion (framer-motion) en React** con coreografías por escena. Más ligero y más fácil de reaccionar a la voz en vivo.
- Recomendación: **B en el panel** y **A para el video**, compartiendo las mismas gráficas y la misma coreografía (tiempos y curvas en tokens).

## Lo que le falta al back de Diego para que todo esto funcione
- **Mover/reagendar una cita** (hoy solo hay crear y cancelar).
- **Registrar venta / marcar pagado** con monto (hoy las ventas salen de citas atendidas × precio).
- **Agregar cliente** directo (hoy solo por cita o archivo).
- **Sillas** del local (para el mapa). Propuesta: una silla por barbero si el negocio no dice otra cosa.
- **Plan del negocio** (gratis/pro/recepcionista) y **conexiones** — eso es infraestructura.
- **Histórico de cambios** (quién, qué, antes → después) para el botón de histórico y deshacer.

## Pendiente para después de cerrar esto
- Modelo de negocio con gastos operativos, ingreso y margen neto (Eddy lo pidió al terminar de iterar).
- 3 opciones de tipografía **retrofuturistas** que combinen con el design system de Diego (menta #00A76C, brutalista).
