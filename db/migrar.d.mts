/** Tipos de migrar.mjs (para importarlo desde TypeScript: base local con PGlite y pruebas). */
export interface EjecutorSql {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
}
export interface OpcionesMigrar {
  /** false = solo migraciones, sin ninguna semilla (base vacía: la demo T-090). Por defecto true. */
  semillas?: boolean;
  /** Incluye semillas 9xxx (segundo negocio de prueba). Nunca en main. */
  incluirPrueba?: boolean;
  forzarSemillas?: boolean;
  log?: (linea: string) => void;
  raiz?: string;
  base?: 'clientes' | 'interno';
}
export const RAIZ_DB: string;
export function archivos(carpeta: 'migraciones' | 'semilla', raiz?: string, base?: 'clientes' | 'interno'): { nombre: string; sql: string }[];
export function sqlRoles(rol: string, raiz?: string): string;
export function aplicarMigraciones(db: EjecutorSql, op?: OpcionesMigrar): Promise<string[]>;
