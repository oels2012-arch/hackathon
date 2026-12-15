/**
 * El orbe v4 (14 dic) · el orbe del manual de marca (design-system/brand-id.html, sección "El orbe").
 * Una esfera de bolitas planas y translúcidas (reparto fibonacci) que gira lento, con los colores "iris" según la
 * distancia al centro (burbuja al centro → lila → azul → cian → menta en la orilla), un toque ámbar en un borde,
 * ondas que nunca se quedan quietas y dos ojos color tinta que parpadean.
 *
 * Es la MISMA esfera en todos lados (panel, dock, junto al dato, alta y modo alta). No hay capas encima: ni brillo,
 * ni halo, ni partículas extra. Cada estado lo hacen sus propias bolitas:
 *   - REPOSO → gira lento y sus ondas respiran (igual que en el manual).
 *   - ESCUCHANDO → gira un poco más rápido, las bolitas crecen un poquito y las ondas del borde siguen MI voz.
 *   - PENSANDO (o "agarra información" en el alta) → las bolitas se juntan hacia el centro y laten: una onda viaja
 *     de la orilla al centro, una y otra vez, y la esfera gira más rápido. Los ojos miran hacia arriba.
 *   - HABLANDO → las ondas del borde y el tamaño de las bolitas siguen la voz real, sílaba por sílaba
 *     (envolvente rápida). Los ojos se achican un poco con cada sílaba, como si sonriera al hablar.
 *   - Micrófono en silencio → la esfera se ve más tenue (menos opaca), sin filtros.
 * Entrada del panel (T-048): con `entrada='espera'` no se dibuja; con 'arma' las bolitas llegan en espiral desde
 * alrededor a su lugar, y al final se abren los ojos.
 * Rendimiento: las bolitas se agrupan por color y opacidad y cada grupo se pinta de un jalón (≈100 rellenos por
 * cuadro en vez de 1500). El tamaño del lienzo se lee con ResizeObserver; dónde está en pantalla, cada 8 cuadros.
 * Si no se ve (fuera de pantalla o pestaña oculta) no se dibuja. Con reduced motion: un solo cuadro quieto y nítido.
 */
import { useEffect, useRef } from 'react';
import './orbe.css';
import type { EstadoAsistente } from '../asistente/useAsistente';
import { useSinMovimiento } from '../graficas/movimiento';
import type { EstadoMicro, Volumen } from '../voz/micro';
import { useEnsayo, volumenDeEnsayo } from './ensayo';
import { miradaActual } from './presentador';

interface Props {
  estado: EstadoAsistente;
  volumen: Volumen;
  chico?: boolean;
  /** Cómo está el micrófono del dueño. Sin esto (alta), el orbe se guía solo por el estado. */
  micro?: EstadoMicro;
  /** T-048 · Entrada del panel: 'espera' = aún no aparece; 'arma' = se arma. Sin esto, ya está armado. */
  entrada?: 'espera' | 'arma';
}

/** Lo que tarda en armarse el orbe en la entrada (ms). */
export const ARMA_MS = 1100;
/** Retraso máximo de cada bolita al llegar (fracción del armado). */
const RETRASO = 0.35;

/** Bolitas: 1500 como en el manual; el chico usa menos (más grandes) para verse igual sin gastar de más. */
const N = 1500;
const N_CHICO = 560;

/** Constantes de tiempo (segundos) de la envolvente del volumen y de los cambios de estado. */
export const SUBE_S = 0.3;
export const BAJA_S = 0.9;
const FUNDE_S = 0.7;
/** Envolvente RÁPIDA de la voz del asistente: sigue cada sílaba (sube en ~40 ms, baja en ~160 ms). */
export const GOLPE_SUBE_S = 0.04;
export const GOLPE_BAJA_S = 0.16;

/** Envolvente rápida (golpe de voz): así las bolitas se mueven CON el sonido, no con un promedio. */
export function golpeVoz(actual: number, crudo: number, dt: number) {
  return acercar(actual, crudo, dt, crudo > actual ? GOLPE_SUBE_S : GOLPE_BAJA_S);
}

