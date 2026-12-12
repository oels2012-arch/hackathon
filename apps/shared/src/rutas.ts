/**
 * Mapa de rutas de api-clientes por producto (R4). Es declarativo: dice qué existe, quién lo construye
 * y con qué esquemas entra/sale. Cada cajón vive en `apps/api-clientes/src/<cajon>/`.
 * Donde el esquema aún no existe (cita, alta, oferta…) dice PENDIENTE: lo define su dueño, sin inventar campos.
 */
import { z } from 'zod';
import { NegocioPublicoEsquema, NegocioEsquema, SlugEsquema } from './entidades';
import { PreguntaPanelEsquema, RespuestaPanelEsquema, VistaPorRutaEsquema } from './vistas';
import {
  CitaMarcadaEsquema, NotaClienteEsquema, NotaEntradaEsquema, PanelAgendaEsquema, PanelClientesEntradaEsquema, PanelClientesEsquema,
  PanelDatosEntradaEsquema, PanelDatosEsquema, PanelFichaEntradaEsquema, PanelFichaEsquema, PanelInicioEsquema,
  PanelListaEsperaEntradaEsquema, PanelListaEsperaEsquema, PanelVentanaEntradaEsquema, PanelVentasEsquema, PanelVistaEntradaEsquema,
  PanelVistaEsquema,
  AgregarClienteEntradaEsquema, AsignarLugarEntradaEsquema, CitaEnLugarEsquema, CitaMovidaEsquema, ClienteAgregadoEsquema,
  CrearLugarEntradaEsquema, EditarLugarEntradaEsquema, LugarPanelEsquema, MoverCitaEntradaEsquema, PanelLugaresEsquema,
  RegistrarVentaEntradaEsquema, VentaRegistradaEsquema,
} from './panel';
import {
  AgendaEntradaEsquema, AgendaEsquema, CitaCanceladaEsquema, CitaCreadaEsquema, CrearCitaEntradaEsquema,
  DisponibilidadEntradaEsquema, DisponibilidadEsquema, CitaPublicaEsquema,
} from './reservas';
import {
  AnotadoEsquema, AnotarListaEsperaEntradaEsquema, AvisosHuecosEsquema, ListaEsperaEsquema, OfertaPublicaEsquema,
  OfertaRespondidaEsquema, QuitadoEsquema, QuitarListaEsperaEntradaEsquema, ResponderOfertaEntradaEsquema,
  RespuestaAccionAvisoEsquema,
} from './llenahuecos';
import {
  AplicarPlantillaEntradaEsquema, ArchivoSubidoEsquema, AvanceAltaEsquema, ConfirmarPropuestasEntradaEsquema, DecidirPropuestasEntradaEsquema,
  EmpezarAltaEntradaEsquema, PublicarConfirmadoEntradaEsquema, PublicarConfirmadoEsquema,
  GuardarDatoEntradaEsquema, MoverAltaEntradaEsquema, PedirArchivoEntradaEsquema, PedirArchivoEsquema, PlantillaAplicadaEsquema,
  PublicadoAltaEsquema, RevisionAltaEsquema, SiguienteAltaEsquema, SubirArchivoEntradaEsquema, VolverAltaEntradaEsquema,
} from './alta';
import { AcomodarEntradaEsquema, AvanceYGuionEsquema, GuionAltaEsquema, PerfilEntradaEsquema, PlaticaAltaEsquema, PlaticaEntradaEsquema } from './alta-platica';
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
  verCitaConLiga: { metodo: 'GET', ruta: '/citas/cancelar/:token', cajon: 'reservas', dueno: 'Diego', acceso: 'publico', descripcion: 'El cliente ve su cita (negocio, servicio, persona, hora y estado) antes de cancelar; nunca datos del cliente.', parametros: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/) }), salida: CitaPublicaEsquema },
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
  confirmarPropuestasAlta: { metodo: 'POST', ruta: '/alta/propuestas/confirmar', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', herramienta: 'confirmar_propuestas', descripcion: 'Confirma en bloque lo propuesto (todo o una lista de ids), con los mismos candados que uno por uno.', entrada: ConfirmarPropuestasEntradaEsquema, salida: AvanceAltaEsquema },
  avanzarAlta: { metodo: 'POST', ruta: '/alta/avanzar', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', herramienta: 'avanzar', descripcion: 'Pasa al siguiente paso si al actual no le falta nada.', entrada: MoverAltaEntradaEsquema, salida: AvanceAltaEsquema },
  saltarAlta: { metodo: 'POST', ruta: '/alta/saltar', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Salta el paso de clientes (el único opcional).', entrada: MoverAltaEntradaEsquema, salida: AvanceAltaEsquema },
  volverAlta: { metodo: 'POST', ruta: '/alta/volver', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Regresa a un paso anterior.', entrada: VolverAltaEntradaEsquema, salida: AvanceAltaEsquema },
  revisionAlta: { metodo: 'GET', ruta: '/alta/revision', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Resumen completo antes de publicar.', salida: RevisionAltaEsquema },
  publicarAlta: { metodo: 'POST', ruta: '/alta/publicar', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', descripcion: 'Publica (todo o nada, una sola vez) y devuelve la liga de reservas; avisa a interno sin esperar.', entrada: MoverAltaEntradaEsquema, salida: PublicadoAltaEsquema },
  publicarConfirmadoAlta: { metodo: 'POST', ruta: '/alta/publicar/confirmado', cajon: 'alta', dueno: 'Diego', acceso: 'dueno', herramienta: 'publicar', descripcion: 'Herramienta publicar: solo con confirmacion "si" y la huella del resumen vigente; si no, pide confirmación y no publica.', entrada: PublicarConfirmadoEntradaEsquema, salida: PublicarConfirmadoEsquema },
  // T-041 · onboarding con IA (Eddy): la IA entiende y guarda con las mismas reglas; el guion (sin IA) es la red de seguridad.
  guionAlta: { metodo: 'GET', ruta: '/alta/guion', cajon: 'alta', dueno: 'Eddy', acceso: 'dueno', descripcion: 'Qué platicar ahora (de lo general a lo particular), perfil y funciones Pro a resaltar. Regla, sin IA.', salida: GuionAltaEsquema },
  platicaAlta: { metodo: 'POST', ruta: '/alta/platica', cajon: 'alta', dueno: 'Eddy', acceso: 'dueno', descripcion: 'La IA entiende la respuesta, guarda lo que trae (herramientas validadas) y propone la siguiente pregunta. Sin IA: modo sin_ia y no guarda nada.', entrada: PlaticaEntradaEsquema, salida: PlaticaAltaEsquema },
  perfilAlta: { metodo: 'POST', ruta: '/alta/perfil', cajon: 'alta', dueno: 'Eddy', acceso: 'dueno', descripcion: 'Guarda cobro, sucursales, dolores, deseos o una nota (sin IA) y marca el tema como platicado.', entrada: PerfilEntradaEsquema, salida: AvanceYGuionEsquema },
  acomodarAlta: { metodo: 'POST', ruta: '/alta/acomodar', cajon: 'alta', dueno: 'Eddy', acceso: 'dueno', descripcion: 'Lleva el paso del alta a donde va la plática (solo hacia adelante; nunca publica).', entrada: AcomodarEntradaEsquema, salida: AvanceYGuionEsquema },

  // ── Panel del cliente (Eddy, T-030) ────────────────────────────────────────
  vistaPanel: { metodo: 'GET', ruta: '/panel/vistas/:vista', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Datos de una vista (agenda, clientes, lista_espera, ventas) con periodo y persona opcionales: respalda la herramienta mostrar_vista.', parametros: z.object({ vista: VistaPorRutaEsquema }), entrada: PanelVistaEntradaEsquema, salida: PanelVistaEsquema },
  panelInicio: { metodo: 'GET', ruta: '/panel/inicio', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Contadores de hoy: citas, por marcar, en espera y vendido.', salida: PanelInicioEsquema },
  panelAgenda: { metodo: 'GET', ruta: '/panel/agenda', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Citas de un periodo o rango (hasta 31 días), con filtro por persona.', entrada: PanelVentanaEntradaEsquema, salida: PanelAgendaEsquema },
  panelClientes: { metodo: 'GET', ruta: '/panel/clientes', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Clientes con última visita y visitas; búsqueda y paginación.', entrada: PanelClientesEntradaEsquema, salida: PanelClientesEsquema },
  panelFicha: { metodo: 'GET', ruta: '/panel/clientes/:id', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Ficha de un cliente: resumen, historial y notas.', parametros: IdParam, entrada: PanelFichaEntradaEsquema, salida: PanelFichaEsquema },
  panelListaEspera: { metodo: 'GET', ruta: '/panel/lista-espera', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Lista de espera vigente (solo lectura).', entrada: PanelListaEsperaEntradaEsquema, salida: PanelListaEsperaEsquema },
  panelVentas: { metodo: 'GET', ruta: '/panel/ventas', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Ventas de un periodo o rango: total, por persona, por servicio y por día.', entrada: PanelVentanaEntradaEsquema, salida: PanelVentasEsquema },
  panelDatos: { metodo: 'GET', ruta: '/panel/datos', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Números para responder_en_pantalla: 5 consultas × 3 periodos × agrupar por día, persona o servicio.', entrada: PanelDatosEntradaEsquema, salida: PanelDatosEsquema },
  marcarAtendida: { metodo: 'POST', ruta: '/panel/citas/:id/atendida', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Marca una cita que ya empezó como atendida (repetirlo es seguro).', parametros: IdParam, salida: CitaMarcadaEsquema },
  marcarNoVino: { metodo: 'POST', ruta: '/panel/citas/:id/no-vino', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Marca una cita que ya empezó como no vino (repetirlo es seguro).', parametros: IdParam, salida: CitaMarcadaEsquema },
  agregarNota: { metodo: 'POST', ruta: '/panel/clientes/:id/notas', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Agrega una nota con fecha a la ficha del cliente.', parametros: IdParam, entrada: NotaEntradaEsquema, salida: NotaClienteEsquema },
  // T-108 · acciones del dueño que pide el panel (Diego)
  moverCita: { metodo: 'POST', ruta: '/panel/citas/:id/mover', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Mueve o reagenda una cita (hora y/o persona) con las reglas de apartar; si libera la hora, avisa a la lista de espera sin esperar.', parametros: IdParam, entrada: MoverCitaEntradaEsquema, salida: CitaMovidaEsquema },
  registrarVenta: { metodo: 'POST', ruta: '/panel/ventas', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Registra una venta en centavos (MXN), ligada a una cita (pasa a atendida) o suelta. Las ventas del panel salen de aquí.', entrada: RegistrarVentaEntradaEsquema, salida: VentaRegistradaEsquema },
  agregarCliente: { metodo: 'POST', ruta: '/panel/clientes', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Agrega un cliente con nombre y teléfono; si el teléfono ya existe, regresa el que ya estaba.', entrada: AgregarClienteEntradaEsquema, salida: ClienteAgregadoEsquema },
  verLugares: { metodo: 'GET', ruta: '/panel/lugares', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Sillas del local con su persona, posición en el mapa y estado de ahora (ocupado, reservado, libre).', salida: PanelLugaresEsquema },
  crearLugar: { metodo: 'POST', ruta: '/panel/lugares', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Agrega una silla.', entrada: CrearLugarEntradaEsquema, salida: LugarPanelEsquema },
  editarLugar: { metodo: 'PATCH', ruta: '/panel/lugares/:id', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Renombra, mueve en el mapa, cambia de persona o apaga una silla.', parametros: IdParam, entrada: EditarLugarEntradaEsquema, salida: LugarPanelEsquema },
  asignarLugar: { metodo: 'POST', ruta: '/panel/citas/:id/lugar', cajon: 'panel', dueno: 'Diego', acceso: 'dueno', descripcion: 'Sienta una cita en una silla (null la quita); una silla no tiene dos citas encimadas.', parametros: IdParam, entrada: AsignarLugarEntradaEsquema, salida: CitaEnLugarEsquema },
  preguntarPanel: { metodo: 'POST', ruta: '/panel/preguntar', cajon: 'panel', dueno: 'Eddy', acceso: 'dueno', descripcion: 'El orbe convierte una pregunta en una pantalla de respuesta.', entrada: PreguntaPanelEsquema, salida: RespuestaPanelEsquema },

  // ── Llenahuecos (Diego) ────────────────────────────────────────────────────
  anotarListaEspera: { metodo: 'POST', ruta: '/negocios/:slug/lista-espera', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'publico', descripcion: 'El cliente se anota en la lista de espera desde la página de reservas.', parametros: SlugParam, entrada: AnotarListaEsperaEntradaEsquema, salida: AnotadoEsquema },
  verListaEspera: { metodo: 'GET', ruta: '/lista-espera', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'Clientes activos en lista de espera (las vencidas por fecha se marcan al leer).', salida: ListaEsperaEsquema },
  agregarListaEspera: { metodo: 'POST', ruta: '/lista-espera', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'El dueño anota a alguien en la lista de espera.', entrada: AnotarListaEsperaEntradaEsquema, salida: AnotadoEsquema },
  quitarListaEspera: { metodo: 'DELETE', ruta: '/lista-espera', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'Quitar a alguien de la lista de espera (?id=).', entrada: QuitarListaEsperaEntradaEsquema, salida: QuitadoEsquema },
  verAvisosHuecos: { metodo: 'GET', ruta: '/llenahuecos/avisos', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'Huecos que se liberaron y a quién proponer ("Luis puede a las 4 pm, ¿le aviso?"). Vence al leer.', salida: AvisosHuecosEsquema },
  avisarOferta: { metodo: 'POST', ruta: '/llenahuecos/ofertas/:id/avisar', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'El dueño dice "sí, avísale": sale el mensaje con su liga. Es lo único que le escribe al cliente.', parametros: IdParam, salida: RespuestaAccionAvisoEsquema },
  otroOferta: { metodo: 'POST', ruta: '/llenahuecos/ofertas/:id/otro', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'Saltar a este candidato y proponer al siguiente.', parametros: IdParam, salida: RespuestaAccionAvisoEsquema },
  dejarLibreOferta: { metodo: 'POST', ruta: '/llenahuecos/ofertas/:id/dejar-libre', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'dueno', descripcion: 'Dejar el hueco libre (no avisar a nadie).', parametros: IdParam, salida: RespuestaAccionAvisoEsquema },
  verOfertaPublica: { metodo: 'GET', ruta: '/ofertas/:token', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'publico', descripcion: 'El candidato ve solo su oferta con su liga privada.', parametros: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/) }), salida: OfertaPublicaEsquema },
  responderOferta: { metodo: 'POST', ruta: '/ofertas/:token', cajon: 'llenahuecos', dueno: 'Diego', acceso: 'publico', descripcion: 'El candidato acepta (se crea su cita) o rechaza (se propone al siguiente).', parametros: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/) }), entrada: ResponderOfertaEntradaEsquema, salida: OfertaRespondidaEsquema },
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
