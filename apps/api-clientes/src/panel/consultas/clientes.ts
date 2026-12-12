// R5: lista de clientes con última visita y número de visitas (atendidas). Búsqueda por nombre o teléfono;
// 50 por página con cursor (lower(nombre), id). UNA consulta.
import { PanelClientesEsquema, type PanelClientes } from '@deskathon/shared';
import { contactoDemo, esSesionDemo, porNegocio, validarSalida } from '../../base';
import { cursor, iso, leerCursor, negocioDe, num, type Ctx } from '../comun';
import { fraseClientes } from '../frases';

export const POR_PAGINA = 50;
const escaparLike = (s: string) => s.replace(/[\\%_]/g, (x) => `\\${x}`);

const CONSULTA = `
  SELECT cl.id, cl.nombre, lower(cl.nombre) AS orden, cl.telefono, v.ultima, coalesce(v.n, 0)::int AS visitas
    FROM cliente cl
    LEFT JOIN LATERAL (
      SELECT max(c.inicio) AS ultima, count(*) AS n
        FROM cita c
       WHERE c.negocio_id = cl.negocio_id AND c.cliente_id = cl.id AND c.estado = 'atendida'
    ) v ON true
   WHERE cl.negocio_id = $1::uuid
     AND ($2::text IS NULL OR cl.nombre ILIKE $2::text
          OR ($3::text IS NOT NULL AND regexp_replace(coalesce(cl.telefono, ''), '\\D', '', 'g') LIKE $3::text))
     AND ($4::text IS NULL OR (lower(cl.nombre), cl.id) > ($4::text, $5::uuid))
   ORDER BY lower(cl.nombre), cl.id
   LIMIT ${POR_PAGINA + 1}`;

export async function verClientes(c: Ctx, q: { q?: string; despues?: string }): Promise<PanelClientes> {
  const texto = q.q?.trim() || undefined;
  const demo = await esSesionDemo(c);
  // En la demo no se busca por teléfono (dejaría adivinar números): solo por nombre.
  const digitos = demo ? '' : texto?.replace(/\D/g, '') ?? '';
  const desde = leerCursor(q.despues, 2);
  const [filas = []] = await porNegocio(c, (sql) => [sql.query(CONSULTA, [
    negocioDe(c), texto ? `%${escaparLike(texto)}%` : null, digitos.length >= 3 ? `%${digitos}%` : null,
    desde?.[0] ?? null, desde?.[1] ?? null,
  ])]);
  const hayMas = filas.length > POR_PAGINA;
  const pagina = filas.slice(0, POR_PAGINA);
  const ultimo = pagina[pagina.length - 1];
  return validarSalida(PanelClientesEsquema, {
    frase_resumen: fraseClientes({ total: pagina.length, q: texto, hayMas }),
    filtros: texto ? { q: texto } : {},
    clientes: pagina.map((f) => ({
      id: f.id, nombre: f.nombre, telefono: contactoDemo(demo, f.telefono), ultima_visita: f.ultima ? iso(f.ultima) : null, visitas: num(f.visitas),
    })),
    ...(hayMas && ultimo ? { siguiente: cursor([ultimo.orden, ultimo.id]) } : {}),
  });
}
