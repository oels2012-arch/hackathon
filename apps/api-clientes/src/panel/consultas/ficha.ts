// R6: ficha del cliente (datos, resumen, historial 50 por página y notas). UN lote de 3 consultas.
import { PanelFichaEsquema, type PanelFicha } from '@deskathon/shared';
import { contactoDemo, esSesionDemo, FalloApi, porNegocio, validarSalida } from '../../base';
import { aCita, ahoraDe, COLUMNAS_CITA, cursor, iso, JOINS_CITA, leerCursor, negocioDe, num, type Ctx } from '../comun';
import { fechaBonita, fraseFicha } from '../frases';
import { POR_PAGINA } from './clientes';

const DATOS = `
  SELECT cl.id, cl.nombre, cl.telefono, cl.email, cl.creado,
         (SELECT n.zona_horaria FROM negocio n WHERE n.id = cl.negocio_id) AS zona,
         count(c.id) FILTER (WHERE c.estado = 'atendida')::int AS atendidas,
         count(c.id) FILTER (WHERE c.estado = 'no_vino')::int AS no_vino,
         count(c.id) FILTER (WHERE c.estado = 'cancelada' AND c.reagendada_a IS NULL)::int AS canceladas,
         (SELECT coalesce(sum(v.monto_centavos), 0)::bigint FROM venta v
           WHERE v.negocio_id = cl.negocio_id AND v.cliente_id = cl.id) AS gastado,  -- T-108: tabla venta
         max(c.inicio) FILTER (WHERE c.estado = 'atendida') AS ultima,
         min(c.inicio) FILTER (WHERE c.estado = 'confirmada' AND c.inicio > $3::timestamptz) AS proxima,
         to_char(max(c.inicio) FILTER (WHERE c.estado = 'atendida') AT TIME ZONE
           (SELECT n.zona_horaria FROM negocio n WHERE n.id = cl.negocio_id), 'YYYY-MM-DD') AS ultima_local
    FROM cliente cl
    LEFT JOIN cita c ON c.negocio_id = cl.negocio_id AND c.cliente_id = cl.id
   WHERE cl.negocio_id = $1::uuid AND cl.id = $2::uuid
   GROUP BY cl.id`;

const CITAS = `
  SELECT ${COLUMNAS_CITA('$3')}
    FROM cita c ${JOINS_CITA}
   WHERE c.negocio_id = $1::uuid AND c.cliente_id = $2::uuid
     AND ($4::timestamptz IS NULL OR (c.inicio, c.id) < ($4::timestamptz, $5::uuid))
   ORDER BY c.inicio DESC, c.id DESC
   LIMIT ${POR_PAGINA + 1}`;

const NOTAS = `
  SELECT id, texto, creado FROM nota_cliente
   WHERE negocio_id = $1::uuid AND cliente_id = $2::uuid
   ORDER BY creado DESC, id DESC LIMIT 100`;

export async function verFicha(c: Ctx, clienteId: string, despues?: string): Promise<PanelFicha> {
  const desde = leerCursor(despues, 2);
  const negocio = negocioDe(c);
  const ahora = ahoraDe(c).toISOString();
  const [datos, citas = [], notas = []] = await porNegocio(c, (sql) => [
    sql.query(DATOS, [negocio, clienteId, ahora]),
    sql.query(CITAS, [negocio, clienteId, ahora, desde?.[0] ?? null, desde?.[1] ?? null]),
    sql.query(NOTAS, [negocio, clienteId]),
  ]);
  const f = datos?.[0];
  if (!f) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese cliente no existe.' });
  const demo = await esSesionDemo(c);

  const hayMas = citas.length > POR_PAGINA;
  const pagina = citas.slice(0, POR_PAGINA).map(aCita);
  const ultimaCita = pagina[pagina.length - 1];
  return validarSalida(PanelFichaEsquema, {
    frase_resumen: fraseFicha({
      nombre: f.nombre as string, atendidas: num(f.atendidas),
      ultima: f.ultima_local ? fechaBonita(f.ultima_local as string) : null,
    }),
    filtros: { cliente_id: clienteId },
    cliente: { id: f.id, nombre: f.nombre, telefono: contactoDemo(demo, f.telefono), email: contactoDemo(demo, f.email), creado: iso(f.creado) },
    resumen: {
      atendidas: num(f.atendidas), no_vino: num(f.no_vino), canceladas: num(f.canceladas), gastado_centavos: num(f.gastado),
      ultima_visita: f.ultima ? iso(f.ultima) : null, proxima_cita: f.proxima ? iso(f.proxima) : null,
    },
    citas: pagina,
    notas: notas.map((n) => ({ id: n.id, texto: n.texto, creado: iso(n.creado) })),
    ...(hayMas && ultimaCita ? { siguiente: cursor([ultimaCita.inicio, ultimaCita.id]) } : {}),
  });
}
