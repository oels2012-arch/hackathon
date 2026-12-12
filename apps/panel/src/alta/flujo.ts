/**
 * Flujo del alta, sin React (se prueba solo). Fuente única de verdad = AvanceAlta de la API: voz y pantalla leen
 * lo mismo. Reglas críticas:
 *  - Publicar SOLO con un sí explícito (`confirmado === true`), y "publicado" solo si la API lo confirma (R16–R18).
 *  - 409 (la voz u otra pestaña cambió el avance): se relee y se repite la pregunta vigente; nunca se reintenta a
 *    ciegas (no duplica) ni se muestra error técnico (R8).
 *  - 401 (sin sesión): regresa al inicio a pedir el nombre del negocio (R1).
 */
import type { ArchivoAlta, AvanceAlta, GuionAlta, PublicadoAlta, RevisionAlta, SiguienteAlta } from '@deskathon/shared';
import { ErrorAlta, type ApiAlta } from './api';
import { aBase64, revisarArchivo, type ArchivoParaRevisar } from './archivo';
import { interpretar, type AccionAlta } from './interpretar';
import { esTemaPerfil, interpretarPerfil } from './perfil';

export type FaseAlta = 'cargando' | 'empezar' | 'platica' | 'revision' | 'publicado';

export interface EstadoAlta {
  fase: FaseAlta;
  avance: AvanceAlta | null;
  siguiente: SiguienteAlta | null;
  revision: RevisionAlta | null;
  publicado: PublicadoAlta | null;
  /** T-041: qué platicar ahora (de lo general a lo particular). null = API vieja: se sigue con `siguiente`. */
  guion: GuionAlta | null;
  /** Reacción corta de la IA a la última respuesta ("¡Dos barberos!"). */
  dicho: string | null;
  /** true = la última respuesta la entendió la IA; false = reglas sin IA. */
  conIA: boolean;
  /** Lo que acaba de leer el Lector (para los motion graphics) hasta que el dueño decide. */
  leido: { archivo: ArchivoAlta; nuevas: string[] } | null;
  /** Una frase para el dueño (error simple o aviso). Nunca técnica. */
  aviso: string | null;
  ocupado: false | 'guardando' | 'pensando' | 'leyendo' | 'publicando';
  /** El equipo pasa del límite del plan (403 con campos[0].campo = 'plan'): el mensaje de la API. */
  limitePlan: string | null;
}

export const ESTADO_INICIAL: EstadoAlta = {
  fase: 'cargando', avance: null, siguiente: null, revision: null, publicado: null, leido: null, aviso: null, ocupado: false,
  guion: null, dicho: null, conIA: false, limitePlan: null,
};

/** La pregunta que se muestra (y se dice en voz): la del guion si hay; si no, la de siempre. */
export function preguntaVigente(e: Pick<EstadoAlta, 'guion' | 'siguiente'>): string {
  return e.guion?.pregunta ?? e.siguiente?.pregunta?.pregunta ?? '';
}

export const AVISO_CHOQUE = 'Se actualizó desde la otra plática. Seguimos desde aquí.';

type Archivo = ArchivoParaRevisar & Blob;

export class FlujoAlta {
  estado: EstadoAlta = ESTADO_INICIAL;
  private oyentes = new Set<() => void>();

  constructor(readonly api: ApiAlta, private base64: (f: Blob) => Promise<string> = aBase64) {}

  oir(f: () => void) { this.oyentes.add(f); return () => { this.oyentes.delete(f); }; }
  private poner(p: Partial<EstadoAlta>) { this.estado = { ...this.estado, ...p }; this.oyentes.forEach((f) => f()); }
  private get version() { return this.estado.avance?.version; }

  /** Lee avance + siguiente y decide la fase. Sin sesión → empezar. */
  async iniciar() {
    try {
      const avance = await this.api.avance();
      await this.conAvance(avance);
    } catch (e) {
      if (e instanceof ErrorAlta && e.sinSesion) this.poner({ ...ESTADO_INICIAL, fase: 'empezar' });
      else this.poner({ fase: 'empezar', aviso: mensajeDe(e) });
    }
  }

