/**
 * T-031 · Cerebro de la versión gratis: una intención entendida → un PASO para la pantalla.
 *   planear(intencion) → { escena, datos (con el antes y el después para animar), hechos (para la voz),
 *                          cambio (para el histórico), texto de la tarea, paga (si es de Pro) }
 * Las órdenes que cambian datos (agendar, reagendar, cancelar, registrar venta, anotar en la lista de espera)
 * modifican de verdad el negocio de EJEMPLO en memoria (escenas/datos.ts → base()). Cuando exista el back de Diego,
 * aquí es donde se llamará a la API; la pantalla no cambia.
 * Sin palabras de un giro escritas a mano (R2): salen del vocabulario.
 */
import type { Contexto, DatosIntencion, Entendido, EsperaDato, FaltaDato, Hora, Intencion } from '../voz/entender';
import type { Hechos } from '../voz/respuestas';
import { normalizar } from '../voz/normalizar';
import { dinero } from '../palabras';
import {
  base, bloque, buscarLibre, citasDelDia, diaLargo, ejemplo, horaTexto, minDe, mismoDia, personas, precio,
  type DatosAgendar, type DatosLista, type DatosLocal, type DatosRegistrar, type DatosReagendar, type EstadoLugar,
} from '../escenas/datos';
import type { CitaEj, Datos } from '../datos/ejemplo';
import { inicioDelDia, personasConBajas, serviciosConBajas } from '../datos/ejemplo';
import { finanzas, horarioDelDia, rubroPorNombre, ventas, type PeriodoFin } from '../datos/consultas';
import type { Periodo as PeriodoVentas } from '../datos/esquemas';
import type { IdEscena, IdSeccion } from './secciones';
import {
  confirmarPropuesta, descartarPropuesta, nuevoId, propuestaActual, proponer, queSeCobro, type CambioConfig, type Hecho,
} from '../datos/almacen';
import { montarEdicionEnVivo } from '../edicion/VentanaEdicion';

// Pendiente 7 · Ediciones en vivo: cada cambio propuesto abre la ventana de vidrio que enseña la sección editándose.
montarEdicionEnVivo();

export type PlanNegocio = 'gratis' | 'pro' | 'negocio';

export interface CambioDatos { que: string; antes?: string; despues?: string }

/** Lugar que se liberó al cancelar: el panel ofrece "¿Actualizo la lista de espera?". */
export interface Liberado { inicio: Date; persona: string; servicio: string; cliente: string }

export interface Paso {
  intencion: Intencion;
  escena: IdEscena;
  /** Datos para la escena (si no vienen, la escena usa el negocio de ejemplo). */
  datos?: unknown;
  /** Lo que la voz necesita para contestar con números y nombres reales. */
  hechos: Hechos;
  /** Solo en órdenes que cambian datos: lo que se anota en el histórico. */
  cambio?: CambioDatos;
  /** Texto de la línea en el carril de tareas mientras trabaja y al terminar. */
  tarea: { trabajando: string; lista: string; seccion: IdSeccion };
  /** Es de paga: se abre el paywall con este motivo. */
  paga?: { motivo: string; recomendado?: 'pro' | 'negocio' };
  /** Abre algo de Configuración. */
  abrir?: 'conexiones' | 'pagina-citas' | 'proximamente';
  liberado?: Liberado;
  deshacer?: () => void;
}

const PRIMER = (n?: string) => (n ?? '').trim().split(/\s+/)[0] ?? '';

/** Contexto para entender(): nombres reales del negocio y el "ahora" de la demo. */
export function contextoDemo(seccion?: string): Contexto {
  const { d, ahora } = base();
  return {
    personas: d.personas.map((p) => p.nombre),
    clientes: d.clientes.map((c) => c.nombre),
    servicios: d.servicios.map((s) => s.nombre),
    vocabulario: d.negocio.vocabulario,
    ahora,
    seccion,
    // T-054: hay un cambio esperando el sí ("¿Cambio el servicio X a $180?") → "sí" / "no" se entienden.
    pendiente: !!propuestaActual(),
    // Voz que actúa: falta un dato de un cambio (o se puede corregir el pendiente): la respuesta lo completa.
    espera: esperaActual(),
  };
}

// ── Búsquedas ──────────────────────────────────────────────────────────────────────────────────────────────
const mismo = (a: string, b: string) => normalizar(a) === normalizar(b);
const empieza = (completo: string, dicho: string) => {
  const c = normalizar(completo);
  const x = normalizar(dicho);
  return c === x || c.startsWith(x + ' ') || c.split(' ')[0] === x.split(' ')[0];
};

function clienteDe(d: Datos, nombre?: string) {
  if (!nombre) return undefined;
  return d.clientes.find((c) => mismo(c.nombre, nombre)) ?? d.clientes.find((c) => empieza(c.nombre, nombre));
}
function personaDe(d: Datos, nombre?: string) {
  if (!nombre) return undefined;
  return d.personas.find((p) => empieza(p.nombre, nombre));
}
function servicioDe(d: Datos, nombre?: string) {
  if (!nombre) return undefined;
  return d.servicios.find((s) => mismo(s.nombre, nombre)) ?? d.servicios.find((s) => normalizar(s.nombre).includes(normalizar(nombre)));
}
const nombreDe = <T extends { id: string; nombre: string }>(l: T[], id: string) => l.find((x) => x.id === id)?.nombre ?? '';

function fechaDe(iso: string | undefined, ahora: Date): Date {
  if (!iso) return inicioDelDia(ahora);
  const [y, m, dd] = iso.split('-').map(Number);
  return y && m && dd ? new Date(y, m - 1, dd) : inicioDelDia(ahora);
}
const minutos = (h?: Hora) => (h ? h.h * 60 + h.m : undefined);
const enMin = (dia: Date, min: number) => { const x = new Date(dia); x.setHours(0, min, 0, 0); return x; };
const cuandoDicho = (dia: Date, ahora: Date, dicho?: string) => {
  if (dicho) return dicho;
  const n = Math.round((inicioDelDia(dia).getTime() - inicioDelDia(ahora).getTime()) / 86400000);
  return n === 0 ? 'hoy' : n === 1 ? 'mañana' : `el ${diaLargo(dia.toLocaleDateString('es-MX', { weekday: 'short' }).replace('.', ''))}`;
};

