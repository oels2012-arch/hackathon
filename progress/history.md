# Historial de decisiones
- 2026-12-09 — Preparación: arnés armado (AGENTS.md, init.sh, closure.sh, features.json, specs/, progress/). Investigación de diseño en investigacion/. Stack verificado (ver docs/stack.md).
- 2026-12-09 — Propuesta inicial de dos backends (2 proyectos Neon + 2 cuentas). Reemplazada el 2026-12-10.
- 2026-12-10 — Eddy: todo en Cloudflare/Neon se crea nuevo con nombre Hackathon; nunca tocar proyectos existentes. → 1 proyecto Neon `Hackathon` con bases `interno` y `clientes`; recursos `hackathon-*` en Cloudflare.
- 2026-12-10 — Eddy: eliminar `ui-ux-pro-max` y `frontend-design`; nada que estandarice componentes.
- 2026-12-10 — Eddy: video con Circuito Animado, ~2 min, voz "voz de ventas IQUORA". 5 preguntas por tema.
- 2026-12-10 — Eddy: caso de éxito de Circuito Animado = Chefi presentación v7. Repo privado en la cuenta `oels2012-arch`, con Diego (`gorra2451-ai`).
- 2026-12-10 — Eddy: Cloudflare en su cuenta OELS (no TYPEGREEN); el proyecto se llama **Deskathon**. Mismo nombre en Neon. Reemplaza el nombre Hackathon.
- 2026-12-10 — Eddy: nada de cajas de color en el texto de los videos. Tipografías: explorar Envato. Diego ya está en el repo; su script de seguridad está en `seguridad/`.

