/**
 * deskathon-api-clientes — la única API cara al cliente de ¡YAKéDO!.
 * Orden: rastreo → puertos inyectados (solo local/pruebas) → CORS → candado CSRF → rutas. Errores y 404 con la forma única del contrato.
 * Cada producto vive en su cajón; la base (infra) en `base/`.
 */
import { Hono } from 'hono';
import { alFallar, cors, csrf, inyectarPuertos, noEncontrado, rastreo, type Entorno, type PuertosInyectables } from './base';
import { base } from './base/rutas';
import { reservas } from './reservas';
import { alta } from './alta';
import { lector } from './lector';
import { llenahuecos } from './llenahuecos';
import { panel } from './panel';
import { conexiones } from './conexiones';
import { plan, stripeWebhook } from './plan';

/**
 * @param puertos Solo local y pruebas: base PGlite (`sql`) y puertos simulados. En el Worker no se pasa nada
 * y todo sale de `env` (DATABASE_URL) y de los valores por defecto de `base/puertos.ts`.
 */
export function crearApp(puertos: PuertosInyectables = {}): Hono<Entorno> {
  const app = new Hono<Entorno>();
  app.use('*', rastreo);
  app.use('*', inyectarPuertos(puertos));
  // Aviso de Stripe (T-032): ANTES de CORS/CSRF porque Stripe no manda Origin. Su candado es la firma (plan/firma.ts).
  app.route('/', stripeWebhook);
  app.use('*', cors);
  app.use('*', csrf); // POST/PUT/PATCH/DELETE: Origin de la lista + JSON, o 403
  app.onError(alFallar);
  app.notFound(noEncontrado);

  app.route('/', base); //        infra (T-010)
  app.route('/', reservas); //    Diego
  app.route('/', alta); //        Diego
  app.route('/', lector); //      Diego
  app.route('/', llenahuecos); // Diego
  app.route('/', panel); //       Eddy
  app.route('/', conexiones); //  Eddy (T-034)
  app.route('/', plan); //        Eddy (T-032, paywall)
  return app;
}

const app = crearApp();
export default app;
