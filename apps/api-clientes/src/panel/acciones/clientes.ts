// T-108 · Agregar cliente directo. El teléfono ya llega normalizado por `TelefonoReservaEsquema` (la MISMA regla que
// reservas: últimos 10 dígitos). UNA sentencia: INSERT … ON CONFLICT contra el único por últimos 10 dígitos de 0201, así
// "+52 33 1234 5601" y "3312345601" son el mismo cliente y nunca se duplica (ni con dos clics a la vez).
// Si ya existía, se regresa tal cual (no se le cambia el nombre ni el formato del teléfono).
import { ClienteAgregadoEsquema, type AgregarClienteEntrada, type ClienteAgregado } from '@deskathon/shared';
import { esSesionDemo, FalloApi, porNegocio, validarSalida } from '../../base';
import { negocioDe, type Ctx } from '../comun';

const AGREGAR = `
  INSERT INTO cliente AS k (negocio_id, nombre, telefono)
  VALUES ($1::uuid, $2::text, $3::text)
  ON CONFLICT (negocio_id, (right(regexp_replace(telefono, '\\D', '', 'g'), 10)))
  DO UPDATE SET telefono = k.telefono
  RETURNING k.id, k.nombre, k.telefono, (xmax = 0) AS nuevo`;

export async function agregarCliente(c: Ctx, e: AgregarClienteEntrada): Promise<ClienteAgregado> {
  const [filas] = await porNegocio(c, (sql) => [sql.query(AGREGAR, [negocioDe(c), e.nombre, e.telefono])]);
  const f = filas?.[0];
  if (!f) throw new FalloApi('INTERNO', { causa: 'agregar cliente no devolvió fila' });
  // En la demo, si el teléfono ya existía no se revela de quién es: se responde con el nombre que mandaron, sin teléfono,
  // y con un id aleatorio que no existe en la base (el id real abriría la ficha e historial de esa persona). El cliente
  // existente no se toca (el ON CONFLICT solo reescribe su mismo teléfono).
  if (await esSesionDemo(c)) {
    const id = f.nuevo === true ? f.id : crypto.randomUUID();
    return validarSalida(ClienteAgregadoEsquema, { cliente: { id, nombre: e.nombre, telefono: null }, nuevo: true });
  }
  return validarSalida(ClienteAgregadoEsquema, {
    cliente: { id: f.id, nombre: f.nombre, telefono: f.telefono ?? null },
    nuevo: f.nuevo === true,
  });
}
