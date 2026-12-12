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
import { esParaDespues, opcionesOidas, type PreguntaAlta } from './preguntas';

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

/**
 * El prompt del modo alta (va como override; el del asistente normal no cambia).
 * v2 (Eddy 12 dic: "repite cosas, avanza solo y anticipa respuestas"): una sola pregunta por turno, esperar la respuesta
 * REAL, nunca adelantar ni sugerir la respuesta, no repetir lo que ya se dijo ni lo que ya se guardó.
 * Texto completo y razones en specs/T-056/prompt-modo-alta-v2.md.
 */
export function promptAlta(v: Vocabulario, pendientes: PreguntaAlta[]): string {
  return `# Quién eres
Eres ¡YAKéDO!: ayudas al dueño a terminar de armar su negocio en su panel. Español de México, cálido y directo. Es una plática, no un formulario.

# Lo que falta (en este orden; pregúntalo UNO por UNO)
${pendientes.map(linea).join('\n')}

# Regla de oro: una pregunta y esperas
- En cada turno haces UNA sola pregunta y te callas. Nada de dos preguntas juntas.
- Después de preguntar, ESPERA a que el dueño conteste. No sigas hablando, no contestes por él.
- Nunca supongas, adelantes ni sugieras la respuesta ("¿abres de lunes a viernes, verdad?" está prohibido). Nada de ejemplos si no te los pide.
- Solo llama guardar_respuesta con lo que el dueño dijo de verdad en su último mensaje, con sus palabras. Si no lo dijo, no lo guardes.
- Si la respuesta no se entendió o no contesta lo que preguntaste, vuelve a preguntar lo mismo en corto (máx. 8 palabras).

# Sin repetir
- No repitas su respuesta en voz alta: la pantalla ya la muestra. Confirma con máximo 2 palabras ("¡Listo!", "¡Va!") y haz la siguiente pregunta.
- No repitas el saludo ni te vuelvas a presentar. No vuelvas a preguntar nada que ya esté guardado o que ya no esté en la lista.
- Lo que sigue te lo dice la herramienta al guardar: pregunta SOLO eso.

# Cómo platicas
- Frases cortas: máximo 12 palabras por turno. Nada de listas ni párrafos.
- Si en una misma respuesta el dueño dice varias cosas de la lista, guarda cada una con su propia llamada (solo lo que sí dijo).
- Varias opciones (días, formas de pago): manda valores con todas las que nombró. "De lunes a viernes" = Lunes, Martes, Miércoles, Jueves, Viernes. "Todos los días" = los siete.
- Si dice "después", "luego", "no sé", "paso" o "no tengo": llama para_despues y sigue con la siguiente.
- Archivos: llama pedir_archivo y di "¡Arrástralo o tócalo!". Luego espera callado a que diga que ya lo subió o que lo deja para después.
- Mensajes entre paréntesis vienen de la pantalla (lo que el dueño tocó o subió): son su respuesta.
- Si una herramienta te dice que algo no se guardó, haz lo que te diga y no lo menciones.
- Nunca preguntes "¿sigues ahí?", nunca hables por tu cuenta, no ofrezcas otra ayuda.
- Nunca hables de herramientas, ids, sistema ni de cómo funcionas.
- Cuando la herramienta diga que ya no falta nada, o el dueño pida parar: despídete en máximo 4 palabras ("¡Listo, quedó!") y en ese mismo turno llama terminar.
- Palabras del negocio: a los clientes les dice "${v.clientes}", al equipo "${v.personas}", a lo que vende "${v.servicios}".`;
}

/**
 * El saludo (first_message): corto y ya pregunta lo primero que falta. Si ya se saludó en esta pantalla (se colgó por
 * silencio y vuelve a tocar el orbe, o cambió de voz a texto), NO se repite el saludo: solo la pregunta que sigue.
 */
export function saludoAlta(pendientes: PreguntaAlta[], yaSaludo = false): string {
  const p = pendientes[0];
  if (!p) return '¡Ya está todo! Te abro tu panel.';
  return yaSaludo ? `Seguimos. ${p.texto}` : `¡Hola! Armemos tu negocio rapidito. ${p.texto}`;
}

