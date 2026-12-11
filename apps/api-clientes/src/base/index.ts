/** Lo que cada cajón usa de la base. Importa de aquí: `import { porNegocio, requiereSesion, … } from '../base'`. */
export type { Entorno, Variables } from './tipos';
export { rastreo, registrar, registrarEn, HEADER_RASTREO } from './rastreo';
export { FalloApi, validar, validarSalida, validarCuerpo, alFallar, noEncontrado } from './errores';
export { porNegocio, publico, type ConstruirConsultas, type Fila, type SqlTx } from './db';
export { requiereSesion, abrirSesion, cerrarSesion } from './sesion';
export { llamarIA, interruptor, Interruptor } from './ia';
export { cors } from './cors';
export { csrf, contraCsrf } from './csrf';
