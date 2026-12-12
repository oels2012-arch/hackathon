import { describe, it, expect } from 'vitest';
import { AgendaEntradaEsquema, CrearCitaEntradaEsquema, DisponibilidadEntradaEsquema, LISTA_RUTAS, esPendiente } from '../src/index';

const ID = '11111111-1111-4111-8111-111111111111';

describe('contrato de reservas (T-020)', () => {
  it('crear cita: "con quien sea" = null; teléfono con espacios o lada se limpia a 10 dígitos', () => {
    const base = { servicio_id: ID, inicio: '2026-12-20T16:00:00Z', nombre: ' Carlos ', telefono: '33 1234-5601' };
    const a = CrearCitaEntradaEsquema.parse(base);
    expect(a.persona_id).toBeNull();
    expect(a.telefono).toBe('3312345601');
    expect(a.nombre).toBe('Carlos');
    expect(CrearCitaEntradaEsquema.parse({ ...base, telefono: '+52 33 1234 5601' }).telefono).toBe('3312345601');
    expect(CrearCitaEntradaEsquema.parse({ ...base, persona_id: 'cualquiera' }).persona_id).toBeNull();
    expect(CrearCitaEntradaEsquema.parse({ ...base, persona_id: ID }).persona_id).toBe(ID);
  });
  it('crear cita: rechaza teléfono corto, hora sin zona y nombre vacío', () => {
    const base = { servicio_id: ID, inicio: '2026-12-20T16:00:00Z', nombre: 'Carlos', telefono: '3312345601' };
    expect(CrearCitaEntradaEsquema.safeParse({ ...base, telefono: '123' }).success).toBe(false);
    expect(CrearCitaEntradaEsquema.safeParse({ ...base, inicio: '2026-12-20 16:00' }).success).toBe(false);
    expect(CrearCitaEntradaEsquema.safeParse({ ...base, nombre: '  ' }).success).toBe(false);
  });
  it('disponibilidad: persona por defecto "cualquiera"; fecha AAAA-MM-DD', () => {
    expect(DisponibilidadEntradaEsquema.parse({ servicio: ID, fecha: '2026-12-20' }).persona).toBe('cualquiera');
    expect(DisponibilidadEntradaEsquema.safeParse({ servicio: ID, fecha: '20/12/2026' }).success).toBe(false);
  });
  it('agenda: desde < hasta y rango de 62 días máximo', () => {
    expect(AgendaEntradaEsquema.safeParse({ desde: '2026-12-01T00:00:00Z', hasta: '2026-12-31T00:00:00Z' }).success).toBe(true);
    expect(AgendaEntradaEsquema.safeParse({ desde: '2026-12-31T00:00:00Z', hasta: '2026-12-01T00:00:00Z' }).success).toBe(false);
    expect(AgendaEntradaEsquema.safeParse({ desde: '2026-01-01T00:00:00Z', hasta: '2026-12-31T00:00:00Z' }).success).toBe(false);
  });
  it('las 7 rutas de reservas (incluye ver la cita con la liga) tienen salida definida (nada pendiente)', () => {
    const r = LISTA_RUTAS.filter((x) => x.cajon === 'reservas');
    expect(r).toHaveLength(7);
    for (const x of r) {
      expect(esPendiente(x.salida), `${x.metodo} ${x.ruta}`).toBe(false);
      expect(esPendiente(x.acceso), `${x.metodo} ${x.ruta}`).toBe(false);
    }
  });
});
