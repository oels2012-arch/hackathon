# T-012 · IA por OpenRouter — Diseño técnico

- **Backend que toca:** solo `api-clientes` (cuenta Deskathon Clientes). `api-interna` no usa IA.
- **Pantallas:** ninguna nueva. El Lector y el orbe ya muestran "IA no disponible".

## 1. ¿ElevenLabs puede usar OpenRouter? — Sí (documentado, falta prueba en vivo)

| Qué | Respuesta | Fuente |
|---|---|---|
| ¿Acepta un LLM propio? | Sí: "Custom LLM" en el agente. Cualquier endpoint compatible con OpenAI Chat Completions (`/v1/chat/completions`) o Responses, en streaming SSE. | [custom-llm](https://elevenlabs.io/docs/eleven-agents/customization/llm/custom-llm) |
| ¿Cómo se configura? | `conversation_config.agent.llm.custom_llm = { url, model_id, api_key: { secret_id } }` + `request_headers` opcionales. La llave se guarda como *secret* del workspace de ElevenLabs. | [API CustomLLM](https://elevenlabs.io/docs/api-reference/agents/procedures/compile), [env vars](https://elevenlabs.io/docs/eleven-agents/integrate/environment-variables) |
| ¿Mantiene las client tools? | Sí: ElevenLabs manda las herramientas en `tools` formato OpenAI; el modelo debe soportar *function calling*. | [custom-llm](https://elevenlabs.io/docs/eleven-agents/customization/llm/custom-llm) |
| ¿Puedo mandar datos extra? | Sí: `extra_body` al iniciar la conversación llega como `elevenlabs_extra_body`. | [custom-llm](https://elevenlabs.io/docs/eleven-agents/customization/llm/custom-llm) |
| ¿Hay guía de OpenRouter? | No. Hay guías de Together AI y Cloudflare con el mismo patrón (URL base + model ID + secret). OpenRouter es compatible con Chat Completions, así que debe funcionar. | [together-ai](https://elevenlabs.io/docs/eleven-agents/customization/llm/custom-llm/together-ai) |
| **No verificado** | 1) Si la URL va con o sin `/chat/completions` (los ejemplos muestran las dos). 2) Si ElevenLabs deja de cobrar su LLM al usar Custom LLM. 3) Latencia real en voz. → Tarea 1 lo prueba. | — |

## 2. Cómo se conecta

```
Lector (foto/PDF) ──► puerto IA (openrouter.ts) ──► OpenRouter  [llave deskathon-lector]
                                │
ElevenLabs agente ──► pasarela /ia/v1/chat/completions ──► OpenRouter  [llave deskathon-asistente]
                                │
                       bitácora ia_ejecucion + tope (Neon clientes)
```

**Por qué pasarela y no ElevenLabs → OpenRouter directo:** directo no hay bitácora por respuesta (el costo se queda en ElevenLabs), no hay `models` de respaldo y no hay tope por negocio. La pasarela es un reenvío de ~100 líneas en el mismo Worker. **Plan B (R23):** si la pasarela da lata, se apunta ElevenLabs directo a OpenRouter; queda solo el tope de la llave.

| Pieza ElevenLabs (Custom LLM) | Valor |
|---|---|
| `url` | `https://deskathon-api-clientes.<subdominio>.workers.dev/ia/v1` (probar también con `/chat/completions`) |
| `model_id` | `asistente` (la pasarela lo traduce a la escalera) |
| `api_key` | secret `deskathon-pasarela` = mismo valor que `PASARELA_IA_SECRETO` del Worker |
| Plan B | `url` `https://openrouter.ai/api/v1`, `model_id` `anthropic/claude-haiku-5.5`, secret = llave `deskathon-asistente` |

## 3. Escalera de modelos propuesta

Catálogo público consultado el 11 dic 2026 (`GET https://openrouter.ai/api/v1/models`). Todos soportan `tools` e imagen. Precio en USD por millón de tokens.

| Escalón | Principal | Entrada / Salida | Respaldo (`models`) | Entrada / Salida |
|---|---|---|---|---|
| económico | `qwen/qwen3.7-flash` | 0.03 / 0.13 | `anthropic/claude-haiku-5.5` | 0.10 / 0.50 |
| medio | `anthropic/claude-haiku-5.5` | 0.10 / 0.50 | `openai/gpt-6-luna` | 0.10 / 0.50 |
| potente | `anthropic/claude-sonnet-5.5` | 2.00 / 10.00 | `anthropic/claude-opus-5.5` | 4.00 / 20.00 |

| Tarea | Escalón inicial | Lista `models` |
|---|---|---|
| `lector_foto` (foto/PDF → servicios y precios) | económico | qwen3.7-flash → haiku-5.5 → sonnet-5.5 |
| `asistente` (alta y panel, voz y texto) | medio | haiku-5.5 → gpt-6-luna → sonnet-5.5 |

- El asistente hoy ya usa Haiku 5.5 dentro de ElevenLabs: mismo modelo, cero sorpresa en la demo.
- Nombres exactos, nunca alias `~.../latest` (la bitácora debe decir qué modelo fue).
- Costo estimado: foto ≈ 2 000 tokens entrada + 800 salida ≈ **$0.0002**; turno del asistente ≈ 3 000 + 150 ≈ **$0.0004**. 1 000 turnos ≈ $0.40.
- "Potente" en el hackathon solo entra como último respaldo; no hay clasificador de "lo raro" (ver OBJECIÓN en el reporte).

## 4. Lo que da OpenRouter (verificado en su doc)

| Tema | Detalle | Fuente |
|---|---|---|
| Costo y uso | Siempre viene `usage` (ya no hace falta `usage: {include: true}`): `prompt_tokens`, `completion_tokens`, `cost` (USD cobrado), `cost_details`. En streaming llega en el último trozo. | [usage-accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting) |
| Respaldo | `model` + `models: [...]`: prueba en orden si el primero falla. El campo `model` de la respuesta dice cuál respondió. | [model-fallbacks](https://openrouter.ai/docs/guides/routing/model-fallbacks) |
| Tope por llave | Llave con `limit` (USD) y `limit_reset: monthly`. Al llegar: `403 Key limit exceeded`. Se crea con la llave de administración (`POST /api/v1/keys`). | [capping keys](https://openrouter.ai/docs/guides/best-practices/capping-shared-agent-keys), [create key](https://openrouter.ai/docs/api/api-reference/api-keys/create-a-new-api-key) |
| Saldo | `GET /api/v1/key` → `limit_remaining`, `usage_monthly`. Sin saldo en la cuenta: `402`. | [limits](https://openrouter.ai/docs/api_reference/limits), [errors](https://openrouter.ai/docs/api_reference/errors-and-debugging) |

Dos topes, uno detrás de otro: **nuestro** (base, por producto y por negocio, R13–R14) corta primero; **el de la llave** (OpenRouter) es la red de seguridad.

## 5. Datos — `db/clientes/migraciones/0101_ia.sql` (Neon `deskathon-clientes`)

| Tabla | Columnas | Permisos `app_clientes` |
|---|---|---|
| `ia_escalera` | `tarea` PK, `escalon` (`economico`/`medio`/`potente`), `modelos text[]` (1–4), `actualizado` | SELECT |
| `ia_tope` | `producto` PK (`asistente`/`lector`), `limite_usd_mes numeric(10,2)`, `limite_usd_dia_negocio numeric(10,4)` nulo | SELECT |
| `ia_ejecucion` | `id`, `negocio_id` nulo, `producto`, `tarea`, `escalon`, `modelo_pedido`, `modelo_respondio`, `generacion_id`, `tokens_entrada`, `tokens_salida`, `costo_usd numeric(12,8)`, `latencia_ms`, `resultado` (`ok`/`error`/`tope`/`sin_saldo`/`tiempo`), `aceptado bool` nulo, `creado` | INSERT; UPDATE solo `aceptado`; SELECT con RLS `solo_su_negocio` |

- **Sin columnas de texto libre** (ni prompt, ni respuesta, ni nombre de archivo). CHECKs en `resultado`, `escalon`, tokens ≥ 0.
- Índices: `(producto, creado)` para el tope del mes; `(negocio_id, creado)` para el del día.
- Semilla: la escalera de §3 y topes `asistente` $10/mes, `lector` $5/mes, $0.50/día por negocio (Eddy ajusta).
- Idempotente (`IF NOT EXISTS`), mismo estilo que `0501_panel.sql`. Número `0101` = cimientos (libre).
- Sumar el tope del mes con una consulta por llamada es suficiente en el hackathon; después, contador en Durable Object.

## 6. Archivos

| Archivo | Qué hace |
|---|---|
| `apps/api-clientes/src/base/openrouter.ts` | Implementa el puerto `IA` (`redactar`, `extraer`) con `fetch` a OpenRouter; manda `model`+`models`; devuelve también `usage` y `model` a quien registra. Se usa dentro de `llamarIA` (no se toca `ia.ts`). |
| `apps/api-clientes/src/base/ia-escalera.ts` | Lee `ia_escalera` con caché de 60 s por isolate; escalera por defecto en código (R7). |
| `apps/api-clientes/src/base/ia-gasto.ts` | `revisarTope()` (R13–R14) y `registrarEjecucion()` (R9, `waitUntil`). Traduce 402/403 a `tope`/`sin_saldo` y los marca no reintentables. |
| `apps/api-clientes/src/ia/pasarela.ts` | `POST /ia/v1/chat/completions` (+ alias `/ia/v1`): valida `Bearer`, revisa tope, cambia `model` por la escalera, reenvía stream, lee `usage` del último trozo, registra. |
| `apps/api-clientes/src/ia/pase.ts` | Pase firmado HMAC corto (`negocio_id` + vence en 30 min) que el panel pide y manda en `extra_body` (R21). |
| `apps/api-clientes/src/base/puertos.ts` | Conectar `openrouter.ts` como IA por defecto cuando exista la llave; si no, sigue `iaSinConectar`. |
| `apps/api-clientes/src/lector/index.ts` | Marcar `aceptado` cuando el dueño confirma o corrige (R11). Coordinar con Diego (su carril). |
| `db/clientes/migraciones/0101_ia.sql` | Tablas de §5. |
| `apps/api-clientes/test/ia-*.test.ts` | Tope, bitácora sin texto, escalera, pasarela (SSE simulado). |

**Secretos del Worker:** `OPENROUTER_LLAVE_LECTOR`, `OPENROUTER_LLAVE_ASISTENTE`, `PASARELA_IA_SECRETO`, `PASE_IA_SECRETO`. Nada en `wrangler.jsonc`.

## 7. Riesgos

| Riesgo | Plan |
|---|---|
| La pasarela suma latencia a la voz | Medir (R22). Si pasa de 150 ms o falla, plan B (R23). |
| ElevenLabs no acepta la URL o el formato | Tarea 1 lo prueba antes de escribir código. Si no, voz se queda en el LLM de ElevenLabs y OpenRouter solo cubre el Lector (lo que ya prevé `adr/0007`). |
| `qwen3.7-flash` lee mal precios en español | El respaldo es Haiku 5.5; probar con 3 fotos reales antes de la demo y subir de escalón con una fila si hace falta. |
| Pase del negocio falsificado en `extra_body` | Pase firmado; sin pase válido no se adjudica a ningún negocio. La pasarela no entrega datos, solo reenvía al modelo. |
| Suma del mes lenta con muchas filas | Índice `(producto, creado)`; después, Durable Object. |
| Catálogo cambia | Cambiar una fila de `ia_escalera`, sin desplegar. |

## Fuera de alcance (después del hackathon, `adr/0007` puntos 4 y 5)
Auto-mejora semanal de la escalera y análisis de lo que preguntan/corrigen los clientes. Se cuentan en el video.
