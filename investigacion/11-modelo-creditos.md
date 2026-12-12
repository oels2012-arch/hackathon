# Modelo de créditos y margen neto — ¡YAKéDO! (T-036, 11 dic 2026)

Tipo de cambio **19.92 MXN/USD** (el de `09-modelo-de-negocio.md`). Precios al cliente **con IVA incluido**.
Todos los precios de proveedores se consultaron el **11 dic 2026** en la URL que se cita.

---

## 1. Modelo de IA de referencia

Catálogo público de OpenRouter (`https://openrouter.ai/api/v1/models`, sin llave). Prueba de uso de herramientas: **τ²-Bench Airline** publicada por OpenRouter (`https://openrouter.ai/benchmarks/tau2-bench-airline`, corrida del 20 nov 2026).

| Modelo (OpenRouter) | Entrada / Salida USD por millón | Usa herramientas | τ²-Bench | Costo por tarea del benchmark |
|---|---|---|---|---|
| `anthropic/claude-sonnet-5.5` (lo que pide Eddy) | 2.00 / 10.00 | Sí | **78.8%** | US$0.16 |
| `deepseek/deepseek-v4-pro-0813` | 0.55 / 2.00 | Sí (solo texto) | 77.4% | US$0.098 |
| **`z-ai/glm-5.3`** | **0.07 / 1.40** | Sí | **77.0%** | **US$0.045** |
| `minimax/minimax-m3` | 0.30 / 1.20 | Sí | 75.0% | US$0.028 |
| `moonshotai/kimi-k3.1-pro` | 0.253 / 8.10 | Sí | 75.6% | US$0.19 |
| `anthropic/claude-haiku-5.5` (el que usamos hoy) | 0.10 / 0.50 | Sí | 72.8% | US$0.012 |

- Qwen4 Max (1.425/4.275), GLM-5.4 (1.40/4.40) y MiniMax M4 (0.80/3.10) son más nuevos pero **aún no tienen τ²-Bench** publicado: por confirmar.
- OpenRouter no sube el precio del modelo; cobra **5.5%** al comprar saldo (`https://openrouter.ai/pricing`).

**Recomendación: `z-ai/glm-5.3` como modelo de referencia de costo.** Saca **98%** de la calificación de Sonnet 5.5 en uso de herramientas, con entrada **28 veces más barata**. Nuestras llamadas son de mucha entrada (datos del negocio) y poca salida, y ahí es donde GLM 5.3 gana.

### Cuánto cuesta cada acción con cada modelo (MXN)
Supuestos: turno de voz = 3,000 tokens de entrada + 600 de salida (con razonamiento); análisis = 2 vueltas de 6,000 + 800; mensaje del Recepcionista = 8,000 + 300.

| Modelo | Minuto de plática (4 turnos) | Análisis con IA | Mensaje de WhatsApp |
|---|---|---|---|
| **GLM 5.3** | **$0.08** | **$0.06** | **$0.02** |
| Haiku 5.5 | $0.05 | $0.04 | $0.02 |
| DeepSeek V4 Pro | $0.23 | $0.20 | $0.10 |
| Sonnet 5.5 | $0.96 | $0.80 | $0.38 |

> La IA casi no pesa. **Lo caro es la voz de ElevenLabs** (siguiente sección).

---

## 2. ElevenLabs en producción

Fuentes: `https://elevenlabs.io/pricing/agents`, `https://elevenlabs.io/pricing/api`, `https://elevenlabs.io/docs/agents-platform/customization/llm`, `https://elevenlabs.io/docs/eleven-agents/customization/llm/custom-llm`.

### Agents (voz conversacional)
| Plan | USD/mes | Minutos incluidos | Minuto extra | Llamadas al mismo tiempo |
|---|---|---|---|---|
| Creator | 22 (11 el 1er mes) | 275 | US$0.08 | 10 |
| Pro | 99 | 1,238 | US$0.08 | 20 |
| Scale | 299 | 3,738 | US$0.08 | 30 |
| Business | 990 | 12,375 | US$0.08 | 40 |

