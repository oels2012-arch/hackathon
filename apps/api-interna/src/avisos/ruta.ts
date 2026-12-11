// POST /avisos (R5–R12). Orden: 1) cabeceras → 2) marca ±5 min → 3) firma (tiempo constante) → 4) JSON y zod
// → 5) x-evento-id = evento_id → 6) guardar. Todo rechazo antes del 6 no toca la base.
import { Hono } from 'hono';
import { AvisoEvento, CABECERA_EVENTO, CABECERA_FIRMA, CABECERA_MARCA, marcaVigente, verificar } from '@deskathon/shared';
import { FalloApi, camposDe } from '../base/errores';
import { registrar } from '../base/rastreo';
import type { Entorno } from '../base/tipos';
import { guardarAviso } from './guardar';

export const rutasAvisos = new Hono<Entorno>();

rutasAvisos.post('/avisos', async (c) => {
  const secreto = c.env?.AVISO_SECRETO;
  if (!secreto || secreto.length < 32) throw new FalloApi('INTERNO', { causa: 'AVISO_SECRETO falta o es corto (mínimo 32)' });

  // Se verifica sobre el cuerpo CRUDO, antes de parsear.
  const cuerpo = await c.req.text();
  const firma = c.req.header(CABECERA_FIRMA);
  const marca = c.req.header(CABECERA_MARCA);
  const idCabecera = c.req.header(CABECERA_EVENTO);
  if (!firma || !marca || !idCabecera) throw new FalloApi('NO_AUTORIZADO', { mensaje: 'Faltan cabeceras de firma.' });

  const ahora = c.var.reloj.ahora();
  if (!marcaVigente(marca, ahora)) {
    registrar(c, 'aviso', 'aviso_marca_fuera_de_ventana', { diferencia_ms: Number.isFinite(Number(marca)) ? ahora.getTime() - Number(marca) : null });
    throw new FalloApi('NO_AUTORIZADO', { mensaje: 'La marca de tiempo está fuera de la ventana permitida.' });
  }
  if (!(await verificar(secreto, marca, cuerpo, firma))) {
    registrar(c, 'aviso', 'aviso_firma_mala');
    throw new FalloApi('NO_AUTORIZADO', { mensaje: 'La firma no coincide.' });
  }

  let json: unknown;
  try {
    json = JSON.parse(cuerpo);
  } catch {
    throw new FalloApi('AVISO_INVALIDO', { mensaje: 'El cuerpo no es JSON válido.' });
  }
  const r = AvisoEvento.safeParse(json);
  if (!r.success) throw new FalloApi('AVISO_INVALIDO', { campos: camposDe(r.error) });
  if (r.data.evento_id !== idCabecera) throw new FalloApi('AVISO_INVALIDO', { mensaje: 'El id de evento de la cabecera no coincide con el del cuerpo.' });

  const nuevo = await guardarAviso(c.var.bd, r.data, ahora, c.var.rastreo);
  registrar(c, 'info', nuevo ? 'aviso_guardado' : 'aviso_repetido', { tipo: r.data.tipo, evento_id: r.data.evento_id });
  return c.json(nuevo ? { ok: true, ya_recibido: false } : { ok: true, ya_recibido: true }, 200);
});
