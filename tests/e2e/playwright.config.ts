import { defineConfig } from '@playwright/test';

// T-013: chromium y webkit (Safari), móvil 390 y escritorio 1440, contra lo PUBLICADO (no local).
const movil = { width: 390, height: 844 };
const escritorio = { width: 1440, height: 900 };

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  timeout: 60_000,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  outputDir: './resultados/.salida',
  globalTeardown: './resumir.ts',
  use: { trace: 'off', screenshot: 'off' },
  projects: [
    { name: 'chromium-390', use: { browserName: 'chromium', viewport: movil } },
    { name: 'chromium-1440', use: { browserName: 'chromium', viewport: escritorio } },
    { name: 'webkit-390', use: { browserName: 'webkit', viewport: movil } },
    { name: 'webkit-1440', use: { browserName: 'webkit', viewport: escritorio } },
  ],
});
