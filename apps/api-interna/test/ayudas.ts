// Ayudas de prueba: app con PGlite interno, reloj fijo y emisor de avisos firmados con el contrato compartido.
import { firmar, CABECERA_EVENTO, CABECERA_FIRMA, CABECERA_MARCA, type AvisoEvento } from '@deskathon/shared';
import { crearApp, type App } from '../src/app';
import { crearBaseLocal, type BaseLocal } from '../src/base/simulados/bd-pglite';
import { RelojFijo } from '../src/base/simulados/reloj';

export const ENV = {
  AVISO_SECRETO: 'secreto-aviso-de-prueba-solo-tests-0123456789',
  SESSION_SECRET_INTERNO: 'secreto-sesion-interna-solo-tests-0123456789',
  DEMO: '1',
  ENTORNO: 'local',
};
export const GUERO = '10010000-0000-4000-8000-000000000001';
export const OTRO = '22222222-2222-4222-8222-222222222222';
export const SERVICIO = '60010000-0000-4000-8000-000000000001';
let n = 0;
export const uuid = () => `e0000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;

export interface Banco { b: BaseLocal; app: App; reloj: RelojFijo }
export async function crearBanco(semillas = false): Promise<Banco> {
  const b = await crearBaseLocal({ semillas });
  const reloj = new RelojFijo(new Date('2026-12-11T18:00:00Z'));
  return { b, reloj, app: crearApp({ bd: b.bd, reloj }) };
}

export function aviso(parcial: Record<string, unknown> & { tipo: AvisoEvento['tipo'] }): Record<string, unknown> {
  const base = { evento_id: uuid(), ocurrio_en: '2026-12-11T17:59:00.000Z', dia: '2026-12-11', negocio_id: GUERO };
  const porTipo: Record<string, Record<string, unknown>> = {
    negocio_registrado: { negocio: { slug: 'el-guero', nombre: 'El Güero Barbería', giro: 'barbería' } },
    cita_creada: { cita_id: uuid(), servicio_id: SERVICIO, monto_centavos: 15000, moneda: 'MXN' },
    cita_cancelada: { cita_id: uuid() },
    hueco_llenado: { hueco_id: uuid(), cita_id: uuid(), servicio_id: SERVICIO, monto_centavos: 15000, moneda: 'MXN' },
  };
  return { ...base, ...porTipo[parcial.tipo], ...parcial };
}

export async function enviar(
  app: App, cuerpoObj: unknown, op: { reloj: RelojFijo; marca?: string; firma?: string; idCabecera?: string; crudo?: string; secreto?: string; rastreo?: string },
) {
  const cuerpo = op.crudo ?? JSON.stringify(cuerpoObj);
  const marca = op.marca ?? String(op.reloj.ahora().getTime());
  const firma = op.firma ?? (await firmar(op.secreto ?? ENV.AVISO_SECRETO, marca, cuerpo));
  const id = op.idCabecera ?? (cuerpoObj as { evento_id?: string })?.evento_id ?? '';
  return app.request('/avisos', {
    method: 'POST',
    headers: { 'content-type': 'application/json', [CABECERA_FIRMA]: firma, [CABECERA_MARCA]: marca, [CABECERA_EVENTO]: id, ...(op.rastreo ? { 'x-rastreo': op.rastreo } : {}) },
    body: cuerpo,
  }, ENV);
}

export const contar = async (b: BaseLocal, tabla: string) => (await b.bd.consulta<{ n: number }>(`SELECT count(*)::int AS n FROM ${tabla}`))[0]!.n;
