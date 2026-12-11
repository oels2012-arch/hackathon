import { defineConfig } from 'vitest/config';

// La base local (PGlite) tarda unos segundos en arrancar y migrar: más margen para beforeAll.
export default defineConfig({
  test: {
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
