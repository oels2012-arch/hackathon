// Plantillas por giro (adr/0006): palabras del negocio, servicios de ejemplo y textos de ejemplo.
// Datos fijos, sin IA y sin BD. `aplicarPlantilla` solo PROPONE: el dueño confirma o corrige.
import type { z } from 'zod';
import type { GiroEsquema, Vocabulario } from '@deskathon/shared';
import { VOCABULARIO_GENERICO, voc } from './vocabulario';

/** Servicio de ejemplo. Precio en centavos de MXN (sugerido; el dueño pone el suyo). */
type Giro = z.infer<typeof GiroEsquema>;

export interface ServicioEjemplo { nombre: string; duracion_min: number; precio_centavos: number }
/** Placeholders para mostrar en los campos vacíos. Siempre empiezan con "Ej. ". */
export interface TextosEjemplo { nombre_negocio: string; persona: string; lugar: string; aviso_hueco: string }
export interface Plantilla {
  /** Cómo se escribe el giro en la ficha (la API lo guarda junto al nombre, que solo el dueño dice). Vacío en `otro`. */
  giro_texto: string;
  vocabulario: Vocabulario;
  servicios: ServicioEjemplo[];
  textos: TextosEjemplo;
}

const pesos = (n: number) => n * 100;
const s = (nombre: string, duracion_min: number, precio: number): ServicioEjemplo => ({ nombre, duracion_min, precio_centavos: pesos(precio) });
const SERVICIO = ['servicio', 'servicios'] as const;

