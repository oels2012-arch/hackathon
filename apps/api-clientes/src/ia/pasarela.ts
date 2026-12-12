/**
 * Pasarela de voz ElevenLabs → OpenRouter (T-012, R17–R21). ElevenLabs la usa como "Custom LLM".
 *
 *   POST /ia/v1/chat/completions  (alias POST /ia/v1, porque no está claro si ElevenLabs agrega el sufijo)
 *     1. `Authorization: Bearer` = PASARELA_IA_SECRETO, comparado en tiempo constante. Si no: 401 sin llamar (R19).
 *     2. Pase del negocio en `elevenlabs_extra_body.pase` (R21): válido → ese negocio y su tope del día;
 *        si no → negocio vacío y solo tope del mes.
 *     3. Escalera de la tarea `asistente` (ia_escalera, caché 60 s). Con 2+ modelos (Eddy, 11 dic): primero el
 *        principal SOLO (`model`, sin `models`) con ESPERA_PRINCIPAL_MS (2.5 s, o IA_ESPERA_MS) hasta su PRIMER trozo de
 *        datos. Si tarda más, se corta; si falla (HTTP que no es de dinero, conexión caída, stream que muere o trae
 *        error antes del primer trozo), también. Entonces, UNA vez, el respaldo (`modelos.slice(1)`) con los
 *        tiempos normales. El intento cortado se anota con un costo ESTIMADO conservador (costoEstimadoCorte) para
 *        que cuente en el tope, y el tope se revisa OTRA VEZ antes del respaldo sumando ese estimado: si ya no
 *        alcanza, no se pide y va la frase fija. Error HTTP claro = OpenRouter no cobra = costo 0.
 *        El log `ia_pasarela` dice `primer_trozo_ms` (desde que llegó la petición), `modelo` que contestó,
 *        `respaldo` (true/false) y, si hubo, `motivo_respaldo` y `espera_principal_ms`. Sin datos personales.
 *     4. Tope ANTES de llamar (R13–R14). Si topa, no hay saldo, no hay base o no hay llave: NO llama y contesta
 *        un stream normal con la frase fija (R17), que ElevenLabs dice en voz y la llamada sigue.
 *     5. Reenvía a OpenRouter en streaming sin tocar `messages` ni `tools` (R18). Solo pasan los campos de la
 *        lista blanca (CAMPOS_REENVIADOS); se tira todo lo demás (plugins, provider, reasoning, extra_body…).
 *        Pone `model`/`models` del intento, `stream: true` y `max_tokens` ≤ 1024. Stream de más de 60 s: se corta.
 *     6. Devuelve los trozos SSE tal cual, byte por byte, mientras lee por un lado `usage` del último trozo (R20).
 *     7. Al terminar anota UNA fila en la bitácora en segundo plano (waitUntil, R12). Sin texto (R10).
 *        Stream cortado (por OpenRouter o porque ElevenLabs colgó) o sin `usage` → costo NULL (desconocido,
 *        nunca 0). Una vez que empezó a hablar, nunca se reintenta: un segundo intento podría cobrar dos veces.
 *
 *   POST /ia/pase  (con sesión del panel) → { pase, vence } para mandar en `extra_body` (R21, ver pase.ts).
 *
 * OJO al montar: el candado CSRF global de src/index.ts rechaza un POST sin `Origin` de nuestras pantallas, y
 * ElevenLabs llama servidor a servidor (sin Origin). `/ia/v1/*` debe quedar exento de CSRF en base/ (se protege
 * con el Bearer); `/ia/pase` sí debe pasar por CSRF (lo llama el panel con su cookie).
 *
 * Un puerto por petición (`PuertoVoz`): guarda el candado contra doble cobro de esa petición; nada se comparte.
 * Secretos (OPENROUTER_LLAVE_ASISTENTE, PASARELA_IA_SECRETO, PASE_IA_SECRETO): nunca al cliente ni al log.
 *
 * Formatos (consultados el 11 dic 2026):
 *   - ElevenLabs Custom LLM: request estilo OpenAI con `stream: true`, `tools` y `elevenlabs_extra_body`;
 *     respuesta `text/event-stream`, trozos `data: {json}\n\n` y cierre `data: [DONE]\n\n`.
 *     https://elevenlabs.io/docs/eleven-agents/customization/llm/custom-llm
 *   - OpenRouter streaming: comentarios `: OPENROUTER PROCESSING` (se ignoran), `usage` en el último trozo antes de
 *     `[DONE]`, y error a media respuesta como trozo con `error` y `finish_reason: "error"` (HTTP sigue en 200).
 *     https://openrouter.ai/docs/api_reference/streaming
 *     https://openrouter.ai/docs/api_reference/errors-and-debugging
 *     https://openrouter.ai/docs/guides/features/compatibility
 */
