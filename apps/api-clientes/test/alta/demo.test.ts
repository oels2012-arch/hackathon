// Demo de punta a punta (T-021 R33, criterio de término): "El Güero" se da de alta SOLO con las 4 herramientas del
// asistente (como lo haría la voz) + avanzar/publicar de la pantalla → sube la foto de su lista → el Lector propone
// Corte $150, Barba $100, Corte + barba $220 → se pregunta solo lo que falta → publica → su página pública muestra los
// servicios y un cliente reserva (T-020). IA simulada solo para leer la foto; preguntar y entender no usan IA.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  CitaCreadaEsquema, NegocioPublicoEsquema, PedirArchivoEsquema, PublicadoAltaEsquema, SiguienteAltaEsquema, type SiguienteAlta,
} from '@deskathon/shared';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { crearMundo, Dueno, fotoJpg, post, type Mundo } from './mundo';

let b: BaseLocal;
let m: Mundo;
beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  b = await crearBaseLocal();
  m = await crearMundo({ b });
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});

const ZONA = 'America/Mexico_City';
const dia = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date(Date.now() + n * 864e5));
const esDomingo = (n: number) => new Date(`${dia(n)}T12:00:00Z`).getUTCDay() === 0;
const D = esDomingo(8) ? 9 : 8;
const a = (n: number, hhmm: string) => new Date(`${dia(n)}T${hhmm}:00-06:00`).toISOString();

/** Lo que el dueño contesta (por voz) a cada pregunta que no es un simple "sí". */
const DURACION: Record<string, number> = { 'Corte': 30, 'Barba': 30, 'Corte + barba': 60 };
function respuesta(s: SiguienteAlta): Record<string, unknown> {
  const base = s.responder_con!.base;
  if (s.faltante!.tipo === 'confirmar') return base; // "sí, así está bien"
  switch (s.faltante!.campo) {
    case 'personas': return { ...base, personas: base.nombre === 'Barba' ? ['Beto'] : ['Todos'] };
    case 'duracion_min': return { ...base, duracion_min: DURACION[String(base.nombre)] };
    case 'horario': return { ...base, dias: [1, 2, 3, 4, 5, 6], abre: '10:00', cierra: '20:00' };
    default: throw new Error(`pregunta no esperada: ${s.faltante!.campo}`);
  }
}

describe('demo El Güero: alta platicada → publicado → acepta reservas', () => {
  it('de punta a punta', async () => {
    const d = new Dueno(m);
    const inicio = await d.empezar('El Güero', 'barberia');
    expect(inicio.negocio.slug).toBe('el-guero');

    // 1. El asistente pide la lista de precios y el dueño sube la foto: el Lector solo propone.
    const pide = PedirArchivoEsquema.parse(await d.ok('/alta/pedir-archivo', { que: 'precios' }));
    expect(pide.mensaje).toMatch(/servicios/);
    expect((await d.subir('lista-precios-el-guero.jpg', fotoJpg())).status).toBe(201);

    // 2. El asistente sigue la regla de siguiente_pregunta hasta publicar; anota lo que pregunta.
    const preguntas: string[] = [];
    for (let i = 0; i < 40; i++) {
      const s = SiguienteAltaEsquema.parse(await (await d.get('/alta/siguiente')).json());
      if (s.accion === 'publicado') break;
      if (s.accion === 'publicar') { await d.ok('/alta/publicar'); continue; }
      if (s.accion === 'avanzar') {
        if (s.paso === 'clientes') await d.ok('/alta/saltar');
        else await d.ok('/alta/avanzar');
        if (s.paso === 'negocio') expect((await d.avance()).paso).toBe('equipo');
        continue;
      }
      preguntas.push(s.pregunta!.pregunta);
      if (s.paso === 'equipo' && s.faltante!.campo === 'personas') {
        await d.guardar('persona', { nombre: 'Beto' }, { canal: 'voz' });
        await d.guardar('persona', { nombre: 'Toño' }, { canal: 'voz' });
        continue;
      }
      const r = s.responder_con!;
      expect(r.herramienta).toBe('guardar_dato');
      await d.guardar(r.campo!, respuesta(s), { canal: 'voz' });
    }

    // Solo preguntó lo que la foto no traía: confirmar (primero el dudoso), duración, quién y horarios.
    expect(preguntas[0]).toMatch(/barberos/);
    expect(preguntas[1]).toBe('¿Confirmo el servicio "Corte + barba" ($220)?');
    expect(preguntas.filter((p) => /cuánto cuesta/i.test(p))).toEqual([]);
    expect(preguntas.filter((p) => /Cuánto dura/.test(p))).toHaveLength(3);
    expect(preguntas.some((p) => /Quién hace "Barba"/.test(p))).toBe(true);
    expect(preguntas.filter((p) => /Qué días/.test(p))).toHaveLength(2);
    expect(preguntas.at(-1)).toMatch(/Voy a decirles "clientes".*"barberos"/);

    // 3. Publicado: la liga funciona, con los precios de la foto y quién hace qué.
    const fin = await d.avance();
    expect(fin.paso).toBe('publicado');
    const pub = PublicadoAltaEsquema.parse(await d.ok('/alta/publicar'));
    expect(pub.liga).toBe('/negocios/el-guero');
    const n = NegocioPublicoEsquema.parse(await (await m.pedir(pub.liga)).json());
    expect(n.negocio).toMatchObject({ nombre: 'El Güero', giro: 'Barbería', vocabulario: { personas: 'barberos' } });
    expect(n.servicios.map((s) => [s.nombre, s.precio_centavos, s.duracion_min])).toEqual([
      ['Barba', 10000, 30], ['Corte', 15000, 30], ['Corte + barba', 22000, 60],
    ]);
    const beto = n.personas.find((p) => p.nombre === 'Beto')!;
    const tono = n.personas.find((p) => p.nombre === 'Toño')!;
    const barba = n.servicios.find((s) => s.nombre === 'Barba')!;
    const corte = n.servicios.find((s) => s.nombre === 'Corte')!;
    expect(n.persona_servicio.filter((x) => x.servicio_id === barba.id).map((x) => x.persona_id)).toEqual([beto.id]);
    expect(n.horarios).toHaveLength(12); // 2 barberos × lunes a sábado

    // 4. Un cliente aparta con Toño (T-020).
    const r = await m.pedir(`${pub.liga}/citas`, post({ servicio_id: corte.id, persona_id: tono.id, inicio: a(D, '11:00'), nombre: 'Cliente Demo', telefono: '3398765432' }));
    expect(r.status).toBe(201);
    expect(CitaCreadaEsquema.parse(await r.json()).cita).toMatchObject({ persona: { nombre: 'Toño' }, servicio: { nombre: 'Corte' }, precio_centavos: 15000 });

    // 5. IA: una sola llamada (leer la foto). Interno se enteró del negocio nuevo.
    expect(m.p.ia.llamadas.map((x) => x.metodo)).toEqual(['extraer']);
    await m.ec.esperar();
    expect(m.p.avisoInterno.eventos.filter((e) => e.tipo === 'negocio_nuevo')).toEqual([
      { tipo: 'negocio_nuevo', negocio_id: inicio.negocio.id, datos: { negocio: { slug: 'el-guero', nombre: 'El Güero', giro: 'Barbería' } } },
    ]);
  });
});
