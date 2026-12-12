/** Junta los JSON de cada navegador/tamaño en resultados/resumen.md (se corre al final de la prueba). */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export default function resumir(): void {
  const dir = join(import.meta.dirname, 'resultados');
  if (!existsSync(dir)) return;
  const filas = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
  const lineas = [
    '# T-013 · Sesión con cookie: panel publicado → api-clientes',
    '',
    `Corrida: ${new Date().toISOString()}`,
    '',
    '| Navegador · tamaño | POST /sesion/demo | GET /yo | Cookie guardada | Resultado |',
    '|---|---|---|---|---|',
    ...filas.map((r) =>
      `| ${r.proyecto} | ${r.demo.status}${r.demo.error ? ` (${r.demo.error})` : ''} | ${r.yo.status} | ${r.cookieGuardada ? 'sí' : 'no'} | ${r.pasa ? 'PASA' : 'FALLA'} |`,
    ),
    '',
    '> Ojo: el WebKit de Playwright NO trae la regla de Safari "Evitar rastreo entre sitios" (bloquea cookies de',
    '> terceros, encendida por defecto en iPhone y Mac). Que WebKit pase aquí no garantiza que pase en Safari real.',
    '',
    '## Detalle de fallas',
    '',
    ...filas.filter((r) => !r.pasa).flatMap((r) => [
      `- **${r.proyecto}**: /yo respondió \`${r.yo.cuerpo}\``,
      ...r.consola.map((c: string) => `  - consola: ${c}`),
    ]),
    '',
  ];
  if (filas.length) writeFileSync(join(dir, 'resumen.md'), lineas.join('\n'));
  resumirMismoOrigen(join(dir, 'mismo-origen'));
}

/** T-016: panel y API en el mismo origen (service binding). */
function resumirMismoOrigen(dir: string): void {
  if (!existsSync(dir)) return;
  const filas = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
  if (!filas.length) return;
  const lineas = [
    '# T-016 · Mismo origen: panel → /api/* → api-clientes (service binding)',
    '',
    `Corrida: ${new Date().toISOString()} · Panel: ${filas[0].origenPagina}`,
    '',
    '| Navegador · tamaño | HTML / | POST /api/sesion/demo | GET /api/yo | Cookie 1ª parte | HttpOnly | Resultado |',
    '|---|---|---|---|---|---|---|',
    ...filas.map((r) =>
      `| ${r.proyecto} | ${r.htmlOk ? 'sí' : 'no'} | ${r.demo.status}${r.demo.error ? ` (${r.demo.error})` : ''} | ${r.yo.status} | ${r.cookieGuardada ? `sí (${r.cookieGuardada.dominio})` : 'no'} | ${r.cookieVisibleEnJs ? 'no' : 'sí'} | ${r.pasa ? 'PASA' : 'FALLA'} |`,
    ),
    '',
    '## Detalle de fallas',
    '',
    ...filas.filter((r) => !r.pasa).flatMap((r) => [
      `- **${r.proyecto}**: demo \`${r.demo.cuerpo}\` · yo \`${r.yo.cuerpo}\``,
      ...r.consola.map((c: string) => `  - consola: ${c}`),
    ]),
    '',
  ];
  writeFileSync(join(dir, 'resumen.md'), lineas.join('\n'));
}
