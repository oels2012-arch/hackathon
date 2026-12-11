// T-060 · Emisor de avisos hacia el equipo interno (R3, R4). Implementa el puerto AvisoInterno:
// arma el aviso con el contrato compartido, lo firma (HMAC) y lo manda por un transporte.
// Nunca lanza ni espera a interna dentro de reservar/cancelar (el cajón lo invoca con waitUntil).
// Sin transporte configurado (modo local sin interna) no hace nada y no falla.
// No importa nada de api-interna: solo conoce el contrato y la firma de @deskathon/shared.
import { AvisoEvento, CABECERA_EVENTO, CABECERA_FIRMA, CABECERA_MARCA, firmar } from '@deskathon/shared';

// Puerto que el emisor implementa. Vive aquí hasta que la base de api-clientes defina el suyo (mismas formas).
export interface Reloj {
  ahora(): Date;
}
export interface EventoInterno {
  tipo: 'negocio_nuevo' | 'cita_creada' | 'cita_cancelada' | (string & {});
  negocio_id: string;
  datos: Record<string, unknown>;
}
export interface AvisoInterno {
  avisar(e: EventoInterno): Promise<void>;
}

export interface PeticionAviso {
  cuerpo: string;
  cabeceras: Record<string, string>;
}
/** Cómo llega el aviso: `fetch` firmado hacia INTERNA_URL/avisos en la nube; `app.request` en local. Devuelve el estado HTTP. */
export type Transporte = (p: PeticionAviso) => Promise<{ status: number }>;

/** Transporte para `fetch` (Workers): POST a `${urlInterna}/avisos`. */
export function transporteFetch(urlInterna: string, fetchFn: typeof fetch = fetch): Transporte {
  return async (p) => {
    const r = await fetchFn(`${urlInterna.replace(/\/+$/, '')}/avisos`, { method: 'POST', headers: p.cabeceras, body: p.cuerpo });
    return { status: r.status };
  };
}
/** Transporte local: cualquier cosa con `request(ruta, init)` (una app Hono), sin red. */
export function transporteLocal(app: { request(ruta: string, init: RequestInit): Response | Promise<Response> }, rastreo?: string): Transporte {
  return async (p) => {
    const r = await app.request('/avisos', { method: 'POST', headers: { ...p.cabeceras, ...(rastreo ? { 'x-rastreo': rastreo } : {}) }, body: p.cuerpo });
    return { status: r.status };
  };
}

/** Cola de avisos pendientes. Solo guarda el aviso (nunca datos de interno). La versión de producción vive en la base de clientes. */
export interface ColaAvisos {
  guardar(p: { evento_id: string; cuerpo: string }): Promise<void>;
  pendientes(): Promise<{ evento_id: string; cuerpo: string }[]>;
  quitar(eventoId: string): Promise<void>;
}
export class ColaAvisosEnMemoria implements ColaAvisos {
  private readonly mapa = new Map<string, string>();
  async guardar(p: { evento_id: string; cuerpo: string }) { this.mapa.set(p.evento_id, p.cuerpo); }
  async pendientes() { return [...this.mapa].map(([evento_id, cuerpo]) => ({ evento_id, cuerpo })); }
  async quitar(eventoId: string) { this.mapa.delete(eventoId); }
}

export interface OpcionesEmisor {
  /** AVISO_SECRETO (mínimo 32). */
  secreto: string;
  /** Sin transporte = modo local sin interna: no hace nada. */
  transporte?: Transporte;
  reloj: Reloj;
  cola?: ColaAvisos;
  intentos?: number;
  /** Espera base del reintento (ms); crece al doble y lleva jitter. */
  baseMs?: number;
  esperar?: (ms: number) => Promise<void>;
  azar?: () => number;
  /** Para registrar fallos (por defecto, una línea JSON en consola). */
  registrar?: (evento: string, datos: Record<string, unknown>) => void;
}

const TIPO_PUERTO: Record<string, string> = { negocio_nuevo: 'negocio_registrado' };

export class EmisorAviso implements AvisoInterno {
  readonly cola: ColaAvisos;
  private readonly o: Required<Omit<OpcionesEmisor, 'transporte' | 'cola'>> & { transporte?: Transporte };