  async empezar(nombre: string) {
    const n = nombre.trim();
    if (!n) { this.poner({ aviso: '¿Cómo se llama tu negocio?' }); return; }
    await this.intentar('guardando', async () => this.conAvance(await this.api.empezar(n)));
  }

  /** true = el dueño regresó a un paso a propósito (quitar personas): no se acomoda solo hasta que conteste algo. */
  private regreso = false;

  /** La API vieja no tiene /alta/guion: se recuerda para no preguntar de nuevo. */
  private sinGuion = false;

  private async leerGuion(): Promise<GuionAlta | null> {
    if (this.sinGuion || !this.api.guion) return null;
    try { return await this.api.guion(); } catch (e) {
      if (e instanceof ErrorAlta && (e.estado === 404 || e.estado === 405)) this.sinGuion = true;
      else if (e instanceof ErrorAlta && e.sinSesion) throw e;
      return null;
    }
  }

  /** Con el avance nuevo: pide la siguiente pregunta (y el guion) y, si toca, la revisión. */
  private async conAvance(avance: AvanceAlta, dado?: GuionAlta | null, vueltas = 0): Promise<void> {
    const [siguiente, guion] = await Promise.all([this.api.siguiente(), dado !== undefined && dado !== null ? Promise.resolve(dado) : this.leerGuion()]);
    if (siguiente.accion === 'publicado') {
      this.poner({ avance, siguiente, guion, fase: 'publicado', publicado: this.estado.publicado ?? { slug: avance.negocio.slug, liga: avance.liga, avance } });
      return;
    }
    // Ya se platicó todo pero el paso no llegó a revisión: se acomoda (solo avanza; nunca publica).
    // Si el dueño regresó a propósito (quitar personas), no se le empuja hacia adelante.
    if (guion?.accion === 'publicar' && avance.paso !== 'revision' && this.api.acomodar && vueltas < 1 && !this.regreso) {
      const r = await this.api.acomodar(avance.version);
      await this.conAvance(r.avance, r.guion, vueltas + 1);
      return;
    }
    if (siguiente.accion === 'publicar' && (!guion || guion.accion === 'publicar')) {
      const revision = await this.api.revision();
      this.poner({ avance, siguiente, guion, revision, fase: 'revision' });
      return;
    }
    this.poner({ avance, siguiente, guion, revision: null, fase: 'platica' });
  }

  /** Relee todo (después de un 409 o cuando la voz guardó algo). */
  async releer() {
    try { await this.conAvance(await this.api.avance()); } catch (e) { this.fallo(e); }
  }

  private fallo(e: unknown) {
    if (e instanceof ErrorAlta && e.sinSesion) { this.poner({ ...ESTADO_INICIAL, fase: 'empezar', aviso: 'Tu sesión se cerró. Empecemos de nuevo.' }); return; }
    if (e instanceof ErrorAlta && e.choque) { this.poner({ aviso: AVISO_CHOQUE }); void this.releer(); return; }
    this.poner({ aviso: mensajeDe(e) });
  }

  private async intentar(ocupado: EstadoAlta['ocupado'], f: () => Promise<void>): Promise<boolean> {
    this.poner({ ocupado, aviso: null });
    try { await f(); return true; } catch (e) { this.fallo(e); return false; } finally { this.poner({ ocupado: false }); }
  }

  /**
   * Respuesta escrita, hablada o botón. Con guion (T-041): confirmar → reglas; botón del perfil → /alta/perfil;
   * lo demás → la IA (/alta/platica). Si la IA no está (sin_ia, tope, API vieja) → reglas sin IA y /alta/acomodar.
   */
  async responder(texto: string): Promise<boolean> {
    this.regreso = false;
    const g = this.estado.guion;
    const s = this.estado.siguiente;
    if (!g) return this.responderConReglas(texto);
    if (g.accion === 'confirmar' || s?.faltante?.tipo === 'confirmar') return this.responderConReglas(texto, true);
    // Botones: no gastan IA (perfil → /alta/perfil; giro → plantilla).
    if (esTemaPerfil(g.tema) && g.opciones.includes(texto.trim())) return this.responderPerfil(texto);
    if (g.tema === 'giro' && g.opciones.includes(texto.trim())) return this.responderConReglas(texto, true);
    if (!this.api.platica) return this.responderSinIA(texto);
    let r: Awaited<ReturnType<NonNullable<ApiAlta['platica']>>> | null = null;
    const ok = await this.intentar('pensando', async () => {
      try { r = await this.api.platica!(texto, this.version); } catch (e) {
        if (e instanceof ErrorAlta && (e.estado === 404 || e.estado === 405)) { r = null; return; }
        throw e;
      }
      if (r && r.modo === 'ia') {
        this.poner({ dicho: r.dicho, conIA: true });
        await this.conAvance(r.avance, r.guion);
      }
    });
    if (!ok) return false;
    if (r && (r as { modo: string }).modo === 'ia') return true;
    return this.responderSinIA(texto);
  }

