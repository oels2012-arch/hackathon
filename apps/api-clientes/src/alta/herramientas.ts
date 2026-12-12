// Lógica pura detrás de las 4 herramientas del asistente (adr/0006). Sin BD y sin IA.
import type { AvanceAlta, FaltanteAlta, PedirArchivo, SiguienteAlta, TipoDatoAlta } from '@deskathon/shared';
import type { CampoGuardarDato } from './guardar-dato';
import { normalizarTexto } from './slug';

type D = Record<string, unknown>;

/** guardar_dato: campo de la herramienta → tipo del borrador y datos a combinar (nombre y zona viajan en 'negocio'). */
export function datoDeGuardar(campo: CampoGuardarDato, valor: D): { tipo: TipoDatoAlta; datos: D } {
  switch (campo) {
    case 'nombre': return { tipo: 'negocio', datos: { nombre: valor.nombre } };
    case 'zona_horaria': return { tipo: 'negocio', datos: { zona_horaria: valor.zona_horaria } };
    default: return { tipo: campo, datos: valor };
  }
}

const esTodos = (n: unknown) => ['todos', 'todas', 'todo el equipo'].includes(normalizarTexto(String(n ?? '')));

/**
 * "Todos" en voz → la forma del contrato (servicio.personas = [], horario.persona = null) y revisa que los nombres
 * estén en el equipo confirmado. Devuelve los datos listos o el nombre que no está.
 */
export function resolverPersonas(tipo: TipoDatoAlta, datos: D, equipo: string[]): { datos: D } | { falta: string } {
  const conocidos = new Set(equipo.map(normalizarTexto));
  if (tipo === 'servicio' && Array.isArray(datos.personas)) {
    const nombres = datos.personas as string[];
    if (nombres.some(esTodos)) return { datos: { ...datos, personas: [] } };
    const falta = nombres.find((n) => !conocidos.has(normalizarTexto(n)));
    return falta ? { falta } : { datos };
  }
  if (tipo === 'horario' && datos.persona !== null && datos.persona !== undefined) {
    if (esTodos(datos.persona)) return { datos: { ...datos, persona: null } };
    return conocidos.has(normalizarTexto(String(datos.persona))) ? { datos } : { falta: String(datos.persona) };
  }
  return { datos };
}

/** Qué toca hacer ahora: preguntar, avanzar de paso, publicar o nada (ya publicado). */
export function accionDe(a: Pick<AvanceAlta, 'paso' | 'faltantes'>): SiguienteAlta['accion'] {
  if (a.paso === 'publicado') return 'publicado';
  if (a.faltantes.length) return 'preguntar';
  return a.paso === 'revision' ? 'publicar' : 'avanzar';
}

const CAMPO_PARA_CONFIRMAR: Partial<Record<TipoDatoAlta, CampoGuardarDato>> = {
  persona: 'persona', servicio: 'servicio', horario: 'horario', lugar: 'lugar', vocabulario: 'vocabulario',
};

/** Con qué herramienta se guarda la respuesta a este faltante y qué se sabe ya (`base`). null = solo por pantalla. */
export function responderCon(f: FaltanteAlta | null, a: Pick<AvanceAlta, 'datos'>): SiguienteAlta['responder_con'] {
  if (!f) return null;
  const ref = f.ref ? a.datos.find((d) => d.id === f.ref) : undefined;
  const nombre = ref ? { nombre: (ref.datos as D).nombre } : {};
  if (f.tipo === 'confirmar') {
    const campo = ref ? CAMPO_PARA_CONFIRMAR[ref.tipo] : undefined;
    // Decir "sí" = guardar lo mismo (se confirma el propuesto sin duplicarlo). Negocio y clientes: por pantalla.
    return campo && ref ? { herramienta: 'guardar_dato', campo, base: { ...ref.datos } } : null;
  }
  switch (f.campo) {
    case 'nombre': return { herramienta: 'guardar_dato', campo: 'nombre', base: {} };
    case 'giro': return { herramienta: 'aplicar_plantilla', base: {} };
    case 'personas':
      return f.paso === 'equipo'
        ? { herramienta: 'guardar_dato', campo: 'persona', base: {} }
        : { herramienta: 'guardar_dato', campo: 'servicio', base: nombre };
    case 'servicios': return { herramienta: 'guardar_dato', campo: 'servicio', base: {} };
    case 'precio_centavos':
    case 'duracion_min': return { herramienta: 'guardar_dato', campo: 'servicio', base: nombre };
    case 'horario': return { herramienta: 'guardar_dato', campo: 'horario', base: ref ? { persona: (ref.datos as D).nombre } : {} };
    default: return null;
  }
}

export const LIMITE_ARCHIVOS = 10;
export const LIMITE_MB = 10;

/** pedir_archivo: lo que el asistente le dice al dueño y lo que la pantalla necesita para subir. */
export function pedirArchivo(que: PedirArchivo['que'], a: Pick<AvanceAlta, 'vocabulario' | 'archivos'>): PedirArchivo {
  const v = a.vocabulario;
  const mensajes: Record<PedirArchivo['que'], string> = {
    precios: `Sube una foto, PDF o Excel de tu lista de precios y saco de ahí tus ${v.servicios}.`,
    horarios: `Sube una foto, PDF o Excel con tus horarios y los acomodo por ${v.persona}.`,
    clientes: `Sube tu lista de ${v.clientes} en Excel o CSV, con nombre y teléfono.`,
  };
  return {
    que,
    mensaje: mensajes[que],
    tipos: que === 'clientes' ? ['excel', 'csv'] : ['imagen', 'pdf', 'excel', 'csv'],
    max_mb: LIMITE_MB,
    restantes: Math.max(0, LIMITE_ARCHIVOS - a.archivos.length),
    subir: { metodo: 'POST', ruta: '/alta/archivos' },
  };
}
