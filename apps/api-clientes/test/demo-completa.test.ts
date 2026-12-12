// T-090 · La demo completa de ¡YAKéDO! de punta a punta, en proceso y sin red (specs T-090 + backend.md §7):
// base VACÍA → El Güero nace del alta (Lector simulado) → publica → paga Pro (webhook de Stripe firmado en local) →
// Carlos reserva con Toño a las 4 → Luis se anota en la lista de espera → Carlos cancela con su liga → el dueño ve
// "Luis puede a las 4" → "Avisarle" (solo entonces sale el mensaje) → Luis acepta → agenda → atendida → ventas →
// api-interna (app REAL, PGlite propia) recibió los avisos firmados del EmisorAviso REAL y sus métricas cuadran,
// sin un solo dato personal. Lo único simulado son los puertos (IA, Archivos, Mensajes, Reloj, segundo plano).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AgendaEsquema, AvisosHuecosEsquema, CitaCreadaEsquema, DisponibilidadEsquema, ErrorApiEsquema, NegocioPublicoEsquema,
  OfertaPublicaEsquema, PanelAgendaEsquema, PanelVentasEsquema, PublicadoAltaEsquema, SiguienteAltaEsquema, VistaPorDia,
  VistaResumen, type SiguienteAlta,
} from '@deskathon/shared';
import { crearApp } from '../src/index';
import {
  crearBaseLocal, crearPuertosSimulados, IASimulada, RelojFijo, SegundoPlanoSimulado, type BaseLocal, type PuertosSimulados,
} from '../src/base/simulados';
import { EmisorAviso, transporteLocal } from '../src/base/aviso';
import { programarLectorGuero } from '../src/lector/simulado';
import { firmarComoStripe } from '../src/plan/firma';
import { totalEsperado } from '../src/plan/precios';
import { crearApp as crearInterna } from '../../api-interna/src/app';
import { crearBaseLocal as crearBaseInterna, type BaseLocal as BaseInterna } from '../../api-interna/src/base/simulados/bd-pglite';
import { Dueno, fotoJpg, post, type Mundo } from './alta/mundo';
import { entorno } from './apoyo';

// ── El mundo ─────────────────────────────────────────────────────────────────────────────────────────────────────
const ORIGEN = 'http://localhost:5173';
const WHSEC = 'whsec_demo_' + 'd'.repeat(24);
const AVISO_SECRETO = 'secreto-aviso-de-prueba-solo-tests-0123456789';
const ENV = entorno({ DEMO: '1', ORIGENES: ORIGEN, STRIPE_WEBHOOK_SECRET: WHSEC });
const ENV_INTERNA = { AVISO_SECRETO, SESSION_SECRET_INTERNO: 'secreto-sesion-interna-solo-tests-0123456789', DEMO: '1', ENTORNO: 'local' };

// Reloj fijo: el próximo viernes (al menos 2 días adelante) a las 12:00 de Guadalajara (UTC-6, sin horario de verano).
// No es una fecha escrita a mano porque las funciones SQL comparan con now() real: una fecha fija se volvería pasado.
function viernesAlMediodia(): Date {
  const hoy = new Date();
  let d = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + 2, 18));
  while (d.getUTCDay() !== 5) d = new Date(d.getTime() + 864e5);
  return d;
}
const MEDIODIA = viernesAlMediodia();
const DIA = MEDIODIA.toISOString().slice(0, 10);
const a = (hhmm: string) => new Date(`${DIA}T${hhmm}:00-06:00`).toISOString();

const CARLOS = { nombre: 'Carlos Ramírez', telefono: '3311112222' };
const LUIS = { nombre: 'Luis Pérez', telefono: '3322223333' };
const PRECIO_CORTE = 15000;

