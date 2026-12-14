/**
 * T-054 · Almacén editable de la demo: lo que el dueño configura (precios, servicios, horario, equipo, su negocio) y las
 * ventas que registra a mano. Todo vive en el navegador sobre el MISMO negocio de ejemplo que leen las escenas y el
 * asistente (escenas/datos.ts → base()), así que un cambio se ve en todas las consultas.
 *
 * - Cada cambio es un registro en un diario que se guarda en sessionStorage (con try/catch: sin almacenamiento la demo
 *   sigue, solo que no sobrevive a recargar). Al armar el negocio del día, `reaplicarCambios` vuelve a aplicar el diario.
 * - Nada se guarda sin confirmar: primero se PROPONE (pantalla y voz preguntan "¿Cambio el servicio X a $180?") y solo con el
 *   sí se guarda. El histórico recibe el `deshacer` de cada cambio.
 * - El precio nuevo vale de aquí en adelante: lo ya cobrado se congela (cobrado_centavos) para no reescribir la historia.
 *
 * Cuando el panel lea la API real: POST /panel/ventas ya existe en api-clientes (RegistrarVentaEntrada); servicios,
 * horario y equipo todavía no tienen ruta. Aquí es donde se llamará; la pantalla no cambia.
 */
import { useSyncExternalStore } from 'react';
import { dinero } from '../palabras';
import { ID_DE_PASO, inicioDelDia, type CitaEj, type Datos, type LugarEj, type MetodoPago, type PersonaEj, type ServicioEj } from './ejemplo';
import { ventas } from './consultas';

export type DiaHorario = number | 'todos';
export type CampoNegocio = 'nombre' | 'direccion' | 'telefono';

export type CambioConfig =
  | { tipo: 'precio'; servicio_id: string; centavos: number }
  | { tipo: 'duracion'; servicio_id: string; min: number }
  | { tipo: 'servicio_nuevo'; id: string; nombre: string; centavos: number; duracion_min: number }
  | { tipo: 'servicio_baja'; servicio_id: string }
  /** `abre: null` = ese día no abre. Horas con decimales (9.5 = 9:30). */
  | { tipo: 'horario'; dia: DiaHorario; abre: number | null; cierra: number | null }
  | { tipo: 'persona_nueva'; id: string; nombre: string; entra: number; sale: number }
  | { tipo: 'persona_baja'; persona_id: string }
  | { tipo: 'turno'; persona_id: string; entra: number; sale: number }
  /** Voz que actúa · Un día de la semana que esa persona descansa (`descansa: false` = vuelve a trabajarlo). */
  | { tipo: 'descanso'; persona_id: string; dia: number; descansa: boolean }
  | { tipo: 'negocio'; campo: CampoNegocio; valor: string }
  | { tipo: 'venta'; id: string; servicios: string[]; persona_id: string; monto_centavos: number; metodo: MetodoPago; cliente_id?: string };

export interface Registro { n: number; cuando: number; cambio: CambioConfig }

/** Para qué panel de Configuración es el cambio (la pantalla abre ese). */
export type PanelConfig = 'servicios' | 'negocio' | 'equipo';
export const panelDe = (c: CambioConfig): PanelConfig | 'venta' =>
  c.tipo === 'venta' ? 'venta'
    : c.tipo === 'horario' || c.tipo === 'negocio' ? 'negocio'
      : c.tipo === 'persona_nueva' || c.tipo === 'persona_baja' || c.tipo === 'turno' || c.tipo === 'descanso' ? 'equipo' : 'servicios';

/** Lo que se dice y se anota en el histórico. */
export interface Descripcion { que: string; antes: string; despues: string; pregunta: string; listo: string; /** Llave de lo que se resalta en pantalla. */ marca: string }
export interface Propuesta extends Descripcion { cambio: CambioConfig }
export interface Hecho { propuesta: Propuesta; registro: Registro; deshacer: () => void; cuando: number }

