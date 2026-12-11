// T-030 · Marcar atendida / no vino y notas.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { CitaMarcadaEsquema, ErrorApiEsquema, NotaClienteEsquema, PanelFichaEsquema } from '@deskathon/shared';
import { montar, get, post, type Montaje, A, CARLOS, CITA, B_CLIENTE, B_CITA, TONO, MEMO, CORTE, LUIS } from './ayuda';

let m: Montaje;
beforeAll(async () => { m = await montar(); });
afterAll(async () => { await m.b.cerrar(); });

async function error(r: Response, estado: number, codigo: string) {
  expect(r.status).toBe(estado);
  const e = ErrorApiEsquema.parse(await r.json()).error;
  expect(e.codigo).toBe(codigo);
  return e;
}
const estado = async (id: string) => (await m.comoDueno<{ estado: string }>(`SELECT estado FROM cita WHERE id = '${id}'`))[0]?.estado;
const marcas = (id: string) => m.comoDueno<{ de_estado: string; a_estado: string; por: string }>(
  `SELECT de_estado, a_estado, por FROM cita_marca WHERE cita_id = '${id}' ORDER BY creado, id`);
/** Una cita confirmada que ya empezó (para los casos de repetir). */
async function citaPasada(id: string, horasAtras: number, persona = TONO) {
  await m.comoDueno(`INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, estado, precio_centavos)
    VALUES ('${id}', '${A}', '${persona}', '${CORTE}', '${LUIS}', now() - interval '${horasAtras} hours', now() - interval '${horasAtras} hours' + interval '30 minutes', 'confirmada', 15000)`);
  // El reloj de la API es fijo (2026-12-11 12:00 local): la cita se pone relativa a ESE reloj.
  await m.comoDueno(`UPDATE cita SET inicio = timestamptz '2026-12-11T12:00:00-06:00' - interval '${horasAtras} hours',
                                      fin = timestamptz '2026-12-11T12:00:00-06:00' - interval '${horasAtras} hours' + interval '30 minutes' WHERE id = '${id}'`);
}

