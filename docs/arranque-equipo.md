# Arranque del equipo — lo que el agente presenta al abrir sesión

> Instrucción para el agente: al iniciar, pregunta "¿Eres Eddy o Diego?". Presenta **primero** la sección 1 (el resumen, igual para los dos), luego la sección de esa persona: sus productos, con cuál empezar y qué sesiones crear. Corto, en tablas, sin jerga.

## 1. Resumen (siempre primero)

**Qué construimos:** ¡YAKéDO! — *"La forma más fácil de llevar tu negocio."* Un sistema de citas que se maneja hablando.

**Para quién:** negocios con sillas: barberías, uñas, tatuajes, estéticas, dentistas y consultorios. Dueños con las manos ocupadas.

**Qué hace:**
| Función | En una frase |
|---|---|
| Alta platicada | Das de alta tu negocio hablando (o escribiendo); subes tu lista de precios y el agente la lee |
| Página de reservas | Tus clientes apartan su lugar sin descargar app ni crear cuenta |
| Panel que se transforma | Le preguntas "¿cómo vamos?" y la pantalla se vuelve la respuesta |
| Llenahuecos | Si alguien cancela, propone quién de la lista de espera ocupa el lugar (regla automática, sin IA) |

**Secciones:**
| Sección | Quién la usa |
|---|---|
| Web de presentación | El dueño que llega a conocernos |
| Página de reservas | El cliente del negocio |
| Panel del cliente (orbe + Agenda, Clientes, Lista de espera, Ventas) | El dueño y su equipo |
| Panel interno | Nosotros, para ver todos los negocios |

**Valor agregado (lo que nadie más tiene junto):** se configura platicando, lee lo que ya tienes (no llenas formularios), el panel responde a tu voz, y las cancelaciones se llenan solas.

**Ejemplo de punta a punta — "El Güero Barbería":**
| Paso | Qué pasa |
|---|---|
| 1 | Don Beto, el dueño, entra y elige "hablar". Cuenta: "Tengo una barbería con 3 barberos, abro de 10 a 8". |
| 2 | Sube una foto de su lista de precios. El agente lee: corte $150, barba $100, corte + barba $220. |
| 3 | El agente solo pregunta lo que falta: "¿Cuánto dura un corte?" — "30 minutos". |
| 4 | Su página de reservas queda lista. Don Beto comparte la liga en su Instagram. |
| 5 | Carlos, un cliente, entra desde su celular, elige "corte con Toño, jueves 4 pm" y aparta. |
| 6 | El jueves en la mañana Carlos cancela. Queda un hueco a las 4. |
| 7 | El llenahuecos le avisa a Don Beto: "Luis está en lista de espera y puede a las 4. ¿Le aviso?" Don Beto dice "sí". La silla se vuelve a llenar. |
| 8 | En la noche Don Beto pregunta: "¿Cómo nos fue esta semana?" El panel se transforma en la gráfica de ventas por barbero. |

## Estado de los cimientos (T-010) — ✅ listos, ya se puede programar
| Qué | Dónde |
|---|---|
| API de clientes publicada | https://deskathon-api-clientes.deskathon-clientes.workers.dev (`/salud`, `/negocios/el-guero-barberia`, `/yo`, `/sesion/demo`) |
| Contrato | `apps/shared` (entidades, errores, rutas, vistas) |
| Cómo consultar datos en tu cajón | `apps/api-clientes/README.md` (`porNegocio`, `publico`, `validarCuerpo`, `llamarIA`) |
| Base | `db/` (migraciones con prefijo por producto: 02xx reservas, 03xx alta, 04xx llenahuecos) · rama Neon `dev` para desarrollar |
| Llaves | Fuera del repo. Pídele a Eddy tu `.dev.vars` (nunca por chat público) |

## Agentes: solo 2 (decisión `adr/0006`)
| Pieza | ¿IA? | Quién |
|---|---|---|
| Asistente del dueño: núcleo + modo panel | Sí | Eddy |
| Asistente del dueño: modo alta | Sí (mismo agente) | Diego |
| Lector (foto/PDF) | Sí | Diego |
| Llenahuecos, "qué falta", plantillas por giro | No (reglas) | Diego |
Un solo agente en ElevenLabs con dos modos. Herramientas definidas en `apps/shared/src/herramientas.ts`.

