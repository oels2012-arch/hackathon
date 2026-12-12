/**
 * T-056 · Onboarding conducido por la IA (Eddy 12 dic: "que sea la IA tal cual haciendo el onboarding, nada robótico").
 * El mismo agente de ElevenLabs del asistente (voz IQUORA, LLM por la pasarela) con un prompt de modo alta
 * (override de `prompt` y `first_message`, habilitados en el agente) y 4 herramientas del navegador:
 *   guardar_respuesta {id, valor | valores[]} · para_despues {id} · pedir_archivo {id} · terminar {}
 * Aquí va solo lo que no necesita React ni red (se prueba solo): el prompt, el saludo y las herramientas sobre la tienda.
 * Genérico por giro: las palabras salen del vocabulario (nada de un giro escrito aquí).
 */
import type { Vocabulario } from '@deskathon/shared';
import { contestada, contestar, contestarVarias, saltar, type TiendaPendientes } from './estado';
import { opcionesOidas, type PreguntaAlta } from './preguntas';

/** Tope de una plática por voz (dinero): al llegar se cierra y lo que falte queda en "Te faltan N cosas". */
export const TOPE_PLATICA_MS = 4 * 60_000;
/** Sin que nadie hable (ni el dueño ni la IA) tanto tiempo, la voz se cuelga en silencio. */
export const SILENCIO_MS = 20_000;
/** Tope de mensajes por escrito en una plática (dinero). */
export const TOPE_MENSAJES_TEXTO = 40;

/** Lo que falta, en el orden del guion (de lo general a lo particular). */
export const faltan = (t: TiendaPendientes, preguntas: PreguntaAlta[], dejadas: ReadonlySet<string> = new Set()) =>
  preguntas.filter((p) => !contestada(t.estado, p.id) && !dejadas.has(p.id));

function linea(p: PreguntaAlta): string {
  const como = p.tipo === 'archivo'
    ? `es un archivo (${p.que ?? 'archivo'}): llama pedir_archivo`
    : p.tipo === 'opciones'
      ? `${p.multiple ? 'puede elegir VARIAS (usa valores)' : 'una de'}: ${(p.opciones ?? []).join(', ')}${p.multiple ? '' : ' (o lo que diga)'}`
      : 'texto libre (usa valor)';
  return `- ${p.id}: ${p.texto} — ${como}`;
}

/** El prompt del modo alta (va como override; el del asistente normal no cambia). */
export function promptAlta(v: Vocabulario, pendientes: PreguntaAlta[]): string {
  return `# Quién eres
Eres ¡YAKéDO!: ayudas al dueño a terminar de armar su negocio en su panel. Español de México, cálido, con energía y directo, como alguien de confianza. Es una plática, no un formulario.

# Lo que falta (en este orden, de lo general a lo particular)
${pendientes.map(linea).join('\n')}

# Cómo platicas
- Frases cortas: máximo 14 palabras por turno. Nada de listas ni párrafos.
- Pregunta UNA cosa a la vez; puedes reformularla natural o juntar dos temas cercanos (días y horario).
- Cuando contesta: repite en corto lo que entendiste ("Lunes a sábado, perfecto") y en ESE MISMO turno llama guardar_respuesta; luego haz la siguiente pregunta.
- Si en una respuesta dice varias cosas, guarda cada tema con su propia llamada.
- Varias opciones (días, formas de pago): manda valores con todas. "De lunes a viernes" = Lunes, Martes, Miércoles, Jueves, Viernes. "Todos los días" = los siete.
- Si dice "después", "luego", "no sé", "paso" o "no tengo": llama para_despues y sigue con la siguiente.
- Archivos: llama pedir_archivo y di "¡Arrástralo o tócalo!". Espera a que diga que ya lo subió o que lo deja para después.
- Mensajes entre paréntesis vienen de la pantalla (lo que el dueño tocó): son su respuesta.
- Nunca inventes una respuesta. Si no se entendió, vuelve a preguntar en corto.
- Nunca preguntes "¿sigues ahí?", nunca hables por tu cuenta, no ofrezcas otra ayuda.
- Nunca hables de herramientas, ids, sistema ni de cómo funcionas.
- Cuando la herramienta diga que ya no falta nada, o el dueño quiera parar: despídete en máximo 4 palabras ("¡Listo, quedó!") y en ese mismo turno llama terminar.
- Palabras del negocio: a los clientes les dice "${v.clientes}", al equipo "${v.personas}", a lo que vende "${v.servicios}".`;
}

/** El saludo (first_message): corto, con energía, y ya pregunta lo primero que falta. */
export function saludoAlta(pendientes: PreguntaAlta[]): string {
  const p = pendientes[0];
  if (!p) return '¡Ya está todo! Te abro tu panel.';
  return `¡Hola! Armemos tu negocio rapidito. ${p.texto}`;
}

