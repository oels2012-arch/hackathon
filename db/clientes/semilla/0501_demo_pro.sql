-- 0501_demo_pro · La demo se presenta como Pro (decisión de Eddy, 11 dic): el negocio de ejemplo
-- "El Güero Barbería" (10000000-0000-4000-8000-000000000001) queda en plan 'pro', estado 'activa', SIN Stripe.
--
-- Por qué: en Gratis todo el jurado compartía 3 min de voz al día (voz_reservar, 0803/0804: tope por negocio de 180 s).
-- En Pro no hay tope por negocio; solo queda el global del día (12,840 s ≈ 214 min, cuota gratis de Workers AI),
-- que es el mismo para todos y ya alcanza para una demo con muchas personas a la vez. No se sube ningún tope.
-- Créditos de IA: Pro = 180 + extra (plan_gastar_creditos). No se tocan los contadores.
--
-- Esquema (0801 + 0803 + 0804): plan_negocio(negocio_id PK, plan, estado, prueba_hasta, prueba_usada_en,
--   stripe_cliente, stripe_suscripcion, desde, creditos_usados, creditos_extra, mensajes_usados).
--   Check plan_negocio_estado_ck: estado 'activa' no pide prueba_hasta. Sin ids de Stripe (NULL pasa los checks).
-- La aplica el dueño de la base (aplicar.mjs), que escribe directo: app_clientes solo lee esta tabla.
-- Idempotente: INSERT … ON CONFLICT DO UPDATE con los mismos valores. Si el negocio no existe, no hace nada.

INSERT INTO plan_negocio (negocio_id, plan, estado, prueba_hasta, stripe_cliente, stripe_suscripcion, desde)
SELECT n.id, 'pro', 'activa', NULL, NULL, NULL, now()
  FROM negocio n
 WHERE n.id = '10000000-0000-4000-8000-000000000001'
ON CONFLICT (negocio_id) DO UPDATE
   SET plan = 'pro', estado = 'activa', prueba_hasta = NULL, stripe_cliente = NULL, stripe_suscripcion = NULL
 WHERE plan_negocio.plan IS DISTINCT FROM 'pro'
    OR plan_negocio.estado IS DISTINCT FROM 'activa'
    OR plan_negocio.prueba_hasta IS NOT NULL
    OR plan_negocio.stripe_cliente IS NOT NULL
    OR plan_negocio.stripe_suscripcion IS NOT NULL;
