// T-041 · Guion de la plática del alta: de lo GENERAL a lo PARTICULAR. Puro, SIN IA: es la red de seguridad.
// Los datos del negocio los decide `faltantes()` (como siempre); el perfil (sucursales, cobro, faltas, agenda,
// "¿algo más?") lo decide perfil.ts. La IA solo puede redactar la pregunta del tema que este guion diga.
// Lo que una respuesta ya contestó no se vuelve a preguntar: cada tema se da por hecho por DATOS, no por turno.
import {
  GIROS, type AvanceAlta, type DatoAlta, type FaltanteAlta as Faltante, type GuionAlta, type PasoAlta, type PerfilAlta, type TemaAlta, type TemaPerfil,
  type Vocabulario,
} from '@deskathon/shared';
import { faltantes } from './faltantes';
import { destacarPro, perfilDe, temaPerfilHecho } from './perfil';
import { PLANTILLAS, type Plantilla } from './plantillas';
import { siguientePregunta } from './pregunta';
import { normalizarTexto } from './slug';
import { PASOS_ALTA } from './tipos';

const PASOS_DATOS = ['negocio', 'equipo', 'servicios', 'horarios'] as const;
const PERFIL_DESPUES: TemaPerfil[] = ['cobro', 'faltas', 'agenda', 'algo_mas'];

type D = Record<string, unknown>;
const pesos = (c: number) => `$${Math.round(c / 100)}`;

/** Botones de giro (lo que se ve). La API vuelve a validar lo que llegue. */
export const GIRO_TEXTO: Record<(typeof GIROS)[number], string> = {
  barberia: 'Barbería', unas: 'Uñas', pestanas_cejas: 'Pestañas y cejas', estetica: 'Estética', spa: 'Spa',
  masajes: 'Masajes', tatuajes: 'Tatuajes', dentista: 'Dentista', consultorio: 'Consultorio', otro: 'Otro',
};

export const OPCIONES_TEMA: Record<TemaPerfil, string[]> = {
  sucursales: ['Solo uno', '2 sucursales', '3 o más'],
  cobro: ['Efectivo', 'Tarjeta', 'Transferencia', 'En línea'],
  faltas: ['Se pierde', 'Le aviso a alguien', 'Casi no pasa'],
  agenda: ['WhatsApp', 'Llamada', 'Llegan sin cita', 'Redes sociales'],
  algo_mas: ['No, es todo'],
};

/** El primer paso de datos al que le falta algo (en orden), con su lista. */
export function primerFaltanteDeDatos(datos: DatoAlta[]): { paso: PasoAlta; lista: Faltante[] } | null {
  for (const paso of PASOS_DATOS) {
    const lista = faltantes(paso, datos);
    if (lista.length) return { paso, lista };
  }
  return null;
}

function temaDeDato(paso: PasoAlta, f: Faltante): TemaAlta {
  if (paso === 'negocio') return f.campo === 'nombre' ? 'nombre' : 'giro';
  return paso === 'equipo' ? 'equipo' : paso === 'servicios' ? 'servicios' : 'horarios';
}

/** Plantilla del giro guardado (texto libre "Barbería" o clave), para los ejemplos. Sin giro: la genérica. */
export function plantillaDe(datos: DatoAlta[]): Plantilla {
  const n = [...datos].reverse().find((d) => d.tipo === 'negocio' && d.estado === 'confirmado')?.datos as D | undefined;
  const g = normalizarTexto(String(n?.giro ?? ''));
  const clave = GIROS.find((k) => k === g || normalizarTexto(PLANTILLAS[k].giro_texto) === g);
  return PLANTILLAS[clave ?? 'otro'];
}

const nombreNegocio = (a: Pick<AvanceAlta, 'negocio' | 'datos'>) =>
  String(([...a.datos].reverse().find((d) => d.tipo === 'negocio' && d.estado === 'confirmado')?.datos as D | undefined)?.nombre ?? a.negocio.nombre);

