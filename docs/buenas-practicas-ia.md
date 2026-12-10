# Buenas prácticas para construir sistemas con IA — documento del usuario (versión limpia)

> Fuente: Google Doc "Guía Definitiva de Buenas Prácticas para la Construcción de Sistemas con IA". Condensado sin perder reglas.

## 1. Principios
- **Agent loop:** observar → pensar → actuar → volver a observar, hasta verificar la meta.
- **El arnés es la ventaja**, el modelo es intercambiable (permisos, contexto, acceso a archivos, MCP, memoria).
- **Context engineering > prompt engineering.** *Context rot* desde ~40% de la ventana.
  - `CLAUDE.md`/`AGENTS.md` < 200 líneas (identidad, rol, restricciones críticas).
  - Contexto desacoplado: guías, esquemas, docs de API en `/docs` o `/specs`; se leen solo cuando la tarea lo pide.
  - Memoria incremental: decisiones, correcciones y preferencias en archivos al cerrar cada ciclo.
- **Evitar el micromanagement (*hobbling*).** No dictar cada paso. Ablación periódica de instrucciones que el modelo ya resuelve solo.
- **Prompt en 3 pilares:** (1) tarea difícil y clara, (2) guardarraíles (archivos protegidos, acciones prohibidas), (3) **criterio de término verificable** (tests pasan, archivo válido).
- **Filtro 3R para skills/herramientas:** Repetible (>3 veces), Requisito (info que el modelo no adivina), Repartible (empaquetado para otros). Si no cumple las tres → fuera.

## 2. Metodología: SDD + grafo de agentes
1. Requerimientos (Spec Author → `/specs`). 2. **Pausa de aprobación humana** (`spec_ready` → `in_progress`). 3. Implementación limitada al alcance. 4. Validación (tests + convenciones). 5. Registro en `history.md`.
- Archivos: `requirements.md` (EARS), `design.md` (arquitectura, archivos, datos), `tasks.md` (checklist atómico), `history.md`.
- **Graph engineering:** si hay bifurcaciones/paralelismo, máquina de estados: nodo = tarea/agente con contexto aislado; arista = transición con datos validados. No "roles humanos que platican".

## 3. Datos y RAG
- Relacional (PostgreSQL) para lo crítico (usuarios, citas, dinero) — ACID. Clave-valor para caché. Documental para prototipos flexibles. Distribuidas (BASE) solo si hay escala masiva.
- **RAG:** chunking con overlap → embeddings → **mismo modelo de embeddings** para indexar y consultar → **pgvector** dentro del mismo Postgres → similitud **coseno**.
- Reindexar solo lo que cambió (hash de la fuente, serverless). Medir con *eval dataset* (precisión, recall, falsos positivos).

## 4. Resiliencia y calidad
- **Monolito modular** antes que microservicios (Sam Newman: solo si pasa 6 pruebas — dominio único, despliegue independiente, contratos estables, Conway, observabilidad, resiliencia de red).
- **Bulkheads:** pool de conexiones separado para IA/vectores vs. operaciones críticas (auth, citas). Límites de concurrencia hacia las APIs de modelos.
- **Correlation ID** por petición en todos los logs y llamadas internas.
- **Retry storms:** backoff exponencial + jitter; **circuit breaker**.
- BD: normalizar (1NF–3NF); índices B-Tree en columnas consultadas, no en tablas de escritura masiva.

## 5. Ruta rápida de hackathon
| Tiempo | Acción | Herramienta |
|---|---|---|
| 0–2 h | Arnés y contexto mínimo | `CLAUDE.md` < 200 líneas, `/specs` |
| 2–4 h | Specs antes de código | `requirements.md` + `design.md` (EARS) |
| 4–8 h | Arquitectura base | Monolito modular + Postgres (+ pgvector si hay RAG) |
| 8–16 h | Ciclo agéntico y guardarraíles | Tarea + guardarraíles + criterio verificable |
| 16–20 h | Resiliencia y trazabilidad | Correlation IDs, pools separados |
| 20–24 h | Validación final | Tests, `history.md`, entregables |

**Reglas de oro:** no inventes arquitecturas complejas; el contexto es el rey (si alucina, limpia sesión y lee memoria); nada está terminado sin verificación objetiva.

> Ajuste para mañana: el hackathon probablemente no dura 24 h. La tabla se comprime proporcionalmente — ver `docs/flujo-hackathon.md`.
