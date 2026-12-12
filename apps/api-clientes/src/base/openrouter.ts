/**
 * Puerto IA por OpenRouter (T-012, R1, R3, R4, R6, R9–R15). Implementa `IA` (redactar, extraer) con `fetch`.
 * Se usa SIEMPRE dentro de `llamarIA` (tiempo límite + reintentos + corte); `ia.ts` no cambia.
 *
 * Cada llamada:
 *   1. ¿Hay llave del producto? (lector → extraer, asistente → redactar). Sin llave = IA_NO_DISPONIBLE.
 *   2. Escalera de la tarea (`ia_escalera`, caché 60 s; por defecto en código).
 *   3. Tope (`ia_gasto`): si se llegó, NO llama, anota `tope` (o `sin_base` si la base no respondió) y
 *      responde IA_NO_DISPONIBLE.
 *   4. POST a OpenRouter con `model` = principal y `models` = escalera completa (respaldo).
 *      ASISTENTE con 2+ modelos (Eddy, 11 dic): primero el principal SOLO, con límite ESPERA_PRINCIPAL_MS a la respuesta
 *      completa. Si tarda más (se corta) o falla (error HTTP que no es de dinero, o conexión caída), se anota ese
 *      intento y se pide UNA vez al respaldo (`modelos.slice(1)`) sin ese límite (solo la señal de quien llama).
 *      Dinero: el intento cortado se anota con un ESTIMADO conservador (costoEstimadoCorte) para que cuente en el
 *      tope; el tope se revisa otra vez ANTES del respaldo sumando ese estimado. Si ya no alcanza, no se reintenta.
 *   5. Anota en la bitácora en segundo plano: modelos, tokens, `usage.cost`, latencia, resultado. Sin texto.
 *   402 / 403 "Key limit exceeded": anota `sin_saldo`/`tope`, no reintenta y apaga la IA de este puerto.
 *   Tiempo agotado o corte a medias: anota `tiempo`/`error` con costo NULL (desconocido: OpenRouter pudo
 *   cobrar) y NO se reintenta (`reintentableOpenRouter`), para no pagar dos veces.
 *   Candado contra doble cobro: si en ESTE puerto (una petición) un intento pudo haber cobrado (tiempo agotado,
 *   corte de red, 200 ilegible o contenido que no es JSON), el siguiente intento del mismo producto se rechaza
 *   sin llamar y se anota `sin_reintento`. Así, aunque quien llama use `llamarIA` con reintentos y sin
 *   predicado (como el Lector hoy), no se paga dos veces. El aviso de abort se marca en el momento del corte.
 *   Si la bitácora no se puede escribir, el gasto queda en el log estructurado (`ia_bitacora_falla`).
 *
 * Llaves: solo secretos del Worker (`wrangler secret put`) o `.dev.vars`; aquí llegan como parámetro.
 * TODAVÍA NO está conectado en `puertos.ts` (sigue `iaSinConectar`): falta que existan las llaves (tareas 1 y 12).
 */
import type { Context } from 'hono';
import { clienteSql, fuenteDe } from './db';
import { FalloApi } from './errores';
import { ESPERA_PRINCIPAL_MS, esperaPrincipalDe, leerEscalera, type PeldanoEscalera } from './ia-escalera';
import {
  clasificarFallo, costoEstimadoCorte, falloPorTope, FalloOpenRouter, registrarEjecucion, reintentableIA, resultadoDeTope, revisarTope,
  type Ejecucion, type FilaBitacora, type MotivoTope, type ProductoIA, type ResultadoIA,
} from './ia-gasto';
import { registrar, registrarEn } from './rastreo';
import { type IA, type PeticionExtraer, type PeticionRedactar, type SqlNeon } from './puertos';
import { enSegundoPlano } from './segundo-plano';
import type { Entorno } from './tipos';