import { Hono, type Context } from 'hono';
import { FalloApi, registrarEn, requiereSesion, type Entorno } from '../base';
import { clienteSql, fuenteDe } from '../base/db';
import { esperaPrincipalDe, leerEscalera, type PeldanoEscalera } from '../base/ia-escalera';
import {
  clasificarFallo, costoEstimadoCorte, FRASES_SIN_IA, registrarEjecucion, resultadoDeTope, revisarTope,
  type Ejecucion, type ResultadoIA,
} from '../base/ia-gasto';
import { programarConTimeout, TAREA_ASISTENTE, URL_OPENROUTER, type Programar } from '../base/openrouter';
import type { SqlNeon } from '../base/puertos';
import { enSegundoPlano } from '../base/segundo-plano';
import { firmarPase, verificarPase } from './pase';
import type { EnvPasarela } from './tipos';

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

export interface OpcionesPasarela {
  /** fetch hacia OpenRouter (pruebas: simulado). */
  fetch?: Fetch;
  url?: string;
  /** Reloj en ms para latencias. */
  cronometro?: () => number;
  /** Tiempo máximo hasta recibir los encabezados de OpenRouter. */
  esperaMaxMs?: number;
  /** Tiempo máximo del stream completo (desde que sale el pedido). Al pasarse: corta, `tiempo`, costo NULL. */
  tiempoMaxStreamMs?: number;
  /** Espera al PRIMER trozo del principal antes de pasar al respaldo. Por defecto IA_ESPERA_MS o ESPERA_PRINCIPAL_MS. */
  esperaPrincipalMs?: number;
  /** Alarmas de los límites de tiempo (pruebas: reloj falso). Por defecto setTimeout. */
  programar?: Programar;
}

/** Ruta que ElevenLabs llama servidor a servidor (sin Origin). Se protege con Bearer, no con CSRF. */
export const RUTA_PASARELA = '/ia/v1';

/**
 * Regla EXACTA de excepción CSRF para el orquestador (base/csrf.ts): solo `/ia/v1` y lo que cuelga de `/ia/v1/`.
 * NO cubre `/ia/pase` (lo pide el panel con cookie: debe seguir con CSRF) ni rutas parecidas (`/ia/v10`, `/ia/v1x`).
 * @example if (exentoDeCsrf(c.req.path)) return next();
 */
export function exentoDeCsrf(ruta: string): boolean {
  return ruta === RUTA_PASARELA || ruta.startsWith(`${RUTA_PASARELA}/`);
}

/** Tope de tokens de salida por turno (dinero): aunque ElevenLabs pida más, no pasa de aquí. */
export const MAX_TOKENS_TURNO = 1024;
export const TIEMPO_MAX_STREAM_MS = 60_000;
/** Largo mínimo de PASARELA_IA_SECRETO (mismo criterio que el pase y SESSION_SECRET). */
export const LARGO_MINIMO_SECRETO_PASARELA = 32;

/** Lo único que se reenvía de lo que manda ElevenLabs. Todo lo demás (plugins, provider, reasoning…) se tira. */
export const CAMPOS_REENVIADOS = ['messages', 'tools', 'tool_choice', 'temperature', 'max_tokens'] as const;