let b: BaseLocal;
let bi: BaseInterna;
let p: PuertosSimulados;
let reloj: RelojFijo;
let ec: SegundoPlanoSimulado;
let m: Mundo;
let interna: ReturnType<typeof crearInterna>;
let emisor: EmisorAviso;
/** Lo que el emisor real dejó en su bitácora (aviso_no_valido, aviso_rechazado, aviso_en_cola…). */
const bitacoraAvisos: { evento: string; datos: Record<string, unknown> }[] = [];
let fetchIntentos = 0;
const inicioMs = Date.now();

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  // R5: nada sale a internet. Si algún puerto lo intenta, se cuenta y falla.
  vi.stubGlobal('fetch', async () => { fetchIntentos++; throw new Error('red bloqueada en la demo'); });

  // R6: dos bases nuevas y separadas. Clientes SIN semillas: El Güero nace del alta (backend.md §7).
  [b, bi] = await Promise.all([crearBaseLocal({ semillas: false }), crearBaseInterna({ semillas: false })]);
  reloj = new RelojFijo(MEDIODIA);
  interna = crearInterna({ bd: bi.bd, reloj });
  emisor = new EmisorAviso({
    secreto: AVISO_SECRETO, reloj, transporte: transporteLocal({ request: (ruta, init) => interna.request(ruta, init, ENV_INTERNA) }),
    esperar: async () => {}, registrar: (evento, datos) => { bitacoraAvisos.push({ evento, datos }); },
  });
  p = crearPuertosSimulados({ sql: b.sql, reloj, ia: programarLectorGuero(new IASimulada()) });
  const app = crearApp({ ...p, avisoInterno: emisor, sqlStripe: b.sqlStripe });
  ec = new SegundoPlanoSimulado();
  m = { b, p, app, ec, pedir: async (ruta, init = {}) => app.request(ruta, init, ENV, ec) };
});
afterAll(async () => {
  await Promise.all([b?.cerrar(), bi?.cerrar()]);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ── Ayudas ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** R7: si un paso falla, el error dice cuál fue. */
async function paso<T>(n: number, nombre: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const msj = e instanceof Error ? e.message : String(e);
    throw new Error(`paso ${n}: ${nombre} → ${msj}`, { cause: e });
  }
}
/** Lee el JSON y exige el estado; si no cuadra, el mensaje lleva la respuesta. */
async function json<T = unknown>(r: Response | Promise<Response>, estado = 200): Promise<T> {
  const res = await r;
  const texto = await res.text();
  expect(res.status, texto).toBe(estado);
  return JSON.parse(texto) as T;
}
const publico = (ruta: string, cuerpo?: unknown) => m.pedir(ruta, cuerpo === undefined ? {} : post(cuerpo));

/** Responde lo que el alta pregunta (como lo haría la voz). */
const DURACION: Record<string, number> = { 'Corte': 30, 'Barba': 30, 'Corte + barba': 60 };
function respuesta(s: SiguienteAlta): Record<string, unknown> {
  const base = s.responder_con!.base;
  if (s.faltante!.tipo === 'confirmar') return base;
  switch (s.faltante!.campo) {
    case 'personas': return { ...base, personas: base.nombre === 'Barba' ? ['Beto'] : ['Todos'] };
    case 'duracion_min': return { ...base, duracion_min: DURACION[String(base.nombre)] };
    case 'horario': return { ...base, dias: [1, 2, 3, 4, 5, 6], abre: '10:00', cierra: '20:00' };
    default: throw new Error(`pregunta no esperada: ${s.faltante!.campo}`);
  }
}

/** Todo el texto de todas las tablas de interna (R9). */
async function volcarInterna(): Promise<string> {
  const tablas = await bi.pg.query<{ t: string }>(`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`);
  let todo = '';
  for (const { t } of tablas.rows) {
    const filas = await bi.pg.query<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "${t}" x`);
    todo += filas.rows.map((f) => f.j).join('\n');
  }
  return todo;
}

// ── La historia ──────────────────────────────────────────────────────────────────────────────────────────────────
describe('T-090 · demo completa: El Güero de punta a punta', () => {
  it('alta → publica → reserva → cancela → llenahuecos → atendida → ventas → interno, sin red ni datos personales en interno', async () => {
    const beto = new Dueno(m);
    let negocioId = '';

    // 1. Alta platicada desde base vacía: sube su foto, el Lector propone, se pregunta solo lo que falta.
    const { corte, tono } = await paso(1, 'alta de El Güero', async () => {
      expect((await b.pg.query<{ n: number }>('SELECT count(*)::int AS n FROM negocio')).rows[0]!.n).toBe(0);
      const inicio = await beto.empezar('El Güero', 'barberia');
      negocioId = inicio.negocio.id;
      expect(inicio.negocio.slug).toBe('el-guero');
      expect((await beto.subir('lista-precios-el-guero.jpg', fotoJpg())).status).toBe(201);
      for (let i = 0; i < 40; i++) {
        const s = SiguienteAltaEsquema.parse(await (await beto.get('/alta/siguiente')).json());
        if (s.accion === 'publicado') break;
        if (s.accion === 'publicar') { await beto.ok('/alta/publicar'); continue; }
        if (s.accion === 'avanzar') { await beto.ok(s.paso === 'clientes' ? '/alta/saltar' : '/alta/avanzar'); continue; }
        if (s.paso === 'equipo' && s.faltante!.campo === 'personas') {
          await beto.guardar('persona', { nombre: 'Beto' }, { canal: 'voz' });
          await beto.guardar('persona', { nombre: 'Toño' }, { canal: 'voz' });
          continue;
        }
        expect(s.pregunta!.pregunta).not.toMatch(/cuánto cuesta/i); // los precios salieron de la foto
        await beto.guardar(s.responder_con!.campo!, respuesta(s), { canal: 'voz' });
      }
      const pub = PublicadoAltaEsquema.parse(await beto.ok('/alta/publicar'));
      expect(pub.liga).toBe('/negocios/el-guero');
      const n = NegocioPublicoEsquema.parse(await json(publico(pub.liga)));
      expect(n.servicios.map((s) => [s.nombre, s.precio_centavos])).toEqual([['Barba', 10000], ['Corte', PRECIO_CORTE], ['Corte + barba', 22000]]);
      return { corte: n.servicios.find((s) => s.nombre === 'Corte')!, tono: n.personas.find((x) => x.nombre === 'Toño')! };
    });

    // 2. Publicado y con Pro (la lista de espera automática es de paga, T-111): el pago llega por el webhook firmado.
    await paso(2, 'publicar y pagar Pro', async () => {
      const n = NegocioPublicoEsquema.parse(await json(publico('/negocios/el-guero')));
      expect(n.personas.map((x) => x.nombre).sort()).toEqual(['Beto', 'Toño']);
      expect(n.horarios).toHaveLength(12);
      const cuerpo = JSON.stringify({ id: 'evt_demo_pro', type: 'checkout.session.completed', livemode: false, data: { object: {
        id: 'cs_test_demo', object: 'checkout.session', status: 'complete', payment_status: 'paid', amount_total: totalEsperado('pro'),
        currency: 'mxn', livemode: false, mode: 'subscription', metadata: { negocio_id: negocioId, compra: 'pro' },
        client_reference_id: negocioId, customer: 'cus_demo', subscription: 'sub_demo',
      } } });
      await json(m.pedir('/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': await firmarComoStripe(cuerpo, WHSEC) }, body: cuerpo }));
      expect((await json<{ plan: string }>(beto.get('/plan'))).plan).toBe('pro');
    });

    // 3. Carlos pide horas libres de Corte con Toño, elige las 4 pm y reserva: recibe su liga para cancelar.
    const tokenCarlos = await paso(3, 'Carlos reserva', async () => {
      const d = DisponibilidadEsquema.parse(await json(publico(`/negocios/el-guero/disponibilidad?servicio=${corte.id}&fecha=${DIA}&persona=${tono.id}`)));
      expect(d.horas.map((h) => h.inicio)).toContain(a('16:00'));
      const c = CitaCreadaEsquema.parse(await json(publico('/negocios/el-guero/citas', { servicio_id: corte.id, persona_id: tono.id, inicio: a('16:00'), ...CARLOS }), 201));
      expect(c.cita).toMatchObject({ inicio: a('16:00'), persona: { nombre: 'Toño' }, servicio: { nombre: 'Corte' }, precio_centavos: PRECIO_CORTE });
      const d2 = DisponibilidadEsquema.parse(await json(publico(`/negocios/el-guero/disponibilidad?servicio=${corte.id}&fecha=${DIA}&persona=${tono.id}`)));
      expect(d2.horas.map((h) => h.inicio)).not.toContain(a('16:00'));
      return c.token_cancelar;
    });

    // 4. Luis se anota: Corte con Toño, los viernes de 3 a 6, solo hasta hoy.
    await paso(4, 'Luis en la lista de espera', async () => {
      await json(publico('/negocios/el-guero/lista-espera', {
        servicio_id: corte.id, persona_id: tono.id, dias_semana: [5], hora_desde: '15:00', hora_hasta: '18:00', hasta_fecha: DIA, ...LUIS,
      }), 201);
    });

    // 5. Carlos cancela con su liga; la hora vuelve a estar libre. Doble clic: 409 y nada se duplica (R11).
    await paso(5, 'Carlos cancela', async () => {
      expect(await json(publico(`/citas/cancelar/${tokenCarlos}`, {}))).toEqual({ ok: true, estado: 'cancelada' });
      await ec.esperar();
      const otra = await publico(`/citas/cancelar/${tokenCarlos}`, {});
      expect(otra.status).toBe(409);
      expect(ErrorApiEsquema.parse(await otra.json()).error.codigo).toBe('CONFLICTO');
      await ec.esperar();
      const d = DisponibilidadEsquema.parse(await json(publico(`/negocios/el-guero/disponibilidad?servicio=${corte.id}&fecha=${DIA}&persona=${tono.id}`)));
      expect(d.horas.map((h) => h.inicio)).toContain(a('16:00'));
      const { rows: [h] } = await b.pg.query<{ huecos: number; ofertas: number }>(
        `SELECT (SELECT count(*)::int FROM hueco) AS huecos, (SELECT count(*)::int FROM oferta) AS ofertas`);
      expect(h).toEqual({ huecos: 1, ofertas: 1 });
    });

    // 6. El panel muestra el aviso. Regla de oro (R8): a Luis no se le ha escrito nada.
    const aviso = await paso(6, 'aviso al dueño', async () => {
      const r = AvisosHuecosEsquema.parse(await json(beto.get('/llenahuecos/avisos')));
      expect(r.no_ofrecido_por_plan).toBeUndefined(); // es Pro
      expect(r.avisos).toHaveLength(1);
      const av = r.avisos[0]!;
      expect(av).toMatchObject({ estado: 'propuesta', candidato: { nombre: 'Luis Pérez', servicio: 'Corte' }, hueco: { inicio: a('16:00'), persona: 'Toño' } });
      expect(av.texto).toMatch(/Luis/);
      expect(av.texto).toMatch(/4/);
      expect(p.mensajes.enviados).toEqual([]);
      return av;
    });

    // 7. "Avisarle": sale UN mensaje, a Luis, con su liga.
    const tokenLuis = await paso(7, 'avisarle a Luis', async () => {
      await json(beto.post(`/llenahuecos/ofertas/${aviso.id}/avisar`));
      expect(p.mensajes.enviados).toHaveLength(1);
      const msj = p.mensajes.enviados[0]!;
      expect(msj.a).toBe(LUIS.telefono);
      const liga = /\/oferta\/([A-Za-z0-9]+)/.exec(msj.texto)?.[1];
      expect(liga, msj.texto).toBeTruthy();
      return liga!;
    });

    // 8. Luis ve su oferta (solo la suya) y acepta: se crea su cita.
    await paso(8, 'Luis acepta', async () => {
      const o = OfertaPublicaEsquema.parse(await json(publico(`/ofertas/${tokenLuis}`)));
      expect(o).toMatchObject({ estado: 'enviada', inicio: a('16:00'), persona: { nombre: 'Toño' }, servicio: { nombre: 'Corte', precio_centavos: PRECIO_CORTE } });
      expect(JSON.stringify(o)).not.toMatch(/Carlos|3311112222/);
      expect(await json(publico(`/ofertas/${tokenLuis}`, { acepta: true }))).toEqual({ ok: true, estado: 'aceptada' });
      await ec.esperar();
    });

    // 9. Agenda del dueño: Luis a las 4 con Toño (llenahuecos) y la de Carlos cancelada.
    const citaLuis = await paso(9, 'agenda', async () => {
      const ag = AgendaEsquema.parse(await json(beto.get(`/citas?desde=${encodeURIComponent(a('00:00'))}&hasta=${encodeURIComponent(a('23:59'))}`)));
      const resumen = ag.citas.map((c) => [c.cliente.nombre, c.inicio, c.persona.nombre, c.estado, c.origen]);
      expect(resumen).toEqual(expect.arrayContaining([
        ['Carlos Ramírez', a('16:00'), 'Toño', 'cancelada', expect.any(String)],
        ['Luis Pérez', a('16:00'), 'Toño', 'confirmada', 'llenahuecos'],
      ]));
      expect(ag.citas).toHaveLength(2);
      const panel = PanelAgendaEsquema.parse(await json(beto.get('/panel/agenda?periodo=hoy')));
      expect(panel.citas.find((c) => c.cliente.nombre === 'Luis Pérez')).toMatchObject({ estado: 'confirmada', precio_centavos: PRECIO_CORTE });
      return ag.citas.find((c) => c.cliente.nombre === 'Luis Pérez')!;
    });

    // 10. A las 4:45 el dueño marca atendida a Luis: las ventas de hoy suben el precio del corte (día de la cita).
    await paso(10, 'atendida y ventas', async () => {
      const antes = PanelVentasEsquema.parse(await json(beto.get('/panel/ventas?periodo=hoy')));
      expect(antes.total_centavos).toBe(0);
      reloj.avanzar(4 * 3600_000 + 45 * 60_000); // 12:00 → 16:45
      expect(await json(beto.post(`/panel/citas/${citaLuis.id}/atendida`))).toEqual({ id: citaLuis.id, estado: 'atendida', cambio: true });
      const v = PanelVentasEsquema.parse(await json(beto.get('/panel/ventas?periodo=hoy')));
      expect(v).toMatchObject({ total_centavos: PRECIO_CORTE, citas: 1, no_vino: 0, moneda: 'MXN' });
      expect(v.por_persona).toEqual([expect.objectContaining({ persona: expect.objectContaining({ nombre: 'Toño' }), total_centavos: PRECIO_CORTE })]);
      expect(v.por_dia).toEqual([expect.objectContaining({ dia: DIA, total_centavos: PRECIO_CORTE })]);
    });

    // 11. Interno: los avisos firmados llegaron (ninguno rechazado ni en cola) y las métricas cuadran.
    await paso(11, 'api-interna', async () => {
      await ec.esperar();
      expect(bitacoraAvisos).toEqual([]);
      expect(await emisor.cola.pendientes()).toEqual([]);
      const tipos = (await bi.pg.query<{ tipo: string }>('SELECT tipo FROM evento ORDER BY tipo')).rows.map((r) => r.tipo);
      expect(tipos).toEqual(['cita_cancelada', 'cita_creada', 'cita_creada', 'hueco_llenado', 'negocio_registrado']);
      const sesion = await interna.request('/sesion/demo', { method: 'POST' }, ENV_INTERNA);
      expect(sesion.status).toBe(200);
      const cookie = (sesion.headers.get('set-cookie') ?? '').split(';')[0]!;
      const ver = async (ruta: string) => json(interna.request(ruta, { headers: { cookie } }, ENV_INTERNA));
      const r = VistaResumen.parse(await ver(`/metricas/resumen?desde=${DIA}&hasta=${DIA}`));
      expect(r).toMatchObject({ negocios_total: 1, negocios_nuevos: 1, citas_creadas: 2, citas_canceladas: 1, huecos_llenados: 1, dinero_recuperado_centavos: PRECIO_CORTE });
      const dias = VistaPorDia.array().parse(await ver(`/metricas/por-dia?desde=${DIA}&hasta=${DIA}`));
      expect(dias).toEqual([expect.objectContaining({ dia: DIA, dinero_recuperado_centavos: PRECIO_CORTE })]);
    });

    // R9: en toda la base interna no hay nombre ni teléfono de Carlos ni de Luis. R5: nadie intentó salir a internet.
    const texto = await volcarInterna();
    expect(texto).toContain('El Güero'); // sí está lo que debe estar (el volcado no está vacío)
    for (const prohibido of ['Carlos', 'Ramírez', CARLOS.telefono, 'Luis', 'Pérez', LUIS.telefono]) expect(texto).not.toContain(prohibido);
    expect(fetchIntentos).toBe(0);
    expect(p.ia.llamadas.map((x) => x.metodo)).toEqual(['extraer']); // la IA (simulada) solo leyó la foto
  });

  it('R10: otro negocio con su dueño no ve nada de El Güero', async () => {
    const lupita = new Dueno(m);
    await lupita.empezar('Uñas Lupita', 'unas');
    const ag = AgendaEsquema.parse(await json(lupita.get(`/citas?desde=${encodeURIComponent(a('00:00'))}&hasta=${encodeURIComponent(a('23:59'))}`)));
    expect(ag.citas).toEqual([]);
    expect(AvisosHuecosEsquema.parse(await json(lupita.get('/llenahuecos/avisos'))).avisos).toEqual([]);
    const le = await json<{ lista: unknown[] }>(lupita.get('/lista-espera'));
    expect(le.lista).toEqual([]);
    const v = PanelVentasEsquema.parse(await json(lupita.get('/panel/ventas?periodo=hoy')));
    expect(v.total_centavos).toBe(0);
    console.info(`demo T-090: ${((Date.now() - inicioMs) / 1000).toFixed(1)} s`);
  });
});
