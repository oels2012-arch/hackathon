/**
 * T-052 · Lo que hay DETRÁS de cada fila y cada barra de una respuesta: quién es (cliente, persona del equipo,
 * servicio o un día) y su ficha para abrirla con un toque. Funciones puras sobre los datos del negocio (las prueba
 * test/t052-datos-vivos.test.ts). Las palabras del giro salen del vocabulario, nunca escritas aquí.
 */
import { agenda, buscarClientes, clienteInfo, equipo, servicios } from '../datos/consultas';
import { esDePaso, inicioDelDia, sumarDias, type Datos } from '../datos/ejemplo';
import { dinero, haceDias, hora, mayuscula, numero, palabras } from '../palabras';

export type Entidad =
  | { tipo: 'cliente'; id: string; nombre: string }
  | { tipo: 'persona'; id: string; nombre: string }
  | { tipo: 'servicio'; id: string; nombre: string };

/** Un dato de la ficha: cifra grande + qué es. */
export interface DatoFicha { etiqueta: string; valor: string }
/** Una cita en columnas: hora → cliente → servicio → persona (como se lee, de izquierda a derecha). */
export interface CitaEnFila { hora: string; cliente: string; servicio: string; persona: string; estado: string; inicio: Date }
export interface Ficha {
  entidad: Entidad;
  datos: DatoFicha[];
  /** Título de la lista de abajo ("Sus últimas visitas", "Su próxima cita"…). */
  listaTitulo?: string;
  lista?: { cuando: string; que: string; quien: string }[];
  /** Pregunta para seguir platicando de esto con el asistente. */
  pregunta: string;
}

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** "Carlos (%)" → "Carlos". */
const limpia = (s: string) => s.replace(/\s*\([^)]*\)\s*$/, '').trim();

/** Quién es lo que nombra un texto suelto (etiqueta de una barra, celda de una tabla). */
export function entidadDeTexto(d: Datos, texto: string, preferir?: Entidad['tipo']): Entidad | null {
  const t = sinAcentos(limpia(texto));
  if (!t || t === '—') return null;
  const persona = d.personas.find((p) => sinAcentos(p.nombre) === t);
  const servicio = d.servicios.find((s) => sinAcentos(s.nombre) === t);
  const cliente = d.clientes.find((c) => sinAcentos(c.nombre) === t);
  const orden: Entidad['tipo'][] = preferir ? [preferir, 'cliente', 'persona', 'servicio'] : ['cliente', 'persona', 'servicio'];
  for (const tipo of orden) {
    if (tipo === 'persona' && persona) return { tipo, id: persona.id, nombre: persona.nombre };
    if (tipo === 'servicio' && servicio) return { tipo, id: servicio.id, nombre: servicio.nombre };
    if (tipo === 'cliente' && cliente && !esDePaso(cliente.id)) return { tipo, id: cliente.id, nombre: cliente.nombre };
  }
  // Las escenas dicen al cliente por su nombre de pila: si la columna es de clientes, se busca.
  if (preferir === 'cliente') {
    const c = buscarClientes(d, texto)[0];
    if (c && !esDePaso(c.id)) return { tipo: 'cliente', id: c.id, nombre: c.nombre };
  }
  return null;
}

/** Qué es cada columna, por su encabezado (el vocabulario del negocio). */
export function tipoDeColumna(d: Datos, encabezado: string): Entidad['tipo'] | null {
  const v = palabras(d.negocio.vocabulario);
  const h = sinAcentos(encabezado);
  if (h === sinAcentos(v.cliente) || h === sinAcentos(v.clientes)) return 'cliente';
  if (h === sinAcentos(v.persona) || h === sinAcentos(v.personas)) return 'persona';
  if (h === sinAcentos(v.servicio) || h === sinAcentos(v.servicios)) return 'servicio';
  return null;
}

/** La entidad de una fila: primero la columna de clientes, luego la de personas, luego la de servicios. */
export function entidadDeFila(d: Datos, encabezados: string[], fila: string[]): Entidad | null {
  const tipos = encabezados.map((h) => tipoDeColumna(d, h));
  for (const quiero of ['cliente', 'persona', 'servicio'] as const) {
    const j = tipos.indexOf(quiero);
    if (j >= 0 && fila[j]) {
      const e = entidadDeTexto(d, fila[j]!, quiero);
      if (e) return e;
    }
  }
  // Sin encabezado que la diga (p. ej. "Dato / Valor"): la primera celda que nombre a alguien.
  if (tipos.every((t) => t === null) && fila[0]) return entidadDeTexto(d, fila[0]);
  return null;
}

const fechaCorta = (f: Date) => f.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');

