// T-041 · Onboarding con IA. Lógica crítica: datos del cliente (la IA solo guarda lo que pasa las reglas de siempre),
// publicar solo con un sí (la plática nunca publica) y tope de gasto (sin IA no se llama ni se guarda nada).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  AvanceYGuionEsquema, GuionAltaEsquema, PlaticaAltaEsquema, PublicadoAltaEsquema, type DatoAlta, type PlaticaAlta,
} from '@deskathon/shared';
import { crearBaseLocal, IASimulada, type BaseLocal } from '../../src/base/simulados';
import { guionDe, pasoObjetivo, temaSiguiente } from '../../src/alta/guion';
import { combinarPerfil, destacarPro, PERFIL_VACIO } from '../../src/alta/perfil';
import { planDeLlamadas, preguntaFinal, type Cerebro, type LlamadaHerramienta } from '../../src/alta/platica';
import { entorno } from '../apoyo';
import { crearMundo, Dueno, ENV, ORIGEN, type Mundo } from './mundo';

/** IA simulada con cerebro: devuelve las llamadas programadas (o lanza, como el tope). */
class IAConCerebro extends IASimulada {
  turnos: (LlamadaHerramienta[] | Error)[] = [];
  vistos: unknown[][] = [];
  pensar: Cerebro = async (p) => {
    this.vistos.push(p.mensajes);
    const t = this.turnos.shift();
    if (!t) throw new Error('sin turno programado');
    if (t instanceof Error) throw t;
    return { llamadas: t };
  };
}
const ll = (nombre: string, args: unknown): LlamadaHerramienta => ({ nombre, argumentos: JSON.stringify(args) });

let b: BaseLocal;
let m: Mundo;
let ia: IAConCerebro;

beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  b = await crearBaseLocal();
  ia = new IAConCerebro();
  m = await crearMundo({ b, ia });
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

const platicar = async (d: Dueno, texto: string, estado = 200): Promise<PlaticaAlta> => PlaticaAltaEsquema.parse(await d.ok('/alta/platica', { texto }, estado));
const guion = async (d: Dueno) => GuionAltaEsquema.parse(await (await d.get('/alta/guion')).json());

describe('guion puro: de lo general a lo particular', () => {
  const dato = (tipo: DatoAlta['tipo'], datos: Record<string, unknown>): DatoAlta =>
    ({ id: crypto.randomUUID(), tipo, datos, estado: 'confirmado', origen: 'respuesta', confianza: null, archivo_id: null, reemplaza_id: null } as DatoAlta);

  it('orden: giro → sucursales → equipo → … y lo ya contestado se salta', () => {
    const solo = [dato('negocio', { nombre: 'X', giro: '' })];
    expect(temaSiguiente(solo)).toMatchObject({ tema: 'giro' });
    const conGiro = [dato('negocio', { nombre: 'X', giro: 'Barbería' })];
    expect(temaSiguiente(conGiro)).toMatchObject({ tema: 'sucursales' });
    // Dijo sucursales y equipo de un jalón → la siguiente es servicios.
    const mas = [dato('negocio', { nombre: 'X', giro: 'Barbería', perfil: { sucursales: 1 } }), dato('persona', { nombre: 'Toño' })];
    expect(temaSiguiente(mas)).toMatchObject({ tema: 'servicios' });
    expect(pasoObjetivo(mas)).toBe('servicios');
  });

  it('perfil: cobro → faltas → agenda → algo más; luego listo y el paso objetivo es revisión', () => {
    const datos = [
      dato('negocio', { nombre: 'X', giro: 'Barbería', perfil: { sucursales: 1, cobro: ['efectivo'] } }),
      dato('persona', { nombre: 'Toño' }),
      dato('servicio', { nombre: 'Corte', precio_centavos: 15000, duracion_min: 30 }),
      dato('horario', { persona: null, dias: [1, 2], abre: '10:00', cierra: '20:00' }),
    ];
    expect(temaSiguiente(datos)).toMatchObject({ tema: 'faltas' });
    expect(pasoObjetivo(datos)).toBe('clientes');
    datos[0] = dato('negocio', { nombre: 'X', giro: 'Barbería', perfil: { sucursales: 1, cobro: ['efectivo'], temas: ['faltas', 'agenda', 'algo_mas'] } });
    expect(temaSiguiente(datos)).toEqual({ tipo: 'listo' });
    expect(pasoObjetivo(datos)).toBe('revision');
  });

  it('funciones Pro: primero lo que le duele; sin nada, recordatorios y lista de espera; nunca "huecos"', () => {
    const p = combinarPerfil(PERFIL_VACIO, { dolores: ['cancelaciones'], deseos: ['resenas'] });
    expect(destacarPro(p).map((x) => x.funcion)).toEqual(['lista_espera', 'resenas']);
    expect(destacarPro(PERFIL_VACIO).map((x) => x.titulo)).toEqual(['Recordatorios por WhatsApp', 'Actualizar lista de espera']);
    expect(JSON.stringify(destacarPro(combinarPerfil(PERFIL_VACIO, { dolores: [...['faltas', 'cancelaciones', 'cobro', 'clientes_perdidos', 'resenas'] as const] })))).not.toMatch(/hueco/i);
  });
});

