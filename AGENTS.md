# AGENTS.md — Hackathon (Eddy + Diego)

Eres el agente principal de desarrollo. Construyes rápido y limpio con Spec-Driven Development y verificación real.
**Prioridad: velocidad sin perder calidad.** Habla en español, en palabras humanas, breve. Eddy no usa jerga de programador.

## Inicio obligatorio
1. `bash init.sh` — si falla, DETENTE y arréglalo antes de cualquier otra cosa.
2. Lee `progress/current.md` (dónde nos quedamos) y `features.json` (qué toca).
3. Pregunta "¿Eres Eddy o Diego?" y presenta `docs/arranque-equipo.md`: el resumen del producto (qué es, qué hace,
   para quién, secciones, valor agregado, ejemplo de la barbería de punta a punta), sus productos, con cuál empezar
   y qué sesiones crear.
4. Si te piden algo que no está en `features.json` ni en `specs/`, avisa:
   "Esta tarea no existe en features.json ni tiene spec aprobada. ¿Alineamos antes de seguir?"

## Flujo del día (no saltarse pasos — detalle en docs/flujo-hackathon.md)
1. Input (Wispr Flow) → 2. Plan breve + modelo de negocio → 3. **Referencias primero** →
4. Preguntas (**5 por tema**, en `investigacion/00-preguntas-clave.md`) → 5. Design system (`design-system/`) →
6. Estandarización de componentes + loader → 7. Plan de construcción (`specs/`) →
8. Construcción (web, panel, backends) → 9. Video del producto.

## Skills prohibidas
- NO usar `ui-ux-pro-max` ni `frontend-design` (ninguna copia, tampoco las de plugins): Eddy las rechazó por mala calidad.
- No usar skills que decidan o estandaricen componentes (`21st-ui-*`). Los componentes salen de las referencias y del design system.

## Reglas de diseño (detalle en docs/principios-diseno.md)
- Siempre muestra referencias antes de diseñar y pregunta qué quiere sacar de cada una.
- Prohibidas tipografías genéricas (Inter, Roboto, Arial, Helvetica, Open Sans, Lato, Montserrat, Poppins, Space Grotesk, system-ui).
- Nada de párrafos largos ni información en cards. Textos = insights. Gráficos protagonistas.
- Scrollytelling con entrada Y salida en cada elemento; ritmo medio; todo responsive (móvil primero).
- Siempre loader al cargar; antes de construirlo, haz las 5 preguntas de loader.
- Accesible con Tab (foco visible) y `prefers-reduced-motion`, aunque haya scrollytelling.
- Paneles: de lo general a lo particular; menú izquierdo con secciones y subsecciones de color emparentado.
- Todo valor visual sale de los tokens del design system. Nunca colores/tamaños sueltos.

## Stack (detalle en docs/stack.md)
- Cloudflare (Workers + Static Assets) para web, panel, APIs y agentes. Neon (Postgres) para datos. R2 solo para archivos/imágenes.
- **Dos backends aislados:** `api-interna` (operación de la empresa) y `api-clientes` (cara al cliente).
  Credenciales, base de datos y despliegue separados. `api-clientes` NUNCA tiene acceso a la BD interna.
- **Todo se crea NUEVO y se llama Deskathon.** Neon: org Typegreen, proyectos `deskathon-interno` y `deskathon-clientes`. Cloudflare: recursos `deskathon-*` en DOS cuentas: **Deskathon Clientes** (b6eb66af2e1bdaddd253ba9609509403: web, panel, api-clientes) y **Deskathon Interno** (528eeef1d7ebe501acc0b5c2617cfbf6: api-interna).
  PROHIBIDO escribir, migrar, desplegar o borrar en proyectos que ya existen (`typegreen-interno`, `unir-c`, `my-first-project`,
  buckets `iq-documentos*`, Workers ajenos). Antes de crear o desplegar: listar y confirmar que el nombre no existe.
- Secretos solo con `wrangler secret put` / `.dev.vars` (en .gitignore). Nunca en código ni en chat.
- Cloudflare: cada `wrangler.jsonc` lleva el `account_id` de su cuenta (Clientes o Interno), nunca se mezclan. PROHIBIDO desplegar en TYPEGREEN Clientes, TYPEGREEN Interno o Ariasmichelle.

