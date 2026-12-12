import { defineConfig } from 'vitest/config';

// Cada prueba arranca su propia base PGlite (WASM + migraciones): ~1.5–2 s en una Mac libre.
// Con el límite por defecto de vitest (5 s prueba / 10 s gancho), cuando otras suites corren a la vez
// (init.sh, otras sesiones) el arranque pasa de 5 s y la prueba "falla" sin estar mal. Mismo margen que api-clientes.
export default defineConfig({
  test: {
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
