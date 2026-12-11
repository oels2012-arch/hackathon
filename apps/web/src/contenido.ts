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

// Estela de íconos (los mismos del logo)
export const estela: { icono: string; color: ColorIcono }[] = [
  { icono: "calendar", color: "verde" },
  { icono: "clock", color: "azul" },
  { icono: "scissors", color: "rosa" },
  { icono: "bell", color: "miel" },
  { icono: "mic", color: "uva" },
  { icono: "calendar-check", color: "verde" },
  { icono: "user", color: "azul" },
  { icono: "star", color: "miel" },
  { icono: "message-circle", color: "rosa" },
  { icono: "map-pin", color: "uva" },
  { icono: "chart-column", color: "verde" },
  { icono: "list", color: "azul" },
];

export const portada = {
  antes: "Tu",
  despues: "ya quedó.",
  sub: "Tus clientes apartan solos. Tú solo hablas.",
  srTitulo: "Tu negocio ya quedó.",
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

export const facil = {
  ejemplo: "Ejemplo: El Güero Barbería",
  pasos: [
    {
      titulo: "Cuéntale tu negocio.",
      voz: "Tengo una barbería con 3 barberos, abro de 10 a 8",
    },
    {
      titulo: "Sube tu lista de precios.",
      lista: ["Corte ....... 150", "Barba ...... 100", "Corte+barba . 220"],
      servicios: [
        { nombre: "Corte", precio: "$150" },
        { nombre: "Barba", precio: "$100" },
        { nombre: "Corte + barba", precio: "$220" },
      ],
    },
    { titulo: "Tu página ya quedó." },
  ],
};

export const reservan = {
  titulo: "Tus clientes apartan en 3 toques.",
  pasos: ["Servicio", "Hora", "¡Listo!"],
  horas: ["12:00", "1:30", "4:00", "5:30"],
  calendarios: ["Agregar a Google Calendar", "Agregar a Apple Calendar"],
  aviso: "Mañana 4:00 p. m. · Corte con Toño",
};

export const reagenda = {
  titulo: "Nadie se queda sin su cita.",
  sub: "Si alguien cancela, la lista de espera toma su lugar.",
  agenda: [
    { hora: "2:00", quien: "Ana" },
    { hora: "3:00", quien: "Pedro" },
    { hora: "4:00", quien: "Carlos", cancela: true, entra: "Luis" },
    { hora: "5:00", quien: "Memo" },
  ],
  mensajes: [
    { texto: "Carlos canceló su cita de las 4:00.", tipo: "sistema" },
    { texto: "Luis está en lista de espera y puede a las 4. ¿Le aviso?", tipo: "app" },
    { texto: "Sí", tipo: "tu" },
    { texto: "Listo. Luis ya tiene su cita.", tipo: "app" },
  ],
};

export const panel = {
  titulo: "Pregúntale. La pantalla responde.",
  pregunta: "¿Cómo nos fue esta semana?",
  sub: "El panel se adapta a ti.",
  barras: [
    { quien: "Toño", valor: 8400, color: "verde" as ColorIcono },
    { quien: "Memo", valor: 6100, color: "azul" as ColorIcono },
    { quien: "Beto", valor: 4700, color: "uva" as ColorIcono },
  ],
};

// PROPUESTA (falta sí de Eddy): palabras enormes, una por pantalla, entre momentos.
export const enormes = { hablas: "Hablas.", apartan: "Apartan.", quedo: "¡Quedó!" };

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
