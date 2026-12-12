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
  writeFileSync(join(dir, 'resumen.md'), lineas.join('\n'));
}