/** La cita viva de ese día que más se parece a lo que se dijo (cliente y/u hora). Sin pistas: la siguiente. */
function citaDe(d: Datos, dia: Date, ahora: Date, cliente?: string, horaMin?: number): CitaEj | undefined {
  const delDia = citasDelDia(d, dia);
  const c = clienteDe(d, cliente);
  const conCliente = c ? delDia.filter((x) => x.cliente_id === c.id) : [];
  const porHora = (l: CitaEj[]) => (horaMin === undefined ? undefined : [...l].sort((a, b) => Math.abs(minDe(a.inicio) - horaMin) - Math.abs(minDe(b.inicio) - horaMin))[0]);
  if (conCliente.length) return porHora(conCliente) ?? conCliente.find((x) => x.inicio > ahora) ?? conCliente[0];
  if (horaMin !== undefined) return porHora(delDia.filter((x) => x.estado === 'confirmada'));
  return delDia.find((x) => x.inicio > ahora && x.estado === 'confirmada');
}

// ── Pasos ─────────────────────────────────────────────────────────────────────────────────────────────────
const SECCION = (e: IdEscena) => e.split('.')[0] as IdSeccion;
const consulta = (i: Intencion, escena: IdEscena, hechos: Hechos, datos?: unknown, trabajando = 'Buscando…', lista = 'Listo'): Paso =>
  ({ intencion: i, escena, datos, hechos, tarea: { trabajando, lista, seccion: SECCION(escena) } });

/** Si la frase es una pregunta "de análisis" (por qué, qué me recomiendas…), es de Pro. */
const RE_ANALISIS = /\b(?:por que|porque razon|analiza|analisis|analizame|recomienda|recomiendas|recomendacion|deberia|debo mandar|conviene|estrategia|predic|pronostic|como (?:mejoro|le hago para|puedo vender|subo)|que (?:hago|me sugieres)|sugiere|sugerencia|compara)\b/;
export function esDePaga(texto: string): boolean {
  return RE_ANALISIS.test(normalizar(texto));
}

export interface Opciones { plan: PlanNegocio }

