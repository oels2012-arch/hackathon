/** T-056 · Onboarding conducido por la IA: las herramientas guardan en el estado, terminar abre el panel, caída al respaldo. */
import { describe, expect, it, vi } from 'vitest';
import { TiendaPendientes } from '../src/pendientes/estado';
import { abrirConRespaldo, faltan, herramientasAlta, primeraSinContestar, promptAlta, queSigue, saludoAlta } from '../src/pendientes/altaIA';
import { preguntasAlta } from '../src/pendientes/preguntas';
import { palabras } from '../src/palabras';

const v = palabras();
const P = preguntasAlta(v);
const nueva = () => new TiendaPendientes('t056', null);
const manos = () => ({ pedirArchivo: vi.fn(), terminar: vi.fn(), alGuardar: vi.fn() });

describe('herramientas del modo alta', () => {
  it('guardar_respuesta guarda texto libre y dice qué sigue', async () => {
    const t = nueva(); const m = manos();
    const h = herramientasAlta(t, P, m);
    const r = await h.guardar_respuesta({ id: 'horario', valor: 'de 10 a 8' });
    expect(t.estado.respuestas.horario).toBe('de 10 a 8');
    expect(m.alGuardar).toHaveBeenCalledWith(expect.objectContaining({ id: 'horario' }), 'de 10 a 8');
    expect(r).toContain('Sigue: dias');
  });

  it('varias opciones a la vez: normaliza contra la lista y entiende rangos', async () => {
    const t = nueva();
    const h = herramientasAlta(t, P, manos());
    await h.guardar_respuesta({ id: 'dias', valores: ['lunes', 'martes', 'miércoles', 'jueves', 'viernes'] });
    expect(t.estado.multiples?.dias).toEqual(['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']);
    await h.guardar_respuesta({ id: 'cobro', valor: 'efectivo y tarjeta' });
    expect(t.estado.multiples?.cobro).toEqual(['Efectivo', 'Tarjeta']);
    const t2 = nueva();
    await herramientasAlta(t2, P, manos()).guardar_respuesta({ id: 'dias', valor: 'de lunes a sábado' });
    expect(t2.estado.multiples?.dias).toHaveLength(6);
  });

  it('para_despues lo deja pendiente y la IA ya no lo ve en lo que falta', async () => {
    const t = nueva(); const dejadas = new Set<string>();
    const h = herramientasAlta(t, P, manos(), dejadas);
    const r = await h.para_despues({ id: 'dias' });
    expect(t.estado.saltadas).toContain('dias');
    expect(faltan(t, P, dejadas).map((p) => p.id)).not.toContain('dias');
    expect(r).toContain('Sigue: horario');
  });

  it('pedir_archivo abre la ventana solo para preguntas de archivo', async () => {
    const t = nueva(); const m = manos();
    const h = herramientasAlta(t, P, m);
    await h.pedir_archivo({ id: 'logo' });
    expect(m.pedirArchivo).toHaveBeenCalledWith(expect.objectContaining({ id: 'logo' }));
    expect(await h.pedir_archivo({ id: 'horario' })).toContain('no es archivo');
    expect(await h.guardar_respuesta({ id: 'logo', valor: 'x' })).toContain('pedir_archivo');
    expect(t.estado.respuestas.logo).toBeUndefined();
  });

  it('ids desconocidos o respuestas vacías no guardan nada ni truenan', async () => {
    const t = nueva();
    const h = herramientasAlta(t, P, manos());
    expect(await h.guardar_respuesta({ id: 'inventado', valor: 'x' })).toContain('no existe');
    expect(await h.guardar_respuesta({ id: 'horario' })).toContain('No llegó');
    expect(await h.guardar_respuesta()).toContain('no existe');
    expect(t.estado.respuestas).toEqual({});
  });

  it('terminar cierra y abre el panel', async () => {
    const m = manos();
    const r = await herramientasAlta(nueva(), P, m).terminar();
    expect(m.terminar).toHaveBeenCalledTimes(1);
    expect(r).toContain('No digas nada más');
  });

  it('cuando ya no falta nada, la herramienta le pide despedirse y terminar', () => {
    expect(queSigue([])).toContain('terminar');
  });
});

describe('prompt y saludo', () => {
  it('el prompt lista solo lo que falta, en orden, con el vocabulario', () => {
    const p = promptAlta(v, P.slice(1));
    expect(p).not.toContain('- dias:');
    expect(p.indexOf('- horario:')).toBeLessThan(p.indexOf('- logo:'));
    expect(p).toContain(v.clientes);
    expect(p).toContain('sigues ahí');
  });
  it('el saludo es corto y ya pregunta lo primero', () => {
    const s = saludoAlta(P);
    expect(s).toContain(P[0]!.texto);
    expect(s.split(' ').length).toBeLessThan(14);
  });
});

describe('caída al respaldo', () => {
  it('sin pase no abre (null → preguntas fijas)', async () => {
    const abrir = vi.fn();
    expect(await abrirConRespaldo(async () => null, abrir, 1000)).toBeNull();
    expect(abrir).not.toHaveBeenCalled();
  });
  it('si abrir falla, null', async () => {
    expect(await abrirConRespaldo(async () => 'pase', async () => { throw new Error('sin red'); }, 1000)).toBeNull();
  });
  it('si tarda de más, null; y la sesión que llega tarde se cierra', async () => {
    vi.useFakeTimers();
    const soltar = vi.fn();
    let llegar!: (s: string) => void;
    const r = abrirConRespaldo(async () => 'pase', () => new Promise<string>((ok) => { llegar = ok; }), 500, soltar);
    await vi.advanceTimersByTimeAsync(600);
    expect(await r).toBeNull();
    llegar('sesion');
    await vi.advanceTimersByTimeAsync(1);
    expect(soltar).toHaveBeenCalledWith('sesion');
    vi.useRealTimers();
  });
  it('con pase y sesión, la regresa', async () => {
    expect(await abrirConRespaldo(async () => 'pase', async (p) => `s-${p}`, 1000)).toBe('s-pase');
  });
  it('el respaldo sigue desde la primera sin contestar', () => {
    expect(primeraSinContestar(['a', 'b', 'c'], (id) => id === 'a')).toBe(1);
    expect(primeraSinContestar(['a'], () => true)).toBe(-1);
  });
});
