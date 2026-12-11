// Archivos, Mensajes y AvisoInterno en memoria (se ven en la demo local y en pruebas). Sin red.
import type { Archivos, AvisoInterno, EventoInterno, MensajeSaliente, Mensajes } from '../puertos';

export class ArchivosEnMemoria implements Archivos {
  readonly guardados = new Map<string, { datos: Uint8Array; tipo: string }>();
  async guardar(clave: string, datos: Uint8Array, tipo: string): Promise<void> {
    this.guardados.set(clave, { datos: datos.slice(), tipo });
  }
  async leer(clave: string) {
    return this.guardados.get(clave) ?? null;
  }
}

export class BandejaMensajes implements Mensajes {
  readonly enviados: (MensajeSaliente & { id: string })[] = [];
  async enviar(m: MensajeSaliente): Promise<{ id: string }> {
    const id = `msj-${this.enviados.length + 1}`;
    this.enviados.push({ ...m, id });
    return { id };
  }
}

export class AvisoInternoEnMemoria implements AvisoInterno {
  readonly eventos: EventoInterno[] = [];
  async avisar(e: EventoInterno): Promise<void> {
    this.eventos.push(structuredClone(e));
  }
}
