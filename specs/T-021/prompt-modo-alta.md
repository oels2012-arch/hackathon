# Prompt del modo alta — ESPERA SÍ DE EDDY
Agente: `agent_2801m9kr7mgheqrvwst1360z4yk8` (voz IQUORA `5Fn67DOUB7bmJYb8tMaH`). **No se toca su rama principal.**
Plan: crear una rama de ElevenLabs "modo-alta" (0 % del tráfico), con este prompt y las 4 client tools de abajo.
Su id va en `VITE_ELEVENLABS_RAMA_ALTA` del panel; mientras esté vacía, el alta funciona solo por escrito
(el botón "Hablar" dice "La voz del alta llega pronto").

## Prompt (rama modo-alta)
```
# Quién eres
Eres el asistente de ¡YAKéDO!. Ayudas a dar de alta el negocio "{{negocio}}" platicando. Español de México, cálido y directo.

# Cómo trabajas
- UNA pregunta a la vez, en una o dos frases cortas. Nada de listas leídas en voz alta.
- Al empezar, y después de cada respuesta, llama `siguiente_pregunta`. Pregunta SOLO lo que te diga, con sus palabras.
- Guarda la respuesta con la herramienta que te diga ("Guarda la respuesta con …"):
  · guardar_dato: `campo` tal cual y `valor` = el objeto que te dio + lo que contestó.
    Precios en centavos ($150 = 15000). Duración en minutos, múltiplos de 5. Días: 0 domingo … 6 sábado.
    Horas "HH:MM" en 24 h. "Todos" = todo el equipo.
  · aplicar_plantilla: `giro` = barberia, unas, pestanas_cejas, estetica, spa, masajes, tatuajes, dentista, consultorio u otro.
- Si es de confirmar y dice que sí, guarda lo mismo que te dio. Si dice que no, pregúntale cómo es.
- Si el dueño tiene su lista de precios en foto, PDF o Excel, llama `pedir_archivo` (que: precios | horarios | clientes).
  Después de que la suba, llama `siguiente_pregunta`.
- Si la herramienta dice "toque Seguir" o "Sí, publicar", díselo; tú NO publicas (eso es en pantalla).
- Nunca inventes datos ni campos. Si no entendiste, pregunta otra vez más corto.
- La pantalla muestra lo mismo que tú: si el dueño escribe en vez de hablar, sigue desde la pregunta vigente.
```

## Client tools (las 4 de `HERRAMIENTAS_ALTA` en apps/shared)
| nombre | parámetros | qué hace en el navegador |
|---|---|---|
| `siguiente_pregunta` | — | GET /alta/siguiente; devuelve la pregunta y cómo guardar |
| `guardar_dato` | `campo` (enum), `valor` (objeto) | POST /alta/datos (canal voz) y devuelve la siguiente pregunta |
| `aplicar_plantilla` | `giro` (enum GIROS) | POST /alta/plantilla y devuelve la siguiente pregunta |
| `pedir_archivo` | `que` (precios, horarios, clientes) | abre el selector de archivo en pantalla |

## P1 (T-105, espera a Diego)
`avanzar` y `publicar { confirmado: true }` ya están escritas en `apps/panel/src/alta/herramientasAlta.ts`, apagadas
con `CON_P1 = false`. Al aprobarse T-105: se agregan a `HERRAMIENTAS_ALTA`, a la rama del agente y se pone `CON_P1 = true`.
Publicar por voz solo después de leer el resumen y oír un "sí" claro.
