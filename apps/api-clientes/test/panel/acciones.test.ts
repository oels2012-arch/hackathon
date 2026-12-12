// T-108 · Acciones del dueño que pide el panel: mover/reagendar, registrar venta, agregar cliente y sillas.
// Lógica crítica (dinero, permisos, datos de clientes): base local PGlite con RLS real y reloj fijo (viernes 11 dic, 12:00 CDMX).
// Sin sesión → 401 en las 7 rutas nuevas: lo cubre el recorrido de LISTA_RUTAS en aislamiento.test.ts.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  CitaEnLugarEsquema, CitaMovidaEsquema, ClienteAgregadoEsquema, ErrorApiEsquema, LugarPanelEsquema, PanelInicioEsquema,
  PanelLugaresEsquema, PanelVentasEsquema, VentaRegistradaEsquema,
} from '@deskathon/shared';
import {
  montar, get, post, ORIGEN, type Montaje, A, B, HOY, MANANA, TONO, MEMO, CORTE, BARBA, CARLOS, LUIS, CITA,
  B_CITA, B_CLIENTE, B_PERSONA,
} from './ayuda';

const mx = (dia: string, hhmm: string) => `${dia}T${hhmm}:00-06:00`;
const iso = (s: string) => new Date(s).toISOString();

async function error(r: Response, estado: number, codigo: string) {
  expect(r.status).toBe(estado);
  const e = ErrorApiEsquema.parse(await r.json()).error;
  expect(e.codigo).toBe(codigo);
  return e;
}
const patch = (m: Montaje, ruta: string, cuerpo: unknown, negocio = A) =>
  m.sesion(negocio).then((cookie) => m.pedir(ruta, {
    method: 'PATCH', headers: { cookie, origin: ORIGEN, 'content-type': 'application/json' }, body: JSON.stringify(cuerpo),
  }));

/** Quién hace qué en A (la ayuda común no lo trae): Toño corta; Memo corta y hace barba. */
async function montarConServicios(): Promise<Montaje> {
  const m = await montar();
  await m.comoDueno(`INSERT INTO persona_servicio (negocio_id, persona_id, servicio_id) VALUES
    ('${A}', '${TONO}', '${CORTE}'), ('${A}', '${MEMO}', '${CORTE}'), ('${A}', '${MEMO}', '${BARBA}')`);
  return m;
}

