/**
 * T-013 · ¿La sesión con cookie funciona entre el panel publicado y la API de clientes?
 * Desde la página del panel (otro subdominio de workers.dev = otro sitio) hacemos el flujo real:
 *   1. POST /sesion/demo (JSON, credentials:'include') → la API pone la cookie yakedo_sesion.
 *   2. GET /yo (credentials:'include') → solo pasa si el navegador guardó y reenvió la cookie.
 * No crea datos: /sesion/demo solo lee el negocio de ejemplo.
 */
import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const API = process.env.API_URL ?? 'https://deskathon-api-clientes.deskathon-clientes.workers.dev';
const PANEL = process.env.PANEL_URL ?? 'https://deskathon-panel.deskathon-clientes.workers.dev';
const DIR = join(import.meta.dirname, 'resultados');

type Paso = { status: number; ok: boolean; cuerpo: string; error?: string };

test('sesión demo + /yo desde el panel publicado', async ({ page, context, browserName }, info) => {
  mkdirSync(DIR, { recursive: true });
  const consola: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') consola.push(`[${m.type()}] ${m.text()}`); });

  await page.goto(PANEL, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500); // deja que el loader del panel arranque

  const r = await page.evaluate(async (api): Promise<{ demo: Paso; yo: Paso }> => {
    async function pedir(url: string, init: RequestInit): Promise<Paso> {
      try {
        const res = await fetch(url, { credentials: 'include', ...init });
        return { status: res.status, ok: res.ok, cuerpo: (await res.text()).slice(0, 400) };
      } catch (e) {
        return { status: 0, ok: false, cuerpo: '', error: String(e) };
      }
    }
    const demo = await pedir(`${api}/sesion/demo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    const yo = await pedir(`${api}/yo`, { method: 'GET' });
    return { demo, yo };
  }, API);

  // ¿El navegador guardó la cookie para el dominio de la API?
  const cookies = await context.cookies(API);
  const cookie = cookies.find((c) => c.name === 'yakedo_sesion');

  const resultado = {
    proyecto: info.project.name,
    navegador: browserName,
    viewport: page.viewportSize(),
    origenPagina: new URL(page.url()).origin,
    demo: r.demo,
    yo: r.yo,
    cookieGuardada: cookie
      ? { dominio: cookie.domain, sameSite: cookie.sameSite, secure: cookie.secure, httpOnly: cookie.httpOnly }
      : null,
    consola,
    pasa: r.demo.status === 200 && r.yo.status === 200,
    fecha: new Date().toISOString(),
  };
  writeFileSync(join(DIR, `${info.project.name}.json`), JSON.stringify(resultado, null, 2));

  // Franja de evidencia encima del panel para el screenshot (solo visual, no toca nada).
  await page.evaluate((t) => {
    const d = document.createElement('div');
    d.textContent = t;
    d.setAttribute('style', 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;padding:10px 12px;font:13px/1.4 monospace;background:#111;color:#fff;white-space:pre-wrap');
    document.body.appendChild(d);
  }, `T-013 ${info.project.name} · ${resultado.pasa ? 'PASA' : 'FALLA'}\nPOST /sesion/demo → ${r.demo.status}${r.demo.error ? ' ' + r.demo.error : ''}\nGET /yo → ${r.yo.status} ${r.yo.cuerpo.slice(0, 120)}\ncookie guardada: ${cookie ? 'sí' : 'no'}`);
  await page.screenshot({ path: join(DIR, `${info.project.name}.png`) });

  expect(r.demo.status, `POST /sesion/demo: ${r.demo.error ?? r.demo.cuerpo}`).toBe(200);
  expect(r.yo.status, `GET /yo sin sesión (cookie no viajó): ${r.yo.cuerpo}`).toBe(200);
});