/** Cuerpo para OpenRouter: lista blanca + modelos del intento + stream + tope de max_tokens. Un solo modelo: sin `models`. */
export function cuerpoParaOpenRouter(pedido: Record<string, unknown>, modelos: string[]): Record<string, unknown> {
  const cuerpo: Record<string, unknown> = {};
  for (const k of CAMPOS_REENVIADOS) if (pedido[k] !== undefined) cuerpo[k] = pedido[k];
  const pedidos = pedido.max_tokens;
  cuerpo.max_tokens = typeof pedidos === 'number' && Number.isInteger(pedidos) && pedidos > 0 ? Math.min(pedidos, MAX_TOKENS_TURNO) : MAX_TOKENS_TURNO;
  return { ...cuerpo, model: modelos[0], ...(modelos.length > 1 ? { models: modelos } : {}), stream: true };
}

const cod = new TextEncoder();

// ── Llave de ElevenLabs (R19) ──────────────────────────────────────────────────────────────────────

async function huella(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', cod.encode(s)));
}

/** ¿El header trae exactamente `Bearer <secreto>`? Tiempo constante (se comparan huellas del mismo largo). */
export async function bearerValido(header: string | undefined, secreto: string | undefined): Promise<boolean> {
  if (!secreto || secreto.length < LARGO_MINIMO_SECRETO_PASARELA || !header) return false;
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header);
  if (!m) return false;
  const [a, b] = await Promise.all([huella(m[1]!), huella(secreto)]);
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a[i]! ^ b[i]!;
  return dif === 0;
}

// ── Lectura del SSE (sin guardar texto) ─────────────────────────────────────────────────────────────

export interface UsoStream {
  tokensEntrada: number;
  tokensSalida: number;
  /** null si el trozo de `usage` no traía `cost`. */
  costoUsd: number | null;
}

/**
 * Lee los trozos SSE de OpenRouter para sacar SOLO metadatos: `usage`, modelo que respondió, id de generación,
 * si llegó `[DONE]` y si vino un trozo de error. El texto de la respuesta se descarta en cuanto se lee la línea.
 */
export class LectorSse {
  private resto = '';
  uso: UsoStream | null = null;
  modelo: string | null = null;
  generacionId: string | null = null;
  terminado = false;
  conError = false;
  /** Cuántas líneas `data:` llegaron (la primera = el primer token, para el límite del principal). */
  datos = 0;

  procesar(texto: string): void {
    const lineas = (this.resto + texto).split('\n');
    this.resto = lineas.pop() ?? '';
    if (this.resto.length > 1_000_000) this.resto = ''; // una línea absurda no llena la memoria
    for (const l of lineas) this.linea(l);
  }

  /** Lo que quedó sin salto de línea al final. */
  cerrar(): void {
    if (this.resto) this.linea(this.resto);
    this.resto = '';
  }

  private linea(cruda: string): void {
    const l = cruda.replace(/\r$/, '');
    if (!l.startsWith('data:')) return; // comentarios (`: OPENROUTER PROCESSING`), event:, id:, vacías
    this.datos++;
    const dato = l.slice(5).trim();
    if (dato === '[DONE]') {
      this.terminado = true;
      return;
    }
    let o: Record<string, unknown>;
    try {
      const j: unknown = JSON.parse(dato);
      if (!j || typeof j !== 'object') return;
      o = j as Record<string, unknown>;
    } catch {
      return;
    }
    if (typeof o.model === 'string') this.modelo = o.model;
    if (typeof o.id === 'string') this.generacionId = o.id;
    if (o.error) this.conError = true;
    const u = o.usage;
    if (u && typeof u === 'object') {
      const x = u as Record<string, unknown>;
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
      this.uso = {
        tokensEntrada: num(x.prompt_tokens),
        tokensSalida: num(x.completion_tokens),
        costoUsd: typeof x.cost === 'number' && Number.isFinite(x.cost) && x.cost >= 0 ? x.cost : null,
      };
    }
  }
}