export function planear(i: Intencion, op: Opciones = { plan: 'gratis' }): Paso {
  const { d, ahora } = base();
  const x = i.datos;
  const id = i.id as IdEscena;

  switch (id) {
    // ── Órdenes que cambian datos ──
    case 'citas.cancelaciones': {
      if (x.accion !== 'cancelar') {
        const c = ejemplo.cancelaciones();
        // Las mismas cuentas que la escena (toda la semana, no solo las filas que se ven).
        return consulta(i, id, { total: c.canceladas ?? 0, noVinieron: c.noVinieron ?? 0 }, c);
      }
      return cancelar(i, d, ahora);
    }
    case 'citas.agendar':
      if (!x.cliente || !x.hora) return consulta(i, id, {}, undefined);
      return agendar(i, d, ahora);
    case 'citas.reagendar':
      return reagendar(i, d, ahora);
    case 'ventas.registrar':
      return registrar(i, d, ahora);
    case 'citas.espera':
      if (x.accion === 'anotar' && x.cliente) return anotarEspera(i, d, ahora);
      {
        const e = ejemplo.espera();
        return consulta(i, id, { total: e.total, primero: PRIMER(e.filas[0]?.titulo) });
      }

    // ── Consultas: la escena con los datos de ejemplo + hechos para la voz ──
    case 'hoy.resumen': {
      const r = ejemplo.resumen();
      const s = ejemplo.siguiente();
      return consulta(i, id, { citas: r.citas, vendido: r.vendido / 100, porAtender: r.porAtender, siguiente: { cliente: PRIMER(s.cliente), hora: horaTexto24(s.ini) } });
    }
    case 'hoy.lugares': {
      const l = ejemplo.local();
      const libres = l.lugares.filter((z) => z.estado === 'libre');
      return consulta(i, id, { libres: libres.length, personaLibre: libres.length === 1 ? libres[0]!.persona : undefined }, { lugares: l.lugares } satisfies DatosLocal);
    }
    case 'hoy.siguiente': {
      const s = ejemplo.siguiente();
      return consulta(i, id, { siguiente: { cliente: PRIMER(s.cliente), hora: horaTexto24(s.ini), persona: s.persona } });
    }
    case 'citas.semana': {
      const s = ejemplo.semana();
      const top = [...s.dias].sort((a, b) => b.citas.length - a.citas.length)[0];
      if (x.dia) {
        const f = fechaDe(x.dia.fecha, ahora);
        return consulta(i, id, { total: citasDelDia(d, f).length });
      }
      return consulta(i, id, { total: s.dias.reduce((n, dd) => n + dd.citas.length, 0), diaTop: top ? diaLargo(top.etiqueta) : undefined, citasTop: top?.citas.length });
    }
    case 'citas.dia': {
      const dia = fechaDe(x.dia?.fecha, ahora);
      const p = personaDe(d, x.persona);
      const cs = citasDelDia(d, dia).filter((c) => !p || c.persona_id === p.id);
      // La escena enseña el MISMO día que se preguntó (no siempre hoy).
      const dicho = mismoDia(dia, ahora) ? undefined : x.dia?.dicho;
      return consulta(i, id, { total: cs.length }, p ? undefined : ejemplo.dia(dia, dicho));
    }
    case 'clientes.todos': {
      const c = clienteDe(d, x.cliente);
      if (x.cliente) return consulta(i, c ? 'clientes.ficha' : id, { encontrado: !!c }, c ? fichaDe(d, ahora, c.id) : undefined);
      return consulta(i, id, { total: d.clientes.length });
    }
    case 'clientes.nuevos':
      return consulta(i, id, { total: ejemplo.nuevos().total });
    case 'clientes.frecuentes': {
      // "¿Qué clientes no han regresado?": los que llevan más de 30 días sin venir, no el más fiel.
      if (x.perdidos) {
        const p = ejemplo.perdidos();
        return consulta(i, id, { total: p.total }, p);
      }
      const top = ejemplo.frecuentes().puntos[0];
      return consulta(i, id, { top: top ? { nombre: top.etiqueta, valor: top.valor } : undefined });
    }
    case 'clientes.ficha': {
      const c = clienteDe(d, x.cliente) ?? d.clientes[0]!;
      const f = fichaDe(d, ahora, c.id);
      if (x.accion === 'anotar' && x.nota) {
        const antes = d.notas?.[c.id];
        d.notas = { ...(d.notas ?? {}), [c.id]: x.nota };
        return {
          ...consulta(i, id, {}, { ...f, nota: x.nota }, `Anotando en la ficha de ${PRIMER(c.nombre)}`, `Anotado en la ficha de ${PRIMER(c.nombre)}`),
          cambio: { que: `Ficha de ${PRIMER(c.nombre)}`, antes: antes ?? 'Sin nota', despues: x.nota },
          deshacer: () => { d.notas = { ...(d.notas ?? {}), [c.id]: antes ?? '' }; },
        };
      }
      return consulta(i, id, { ultimoServicio: f.ultimo.split(' · ')[0] }, f);
    }
    case 'ventas.dia': {
      // T-050: gastos, margen, utilidad, "¿cómo va el negocio?" → las barras de la escena "por persona" con esos montos.
      if (x.finanzas) return pasoFinanzas(i, d, ahora);
      // "Las ventas de ayer" / "¿cuánto vendí el lunes?": la escena enfoca ese día y la cifra es la de ese día.
      if (x.dia && x.dia.fecha < isoDe(ahora)) {
        const r = ejemplo.ventasRecientes(x.dia.fecha, x.dia.dicho);
        const enFoco = r.puntos[r.foco];
        return consulta(i, id, { vendido: (enFoco?.valor ?? 0) / 100 }, r);
      }
      // T-044: "este mes", "esta semana", "la semana pasada", "el mes pasado": la cifra y las columnas son las de ESE periodo
      // (antes "este mes" decía lo de la semana pasada).
      const per = ({ semana: 'semana', semana_pasada: 'semana_pasada', mes: 'mes', mes_pasado: 'mes_pasado' } as Record<string, PeriodoVentas>)[x.periodo ?? ''];
      if (per) {
        const vp = ventas(d, per, ahora);
        const puntos = vp.por_dia.map((p) => ({ etiqueta: p.etiqueta[0]!.toUpperCase() + p.etiqueta.slice(1), valor: p.valor }));
        const mejor = [...puntos].sort((a, b) => b.valor - a.valor)[0];
        const esMes = per === 'mes' || per === 'mes_pasado';
        return consulta(i, id, { vendido: vp.total / 100, diaTop: mejor?.valor ? (esMes ? `el ${mejor.etiqueta}` : diaLargo(mejor.etiqueta)) : undefined }, { unidad: 'dinero', moneda: d.negocio.moneda, puntos });
      }
      const v = ejemplo.ventasDia();
      const total = v.puntos.reduce((s, p) => s + p.valor, 0);
      const top = [...v.puntos].sort((a, b) => b.valor - a.valor)[0];
      return consulta(i, id, { vendido: total / 100, diaTop: top ? diaLargo(top.etiqueta) : undefined });
    }
    case 'ventas.persona': {
      const v = ejemplo.ventasPersona();
      const p = personaDe(d, x.persona);
      const suya = p ? v.puntos.find((q) => q.etiqueta === p.nombre) : undefined;
      return consulta(i, id, { vendido: suya ? suya.valor / 100 : undefined, top: v.puntos[0] ? { nombre: v.puntos[0].etiqueta, valor: v.puntos[0].valor / 100 } : undefined });
    }
    case 'ventas.servicio': {
      const v = ejemplo.ventasServicio();
      const top = v.puntos[0];
      const s = top ? d.servicios.find((q) => q.nombre === top.etiqueta) : undefined;
      return consulta(i, id, { top: top ? { nombre: top.etiqueta, valor: s ? Math.round(top.valor / s.precio_centavos) : 0 } : undefined });
    }
    case 'equipo.ocupacion': {
      const o = ejemplo.ocupacion();
      const p = personaDe(d, x.persona);
      const suya = p ? o.personas.find((q) => q.nombre === p.nombre) : undefined;
      const top = [...o.personas].sort((a, b) => b.pct - a.pct)[0];
      return consulta(i, id, { porcentaje: suya?.pct, top: top ? { nombre: top.nombre, valor: top.pct } : undefined });
    }
    case 'equipo.horarios': {
      const h = ejemplo.horarios();
      const p = personaDe(d, x.persona);
      const suya = p ? h.personas.find((q) => q.nombre === p.nombre) : undefined;
      return consulta(i, id, suya ? { entra: horaTexto24(suya.entra), sale: horaTexto24(suya.sale) } : {});
    }
    case 'config.inicio': {
      // T-054 · Cambiar la configuración (precio, servicio, horario, equipo, mi negocio) o contestar el "¿lo cambio?".
      if (x.accion && ACCIONES_CONFIG.has(x.accion)) return pasoConfig(i, d, ahora);
      // T-044: si preguntó por un servicio ("¿cuánto cuesta…?"), la voz dice su precio.
      const serv = x.opcion === 'servicios' || !x.opcion ? servicioDe(d, x.servicio) : undefined;
      const paso = consulta(i, id, serv ? { precio: serv.precio_centavos / 100 } : {});
      if (x.opcion === 'plan') return { ...paso, paga: { motivo: 'Tu plan' } };
      if (x.opcion === 'alma') return { ...paso, paga: { motivo: 'El alma de tu asistente' } };
      // Pendiente 8 (Eddy, 12 dic) · WhatsApp e Instagram todavía no se conectan: "Próximamente…" + sus dos ventanas.
      if (x.opcion === 'conexiones') return { ...paso, abrir: 'proximamente' };
      // T-051 · "pásame mi liga", "mi QR": abre Tu página de citas (Gratis y Pro).
      if (x.opcion === 'reservas') return { ...paso, abrir: 'pagina-citas' };
      return paso;
    }
    default:
      return consulta(i, 'hoy.resumen', {});
  }
}

/**
 * T-050 · Finanzas en /gratis. La escena "ventas por persona" pinta barras con cualquier etiqueta y su frase dice
 * "<la primera> va arriba: $X", así que las etiquetas se leen bien ("Lo vendido va arriba", "Renta del local va arriba").
 */