## 2. Eddy
| Producto | Qué incluye (pantalla + lo de atrás) | Prioridad |
|---|---|---|
| Design system + loader | Tokens, componentes, loader (5 preguntas antes) | 🔴 primero |
| 3 Panel del cliente | Orbe + 4 esquinas, vistas, **núcleo del asistente** (voz/texto, ElevenLabs, enrutador de herramientas en `apps/panel/src/asistente/`) + modo panel, cajón `panel/` (solo datos, sin IA). Pinta el aviso del llenahuecos que manda Diego | 🔴 |
| 5 Web de presentación | Scrollytelling + loader, `apps/web` | 🟡 |
| 7 Video | Guion aprobado, voz IQUORA, grabación del panel | 🔴 sábado |

**Recomendación para empezar:** design system (sin él no hay pantallas bonitas) mientras la sesión infraestructura termina los cimientos; después panel.

**Sesiones a crear:**
| Pestaña | Comando | Primer prompt |
|---|---|---|
| infraestructura | `cd ~/deskathon` | "Dirige los cimientos (T-010) y revisa entregas." |
| panel | `git worktree add ../deskathon-wt/panel -b t-030-panel` | "Eres la sesión panel. Solo `apps/panel` (menos `src/alta/`) y el cajón `panel/`. Escribe specs/T-030 y espera aprobación." |
| web | `git worktree add ../deskathon-wt/web -b t-050-web` | "Eres la sesión web. Design system y `apps/web`. Empieza por las 5 preguntas por tema." |
| video | `git worktree add ../deskathon-wt/video -b t-070-video` | "Eres la sesión video. Guion primero (`docs/guion-pitch.md`); nada de créditos sin aprobación." |

## 3. Diego
Diego construye el **Lector**, el **modo alta** del asistente (se enchufa al núcleo de Eddy) y las **reglas sin IA**: llenahuecos, "qué falta" y plantillas por giro.

| Producto | Qué incluye (pantalla + lo de atrás) | Prioridad |
|---|---|---|
| 1 Reservas | Página `apps/reservas`, cajón `reservas/` (disponibilidad, crear y cancelar), tabla cita sin traslapes (restricción en Postgres + test) | 🔴 primero |
| 2 Alta platicada | Pantalla `apps/panel/src/alta/`, modo alta del asistente (herramientas: guardar dato, pedir archivo, siguiente pregunta, aplicar plantilla), regla "qué falta", plantillas por giro (barbería, uñas, pestañas, estética, spa, masajes, tatuajes, dentista, consultorio), Lector (Claude lee foto/PDF; Excel sin IA), cajones `alta/` y `lector/` | 🔴 |
| 4 Llenahuecos (regla, sin IA) | Cancelación → candidatos de la lista de espera (servicio, horario, orden de llegada) → el dueño aprueba → aviso. Cajón `llenahuecos/`, tablas lista_espera y oferta; el aviso lo pinta Eddy | 🔴 |
| 6 Panel interno | `apps/interno` (menú izquierdo), `apps/api-interna`, base `deskathon-interno`, aviso firmado desde api-clientes | 🟢 si alcanza |

**Recomendación para empezar:** Reservas. Es el corazón de los datos (citas) y lo usan el panel y el llenahuecos. Antes: aprobar el contrato `apps/shared` y aceptar los 2 correos de Cloudflare.

**Sesiones a crear (en su propio clon, `git clone https://github.com/oels2012-arch/hackathon.git ~/deskathon`):**
| Pestaña | Carpeta | Comando | Primer prompt |
|---|---|---|---|
| principal | `~/deskathon` (main) | — | "Eres la sesión principal de Diego. Solo `git pull`, revisar PRs y coordinar; no programas aquí." |
| reservas | `~/deskathon-wt/reservas` | `git worktree add ../deskathon-wt/reservas -b t-020-reservas` | "Eres la sesión reservas (T-020). Solo `apps/reservas` y los cajones `reservas/` y `llenahuecos/`. Escribe specs/T-020 y T-040 y espera aprobación." |
| alta | `~/deskathon-wt/alta` | `git worktree add ../deskathon-wt/alta -b t-021-alta` | "Eres la sesión alta (T-021). Solo `apps/panel/src/alta/`, `apps/api-clientes/src/alta/` y `lector/`. Escribe specs/T-021 y espera aprobación." |
| interno | `~/deskathon-wt/interno` | `git worktree add ../deskathon-wt/interno -b t-060-interno` | "Eres la sesión interno (T-060). Solo `apps/interno` y `apps/api-interna`. Arranca cuando Reservas funcione." |

## 4. Reglas que aplican a todos
Una sesión por carpeta · spec aprobada antes de código · cada quien en su carril · PR a `main` · nada terminado sin prueba (init.sh, tests críticos, screenshots 390/1440). Detalle: `AGENTS.md` y `specs/00-plan.md` §3.
