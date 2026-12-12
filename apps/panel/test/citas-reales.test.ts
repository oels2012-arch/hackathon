// T-022 (R8) · Citas reales de la página mezcladas con el ejemplo del panel demo. Nunca rompe si la API falla.
import { beforeEach, describe, expect, it } from 'vitest';
import type { CitaAgenda } from '@deskathon/shared';
import { crearDatos } from '../src/datos/ejemplo';
import { mezclarCitas, pedirCitasReales, traerCitasReales, DESDE_TU_PAGINA } from '../src/datos/citasReales';
import { agenda } from '../src/datos/consultas';
import { bloque } from '../src/escenas/datos';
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
  it('siempre entra primero con la demo (aunque ya haya sesión) y luego pide /citas', async () => {
    const llamadas: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      llamadas.push(`${init?.method ?? 'GET'} ${String(url).replace(/\?.*/, '').replace(/^.*?(\/citas|\/sesion\/demo)$/, '$1')}`);
      return String(url).endsWith('/sesion/demo') ? resp(200, { ok: true }) : resp(200, { citas: [real()] });
    }) as typeof fetch;
    expect(await pedirCitasReales(f, AHORA)).toHaveLength(1);
    expect(llamadas).toEqual(['POST /sesion/demo', 'GET /citas']);
  });
  it('si no puede entrar a la demo no pide /citas (no mezcla citas de un dueño real)', async () => {
    const llamadas: string[] = [];
    const f = (async (url: string) => { llamadas.push(String(url)); return resp(404); }) as typeof fetch;
    expect(await pedirCitasReales(f, AHORA)).toEqual([]);
    expect(llamadas.some((u) => u.includes('/citas'))).toBe(false);
  });
  it('si la API falla (red, 500 o forma rara): lista vacía, nunca lanza', async () => {
    const ok = (citas: unknown, st = 200) => (async (url: string) => String(url).endsWith('/sesion/demo') ? resp(200) : resp(st, citas)) as typeof fetch;
    expect(await pedirCitasReales((async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch)).toEqual([]);
    expect(await pedirCitasReales(ok({}, 500))).toEqual([]);
    expect(await pedirCitasReales(ok({ citas: [{ raro: 1 }] }))).toEqual([]);
  });
  it('si tarda más del límite: lista vacía y corta la petición', async () => {
    let cortada = false;
    const f = ((_u: string, init?: RequestInit) => new Promise<Response>(() => { init?.signal?.addEventListener('abort', () => { cortada = true; }); })) as typeof fetch;
    expect(await pedirCitasReales(f, AHORA, 30)).toEqual([]);
    expect(cortada).toBe(true);
  });
});

const api = (citas: CitaAgenda[]) => (async (url: string) => String(url).endsWith('/sesion/demo') ? resp(200) : resp(200, { citas })) as typeof fetch;

describe('traerCitasReales', () => {
  it('anota en el histórico la cita nueva de hoy, vía tu página', async () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    expect(await traerCitasReales(d, api([real()]), AHORA)).toBe(1);
    expect(cambios()[0]).toMatchObject({ que: 'Cita nueva · Ana', via: 'pagina' });
  });
  it('las de días pasados entran a la agenda pero no llenan el histórico', async () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    const ayer = new Date(2026, 11, 12, 12, 0);
    const n = await traerCitasReales(d, api([real({ inicio: ayer.toISOString(), fin: new Date(ayer.getTime() + 30 * 60_000).toISOString() })]), AHORA);
    expect(n).toBe(1);
    expect(cambios()).toHaveLength(0);
  });
  it('con la API caída se queda solo con el ejemplo', async () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    const antes = d.citas.length;
    expect(await traerCitasReales(d, (async () => { throw new Error('x'); }) as typeof fetch, AHORA)).toBe(0);
    expect(d.citas.length).toBe(antes);
  });
});

describe('bloque de la agenda', () => {
  it('la cita de la página lleva "tu página" para pintar Nueva · desde tu página; las de ejemplo no', () => {
    const d = crearDatos('el-guero-barberia', AHORA);
    const [c] = mezclarCitas(d, [real()]);
    expect(bloque(d, c!).origen).toBe(DESDE_TU_PAGINA);
    expect(bloque(d, d.citas.find((x) => !x.id.startsWith('real-'))!).origen).toBeUndefined();
  });
});
