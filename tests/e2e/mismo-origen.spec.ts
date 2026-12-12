/**
 * T-016 · Mismo origen: el panel reenvía /api/* a api-clientes por service binding.
 * Para el navegador todo es un solo sitio → la cookie yakedo_sesion es de primera parte (Safari la acepta).
 * Flujo desde la página del panel, con rutas relativas (como el build con VITE_API_*=/api):
 *   1. POST /api/sesion/demo (JSON) → la API (detrás del panel) pone la cookie.
 *   2. GET /api/yo → solo pasa si el navegador guardó y reenvió la cookie.
 * No crea datos: /sesion/demo solo lee el negocio de ejemplo.
 *
 * Corre solo si hay PANEL_MISMO_ORIGEN (npm run test:mismo-origen lo pone en https://localhost:8797).
 * Local (sin desplegar; el binding se conecta solo entre procesos de wrangler dev):
 *   apps/api-clientes: npx wrangler dev --port 8798 --inspector-port 9298 --env-file <ruta a su .dev.vars>
 *   apps/panel:        npm run build && npx wrangler dev --port 8797 --inspector-port 9297 --local-protocol https
 * Tras desplegar: PANEL_MISMO_ORIGEN=https://deskathon-panel.deskathon-clientes.workers.dev npx playwright test mismo-origen
 */
import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PANEL = process.env.PANEL_MISMO_ORIGEN;
const DIR = join(import.meta.dirname, 'resultados', 'mismo-origen');

type Paso = { status: number; ok: boolean; cuerpo: string; error?: string };

// La cookie es Secure: WebKit no la guarda en http://localhost, así que en local el panel corre con
// `--local-protocol https` (certificado propio de wrangler, que aquí se acepta).
test.use({ ignoreHTTPSErrors: true });

test('mismo origen: /api/sesion/demo + /api/yo a través del panel', async ({ page, context, browserName }, info) => {
  test.skip(!PANEL, 'Falta PANEL_MISMO_ORIGEN (usa npm run test:mismo-origen)');
  const panel = PANEL!.replace(/\/$/, '');
  mkdirSync(DIR, { recursive: true });
  const consola: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consola.push(`[${m.type()}] ${m.text()}`); });

  const inicio = await page.goto(panel, { waitUntil: 'domcontentloaded' });
  const htmlOk = inicio?.status() === 200 && (inicio.headers()['content-type'] ?? '').includes('text/html');
  await page.waitForTimeout(1500); // deja que el loader del panel arranque

  const r = await page.evaluate(async (): Promise<{ demo: Paso; yo: Paso; cookieVisibleEnJs: boolean }> => {
    async function pedir(url: string, init: RequestInit): Promise<Paso> {
      try {
        const res = await fetch(url, init); // mismo origen: la cookie viaja sin credentials:'include'
        return { status: res.status, ok: res.ok, cuerpo: (await res.text()).slice(0, 400) };
      } catch (e) {
        return { status: 0, ok: false, cuerpo: '', error: String(e) };
      }
    }
    const demo = await pedir('/api/sesion/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const yo = await pedir('/api/yo', { method: 'GET' });
    return { demo, yo, cookieVisibleEnJs: document.cookie.includes('yakedo_sesion') };
  });

  const cookies = await context.cookies(panel);
  const cookie = cookies.find((c) => c.name === 'yakedo_sesion');

  const resultado = {
    proyecto: info.project.name,
    navegador: browserName,
    viewport: page.viewportSize(),
    origenPagina: new URL(page.url()).origin,
    htmlOk,
    demo: r.demo,
    yo: r.yo,
    cookieGuardada: cookie
      ? { dominio: cookie.domain, sameSite: cookie.sameSite, secure: cookie.secure, httpOnly: cookie.httpOnly }
      : null,
    cookieVisibleEnJs: r.cookieVisibleEnJs,
    consola,
    pasa: htmlOk && r.demo.status === 200 && r.yo.status === 200 && !!cookie && !r.cookieVisibleEnJs,
    fecha: new Date().toISOString(),
  };
  writeFileSync(join(DIR, `${info.project.name}.json`), JSON.stringify(resultado, null, 2));

  await page.evaluate((t) => {
    const d = document.createElement('div');
    d.textContent = t;
    d.setAttribute('style', 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;padding:10px 12px;font:13px/1.4 monospace;background:#111;color:#fff;white-space:pre-wrap');
    document.body.appendChild(d);
  }, `T-016 mismo origen ${info.project.name} · ${resultado.pasa ? 'PASA' : 'FALLA'}\nPOST /api/sesion/demo → ${r.demo.status}${r.demo.error ? ' ' + r.demo.error : ''}\nGET /api/yo → ${r.yo.status} ${r.yo.cuerpo.slice(0, 120)}\ncookie de primera parte: ${cookie ? `sí (${cookie.domain})` : 'no'}`);
  await page.screenshot({ path: join(DIR, `${info.project.name}.png`) });

  expect(htmlOk, 'el panel (assets) no respondió HTML en /').toBe(true);
  expect(r.demo.status, `POST /api/sesion/demo: ${r.demo.error ?? r.demo.cuerpo}`).toBe(200);
  expect(cookie, 'la cookie yakedo_sesion no quedó guardada para el origen del panel').toBeTruthy();
  expect(r.cookieVisibleEnJs, 'la cookie debe ser HttpOnly').toBe(false);
  expect(r.yo.status, `GET /api/yo sin sesión (cookie no viajó): ${r.yo.cuerpo}`).toBe(200);
});
