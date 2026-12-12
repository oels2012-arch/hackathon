/** Tipos comunes del Worker: bindings (Env, ver env.d.ts) y variables por petición (c.var). */
import type { Archivos, AvisoInterno, IA, Mensajes, Reloj, SqlNeon } from './puertos';

export type Variables = {
  /** Identificador de rastreo de la petición (R16). */
  rastreo: string;
  /** Negocio de la sesión; lo pone `requiereSesion`. */
  negocioId: string;
  // Puertos inyectados (solo local y pruebas, vía crearApp(puertos)). En producción quedan vacíos
  // y se usan DATABASE_URL y los valores por defecto de puertos.ts. Léelos con puertosDe(c).
  sql?: SqlNeon;
  /** Base con el rol app_stripe (solo activar/bajar/reiniciar plan). Local y pruebas; en el Worker, DATABASE_URL_STRIPE. */
  sqlStripe?: SqlNeon;
  reloj?: Reloj;
  ia?: IA;
  archivos?: Archivos;
  mensajes?: Mensajes;
  avisoInterno?: AvisoInterno;
};

export type Entorno = { Bindings: Env; Variables: Variables };
