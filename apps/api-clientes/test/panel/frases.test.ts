// T-030 · frases.ts (puro): frases cortas en español con cifras "bonitas" (R11, R12).
import { describe, it, expect } from 'vitest';
import {
  pesos, etiquetaRango, fraseVentas, fraseAgenda, fraseClientes, fraseFicha, fraseEspera, fraseInicio, fraseDatos,
} from '../../src/panel/frases';

const HOY = '2026-12-11'; // viernes

describe('pesos', () => {
  it('centavos → pesos con comas, sin decimales si son cerrados', () => {
    expect(pesos(125000)).toBe('$1,250');
    expect(pesos(0)).toBe('$0');
    expect(pesos(15050)).toBe('$150.50');
    expect(pesos(123456789)).toBe('$1,234,567.89');
  });
});

describe('etiquetaRango', () => {
  it('hoy, mañana, ayer, esta semana, un día, varios días', () => {
    expect(etiquetaRango(HOY, HOY, HOY)).toBe('hoy');
    expect(etiquetaRango('2026-12-12', '2026-12-12', HOY)).toBe('mañana');
    expect(etiquetaRango('2026-12-10', '2026-12-10', HOY)).toBe('ayer');
    expect(etiquetaRango('2026-12-07', '2026-12-13', HOY)).toBe('esta semana');
    expect(etiquetaRango('2026-12-16', '2026-12-16', HOY)).toBe('el miércoles 16 de diciembre');
    expect(etiquetaRango('2026-12-14', '2026-12-20', HOY)).toBe('del 14 al 20 de diciembre');
    expect(etiquetaRango('2026-11-28', '2026-12-04', HOY)).toBe('del 28 de noviembre al 4 de diciembre');
  });
});

describe('frases de datos', () => {
  it('ventas: singular/plural, persona, vacío', () => {
    expect(fraseVentas({ etiqueta: 'hoy', total: 125000, citas: 6, no_vino: 0 })).toBe('Hoy vendiste $1,250 en 6 citas.');
    expect(fraseVentas({ etiqueta: 'hoy', total: 15000, citas: 1, no_vino: 1 })).toBe('Hoy vendiste $150 en 1 cita; 1 no vino.');
    expect(fraseVentas({ etiqueta: 'esta semana', persona: 'Toño', total: 30000, citas: 2, no_vino: 2 }))
      .toBe('Esta semana, Toño vendió $300 en 2 citas; 2 no vinieron.');
    expect(fraseVentas({ etiqueta: 'hoy', total: 0, citas: 0, no_vino: 0 })).toBe('Hoy no hay ventas todavía.');
  });
  it('agenda', () => {
    expect(fraseAgenda({ etiqueta: 'hoy', citas: 0, por_marcar: 0 })).toBe('Hoy no hay citas.');
    expect(fraseAgenda({ etiqueta: 'mañana', persona: 'Toño', citas: 1, por_marcar: 0 })).toBe('Mañana Toño tiene 1 cita.');
    expect(fraseAgenda({ etiqueta: 'hoy', citas: 3, por_marcar: 2 })).toBe('Hoy hay 3 citas; 2 por marcar.');
  });
  it('clientes, ficha, espera, inicio', () => {
    expect(fraseClientes({ total: 0 })).toBe('Todavía no hay clientes.');
    expect(fraseClientes({ total: 1, q: 'car' })).toBe('1 cliente con “car”.');
    expect(fraseClientes({ total: 0, q: 'zz' })).toBe('No hay clientes con “zz”.');
    expect(fraseClientes({ total: 50, hayMas: true })).toBe('Más de 50 clientes.');
    expect(fraseFicha({ nombre: 'Carlos', atendidas: 0, ultima: null })).toBe('Carlos todavía no tiene visitas.');
    expect(fraseFicha({ nombre: 'Carlos', atendidas: 3, ultima: 'el lunes 7 de diciembre' })).toBe('Carlos vino 3 veces; la última, el lunes 7 de diciembre.');
    expect(fraseEspera(0)).toBe('Nadie está en lista de espera.');
    expect(fraseEspera(2)).toBe('2 personas en lista de espera.');
    expect(fraseInicio({ citas_hoy: 4, por_marcar: 1, vendido: 30000 })).toBe('Hoy hay 4 citas, 1 por marcar y llevas $300.');
  });
  it('datos: una frase por consulta', () => {
    expect(fraseDatos({ consulta: 'ventas', periodo: 'semana', total: 70000, citas: 5 })).toBe('Esta semana vendiste $700 en 5 citas.');
    expect(fraseDatos({ consulta: 'citas', periodo: 'hoy', total: 4 })).toBe('Hoy hay 4 citas.');
    expect(fraseDatos({ consulta: 'citas', periodo: 'mes', total: 0 })).toBe('Este mes no hay citas.');
    expect(fraseDatos({ consulta: 'cancelaciones', periodo: 'mes', total: 2 })).toBe('Este mes hubo 2 cancelaciones.');
    expect(fraseDatos({ consulta: 'cancelaciones', periodo: 'hoy', total: 0 })).toBe('Hoy no hubo cancelaciones.');
    expect(fraseDatos({ consulta: 'clientes_nuevos', periodo: 'hoy', total: 1 })).toBe('Hoy llegó 1 cliente nuevo.');
    expect(fraseDatos({ consulta: 'clientes_nuevos', periodo: 'semana', total: 3 })).toBe('Esta semana llegaron 3 clientes nuevos.');
    expect(fraseDatos({ consulta: 'ocupacion', periodo: 'hoy', total: 10 })).toBe('Hoy la ocupación va en 10%.');
  });
});
