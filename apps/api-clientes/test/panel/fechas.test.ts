// T-030 · fechas.ts (puro): aritmética de calendario. Los límites de día/semana/mes con zona horaria se prueban
// contra la base en zona.test.ts (se calculan en SQL con la zona del negocio).
import { describe, it, expect } from 'vitest';
import { diaSemana, diasDelRango, diasEntre, inicioDeSemana, sumarDias } from '../../src/panel/fechas';

describe('calendario', () => {
  it('sumarDias cruza meses y años', () => {
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('la semana empieza el lunes (domingo pertenece a la semana anterior)', () => {
    expect(inicioDeSemana('2026-12-11')).toBe('2026-12-07'); // viernes
    expect(inicioDeSemana('2026-12-13')).toBe('2026-12-07'); // domingo
    expect(inicioDeSemana('2026-12-14')).toBe('2026-12-14'); // lunes
    expect(diaSemana('2026-12-13')).toBe(0);
    expect(diaSemana('2026-12-14')).toBe(1);
  });
  it('diasEntre y diasDelRango', () => {
    expect(diasEntre('2026-12-07', '2026-12-13')).toBe(6);
    expect(diasDelRango('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(diasDelRango('2026-12-11', '2026-12-11')).toEqual(['2026-12-11']);
  });
});