- **Todo minuto vale US$0.08 = $1.59 MXN**, dentro o fuera del plan. El plan es saldo prepagado.
- **"Burst"** (pasar el límite de llamadas simultáneas) cuesta **US$0.16/min** y viene **encendido**: hay que apagarlo.
- **El LLM se cobra aparte**, al precio del proveedor sin recargo (Gemini y Claude vía Vertex: +10%).
- **Custom LLM** (nuestra pasarela a OpenRouter): ElevenLabs lo permite, pero **no publica** si deja de cobrar el LLM. Lo lógico es que no cobre tokens que no procesa: **por confirmar** en la factura de prueba.

### TTS suelto (frases grabadas y respuestas cortas)
| Modelo | USD por 1,000 caracteres |
|---|---|
| Flash / Turbo / v3 Conversational / v4 Turbo | 0.04 |
| Multilingual v2 / v3 / v4 | 0.08 |

Una respuesta hablada de 150 caracteres con Flash = **$0.12 MXN**. Las frases del plan Gratis se graban una vez y después cuestan $0.

### Cómo pagaríamos y cómo lo trasladamos (5 líneas)
1. Pagamos un plan de ElevenLabs (Creator US$22) que es saldo: 275 min de plática o 550,000 caracteres de voz.
2. Lo que pase del saldo se cobra a US$0.08 por minuto, a fin de mes, a nuestra tarjeta.
3. El cerebro (LLM) lo pagamos a OpenRouter con nuestra pasarela: centavos por minuto.
4. Al cliente no le vendemos minutos: le damos **créditos** y cada minuto de plática con IA le descuenta **7 créditos**.
5. Para lo de todos los días usamos la ruta barata (Whisper + IA + voz corta) a **1 crédito** por acción.

---

## 3. Créditos

**1 crédito = hasta $0.25 MXN de costo para nosotros** (≈ 1 centavo de dólar). Se calcula siempre con el peor costo, así que nunca perdemos en una acción.

### Costo de cada acción
| Acción | Costo real (MXN, GLM 5.3) | Créditos | Tope que cubre |
|---|---|---|---|
| Análisis con IA, contestado con voz corta (Whisper $0.002 + IA $0.06 + voz $0.12) | **$0.18** | **1** | $0.25 |
| Minuto de plática con IA (ElevenLabs Agents $1.59 + IA $0.08) | **$1.68** | **7** | $1.75 |
| Lectura de foto o PDF (Qwen 3.7 Flash, respaldo Haiku) | $0.003–$0.01 | **1** (gratis en el alta, hasta 10) | $0.25 |
| Mensaje del Recepcionista en WhatsApp o Instagram (envío directo por Meta) | **$0.02** | **0.2** (5 mensajes = 1 crédito) | $0.05 |
| Recordatorios, lista de espera, "te extrañamos", reseñas | $0 (reglas, sin IA) | **0** | — |

- Si el Recepcionista **manda por Composio**, cada envío suma US$0.005 = **$0.10** (`https://composio.dev/pricing`): el mensaje pasaría a **0.5 crédito**. Mejor mandar directo por la API de Meta.
- Meta cobra los mensajes a la **cuenta del negocio** (cada negocio conecta su número), no a nosotros. Desde el 1 oct 2026: **1,000 mensajes de servicio gratis al mes por número**, después se cobran (`https://developers.facebook.com/docs/whatsapp/pricing`).

### Créditos por plan
| Plan | Precio con IVA | Créditos al mes | Alcanza para (solo eso) |
|---|---|---|---|
| Gratis | $0 | **0** (10 lecturas de foto en el alta) | — |
| Pro | $299 | **300** | 300 análisis **o** 43 min de plática |
| Recepcionista | +$399 | **+800** | 4,000 mensajes |
| Pro + Recepcionista | $698 | **1,100** | — |