function pasoFinanzas(i: Intencion, d: Datos, ahora: Date): Paso {
  const x = i.datos;
  const PER: Record<string, PeriodoFin> = { hoy: 'hoy', ayer: 'ayer', semana: 'semana', semana_pasada: 'semana_pasada', mes: 'mes', mes_pasado: 'mes_pasado', ultimo_mes: 'ultimos_30' };
  const per = PER[x.periodo ?? ''] ?? (x.finanzas === 'resumen' ? 'ultimos_30' : 'mes');
  const f = finanzas(d, per, ahora);
  const moneda = d.negocio.moneda;
  if (x.finanzas === 'gastos') {
    const rubro = rubroPorNombre(d, x.rubro);
    const uno = rubro ? f.por_rubro.find((g) => g.rubro === rubro) : undefined;
    // Un gasto en particular: solo su barra (la frase de la escena dice "<el primero> va arriba", y con más barras mentiría).
    const puntos = (rubro ? [uno ?? { rubro, monto: 0 }] : f.por_rubro).slice(0, 6).map((g) => ({ etiqueta: g.rubro, valor: g.monto }));
    const top = f.por_rubro[0];
    return consulta(i, 'ventas.persona', { gastado: (rubro ? uno?.monto ?? 0 : f.gastos) / 100, ...(top ? { top: { nombre: top.rubro, valor: top.monto / 100 } } : {}) },
      { unidad: 'dinero', moneda, puntos: puntos.length ? puntos : [{ etiqueta: 'Gastos', valor: 0 }] }, 'Sumando gastos…', 'Gastos');
  }
  const puntos = [
    { etiqueta: 'Lo vendido', valor: f.ventas },
    { etiqueta: 'Lo gastado', valor: f.gastos },
    { etiqueta: f.utilidad >= 0 ? 'Lo que queda' : 'Lo que falta', valor: Math.abs(f.utilidad) },
  ];
  return consulta(i, 'ventas.persona', { vendido: f.ventas / 100, gastado: f.gastos / 100, utilidad: f.utilidad / 100, ...(f.margen !== null ? { porcentaje: f.margen } : {}) },
    { unidad: 'dinero', moneda, puntos }, 'Sacando cuentas…', x.finanzas === 'margen' ? 'Margen' : 'Cuentas');
}

/** Todos los pasos de una frase (hasta 3 órdenes). */
export function planearTodo(e: Entendido, op: Opciones = { plan: 'gratis' }): Paso[] {
  return e.intenciones.filter((i) => i.id !== 'no_entendi').slice(0, 3).map((i) => planear(i, op));
}

const horaTexto24 = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

function fichaDe(d: Datos, ahora: Date, clienteId: string) {
  const c = d.clientes.find((x) => x.id === clienteId)!;
  const suyas = d.citas.filter((x) => x.cliente_id === c.id && x.estado === 'atendida' && x.fin <= ahora);
  const ultima = suyas[suyas.length - 1];
  const primera = suyas[0];
  const cada = suyas.length > 1 && primera && ultima ? Math.round((ultima.inicio.getTime() - primera.inicio.getTime()) / 86400000 / (suyas.length - 1)) : 0;
  const dias = ultima ? Math.floor((inicioDelDia(ahora).getTime() - inicioDelDia(ultima.inicio).getTime()) / 86400000) : 0;
  return {
    nombre: c.nombre, visitas: suyas.length, gastado: suyas.reduce((s, q) => s + precio(d, q), 0), moneda: d.negocio.moneda, cadaCuanto: cada,
    ultimo: ultima ? `${nombreDe(serviciosConBajas(d), ultima.servicio_id)} · ${dias <= 0 ? 'Hoy' : dias === 1 ? 'Ayer' : `Hace ${dias} días`}` : '—',
    nota: d.notas?.[c.id],
  };
}

// ── Cancelar: la cita se cae, el lugar pasa a verde y se ofrece actualizar la lista de espera ──
function cancelar(i: Intencion, d: Datos, ahora: Date): Paso {
  const x = i.datos;
  const dia = fechaDe(x.dia?.fecha, ahora);
  const cita = citaDe(d, dia, ahora, x.cliente, minutos(x.hora));
  if (!cita) return consulta(i, 'citas.cancelaciones', { total: 0 });
  const cliente = nombreDe(d.clientes, cita.cliente_id);
  const persona = nombreDe(personasConBajas(d), cita.persona_id);
  const servicio = nombreDe(serviciosConBajas(d), cita.servicio_id);
  i.datos = { ...x, cliente, persona, hora: { h: cita.inicio.getHours(), m: cita.inicio.getMinutes(), texto: horaTexto24(minDe(cita.inicio)) } };

  const antes = ejemplo.local();
  const estadoPrevio = cita.estado;
  cita.estado = 'cancelada';
  const despues = ejemplo.local();
  const lugar = antes.lugares.find((l) => l.persona === persona);
  const nuevo = despues.lugares.find((l) => l.persona === persona);
  const hoy = mismoDia(cita.inicio, ahora);
  const nombre = PRIMER(cliente);
  const datos: DatosLocal | undefined = lugar && nuevo && hoy
    ? { lugares: antes.lugares, cambio: { id: lugar.id, a: nuevo.estado as EstadoLugar, detalle: nuevo.estado === 'libre' ? 'Se liberó' : nuevo.detalle } }
    : undefined;
  return {
    intencion: i,
    escena: datos ? 'hoy.lugares' : 'citas.cancelaciones',
    datos,
    hechos: { lugarLibre: { hora: horaTexto24(minDe(cita.inicio)), persona } },
    cambio: { que: `Cita de ${nombre}`, antes: `${horaTexto(minDe(cita.inicio))} con ${persona}`, despues: 'Cancelada' },
    tarea: { trabajando: `Cancelando la de ${nombre}`, lista: `Cancelada la de ${nombre}`, seccion: 'citas' },
    liberado: { inicio: cita.inicio, persona, servicio, cliente },
    deshacer: () => { cita.estado = estadoPrevio; },
  };
}

// ── Agendar: el bloque nuevo aparece en la agenda de ese día ──
function agendar(i: Intencion, d: Datos, ahora: Date): Paso {
  const x = i.datos;
  const dia = fechaDe(x.dia?.fecha ?? isoDe(ahora), ahora);
  const c = clienteDe(d, x.cliente);
  const nombreCliente = c?.nombre ?? x.cliente!;
  const servicio = servicioDe(d, x.servicio) ?? d.servicios[0]!;
  const dur = servicio.duracion_min;
  const ini = minutos(x.hora)!;
  const ps = personas(d);
  const citas = citasDelDia(d, dia).map((q) => bloque(d, q));
  const pedida = personaDe(d, x.persona);
  const idx = pedida ? d.personas.indexOf(pedida) : -1;
  const libre = (k: number) => !citas.some((b) => b.persona === k && b.ini < ini + dur && b.fin > ini);
  const k = idx >= 0 ? idx : Math.max(0, d.personas.findIndex((_, j) => libre(j)));
  const persona = d.personas[k]!;

  const nuevoCliente = !c ? { id: `nuevo-${Date.now()}`, nombre: nombreCliente, ritmo: 'normal' as const } : null;
  if (nuevoCliente) d.clientes.push(nuevoCliente);
  const cita: CitaEj = {
    id: `voz-${Date.now()}-${Math.round(Math.random() * 1e4)}`, persona_id: persona.id, servicio_id: servicio.id,
    cliente_id: (c ?? nuevoCliente)!.id, inicio: enMin(dia, ini), fin: enMin(dia, ini + dur), estado: 'confirmada',
  };
  d.citas.push(cita);
  d.citas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const nombre = PRIMER(nombreCliente);
  const cuando = cuandoDicho(dia, ahora, x.dia?.dicho);
  i.datos = { ...x, cliente: nombreCliente, persona: persona.nombre };
  const datos: DatosAgendar = {
    abre: d.abre * 60, cierra: d.cierra * 60, personas: ps, citas,
    nueva: { persona: k, ini, fin: ini + dur, cliente: nombre, servicio: servicio.nombre, cuando },
  };
  return {
    intencion: i, escena: 'citas.agendar', datos, hechos: {},
    cambio: { que: `Cita de ${nombre}`, antes: 'Sin cita', despues: `${cuando} ${horaTexto(ini)} con ${persona.nombre}` },
    tarea: { trabajando: `Agendando a ${nombre}`, lista: `${nombre} agendado ${cuando}`, seccion: 'citas' },
    deshacer: () => { d.citas = d.citas.filter((q) => q !== cita); },
  };
}

