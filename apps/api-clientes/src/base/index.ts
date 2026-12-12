/** Lo que cada cajón usa de la base. Importa de aquí: `import { porNegocio, requiereSesion, … } from '../base'`. */
export type { Entorno, Variables } from './tipos';
export { rastreo, registrar, registrarEn, HEADER_RASTREO } from './rastreo';
export { FalloApi, validar, validarSalida, validarCuerpo, alFallar, noEncontrado, servicioExternoCaido } from './errores';
export { porNegocio, publico, type ConstruirConsultas, type Fila, type SqlTx } from './db';
export { requiereSesion, abrirSesion, cerrarSesion } from './sesion';
export { esSesionDemo, contactoDemo } from './demo';
export { llamarIA, interruptor, Interruptor } from './ia';
export { cors } from './cors';
export { csrf, contraCsrf, WEBHOOKS_FIRMADOS, RUTA_META_WEBHOOK } from './csrf';
export { sinSesion, fuenteDe, type SqlNeon } from './db';
export { puertosDe, PUERTOS_POR_DEFECTO, type Puertos, type PuertosInyectables, type Reloj, type IA, type Archivos, type Mensajes, type AvisoInterno, type EventoInterno, type MensajeSaliente } from './puertos';
export { enSegundoPlano } from './segundo-plano';
export { inyectarPuertos } from './inyectar';
export { leerEscalera, ESCALERA_POR_DEFECTO, type PeldanoEscalera, type Escalon } from './ia-escalera';
export {
  revisarTope, registrarEjecucion, reintentableIA, clasificarFallo, FalloOpenRouter, FRASES_SIN_IA,
  type ProductoIA, type ResultadoIA, type Ejecucion,
} from './ia-gasto';
export { IAOpenRouter, iaOpenRouterDe, reintentableOpenRouter, type LlavesOpenRouter } from './openrouter';
