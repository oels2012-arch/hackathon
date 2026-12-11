// IA simulada: respuestas fijas por tarea/tipo, programables en pruebas. Sin red. Se usa detrás de llamarIA.
import type { IA, PeticionExtraer, PeticionRedactar } from '../puertos';

type Respuesta<P, R> = R | Error | ((p: P) => R | Promise<R>);

export class IASimulada implements IA {
  readonly llamadas: { metodo: 'redactar' | 'extraer'; peticion: PeticionRedactar | PeticionExtraer }[] = [];
  private textos = new Map<string, Respuesta<PeticionRedactar, string>>();
  private extracciones = new Map<string, Respuesta<PeticionExtraer, unknown>>();

  programarRedactar(tarea: string, r: Respuesta<PeticionRedactar, string>): this {
    this.textos.set(tarea, r);
    return this;
  }
  programarExtraer(tipo: string, r: Respuesta<PeticionExtraer, unknown>): this {
    this.extracciones.set(tipo, r);
    return this;
  }

  async redactar(p: PeticionRedactar, senal: AbortSignal): Promise<string> {
    this.llamadas.push({ metodo: 'redactar', peticion: p });
    return resolver(this.textos.get(p.tarea), p, senal, `[IA simulada] ${p.tarea}`);
  }
  async extraer(p: PeticionExtraer, senal: AbortSignal): Promise<unknown> {
    this.llamadas.push({ metodo: 'extraer', peticion: p });
    return resolver(this.extracciones.get(p.tipo), p, senal, {});
  }
}

async function resolver<P, R>(r: Respuesta<P, R> | undefined, p: P, senal: AbortSignal, porDefecto: R): Promise<R> {
  if (senal.aborted) throw senal.reason;
  if (r === undefined) return porDefecto;
  if (r instanceof Error) throw r;
  if (typeof r === 'function') return (r as (p: P) => R | Promise<R>)(p);
  return r;
}
