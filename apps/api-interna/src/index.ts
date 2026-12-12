/**
 * deskathon-api-interna — Worker de la operación interna (cuenta Deskathon Interno).
 * En el Worker la base sale de `env.DATABASE_URL_INTERNA` (Neon) y el reloj es el del sistema.
 * En pruebas se usa `crearApp({ bd: PGlite, reloj: RelojFijo })` directo desde ./app (no desde aquí).
 * Solo se exporta el `default` (Workers trata los exports con nombre como entrypoints).
 */
import { crearApp } from './app';
import { baseNeon } from './base/bd-neon';
import { relojSistema } from './base/simulados/reloj';

const app = crearApp((env) => ({ bd: baseNeon(env?.DATABASE_URL_INTERNA), reloj: relojSistema }));

export default app;

export type { App, FuentePuertos } from './app';
export type { Puertos, BaseDatos, Consultor, Reloj } from './base/puertos';
