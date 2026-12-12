// Todo el texto de la web vive aquí. Copy aprobado por Eddy (11 dic).
// Los componentes solo pintan; si cambia una palabra, se cambia aquí.

export type ColorIcono = "verde" | "azul" | "uva" | "rosa" | "miel";

export const APP_URL: string = import.meta.env.PUBLIC_APP_URL ?? "#";

export const boton = { texto: "Pruébalo gratis", url: APP_URL };

export const marca = { nombre: "¡YAKéDO!", lema: "¿Ya quedó? ¡YAKéDO!" };

// Giros que agendan citas (cinta y colección). Ícono = nombre Lucide.
export const giros: { nombre: string; icono: string; color: ColorIcono }[] = [
  { nombre: "barbería", icono: "scissors", color: "verde" },
  { nombre: "consultorio", icono: "stethoscope", color: "azul" },
  { nombre: "spa", icono: "flower-2", color: "rosa" },
  { nombre: "estética", icono: "sparkles", color: "uva" },
  { nombre: "dentista", icono: "smile", color: "azul" },
  { nombre: "salón de uñas", icono: "hand", color: "rosa" },
  { nombre: "estudio de tatuajes", icono: "pen-tool", color: "uva" },
  { nombre: "veterinaria", icono: "paw-print", color: "miel" },
  { nombre: "nutrióloga", icono: "apple", color: "verde" },
  { nombre: "psicóloga", icono: "brain", color: "uva" },
  { nombre: "fisioterapia", icono: "activity", color: "azul" },
  { nombre: "taller mecánico", icono: "wrench", color: "miel" },
  { nombre: "estudio de yoga", icono: "leaf", color: "verde" },
  { nombre: "entrenador personal", icono: "dumbbell", color: "rosa" },
  { nombre: "clases de música", icono: "music", color: "uva" },
  { nombre: "fotógrafo", icono: "camera", color: "azul" },
  { nombre: "lavado de autos", icono: "car", color: "azul" },
  { nombre: "masajes", icono: "hand-heart", color: "rosa" },
  { nombre: "abogada", icono: "scale", color: "miel" },
  { nombre: "maestra particular", icono: "book-open", color: "uva" },
  { nombre: "clínica", icono: "hospital", color: "verde" },
  { nombre: "óptica", icono: "glasses", color: "azul" },
  { nombre: "pilates", icono: "person-standing", color: "rosa" },
  { nombre: "peluquería canina", icono: "dog", color: "miel" },
];

export const cintaGiros = {
  titulo: "Manejar tus citas nunca había sido tan fácil.",
};

export const portada = {
  titulo: "El panel que se adapta a ti.",
  sub: "Le hablas a tu negocio y la pantalla te responde.",
  // íconos de línea que flotan alrededor del orbe (el color de cada uno sale del logo)
  iconos: [
    { icono: "calendar", color: "azul" as ColorIcono },
    { icono: "mic", color: "verde" as ColorIcono },
    { icono: "scissors", color: "rosa" as ColorIcono },
    { icono: "bell", color: "miel" as ColorIcono },
    { icono: "chart-column", color: "uva" as ColorIcono },
    { icono: "star", color: "miel" as ColorIcono },
  ],
};

export const problema = {
  titulo: "¿Otra vez agendando por WhatsApp?",
  burbujas: [
    { texto: "¿Tienes lugar mañana?", de: "cliente" },
    { texto: "Ya no voy a poder ir", de: "cliente" },
    { texto: "¿A qué hora era?", de: "cliente" },
    { texto: "¿Sigue en pie lo del jueves?", de: "cliente" },
  ],
  libreta: ["Mar 11 · Pepe", "Mar 12 · Ana", "Mié 4:00 · Carlos", "Jue ¿?"],
  insight: "Cada cita que se cae es dinero que no regresa.",
};

// Video de ejemplo: la historia de punta a punta de El Güero Barbería, animada en código y llevada por el scroll.
// Cada escena: quién habla, qué dice (se transcribe palabra por palabra) y qué pasa en la pantalla.
export const video = {
  etiqueta: "Ejemplo · El Güero Barbería",
  dueno: "Don Beto",
  orbe: "¡YAKéDO!",
  negocio: { nombre: "El Güero Barbería", barberos: "3 barberos", horario: "Abre de 10:00 a 20:00" },
  servicios: [
    { nombre: "Corte", precio: "$150" },
    { nombre: "Barba", precio: "$100" },
    { nombre: "Corte + barba", precio: "$220" },
  ],
  lista: ["Corte ....... 150", "Barba ...... 100", "Corte+barba . 220"],
  escenas: [
    { sub: "Don Beto le cuenta su negocio.", habla: "dueno", dice: "Tengo una barbería con 3 barberos, abro de 10 a 8." },
    { sub: "Sube la foto de sus precios.", habla: "dueno", dice: "Aquí está mi lista de precios." },
    { sub: "Su página ya quedó.", habla: "orbe", dice: "Listo, tu página ya quedó." },
    { sub: "Carlos aparta su cita.", habla: "orbe", dice: "Carlos apartó el jueves a las 4." },
    { sub: "Carlos cancela: queda un hueco.", habla: "orbe", dice: "Carlos canceló. Quedó libre a las 4." },
    { sub: "La lista de espera lo llena.", habla: "orbe", dice: "Luis está en lista de espera y puede a las 4. ¿Le aviso?", responde: "Sí" },
    { sub: "Y le pregunta cómo le fue.", habla: "dueno", dice: "¿Cómo nos fue esta semana?" },
  ],
  pagina: "yakedo.mx/el-guero",
  cta: "Apartar cita",
  cita: "Corte con Toño",
  cuando: "Jueves · 4:00 p.\u00a0m.",
  quien: "Carlos",
  calendarios: ["Agregar a Google Calendar", "Agregar a Apple Calendar"],
  agenda: [
    { hora: "2:00", quien: "Ana" },
    { hora: "3:00", quien: "Pedro" },
    { hora: "4:00", quien: "Carlos", hueco: true, entra: "Luis" },
    { hora: "5:00", quien: "Memo" },
  ],
  libre: "Libre",
  grafica: "Ventas por barbero · esta semana",
  barras: [
    { quien: "Toño", valor: 8400 },
    { quien: "Memo", valor: 6100 },
    { quien: "Beto", valor: 4700 },
  ],
};

