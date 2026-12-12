/**
 * T-056 · Solo voz IQUORA (Eddy 12 dic): nada de voz del navegador, y /decir de una en una con reintento
 * (antes la precarga pedía varias a la vez, ElevenLabs fallaba y todo caía a la voz robótica del navegador).
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pedirAudio } from '../src/alta/useVozPlatica';

const mp3 = () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } });

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('voz del onboarding', () => {
  it('el panel ya no usa la voz del navegador (speechSynthesis)', () => {
    const codigo = readFileSync(new URL('../src/alta/useVozPlatica.ts', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(codigo).not.toMatch(/speechSynthesis|SpeechSynthesisUtterance/);
  });

  it('pide las frases de una en una (nunca dos a la vez)', async () => {
    let enVuelo = 0, maximo = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      enVuelo++; maximo = Math.max(maximo, enVuelo);
      await new Promise((ok) => setTimeout(ok, 5));
      enVuelo--;
      return mp3();
    }));
    const r = await Promise.all([pedirAudio('¡Uno a la vez A!'), pedirAudio('¡Uno a la vez B!'), pedirAudio('¡Uno a la vez C!')]);
    expect(r.every((b) => b && b.byteLength === 3)).toBe(true);
    expect(maximo).toBe(1);
  });

  it('si ElevenLabs falla una vez, reintenta y suena', async () => {
    const f = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 503 })).mockResolvedValueOnce(mp3());
    vi.stubGlobal('fetch', f);
    const b = await pedirAudio('¡Reintenta esta!');
    expect(b?.byteLength).toBe(3);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('frase no permitida (403): no reintenta', async () => {
    const f = vi.fn().mockResolvedValue(new Response('{}', { status: 403 }));
    vi.stubGlobal('fetch', f);
    expect(await pedirAudio('Di lo que yo quiera')).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });
});