export function fichaDe(d: Datos, e: Entidad, ahora: Date = new Date()): Ficha {
  const v = palabras(d.negocio.vocabulario);
  const $ = (c: number) => dinero(c, d.negocio.moneda);
  const nombre = (lista: { id: string; nombre: string }[], id: string) => lista.find((x) => x.id === id)?.nombre ?? '—';

  if (e.tipo === 'cliente') {
    const c = clienteInfo(d, e.id, ahora);
    const hechas = d.citas
      .filter((x) => x.cliente_id === e.id && x.estado === 'atendida' && x.inicio <= ahora)
      .sort((a, b) => b.inicio.getTime() - a.inicio.getTime());
    const ultima = hechas[0];
    return {
      entidad: e,
      datos: [
        { etiqueta: 'visitas', valor: numero(c?.visitas ?? 0) },
        { etiqueta: 'último', valor: ultima ? nombre(d.servicios, ultima.servicio_id) : '—' },
        { etiqueta: 'gasto total', valor: $(c?.gastado ?? 0) },
        { etiqueta: `${v.persona} favorito`, valor: c?.persona_favorita ?? '—' },
      ],
      listaTitulo: hechas.length ? 'Sus últimas visitas' : undefined,
      lista: hechas.slice(0, 4).map((x) => ({ cuando: `${mayuscula(fechaCorta(x.inicio))} · ${haceDias(x.inicio, ahora)}`, que: nombre(d.servicios, x.servicio_id), quien: nombre(d.personas, x.persona_id) })),
      pregunta: `¿Qué se hizo ${e.nombre.split(' ')[0]} la última vez?`,
    };
  }
  if (e.tipo === 'persona') {
    const p = equipo(d, ahora).find((x) => x.id === e.id);
    const prox = d.citas
      .filter((x) => x.persona_id === e.id && x.estado === 'confirmada' && x.inicio > ahora)
      .sort((a, b) => a.inicio.getTime() - b.inicio.getTime())
      .slice(0, 4);
    return {
      entidad: e,
      datos: [
        { etiqueta: 'vendió este mes', valor: $(p?.ventas_mes ?? 0) },
        { etiqueta: `${v.servicios} este mes`, valor: numero(p?.citas_mes ?? 0) },
        { etiqueta: 'agenda llena esta semana', valor: `${p?.ocupacion_semana ?? 0}%` },
      ],
      listaTitulo: prox.length ? 'Lo que sigue' : undefined,
      lista: prox.map((x) => ({ cuando: `${mayuscula(fechaCorta(x.inicio))} ${hora(x.inicio)}`, que: nombre(d.clientes, x.cliente_id), quien: nombre(d.servicios, x.servicio_id) })),
      pregunta: `¿Cuánto lleva ${e.nombre} este mes?`,
    };
  }
  const s = servicios(d, ahora).find((x) => x.id === e.id);
  return {
    entidad: e,
    datos: [
      { etiqueta: 'precio', valor: $(s?.precio ?? 0) },
      { etiqueta: 'dura', valor: `${s?.duracion_min ?? 0} min` },
      { etiqueta: 'cobrados este mes', valor: numero(s?.vendidos_mes ?? 0) },
      { etiqueta: 'dejó este mes', valor: $(s?.dinero_mes ?? 0) },
    ],
    listaTitulo: s?.quienes.length ? `Lo hacen` : undefined,
    lista: (s?.quienes ?? []).map((q) => ({ cuando: q, que: '', quien: '' })),
    pregunta: `¿Cuánto cuesta ${e.nombre}?`,
  };
}

const ESTADO: Record<string, string> = { atendida: 'Atendida', confirmada: 'Confirmada', cancelada: 'Canceló', no_vino: 'No vino' };

/** Las citas de un día, en orden de hora, listas para leerse en columnas. */
export function citasDeUnDia(d: Datos, fecha: Date, hora0?: number): CitaEnFila[] {
  const a = agenda(d, inicioDelDia(fecha));
  return a.personas
    .flatMap((p) => p.citas.map((c) => ({ c, persona: p.nombre })))
    .filter(({ c }) => hora0 === undefined || new Date(c.inicio).getHours() === hora0)
    .sort((x, y) => x.c.inicio.localeCompare(y.c.inicio))
    .map(({ c, persona }) => ({ hora: hora(c.inicio), cliente: c.cliente, servicio: c.servicio, persona, estado: ESTADO[c.estado] ?? c.estado, inicio: new Date(c.inicio) }));
}

const CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];

/**
 * Qué día es cada etiqueta de una serie ("vie", "lun 7", "12", o una hora "10" si la serie es de hoy).
 * - Con un punto resaltado (ventas de un día): son los últimos días que abrió, terminando en el resaltado.
 * - Sin resaltar y con días de la semana: la semana actual (lunes a domingo).
 * - Números de 1 a 31: días del mes actual. Horas (9–21) con `deHoy`: hoy.
 * Devuelve la fecha y, si es una hora, la hora.
 */