// ── Respuestas sin llamar ───────────────────────────────────────────────────────────────────────────

const ENCABEZADOS_SSE = { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache, no-store' };

/** Stream normal (formato OpenAI) que solo dice la frase fija del asistente sin IA (R17). */
export function streamFraseSinIA(rastreo: string): Response {
  const base = { id: `sin-ia-${rastreo}`, object: 'chat.completion.chunk', created: Math.floor(Date.now() / 1000), model: TAREA_ASISTENTE };
  const trozos = [
    { ...base, choices: [{ index: 0, delta: { role: 'assistant', content: FRASES_SIN_IA.asistente }, finish_reason: null }] },
    { ...base, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] },
  ];
  const cuerpo = trozos.map((t) => `data: ${JSON.stringify(t)}\n\n`).join('') + 'data: [DONE]\n\n';
  return new Response(cuerpo, { status: 200, headers: ENCABEZADOS_SSE });
}

// ── El puerto: uno por petición ─────────────────────────────────────────────────────────────────────

type Motivo = 'fin' | 'corte_origen' | 'corte_cliente' | 'tiempo';

/** El principal no sirvió y se pasa al respaldo: por qué, lo que pudo costar (ya anotado) y cuánto se le esperó. */
interface Caida {
  motivo: 'lento' | 'error';
  costoUsd: number;
  esperaMs: number;
}

/** Lo que el stream necesita para anotar y medir. */
interface Turno {
  peldano: PeldanoEscalera;
  modeloPedido: string;
  /** Cuando salió el pedido de ESTE intento. */
  t0: number;
  /** Cuando llegó la petición de ElevenLabs (para el primer trozo "real"). */
  tPeticion: number;
  /** Cuando llegó el primer trozo, si ya llegó. */
  tPrimer: number | null;
  /** Si este es el respaldo: por qué cayó el principal. */
  caida: Caida | null;
}

export class PuertoVoz {
  /** Candado contra doble cobro: este puerto atiende UN turno (principal y, si hace falta, un respaldo). */
  private usado = false;
  private readonly fetch: Fetch;
  private readonly url: string;
  private readonly cronometro: () => number;
  private readonly esperaMaxMs: number;
  private readonly tiempoMaxStreamMs: number;
  private readonly esperaPrincipalMs: number;
  private readonly programar: Programar;

  constructor(
    private readonly c: Context<Entorno>,
    private readonly llave: string,
    private readonly sql: SqlNeon,
    private readonly negocioId: string | null,
    op: OpcionesPasarela = {},
  ) {
    this.fetch = op.fetch ?? ((u, i) => fetch(u, i));
    this.url = op.url ?? URL_OPENROUTER;
    this.cronometro = op.cronometro ?? (() => Date.now());
    this.esperaMaxMs = op.esperaMaxMs ?? 20_000;
    this.tiempoMaxStreamMs = op.tiempoMaxStreamMs ?? TIEMPO_MAX_STREAM_MS;
    this.esperaPrincipalMs = op.esperaPrincipalMs ?? esperaPrincipalDe(envDe(c).IA_ESPERA_MS);
    this.programar = op.programar ?? programarConTimeout;
  }

