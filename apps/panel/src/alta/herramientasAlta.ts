/**
 * Client tools del modo alta (ElevenLabs, adr/0006). Cada una llama la API del alta y devuelve al agente UNA frase
 * corta con lo que debe decir (y lo mínimo para la siguiente llamada), nunca el JSON completo del avance.
 * Después de cada escritura la pantalla relee (`flujo.releer`): voz y pantalla muestran lo mismo.
 *
 * `avanzar` y `publicar` por voz = propuesta P1 (T-105, espera el sí de Diego para entrar a apps/shared).
 * Quedan listas aquí pero apagadas con CON_P1 = false: la pantalla ya lo hace con botones.
 */
import type { PedirArchivo, SiguienteAlta } from '@deskathon/shared';
import { ErrorAlta } from './api';
import type { FlujoAlta } from './flujo';
import { mensajeDe } from './flujo';
import type { Giro } from './api';

/** Prende cuando T-105 esté en main (HERRAMIENTAS_ALTA con avanzar/publicar) y la rama del agente las tenga. */
export const CON_P1 = false;

/** Lo que el agente necesita para preguntar y luego guardar. */
export function fraseSiguiente(s: SiguienteAlta): string {
  if (s.accion === 'publicado') return 'Listo: el negocio ya está publicado. Felicítalo y despídete.';
  if (s.accion === 'publicar') return 'Ya está todo. Dile que revise el resumen en pantalla y que toque "Sí, publicar" cuando esté de acuerdo.';
  if (s.accion === 'avanzar') return 'Este paso ya quedó. Dile que toque "Seguir" en pantalla.';
  const p = s.pregunta!;
  const r = s.responder_con;
  const como = r
    ? r.herramienta === 'aplicar_plantilla'
      ? 'Guarda la respuesta con aplicar_plantilla (giro).'
      : `Guarda la respuesta con guardar_dato, campo "${r.campo}", valor = ${JSON.stringify(r.base)} + lo que conteste.`
    : 'Esto se contesta en pantalla; dile que toque el botón.';
  const opciones = p.opciones?.length ? ` Opciones: ${p.opciones.join(', ')}.` : '';
  return `Pregunta: ${p.pregunta}${opciones} ${como}`;
}

export interface ManosAlta {
  /** Abre el selector de archivo en pantalla. */
  abrirArchivo: (que: PedirArchivo['que']) => void;
}

export function herramientasAlta(flujo: FlujoAlta, manos: ManosAlta) {
  const despues = async (pre: string) => {
    await flujo.releer();
    const s = flujo.estado.siguiente;
    return s ? `${pre} ${fraseSiguiente(s)}` : pre;
  };
  const seguro = (f: (p: never) => Promise<string>) => async (p: never) => {
    try { return await f(p); } catch (e) {
      if (e instanceof ErrorAlta && e.choque) return despues('La pantalla cambió algo al mismo tiempo; ya releí.');
      return `No se guardó: ${mensajeDe(e)} Pregúntale de nuevo.`;
    }
  };
  const tools = {
    siguiente_pregunta: seguro(async () => {
      await flujo.releer();
      return fraseSiguiente(flujo.estado.siguiente!);
    }),
    guardar_dato: seguro(async ({ campo, valor }: { campo: string; valor: Record<string, unknown> }) => {
      await flujo.api.guardar({ campo: campo as never, valor, canal: 'voz' });
      return despues('Guardado.');
    }),
    aplicar_plantilla: seguro(async ({ giro }: { giro: Giro }) => {
      const r = await flujo.api.plantilla(giro);
      const ej = r.ejemplos.slice(0, 3).map((e) => e.nombre).join(', ');
      return despues(`Listo, ya uso las palabras de su giro.${ej ? ` Ejemplos para sugerir: ${ej}.` : ''}`);
    }),
    pedir_archivo: seguro(async ({ que }: { que: PedirArchivo['que'] }) => {
      const r = await flujo.api.pedirArchivo(que);
      manos.abrirArchivo(que);
      return `Dile: "${r.mensaje}" Ya le abrí el selector en pantalla. Cuando lo suba, llama siguiente_pregunta.`;
    }),
  };
  if (!CON_P1) return tools;
  return {
    ...tools,
    avanzar: seguro(async () => {
      await flujo.avanzar();
      return fraseSiguiente(flujo.estado.siguiente!);
    }),
    /** Solo con un sí claro del dueño, después de leerle el resumen. */
    publicar: seguro(async ({ confirmado }: { confirmado: boolean }) => {
      const ok = await flujo.publicar(confirmado === true);
      if (ok) return 'Publicado. Dile que su liga ya está en pantalla.';
      if (flujo.estado.limitePlan) return `${flujo.estado.limitePlan} Dile que puede ver planes o quitar personas en pantalla.`;
      return flujo.estado.aviso ?? 'No se publicó.';
    }),
  };
}
