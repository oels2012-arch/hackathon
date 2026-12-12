// T-030 · Vistas de solo lectura del panel (inicio, agenda, clientes + ficha, lista de espera, ventas) contra PGlite con RLS real.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  ErrorApiEsquema, PanelAgendaEsquema, PanelClientesEsquema, PanelFichaEsquema, PanelInicioEsquema, PanelListaEsperaEsquema, PanelVentasEsquema,
} from '@deskathon/shared';
import {
  montar, get, post, type Montaje, A, B, B_CLIENTE, B_PERSONA, B_SERVICIO, HOY, AYER, MANANA, TONO, MEMO, CORTE, BARBA, CARLOS, LUIS, RAFA, VIEJO, CITA,
} from './ayuda';

let m: Montaje;
beforeAll(async () => { m = await montar(); });
afterAll(async () => { await m.b.cerrar(); });

async function ok<T>(r: Response, forma: { parse(x: unknown): T }): Promise<T> {
  if (r.status !== 200) throw new Error(`${r.status} ${await r.text()}`);
  return forma.parse(await r.json());
}
async function error(r: Response, estado: number, codigo: string) {
  expect(r.status).toBe(estado);
  const e = ErrorApiEsquema.parse(await r.json()).error;
  expect(e.codigo).toBe(codigo);
  return e;
}
const local = (dia: string, hhmm: string) => new Date(`${dia}T${hhmm}:00-06:00`).toISOString();

describe('GET /panel/inicio', () => {
  it('contadores de hoy en la zona del negocio', async () => {
    const r = await ok(await get(m, '/panel/inicio'), PanelInicioEsquema);
    // hoy: por marcar, futura, atendida 09:00, atendida 00:00 (la cancelada no cuenta)
    expect(r).toMatchObject({ fecha: HOY, citas_hoy: 4, por_marcar: 1, en_espera: 0, vendido_hoy_centavos: 30000, moneda: 'MXN' });
    expect(r.frase_resumen).toBe('Hoy hay 4 citas, 1 por marcar y llevas $300.');
  });
  it('sin sesión: 401', async () => {
    await error(await m.pedir('/panel/inicio'), 401, 'NO_AUTORIZADO');
  });
});

