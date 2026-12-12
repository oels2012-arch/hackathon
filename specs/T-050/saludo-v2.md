# Saludo v2 del asistente (Pendiente 10, Eddy 12 dic)

**Para la config del agente ElevenLabs** `agent_2801m9kr7mgheqrvwst1360z4yk8` → campo `first_message`.
NO lo cambió el subagente: lo cambia quien maneja el agente (con respaldo previo en `~/.deskathon-respaldos/elevenlabs/`).

Texto nuevo (presentación, no pregunta directa):

> Hola, soy tu asistente. Pregúntame por tu agenda, tus ventas o tu equipo, o pídeme que cambie algo.

Reemplaza a: "Hola, {{dueno}}, ¿cómo estás hoy?"

## Mientras no se cambie en ElevenLabs
- El panel ya manda este texto como override de `first_message` la PRIMERA vez que el dueño abre la voz con el orbe
  (`apps/panel/src/asistente/useAsistente.ts`, `SALUDO_VOZ`). Las siguientes veces va vacío (escucha de una vez).
- Al abrir el panel (/pro y /gratis), ya asentado y ~1.5 s después, la misma frase se arma escrita en la línea del orbe
  (sin voz: el navegador no deja sonar audio antes del primer toque).
- /gratis: la frase fija `presentacion` está en `specs/T-031/guion-voz.md`, SIN grabar: mientras no tenga audio sale solo en texto.
