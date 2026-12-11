// R18: nota con fecha en la ficha del cliente (texto simple, 1–1000 caracteres). Borrar: P1.
import { NotaClienteEsquema, type NotaCliente } from '@deskathon/shared';
import { FalloApi, porNegocio, validarSalida } from '../base';
import { ahoraDe, iso, negocioDe, type Ctx } from './comun';

export async function agregarNota(c: Ctx, clienteId: string, texto: string): Promise<NotaCliente> {
  // El cliente tiene que ser de este negocio (R19): si no, no se inserta nada y es 404.
  const [filas] = await porNegocio(c, (sql) => [sql.query(
    `INSERT INTO nota_cliente (negocio_id, cliente_id, texto, creado)
     SELECT $1::uuid, cl.id, $3::text, $4::timestamptz FROM cliente cl WHERE cl.negocio_id = $1::uuid AND cl.id = $2::uuid
     RETURNING id, texto, creado`,
    [negocioDe(c), clienteId, texto, ahoraDe(c).toISOString()])]);
  const f = filas?.[0];
  if (!f) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese cliente no existe.' });
  return validarSalida(NotaClienteEsquema, { id: f.id, texto: f.texto, creado: iso(f.creado) });
}