// ── Reagendar: el bloque se levanta, viaja a la nueva hora y se asienta ──
function reagendar(i: Intencion, d: Datos, ahora: Date): Paso {
  const x = i.datos;
  const diaOrigen = inicioDelDia(ahora);
  const cita = citaDe(d, diaOrigen, ahora, x.cliente, minutos(x.horaAntes))
    ?? (x.cliente ? undefined : citasDelDia(d, diaOrigen).find((q) => q.inicio > ahora));
  if (!cita) return consulta(i, 'citas.reagendar', {});
  const dur = minDe(cita.fin) - minDe(cita.inicio);
  const ps = personas(d);
  const resto = citasDelDia(d, diaOrigen).filter((q) => q !== cita).map((q) => bloque(d, q));
  const mover = bloque(d, cita);
  const pedida = personaDe(d, x.persona);
  const k0 = pedida ? d.personas.indexOf(pedida) : mover.persona;
  const quiere = minutos(x.hora) ?? mover.ini + 60;
  // A la hora pedida: primero con su misma persona, luego con quien esté libre a esa hora; si no, lo más cerca después.
  const exacta = (k: number) => { const b = buscarLibre(resto, k, quiere, dur, d.cierra * 60); return b && b.ini === Math.ceil(quiere / 10) * 10 ? b : null; };
  const destino = exacta(k0)
    ?? (pedida ? null : d.personas.map((_, k) => exacta(k)).find(Boolean))
    ?? buscarLibre(resto, k0, quiere, dur, d.cierra * 60)
    ?? d.personas.map((_, k) => buscarLibre(resto, k, quiere, dur, d.cierra * 60)).find(Boolean)
    ?? { persona: k0, ini: Math.min(quiere, d.cierra * 60 - dur) };
  const diaDestino = x.dia ? fechaDe(x.dia.fecha, ahora) : diaOrigen;

  const antesIni = cita.inicio;
  const antesFin = cita.fin;
  const antesPersona = cita.persona_id;
  cita.inicio = enMin(diaDestino, destino.ini);
  cita.fin = enMin(diaDestino, destino.ini + dur);
  cita.persona_id = d.personas[destino.persona]!.id;
  d.citas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());

  const cliente = nombreDe(d.clientes, cita.cliente_id);
  const nombre = PRIMER(cliente);
  i.datos = { ...x, cliente, hora: { h: Math.floor(destino.ini / 60), m: destino.ini % 60, texto: horaTexto24(destino.ini) } };
  const datos: DatosReagendar = { abre: d.abre * 60, cierra: d.cierra * 60, personas: ps, citas: resto, mover, a: destino };
  const otroDia = !mismoDia(diaDestino, diaOrigen);
  return {
    intencion: i, escena: 'citas.reagendar', datos, hechos: {},
    cambio: {
      que: `Cita de ${nombre}`, antes: `${horaTexto(mover.ini)} con ${ps[mover.persona]?.nombre ?? ''}`,
      despues: `${otroDia ? cuandoDicho(diaDestino, ahora, x.dia?.dicho) + ' ' : ''}${horaTexto(destino.ini)} con ${ps[destino.persona]?.nombre ?? ''}`,
    },
    tarea: { trabajando: `Moviendo la de ${nombre}`, lista: `${nombre} pasa a las ${horaTexto(destino.ini)}`, seccion: 'citas' },
    deshacer: () => { cita.inicio = antesIni; cita.fin = antesFin; cita.persona_id = antesPersona; },
  };
}

// ── Registrar venta (T-054): primero se propone ("¿Registro $150 de X con Ana?"); con el sí, se guarda ──
function registrar(i: Intencion, d: Datos, ahora: Date): Paso {
  const x = i.datos;
  const cambio = ventaDe(d, ahora, x);
  const p = proponer(d, cambio, ahora);
  propuestaLocal = Date.now();
  const cliente = PRIMER(clienteDe(d, x.cliente)?.nombre ?? x.cliente ?? '');
  i.datos = { ...x, monto: cambio.monto_centavos / 100, ...(cliente ? { cliente } : {}) };
  return {
    intencion: i, escena: 'ventas.registrar', datos: { borrador: true }, hechos: { dicho: p.pregunta },
    tarea: { trabajando: 'Preparando la venta', lista: 'Esperando tu sí', seccion: 'ventas' },
  };
}

/** T-054 · La venta que se dijo: servicios (o el de su cita de hoy, o el más común), persona, monto (sugerido por precio) y cómo pagó. */
export function ventaDe(d: Datos, ahora: Date, x: Pick<Intencion['datos'], 'cliente' | 'servicio' | 'servicios' | 'persona' | 'monto' | 'metodo'>): Extract<CambioConfig, { tipo: 'venta' }> {
  const c = clienteDe(d, x.cliente);
  const suya = c ? citasDelDia(d, ahora).find((q) => q.cliente_id === c.id) : undefined;
  const servicios = (x.servicios?.length ? x.servicios : x.servicio ? [x.servicio] : [])
    .map((n) => servicioDe(d, n)).filter((s): s is NonNullable<typeof s> => !!s);
  if (!servicios.length) servicios.push(suya ? d.servicios.find((s) => s.id === suya.servicio_id) ?? d.servicios[0]! : d.servicios[0]!);
  const sugerido = servicios.reduce((t, s) => t + s.precio_centavos, 0);
  const monto = x.monto !== undefined && x.monto > 0 ? Math.round(x.monto * 100) : sugerido;
  const persona = personaDe(d, x.persona) ?? (suya ? d.personas.find((p) => p.id === suya.persona_id) : undefined) ?? d.personas[0]!;
  return {
    tipo: 'venta', id: nuevoId('venta'), servicios: servicios.map((s) => s.id), persona_id: persona.id,
    monto_centavos: monto, metodo: x.metodo ?? 'efectivo', ...(c ? { cliente_id: c.id } : {}),
  };
}

