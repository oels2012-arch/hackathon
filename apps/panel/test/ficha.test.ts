import { describe, expect, it } from 'vitest';
import { Fichero, VIGENCIA_FICHA_MS, urlFicha } from '../src/asistente/ficha';

const respuesta = (token: unknown, ok = true) => ({ ok, json: async () => ({ token }) }) as Response;

describe('Fichero (token de ElevenLabs pre-calentado)', () => {
  it('pide el token antes del toque y lo entrega una sola vez', async () => {
    const urls: string[] = [];
    const f = (async (u: string) => { urls.push(u); return respuesta('tok-1'); }) as unknown as typeof fetch;
    const fi = new Fichero('agent_x', f);
    fi.precalentar();
    fi.precalentar(); // no pide dos veces
    expect(await fi.tomar()).toBe('tok-1');
    expect(await fi.tomar()).toBeNull(); // de un solo uso: el SDK pide el suyo
    expect(urls).toEqual([urlFicha('agent_x')]);
    expect(urls[0]).toContain('agent_id=agent_x');
  });

  it('espera el que va en camino en vez de pedir otro', async () => {
    let soltar!: (r: Response) => void;
    let n = 0;
    const f = (() => { n++; return new Promise<Response>((ok) => { soltar = ok; }); }) as unknown as typeof fetch;
    const fi = new Fichero('a', f);
    fi.precalentar();
    const p = fi.tomar();
    soltar(respuesta('tok-2'));
    expect(await p).toBe('tok-2');
    expect(n).toBe(1);
  });

  it('un token viejo no se usa', async () => {
    let ahora = 0;
    const f = (async () => respuesta('viejo')) as unknown as typeof fetch;
    const fi = new Fichero('a', f, () => ahora);
    fi.precalentar();
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
    ahora = VIGENCIA_FICHA_MS + 1;
    expect(await fi.tomar(10)).toBeNull();
  });

  it('si ElevenLabs falla, null (sin lanzar): el SDK lo pide como antes', async () => {
    const f1 = (async () => respuesta(undefined, false)) as unknown as typeof fetch;
    const fi = new Fichero('a', f1);
    fi.precalentar();
    expect(await fi.tomar()).toBeNull();
    const f2 = (async () => { throw new Error('sin red'); }) as unknown as typeof fetch;
    const fi2 = new Fichero('a', f2);
    fi2.precalentar();
    expect(await fi2.tomar()).toBeNull();
  });
});
