import { describe, expect, it } from 'vitest';
import {
  GuardarDatoEntradaEsquema, HERRAMIENTAS_ALTA, LISTA_RUTAS, SiguienteAltaEsquema, SubirArchivoEntradaEsquema, TIPOS_DATO_ALTA, esPendiente,
} from '../src/index';

describe('contrato del alta (T-021)', () => {
  it('cada herramienta del modo alta tiene exactamente una ruta que la respalda', () => {
    const conHerramienta = LISTA_RUTAS.filter((r) => r.herramienta).map((r) => r.herramienta).sort();
    expect(conHerramienta).toEqual(Object.keys(HERRAMIENTAS_ALTA).sort());
  });
  it('las rutas del alta y del lector ya no están pendientes', () => {
    for (const r of LISTA_RUTAS.filter((x) => x.cajon === 'alta' || x.cajon === 'lector')) {
      expect(esPendiente(r.acceso), r.nombre).toBe(false);
      expect(esPendiente(r.salida), r.nombre).toBe(false);
      if (r.metodo === 'POST') expect(esPendiente(r.entrada), r.nombre).toBe(false);
    }
  });
  it('guardar_dato acepta los parámetros de la herramienta tal cual (la versión es opcional)', () => {
    const params = { campo: 'servicio', valor: { nombre: 'Corte', precio_centavos: 15000 } };
    expect(HERRAMIENTAS_ALTA.guardar_dato.parametros.safeParse(params).success).toBe(true);
    expect(GuardarDatoEntradaEsquema.safeParse(params).success).toBe(true);
    expect(GuardarDatoEntradaEsquema.safeParse({ ...params, version: -1 }).success).toBe(false);
  });
  it('los campos de guardar_dato caben en los tipos del borrador (nombre y zona viajan en negocio)', () => {
    for (const campo of HERRAMIENTAS_ALTA.guardar_dato.parametros.shape.campo.options) {
      const tipo = campo === 'nombre' || campo === 'zona_horaria' ? 'negocio' : campo;
      expect(TIPOS_DATO_ALTA as readonly string[]).toContain(tipo);
    }
  });
  it('siguiente_pregunta sin pregunta cuando ya no falta nada; subir archivo pide nombre y base64', () => {
    expect(SiguienteAltaEsquema.safeParse({ version: 3, paso: 'revision', accion: 'publicar', faltante: null, pregunta: null, responder_con: null }).success).toBe(true);
    expect(SubirArchivoEntradaEsquema.safeParse({ nombre: 'lista.jpg' }).success).toBe(false);
  });
});
