# Requerimientos — T-060 Operación interna (api-interna)

Qué es, en simple: la parte de la empresa. Cuando en el lado de clientes pasa algo (un negocio se registra, alguien
reserva o cancela, se llena un hueco), api-clientes manda un aviso firmado y api-interna lo guarda y saca cuentas
(negocios, citas por día, huecos llenados, dinero recuperado) para el panel interno. Esta spec es SOLO el back.
Dueño: Diego (sesión interno). Riesgo: ALTO (aislamiento entre las dos bases). Depende de T-010 y del contrato `apps/shared`.
Estado: **aprobada por Diego (11 dic, "arma los planes y construye").** Modo local primero (`specs/backend.md`): PGlite y puerto `AvisoInterno` simulado; Neon y `fetch` firmado entre Workers quedan para el final.
Regla de oro: api-clientes manda; api-interna recibe. Nunca al revés, y nunca se comparte base.

## Los avisos (eventos)
- R1. El sistema debe aceptar cuatro tipos de aviso: `negocio_registrado`, `cita_creada`, `cita_cancelada` y `hueco_llenado`. Cualquier otro tipo se rechaza con error claro.
- R2. Cada aviso debe traer: id de evento (uuid), tipo, fecha del evento, id del negocio y sus datos mínimos (ver R14). La forma vive en `apps/shared` (zod) y la usan los dos lados.
- R3. Cuando api-clientes crea un negocio, una cita, una cancelación o llena un hueco, debe mandar el aviso por el puerto `AvisoInterno` **en segundo plano**: reservar y cancelar nunca esperan a api-interna. Si el aviso falla, se registra con rastreo y no se rompe nada.
- R4. Si api-interna no responde, api-clientes debe reintentar con espera creciente (máx. 3 intentos) y dejar el aviso en una cola de pendientes en su propia base de clientes. La cola solo tiene el aviso, nunca datos de interno.

## Firma y rechazos
- R5. Cada aviso debe ir firmado con HMAC-SHA256 (secreto compartido `AVISO_SECRETO`) sobre `marca_de_tiempo + "." + cuerpo`. Encabezados: `x-firma`, `x-marca`, `x-evento-id`.
- R6. Si la firma no coincide, entonces api-interna debe responder 401 y no guardar nada. La comparación debe ser de tiempo constante. **Prueba obligatoria.**
- R7. Si la marca de tiempo tiene más de 5 minutos de diferencia con el reloj de api-interna (viejo o del futuro), entonces debe rechazar con 401. **Prueba obligatoria.**
- R8. Si el id de evento ya se guardó, entonces debe responder 200 "ya recibido" sin duplicar nada (idempotente). **Prueba obligatoria.**
- R9. Si el cuerpo no cumple el contrato, entonces debe responder 422 con error en el formato único (código, mensaje en español, rastreo).
- R10. Si el id de evento del encabezado no es el del cuerpo, entonces se rechaza (evita reusar una firma buena con otro contenido).

## Qué guarda api-interna
- R11. Cuando llegue `negocio_registrado`, el sistema debe crear o actualizar el negocio en su tabla `negocio_registrado` (id, slug, nombre, giro, fecha de alta, plan) y guardar el evento.
- R12. Cuando llegue cualquier otro aviso, el sistema debe guardar el evento (tabla `evento`) y, si el negocio no estaba registrado, crearlo como "pendiente de datos" en vez de perder el aviso.
- R13. El sistema debe guardar el dinero de `cita_creada` y `hueco_llenado` en centavos, con moneda. Dinero recuperado = suma de `hueco_llenado` (el precio de la cita que volvió a llenarse).
- R14. **Sin datos personales de clientes finales en interno.** Los avisos solo llevan ids (negocio, cita, hueco, servicio), conteos, hora, monto y moneda. Prohibido nombre, teléfono, correo o notas del cliente final. El contrato zod lo hace cumplir (`.strict()`: campo desconocido = rechazo). **Prueba obligatoria.**
- R15. El nombre del negocio y su giro sí pueden guardarse (son de la empresa cliente, no de personas).

## Métricas para el panel interno
- R16. Mientras el equipo interno tenga sesión, el sistema debe entregar: total de negocios (y nuevos por día), citas creadas y canceladas por día, huecos llenados y dinero recuperado (total y por día), y por negocio los mismos conteos.
- R17. Las métricas deben aceptar un rango de fechas (`desde`, `hasta`) y salir ya agregadas desde SQL, sin traer eventos uno por uno.
- R18. La forma de cada métrica vive en `apps/shared/src/vistas-internas.ts` para que Eddy pinte `apps/interno` sin adivinar.
- R19. Si el rango pedido es mayor a 366 días o `desde` > `hasta`, entonces se rechaza con error claro.

## Sesión del equipo interno
- R20. Cuando alguien pida las rutas de métricas sin sesión válida, el sistema debe responder "no autorizado" (401).
- R21. La sesión interna debe ser una cookie firmada (HMAC, `SESSION_SECRET_INTERNO`, distinto al de clientes) con `rol: 'interno'`. Nunca se acepta una sesión de dueño de negocio.
- R22. Donde el modo demo esté encendido (`DEMO=1`), el sistema debe permitir entrar como equipo interno sin contraseña (`POST /sesion/demo`). Apagado en cualquier otro caso. (Login real: después del hackathon.)

## Aislamiento
- R23. api-clientes nunca debe tener la conexión ni los secretos de la base interna; solo `AVISO_SECRETO` y la dirección de api-interna. **Prueba obligatoria:** el código de api-clientes no importa nada de `apps/api-interna` ni de `db/interno`.
- R24. api-interna nunca debe escribir en la base de clientes ni tener su conexión. En modo local, cada una usa su propia instancia de PGlite. **Prueba obligatoria:** dos instancias, tablas distintas; escribir en una no cambia la otra.
- R25. Si clientes necesita un dato interno (por ejemplo su plan), debe pedirlo a api-interna con token firmado, nunca leyendo la base. (Fuera del MVP; solo queda anotado.)

## Rastreo y errores
- R26. Cada petición debe llevar el identificador de rastreo (el mismo `x-rastreo` que mandó api-clientes) en logs y respuesta, y los errores usan el formato único de T-010.

## Ejemplo para la demo
- R27. El sistema debe cargar en interno una semilla con "El Güero Barbería" registrado y algunos días de eventos de ejemplo, para que el panel interno no se vea vacío. La carga no debe duplicar.

## Criterio de término
- [ ] Tests pasan: firma mala (R6), marca vieja (R7), evento repetido (R8), cuerpo con dato personal rechazado (R14), aislamiento de bases (R23–R24), métricas con rango (R16–R19), sesión interna (R20–R22).
- [ ] api-clientes manda los 4 avisos por el puerto simulado y reservar sigue funcionando con api-interna caída (R3).
- [ ] Métricas coinciden con los eventos de la demo (lo verifica T-090).
- [ ] `bash init.sh` en verde. Registro en `progress/history.md`.
