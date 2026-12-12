// Todo el texto de la web vive aquí. Copy aprobado por Eddy (11 dic).
// Los componentes solo pintan; si cambia una palabra, se cambia aquí.

export type ColorIcono = "verde" | "azul" | "uva" | "rosa" | "miel";

export const APP_URL: string = import.meta.env.PUBLIC_APP_URL ?? "#";

// La demo se presenta como Pro (decisión de Eddy, 12 dic): el botón lleva a /pro del panel.
export const boton = { texto: "Pruébalo gratis", url: APP_URL === "#" ? "#" : `${APP_URL.replace(/\/+$/, "")}/pro` };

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

// v6 (Eddy, ref. Genie Studio): la frase lleva íconos METIDOS entre las palabras; letras e íconos se arman con el scroll.
// `t` = palabra (con `color` opcional), `ico` = ícono Lucide que va en ese hueco. El texto para lectores de pantalla es `titulo`.
export const cintaGiros = {
  titulo: "Manejar tus citas nunca había sido tan fácil.",
  partes: [
    { t: "Manejar" },
    { t: "tus" },
    { ico: "calendar-check", color: "azul" as ColorIcono },
    { t: "citas", color: "azul" as ColorIcono },
    { t: "nunca" },
    { t: "había" },
    { ico: "mic", color: "rosa" as ColorIcono },
    { t: "sido" },
    { t: "tan" },
    { ico: "check", color: "verde" as ColorIcono },
    { t: "fácil.", color: "verde" as ColorIcono },
  ] as { t?: string; ico?: string; color?: ColorIcono }[],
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

// v6 (Eddy: "que se digiera como un recorrido"): Hablas → Apartan → ¡Ya quedó! en zigzag por la página,
// unidos por una línea que se dibuja con el scroll. Cada parada = una palabra + su ícono + UNA línea de El Güero Barbería.
// PROPUESTA de copy (las 3 líneas y la presentación), falta el sí de Eddy.
export const recorrido = {
  negocio: "El Güero Barbería",
  paradas: [
    { palabra: "Hablas.", icono: "mic", color: "verde" as ColorIcono, ejemplo: "“Aquí está mi lista de precios.”" },
    { palabra: "Apartan.", icono: "calendar-check", color: "azul" as ColorIcono, ejemplo: "Carlos apartó el jueves a las 4." },
    { palabra: "¡Ya quedó!", icono: "star", color: "rosa" as ColorIcono, ejemplo: "Si Carlos cancela, Luis toma el lugar." },
  ],
};

export const panel = {
  titulo: "Pregúntale. La pantalla responde.",
  sub: "El panel se adapta a ti.",
  // v5: cada pantalla es un mini "video" que se arma solo como respuesta a una pregunta dicha en voz alta.
  // Dibujadas en código (no son capturas reales). `pregunta` sale dentro de la pantalla; `accion` debajo del carril.
  // PROPUESTA de copy, falta el sí de Eddy.
  pantallas: [
    { id: "hoy", pregunta: "¿Quién viene hoy?", accion: "Tu agenda, en un segundo.", color: "azul" as ColorIcono, alt: "Le preguntas quién viene hoy y la agenda del día se arma sola" },
    { id: "fue", pregunta: "¿Cómo nos fue?", accion: "Tu semana, de un vistazo.", color: "verde" as ColorIcono, alt: "Le preguntas cómo les fue y aparece el total de la semana, 8,450 pesos, con una barra por día; el sábado fue el mejor" },
    { id: "mueve", pregunta: "Mueve a Carlos al jueves.", accion: "Se mueve con decirlo.", color: "uva" as ColorIcono, alt: "Le pides mover a Carlos al jueves y su cita brinca del miércoles al jueves; el jueves se ilumina y dice listo" },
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
    { nombre: "Gratis", precio: "$0", color: "gratis", destacado: false, cta: "Empieza gratis", ruta: "/gratis", incluye: ["Agenda y reservas", "Recordatorios por correo", "1 sucursal, 3 personas"] },
    { nombre: "Pro", precio: "$349", color: "voz", destacado: true, etiqueta: "Recomendado · Bestseller", cta: "Quiero Pro", ruta: "/gratis?pagar=pro", incluye: ["Le hablas al panel", "Cobra en línea y avisa por WhatsApp", "Prueba 14 días gratis"] },
    { nombre: "Negocio", precio: "$899", color: "negocio", destacado: false, cta: "Quiero Negocio", ruta: "/gratis?pagar=negocio", incluye: ["Todo lo de Pro", "Chatbot de WhatsApp e Instagram", "Hasta 3 sucursales y 10 personas"] },
  ],
  linea: "Recargas de créditos cuando las necesites.",
};

// v8: cada pregunta lleva su ícono de línea (de iconos.ts) y su color del logo; los textos no cambian.
export const preguntas: { p: string; r: string; ico: string; color: ColorIcono }[] = [
  { p: "¿Mis clientes tienen que descargar algo?", r: "No, entran con una liga.", ico: "phone", color: "azul" },
  { p: "¿Necesito tarjeta para empezar?", r: "No, el plan gratis es gratis.", ico: "credit-card", color: "verde" },
  { p: "¿Qué pasa si se me acaban los créditos?", r: "Lo básico sigue funcionando; la voz espera tu recarga.", ico: "audio-lines", color: "rosa" },
  { p: "¿Mis datos están seguros?", r: "Cada negocio ve solo lo suyo.", ico: "user-check", color: "uva" },
  { p: "¿Puedo cancelar?", r: "Cuando quieras.", ico: "heart", color: "miel" },
];
