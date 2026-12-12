/**
 * Cajón `voz/` — T-037. Permiso para la voz gratis (Whisper en Workers AI, que corre en el Worker del panel).
 *   POST /voz/consumo { segundos } → { permitido, motivo, segundos_hoy, tope_hoy }
 * Con sesión del dueño y por CORS + candado CSRF (como todo POST): el Worker del panel (`/oir`) la llama por el
 * service binding `API` ANTES de llamar a Whisper, reenviando la cookie y el Origin del panel.
 * Topes (la base los hace cumplir en `voz_reservar`, 0803; aquí solo se reflejan):
 *   - Gratis: 3 min (180 s) por negocio y por día (America/Mexico_City). De paga (Pro, Negocio, prueba): sin ese tope.
 *   - Global: ~214 min (12,840 s) al día entre todos ≈ cuota gratis diaria de Workers AI. Aplica a todos.
 * Contar es atómico (candado de fila en la base): dos audios a la vez nunca pasan el tope.
 * Candado de origen (auditoría 11 dic): SOLO el Worker del panel puede llamarla. Manda la cabecera `x-voz-interna` con el
 * secreto compartido VOZ_INTERNA_SECRETO (comparado en tiempo constante). Sin secreto configurado, sin cabecera o con
 * una distinta → 404 (como si la ruta no existiera). Así nadie cuenta segundos "sin audio" llamándola suelta.
 */
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { porNegocio, registrarEn, requiereSesion, validarCuerpo, type Entorno } from '../base';
import { memoriaCompartida as memoriaPlan } from '../plan';
import { iguales } from '../plan/firma';

/** Cabecera con el secreto compartido panel → API (el mismo nombre en apps/panel/worker/index.ts). */
export const CABECERA_VOZ_INTERNA = 'x-voz-interna';

/** true solo si hay secreto configurado (≥ 32) y la cabecera coincide, en tiempo constante. */
export function llamadaInterna(secreto: string | undefined, dada: string | undefined): boolean {
  if (!secreto || secreto.length < 32 || !dada) return false;
  return iguales(dada, secreto);
}

export const TOPE_GRATIS_S = 180;
export const TOPE_GLOBAL_S = 12_840;
export const ZONA_VOZ = 'America/Mexico_City';

export type MotivoVoz = 'ok' | 'tope_negocio' | 'tope_global';
export interface PermisoVoz { permitido: boolean; motivo: MotivoVoz; segundos_hoy: number; tope_hoy: number | null }

export interface AlmacenVoz {
  /** Pide permiso para `segundos` de Whisper del negocio. Si alcanza los cuenta; si no, no cuenta nada. */
  reservar(negocioId: string, segundos: number): Promise<PermisoVoz>;
}

/** Día (AAAA-MM-DD) en la zona de México. */
export function diaMexico(fecha: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_VOZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(fecha);
}

/** Sin base (local y pruebas). Misma regla que voz_reservar. En el Worker sin base se reinicia al reciclar la instancia. */
export function almacenVozMemoria(esPaga: (negocioId: string) => Promise<boolean>, ahora: () => Date = () => new Date()): AlmacenVoz & { porNegocio: Map<string, number>; global: Map<string, number> } {
  const porNeg = new Map<string, number>();
  const global = new Map<string, number>();
  return {
    porNegocio: porNeg,
    global,
    async reservar(negocioId, segundos) {
      const paga = await esPaga(negocioId);
      // Desde aquí, sin `await`: lee, decide y suma en un solo paso (en JS nadie se mete en medio).
      const dia = diaMexico(ahora());
      const k = `${negocioId}:${dia}`;
      const mio = porNeg.get(k) ?? 0;
      const total = global.get(dia) ?? 0;
      const tope = paga ? null : TOPE_GRATIS_S;
      if (tope !== null && mio + segundos > tope) return { permitido: false, motivo: 'tope_negocio', segundos_hoy: mio, tope_hoy: tope };
      if (total + segundos > TOPE_GLOBAL_S) return { permitido: false, motivo: 'tope_global', segundos_hoy: mio, tope_hoy: tope };
      porNeg.set(k, mio + segundos);
      global.set(dia, total + segundos);
      return { permitido: true, motivo: 'ok', segundos_hoy: mio + segundos, tope_hoy: tope };
    },
  };
}

/** Con la base: voz_reservar con la sesión del dueño (la función se amarra a app.negocio_id). */
export function almacenVozNeon(c: Context<Entorno>): AlmacenVoz {
  return {
    async reservar(negocioId, segundos) {
      const [[f]] = (await porNegocio(c, (sql) => [sql`select * from voz_reservar(${negocioId}::uuid, ${segundos}::int)`])) as [[Record<string, unknown>]];
      return {
        permitido: f.permitido === true,
        motivo: f.motivo as MotivoVoz,
        segundos_hoy: Number(f.segundos_hoy),
        tope_hoy: f.tope_hoy === null ? null : Number(f.tope_hoy),
      };
    },
  };
}

// Sin base: el plan sale del almacén en memoria del plan (el mismo que usa plan/ sin base).
const memoriaCompartida = almacenVozMemoria(async (n) => (await memoriaPlan.leer(n)).plan !== 'gratis');
const vozPorDefecto = (c: Context<Entorno>): AlmacenVoz => (c.get('sql') || c.env.DATABASE_URL ? almacenVozNeon(c) : memoriaCompartida);

/** Segundos estimados del audio que va a oír Whisper (el panel manda ≤ ~35 s; 120 de margen). */
const ConsumoEsquema = z.object({ segundos: z.number().int().min(1).max(120) }).strict();

export function crearVoz(deps: { almacen?: (c: Context<Entorno>) => AlmacenVoz } = {}) {
  const almacen = deps.almacen ?? vozPorDefecto;
  const voz = new Hono<Entorno>();
  // Primero el candado de origen (404 sin secreto), luego la sesión del dueño (la cookie que reenvía el panel).
  voz.use('/voz/*', async (c, next) => {
    if (!llamadaInterna(c.env.VOZ_INTERNA_SECRETO, c.req.header(CABECERA_VOZ_INTERNA))) {
      registrarEn(c, 'aviso', 'voz.sin_secreto');
      return c.json({ error: 'No encontrado' }, 404);
    }
    await next();
  });
  voz.use('/voz/*', requiereSesion);
  voz.post('/voz/consumo', async (c) => {
    const { segundos } = await validarCuerpo(c, ConsumoEsquema);
    const r = await almacen(c).reservar(c.get('negocioId'), segundos);
    if (!r.permitido) registrarEn(c, 'aviso', 'voz.tope', { motivo: r.motivo, segundos_hoy: r.segundos_hoy });
    return c.json(r);
  });
  return voz;
}

export const voz = crearVoz();
