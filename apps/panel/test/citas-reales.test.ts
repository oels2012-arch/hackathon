// T-022 (R8) · Citas reales de la página mezcladas con el ejemplo del panel demo. Nunca rompe si la API falla.
import { beforeEach, describe, expect, it } from 'vitest';
import type { CitaAgenda } from '@deskathon/shared';
import { crearDatos } from '../src/datos/ejemplo';
import { mezclarCitas, pedirCitasReales, traerCitasReales, DESDE_TU_PAGINA } from '../src/datos/citasReales';
import { agenda } from '../src/datos/consultas';
import { _vaciarCambios, cambios } from '../src/historico/registro';

const AHORA = new Date(2026, 11, 14, 9, 0); // lunes 14 dic, antes de abrir
const BETO = '20000000-0000-4000-8000-000000000001';

function real(x: Partial<CitaAgenda> = {}): CitaAgenda {
  const inicio = new Date(2026, 11, 14, 12, 0);
  return {
    id: '70000000-0000-4000-8000-000000000001',
    inicio: inicio.toISOString(),
    fin: new Date(inicio.getTime() + 30 * 60_000).toISOString(),
    estado: 'confirmada', origen: 'web', precio_centavos: 15000,
    persona: { id: BETO, nombre: 'Beto' },
    servicio: { id: '40000000-0000-4000-8000-000000000001', nombre: 'Corte' },
    cliente: { id: '80000000-0000-4000-8000-000000000001', nombre: 'Ana Prueba', telefono: '3312345678' },
    ...x,
  };
}

const resp = (status: number, json: unknown = {}) => new Response(JSON.stringify(json), { status, headers: { 'Content-Type': 'application/json' } });

beforeEach(() => _vaciarCambios());

describe('mezclarCitas', () => {
  it('la cita de la página entra marcada como nueva, con su cliente, y sale en la agenda del día', () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    const n = mezclarCitas(d, [real()]);
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ nueva: true, origen: DESDE_TU_PAGINA, persona_id: BETO, servicio_id: 's1', estado: 'confirmada' });
    expect(d.clientes.some((c) => c.nombre === 'Ana Prueba')).toBe(true);
    expect(d.nuevos).toContain('Ana Prueba');
    const beto = agenda(d, AHORA).personas.find((p) => p.id === BETO)!;
    expect(beto.citas.some((c) => c.cliente === 'Ana Prueba')).toBe(true);
  });
  it('la real manda: quita las de ejemplo que se le enciman a esa persona', () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    mezclarCitas(d, [real()]);
    const ini = new Date(2026, 11, 14, 12, 0).getTime();
    const encimadas = d.citas.filter((c) => c.persona_id === BETO && c.estado !== 'cancelada' && c.inicio.getTime() < ini + 30 * 60_000 && c.fin.getTime() > ini);
    expect(encimadas.map((c) => c.id)).toEqual(['real-70000000-0000-4000-8000-000000000001']);
  });
  it('repetir no duplica; las canceladas y las de personas que no existen se ignoran', () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    mezclarCitas(d, [real()]);
    const antes = d.citas.length;
    expect(mezclarCitas(d, [real(), real({ id: '70000000-0000-4000-8000-000000000002', estado: 'cancelada' }),
      real({ id: '70000000-0000-4000-8000-000000000003', persona: { id: '20000000-0000-4000-8000-000000000999', nombre: 'Nadie' } })])).toHaveLength(0);
    expect(d.citas.length).toBe(antes);
  });
  it('las que no vienen de la página entran sin marca de nueva', () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    const [c] = mezclarCitas(d, [real({ origen: 'panel' })]);
    expect(c?.nueva).toBeUndefined();
  });
});

describe('pedirCitasReales', () => {
  it('sin sesión: entra con la demo y vuelve a pedir', async () => {
    const llamadas: string[] = [];
    let sesion = false;
    const f = (async (url: string, init?: RequestInit) => {
      llamadas.push(`${init?.method ?? 'GET'} ${String(url).replace(/\?.*/, '')}`);
      if (String(url).endsWith('/sesion/demo')) { sesion = true; return resp(200, { ok: true }); }
      return sesion ? resp(200, { citas: [real()] }) : resp(401, { error: { codigo: 'SIN_SESION', mensaje: 'x', rastreo: 'r' } });
    }) as typeof fetch;
    const citas = await pedirCitasReales(f, AHORA);
    expect(citas).toHaveLength(1);
    expect(llamadas.map((l) => l.replace(/^.*?(GET|POST) .*?(\/citas|\/sesion\/demo)$/, '$1 $2'))).toEqual(['GET /citas', 'POST /sesion/demo', 'GET /citas']);
  });
  it('si la API falla (red, 500 o forma rara): lista vacía, nunca lanza', async () => {
    expect(await pedirCitasReales((async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch)).toEqual([]);
    expect(await pedirCitasReales((async () => resp(500)) as typeof fetch)).toEqual([]);
    expect(await pedirCitasReales((async () => resp(200, { citas: [{ raro: 1 }] })) as typeof fetch)).toEqual([]);
  });
});

describe('traerCitasReales', () => {
  it('anota en el histórico cada cita nueva desde la página', async () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    const n = await traerCitasReales(d, (async () => resp(200, { citas: [real()] })) as typeof fetch);
    expect(n).toBe(1);
    expect(cambios()[0]?.que).toBe('Cita nueva · Ana');
  });
  it('con la API caída se queda solo con el ejemplo', async () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    const antes = d.citas.length;
    expect(await traerCitasReales(d, (async () => { throw new Error('x'); }) as typeof fetch)).toBe(0);
    expect(d.citas.length).toBe(antes);
  });
});
