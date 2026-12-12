/**
 * Cajón `reservas/` — dueño: Diego (T-020). Disponibilidad, crear/cancelar cita, agenda del dueño.
 * Rutas declaradas en apps/shared/src/rutas.ts (cajon: 'reservas'); formas en apps/shared/src/reservas.ts.
 *
 * - Público (sin sesión): SOLO por funciones SECURITY DEFINER de 0201, con `sinSesion`.
 * - Del dueño: `requiereSesion` + `porNegocio` (el RLS aísla aunque el SQL no filtre por negocio).
 * - Cada ruta es UN lote de consultas (transacción no interactiva, como el driver HTTP de Neon): la lógica que
 *   necesita leer-y-luego-escribir vive en la función SQL (reservar_*, cancelar_*), no en TypeScript.
 * - Crear y cancelar nunca esperan a la IA ni a otro producto: los avisos van en segundo plano (R12).
 */
import { Hono, type Context } from 'hono';
import {
  AgendaEntradaEsquema, AgendaEsquema, CitaCanceladaEsquema, CitaPublicaEsquema, CitaCreadaEsquema, CrearCitaEntradaEsquema,
  DisponibilidadEntradaEsquema, DisponibilidadEsquema, IdEsquema, NegocioPublicoEsquema, SlugEsquema,
  type CitaCancelada, type CrearCitaEntrada, type NegocioPublico,
} from '@deskathon/shared';
import {
  enSegundoPlano, esSesionDemo, FalloApi, porNegocio, puertosDe, requiereSesion, sinSesion, validar, validarCuerpo, validarSalida,
  type Entorno, type Fila,
} from '../base';
import { horasLibres } from './horas';
import { alCancelar, alCrear, type CitaCanceladaEvento } from './eventos';

/** R4: lo más pronto que alguien puede reservar desde la liga pública. */
export const MARGEN_RESERVA_MIN = 30;
const TOKEN = /^[A-Za-z0-9_-]{1,200}$/;
const DIA_MS = 24 * 3600 * 1000;

type Ctx = Context<Entorno>;
export const reservas = new Hono<Entorno>();

// ── Ayudas ──────────────────────────────────────────────────────────────────────────────────────────────────────
const iso = (v: unknown) => new Date(v as string | Date).toISOString();

function slugDe(c: Ctx): string {
  const s = SlugEsquema.safeParse(c.req.param('slug'));
  if (!s.success) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese negocio no existe.' });
  return s.data;
}

/** SQLSTATE de las funciones de 0201 → error de la API en español. Otro error pasa tal cual. */
function errorDeReserva(e: unknown): unknown {
  switch ((e as { code?: unknown } | null)?.code) {
    case 'RS409': return new FalloApi('CONFLICTO', { mensaje: 'Esa hora ya se ocupó. Elige otra.' });
    case 'RS404': return new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese negocio no existe.' });
    case 'RS001': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Ese servicio no es de este negocio.' });
    case 'RS002': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Esa persona no hace ese servicio.' });
    case 'RS003': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Esa hora está fuera del horario.' });
    case 'RS004': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Esa hora ya pasó. Elige otra.' });
    case 'RS005': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Revisa el nombre y el teléfono (10 dígitos).' });
    case 'RS006': return new FalloApi('CONFLICTO', { mensaje: 'Ese intento ya apartó otra cita. Vuelve a elegir la hora.' });
    case 'RS007': return new FalloApi('CONFLICTO', { mensaje: 'Ese teléfono ya está registrado con otro nombre. Usa el nombre con el que te registraste.' });
    default: return e;
  }
}

const esFutura = (c: Ctx, inicio: string, margenMin: number) =>
  Date.parse(inicio) > puertosDe(c).reloj.ahora().getTime() + margenMin * 60_000;

function exigirFutura(c: Ctx, inicio: string, margenMin: number): void {
  if (!esFutura(c, inicio, margenMin)) {
    throw new FalloApi('DATOS_INVALIDOS', {
      mensaje: margenMin > 0 ? 'Esa hora ya pasó o es muy pronto. Elige otra.' : 'Esa hora ya pasó. Elige otra.',
    });
  }
}

