// Rutas base: GET /salud · POST /sesion/demo · GET /yo.
import { Hono } from 'hono';
import type { Salud, YoInterno } from '@deskathon/shared';
import { FalloApi } from './errores';
import { crearSesionInterna, requiereInterno } from './sesion';
import { registrar } from './rastreo';
import type { Entorno } from './tipos';

export const rutasBase = new Hono<Entorno>();

rutasBase.get('/salud', async (c) => {
  try {
    await c.var.bd.consulta('SELECT 1');
    return c.json<Salud>({ ok: true, puerta: 'ok', base: 'ok', rastreo: c.get('rastreo') });
  } catch (e) {
    registrar(c, 'error', 'salud_base_falla', { mensaje: e instanceof Error ? e.message : String(e) });
    return c.json<Salud>({ ok: false, puerta: 'ok', base: 'falla', rastreo: c.get('rastreo') }, 503);
  }
});

// R22: solo con DEMO=1 exacto. Apagado, la ruta no existe.
rutasBase.post('/sesion/demo', async (c) => {
  if (c.env?.DEMO !== '1') throw new FalloApi('NO_ENCONTRADO');
  await crearSesionInterna(c);
  return c.json({ ok: true, rol: 'interno' });
});

rutasBase.get('/yo', requiereInterno, (c) => c.json<YoInterno>({ rol: 'interno' }));
