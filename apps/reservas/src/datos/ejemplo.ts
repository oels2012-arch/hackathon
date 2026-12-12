/**
 * Datos de EJEMPLO, solo para `npm run dev` (no hay .dev.vars para levantar api-clientes en local).
 * Imita las rutas reales con la semilla de db/clientes/semilla/0001_ejemplo.sql (El Güero Barbería) y responde
 * con las mismas formas, que api.ts valida con los esquemas de @deskathon/shared igual que en producción.
 * Para las capturas: `?simular=409` (la primera reserva choca), `?simular=sin-red` (todo falla por red) y
 * `?simular=se-cae` (la primera reserva SÍ queda pero la respuesta se pierde: "Intentar de nuevo" recibe la misma).
 * Liga de ejemplo para ver y cancelar: /cancelar/demo-tono (Corte con Toño, el siguiente día abierto a las 11:15).
 * `?simular=lleno` deja sin horas hoy y los 2 días siguientes (para ver "siguiente día con lugar").
 */
import type { Transporte } from './api';

const NEG = '10000000-0000-4000-8000-000000000001';
const P = { beto: '20000000-0000-4000-8000-000000000001', tono: '20000000-0000-4000-8000-000000000002', memo: '20000000-0000-4000-8000-000000000003' };
const S = { corte: '40000000-0000-4000-8000-000000000001', barba: '40000000-0000-4000-8000-000000000002', combo: '40000000-0000-4000-8000-000000000003' };
const ZONA_OFFSET = '-06:00'; // America/Mexico_City, sin horario de verano

const NEGOCIO = {
  negocio: {
    id: NEG, slug: 'el-guero-barberia', nombre: 'El Güero Barbería', giro: 'barbería', zona_horaria: 'America/Mexico_City',
    vocabulario: { cliente: 'cliente', clientes: 'clientes', persona: 'barbero', personas: 'barberos', lugar: 'silla', lugares: 'sillas', servicio: 'servicio', servicios: 'servicios' },
  },
  personas: [{ id: P.beto, nombre: 'Beto' }, { id: P.memo, nombre: 'Memo' }, { id: P.tono, nombre: 'Toño' }],
  lugares: [],
  servicios: [
    { id: S.corte, nombre: 'Corte', duracion_min: 30, precio_centavos: 15000, moneda: 'MXN' },
    { id: S.barba, nombre: 'Barba', duracion_min: 20, precio_centavos: 10000, moneda: 'MXN' },
    { id: S.combo, nombre: 'Corte + barba', duracion_min: 45, precio_centavos: 22000, moneda: 'MXN' },
  ],
  persona_servicio: [
    [P.beto, S.corte], [P.beto, S.barba], [P.beto, S.combo], [P.tono, S.corte], [P.tono, S.combo], [P.memo, S.corte], [P.memo, S.barba], [P.memo, S.combo],
  ].map(([persona_id, servicio_id]) => ({ persona_id, servicio_id })),
  horarios: [P.beto, P.tono, P.memo].flatMap((persona_id) =>
    [1, 2, 3, 4, 5, 6].map((dia_semana) => ({ persona_id, dia_semana, abre: '10:00', cierra: '20:00' }))),
};

const citas: { persona_id: string; servicio_id: string; inicio: number; fin: number; token: string; estado: string }[] = [];

/** Cita de ejemplo para la liga /cancelar/demo-tono: mañana (o el siguiente día abierto) a las 11:15, con Toño. */
function citaDemo() {
  const d = new Date(Date.now() - 6 * 3600_000);
  do { d.setUTCDate(d.getUTCDate() + 1); } while (d.getUTCDay() === 0);
  const inicio = Date.parse(`${d.toISOString().slice(0, 10)}T11:15:00${ZONA_OFFSET}`);
  citas.push({ persona_id: P.tono, servicio_id: S.corte, inicio, fin: inicio + 30 * 60_000, token: 'demo-tono', estado: 'confirmada' });
}
citaDemo();
let chocoUnaVez = false;
let cayoUnaVez = false;
/** Como 0202: misma llave_intento = misma respuesta (marcada repetida), sin apartar otra. */
const porLlave = new Map<string, { cita: unknown; token_cancelar: string }>();
/** 'AAAA-MM-DD' en Ciudad de México dentro de n días. */
const diaDentroDe = (n: number) => new Date(Date.now() - 6 * 3600_000 + n * 864e5).toISOString().slice(0, 10);
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
const simular = () => new URLSearchParams(location.search).get('simular');
const error = (estado: number, codigo: string, mensaje: string) => ({ estado, json: { error: { codigo, mensaje, rastreo: 'ejemplo-0000' } } });
const ordenPersonas = NEGOCIO.personas.map((p) => p.id);

function horas(servicio: string, fecha: string, persona: string) {
  const s = NEGOCIO.servicios.find((x) => x.id === servicio)!;
  const dia = new Date(`${fecha}T12:00:00${ZONA_OFFSET}`).getUTCDay();
  const hacen = ordenPersonas.filter((id) => NEGOCIO.persona_servicio.some((ps) => ps.persona_id === id && ps.servicio_id === servicio))
    .filter((id) => persona === 'cualquiera' || id === persona);
  const limite = Date.now() + 30 * 60_000;
  const salida: { inicio: string; personas: string[] }[] = [];
  for (let m = 10 * 60; m + s.duracion_min <= 20 * 60; m += 15) {
    const hh = String(Math.floor(m / 60)).padStart(2, '0');
    const mm = String(m % 60).padStart(2, '0');
    const inicio = `${fecha}T${hh}:${mm}:00${ZONA_OFFSET}`;
    const t = Date.parse(inicio);
    if (t <= limite) continue;
    if (simular() === 'lleno' && fecha < diaDentroDe(3)) continue;
    const libres = hacen.filter((id) => {
      if (!NEGOCIO.horarios.some((h) => h.persona_id === id && h.dia_semana === dia)) return false;
      // Algunas horas "ocupadas" fijas para que la demo se vea real.
      if ((m === 11 * 60 || m === 16 * 60) && id !== P.memo) return false;
      return !citas.some((c) => c.estado === 'confirmada' && c.persona_id === id && c.inicio < t + s.duracion_min * 60_000 && c.fin > t);
    });
    if (libres.length) salida.push({ inicio: new Date(t).toISOString(), personas: libres });
  }
  return salida;
}

