/**
 * Pre-calentado de la voz (12 dic, "tarda demasiado en agarrar"): el token de conversación de ElevenLabs (webrtc)
 * se pide ANTES del toque (al cargar y en cada pointerdown/tecla si ya no hay uno fresco), así el toque solo
 * entra a la sala. El agente es público: el endpoint de token no lleva llave (es el mismo que usa el SDK por dentro).
 * El token dura 15 min y es de un solo uso: se toma y se tira; si no hay uno listo, se espera el que va en camino
 * o el SDK lo pide solo (agentId), como antes.
 */
export const VIGENCIA_FICHA_MS = 10 * 60_000; // el token vive 15 min: se usa solo si tiene menos de 10

export interface Ficha { token: string; desdeMs: number }

export function urlFicha(agente: string): string {
  return `https://api.elevenlabs.io/v1/convai/conversation/token?agent_id=${encodeURIComponent(agente)}&source=js_sdk`;
}

export class Fichero {
  private lista: Ficha | null = null;
  private enCamino: Promise<Ficha | null> | null = null;

  constructor(
    private readonly agente: string,
    private readonly f: typeof fetch = (u, i) => fetch(u, i),
    private readonly ahora: () => number = () => Date.now(),
  ) {}

  private fresca(): boolean {
    return !!this.lista && this.ahora() - this.lista.desdeMs < VIGENCIA_FICHA_MS;
  }

  /** Pide un token si no hay uno fresco ni uno en camino. Nunca lanza. */
  precalentar(): void {
    if (this.fresca() || this.enCamino) return;
    this.enCamino = (async () => {
      try {
        const r = await this.f(urlFicha(this.agente), { cache: 'no-store' });
        if (!r.ok) return null;
        const j = (await r.json()) as { token?: unknown };
        if (typeof j.token !== 'string' || !j.token) return null;
        const ficha = { token: j.token, desdeMs: this.ahora() };
        this.lista = ficha;
        return ficha;
      } catch {
        return null;
      } finally {
        this.enCamino = null;
      }
    })();
  }

  /** Toma el token (un solo uso). Si viene en camino, lo espera (ya va adelantado: más rápido que pedir otro); si no hay, null (el SDK lo pide). */
  async tomar(esperaMs = 8000): Promise<string | null> {
    if (!this.fresca() && this.enCamino) {
      await Promise.race([this.enCamino, new Promise((ok) => setTimeout(ok, esperaMs))]);
    }
    if (!this.fresca()) return null;
    const t = this.lista!.token;
    this.lista = null;
    return t;
  }
}