// ── Configuración (T-054): proponer el cambio, y con el sí guardarlo (queda en el histórico con deshacer) ──
// Voz que actúa (14 dic): TODO lo de Configuración se puede pedir hablando. Si falta un dato, se pregunta SOLO ese dato
// y la respuesta (hablada o escrita) completa el cambio. Nunca se dice "no pude" de algo que sí se puede.
const ACCIONES_CONFIG = new Set(['precio', 'duracion', 'agregar_servicio', 'quitar_servicio', 'horario', 'agregar_persona', 'quitar_persona', 'turno', 'descanso', 'negocio', 'confirmar', 'descartar']);
const pesosA = (n?: number) => (n === undefined ? undefined : Math.round(n * 100));
const enHoras = (h: Hora) => h.h + h.m / 60;
const DIAS_TXT = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const listaY = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);
/** "de 9 a 3" se dice sin am/pm: la hora de salida que queda antes de la de entrada es de la tarde. */
const cierreDespues = (abre: number, cierra: number) => (cierra <= abre && cierra < 12 ? cierra + 12 : cierra);

/** Lo que falta para un cambio: la pregunta (para decirla) y qué dato es (para que la respuesta lo complete). */
export interface Falta { pregunta: string; falta?: FaltaDato }

/** Lo que se dijo → el cambio concreto, o lo que falta (en palabras, y qué dato es). */
export function cambioOFalta(i: Intencion, d: Datos): CambioConfig | Falta {
  const x = i.datos;
  const serv = servicioDe(d, x.servicio);
  const equipo = listaY(d.personas.map((p) => p.nombre));
  const servicios = listaY(d.servicios.slice(0, 4).map((s) => s.nombre));
  const persona = personaDe(d, x.persona) ?? (x.nombre ? personaDe(d, x.nombre) : undefined);
  switch (x.accion) {
    case 'precio': {
      if (!serv) return { pregunta: `¿Qué servicio cambio? Tienes ${servicios}…`, falta: 'servicio' };
      const c = pesosA(x.monto);
      if (!c || c <= 0) return { pregunta: `¿A cuánto dejo ${serv.nombre}?`, falta: 'monto' };
      if (c === serv.precio_centavos) return { pregunta: `${serv.nombre} ya cuesta ${dinero(c, d.negocio.moneda)}.` };
      return { tipo: 'precio', servicio_id: serv.id, centavos: c };
    }
    case 'duracion':
      if (!serv) return { pregunta: `¿Qué servicio cambio? Tienes ${servicios}…`, falta: 'servicio' };
      if (!x.minutos || x.minutos < 5 || x.minutos > 480) return { pregunta: `¿Cuántos minutos dura ${serv.nombre}?`, falta: 'minutos' };
      return { tipo: 'duracion', servicio_id: serv.id, min: x.minutos };
    case 'agregar_servicio': {
      const nombre = (x.nombre ?? '').trim();
      if (!nombre) return { pregunta: '¿Cómo se llama el servicio nuevo?', falta: 'nombre' };
      const ya = servicioDe(d, nombre);
      if (ya && normalizar(ya.nombre) === normalizar(nombre)) {
        // Ya existe: lo que se pidió es su precio o su duración nueva (no se dice "ya está" y ya).
        const c = pesosA(x.monto);
        if (c && c !== ya.precio_centavos) return { tipo: 'precio', servicio_id: ya.id, centavos: c };
        if (x.minutos && x.minutos !== ya.duracion_min) return { tipo: 'duracion', servicio_id: ya.id, min: x.minutos };
        return { pregunta: `${ya.nombre} ya está en tus servicios, a ${dinero(ya.precio_centavos, d.negocio.moneda)} y de ${ya.duracion_min} minutos.` };
      }
      const c = pesosA(x.monto);
      if (!c) return { pregunta: `¿Cuánto cuesta ${nombre}?`, falta: 'monto' };
      return { tipo: 'servicio_nuevo', id: nuevoId('serv'), nombre, centavos: c, duracion_min: x.minutos ?? 30 };
    }
    case 'quitar_servicio':
      if (!serv) return { pregunta: `¿Qué servicio quito? Tienes ${servicios}…`, falta: 'servicio' };
      if (d.servicios.length <= 1) return { pregunta: 'Es tu único servicio: primero agrega otro y luego quito este.' };
      return { tipo: 'servicio_baja', servicio_id: serv.id };
    case 'horario': {
      const dia = x.diaSemana ?? 'todos';
      if (x.cerrado) {
        if (dia === 'todos') return { pregunta: '¿Qué día cierras?', falta: 'dia' };
        return { tipo: 'horario', dia, abre: null, cierra: null };
      }
      // Lo que no se dijo se queda como está ("abre los sábados hasta las 3": abre a la hora de siempre).
      const hoy = dia === 'todos' ? [d.abre, d.cierra] as const : horarioDelDia(d, dia);
      if (!x.abre && !x.cierra) {
        if (dia !== 'todos' && !hoy) return { tipo: 'horario', dia, abre: d.abre, cierra: d.cierra };
        return { pregunta: `¿De qué hora a qué hora abres ${dia === 'todos' ? 'todos los días' : `el ${DIAS_TXT[dia]}`}?`, falta: 'horas' };
      }
      const abre = x.abre ? enHoras(x.abre) : (hoy?.[0] ?? d.abre);
      const cierra = cierreDespues(abre, x.cierra ? enHoras(x.cierra) : (hoy?.[1] ?? d.cierra));
      if (cierra <= abre) return { pregunta: '¿A qué hora cierras? Tiene que ser después de la de abrir.', falta: 'horas' };
      if (hoy && hoy[0] === abre && hoy[1] === cierra) return { pregunta: `Ya abres ${dia === 'todos' ? 'todos los días' : `el ${DIAS_TXT[dia]}`} de ${horaTexto24(Math.round(abre * 60))} a ${horaTexto24(Math.round(cierra * 60))}.` };
      return { tipo: 'horario', dia, abre, cierra };
    }
    case 'agregar_persona': {
      const nombre = (x.nombre ?? x.persona ?? '').trim();
      if (!nombre) return { pregunta: '¿Cómo se llama la persona nueva?', falta: 'nombre' };
      const ya = personaDe(d, nombre);
      if (ya && normalizar(ya.nombre) === normalizar(nombre)) {
        if (x.abre || x.cierra) return cambioOFalta({ ...i, datos: { ...x, accion: 'turno', persona: ya.nombre } }, d);
        return { pregunta: `${ya.nombre} ya está en tu equipo.` };
      }
      const entra = x.abre ? enHoras(x.abre) : d.abre;
      const sale = x.cierra ? cierreDespues(entra, enHoras(x.cierra)) : d.cierra;
      return { tipo: 'persona_nueva', id: nuevoId('pers'), nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), entra, sale: sale > entra ? sale : d.cierra };
    }
    case 'quitar_persona': {
      if (!persona) {
        const quien = x.nombre ?? x.persona;
        return { pregunta: `${quien ? `${quien} no está en tu equipo. ` : ''}Tienes a ${equipo}. ¿A quién quito?`, falta: 'persona' };
      }
      if (d.personas.length <= 1) return { pregunta: 'Es la única persona del equipo: primero agrega a alguien y luego la quito.' };
      return { tipo: 'persona_baja', persona_id: persona.id };
    }
    case 'turno': {
      if (!persona) {
        // No está en el equipo pero ya dijo su horario: se propone sumarlo con ese horario (con el sí, queda).
        if (x.nombre && (x.abre || x.cierra)) return cambioOFalta({ ...i, datos: { ...x, accion: 'agregar_persona', persona: undefined } }, d);
        return { pregunta: `${x.nombre ? `${x.nombre} no está en tu equipo. ` : ''}¿De quién cambio el horario? Tienes a ${equipo}.`, falta: 'persona' };
      }
      const [e0, s0] = d.turnos?.[persona.nombre] ?? [d.abre, d.cierra];
      if (!x.abre && !x.cierra) return { pregunta: `¿De qué hora a qué hora trabaja ${persona.nombre}?`, falta: 'horas' };
      const entra = x.abre ? enHoras(x.abre) : e0;
      const sale = cierreDespues(entra, x.cierra ? enHoras(x.cierra) : s0);
      if (sale <= entra) return { pregunta: `¿A qué hora sale ${persona.nombre}? Tiene que ser después de las ${horaTexto24(Math.round(entra * 60))}.`, falta: 'horas' };
      if (entra === e0 && sale === s0) return { pregunta: `${persona.nombre} ya trabaja de ${horaTexto24(Math.round(entra * 60))} a ${horaTexto24(Math.round(sale * 60))}.` };
      return { tipo: 'turno', persona_id: persona.id, entra, sale };
    }
    case 'descanso': {
      if (!persona) return { pregunta: `${x.nombre ? `${x.nombre} no está en tu equipo. ` : ''}¿Quién descansa? Tienes a ${equipo}.`, falta: 'persona' };
      if (typeof x.diaSemana !== 'number') return { pregunta: `¿Qué día descansa ${persona.nombre}?`, falta: 'dia' };
      return { tipo: 'descanso', persona_id: persona.id, dia: x.diaSemana, descansa: x.cerrado !== false };
    }
    case 'negocio':
      if (!x.campo) return { pregunta: '¿Qué dato de tu negocio cambio: el nombre, la dirección o el teléfono?' };
      if (!x.valor?.trim()) return { pregunta: `¿Cuál es ${x.campo === 'nombre' ? 'el nombre nuevo' : x.campo === 'direccion' ? 'la dirección nueva' : 'el teléfono nuevo'}?`, falta: 'valor' };
      return { tipo: 'negocio', campo: x.campo, valor: x.valor.trim() };
    default:
      return { pregunta: 'Puedo cambiar precios, servicios, el horario, tu equipo y los datos de tu negocio. ¿Qué cambio?' };
  }
}