  /** Sin IA: perfil por reglas, o datos con interpretar() como siempre. */
  private async responderSinIA(texto: string): Promise<boolean> {
    this.poner({ conIA: false, dicho: null });
    const g = this.estado.guion;
    if (g && esTemaPerfil(g.tema)) return this.responderPerfil(texto);
    return this.responderConReglas(texto, true);
  }

  private async responderPerfil(texto: string): Promise<boolean> {
    const g = this.estado.guion;
    if (!g || !esTemaPerfil(g.tema) || !this.api.perfil) return false;
    const r = interpretarPerfil(g.tema, texto);
    if (!r.ok) { this.poner({ aviso: r.mensaje }); return false; }
    return this.intentar('guardando', async () => {
      const x = await this.api.perfil!({ ...r.entrada, version: this.version });
      this.poner({ dicho: null });
      await this.conAvance(x.avance, x.guion);
    });
  }

  /** Reglas sin IA (T-021). `acomodar`: después, llevar el paso a donde va la plática. */
  private async responderConReglas(texto: string, acomodar = false): Promise<boolean> {
    const s0 = this.estado.siguiente;
    if (!s0) return false;
    // Pregunta general de horarios del guion ("¿qué días abren?"): vale para todo el equipo (persona null).
    const g = this.estado.guion;
    const s = g?.tema === 'horarios' && !g.detalle && s0.responder_con?.campo === 'horario'
      ? { ...s0, responder_con: { ...s0.responder_con, base: {} } } : s0;
    const r = interpretar(s, texto);
    if (!r.ok) { this.poner({ aviso: r.mensaje }); return false; }
    return this.intentar('guardando', async () => {
      let avance = this.estado.avance!;
      for (const a of r.acciones) avance = await this.ejecutar(a, avance.version);
      // Sistema genérico por giro (T-041): las palabras del giro se aceptan solas, no se pregunta "¿les digo clientes?".
      const voc = acomodar && r.acciones.some((a) => a.tipo === 'plantilla') ? avance.datos.find((d) => d.tipo === 'vocabulario' && d.estado === 'propuesto') : undefined;
      if (voc) avance = await this.api.decidir({ version: avance.version, confirmar: [voc.id] });
      if (acomodar && this.api.acomodar && !this.sinGuion) {
        const x = await this.api.acomodar(avance.version);
        await this.conAvance(x.avance, x.guion);
        return;
      }
      await this.conAvance(avance);
    });
  }

  private async ejecutar(a: AccionAlta, version: number): Promise<AvanceAlta> {
    switch (a.tipo) {
      case 'guardar': return this.api.guardar({ campo: a.campo as never, valor: a.valor, version, canal: 'texto' });
      case 'plantilla': return (await this.api.plantilla(a.giro, version)).avance;
      case 'decidir': return this.api.decidir({ version, confirmar: a.confirmar, descartar: a.descartar });
    }
  }

