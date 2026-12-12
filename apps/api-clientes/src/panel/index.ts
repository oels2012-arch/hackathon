/**
 * Cajón `panel/` — T-030, SOLO DATOS (adr/0006: la pregunta la resuelve el asistente; el back no interpreta ni usa IA).
 * Rutas declaradas en apps/shared/src/rutas.ts (cajon: 'panel'); formas en apps/shared/src/panel.ts.
 * Todo con sesión (`requiereSesion`) y `porNegocio` (RLS). Las vistas solo leen; solo escriben marcar cita y notas.
 * Cada ruta es UN lote de consultas: la fecha y la zona se calculan en SQL con la zona del negocio.
 */
import { Hono } from 'hono';
import {
  AgregarClienteEntradaEsquema, AsignarLugarEntradaEsquema, CrearLugarEntradaEsquema, EditarLugarEntradaEsquema,
  MoverCitaEntradaEsquema, RegistrarVentaEntradaEsquema,
  CitaMarcadaEsquema, NotaClienteEsquema, NotaEntradaEsquema, PanelClientesEntradaEsquema, PanelDatosEntradaEsquema,
  PanelFichaEntradaEsquema, PanelListaEsperaEntradaEsquema, PanelVentanaEntradaEsquema, PanelVistaEntradaEsquema,
  VistaPorRutaEsquema,
} from '@deskathon/shared';
import { FalloApi, requiereSesion, validar, validarCuerpo, validarSalida, type Entorno } from '../base';
import { idDe } from './comun';
import { verDatos } from './datos';
import { verAgenda } from './consultas/agenda';
import { verClientes } from './consultas/clientes';
import { verFicha } from './consultas/ficha';
import { verInicio } from './consultas/inicio';
import { verListaEspera } from './consultas/espera';
import { verVentas } from './consultas/ventas';
import { marcarCita } from './marcar';
import { agregarNota } from './notas';
import { moverCita } from './acciones/mover';
import { registrarVenta } from './acciones/ventas';
import { agregarCliente } from './acciones/clientes';
import { asignarLugar, crearLugar, editarLugar, verLugares } from './acciones/lugares';

export const panel = new Hono<Entorno>();
panel.use('/panel/*', requiereSesion);

const NO_CLIENTE = 'Ese cliente no existe.';
const NO_CITA = 'Esa cita no existe.';

panel.get('/panel/inicio', async (c) => c.json(await verInicio(c)));
panel.get('/panel/agenda', async (c) => c.json(await verAgenda(c, validar(PanelVentanaEntradaEsquema, c.req.query()))));
panel.get('/panel/ventas', async (c) => c.json(await verVentas(c, validar(PanelVentanaEntradaEsquema, c.req.query()))));
panel.get('/panel/clientes', async (c) => c.json(await verClientes(c, validar(PanelClientesEntradaEsquema, c.req.query()))));
panel.get('/panel/clientes/:id', async (c) => {
  const id = idDe(c, NO_CLIENTE);
  return c.json(await verFicha(c, id, validar(PanelFichaEntradaEsquema, c.req.query()).despues));
});
panel.get('/panel/lista-espera', async (c) => c.json(await verListaEspera(c, validar(PanelListaEsperaEntradaEsquema, c.req.query()))));

// mostrar_vista (herramienta del asistente): una de las 4 vistas con periodo y persona opcionales. Sin periodo = hoy.
panel.get('/panel/vistas/:vista', async (c) => {
  const vista = VistaPorRutaEsquema.safeParse(c.req.param('vista'));
  if (!vista.success) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa vista no existe.' });
  const q = validar(PanelVistaEntradaEsquema, c.req.query());
  switch (vista.data) {
    case 'agenda': return c.json(await verAgenda(c, { periodo: q.periodo ?? 'hoy', persona_id: q.persona_id }));
    case 'ventas': return c.json(await verVentas(c, { periodo: q.periodo ?? 'hoy', persona_id: q.persona_id }));
    case 'clientes': return c.json(await verClientes(c, { q: q.q }));
    case 'lista_espera': return c.json(await verListaEspera(c, { persona_id: q.persona_id }));
  }
});

// responder_en_pantalla (herramienta del asistente): consulta × periodo × agrupar_por → números.
panel.get('/panel/datos', async (c) => c.json(await verDatos(c, validar(PanelDatosEntradaEsquema, c.req.query()))));

panel.post('/panel/clientes/:id/notas', async (c) => {
  const id = idDe(c, NO_CLIENTE);
  const { texto } = await validarCuerpo(c, NotaEntradaEsquema);
  return c.json(validarSalida(NotaClienteEsquema, await agregarNota(c, id, texto)), 201);
});
panel.post('/panel/citas/:id/atendida', async (c) => c.json(validarSalida(CitaMarcadaEsquema, await marcarCita(c, idDe(c, NO_CITA), 'atendida'))));
panel.post('/panel/citas/:id/no-vino', async (c) => c.json(validarSalida(CitaMarcadaEsquema, await marcarCita(c, idDe(c, NO_CITA), 'no_vino'))));

// ── T-108 · Acciones del dueño que pide el panel (mover, vender, agregar cliente, sillas) ─────────────────────────
panel.post('/panel/citas/:id/mover', async (c) => {
  const id = idDe(c, NO_CITA);
  return c.json(await moverCita(c, id, await validarCuerpo(c, MoverCitaEntradaEsquema)));
});
panel.post('/panel/ventas', async (c) => {
  const r = await registrarVenta(c, await validarCuerpo(c, RegistrarVentaEntradaEsquema));
  return c.json(r.cuerpo, r.nuevo ? 201 : 200);
});
panel.post('/panel/clientes', async (c) => {
  const r = await agregarCliente(c, await validarCuerpo(c, AgregarClienteEntradaEsquema));
  return c.json(r, r.nuevo ? 201 : 200);
});
panel.get('/panel/lugares', async (c) => c.json(await verLugares(c)));
panel.post('/panel/lugares', async (c) => c.json(await crearLugar(c, await validarCuerpo(c, CrearLugarEntradaEsquema)), 201));
panel.patch('/panel/lugares/:id', async (c) => {
  const id = idDe(c, 'Esa silla no existe.');
  return c.json(await editarLugar(c, id, await validarCuerpo(c, EditarLugarEntradaEsquema)));
});
panel.post('/panel/citas/:id/lugar', async (c) => {
  const id = idDe(c, NO_CITA);
  const { lugar_id } = await validarCuerpo(c, AsignarLugarEntradaEsquema);
  return c.json(await asignarLugar(c, id, lugar_id));
});
