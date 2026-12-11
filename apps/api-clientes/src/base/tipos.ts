/** Tipos comunes del Worker: bindings (Env, ver env.d.ts) y variables por petición (c.var). */
export type Variables = {
  /** Identificador de rastreo de la petición (R16). */
  rastreo: string;
  /** Negocio de la sesión; lo pone `requiereSesion`. */
  negocioId: string;
};

export type Entorno = { Bindings: Env; Variables: Variables };
