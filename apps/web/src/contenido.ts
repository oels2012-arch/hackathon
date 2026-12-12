// Todo el texto de la web vive aquí. Copy aprobado por Eddy (11 dic).
// Los componentes solo pintan; si cambia una palabra, se cambia aquí.

export type ColorIcono = "verde" | "azul" | "uva" | "rosa" | "miel";

export const APP_URL: string = import.meta.env.PUBLIC_APP_URL ?? "#";

export const boton = { texto: "Pruébalo gratis", url: APP_URL };

export const marca = { nombre: "¡YAKéDO!", lema: "¿Ya quedó? ¡YAKéDO!" };

// Giros que agendan citas: el titular cambia en su lugar. Ícono = nombre Lucide.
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
  // stickers que flotan alrededor del orbe
  stickers: [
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

// Frase con stickers metidos entre las palabras (aprobada por Eddy en su feedback)
export const frase: { texto: string; sticker?: { icono: string; color: ColorIcono } }[] = [
  { texto: "Le cuentas tu" },
  { texto: "negocio,", sticker: { icono: "mic", color: "verde" } },
  { texto: "subes tus" },
  { texto: "precios", sticker: { icono: "clipboard-list", color: "miel" } },
  { texto: "y tu" },
  { texto: "agenda queda lista.", sticker: { icono: "calendar", color: "azul" } },
];

// Video de ejemplo: la historia de punta a punta de El Güero Barbería, animada en código.
export const video = {
  etiqueta: "Ejemplo: El Güero Barbería",
  servicios: [
    { nombre: "Corte", precio: "$150" },
    { nombre: "Barba", precio: "$100" },
    { nombre: "Corte + barba", precio: "$220" },
  ],
  lista: ["Corte ....... 150", "Barba ...... 100", "Corte+barba . 220"],
  // subtítulos tipo video: máximo 1 línea
  escenas: [
    "Don Beto le cuenta su negocio.",
    "Sube la foto de sus precios.",
    "Tu página ya quedó.",
    "Carlos aparta su cita.",
    "Carlos cancela: hueco a las 4.",
    "La lista de espera lo llena.",
    "“¿Cómo nos fue esta semana?”",
  ],
  voz: "Tengo una barbería con 3 barberos, abro de 10 a 8.",
  aviso: "Luis está en lista de espera y puede a las 4. ¿Le aviso?",
  cita: "Corte con Toño",
  cuando: "Jueves · 4:00 p. m.",
  calendarios: ["Google Calendar", "Apple Calendar"],
  agenda: [
    { hora: "2:00", quien: "Ana" },
    { hora: "3:00", quien: "Pedro" },
    { hora: "4:00", quien: "Carlos", hueco: true, entra: "Luis" },
    { hora: "5:00", quien: "Memo" },
  ],
  barras: [
    { quien: "Toño", valor: 8400, color: "verde" as ColorIcono },
    { quien: "Memo", valor: 6100, color: "azul" as ColorIcono },
    { quien: "Beto", valor: 4700, color: "uva" as ColorIcono },
  ],
};

// Palabras gigantes, una por pantalla, con cambio de color de fondo (Create / Like / Magic de Genie).
export const gigantes: { palabra: string; fondo: "uva" | "verde" | "rosa"; sticker: string; color: ColorIcono }[] = [
  { palabra: "Hablas.", fondo: "uva", sticker: "mic", color: "verde" },
  { palabra: "Apartan.", fondo: "verde", sticker: "calendar-check", color: "azul" },
  { palabra: "¡Quedó!", fondo: "rosa", sticker: "star", color: "miel" },
];

// Tarjetas tipo bento con mini pantallas de la app
export const reservan = {
  titulo: "Tus clientes apartan en 3 toques.",
  tarjetas: {
    toques: "Apartan solos, de día o de noche.",
    calendario: "Su cita cae en su calendario.",
    recordatorio: "Les recordamos un día antes.",
    pagina: "Tu página, con tu nombre.",
  },
  horas: ["12:00", "1:30", "4:00", "5:30"],
  calendarios: ["Agregar a Google Calendar", "Agregar a Apple Calendar"],
  aviso: "Mañana 4:00 p. m. · Corte con Toño",
};

export const reagenda = {
  titulo: "Nadie se queda sin su cita.",
  sub: "Si alguien cancela, la lista de espera toma su lugar.",
  sale: "Carlos",
  entra: "Luis",
};

// Botón que crece con el scroll (no es un botón real: es parte de la frase)
export const crece = { antes: "Puedes", boton: "Hablarle", despues: "y listo." };

export const panel = {
  titulo: "Pregúntale. La pantalla responde.",
  sub: "El panel se adapta a ti.",
  // capturas reales del panel (modo día, datos de ejemplo)
  capturas: [
    { src: "/panel/agenda.webp", alt: "Agenda de hoy por barbero, con huecos libres marcados" },
    { src: "/panel/clientes.webp", alt: "Clientes: los que más vienen y los que no han vuelto" },
    { src: "/panel/reagendamiento.webp", alt: "Reagendamiento: se liberó un lugar y la lista de espera puede tomarlo" },
    { src: "/panel/ventas.webp", alt: "Ventas de la semana con gráfica por día" },
    { src: "/panel/respuesta.webp", alt: "Respuesta del orbe: ventas por barbero esta semana" },
    { src: "/panel/inicio.webp", alt: "Inicio del panel: el orbe saluda y espera tu pregunta" },
  ],
};

export const todos = { titulo: "Si das citas, es para ti." };

// PROPUESTA: precios en revisión con Eddy (base: investigacion/08-benchmark-precios-citas.md).
export const plan = {
  esPropuesta: true,
  moneda: "MXN al mes",
  planes: [
    {
      nombre: "Gratis",
      precio: "$0",
      destacado: false,
      incluye: [
        "Página de reservas",
        "Agenda",
        "Recordatorios",
        "Botón de calendario",
        "Reagendamiento automático",
        "Panel con toques",
        "1 persona",
      ],
    },
    {
      nombre: "Con voz",
      precio: "$349",
      destacado: true,
      incluye: [
        "Todo lo gratis",
        "Le hablas al panel",
        "Alta platicada",
        "Lee tu lista de precios",
        "300 créditos",
        "Hasta 3 personas",
      ],
    },
    {
      nombre: "Negocio",
      precio: "$899",
      destacado: false,
      incluye: ["Todo lo anterior", "1,200 créditos", "Hasta 10 personas"],
    },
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