- Al acabarse, se pausa solo lo de IA; lo gratis sigue. Los créditos del mes **no se acumulan**; los de paquete sí duran (propuesta: 90 días).

### Paquetes extra (se suman a la siguiente factura, sin cobro aparte)
| Paquete | Precio con IVA | Por crédito |
|---|---|---|
| 100 créditos | **$49** | $0.49 |
| 300 créditos | **$139** | $0.46 |
| 1,000 créditos | **$449** | $0.45 |

---

## 4. Margen neto por plan

Reglas de la cuenta:
- **IVA** = 16% incluido en el precio.
- **Stripe** = (3.6% + $3) + IVA, más 0.7% de Billing + IVA (`https://stripe.com/mx/pricing`; que se sume IVA a la comisión es supuesto de `09`).
- **APIs** = créditos usados × **$0.25** (peor costo por crédito; el real es 30–60% menor).
- **Infraestructura** = **$12 por cliente de pago**, prorrateada con 200 clientes de pago (cuenta abajo).
- **%** = margen sobre el precio **sin IVA** (lo que de verdad nos entra).

Uso: **bajo = 10%** de los créditos, **típico = 40%**, **peor caso = 100%**.

### Pro — $299
| | Bajo | Típico | **Peor caso** |
|---|---|---|---|
| Precio con IVA | $299.00 | $299.00 | $299.00 |
| − IVA | −$41.24 | −$41.24 | −$41.24 |
| − Stripe | −$18.39 | −$18.39 | −$18.39 |
| − APIs (créditos) | −$7.50 | −$30.00 | −$75.00 |
| − Infraestructura | −$12.00 | −$12.00 | −$12.00 |
| **Margen neto** | **$219.86 · 85%** | **$197.36 · 77%** | **$152.36 · 59%** |

### Recepcionista — el +$399 (solo lo que suma)
| | Bajo | Típico | **Peor caso** |
|---|---|---|---|
| Precio con IVA | $399.00 | $399.00 | $399.00 |
| − IVA | −$55.03 | −$55.03 | −$55.03 |
| − Stripe (lo que sube) | −$19.90 | −$19.90 | −$19.90 |
| − APIs (créditos) | −$20.00 | −$80.00 | −$200.00 |
| − Infraestructura (ya cuenta en Pro) | $0 | $0 | $0 |
| **Margen neto** | **$304.06 · 88%** | **$244.06 · 71%** | **$124.06 · 36%** |

### Pro + Recepcionista — $698
| | Bajo | Típico | **Peor caso** |
|---|---|---|---|
| Precio con IVA | $698.00 | $698.00 | $698.00 |
| − IVA | −$96.28 | −$96.28 | −$96.28 |
| − Stripe | −$38.30 | −$38.30 | −$38.30 |
| − APIs (créditos) | −$27.50 | −$110.00 | −$275.00 |
| − Infraestructura | −$12.00 | −$12.00 | −$12.00 |
| **Margen neto** | **$523.93 · 87%** | **$441.43 · 73%** | **$276.43 · 46%** |

> **El peor caso siempre deja margen positivo.** El tope que lo garantiza es el propio límite de créditos: al llegar a 300 (Pro) o 1,100 (Pro + Recepcionista) se pausa la IA.
> Para que Pro bajara a $0 el cliente tendría que gastar ~910 créditos: más del triple de lo que trae.