// ── Diario (sessionStorage) ─────────────────────────────────────────────────────────────────────────────────
const LLAVE = 'yakedo-demo-cambios-v1';

function leer(): Registro[] {
  try {
    const t = typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(LLAVE);
    const l = t ? (JSON.parse(t) as Registro[]) : [];
    return Array.isArray(l) ? l.filter((r) => r && typeof r.n === 'number' && r.cambio) : [];
  } catch { return []; }
}
function escribir() {
  try { if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(LLAVE, JSON.stringify(diario)); } catch { /* sin almacenamiento: solo en memoria */ }
}

let diario: Registro[] = leer();
let siguiente = diario.reduce((m, r) => Math.max(m, r.n), 0) + 1;
const reversas = new Map<number, () => void>();

// ── Estado para la pantalla (propuesta pendiente, panel abierto, lo recién cambiado) ───────────────────────
export interface EstadoAlmacen {
  propuesta: Propuesta | null;
  /** Panel de Configuración abierto (lo abre un toque o la voz) y desde cuándo. */
  panel: PanelConfig | null;
  panelDesde: number;
  /** Lo que acaba de cambiar (se resalta y su cifra cuenta). */
  resaltar: { marca: string; cuando: number } | null;
  version: number;
}
let estado: EstadoAlmacen = { propuesta: null, panel: null, panelDesde: 0, resaltar: null, version: 0 };
let ultimoHecho: Hecho | null = null;
const oyentes = new Set<() => void>();
function poner(x: Partial<EstadoAlmacen>) {
  estado = { ...estado, ...x, version: estado.version + 1 };
  oyentes.forEach((f) => f());
}
export const estadoAlmacen = () => estado;
export function suscribirAlmacen(f: () => void) { oyentes.add(f); return () => { oyentes.delete(f); }; }
export function useAlmacen(): EstadoAlmacen { return useSyncExternalStore(suscribirAlmacen, estadoAlmacen, estadoAlmacen); }
export function abrirPanel(panel: PanelConfig | null) { poner({ panel, panelDesde: Date.now() }); }