// ── 1. Mover / reagendar ──────────────────────────────────────────────────────────────────────────────────────
describe('mover / reagendar cita', () => {
  let m: Montaje;
  const ponerPlan = (plan: string) => m.comoDueno(
    `INSERT INTO plan_negocio (negocio_id, plan) VALUES ($1, $2) ON CONFLICT (negocio_id) DO UPDATE SET plan = excluded.plan, estado = 'activa', prueba_hasta = NULL`, [A, plan]);
  // Con plan de paga la lista de espera es automática (T-111); el caso Gratis va al final.
  beforeAll(async () => { m = await montarConServicios(); await ponerPlan('pro'); });
  afterAll(async () => { await m.b.cerrar(); });

  const fila = async (id: string) => (await m.comoDueno<{
    estado: string; persona_id: string; inicio: Date; fin: Date; token_cancelar: string; reagendada_a: string | null; cancelada_por: string | null;
  }>(`SELECT estado, persona_id, inicio, fin, token_cancelar, reagendada_a, cancelada_por FROM cita WHERE id = '${id}'`))[0]!;

  let nueva = '';
  it('a una hora libre: 200, la vieja queda cancelada (reagendada) y la nueva hereda la liga del cliente', async () => {
    const antes = await fila(CITA.hoyFutura);
    const r = await post(m, `/panel/citas/${CITA.hoyFutura}/mover`, { inicio: mx(HOY, '17:00') });
    expect(r.status).toBe(200);
    const b = CitaMovidaEsquema.parse(await r.json());
    nueva = b.cita.id;
    expect(nueva).not.toBe(CITA.hoyFutura);
    expect(b.cita.inicio).toBe(iso(mx(HOY, '17:00')));
    expect(b.cita.fin).toBe(iso(mx(HOY, '17:30'))); // duración del servicio (Corte, 30 min)
    expect(b.cita.persona).toEqual({ id: TONO, nombre: 'Toño' });
    expect(b.cita.cliente).toEqual({ id: LUIS, nombre: 'Luis Ortega' });
    expect(b.antes).toEqual({ id: CITA.hoyFutura, inicio: iso(mx(HOY, '16:00')), fin: iso(mx(HOY, '16:30')), persona_id: TONO });
    expect(b.aviso_lista_espera).toBe(true);

    const vieja = await fila(CITA.hoyFutura);
    expect(vieja).toMatchObject({ estado: 'cancelada', cancelada_por: 'dueno', reagendada_a: nueva });
    expect(vieja.token_cancelar).not.toBe(antes.token_cancelar);
    expect((await fila(nueva)).token_cancelar).toBe(antes.token_cancelar);
  });

  it('avisa al llenahuecos igual que al cancelar: hueco de la hora vieja + aviso a interno (en segundo plano)', async () => {
    await m.ec.esperar();
    const huecos = await m.comoDueno<{ persona_id: string; inicio: Date }>(
      `SELECT persona_id, inicio FROM hueco WHERE cita_cancelada_id = '${CITA.hoyFutura}'`);
    expect(huecos).toHaveLength(1);
    expect(huecos[0]!.persona_id).toBe(TONO);
    expect(new Date(huecos[0]!.inicio).toISOString()).toBe(iso(mx(HOY, '16:00')));
    expect(m.puertos.avisoInterno.eventos.some((e) => e.tipo === 'cita_cancelada' && (e.datos as { cita_id?: string }).cita_id === CITA.hoyFutura)).toBe(true);
  });

  it('la agenda del panel muestra solo la nueva; cancelaciones no cuenta la reagendada', async () => {
    const agenda = await (await get(m, '/panel/agenda?periodo=hoy')).json() as { citas: { id: string }[] };
    expect(agenda.citas.map((x) => x.id)).toContain(nueva);
    expect(agenda.citas.map((x) => x.id)).not.toContain(CITA.hoyFutura);
    const canc = await (await get(m, '/panel/datos?consulta=cancelaciones&periodo=hoy')).json() as { total: number };
    expect(canc.total).toBe(1); // solo hoyCancelada de la semilla
  });

  it('a una hora OCUPADA: 409 CONFLICTO y no cambia nada (todo o nada)', async () => {
    // mañana 10:00 Toño ya tiene a Carlos.
    const e = await error(await post(m, `/panel/citas/${nueva}/mover`, { inicio: mx(MANANA, '10:00') }), 409, 'CONFLICTO');
    expect(e.mensaje).toBe('Esa hora ya se ocupó. Elige otra.');
    const n = await fila(nueva);
    expect(n.estado).toBe('confirmada');
    expect(n.reagendada_a).toBeNull();
    expect(new Date(n.inicio).toISOString()).toBe(iso(mx(HOY, '17:00')));
    expect(await m.comoDueno(`SELECT 1 FROM cita WHERE inicio = '${mx(MANANA, '10:00')}' AND cliente_id = '${LUIS}'`)).toEqual([]);
  });

  it('cambiar de persona a la misma hora funciona; a quien no hace el servicio → 400', async () => {
    const r = await post(m, `/panel/citas/${nueva}/mover`, { persona_id: MEMO });
    expect(r.status).toBe(200);
    const b = CitaMovidaEsquema.parse(await r.json());
    expect(b.cita.persona.id).toBe(MEMO);
    expect(b.cita.inicio).toBe(iso(mx(HOY, '17:00')));
    nueva = b.cita.id;
    // Barba solo la hace Memo: la cita de barba de hoy (cancelada) no sirve; se arma una confirmada de barba.
    const barba = 'c0050000-0000-4000-8000-0000000000e1';
    await m.comoDueno(`INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, precio_centavos)
      VALUES ('${barba}', '${A}', '${MEMO}', '${BARBA}', '${CARLOS}', '${mx(MANANA, '12:00')}', '${mx(MANANA, '12:20')}', 10000)`);
    const e = await error(await post(m, `/panel/citas/${barba}/mover`, { persona_id: TONO }), 400, 'DATOS_INVALIDOS');
    expect(e.mensaje).toBe('Esa persona no hace ese servicio.');
  });

  it('misma persona y el nuevo rango pisa el viejo: se mueve pero NO avisa a la lista de espera', async () => {
    const r = await post(m, `/panel/citas/${nueva}/mover`, { inicio: mx(HOY, '17:15') });
    const b = CitaMovidaEsquema.parse(await r.json());
    expect(b.aviso_lista_espera).toBe(false);
    nueva = b.cita.id;
  });

  it('plan Gratis: libera la hora vieja pero NO promete aviso a la lista de espera (no es automática)', async () => {
    await ponerPlan('gratis');
    try {
      const r = await post(m, `/panel/citas/${nueva}/mover`, { inicio: mx(HOY, '18:30') });
      expect(r.status).toBe(200);
      const b = CitaMovidaEsquema.parse(await r.json());
      expect(b.aviso_lista_espera).toBe(false);
      // Se regresa a las 17:15 para que las pruebas que siguen partan de la misma cita.
      const de = CitaMovidaEsquema.parse(await (await post(m, `/panel/citas/${b.cita.id}/mover`, { inicio: mx(HOY, '17:15') })).json());
      nueva = de.cita.id;
    } finally {
      await ponerPlan('pro');
    }
  });

  it('reglas de crear: fuera de horario, hora pasada, sin cambio y cuerpo vacío → 400', async () => {
    await error(await post(m, `/panel/citas/${nueva}/mover`, { inicio: mx(HOY, '19:45') }), 400, 'DATOS_INVALIDOS'); // termina 20:15
    await error(await post(m, `/panel/citas/${nueva}/mover`, { inicio: mx(HOY, '11:00') }), 400, 'DATOS_INVALIDOS'); // ya pasó
    await error(await post(m, `/panel/citas/${nueva}/mover`, { inicio: mx(HOY, '17:15') }), 400, 'DATOS_INVALIDOS'); // sin cambio
    await error(await post(m, `/panel/citas/${nueva}/mover`, {}), 400, 'DATOS_INVALIDOS');
    await error(await post(m, `/panel/citas/${nueva}/mover`, { inicio: '2026-12-11 17:00' }), 400, 'DATOS_INVALIDOS');
  });

  it('cita cancelada o ya empezada → 409; inexistente → 404', async () => {
    await error(await post(m, `/panel/citas/${CITA.hoyCancelada}/mover`, { inicio: mx(MANANA, '15:00') }), 409, 'CONFLICTO');
    await error(await post(m, `/panel/citas/${CITA.hoyPorMarcar}/mover`, { inicio: mx(MANANA, '15:00') }), 409, 'CONFLICTO');
    await error(await post(m, '/panel/citas/c0050000-0000-4000-8000-0000000000ff/mover', { inicio: mx(MANANA, '15:00') }), 404, 'NO_ENCONTRADO');
  });

  it('dos citas movidas a la vez al mismo hueco: una gana, la otra 409 (la exclusión decide)', async () => {
    const [x, y] = ['c0050000-0000-4000-8000-0000000000e2', 'c0050000-0000-4000-8000-0000000000e3'];
    await m.comoDueno(`INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, precio_centavos) VALUES
      ('${x}', '${A}', '${TONO}', '${CORTE}', '${CARLOS}', '${mx(MANANA, '13:00')}', '${mx(MANANA, '13:30')}', 15000),
      ('${y}', '${A}', '${TONO}', '${CORTE}', '${LUIS}',   '${mx(MANANA, '14:00')}', '${mx(MANANA, '14:30')}', 15000)`);
    const rs = await Promise.all([x, y].map((id) => post(m, `/panel/citas/${id}/mover`, { inicio: mx(MANANA, '16:00') })));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    const vivas = await m.comoDueno(`SELECT 1 FROM cita WHERE persona_id = '${TONO}' AND estado = 'confirmada' AND inicio = '${mx(MANANA, '16:00')}'`);
    expect(vivas).toHaveLength(1);
  });

  it('aislamiento: A no puede mover la cita de B (404) y la de B no cambia', async () => {
    await error(await post(m, `/panel/citas/${B_CITA}/mover`, { inicio: mx(MANANA, '15:00') }), 404, 'NO_ENCONTRADO');
    expect((await fila(B_CITA)).estado).toBe('confirmada');
    expect(new Date((await fila(B_CITA)).inicio).toISOString()).toBe(iso(mx(HOY, '09:00')));
  });
});

