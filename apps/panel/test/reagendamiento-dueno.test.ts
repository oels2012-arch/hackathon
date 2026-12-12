// Auditoría 11 dic · prompt injection: la herramienta de voz `contestar_reagendamiento` NO aprueba ni rechaza el aviso.
// Solo lo enseña; el sí o el no lo da el dueño con un toque. Lo que regresa a la IA dice que espera al dueño.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

// App.tsx trae el cliente de ElevenLabs (navegador); aquí no hace falta.
vi.mock('@elevenlabs/client', () => ({ Conversation: { startSession: vi.fn() } }));
import { respuestaReagendamiento } from '../src/app/App';
import type { Oferta } from '../src/datos/esquemas';

const OFERTA = {
  id: 'of-1', persona: 'Toño Pérez', cliente: 'Luis Fernando Gómez', inicio: new Date(2026, 11, 12, 16, 0).toISOString(),
} as unknown as Oferta;

describe('contestar_reagendamiento: los agentes proponen, el dueño decide', () => {
  it('con aviso: dice que espera la confirmación del dueño y no que ya se avisó', () => {
    const r = respuestaReagendamiento(OFERTA);
    expect(r).toMatch(/Espera la confirmación del dueño/);
    expect(r).toMatch(/Sí, dáselo/);
    expect(r).toMatch(/Luis/);
    expect(r).not.toMatch(/se le avisó|Listo,/);
  });

  it('sin aviso: lo dice y ya', () => {
    expect(respuestaReagendamiento(null)).toBe('No hay ningún aviso pendiente.');
  });

  it('el manejador de la voz en App.tsx no llama a contestar/aprobar/rechazar (eso solo pasa con el toque)', () => {
    const src = readFileSync(new URL('../src/app/App.tsx', import.meta.url), 'utf8');
    const i = src.indexOf('contestarReagendamiento:');
    expect(i).toBeGreaterThan(0);
    const cuerpo = src.slice(i, src.indexOf('\n    },', i));
    expect(cuerpo).toMatch(/respuestaReagendamiento\(o\)/);
    expect(cuerpo).not.toMatch(/contestar\(|aprobar\(|rechazar\(/);
    // El único camino que contesta es el toque en <Aviso onContestar=…>.
    expect(src).toMatch(/<Aviso [^>]*onContestar=\{\(o, si\) => contestar\(o, si\)\}/);
  });
});
