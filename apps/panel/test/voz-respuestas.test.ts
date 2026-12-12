/** Voz gratis: respuestas plantilla y su guion de grabación. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { entender } from '../src/voz/entender';
import { clavesNumero, clavesPieza, FIJAS, responder } from '../src/voz/respuestas';

const CTX = { ahora: new Date(2026, 11, 9, 10, 0), personas: ['Beto', 'Luis'], clientes: ['Juan Pérez', 'Pedro Martínez'], servicios: ['Corte'],
  vocabulario: { persona: 'barbero', personas: 'barberos', lugar: 'silla', lugares: 'sillas' } };
const uno = (frase: string) => entender(frase, CTX).intenciones[0]!;

describe('responder', () => {
  it('resumen del día, optimista y con huecos llenos', () => {
    const r = responder(uno('¿Cuántas citas tengo hoy?'), { citas: 8, siguiente: { cliente: 'Juan Pérez', hora: '16:30' } });
    expect(r.texto).toBe('¡Va! Hoy tienes 8 citas. La siguiente es Juan Pérez a las 4 y media.');
  });
  it('una sola cita y cero citas', () => {
    expect(responder(uno('¿Cuántas citas tengo hoy?'), { citas: 1 }).texto).toBe('¡Va! Hoy tienes una cita.');
    expect(responder(uno('¿Cuántas citas tengo hoy?'), { citas: 0 }).texto).toMatch(/^Hoy todavía no tienes citas/);
  });
  it('al cancelar: "se liberó un lugar" + "¿Actualizo la lista de espera?"', () => {
    const r = responder(uno('Cancela la de las 4'), { lugarLibre: { hora: '16:00', persona: 'Luis' } });
    expect(r.texto).toBe('¡Listo! Cancelé la cita a las 4. ¡Se liberó un lugar a las 4 con Luis! ¿Actualizo la lista de espera?');
  });
  it('actualizar la lista de espera', () => {
    expect(responder(uno('Actualiza la lista de espera'), { avisado: 'Pedro Martínez' }).texto).toBe('¡Listo! Actualicé la lista de espera. Le avisé a Pedro Martínez.');
  });
  it('agendar confirma con día, hora y persona; si falta la hora, la pregunta', () => {
    expect(responder(uno('Agenda a Juan mañana a las 5 con Luis')).texto).toBe('¡Listo! Agendé a Juan Pérez mañana a las 5 con Luis.');
    expect(responder(uno('Agenda a Juan mañana')).texto).toBe('¿A qué hora la agendo?');
  });
  it('ventas usa el periodo y el dinero', () => {
    expect(responder(uno('¿Cuánto vendí esta semana?'), { vendido: 8450 }).texto).toBe('¡Va! Esta semana llevas 8,450 pesos.');
    expect(responder(uno('¿Cuánto gané ayer?'), { vendido: 1200 }).texto).toBe('¡Va! Ayer vendiste 1,200 pesos.');
  });
  it('lugares usa el vocabulario del negocio', () => {
    expect(responder(uno('¿Quién está libre ahorita?'), { libres: 2, personaLibre: 'Beto' }, CTX.vocabulario).texto).toBe('¡Va! Ahorita hay 2 sillas libres. Beto está libre.');
  });
  it('no entendí', () => {
    expect(responder(entender('pon música', CTX).intenciones[0]!).texto).toBe(FIJAS.no_entendi);
  });
  it('todas las intenciones contestan algo sin hechos', () => {
    for (const f of ['¿Quién sigue?', '¿Cómo está mi calendario esta semana?', 'Busca a Juan', 'Abre la configuración', 'Ana no viene el sábado', 'Juan ya pagó']) {
      expect(responder(uno(f)).texto.length).toBeGreaterThan(3);
    }
  });
});

describe('claves de audio', () => {
  it('números', () => {
    expect(clavesNumero(8)).toEqual(['n-8']);
    expect(clavesNumero(100)).toEqual(['n-100']);
    expect(clavesNumero(150)).toEqual(['c-100', 'n-50']);
    expect(clavesNumero(1000)).toEqual(['n-mil']);
    expect(clavesNumero(8450)).toEqual(['n-8', 'n-mil', 'c-400', 'n-50']);
    expect(clavesNumero(21, true)).toEqual(['n-21f']);
    expect(clavesNumero(11, true)).toEqual(['n-11']);
  });
  it('piezas', () => {
    expect(clavesPieza({ t: 'h', h: 16, m: 30 })).toEqual(['h-16-30']);
    expect(clavesPieza({ t: 'nom', nombre: 'José Luis' })).toEqual(['nom-jose-luis']);
    expect(clavesPieza({ t: 'd', pesos: 150 })).toEqual(['c-100', 'n-50', 'f-pesos']);
  });
});

describe('guion de grabación (specs/T-031/guion-voz.md)', () => {
  const guion = readFileSync('../../specs/T-031/guion-voz.md', 'utf8');
  it('trae todas las frases fijas con su texto exacto', () => {
    for (const [k, t] of Object.entries(FIJAS)) expect(guion, k).toContain(`| \`f-${k}.mp3\` | ${t} |`);
  });
  it('nunca dice "huecos"', () => {
    const fijas = Object.values(FIJAS).join(' ').toLowerCase();
    expect(fijas).not.toMatch(/hueco/);
    expect(guion.toLowerCase().replace(/nunca "huecos" ni "llenahuecos"/, '')).not.toMatch(/hueco/);
  });
});
