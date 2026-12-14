/**
 * Pendiente 7 (Eddy, 12 dic) · Ediciones en vivo: lo que enseña la ventana de vidrio cuando el dueño pide un cambio.
 *
 * No cambia cómo se proponen ni cómo se confirman los cambios (datos/almacen.ts): solo ESCUCHA al almacén.
 *   - Hay una propuesta nueva (voz, texto o un toque en Configuración/Registrar) → fase 'propuesta': la ventana se abre
 *     con la sección editándose (el valor viejo se tacha, el nuevo entra o la cifra rueda) y pregunta "¿Lo guardo?".
 *   - Se confirmó (con el sí de la voz, la barra de siempre o el botón de la ventana) → fase 'aplicada': la ventana
 *     dice "Guardado" con el valor que de verdad quedó en el negocio y se cierra sola.
 *   - Se descartó → se cierra.
 * Sin palabras de un giro escritas a mano: los nombres salen de los datos y del vocabulario.
 */
import { dinero } from '../palabras';
import { base } from '../escenas/datos';
import { ventas } from '../datos/consultas';
import type { Datos } from '../datos/ejemplo';
import {
  DIAS_SEMANA, estadoAlmacen, horaTexto, queSeCobro, suscribirAlmacen, ultimoConfirmado, type CambioConfig, type Propuesta,
} from '../datos/almacen';

export type SeccionEdicion = 'config' | 'ventas' | 'equipo';
/** igual = contexto (tenue) · cambia = viejo tachado y nuevo · entra = fila nueva · sale = fila que se va. */
export type ModoFila = 'igual' | 'cambia' | 'entra' | 'sale';

export interface FilaEdicion {
  id: string;
  etiqueta: string;
  /** Lo que se ve hoy. */
  antes: string;
  /** Lo que queda (solo en la fila que cambia, entra o sale). */
  despues?: string;
  /** Si es cifra, rueda de `de` a `a` (centavos o minutos). */
  numero?: { de: number; a: number; formato: 'dinero' | 'min' };
  modo: ModoFila;
}

export interface VistaEdicion {
  seccion: SeccionEdicion;
  titulo: string;
  filas: FilaEdicion[];
  moneda: string;
  pregunta: string;
  listo: string;
  cambio: CambioConfig;
}

export type FaseEdicion = 'cerrada' | 'propuesta' | 'aplicada';
export interface EstadoEdicion {
  fase: FaseEdicion;
  vista: VistaEdicion | null;
  /** Solo en 'aplicada': la cifra que quedó guardada en el negocio (precio, minutos o lo vendido hoy). */
  aplicado?: number;
  /** Cambia con cada ventana nueva (llave para reiniciar la animación). */
  n: number;
}

const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const MAX_FILAS = 5;
/** Lunes primero (como se lee la semana). */
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

export const seccionDe = (c: CambioConfig): SeccionEdicion =>
  c.tipo === 'venta' ? 'ventas' : c.tipo === 'persona_nueva' || c.tipo === 'persona_baja' || c.tipo === 'turno' || c.tipo === 'descanso' ? 'equipo' : 'config';

function horarioDe(d: Datos, dia: number): string {
  if (!d.dias.includes(dia)) return 'Cerrado';
  const x = d.horarioDias?.[dia] ?? [d.abre, d.cierra];
  return `${horaTexto(x[0])} a ${horaTexto(x[1])}`;
}
function turnoDe(d: Datos, nombre: string): string {
  const [e, s] = d.turnos?.[nombre] ?? [d.abre, d.cierra];
  const descansa = (d.descansos?.[nombre] ?? []).map((k) => DIAS_SEMANA[k]!.slice(0, 3)).join(', ');
  return `${horaTexto(e)} a ${horaTexto(s)}${descansa ? ` · descansa ${descansa}` : ''}`;
}

/** Hasta MAX_FILAS filas, siempre con la que cambia adentro (y sus vecinas de contexto). */
function acotar(filas: FilaEdicion[]): FilaEdicion[] {
  if (filas.length <= MAX_FILAS) return filas;
  const k = Math.max(0, filas.findIndex((f) => f.modo !== 'igual'));
  const desde = Math.min(Math.max(0, k - 2), filas.length - MAX_FILAS);
  return filas.slice(desde, desde + MAX_FILAS);
}