// ── 2. Registrar venta ────────────────────────────────────────────────────────────────────────────────────────
describe('registrar venta (centavos enteros, MXN)', () => {
  let m: Montaje;
  beforeAll(async () => { m = await montarConServicios(); });
  afterAll(async () => { await m.b.cerrar(); });

  const vendidoHoy = async (negocio = A) => PanelInicioEsquema.parse(await (await get(m, '/panel/inicio', negocio)).json()).vendido_hoy_centavos;
  const nVentas = async () => Number((await m.comoDueno<{ n: number }>('SELECT count(*)::int AS n FROM venta'))[0]!.n);

  it('marcar atendida crea su venta automática con el precio de la cita (las ventas salen de la tabla venta)', async () => {
    const auto = await m.comoDueno<{ monto_centavos: number; origen: string }>(
      `SELECT monto_centavos, origen FROM venta WHERE cita_id = '${CITA.hoyAtendida}'`);
    expect(auto).toEqual([{ monto_centavos: 15000, origen: 'cita' }]);
  });

  it('venta suelta: guarda los centavos EXACTOS y suma a lo vendido hoy', async () => {
    const antes = await vendidoHoy();
    const r = await post(m, '/panel/ventas', { monto_centavos: 15050, cliente_id: CARLOS, persona_id: TONO });
    expect(r.status).toBe(201);
    const b = VentaRegistradaEsquema.parse(await r.json());
    expect(b.venta).toMatchObject({ monto_centavos: 15050, moneda: 'MXN', origen: 'manual', cita_id: null,
      cliente: { id: CARLOS, nombre: 'Carlos Mendoza' }, persona: { id: TONO, nombre: 'Toño' }, servicio: null });
    expect(b.vendido_hoy_centavos).toBe(antes + 15050);
    expect(await vendidoHoy()).toBe(antes + 15050);
    const [g] = await m.comoDueno<{ monto_centavos: number; tipo: string }>(
      `SELECT monto_centavos, pg_typeof(monto_centavos)::text AS tipo FROM venta WHERE id = '${b.venta.id}'`);
    expect(g).toEqual({ monto_centavos: 15050, tipo: 'integer' });
  });

  it.each([
    ['cero', 0], ['negativo', -100], ['con decimales', 150.5], ['decimales raros', 15000.000001], ['en texto', '15000'],
    ['arriba del tope ($50,000)', 5_000_001], ['enorme', 1e21], ['nulo', null],
  ])('monto %s → 400 y no se guarda nada', async (_n, monto) => {
    const antes = await nVentas();
    await error(await post(m, '/panel/ventas', { monto_centavos: monto }), 400, 'DATOS_INVALIDOS');
    expect(await nVentas()).toBe(antes);
  });

  it('otra moneda → 400', async () => {
    await error(await post(m, '/panel/ventas', { monto_centavos: 1000, moneda: 'USD' }), 400, 'DATOS_INVALIDOS');
  });

  it('el tope también lo cuida la base (CHECK), aunque alguien se salte la API', async () => {
    await expect(m.comoDueno(`INSERT INTO venta (negocio_id, monto_centavos, fecha, origen) VALUES ('${A}', 5000001, now(), 'manual')`)).rejects.toThrow();
    await expect(m.comoDueno(`INSERT INTO venta (negocio_id, monto_centavos, fecha, origen) VALUES ('${A}', 0, now(), 'manual')`)).rejects.toThrow();
  });

  it('ligada a una cita que ya empezó: la cita pasa a atendida (con bitácora) y la venta lleva el monto dicho', async () => {
    const r = await post(m, '/panel/ventas', { monto_centavos: 17500, cita_id: CITA.hoyPorMarcar });
    expect(r.status).toBe(201);
    const b = VentaRegistradaEsquema.parse(await r.json());
    expect(b.venta).toMatchObject({ monto_centavos: 17500, cita_id: CITA.hoyPorMarcar, persona: { id: TONO }, servicio: { id: CORTE } });
    const [c] = await m.comoDueno<{ estado: string }>(`SELECT estado FROM cita WHERE id = '${CITA.hoyPorMarcar}'`);
    expect(c!.estado).toBe('atendida');
    expect(await m.comoDueno(`SELECT de_estado, a_estado FROM cita_marca WHERE cita_id = '${CITA.hoyPorMarcar}'`))
      .toEqual([{ de_estado: 'confirmada', a_estado: 'atendida' }]);
    expect(await m.comoDueno(`SELECT monto_centavos FROM venta WHERE cita_id = '${CITA.hoyPorMarcar}'`)).toEqual([{ monto_centavos: 17500 }]);
  });

  it('la misma cita otra vez → 409 (no se cobra dos veces)', async () => {
    const e = await error(await post(m, '/panel/ventas', { monto_centavos: 17500, cita_id: CITA.hoyPorMarcar }), 409, 'CONFLICTO');
    expect(e.mensaje).toBe('Esa cita ya tiene su venta registrada.');
  });

  it('cita ya atendida con venta automática: el monto dicho la reemplaza (no se suma doble)', async () => {
    const antes = await vendidoHoy();
    const r = await post(m, '/panel/ventas', { monto_centavos: 20000, cita_id: CITA.hoyAtendida });
    expect(r.status).toBe(201);
    expect(await m.comoDueno(`SELECT monto_centavos, origen FROM venta WHERE cita_id = '${CITA.hoyAtendida}'`))
      .toEqual([{ monto_centavos: 20000, origen: 'manual' }]);
    expect(await vendidoHoy()).toBe(antes + 5000);
  });

  it('cita futura o cancelada → 409; con cita no se mandan cliente/persona/servicio → 400', async () => {
    await error(await post(m, '/panel/ventas', { monto_centavos: 1000, cita_id: CITA.mananaCarlos }), 409, 'CONFLICTO');
    await error(await post(m, '/panel/ventas', { monto_centavos: 1000, cita_id: CITA.hoyCancelada }), 409, 'CONFLICTO');
    await error(await post(m, '/panel/ventas', { monto_centavos: 1000, cita_id: CITA.ayerNoVino, persona_id: TONO }), 400, 'DATOS_INVALIDOS');
  });

  it('misma llave dos veces (doble clic): una sola venta, la segunda responde 200 con nuevo=false', async () => {
    const llave = '7e5a0000-0000-4000-8000-000000000001';
    const antes = await nVentas();
    const rs = await Promise.all([1, 2, 3].map(() => post(m, '/panel/ventas', { monto_centavos: 9900, llave })));
    const cuerpos = await Promise.all(rs.map(async (r) => VentaRegistradaEsquema.parse(await r.json())));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(cuerpos.map((x) => x.venta.id)).size).toBe(1);
    expect(await nVentas()).toBe(antes + 1);
  });

  it('GET /panel/ventas incluye las sueltas en el total sin inventar persona/servicio', async () => {
    const v = PanelVentasEsquema.parse(await (await get(m, '/panel/ventas?periodo=hoy')).json());
    const sumado = await m.comoDueno<{ s: number }>(`SELECT sum(monto_centavos)::int AS s FROM venta
      WHERE negocio_id = '${A}' AND fecha >= '${mx(HOY, '00:00')}' AND fecha < '${mx(MANANA, '00:00')}'`);
    expect(v.total_centavos).toBe(Number(sumado[0]!.s));
    expect(v.por_persona.every((p) => p.persona.id)).toBe(true);
  });

  it('aislamiento: A no cobra citas ni clientes de B; B no ve las ventas de A', async () => {
    const vendidoB = await vendidoHoy(B);
    await error(await post(m, '/panel/ventas', { monto_centavos: 1000, cita_id: B_CITA }), 404, 'NO_ENCONTRADO');
    await error(await post(m, '/panel/ventas', { monto_centavos: 1000, cliente_id: B_CLIENTE }), 404, 'NO_ENCONTRADO');
    await error(await post(m, '/panel/ventas', { monto_centavos: 1000, persona_id: B_PERSONA }), 404, 'NO_ENCONTRADO');
    const [cb] = await m.comoDueno<{ estado: string }>(`SELECT estado FROM cita WHERE id = '${B_CITA}'`);
    expect(cb!.estado).toBe('confirmada');
    expect(await vendidoHoy(B)).toBe(vendidoB);
    // B registra la suya y A no la ve (RLS en venta).
    await post(m, '/panel/ventas', { monto_centavos: 777 }, B);
    const desdeA = await m.b.sql.transaction((tx) => [
      tx`select set_config('app.negocio_id', ${A}, true)`, tx`select monto_centavos from venta where monto_centavos = 777`,
    ]);
    expect(desdeA[1]).toEqual([]);
  });
});

