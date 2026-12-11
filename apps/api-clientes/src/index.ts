/**
 * deskathon-api-clientes — la única API cara al cliente de ¡YAKéDO!.
 * Orden: rastreo → CORS → candado CSRF → rutas. Errores y 404 con la forma única del contrato.
 * Cada producto vive en su cajón; la base (infra) en `base/`.
 */
import { Hono } from 'hono';
import { alFallar, cors, csrf, noEncontrado, rastreo, type Entorno } from './base';
import { base } from './base/rutas';
import { reservas } from './reservas';
import { alta } from './alta';
import { lector } from './lector';
import { llenahuecos } from './llenahuecos';
import { panel } from './panel';

export function crearApp(): Hono<Entorno> {
  const app = new Hono<Entorno>();
  app.use('*', rastreo);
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
  return app;
}

const app = crearApp();
export default app;
