/**
 * Mapa de rutas de api-clientes por producto (R4). Es declarativo: dice qué existe, quién lo construye
 * y con qué esquemas entra/sale. Cada cajón vive en `apps/api-clientes/src/<cajon>/`.
 * Donde el esquema aún no existe (cita, alta, oferta…) dice PENDIENTE: lo define su dueño, sin inventar campos.
 */
import { z } from 'zod';
import { NegocioPublicoEsquema, NegocioEsquema, SlugEsquema } from './entidades';
import { PreguntaPanelEsquema, RespuestaPanelEsquema, VistaPorRutaEsquema } from './vistas';
import {
  AgendaEntradaEsquema, AgendaEsquema, CitaCanceladaEsquema, CitaCreadaEsquema, CrearCitaEntradaEsquema,
  DisponibilidadEntradaEsquema, DisponibilidadEsquema,
} from './reservas';
import {
  AplicarPlantillaEntradaEsquema, ArchivoSubidoEsquema, AvanceAltaEsquema, DecidirPropuestasEntradaEsquema, EmpezarAltaEntradaEsquema,
  GuardarDatoEntradaEsquema, MoverAltaEntradaEsquema, PedirArchivoEntradaEsquema, PedirArchivoEsquema, PlantillaAplicadaEsquema,
  PublicadoAltaEsquema, RevisionAltaEsquema, SiguienteAltaEsquema, SubirArchivoEntradaEsquema, VolverAltaEntradaEsquema,
} from './alta';
import type { HERRAMIENTAS_ALTA } from './herramientas';

export const PENDIENTE = 'pendiente del dueño' as const;
type Pendiente = typeof PENDIENTE;

export type Metodo = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
export type Dueno = 'infra' | 'Eddy' | 'Diego';
export type Cajon = 'base' | 'reservas' | 'alta' | 'lector' | 'panel' | 'llenahuecos';
/** publico = sin sesión; dueno = requiere sesión del dueño; demo = solo con DEMO=1; pendiente = lo decide el dueño de la ruta. */
export type Acceso = 'publico' | 'dueno' | 'demo' | Pendiente;

export interface DefinicionRuta {
  metodo: Metodo;
  ruta: string;
  cajon: Cajon;
  dueno: Dueno;
  acceso: Acceso;
  descripcion: string;
  /** Herramienta del asistente (HERRAMIENTAS_ALTA) que respalda esta ruta, si la hay. */
  herramienta?: keyof typeof HERRAMIENTAS_ALTA;
  /** Parámetros de la ruta (":slug", ":id", ":vista"). */
  parametros?: z.ZodType;
  entrada?: z.ZodType | Pendiente;
  salida: z.ZodType | Pendiente;
}

const IdParam = z.object({ id: z.guid() });
const SlugParam = z.object({ slug: SlugEsquema });

export const SaludEsquema = z.object({
  ok: z.boolean(),
  puerta: z.literal('ok'),
  base: z.enum(['ok', 'falla']),
  rastreo: z.string(),
});
export type Salud = z.infer<typeof SaludEsquema>;

export const YoEsquema = z.object({
  negocio: NegocioEsquema,
});
export type Yo = z.infer<typeof YoEsquema>;

export const SesionDemoEsquema = z.object({
  negocio: NegocioEsquema.pick({ id: true, slug: true, nombre: true }),
});