/** La sección como se ve en la ventana: sus filas, con la del cambio marcada (antes → después). */
export function vistaDe(p: Propuesta, d: Datos, ahora: Date): VistaEdicion {
  const c = p.cambio;
  const moneda = d.negocio.moneda;
  const v = d.negocio.vocabulario;
  const comun = { seccion: seccionDe(c), moneda, listo: p.listo, cambio: c, pregunta: '¿Lo guardo?' };
  switch (c.tipo) {
    case 'precio':
    case 'duracion': {
      const precio = c.tipo === 'precio';
      const filas = d.servicios.map<FilaEdicion>((s) => {
        const de = precio ? s.precio_centavos : s.duracion_min;
        const texto = precio ? dinero(de, moneda) : `${de} min`;
        if (s.id !== c.servicio_id) return { id: s.id, etiqueta: s.nombre, antes: texto, modo: 'igual' };
        const a = c.tipo === 'precio' ? c.centavos : c.min;
        return { id: s.id, etiqueta: s.nombre, antes: texto, despues: p.despues, numero: { de, a, formato: precio ? 'dinero' : 'min' }, modo: 'cambia' };
      });
      return { ...comun, titulo: precio ? 'Cambiando el precio' : 'Cambiando cuánto dura', filas: acotar(filas) };
    }
    case 'servicio_nuevo': {
      const filas: FilaEdicion[] = d.servicios.map((s) => ({ id: s.id, etiqueta: s.nombre, antes: dinero(s.precio_centavos, moneda), modo: 'igual' }));
      filas.push({ id: c.id, etiqueta: c.nombre, antes: '', despues: dinero(c.centavos, moneda), numero: { de: 0, a: c.centavos, formato: 'dinero' }, modo: 'entra' });
      return { ...comun, titulo: `Agregando a tus ${v.servicios ?? 'servicios'}`, filas: acotar(filas), pregunta: '¿Lo agrego?' };
    }
    case 'servicio_baja': {
      const filas = d.servicios.map<FilaEdicion>((s) => (s.id === c.servicio_id
        ? { id: s.id, etiqueta: s.nombre, antes: dinero(s.precio_centavos, moneda), despues: p.despues, modo: 'sale' }
        : { id: s.id, etiqueta: s.nombre, antes: dinero(s.precio_centavos, moneda), modo: 'igual' }));
      return { ...comun, titulo: `Quitando de tus ${v.servicios ?? 'servicios'}`, filas: acotar(filas), pregunta: '¿Lo quito?' };
    }
    case 'horario': {
      if (c.dia === 'todos') {
        return { ...comun, titulo: 'Cambiando tu horario', filas: [{ id: 'todos', etiqueta: 'Todos los días', antes: p.antes, despues: p.despues, modo: 'cambia' }] };
      }
      const filas = ORDEN_DIAS.map<FilaEdicion>((k) => (k === c.dia
        ? { id: `dia-${k}`, etiqueta: mayus(DIAS_SEMANA[k]!), antes: p.antes, despues: p.despues, modo: 'cambia' }
        : { id: `dia-${k}`, etiqueta: mayus(DIAS_SEMANA[k]!), antes: horarioDe(d, k), modo: 'igual' }));
      return { ...comun, titulo: 'Cambiando tu horario', filas: acotar(filas) };
    }
    case 'persona_nueva':
    case 'persona_baja':
    case 'descanso':
    case 'turno': {
      const filas = d.personas.map<FilaEdicion>((x) => {
        const turno = turnoDe(d, x.nombre);
        if (c.tipo === 'persona_baja' && x.id === c.persona_id) return { id: x.id, etiqueta: x.nombre, antes: turno, despues: p.despues, modo: 'sale' };
        if ((c.tipo === 'turno' || c.tipo === 'descanso') && x.id === c.persona_id) return { id: x.id, etiqueta: x.nombre, antes: p.antes, despues: p.despues, modo: 'cambia' };
        return { id: x.id, etiqueta: x.nombre, antes: turno, modo: 'igual' };
      });
      if (c.tipo === 'persona_nueva') filas.push({ id: c.id, etiqueta: c.nombre, antes: '', despues: p.despues, modo: 'entra' });
      const titulo = c.tipo === 'persona_nueva' ? 'Sumando a tu equipo' : c.tipo === 'persona_baja' ? 'Quitando del equipo' : c.tipo === 'descanso' ? 'Cambiando su descanso' : 'Cambiando el turno';
      const pregunta = c.tipo === 'persona_nueva' ? '¿La agrego?' : c.tipo === 'persona_baja' ? '¿La quito?' : '¿Lo guardo?';
      return { ...comun, titulo, filas: acotar(filas), pregunta };
    }
    case 'negocio': {
      const campos = [
        { id: 'nombre' as const, etiqueta: 'Nombre', valor: d.negocio.nombre },
        { id: 'direccion' as const, etiqueta: 'Dirección', valor: d.local?.direccion ?? '' },
        { id: 'telefono' as const, etiqueta: 'Teléfono', valor: d.local?.telefono ?? '' },
      ];
      const filas = campos.map<FilaEdicion>((f) => (f.id === c.campo
        ? { id: f.id, etiqueta: f.etiqueta, antes: p.antes, despues: p.despues, modo: 'cambia' }
        : { id: f.id, etiqueta: f.etiqueta, antes: f.valor || 'Sin dato', modo: 'igual' }));
      return { ...comun, titulo: 'Cambiando tu negocio', filas };
    }
    case 'venta': {
      const hoy = ventas(d, 'hoy', ahora).total;
      const persona = d.personas.find((x) => x.id === c.persona_id)?.nombre;
      const cliente = c.cliente_id ? d.clientes.find((x) => x.id === c.cliente_id)?.nombre.split(' ')[0] : undefined;
      const que = queSeCobro(d, c.servicios);
      const filas: FilaEdicion[] = [
        { id: 'cobro', etiqueta: cliente ?? (que || 'Cobro'), antes: '', despues: `${dinero(c.monto_centavos, moneda)}${persona ? ` con ${persona}` : ''}`, modo: 'entra' },
        { id: 'hoy', etiqueta: 'Hoy llevas', antes: dinero(hoy, moneda), despues: dinero(hoy + c.monto_centavos, moneda), numero: { de: hoy, a: hoy + c.monto_centavos, formato: 'dinero' }, modo: 'cambia' },
      ];
      return { ...comun, titulo: 'Registrando la venta', filas, pregunta: '¿La registro?' };
    }
  }
}

