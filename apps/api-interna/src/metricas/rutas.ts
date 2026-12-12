// R16–R19: /metricas/*, /negocios y /eventos, solo equipo interno. Rango por defecto: últimos 30 días hasta hoy en America/Mexico_City (reloj del puerto).
import { Hono } from 'hono';
import { EVENTOS_MAX, EVENTOS_POR_DEFECTO, LimiteEventos, RANGO_MAX_DIAS, RangoMetricas, type VistaEvento, type VistaNegocio } from '@deskathon/shared';
import { FalloApi, camposDe } from '../base/errores';
import { requiereInterno } from '../base/sesion';
import type { Ctx, Entorno } from '../base/tipos';
import * as q from './consultas';

const DIA_MS = 86_400_000;
const aDia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const ZONA_OPERACION = 'America/Mexico_City';
// en-CA da AAAA-MM-DD. Intl con zona funciona en Workers y en Node.
const FORMATO_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_OPERACION, year: 'numeric', month: '2-digit', day: '2-digit' });

/** Día calendario de `instante` en la Ciudad de México (23:30 CDMX = 05:30 UTC del día siguiente → sigue siendo "hoy"). */
export function hoyEnMexico(instante: Date): string {
  return FORMATO_DIA.format(instante);
}

export function rangoDe(c: Ctx): { desde: string; hasta: string } {
  const r = RangoMetricas.safeParse({ desde: c.req.query('desde'), hasta: c.req.query('hasta') });
  if (!r.success) throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'Las fechas deben ser AAAA-MM-DD.', campos: camposDe(r.error) });
  const hasta = r.data.hasta ?? hoyEnMexico(c.var.reloj.ahora());
  const desde = r.data.desde ?? aDia(Date.parse(hasta) - 29 * DIA_MS);
  const dias = (Date.parse(hasta) - Date.parse(desde)) / DIA_MS + 1;
  if (dias < 1) throw new FalloApi('DATOS_INVALIDOS', { mensaje: '"desde" no puede ser mayor que "hasta".' });
  if (dias > RANGO_MAX_DIAS) throw new FalloApi('DATOS_INVALIDOS', { mensaje: `El rango no puede pasar de ${RANGO_MAX_DIAS} días.` });
  return { desde, hasta };
}

export const rutasMetricas = new Hono<Entorno>();
rutasMetricas.use('/metricas/*', requiereInterno);
rutasMetricas.use('/negocios', requiereInterno);
rutasMetricas.use('/eventos', requiereInterno);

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

rutasMetricas.get('/eventos', async (c) => {
  const r = LimiteEventos.safeParse(c.req.query('limite'));
  if (!r.success) throw new FalloApi('DATOS_INVALIDOS', { mensaje: `"limite" debe ser un entero de 1 a ${EVENTOS_MAX}.`, campos: camposDe(r.error) });
  return c.json<VistaEvento[]>(await q.eventosRecientes(c.var.bd, r.data ?? EVENTOS_POR_DEFECTO));
});