export const URL_OPENROUTER = 'https://openrouter.ai/api/v1/chat/completions';
export const TAREA_LECTOR = 'lector_foto';
export const TAREA_ASISTENTE = 'asistente';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Programa una alarma y devuelve cómo cancelarla. En pruebas, un reloj falso. */
export type Programar = (fn: () => void, ms: number) => () => void;
export const programarConTimeout: Programar = (fn, ms) => {
  const t = setTimeout(fn, ms);
  return () => clearTimeout(t);
};

export interface LlavesOpenRouter {
  /** `deskathon-lector` (secreto OPENROUTER_LLAVE_LECTOR). */
  lector?: string;
  /** `deskathon-asistente` (secreto OPENROUTER_LLAVE_ASISTENTE). */
  asistente?: string;
}

export interface OpcionesOpenRouter {
  llaves: LlavesOpenRouter;
  sql: SqlNeon;
  /** Negocio al que se le cobra (tope diario y bitácora). null = sin negocio (solo tope del mes). */
  negocioId?: string | null;
  fetch?: Fetch;
  url?: string;
  /** Cómo mandar la bitácora a segundo plano (Worker: enSegundoPlano). Por defecto: promesa suelta con catch. */
  segundoPlano?: (nombre: string, tarea: () => Promise<void>) => void;
  /** Log estructurado (Worker: registrarEn, con el rastreo de la petición). */
  log?: (nivel: 'info' | 'aviso' | 'error', evento: string, datos: Record<string, unknown>) => void;
  /** Mide la latencia (ms). */
  cronometro?: () => number;
  /** Espera al principal del asistente antes de pasar al respaldo. Por defecto ESPERA_PRINCIPAL_MS (o IA_ESPERA_MS). */
  esperaPrincipalMs?: number;
  /** Alarmas (el límite del principal). Por defecto setTimeout. */
  programar?: Programar;
}

/** Cómo terminó un intento: respuesta, o "pasa al respaldo" con lo que pudo haber costado (ya anotado). */
type Intento =
  | { tipo: 'ok'; respuesta: RespuestaOpenRouter }
  | { tipo: 'caer'; motivo: 'lento' | 'error'; costoUsd: number };

/** Uso que devuelve OpenRouter (siempre viene; en streaming, en el último trozo). */
export interface UsoOpenRouter {
  tokensEntrada: number;
  tokensSalida: number;
  costoUsd: number;
}
export interface RespuestaOpenRouter {
  contenido: string;
  modelo: string | null;
  generacionId: string | null;
  uso: UsoOpenRouter;
}

