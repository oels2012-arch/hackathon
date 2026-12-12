// T-060 tareas 12–13: el emisor firma con el contrato, reintenta, deja en cola y entrega una sola vez (R3, R4).
import { describe, it, expect } from 'vitest';
import { AvisoEvento, CABECERA_EVENTO, CABECERA_FIRMA, CABECERA_MARCA, marcaVigente, verificar } from '@deskathon/shared';
import { EmisorAviso, ColaAvisosEnMemoria, transporteLocal, transporteFetch, type EventoInterno, type PeticionAviso, type Transporte } from '../src/base/aviso';

/** Reloj de prueba que se mueve a mano. */
class RelojFijo {
  private ms: number;
  constructor(inicio: Date) { this.ms = inicio.getTime(); }
  ahora(): Date { return new Date(this.ms); }
  avanzar(ms: number): void { this.ms += ms; }
}

const SECRETO = 'secreto-aviso-de-prueba-solo-tests-0123456789';
const NEGOCIO = '10010000-0000-4000-8000-000000000001';
const SERVICIO = '60010000-0000-4000-8000-000000000001';
const CITA = '50010000-0000-4000-8000-000000000001';

const citaCreada = (extra: Record<string, unknown> = {}): EventoInterno => ({
  tipo: 'cita_creada', negocio_id: NEGOCIO,
  datos: { cita_id: CITA, servicio_id: SERVICIO, monto_centavos: 15000, moneda: 'MXN', dia: '2026-12-11', ...extra },
});

/** "Interna" falsa que valida de verdad firma, marca y evento con shared, y cuenta lo recibido una sola vez por evento_id. */
function internaFalsa(reloj: RelojFijo, fallas: number[] = []) {
  const recibidos = new Map<string, unknown>();
  const llamadas: PeticionAviso[] = [];
  const transporte: Transporte = async (p) => {
    llamadas.push(p);
    const estado = fallas.shift();
    if (estado === -1) throw new Error('red caída');
    if (estado) return { status: estado };
    const h = p.cabeceras;
    if (!(await verificar(SECRETO, h[CABECERA_MARCA]!, p.cuerpo, h[CABECERA_FIRMA]!))) return { status: 401 };
    if (!marcaVigente(h[CABECERA_MARCA]!, reloj.ahora())) return { status: 401 };
    const a = AvisoEvento.parse(JSON.parse(p.cuerpo));
    expect(h[CABECERA_EVENTO]).toBe(a.evento_id);
    recibidos.set(a.evento_id, a); // idempotente, como interna
    return { status: 200 };
  };
  return { transporte, recibidos, llamadas };
}
const crear = (op: Partial<ConstructorParameters<typeof EmisorAviso>[0]> & { reloj: RelojFijo }) =>
  new EmisorAviso({ secreto: SECRETO, esperar: async () => {}, azar: () => 0.5, registrar: () => {}, ...op });

