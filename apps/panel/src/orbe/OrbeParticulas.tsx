/**
 * El orbe: una esfera de partículas con ojos (referencia de Eddy). Las partículas se mueven con la voz.
 * Colores desde los tokens (--orbe-1…3); nada suelto. Con reduced motion: se dibuja quieto.
 * T-031 · Vivo: respira (crece y se encoge despacio), los ojos siguen al cursor y, cuando el cursor
 * se le acerca, brilla más y abre los ojos.
 * T-043 · Una onda para cada quien, lenta y suave:
 *   - HABLA EL ASISTENTE → anillos que nacen del centro y se abren hacia afuera, como respiración.
 *   - ME ESCUCHA → una ola horizontal que cruza la esfera de lado a lado y crece con MI volumen.
 *   El volumen pasa por una envolvente lenta (sube en ~0.35 s, baja en ~0.9 s) y el cambio de una onda a otra
 *   se funde en ~0.7 s: nada nervioso.
 *   Micrófono abierto → partículas "prendidas" (más grandes y brillantes); silenciado → tenues.
 *   Con reduced motion no hay onda: solo cambia el brillo (CSS por data-micro + nivel de voz).
 * T-051 · Cuatro estados que se distinguen a simple vista (pedido de Eddy):
 *   - REPOSO → gira y respira despacio.
 *   - ESCUCHANDO → una ola clara recorre la esfera; su altura sigue MI volumen (curva de percepción: la voz
 *     normal ya mueve bien la ola) y la cresta se ilumina.
 *   - PENSANDO → la esfera se tuerce en remolino, late hacia adentro (ritmo de "procesando") y una parte de las
 *     partículas baja en espiral desde la orilla hasta el centro.
 *   - HABLANDO → anillos desde el centro, más marcados que antes.
 *   Brillo de fondo por estado: lo pone CSS (data-estado) con --voz, que este dibujo escribe en el botón.
 * T-048 · Entrada: con `entrada='espera'` no se dibuja nada; con 'arma' las partículas llegan en espiral desde
 *   alrededor y forman la esfera en su lugar definitivo (mientras tanto el lienzo se agranda hacia afuera, sin mover
 *   la caja del orbe), y al final abre los ojos. Es el mismo lienzo de siempre: al terminar no hay cambio de dibujo.
 */
import { useEffect, useRef } from 'react';
import type { EstadoAsistente } from '../asistente/useAsistente';
import { useSinMovimiento } from '../graficas/movimiento';
import type { EstadoMicro, Volumen } from '../voz/micro';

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
/** Retraso máximo de cada partícula al llegar (fracción del armado). */
const RETRASO = 0.35;

const N = 900;

/** Constantes de tiempo (segundos) de la envolvente del volumen y de los cambios de onda/brillo. */
export const SUBE_S = 0.3;
export const BAJA_S = 0.9;
const FUNDE_S = 0.7;
/** 12 dic · Envolvente RÁPIDA de la voz del asistente: sigue cada sílaba (sube en ~40 ms, baja en ~160 ms). */
export const GOLPE_SUBE_S = 0.04;
export const GOLPE_BAJA_S = 0.16;

/** Envolvente rápida (golpe de voz): así las partículas se mueven claramente CON el sonido, no con un promedio. */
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
 * Los medidores del navegador dan valores bajos con voz normal (≈0.05–0.25): con una curva de raíz la voz
 * normal ya se ve a media altura y un grito llega al tope, sin que el silencio tiemble.
 */
export function nivelVoz(crudo: number) {
  if (!(crudo > 0.008)) return 0;
  return Math.min(1, Math.pow((crudo - 0.008) * 3.2, 0.6));
}

/** T-051 · Fracción de partículas que bajan en espiral al pensar. */
const ESPIRAL = 0.24;

