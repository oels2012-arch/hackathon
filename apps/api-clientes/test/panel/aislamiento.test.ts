// T-030 · Aislamiento A/B en CADA ruta del panel (prueba obligatoria).
// B tiene datos propios ("Cliente Secreto", "nota secreta de B", $500): nada de eso debe salir con sesión de A,
// y nada de A debe salir con sesión de B. Ids de otro negocio → 404 igual que si no existieran.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ErrorApiEsquema, LISTA_RUTAS, PanelDatosEsquema, PanelInicioEsquema, PanelVentasEsquema } from '@deskathon/shared';
import {
  montar, get, post, type Montaje, A, B, HOY, AYER, TONO, CARLOS, CITA, B_PERSONA, B_SERVICIO, B_CLIENTE, B_CITA, ORIGEN,
} from './ayuda';

let m: Montaje;
beforeAll(async () => { m = await montar(); });
afterAll(async () => { await m.b.cerrar(); });

const SECRETOS_B = [B_PERSONA, B_SERVICIO, B_CLIENTE, B_CITA, 'Cliente Secreto', 'nota secreta', 'Masaje', '5500000001', 'Spa B'];
const SECRETOS_A = [TONO, CARLOS, CITA.hoyPorMarcar, 'Carlos', 'Toño', 'Memo', 'navaja', '3312345601', 'Barbería A'];
const sinFugas = (texto: string, secretos: string[]) => { for (const s of secretos) expect(texto).not.toContain(s); };

const LECTURAS = [
  '/panel/inicio',
  `/panel/agenda?desde=${AYER}&hasta=${HOY}`,
  '/panel/agenda?periodo=mes',
  '/panel/clientes',
  '/panel/clientes?q=e',
  '/panel/lista-espera',
  `/panel/ventas?desde=${AYER}&hasta=${HOY}`,
  '/panel/ventas?periodo=mes',
  '/panel/vistas/agenda?periodo=semana',
  '/panel/vistas/clientes',
  '/panel/vistas/lista_espera',
  '/panel/vistas/ventas?periodo=mes',
  ...['ventas', 'citas', 'clientes_nuevos', 'cancelaciones', 'ocupacion'].flatMap((c) =>
    ['dia', 'persona', 'servicio'].map((g) => `/panel/datos?consulta=${c}&periodo=mes&agrupar_por=${g}`)),
];

describe('cada ruta de lectura: A no ve a B y B no ve a A', () => {
  for (const ruta of LECTURAS) {
    it(`GET ${ruta}`, async () => {
      const ra = await get(m, ruta, A);
      expect(ra.status).toBe(200);
      sinFugas(await ra.text(), SECRETOS_B);
      const rb = await get(m, ruta, B);
      expect(rb.status).toBe(200);
      sinFugas(await rb.text(), SECRETOS_A);
    });
  }
  it('ventas e inicio de B solo cuentan lo de B', async () => {
    const vb = PanelVentasEsquema.parse(await (await get(m, `/panel/ventas?desde=${AYER}&hasta=${HOY}`, B)).json());
    expect(vb).toMatchObject({ total_centavos: 50000, citas: 1 });
    const ib = PanelInicioEsquema.parse(await (await get(m, '/panel/inicio', B)).json());
    expect(ib).toMatchObject({ citas_hoy: 1, vendido_hoy_centavos: 0, por_marcar: 1 });
  });
  it('datos de B solo cuentan lo de B', async () => {
    const datos = async (q: string) => PanelDatosEsquema.parse(await (await get(m, `/panel/datos?${q}`, B)).json());
    expect((await datos('consulta=ventas&periodo=semana')).total).toBe(50000);
    expect((await datos('consulta=citas&periodo=mes')).total).toBe(2);
    expect((await datos('consulta=clientes_nuevos&periodo=semana')).total).toBe(1);
    expect((await datos('consulta=ventas&periodo=semana&agrupar_por=persona')).serie.map((s) => s.etiqueta)).toEqual(['Otra']);
  });
});

