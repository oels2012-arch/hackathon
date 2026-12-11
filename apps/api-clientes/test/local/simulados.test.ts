// Puertos simulados: programables en pruebas y sin red. Y los valores por defecto de producción.
import { describe, it, expect, vi } from 'vitest';
import { Hono } from 'hono';
import { llamarIA, Interruptor } from '../../src/base/ia';
import { alFallar, enSegundoPlano, inyectarPuertos, puertosDe, rastreo, type Entorno } from '../../src/base';
import { PUERTOS_POR_DEFECTO } from '../../src/base/puertos';
import { ArchivosEnMemoria, AvisoInternoEnMemoria, BandejaMensajes, IASimulada, RelojFijo, SegundoPlanoSimulado } from '../../src/base/simulados';
import { entorno } from '../apoyo';

const senal = () => new AbortController().signal;

describe('puertos simulados', () => {
  it('IA: respuesta fija por tarea, error programado y registro de llamadas', async () => {
    const ia = new IASimulada()
      .programarRedactar('aviso_dueno', 'Se liberó la de 4 pm')
      .programarExtraer('menu', { servicios: [{ nombre: 'Corte' }] })
      .programarRedactar('rota', new Error('caída'));
    expect(await ia.redactar({ tarea: 'aviso_dueno', prompt: 'x' }, senal())).toBe('Se liberó la de 4 pm');
    expect(await ia.extraer({ tipo: 'menu', contenido: 'foto' }, senal())).toEqual({ servicios: [{ nombre: 'Corte' }] });
    await expect(ia.redactar({ tarea: 'rota', prompt: 'x' }, senal())).rejects.toThrow('caída');
    expect(ia.llamadas.map((l) => l.metodo)).toEqual(['redactar', 'extraer', 'redactar']);
  });

  it('IA simulada detrás de llamarIA de main: un fallo programado abre el corte', async () => {
    const ia = new IASimulada().programarRedactar('t', new Error('caída'));
    const corte = new Interruptor({ umbral: 1, ahora: () => 0 });
    await expect(llamarIA((s) => ia.redactar({ tarea: 't', prompt: '' }, s), { timeoutMs: 50, corte, dormir: async () => {} }))
      .rejects.toMatchObject({ codigo: 'IA_NO_DISPONIBLE' });
    expect(ia.llamadas).toHaveLength(1); // el corte se abrió al primer fallo: no reintenta
    expect(corte.estado).toBe('abierto');
  });

  it('mensajes, archivos, aviso interno y reloj quedan en memoria', async () => {
    const bandeja = new BandejaMensajes();
    expect(await bandeja.enviar({ a: '3312345601', texto: 'hola', canal: 'whatsapp' })).toEqual({ id: 'msj-1' });
    const archivos = new ArchivosEnMemoria();
    await archivos.guardar('alta/menu.jpg', new Uint8Array([1, 2]), 'image/jpeg');
    expect(await archivos.leer('alta/menu.jpg')).toEqual({ datos: new Uint8Array([1, 2]), tipo: 'image/jpeg' });
    expect(await archivos.leer('no')).toBeNull();
    const aviso = new AvisoInternoEnMemoria();
    await aviso.avisar({ tipo: 'cita_creada', negocio_id: 'n', datos: { a: 1 } });
    expect(aviso.eventos).toEqual([{ tipo: 'cita_creada', negocio_id: 'n', datos: { a: 1 } }]);
    const reloj = new RelojFijo(new Date(0));
    reloj.avanzar(1000);
    expect(reloj.ahora().getTime()).toBe(1000);
  });
});

describe('inyección y valores por defecto', () => {
  it('sin inyectar: reloj del sistema, IA "no disponible" (503), aviso no falla', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = new Hono<Entorno>();
    a.use('*', rastreo);
    a.onError(alFallar);
    a.get('/p', async (c) => {
      const p = puertosDe(c);
      await p.avisoInterno.avisar({ tipo: 'x', negocio_id: 'n', datos: {} });
      return c.json({ reloj: p.reloj === PUERTOS_POR_DEFECTO.reloj });
    });
    a.get('/ia', async (c) => c.json(await puertosDe(c).ia.redactar({ tarea: 't', prompt: '' }, senal())));
    expect(await (await a.request('/p', {}, entorno())).json()).toEqual({ reloj: true });
    expect((await a.request('/ia', {}, entorno())).status).toBe(503);
    vi.restoreAllMocks();
  });

  it('inyectados: los usa; segundo plano corre por waitUntil', async () => {
    const reloj = new RelojFijo(new Date('2030-01-01T00:00:00Z'));
    const aviso = new AvisoInternoEnMemoria();
    const a = new Hono<Entorno>();
    a.use('*', rastreo);
    a.use('*', inyectarPuertos({ reloj, avisoInterno: aviso }));
    a.get('/p', (c) => {
      enSegundoPlano(c, 'prueba', () => puertosDe(c).avisoInterno.avisar({ tipo: 'x', negocio_id: 'n', datos: {} }));
      return c.json({ ahora: puertosDe(c).reloj.ahora().toISOString() });
    });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const ec = new SegundoPlanoSimulado();
    expect(await (await a.request('/p', {}, entorno(), ec)).json()).toEqual({ ahora: '2030-01-01T00:00:00.000Z' });
    await ec.esperar();
    expect(aviso.eventos).toHaveLength(1);
    vi.restoreAllMocks();
  });
});