describe('GET /panel/agenda', () => {
  it('citas del día ordenadas por hora, con por_marcar', async () => {
    const r = await ok(await get(m, `/panel/agenda?desde=${HOY}&hasta=${HOY}`), PanelAgendaEsquema);
    expect(r.citas.map((c) => c.id)).toEqual([CITA.hoy0000, CITA.hoyAtendida, CITA.hoyPorMarcar, CITA.hoyCancelada, CITA.hoyFutura]);
    expect(r.citas.find((c) => c.id === CITA.hoyPorMarcar)).toMatchObject({
      estado: 'confirmada', por_marcar: true, precio_centavos: 15000, inicio: local(HOY, '10:00'),
      cliente: { id: CARLOS, nombre: 'Carlos Mendoza' }, persona: { id: TONO, nombre: 'Toño' }, servicio: { id: CORTE, nombre: 'Corte' },
    });
    expect(r.citas.find((c) => c.id === CITA.hoyFutura)!.por_marcar).toBe(false);
    expect(r.filtros).toEqual({ desde: HOY, hasta: HOY });
    expect(r.frase_resumen).toBe('Hoy hay 4 citas; 1 por marcar.');
  });
  it('periodo=hoy es lo mismo que el rango de hoy', async () => {
    const a = await ok(await get(m, '/panel/agenda?periodo=hoy'), PanelAgendaEsquema);
    const b = await ok(await get(m, `/panel/agenda?desde=${HOY}&hasta=${HOY}`), PanelAgendaEsquema);
    expect(a).toEqual(b);
  });
  it('medianoche: la cita de ayer 23:30 no sale hoy; la de hoy 00:00 sí', async () => {
    const ayer = await ok(await get(m, `/panel/agenda?desde=${AYER}&hasta=${AYER}`), PanelAgendaEsquema);
    expect(ayer.citas.map((c) => c.id)).toContain(CITA.ayer2330);
    expect(ayer.citas.map((c) => c.id)).not.toContain(CITA.hoy0000);
  });
  it('filtro por persona y semana (lunes a domingo)', async () => {
    const r = await ok(await get(m, `/panel/agenda?periodo=semana&persona_id=${TONO}`), PanelAgendaEsquema);
    expect(r.citas.every((c) => c.persona.id === TONO)).toBe(true);
    expect(r.citas.map((c) => c.id)).toEqual([CITA.ayerTono, CITA.ayerNoVino, CITA.hoyPorMarcar, CITA.hoyFutura, CITA.mananaCarlos]);
    expect(r.filtros).toEqual({ desde: '2026-12-07', hasta: '2026-12-13', persona_id: TONO });
    expect(r.frase_resumen).toBe('Esta semana Toño tiene 5 citas; 1 por marcar.');
  });
  it('semana: el domingo 23:00 cuenta; el lunes 00:00 ya es otra semana', async () => {
    const r = await ok(await get(m, '/panel/agenda?periodo=semana'), PanelAgendaEsquema);
    expect(r.citas.map((c) => c.id)).toContain(CITA.domingoNoche);
    expect(r.citas.map((c) => c.id)).not.toContain(CITA.lunes0000);
  });
  it('mes: del 1 al 31 de diciembre', async () => {
    const r = await ok(await get(m, '/panel/agenda?periodo=mes'), PanelAgendaEsquema);
    expect(r.filtros).toEqual({ desde: '2026-12-01', hasta: '2026-12-31' });
    expect(r.citas.map((c) => c.id)).toContain(CITA.dic3);
    expect(r.citas.map((c) => c.id)).not.toContain(CITA.nov30);
  });
  it('vacío: lista vacía y frase clara', async () => {
    const r = await ok(await get(m, '/panel/agenda?desde=2027-01-04&hasta=2027-01-04'), PanelAgendaEsquema);
    expect(r.citas).toEqual([]);
    expect(r.frase_resumen).toBe('El lunes 4 de enero no hay citas.');
  });
  it('rango inválido: al revés, de más de 31 días, fecha mala o sin periodo → 400', async () => {
    const e = await error(await get(m, `/panel/agenda?desde=${HOY}&hasta=${AYER}`), 400, 'DATOS_INVALIDOS');
    expect(e.mensaje).toBe('La fecha final va antes que la inicial.');
    await error(await get(m, '/panel/agenda?desde=2026-12-01&hasta=2027-01-05'), 400, 'DATOS_INVALIDOS');
    await error(await get(m, '/panel/agenda?desde=hoy&hasta=hoy'), 400, 'DATOS_INVALIDOS');
    await error(await get(m, '/panel/agenda'), 400, 'DATOS_INVALIDOS');
    await error(await get(m, '/panel/agenda?periodo=siempre'), 400, 'DATOS_INVALIDOS');
  });
});

