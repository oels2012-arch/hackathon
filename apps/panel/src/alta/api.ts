/**
 * Cliente fino de las rutas /alta* (back de Diego, api-clientes). Valida cada respuesta con el contrato de
 * apps/shared/src/alta.ts y manda siempre la `version` leída: si otro canal (la voz) cambió el avance → 409.
 * Misma cookie de sesión que el panel (`credentials: 'include'`).
 */
import {
  ArchivoSubidoEsquema, AvanceAltaEsquema, AvanceYGuionEsquema, ErrorApiEsquema, GuionAltaEsquema, PlaticaAltaEsquema, PedirArchivoEsquema, PlantillaAplicadaEsquema,
  PublicadoAltaEsquema, RevisionAltaEsquema, SiguienteAltaEsquema,
  type ArchivoSubido, type AvanceAlta, type DecidirPropuestasEntrada, type GuardarDatoEntrada, type GIROS,
  type PasoAlta, type PedirArchivo, type PlantillaAplicada, type PublicadoAlta, type RevisionAlta, type SiguienteAlta,
  type AvanceYGuion, type GuionAlta, type PerfilEntrada, type PlaticaAlta,
} from '@deskathon/shared';
import type { z } from 'zod';
import { API } from '../config';

export type Giro = (typeof GIROS)[number];

/** Misma puerta que todo el panel: /api del mismo dominio en la nube, localhost:8787 en la Mac (src/config.ts). */
export const API_CLIENTES = API;

/** Error de la API en palabras simples. `estado` 409 = otro canal cambió el avance; 401 = sin sesión. */
export class ErrorAlta extends Error {
  constructor(readonly estado: number, readonly codigo: string, mensaje: string, readonly campos: { campo: string; mensaje: string }[] = []) {
    super(mensaje);
  }
  get choque() { return this.estado === 409; }
  get sinSesion() { return this.estado === 401; }
}

export type Pedir = (url: string, init: RequestInit) => Promise<Response>;

export interface ApiAlta {
  empezar(nombre: string, giro?: string): Promise<AvanceAlta>;
  avance(): Promise<AvanceAlta>;
  siguiente(): Promise<SiguienteAlta>;
  revision(): Promise<RevisionAlta>;
  guardar(e: GuardarDatoEntrada): Promise<AvanceAlta>;
  plantilla(giro: Giro, version?: number): Promise<PlantillaAplicada>;
  pedirArchivo(que: PedirArchivo['que']): Promise<PedirArchivo>;
  subir(nombre: string, contenido_base64: string): Promise<ArchivoSubido>;
  decidir(e: Partial<DecidirPropuestasEntrada>): Promise<AvanceAlta>;
  avanzar(version?: number): Promise<AvanceAlta>;
  saltar(version?: number): Promise<AvanceAlta>;
  /** Regresa a un paso anterior (p. ej. al equipo para quitar personas). */
  volver(paso: PasoAlta, version?: number): Promise<AvanceAlta>;
  publicar(version?: number): Promise<PublicadoAlta>;
  /** T-041 (opcionales: una API vieja no las tiene y el alta sigue como antes). */
  guion?(): Promise<GuionAlta>;
  platica?(texto: string, version?: number): Promise<PlaticaAlta>;
  perfil?(e: PerfilEntrada): Promise<AvanceYGuion>;
  acomodar?(version?: number): Promise<AvanceYGuion>;
}

export function crearApiAlta(base = API_CLIENTES, pedir: Pedir = (u, i) => fetch(u, i)): ApiAlta {
  async function llamar<T>(esquema: z.ZodType<T>, ruta: string, cuerpo?: unknown): Promise<T> {
    let r: Response;
    try {
      r = await pedir(base + ruta, {
        method: cuerpo === undefined ? 'GET' : 'POST',
        credentials: 'include',
        headers: cuerpo === undefined ? {} : { 'content-type': 'application/json' },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      });
    } catch {
      throw new ErrorAlta(0, 'SIN_RED', 'No hay conexión. Revisa tu internet e intenta de nuevo.');
    }
    const j: unknown = await r.json().catch(() => null);
    if (!r.ok) {
      const e = ErrorApiEsquema.safeParse(j);
      if (e.success) throw new ErrorAlta(r.status, e.data.error.codigo, e.data.error.mensaje, e.data.error.campos);
      throw new ErrorAlta(r.status, 'INTERNO', 'Algo salió mal. Intenta de nuevo.');
    }
    const ok = esquema.safeParse(j);
    if (!ok.success) throw new ErrorAlta(r.status, 'INTERNO', 'La respuesta no vino completa. Intenta de nuevo.');
    return ok.data;
  }
  const v = (version?: number) => (version === undefined ? {} : { version });
  return {
    empezar: (nombre, giro) => llamar(AvanceAltaEsquema, '/alta', { nombre, ...(giro ? { giro } : {}) }),
    avance: () => llamar(AvanceAltaEsquema, '/alta'),
    siguiente: () => llamar(SiguienteAltaEsquema, '/alta/siguiente'),
    revision: () => llamar(RevisionAltaEsquema, '/alta/revision'),
    guardar: (e) => llamar(AvanceAltaEsquema, '/alta/datos', e),
    plantilla: (giro, version) => llamar(PlantillaAplicadaEsquema, '/alta/plantilla', { giro, ...v(version) }),
    pedirArchivo: (que) => llamar(PedirArchivoEsquema, '/alta/pedir-archivo', { que }),
    subir: (nombre, contenido_base64) => llamar(ArchivoSubidoEsquema, '/alta/archivos', { nombre, contenido_base64 }),
    decidir: (e) => llamar(AvanceAltaEsquema, '/alta/propuestas', { confirmar: [], corregir: [], descartar: [], ...e }),
    avanzar: (version) => llamar(AvanceAltaEsquema, '/alta/avanzar', v(version)),
    saltar: (version) => llamar(AvanceAltaEsquema, '/alta/saltar', v(version)),
    volver: (paso, version) => llamar(AvanceAltaEsquema, '/alta/volver', { paso, ...v(version) }),
    publicar: (version) => llamar(PublicadoAltaEsquema, '/alta/publicar', v(version)),
    guion: () => llamar(GuionAltaEsquema, '/alta/guion'),
    platica: (texto, version) => llamar(PlaticaAltaEsquema, '/alta/platica', { texto, ...v(version) }),
    perfil: (e) => llamar(AvanceYGuionEsquema, '/alta/perfil', e),
    acomodar: (version) => llamar(AvanceYGuionEsquema, '/alta/acomodar', v(version)),
  };
}
