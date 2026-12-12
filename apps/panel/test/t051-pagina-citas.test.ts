/** T-051: Tu página de citas — liga, fragmento HTML del botón (escapado) y QR. */
import { describe, expect, it } from 'vitest';
import { caminoQr, COLORES_BOTON, escaparHtml, fragmentoBoton, ligaDeCitas, ligaVisible, matrizQr, nombreArchivoQr } from '../src/paginaCitas/liga';
import { planear } from '../src/app/acciones';
import { entender } from '../src/voz/entender';

const BASE = 'https://reservas.ejemplo.mx';

describe('liga de citas', () => {
  it('arma ${RESERVAS}/negocios/<slug>', () => {
    expect(ligaDeCitas('el-guero-barberia', BASE)).toBe('https://reservas.ejemplo.mx/negocios/el-guero-barberia');
  });
  it('no duplica la diagonal de la base', () => {
    expect(ligaDeCitas('unas-lupita', BASE + '/')).toBe(`${BASE}/negocios/unas-lupita`);
  });
  it('codifica el slug: nada de rutas ni comillas se cuela', () => {
    expect(ligaDeCitas('a/../"x"<y>', BASE)).toBe(`${BASE}/negocios/a%2F..%2F%22x%22%3Cy%3E`);
  });
  it('sin slug no arma liga', () => {
    expect(() => ligaDeCitas('  ', BASE)).toThrow();
  });
  it('se enseña sin https://', () => {
    expect(ligaVisible(`${BASE}/negocios/x`)).toBe('reservas.ejemplo.mx/negocios/x');
  });
});

describe('fragmento del botón para la web', () => {
  it('es un <a> que abre en otra pestaña con rel=noopener y el texto "Reservar cita"', () => {
    const f = fragmentoBoton(`${BASE}/negocios/el-guero`);
    expect(f.startsWith(`<a href="${BASE}/negocios/el-guero" target="_blank" rel="noopener" style="`)).toBe(true);
    expect(f.endsWith('>Reservar cita</a>')).toBe(true);
    expect(f).toContain(`background:${COLORES_BOTON.fondo}`);
    expect(f).not.toMatch(/iframe/i);
  });
  it('escapa comillas y < > de la liga y del texto', () => {
    const f = fragmentoBoton(`${BASE}/negocios/x?a="><script>`, '<b>Ya</b> & "más"');
    expect(f).not.toContain('<script>');
    expect(f).not.toContain('"><');
    expect(f).toContain('&lt;b&gt;Ya&lt;/b&gt; &amp; &quot;más&quot;');
    // Una sola etiqueta abre y una cierra.
    expect(f.match(/<a /g)).toHaveLength(1);
    expect(f.match(/<\/a>/g)).toHaveLength(1);
  });
  it('con una liga armada con slug raro sigue siendo un solo <a> válido', () => {
    const f = fragmentoBoton(ligaDeCitas('"><img src=x onerror=alert(1)>', BASE));
    expect(f).not.toMatch(/<img/);
    expect(f.match(/"/g)!.length % 2).toBe(0);
  });
  it('rechaza ligas que no son http(s)', () => {
    expect(() => fragmentoBoton('javascript:alert(1)')).toThrow();
    expect(() => fragmentoBoton('no es liga')).toThrow();
  });
  it('escaparHtml cubre & < > " \'', () => {
    expect(escaparHtml(`&<>"'`)).toBe('&amp;&lt;&gt;&quot;&#39;');
  });
});

describe('QR', () => {
  it('es cuadrado, con margen claro y un camino por cuadritos', () => {
    const m = matrizQr(`${BASE}/negocios/el-guero-barberia`);
    expect(m.length).toBeGreaterThanOrEqual(21 + 4);
    expect(m.every((f) => f.length === m.length)).toBe(true);
    expect(m[0]!.every((x) => !x)).toBe(true);
    expect(caminoQr(m)).toMatch(/^M\d+ \d+h\d+v1h-\d+z/);
  });
  it('el archivo se llama qr-<slug>.png sin caracteres raros', () => {
    expect(nombreArchivoQr('el-guero-barberia')).toBe('qr-el-guero-barberia.png');
    expect(nombreArchivoQr('../Ñ x')).toBe('qr-x.png');
  });
});

describe('voz y texto abren la pantalla', () => {
  for (const frase of ['Pásame la liga de mi página de reservas', '¿Dónde está mi código QR?']) {
    for (const plan of ['gratis', 'pro'] as const) {
      it(`"${frase}" (${plan}) → abrir pagina-citas`, () => {
        const e = entender(frase);
        const i = e.intenciones[0]!;
        expect(planear(i, { plan }).abrir).toBe('pagina-citas');
      });
    }
  }
});
