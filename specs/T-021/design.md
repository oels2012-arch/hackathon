# Diseño técnico — T-021 · Pantalla del alta platicada
- Backend: `api-clientes` (rutas `/alta*` de Diego, ya hechas). No se toca back, SQL ni `apps/shared` sin el sí de los dos.
- Ruta de pantalla: `/alta` dentro de `apps/panel` (misma cookie de sesión que T-013, `credentials: 'include'`).

## Archivos (carril)
- `apps/panel/src/alta/api.ts` — cliente fino de `/alta*`; valida respuestas con los esquemas de `apps/shared/src/alta.ts`;
  manda siempre `version`; traduce 409 → `releer()`.
- `apps/panel/src/alta/useAlta.ts` — estado: `avance`, `siguiente`, `subiendo`; `responder()`, `subir(file)`,
  `decidir()`, `avanzar()`, `publicar()`. Fuente única de verdad = `AvanceAlta` (voz y pantalla leen lo mismo).
- `apps/panel/src/alta/PantallaAlta.tsx` — orbe arriba, pregunta vigente, opciones, botón subir, botón seguir/publicar.
- `apps/panel/src/alta/LoQueLei.tsx` — motion graphics de lo que leyó el Lector (cifras que cuentan, nombres en cascada).
- `apps/panel/src/alta/Revision.tsx` y `Publicado.tsx` — resumen corto + liga.
- `apps/panel/src/alta/archivo.ts` — `File` → base64 (FileReader, sin librerías), chequeo de tipo y 10 MB.
- `apps/panel/src/asistente/useAsistente.ts` — se generaliza con `modo: 'panel' | 'alta'`: el modo elige
  `clientTools` y `dynamicVariables` (`modo`, `negocio`, `paso`, `vocabulario`). El panel no cambia de comportamiento.
- `apps/panel/src/asistente/herramientasAlta.ts` — las client tools del modo alta; cada una llama `api.ts`
  y devuelve al agente una frase corta (lo que debe decir), nunca JSON crudo.

## Modo alta del asistente (ElevenLabs)
- Mismo agente; el prompt ramifica por `{{modo}}`. En alta: "llama `siguiente_pregunta`, pregunta solo eso,
  guarda con la herramienta que te diga `responder_con`; nunca inventes campos".
- Herramientas (client tools): `siguiente_pregunta`, `guardar_dato`, `aplicar_plantilla`, `pedir_archivo` (abre el selector
  de archivo en pantalla) + **propuesta P1**: `avanzar` y `publicar`.
- Voz IQUORA `5Fn67DOUB7bmJYb8tMaH`. Cambios del agente: en rama de ElevenLabs, no en main del agente.

## P1 · Respuesta a Diego: `avanzar` y `publicar` por voz (necesita sí de Eddy y Diego)
1. Agregar a `HERRAMIENTAS_ALTA` `avanzar: {}` y `publicar: { confirmado: z.literal(true) }`; el back ya tiene `/alta/avanzar` y `/alta/publicar`, solo falta el campo `herramienta` en `rutas.ts`.
2. La voz llama `avanzar` cuando `/alta/siguiente` dice `accion: 'avanzar'`; `publicar` solo tras leer el resumen y oír un "sí" claro.
3. La pantalla sigue con sus botones; ambos usan `version`, así que si voz y pantalla chocan, gana uno y el otro relee (409).

## Motion graphics (R13)
- Cada propuesta entra y sale (entrada escalonada ~60 ms, salida antes de la siguiente pregunta). Ritmo medio.
- Cifras grandes (tipo titular) + etiqueta corta; servicios como fila de nombre · precio · duración ("falta" en tono alerta).
- `prefers-reduced-motion`: solo fundido. Botón "Todo bien" + "Corregir" por fila (foco visible).

## Datos
- Ninguna tabla nueva. Todo vive en `alta`/`alta_dato` vía API. Nada en localStorage salvo el modo voz/texto preferido.

## Tokens / componentes
- `tokens.css` del panel (colores, `--tono-*`, espacios, tipografía). Orbe y `OrbeParticulas` tal cual.

## Riesgos
- Lista grande del Lector (30+ servicios) por voz es lenta: confirmar en bloque se hace en pantalla.
- `guardar_dato` no tiene campo `cliente`: clientes solo por archivo o se salta (es opcional).
- Base64 de 10 MB ≈ 14 MB en JSON: en celular puede tardar; mostrar loader con avance.
- Un solo agente para panel y alta: si el prompt no separa bien por `{{modo}}`, la voz puede mezclar herramientas.
