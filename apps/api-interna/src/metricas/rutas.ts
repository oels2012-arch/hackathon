// R16–R19: /metricas/* y /negocios, solo equipo interno. Rango por defecto: últimos 30 días hasta hoy (UTC, reloj del puerto).
import { Hono } from 'hono';
import { RANGO_MAX_DIAS, RangoMetricas, type VistaNegocio } from '@deskathon/shared';
import { FalloApi, camposDe } from '../base/errores';
import { requiereInterno } from '../base/sesion';
import type { Ctx, Entorno } from '../base/tipos';
import * as q from './consultas';

const DIA_MS = 86_400_000;
const aDia = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export function rangoDe(c: Ctx): { desde: string; hasta: string } {
  const r = RangoMetricas.safeParse({ desde: c.req.query('desde'), hasta: c.req.query('hasta') });
  if (!r.success) throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'Las fechas deben ser AAAA-MM-DD.', campos: camposDe(r.error) });
  const hoy = c.var.reloj.ahora().getTime();
  const hasta = r.data.hasta ?? aDia(hoy);
  const desde = r.data.desde ?? aDia(Date.parse(hasta) - 29 * DIA_MS);
  const dias = (Date.parse(hasta) - Date.parse(desde)) / DIA_MS + 1;
  if (dias < 1) throw new FalloApi('DATOS_INVALIDOS', { mensaje: '"desde" no puede ser mayor que "hasta".' });
  if (dias > RANGO_MAX_DIAS) throw new FalloApi('DATOS_INVALIDOS', { mensaje: `El rango no puede pasar de ${RANGO_MAX_DIAS} días.` });
  return { desde, hasta };
}

export const rutasMetricas = new Hono<Entorno>();
rutasMetricas.use('/metricas/*', requiereInterno);
rutasMetricas.use('/negocios', requiereInterno);

rutasMetricas.get('/metricas/resumen', async (c) => {
  const { desde, hasta } = rangoDe(c);
  return c.json(await q.resumen(c.var.bd, desde, hasta));
});
rutasMetricas.get('/metricas/por-dia', async (c) => {
  const { desde, hasta } = rangoDe(c);
  return c.json(await q.porDia(c.var.bd, desde, hasta));
});
rutasMetricas.get('/metricas/por-negocio', async (c) => {
  const { desde, hasta } = rangoDe(c);
  return c.json(await q.porNegocio(c.var.bd, desde, hasta));
});
rutasMetricas.get('/negocios', async (c) => c.json<VistaNegocio[]>(await q.negocios(c.var.bd)));