export const PLANTILLAS: Record<Giro, Plantilla> = {
  barberia: {
    giro_texto: 'Barbería',
    vocabulario: voc(['cliente', 'clientes'], ['barbero', 'barberos'], ['silla', 'sillas'], SERVICIO),
    servicios: [s('Corte', 45, 150), s('Barba', 30, 100), s('Corte y barba', 60, 250), s('Corte infantil', 30, 100), s('Cejas', 15, 100)],
    textos: { nombre_negocio: 'Ej. El Güero Barbería', persona: 'Ej. Toño', lugar: 'Ej. Silla 1', aviso_hueco: 'Ej. Luis puede a las 4 pm, ¿le aviso?' },
  },
  unas: {
    giro_texto: 'Uñas',
    vocabulario: voc(['clienta', 'clientas'], ['manicurista', 'manicuristas'], ['mesa', 'mesas'], SERVICIO),
    servicios: [s('Manicure', 45, 200), s('Pedicure', 60, 250), s('Uñas de gel', 60, 300), s('Uñas acrílicas', 120, 450), s('Retoque acrílico', 90, 350)],
    textos: { nombre_negocio: 'Ej. Nails by Karla', persona: 'Ej. Karla', lugar: 'Ej. Mesa 1', aviso_hueco: 'Ej. Ana puede a las 11 am, ¿le aviso?' },
  },
  pestanas_cejas: {
    giro_texto: 'Pestañas y cejas',
    vocabulario: voc(['clienta', 'clientas'], ['especialista', 'especialistas'], ['cabina', 'cabinas'], SERVICIO),
    servicios: [s('Diseño de cejas', 30, 250), s('Laminado de cejas', 45, 450), s('Lifting de pestañas', 60, 600), s('Extensiones clásicas', 120, 800), s('Retoque de extensiones', 60, 450)],
    textos: { nombre_negocio: 'Ej. Mirada Studio', persona: 'Ej. Sofía', lugar: 'Ej. Cabina 1', aviso_hueco: 'Ej. Paola puede a las 5 pm, ¿le aviso?' },
  },
  estetica: {
    giro_texto: 'Estética',
    vocabulario: voc(['clienta', 'clientas'], ['estilista', 'estilistas'], ['silla', 'sillas'], SERVICIO),
    servicios: [s('Corte de cabello', 45, 200), s('Peinado', 45, 350), s('Tinte', 120, 900), s('Tratamiento capilar', 60, 500), s('Corte y peinado', 90, 450)],
    textos: { nombre_negocio: 'Ej. Estética Lupita', persona: 'Ej. Lupita', lugar: 'Ej. Silla 1', aviso_hueco: 'Ej. Marta puede a las 12 pm, ¿le aviso?' },
  },
  spa: {
    giro_texto: 'Spa',
    vocabulario: voc(['cliente', 'clientes'], ['terapeuta', 'terapeutas'], ['cabina', 'cabinas'], ['tratamiento', 'tratamientos']),
    servicios: [s('Facial hidratante', 60, 700), s('Masaje relajante', 60, 800), s('Exfoliación corporal', 60, 850), s('Facial y masaje', 120, 1400), s('Circuito spa', 120, 1200)],
    textos: { nombre_negocio: 'Ej. Spa Aurora', persona: 'Ej. Mariana', lugar: 'Ej. Cabina 1', aviso_hueco: 'Ej. Laura puede a las 6 pm, ¿le aviso?' },
  },
  masajes: {
    giro_texto: 'Masajes',
    vocabulario: voc(['cliente', 'clientes'], ['terapeuta', 'terapeutas'], ['cabina', 'cabinas'], ['masaje', 'masajes']),
    servicios: [s('Masaje express', 30, 400), s('Masaje relajante', 60, 700), s('Masaje descontracturante', 60, 800), s('Piedras calientes', 75, 950), s('Masaje deportivo', 90, 1000)],
    textos: { nombre_negocio: 'Ej. Manos de Luz', persona: 'Ej. Daniel', lugar: 'Ej. Cabina 1', aviso_hueco: 'Ej. Carlos puede a las 7 pm, ¿le aviso?' },
  },
  tatuajes: {
    giro_texto: 'Tatuajes',
    vocabulario: voc(['cliente', 'clientes'], ['tatuador', 'tatuadores'], ['estación', 'estaciones'], ['sesión', 'sesiones']),
    servicios: [s('Consulta de diseño', 30, 200), s('Tatuaje pequeño', 90, 1200), s('Tatuaje mediano', 180, 2500), s('Retoque', 60, 600), s('Piercing', 30, 500)],
    textos: { nombre_negocio: 'Ej. Tinta Negra Studio', persona: 'Ej. Rodrigo', lugar: 'Ej. Estación 1', aviso_hueco: 'Ej. Iván puede a las 3 pm, ¿le aviso?' },
  },
  dentista: {
    giro_texto: 'Dentista',
    vocabulario: voc(['paciente', 'pacientes'], ['dentista', 'dentistas'], ['consultorio', 'consultorios'], ['consulta', 'consultas']),
    servicios: [s('Consulta y revisión', 30, 500), s('Limpieza dental', 45, 700), s('Resina', 60, 900), s('Extracción', 45, 1000), s('Blanqueamiento', 90, 2500)],
    textos: { nombre_negocio: 'Ej. Clínica Dental Sonrisa', persona: 'Ej. Dra. Ramírez', lugar: 'Ej. Consultorio 1', aviso_hueco: 'Ej. Pedro puede a las 10 am, ¿le aviso?' },
  },
  consultorio: {
    giro_texto: 'Consultorio',
    vocabulario: voc(['paciente', 'pacientes'], ['doctor', 'doctores'], ['consultorio', 'consultorios'], ['consulta', 'consultas']),
    servicios: [s('Consulta general', 30, 600), s('Consulta de seguimiento', 20, 400), s('Curación', 20, 350), s('Certificado médico', 15, 300), s('Revisión de estudios', 30, 450)],
    textos: { nombre_negocio: 'Ej. Consultorio Dr. Hernández', persona: 'Ej. Dr. Hernández', lugar: 'Ej. Consultorio 1', aviso_hueco: 'Ej. Rosa puede a las 9 am, ¿le aviso?' },
  },
  otro: {
    giro_texto: '',
    vocabulario: VOCABULARIO_GENERICO,
    servicios: [s('Servicio básico', 30, 200), s('Servicio completo', 60, 400), s('Servicio extendido', 90, 600)],
    textos: { nombre_negocio: 'Ej. Mi negocio', persona: 'Ej. Nombre de la persona', lugar: 'Ej. Lugar 1', aviso_hueco: 'Ej. Ana puede a las 4 pm, ¿le aviso?' },
  },
};

export interface PropuestaPlantilla {
  tipo: 'vocabulario' | 'servicio';
  datos: Record<string, unknown>;
  estado: 'propuesto';
  origen: 'sistema';
  /** Baja a propósito: lo de la plantilla se revisa primero. */
  confianza: number;
  reemplaza_id: null;
}
export interface ResultadoPlantilla {
  giro: Giro;
  propuestas: PropuestaPlantilla[];
  textos: TextosEjemplo;
}

const CONFIANZA_PLANTILLA = 0.5;

/** Datos propuestos (NO confirmados) para el giro que dijo el dueño. Devuelve copias: es seguro modificarlas. */
export function aplicarPlantilla(giro: Giro): ResultadoPlantilla {
  const p = Object.prototype.hasOwnProperty.call(PLANTILLAS, giro) ? PLANTILLAS[giro] : undefined;
  if (!p) throw new Error(`No hay plantilla para el giro "${String(giro)}".`);
  const base = { estado: 'propuesto', origen: 'sistema', confianza: CONFIANZA_PLANTILLA, reemplaza_id: null } as const;
  const propuestas: PropuestaPlantilla[] = [
    { tipo: 'vocabulario', datos: { ...p.vocabulario }, ...base },
    ...p.servicios.map((x) => ({ tipo: 'servicio' as const, datos: { ...x }, ...base })),
  ];
  return { giro, propuestas, textos: { ...p.textos } };
}
