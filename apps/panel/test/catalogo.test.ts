import { describe, expect, it } from 'vitest';
import { crearDatos } from '../src/datos/ejemplo';
import { agenda, clientes, listaEspera, ventas } from '../src/datos/consultas';
import { RespuestaCompletaEsquema, VistaAgendaEsquema, VistaClientesEsquema, VistaListaEsperaEsquema, VistaVentasEsquema } from '../src/datos/esquemas';
import { entender, preguntar } from '../src/orbe/catalogo';

// Viernes 11 dic 2026, 1 pm
const AHORA = new Date(2026, 11, 11, 13, 0);
const d = crearDatos('el-guero-barberia', AHORA);
const u = crearDatos('unas-lupita', AHORA);

describe('datos de ejemplo', () => {
  it('siempre salen iguales para el mismo día', () => {
    expect(crearDatos('el-guero-barberia', AHORA).citas.length).toBe(d.citas.length);
  });
  it('las 4 vistas pasan por sus esquemas', () => {
    for (const x of [d, u]) {
      expect(VistaAgendaEsquema.safeParse(agenda(x, AHORA)).success).toBe(true);
      expect(VistaClientesEsquema.safeParse(clientes(x, AHORA)).success).toBe(true);
      expect(VistaListaEsperaEsquema.safeParse(listaEspera(x)).success).toBe(true);
      expect(VistaVentasEsquema.safeParse(ventas(x, 'semana', AHORA)).success).toBe(true);
    }
  });
  it('no hay citas encimadas por persona', () => {
    for (const p of d.personas) {
      const cs = d.citas.filter((c) => c.persona_id === p.id && c.estado !== 'cancelada');
      for (let i = 1; i < cs.length; i++) expect(cs[i]!.inicio >= cs[i - 1]!.fin).toBe(true);
    }
  });
  it('hay un aviso del llenahuecos pendiente y en el futuro', () => {
    expect(d.ofertas[0]?.estado).toBe('pendiente');
    expect(d.ofertas[0]!.inicio > AHORA).toBe(true);
  });
  it('ventas = solo citas hechas y ya terminadas', () => {
    const v = ventas(d, 'hoy', AHORA);
    expect(v.total).toBeGreaterThan(0);
    expect(v.por_persona.reduce((s, p) => s + p.valor, 0)).toBe(v.total);
  });
});

describe('agente del panel: entender (catálogo cerrado)', () => {
  const casos: [string, string][] = [
    ['¿Cómo nos fue esta semana?', 'ventas_por'],
    ['¿Cuánto vendimos hoy?', 'ventas_total'],
    ['¿Cuánto lleva Toño este mes?', 'ventas_total'],
    ['¿Qué servicio se vende más?', 'ventas_por'],
    ['¿Qué huecos tengo mañana?', 'huecos_libres'],
    ['¿Qué citas tengo hoy?', 'citas_del_dia'],
    ['¿Quién canceló esta semana?', 'cancelaciones'],
    ['¿Qué clientes no han vuelto?', 'no_han_vuelto'],
    ['¿Quiénes son mis clientes más fieles?', 'clientes_frecuentes'],
    ['¿Quién está en la lista de espera?', 'lista_espera'],
    ['¿Va a llover mañana?', 'fuera_de_catalogo'],
  ];
  for (const [p, c] of casos) it(p, () => expect(entender(p, d).consulta).toBe(c));

  it('"cómo nos fue" parte por persona del equipo', () => {
    expect(entender('¿Cómo nos fue esta semana?', d)).toMatchObject({ por: 'persona', periodo: 'semana' });
  });
  it('usa el vocabulario de cada negocio', () => {
    expect(entender('¿Cuánto vendió cada manicurista?', u)).toMatchObject({ consulta: 'ventas_por', por: 'persona' });
  });
});

describe('agente del panel: responder', () => {
  const preguntas = ['¿Cómo nos fue esta semana?', '¿Cuánto vendimos hoy?', '¿Qué huecos tengo hoy?', '¿Qué citas tengo mañana?', '¿Cancelaciones del mes?', '¿Qué clientes no han vuelto?', 'clientes frecuentes', 'lista de espera', 'cuéntame un chiste'];
  for (const p of preguntas) {
    it(`"${p}" valida con el contrato`, () => {
      for (const x of [d, u]) expect(RespuestaCompletaEsquema.safeParse(preguntar(p, x, AHORA)).success).toBe(true);
    });
  }
  it('fuera de catálogo da 3 sugeridas', () => {
    expect(preguntar('¿Va a llover?', d, AHORA).sugeridas).toHaveLength(3);
  });
  it('las cifras salen de los datos', () => {
    const r = preguntar('¿Cuánto vendimos hoy?', d, AHORA);
    expect(r.tipo === 'cifra' && r.datos.valor).toBe(ventas(d, 'hoy', AHORA).total);
  });
  it('el negocio de uñas habla de clientas', () => {
    expect(preguntar('¿Quiénes no han vuelto?', u, AHORA).titulo).toContain('Clientas');
  });
});
