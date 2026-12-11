# Orquestación con subagentes (Eddy, 11 dic)

Una sola sesión **orquestadora** reparte el trabajo. No escribe código: arma el encargo, lanza subagentes, revisa y sube a `main`.
Eddy solo mete mano en **conexiones a producción** y **estrategia** (lista en `progress/current.md`, sección "Lo que toca a Eddy").

## Reglas de cada subagente
1. **Una tarea, un subagente, contexto limpio.** No hereda la conversación: solo recibe su encargo.
2. **Su propio worktree y rama** (`isolation: worktree`). Nunca dos subagentes en los mismos archivos.
3. **La spec es de solo lectura.** `specs/`, `adr/`, `PRODUCT.md`, `DESIGN.md`, `AGENTS.md` y `features.json` no se tocan.
   Si algo de la spec no cuadra, el subagente **no lo cambia**: lo reporta como `OBJECIÓN:` y sigue con lo demás.
4. **Solo su carril.** Toca únicamente los archivos del `lane` de su tarea en `features.json`.
5. **Termina con evidencia:** `init.sh` verde, build/tests, screenshots 390 y 1440 si hay pantalla, y lo que no pudo verificar.

## Encargo (plantilla) — `specs/_plantilla/encargo.md`
Tarea · Objetivo en una línea · Documentos a leer (rutas exactas) · Carril (archivos permitidos) · Qué NO hacer · Cómo demostrar que quedó.

## Ciclo del orquestador
1. Toma de `features.json` las tareas con spec aprobada y dependencias listas.
2. Lanza en paralelo las que no comparten carril (máx. 3–4 a la vez).
3. Al volver cada una: `bash scripts/revisar-carril.sh <rama> <T-0xx>` (bloquea si tocó la spec o salió de su carril).
4. Un **revisor** con contexto limpio recibe la spec y el diff (no la opinión del implementador).
5. Si pasa: rebase sobre `main`, `init.sh` verde, push a `main`, registro en `progress/`.
6. Las `OBJECIÓN:` van a Eddy (estrategia) o a Diego (contrato compartido). Nadie las resuelve solo.