/** Pregunta base de cada tema (genérica; solo cambian las palabras del giro). */
export function preguntaDeTema(t: TemaAlta, a: Pick<AvanceAlta, 'negocio' | 'datos' | 'vocabulario'>): { pregunta: string; opciones: string[]; ejemplo: string | null } {
  const v: Vocabulario = a.vocabulario;
  const p = plantillaDe(a.datos);
  const [s1, s2] = p.servicios;
  switch (t) {
    case 'nombre': return { pregunta: '¿Cómo se llama tu negocio?', opciones: [], ejemplo: p.textos.nombre_negocio };
    case 'giro': return { pregunta: `¿A qué se dedica ${nombreNegocio(a)}?`, opciones: Object.values(GIRO_TEXTO), ejemplo: 'Ej. Barbería' };
    case 'sucursales': return { pregunta: '¿Atienden en un solo lugar o tienen sucursales?', opciones: OPCIONES_TEMA.sucursales, ejemplo: 'Ej. Solo uno' };
    case 'equipo': return { pregunta: `¿Quiénes son tus ${v.personas}?`, opciones: [], ejemplo: `${p.textos.persona}, Luis y Beto` };
    case 'servicios':
      return {
        pregunta: `¿Qué ${v.servicios} das y en cuánto?`,
        opciones: [],
        ejemplo: s1 && s2 ? `Ej. ${s1.nombre} ${pesos(s1.precio_centavos)} ${s1.duracion_min} min, ${s2.nombre.toLowerCase()} ${pesos(s2.precio_centavos)}` : null,
      };
    case 'horarios': return { pregunta: '¿Qué días y a qué hora abren?', opciones: [], ejemplo: 'Ej. Lunes a sábado de 10 a 8' };
    case 'cobro': return { pregunta: `¿Cómo te pagan tus ${v.clientes}?`, opciones: OPCIONES_TEMA.cobro, ejemplo: 'Ej. Efectivo y tarjeta' };
    case 'faltas': return { pregunta: `Cuando alguien no llega a su cita, ¿qué pasa con ese espacio?`, opciones: OPCIONES_TEMA.faltas, ejemplo: 'Cuéntame cómo le haces' };
    case 'agenda': return { pregunta: `¿Cómo te piden cita hoy tus ${v.clientes}?`, opciones: OPCIONES_TEMA.agenda, ejemplo: 'Ej. Por WhatsApp' };
    case 'algo_mas': return { pregunta: `¿Algo más que debamos saber de ${nombreNegocio(a)}?`, opciones: OPCIONES_TEMA.algo_mas, ejemplo: 'Lo que quieras contarme' };
  }
}

type Siguiente =
  | { tipo: 'tema'; tema: TemaAlta; faltante?: { paso: PasoAlta; lista: Faltante[] } }
  | { tipo: 'listo' };

/** El siguiente tema según los DATOS (no según cuántas veces se preguntó). */
export function temaSiguiente(datos: DatoAlta[], perfil: PerfilAlta = perfilDe(datos)): Siguiente {
  const f = primerFaltanteDeDatos(datos);
  if (f && f.paso === 'negocio') return { tipo: 'tema', tema: temaDeDato('negocio', f.lista[0]!), faltante: f };
  if (!temaPerfilHecho('sucursales', perfil)) return { tipo: 'tema', tema: 'sucursales' };
  if (f) return { tipo: 'tema', tema: temaDeDato(f.paso, f.lista[0]!), faltante: f };
  const t = PERFIL_DESPUES.find((x) => !temaPerfilHecho(x, perfil));
  return t ? { tipo: 'tema', tema: t } : { tipo: 'listo' };
}

