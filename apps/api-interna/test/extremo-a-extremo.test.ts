// Único lugar donde se juntan las dos apps (en pruebas, nunca en src): el emisor REAL de api-clientes
// firma y api-interna REAL verifica y guarda. Prueba que contrato y firma casan de punta a punta.
import { describe, it, expect } from 'vitest';
import { EmisorAviso, ColaAvisosEnMemoria, transporteLocal } from '../../api-clientes/src/base/aviso';
import { crearApp } from '../../api-interna/src/app';
import { crearBaseLocal } from '../../api-interna/src/base/simulados/bd-pglite';
import { RelojFijo } from '../../api-interna/src/base/simulados/reloj';

const ENV = { AVISO_SECRETO: 'secreto-aviso-de-prueba-solo-tests-0123456789', SESSION_SECRET_INTERNO: 'secreto-sesion-interna-solo-tests-0123456789', DEMO: '1', ENTORNO: 'local' };
const NEGOCIO = '10010000-0000-4000-8000-000000000001';
const SERVICIO = '60010000-0000-4000-8000-000000000001';

describe('emisor de clientes → api-interna', () => {
  it('los 4 avisos llegan, se guardan y suman; reenviar no duplica; interna caída → cola → entrega', async () => {
    const b = await crearBaseLocal({ semillas: false });
    const reloj = new RelojFijo(new Date('2026-12-11T18:00:00Z'));
    const interna = crearApp({ bd: b.bd, reloj });
    let caida = false;
    const local = transporteLocal({ request: (ruta, init) => (caida ? Promise.reject(new Error('caída')) : interna.request(ruta, init, ENV)) });
    const emisor = new EmisorAviso({ secreto: ENV.AVISO_SECRETO, transporte: local, reloj, cola: new ColaAvisosEnMemoria(), esperar: async () => {}, registrar: () => {} });
    const base = { dia: '2026-12-11' };

    await emisor.avisar({ tipo: 'negocio_nuevo', negocio_id: NEGOCIO, datos: { ...base, negocio: { slug: 'el-guero', nombre: 'El Güero Barbería', giro: 'barbería' } } });
    await emisor.avisar({ tipo: 'cita_creada', negocio_id: NEGOCIO, datos: { ...base, cita_id: '50000000-0000-4000-8000-000000000001', servicio_id: SERVICIO, monto_centavos: 15000, moneda: 'MXN' } });
    await emisor.avisar({ tipo: 'cita_cancelada', negocio_id: NEGOCIO, datos: { ...base, cita_id: '50000000-0000-4000-8000-000000000001' } });
    caida = true;
    await emisor.avisar({ tipo: 'hueco_llenado', negocio_id: NEGOCIO, datos: { ...base, hueco_id: '70000000-0000-4000-8000-000000000001', cita_id: '50000000-0000-4000-8000-000000000002', servicio_id: SERVICIO, monto_centavos: 15000, moneda: 'MXN' } });
    expect(await emisor.cola.pendientes()).toHaveLength(1);
    caida = false;
    reloj.avanzar(10 * 60_000);
    expect(await emisor.reintentarPendientes()).toBe(1);
    expect(await emisor.reintentarPendientes()).toBe(0);

    const [m] = await b.bd.consulta<Record<string, unknown>>('SELECT citas_creadas, citas_canceladas, huecos_llenados, dinero_recuperado_centavos::int AS d FROM metrica_dia');
    expect(m).toEqual({ citas_creadas: 1, citas_canceladas: 1, huecos_llenados: 1, d: 15000 });
    expect((await b.bd.consulta<{ n: number }>('SELECT count(*)::int AS n FROM evento'))[0]!.n).toBe(4);
    await b.cerrar();
  });
});