  constructor(op: OpcionesEmisor) {
    this.cola = op.cola ?? new ColaAvisosEnMemoria();
    this.o = {
      secreto: op.secreto,
      transporte: op.transporte,
      reloj: op.reloj,
      intentos: op.intentos ?? 3,
      baseMs: op.baseMs ?? 200,
      esperar: op.esperar ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
      azar: op.azar ?? Math.random,
      registrar: op.registrar ?? ((evento, datos) => console.error(JSON.stringify({ nivel: 'aviso', evento, ...datos }))),
    };
  }

  /**
   * `e.datos` aporta los campos del contrato (evento_id, ocurrio_en, dia, cita_id, monto_centavos…).
   * Faltantes: evento_id se genera, ocurrio_en sale del Reloj y `dia` del UTC de ocurrio_en
   * (los cajones deberían pasar `dia` en la zona del negocio). Cualquier campo fuera del contrato (p. ej. un teléfono)
   * hace que el aviso NO se envíe: se registra el error y no se rompe la reserva.
   */
  async avisar(e: EventoInterno): Promise<void> {
    if (!this.o.transporte) return;
    try {
      const ocurrio = (e.datos.ocurrio_en as string | undefined) ?? this.o.reloj.ahora().toISOString();
      const candidato = {
        evento_id: crypto.randomUUID(),
        dia: ocurrio.slice(0, 10),
        ...e.datos,
        ocurrio_en: ocurrio,
        tipo: TIPO_PUERTO[e.tipo] ?? e.tipo,
        negocio_id: e.negocio_id,
      };
      const r = AvisoEvento.safeParse(candidato);
      if (!r.success) {
        // Solo los nombres de campo; nunca los valores (podrían ser datos personales).
        this.o.registrar('aviso_no_valido', { tipo: e.tipo, campos: r.error.issues.map((i) => i.path.join('.') || i.code) });
        return;
      }
      await this.entregar(r.data.evento_id, JSON.stringify(r.data));
    } catch (err) {
      this.o.registrar('aviso_fallo', { tipo: e.tipo, mensaje: err instanceof Error ? err.message : String(err) });
    }
  }

  /** Reintenta lo que quedó en la cola (al arrancar y cuando se pida /salud). Devuelve cuántos se entregaron. */
  async reintentarPendientes(): Promise<number> {
    if (!this.o.transporte) return 0;
    let entregados = 0;
    for (const p of await this.cola.pendientes()) {
      try {
        if (await this.intentar(p.evento_id, p.cuerpo)) { await this.cola.quitar(p.evento_id); entregados++; }
      } catch (err) {
        this.o.registrar('aviso_fallo', { evento_id: p.evento_id, mensaje: err instanceof Error ? err.message : String(err) });
      }
    }
    return entregados;
  }

  private async entregar(eventoId: string, cuerpo: string): Promise<void> {
    for (let i = 1; i <= this.o.intentos; i++) {
      const veredicto = await this.enviarUna(eventoId, cuerpo);
      if (veredicto === 'listo') return;
      if (veredicto === 'rechazado') return; // 4xx: reintentar no lo arregla; ya quedó registrado
      if (i < this.o.intentos) await this.o.esperar(this.o.baseMs * 2 ** (i - 1) * (0.5 + this.o.azar()));
    }
    await this.cola.guardar({ evento_id: eventoId, cuerpo });
    this.o.registrar('aviso_en_cola', { evento_id: eventoId });
  }

  private async intentar(eventoId: string, cuerpo: string): Promise<boolean> {
    const v = await this.enviarUna(eventoId, cuerpo);
    return v === 'listo' || v === 'rechazado'; // un rechazo definitivo no se reintenta: sale de la cola
  }

  /** La marca se calcula en cada envío: un aviso de la cola no puede llevar una marca vencida. */
  private async enviarUna(eventoId: string, cuerpo: string): Promise<'listo' | 'rechazado' | 'reintentar'> {
    const marca = String(this.o.reloj.ahora().getTime());
    const firma = await firmar(this.o.secreto, marca, cuerpo);
    try {
      const { status } = await this.o.transporte!({
        cuerpo,
        cabeceras: { 'content-type': 'application/json', [CABECERA_FIRMA]: firma, [CABECERA_MARCA]: marca, [CABECERA_EVENTO]: eventoId },
      });
      if (status >= 200 && status < 300) return 'listo';
      if (status >= 400 && status < 500 && status !== 408 && status !== 429) {
        this.o.registrar('aviso_rechazado', { evento_id: eventoId, status });
        return 'rechazado';
      }
      return 'reintentar';
    } catch {
      return 'reintentar';
    }
  }
}
