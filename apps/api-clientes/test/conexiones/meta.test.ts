// T-034 · Webhook de Meta (recibir): firma, verificación y lectura de avisos de WhatsApp e Instagram.
import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { alFallar, rastreo, type Entorno } from '../../src/base';
import { crearWebhookMeta, firmaValida, leerAviso, tokenMetaValido, type MensajeEntrante } from '../../src/conexiones/meta';
import * as firma from '../../src/plan/firma';
import { vi } from 'vitest';

const SECRETO = 'secreto-de-prueba';
const ENV = { META_APP_SECRET: SECRETO, META_VERIFY_TOKEN: 'palabra' } as unknown as Env;

async function firmar(cuerpo: string, secreto = SECRETO) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(cuerpo));
  return 'sha256=' + [...new Uint8Array(s)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const WA = {
  object: 'whatsapp_business_account',
  entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: 'PN1' }, messages: [{ id: 'wamid.1', from: '5215550000000', timestamp: '1765500000', text: { body: '¿Tienes lugar mañana a las 5?' } }], statuses: [{ id: 'x' }] } }] }],
};
const IG = {
  object: 'instagram',
  entry: [{ id: 'IG1', messaging: [
    { sender: { id: 'u1' }, timestamp: 1765500000000, message: { mid: 'm1', text: 'Quiero cita' } },
    { sender: { id: 'IG1' }, timestamp: 1765500001000, message: { mid: 'm2', text: 'eco', is_echo: true } },
  ] }],
};

describe('T-034 webhook de Meta', () => {
  it('firma: buena pasa; mala, ausente o con otro secreto no', async () => {
    const c = JSON.stringify(WA);
    expect(await firmaValida(c, await firmar(c), SECRETO)).toBe(true);
    expect(await firmaValida(c, await firmar(c, 'otro'), SECRETO)).toBe(false);
    expect(await firmaValida(c + ' ', await firmar(c), SECRETO)).toBe(false);
    expect(await firmaValida(c, undefined, SECRETO)).toBe(false);
    expect(await firmaValida(c, await firmar(c), '')).toBe(false);
  });

  it('lee WhatsApp (ignora estados) e Instagram (ignora ecos)', () => {
    expect(leerAviso(WA)).toEqual([{ app: 'whatsapp', cuenta: 'PN1', de: '5215550000000', id: 'wamid.1', texto: '¿Tienes lugar mañana a las 5?', momento: new Date(1765500000 * 1000).toISOString() }]);
    expect(leerAviso(IG).map((m) => [m.app, m.cuenta, m.de, m.texto])).toEqual([['instagram', 'IG1', 'u1', 'Quiero cita']]);
    expect(leerAviso({ object: 'page' })).toEqual([]);
    expect(leerAviso(null)).toEqual([]);
  });

  it('router: verificación de Meta y POST firmado entrega los mensajes', async () => {
    const recibidos: MensajeEntrante[] = [];
    const app = new Hono<Entorno>();
    app.use('*', rastreo);
    app.onError(alFallar);
    app.route('/', crearWebhookMeta(async (m) => { recibidos.push(...m); }));

    const ok = await app.request('/meta/webhook?hub.mode=subscribe&hub.verify_token=palabra&hub.challenge=123', {}, ENV);
    expect(await ok.text()).toBe('123');
    expect((await app.request('/meta/webhook?hub.mode=subscribe&hub.verify_token=mala&hub.challenge=1', {}, ENV)).status).toBe(403);

    const cuerpo = JSON.stringify(IG);
    const sinFirma = await app.request('/meta/webhook', { method: 'POST', body: cuerpo }, ENV);
    expect(sinFirma.status).toBe(403);
    const r = await app.request('/meta/webhook', { method: 'POST', body: cuerpo, headers: { 'x-hub-signature-256': await firmar(cuerpo) } }, ENV);
    expect(r.status).toBe(200);
    expect(recibidos).toHaveLength(1);
  });

  it('auditoría: el token de verificación se compara en tiempo constante (iguales de plan/firma.ts)', () => {
    const espia = vi.spyOn(firma, 'iguales');
    expect(tokenMetaValido('subscribe', 'palabra', 'palabra')).toBe(true);
    expect(espia).toHaveBeenCalledWith('palabra', 'palabra');
    expect(tokenMetaValido('subscribe', 'palabrA', 'palabra')).toBe(false);
    expect(tokenMetaValido('subscribe', 'palabra2', 'palabra')).toBe(false);
    expect(tokenMetaValido('subscribe', undefined, 'palabra')).toBe(false);
    expect(tokenMetaValido('subscribe', '', '')).toBe(false); // sin token configurado nunca pasa
    expect(tokenMetaValido('unsubscribe', 'palabra', 'palabra')).toBe(false);
    espia.mockRestore();
  });
});