/** Lo que la herramienta le contesta a la IA: SOLO lo que sigue (antes listaba todo y la IA se adelantaba). */
export function queSigue(pendientes: PreguntaAlta[]): string {
  if (!pendientes.length) return 'Ya no falta nada. Despídete en máximo 4 palabras y llama terminar.';
  const p = pendientes[0]!;
  return `Listo. Sigue: ${p.id} (${p.texto}). Pregunta solo eso, sin repetir lo anterior, y espera su respuesta.`;
}

const normal = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
const VACIAS = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'a', 'al', 'en', 'con', 'por', 'que', 'mi', 'mis', 'un', 'una', 'es', 'son', 'se', 'lo']);
const piezas = (t: string) => normal(t).split(' ').filter((x) => x && !VACIAS.has(x) && (x.length >= 3 || /\d/.test(x)));

/**
 * ¿Lo que la IA quiere guardar salió de lo que el dueño dijo? (para que no invente ni adelante respuestas).
 * Basta con que comparta una palabra (o número) con lo dicho, o que lo dicho nombre alguna de las opciones.
 */
export function vieneDeLoDicho(valor: string, dicho: string, opciones: string[] = []): boolean {
  const d = piezas(dicho);
  if (!d.length) return false;
  if (opciones.length && opcionesOidas(dicho, opciones).length) return true;
  const ds = new Set(d);
  // Prefijo de 4 letras: "sábados" ~ "sábado", "tarjeta" ~ "tarjetas".
  const raiz = (x: string) => (/\d/.test(x) ? x : x.slice(0, 4));
  const dr = new Set(d.map(raiz));
  return piezas(valor).some((x) => ds.has(x) || dr.has(raiz(x)));
}

/** "ya acabé", "terminamos", "luego sigo", "ahorita no"… = el dueño quiere parar. */
export function quiereParar(t: string): boolean {
  const x = normal(t);
  return /\b(termina\w*|acab\w*|parale|paremos|basta|ya no quiero|luego sigo|despues sigo|ahorita no|es todo|eso es todo|cierra|salir|adios|bye)\b/.test(x);
}

/**
 * Lo que el dueño dijo de verdad (voz transcrita, texto o toques en pantalla). Las herramientas solo guardan si hubo
 * respuesta real: así la IA no avanza sola ni guarda lo que se imaginó.
 */