// ── 3. Agregar cliente directo ──────────────────────────────────────────────────────────────────────────────────
describe('agregar cliente directo', () => {
  let m: Montaje;
  beforeAll(async () => { m = await montar(); });
  afterAll(async () => { await m.b.cerrar(); });

  const clientesA = async () => Number((await m.comoDueno<{ n: number }>(`SELECT count(*)::int AS n FROM cliente WHERE negocio_id = '${A}'`))[0]!.n);

  it('nuevo: 201 con el teléfono normalizado como en reservas (10 dígitos)', async () => {
    const r = await post(m, '/panel/clientes', { nombre: '  Ana Ruiz ', telefono: '+52 1 (33) 1234-5699' });
    expect(r.status).toBe(201);
    const b = ClienteAgregadoEsquema.parse(await r.json());
    expect(b).toMatchObject({ nuevo: true, cliente: { nombre: 'Ana Ruiz', telefono: '3312345699' } });
  });

  it('teléfono que ya existe escrito en otro formato: regresa el mismo, sin duplicar ni cambiarle el nombre', async () => {
    const antes = await clientesA();
    const r = await post(m, '/panel/clientes', { nombre: 'Carlitos', telefono: '+52 33 1234 5601' });
    expect(r.status).toBe(200);
    expect(ClienteAgregadoEsquema.parse(await r.json())).toEqual({
      nuevo: false, cliente: { id: CARLOS, nombre: 'Carlos Mendoza', telefono: '3312345601' },
    });
    expect(await clientesA()).toBe(antes);
  });

  it('un cliente guardado con +52 y espacios también se encuentra con 10 dígitos', async () => {
    await m.comoDueno(`INSERT INTO cliente (id, negocio_id, nombre, telefono) VALUES
      ('60050000-0000-4000-8000-0000000000f1', '${A}', 'Pepe Viejo', '+52 33 9999 0001')`);
    const b = ClienteAgregadoEsquema.parse(await (await post(m, '/panel/clientes', { nombre: 'Pepe', telefono: '33-9999-0001' })).json());
    expect(b).toEqual({ nuevo: false, cliente: { id: '60050000-0000-4000-8000-0000000000f1', nombre: 'Pepe Viejo', telefono: '+52 33 9999 0001' } });
  });

  it('tres clics a la vez con el mismo teléfono nuevo: un solo cliente', async () => {
    const antes = await clientesA();
    const rs = await Promise.all([1, 2, 3].map(() => post(m, '/panel/clientes', { nombre: 'Doble', telefono: '3355550000' })));
    const ids = new Set(await Promise.all(rs.map(async (r) => ClienteAgregadoEsquema.parse(await r.json()).cliente.id)));
    expect(ids.size).toBe(1);
    expect(await clientesA()).toBe(antes + 1);
  });

  it('teléfono inválido o sin nombre → 400', async () => {
    await error(await post(m, '/panel/clientes', { nombre: 'X', telefono: '12345' }), 400, 'DATOS_INVALIDOS');
    await error(await post(m, '/panel/clientes', { nombre: '  ', telefono: '3312345600' }), 400, 'DATOS_INVALIDOS');
  });

  it('aislamiento: el teléfono de un cliente de B crea uno NUEVO en A y no revela ni toca al de B', async () => {
    const r = await post(m, '/panel/clientes', { nombre: 'Homónimo', telefono: '5500000001' });
    expect(r.status).toBe(201);
    const b = ClienteAgregadoEsquema.parse(await r.json());
    expect(b.cliente.id).not.toBe(B_CLIENTE);
    expect(b.cliente.nombre).toBe('Homónimo');
    const [cb] = await m.comoDueno<{ negocio_id: string; nombre: string }>(`SELECT negocio_id, nombre FROM cliente WHERE id = '${B_CLIENTE}'`);
    expect(cb).toEqual({ negocio_id: B, nombre: 'Cliente Secreto' });
  });
});

