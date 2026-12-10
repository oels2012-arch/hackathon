# Harness Engineering — documento del usuario (versión limpia)

> Fuente: Google Doc "Harness Engineering". Transcrito y ordenado. Las plantillas ya están aplicadas en la raíz del proyecto (`AGENTS.md`, `init.sh`, `closure.sh`, `features.json`, `specs/`, `progress/`).

Objetivo: un arnés **agnóstico a la tecnología**. El producto aún no está definido (web, backend, panel o automatización); el arnés vive en el repositorio y hace que el desarrollo sea determinista, seguro y ordenado aunque cambie el modelo.

## 1. Tres reglas no negociables
1. **El repositorio es el sistema.** El arnés vive en archivos locales (`AGENTS.md`, `init.sh`, `features.json`), no en configuraciones del chat. Portable entre herramientas.
2. **Menos es más.** Herramientas infladas empeoran al modelo. Caso Vercel (agente d0): quitar ~80% de herramientas y dejar comandos primitivos (bash, grep, cat, ls) → 3× más rápido, −47% tokens, 100% de éxito.
3. **Evacuar memoria (regla 20%–40%).** El razonamiento se degrada desde 20–40% de la ventana de contexto. Todo lo intermedio va a archivos del repo, no se queda en el chat.

## 2. Estructura base
```
/raíz/
├── AGENTS.md        ← entrada única y reglas (< 200 líneas)
├── init.sh          ← verificación de entorno y tests
├── closure.sh       ← ritual de cierre (tests, commit/push, handoff)
├── features.json    ← tareas por desarrollador y carril (única fuente de verdad)
├── specs/<feature>/ ← requirements.md (EARS), design.md, tasks.md
└── progress/        ← current.md (handoff) y history.md (decisiones e hitos)
```

## 3. Archivos raíz
- **AGENTS.md:** < 200 líneas. Ordena correr `bash init.sh` antes de cualquier análisis o cambio.
- **init.sh:** verifica herramientas, archivos de control, linters/tipos y tests. Si algo falla, **prohíbe trabajar** hasta corregir.
- **features.json:** evita que Eddy y Diego se pisen. Si alguien pide algo fuera de `features.json`, el agente se detiene: *"Esta tarea no existe en features.json ni tiene especificación aprobada en /specs/. ¿Alineamos el roadmap antes de continuar?"*

## 4. Spec-Driven Development (SDD) con subagentes limpios
Nada de "vibe coding". Cuatro papeles:
1. **Spec Author:** escribe `specs/<feature>/requirements.md` en **EARS**: *"Cuando [condición], el sistema debe [respuesta]."*
2. **Pausa humana:** el humano aprueba requirements + design antes de pasar la tarea a `in_progress`.
3. **Implementer:** nace con 0% de contexto heredado; solo recibe la spec.
4. **Reviewer:** **demostración forzada** — no basta con decir "listo": pasa linters, tests o verificación visual (Playwright).

## 5. Memoria y automejora supervisada
- `progress/current.md`: tarea actual, archivos tocados, estado técnico (handoff).
- `progress/history.md`: changelog de hitos y decisiones.
- **Automejora:** si el Reviewer detecta un error repetido, NO edita el arnés solo; pregunta: *"💡 Propuesta de automejora: … ¿La guardo en AGENTS.md?"* y solo con un "sí" la escribe.

## 6. Ritual de cierre (handoff + /clear)
`bash closure.sh` → pull, `init.sh`, verifica `progress/current.md`, commit + push, e imprime el **prompt de continuación** para hacer `/clear` y arrancar limpio.
