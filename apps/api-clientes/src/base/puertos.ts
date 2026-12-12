/**
 * Puertos: todo lo externo entra por aquí (specs/backend.md §2). Los cajones nunca importan un proveedor;
 * piden el puerto con `puertosDe(c)`. En producción salen los valores por defecto de abajo (o lo que se
 * conecte después: R2, WhatsApp, api-interna, Claude). En local y pruebas se inyectan versiones simuladas
 * con `crearApp(puertos)` (ver `simulados/`). Sin inyección, el Worker se comporta como antes.
 *
 * La base de datos NO es un puerto aparte: es `c.var.sql` (misma forma que el driver de Neon) y se usa
 * solo por `porNegocio` / `sinSesion` / `publico` de `db.ts`.
 */
import type { Context } from 'hono';
import type { NeonQueryFunction } from '@neondatabase/serverless';
import { FalloApi } from './errores';
import { registrar } from './rastreo';
import type { Entorno } from './tipos';

/** Lo que devuelve `neon(url)`; la base local (PGlite) imita esta forma. */
export type SqlNeon = NeonQueryFunction<false, false>;

export interface Reloj {
  ahora(): Date;
}

/** Pedido a la IA, neutral al proveedor. Siempre se llama dentro de `llamarIA` (tiempo límite + corte). */
export interface PeticionRedactar {
  tarea: string;
  prompt: string;
}
export interface PeticionExtraer {
  tipo: string;
  contenido: string;
  vocabulario?: unknown;
  /** Id del archivo que se lee (T-012 R11): liga la fila de `ia_ejecucion` con su archivo. Nunca su contenido. */
  archivoId?: string;
}
export interface IA {
  redactar(p: PeticionRedactar, senal: AbortSignal): Promise<string>;
  extraer(p: PeticionExtraer, senal: AbortSignal): Promise<unknown>;
}

/** Archivos que sube el dueño (R2 `deskathon-archivos` en la nube). */
export interface Archivos {
  guardar(clave: string, datos: Uint8Array, tipo: string): Promise<void>;
  leer(clave: string): Promise<{ datos: Uint8Array; tipo: string } | null>;
}

export interface MensajeSaliente {
  /** Teléfono. */
  a: string;
  texto: string;
  canal: 'whatsapp' | 'sms' | 'correo';
}
export interface Mensajes {
  enviar(m: MensajeSaliente): Promise<{ id: string }>;
}

/** Aviso de api-clientes a api-interna (T-060). Nunca lleva datos personales del cliente. */
export interface EventoInterno {
  tipo: 'negocio_nuevo' | 'cita_creada' | 'cita_cancelada' | (string & {});
  negocio_id: string;
  datos: Record<string, unknown>;
}
export interface AvisoInterno {
  avisar(e: EventoInterno): Promise<void>;
}

export interface Puertos {
  reloj: Reloj;
  ia: IA;
  archivos: Archivos;
  mensajes: Mensajes;
  avisoInterno: AvisoInterno;
}

/** Puertos inyectables (local/pruebas): los de arriba + la base. */
export type PuertosInyectables = Partial<Puertos> & { sql?: SqlNeon; sqlStripe?: SqlNeon };

// ── Valores por defecto (producción hoy) ─────────────────────────────────────────────────────────
export const relojSistema: Reloj = { ahora: () => new Date() };

/** Sin proveedor conectado: la IA "no está disponible" (503 con la forma única). */
export const iaSinConectar: IA = {
  async redactar() {
    throw new FalloApi('IA_NO_DISPONIBLE', { causa: 'IA sin conectar' });
  },
  async extraer() {
    throw new FalloApi('IA_NO_DISPONIBLE', { causa: 'IA sin conectar' });
  },
};

export const archivosSinConectar: Archivos = {
  async guardar() {
    throw new FalloApi('INTERNO', { causa: 'Archivos (R2) sin conectar' });
  },
  async leer() {
    throw new FalloApi('INTERNO', { causa: 'Archivos (R2) sin conectar' });
  },
};

export const mensajesSinConectar: Mensajes = {
  async enviar() {
    throw new FalloApi('INTERNO', { causa: 'Mensajes (WhatsApp) sin conectar' });
  },
};

/**
 * Envío "de demo": NO manda nada real (aún no hay WhatsApp conectado). Solo deja constancia en el log de que se
 * mandaría, SIN datos personales (ni teléfono, ni nombre, ni el texto: solo canal y largo). El flujo sigue: por
 * ejemplo "sí, avísale" del llenahuecos deja la oferta como enviada en vez de deshacerla con un 500.
 * Es el valor por defecto en producción mientras no exista un envío real; cuando exista, se cambia aquí.
 */
export const mensajesDemo: Mensajes = {
  async enviar(m) {
    const id = `demo-${crypto.randomUUID()}`;
    registrar('info', 'mensaje_demo_no_enviado', { id, canal: m.canal, caracteres: m.texto.length });
    return { id };
  },
};

/** Sin api-interna conectada: deja constancia en el log (sin datos) y no falla. */
export const avisoSinConectar: AvisoInterno = {
  async avisar(e) {
    registrar('info', 'aviso_interno_sin_conectar', { tipo: e.tipo });
  },
};

export const PUERTOS_POR_DEFECTO: Puertos = {
  reloj: relojSistema,
  ia: iaSinConectar,
  archivos: archivosSinConectar,
  mensajes: mensajesDemo,   // sin WhatsApp real: no manda nada, solo lo anota (sin datos personales)
  avisoInterno: avisoSinConectar,
};

/** Los puertos de esta petición (los inyectados o, si no hay, los por defecto). */
export function puertosDe(c: Context<Entorno>): Puertos {
  return {
    reloj: c.get('reloj') ?? PUERTOS_POR_DEFECTO.reloj,
    ia: c.get('ia') ?? PUERTOS_POR_DEFECTO.ia,
    archivos: c.get('archivos') ?? PUERTOS_POR_DEFECTO.archivos,
    mensajes: c.get('mensajes') ?? PUERTOS_POR_DEFECTO.mensajes,
    avisoInterno: c.get('avisoInterno') ?? PUERTOS_POR_DEFECTO.avisoInterno,
  };
}
