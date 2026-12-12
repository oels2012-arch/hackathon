/** Voz gratis del panel (sin IA para entender): Whisper → catálogo de frases → respuesta con frases plantilla. */
export { useVozGratis, type EstadoVoz, type OpcionesVozGratis, type Tiempos } from './useVozGratis';
export { entender, sugerencias, type Contexto, type Entendido, type Intencion, type DatosIntencion, type Dia, type Hora, type Periodo, type IdIntencion } from './entender';
export { INTENCIONES, EJEMPLOS } from './catalogo';
export { responder, juntar, clavesPieza, FIJAS, type Hechos, type Pieza, type Respuesta } from './respuestas';
export { hablar, usarGrabada, modoVoz, precargar, VOZ_IQUORA } from './hablar';
export { normalizar } from './normalizar';