  /** Reenvía el pedido de ElevenLabs. Devuelve el stream de OpenRouter, la frase fija o lanza FalloApi. */
  async responder(pedido: Record<string, unknown>): Promise<Response> {
    const peldano = await leerEscalera(this.sql, TAREA_ASISTENTE);
    if (this.usado) {
      this.anotar(peldano, { resultado: 'sin_reintento', costoUsd: 0 });
      throw new FalloApi('IA_NO_DISPONIBLE', { causa: 'sin_reintento' });
    }
    this.usado = true;

    const tope = await revisarTope(this.sql, { producto: 'asistente', negocioId: this.negocioId });
    if (!tope.permitido) {
      this.anotar(peldano, { resultado: resultadoDeTope(tope.motivo), costoUsd: 0 });
      this.log('aviso', 'ia_pasarela_sin_ia', { motivo: tope.motivo });
      return streamFraseSinIA(this.c.get('rastreo'));
    }

    const tPeticion = this.cronometro();
    const modelos = peldano.modelos;
    if (modelos.length < 2) return (await this.intento(pedido, peldano, modelos, tPeticion, null, null)) as Response;

    // Principal solo, con límite al primer trozo. Si tarda o falla: tope otra vez (con lo que pudo costar) y respaldo.
    const r1 = await this.intento(pedido, peldano, [modelos[0]!], tPeticion, this.esperaPrincipalMs, null);
    if (r1 instanceof Response) return r1;
    const respaldo = modelos.slice(1);
    const tope2 = await revisarTope(this.sql, { producto: 'asistente', negocioId: this.negocioId, pendienteUsd: r1.costoUsd });
    if (!tope2.permitido) {
      this.anotar(peldano, { resultado: resultadoDeTope(tope2.motivo), costoUsd: 0 }, respaldo[0]);
      this.log('aviso', 'ia_pasarela_sin_ia', { motivo: tope2.motivo, respaldo: true, motivo_respaldo: r1.motivo });
      return streamFraseSinIA(this.c.get('rastreo'));
    }
    return (await this.intento(pedido, peldano, respaldo, tPeticion, null, r1)) as Response;
  }

