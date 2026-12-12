> **Borrador — no es asesoría legal; requiere revisión de un abogado antes de publicarse.**

# Documentos legales de ¡YAKéDO!

## Índice

| Documento | Para quién | Qué cubre |
|---|---|---|
| [`terminos-y-condiciones.md`](terminos-y-condiciones.md) | Dueños y clientes que reservan | Planes, cobro con Stripe, prueba de 14 días, créditos, límites de responsabilidad, obligaciones del negocio, demo, propiedad intelectual, ley aplicable. |
| [`aviso-de-privacidad.md`](aviso-de-privacidad.md) | Dueños (Yakédo responsable) y clientes de cada negocio (Yakédo encargado) | Datos, finalidades, proveedores fuera de México, ARCO, voz y grabaciones, cookies, plazos. |
| [`uso-aceptable-ia.md`](uso-aceptable-ia.md) | Dueños | Reglas del asistente, la voz y el chatbot; usos prohibidos; transparencia con clientes. |

## Qué falta para publicarlos

1. **Revisión de un abogado** mexicano (datos personales + consumidor + comercio electrónico).
2. **Datos de la empresa:** razón social, RFC, domicilio, correo de contacto, correo de privacidad, ciudad de los tribunales.
3. **Decisiones de negocio** marcadas `[POR DEFINIR]`: días de aviso antes de fin de prueba, una prueba por qué (RFC, tarjeta o correo), reembolso por caída (horas), días de gracia por cobro fallido, caducidad de créditos de paquete, tope de responsabilidad en plan Gratis, plazos de conservación, cómo pedir factura.
4. **Verificaciones técnicas** marcadas `[POR CONFIRMAR]`: retención de ElevenLabs, países de los modelos de OpenRouter, uso de datos para entrenamiento, regiones de Stripe/ElevenLabs/Composio, si hay analítica con cookies.
5. **Plantilla de aviso de privacidad para cada negocio** (frente a sus clientes) — no está escrita.
6. **Contrato de encargo** (cláusulas de encargado de datos) entre Yakédo y cada negocio, que el abogado decida si va dentro de los Términos o aparte.
7. **Registro de la marca ¡YAKéDO!** ante el IMPI (clases sugeridas: 9 y 42 — por confirmar).

## Dónde mostrarlos

| Lugar | Qué mostrar | Cómo |
|---|---|---|
| **Alta** (crear cuenta) | Términos + Aviso (Parte A) + Uso aceptable | Casilla **sin marcar** "Acepto…" con ligas; casilla aparte, opcional, para finalidades secundarias (promociones). Guardar fecha, hora, versión y cuenta. |
| **Paywall** (antes de pagar o iniciar la prueba) | Resumen corto: precio con IVA, renovación mensual automática, "si no cancelas antes del día 14 se cobra $X", cómo cancelar, créditos no acumulables | Texto visible junto al botón de pago + liga a Términos §6 y §7. |
| **Página de reservas** | Aviso de privacidad **del negocio** + liga a Parte B del nuestro + "Reservas con [negocio], no con Yakédo" | Liga en el formulario antes de confirmar. |
| **Chatbot** (WhatsApp/Instagram) | "Te atiende un asistente automatizado de [negocio]. Escribe *persona* para hablar con alguien." + liga al aviso | Primer mensaje de cada plática. |
| **Pie de la web** | Términos · Privacidad · Uso aceptable · Contacto | En todas las páginas. |
| **Panel → Mi plan** | Botón **Cancelar** visible + liga a Términos §6 | Siempre a la mano. |
| **Demo del concurso** | Banda: "Demo con datos ficticios. No escribas datos reales. Pagos en modo prueba (tarjeta 4242)." | Visible al entrar. |

## Leyes en que se basan (fuentes oficiales)

> Los números de artículo marcados "por confirmar" no los pude verificar contra el texto vigente. El abogado debe validarlos.