interface FilaReserva {
  cita_id: string; persona_id: string; inicio: unknown; fin: unknown; precio_centavos: number; token_cancelar: string;
  repetida?: boolean;
}
function citaCreada(f: FilaReserva, e: CrearCitaEntrada, nombres: { persona: string; servicio: string }) {
  return validarSalida(CitaCreadaEsquema, {
    cita: {
      id: f.cita_id,
      inicio: iso(f.inicio),
      fin: iso(f.fin),
      persona: { id: f.persona_id, nombre: nombres.persona },
      servicio: { id: e.servicio_id, nombre: nombres.servicio },
      precio_centavos: f.precio_centavos,
    },
    token_cancelar: f.token_cancelar,
    // Reintento con la misma llave: misma cita y misma liga; solo se marca (la primera respuesta queda igual que antes).
    ...(f.repetida === true ? { repetida: true as const } : {}),
  });
}

interface FilaCancelada {
  resultado: string; cita_id: string; negocio_id: string; persona_id: string; servicio_id: string; inicio: unknown; fin: unknown;
}
const YA_CANCELADA = 'Esa cita ya estaba cancelada.';
const YA_PASO = 'Esa cita ya pasó; ya no se puede cancelar.';
const CANCELADA: CitaCancelada = { ok: true, estado: 'cancelada' };

/** Resultado de cancelar_publico / cancelar_dueno → respuesta; si fue 'ok', avisa en segundo plano. */
function responderCancelacion(c: Ctx, f: FilaCancelada | undefined, por: 'cliente' | 'dueno', noExiste: string) {
  switch (f?.resultado) {
    case 'ok': {
      const ev: CitaCanceladaEvento = {
        cita_id: f.cita_id, negocio_id: f.negocio_id, persona_id: f.persona_id, servicio_id: f.servicio_id,
        inicio: iso(f.inicio), fin: iso(f.fin), cancelada_por: por,
      };
      enSegundoPlano(c, 'alCancelar', () => alCancelar(c, ev));
      return c.json(validarSalida(CitaCanceladaEsquema, CANCELADA));
    }
    case 'ya_cancelada': throw new FalloApi('CONFLICTO', { mensaje: YA_CANCELADA });
    case 'ya_paso': throw new FalloApi('CONFLICTO', { mensaje: YA_PASO });
    default: throw new FalloApi('NO_ENCONTRADO', { mensaje: noExiste });
  }
}

// ── Públicas ────────────────────────────────────────────────────────────────────────────────────────────────────

// R1–R6: horas libres por persona (solo horas, nunca datos de otros clientes). Un solo viaje a la base.
reservas.get('/negocios/:slug/disponibilidad', async (c) => {
  const slug = slugDe(c);
  const q = validar(DisponibilidadEntradaEsquema, c.req.query());
  // Rango amplio alrededor del día local; horasLibres recorta.
  const base = Date.parse(`${q.fecha}T00:00:00Z`);
  const [[neg] = [], [pub] = [], ocupados = []] = await sinSesion(c, (sql) => [
    sql`select negocio_publico(${slug}) as datos`,
    sql`select negocio_publicado(${slug}) as publicado`,
    sql`select persona_id, inicio, fin from ocupado_publico(${slug}, ${new Date(base - DIA_MS).toISOString()}, ${new Date(base + 2 * DIA_MS).toISOString()})`,
  ]);
  // Un negocio en alta (sin publicar) no se puede reservar: como si no existiera.
  if (!neg?.datos || pub?.publicado !== true) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese negocio no existe.' });
  const n: NegocioPublico = validarSalida(NegocioPublicoEsquema, neg.datos);

  const servicio = n.servicios.find((s) => s.id === q.servicio);
  if (!servicio) throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'Ese servicio no es de este negocio.' });
  const hacen = new Set(n.persona_servicio.filter((ps) => ps.servicio_id === servicio.id).map((ps) => ps.persona_id));
  const personas = n.personas.filter((p) => hacen.has(p.id)).map((p) => p.id); // por nombre = orden de asignación

  const horas = horasLibres({
    horarios: n.horarios,
    personas,
    duracionMin: servicio.duracion_min,
    ocupados: ocupados.map((o) => ({ persona_id: String(o.persona_id), inicio: new Date(o.inicio as string), fin: new Date(o.fin as string) })),
    fecha: q.fecha,
    ahora: puertosDe(c).reloj.ahora(),
    zona: n.negocio.zona_horaria,
    margenMin: MARGEN_RESERVA_MIN,
    persona: q.persona,
  });
  return c.json(validarSalida(DisponibilidadEsquema, {
    fecha: q.fecha,
    servicio_id: servicio.id,
    zona_horaria: n.negocio.zona_horaria,
    horas: horas.map((h) => ({ inicio: h.inicio.toISOString(), personas: h.personas })),
  }));
});