describe('ids del otro negocio → 404 como si no existieran', () => {
  it('ficha de un cliente de B con sesión de A (y al revés)', async () => {
    const r = await get(m, `/panel/clientes/${B_CLIENTE}`, A);
    expect(r.status).toBe(404);
    sinFugas(await r.text(), SECRETOS_B);
    expect((await get(m, `/panel/clientes/${CARLOS}`, B)).status).toBe(404);
  });
  it('filtro por persona de B en agenda, ventas y vistas; persona/servicio de B en lista de espera', async () => {
    for (const ruta of [
      `/panel/agenda?periodo=hoy&persona_id=${B_PERSONA}`, `/panel/ventas?periodo=hoy&persona_id=${B_PERSONA}`,
      `/panel/vistas/agenda?persona_id=${B_PERSONA}`, `/panel/vistas/ventas?persona_id=${B_PERSONA}`, `/panel/vistas/lista_espera?persona_id=${B_PERSONA}`,
      `/panel/lista-espera?persona_id=${B_PERSONA}`, `/panel/lista-espera?servicio_id=${B_SERVICIO}`,
    ]) {
      const r = await get(m, ruta, A);
      expect(r.status).toBe(404);
      expect(ErrorApiEsquema.parse(await r.json()).error.codigo).toBe('NO_ENCONTRADO');
    }
    expect((await get(m, `/panel/agenda?periodo=hoy&persona_id=${TONO}`, B)).status).toBe(404);
  });
  it('marcar una cita de B con sesión de A: 404 y la cita no cambia', async () => {
    for (const r of ['atendida', 'no-vino']) expect((await post(m, `/panel/citas/${B_CITA}/${r}`, {}, A)).status).toBe(404);
    const [f] = await m.comoDueno<{ estado: string }>(`SELECT estado FROM cita WHERE id = '${B_CITA}'`);
    expect(f!.estado).toBe('confirmada');
    expect(await m.comoDueno(`SELECT * FROM cita_marca WHERE cita_id = '${B_CITA}'`)).toEqual([]);
  });
  it('nota a un cliente de B con sesión de A: 404 y no se escribe', async () => {
    expect((await post(m, `/panel/clientes/${B_CLIENTE}/notas`, { texto: 'hola' }, A)).status).toBe(404);
    const notas = await m.comoDueno<{ texto: string }>(`SELECT texto FROM nota_cliente WHERE cliente_id = '${B_CLIENTE}'`);
    expect(notas.map((n) => n.texto)).toEqual(['nota secreta de B']);
  });
});

describe('sin sesión: todas las rutas del panel → 401', () => {
  // /panel/preguntar (Eddy, adr/0006 la reemplaza el asistente) no tiene manejador: queda fuera de esta lista.
  const panel = LISTA_RUTAS.filter((r) => r.cajon === 'panel' && r.nombre !== 'preguntarPanel');
  it('el mapa de rutas trae las 18 del panel (11 de T-030 + 7 acciones de T-108)', () => {
    expect(panel.map((r) => r.nombre).sort()).toEqual([
      'agregarCliente', 'agregarNota', 'asignarLugar', 'crearLugar', 'editarLugar', 'marcarAtendida', 'marcarNoVino', 'moverCita',
      'panelAgenda', 'panelClientes', 'panelDatos', 'panelFicha', 'panelInicio', 'panelListaEspera', 'panelVentas', 'registrarVenta',
      'verLugares', 'vistaPanel',
    ]);
  });
  for (const r of panel) {
    it(`${r.metodo} ${r.ruta}`, async () => {
      const ruta = r.ruta.replace(':id', CARLOS).replace(':vista', 'agenda');
      const res = await m.pedir(ruta, r.metodo !== 'GET'
        ? { method: r.metodo, headers: { 'content-type': 'application/json', origin: ORIGEN }, body: '{"texto":"hola"}' }
        : {});
      expect(res.status).toBe(401);
    });
  }
  it('cookie alterada → 401', async () => {
    const cookie = (await m.sesion(A)).replace(/.$/, (x) => (x === 'A' ? 'B' : 'A'));
    expect((await m.pedir('/panel/inicio', { headers: { cookie } })).status).toBe(401);
  });
});