// ── Formatos ───────────────────────────────────────────────────────────────────────────────────────────────
export const horaTexto = (h: number) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, '0')}`;
export const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const $ = (d: Datos, c: number) => dinero(c, d.negocio.moneda);
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CAMPO: Record<CampoNegocio, string> = { nombre: 'nombre', direccion: 'dirección', telefono: 'teléfono' };
export const METODOS: { id: MetodoPago; texto: string }[] = [
  { id: 'efectivo', texto: 'Efectivo' }, { id: 'tarjeta', texto: 'Tarjeta' }, { id: 'transferencia', texto: 'Transferencia' },
];
const listaY = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

function horarioActual(d: Datos, dia: DiaHorario): string {
  if (dia === 'todos') return `${horaTexto(d.abre)} a ${horaTexto(d.cierra)}`;
  if (!d.dias.includes(dia)) return 'Cerrado';
  const x = d.horarioDias?.[dia] ?? [d.abre, d.cierra];
  return `${horaTexto(x[0])} a ${horaTexto(x[1])}`;
}

/** Texto de un cambio ANTES de aplicarlo (para preguntar y para el histórico). */
export function describir(d: Datos, c: CambioConfig, ahora: Date): Descripcion {
  const serv = (id: string) => d.servicios.find((s) => s.id === id);
  const pers = (id: string) => d.personas.find((p) => p.id === id);
  switch (c.tipo) {
    case 'precio': {
      const s = serv(c.servicio_id)!;
      return { que: `Precio · ${s.nombre}`, antes: $(d, s.precio_centavos), despues: $(d, c.centavos), pregunta: `¿Cambio ${s.nombre} de ${$(d, s.precio_centavos)} a ${$(d, c.centavos)}?`, listo: `Listo: ${s.nombre} ahora cuesta ${$(d, c.centavos)}.`, marca: `precio:${s.id}` };
    }
    case 'duracion': {
      const s = serv(c.servicio_id)!;
      return { que: `Duración · ${s.nombre}`, antes: `${s.duracion_min} min`, despues: `${c.min} min`, pregunta: `¿${s.nombre} dura ${c.min} minutos en vez de ${s.duracion_min}?`, listo: `Listo: ${s.nombre} ahora dura ${c.min} minutos.`, marca: `duracion:${s.id}` };
    }
    case 'servicio_nuevo':
      return { que: `Servicio nuevo · ${c.nombre}`, antes: 'No estaba', despues: `${$(d, c.centavos)} · ${c.duracion_min} min`, pregunta: `¿Agrego ${c.nombre} a ${$(d, c.centavos)}, de ${c.duracion_min} minutos?`, listo: `Listo: ${c.nombre} ya está en tus servicios.`, marca: `precio:${c.id}` };
    case 'servicio_baja': {
      const s = serv(c.servicio_id)!;
      return { que: `Servicio · ${s.nombre}`, antes: $(d, s.precio_centavos), despues: 'Ya no se ofrece', pregunta: `¿Quito ${s.nombre} de tus servicios? Lo que ya vendiste se queda en tus cuentas.`, listo: `Listo: quité ${s.nombre}.`, marca: 'servicios' };
    }
    case 'horario': {
      const cual = c.dia === 'todos' ? 'todos los días' : `el ${DIAS_SEMANA[c.dia]}`;
      const nuevo = c.abre === null || c.cierra === null ? 'Cerrado' : `${horaTexto(c.abre)} a ${horaTexto(c.cierra)}`;
      const pregunta = nuevo === 'Cerrado' ? `¿Cierro ${cual}?` : `¿${mayus(cual)} abres de ${horaTexto(c.abre!)} a ${horaTexto(c.cierra!)}?`;
      return { que: `Horario · ${c.dia === 'todos' ? 'todos los días' : DIAS_SEMANA[c.dia]}`, antes: horarioActual(d, c.dia), despues: nuevo, pregunta, listo: `Listo: ${cual} ${nuevo === 'Cerrado' ? 'está cerrado' : `abres de ${nuevo}`}.`, marca: `horario:${c.dia}` };
    }
    case 'persona_nueva':
      return { que: `Equipo · ${c.nombre}`, antes: 'No estaba', despues: `${horaTexto(c.entra)} a ${horaTexto(c.sale)}`, pregunta: `¿Agrego a ${c.nombre} al equipo, de ${horaTexto(c.entra)} a ${horaTexto(c.sale)}?`, listo: `Listo: ${c.nombre} ya está en tu equipo.`, marca: `turno:${c.id}` };
    case 'persona_baja': {
      const p = pers(c.persona_id)!;
      const otra = d.personas.find((x) => x.id !== p.id);
      const vienen = d.citas.filter((x) => x.persona_id === p.id && x.estado === 'confirmada' && x.inicio > ahora).length;
      const extra = vienen && otra ? ` ${vienen === 1 ? 'Su cita que viene pasa' : `Sus ${vienen} citas que vienen pasan`} con ${otra.nombre}.` : '';
      return { que: `Equipo · ${p.nombre}`, antes: 'En el equipo', despues: 'Ya no está', pregunta: `¿Quito a ${p.nombre} del equipo?${extra}`, listo: `Listo: ${p.nombre} ya no está en el equipo.${extra}`, marca: 'equipo' };
    }
    case 'turno': {
      const p = pers(c.persona_id)!;
      const [e, s] = d.turnos?.[p.nombre] ?? [d.abre, d.cierra];
      return { que: `Turno · ${p.nombre}`, antes: `${horaTexto(e)} a ${horaTexto(s)}`, despues: `${horaTexto(c.entra)} a ${horaTexto(c.sale)}`, pregunta: `¿${p.nombre} entra a las ${horaTexto(c.entra)} y sale a las ${horaTexto(c.sale)}?`, listo: `Listo: ${p.nombre} entra a las ${horaTexto(c.entra)} y sale a las ${horaTexto(c.sale)}.`, marca: `turno:${p.id}` };
    }
    case 'descanso': {
      const p = pers(c.persona_id)!;
      const dia = DIAS_SEMANA[c.dia]!;
      const losDias = `los ${dia}${/o$/.test(dia) ? 's' : ''}`;
      const ya = (d.descansos?.[p.nombre] ?? []).includes(c.dia);
      const antes = ya ? `Descansa el ${dia}` : `Trabaja el ${dia}`;
      return c.descansa
        ? { que: `Descanso · ${p.nombre}`, antes, despues: `Descansa el ${dia}`, pregunta: `¿${p.nombre} descansa ${losDias}?`, listo: `Listo: ${p.nombre} descansa ${losDias}.`, marca: `turno:${p.id}` }
        : { que: `Descanso · ${p.nombre}`, antes, despues: `Trabaja el ${dia}`, pregunta: `¿${p.nombre} vuelve a trabajar ${losDias}?`, listo: `Listo: ${p.nombre} trabaja ${losDias}.`, marca: `turno:${p.id}` };
    }
    case 'negocio': {
      const antes = c.campo === 'nombre' ? d.negocio.nombre : (c.campo === 'direccion' ? d.local?.direccion : d.local?.telefono) ?? '';
      return { que: `Mi negocio · ${CAMPO[c.campo]}`, antes: antes || 'Sin dato', despues: c.valor, pregunta: `¿Cambio el ${CAMPO[c.campo]} a «${c.valor}»?`, listo: `Listo: guardé el ${CAMPO[c.campo]}.`, marca: `negocio:${c.campo}` };
    }
    case 'venta': {
      const hoy = ventas(d, 'hoy', ahora).total;
      const nombres = c.servicios.map((id) => serv(id)?.nombre ?? '').filter(Boolean);
      const p = pers(c.persona_id);
      const cliente = c.cliente_id ? d.clientes.find((x) => x.id === c.cliente_id)?.nombre.split(' ')[0] : undefined;
      const metodo = METODOS.find((m) => m.id === c.metodo)?.texto.toLowerCase() ?? c.metodo;
      const de = `${listaY(nombres) || 'la venta'}${p ? ` con ${p.nombre}` : ''}`;
      return {
        que: `Venta${cliente ? ` · ${cliente}` : ''}`, antes: `Hoy ${$(d, hoy)}`, despues: `Hoy ${$(d, hoy + c.monto_centavos)}`,
        pregunta: `¿Registro ${$(d, c.monto_centavos)} de ${de}, en ${metodo}?`,
        listo: `Listo: registré ${$(d, c.monto_centavos)}. Hoy llevas ${$(d, hoy + c.monto_centavos)}.`, marca: 'venta',
      };
    }
  }
}

// ── Aplicar un cambio (muta el negocio y regresa cómo revertirlo) ──────────────────────────────────────────
const nada = () => {};

function aplicar(d: Datos, r: Registro): () => void {
  const c = r.cambio;
  switch (c.tipo) {
    case 'precio': {
      const s = d.servicios.find((x) => x.id === c.servicio_id);
      if (!s) return nada;
      const antes = s.precio_centavos;
      // Lo que ya pasó se cobró al precio de antes.
      const congeladas = d.citas.filter((x) => x.servicio_id === s.id && x.cobrado_centavos === undefined && x.inicio.getTime() <= r.cuando);
      congeladas.forEach((x) => { x.cobrado_centavos = antes; });
      s.precio_centavos = c.centavos;
      return () => { s.precio_centavos = antes; congeladas.forEach((x) => { delete x.cobrado_centavos; }); };
    }
    case 'duracion': {
      const s = d.servicios.find((x) => x.id === c.servicio_id);
      if (!s) return nada;
      const antes = s.duracion_min;
      s.duracion_min = c.min;
      return () => { s.duracion_min = antes; };
    }
    case 'servicio_nuevo': {
      if (d.servicios.some((x) => x.id === c.id)) return nada;
      const s: ServicioEj = { id: c.id, nombre: c.nombre, duracion_min: c.duracion_min, precio_centavos: c.centavos, peso: 0 };
      d.servicios.push(s);
      const quienes = d.personas.filter((p) => !p.servicios.includes(c.id));
      quienes.forEach((p) => p.servicios.push(c.id));
      return () => {
        d.servicios = d.servicios.filter((x) => x !== s);
        quienes.forEach((p) => { p.servicios = p.servicios.filter((id) => id !== c.id); });
      };
    }
    case 'servicio_baja': {
      const k = d.servicios.findIndex((x) => x.id === c.servicio_id);
      if (k < 0) return nada;
      const s = d.servicios[k]!;
      const congeladas = d.citas.filter((x) => x.servicio_id === s.id && x.cobrado_centavos === undefined);
      congeladas.forEach((x) => { x.cobrado_centavos = s.precio_centavos; });
      d.servicios.splice(k, 1);
      d.bajas ??= { servicios: [], personas: [] };
      d.bajas.servicios.push(s);
      const quienes = d.personas.filter((p) => p.servicios.includes(s.id));
      quienes.forEach((p) => { p.servicios = p.servicios.filter((id) => id !== s.id); });
      return () => {
        d.servicios.splice(Math.min(k, d.servicios.length), 0, s);
        if (d.bajas) d.bajas.servicios = d.bajas.servicios.filter((x) => x !== s);
        quienes.forEach((p) => p.servicios.push(s.id));
        congeladas.forEach((x) => { delete x.cobrado_centavos; });
      };
    }
    case 'horario': {
      const foto = { dias: [...d.dias], abre: d.abre, cierra: d.cierra, horarioDias: d.horarioDias ? { ...d.horarioDias } : undefined };
      if (c.dia === 'todos') {
        if (c.abre !== null && c.cierra !== null) { d.abre = c.abre; d.cierra = c.cierra; d.horarioDias = undefined; }
      } else if (c.abre === null || c.cierra === null) {
        d.dias = d.dias.filter((x) => x !== c.dia);
        if (d.horarioDias) delete d.horarioDias[c.dia];
      } else {
        if (!d.dias.includes(c.dia)) d.dias = [...d.dias, c.dia].sort((a, b) => a - b);
        d.horarioDias = { ...(d.horarioDias ?? {}) };
        if (c.abre === d.abre && c.cierra === d.cierra) delete d.horarioDias[c.dia];
        else d.horarioDias[c.dia] = [c.abre, c.cierra];
      }
      return () => { d.dias = foto.dias; d.abre = foto.abre; d.cierra = foto.cierra; d.horarioDias = foto.horarioDias; };
    }
    case 'persona_nueva': {
      if (d.personas.some((p) => p.id === c.id)) return nada;
      const p: PersonaEj = { id: c.id, nombre: c.nombre, servicios: d.servicios.map((s) => s.id), carga: 0 };
      d.personas.push(p);
      const turnos = d.turnos;
      d.turnos = { ...(turnos ?? {}), [c.nombre]: [c.entra, c.sale] };
      const lugares = d.lugares;
      if (lugares) {
        const nombre = mayus(d.negocio.vocabulario.lugar ?? 'lugar');
        const n = lugares.length + 1;
        // Se reparten parejo a lo ancho del plano.
        d.lugares = [...lugares, { id: `l-${c.id}`, nombre: `${nombre} ${n}`, persona: c.nombre, x: 0, y: lugares[0]?.y ?? 0.3 }]
          .map((l, i, todos): LugarEj => ({ ...l, x: Math.round(((i + 1) / (todos.length + 1)) * 100) / 100 }));
      }
      return () => { d.personas = d.personas.filter((x) => x !== p); d.turnos = turnos; d.lugares = lugares; };
    }
    case 'persona_baja': {
      const k = d.personas.findIndex((p) => p.id === c.persona_id);
      if (k < 0 || d.personas.length <= 1) return nada;
      const p = d.personas[k]!;
      const otra = d.personas.find((x) => x.id !== p.id)!;
      // Desde hoy, sus citas pasan con otra persona (la historia se queda con su nombre).
      const hoy = inicioDelDia(new Date(r.cuando)).getTime();
      const movidas = d.citas.filter((x) => x.persona_id === p.id && x.inicio.getTime() >= hoy);
      movidas.forEach((x) => { x.persona_id = otra.id; });
      d.personas.splice(k, 1);
      d.bajas ??= { servicios: [], personas: [] };
      d.bajas.personas.push(p);
      const lugares = d.lugares;
      if (lugares) d.lugares = lugares.filter((l) => l.persona !== p.nombre);
      return () => {
        d.personas.splice(Math.min(k, d.personas.length), 0, p);
        if (d.bajas) d.bajas.personas = d.bajas.personas.filter((x) => x !== p);
        movidas.forEach((x) => { x.persona_id = p.id; });
        d.lugares = lugares;
      };
    }
    case 'turno': {
      const p = d.personas.find((x) => x.id === c.persona_id);
      if (!p) return nada;
      const turnos = d.turnos;
      d.turnos = { ...(turnos ?? {}), [p.nombre]: [c.entra, c.sale] };
      return () => { d.turnos = turnos; };
    }
    case 'descanso': {
      const p = d.personas.find((x) => x.id === c.persona_id);
      if (!p) return nada;
      const antes = d.descansos;
      const suyos = (antes?.[p.nombre] ?? []).filter((x) => x !== c.dia);
      d.descansos = { ...(antes ?? {}), [p.nombre]: c.descansa ? [...suyos, c.dia].sort((a, b) => a - b) : suyos };
      return () => { d.descansos = antes; };
    }
    case 'negocio': {
      const nombre = d.negocio.nombre;
      const local = d.local;
      if (c.campo === 'nombre') d.negocio.nombre = c.valor;
      else d.local = { direccion: local?.direccion ?? '', telefono: local?.telefono ?? '', [c.campo]: c.valor };
      return () => { d.negocio.nombre = nombre; d.local = local; };
    }
    case 'venta': {
      // Una "cita" atendida que termina en el momento del cobro, por servicio (así cuenta en ventas, por persona y por servicio).
      const servs = c.servicios.map((id) => d.servicios.find((s) => s.id === id)).filter((s): s is ServicioEj => !!s);
      const lista = servs.length ? servs : [d.servicios[0]!];
      const suma = lista.reduce((t, s) => t + s.precio_centavos, 0);
      let fin = r.cuando;
      let resto = c.monto_centavos;
      const nuevas: CitaEj[] = lista.map((s, i) => {
        const parte = i === lista.length - 1 ? resto : Math.round((c.monto_centavos * (suma ? s.precio_centavos / suma : 1 / lista.length)));
        resto -= parte;
        const cita: CitaEj = {
          id: `${c.id}-${i}`, persona_id: c.persona_id, servicio_id: s.id, cliente_id: c.cliente_id ?? ID_DE_PASO,
          inicio: new Date(fin - s.duracion_min * 60000), fin: new Date(fin), estado: 'atendida', cobrado_centavos: parte, venta: { metodo: c.metodo },
        };
        fin -= s.duracion_min * 60000;
        return cita;
      });
      d.citas.push(...nuevas);
      d.citas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
      return () => { d.citas = d.citas.filter((x) => !nuevas.includes(x)); };
    }
  }
}

/** Al armar el negocio del día: vuelve a aplicar lo que el dueño cambió en esta sesión. */
export function reaplicarCambios(d: Datos) {
  reversas.clear();
  for (const r of diario) {
    try { reversas.set(r.n, aplicar(d, r)); } catch { /* un cambio que ya no aplica se ignora */ }
  }
}

/** Guarda un cambio YA confirmado. */
export function guardar(d: Datos, cambio: CambioConfig, ahora: Date): { registro: Registro; deshacer: () => void } {
  const registro: Registro = { n: siguiente++, cuando: ahora.getTime(), cambio };
  reversas.set(registro.n, aplicar(d, registro));
  diario = [...diario, registro];
  escribir();
  const marca = describirMarca(cambio);
  const panel = panelDe(cambio);
  poner({ resaltar: { marca, cuando: Date.now() }, ...(panel !== 'venta' ? { panel, panelDesde: Date.now() } : {}) });
  return { registro, deshacer: () => { deshacerCambio(registro.n); } };
}

function describirMarca(c: CambioConfig): string {
  switch (c.tipo) {
    case 'precio': case 'duracion': return `${c.tipo}:${c.servicio_id}`;
    case 'servicio_nuevo': return `precio:${c.id}`;
    case 'horario': return `horario:${c.dia}`;
    case 'persona_nueva': return `turno:${c.id}`;
    case 'turno': case 'descanso': return `turno:${c.persona_id}`;
    case 'negocio': return `negocio:${c.campo}`;
    case 'venta': return 'venta';
    default: return c.tipo;
  }
}

export function deshacerCambio(n: number): boolean {
  const rev = reversas.get(n);
  if (!rev) return false;
  rev();
  reversas.delete(n);
  diario = diario.filter((r) => r.n !== n);
  escribir();
  if (ultimoHecho?.registro.n === n) ultimoHecho = null;
  poner({ resaltar: null });
  return true;
}

// ── Proponer → confirmar ───────────────────────────────────────────────────────────────────────────────────
export function proponer(d: Datos, cambio: CambioConfig, ahora: Date): Propuesta {
  const propuesta: Propuesta = { ...describir(d, cambio, ahora), cambio };
  const panel = panelDe(cambio);
  poner({ propuesta, ...(panel !== 'venta' ? { panel, panelDesde: Date.now() } : {}) });
  return propuesta;
}
export const propuestaActual = () => estado.propuesta;
export function descartarPropuesta() { if (estado.propuesta) poner({ propuesta: null }); }

/** El sí del dueño: guarda la propuesta pendiente. null si no había nada que confirmar. */
export function confirmarPropuesta(d: Datos, ahora: Date): Hecho | null {
  const p = estado.propuesta;
  if (!p) return null;
  const { registro, deshacer } = guardar(d, p.cambio, ahora);
  ultimoHecho = { propuesta: p, registro, deshacer, cuando: Date.now() };
  poner({ propuesta: null });
  return ultimoHecho;
}

/** Lo último que se confirmó (para no guardar dos veces si la voz y la herramienta confirman lo mismo). */
export function ultimoConfirmado(dentroDeMs = 30_000): Hecho | null {
  return ultimoHecho && Date.now() - ultimoHecho.cuando <= dentroDeMs ? ultimoHecho : null;
}

/** Mismo cambio (sin contar ids generados). */
export function mismoCambio(a: CambioConfig, b: CambioConfig): boolean {
  const sinId = (c: CambioConfig) => JSON.stringify({ ...c, id: undefined });
  return sinId(a) === sinId(b);
}

/** "X y Y": lo que se cobró en una venta (con los nombres de hoy). */
export function queSeCobro(d: Datos, servicios: string[]): string {
  return listaY(servicios.map((id) => d.servicios.find((s) => s.id === id)?.nombre ?? '').filter(Boolean));
}

/** Ids nuevos (servicio, persona, venta). */
export const nuevoId = (pre: string) => `${pre}-${Date.now().toString(36)}-${Math.round(Math.random() * 1e6).toString(36)}`;

/** Solo pruebas: diario y estado en blanco. */
export function _vaciarAlmacen() {
  diario = []; siguiente = 1; reversas.clear(); ultimoHecho = null;
  estado = { propuesta: null, panel: null, panelDesde: 0, resaltar: null, version: 0 };
  try { sessionStorage?.removeItem(LLAVE); } catch { /* nada */ }
}
export const _diario = () => diario;
