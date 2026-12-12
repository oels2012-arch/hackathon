# Requerimientos — T-032 Paywall con Stripe (modo prueba)
Formato EARS. Planes con IVA INCLUIDO (absorbe IVA y comisión de Stripe): Gratis $0 · Pro $299 MXN/mes (180 créditos de IA) · Recepcionista +$399 MXN/mes (se suma a Pro; 1,000 mensajes). Cobrar en línea para el negocio (Stripe Connect) solo se MUESTRA como beneficio: no se construye aquí.

- R1. Cuando el panel pide algo de paga, el sistema debe abrir el paywall con `abrirPaywall(motivo)` y mostrar el motivo en una frase.
- R2. Cuando el paywall se abre, el sistema debe entrar como motion graphics: cambia el fondo, entran los planes uno por uno y el recomendado (Pro) lleva estrella.
- R3. Mientras el paywall está abierto, el sistema debe usar letra ≥ 16 px, íconos gráficos en vez de párrafos, foco visible con Tab, Esc para cerrar y regresar el foco a donde estaba.
- R4. Mientras el usuario pide menos movimiento (`prefers-reduced-motion`), el sistema debe mostrar todo sin animar.
- R5. Cuando el dueño elige un plan, el sistema debe cobrar DENTRO de nuestra pantalla con Stripe Embedded Checkout.
- R6. Cuando el navegador pide pagar, el servidor debe decidir precio, moneda y plan; el navegador solo manda qué compra (`pro` o `pro_recepcionista`).
- R7. Si la llave de Stripe no es de prueba (`sk_test_`), entonces el servidor debe negarse a cobrar.
- R8. Cuando llega un aviso de Stripe (webhook), el servidor debe verificar la firma; si la firma es mala, vieja o falta, debe contestar 400 y no tocar nada.
- R9. Si el mismo aviso llega dos veces, entonces el servidor debe activar el plan una sola vez.
- R10. Cuando el pago está confirmado (`payment_status = paid`, monto y moneda que esperaba el servidor, modo prueba), el servidor debe activar el plan; en cualquier otro caso no.
- R11. Cuando Stripe avisa que la suscripción se canceló, el servidor debe regresar el negocio a Gratis.
- R12. Cuando el dueño pregunta "¿qué plan tengo?" (`GET /plan`), el servidor debe contestar con el plan de SU negocio (sesión).
- R13. Cuando el pago se completa en pantalla, el sistema debe confirmar con el servidor y luego mostrar la animación "ya eres Pro".
- R14. Mientras no exista la tabla del plan (T-033, infraestructura), el servidor debe guardar el plan en un almacén en memoria detrás de una interfaz.

- R15. Mientras el negocio es Pro, el sistema debe llevar créditos de IA con TOPE (180 + paquetes extra); al llegar al tope debe pausar lo de IA y dejar seguir lo gratis.
- R16. Cuando el dueño llega al tope, el paywall debe mostrar créditos usados/restantes y ofrecer +100 créditos por $119 que se SUMAN a la siguiente factura (no cobro aparte); dos clics = una compra.
- R17. Cuando Stripe avisa un mes nuevo pagado (invoice.paid, subscription_cycle), el servidor debe reiniciar créditos y mensajes una sola vez.
- R18. Si el negocio ya paga un plan, entonces el servidor debe rechazar otra suscripción (409); cambiar de plan queda pendiente.

## Criterio de término
- [ ] Tests del webhook: firma mala rechazada, evento repetido no duplica, plan solo con pago confirmado.
- [ ] Typecheck de panel y api-clientes; `bash init.sh` verde.
- [ ] Capturas del paywall a 390 y 1440 en progress/capturas/t032-*.png.
