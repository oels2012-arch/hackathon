# Estado actual (handoff)
- Fecha: 2026-12-10, día 1. **Entrega: sábado 12 dic, 12:00 p.m.** (repo público + video máx. 2 min + descripción).
- Tema: "Agentes para todos": producto para alguien que no programa, donde agentes de IA hacen un trabajo completo. No otro chat.
- Fase: elegir idea. Análisis en `investigacion/06-ideas-producto.md`.
- Rondas 1, 2 y 3 (webs) descartadas por Eddy. Ronda 4: 5 negocios de lo general a lo particular; Claude recomienda "Cóbrale". Seguridad: `investigacion/07-seguridad-del-proyecto.md`. **Falta que Eddy y Diego decidan.**
- Ronda 5: Eddy propuso un **Jarvis por voz para todos**. Ronda 6: Muse (Meta) ya cubre casi todo eso y está en México; Claude recomienda la plataforma **Ruta** conservando voz, personajes y uso en el auto. Ronda 7: Eddy propuso **voz dentro del panel del negocio** (cotización en vivo frente al cliente); Claude recomienda elegir esta. **Falta el sí de Eddy y Diego + 3 respuestas.**
- Ronda 8: Eddy descartó cotizaciones. Claude propone **Remodela** (tu web rediseñada y editada con voz y mano). **Falta que Eddy elija: webs o video.**
- Ronda 9 (11 dic): **Citas por voz** vs **Explicador en vivo**. Claude recomienda Explicador para el hackathon y Citas como negocio después. **Falta el sí de Eddy y Diego**, y permiso para leer el artifact de Diego.
- **DECISIÓN (11 dic): Eddy eligió CITAS** (negocios con sillas: uñas, barbería, tatuajes, estética, dentistas, clínicas). Corazón: un agente llena cancelaciones desde la lista de espera; panel que cambia por voz; onboarding hablado. WhatsApp que contesta = servicio aparte, después (trámite con Meta). Falta: giro para la demo, nombre y aprobar `specs/00-plan.md`.
- Demo: **barbería**. Benchmark de precios en `investigacion/08-benchmark-precios-citas.md`. Voz: ElevenLabs Agents con client tools (propuesta). Pendiente: nombre, login de Eddy en Neon y Cloudflare personales, aprobar plan.
- **Nombre: ¡YAKéDO!** (é minúscula). Logo: dos manos en pistolita. Creados PRODUCT.md, DESIGN.md, adr/ (0001–0005), docs/producto/.
- **11 dic tarde:** plan por productos (`specs/00-plan.md`), arranque del equipo (`docs/arranque-equipo.md`), tareas en `features.json`. Siguiente: T-010 cimientos (spec) y que Diego apruebe.
- Pendientes de Eddy: confirmar registro del equipo, sesión de Cloudflare OELS (`npx wrangler auth create deskathon`), referencias de panel.
- Entrega en repo público NUEVO y limpio; este sigue privado (propuesta, falta aprobación).
- Repo: https://github.com/oels2012-arch/hackathon (privado). Diego = `gorra2451-ai`.
- **Infra (11 dic, tarde):** Neon creado en org Typegreen (`deskathon-interno`, `deskathon-clientes`). Cloudflare: cuenta `Deskathon` creada (será Deskathon Clientes); Deskathon clientes y Deskathon Interno ya creadas. Diego: sí en GitHub; NO en Neon ni Cloudflare. Plan en `specs/00-plan.md` (falta aprobación y nombre).

## HANDOFF infraestructura (11 dic, noche) — retomar desde aquí
- ✅ T-010 Cimientos (PR #1) y T-011 Herramientas del asistente (PR #2) en main. API: https://deskathon-api-clientes.deskathon-clientes.workers.dev
- ✅ adr/0006: solo 2 agentes con IA (asistente del dueño con modos panel=Eddy / alta=Diego; lector=Diego). Llenahuecos y "qué falta" = reglas sin IA. Fase 2: modelo local.
- Secretos fuera del repo en ~/.deskathon-secretos/ (Diego necesita su .dev.vars por medio privado).
- Pestañas de Eddy: panel cliente (~/deskathon-wt/panel), web, video. Diego: principal, reservas, alta, interno (su clon).
- **Pendiente infraestructura:** 1) publicar páginas vacías de web/reservas/panel y probar la cookie en navegador real; 2) entregar llaves a Diego; 3) revisar y unir PRs de las otras pestañas.
- Post-hackathon: apagar DEMO y localhost en ORIGENES.

## Lo que toca a Eddy (a mano) — 11 dic noche
**Conexiones a producción:**
- OpenRouter: crear cuenta, cargar saldo y crear la llave (T-012). La llave se pone con `! npx wrangler secret put ...`, nunca en el chat.
- ElevenLabs: llave para el asistente de voz del panel, también con `wrangler secret put`.
- Mandar a Diego el archivo de contraseñas de `~/.deskathon-secretos/` por un medio privado.
**Estrategia:**
- Aprobar spec T-050 (web) y contestar las 5 preguntas del loader.
- Guion del video T-070 antes de gastar créditos.
- Pedir a Diego: sí a `apps/shared/src/vistas.ts` (T-030 #1) y a adr/0007.
- **12 dic (web, Eddy):** T-050 web v2 publicada en https://deskathon-web.deskathon-clientes.workers.dev (orbe, stickers planos, video de ejemplo en scroll, carril curvo con capturas del panel, colección de giros). Cabeceras de seguridad (CSP con hash, HSTS, sin iframes). T-001 cancelada. Pendiente: sí de Eddy a textos propuestos, prueba en celular real y Safari.
- **12 dic (web, handoff):** rediseño v3 en curso (minimalista tipo Genie: Geist, un solo fondo, íconos de línea sin cajas, orbe que reacciona al cursor con ojos expresivos, video por scroll con dictado en partículas, palabras gigantes "Hablas. / Apartan. / ¡Ya quedó!" letra por letra desde lados opuestos, frase que se arma paso a paso, celular que se transforma en vez de tarjetas, plan con textura por pasos, footer con wordmark gigante). Lista completa en `design-system/decisiones.md` y en el handoff del chat. Pendiente: revisar capturas `scratchpad/web-shots-v3`, build, `npx wrangler deploy` (deskathon-web, cuenta Deskathon Clientes), videos de referencia de Eddy.