// R7–R11: apartar. La exclusión de la base decide quién gana si llegan dos a la vez (R9).
// Con `llave_intento` (0202) un reintento regresa la misma cita (mismo 201, misma liga) en vez de apartar otra.
reservas.post('/negocios/:slug/citas', async (c) => {
  const slug = slugDe(c);
  const e = await validarCuerpo(c, CrearCitaEntradaEsquema);
  // Reintento tardío: si la hora ya no tiene margen pero la llave ya apartó esa cita, se regresa la cita (con su
  // liga) en vez del 400 "muy pronto". Solo cuando hace falta: el camino normal sigue siendo un solo viaje.
  if (e.llave_intento && !esFutura(c, e.inicio, MARGEN_RESERVA_MIN)) {
    let previa: Fila[][];
    try {
      previa = await sinSesion(c, (sql) => [
        sql`select * from reintento_publico_llave(${slug}, ${e.servicio_id}, ${e.persona_id}, ${e.inicio}, ${e.llave_intento})`,
        sql`select negocio_publico(${slug}) as datos`,
      ]);
    } catch (err) {
      throw errorDeReserva(err);
    }
    const f = previa[0]?.[0] as FilaReserva | undefined;
    if (f) {
      const n = validarSalida(NegocioPublicoEsquema, previa[1]?.[0]?.datos);
      return c.json(citaCreada(f, e, {
        persona: n.personas.find((p) => p.id === f.persona_id)?.nombre ?? '',
        servicio: n.servicios.find((s) => s.id === e.servicio_id)?.nombre ?? '',
      }), 201);
    }
  }
  exigirFutura(c, e.inicio, MARGEN_RESERVA_MIN);
  let filas: Fila[][];
  try {
    // 0807: en el negocio de ejemplo, un teléfono ajeno con otro nombre falla antes de apartar (RS007).
    filas = await sinSesion(c, (sql) => [
      sql`select demo_revisar_telefono(${slug}, ${e.nombre}, ${e.telefono})`,
      sql`select * from reservar_publico_llave(${slug}, ${e.servicio_id}, ${e.persona_id}, ${e.inicio}, ${e.nombre}, ${e.telefono}, ${e.llave_intento ?? null})`,
      sql`select negocio_publico(${slug}) as datos`,
    ]);
  } catch (err) {
    throw errorDeReserva(err);
  }
  const f = filas[1]?.[0] as FilaReserva | undefined;
  if (!f) throw new FalloApi('INTERNO', { causa: 'reservar_publico_llave no devolvió fila' });
  const n = validarSalida(NegocioPublicoEsquema, filas[2]?.[0]?.datos);
  if (f.repetida !== true) { // un reintento con la misma llave no es una cita nueva: no se avisa dos veces
    enSegundoPlano(c, 'alCrear', () => alCrear(c, {
      cita_id: f.cita_id, negocio_id: n.negocio.id, servicio_id: e.servicio_id, precio_centavos: f.precio_centavos, zona: n.negocio.zona_horaria,
    }));
  }
  return c.json(citaCreada(f, e, {
    persona: n.personas.find((p) => p.id === f.persona_id)?.nombre ?? '',
    servicio: n.servicios.find((s) => s.id === e.servicio_id)?.nombre ?? '',
  }), 201);
});

// Ver la cita antes de cancelar: solo negocio, servicio, persona, inicio y estado. Liga mala → 404, siempre igual.
const LIGA_MALA = 'Esa liga no es válida.';
reservas.get('/citas/cancelar/:token', async (c) => {
  const token = c.req.param('token');
  if (!TOKEN.test(token)) throw new FalloApi('NO_ENCONTRADO', { mensaje: LIGA_MALA });
  const [[f] = []] = await sinSesion(c, (sql) => [sql`select * from ver_cita_publica(${token})`]);
  if (!f) throw new FalloApi('NO_ENCONTRADO', { mensaje: LIGA_MALA });
  return c.json(validarSalida(CitaPublicaEsquema, {
    negocio: { nombre: f.negocio, zona_horaria: f.zona_horaria },
    servicio: f.servicio,
    persona: f.persona,
    inicio: iso(f.inicio),
    estado: f.estado,
  }));
});

