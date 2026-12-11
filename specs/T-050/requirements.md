# Requerimientos — T-050 Web de presentación ¡YAKéDO!
Formato EARS. La web vende: convence con la historia y termina en el plan. Nace del logo (Archivo Black, é-reloj verde, manos en pistolita, estela de íconos de colores) y de las referencias elegidas (`referencias/web/elegidas.md`).

- R1. Cuando la página carga, el sistema debe mostrar un loader que se convierte en el logo antes de revelar la portada (forma según las 5 preguntas de loader).
- R2. Cuando se muestra la portada, el sistema debe mostrar "Tu ___ ya quedó." con el giro cambiando en su lugar (≥20 giros que agendan citas) y el botón "Pruébalo gratis".
- R3. Cuando la persona da clic en "Pruébalo gratis" (portada, barra superior o cierre), el sistema debe llevarla directo al producto en versión gratis (URL del panel, configurable).
- R4. Mientras la persona baja, el sistema debe contar la historia en este orden, cada parte con entrada Y salida animadas: problema → así de fácil (la app se arma como video) → clientes reservan + Google/Apple Calendar → reagendamiento automático ("Nadie se queda sin su cita", momento grande) → el panel se adapta a ti → para todos los giros → plan → preguntas → cierre con logo gigante.
- R5. El sistema NO debe mostrar nombres de sección ni números de sección en pantalla.
- R6. El sistema debe usar los íconos de línea del logo (calendario, reloj, tijeras, campana, micrófono, persona, estrella, chat, ubicación, gráfica, lista) como elementos gráficos que vuelan, se acomodan y salen con el scroll.
- R7. El sistema debe usar solo los colores medidos del logo (`design-system/decisiones.md`) y Archivo Black en títulos; ningún texto de más de 2 líneas en móvil.
- R8. Mientras `prefers-reduced-motion` esté activo, el sistema debe contar la misma historia sin movimientos fuertes (aparición simple, sin scroll suave).
- R9. El sistema debe ser navegable con Tab con foco visible, en orden del documento, sin atrapar el foco en elementos ocultos.
- R10. El sistema debe verse bien en 390, 768 y 1440 px, móvil primero.
- R11. Si una imagen o animación falla en cargar, entonces el sistema debe mostrar el texto y el botón igual (la venta nunca depende de la animación).
- R12. El sistema NO debe mostrar testimonios inventados; la prueba es el ejemplo de punta a punta ("El Güero Barbería") marcado como ejemplo.

## Criterio de término
- [ ] Build sin errores y desplegada como Worker `deskathon-web` en la cuenta Deskathon Clientes.
- [ ] Screenshots 390 y 1440 de cada parte de la historia.
- [ ] Tab recorre todo con foco visible; reduced motion probado.
- [ ] Botón lleva al producto gratis.