describe('GET /panel/clientes', () => {
  it('lista con última visita y visitas atendidas, ordenada por nombre', async () => {
    const r = await ok(await get(m, '/panel/clientes'), PanelClientesEsquema);
    expect(r.clientes.map((c) => c.nombre)).toEqual(['Carlos Mendoza', 'Luis Ortega', 'Nuevo Domingo', 'Rafa Núñez', 'Viejo Noviembre']);
    const rafa = r.clientes.find((c) => c.id === RAFA)!;
    expect(rafa.visitas).toBe(4);
    expect(rafa.ultima_visita).toBe(local(HOY, '09:00'));
    expect(r.clientes.find((c) => c.id === LUIS)!).toMatchObject({ visitas: 1, ultima_visita: local('2026-12-03', '11:00'), telefono: '3312345602' });
    expect(r.clientes.find((c) => c.id === VIEJO)!).toMatchObject({ visitas: 0, ultima_visita: null });
    expect(r.siguiente).toBeUndefined();
    expect(r.frase_resumen).toBe('5 clientes.');
  });
  it('búsqueda por nombre (sin importar mayúsculas) y por teléfono', async () => {
    expect((await ok(await get(m, '/panel/clientes?q=CAR'), PanelClientesEsquema)).clientes.map((c) => c.id)).toEqual([CARLOS]);
    expect((await ok(await get(m, '/panel/clientes?q=45602'), PanelClientesEsquema)).clientes.map((c) => c.id)).toEqual([LUIS]);
    expect((await ok(await get(m, '/panel/clientes?q=%25'), PanelClientesEsquema)).clientes).toEqual([]); // "%" no es comodín
  });
  it('el teléfono con formato se encuentra por sus dígitos', async () => {
    await m.comoDueno(`UPDATE cliente SET telefono = '+52 33 1234 5601' WHERE id = '${CARLOS}'`);
    try {
      expect((await ok(await get(m, '/panel/clientes?q=1234%205601'), PanelClientesEsquema)).clientes.map((c) => c.id)).toEqual([CARLOS]);
    } finally {
      await m.comoDueno(`UPDATE cliente SET telefono = '3312345601' WHERE id = '${CARLOS}'`);
    }
  });
  it('paginación por cursor (50 por página)', async () => {
    await m.comoDueno(`INSERT INTO cliente (negocio_id, nombre) SELECT '${A}', 'Zeta ' || lpad(g::text, 3, '0') FROM generate_series(1, 60) g`);
    try {
      const p1 = await ok(await get(m, '/panel/clientes'), PanelClientesEsquema);
      expect(p1.clientes).toHaveLength(50);
      expect(p1.siguiente).toBeTruthy();
      const p2 = await ok(await get(m, `/panel/clientes?despues=${encodeURIComponent(p1.siguiente!)}`), PanelClientesEsquema);
      expect(p2.clientes).toHaveLength(15);
      expect(p2.siguiente).toBeUndefined();
      expect(new Set([...p1.clientes, ...p2.clientes].map((c) => c.id)).size).toBe(65);
      await error(await get(m, '/panel/clientes?despues=basura'), 400, 'DATOS_INVALIDOS');
    } finally {
      await m.comoDueno(`DELETE FROM cliente WHERE nombre LIKE 'Zeta %'`);
    }
  });
});

describe('GET /panel/clientes/:id (ficha)', () => {
  it('datos, resumen, historial y notas', async () => {
    const r = await ok(await get(m, `/panel/clientes/${CARLOS}`), PanelFichaEsquema);
    expect(r.cliente).toMatchObject({ id: CARLOS, nombre: 'Carlos Mendoza', telefono: '3312345601' });
    expect(r.resumen).toEqual({
      atendidas: 2, no_vino: 0, canceladas: 0, gastado_centavos: 25000, ultima_visita: local(AYER, '11:00'), proxima_cita: local(MANANA, '10:00'),
    });
    expect(r.citas.map((c) => c.id)).toEqual([CITA.lunes0000, CITA.mananaCarlos, CITA.hoyPorMarcar, CITA.ayerMemo, CITA.nov30]); // más recientes primero
    expect(r.notas.map((n) => n.texto)).toEqual(['prefiere navaja']);
    expect(r.filtros).toEqual({ cliente_id: CARLOS });
    expect(r.frase_resumen).toBe('Carlos Mendoza vino 2 veces; la última, el jueves 10 de diciembre.');
  });
  it('cliente que no existe o id basura: 404', async () => {
    await error(await get(m, '/panel/clientes/60050000-0000-4000-8000-0000000000ff'), 404, 'NO_ENCONTRADO');
    await error(await get(m, '/panel/clientes/nada'), 404, 'NO_ENCONTRADO');
  });
});