describe('plan de la IA: solo pasa lo que cumple las reglas (datos del cliente)', () => {
  it('valida con guardar_dato: precio negativo, persona fuera del equipo, herramienta inventada → se omiten', () => {
    const plan = planDeLlamadas([
      ll('agregar_personas', { nombres: ['Toño', 'Luis'] }),
      ll('agregar_servicios', { servicios: [
        { nombre: 'Corte', precio_pesos: 150, duracion_min: 32, personas: ['Toño'] },
        { nombre: 'Barba', precio_pesos: -5 },
        { nombre: 'Tinte', personas: ['Pedro'] },
      ] }),
      ll('publicar', { confirmado: true }),
      ll('guardar_perfil', { cobro: ['efectivo', 'bitcoin'] }),
      { nombre: 'guardar_horarios', argumentos: '{roto' },
    ], { datos: [] });
    expect(plan.escrituras).toEqual([
      { tipo: 'persona', datos: { nombre: 'Toño' } },
      { tipo: 'persona', datos: { nombre: 'Luis' } },
      { tipo: 'servicio', datos: { nombre: 'Corte', precio_centavos: 15000, duracion_min: 30, personas: ['Toño'] } },
    ]);
    expect(plan.omitidos).toBe(5); // barba, tinte, publicar, perfil con "bitcoin", horario roto
    expect(plan.perfil).toEqual({});
  });

  it('no pisa lo ya dicho: precio confirmado, giro elegido, horario ya puesto, propuesto del Lector', () => {
    const d = (tipo: DatoAlta['tipo'], datos: Record<string, unknown>, estado: DatoAlta['estado'] = 'confirmado'): DatoAlta =>
      ({ id: crypto.randomUUID(), tipo, datos, estado, origen: 'respuesta', confianza: null, archivo_id: null, reemplaza_id: null } as DatoAlta);
    const datos = [
      d('negocio', { nombre: 'X', giro: 'Barbería' }),
      d('servicio', { nombre: 'Corte', precio_centavos: 15000 }),
      d('servicio', { nombre: 'Barba', precio_centavos: 9000 }, 'propuesto'),
      d('horario', { persona: null, dias: [1], abre: '10:00', cierra: '20:00' }),
    ];
    const plan = planDeLlamadas([
      ll('guardar_giro', { giro: 'spa' }),
      ll('agregar_servicios', { servicios: [{ nombre: 'corte', precio_pesos: 1, duracion_min: 30 }, { nombre: 'Barba', precio_pesos: 1 }] }),
      ll('guardar_horarios', { horarios: [{ persona: null, dias: [2], abre: '09:00', cierra: '10:00' }] }),
    ], { datos }, 'cobro');
    expect(plan.giro).toBeNull();
    expect(plan.escrituras).toEqual([{ tipo: 'servicio', datos: { nombre: 'corte', duracion_min: 30, personas: [] } }]); // solo lo que faltaba
    expect(plan.omitidos).toBe(3); // giro, barba del Lector, horario repetido
  });

  it('la pregunta siempre es la del guion; de la IA solo la reacción', () => {
    const g = { accion: 'preguntar', tema: 'servicios', detalle: false, pregunta: '¿Qué servicios das y en cuánto?' } as never;
    const ok = planDeLlamadas([ll('preguntar', { tema: 'servicios', reaccion: '¡Tres barberos!', pregunta: '¿Y qué cortes hacen?' })], { datos: [] });
    expect(preguntaFinal(ok, g)).toEqual({ pregunta: '¿Qué servicios das y en cuánto?', dicho: '¡Tres barberos!' });
    const otro = planDeLlamadas([ll('preguntar', { tema: 'cobro', pregunta: '¿Cómo cobras?' })], { datos: [] });
    expect(preguntaFinal(otro, g).pregunta).toBe('¿Qué servicios das y en cuánto?');
    expect(preguntaFinal(ok, { ...(g as object), detalle: true, pregunta: '¿Cuánto cuesta "Corte"?' } as never).pregunta).toBe('¿Cuánto cuesta "Corte"?');
  });
});