export function fechasDeSerie(etiquetas: string[], ahora: Date, opciones: { foco?: number; deHoy?: boolean } = {}): ({ fecha: Date; hora?: number } | null)[] {
  const hoy = inicioDelDia(ahora);
  if (opciones.deHoy) return etiquetas.map((e) => (/^\d{1,2}$/.test(e) ? { fecha: hoy, hora: Number(e) } : null));
  const dow = (e: string) => CORTOS.indexOf(sinAcentos(e).slice(0, 3).replace('mie', 'mié').replace('sab', 'sáb'));
  // "lun 7": día del mes explícito.
  const conNumero = etiquetas.map((e) => /^([a-zéá]{3})\s+(\d{1,2})$/i.exec(e.trim()));
  if (conNumero.every(Boolean)) {
    return conNumero.map((m) => {
      const n = Number(m![2]);
      for (let k = 0; k < 45; k++) { const f = sumarDias(hoy, -k); if (f.getDate() === n) return { fecha: f }; }
      return null;
    });
  }
  if (etiquetas.every((e) => dow(e) >= 0)) {
    if (opciones.foco !== undefined && opciones.foco >= 0) {
      // Hacia atrás desde el día resaltado (el más reciente con ese nombre, hoy incluido).
      const out: ({ fecha: Date } | null)[] = etiquetas.map(() => null);
      let f = hoy;
      while (CORTOS[f.getDay()] !== CORTOS[dow(etiquetas[opciones.foco]!)]) f = sumarDias(f, -1);
      out[opciones.foco] = { fecha: f };
      let g = f;
      for (let i = opciones.foco - 1; i >= 0; i--) {
        g = sumarDias(g, -1);
        let n = 0;
        while (g.getDay() !== dow(etiquetas[i]!) && n++ < 7) g = sumarDias(g, -1);
        out[i] = { fecha: g };
      }
      g = f;
      for (let i = opciones.foco + 1; i < etiquetas.length; i++) {
        g = sumarDias(g, 1);
        let n = 0;
        while (g.getDay() !== dow(etiquetas[i]!) && n++ < 7) g = sumarDias(g, 1);
        out[i] = { fecha: g };
      }
      return out;
    }
    const lunes = sumarDias(hoy, -((hoy.getDay() + 6) % 7));
    return etiquetas.map((e) => ({ fecha: sumarDias(lunes, (dow(e) + 6) % 7) }));
  }
  if (etiquetas.every((e) => /^\d{1,2}$/.test(e))) {
    return etiquetas.map((e) => {
      const n = Number(e);
      const f = new Date(hoy.getFullYear(), hoy.getMonth(), n);
      return { fecha: f > hoy ? new Date(hoy.getFullYear(), hoy.getMonth() - 1, n) : f };
    });
  }
  return etiquetas.map(() => null);
}

/** ¿La serie es en el tiempo (días u horas)? Si sí, va en columnas o área; si no, es un ranking. */
export function esSerieDeTiempo(etiquetas: string[]): boolean {
  const dia = /^(lun|mar|mi[eé]|jue|vie|s[aá]b|dom)(\s+\d{1,2})?$/i;
  return etiquetas.length > 1 && etiquetas.every((e) => dia.test(e.trim()) || /^\d{1,2}$/.test(e.trim()) || /^hoy$/i.test(e.trim()));
}

/**
 * Valor para ordenar una celda: dinero, cantidades, minutos, porcentajes, "hace 3 días", horas ("5:30 pm",
 * "Mañana 10:00 am"). Lo que no es número se ordena como texto.
 */
export function valorOrden(celda: string, ahora: Date = new Date()): number | string {
  const s = sinAcentos(celda);
  if (s === 'hoy') return 0;
  if (s === 'ayer') return 1;
  const hace = /^hace (\d+) dias?$/.exec(s);
  if (hace) return Number(hace[1]);
  const h = /(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?/.exec(s);
  if (h) {
    let min = (Number(h[1]) % 12) * 60 + Number(h[2] ?? 0) + (h[3] === 'p' ? 720 : 0);
    const dias = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
    if (/^manana/.test(s)) min += 1440;
    else if (/^ayer/.test(s)) min -= 1440;
    else {
      const k = dias.findIndex((x) => s.includes(x));
      if (k >= 0) min += (((k - ahora.getDay() + 7) % 7) || 7) * 1440;
    }
    return min;
  }
  const n = /^[$-]?\s*\$?([\d,]+(?:\.\d+)?)\s*(%|min|dias?|visitas?|veces)?$/.exec(s);
  if (n) return Number(n[1]!.replace(/,/g, ''));
  return s;
}

/** Columnas que son números (se alinean a la derecha y la primera lleva mini barras). */
export function columnasNumericas(filas: string[][], n: number): boolean[] {
  return Array.from({ length: n }, (_, j) => filas.length > 0 && filas.every((f) => typeof valorOrden(f[j] ?? '') === 'number' && !/[ap]\.?\s*m/i.test(f[j] ?? '') && !/^(hoy|ayer|hace)/i.test(f[j] ?? '')));
}
