// Punto de entrada de api-interna. Modo local (11 dic): PGlite + puertos simulados; el Worker real llega con Neon.
export { crearApp, type App, type FuentePuertos } from './app';
export type { Puertos, BaseDatos, Consultor, Reloj } from './base/puertos';
export { FalloApi } from './base/errores';
export { reconstruirMetricas } from './metricas/consultas';