/** Acerca `actual` a `meta` con constante de tiempo `tau` (igual a 30 o a 120 cuadros por segundo). */
export function acercar(actual: number, meta: number, dt: number, tau: number) {
  return actual + (meta - actual) * (1 - Math.exp(-dt / tau));
}

/** Envolvente del volumen: sube despacio, baja más despacio. */
export function envolvente(actual: number, crudo: number, dt: number) {
  return acercar(actual, crudo, dt, crudo > actual ? SUBE_S : BAJA_S);
}

/**
 * T-051 · Volumen crudo (0..1, lo que da el medidor) → qué tanto se mueve el orbe (0..1).
 * Con voz normal los medidores dan ≈0.05–0.25: con una curva de raíz la voz normal ya se ve y el silencio no tiembla.
 */
export function nivelVoz(crudo: number) {
  if (!(crudo > 0.008)) return 0;
  return Math.min(1, Math.pow((crudo - 0.008) * 3.2, 0.6));
}

/* ── Colores del manual ─────────────────────────────────────────────────────────────────────────────────────────
 * Se leen de los tokens iris del design system. Si aún no existen en tokens.css (otro carril los está metiendo),
 * se usa el mismo hex del manual como respaldo: funciona antes y después.
 */
const RESPALDO: Record<string, string> = {
  'iris-centro': '#ff7ad8',
  'iris-lila': '#a67dff',
  'iris-azul': '#4d86ff',
  'iris-cian': '#1ad6ff',
  'iris-menta': '#14ee98',
  'iris-ambar': '#ffc02e',
  tinta: '#092727',
};
type Rgb = [number, number, number];

/** Convierte cualquier color CSS (hex, oklch, rgb…) a rgb pintando un pixel en un lienzo de 1×1. */
let lienzoColor: CanvasRenderingContext2D | null = null;
function aRgb(valor: string, respaldo: string): Rgb {
  if (!lienzoColor) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    lienzoColor = c.getContext('2d', { willReadFrequently: true });
  }
  const ctx = lienzoColor!;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = respaldo;
  if (valor) ctx.fillStyle = valor; // si el valor no es un color válido, se queda el respaldo
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0]!, d[1]!, d[2]!];
}

/** Escalones de color: 24 a lo largo del arcoíris iris × 5 de toque ámbar. Opacidad: 4 escalones por profundidad. */
const PASOS_IRIS = 24;
const PASOS_AMBAR = 5;
const PASOS_ALFA = 4;
const COLORES = PASOS_IRIS * PASOS_AMBAR;
const GRUPOS = 2 * COLORES * PASOS_ALFA; // ×2: primero la cara de atrás, luego la de enfrente

const mez = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const PARADAS = [0.08, 0.36, 0.6, 0.82, 1];
function rampa(cs: Rgb[], t: number): Rgb {
  for (let i = 0; i < cs.length - 1; i++) {
    if (t <= PARADAS[i + 1]!) return mez(cs[i]!, cs[i + 1]!, Math.max(0, (t - PARADAS[i]!) / (PARADAS[i + 1]! - PARADAS[i]!)));
  }
  return cs[cs.length - 1]!;
}

interface Paleta { colores: string[]; ojos: string }
function leerPaleta(el: Element): Paleta {
  const cs = getComputedStyle(el);
  const c = (n: string) => aRgb(cs.getPropertyValue('--' + n).trim(), RESPALDO[n]!);
  const iris = [c('iris-centro'), c('iris-lila'), c('iris-azul'), c('iris-cian'), c('iris-menta')];
  const ambar = c('iris-ambar');
  const colores: string[] = [];
  for (let i = 0; i < PASOS_IRIS; i++) {
    const base = rampa(iris, i / (PASOS_IRIS - 1));
    for (let a = 0; a < PASOS_AMBAR; a++) {
      const m = mez(base, ambar, (a / (PASOS_AMBAR - 1)) * 0.85);
      colores.push(`rgb(${m[0] | 0},${m[1] | 0},${m[2] | 0})`);
    }
  }
  const o = c('tinta');
  return { colores, ojos: `rgb(${o[0]},${o[1]},${o[2]})` };
}