/** Lo que se dijo → el cambio concreto (o lo que falta, para decirlo). */
export function cambioDe(i: Intencion, d: Datos): CambioConfig | string {
  const c = cambioOFalta(i, d);
  return 'pregunta' in c ? c.pregunta : c;
}

// ── Lo que el asistente espera oír (un dato que falta, o la corrección de un "¿lo guardo?") ─────────────────
/** Lo que se pregunta se puede contestar unos minutos; después, la respuesta ya no se junta con nada. */
const ESPERA_MS = 3 * 60_000;
let espera: { e: EsperaDato; cuando: number } | null = null;
/** Qué dato de la propuesta pendiente se corrige si el dueño dice otro valor ("no, mejor a 300"). */
const CORRIGE: Partial<Record<NonNullable<DatosIntencion['accion']>, FaltaDato>> = {
  precio: 'monto', duracion: 'minutos', agregar_servicio: 'monto', horario: 'horas', turno: 'horas', agregar_persona: 'horas',
};

/** Lo que se está esperando ahora (o nada). */
export function esperaActual(): EsperaDato | undefined {
  if (!espera || Date.now() - espera.cuando > ESPERA_MS) { espera = null; return undefined; }
  // Una corrección solo vale mientras su "¿lo guardo?" siga en pantalla.
  if (espera.e.corrige && !propuestaActual()) { espera = null; return undefined; }
  return espera.e;
}
export function olvidarEspera() { espera = null; }
/** Cuándo el panel propuso un cambio con lo que entendió (para que la IA no lo pise con otro). */
let propuestaLocal = 0;
export const propuestaLocalReciente = (ms = 10_000) => !!propuestaActual() && Date.now() - propuestaLocal <= ms;
function esperar(e: EsperaDato | null) { espera = e ? { e, cuando: Date.now() } : null; }