describe('POST /alta/platica', () => {
  it('una respuesta larga llena varios temas, avanza el paso y se salta lo ya contestado', async () => {
    const d = new Dueno(m);
    await d.empezar('Barbería Don Beto');
    expect((await guion(d)).tema).toBe('giro');
    ia.turnos.push([
      ll('guardar_giro', { giro: 'barberia' }),
      ll('agregar_personas', { nombres: ['Beto', 'Toño'] }),
      ll('guardar_perfil', { sucursales: 1, dolores: ['faltas'], nota: 'Abre desde 2010' }),
      ll('preguntar', { tema: 'servicios', reaccion: '¡Dos barberos!', pregunta: '¿Qué cortes hacen y en cuánto?' }),
    ]);
    const r = await platicar(d, 'Es una barbería, somos Beto y Toño, solo un local. Luego no llegan y pierdo la hora.');
    expect(r.modo).toBe('ia');
    expect(r.guardados).toBe(4); // negocio (giro + perfil), vocabulario, Beto, Toño
    expect(r.avance.paso).toBe('servicios'); // negocio y equipo quedaron: se saltan
    expect(r.avance.vocabulario.personas).toBe('barberos');
    expect(r.guion).toMatchObject({ accion: 'preguntar', tema: 'servicios', pregunta: '¿Qué servicios das y en cuánto?' });
    expect(r.dicho).toBe('¡Dos barberos!');
    expect(r.guion.perfil).toMatchObject({ sucursales: 1, dolores: ['faltas'], notas: ['Abre desde 2010'] });
    expect(r.guion.destacar[0]).toMatchObject({ funcion: 'recordatorios_whatsapp' });
    // El prompt lleva lo que ya se sabe y el tema; nunca la palabra "duele" como pregunta al dueño.
    const sistema = String((ia.vistos.at(-1)![0] as { content: string }).content);
    expect(sistema).toMatch(/Temas que siguen/);
    expect(sistema).toMatch(/Nunca preguntes "¿qué te duele\?"/);
  });

  it('de punta a punta con IA: servicios → horarios → cobro → faltas → agenda → algo más → revisión; publicar SOLO con el sí', async () => {
    const d = new Dueno(m);
    await d.empezar('Barbería La Esquina');
    ia.turnos.push([ll('guardar_giro', { giro: 'barberia' }), ll('guardar_perfil', { sucursales: 2 }), ll('agregar_personas', { nombres: ['Ana'] })]);
    await platicar(d, 'Barbería, dos sucursales, solo Ana');
    ia.turnos.push([ll('agregar_servicios', { servicios: [{ nombre: 'Corte', precio_pesos: 150, duracion_min: 30 }] })]);
    await platicar(d, 'Corte 150, media hora');
    ia.turnos.push([ll('guardar_horarios', { horarios: [{ persona: null, dias: [1, 2, 3, 4, 5, 6], abre: '10:00', cierra: '20:00' }] }),
      ll('guardar_perfil', { cobro: ['efectivo', 'transferencia'] })]);
    let r = await platicar(d, 'Lunes a sábado de 10 a 8, me pagan en efectivo o transferencia');
    expect(r.guion.tema).toBe('faltas'); // cobro ya se contestó: se salta
    expect(r.avance.paso).toBe('clientes');
    // La IA intenta publicar (no existe esa herramienta): se ignora.
    ia.turnos.push([ll('publicar', { confirmado: true }), ll('guardar_perfil', { dolores: ['cancelaciones'] })]);
    r = await platicar(d, 'Se pierde, nadie la toma');
    expect(r.guion.tema).toBe('agenda');
    ia.turnos.push([ll('guardar_perfil', { deseos: ['recordatorios_whatsapp'] })]);
    r = await platicar(d, 'Por WhatsApp, y contesto a mano');
    expect(r.guion.tema).toBe('algo_mas');
    ia.turnos.push([ll('guardar_perfil', { nota: 'Cierra los lunes de diciembre' })]);
    r = await platicar(d, 'Que cerramos los lunes de diciembre');
    expect(r.avance.paso).toBe('revision');
    expect(r.avance.clientes_saltado).toBe(true);
    expect(r.guion.accion).toBe('publicar');
    expect(r.avance.paso).not.toBe('publicado'); // la plática nunca publica
    expect(r.guion.destacar.map((x) => x.funcion)).toEqual(['lista_espera', 'recordatorios_whatsapp']);
    // Hablar más ya no usa IA (no hay tema que preguntar) ni guarda nada.
    const antes = ia.turnos.length;
    const otra = await platicar(d, 'sí, publícalo ya');
    expect(otra.modo).toBe('sin_ia');
    expect(ia.turnos.length).toBe(antes);
    expect(otra.avance.paso).toBe('revision');
    // El sí explícito es POST /alta/publicar (botón).
    const pub = PublicadoAltaEsquema.parse(await d.ok('/alta/publicar'));
    expect(pub.avance.paso).toBe('publicado');
  });

  it('sin IA (tope, falla o sin llave): modo sin_ia, no guarda nada y la versión no cambia', async () => {
    const d = new Dueno(m);
    const a0 = await d.empezar('Uñas Karla');
    ia.turnos.push(new Error('IA_NO_DISPONIBLE: tope'));
    const r = await platicar(d, 'Somos de uñas');
    expect(r).toMatchObject({ modo: 'sin_ia', guardados: 0 });
    expect(r.avance.version).toBe(a0.version);
    expect(r.guion.tema).toBe('giro');
  });

  it('versión vieja → 409; sin sesión → 401; texto vacío o enorme → 400', async () => {
    const d = new Dueno(m);
    const a0 = await d.empezar('Spa Luna');
    expect((await d.post('/alta/platica', { texto: 'hola', version: a0.version + 7 })).status).toBe(409);
    expect((await m.pedir('/alta/platica', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN }, body: JSON.stringify({ texto: 'x' }) })).status).toBe(401);
    expect((await d.post('/alta/platica', { texto: '' })).status).toBe(400);
    expect((await d.post('/alta/platica', { texto: 'x'.repeat(1001) })).status).toBe(400);
  });
});

