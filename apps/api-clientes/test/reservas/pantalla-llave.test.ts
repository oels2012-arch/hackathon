// T-020 · Pantalla de reservas (apps/reservas): la llave del intento se reusa en el reintento y cambia si
// cambian servicio, persona u hora. Vive aquí porque apps/reservas no tiene corredor de pruebas (init.sh la corre).
import { describe, expect, it } from 'vitest';
import { CrearCitaEntradaEsquema } from '@deskathon/shared';
import { llaveDelIntento, type Intento, type LlavesIntento } from '../../../reservas/src/datos/llave';

const base: Intento = { servicio_id: '40000000-0000-4000-8000-000000000001', persona_id: null, inicio: '2099-01-05T16:00:00.000Z' };

describe('pantalla: llave del intento', () => {
  it('primer "Apartar": genera una llave UUID válida para el contrato', () => {
    const llave = llaveDelIntento(new Map(), base);
    const r = CrearCitaEntradaEsquema.safeParse({ ...base, nombre: 'Ana', telefono: '3312345678', llave_intento: llave });
    expect(r.success).toBe(true);
  });
  it('"Intentar de nuevo" (mismo intento) reusa la misma llave, también si la hora llega en otro formato', () => {
    const m: LlavesIntento = new Map();
    const a = llaveDelIntento(m, base);
    expect(llaveDelIntento(m, { ...base })).toBe(a);
    expect(llaveDelIntento(m, { ...base, inicio: '2099-01-05T10:00:00-06:00' })).toBe(a);
  });
  it('cambiar hora, persona o servicio da una llave nueva', () => {
    const m: LlavesIntento = new Map();
    const a = llaveDelIntento(m, base);
    const llaves = [
      { ...base, inicio: '2099-01-05T16:30:00.000Z' },
      { ...base, persona_id: '20000000-0000-4000-8000-000000000002' },
      { ...base, servicio_id: '40000000-0000-4000-8000-000000000002' },
    ].map((c) => llaveDelIntento(m, c));
    expect(new Set([a, ...llaves]).size).toBe(4);
  });
  it('si cambia de hora y regresa a la primera, reusa la llave de esa (pudo haber quedado)', () => {
    const m: LlavesIntento = new Map();
    const a = llaveDelIntento(m, base);
    llaveDelIntento(m, { ...base, inicio: '2099-01-05T17:00:00.000Z' });
    expect(llaveDelIntento(m, base)).toBe(a);
  });
  it('tras una reserva lista (se limpian) la siguiente es otro intento', () => {
    const m: LlavesIntento = new Map();
    const a = llaveDelIntento(m, base);
    m.clear();
    expect(llaveDelIntento(m, base)).not.toBe(a);
  });
});
