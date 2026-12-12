import { describe, expect, it } from 'vitest';
import { crearDatos } from '../src/datos/ejemplo';
import { RespuestaCompletaEsquema } from '../src/datos/esquemas';
import { ventas } from '../src/datos/consultas';
import { dinero } from '../src/palabras';
import { ejecutarResponder, intencionDe, personaPorNombre, resumenParaVoz, type ParamsResponder } from '../src/asistente/herramientas';

const AHORA = new Date(2026, 11, 11, 13, 0);
const d = crearDatos('el-guero-barberia', AHORA);

describe('herramientas del asistente (client tools)', () => {
  const casos: ParamsResponder[] = [
    { consulta: 'ventas' }, { consulta: 'ventas', agrupar_por: 'persona', periodo: 'semana' }, { consulta: 'ventas', agrupar_por: 'dia', periodo: 'mes' },
    { consulta: 'citas', dia: 1 }, { consulta: 'huecos' }, { consulta: 'cancelaciones', periodo: 'mes' },
    { consulta: 'clientes_frecuentes' }, { consulta: 'no_han_vuelto' }, { consulta: 'lista_espera' }, { consulta: 'ventas', persona: 'toño', periodo: 'mes' },
  ];
  for (const c of casos) {
    it(`${JSON.stringify(c)} arma una pantalla válida con tono`, () => {
      const r = ejecutarResponder(c, d, AHORA);
      expect(RespuestaCompletaEsquema.safeParse(r).success).toBe(true);
      expect(r.tono).toBeDefined();
    });
  }
  it('encuentra a la persona sin importar acentos ni mayúsculas', () => {
    expect(personaPorNombre(d, 'TONO')).toBe(d.personas.find((p) => p.nombre === 'Toño')!.id);
    expect(personaPorNombre(d, 'Nadie')).toBeUndefined();
  });
  it('el día se limita de -60 a 14 (y los huecos nunca en el pasado)', () => {
    expect(intencionDe({ consulta: 'huecos', dia: 40 }, d).dia).toBe(14); expect(intencionDe({ consulta: 'huecos', dia: -3 }, d).dia).toBe(0);
  });
  it('lo que oye la voz trae las cifras reales', () => {
    const r = ejecutarResponder({ consulta: 'ventas', periodo: 'hoy' }, d, AHORA);
    expect(JSON.parse(resumenParaVoz(r)).valor).toBe(dinero(ventas(d, 'hoy', AHORA).total));
  });
  it('a la voz nunca le llegan centavos sueltos', () => {
    const r = ejecutarResponder({ consulta: 'ventas', agrupar_por: 'persona', periodo: 'semana' }, d, AHORA);
    for (const p of JSON.parse(resumenParaVoz(r)).puntos) expect(p).toMatch(/: \$[\d,]+/);
  });
  it('huecos y citas salen como tabla', () => {
    const r = ejecutarResponder({ consulta: 'huecos' }, d, AHORA);
    expect(r.tipo === 'lista' && r.datos.tabla?.encabezados).toEqual(['Desde', 'Hasta', 'Barbero', 'Libre']);
  });
});