describe('GET /panel/ventas', () => {
  it('ventas de ayer: solo atendidas, precio copiado, no vino aparte, desglose', async () => {
    const r = await ok(await get(m, `/panel/ventas?desde=${AYER}&hasta=${AYER}`), PanelVentasEsquema);
    expect(r).toMatchObject({ total_centavos: 40000, citas: 3, ticket_promedio_centavos: 13333, no_vino: 1, moneda: 'MXN' });
    expect(r.por_persona).toEqual([
      { persona: { id: MEMO, nombre: 'Memo' }, total_centavos: 25000, citas: 2, no_vino: 0 },
      { persona: { id: TONO, nombre: 'Toño' }, total_centavos: 15000, citas: 1, no_vino: 1 },
    ]);
    expect(r.por_servicio).toEqual([
      { servicio: { id: CORTE, nombre: 'Corte' }, total_centavos: 30000, citas: 2, no_vino: 1 },
      { servicio: { id: BARBA, nombre: 'Barba' }, total_centavos: 10000, citas: 1, no_vino: 0 },
    ]);
    expect(r.por_dia).toEqual([{ dia: AYER, total_centavos: 40000, citas: 3, no_vino: 1 }]);
    expect(r.frase_resumen).toBe('Ayer vendiste $400 en 3 citas; 1 no vino.');
  });
  it('hoy: la cancelada y la confirmada no suman; la de las 00:00 sí', async () => {
    expect(await ok(await get(m, '/panel/ventas?periodo=hoy'), PanelVentasEsquema)).toMatchObject({ total_centavos: 30000, citas: 2, no_vino: 0 });
  });
  it('semana y mes por periodo', async () => {
    expect(await ok(await get(m, '/panel/ventas?periodo=semana'), PanelVentasEsquema))
      .toMatchObject({ total_centavos: 70000, citas: 5, no_vino: 1, filtros: { desde: '2026-12-07', hasta: '2026-12-13' } });
    expect(await ok(await get(m, '/panel/ventas?periodo=mes'), PanelVentasEsquema)) // + la del 3 de dic; la del 30 de nov queda fuera
      .toMatchObject({ total_centavos: 85000, citas: 6, filtros: { desde: '2026-12-01', hasta: '2026-12-31' } });
  });
  it('del día y por persona: el mismo cálculo', async () => {
    const todo = await ok(await get(m, `/panel/ventas?desde=${AYER}&hasta=${HOY}`), PanelVentasEsquema);
    const tono = await ok(await get(m, `/panel/ventas?desde=${AYER}&hasta=${HOY}&persona_id=${TONO}`), PanelVentasEsquema);
    const deTono = todo.por_persona.find((p) => p.persona.id === TONO)!;
    expect({ total_centavos: tono.total_centavos, citas: tono.citas, no_vino: tono.no_vino }).toEqual({
      total_centavos: deTono.total_centavos, citas: deTono.citas, no_vino: deTono.no_vino,
    });
    expect(todo.por_dia.map((d) => d.dia)).toEqual([AYER, HOY]);
    expect(tono.frase_resumen).toBe('Del 10 al 11 de diciembre, Toño vendió $150 en 1 cita; 1 no vino.');
  });
  it('el precio que cuenta es el copiado en la cita, no el actual del servicio', async () => {
    await m.comoDueno(`UPDATE servicio SET precio_centavos = 99999 WHERE id = '${CORTE}'`);
    try {
      expect((await ok(await get(m, `/panel/ventas?desde=${AYER}&hasta=${AYER}`), PanelVentasEsquema)).total_centavos).toBe(40000);
    } finally {
      await m.comoDueno(`UPDATE servicio SET precio_centavos = 15000 WHERE id = '${CORTE}'`);
    }
  });
  it('vacío: total 0 y frase clara', async () => {
    const r = await ok(await get(m, '/panel/ventas?desde=2026-11-02&hasta=2026-11-02'), PanelVentasEsquema);
    expect(r).toMatchObject({ total_centavos: 0, citas: 0, ticket_promedio_centavos: 0, no_vino: 0, por_persona: [], por_dia: [] });
    expect(r.frase_resumen).toBe('El lunes 2 de noviembre no hay ventas todavía.');
  });
  it('rango inválido → 400', async () => {
    await error(await get(m, `/panel/ventas?desde=${HOY}&hasta=${AYER}`), 400, 'DATOS_INVALIDOS');
    await error(await get(m, '/panel/ventas?desde=2025-01-01&hasta=2026-12-11'), 400, 'DATOS_INVALIDOS');
  });
});

