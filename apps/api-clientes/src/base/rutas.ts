/** Rutas de la base (T-010): /salud, /negocios/:slug, /yo, /sesion/demo. Contrato: apps/shared/src/rutas.ts. */
import { Hono } from 'hono';
import { NegocioPublicoEsquema, SlugEsquema, YoEsquema, SesionDemoEsquema, type Salud } from '@deskathon/shared';
import { pingBase, porNegocio, publico } from './db';
import { FalloApi, validar, validarSalida } from './errores';
import { abrirSesion, requiereSesion } from './sesion';
import type { Entorno } from './tipos';

/** Negocio de ejemplo para el modo demo (R21). */
export const SLUG_DEMO = 'el-guero-barberia';

export const base = new Hono<Entorno>();

base.get('/salud', async (c) => {
  const baseOk = await pingBase(c);
  const cuerpo: Salud = { ok: baseOk, puerta: 'ok', base: baseOk ? 'ok' : 'falla', rastreo: c.get('rastreo') };
  return c.json(cuerpo, baseOk ? 200 : 503);
});

base.get('/negocios/:slug', async (c) => {
  const slug = validar(SlugEsquema, c.req.param('slug'));
  const datos = await publico(c, slug);
  if (!datos) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'No encontramos ese negocio.' });
  return c.json(validarSalida(NegocioPublicoEsquema, datos));
});

base.get('/yo', requiereSesion, async (c) => {
  const negocioId = c.get('negocioId');
  const [filas = []] = await porNegocio(c, (sql) => [
    sql`select id, slug, nombre, giro, zona_horaria, vocabulario, creado from negocio where id = ${negocioId}`,
  ]);
  const n = filas[0];
  if (!n) throw new FalloApi('NO_AUTORIZADO');
  const creado = n.creado instanceof Date ? n.creado.toISOString() : n.creado;
  return c.json(validarSalida(YoEsquema, { negocio: { ...n, creado } }));
});

base.post('/sesion/demo', async (c) => {
  if (c.env.DEMO !== '1') throw new FalloApi('NO_ENCONTRADO');
  const datos = validarSalida(NegocioPublicoEsquema, await publico(c, SLUG_DEMO));
  await abrirSesion(c, datos.negocio.id);
  const { id, slug, nombre } = datos.negocio;
  return c.json(validarSalida(SesionDemoEsquema, { negocio: { id, slug, nombre } }));
});