| Ley / norma | Para qué la usamos | Artículos clave | Fuente oficial |
|---|---|---|---|
| **Ley Federal de Protección de Datos Personales en Posesión de los Particulares (LFPDPPP)** — nueva ley publicada en el DOF el 20 de marzo de 2025, que abrogó la de 2010 | Aviso de privacidad, finalidades, encargados, transferencias, ARCO, datos sensibles, plazos | Aviso de privacidad, encargado, transferencias, ARCO y plazos de 20/15 días hábiles: **por confirmar numeración en la ley de 2025** | Cámara de Diputados, Leyes Federales Vigentes: https://www.diputados.gob.mx/LeyesBiblio/ref/lfpdppp.htm · DOF: https://www.dof.gob.mx |
| **Reglamento de la LFPDPPP** (DOF 21 dic 2011) | Detalle del aviso integral, encargado y subcontratación, conservación y bloqueo | Encargado (arts. 49–55), cómputo de medios remotos y cookies (art. 14), por confirmar su vigencia frente a la ley de 2025 | https://www.diputados.gob.mx/LeyesBiblio/regley/Reg_LFPDPPP.pdf |
| **Ley Federal de Protección al Consumidor (LFPC)** | Precio total con impuestos, comercio electrónico, contratos de adhesión, cláusulas nulas, cancelación | Art. 7 bis (precio total), art. 76 bis (comercio electrónico), arts. 85–87 (contratos de adhesión), art. 90 (cláusulas que no valen, p. ej. liberar de toda responsabilidad), art. 56 (revocación de 5 días hábiles — **por confirmar** si aplica a este servicio) | https://www.diputados.gob.mx/LeyesBiblio/ref/lfpc.htm |
| **Código de Comercio** — Título Segundo "Del comercio electrónico" | Validez de aceptar por casilla/botón, mensajes de datos, firma electrónica | Art. 80 (contratos por medios electrónicos), arts. 89–114 (comercio electrónico y firma electrónica), art. 49 (conservación de mensajes de datos conforme a NOM) — por confirmar redacción vigente | https://www.diputados.gob.mx/LeyesBiblio/ref/ccom.htm |
| **NOM-151-SCFI-2016** | Conservar la aceptación de términos con valor probatorio (constancia de conservación) | Toda la norma; aplica si queremos prueba fuerte de la aceptación — **recomendable, por confirmar si es obligatoria** en nuestro caso | DOF 30 mar 2017: https://www.dof.gob.mx/nota_detalle.php?codigo=5478024&fecha=30/03/2017 (por confirmar liga) |
| **Código Fiscal de la Federación** | Plazo de 5 años para conservar facturación | Art. 30 (contabilidad) — por confirmar | https://www.diputados.gob.mx/LeyesBiblio/ref/cff.htm |
| **Ley Federal de Protección a la Propiedad Industrial** y **Ley Federal del Derecho de Autor** | Marca ¡YAKéDO! y software | Registro de marca (IMPI); software como obra protegida | https://www.diputados.gob.mx/LeyesBiblio/ref/lfppi.htm · https://www.diputados.gob.mx/LeyesBiblio/ref/lfda.htm |

Políticas de terceros que el negocio debe respetar: WhatsApp Business Messaging Policy y Commerce Policy (https://business.whatsapp.com/policy), Condiciones de Instagram, Términos de Stripe (https://stripe.com/mx/legal).

## Notas para el abogado (riesgos detectados)

1. **Transferencias fuera de México y a proveedores de IA:** la base está en EE. UU. (Neon) y OpenRouter puede enrutar a modelos alojados en otros países (posiblemente China). Hay que fijar qué modelos se permiten y si se necesita consentimiento.
2. **ElevenLabs puede guardar audio y transcripción** de las pláticas por defecto. Debe configurarse retención cero o declararse en el aviso.
3. **Datos de salud:** el producto apunta a dentistas y consultorios. Son datos sensibles (consentimiento expreso y por escrito). Hoy queda fuera hasta que haya revisión.
4. **El negocio puede ser "consumidor" ante Profeco** (micro y pequeños negocios): el tope de responsabilidad y la falta de reembolsos podrían no valer (art. 90 LFPC). Valorar registro del contrato de adhesión ante Profeco.
5. **Prueba con tarjeta y renovación automática:** el aviso antes del cobro y la cancelación sencilla son lo que más reclama Profeco.
