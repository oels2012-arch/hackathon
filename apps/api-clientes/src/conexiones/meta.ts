/**
 * T-034 · RECIBIR mensajes (decisión de Eddy, 11 dic): webhook oficial de Meta, gratis por mensaje.
 * Composio solo conecta y manda; no avisa cuando llega un mensaje (investigacion/10-composio-whatsapp-instagram.md).
 *
 * Requisito: los negocios se conectan con NUESTRA app de Meta (auth config "use your own credentials" en Composio),
 * así Meta manda los mensajes al webhook de nuestra app. Con la app de Composio, los avisos se irían a Composio.
 *
 * Aquí: piezas puras (firma y lectura del aviso) + el router. MONTADO dentro de conexiones/index.ts (GET y POST
 * /meta/webhook, sin sesión). El candado CSRF de base (csrf.ts, WEBHOOKS_FIRMADOS) deja pasar SOLO POST /meta/webhook;
 * aquí la firma X-Hub-Signature-256 se revisa antes de leer nada. Sin META_APP_SECRET todo POST → 403.
 */
import { Hono } from 'hono';
import { FalloApi, registrar, type Entorno } from '../base';
import { iguales } from '../plan/firma';

export interface EnvMeta {
  /** Secreto de nuestra app de Meta (firma X-Hub-Signature-256). `npx wrangler secret put META_APP_SECRET`. */
  META_APP_SECRET?: string;
  /** Palabra que inventamos y ponemos igual en Meta al registrar el webhook. `npx wrangler secret put META_VERIFY_TOKEN`. */
  META_VERIFY_TOKEN?: string;
}

/** Mensaje que llegó, ya normalizado para el Recepcionista. `cuenta` ubica al negocio (phone_number_id o id de Instagram). */
export interface MensajeEntrante {
  app: 'whatsapp' | 'instagram';
  cuenta: string;
  de: string;
  texto: string | null;
  id: string;
  momento: string;
}

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

/** Compara la firma de Meta (sha256=<hex>) contra HMAC-SHA256(cuerpo crudo, app secret). Tiempo constante. */
export async function firmaValida(cuerpo: string, firma: string | undefined, secreto: string): Promise<boolean> {
  if (!firma?.startsWith('sha256=') || !secreto) return false;
  const llave = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const esperada = hex(await crypto.subtle.sign('HMAC', llave, new TextEncoder().encode(cuerpo)));
  const dada = firma.slice('sha256='.length).toLowerCase();
  if (dada.length !== esperada.length) return false;
  let dif = 0;
  for (let i = 0; i < dada.length; i++) dif |= dada.charCodeAt(i) ^ esperada.charCodeAt(i);
  return dif === 0;
}

type Obj = Record<string, unknown>;
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? (v as Obj[]) : []);
const str = (v: unknown) => (typeof v === 'string' ? v : null);

/** Saca los mensajes de un aviso de Meta (WhatsApp `whatsapp_business_account` o Instagram `instagram`). Ignora estados y ecos. */
export function leerAviso(aviso: unknown): MensajeEntrante[] {
  const a = (aviso ?? {}) as Obj;
  const fuera: MensajeEntrante[] = [];
  if (a.object === 'whatsapp_business_account') {
    for (const e of arr(a.entry)) for (const ch of arr(e.changes)) {
      if (ch.field !== 'messages') continue;
      const v = (ch.value ?? {}) as Obj;
      const cuenta = str(((v.metadata ?? {}) as Obj).phone_number_id);
      for (const m of arr(v.messages)) {
        const id = str(m.id), de = str(m.from);
        if (!cuenta || !id || !de) continue;
        const ts = Number(m.timestamp);
        fuera.push({ app: 'whatsapp', cuenta, de, id, texto: str(((m.text ?? {}) as Obj).body), momento: new Date((Number.isFinite(ts) ? ts : 0) * 1000).toISOString() });
      }
    }
  } else if (a.object === 'instagram') {
    for (const e of arr(a.entry)) {
      const cuenta = str(e.id);
      for (const m of arr(e.messaging)) {
        const msg = (m.message ?? null) as Obj | null;
        if (!cuenta || !msg || msg.is_echo === true) continue; // eco = lo que mandamos nosotros
        const id = str(msg.mid), de = str(((m.sender ?? {}) as Obj).id);
        if (!id || !de) continue;
        fuera.push({ app: 'instagram', cuenta, de, id, texto: str(msg.text), momento: new Date(Number(m.timestamp) || 0).toISOString() });
      }
    }
  }
  return fuera;
}

/** Verificación de la URL de Meta: modo "subscribe" y token igual al nuestro, comparado en tiempo constante. */
export function tokenMetaValido(modo: string | undefined, dado: string | undefined, token: string | undefined): boolean {
  return modo === 'subscribe' && !!token && typeof dado === 'string' && iguales(dado, token);
}

/** Router del webhook. `alRecibir` = el Recepcionista (otra tarea); debe ser rápido o ir a segundo plano. */
export function crearWebhookMeta(alRecibir: (m: MensajeEntrante[]) => Promise<void>): Hono<Entorno> {
  const r = new Hono<Entorno>();
  const env = (c: { env: unknown }) => c.env as EnvMeta;

  // Meta verifica la URL una vez: hub.mode=subscribe, hub.verify_token, hub.challenge.
  r.get('/meta/webhook', (c) => {
    const q = c.req.query();
    const token = env(c).META_VERIFY_TOKEN;
    if (tokenMetaValido(q['hub.mode'], q['hub.verify_token'], token)) return c.text(q['hub.challenge'] ?? '');
    throw new FalloApi('PROHIBIDO');
  });

  r.post('/meta/webhook', async (c) => {
    const cuerpo = await c.req.text();
    if (!(await firmaValida(cuerpo, c.req.header('x-hub-signature-256'), env(c).META_APP_SECRET ?? ''))) throw new FalloApi('PROHIBIDO');
    let aviso: unknown;
    try { aviso = JSON.parse(cuerpo); } catch { throw new FalloApi('DATOS_INVALIDOS'); }
    const mensajes = leerAviso(aviso);
    registrar('info', 'meta_webhook', { rastreo: c.var.rastreo, mensajes: mensajes.length });
    if (mensajes.length) await alRecibir(mensajes);
    return c.body(null, 200); // Meta reintenta si no recibe 200 rápido
  });
  return r;
}