// R13, R15, R16: cancelar con la liga privada. Nunca revela datos de la cita.
reservas.post('/citas/cancelar/:token', async (c) => {
  const token = c.req.param('token');
  if (!TOKEN.test(token)) throw new FalloApi('NO_ENCONTRADO', { mensaje: LIGA_MALA });
  const [[f] = []] = await sinSesion(c, (sql) => [sql`select * from cancelar_publico(${token})`]);
  return responderCancelacion(c, f as FilaCancelada | undefined, 'cliente', LIGA_MALA);
});

// ── Del dueño ───────────────────────────────────────────────────────────────────────────────────────────────────

// R17: agenda por rango, con cliente, persona y servicio.
reservas.get('/citas', requiereSesion, async (c) => {
  const q = validar(AgendaEntradaEsquema, c.req.query());
  const [filas = []] = await porNegocio(c, (sql) => [sql`
    select c.id, c.inicio, c.fin, c.estado, c.origen, c.precio_centavos,
           p.id as p_id, p.nombre as p_nombre, s.id as s_id, s.nombre as s_nombre,
           cl.id as cl_id, cl.nombre as cl_nombre, cl.telefono as cl_telefono
      from cita c
      join persona p  on p.id = c.persona_id
      join servicio s on s.id = c.servicio_id
      join cliente cl on cl.id = c.cliente_id
     where c.inicio < ${q.hasta} and c.fin > ${q.desde}
     order by c.inicio, c.id`]);
  // La sesión de demostración (pública con DEMO=1) nunca recibe teléfonos de clientes: se ven en la pestaña Red.
  const ocultarTel = await esSesionDemo(c);
  return c.json(validarSalida(AgendaEsquema, {
    citas: filas.map((f) => ({
      id: f.id, inicio: iso(f.inicio), fin: iso(f.fin), estado: f.estado, origen: f.origen, precio_centavos: f.precio_centavos,
      persona: { id: f.p_id, nombre: f.p_nombre },
      servicio: { id: f.s_id, nombre: f.s_nombre },
      cliente: { id: f.cl_id, nombre: f.cl_nombre, telefono: ocultarTel ? null : f.cl_telefono },
    })),
  }));
});

// R18: el dueño aparta a mano con las mismas reglas que la liga (sin el margen de 30 min); queda con origen panel.
reservas.post('/citas', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, CrearCitaEntradaEsquema);
  exigirFutura(c, e.inicio, 0);
  let filas: Fila[][];
  try {
    // Tres consultas en un lote (no un JOIN con la función: el planeador podría no llegar a ejecutarla).
    filas = await porNegocio(c, (sql) => [
      sql`select demo_revisar_telefono((select n.slug from negocio n), ${e.nombre}, ${e.telefono})`,
      sql`select * from reservar_dueno(${e.servicio_id}, ${e.persona_id}, ${e.inicio}, ${e.nombre}, ${e.telefono})`,
      sql`select id, nombre from persona`,
      sql`select nombre from servicio where id = ${e.servicio_id}`,
    ]);
  } catch (err) {
    throw errorDeReserva(err);
  }
  const f = filas[1]?.[0] as FilaReserva | undefined;
  if (!f) throw new FalloApi('INTERNO', { causa: 'reservar_dueno no devolvió fila' });
  const persona = String(filas[2]?.find((p) => p.id === f.persona_id)?.nombre ?? '');
  const negocioId = c.get('negocioId');
  enSegundoPlano(c, 'alCrear', () => alCrear(c, { cita_id: f.cita_id, negocio_id: negocioId, servicio_id: e.servicio_id, precio_centavos: f.precio_centavos }));
  return c.json(citaCreada(f, e, { persona, servicio: String(filas[3]?.[0]?.nombre ?? '') }), 201);
});

// R14: el dueño cancela una cita de su negocio (la de otro negocio "no existe", por RLS).
reservas.post('/citas/:id/cancelar', requiereSesion, async (c) => {
  const id = IdEsquema.safeParse(c.req.param('id'));
  if (!id.success) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa cita no existe.' });
  const [[f] = []] = await porNegocio(c, (sql) => [sql`select * from cancelar_dueno(${id.data})`]);
  return responderCancelacion(c, f as FilaCancelada | undefined, 'dueno', 'Esa cita no existe.');
});