/** Lee `usage` y el resto de la respuesta de chat/completions. Tolera lo que falte. */
export function leerRespuesta(j: unknown): RespuestaOpenRouter {
  const o = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
  const u = (o.usage && typeof o.usage === 'object' ? o.usage : {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  const choices = Array.isArray(o.choices) ? o.choices : [];
  const msg = (choices[0] as { message?: { content?: unknown } } | undefined)?.message;
  const contenido = typeof msg?.content === 'string' ? msg.content : '';
  return {
    contenido,
    modelo: typeof o.model === 'string' ? o.model : null,
    generacionId: typeof o.id === 'string' ? o.id : null,
    uso: { tokensEntrada: num(u.prompt_tokens), tokensSalida: num(u.completion_tokens), costoUsd: num(u.cost) },
  };
}

/** Tipo MIME de una imagen por sus primeros bytes en base64. */
function mimeImagen(b64: string): string {
  if (b64.startsWith('iVBOR')) return 'image/png';
  if (b64.startsWith('UklGR')) return 'image/webp';
  if (b64.startsWith('R0lG')) return 'image/gif';
  return 'image/jpeg';
}

export const INSTRUCCION_LECTOR = [
  'Lees la lista de precios, horarios o clientes de un negocio con citas (barbería, uñas, consultorio...).',
  'Responde SOLO un objeto JSON con esta forma (omite lo que no veas; no inventes):',
  '{"negocio":{"nombre","giro","confianza"},"personas":[{"nombre","confianza"}],',
  '"servicios":[{"nombre","precio_centavos","duracion_min","personas","confianza"}],',
  '"horarios":[{"persona","dias":[0-6, 0=domingo],"abre":"HH:MM","cierra":"HH:MM","confianza"}],',
  '"clientes":[{"nombre","telefono","email","confianza"}]}.',
  'Precios en centavos de peso (150 pesos = 15000). confianza entre 0 y 1.',
].join(' ');

/** Mensajes para leer una foto o PDF. */
export function mensajesLector(p: PeticionExtraer): unknown[] {
  const vocabulario = p.vocabulario ? ` Vocabulario del negocio: ${JSON.stringify(p.vocabulario)}.` : '';
  const archivo =
    p.tipo === 'pdf'
      ? { type: 'file', file: { filename: 'lista.pdf', file_data: `data:application/pdf;base64,${p.contenido}` } }
      : { type: 'image_url', image_url: { url: `data:${mimeImagen(p.contenido)};base64,${p.contenido}` } };
  return [
    { role: 'system', content: INSTRUCCION_LECTOR + vocabulario },
    { role: 'user', content: [{ type: 'text', text: 'Lee este archivo.' }, archivo] },
  ];
}

/** Saca el JSON de la respuesta (tolera ```json … ```). */
export function jsonDeTexto(texto: string): unknown {
  const t = texto.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  return JSON.parse(t);
}

/**
 * Qué reintentar al llamar este puerto con `llamarIA({ reintentable: reintentableOpenRouter })`: nada que pudo
 * haber cobrado (tiempo agotado, corte a medias, 200 ilegible) ni 402/403; sí 429 y 5xx.
 */
export const reintentableOpenRouter = reintentableIA;

const porDefectoSegundoPlano = (_n: string, tarea: () => Promise<void>) => {
  void tarea().catch(() => {});
};

export class IAOpenRouter implements IA {
  /** Filas anotadas por este puerto (ids para marcar `aceptado` después, R11). Sin texto. */
  readonly ejecuciones: FilaBitacora[] = [];
  private readonly apagada = new Map<ProductoIA, MotivoTope | 'tope' | 'sin_saldo'>();
  /** Productos con un intento que pudo cobrar en este puerto: no se vuelve a llamar. */
  private readonly pudoCobrar = new Set<ProductoIA>();
  private readonly log: NonNullable<OpcionesOpenRouter['log']>;
  private readonly fetch: Fetch;
  private readonly url: string;
  private readonly segundoPlano: (nombre: string, tarea: () => Promise<void>) => void;
  private readonly cronometro: () => number;
  private readonly negocioId: string | null;
  private readonly esperaPrincipalMs: number;
  private readonly programar: Programar;

  constructor(private readonly op: OpcionesOpenRouter) {
    this.esperaPrincipalMs = op.esperaPrincipalMs ?? ESPERA_PRINCIPAL_MS;
    this.programar = op.programar ?? programarConTimeout;
    this.fetch = op.fetch ?? ((u, i) => fetch(u, i));
    this.url = op.url ?? URL_OPENROUTER;
    this.segundoPlano = op.segundoPlano ?? porDefectoSegundoPlano;
    this.cronometro = op.cronometro ?? (() => Date.now());
    this.negocioId = op.negocioId ?? null;
    this.log = op.log ?? registrar;
  }

  async redactar(p: PeticionRedactar, senal: AbortSignal): Promise<string> {
    const r = await this.llamar('asistente', /^[a-z][a-z0-9_]{0,39}$/.test(p.tarea) ? p.tarea : TAREA_ASISTENTE,
      [{ role: 'user', content: p.prompt }], {}, senal);
    return r.contenido;
  }

  async extraer(p: PeticionExtraer, senal: AbortSignal): Promise<unknown> {
    const r = await this.llamar('lector', TAREA_LECTOR, mensajesLector(p), { response_format: { type: 'json_object' } }, senal);
    try {
      return jsonDeTexto(r.contenido);
    } catch {
      this.pudoCobrar.add('lector'); // ya se cobró y se anotó: otro intento volvería a cobrar
      throw new FalloOpenRouter('error', false); // el Lector sigue con preguntas
    }
  }

  /** Pedido crudo a OpenRouter con tope, escalera y bitácora. */
  async llamar(
    producto: ProductoIA, tarea: string, mensajes: unknown[], extra: Record<string, unknown>, senal: AbortSignal,
  ): Promise<RespuestaOpenRouter> {
    const llave = this.op.llaves[producto];
    if (!llave) throw new FalloApi('IA_NO_DISPONIBLE', { causa: 'IA sin conectar' });
    const apagada = this.apagada.get(producto);
    if (apagada) throw falloPorTope(apagada);

    const peldano = await leerEscalera(this.op.sql, tarea, { respaldo: producto === 'lector' ? TAREA_LECTOR : TAREA_ASISTENTE });
    if (this.pudoCobrar.has(producto)) {
      this.anotar(producto, peldano, { resultado: 'sin_reintento', costoUsd: 0 });
      throw new FalloOpenRouter('sin_reintento', false);
    }
    const tope = await revisarTope(this.op.sql, { producto, negocioId: this.negocioId });
    if (!tope.permitido) {
      this.apagada.set(producto, tope.motivo);
      this.anotar(producto, peldano, { resultado: resultadoDeTope(tope.motivo), costoUsd: 0 });
      throw falloPorTope(tope.motivo);
    }

    const modelos = peldano.modelos;
    if (producto !== 'asistente' || modelos.length < 2) return this.sinLimite(producto, peldano, modelos, mensajes, extra, senal);

    // Asistente: el principal solo y con límite; si tarda o falla, el respaldo una vez (revisando el tope antes).
    const r1 = await this.intento(producto, peldano, [modelos[0]!], mensajes, extra, senal, this.esperaPrincipalMs);
    if (r1.tipo === 'ok') return r1.respuesta;
    const respaldo = modelos.slice(1);
    const tope2 = await revisarTope(this.op.sql, { producto, negocioId: this.negocioId, pendienteUsd: r1.costoUsd });
    if (!tope2.permitido) {
      this.apagada.set(producto, tope2.motivo);
      this.anotar(producto, peldano, { resultado: resultadoDeTope(tope2.motivo), costoUsd: 0 }, respaldo[0]);
      this.log('aviso', 'ia_respaldo_sin_tope', { producto, tarea: peldano.tarea, motivo: tope2.motivo, negocio_id: this.negocioId });
      throw falloPorTope(tope2.motivo);
    }
    return this.sinLimite(producto, peldano, respaldo, mensajes, extra, senal);
  }

  /** Intento sin límite propio (lector, o el respaldo): si falla, lanza como siempre. */
  private async sinLimite(
    producto: ProductoIA, peldano: PeldanoEscalera, modelos: string[], mensajes: unknown[], extra: Record<string, unknown>,
    senal: AbortSignal,
  ): Promise<RespuestaOpenRouter> {
    const r = await this.intento(producto, peldano, modelos, mensajes, extra, senal, null);
    if (r.tipo !== 'ok') throw new FalloOpenRouter('error', false); // no pasa: sin límite nunca devuelve `caer`
    return r.respuesta;
  }

  /**
   * Un pedido a OpenRouter con `modelos` (el primero = `model`; si hay más, `models`). Anota su fila.
   * `limiteMs` = null: como siempre (lanza al fallar). Con `limiteMs`: es el principal con respaldo; si tarda más
   * o falla sin ser por dinero ni por la señal de fuera, devuelve `caer` (ya anotado) en vez de lanzar.
   */
  private async intento(
    producto: ProductoIA, peldano: PeldanoEscalera, modelos: string[], mensajes: unknown[], extra: Record<string, unknown>,
    senal: AbortSignal, limiteMs: number | null,
  ): Promise<Intento> {
    const llave = this.op.llaves[producto]!;
    const modeloPedido = modelos[0]!;
    const cuerpo = JSON.stringify({ ...extra, model: modeloPedido, ...(modelos.length > 1 ? { models: modelos } : {}), messages: mensajes });
    const t0 = this.cronometro();
    // Desde que sale el pedido hasta tener una respuesta clara, un corte puede haber cobrado.
    const marcar = () => this.pudoCobrar.add(producto);
    senal.addEventListener('abort', marcar);
    const soltar = () => senal.removeEventListener('abort', marcar);
    // Señal propia: se corta si se corta la de fuera o si el principal pasa su límite.
    const control = new AbortController();
    const cortarFuera = () => control.abort();
    if (senal.aborted) control.abort();
    else senal.addEventListener('abort', cortarFuera);
    let lento = false;
    const cancelarReloj = limiteMs !== null ? this.programar(() => { lento = true; control.abort(); }, limiteMs) : () => {};
    const limpiar = () => {
      cancelarReloj();
      senal.removeEventListener('abort', cortarFuera);
    };
    /** El principal no sirvió (y la señal de fuera sigue viva): se anota y se pasa al respaldo. */
    const caer = (motivo: 'lento' | 'error', resultado: ResultadoIA, costoUsd: number): Intento => {
      soltar();
      limpiar();
      const latenciaMs = this.cronometro() - t0;
      this.anotar(producto, peldano, { resultado, latenciaMs, costoUsd }, modeloPedido);
      this.log('aviso', 'ia_respaldo', {
        producto, tarea: peldano.tarea, motivo, modelo_principal: modeloPedido, espera_ms: latenciaMs,
        costo_usd: costoUsd, negocio_id: this.negocioId,
      });
      return { tipo: 'caer', motivo, costoUsd };
    };
    const conRespaldo = limiteMs !== null;
    const estimado = () => costoEstimadoCorte(cuerpo.length);

    let res: Response;
    try {
      res = await this.fetch(this.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${llave}`, 'content-type': 'application/json' },
        body: cuerpo,
        signal: control.signal,
      });
    } catch {
      // Lo cortamos por lento o se cayó la conexión: pudo cobrar → estimado conservador y al respaldo.
      if (conRespaldo && !senal.aborted) return caer(lento ? 'lento' : 'error', lento ? 'tiempo' : 'error', estimado());
      // Se cortó sin respuesta: el pedido pudo llegar y cobrarse. Costo desconocido (NULL) y sin reintento.
      const resultado: ResultadoIA = senal.aborted ? 'tiempo' : 'error';
      marcar();
      soltar();
      limpiar();
      this.anotar(producto, peldano, { resultado, latenciaMs: this.cronometro() - t0, costoUsd: null }, modeloPedido);
      throw new FalloOpenRouter(resultado, false);
    }

    if (!res.ok) {
      const cuerpoError = (await res.text().catch(() => '')).slice(0, 2_000);
      const c = clasificarFallo(res.status, cuerpoError);
      const dinero = c.resultado === 'tope' || c.resultado === 'sin_saldo';
      // Error claro de OpenRouter (no cobra). Si no es de dinero y hay respaldo, al respaldo con costo 0.
      if (conRespaldo && !dinero && !senal.aborted) return caer('error', c.resultado, 0);
      soltar();
      limpiar();
      this.anotar(producto, peldano, { resultado: c.resultado, latenciaMs: this.cronometro() - t0, costoUsd: 0 }, modeloPedido);
      if (dinero) this.apagada.set(producto, c.resultado as 'tope' | 'sin_saldo');
      throw new FalloOpenRouter(c.resultado, c.reintentable, res.status);
    }

    let r: RespuestaOpenRouter;
    try {
      r = leerRespuesta(await res.json());
    } catch {
      // Lo cortamos por lento mientras llegaba el cuerpo: estimado y al respaldo.
      if (conRespaldo && lento && !senal.aborted) return caer('lento', 'tiempo', estimado());
      // 200 que no se pudo leer (p. ej. se cortó el cuerpo): ya se cobró, costo desconocido, sin reintento.
      marcar();
      soltar();
      limpiar();
      this.anotar(producto, peldano, { resultado: 'error', latenciaMs: this.cronometro() - t0, costoUsd: null }, modeloPedido);
      throw new FalloOpenRouter('error', false, res.status);
    }
    soltar();
    limpiar();
    this.anotar(producto, peldano, {
      resultado: 'ok',
      latenciaMs: this.cronometro() - t0,
      modeloRespondio: r.modelo,
      generacionId: r.generacionId,
      tokensEntrada: r.uso.tokensEntrada,
      tokensSalida: r.uso.tokensSalida,
      costoUsd: r.uso.costoUsd,
    }, modeloPedido);
    return { tipo: 'ok', respuesta: r };
  }

  /**
   * Bitácora en segundo plano (R12). Nunca rompe la respuesta. Si no se puede escribir, el gasto no se pierde:
   * queda en el log estructurado con costo, generación, producto y negocio (nunca texto).
   */
  private anotar(
    producto: ProductoIA, peldano: PeldanoEscalera,
    datos: Partial<Omit<Ejecucion, 'producto' | 'tarea' | 'escalon' | 'modeloPedido' | 'negocioId'>> & { resultado: ResultadoIA },
    modeloPedido = peldano.modelos[0]!,
  ): void {
    const e: Ejecucion = {
      id: crypto.randomUUID(),
      negocioId: this.negocioId,
      producto,
      tarea: peldano.tarea,
      escalon: peldano.escalon,
      modeloPedido,
      ...datos,
    };
    this.segundoPlano('ia_bitacora', async () => {
      try {
        this.ejecuciones.push(await registrarEjecucion(this.op.sql, e));
      } catch (err) {
        this.log('error', 'ia_bitacora_falla', {
          ejecucion_id: e.id,
          producto: e.producto,
          negocio_id: e.negocioId,
          tarea: e.tarea,
          modelo_pedido: e.modeloPedido,
          resultado: e.resultado,
          costo_usd: typeof e.costoUsd === 'number' && Number.isFinite(e.costoUsd) ? e.costoUsd : e.costoUsd === null ? null : 0,
          generacion_id: typeof e.generacionId === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(e.generacionId) ? e.generacionId : null,
          tokens_entrada: e.tokensEntrada ?? 0,
          tokens_salida: e.tokensSalida ?? 0,
          causa: err instanceof Error ? err.name : 'desconocida',
        });
      }
    });
  }
}

/**
 * El puerto para una petición del Worker (base de la petición, negocio de la sesión, bitácora con waitUntil).
 * Para conectarlo: en `puertosDe`, `ia: c.get('ia') ?? iaOpenRouterDe(c, { lector: c.env.OPENROUTER_LLAVE_LECTOR, … })`.
 */
export function iaOpenRouterDe(c: Context<Entorno>, llaves: LlavesOpenRouter, negocioId?: string | null): IAOpenRouter {
  return new IAOpenRouter({
    esperaPrincipalMs: esperaPrincipalDe((c.env as Partial<Env> | undefined)?.IA_ESPERA_MS),
    llaves,
    sql: clienteSql(fuenteDe(c)),
    negocioId: negocioId ?? c.get('negocioId') ?? null,
    log: (nivel, evento, datos) => registrarEn(c, nivel, evento, datos),
    segundoPlano: (nombre, tarea) => enSegundoPlano(c, nombre, tarea),
  });
}
