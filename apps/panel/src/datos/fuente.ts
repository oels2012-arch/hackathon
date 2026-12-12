/**
 * De dónde saca datos el panel. Hoy: `ejemplo` (todo en el navegador, ficticio).
 * Cuando existan las tablas de Diego y el cajón panel/: `api` con las mismas funciones (VITE_DATOS=api).
 * La pantalla solo conoce esta interfaz.
 */
import type { Vocabulario } from '@deskathon/shared';
import { crearDatos, NEGOCIOS_EJEMPLO, SLUG_POR_DEFECTO, type Datos, type SlugEjemplo } from './ejemplo';
import { agenda, clientes, listaEspera, ventas } from './consultas';
import type { Oferta, Periodo, RespuestaCompleta, VistaAgenda, VistaClientes, VistaListaEspera, VistaVentas } from './esquemas';
import { preguntar } from '../orbe/catalogo';

export interface NegocioPanel { nombre: string; dueno: string; vocabulario: Vocabulario; moneda: string; slug: string }

export interface Fuente {
  negocio(): NegocioPanel;
  /** Datos crudos para que el asistente corra sus consultas (en la API, esto lo hará el Worker). */
  datos(): Datos;
  agenda(dia: Date): Promise<VistaAgenda>;
  clientes(): Promise<VistaClientes>;
  listaEspera(): Promise<VistaListaEspera>;
  ventas(periodo: Periodo): Promise<VistaVentas>;
  preguntar(texto: string): Promise<RespuestaCompleta>;
  ofertas(): Promise<Oferta[]>;
  aprobar(id: string): Promise<void>;
  rechazar(id: string): Promise<void>;
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `datos`: el mismo negocio de ejemplo que usan las escenas (así lo que cambia la voz se ve en todos lados). */
export function fuenteEjemplo(slug: SlugEjemplo = SLUG_POR_DEFECTO, datos?: Datos): Fuente {
  const d: Datos = datos ?? crearDatos(slug);
  const ahora = () => new Date();
  return {
    datos: () => d,
    negocio: () => ({ nombre: d.negocio.nombre, dueno: d.negocio.dueno, vocabulario: d.negocio.vocabulario, moneda: d.negocio.moneda, slug: d.negocio.slug }),
    agenda: async (dia) => agenda(d, dia),
    clientes: async () => clientes(d, ahora()),
    listaEspera: async () => listaEspera(d),
    ventas: async (p) => ventas(d, p, ahora()),
    // Pausa corta para que se vea que el orbe "piensa" (como hará la IA de verdad).
    preguntar: async (t) => { await pausa(700); return preguntar(t, d, ahora()); },
    ofertas: async () => listaEspera(d).ofertas_pendientes,
    aprobar: async (id) => {
      const o = d.ofertas.find((x) => x.id === id);
      if (!o || o.estado !== 'pendiente') return;
      o.estado = 'aprobada';
      const s = d.servicios.find((x) => x.id === o.servicio_id)!;
      d.citas.push({ id: `c-${id}`, persona_id: o.persona_id, servicio_id: o.servicio_id, cliente_id: o.cliente_id, inicio: o.inicio, fin: new Date(o.inicio.getTime() + s.duracion_min * 60000), estado: 'confirmada' });
      d.espera = d.espera.filter((e) => e.cliente_id !== o.cliente_id);
    },
    rechazar: async (id) => {
      const o = d.ofertas.find((x) => x.id === id);
      if (o) o.estado = 'rechazada';
    },
  };
}

export function slugDeLaLiga(): SlugEjemplo {
  const s = new URLSearchParams(location.search).get('negocio');
  return s && s in NEGOCIOS_EJEMPLO ? (s as SlugEjemplo) : SLUG_POR_DEFECTO;
}
