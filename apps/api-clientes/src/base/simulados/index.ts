/**
 * Versiones simuladas de los puertos (local y pruebas, sin red). Nunca se importan desde index.ts del Worker.
 * @example
 *   const base = await crearBaseLocal();
 *   const p = crearPuertosSimulados({ sql: base.sql, reloj: new RelojFijo(new Date()) });
 *   const app = crearApp(p);
 */
import type { Puertos, SqlNeon } from '../puertos';
import { relojSistema } from '../puertos';
import { IASimulada } from './ia';
import { ArchivosEnMemoria, AvisoInternoEnMemoria, BandejaMensajes } from './memoria';

export { IASimulada } from './ia';
export { ArchivosEnMemoria, AvisoInternoEnMemoria, BandejaMensajes } from './memoria';
export { RelojFijo } from './reloj';
export { SegundoPlanoSimulado } from './segundo-plano';
export { crearBaseLocal, reaplicar, sqlLocal, type BaseLocal } from './bd-pglite';

export interface PuertosSimulados extends Puertos {
  sql: SqlNeon;
  ia: IASimulada;
  archivos: ArchivosEnMemoria;
  mensajes: BandejaMensajes;
  avisoInterno: AvisoInternoEnMemoria;
}

/** Todo simulado; la base se pasa (PGlite de crearBaseLocal). */
export function crearPuertosSimulados(op: { sql: SqlNeon } & Partial<Omit<PuertosSimulados, 'sql'>>): PuertosSimulados {
  return {
    sql: op.sql,
    reloj: op.reloj ?? relojSistema,
    ia: op.ia ?? new IASimulada(),
    archivos: op.archivos ?? new ArchivosEnMemoria(),
    mensajes: op.mensajes ?? new BandejaMensajes(),
    avisoInterno: op.avisoInterno ?? new AvisoInternoEnMemoria(),
  };
}
