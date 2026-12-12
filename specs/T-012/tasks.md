# T-012 · IA por OpenRouter — Tareas

**Antes de empezar (Eddy, a mano):** ver "Lo que hace Eddy" abajo. Sin llaves no hay tareas 1, 8 y 9.

| # | Tarea | Requisitos | Depende de | Prueba |
|---|---|---|---|---|
| 1 | **Prueba de humo, sin código:** `curl` a OpenRouter con `models`+`tools` (ver `usage.cost` y `model`); en una copia del agente ElevenLabs poner Custom LLM → OpenRouter directo (plan B) y probar las 3 client tools. Anotar URL que funcionó y latencia. | R2, R23 | llaves | notas en `progress/` |
| 2 | Migración `0101_ia.sql`: `ia_escalera`, `ia_tope`, `ia_ejecucion` + RLS + permisos + semilla | R5, R9, R10, R13 | — | test en base local (PGlite) |
| 3 | `ia-escalera.ts`: leer escalera con caché 60 s + escalera por defecto | R5, R7, R8 | 2 | test |
| 4 | `ia-gasto.ts`: `revisarTope` (mes y día por negocio) + `registrarEjecucion` en `waitUntil`; 402/403 → `tope`/`sin_saldo`, no reintentable | R12–R15 | 2 | **tests (dinero)** |
| 5 | `openrouter.ts`: puerto `IA` con `model`+`models`, devuelve `usage`; conectar en `puertos.ts` cuando haya llave | R1, R3, R4, R6 | 3, 4 | test con `fetch` simulado |
| 6 | Test "bitácora sin texto": columnas permitidas y lo que se inserta no lleva prompt/respuesta | R10 | 4 | test |
| 7 | Test "sin IA todo sigue": con tope 0, reservar/cancelar/llenahuecos pasan; Lector ofrece Excel/escribir | R16, R17 | 4, 5 | test |
| 8 | Pasarela `ia/pasarela.ts` + `ia/pase.ts`: Bearer, tope, escalera, stream SSE, `usage` del último trozo | R18–R21 | 4, 5 | tests con SSE simulado + prueba real |
| 9 | Apuntar el agente `agent_2801m9kr7mgheqrvwst1360z4yk8` a la pasarela (en rama de ElevenLabs, no en main); panel manda el pase en `extra_body` | R2, R21 | 8, despliegue | conversación de texto con las 3 tools + fila en bitácora |
| 10 | Medir latencia con y sin pasarela; si > 150 ms, quedarse con plan B | R22, R23 | 9 | cifras en `progress/` |
| 11 | Lector marca `aceptado` al confirmar/corregir (carril de Diego: pedirle el sí o que lo haga él) | R11 | 4 | test |
| 12 | Desplegar `deskathon-api-clientes` (whoami + cuenta Deskathon Clientes) + migración en `dev` revisada con Diego | todos | 2–8 | URL + fila real con costo |

Orden: 1 → 2 → 3 y 4 → 5, 6, 7 → 8 → 12 → 9 → 10 · 11 cuando Diego diga.

## Lo que hace Eddy a mano (Claude no crea cuentas ni llaves)
- [ ] Cuenta OpenRouter (o usar la de Typegreen) y cargar saldo (sugerido: $20).
- [ ] Llave de administración: se queda con Eddy, nunca al Worker.
- [ ] Crear 2 llaves: `deskathon-lector` (límite $5, `monthly`) y `deskathon-asistente` (límite $10, `monthly`).
- [ ] `wrangler secret put` en `deskathon-api-clientes`: `OPENROUTER_LLAVE_LECTOR`, `OPENROUTER_LLAVE_ASISTENTE`, `PASARELA_IA_SECRETO`, `PASE_IA_SECRETO` (y copia en `.dev.vars` local).
- [ ] En ElevenLabs: secret `deskathon-pasarela` (= `PASARELA_IA_SECRETO`) y, para el plan B, secret con la llave `deskathon-asistente`.
- [ ] Confirmar topes de la semilla ($10 / $5 / $0.50 por negocio al día).
- [ ] Sí de Diego a `adr/0007` (sigue pendiente).

## Fuera de alcance (después del hackathon)
- Auto-mejora semanal de la escalera (`adr/0007` punto 4).
- Aprender de los clientes con la bitácora (`adr/0007` punto 5).
- Contador de gasto en Durable Object; clasificador de "pedido raro" que suba a potente.

## Verificación
- [ ] `bash init.sh` verde + tests de 3, 4, 6, 7, 8.
- [ ] Fila real en `ia_ejecucion` con costo > 0 (Lector y asistente).
- [ ] Sin pantallas nuevas: no aplica screenshot; evidencia = tests + cifras de latencia + filas.