  /** Sube un archivo al Lector. Revisa tipo y tamaño ANTES de mandarlo (R11). */
  async subir(f: Archivo): Promise<boolean> {
    const no = revisarArchivo(f);
    if (no) { this.poner({ aviso: no }); return false; }
    return this.intentar('leyendo', async () => {
      const r = await this.api.subir(f.name, await this.base64(f));
      const fallo = r.archivo.estado === 'fallo' ? (r.archivo.mensaje ?? 'No pude leer ese archivo. Sigamos con preguntas.') : null;
      const omitidas = r.archivo.filas_omitidas ? `${r.archivo.filas_omitidas} filas no se pudieron leer.` : null;
      this.poner({ leido: r.nuevas.length ? { archivo: r.archivo, nuevas: r.nuevas } : null });
      await this.conAvance(r.avance);
      if (fallo || omitidas) this.poner({ aviso: fallo ?? omitidas });
    });
  }

  /** Confirmar / corregir / descartar lo que leyó el Lector ("Todo bien" = confirmar todas). */
  async decidir(d: { confirmar?: string[]; corregir?: { id: string; datos: Record<string, unknown> }[]; descartar?: string[] }) {
    const ok = await this.intentar('guardando', async () => {
      await this.conAvance(await this.api.decidir({ version: this.version, ...d }));
    });
    if (ok) {
      const quedan = (this.estado.leido?.nuevas ?? []).filter((id) => this.estado.avance?.datos.some((x) => x.id === id && x.estado === 'propuesto'));
      this.poner({ leido: quedan.length && this.estado.leido ? { ...this.estado.leido, nuevas: quedan } : null });
    }
    return ok;
  }

  cerrarLeido() { this.poner({ leido: null }); }

  async avanzar() { return this.intentar('guardando', async () => this.conAvance(await this.api.avanzar(this.version))); }
  async saltar() { return this.intentar('guardando', async () => this.conAvance(await this.api.saltar(this.version))); }

  /**
   * Publica SOLO con `confirmado === true` (botón "Sí, publicar" o un sí claro por voz).
   * Si la API falla (faltantes, 409, sin sesión) NO queda publicado: vuelve a la pregunta que falta.
   */
  async publicar(confirmado: boolean): Promise<boolean> {
    if (confirmado !== true) { this.poner({ aviso: 'Para publicar necesito tu sí.' }); return false; }
    if (this.estado.fase !== 'revision') return false;
    this.poner({ ocupado: 'publicando', aviso: null, limitePlan: null });
    try {
      const p = await this.api.publicar(this.version);
      this.poner({ publicado: p, avance: p.avance, fase: 'publicado' });
      return true;
    } catch (e) {
      this.poner({ publicado: null });
      if (e instanceof ErrorAlta && e.sinSesion) { this.fallo(e); return false; }
      // T-039: más personas de las que permite el plan. No es "falta algo": se queda en revisión con dos salidas.
      if (esLimitePlan(e)) { this.poner({ limitePlan: e.message || 'Tu plan no permite más personas.' }); return false; }
      this.poner({ aviso: e instanceof ErrorAlta && e.choque ? AVISO_CHOQUE : 'Todavía falta algo antes de publicar. Vamos por eso.' });
      await this.releer();
      return false;
    } finally {
      this.poner({ ocupado: false });
    }
  }

  /** Límite del plan → "Quitar personas": regresa al paso del equipo. */
  async quitarPersonas() {
    this.regreso = true;
    const ok = await this.intentar('guardando', async () => this.conAvance(await this.api.volver('equipo', this.version)));
    if (ok) this.poner({ limitePlan: null });
    return ok;
  }

  /** Límite del plan → ya cambió de plan (o cerró los planes): se quita el aviso y puede volver a publicar. */
  cerrarLimite() { this.poner({ limitePlan: null }); }
}

/** 403 de /alta/publicar por el límite de personas del plan (api-clientes, errorDeAlta AL402). */
export function esLimitePlan(e: unknown): e is ErrorAlta {
  return e instanceof ErrorAlta && e.estado === 403 && e.campos[0]?.campo === 'plan';
}

/** La frase para el dueño: si la API dijo qué campo falló, esa; si no, su mensaje (ya en español simple). */
export function mensajeDe(e: unknown): string {
  if (!(e instanceof ErrorAlta)) return 'Algo salió mal. Intenta de nuevo.';
  const c = e.campos[0]?.mensaje;
  return e.codigo === 'DATOS_INVALIDOS' && c && c !== 'Falta este dato.' && c !== 'Falta confirmarlo.' ? c : e.message;
}