/** La esfera: puntos en reparto fibonacci (como el manual) y, para la entrada, de dónde llega cada uno. */
function esfera(n: number) {
  const x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n), s = new Float32Array(n);
  const a = new Float32Array(n), d = new Float32Array(n), r = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const yy = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - yy * yy), th = i * 2.399963;
    x[i] = Math.cos(th) * rr; y[i] = yy; z[i] = Math.sin(th) * rr;
    s[i] = 0.6 + ((i * 7919) % 97) / 108; // tamaño propio de cada bolita (fijo: nada de azar que cambie al recargar)
    a[i] = Math.random() * Math.PI * 2; d[i] = 0.62 + Math.random() * 0.42; r[i] = Math.random() * RETRASO;
  }
  return { n, x, y, z, s, a, d, r };
}

const campana = (v: number, s: number) => Math.exp(-(v * v) / (2 * s * s));
const giroAng = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const suave = (v: number, a: number, b: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const DOS_PI = Math.PI * 2;

export function OrbeParticulas({ estado: estadoReal, volumen, chico, micro, entrada }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const quieto = useSinMovimiento();
  // Ensayo (solo desarrollo): window.yakedoOrbe.hablar(ms) / .pensar(ms) mueven a CUALQUIER orbe (panel y alta).
  const modoEnsayo = useEnsayo();
  const ensayo = modoEnsayo === 'hablando';
  const estado: EstadoAsistente = modoEnsayo ?? estadoReal;
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const ensayoRef = useRef(ensayo);
  ensayoRef.current = ensayo;
  const microRef = useRef(micro);
  microRef.current = micro;
  const entradaRef = useRef(entrada);
  entradaRef.current = entrada;
  /** Cuándo empezó a armarse (performance.now); sobrevive si el efecto se reinicia. */
  const armaDesde = useRef<number | null>(null);
  /** Pide un cuadro (con reduced motion se usa para redibujar el cuadro quieto cuando cambia algo). */
  const pedir = useRef<() => void>(() => {});

  useEffect(() => {
    const c = lienzo.current!;
    const ctx = c.getContext('2d')!;
    const P = esfera(chico ? N_CHICO : N);
    const n = P.n;
    // Con menos bolitas, cada una es más grande: la esfera se ve igual de llena.
    const tamChico = chico ? Math.sqrt(N / N_CHICO) * 0.9 : 1;
    // Memoria de cada cuadro (se reutiliza: nada de basura por cuadro).
    const px = new Float32Array(n), py = new Float32Array(n), pr = new Float32Array(n);
    const grupo = new Uint16Array(n), orden = new Uint16Array(n), cuenta = new Uint32Array(GRUPOS + 1);

    let raf = 0;
    let ay = 0; // giro acumulado (avanza con dt: no brinca si cambia la velocidad)
    let tOla = 1.8; // reloj de las ondas (s): también avanza con dt
    let t0 = performance.now();
    // Envolventes (0..1): mi voz, la del asistente (lenta y sílaba por sílaba) y cuánto pesa cada estado.
    let yo = 0, el = 0, golpe = 0, habla = 0, escucha = 0, piensa = 0, tenue = 0, giroK = 0;
    let fasePiensa = 0;
    let paleta: Paleta | null = null;
    const tema = new MutationObserver(() => { paleta = null; pedir.current(); });
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema', 'data-theme', 'class'] });
    const esquema = matchMedia('(prefers-color-scheme: dark)');
    const cambiaEsquema = () => { paleta = null; pedir.current(); };
    esquema.addEventListener('change', cambiaEsquema);

    // A dónde miran los ojos: el cursor (en coordenadas de la pantalla). null = no se ha movido.
    let cursor: { x: number; y: number } | null = null;
    let mirX = 0, mirY = 0;
    const mover = (ev: PointerEvent) => { cursor = { x: ev.clientX, y: ev.clientY }; };
    addEventListener('pointermove', mover, { passive: true });
    const boton = c.closest('button');
    let cerca = !!boton?.matches(':hover');
    const entra = () => { cerca = true; };
    const sale = () => { cerca = false; };
    boton?.addEventListener('pointerenter', entra);
    boton?.addEventListener('pointerleave', sale);

    // Medidas en caché (ResizeObserver): leer clientWidth en cada cuadro forzaba el layout a media animación.
    const caja = c.parentElement as HTMLElement;
    let anchoCaja = caja.clientWidth, anchoLienzo = c.clientWidth;
    const medida = new ResizeObserver(() => { anchoCaja = caja.clientWidth; anchoLienzo = c.clientWidth; pedir.current(); });
    medida.observe(caja);
    medida.observe(c);
    // Si no se ve (pestaña oculta o fuera de pantalla), no se dibuja; al volver a verse, sigue.
    let enPantalla = true;
    const seguir = () => { if (!raf && enPantalla && !document.hidden) { t0 = performance.now(); raf = requestAnimationFrame(dibujar); } };
    pedir.current = seguir;
    const vista = new IntersectionObserver((es) => { enPantalla = es.some((e) => e.isIntersecting); seguir(); });
    vista.observe(c);
    document.addEventListener('visibilitychange', seguir);
    // Dónde está el lienzo en pantalla: se mide cada 8 cuadros, no en cada uno.
    let rectLienzo: DOMRect | null = null;
    let cuadro = 0;
    const dondeEsta = () => {
      if (!rectLienzo || cuadro % 8 === 0) rectLienzo = c.getBoundingClientRect();
      return rectLienzo;
    };

    const dibujar = (t: number) => {
      raf = 0;
      cuadro++;
      const dpr = Math.min(2, devicePixelRatio || 1);
      // T-048 · Avance del armado de entrada (0 = nada, 1 = armado). Con reduced motion ya está armado.
      const ent = entradaRef.current;
      if (ent === 'arma' && armaDesde.current === null) armaDesde.current = t;
      const ka = quieto || ent === undefined ? 1 : ent === 'espera' ? 0 : Math.min(1, (t - (armaDesde.current ?? t)) / ARMA_MS);
      const armando = ka < 1;
      if (armando !== ('armando' in caja.dataset)) { if (armando) caja.dataset.armando = ''; else delete caja.dataset.armando; }
      const w = anchoCaja || anchoLienzo;
      // El lienzo es más grande que el orbe (160 %; al armarse, 220 %): las ondas y las bolitas nunca se recortan.
      const W = Math.max(w, anchoLienzo);
      const o = (W - w) / 2;
      const lado = Math.round(W * dpr);
      if (c.width !== lado || c.height !== lado) { c.width = lado; c.height = lado; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, W);
      if (!w) return;
      // Los colores se leen en el primer cuadro (y al cambiar de tema), no al montar: Safari puede correr esto antes del CSS.
      if (!paleta) paleta = leerPaleta(c);
      const pal = paleta.colores;

      const e = estadoRef.current;
      const mic = microRef.current;
      const dt = quieto ? 0 : Math.min(0.1, Math.max(0, (t - t0) / 1000));
      t0 = t;
      const hablando = e === 'hablando';
      const escuchando = e === 'escuchando' && mic !== 'silenciado';
      const pensando = e === 'pensando' || e === 'conectando';
      // Niveles por separado (si el volumen no trae detalle, el total va a quien tiene el turno).
      const total = hablando || escuchando ? (ensayoRef.current ? volumenDeEnsayo() : volumen()) : 0;
      const crudoYo = escuchando ? nivelVoz(volumen.entrada?.() ?? total) : 0;
      const crudoEl = hablando ? nivelVoz(ensayoRef.current ? total : volumen.salida?.() ?? total) : 0;
      if (quieto) {
        // Reduced motion: el estado se nota apenas (sin movimiento), y sin animar la transición.
        habla = hablando ? 1 : 0; escucha = escuchando ? 1 : 0; piensa = pensando ? 1 : 0;
        tenue = mic === 'silenciado' && !hablando ? 1 : 0;
      } else {
        yo = envolvente(yo, crudoYo, dt);
        el = envolvente(el, crudoEl, dt);
        golpe = golpeVoz(golpe, crudoEl, dt);
        habla = acercar(habla, hablando ? 1 : 0, dt, 0.35);
        escucha = acercar(escucha, escuchando ? 1 : 0, dt, FUNDE_S);
        piensa = acercar(piensa, pensando ? 1 : 0, dt, FUNDE_S * 0.6);
        // Mientras el asistente habla NUNCA se ve tenue (el mute es de MI micrófono, no de su voz).
        tenue = acercar(tenue, mic === 'silenciado' && !hablando ? 1 : 0, dt, FUNDE_S * 0.6);
      }
      // Giro: lento en reposo (como el manual), un poco más al escuchar, más rápido al pensar.
      giroK = acercar(giroK, 0.22 + escucha * 0.1 + piensa * 0.55 + habla * 0.06, dt, 0.6);
      ay += dt * giroK;
      tOla += dt * (1 + piensa * 0.6 + habla * golpe * 0.8);
      fasePiensa += dt * 1.15; // latido de "procesando": ~1.15 por segundo
      const tm = tOla * 1000; // las ondas del manual van en milisegundos

      // Cuánto se mueven las ondas del borde: base del manual + mi voz o la del asistente (sílaba por sílaba).
      const vozHabla = habla * Math.min(1, golpe * 0.7 + el * 0.3);
      const amp = 1 + escucha * (0.2 + yo * 0.8) + vozHabla * 0.7 - piensa * 0.35;
      // Tamaño de las bolitas: crecen con la voz; tenue = más chicas.
      const tamK = tamChico * (1 + escucha * (0.06 + yo * 0.3) + vozHabla * 0.45 + piensa * 0.06) * (1 - tenue * 0.2);
      const alfaK = 1 - tenue * 0.45;

      const R = w * 0.38; // radio de la esfera (en el manual, 0.36 del lienzo)
      const cx = o + w / 2, cy = o + w / 2;
      const sy = Math.sin(ay), cyy = Math.cos(ay), sx = Math.sin(0.32), cxx = Math.cos(0.32);
      const bordeAmbar = 1.75 + 0.3 * Math.sin(tm * 0.0005);
      const radioBase = R / 86.4; // (1.15 + 1.6f)·s·W/240 del manual, con W = R/0.36

      // El cursor encima empuja un poco a las bolitas cercanas (reaccionan a él).
      let ux = -1e4, uy = -1e4;
      if (cursor && cerca && !quieto) { const rr = dondeEsta(); ux = cursor.x - rr.left; uy = cursor.y - rr.top; }
      const alcance = w * 0.2;

      cuenta.fill(0);
      for (let i = 0; i < n; i++) {
        const X = P.x[i]!, Y = P.y[i]!, Z = P.z[i]!;
        // Giro en Y y una inclinación fija en X (como el manual).
        const x1 = X * cyy + Z * sy, z1 = -X * sy + Z * cyy, y1 = Y * cxx - z1 * sx, z2 = Y * sx + z1 * cxx;
        const d = Math.sqrt(x1 * x1 + y1 * y1), an = Math.atan2(y1, x1), f = (z2 + 1) / 2;
        // Ondas del manual (nunca se quedan quietas); se notan más en la orilla. `amp` las agranda con la voz.
        let k = 1 + (0.07 * Math.sin(3 * an + tm * 0.0021) + 0.045 * Math.sin(5 * an - tm * 0.0017) + 0.035 * Math.sin(Y * 7 + tm * 0.0026)) * (0.3 + 0.7 * d) * amp;
        // Hablando: una onda fina extra en el borde que corre con cada sílaba.
        if (vozHabla > 0.01) k += vozHabla * 0.03 * Math.sin(8 * an - tm * 0.006) * d * d;
        // Pensando: las bolitas se juntan hacia el centro y una onda viaja de la orilla al centro (late).
        if (piensa > 0.01) k *= 1 - piensa * (0.07 + 0.05 * Math.sin(fasePiensa * DOS_PI + d * 6.5));
        let X2 = cx + x1 * R * k, Y2 = cy + y1 * R * k;
        if (ux > -1e3) {
          const dx = X2 - ux, dy = Y2 - uy, d2 = dx * dx + dy * dy;
          if (d2 < alcance * alcance) { const dd = Math.sqrt(d2) || 1, fz = (1 - dd / alcance) * w * 0.05; X2 += (dx / dd) * fz; Y2 += (dy / dd) * fz; }
        }
        let k0 = 1;
        if (armando) {
          // Entrada: cada bolita sale a su tiempo y llega en espiral, con ease-out.
          k0 = Math.min(1, Math.max(0, (ka - P.r[i]!) / (1 - P.r[i]!)));
          if (k0 < 1) {
            const kk = 1 - Math.pow(1 - k0, 3);
            const sx0 = Math.cos(P.a[i]!) * P.d[i]! * w, sy0 = Math.sin(P.a[i]!) * P.d[i]! * w;
            const lx = sx0 + (X2 - cx - sx0) * kk, ly = sy0 + (Y2 - cy - sy0) * kk;
            const g = (1 - kk) * 1.1, cg = Math.cos(g), sg = Math.sin(g);
            X2 = cx + lx * cg - ly * sg; Y2 = cy + lx * sg + ly * cg;
          }
        }
        px[i] = X2; py[i] = Y2;
        pr[i] = (1.15 + 1.6 * f) * P.s[i]! * radioBase * tamK * (armando ? Math.min(1, k0 * 1.5) : 1);
        // Color: arcoíris iris por distancia al centro (con un temblor suave) + toque ámbar en un borde.
        const dd = Math.min(1, Math.max(0, d + 0.1 * Math.sin(an * 3 + tm * 0.0019) + 0.06 * Math.sin(an * 7 - tm * 0.0013)));
        const ambar = 0.85 * campana(giroAng(an, bordeAmbar), 0.42) * suave(d, 0.62, 0.95);
        const ci = Math.round(dd * (PASOS_IRIS - 1)) * PASOS_AMBAR + Math.min(PASOS_AMBAR - 1, Math.round((ambar / 0.85) * (PASOS_AMBAR - 1)));
        const fa = Math.min(PASOS_ALFA - 1, (f * PASOS_ALFA) | 0);
        const g = ((z2 < 0 ? 0 : 1) * COLORES + ci) * PASOS_ALFA + fa;
        if (armando && k0 <= 0) { grupo[i] = GRUPOS; continue; } // aún no llega: no se pinta
        grupo[i] = g;
        cuenta[g + 1]!++;
      }
      // Orden por grupo (conteo): primero la cara de atrás, luego la de enfrente; dentro, por color y opacidad.
      for (let g = 1; g <= GRUPOS; g++) cuenta[g]! += cuenta[g - 1]!;
      for (let i = 0; i < n; i++) { const g = grupo[i]!; if (g < GRUPOS) orden[cuenta[g]!++] = i; }
      // Ahora cuenta[g] = fin del grupo g. Cada grupo es un solo relleno.
      let ini = 0;
      for (let g = 0; g < GRUPOS; g++) {
        const fin = cuenta[g]!;
        if (fin === ini) continue;
        const fa = g % PASOS_ALFA;
        const ci = ((g / PASOS_ALFA) | 0) % COLORES;
        ctx.globalAlpha = (0.48 + 0.3 * ((fa + 0.5) / PASOS_ALFA)) * alfaK;
        ctx.fillStyle = pal[ci]!;
        ctx.beginPath();
        for (let j = ini; j < fin; j++) {
          const i = orden[j]!;
          const r = pr[i]!;
          ctx.moveTo(px[i]! + r, py[i]!);
          ctx.arc(px[i]!, py[i]!, r, 0, DOS_PI);
        }
        ctx.fill();
        ini = fin;
      }

      // Ojos color tinta (como el manual), encima de la esfera. Siguen al cursor o pasean solos.
      const tt = t / 1000;
      let mx = Math.sin(tt * 0.7) * 0.02 * R, my = Math.cos(tt * 0.5) * 0.015 * R;
      const objetivo = miradaActual();
      if (piensa > 0.5) { mx = 0.06 * R; my = -0.08 * R; } // pensando: mira hacia arriba, como quien recuerda
      else if (objetivo && !quieto) {
        // 14 dic · Presentando: los ojos apuntan a lo que explica (más que al cursor: se nota a dónde mira).
        const r = dondeEsta();
        const dx = objetivo.x - (r.left + r.width / 2), dy = objetivo.y - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1, tope = R * 0.13;
        mx = (dx / d) * tope; my = (dy / d) * tope;
      } else if (cursor && !quieto) {
        const r = dondeEsta();
        const dx = cursor.x - (r.left + r.width / 2), dy = cursor.y - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1, lejos = Math.min(1, d / (r.width * 1.5)), tope = R * 0.09;
        mx = (dx / d) * tope * lejos; my = (dy / d) * tope * lejos;
      }
      if (quieto) { mirX = 0; mirY = 0; } else { mirX += (mx - mirX) * 0.12; mirY += (my - mirY) * 0.12; }
      // Parpadeo cada ~4.3 s (130 ms); al hablar se achican con cada sílaba; al escuchar, un poco más abiertos.
      const parpadea = !quieto && t % 4300 < 130 ? 0.12 : 1;
      const ojosK = Math.min(1, Math.max(0, (ka - 0.78) / 0.22)); // entrada: se abren al final del armado
      const alto = parpadea * (1 + escucha * 0.08 - habla * golpe * 0.28) * Math.max(0.08, 1 - Math.pow(1 - ojosK, 3));
      if (ojosK > 0) {
        ctx.globalAlpha = Math.min(1, ojosK * 3) * (1 - tenue * 0.4);
        ctx.fillStyle = paleta.ojos;
        ctx.beginPath();
        ctx.ellipse(cx - 0.2 * R + mirX, cy + 0.07 * R + mirY, 0.085 * R, 0.115 * R * alto, -0.21, 0, DOS_PI);
        ctx.moveTo(cx + 0.265 * R + mirX, cy - 0.04 * R + mirY);
        ctx.ellipse(cx + 0.15 * R + mirX, cy - 0.04 * R + mirY, 0.115 * R, 0.14 * R * alto, -0.14, 0, DOS_PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!quieto && enPantalla && !document.hidden) raf = requestAnimationFrame(dibujar);
    };
    raf = requestAnimationFrame(dibujar);
    return () => {
      cancelAnimationFrame(raf); tema.disconnect(); medida.disconnect(); vista.disconnect();
      esquema.removeEventListener('change', cambiaEsquema);
      document.removeEventListener('visibilitychange', seguir);
      boton?.removeEventListener('pointerenter', entra); boton?.removeEventListener('pointerleave', sale);
      removeEventListener('pointermove', mover);
      pedir.current = () => {};
    };
  }, [chico, quieto, volumen]);

  // Con reduced motion no hay animación: se redibuja el cuadro quieto cuando cambia el estado o el micrófono.
  useEffect(() => { if (quieto) pedir.current(); }, [quieto, estado, micro, entrada]);

  return (
    <span className={`particulas${chico ? ' particulas--chico' : ''}`} data-estado={estado} data-micro={micro ?? 'apagado'} aria-hidden="true">
      <canvas ref={lienzo} className="particulas__lienzo" />
    </span>
  );
}