// ── 4. Sillas del local ─────────────────────────────────────────────────────────────────────────────────────────
describe('sillas del local (mapa)', () => {
  let m: Montaje;
  beforeAll(async () => {
    m = await montarConServicios();
    // Ahora son las 12:00. Memo atiende de 11:50 a 12:20; Toño tiene cita a las 12:30 (≤ 45 min → reservado).
    await m.comoDueno(`INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, precio_centavos) VALUES
      ('c0050000-0000-4000-8000-0000000000f1', '${A}', '${MEMO}', '${CORTE}', '${CARLOS}', '${mx(HOY, '11:50')}', '${mx(HOY, '12:20')}', 15000),
      ('c0050000-0000-4000-8000-0000000000f2', '${A}', '${TONO}', '${CORTE}', '${CARLOS}', '${mx(HOY, '12:30')}', '${mx(HOY, '13:00')}', 15000)`);
  });
  afterAll(async () => { await m.b.cerrar(); });

  const sillas: Record<string, string> = {};
  it('crear: 201 con persona y posición en el mapa', async () => {
    for (const [nombre, persona, x] of [['Silla 1', TONO, 0.25], ['Silla 2', MEMO, 0.5], ['Silla 3', null, 0.75]] as const) {
      const r = await post(m, '/panel/lugares', { nombre, persona_id: persona, x, y: 0.3 });
      expect(r.status).toBe(201);
      const l = LugarPanelEsquema.parse(await r.json());
      expect(l).toMatchObject({ nombre, x, activo: true, persona: persona ? { id: persona } : null });
      sillas[nombre] = l.id;
    }
  });

  it('listar: estado de ahora por silla (ocupado / reservado / libre)', async () => {
    const { lugares } = PanelLugaresEsquema.parse(await (await get(m, '/panel/lugares')).json());
    const por = Object.fromEntries(lugares.map((l) => [l.nombre, l]));
    expect(por['Silla 2']).toMatchObject({ estado: 'ocupado', hasta: iso(mx(HOY, '12:20')) });
    expect(por['Silla 1']).toMatchObject({ estado: 'reservado', proxima: iso(mx(HOY, '12:30')) });
    expect(por['Silla 3']).toMatchObject({ estado: 'libre', hasta: null, proxima: null });
  });

  it('renombrar y cambiar de persona; nombre repetido → 409; vacío → 400', async () => {
    const r = await patch(m, `/panel/lugares/${sillas['Silla 3']}`, { nombre: 'Silla de la ventana', persona_id: TONO });
    expect(r.status).toBe(200);
    expect(LugarPanelEsquema.parse(await r.json())).toMatchObject({ nombre: 'Silla de la ventana', persona: { id: TONO, nombre: 'Toño' } });
    await error(await patch(m, `/panel/lugares/${sillas['Silla 3']}`, { nombre: 'Silla 1' }), 409, 'CONFLICTO');
    await error(await patch(m, `/panel/lugares/${sillas['Silla 3']}`, {}), 400, 'DATOS_INVALIDOS');
    await error(await patch(m, `/panel/lugares/${sillas['Silla 3']}`, { x: 1.5 }), 400, 'DATOS_INVALIDOS');
  });

  it('asignar una cita a una silla; otra encimada en la misma silla → 409; quitarla con null', async () => {
    const r = await post(m, `/panel/citas/${CITA.hoyFutura}/lugar`, { lugar_id: sillas['Silla 1'] });
    expect(r.status).toBe(200);
    expect(CitaEnLugarEsquema.parse(await r.json())).toEqual({ id: CITA.hoyFutura, lugar: { id: sillas['Silla 1'], nombre: 'Silla 1' } });
    // Memo a las 16:10 en la misma silla 1 → choca con la de Toño (16:00–16:30).
    const otra = 'c0050000-0000-4000-8000-0000000000f3';
    await m.comoDueno(`INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, precio_centavos)
      VALUES ('${otra}', '${A}', '${MEMO}', '${CORTE}', '${CARLOS}', '${mx(HOY, '16:10')}', '${mx(HOY, '16:40')}', 15000)`);
    const e = await error(await post(m, `/panel/citas/${otra}/lugar`, { lugar_id: sillas['Silla 1'] }), 409, 'CONFLICTO');
    expect(e.mensaje).toBe('Esa silla ya está ocupada a esa hora.');
    const q = await post(m, `/panel/citas/${CITA.hoyFutura}/lugar`, { lugar_id: null });
    expect(CitaEnLugarEsquema.parse(await q.json()).lugar).toBeNull();
    await error(await post(m, `/panel/citas/${CITA.hoyCancelada}/lugar`, { lugar_id: sillas['Silla 1'] }), 409, 'CONFLICTO');
  });

  it('mover una cita a una hora donde su silla está ocupada → 409 (la silla también cuida traslapes)', async () => {
    const x = 'c0050000-0000-4000-8000-0000000000f4';
    await m.comoDueno(`INSERT INTO cita (id, negocio_id, persona_id, servicio_id, cliente_id, inicio, fin, precio_centavos, lugar_id) VALUES
      ('${x}', '${A}', '${TONO}', '${CORTE}', '${LUIS}', '${mx(MANANA, '15:00')}', '${mx(MANANA, '15:30')}', 15000, '${sillas['Silla 2']}'),
      ('c0050000-0000-4000-8000-0000000000f5', '${A}', '${MEMO}', '${CORTE}', '${CARLOS}', '${mx(MANANA, '17:00')}', '${mx(MANANA, '17:30')}', 15000, '${sillas['Silla 2']}')`);
    const e = await error(await post(m, `/panel/citas/${x}/mover`, { inicio: mx(MANANA, '17:00') }), 409, 'CONFLICTO');
    expect(e.mensaje).toBe('Esa silla ya está ocupada a esa hora.');
  });

  it('apagar una silla: sigue en la lista (activo=false) y ya no acepta citas', async () => {
    const r = await patch(m, `/panel/lugares/${sillas['Silla 2']}`, { activo: false });
    expect(LugarPanelEsquema.parse(await r.json()).activo).toBe(false);
    await error(await post(m, `/panel/citas/${CITA.mananaCarlos}/lugar`, { lugar_id: sillas['Silla 2'] }), 404, 'NO_ENCONTRADO');
  });

  it('aislamiento: B no ve, no renombra ni usa las sillas de A; A no sienta citas de B ni usa personas de B', async () => {
    const deB = PanelLugaresEsquema.parse(await (await get(m, '/panel/lugares', B)).json());
    expect(deB.lugares).toEqual([]);
    await error(await patch(m, `/panel/lugares/${sillas['Silla 1']}`, { nombre: 'Hackeada' }, B), 404, 'NO_ENCONTRADO');
    await error(await post(m, `/panel/citas/${B_CITA}/lugar`, { lugar_id: sillas['Silla 1'] }, B), 404, 'NO_ENCONTRADO');
    await error(await post(m, `/panel/citas/${B_CITA}/lugar`, { lugar_id: sillas['Silla 1'] }), 404, 'NO_ENCONTRADO');
    await error(await post(m, '/panel/lugares', { nombre: 'Intrusa', persona_id: B_PERSONA }), 404, 'NO_ENCONTRADO');
    const [l] = await m.comoDueno<{ nombre: string }>(`SELECT nombre FROM lugar WHERE id = '${sillas['Silla 1']}'`);
    expect(l!.nombre).toBe('Silla 1');
  });
});
