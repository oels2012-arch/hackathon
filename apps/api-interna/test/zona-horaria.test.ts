// "Hoy" de las métricas es el día en America/Mexico_City, no en UTC.
import { describe, it, expect, afterEach } from 'vitest';
import { VistaResumen } from '@deskathon/shared';
import { crearBanco, ENV, type Banco } from './ayudas';
import { hoyEnMexico } from '../src/metricas/rutas';

let t: Banco | undefined;
afterEach(async () => { await t?.b.cerrar(); t = undefined; });

async function resumenSinRango(instante: string) {
  t = await crearBanco(true);
  t.reloj.avanzar(Date.parse(instante) - t.reloj.ahora().getTime());
  const sesion = await t.app.request('/sesion/demo', { method: 'POST' }, ENV);
  const cookie = (sesion.headers.get('set-cookie') ?? '').split(';')[0]!;
  const r = await t.app.request('/metricas/resumen', { headers: { cookie } }, ENV);
  expect(r.status).toBe(200);
  return VistaResumen.parse(await r.json());
}

describe('zona horaria de "hoy"', () => {
  it('23:30 en CDMX (05:30 UTC del día siguiente) sigue contando como hoy en México', async () => {
    const j = await resumenSinRango('2026-12-12T05:30:00Z');
    expect(j.hasta).toBe('2026-12-11');
    expect(j.desde).toBe('2026-11-12');
  });
  it('00:30 en CDMX ya es el día nuevo', async () => {
    const j = await resumenSinRango('2026-12-12T06:30:00Z');
    expect(j.hasta).toBe('2026-12-12');
  });
  it('hoyEnMexico en los bordes', () => {
    expect(hoyEnMexico(new Date('2026-12-12T05:59:59Z'))).toBe('2026-12-11');
    expect(hoyEnMexico(new Date('2026-12-12T06:00:00Z'))).toBe('2026-12-12');
  });
});
