# Tareas — T-021 · Pantalla del alta platicada
Dependencias: back `/alta*` y Lector (Diego, hechos) · T-013 (cookie) · aprobación de Eddy (y P1 con Diego).

- [ ] 1. `alta/api.ts` + `alta/archivo.ts` (base64, tipo, 10 MB) con manejo de 409 y 401.
- [ ] 2. `alta/useAlta.ts`: avance + siguiente; responder, subir, decidir, avanzar, publicar.
- [ ] 3. Tests (lógica crítica): publicar solo con sí explícito; 409 relee y no duplica; 401 regresa al inicio; archivo > 10 MB no se manda.
- [ ] 4. `PantallaAlta.tsx` móvil primero: orbe, pregunta, opciones, subir, seguir/publicar; texto ⇄ voz.
- [ ] 5. `LoQueLei.tsx` motion graphics + "Todo bien"/"Corregir" + reduced-motion.
- [ ] 6. `Revision.tsx` + `Publicado.tsx` (liga y paso al panel).
- [ ] 7. `useAsistente` con `modo` + `herramientasAlta.ts` (client tools); el panel sigue igual (sus tests en verde).
- [ ] 8. ElevenLabs (en rama del agente): prompt por `{{modo}}` + client tools del modo alta; si P1 aprobada, `avanzar` y `publicar`.
- [ ] 9. Respaldo sin red: guion por texto con `/alta/siguiente`.
- [ ] 10. Verificación: `bash init.sh`, typecheck + tests del panel, Playwright 390 y 1440 (inicio, lector, pregunta, revisión, publicado), Tab y reduced-motion.
- [ ] 11. Registrar en `progress/` con evidencia y lo que no se pudo verificar (voz real en iPhone).
