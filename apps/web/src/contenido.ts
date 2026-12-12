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
  // palabras que se pintan con un color del logo (índice de palabra → color). v5: "fácil." con UN solo acento, sin degradado.
  resaltes: { 2: "azul", 7: "verde" } as Record<number, ColorIcono>,
};

export const portada = {
  titulo: "El panel que se adapta a ti.",
  sub: "Le hablas a tu negocio y la pantalla te responde.",
  // v5: más íconos de línea (trazo 3px) alrededor del orbe; cada uno es algo que hace ¡YAKéDO!.
  // `movil: false` = se esconde en pantallas chicas para no tapar el titular.
  iconos: [
    { icono: "calendar", color: "azul" as ColorIcono, que: "agenda" },
    { icono: "mic", color: "verde" as ColorIcono, que: "voz" },
    { icono: "bell-ring", color: "miel" as ColorIcono, que: "recordatorio" },
    { icono: "calendar-sync", color: "uva" as ColorIcono, que: "reagendar" },
    { icono: "credit-card", color: "rosa" as ColorIcono, que: "cobro" },
    { icono: "user-check", color: "azul" as ColorIcono, que: "cliente" },
    { icono: "message-circle-more", color: "verde" as ColorIcono, que: "chat" },
    { icono: "chart-column", color: "uva" as ColorIcono, que: "cómo nos fue" },
    { icono: "scissors", color: "rosa" as ColorIcono, que: "servicio" },
    { icono: "clock", color: "miel" as ColorIcono, que: "hora" },
  ],
};

// Video de ejemplo v5 (Eddy: "un protagonista a la vez"): El Güero Barbería de punta a punta, comprimida en 4 historias.
// Cada historia = 3 tiempos llevados por el scroll: Don Beto lo dice (se transcribe) → el orbe lo hace → el resultado.
// Una sola línea corta por tiempo. PROPUESTA de copy, falta el sí de Eddy.
export const video = {
  negocio: "El Güero Barbería",
  dueno: "Don Beto",
  historias: [
    {
      id: "precios",
      color: "rosa" as ColorIcono,
      dice: "Aquí está mi lista de precios.",
      hace: "Leyendo tu lista…",
      queda: "Tus servicios, listos.",
      servicios: [
        { nombre: "Corte", precio: "$150" },
        { nombre: "Barba", precio: "$100" },
        { nombre: "Corte + barba", precio: "$220" },
      ],
    },
    {
      id: "aparta",
      color: "azul" as ColorIcono,
      dice: "Apártale a Carlos el jueves a las 4.",
      hace: "Apartando…",
      queda: "Carlos ya tiene su cita.",
      dia: "Jueves",
      hora: "4:00",
      quien: "Carlos",
    },
    {
      id: "hueco",
      color: "uva" as ColorIcono,
      dice: "Carlos canceló. ¿Quién puede a las 4?",
      hace: "Buscando en la lista de espera…",
      queda: "Luis toma el lugar.",
      sale: "Carlos",
      entra: "Luis",
      hora: "4:00",
    },
    {
      id: "semana",
      color: "verde" as ColorIcono,
      dice: "¿Cómo nos fue esta semana?",
      hace: "Sumando la semana…",
      queda: "Toño fue el que más vendió.",
      total: "$19,200",
      barras: [
        { quien: "Toño", valor: 8400, color: "verde" as ColorIcono },
        { quien: "Memo", valor: 6100, color: "azul" as ColorIcono },
        { quien: "Beto", valor: 4700, color: "uva" as ColorIcono },
      ],
    },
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
  // v5: cada pantalla es un mini "video" que se arma solo como respuesta a una pregunta dicha en voz alta.
  // Dibujadas en código (no son capturas reales). `pregunta` sale dentro de la pantalla; `accion` debajo del carril.
  // PROPUESTA de copy, falta el sí de Eddy.
  pantallas: [
    { id: "hoy", pregunta: "¿Quién viene hoy?", accion: "Tu agenda, en un segundo.", color: "azul" as ColorIcono, alt: "Le preguntas quién viene hoy y la agenda del día se arma sola" },
    { id: "fue", pregunta: "¿Cómo nos fue?", accion: "Tus ventas, en anillos de color.", color: "verde" as ColorIcono, alt: "Le preguntas cómo les fue y se llenan anillos de colores con las ventas" },
    { id: "mueve", pregunta: "Mueve a Carlos al jueves.", accion: "Se mueve con decirlo.", color: "uva" as ColorIcono, alt: "Le pides mover a Carlos al jueves y su cita se desliza al jueves" },
    { id: "precios", pregunta: "Sube tu lista de precios.", accion: "Tu lista se llena sola.", color: "rosa" as ColorIcono, alt: "Subes tu lista de precios y los servicios se llenan con su precio" },
    { id: "recuerda", pregunta: "Recuérdales.", accion: "Les llega el aviso.", color: "miel" as ColorIcono, alt: "Le pides recordarles y a cada cliente le llega un aviso en su teléfono" },
  ],
};

export const todos = { titulo: "Si das citas, es para ti.", resaltes: { 2: "uva" } as Record<number, ColorIcono> };

// PROPUESTA: precios en revisión con Eddy (base: investigacion/08-benchmark-precios-citas.md).
export const plan = {
  esPropuesta: true,
  titulo: "Empieza gratis.",
  moneda: "MXN al mes",
  // Planes finales de Eddy (fuente: PRODUCT.md "Cómo gana dinero").
  planes: [
    { nombre: "Gratis", precio: "$0", color: "gratis", destacado: false, incluye: ["Agenda y reservas", "Recordatorios por correo", "1 sucursal, 3 personas"] },
    { nombre: "Pro", precio: "$349", color: "voz", destacado: true, incluye: ["Le hablas al panel", "Cobra en línea y avisa por WhatsApp", "Prueba 14 días gratis"] },
    { nombre: "Negocio", precio: "$899", color: "negocio", destacado: false, incluye: ["Todo lo de Pro", "Chatbot de WhatsApp e Instagram", "Hasta 3 sucursales y 10 personas"] },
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
