# Diseño — T-041 · Onboarding con IA

## Datos (sin migración)
- El perfil vive en el dato `negocio` del borrador (`alta_dato`, jsonb) bajo `perfil`:
  `{ cobro[], sucursales, dolores[], deseos[], notas[], temas[] }`. `alta_guardar` ya combina con `||`; se escribe el
  perfil completo ya combinado. Queda en el borrador después de publicar (RLS por negocio). Si después se quiere en
  una tabla propia del negocio, se copia con una migración aparte.
- Contrato nuevo y aditivo: `apps/shared/src/alta-platica.ts` (guion, perfil, plática). `alta.ts` no cambia.

## API (api-clientes, cajón alta)
- `GET /alta/guion` — `guion.ts`, puro y sin IA: qué tema sigue, pregunta, botones, ejemplo según el giro, `quedan`,
  perfil y `destacar` (funciones Pro).
- `POST /alta/platica { texto, version? }` — `platica.ts`: 1 llamada a `IAOpenRouter.llamar` (tarea `alta_platica`,
  escalera del asistente, tope y bitácora sin texto de siempre) con 6 herramientas: `guardar_giro`, `agregar_personas`,
  `agregar_servicios`, `guardar_horarios`, `guardar_perfil`, `preguntar`. Cada argumento se valida (zod, renglón por
  renglón) y pasa por `validarGuardarDato` + `resolverPersonas`. Todo se escribe en UN lote con candado de versión.
  Luego `acomodar` mueve el paso hacia adelante (de uno en uno: candado 0602). Sin IA → `modo: 'sin_ia'`, no escribe.
- `POST /alta/perfil` — perfil por botones o por el respaldo escrito.
- `POST /alta/acomodar` — mueve el paso a donde va la plática (solo adelante, nunca a publicado).
- Cambio chico en `base/openrouter.ts`: `leerRespuesta` también devuelve `llamadas` (tool calls). Aditivo.

## Pantalla (panel, `/alta`)
- `flujo.ts`: con cada avance pide `guion` + `siguiente`. Contestar: confirmar/vocabulario → reglas locales;
  botón de perfil → `/alta/perfil`; lo demás → `/alta/platica`; si responde `sin_ia` → `interpretar.ts` (datos) o
  `interpretarPerfil` (perfil) + `/alta/acomodar`.
- `PantallaAlta.tsx`: orbe protagonista arriba; pregunta grande palabra por palabra; botones; reacción corta de la IA.
  Revisión con cobro/sucursales y "Para ti en Pro" (máx. 3, título + insight).
- Voz (demo Pro): `useVozPlatica.ts` — boca = agente ElevenLabs (voz IQUORA) que LEE la pregunta (micrófono silenciado,
  igual que /pro), oído = reconocimiento del navegador (es-MX). Tope de la demo (`useGastoDemo`). Sin voz → escrito.

## Riesgos
- GLM tarda 2–6 s sin streaming: el orbe muestra "pensando". Límite 20 s y cae a `sin_ia`.
- La IA puede extraer de menos: el guion vuelve a preguntar lo que falte (red de seguridad).
- Oído del navegador no existe en Firefox: ahí solo escrito.