- 2026-12-11: Eddy eligió la idea de **Citas** sobre el Explicador. Detalle en `investigacion/06-ideas-producto.md`, rondas 9 a 9c.
- 2026-12-11: Neon en org Typegreen (aprobado por Eddy): creados deskathon-interno y deskathon-clientes.
- 2026-12-11: Cloudflare en cuenta nueva Deskathon (b6eb66af…), aprobado por Eddy. Ya no OELS.
- 2026-12-11: Cloudflare también se separa en dos cuentas (Clientes / Interno). Plan breve en specs/00-plan.md.
- 2026-12-11: Cuenta Cloudflare Deskathon Interno creada (528eeef1…). Frase de Eddy: "La forma más fácil de trabajar".
- 2026-12-11: Frase elegida: "La forma más fácil de llevar tu negocio." Acceso de Diego: Collaborator+Editor en Neon (deskathon-*), Administrator en las 2 cuentas CF Deskathon; lo hace Eddy en consola.
- 2026-12-11: Neon: Diego Collaborator + Editor en deskathon-* (verificado por API, sin acceso a typegreen-interno).
- 2026-12-11: Cloudflare: Diego invitado (Administrator) en Deskathon clientes e Interno; no está en TYPEGREEN.
- 2026-12-11: Acomodo por productos (quien hace un producto hace pantalla+API+tablas+agentes). Regla: una sesión por carpeta. Arranque del equipo en docs/arranque-equipo.md.
- 2026-12-11: Diego construye los agentes backstage (Lector y Llenahuecos). Eddy pinta el aviso del llenahuecos en el panel.
- 2026-12-11: T-010 Cimientos DONE. Contrato apps/shared, esqueleto apps/*, BD clientes (RLS forzado, roles separados, semilla El Güero Barbería), API base publicada (rastreo, errores, porNegocio, sesión, CSRF, IA con breaker). Revisor independiente sin bloqueantes. Pendiente post-hackathon: apagar DEMO y localhost en ORIGENES.
- 2026-12-11: adr/0006 agentes mínimos: 2 con IA (asistente del dueño con modos alta/panel, lector); llenahuecos y 'qué falta' son reglas. Fase 2: modelo local cuantizado.
- 2026-12-11: Eddy: todo cambio que funcione se sube a main al momento (sin PR en hackathon). Aviso automático de cambios nuevos en main (.claude/hooks/novedades-main.sh) + init.sh revisa si estás al día.
- 2026-12-11: Eddy aprobó el logo de Diego: YAKéDO en Archivo Black, la é es un reloj que marca las 3, las manos en pistolita sustituyen a los ¡ !. DESIGN.md actualizado.
- 2026-12-11: Eddy aprobó como base el design system de Diego: menta #00A76C, un color por sección, Archivo Black / Archivo / Space Mono, brutalista, loader del reloj. Se integra en design-system/ cuando Diego lo suba.
- 2026-12-11: Eddy (spec T-091): las pláticas de WhatsApp se guardan en Neon, no en D1. Sin ADR de cambio.
- 2026-12-11 noche: tanda 1 de subagentes: T-070 guion borrador, T-012 spec, T-013 prueba de sesión (falta Safari real), T-014 candado en negocio (revisor: aprobar; mejora pendiente: candado en tabla alta). Todo en main.
- 2026-12-11 noche: Eddy dio sí a todo lo recomendado: (a) 5 cambios de contrato de Diego (cancelar dueño en panel / cliente con liga única sin cuenta; rutas reales de llenahuecos y alta; formas de 4 vistas; quitar /panel/preguntar); (b) spec T-012 aprobada con 3 decisiones (aceptado solo en Lector; potente solo respaldo; ElevenLabs propio como respaldo de la voz); (c) spec T-050 web aprobada; (d) PRODUCT.md dice Reagendamiento (regla sin IA).
- 2026-12-11 noche: producción (Neon main) solo tiene 0001. El candado 0601 depende de 0201–0501 de Diego: se aplica todo junto cuando se despliegue el back unificado, no suelto.
- 2026-12-11 noche: T-012 tareas 2-7 (escalera, tope, bitácora sin texto, puerto OpenRouter con candado anti doble cobro) en main tras 3 rondas de revisor. Carrera simultánea aceptada para hackathon.
- 2026-12-11 (noche): Eddy aprobó la lista de Diego para trabajar de noche:
  1) Eddy le manda por medio privado `clientes-dev.env` y también `interno.env` (de ~/.deskathon-secretos/). 2) Accesos: ya estaban (Cloudflare Administrator en las 2 cuentas Deskathon, Neon en deskathon-*); Diego entra con su propia cuenta.
  3) El Lector tiene su llave propia de OpenRouter (separada de la del asistente), puesta con `wrangler secret put`; falta el sí de Diego a adr/0007 y que T-012 llegue a main.
  4) Diego aprueba solo las specs de su carril (T-020, T-040, T-060, Lector). Puede cambiar apps/shared esta noche si init.sh queda en verde y deja 📣 en current.md (cubre sus 5 cambios de contrato pendientes).
  5) Carriles: pantalla + modo alta = Eddy; Lector = Diego. features.json y AGENTS.md actualizados.
  6) T-090 y T-091 pasan a después del hackathon (anotadas en features.json); la Recepcionista pedirá ADR nuevo por adr/0006.
  7) Seguridad antes de la entrega: sin llaves en código ni historial (revisado: solo llaves de prueba); quitar localhost de ORIGENES en producción; DEMO se queda hasta después de presentar.
- 2026-12-11 noche: integrados T-036 (modelo de créditos: GLM 5.3, 1 crédito ≤ $0.25, margen neto peor caso Pro 59%), T-016 (proxy /api en panel, unido con /oir) y pasarela de voz T-012 (montada, excepción CSRF exacta). Integración hecha en ~/deskathon-wt/integracion porque la carpeta principal tiene un cambio ajeno sin guardar en .claude/hooks/novedades-main.sh.
- 11 dic noche · Diego: sí a adr/0007 (OpenRouter para el Lector), sí a la llave por intento en Reservas (cambio en apps/shared), y plan de noche (pantalla Reservas → features → back que pide el panel → llave por intento → ORIGENES sin localhost → migraciones/pruebas/publicar con llaves → Lector).
- 2026-12-11 noche: **Planes finales de Eddy:** Gratis $0 (Whisper 3 min/día), Prueba Pro 14 días con tarjeta (tope $40), Pro $349 (180 créditos, 3 personas), Negocio $899 (chatbot WhatsApp/Instagram 1,500 mensajes, 350 créditos, 3 sucursales, 10 personas). Crédito = máx $0.10; paquete 100 por $119. Recepcionista deja de ser extra.
- 2026-12-12 (madrugada): Eddy aprobó la segunda lista de Diego tal como recomendó Claude: 1) sí a lista de espera solo en paga, P1 de Reservas y pantalla de interno, usando `plan/` existente; 2) límite de personas/sucursales por plan lo pone infraestructura (0804), no Diego en 05xx (orden de migraciones); 3) R11 y "archivo = solo dato" en INSTRUCCION_LECTOR los hace infraestructura; 4) quitar CON_P1 en la pantalla del alta lo hace la sesión panel de Eddy tras T-105; 5) Diego migra/prueba en Neon dev y publica deskathon-reservas; api-clientes y Neon main solo infraestructura desde main antes de las 9:00. Plan actualizado en specs/00-plan.md (1b).
- 2026-12-12 (0:15): Infra integró y publicó las 3 ramas del relevo (backend T-039/R11, seguridad demo, T-022 calendario) con revisores independientes APROBADO, Neon main antes que la API. Prueba E2E real web → /pro (voz) → reservas → cita en /pro: OK. Lecciones: los estáticos del panel no pasaban por el Worker (cabeceras en _headers); un "foco que mueve la página" rompía el primer clic del botón principal; la sesión demo filtraba teléfonos por 6 rutas (cerrado con esSesionDemo).

- 12 dic (infra): interno publicado en Deskathon Interno (api-interna + pantalla), base interna con permisos mínimos (0602/0603, revisor aprobado), 3 secretos puestos. Avisos clientes→interno aún sin conectar (📣 Diego).

## 12 dic 2026, noche · Panel v2: los 11 pendientes de Eddy publicados (sesión panel cliente)
- 1–2 onboarding IA (una pregunta a la vez, sin adelantarse; sin voz del navegador, solo IQUORA; orbe sin marco) · 3–4 orbe brilla con la voz, vuela junto al dato y karaoke · 6 seis formas nuevas (medidor, ranking, línea del día, mapa de calor, tendencia, antes→ahora) conectadas a preguntas reales · 7 ediciones en vivo en ventana de vidrio · 8 WhatsApp/Instagram "Próximamente" · 9 cada pregunta en su tema (test de 27) · 10 saludo de presentación · 5/11 pulido: orbe sin recalcular layout por cuadro, sin vidrios apilados; margen 1440 de 7 cuadros perdidos a 0 (progress/pulido-medicion.md).
- Probado en deskathon-panel (ensayo) 390 WebKit + 1440 Chromium antes de cada publicación en deskathon-panel-demo.
- Pendiente de decisión de Eddy: agente ElevenLabs turn_eagerness "patient" + speculative_turn false (specs/T-056/prompt-modo-alta-v2.md). Sin probar con voz real ni en iPhone físico.

## 14 dic 2026 · Manual de marca y web con la marca nueva (T-057)
- Eddy aprobó el manual de marca en `design-system/brand-id.html` (artifact https://claude.ai/artifact/39o78axrNXzGLSWvgrpX3g): títulos y logo en Dosis, texto en Figtree, íconos de vidrio, destellos y fondos difuminados sin textura, caritas de vidrio, orbe de colores de burbuja con bolitas planas y translúcidas. Sustituye a Archivo Black / Bricolage / Geist.
- Aplicado en `apps/web` sin cambiar orden ni recorrido: letras, logo, 16 íconos de la portada en vidrio (mismas posiciones), orbe y fondo. Falta: íconos de línea del resto de la web, estrellas de planes, panel y publicar.