describe('EmisorAviso', () => {
  it('firma un aviso válido que la verificación compartida acepta', async () => {
    const reloj = new RelojFijo(new Date('2026-12-11T18:00:00Z'));
    const i = internaFalsa(reloj);
    await crear({ reloj, transporte: i.transporte }).avisar(citaCreada());
    expect(i.llamadas).toHaveLength(1);
    expect(i.recibidos.size).toBe(1);
    expect([...i.recibidos.values()][0]).toMatchObject({ tipo: 'cita_creada', negocio_id: NEGOCIO, monto_centavos: 15000, dia: '2026-12-11' });
  });
  it('traduce negocio_nuevo del puerto a negocio_registrado del contrato', async () => {
    const reloj = new RelojFijo(new Date('2026-12-11T18:00:00Z'));
    const i = internaFalsa(reloj);
    await crear({ reloj, transporte: i.transporte }).avisar({ tipo: 'negocio_nuevo', negocio_id: NEGOCIO, datos: { negocio: { slug: 'el-guero', nombre: 'El Güero', giro: 'barbería' } } });
    expect([...i.recibidos.values()][0]).toMatchObject({ tipo: 'negocio_registrado', negocio: { slug: 'el-guero' } });
  });
  it('sin transporte (local sin interna): no hace nada y no falla', async () => {
    const reloj = new RelojFijo(new Date());
    const e = crear({ reloj });
    await expect(e.avisar(citaCreada())).resolves.toBeUndefined();
    expect(await e.cola.pendientes()).toEqual([]);
    expect(await e.reintentarPendientes()).toBe(0);
  });
  it('R14: un dato personal en el aviso NO se envía y no rompe (ni se repite el valor en el registro)', async () => {
    const reloj = new RelojFijo(new Date('2026-12-11T18:00:00Z'));
    const i = internaFalsa(reloj);
    const log: unknown[] = [];
    const e = crear({ reloj, transporte: i.transporte, registrar: (ev, d) => log.push({ ev, d }) });
    await expect(e.avisar(citaCreada({ cliente_nombre: 'Carlos Pérez', telefono: '3312345601' }))).resolves.toBeUndefined();
    expect(i.llamadas).toHaveLength(0);
    expect(JSON.stringify(log)).toContain('aviso_no_valido');
    expect(JSON.stringify(log)).not.toMatch(/Carlos|3312345601/);
  });
  it('R4: reintenta con espera creciente (3 intentos) y entrega si el 3.º funciona', async () => {
    const reloj = new RelojFijo(new Date('2026-12-11T18:00:00Z'));
    const i = internaFalsa(reloj, [503, -1]);
    const esperas: number[] = [];
    const e = crear({ reloj, transporte: i.transporte, esperar: async (ms) => { esperas.push(ms); }, azar: () => 0.5 });
    await e.avisar(citaCreada());
    expect(i.llamadas).toHaveLength(3);
    expect(i.recibidos.size).toBe(1);
    expect(esperas).toEqual([200, 400]);
    expect(await e.cola.pendientes()).toEqual([]);
  });
  it('interna caída: tras 3 intentos queda en la cola; al volver, se entrega UNA vez y la cola se vacía', async () => {
    const reloj = new RelojFijo(new Date('2026-12-11T18:00:00Z'));
    const i = internaFalsa(reloj, [-1, -1, -1]);
    const e = crear({ reloj, transporte: i.transporte, cola: new ColaAvisosEnMemoria() });
    await e.avisar(citaCreada()); // no lanza: reservar sigue
    expect(i.recibidos.size).toBe(0);
    expect(await e.cola.pendientes()).toHaveLength(1);
    // pasan 20 min: la marca vieja no sirve, por eso se firma de nuevo en cada envío
    reloj.avanzar(20 * 60_000);
    expect(await e.reintentarPendientes()).toBe(1);
    expect(i.recibidos.size).toBe(1);
    expect(await e.cola.pendientes()).toEqual([]);
    expect(await e.reintentarPendientes()).toBe(0);
    expect(i.llamadas).toHaveLength(4);
  });
  it('si el aviso llegó pero la respuesta se perdió, el reintento no duplica (mismo evento_id)', async () => {
    const reloj = new RelojFijo(new Date('2026-12-11T18:00:00Z'));
    const i = internaFalsa(reloj);
    const e = crear({ reloj, transporte: i.transporte });
    await e.avisar(citaCreada());
    const [{ cuerpo, evento_id }] = [{ cuerpo: i.llamadas[0]!.cuerpo, evento_id: i.llamadas[0]!.cabeceras[CABECERA_EVENTO]! }];
    await e.cola.guardar({ evento_id, cuerpo });
    await e.reintentarPendientes();
    expect(i.recibidos.size).toBe(1);
  });
  it('un rechazo 4xx (401, 422) no se reintenta ni se encola', async () => {
    const reloj = new RelojFijo(new Date('2026-12-11T18:00:00Z'));
    const i = internaFalsa(reloj, [401]);
    const e = crear({ reloj, transporte: i.transporte });
    await e.avisar(citaCreada());
    expect(i.llamadas).toHaveLength(1);
    expect(await e.cola.pendientes()).toEqual([]);
  });
  it('transporteLocal y transporteFetch arman la petición correcta', async () => {
    const vistas: { ruta: string; init: RequestInit }[] = [];
    const t = transporteLocal({ request: (ruta, init) => { vistas.push({ ruta, init }); return new Response('{}', { status: 200 }); } }, 'rastreo-123456');
    expect(await t({ cuerpo: '{}', cabeceras: { a: 'b' } })).toEqual({ status: 200 });
    expect(vistas[0]).toMatchObject({ ruta: '/avisos', init: { method: 'POST', body: '{}' } });
    let url = '';
    const f = transporteFetch('https://interna.example/', (async (u: string) => { url = u; return new Response('', { status: 201 }); }) as unknown as typeof fetch);
    expect(await f({ cuerpo: '{}', cabeceras: {} })).toEqual({ status: 201 });
    expect(url).toBe('https://interna.example/avisos');
  });
});