/** La cifra que de verdad quedó guardada (para comprobar que es la que se pidió). */
export function valorAplicado(d: Datos, c: CambioConfig, ahora: Date): number | undefined {
  switch (c.tipo) {
    case 'precio': return d.servicios.find((s) => s.id === c.servicio_id)?.precio_centavos;
    case 'duracion': return d.servicios.find((s) => s.id === c.servicio_id)?.duracion_min;
    case 'servicio_nuevo': return d.servicios.find((s) => s.id === c.id)?.precio_centavos;
    case 'venta': return ventas(d, 'hoy', ahora).total;
    default: return undefined;
  }
}

// ── Estado de la ventana (escucha al almacén) ───────────────────────────────────────────────────────────────
let estado: EstadoEdicion = { fase: 'cerrada', vista: null, n: 0 };
let vigente: Propuesta | null = null;
let quitarOyente: (() => void) | null = null;
const oyentes = new Set<() => void>();
function poner(x: Partial<EstadoEdicion>) {
  estado = { ...estado, ...x };
  oyentes.forEach((f) => f());
}

function alCambiarAlmacen() {
  const e = estadoAlmacen();
  if (e.propuesta && e.propuesta !== vigente) {
    vigente = e.propuesta;
    const { d, ahora } = base();
    poner({ fase: 'propuesta', vista: vistaDe(e.propuesta, d, ahora), aplicado: undefined, n: estado.n + 1 });
    return;
  }
  if (!e.propuesta && vigente) {
    const antes = vigente;
    vigente = null;
    const h = ultimoConfirmado(10_000);
    if (h && h.propuesta === antes && estado.vista) {
      const { d, ahora } = base();
      poner({ fase: 'aplicada', aplicado: valorAplicado(d, antes.cambio, ahora) });
    } else {
      poner({ fase: 'cerrada' });
    }
  }
}

/** Empieza a escuchar al almacén (una sola vez). */
export function observarAlmacen() {
  if (quitarOyente) return;
  vigente = estadoAlmacen().propuesta;
  quitarOyente = suscribirAlmacen(alCambiarAlmacen);
}
export const estadoEdicion = () => estado;
export function suscribirEdicion(f: () => void) { oyentes.add(f); return () => { oyentes.delete(f); }; }
/** La ventana ya se fue (sola, con "Listo" o con Esc después de guardar). */
export function cerrarEdicion() { if (estado.fase !== 'cerrada') poner({ fase: 'cerrada' }); }

/** Solo pruebas. */
export function _reiniciarEdicion() {
  quitarOyente?.(); quitarOyente = null; vigente = null;
  estado = { fase: 'cerrada', vista: null, n: 0 };
}

// ── Voz que actúa (14 dic) · ¿El dueño está escribiendo en la caja de preguntas? ─────────────────────────────────
// Si escribió la orden, contesta escribiendo ("sí", "no, mejor a 300") en la misma caja: el foco se queda ahí en vez de
// irse al botón Guardar. Al pasar del orbe grande a la escena la caja es otra, por eso se recuerda la última tecla.
let ultimaTecla = -Infinity;
/** Lo que dura "está escribiendo" (el asistente puede tardar en contestar); un toque fuera de la caja lo apaga. */
const ESCRIBIENDO_MS = 60_000;
const CAJA = '.orbe__entrada';
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => { if ((e.target as HTMLElement | null)?.matches?.(CAJA)) ultimaTecla = performance.now(); }, { capture: true });
  window.addEventListener('pointerdown', (e) => { if (!(e.target as HTMLElement | null)?.closest?.(CAJA)) ultimaTecla = -Infinity; }, { capture: true });
}
export const estaEscribiendo = () =>
  (typeof document !== 'undefined' && !!(document.activeElement as HTMLElement | null)?.matches?.(CAJA)) || performance.now() - ultimaTecla < ESCRIBIENDO_MS;
/** El foco a la caja de preguntas que se ve ahora. */
export function enfocarCaja(intentos = 12) {
  // La caja del dock entra con la escena: si todavía no está, se reintenta un momento.
  const caja = [...document.querySelectorAll<HTMLInputElement>(CAJA)].find((x) => x.getClientRects().length > 0 && !x.disabled);
  if (caja) { if (document.activeElement !== caja) caja.focus({ preventScroll: true }); return; }
  if (intentos > 0) setTimeout(() => enfocarCaja(intentos - 1), 60);
}
