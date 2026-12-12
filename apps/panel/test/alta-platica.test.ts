// T-041 · onboarding con IA en pantalla: la IA guarda por la API; sin IA, reglas; botones sin IA; API vieja = T-021.
import { describe, expect, it, vi } from 'vitest';
import type { AvanceAlta, GuionAlta, PlaticaAlta, SiguienteAlta } from '@deskathon/shared';
import type { ApiAlta } from '../src/alta/api';
import { FlujoAlta } from '../src/alta/flujo';
import { interpretarPerfil } from '../src/alta/perfil';

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const avance = (p: Partial<AvanceAlta> = {}): AvanceAlta => ({
  alta_id: ID(1), negocio: { id: ID(2), slug: 'el-guero', nombre: 'El Güero' }, paso: 'equipo', version: 3, clientes_saltado: false,
  vocabulario: { cliente: 'cliente', clientes: 'clientes', persona: 'barbero', personas: 'barberos', lugar: 'silla', lugares: 'sillas', servicio: 'servicio', servicios: 'servicios' },
  datos: [], archivos: [], faltantes: [], liga: '/negocios/el-guero', ...p,
});
const sig = (p: Partial<SiguienteAlta> = {}): SiguienteAlta => ({
  version: 3, paso: 'equipo', accion: 'preguntar', faltante: { paso: 'equipo', campo: 'personas', tipo: 'vacio' },
  pregunta: { campo: 'personas', pregunta: '¿Quiénes?' }, responder_con: { herramienta: 'guardar_dato', campo: 'persona', base: {} }, ...p,
});
const guion = (p: Partial<GuionAlta> = {}): GuionAlta => ({
  version: 3, paso: 'equipo', accion: 'preguntar', tema: 'sucursales', detalle: false, pregunta: '¿Atienden en un solo lugar o tienen sucursales?',
  opciones: ['Solo uno', '2 sucursales', '3 o más'], ejemplo: null, quedan: 7,
  perfil: { cobro: [], sucursales: null, dolores: [], deseos: [], notas: [], temas: [] }, destacar: [], ...p,
});

function apiCon(g: GuionAlta | null) {
  const api = {
    empezar: vi.fn(), avance: vi.fn(async () => avance()), siguiente: vi.fn(async () => sig()), revision: vi.fn(),
    guardar: vi.fn(async () => avance({ version: 4 })), plantilla: vi.fn(), pedirArchivo: vi.fn(), subir: vi.fn(), decidir: vi.fn(),
    avanzar: vi.fn(), saltar: vi.fn(), publicar: vi.fn(),
    guion: vi.fn(async () => { if (!g) throw new Error('sin guion'); return g; }),
    platica: vi.fn(),
    perfil: vi.fn(async () => ({ avance: avance({ version: 4 }), guion: guion({ tema: 'equipo', opciones: [], pregunta: '¿Quiénes son tus barberos?' }) })),
    acomodar: vi.fn(async () => ({ avance: avance({ version: 5 }), guion: guion({ tema: 'servicios', opciones: [] }) })),
  };
  return api;
}

describe('T-041 · plática con guion', () => {
  it('muestra la pregunta del guion; un botón del perfil NO gasta IA', async () => {
    const api = apiCon(guion());
    const f = new FlujoAlta(api as unknown as ApiAlta);
    await f.iniciar();
    expect(f.estado.fase).toBe('platica');
    expect(f.estado.guion?.tema).toBe('sucursales');
    await f.responder('Solo uno');
    expect(api.platica).not.toHaveBeenCalled();
    expect(api.perfil).toHaveBeenCalledWith({ tema: 'sucursales', sucursales: 1, version: 3 });
    expect(f.estado.guion?.tema).toBe('equipo');
  });

  it('texto libre va a la IA; con modo ia se usa su avance, su pregunta y su reacción', async () => {
    const api = apiCon(guion({ tema: 'equipo', opciones: [], pregunta: '¿Quiénes son tus barberos?' }));
    const r: PlaticaAlta = {
      modo: 'ia', dicho: '¡Dos barberos!', guardados: 2, avance: avance({ paso: 'servicios', version: 9 }),
      guion: guion({ paso: 'servicios', tema: 'servicios', opciones: [], pregunta: '¿Qué cortes hacen?' }),
    };
    api.platica.mockResolvedValue(r);
    const f = new FlujoAlta(api as unknown as ApiAlta);
    await f.iniciar();
    expect(await f.responder('Somos Beto y Toño')).toBe(true);
    expect(api.platica).toHaveBeenCalledWith('Somos Beto y Toño', 3);
    expect(f.estado).toMatchObject({ dicho: '¡Dos barberos!', conIA: true });
    expect(f.estado.guion?.pregunta).toBe('¿Qué cortes hacen?');
    expect(api.guardar).not.toHaveBeenCalled();
  });

  it('sin IA (modo sin_ia): reglas de siempre y luego acomodar el paso', async () => {
    const g = guion({ tema: 'equipo', opciones: [], pregunta: '¿Quiénes son tus barberos?' });
    const api = apiCon(g);
    api.platica.mockResolvedValue({ modo: 'sin_ia', dicho: null, guardados: 0, avance: avance(), guion: g });
    const f = new FlujoAlta(api as unknown as ApiAlta);
    await f.iniciar();
    expect(await f.responder('Beto y Toño')).toBe(true);
    expect(api.guardar).toHaveBeenCalledTimes(2);
    expect(api.acomodar).toHaveBeenCalled();
    expect(f.estado.conIA).toBe(false);
  });

  it('nunca publica desde la plática: la fase revisión solo llega y publicar pide el sí', async () => {
    const api = apiCon(guion({ paso: 'revision', accion: 'publicar', tema: null, pregunta: null, opciones: [] }));
    api.avance.mockResolvedValue(avance({ paso: 'revision' }));
    api.siguiente.mockResolvedValue(sig({ paso: 'revision', accion: 'publicar', faltante: null, pregunta: null, responder_con: null }));
    const f = new FlujoAlta(api as unknown as ApiAlta);
    await f.iniciar();
    expect(f.estado.fase).toBe('revision');
    expect(await f.publicar(false)).toBe(false);
    expect(api.publicar).not.toHaveBeenCalled();
  });

  it('perfil sin IA: cobro, sucursales, faltas indirectas y "algo más"', () => {
    expect(interpretarPerfil('cobro', 'efectivo y tarjeta, a veces transferencia')).toEqual({ ok: true, entrada: { tema: 'cobro', cobro: ['efectivo', 'tarjeta', 'transferencia'] } });
    expect(interpretarPerfil('sucursales', 'tenemos dos')).toMatchObject({ entrada: { sucursales: 2 } });
    expect(interpretarPerfil('faltas', 'Se pierde')).toEqual({ ok: true, entrada: { tema: 'faltas', dolores: ['faltas', 'cancelaciones'] } });
    expect(interpretarPerfil('algo_mas', 'No, es todo')).toEqual({ ok: true, entrada: { tema: 'algo_mas' } });
    expect(interpretarPerfil('algo_mas', 'Cerramos en diciembre')).toMatchObject({ entrada: { nota: 'Cerramos en diciembre' } });
    expect(interpretarPerfil('cobro', 'con gallinas').ok).toBe(false);
  });
});