describe('GET /panel/lista-espera (0401, T-040)', () => {
  const LE = {
    luis: 'e0050000-0000-4000-8000-0000000000e1', //    activa, Toño, Corte, viernes 15–18
    rafa: 'e0050000-0000-4000-8000-0000000000e2', //    activa, quien sea, Barba, hasta mañana
    retirada: 'e0050000-0000-4000-8000-0000000000e3', // Carlos, retirada: no sale
    vencida: 'e0050000-0000-4000-8000-0000000000e4', //  Carlos, activa pero hasta ayer: no sale
    memo: 'e0050000-0000-4000-8000-0000000000e5', //    activa, Memo, Corte
  };
  const anotar = async () => {
    await m.comoDueno(`
      INSERT INTO lista_espera (id, negocio_id, cliente_id, servicio_id, persona_id, dias_semana, hora_desde, hora_hasta, hasta_fecha, estado, creado) VALUES
        ('${LE.luis}', '${A}', '${LUIS}', '${CORTE}', '${TONO}', '{5}', '15:00', '18:00', NULL, 'activa', '2026-12-09T10:00:00Z'),
        ('${LE.rafa}', '${A}', '${RAFA}', '${BARBA}', NULL, '{1,2,3,4,5,6}', '10:00', '12:00', '${MANANA}', 'activa', '2026-12-10T10:00:00Z'),
        ('${LE.retirada}', '${A}', '${CARLOS}', '${CORTE}', '${TONO}', '{5}', '10:00', '11:00', NULL, 'retirada', '2026-12-08T10:00:00Z'),
        ('${LE.vencida}', '${A}', '${CARLOS}', '${BARBA}', NULL, '{4}', '10:00', '11:00', '${AYER}', 'activa', '2026-12-07T10:00:00Z'),
        ('${LE.memo}', '${A}', '${CARLOS}', '${CORTE}', '${MEMO}', '{6}', '09:00', '10:00', NULL, 'activa', '2026-12-11T10:00:00Z');
      INSERT INTO lista_espera (negocio_id, cliente_id, servicio_id, dias_semana, hora_desde, hora_hasta)
        VALUES ('${B}', '${B_CLIENTE}', '${B_SERVICIO}', '{5}', '09:00', '12:00');`);
  };
  const quitar = () => m.comoDueno(`DELETE FROM lista_espera WHERE negocio_id IN ('${A}', '${B}')`);

  it('sin nadie anotado: responde vacío, no error', async () => {
    const r = await ok(await get(m, '/panel/lista-espera'), PanelListaEsperaEsquema);
    expect(r.personas).toEqual([]);
    expect(r.frase_resumen).toBe('Nadie está en lista de espera.');
  });

  describe('con gente anotada', () => {
    beforeAll(anotar);
    afterAll(quitar);

    it('devuelve solo las activas y vigentes, con cliente, servicio, persona (o quien sea), días y horas', async () => {
      const r = await ok(await get(m, '/panel/lista-espera'), PanelListaEsperaEsquema);
      expect(r.personas.map((p) => p.id)).toEqual([LE.luis, LE.rafa, LE.memo]); // por antigüedad; sin retirada ni vencida
      expect(r.personas[0]).toEqual({
        id: LE.luis, cliente: { nombre: 'Luis Ortega' }, servicio: { id: CORTE, nombre: 'Corte' }, persona: { id: TONO, nombre: 'Toño' },
        dias_semana: [5], hora_desde: '15:00', hora_hasta: '18:00', desde_cuando: '2026-12-09T10:00:00.000Z',
      });
      expect(r.personas[1]).toMatchObject({
        cliente: { nombre: 'Rafa Núñez' }, servicio: { id: BARBA, nombre: 'Barba' }, persona: null,
        dias_semana: [1, 2, 3, 4, 5, 6], hora_desde: '10:00', hora_hasta: '12:00',
      });
      expect(r.frase_resumen).toBe('3 personas en lista de espera.');
      expect(r.filtros).toEqual({});
      expect(JSON.stringify(r)).not.toMatch(/Cliente Secreto|3312345602/); // nada de B y sin teléfonos
    });
    it('filtros por persona (incluye "quien sea") y por servicio', async () => {
      const tono = await ok(await get(m, `/panel/lista-espera?persona_id=${TONO}`), PanelListaEsperaEsquema);
      expect(tono.personas.map((p) => p.id)).toEqual([LE.luis, LE.rafa]);
      expect(tono.filtros).toEqual({ persona_id: TONO });
      expect((await ok(await get(m, `/panel/lista-espera?servicio_id=${BARBA}`), PanelListaEsperaEsquema)).personas.map((p) => p.id)).toEqual([LE.rafa]);
      const ambos = await ok(await get(m, `/panel/lista-espera?persona_id=${MEMO}&servicio_id=${CORTE}`), PanelListaEsperaEsquema);
      expect(ambos.personas.map((p) => p.id)).toEqual([LE.memo]);
      expect(ambos.frase_resumen).toBe('1 persona en lista de espera.');
    });
    it('el inicio cuenta las activas en en_espera', async () => {
      expect((await ok(await get(m, '/panel/inicio'), PanelInicioEsquema)).en_espera).toBe(3);
      expect((await ok(await get(m, '/panel/inicio', B), PanelInicioEsquema)).en_espera).toBe(1);
    });
  });

  it('persona o servicio de otro negocio → 404', async () => {
    await error(await get(m, `/panel/lista-espera?persona_id=${B_PERSONA}`), 404, 'NO_ENCONTRADO');
    await error(await get(m, `/panel/lista-espera?servicio_id=${B_SERVICIO}`), 404, 'NO_ENCONTRADO');
  });
});