// Frase que se arma paso a paso con el scroll (Genie "learns your brand, tone of voice…"): cada tramo agrega una pieza.
export const frase: { texto: string; icono?: { nombre: string; color: ColorIcono } }[] = [
  { texto: "¡YAKéDO! aprende tu" },
  { texto: "negocio,", icono: { nombre: "store", color: "verde" } },
  { texto: "tus" },
  { texto: "precios,", icono: { nombre: "clipboard-list", color: "miel" } },
  { texto: "tu" },
  { texto: "horario", icono: { nombre: "clock", color: "uva" } },
  { texto: "y te arma tu" },
  { texto: "agenda.", icono: { nombre: "calendar", color: "azul" } },
];

// Palabras gigantes (Create / Like / Magic de Genie): una entra por cada lado y sus letras se arman.
export const gigantes: { palabra: string; icono: string; color: ColorIcono }[] = [
  { palabra: "Hablas.", icono: "mic", color: "verde" },
  { palabra: "Apartan.", icono: "calendar-check", color: "azul" },
  { palabra: "¡Ya quedó!", icono: "star", color: "miel" },
];

// Clientes reservan: UNA interfaz limpia que se transforma con el scroll; al lado, una frase corta por paso.
export const reservan = {
  titulo: "Tus clientes apartan en 3 toques.",
  pasos: [
    "Elige su servicio.",
    "Escoge su hora.",
    "Y listo: apartó solo.",
    "Su cita cae en su calendario.",
    "Le recordamos un día antes.",
  ],
  horas: ["12:00", "1:30", "4:00", "5:30"],
  dia: "Jueves 12",
  listo: "¡Listo!",
  calendarios: ["Agregar a Google Calendar", "Agregar a Apple Calendar"],
  aviso: "Mañana 4:00 p.\u00a0m. · Corte con Toño",
  hora: "9:41",
};

export const reagenda = {
  titulo: "Nadie se queda sin su cita.",
  sub: "Si alguien cancela, la lista de espera toma su lugar.",
  sale: "Carlos",
  entra: "Luis",
};

export const panel = {
  titulo: "Pregúntale. La pantalla responde.",
  sub: "El panel se adapta a ti.",
  // pantallas de EJEMPLO dibujadas en código (no son capturas reales: el panel va a cambiar)
  pantallas: [
    { id: "agenda", alt: "Agenda de hoy por barbero, con un hueco libre marcado" },
    { id: "clientes", alt: "Clientes: los que más vienen y los que no han vuelto" },
    { id: "reagenda", alt: "Reagendamiento: se liberó un lugar y la lista de espera puede tomarlo" },
    { id: "ventas", alt: "Ventas de la semana con gráfica por día" },
    { id: "respuesta", alt: "Respuesta del orbe: ventas por barbero esta semana" },
    { id: "inicio", alt: "Inicio del panel: el orbe saluda y espera tu pregunta" },
  ],
};

export const todos = { titulo: "Si das citas, es para ti." };

// PROPUESTA: precios en revisión con Eddy (base: investigacion/08-benchmark-precios-citas.md).
export const plan = {
  esPropuesta: true,
  titulo: "Empieza gratis.",
  moneda: "MXN al mes",
  planes: [
    { nombre: "Gratis", precio: "$0", destacado: false, incluye: ["Página de reservas", "Agenda y recordatorios", "Reagendamiento automático"] },
    { nombre: "Con voz", precio: "$349", destacado: true, incluye: ["Le hablas al panel", "Lee tu lista de precios", "300 créditos · 3 personas"] },
    { nombre: "Negocio", precio: "$899", destacado: false, incluye: ["Todo lo de Con voz", "1,200 créditos", "Hasta 10 personas"] },
  ],
  linea: "Recargas de créditos cuando las necesites.",
};

export const preguntas = [
  { p: "¿Mis clientes tienen que descargar algo?", r: "No, entran con una liga." },
  { p: "¿Necesito tarjeta para empezar?", r: "No, el plan gratis es gratis." },
  { p: "¿Qué pasa si se me acaban los créditos?", r: "Lo básico sigue funcionando; la voz espera tu recarga." },
  { p: "¿Mis datos están seguros?", r: "Cada negocio ve solo lo suyo." },
  { p: "¿Puedo cancelar?", r: "Cuando quieras." },
];