export const transporteEjemplo: Transporte = async (metodo, ruta, cuerpo) => {
  await pausa(450);
  if (simular() === 'sin-red') throw new TypeError('Failed to fetch');
  const url = new URL(ruta, 'http://ejemplo');
  const partes = url.pathname.split('/').filter(Boolean);

  if (partes[0] === 'negocios') {
    if (partes[1] !== NEGOCIO.negocio.slug) return error(404, 'NO_ENCONTRADO', partes[2] ? 'Ese negocio no existe.' : 'No encontramos ese negocio.');
    if (metodo === 'GET' && partes.length === 2) return { estado: 200, json: NEGOCIO };
    if (metodo === 'GET' && partes[2] === 'disponibilidad') {
      const q = url.searchParams;
      const servicio = q.get('servicio') ?? '';
      const fecha = q.get('fecha') ?? '';
      return {
        estado: 200,
        json: { fecha, servicio_id: servicio, zona_horaria: 'America/Mexico_City', horas: horas(servicio, fecha, q.get('persona') ?? 'cualquiera') },
      };
    }
    if (metodo === 'POST' && partes[2] === 'citas') {
      const e = cuerpo as { servicio_id: string; persona_id: string | null; inicio: string; nombre: string; telefono: string; llave_intento?: string };
      const ya = e.llave_intento ? porLlave.get(e.llave_intento) : undefined;
      if (ya) return { estado: 201, json: { ...ya, repetida: true } };
      if (simular() === '409' && !chocoUnaVez) { chocoUnaVez = true; return error(409, 'CONFLICTO', 'Esa hora ya se ocupó. Elige otra.'); }
      const s = NEGOCIO.servicios.find((x) => x.id === e.servicio_id)!;
      const fecha = new Date(Date.parse(e.inicio) - 6 * 3600_000).toISOString().slice(0, 10);
      const hueco = horas(e.servicio_id, fecha, e.persona_id ?? 'cualquiera').find((h) => Date.parse(h.inicio) === Date.parse(e.inicio));
      if (!hueco) return error(409, 'CONFLICTO', 'Esa hora ya se ocupó. Elige otra.');
      const persona_id = hueco.personas[0]!;
      const inicio = Date.parse(e.inicio);
      const fin = inicio + s.duracion_min * 60_000;
      const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');
      citas.push({ persona_id, servicio_id: s.id, inicio, fin, token, estado: 'confirmada' });
      const json = {
        cita: {
          id: crypto.randomUUID(), inicio: new Date(inicio).toISOString(), fin: new Date(fin).toISOString(),
          persona: { id: persona_id, nombre: NEGOCIO.personas.find((p) => p.id === persona_id)!.nombre },
          servicio: { id: s.id, nombre: s.nombre }, precio_centavos: s.precio_centavos,
        },
        token_cancelar: token,
      };
      if (e.llave_intento) porLlave.set(e.llave_intento, json);
      if (simular() === 'se-cae' && !cayoUnaVez) { cayoUnaVez = true; throw new TypeError('Failed to fetch'); }
      return { estado: 201, json };
    }
  }
  if (metodo === 'GET' && partes[0] === 'citas' && partes[1] === 'cancelar' && partes[2]) {
    const c = citas.find((x) => x.token === decodeURIComponent(partes[2]!));
    if (!c) return error(404, 'NO_ENCONTRADO', 'Esa liga no es válida.');
    return {
      estado: 200,
      json: {
        negocio: { nombre: NEGOCIO.negocio.nombre, zona_horaria: NEGOCIO.negocio.zona_horaria },
        servicio: NEGOCIO.servicios.find((s) => s.id === c.servicio_id)!.nombre,
        persona: NEGOCIO.personas.find((p) => p.id === c.persona_id)!.nombre,
        inicio: new Date(c.inicio).toISOString(),
        estado: c.estado,
      },
    };
  }
  if (metodo === 'POST' && partes[0] === 'citas' && partes[1] === 'cancelar' && partes[2]) {
    const token = decodeURIComponent(partes[2]);
    if (token === 'ya-cancelada') return error(409, 'CONFLICTO', 'Esa cita ya estaba cancelada.');
    if (token === 'ya-paso') return error(409, 'CONFLICTO', 'Esa cita ya pasó; ya no se puede cancelar.');
    if (token === 'no-existe') return error(404, 'NO_ENCONTRADO', 'Esa liga no es válida.');
    const c = citas.find((x) => x.token === token);
    if (!c) return error(404, 'NO_ENCONTRADO', 'Esa liga no es válida.');
    if (c.estado === 'cancelada') return error(409, 'CONFLICTO', 'Esa cita ya estaba cancelada.');
    c.estado = 'cancelada';
    return { estado: 200, json: { ok: true, estado: 'cancelada' } };
  }
  return error(404, 'NO_ENCONTRADO', 'No encontramos lo que buscas.');
};