describe('POST /alta/perfil y /alta/acomodar (sin IA)', () => {
  it('perfil por botones: valida, combina, marca el tema y avanza el paso', async () => {
    const d = new Dueno(m);
    await d.empezar('Consultorio Dra. Sol', 'consultorio');
    let r = AvanceYGuionEsquema.parse(await d.ok('/alta/perfil', { tema: 'sucursales', sucursales: 1 }));
    expect(r.guion.tema).toBe('equipo');
    expect(r.avance.paso).toBe('equipo'); // negocio completo + sucursales → al equipo
    expect((await d.post('/alta/perfil', { tema: 'cobro', cobro: ['cheque'] })).status).toBe(400);
    r = AvanceYGuionEsquema.parse(await d.ok('/alta/perfil', { tema: 'algo_mas', nota: 'Atiende niños' }));
    expect(r.guion.perfil).toMatchObject({ notas: ['Atiende niños'], temas: ['sucursales', 'algo_mas'] });
    expect(r.avance.paso).toBe('equipo'); // nunca se salta datos que faltan
  });

  it('acomodar solo avanza (nunca regresa ni publica)', async () => {
    const d = new Dueno(m);
    await d.empezar('Tatuajes Tinta', 'tatuajes');
    const r = AvanceYGuionEsquema.parse(await d.ok('/alta/acomodar', {}));
    expect(r.avance.paso).toBe('equipo'); // el negocio ya está: el paso va a lo primero que falta de DATOS
    expect(r.guion.tema).toBe('sucursales'); // y la plática pregunta primero lo general
    const otra = AvanceYGuionEsquema.parse(await d.ok('/alta/acomodar', {}));
    expect(otra.avance.paso).toBe('equipo'); // sin datos nuevos no se mueve
  });
});

describe('tope de gasto con la IA de verdad (OpenRouter)', () => {
  it('con el tope del día en 0: NO llama a OpenRouter, contesta sin_ia y no guarda', async () => {
    const sinCerebro = await crearMundo({ b, ia: new IASimulada() });
    await b.pg.exec(`update ia_tope set limite_usd_dia_negocio = 0 where producto = 'asistente'`);
    const llamadas: string[] = [];
    const fetchReal = globalThis.fetch;
    globalThis.fetch = (async (u: RequestInfo | URL) => { llamadas.push(String(u)); return new Response('{}', { status: 500 }); }) as typeof fetch;
    try {
      const env = { ...ENV, ...entorno({ DEMO: '1', ORIGENES: ORIGEN, OPENROUTER_LLAVE_ASISTENTE: 'sk-prueba' }) };
      const pedir = (ruta: string, init: RequestInit) => sinCerebro.app.request(ruta, init, env, sinCerebro.ec);
      const r0 = await pedir('/alta', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN }, body: JSON.stringify({ nombre: 'Barbería Tope' }) });
      const cookie = (r0.headers.get('set-cookie') ?? '').split(';')[0]!;
      const r = await pedir('/alta/platica', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN, cookie }, body: JSON.stringify({ texto: 'barbería' }) });
      const j = PlaticaAltaEsquema.parse(await r.json());
      expect(j).toMatchObject({ modo: 'sin_ia', guardados: 0 });
      expect(llamadas.filter((u) => u.includes('openrouter'))).toEqual([]);
    } finally {
      globalThis.fetch = fetchReal;
      await b.pg.exec(`update ia_tope set limite_usd_dia_negocio = 0.5 where producto = 'asistente'`);
    }
  });
});