describe('marcar cita', () => {
  it('confirmada que ya empezó → atendida, con bitácora', async () => {
    const r = await post(m, `/panel/citas/${CITA.hoyPorMarcar}/atendida`);
    expect(r.status).toBe(200);
    expect(CitaMarcadaEsquema.parse(await r.json())).toEqual({ id: CITA.hoyPorMarcar, estado: 'atendida', cambio: true });
    expect(await estado(CITA.hoyPorMarcar)).toBe('atendida');
    expect(await marcas(CITA.hoyPorMarcar)).toEqual([{ de_estado: 'confirmada', a_estado: 'atendida', por: 'dueno' }]);
  });
  it('repetir el botón: 200 sin cambio ni bitácora nueva', async () => {
    const r = await post(m, `/panel/citas/${CITA.hoyPorMarcar}/atendida`);
    expect(CitaMarcadaEsquema.parse(await r.json())).toEqual({ id: CITA.hoyPorMarcar, estado: 'atendida', cambio: false });
    expect(await marcas(CITA.hoyPorMarcar)).toHaveLength(1);
  });
  it('se puede corregir atendida ↔ no vino, y cada cambio deja bitácora', async () => {
    expect((await post(m, `/panel/citas/${CITA.hoyPorMarcar}/no-vino`)).status).toBe(200);
    expect(await estado(CITA.hoyPorMarcar)).toBe('no_vino');
    expect((await post(m, `/panel/citas/${CITA.hoyPorMarcar}/atendida`)).status).toBe(200);
    expect((await marcas(CITA.hoyPorMarcar)).map((x) => `${x.de_estado}>${x.a_estado}`))
      .toEqual(['confirmada>atendida', 'atendida>no_vino', 'no_vino>atendida']);
  });
  it('no hay ruta para volver a confirmada', async () => {
    expect((await post(m, `/panel/citas/${CITA.hoyPorMarcar}/confirmada`)).status).toBe(404);
  });
  it('cita futura → 409 CONFLICTO, en español, y no cambia', async () => {
    const e = await error(await post(m, `/panel/citas/${CITA.hoyFutura}/atendida`), 409, 'CONFLICTO');
    expect(e.mensaje).toBe('Esa cita todavía no empieza.');
    expect(await estado(CITA.hoyFutura)).toBe('confirmada');
    expect(await marcas(CITA.hoyFutura)).toEqual([]);
  });
  it('cita cancelada → 409 y no cambia', async () => {
    const e = await error(await post(m, `/panel/citas/${CITA.hoyCancelada}/no-vino`), 409, 'CONFLICTO');
    expect(e.mensaje).toBe('Esa cita está cancelada; no se puede marcar.');
    expect(await estado(CITA.hoyCancelada)).toBe('cancelada');
  });
  it('cita que no existe o id basura → 404', async () => {
    await error(await post(m, '/panel/citas/c0050000-0000-4000-8000-0000000000ff/atendida'), 404, 'NO_ENCONTRADO');
    await error(await post(m, '/panel/citas/basura/atendida'), 404, 'NO_ENCONTRADO');
  });
  it('DOBLE CLIC: tres marcas a la vez → un solo cambio y una sola bitácora', async () => {
    const id = 'c0050000-0000-4000-8000-0000000000d1';
    await citaPasada(id, 7);
    const rs = await Promise.all([post(m, `/panel/citas/${id}/no-vino`), post(m, `/panel/citas/${id}/no-vino`), post(m, `/panel/citas/${id}/no-vino`)]);
    const cuerpos = await Promise.all(rs.map(async (r) => { expect(r.status).toBe(200); return CitaMarcadaEsquema.parse(await r.json()); }));
    expect(cuerpos.filter((x) => x.cambio)).toHaveLength(1);
    expect(await estado(id)).toBe('no_vino');
    expect(await marcas(id)).toEqual([{ de_estado: 'confirmada', a_estado: 'no_vino', por: 'dueno' }]);
  });
  it('doble clic secuencial rápido: el segundo no cambia nada', async () => {
    const id = 'c0050000-0000-4000-8000-0000000000d3';
    await citaPasada(id, 9);
    const a = CitaMarcadaEsquema.parse(await (await post(m, `/panel/citas/${id}/atendida`)).json());
    const b = CitaMarcadaEsquema.parse(await (await post(m, `/panel/citas/${id}/atendida`)).json());
    expect([a.cambio, b.cambio]).toEqual([true, false]);
    expect(await marcas(id)).toHaveLength(1);
  });
  it('dos dispositivos con botones distintos a la vez: queda un estado coherente y cada cambio real deja bitácora', async () => {
    const id = 'c0050000-0000-4000-8000-0000000000d2';
    await citaPasada(id, 8);
    const rs = await Promise.all([post(m, `/panel/citas/${id}/atendida`), post(m, `/panel/citas/${id}/no-vino`)]);
    const cambios = (await Promise.all(rs.map(async (r) => CitaMarcadaEsquema.parse(await r.json())))).filter((x) => x.cambio).length;
    const b = await marcas(id);
    expect(b).toHaveLength(cambios);
    expect(await estado(id)).toBe(b[b.length - 1]!.a_estado);
  });
  it('marcar mueve el inicio: una por marcar menos y lo vendido sube lo que costó la cita', async () => {
    const inicio = async () => (await (await get(m, '/panel/inicio')).json()) as { por_marcar: number; vendido_hoy_centavos: number };
    const id = 'c0050000-0000-4000-8000-0000000000d4';
    await citaPasada(id, 3, MEMO); // hoy 09:00 local, Memo; hoy 09:00 ya tiene a Memo atendida pero 09:00–09:30 vs 08:30–09:00: sin choque
    const antes = await inicio();
    expect((await post(m, `/panel/citas/${id}/atendida`)).status).toBe(200);
    const despues = await inicio();
    expect(despues.por_marcar).toBe(antes.por_marcar - 1);
    expect(despues.vendido_hoy_centavos).toBe(antes.vendido_hoy_centavos + 15000);
  });
});

describe('notas', () => {
  it('se guarda con fecha del reloj y sale en la ficha (la más nueva primero)', async () => {
    const r = await post(m, `/panel/clientes/${CARLOS}/notas`, { texto: '  llega 5 min antes  ' });
    expect(r.status).toBe(201);
    const n = NotaClienteEsquema.parse(await r.json());
    expect(n.texto).toBe('llega 5 min antes');
    expect(n.creado).toBe(m.reloj.ahora().toISOString());
    const ficha = PanelFichaEsquema.parse(await (await get(m, `/panel/clientes/${CARLOS}`)).json());
    expect(ficha.notas.map((x) => x.texto)).toEqual(['llega 5 min antes', 'prefiere navaja']);
  });
  it('texto vacío, ausente o de más de 1000 → 400 con el campo', async () => {
    for (const cuerpo of [{ texto: '   ' }, { texto: 'a'.repeat(1001) }, {}]) {
      const e = await error(await post(m, `/panel/clientes/${CARLOS}/notas`, cuerpo), 400, 'DATOS_INVALIDOS');
      expect(e.campos?.[0]?.campo).toBe('texto');
    }
    expect((await post(m, `/panel/clientes/${CARLOS}/notas`, { texto: 'a'.repeat(1000) })).status).toBe(201);
  });
  it('cliente de otro negocio → 404 y no se escribe nada', async () => {
    await error(await post(m, `/panel/clientes/${B_CLIENTE}/notas`, { texto: 'intruso' }), 404, 'NO_ENCONTRADO');
    const n = await m.comoDueno<{ n: number }>(`SELECT count(*)::int AS n FROM nota_cliente WHERE texto = 'intruso'`);
    expect(n[0]!.n).toBe(0);
  });
  it('marcar la cita de B con sesión de A no la toca', async () => {
    await error(await post(m, `/panel/citas/${B_CITA}/atendida`, {}, A), 404, 'NO_ENCONTRADO');
    expect(await estado(B_CITA)).toBe('confirmada');
  });
});