export const RUTAS = {
  // ── Base (infraestructura, T-010) ──────────────────────────────────────────
  salud: { metodo: 'GET', ruta: '/salud', cajon: 'base', dueno: 'infra', acceso: 'publico', descripcion: 'La puerta y la base funcionan.', salida: SaludEsquema },
  negocioPublico: { metodo: 'GET', ruta: '/negocios/:slug', cajon: 'base', dueno: 'infra', acceso: 'publico', descripcion: 'Lo público de un negocio: nombre, servicios, equipo, horarios y vocabulario.', parametros: SlugParam, salida: NegocioPublicoEsquema },
  yo: { metodo: 'GET', ruta: '/yo', cajon: 'base', dueno: 'infra', acceso: 'dueno', descripcion: 'De qué negocio es la sesión actual.', salida: YoEsquema },
  sesionDemo: { metodo: 'POST', ruta: '/sesion/demo', cajon: 'base', dueno: 'infra', acceso: 'demo', descripcion: 'Entrar como dueño del negocio de ejemplo (solo con modo demo).', salida: SesionDemoEsquema },

  // ── Reservas (Diego, T-020) ────────────────────────────────────────────────
  disponibilidad: { metodo: 'GET', ruta: '/negocios/:slug/disponibilidad', cajon: 'reservas', dueno: 'Diego', acceso: 'publico', descripcion: 'Huecos libres por servicio, persona y día.', parametros: SlugParam, entrada: DisponibilidadEntradaEsquema, salida: DisponibilidadEsquema },
  crearCita: { metodo: 'POST', ruta: '/negocios/:slug/citas', cajon: 'reservas', dueno: 'Diego', acceso: 'publico', descripcion: 'El cliente final aparta una cita (sin traslapes).', parametros: SlugParam, entrada: CrearCitaEntradaEsquema, salida: CitaCreadaEsquema },
  cancelarCitaConLiga: { metodo: 'POST', ruta: '/citas/cancelar/:token', cajon: 'reservas', dueno: 'Diego', acceso: 'publico', descripcion: 'El cliente cancela con su liga privada; avisa al llenahuecos sin esperar.', parametros: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/) }), salida: CitaCanceladaEsquema },
  cancelarCita: { metodo: 'POST', ruta: '/citas/:id/cancelar', cajon: 'reservas', dueno: 'Diego', acceso: 'dueno', descripcion: 'El dueño cancela una cita de su negocio; avisa al llenahuecos sin esperar a la IA.', parametros: IdParam, salida: CitaCanceladaEsquema },
  listarCitas: { metodo: 'GET', ruta: '/citas', cajon: 'reservas', dueno: 'Diego', acceso: 'dueno', descripcion: 'Citas del negocio de la sesión.', entrada: AgendaEntradaEsquema, salida: AgendaEsquema },
  crearCitaDueno: { metodo: 'POST', ruta: '/citas', cajon: 'reservas', dueno: 'Diego', acceso: 'dueno', descripcion: 'El dueño aparta a mano (mismas reglas que la liga, sin el margen de 30 min).', entrada: CrearCitaEntradaEsquema, salida: CitaCreadaEsquema },

  // ── Alta platicada (Diego, T-021) · back de las herramientas del asistente (adr/0006) y de la pantalla ─────
  // `herramienta`: la herramienta de HERRAMIENTAS_ALTA que respalda la ruta (las llama el asistente de voz).
  iniciarAlta: { metodo: 'POST', ruta: '/alta', cajon: 'alta', dueno: 'Diego', acceso: 'publico', descripcion: 'Empieza el alta: crea el negocio (sin publicar), su alta y la sesión del dueño.', entrada: EmpezarAltaEntradaEsquema, salida: AvanceAltaEsquema },
  verAlta: { metodo: 'GET', ruta: '/alta', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Avance completo del alta (voz y pantalla leen lo mismo).', salida: AvanceAltaEsquema },
  siguientePreguntaAlta: { metodo: 'GET', ruta: '/alta/siguiente', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', herramienta: 'siguiente_pregunta', descripcion: 'Qué preguntar ahora (regla, sin IA) y con qué herramienta guardar la respuesta.', salida: SiguienteAltaEsquema },
  guardarDatoAlta: { metodo: 'POST', ruta: '/alta/datos', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', herramienta: 'guardar_dato', descripcion: 'Guarda (confirmado) un dato que dijo el dueño; completa o confirma el que ya existe con el mismo nombre.', entrada: GuardarDatoEntradaEsquema, salida: AvanceAltaEsquema },
  aplicarPlantillaAlta: { metodo: 'POST', ruta: '/alta/plantilla', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', herramienta: 'aplicar_plantilla', descripcion: 'Giro y vocabulario propuesto según la plantilla; devuelve servicios de ejemplo sin guardarlos.', entrada: AplicarPlantillaEntradaEsquema, salida: PlantillaAplicadaEsquema },
  pedirArchivoAlta: { metodo: 'POST', ruta: '/alta/pedir-archivo', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', herramienta: 'pedir_archivo', descripcion: 'Qué decirle al dueño para que suba su lista y adónde se sube.', entrada: PedirArchivoEntradaEsquema, salida: PedirArchivoEsquema },
  subirArchivoAlta: { metodo: 'POST', ruta: '/alta/archivos', cajon: 'lector', dueno: 'Diego', acceso: 'dueno', descripcion: 'Sube foto, PDF, Excel o CSV (JSON con base64). El Lector lo lee y solo PROPONE datos.', entrada: SubirArchivoEntradaEsquema, salida: ArchivoSubidoEsquema },
  decidirPropuestasAlta: { metodo: 'POST', ruta: '/alta/propuestas', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Confirma, corrige o descarta lo propuesto.', entrada: DecidirPropuestasEntradaEsquema, salida: AvanceAltaEsquema },
  avanzarAlta: { metodo: 'POST', ruta: '/alta/avanzar', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Pasa al siguiente paso si al actual no le falta nada.', entrada: MoverAltaEntradaEsquema, salida: AvanceAltaEsquema },
  saltarAlta: { metodo: 'POST', ruta: '/alta/saltar', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Salta el paso de clientes (el único opcional).', entrada: MoverAltaEntradaEsquema, salida: AvanceAltaEsquema },
  volverAlta: { metodo: 'POST', ruta: '/alta/volver', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Regresa a un paso anterior.', entrada: VolverAltaEntradaEsquema, salida: AvanceAltaEsquema },
  revisionAlta: { metodo: 'GET', ruta: '/alta/revision', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Resumen completo antes de publicar.', salida: RevisionAltaEsquema },
  publicarAlta: { metodo: 'POST', ruta: '/alta/publicar', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Publica (todo o nada, una sola vez) y devuelve la liga de reservas; avisa a interno sin esperar.', entrada: MoverAltaEntradaEsquema, salida: PublicadoAltaEsquema },

  // ── Panel del cliente (Eddy, T-030) ────────────────────────────────────────
  vistaPanel: { metodo: 'GET', ruta: '/panel/vistas/:vista', cajon: 'panel', dueno: 'Eddy', acceso: 'dueno', descripcion: 'Datos de una vista del panel (agenda, clientes, lista_espera, ventas).', parametros: z.object({ vista: VistaPorRutaEsquema }), salida: PENDIENTE },
  preguntarPanel: { metodo: 'POST', ruta: '/panel/preguntar', cajon: 'panel', dueno: 'Eddy', acceso: 'dueno', descripcion: 'El orbe convierte una pregunta en una pantalla de respuesta.', entrada: PreguntaPanelEsquema, salida: RespuestaPanelEsquema },

  // ── Llenahuecos (Diego) ────────────────────────────────────────────────────
  verListaEspera: { metodo: 'GET', ruta: '/lista-espera', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'Clientes en lista de espera.', salida: PENDIENTE },
  agregarListaEspera: { metodo: 'POST', ruta: '/lista-espera', cajon: 'llenahuecos', dueno: 'Diego', acceso: PENDIENTE, descripcion: 'Anotar a alguien en la lista de espera.', entrada: PENDIENTE, salida: PENDIENTE },
  verOfertas: { metodo: 'GET', ruta: '/ofertas', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'Propuestas del llenahuecos para huecos que se liberaron.', salida: PENDIENTE },
  aprobarOferta: { metodo: 'POST', ruta: '/ofertas/:id/aprobar', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'El dueño aprueba una propuesta.', parametros: IdParam, salida: PENDIENTE },
  rechazarOferta: { metodo: 'POST', ruta: '/ofertas/:id/rechazar', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'El dueño rechaza una propuesta.', parametros: IdParam, salida: PENDIENTE },
} as const satisfies Record<string, DefinicionRuta>;

export type NombreRuta = keyof typeof RUTAS;

/** Lista plana de rutas (útil para documentar o probar que no hay duplicados). */
export const LISTA_RUTAS: (DefinicionRuta & { nombre: NombreRuta })[] = (Object.keys(RUTAS) as NombreRuta[]).map((nombre) => ({
  nombre,
  ...(RUTAS[nombre] as DefinicionRuta),
}));

/** ¿Esta parte de la ruta ya tiene esquema o sigue pendiente de su dueño? */
export function esPendiente(valor: unknown): valor is Pendiente {
  return valor === PENDIENTE;
}
