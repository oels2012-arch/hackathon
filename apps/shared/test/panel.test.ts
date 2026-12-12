import { describe, expect, it } from 'vitest';
import {
  HERRAMIENTAS_PANEL, LISTA_RUTAS, NotaEntradaEsquema, PanelDatosEntradaEsquema, PanelVentanaEntradaEsquema, VISTAS_POR_RUTA, esPendiente,
} from '../src/index';

describe('contrato del panel (solo datos)', () => {
  it('agenda y ventas piden un periodo o las dos fechas', () => {
    expect(PanelVentanaEntradaEsquema.safeParse({ periodo: 'semana' }).success).toBe(true);
    expect(PanelVentanaEntradaEsquema.safeParse({ desde: '2026-12-01', hasta: '2026-12-07' }).success).toBe(true);
    expect(PanelVentanaEntradaEsquema.safeParse({}).success).toBe(false);
    expect(PanelVentanaEntradaEsquema.safeParse({ desde: '2026-12-01' }).success).toBe(false);
    expect(PanelVentanaEntradaEsquema.safeParse({ periodo: 'anio' }).success).toBe(false);
  });
  it('la nota se recorta y va de 1 a 1000', () => {
    expect(NotaEntradaEsquema.parse({ texto: '  hola ' }).texto).toBe('hola');
    expect(NotaEntradaEsquema.safeParse({ texto: ' ' }).success).toBe(false);
    expect(NotaEntradaEsquema.safeParse({ texto: 'a'.repeat(1001) }).success).toBe(false);
  });
  it('lo que manda responder_en_pantalla entra tal cual en /panel/datos', () => {
    const { consulta, periodo, agrupar_por } = HERRAMIENTAS_PANEL.responder_en_pantalla.parametros.shape;
    for (const c of consulta.options) for (const p of periodo.options) {
      expect(PanelDatosEntradaEsquema.safeParse({ consulta: c, periodo: p }).success).toBe(true);
      for (const g of agrupar_por.unwrap().options) expect(PanelDatosEntradaEsquema.safeParse({ consulta: c, periodo: p, agrupar_por: g }).success).toBe(true);
    }
  });
  it('mostrar_vista tiene ruta y las 4 vistas ya no están pendientes', () => {
    const ruta = LISTA_RUTAS.find((r) => r.nombre === 'vistaPanel')!;
    expect(ruta.ruta).toBe('/panel/vistas/:vista');
    expect(esPendiente(ruta.salida)).toBe(false);
    expect([...VISTAS_POR_RUTA]).toEqual(['agenda', 'clientes', 'lista_espera', 'ventas']);
  });
  it('cada ruta del panel (menos /panel/preguntar) declara su salida', () => {
    for (const r of LISTA_RUTAS.filter((x) => x.cajon === 'panel' && x.nombre !== 'preguntarPanel')) expect(esPendiente(r.salida)).toBe(false);
  });
});