  /**
   * Un pedido a OpenRouter. `limiteMs` = null: como siempre (encabezados en esperaMaxMs; si falla, 503 o frase fija).
   * Con `limiteMs` (el principal): si no llega el primer trozo de datos a tiempo o falla antes, lo corta, anota y
   * devuelve `Caida` para que se pida al respaldo.
   */
  private async intento(
    pedido: Record<string, unknown>, peldano: PeldanoEscalera, modelos: string[], tPeticion: number,
    limiteMs: number | null, caida: Caida | null,
  ): Promise<Response | Caida> {
    const conRespaldo = limiteMs !== null;
    const modeloPedido = modelos[0]!;
    // Igual que lo manda ElevenLabs (messages, tools, temperature, max_tokens…); solo cambia lo nuestro.
    const cuerpo = cuerpoParaOpenRouter(pedido, modelos);
    const texto = JSON.stringify(cuerpo);
    const estimado = () => costoEstimadoCorte(texto.length, cuerpo.max_tokens);

    const t0 = this.cronometro();
    const control = new AbortController();
    let lento = false;
    let avisarLento = () => {};
    const alarma = new Promise<'lento'>((ok) => {
      avisarLento = () => ok('lento');
    });
    const cancelarReloj = this.programar(() => {
      lento = conRespaldo;
      control.abort();
      avisarLento();
    }, limiteMs ?? this.esperaMaxMs);

    /** El principal no sirvió: se anota (sin texto) y se pasa al respaldo. */
    const caer = (motivo: Caida['motivo'], resultado: ResultadoIA, costoUsd: number, sse?: LectorSse): Caida => {
      cancelarReloj();
      const esperaMs = this.cronometro() - t0;
      this.anotar(peldano, {
        resultado, latenciaMs: esperaMs, costoUsd,
        modeloRespondio: sse?.modelo ?? null, generacionId: sse?.generacionId ?? null,
        tokensEntrada: sse?.uso?.tokensEntrada ?? 0, tokensSalida: sse?.uso?.tokensSalida ?? 0,
      }, modeloPedido);
      this.log('aviso', 'ia_pasarela_respaldo', {
        motivo, modelo_principal: modeloPedido, espera_ms: esperaMs, costo_usd: costoUsd, negocio_id: this.negocioId,
      });
      return { motivo, costoUsd, esperaMs };
    };

    let res: Response;
    try {
      res = await this.fetch(this.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${this.llave}`, 'content-type': 'application/json', accept: 'text/event-stream' },
        body: texto,
        signal: control.signal,
      });
    } catch {
      // Lo cortamos por lento o se cayó la conexión: pudo cobrar → estimado conservador y al respaldo.
      if (conRespaldo) return lento ? caer('lento', 'tiempo', estimado()) : caer('error', 'error', estimado());
      cancelarReloj();
      // Sin respuesta: el pedido pudo llegar y cobrarse. Costo desconocido (NULL) y sin reintento.
      const resultado: ResultadoIA = control.signal.aborted ? 'tiempo' : 'error';
      this.anotar(peldano, { resultado, latenciaMs: this.cronometro() - t0, costoUsd: null }, modeloPedido);
      throw new FalloApi('IA_NO_DISPONIBLE', { causa: `openrouter:${resultado}` });
    }
    if (!conRespaldo) cancelarReloj(); // sin límite propio, el reloj solo cuidaba los encabezados

    if (!res.ok) {
      // Error claro de OpenRouter: no cobra. 402/403 de límite = dinero → frase fija (R15, R17), sin respaldo
      // (la llave es la misma). Cualquier otro error del principal → respaldo con costo 0.
      const textoError = (await res.text().catch(() => '')).slice(0, 2_000);
      const f = clasificarFallo(res.status, textoError);
      const dinero = f.resultado === 'tope' || f.resultado === 'sin_saldo';
      if (conRespaldo && !dinero) return caer('error', f.resultado, 0);
      cancelarReloj();
      this.anotar(peldano, { resultado: f.resultado, latenciaMs: this.cronometro() - t0, costoUsd: 0 }, modeloPedido);
      if (dinero) {
        this.log('aviso', 'ia_pasarela_sin_ia', { motivo: f.resultado, estado: res.status });
        return streamFraseSinIA(this.c.get('rastreo'));
      }
      throw new FalloApi('IA_NO_DISPONIBLE', { causa: `openrouter:${res.status}` });
    }

    const turno: Turno = { peldano, modeloPedido, t0, tPeticion, tPrimer: null, caida };
    const sse = new LectorSse();
    const dec = new TextDecoder();
    if (!res.body) {
      if (conRespaldo) return caer('error', 'error', estimado());
      return this.respuesta(null, sse, dec, [], turno);
    }
    const lector = res.body.getReader();
    const previos: Uint8Array[] = [];
    if (conRespaldo) {
      // Esperar el primer trozo de datos dentro del límite (los comentarios `: OPENROUTER PROCESSING` no cuentan).
      while (sse.datos === 0) {
        const r = await Promise.race([lector.read(), alarma]).catch(() => 'roto' as const);
        if (lento || r === 'lento') {
          void lector.cancel('lento').catch(() => {});
          return caer('lento', 'tiempo', estimado(), sse);
        }
        if (r === 'roto' || r.done) return caer('error', 'error', estimado(), sse); // murió antes de hablar
        previos.push(r.value);
        sse.procesar(dec.decode(r.value, { stream: true }));
      }
      cancelarReloj();
      if (sse.conError) {
        // Error de OpenRouter antes de la primera palabra: todavía se puede pasar al respaldo.
        void lector.cancel('error').catch(() => {});
        return caer('error', 'error', sse.uso?.costoUsd ?? estimado(), sse);
      }
      turno.tPrimer = this.cronometro();
    }
    return this.respuesta(lector, sse, dec, previos, turno);
  }

  private respuesta(
    lector: ReadableStreamDefaultReader<Uint8Array> | null, sse: LectorSse, dec: TextDecoder, previos: Uint8Array[], turno: Turno,
  ): Response {
    return new Response(this.reenviar(lector, sse, dec, previos, turno), { status: 200, headers: ENCABEZADOS_SSE });
  }

  /** Pasa los bytes tal cual (primero los que ya se leyeron) y, al final (o al corte), anota una sola fila. */
  private reenviar(
    lector: ReadableStreamDefaultReader<Uint8Array> | null, sse: LectorSse, dec: TextDecoder, previos: Uint8Array[], turno: Turno,
  ): ReadableStream<Uint8Array> {
    const { peldano, modeloPedido, t0, tPeticion, caida } = turno;
    let anotado = false;
    const cerrar = (motivo: Motivo) => {
      if (anotado) return;
      anotado = true;
      sse.procesar(dec.decode());
      sse.cerrar();
      const completo = motivo === 'fin' && sse.terminado && !sse.conError;
      // Sin `usage` o cortado → costo desconocido (NULL), nunca 0.
      const costoUsd = sse.uso?.costoUsd ?? null;
      const latenciaMs = this.cronometro() - t0;
      this.anotar(peldano, {
        resultado: completo ? 'ok' : motivo === 'tiempo' ? 'tiempo' : 'error',
        latenciaMs,
        modeloRespondio: sse.modelo,
        generacionId: sse.generacionId,
        tokensEntrada: sse.uso?.tokensEntrada ?? 0,
        tokensSalida: sse.uso?.tokensSalida ?? 0,
        costoUsd,
      }, modeloPedido);
      this.log(completo ? 'info' : 'aviso', 'ia_pasarela', {
        motivo, completo, latencia_ms: latenciaMs,
        // Desde que llegó la petición de ElevenLabs hasta el primer trozo (incluye la espera al principal si cayó).
        primer_trozo_ms: turno.tPrimer === null ? null : turno.tPrimer - tPeticion,
        modelo_pedido: modeloPedido, modelo: sse.modelo, respaldo: caida !== null,
        ...(caida ? { motivo_respaldo: caida.motivo, espera_principal_ms: caida.esperaMs } : {}),
        con_uso: sse.uso !== null, costo_usd: costoUsd, negocio_id: this.negocioId,
      });
    };

    if (!lector) {
      cerrar('corte_origen');
      return new ReadableStream({ start: (ctrl) => ctrl.close() });
    }
    let cancelarLimite: () => void = () => {};
    return new ReadableStream<Uint8Array>({
      start: (ctrl) => {
        // Límite total del stream: corta a OpenRouter y a ElevenLabs; costo desconocido (NULL).
        cancelarLimite = this.programar(() => {
          cerrar('tiempo');
          void lector.cancel('tiempo').catch(() => {});
          try {
            ctrl.error(new Error('pasarela: tiempo máximo del stream'));
          } catch {
            /* ya cerrado */
          }
        }, this.tiempoMaxStreamMs);
      },
      pull: async (ctrl) => {
        if (anotado) return; // ya se cortó por tiempo
        const ya = previos.shift();
        if (ya) {
          ctrl.enqueue(ya); // lo que se leyó mientras se esperaba el primer trozo del principal
          return;
        }
        let r: ReadableStreamReadResult<Uint8Array>;
        try {
          r = await lector.read();
        } catch (e) {
          cancelarLimite();
          if (anotado) return;
          cerrar('corte_origen');
          ctrl.error(e);
          return;
        }
        if (r.done) {
          cancelarLimite();
          if (anotado) return;
          cerrar('fin');
          ctrl.close();
          return;
        }
        if (anotado) return; // se cortó por tiempo mientras esperaba
        if (turno.tPrimer === null) turno.tPrimer = this.cronometro();
        sse.procesar(dec.decode(r.value, { stream: true }));
        ctrl.enqueue(r.value);
      },
      cancel: async (razon) => {
        cancelarLimite();
        // ElevenLabs colgó o interrumpió (el usuario habló encima): OpenRouter pudo cobrar lo generado.
        cerrar('corte_cliente');
        await lector.cancel(razon).catch(() => {});
      },
    });
  }

  /** Bitácora en segundo plano (R12). Si no se puede escribir, el gasto queda en el log (nunca texto). */
  private anotar(
    peldano: PeldanoEscalera,
    datos: Partial<Omit<Ejecucion, 'producto' | 'tarea' | 'escalon' | 'modeloPedido' | 'negocioId'>> & { resultado: ResultadoIA },
    modeloPedido = peldano.modelos[0]!,
  ): void {
    const e: Ejecucion = {
      id: crypto.randomUUID(),
      negocioId: this.negocioId,
      producto: 'asistente',
      tarea: peldano.tarea,
      escalon: peldano.escalon,
      modeloPedido,
      ...datos,
    };
    enSegundoPlano(this.c, 'ia_bitacora', async () => {
      try {
        await registrarEjecucion(this.sql, e);
      } catch (err) {
        this.log('error', 'ia_bitacora_falla', {
          ejecucion_id: e.id, producto: e.producto, negocio_id: e.negocioId, tarea: e.tarea, modelo_pedido: e.modeloPedido,
          resultado: e.resultado, costo_usd: e.costoUsd ?? null, tokens_entrada: e.tokensEntrada ?? 0,
          tokens_salida: e.tokensSalida ?? 0, causa: err instanceof Error ? err.name : 'desconocida',
        });
      }
    });
  }

  private log(nivel: 'info' | 'aviso' | 'error', evento: string, datos: Record<string, unknown>): void {
    registrarEn(this.c, nivel, evento, datos);
  }
}

// ── Router ──────────────────────────────────────────────────────────────────────────────────────────

const envDe = (c: Context<Entorno>) => (c.env ?? {}) as Partial<EnvPasarela>;

/** Router de la pasarela. `crearPasarela({ fetch })` en pruebas; `pasarela` en el Worker. */
export function crearPasarela(op: OpcionesPasarela = {}): Hono<Entorno> {
  const r = new Hono<Entorno>();

  const completar = async (c: Context<Entorno>) => {
    const env = envDe(c);
    if (!(await bearerValido(c.req.header('authorization'), env.PASARELA_IA_SECRETO))) {
      if (!env.PASARELA_IA_SECRETO) registrarEn(c, 'aviso', 'ia_pasarela_sin_secreto', {});
      throw new FalloApi('NO_AUTORIZADO');
    }

    let pedido: unknown;
    try {
      pedido = await c.req.json();
    } catch {
      throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'El cuerpo de la petición no es JSON válido.' });
    }
    if (!pedido || typeof pedido !== 'object' || Array.isArray(pedido) || !Array.isArray((pedido as { messages?: unknown }).messages)) {
      throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'Falta `messages`.' });
    }
    const p = pedido as Record<string, unknown>;

    const extra = p.elevenlabs_extra_body;
    const pase = extra && typeof extra === 'object' ? (extra as Record<string, unknown>).pase : undefined;
    const negocioId = await verificarPase(pase, env.PASE_IA_SECRETO);

    const llave = env.OPENROUTER_LLAVE_ASISTENTE;
    let sql: SqlNeon;
    try {
      if (!llave) throw new Error('sin llave');
      sql = clienteSql(fuenteDe(c));
    } catch {
      registrarEn(c, 'aviso', 'ia_pasarela_sin_ia', { motivo: llave ? 'sin_base' : 'sin_llave' });
      return streamFraseSinIA(c.get('rastreo'));
    }
    return new PuertoVoz(c, llave, sql, negocioId, op).responder(p);
  };

  r.post('/ia/v1/chat/completions', completar);
  r.post('/ia/v1', completar);

  r.post('/ia/pase', requiereSesion, async (c) => {
    const secreto = envDe(c).PASE_IA_SECRETO;
    if (!secreto) throw new FalloApi('IA_NO_DISPONIBLE', { causa: 'falta PASE_IA_SECRETO' });
    const pase = await firmarPase(c.get('negocioId'), secreto);
    c.header('cache-control', 'no-store');
    return c.json(pase);
  });

  return r;
}

export const pasarela = crearPasarela();
