/** R2: la pantalla no lleva palabras de un giro escritas a mano. Los datos de ejemplo sí (son datos). */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const PROHIBIDAS = ['barber', 'corte', 'barba', 'silla', 'paciente', 'doctor', 'manicur', 'uñas', 'terapeuta', 'camilla', 'cabina', 'tatuaj', 'consultorio'];
// escenas/ids.ts: claves del contrato con el orbe (p. ej. 'hoy.sillas'), no texto de pantalla.
const EXCEPTO = [join('src', 'datos', 'ejemplo.ts'), join('src', 'alta'), join('src', 'escenas', 'ids.ts')];

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (EXCEPTO.some((e) => p.endsWith(e) || p.includes(e + '/'))) return [];
    return statSync(p).isDirectory() ? archivos(p) : /\.(tsx?|css)$/.test(f) ? [p] : [];
  });
}

describe('sin palabras de giro en el código del panel', () => {
  for (const f of archivos('src')) {
    it(f, () => {
      const texto = readFileSync(f, 'utf8').toLowerCase();
      expect(PROHIBIDAS.filter((w) => texto.includes(w))).toEqual([]);
    });
  }
});
