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
  // palabras que se pintan con un color del logo (índice de palabra → color)
  resaltes: { 2: "azul", 7: "arcoiris" } as Record<number, ColorIcono | "arcoiris">,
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
  total: "$19,200",
  barras: [
    { quien: "Toño", valor: 8400, color: "verde" as ColorIcono },
    { quien: "Memo", valor: 6100, color: "azul" as ColorIcono },
    { quien: "Beto", valor: 4700, color: "uva" as ColorIcono },
  ],
};

// Palabras gigantes (Create / Like / Magic de Genie): una entra por cada lado y sus letras se arman.
export const gigantes: { palabra: string; icono: string; color: ColorIcono }[] = [
  { palabra: "Hablas.", icono: "mic", color: "verde" },
  { palabra: "Apartan.", icono: "calendar-check", color: "azul" },
  { palabra: "¡Ya quedó!", icono: "star", color: "rosa" },
];

export const panel = {
  titulo: "Pregúntale. La pantalla responde.",
  sub: "El panel se adapta a ti.",
  // Cada pantalla que pasa = UNA acción del producto. Dibujadas en código (no son capturas reales: el panel va a cambiar).
  // `accion` se muestra debajo del carril mientras esa pantalla está al centro (PROPUESTA de copy, falta el sí de Eddy).
  pantallas: [
    { id: "alta", accion: "Sube la foto de tus precios.", color: "rosa" as ColorIcono, alt: "Alta: la foto de la lista de precios se convierte en servicios con precio" },
    { id: "reserva", accion: "Tus clientes apartan en 3 toques.", color: "azul" as ColorIcono, alt: "Reserva en 3 toques: servicio, hora y listo" },
    { id: "recordatorio", accion: "Les recuerda un día antes.", color: "miel" as ColorIcono, alt: "Recordatorio en el teléfono del cliente un día antes de su cita" },
    { id: "reagenda", accion: "Si alguien cancela, se reagenda solo.", color: "uva" as ColorIcono, alt: "Carlos canceló y Luis, de la lista de espera, toma su lugar" },
    { id: "pregunta", accion: "¿Cómo nos fue? Te contesta al instante.", color: "verde" as ColorIcono, alt: "Respuesta del orbe: anillos de colores con las ventas de cada barbero" },
  ],
};

export const todos = { titulo: "Si das citas, es para ti.", resaltes: { 2: "uva" } as Record<number, ColorIcono> };

// PROPUESTA: precios en revisión con Eddy (base: investigacion/08-benchmark-precios-citas.md).
export const plan = {
  esPropuesta: true,
  titulo: "Empieza gratis.",
  moneda: "MXN al mes",
  planes: [
    { nombre: "Gratis", precio: "$0", color: "gratis", destacado: false, incluye: ["Página de reservas", "Agenda y recordatorios", "Reagendamiento automático"] },
    { nombre: "Con voz", precio: "$349", color: "voz", destacado: true, incluye: ["Le hablas al panel", "Lee tu lista de precios", "300 créditos · 3 personas"] },
    { nombre: "Negocio", precio: "$899", color: "negocio", destacado: false, incluye: ["Todo lo de Con voz", "1,200 créditos", "Hasta 10 personas"] },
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
