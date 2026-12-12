# T-030 · Panel del cliente — Requisitos (EARS)

**Dueño:** Eddy · **Carril:** `apps/panel` (menos `src/alta/`), `apps/api-clientes/src/panel/` · **Estado:** aprobada por Eddy (11 dic), en construcción.
"Cliente" = el dueño de CUALQUIER negocio con citas. Un solo panel para todos los giros.

## A. Palabras de cada negocio (vocabulario)
- R1. Cuando el panel muestre un texto que nombra a clientes, personas del equipo, lugares o servicios, el sistema debe tomar la palabra del `vocabulario` del negocio (`apps/shared`), nunca una escrita a mano para un giro.
- R2. El sistema no debe contener en código las palabras "barbero", "corte", "silla", "paciente" ni ningún otro término de giro (test que lo busca).
- R3. Cuando falte una palabra en el vocabulario, el sistema debe usar la palabra genérica (cliente, persona, lugar, servicio).

## B. Entrada y sesión
- R4. Cuando el dueño abra el panel sin sesión, el sistema debe mandarlo a entrar; en modo demo, debe ofrecer "Entrar al negocio de ejemplo" (`POST /sesion/demo`).
- R5. Mientras carga la primera vez, el sistema debe mostrar el loader del design system (forma pendiente: 5 preguntas de loader a Eddy).

## C. Orbe al centro + 4 esquinas (adr/0005)
- R6. En pantallas ≥ 768 px, el sistema debe mostrar el orbe al centro y 4 atajos fijos: Agenda (arriba izq.), Clientes (arriba der.), Lista de espera (abajo izq.), Ventas (abajo der.).
- R7. En pantallas < 768 px, el sistema debe pasar los 4 atajos a una barra inferior y dejar el orbe al centro.
- R8. Cuando el dueño elija un atajo, el sistema debe transformar la pantalla en esa vista y dejar a la vista un "regresar al orbe".
- R9. El sistema debe ser navegable con Tab en orden lógico (orbe → atajos → contenido), con foco visible, y Escape debe regresar al orbe.
- R10. Cuando `prefers-reduced-motion` esté activo, el sistema debe cambiar de vista sin movimiento fuerte (solo fundido).

## D. Las 4 vistas (de lo general a lo particular)
- R11. **Agenda:** cuando se abra, el sistema debe mostrar las citas de hoy por persona del equipo en una línea de tiempo, con los huecos libres visibles; debe permitir ver mañana y la semana.
- R12. **Clientes:** cuando se abra, el sistema debe mostrar primero una cifra (clientes activos este mes) y luego la lista: frecuentes y "no han vuelto" (más de 30 días sin cita).
- R13. **Lista de espera:** cuando se abra, el sistema debe mostrar quién espera, para qué servicio y desde cuándo, y arriba los avisos pendientes del llenahuecos.
- R14. **Ventas:** cuando se abra, el sistema debe mostrar la cifra de la semana con su comparación contra la semana pasada y una gráfica por día; debe poder partirla por persona o por servicio.
- R15. Cada vista debe abrir con UNA cifra o gráfica protagonista y una frase-insight; nada de párrafos ni datos en cards.
- R16. Cuando una vista no tenga datos, el sistema debe decirlo en una frase útil ("Aún no hay ventas esta semana") en vez de una pantalla vacía.

## E. Agente del panel (el orbe)
- R17. Cuando el dueño escriba una pregunta, el sistema debe mandarla a `POST /panel/preguntar` y transformar la pantalla en la vista "respuesta" (cifra, gráfica o lista) con `titulo` y `frase`.
- R18. Cuando el dueño toque el orbe para hablar, el sistema debe escuchar, mostrar lo que entendió y seguir el mismo camino que R17.
- R19. El agente debe elegir SOLO de un catálogo cerrado de consultas (ver design §4); nunca debe escribir SQL ni inventar números. Todas las cifras salen de la base con `porNegocio`.
- R20. Cuando la pregunta no encaje en el catálogo, el sistema debe responder con una frase honesta y 3 preguntas sugeridas que sí sabe contestar.
- R21. Si la IA tarda más de 8 s o falla, el sistema debe mostrar "No pude contestar ahorita" con las preguntas sugeridas; el panel nunca se queda colgado (`llamarIA` con tiempo límite, reintentos y corte).
- R22. Mientras el agente piensa, el orbe debe mostrar un estado "pensando" (y "escuchando" mientras graba).
- R23. La respuesta debe validarse con `RespuestaPanelEsquema` antes de pintarse; si no valida, aplica R21.

## F. Aviso del llenahuecos (el agente lo hace Diego)
- R24. Mientras el panel esté abierto, el sistema debe revisar `GET /ofertas` cada 20 s.
- R25. Cuando haya una oferta pendiente, el sistema debe mostrar el aviso sobre cualquier vista: "{Luis} puede a las {4}, ¿le aviso?" con "Sí, avísale" y "No".
- R26. Cuando el dueño diga "Sí", el sistema debe llamar `POST /ofertas/:id/aprobar`; con "No", `POST /ofertas/:id/rechazar`; y confirmar en una frase.
- R27. El aviso debe poder contestarse con Tab/Enter y anunciarse a lectores de pantalla (`aria-live`).

## G. Seguridad y datos
- R28. Toda ruta del cajón `panel/` debe pedir sesión (`requiereSesion`) y leer solo con `porNegocio` (el panel solo lee; no crea ni borra).
- R29. La pregunta del dueño debe validarse con `PreguntaPanelEsquema`; el texto que manda a la IA no debe incluir teléfonos ni correos de clientes.
- R30. Test: un negocio no puede ver vistas ni respuestas de otro.

## H. Diseño y entrega
- R31. Todo color, letra, tamaño y movimiento debe salir de los tokens de `design-system/` (los arma la sesión web).
- R32. Se demuestra con: `init.sh` verde, tests de R2/R19/R28–R30, y screenshots a 390 px y 1440 px de: orbe, cada vista, una respuesta y el aviso.