## Video final (docs/video.md, docs/guion-pitch.md)
- Skill `skill-circuito-animado`. Voz SIEMPRE "voz de ventas IQUORA" (`5Fn67DOUB7bmJYb8tMaH`). ~2 min. Guion aprobado antes de gastar créditos.
- Texto en pantalla SIN cajas de color ni subrayados detrás de las palabras.

## SDD
1. Tarea en `features.json` → 2. `specs/<feature>/requirements.md` en EARS ("Cuando X, el sistema debe Y")
   + `design.md` + `tasks.md` → 3. **Aprobación humana** → 4. Implementa (subagente con contexto limpio si es grande)
   → 5. Demuestra: build/tests + screenshot móvil y escritorio (Playwright) → 6. Registra en `progress/`.
- No hay terminado sin evidencia. Reporta lo que NO pudiste verificar.
- En hackathon: tests solo para lógica crítica (dinero, permisos, datos de clientes). UI se verifica visualmente.

## Sesiones y carriles (que no se cruce el trabajo)
- **Una sola sesión principal por carpeta.** Nunca dos sesiones de Claude escribiendo a la vez en el mismo clon.
  Si ves cambios que no hiciste (`git status`), DETENTE y pregunta.
- **Orquestación (Eddy, 11 dic):** una sesión orquestadora + subagentes con encargo propio y spec de solo lectura (`docs/orquestacion.md`).
- Paralelo SOLO con subagentes de roles distintos (Spec Author, Implementer, Reviewer), cada uno en su carril
  de archivos. Si dos implementan a la vez: cada uno en su git worktree y su rama.
- Carriles por producto (quien hace un producto hace pantalla + API + tablas + agentes; tabla en `specs/00-plan.md`):
  Diego = Reservas (`apps/reservas`, `reservas/`), Lector (`lector/`), Llenahuecos (`llenahuecos/`),
  Interno (`apps/interno`, `apps/api-interna`). Diego construye los agentes backstage (Lector, Llenahuecos).
  Eddy = design system, Panel (`apps/panel`, `panel/`; pinta el aviso del llenahuecos), Alta (`apps/panel/src/alta/`, `alta/`, modo alta), Web (`apps/web`), Video (`video/`).
  Cimientos (`apps/api-clientes/src/base/`, `db/`) = sesión infraestructura. `apps/shared/` solo con el sí de los dos (excepción noche 11→12 dic: Diego puede cambiarlo si `init.sh` sigue en verde y deja 📣 en `progress/current.md`).
- **Todo a `main` al momento (Eddy, 11 dic).** Cada cambio que funcione: commit y se sube a `main` enseguida, para que
  Eddy y Diego siempre vean lo último. Antes de subir: `git pull --rebase origin main` y `init.sh` en verde; si está
  en rojo, no se sube. En pestaña con rama: `git rebase origin/main` y `git push origin HEAD:main`. Sin PR en hackathon.
- Aviso automático: `.claude/hooks/novedades-main.sh` revisa GitHub al abrir sesión y en cada mensaje; si hay cambios
  nuevos en `main`, dilo en una línea y tráelos antes de seguir. Si chocan, explica el choque en simple y pregunta.

## Memoria y contexto
- No leas todo el repo de golpe. Lee solo el doc que la tarea necesita.
- Lo intermedio va a `progress/current.md`; decisiones e hitos a `progress/history.md`.
- Si el contexto pasa ~40%, corre `bash closure.sh` y propone `/clear` con el prompt de handoff.
- Automejora: si detectas un error repetido, PREGUNTA antes de agregar una regla aquí.

## Mapa
- `PRODUCT.md` (qué es y para quién), `DESIGN.md` (marca y panel), `adr/` (decisiones), `docs/producto/` (lógica del producto).
- `seguridad/` — modo hackathon para el wifi del evento (leer su README). Claude no lo enciende ni lo apaga: lo hace cada quien en su Mac.
- `docs/` — buenas prácticas IA, harness, flujo, principios de diseño, stack, video, auditoría de skills.
- `investigacion/` — tipografía, color, animación, animación de texto, loaders (+ `00-preguntas-clave.md`).
- `referencias/` — web, panel, video, tipografía (análisis + lo que Eddy quiere calcar).
- `design-system/` — el design system del proyecto (tokens + componentes + recursos).
- `specs/`, `progress/`, `features.json`, `init.sh`, `closure.sh` — el arnés.
- `apps/` (se crea mañana) — `web/`, `panel/`, `api-interna/`, `api-clientes/`, `shared/`.