describe('GET /panel/vistas/:vista (mostrar_vista)', () => {
  it('agenda y ventas: sin periodo es hoy; con periodo y persona filtra', async () => {
    expect(await ok(await get(m, '/panel/vistas/agenda'), PanelAgendaEsquema)).toEqual(await ok(await get(m, '/panel/agenda?periodo=hoy'), PanelAgendaEsquema));
    const v = await ok(await get(m, `/panel/vistas/ventas?periodo=semana&persona_id=${MEMO}`), PanelVentasEsquema);
    expect(v).toMatchObject({ total_centavos: 55000, citas: 4, filtros: { desde: '2026-12-07', hasta: '2026-12-13', persona_id: MEMO } });
  });
  it('clientes (con q) y lista_espera', async () => {
    expect((await ok(await get(m, '/panel/vistas/clientes?q=rafa'), PanelClientesEsquema)).clientes.map((c) => c.id)).toEqual([RAFA]);
    expect((await ok(await get(m, '/panel/vistas/lista_espera'), PanelListaEsperaEsquema)).personas).toEqual([]);
  });
  it('vista que no se pide por ruta, o persona mala → error claro', async () => {
    await error(await get(m, '/panel/vistas/respuesta'), 404, 'NO_ENCONTRADO');
    await error(await get(m, '/panel/vistas/nada'), 404, 'NO_ENCONTRADO');
    await error(await get(m, '/panel/vistas/agenda?persona_id=x'), 400, 'DATOS_INVALIDOS');
    await error(await get(m, `/panel/vistas/agenda?persona_id=${B_PERSONA}`), 404, 'NO_ENCONTRADO');
    await error(await get(m, '/panel/vistas/agenda?periodo=siempre'), 400, 'DATOS_INVALIDOS');
  });
});

describe('las vistas no escriben', () => {
  const huella = async () => (await m.comoDueno<{ h: string }>(`
    SELECT md5(concat_ws('|',
      (SELECT string_agg(t::text, ',' ORDER BY t::text) FROM cita t),
      (SELECT string_agg(t::text, ',' ORDER BY t::text) FROM cliente t),
      (SELECT string_agg(t::text, ',' ORDER BY t::text) FROM nota_cliente t),
      (SELECT string_agg(t::text, ',' ORDER BY t::text) FROM cita_marca t))) AS h`))[0]!.h;

  it('ninguna vista cambia nada', async () => {
    const antes = await huella();
    for (const ruta of ['/panel/inicio', `/panel/agenda?desde=${HOY}&hasta=${HOY}`, '/panel/clientes', `/panel/clientes/${CARLOS}`,
      '/panel/ventas?periodo=mes', '/panel/lista-espera', '/panel/vistas/agenda', '/panel/datos?consulta=citas&periodo=mes&agrupar_por=dia']) {
      expect((await get(m, ruta)).status).toBe(200);
    }
    expect(await huella()).toBe(antes);
  });
  it('POST a una vista de lectura no existe', async () => {
    expect((await post(m, '/panel/inicio')).status).toBe(404);
    expect((await post(m, '/panel/datos')).status).toBe(404);
  });
});