### Infraestructura prorrateada (200 clientes de pago)
| Concepto | MXN/mes | Fuente |
|---|---|---|
| Cloudflare Workers Paid × 2 cuentas (US$5 c/u) | $199 | `09` |
| Neon (2 proyectos, Launch: US$0.106 por CU-hora, US$0.35 GB-mes, sin mínimo) | ~$600 | `https://neon.com/pricing` |
| Composio (colchón; su página hoy muestra Free 10,000 llamadas y Standard US$18 "próximamente") | ~$578 | `https://composio.dev/pricing` |
| ElevenLabs Creator (mínimo fijo) | $438 | `https://elevenlabs.io/pricing/agents` |
| Whisper de 800 usuarios Gratis arriba de lo que regala Cloudflare (US$0.0005/min, 10,000 neurons/día gratis) | ~$530 | `https://developers.cloudflare.com/workers-ai/platform/pricing/` |
| **Total** | **~$2,345 → $12 por cliente de pago** | |

Con solo **20 clientes de pago** (Neon y Composio aún gratis) son ~$32 por cliente: el peor caso de Pro sigue en **$132 (51%)**.

---

## 5. Margen de los paquetes extra (peor caso: se gastan todos)

Van en la siguiente factura: no pagan los $3 fijos de Stripe, solo 3.6% + 0.7% + IVA.

| Paquete | Precio con IVA | − IVA | − Stripe | − APIs (× $0.25) | **Margen neto** |
|---|---|---|---|---|---|
| 100 créditos | $49 | −$6.76 | −$2.44 | −$25.00 | **$14.80 · 35%** |
| 300 créditos | $139 | −$19.17 | −$6.93 | −$75.00 | **$37.90 · 32%** |
| 1,000 créditos | $449 | −$61.93 | −$22.40 | −$250.00 | **$114.67 · 30%** |

Con el costo real (GLM 5.3) el margen de los paquetes sube a **50–70%** (análisis ~$0.18 por crédito; mensajes ~$0.10).

---

## Diferencias con `09-modelo-de-negocio.md`
- `09` puso la voz corta en "~$0.08". **ElevenLabs Agents cobra US$0.08 = $1.59 MXN por minuto.** Con 1 crédito = $0.10 no alcanza para hablar con IA.
- Por eso aquí: crédito de **$0.25**, la ruta barata (Whisper + IA + voz corta) para lo diario, y **7 créditos** por minuto de plática.

---

## Recomendación
1. Modelo de referencia: **GLM 5.3** por OpenRouter (77% en τ²-Bench contra 78.8% de Sonnet 5.5, entrada 28× más barata). Haiku 5.5 queda de respaldo.
2. **1 crédito = $0.25 de costo máximo.** Pro **300**, Recepcionista **+800**.
3. Lo diario va por la ruta barata (1 crédito). Plática en vivo con ElevenLabs Agents = **7 créditos/min** y **Burst apagado**.
4. Recepcionista manda por **Meta directo**, no por Composio.
5. Paquetes: **100 = $49, 300 = $139, 1,000 = $449**.
6. Peor caso: **Pro 59%**, **Pro + Recepcionista 46%**. Siempre positivo.

## Supuestos por confirmar
- Si ElevenLabs deja de cobrar el LLM con Custom LLM (no lo publica). Revisarlo en la primera factura de prueba.
- Latencia de GLM 5.3 en voz: en el benchmark tarda ~1.6 min por tarea contra 71 s de Sonnet. Probar antes de cambiarlo por Haiku.
- τ²-Bench de Qwen4 Max, GLM-5.4 y MiniMax M4 (aún no publicado).
- Tarifa oficial de WhatsApp en México: Meta la publica solo en su tabla de tarifas (CSV/PDF), que no pude leer. Fuente no oficial (useinvent.com): utilidad MX$0.1565 y marketing MX$0.7298 por mensaje.
- Si Stripe MX suma IVA a su comisión (su página no lo dice).
- Precio real de Composio (su página cambió contra `09`) y si su WhatsApp avisa cuando llega un mensaje.
- Consumo real de Neon con 200 negocios (los $600 vienen de `09`).
- Tamaño real de los turnos (tokens) y uso típico (40%): medir con la bitácora `ia_ejecucion` de T-012.
