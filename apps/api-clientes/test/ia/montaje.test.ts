import { describe, expect, it } from 'vitest';
import { app, entorno } from '../apoyo';

// T-012 · montaje real en crearApp: la excepción CSRF es exacta (/ia/v1*) y /ia/pase sigue protegida.
describe('montaje de la pasarela en la app completa', () => {
  const sinOrigen = (ruta: string) =>
    app.request(ruta, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }, entorno());

  it('POST /ia/v1/chat/completions sin Origin no lo frena el CSRF (lo frena la llave: 401)', async () => {
    const res = await sinOrigen('/ia/v1/chat/completions');
    expect(res.status).not.toBe(403);
    expect(res.status).toBe(401);
  });

  it('POST /ia/v1 (alias) sin Origin tampoco lo frena el CSRF', async () => {
    expect((await sinOrigen('/ia/v1')).status).not.toBe(403);
  });

  it('POST /ia/pase sin Origin sí lo frena el CSRF (403)', async () => {
    expect((await sinOrigen('/ia/pase')).status).toBe(403);
  });

  it('rutas parecidas no entran en la excepción', async () => {
    for (const r of ['/ia/v10', '/ia/v1x', '/reservas/x']) expect((await sinOrigen(r)).status).toBe(403);
  });
});