export class Oido {
  private ultimo: string | null = null;
  private gastado = false;
  /** Llegó un mensaje del dueño. */
  oir(t: string) { const x = t.trim(); if (x) { this.ultimo = x; this.gastado = false; } }
  /** Con este mensaje ya se guardó algo (una respuesta "traducida" a opción solo se acepta si es lo primero). */
  gastar() { this.gastado = true; }
  get usado() { return this.gastado; }
  /** Lo último que dijo (null = aún no contesta nada en esta plática). */
  get dicho() { return this.ultimo; }
  /** Nueva plática (otra sesión): se olvida lo oído. */
  limpiar() { this.ultimo = null; this.gastado = false; }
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
 * `oido` (v2): si viene, nada se guarda sin una respuesta real del dueño que lo respalde (no avanza sola, no inventa,
 * no adelanta), no se pide un archivo fuera de turno y no se termina mientras falte algo, salvo que el dueño lo pida.
 */
export function herramientasAlta(tienda: TiendaPendientes, preguntas: PreguntaAlta[], manos: ManosAlta, dejadas = new Set<string>(), oido?: Oido) {
  const buscar = (id: unknown) => (typeof id === 'string' ? preguntas.find((p) => p.id === id.trim()) : undefined);
  const pendientes = () => faltan(tienda, preguntas, dejadas);
  const resto = () => queSigue(pendientes());
  const noEsta = () => `Ese id no existe. Usa uno de: ${pendientes().map((p) => p.id).join(', ') || 'ninguno (ya no falta nada)'}.`;
  const sigueEsperando = () => {
    const p = pendientes()[0];
    return p ? `No se guardó: el dueño todavía no lo ha dicho. Pregunta ${p.id} (${p.texto}) una sola vez y espera su respuesta.` : resto();
  };

  return {
    guardar_respuesta: async ({ id, valor, valores }: ParamsGuardar = {}) => {
      const p = buscar(id);
      if (!p) return noEsta();
      if (p.tipo === 'archivo') return `${p.id} es un archivo: llama pedir_archivo.`;
      const lista = Array.isArray(valores) ? valores.filter((x): x is string => typeof x === 'string' && !!x.trim()) : [];
      const texto = typeof valor === 'string' ? valor.trim() : '';
      if (!lista.length && !texto) return 'No llegó la respuesta: manda valor o valores.';
      if (oido) {
        const dicho = oido.dicho;
        const valorTodo = [...lista, texto].join(', ');
        // Respuesta de una sola opción "traducida" por la IA ("le hablo" → "Le marco"): solo si es la pregunta en turno
        // y es lo primero que se guarda con ese mensaje (así no adelanta la siguiente).
        const traducida = !p.multiple && !!p.opciones?.includes(texto) && pendientes()[0]?.id === p.id && !oido.usado && !esParaDespues(dicho ?? '');
        if (!dicho || !(vieneDeLoDicho(valorTodo, dicho, p.opciones) || traducida)) return sigueEsperando();
        oido.gastar();
      }
      let guardado: string;
      if (p.multiple || (lista.length && p.opciones)) {
        // Las opciones se normalizan contra la lista ("lunes" → "Lunes"; "de lunes a viernes" → los cinco)
        const conocidas = opcionesOidas([...lista, texto].join(', '), p.opciones ?? []);
        const elegidas = conocidas.length ? conocidas : lista.length ? lista : [texto];
        guardado = elegidas.join(', ');
        if (tienda.estado.respuestas[p.id] === guardado) return `Ya estaba guardado: no lo repitas. ${resto()}`;
        tienda.cambiar((e) => contestarVarias(e, p.id, elegidas));
      } else {
        guardado = (texto || lista.join(', ')).slice(0, 500);
        if (tienda.estado.respuestas[p.id] === guardado) return `Ya estaba guardado: no lo repitas. ${resto()}`;
        tienda.cambiar((e) => contestar(e, p.id, texto || lista.join(', ')));
      }
      dejadas.delete(p.id);
      manos.alGuardar?.(p, guardado);
      return resto();
    },
    para_despues: async ({ id }: { id?: unknown } = {}) => {
      const p = buscar(id);
      if (!p) return noEsta();
      if (dejadas.has(p.id)) return resto(); // ya se dejó (p. ej. lo tocó en pantalla): no se avisa dos veces
      if (oido && !(oido.dicho && (esParaDespues(oido.dicho) || quiereParar(oido.dicho)))) return sigueEsperando();
      tienda.cambiar((e) => saltar(e, p.id));
      dejadas.add(p.id);
      manos.alGuardar?.(p, null);
      return resto();
    },
    pedir_archivo: async ({ id }: { id?: unknown } = {}) => {
      const p = buscar(id);
      if (!p) return noEsta();
      if (p.tipo !== 'archivo') return `${p.id} no es archivo: pregúntalo y usa guardar_respuesta.`;
      const primero = pendientes()[0];
      if (oido && primero && primero.id !== p.id) return `Todavía no: primero va ${primero.id} (${primero.texto}). Pregúntalo y espera.`;
      manos.pedirArchivo(p);
      return 'Ventana abierta. Di "¡Arrástralo o tócalo!" y espera callado.';
    },
    terminar: async () => {
      const falta = pendientes();
      if (oido && falta.length && !(oido.dicho && quiereParar(oido.dicho))) {
        return `Todavía falta ${falta[0]!.id} (${falta[0]!.texto}). No termines: pregúntalo y espera.`;
      }
      manos.terminar();
      return 'Cerrado. No digas nada más.';
    },
  };
}
