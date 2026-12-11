// Arma api-interna: rastreo → CORS → puertos en c.var → rutas. Errores en formato único.
import { Hono } from 'hono';
import type { Bindings, Entorno } from './base/tipos';
import type { Puertos } from './base/puertos';
import { rastreo } from './base/rastreo';
import { corsInterno } from './base/cors';
import { alFallar, noEncontrado } from './base/errores';
import { rutasBase } from './base/rutas';
import { rutasAvisos } from './avisos/ruta';
import { rutasMetricas } from './metricas/rutas';

export type App = Hono<Entorno>;
export type FuentePuertos = Puertos | ((env: Bindings) => Puertos);

export function crearApp(fuente: FuentePuertos): App {
  const app = new Hono<Entorno>();
  app.use('*', rastreo);
  app.use('*', corsInterno);
  app.use('*', async (c, next) => {
    const p = typeof fuente === 'function' ? fuente(c.env) : fuente;
    c.set('bd', p.bd);
    c.set('reloj', p.reloj);
    await next();
  });
  app.route('/', rutasBase);
  app.route('/', rutasAvisos);
  app.route('/', rutasMetricas);
  app.onError(alFallar);
  app.notFound(noEncontrado);
  return app;
}