/** Temas que faltan, en el orden de la plática (para la IA y para el avance en pantalla). */
export function temasPendientes(datos: DatoAlta[], perfil: PerfilAlta): TemaAlta[] {
  const out: TemaAlta[] = [];
  const neg = faltantes('negocio', datos);
  if (neg.some((f) => f.campo === 'nombre')) out.push('nombre');
  if (neg.some((f) => f.campo !== 'nombre')) out.push('giro');
  if (!temaPerfilHecho('sucursales', perfil)) out.push('sucursales');
  for (const [paso, tema] of [['equipo', 'equipo'], ['servicios', 'servicios'], ['horarios', 'horarios']] as const) {
    if (faltantes(paso, datos).length) out.push(tema);
  }
  for (const t of PERFIL_DESPUES) if (!temaPerfilHecho(t, perfil)) out.push(t);
  return out;
}

/** El paso donde debe estar el alta según la plática (solo se usa para AVANZAR, nunca para regresar). */
export function pasoObjetivo(datos: DatoAlta[], perfil: PerfilAlta = perfilDe(datos)): PasoAlta {
  const f = primerFaltanteDeDatos(datos);
  if (f) return f.paso;
  return PERFIL_DESPUES.some((t) => !temaPerfilHecho(t, perfil)) || !temaPerfilHecho('sucursales', perfil) ? 'clientes' : 'revision';
}

/** ¿Hay que mover el paso? Solo hacia adelante y nunca desde publicado ni a publicado. */
export function moverHacia(actual: PasoAlta, objetivo: PasoAlta): PasoAlta | null {
  if (actual === 'publicado' || objetivo === 'publicado') return null;
  return PASOS_ALTA.indexOf(objetivo) > PASOS_ALTA.indexOf(actual) ? objetivo : null;
}

/** El guion completo: qué preguntar ahora, con qué botones y qué resaltar al final. */
export function guionDe(a: AvanceAlta): GuionAlta {
  const perfil = perfilDe(a.datos);
  const base = { version: a.version, paso: a.paso, perfil, destacar: destacarPro(perfil), quedan: temasPendientes(a.datos, perfil).length };
  const vacio = { tema: null, detalle: false, pregunta: null, opciones: [], ejemplo: null };
  if (a.paso === 'publicado') return { ...base, ...vacio, accion: 'publicado', quedan: 0 };

  const s = temaSiguiente(a.datos, perfil);
  if (s.tipo === 'listo') {
    // En revisión puede faltar confirmar algo (vocabulario propuesto, lo del Lector): eso primero.
    const f = a.paso === 'revision' ? a.faltantes[0] : undefined;
    if (f) {
      const q = siguientePregunta(a, a.faltantes);
      return { ...base, accion: f.tipo === 'confirmar' ? 'confirmar' : 'preguntar', tema: null, detalle: true, pregunta: q?.pregunta ?? null, opciones: q?.opciones ?? [], ejemplo: null };
    }
    return { ...base, ...vacio, accion: 'publicar', quedan: 0 };
  }
  // Datos: si lo que falta es confirmar lo del Lector o un detalle (precio de "Corte"), la pregunta fina de siempre.
  if (s.faltante) {
    const f0 = s.faltante.lista[0]!;
    // Horarios sin ninguno puesto: primero la pregunta general ("¿qué días abren?"); persona por persona solo si hace falta.
    const sinHorarios = s.tema === 'horarios' && !a.datos.some((d) => d.tipo === 'horario' && d.estado === 'confirmado');
    const fina = f0.tipo === 'confirmar' || (f0.ref !== undefined && !sinHorarios);
    if (fina) {
      const q = siguientePregunta({ ...a, paso: s.faltante.paso }, s.faltante.lista);
      return {
        ...base, accion: f0.tipo === 'confirmar' ? 'confirmar' : 'preguntar', tema: s.tema, detalle: true,
        pregunta: q?.pregunta ?? null, opciones: q?.opciones ?? [], ejemplo: null,
      };
    }
  }
  return { ...base, accion: 'preguntar', tema: s.tema, detalle: false, ...preguntaDeTema(s.tema, a) };
}