function esfera(n: number) {
  const pts: { x: number; y: number; z: number; s: number; a: number; d: number; r: number; b: number }[] = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / (n - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const t = ga * i;
    // a/d/r: de dónde llega en la entrada (ángulo, distancia en orbes) y cuánto se tarda en salir.
    pts.push({ x: Math.cos(t) * r, y, z: Math.sin(t) * r, s: Math.random(), a: Math.random() * Math.PI * 2, d: 0.62 + Math.random() * 0.42, r: Math.random() * RETRASO, b: i % 3 });
  }
  return pts;
}

function colores(el: Element): [string, string, string] {
  const cs = getComputedStyle(el);
  return [cs.getPropertyValue('--orbe-1').trim(), cs.getPropertyValue('--orbe-2').trim(), cs.getPropertyValue('--orbe-3').trim()];
}

export function OrbeParticulas({ estado, volumen, chico, micro, entrada }: Props) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const ojos = useRef<SVGSVGElement>(null);
  const quieto = useSinMovimiento();
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const microRef = useRef(micro);
  microRef.current = micro;
  const entradaRef = useRef(entrada);
  entradaRef.current = entrada;
  /** Cuándo empezó a armarse (performance.now); sobrevive si el efecto se reinicia. */
  const armaDesde = useRef<number | null>(null);

  useEffect(() => {
    const c = lienzo.current!;
    const ctx = c.getContext('2d')!;
    const pts = esfera(chico ? 320 : N);
    let raf = 0;
    let ang = 0;
    let energia = 0;
    // Envolventes (0..1): mi voz, la del asistente, cuánto pesa cada onda y qué tan prendido/tenue se ve.
    // golpe = voz del asistente sílaba por sílaba; luzHabla = qué tanto brilla por estar hablando (0..1).
    let golpe = 0, luzHabla = 0;
    let yo = 0, el = 0, ondaEl = 0, ondaYo = 0, prendido = 0, tenue = 0, piensa = 0, vozCss = -1;
    // Fase propia de cada onda: avanza poco a poco (no brinca si cambia la velocidad).
    let faseEl = 0, faseYo = 0;
    let t0 = performance.now();
    // Los colores se leen en el primer cuadro (no al montar: leerlos aquí forzaba los estilos a media escena).
    let c1 = '', c2 = '', c3 = '';
    const tema = new MutationObserver(() => { [c1, c2, c3] = colores(c); });
    // A dónde mira: el cursor (en coordenadas de la pantalla). null = no se ha movido.
    let cursor: { x: number; y: number } | null = null;
    let mirX = 0, mirY = 0, abre = 0, apertura = 0;
    const mover = (ev: PointerEvent) => { cursor = { x: ev.clientX, y: ev.clientY }; };
    addEventListener('pointermove', mover, { passive: true });
    const boton = c.closest('button');
    const bola = c.closest<HTMLElement>('.orbe__bola');
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });

    const caja = c.parentElement as HTMLElement;
    // Pulido (trabones) · Medidas en caché (ResizeObserver): leer clientWidth en cada cuadro forzaba el layout a media
    // animación. El cursor encima se sabe por eventos (no :hover en cada cuadro). Si el orbe no se ve (pestaña oculta o
    // fuera de pantalla), no se dibuja: el lienzo se queda quieto y vuelve al verse.
    let anchoCaja = caja.clientWidth, anchoLienzo = c.clientWidth;
    const medida = new ResizeObserver(() => { anchoCaja = caja.clientWidth; anchoLienzo = c.clientWidth; });
    medida.observe(caja);
    medida.observe(c);
    let cerca = !!boton?.matches(':hover');
    const entra = () => { cerca = true; };
    const sale = () => { cerca = false; };
    boton?.addEventListener('pointerenter', entra);
    boton?.addEventListener('pointerleave', sale);
    let enPantalla = true;
    const seguir = () => { if (!raf && !quieto && enPantalla && !document.hidden) { t0 = performance.now(); raf = requestAnimationFrame(dibujar); } };
    const vista = new IntersectionObserver((es) => { enPantalla = es.some((e) => e.isIntersecting); seguir(); });
    vista.observe(c);
    document.addEventListener('visibilitychange', seguir);
    // Dónde está el lienzo en pantalla: se vuelve a medir cada pocos cuadros (no en cada uno: getBoundingClientRect
    // a media animación de la escena forzaba el layout ~60 veces por segundo). Los ojos lo siguen igual de suave.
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
      // T-048 · Avance del armado de entrada (0 = nada, 1 = armado). Con reduced motion ya está armado (CSS lo funde).
      const ent = entradaRef.current;
      if (ent === 'arma' && armaDesde.current === null) armaDesde.current = t;
      const ka = quieto || ent === undefined ? 1 : ent === 'espera' ? 0 : Math.min(1, (t - (armaDesde.current ?? t)) / ARMA_MS);
      const armando = ka < 1;
      if (armando !== ('armando' in caja.dataset)) { if (armando) caja.dataset.armando = ''; else delete caja.dataset.armando; }
      const w = anchoCaja || anchoLienzo;
      // Mientras se arma, el lienzo es más grande que el orbe (las partículas llegan de afuera); W = lado del lienzo.
      const W = Math.max(w, anchoLienzo); // el lienzo siempre es más grande que el orbe: nada se recorta
      const o = (W - w) / 2;
      // Se revisan los dos lados: un lienzo nuevo mide 300×150 y, si el orbe mide justo 300 px, se quedaba aplastado.
      const lado = Math.round(W * dpr);
      if (c.width !== lado || c.height !== lado) { c.width = lado; c.height = lado; }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, W);
      // Si el estilo aún no llegaba al montar (Safari puede correr el JS antes que el CSS), los colores salen vacíos
      // y el lienzo pinta en negro: se vuelven a leer hasta que existan.
      if (!c1) [c1, c2, c3] = colores(c);
      const e = estadoRef.current;
      const mic = microRef.current;
      const dt = Math.min(0.1, Math.max(0, (t - t0) / 1000));
      t0 = t;
      const habla = e === 'hablando';
      const escucha = e === 'escuchando' && mic !== 'silenciado';
      // Niveles por separado (si el volumen no trae detalle, el combinado va a quien tiene el turno).
      const total = habla || escucha ? volumen() : 0;
      const crudoYo = escucha ? nivelVoz(volumen.entrada?.() ?? total) : 0;
      const crudoEl = habla ? nivelVoz(volumen.salida?.() ?? total) : 0;
      yo = envolvente(yo, crudoYo, dt);
      el = envolvente(el, crudoEl, dt);
      golpe = golpeVoz(golpe, crudoEl, dt);
      luzHabla = acercar(luzHabla, habla ? 1 : 0, dt, 0.35);
      ondaEl = acercar(ondaEl, habla ? 1 : 0, dt, FUNDE_S);
      ondaYo = acercar(ondaYo, escucha ? 1 : 0, dt, FUNDE_S);
      prendido = acercar(prendido, mic === 'abierto' || escucha ? 1 : 0, dt, FUNDE_S * 0.6);
      // Mientras el asistente habla NUNCA se ve tenue (el mute es de MI micrófono, no de su voz).
      tenue = acercar(tenue, mic === 'silenciado' && !habla ? 1 : 0, dt, FUNDE_S * 0.6);
      piensa = acercar(piensa, e === 'pensando' || e === 'conectando' ? 1 : 0, dt, FUNDE_S * 0.6);
      const vol = Math.max(yo, el);
      // El brillo de fondo (CSS) sigue la voz (al hablar, sílaba por sílaba): se escribe solo cuando cambia de verdad.
      const vc = Math.round(Math.max(vol, golpe * luzHabla) * 50) / 50;
      if (bola && vc !== vozCss) { vozCss = vc; bola.style.setProperty('--voz', String(vc)); }
      const meta = habla || escucha ? 0.1 + vol * 0.25 : e === 'pensando' ? 0.3 : 0.06;
      energia = acercar(energia, meta, dt, 0.6);
      // Apertura: el cursor encima la abre un poco; la voz la abre según qué tan fuerte se oye.
      const metaAbre = Math.max(cerca ? 0.35 : 0, vol * 0.45);
      apertura = acercar(apertura, metaAbre, dt, 0.5);
      // Giro lento (antes casi se duplicaba con la voz).
      ang += dt * (0.22 + energia * 0.35 + piensa * 1.1);
      faseEl += dt * (0.32 + el * 0.28); // anillos: ~1 cada 2–3 s, un poco más rápido si habla fuerte
      faseYo += dt * (0.42 + yo * 0.45); // ola: recorre la esfera en ~2 s; con voz fuerte, más viva
      const respira = 1 + 0.025 * Math.sin((t / 1000) * ((Math.PI * 2) / 4.2)); // --dur-respira
      // 12 dic · Al hablar la esfera late con cada sílaba (hasta ~10 % más grande).
      const R = w * 0.5 * respira * 1.6 * (1 + golpe * luzHabla * 0.1); // la esfera llena su lugar (silueta ≈ 0.42 del lienzo)
      const cx = o + w / 2;
      const cy = o + w / 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const inc = 0.35;
      const ci = Math.cos(inc);
      const si = Math.sin(inc);
      const tt = t / 1000;
      const DOS_PI = Math.PI * 2;
      // Amplitudes: base suave + volumen. Anillos ≤ ~9 % del radio; ola ≤ ~10 % de alto.
      // T-051 · Antes 3–9 % y 2–10 %: casi no se notaba. Ahora la ola llega a ~25 % del radio con voz fuerte.
      const aEl = 0.05 + el * 0.12;
      const aYo = ondaYo * (0.04 + yo * 0.21);
      // Pensando: latido hacia adentro ~1.1 por segundo y torsión de remolino.
      const torsion = piensa * 1.5;
      const latidoF = tt * Math.PI * 2 * 1.1;
      const Rs = R / 1.9; // radio de la silueta
      // Brillo: prendido = partículas más grandes y opacas; tenue = chicas y transparentes.
      // 12 dic · Hablando BRILLA: partículas más opacas y grandes, y más aún en cada sílaba.
      const alfaK = (1 + prendido * 0.25 + luzHabla * (0.35 + golpe * 0.5)) * (1 - tenue * 0.55);
      const tamK = (1 + prendido * 0.18 + luzHabla * (0.08 + golpe * 0.4)) * (1 - tenue * 0.3);
      // El cursor dentro del lienzo empuja a las partículas cercanas (reaccionan a él).
      let ux = -1e4, uy = -1e4;
      if (cursor && cerca) { const rr = dondeEsta(); ux = cursor.x - rr.left; uy = cursor.y - rr.top; }
      const alcance = w * 0.22;
      for (const p of pts) {
        // Entrada: cada partícula sale a su tiempo y llega con ease-out.
        let k0 = 1;
        if (armando) {
          k0 = Math.min(1, Math.max(0, (ka - p.r) / (1 - p.r)));
          if (k0 <= 0) continue;
        }
        // rotación en Y y una inclinación fija en X
        const x = p.x * ca - p.z * sa;
        let z = p.x * sa + p.z * ca;
        let y = p.y * ci - z * si;
        z = p.y * si + z * ci;
        // Onda del asistente: anillos concéntricos que salen del centro de la cara visible.
        // La cresta es angosta (potencia 3): se lee como un aro de luz que viaja, no como un temblor.
        const rc = Math.sqrt(x * x + y * y);
        const cresta = ondaEl > 0.01 ? ondaEl * Math.pow(0.5 + 0.5 * Math.sin(rc * 9 - faseEl * DOS_PI), 3) : 0;
        const anillo = aEl * cresta;
        // Mi onda: ola que recorre la esfera de lado a lado; más alta en el ecuador, se calma en los polos.
        // Además de subir y bajar, la cresta se abre hacia afuera y se ilumina: se lee como ola, no como temblor.
        let crestaYo = 0;
        if (aYo > 0.0005) {
          const sOla = Math.sin(x * 3.4 - faseYo * DOS_PI + p.s * 0.3);
          const polo = 1 - Math.abs(p.y) * 0.55;
          y += aYo * sOla * polo;
          crestaYo = Math.max(0, sOla) * polo;
        }
        // Pensando: late hacia adentro (la onda viaja de la orilla al centro).
        const latido = piensa > 0.01 ? piensa * (0.05 + 0.05 * Math.sin(latidoF + rc * 6)) : 0;
        const ola = 1 + energia * 0.03 * Math.sin(tt * 1.2 + p.s * 12) + anillo + aYo * 0.55 * crestaYo - latido;
        // Al abrirse, cada partícula se separa del centro a su propio ritmo (no todas igual): se ve "esponjarse".
        const abreK = 1 + apertura * (0.02 + p.s * 0.05)
          // 12 dic · Con cada sílaba cada partícula salta hacia afuera a su ritmo (chispea con el sonido).
          + golpe * luzHabla * (0.03 + 0.1 * (0.5 + 0.5 * Math.sin(p.s * 41 + tt * 11 + p.b * 2)));
        const k = (R * ola * abreK) / (1.9 - z * 0.6);
        let px = cx + x * k;
        let py = cy + y * k;
        if (torsion > 0.01) {
          // Remolino: lo de en medio gira más que la orilla.
          const g = torsion * (1 - Math.min(1, rc)) * (1 - Math.min(1, rc));
          const cg = Math.cos(g), sg = Math.sin(g), qx = px - cx, qy = py - cy;
          px = cx + qx * cg - qy * sg;
          py = cy + qx * sg + qy * cg;
        }
        // Pensando: una parte de las partículas baja en espiral de la orilla al centro, una y otra vez.
        let espiral = 0;
        if (piensa > 0.01 && p.s < ESPIRAL) {
          // Tres brazos: las partículas de un mismo brazo forman una curva que gira y se mete al centro.
          const u = (tt * 0.35 + (p.s / ESPIRAL)) % 1;
          const radio = Rs * (1.1 - 0.95 * u);
          const th = (p.b * DOS_PI) / 3 + u * Math.PI * 2.4 + tt * 1.3;
          const sx = cx + Math.cos(th) * radio, sy = cy + Math.sin(th) * radio;
          px += (sx - px) * piensa;
          py += (sy - py) * piensa;
          espiral = piensa * Math.sin(Math.PI * u);
        }
        const dx = px - ux, dy = py - uy;
        const d2 = dx * dx + dy * dy;
        if (d2 < alcance * alcance) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / alcance) * w * 0.06;
          px += (dx / d) * f;
          py += (dy / d) * f;
        }
        if (armando && k0 < 1) {
          // Llega en espiral: de su punto de salida (alrededor del orbe) a su lugar en la esfera, girando hacia adentro.
          const k = 1 - Math.pow(1 - k0, 3);
          const sx = Math.cos(p.a) * p.d * w, sy = Math.sin(p.a) * p.d * w;
          const lx = sx + (px - cx - sx) * k, ly = sy + (py - cy - sy) * k;
          const giro = (1 - k) * 1.1, cg = Math.cos(giro), sg = Math.sin(giro);
          px = cx + lx * cg - ly * sg;
          py = cy + lx * sg + ly * cg;
        }
        const prof = (z + 1) / 2; // 0 atrás, 1 adelante
        // La cresta del anillo se ilumina y engorda (más en la cara de enfrente): así se lee "sale del centro".
        const luzAro = cresta * prof * (0.6 + el * 0.4) + crestaYo * ondaYo * prof * (0.35 + yo * 0.65);
        // Al pensar, la esfera se aparta un poco (más tenue) para que la espiral se lea.
        const visible = espiral > 0 ? 0.45 + espiral * 0.55 : ((0.3 + prof * 0.7) * alfaK + luzAro * 0.5) * (1 - piensa * 0.45);
        ctx.globalAlpha = Math.min(1, visible) * Math.min(1, k0 * 2.5);
        ctx.fillStyle = p.y < -0.25 ? c1 : p.y < 0.35 ? c2 : c3;
        const r = ((chico ? 0.6 : 1) + prof * (chico ? 1.05 : 1.9) + energia * 0.4 + vol * 0.3 + abre * 0.5) * tamK * (1 + luzAro * 0.9 + espiral * 0.8);
        ctx.beginPath();
        ctx.arc(px, py, r, 0, DOS_PI);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Los ojos siguen al cursor (o pasean solos si no hay cursor); con el cursor cerca, se abren más.
      if (ojos.current) {
        let mx = Math.sin(tt * 0.7) * 3;
        let my = Math.cos(tt * 0.5) * 2;
        if (e === 'pensando') { mx = 6; my = -7; }
        else if (cursor) {
          const r = dondeEsta();
          const dx = cursor.x - (r.left + r.width / 2);
          const dy = cursor.y - (r.top + r.height / 2);
          const d = Math.hypot(dx, dy) || 1;
          const alcance = Math.min(1, d / (r.width * 1.5));
          const tope = w * 0.07;
          mx = (dx / d) * tope * alcance;
          my = (dy / d) * tope * alcance;
        }
        mirX += (mx - mirX) * 0.12;
        mirY += (my - mirY) * 0.12;
        abre += ((cerca ? 1 : 0) - abre) * 0.1;
        // Entrada: los ojos se abren al final del armado (de una rayita a abiertos).
        const ojosK = Math.min(1, Math.max(0, (ka - 0.78) / 0.22));
        ojos.current.style.opacity = ojosK < 1 ? String(Math.min(1, ojosK * 3)) : '';
        ojos.current.style.transform = `translate(${mirX.toFixed(2)}px,${mirY.toFixed(2)}px) scale(${(1 + energia * 0.12 + abre * 0.08).toFixed(3)}, ${((1 + energia * 0.12 + abre * 0.28) * Math.max(0.08, 1 - Math.pow(1 - ojosK, 3))).toFixed(3)})`;
      }
      if (!quieto && enPantalla && !document.hidden) raf = requestAnimationFrame(dibujar);
    };
    raf = requestAnimationFrame(dibujar);
    return () => {
      cancelAnimationFrame(raf); tema.disconnect(); medida.disconnect(); vista.disconnect();
      document.removeEventListener('visibilitychange', seguir);
      boton?.removeEventListener('pointerenter', entra); boton?.removeEventListener('pointerleave', sale);
      removeEventListener('pointermove', mover); bola?.style.removeProperty('--voz');
    };
  }, [chico, quieto, volumen]);

  // Reduced motion: el orbe se queda quieto; con voz solo cambia un poco el brillo según el nivel (envolvente lenta).
  useEffect(() => {
    const c = lienzo.current;
    if (!c || !quieto) return;
    if (estado !== 'escuchando' && estado !== 'hablando') { c.style.removeProperty('--nivel'); return; }
    let raf = 0;
    let nivel = 0;
    let t0 = performance.now();
    const brillar = (t: number) => {
      const dt = Math.min(0.1, Math.max(0, (t - t0) / 1000));
      t0 = t;
      nivel = envolvente(nivel, nivelVoz(volumen()), dt);
      c.style.setProperty('--nivel', nivel.toFixed(3));
      raf = requestAnimationFrame(brillar);
    };
    raf = requestAnimationFrame(brillar);
    return () => { cancelAnimationFrame(raf); c.style.removeProperty('--nivel'); };
  }, [quieto, estado, volumen]);

  return (
    <span className={`particulas${chico ? ' particulas--chico' : ''}`} data-estado={estado} data-micro={micro ?? 'apagado'} aria-hidden="true">
      <canvas ref={lienzo} className="particulas__lienzo" />
      <svg ref={ojos} className="particulas__ojos" viewBox="0 0 100 100">
        <g className="particulas__parpado">
          <ellipse cx="36" cy="54" rx="6.5" ry="8.5" transform="rotate(-12 36 54)" />
          <ellipse cx="62" cy="46" rx="9" ry="10.5" transform="rotate(-8 62 46)" />
        </g>
      </svg>
    </span>
  );
}