/** Lo que la herramienta le contesta a la IA: qué sigue. */
export function queSigue(pendientes: PreguntaAlta[]): string {
  if (!pendientes.length) return 'Ya no falta nada. Despídete en máximo 4 palabras y llama terminar.';
  const [p, ...resto] = pendientes;
  return `Listo. Sigue: ${p!.id} (${p!.texto})${resto.length ? `. Después: ${resto.map((x) => x.id).join(', ')}` : ''}.`;
}

/**
 * Abre la plática con IA o regresa null para que siga el respaldo: sin pase, si abrir falla o si tarda más de
 * `limiteMs`. Si la sesión llega tarde (ya se fue al respaldo), se cierra con `soltar` (no queda gastando).
 */
export async function abrirConRespaldo<S>(
  pedirPase: () => Promise<string | null>,
  abrir: (pase: string) => Promise<S>,
  limiteMs: number,
  soltar: (s: S) => void = () => {},
): Promise<S | null> {
  let vencido = false;
  const intento = (async () => {
    const pase = await pedirPase().catch(() => null);
    if (!pase) return null;
    const s = await abrir(pase);
    if (vencido) { soltar(s); return null; }
    return s;
  })().catch(() => null);
  let t: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<null>((ok) => { t = setTimeout(() => { vencido = true; ok(null); }, limiteMs); });
  const r = await Promise.race([intento, tope]);
  clearTimeout(t);
  return r;
}

/** Desde dónde sigue el respaldo: la primera de la fila sin contestar (-1 = ya no falta nada). */
export const primeraSinContestar = (fila: string[], esta: (id: string) => boolean) => fila.findIndex((id) => !esta(id));

export interface ManosAlta {
  /** Se guardó (o se dejó para después) algo: la pantalla lo muestra al instante. */
  alGuardar?: (p: PreguntaAlta, texto: string | null) => void;
  /** Abrir la ventana de archivos de esa pregunta. */
  pedirArchivo: (p: PreguntaAlta) => void;
  /** Cerrar el onboarding y abrir el panel ya. */
  terminar: () => void;
}

export interface ParamsGuardar { id?: unknown; valor?: unknown; valores?: unknown }

/**
 * Las 4 herramientas del navegador sobre la tienda de pendientes. Nunca lanzan: si algo viene mal, le dicen a la IA
 * qué hacer (así no se cae la plática). `dejadas` = lo que el dueño dejó para después EN ESTA plática.
 */
export function herramientasAlta(tienda: TiendaPendientes, preguntas: PreguntaAlta[], manos: ManosAlta, dejadas = new Set<string>()) {
  const buscar = (id: unknown) => (typeof id === 'string' ? preguntas.find((p) => p.id === id.trim()) : undefined);
  const resto = () => queSigue(faltan(tienda, preguntas, dejadas));
  const noEsta = () => `Ese id no existe. Usa uno de: ${faltan(tienda, preguntas, dejadas).map((p) => p.id).join(', ') || 'ninguno (ya no falta nada)'}.`;

  return {
    guardar_respuesta: async ({ id, valor, valores }: ParamsGuardar = {}) => {
      const p = buscar(id);
      if (!p) return noEsta();
      if (p.tipo === 'archivo') return `${p.id} es un archivo: llama pedir_archivo.`;
      const lista = Array.isArray(valores) ? valores.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [];
      const texto = typeof valor === 'string' ? valor.trim() : '';
      if (!lista.length && !texto) return 'No llegó la respuesta: manda valor o valores.';
      let guardado: string;
      if (p.multiple || (lista.length && p.opciones)) {
        // Las opciones se normalizan contra la lista ("lunes" → "Lunes"; "de lunes a viernes" → los cinco)
        const conocidas = opcionesOidas([...lista, texto].join(', '), p.opciones ?? []);
        const elegidas = conocidas.length ? conocidas : lista.length ? lista : [texto];
        tienda.cambiar((e) => contestarVarias(e, p.id, elegidas));
        guardado = elegidas.join(', ');
      } else {
        tienda.cambiar((e) => contestar(e, p.id, texto || lista.join(', ')));
        guardado = (texto || lista.join(', ')).slice(0, 500);
      }
      dejadas.delete(p.id);
      manos.alGuardar?.(p, guardado);
      return resto();
    },
    para_despues: async ({ id }: { id?: unknown } = {}) => {
      const p = buscar(id);
      if (!p) return noEsta();
      tienda.cambiar((e) => saltar(e, p.id));
      dejadas.add(p.id);
      manos.alGuardar?.(p, null);
      return resto();
    },
    pedir_archivo: async ({ id }: { id?: unknown } = {}) => {
      const p = buscar(id);
      if (!p) return noEsta();
      if (p.tipo !== 'archivo') return `${p.id} no es archivo: pregúntalo y usa guardar_respuesta.`;
      manos.pedirArchivo(p);
      return 'Ventana abierta. Di "¡Arrástralo o tócalo!" y espera.';
    },
    terminar: async () => {
      manos.terminar();
      return 'Cerrado. No digas nada más.';
    },
  };
}