function pasoConfig(i: Intencion, d: Datos, ahora: Date): Paso {
  const x = i.datos;
  const id: IdEscena = 'config.inicio';
  if (x.accion === 'confirmar') {
    olvidarEspera();
    const h = confirmarPropuesta(d, ahora);
    if (!h) return { ...consulta(i, id, { dicho: 'No tengo nada pendiente por guardar.' }), tarea: { trabajando: 'Revisando…', lista: 'Nada pendiente', seccion: 'config' } };
    return pasoHecho(i, d, h);
  }
  if (x.accion === 'descartar') {
    olvidarEspera();
    descartarPropuesta();
    return consulta(i, id, { dicho: 'Va, no cambio nada.' }, undefined, 'Descartando…', 'Sin cambios');
  }
  const c = cambioOFalta(i, d);
  if ('pregunta' in c) {
    // Falta un dato: se pregunta SOLO ese y se guarda lo ya dicho para que la respuesta lo complete.
    esperar(c.falta ? { datos: { ...x }, falta: c.falta, pregunta: c.pregunta } : null);
    return consulta(i, id, { dicho: c.pregunta }, undefined, 'Revisando…', c.falta ? 'Falta un dato' : 'Listo');
  }
  const p = proponer(d, c, ahora);
  propuestaLocal = Date.now();
  // Con el "¿lo guardo?" en pantalla, decir otro valor ("mejor a 300") lo corrige.
  const corrige = x.accion ? CORRIGE[x.accion] : undefined;
  const real = c.tipo === 'persona_nueva' ? 'agregar_persona' : c.tipo === 'precio' ? 'precio' : c.tipo === 'duracion' ? 'duracion' : x.accion;
  esperar(corrige ? { datos: { ...x, accion: real }, falta: real ? CORRIGE[real] ?? corrige : corrige, corrige: true } : null);
  // Se pidió el horario de alguien que no está en el equipo: se dice antes de proponer sumarlo.
  const aviso = x.accion === 'turno' && c.tipo === 'persona_nueva' ? `${c.nombre} no está en tu equipo. ` : '';
  return { ...consulta(i, id, { dicho: aviso + p.pregunta }), tarea: { trabajando: 'Preparando el cambio', lista: 'Esperando tu sí', seccion: 'config' } };
}

/** Ya guardado: la escena enseña el resultado y el histórico recibe el cambio con su deshacer. */
export function pasoHecho(i: Intencion, d: Datos, h: Hecho): Paso {
  const p = h.propuesta;
  const comun = { intencion: i, hechos: { dicho: p.listo }, cambio: { que: p.que, antes: p.antes, despues: p.despues }, deshacer: h.deshacer };
  if (p.cambio.tipo === 'venta') {
    const v = p.cambio;
    const persona = d.personas.find((q) => q.id === v.persona_id)?.nombre ?? '';
    const cliente = v.cliente_id ? PRIMER(d.clientes.find((q) => q.id === v.cliente_id)?.nombre) : '';
    const despues = ejemplo.registrar().antes;
    const datos: DatosRegistrar = { antes: despues - v.monto_centavos, monto: v.monto_centavos, moneda: d.negocio.moneda, cliente, persona, que: queSeCobro(d, v.servicios) };
    return { ...comun, escena: 'ventas.registrar', datos, tarea: { trabajando: 'Registrando…', lista: `${p.despues}`, seccion: 'ventas' } };
  }
  return { ...comun, escena: 'config.inicio', tarea: { trabajando: 'Guardando…', lista: p.que, seccion: 'config' } };
}

// ── Anotar en la lista de espera: la fila nueva entra marcada ──
function anotarEspera(i: Intencion, d: Datos, ahora: Date): Paso {
  const x = i.datos;
  const c = clienteDe(d, x.cliente);
  const nombreCompleto = c?.nombre ?? x.cliente!;
  const cliente = c ?? { id: `nuevo-${Date.now()}`, nombre: nombreCompleto, ritmo: 'normal' as const };
  if (!c) d.clientes.push(cliente);
  const servicio = servicioDe(d, x.servicio) ?? d.servicios[0]!;
  const persona = personaDe(d, x.persona);
  const yaEstaba = d.espera.find((e) => e.cliente_id === cliente.id);
  const fila = { id: `e-voz-${Date.now()}`, cliente_id: cliente.id, servicio_id: servicio.id, desde: ahora, preferencia: persona ? `Con ${persona.nombre}` : null };
  if (!yaEstaba) d.espera.push(fila);
  const lista = ejemplo.espera();
  const nombre = PRIMER(nombreCompleto);
  // La recién anotada va arriba y marcada.
  const k = lista.filas.findIndex((f) => f.titulo === nombreCompleto);
  const filas = k >= 0 ? [{ ...lista.filas[k]!, extra: 'Nuevo', marca: 'bien' as const }, ...lista.filas.filter((_, j) => j !== k)] : lista.filas;
  i.datos = { ...x, cliente: nombreCompleto };
  const datos: DatosLista = { total: lista.total, filas };
  return {
    intencion: i, escena: 'citas.espera', datos, hechos: { total: lista.total },
    cambio: { que: `Lista de espera · ${nombre}`, antes: yaEstaba ? 'Ya estaba' : 'Fuera', despues: `${servicio.nombre}${persona ? ` con ${persona.nombre}` : ''}` },
    tarea: { trabajando: `Anotando a ${nombre}`, lista: `${nombre} en la lista de espera`, seccion: 'citas' },
    deshacer: () => { d.espera = d.espera.filter((e) => e !== fila); },
  };
}

function isoDe(x: Date) {
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

// ── Lugar liberado → "¿Actualizo la lista de espera?" ──
export interface Propuesta { id: string; cliente: string; persona: string; servicio: string; inicio: string; estado: 'pendiente' }

/** A quién de la lista de espera se le ofrece el lugar que se liberó (quien lleva más tiempo esperando). */
export function propuestaPara(l: Liberado): Propuesta | null {
  const { d } = base();
  const e = [...d.espera].sort((a, b) => a.desde.getTime() - b.desde.getTime())[0];
  if (!e) return null;
  return { id: `local-${l.inicio.getTime()}`, cliente: nombreDe(d.clientes, e.cliente_id), persona: l.persona, servicio: l.servicio, inicio: l.inicio.toISOString(), estado: 'pendiente' };
}

/** "Sí, actualizar": la persona de la lista toma el lugar (cita nueva) y sale de la lista. Devuelve cómo deshacerlo. */
export function ocuparLugar(o: { cliente: string; persona: string; servicio: string; inicio: string }): () => void {
  const { d } = base();
  const c = d.clientes.find((x) => x.nombre === o.cliente);
  const p = d.personas.find((x) => x.nombre === o.persona) ?? d.personas[0]!;
  const s = d.servicios.find((x) => x.nombre === o.servicio) ?? d.servicios[0]!;
  if (!c) return () => {};
  const inicio = new Date(o.inicio);
  const cita: CitaEj = { id: `espera-${inicio.getTime()}`, persona_id: p.id, servicio_id: s.id, cliente_id: c.id, inicio, fin: new Date(inicio.getTime() + s.duracion_min * 60000), estado: 'confirmada' };
  d.citas.push(cita);
  d.citas.sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  const espera = d.espera;
  d.espera = d.espera.filter((e) => e.cliente_id !== c.id);
  return () => { d.citas = d.citas.filter((q) => q !== cita); d.espera = espera; };
}

