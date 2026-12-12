/**
 * Paywall (T-032). Tres escenas como motion graphics:
 *   planes → el fondo cambia, la frase del motivo, los planes entran uno por uno (Pro con estrella)
 *   pago   → Stripe Embedded Checkout DENTRO de nuestra pantalla (modo prueba, tarjeta 4242)
 *   listo  → la estrella se abre y "¡Ya eres Pro!"
 * Accesible: diálogo modal, foco atrapado, Esc cierra, foco visible; sin movimiento si el sistema lo pide.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as KE } from 'react';
import { loadStripe, type StripeEmbeddedCheckout } from '@stripe/stripe-js';
import { Estrella } from '../graficas/Estrella';
import { useSinMovimiento } from '../graficas/movimiento';
import { confirmarPago, crearPago, LLAVE_PUBLICA, type Compra, type Plan } from './api';
import { Icono } from './iconos';
import { NOMBRE_COMPRA, TARJETAS } from './planes';
import './plan.css';

export type Escena = 'planes' | 'pago' | 'listo';

export interface PropsPaywall {
  motivo: string;
  recomendado?: Compra;
  alCerrar: (plan: Plan | null) => void;
  /** Solo vista previa / capturas. */
  escenaInicial?: Escena;
  compraInicial?: Compra;
}

const SALIDA_MS = 380; // = --dur-media

/** Recomendado primero, Gratis al final (móvil y orden de Tab). En escritorio el CSS pone Gratis a la izquierda. */
const ordenar = (recomendado: Compra) =>
  [...TARJETAS].sort((a, b) => peso(a.id, recomendado) - peso(b.id, recomendado));
const peso = (id: Plan, recomendado: Compra) => (id === recomendado ? 0 : id === 'gratis' ? 2 : 1);

export function Paywall({ motivo, recomendado = 'pro', alCerrar, escenaInicial = 'planes', compraInicial = 'pro' }: PropsPaywall) {
  const quieto = useSinMovimiento();
  const [escena, setEscena] = useState<Escena>(escenaInicial);
  const [compra, setCompra] = useState<Compra>(compraInicial);
  const [planFinal, setPlanFinal] = useState<Plan | null>(escenaInicial === 'listo' ? compraInicial : null);
  const [saliendo, setSaliendo] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  const cerrar = useCallback(() => {
    if (saliendo) return;
    setSaliendo(true);
    setTimeout(() => alCerrar(planFinal), quieto ? 0 : SALIDA_MS);
  }, [alCerrar, planFinal, quieto, saliendo]);

  // Al cambiar de escena, el foco va al título de la escena (lectores de pantalla y Tab empiezan ahí).
  useEffect(() => {
    caja.current?.querySelector<HTMLElement>('[data-enfocar]')?.focus();
  }, [escena]);

  const teclas = (e: KE<HTMLDivElement>) => {
    if (e.key === 'Escape') { e.preventDefault(); cerrar(); return; }
    if (e.key !== 'Tab' || !caja.current) return;
    const f = [...caja.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], iframe, [tabindex="0"]')];
    if (f.length === 0) return;
    const primero = f[0]!, ultimo = f[f.length - 1]!;
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
  };

  return (
    <div className={`paywall paywall--${escena}${saliendo ? ' paywall--sale' : ''}`} role="dialog" aria-modal="true" aria-labelledby="pw-titulo" ref={caja} onKeyDown={teclas}>
      <div className="paywall__fondo" aria-hidden="true">
        <span className="paywall__luz paywall__luz--1" />
        <span className="paywall__luz paywall__luz--2" />
        <span className="paywall__luz paywall__luz--3" />
      </div>

      <button type="button" className="paywall__cerrar" onClick={cerrar} aria-label="Cerrar">
        <Icono nombre="cerrar" />
      </button>

      {escena === 'planes' && (
        <section className="pw-planes">
          <header className="pw-planes__encabezado">
            <p className="pw-motivo"><Icono nombre="candado" /> {motivo}</p>
            <h2 id="pw-titulo" className="pw-titulo" tabIndex={-1} data-enfocar>Eso es de Pro</h2>
          </header>
          <ul className="pw-tarjetas">
            {ordenar(recomendado).map((t, i) => {
              const estrella = t.compra === recomendado;
              return (
                <li key={t.id} className={`pw-tarjeta pw-tarjeta--${t.id}${estrella ? ' pw-tarjeta--recomendada' : ''}`} style={{ '--i': i, '--tono': `var(--tono-${t.tono})`, '--tono-suave': `var(--tono-${t.tono}-suave)` } as React.CSSProperties}>
                  {estrella && <Estrella className="pw-tarjeta__estrella" />}
                  {estrella && <span className="pw-tarjeta__sello">★ Recomendado</span>}
                  <h3 className="pw-tarjeta__nombre">{t.nombre}</h3>
                  <p className="pw-tarjeta__precio"><span className="pw-tarjeta__cifra">{t.precio}</span> <span className="pw-tarjeta__periodo">{t.periodo}</span></p>
                  <ul className="pw-beneficios">
                    {t.beneficios.map((b, j) => (
                      <li key={b.icono} className="pw-beneficio" style={{ '--j': j } as React.CSSProperties}>
                        <span className="pw-beneficio__icono"><Icono nombre={b.icono} /></span>{b.texto}
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    className={`pw-boton${t.compra ? '' : ' pw-boton--suave'}`}
                    onClick={() => { if (!t.compra) { cerrar(); return; } setCompra(t.compra); setEscena('pago'); }}
                  >
                    {t.boton}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {escena === 'pago' && (
        <Pago
          compra={compra}
          alVolver={() => setEscena('planes')}
          alPagar={(p) => { setPlanFinal(p); setEscena('listo'); }}
        />
      )}

      {escena === 'listo' && <Listo plan={planFinal ?? compra} alEmpezar={cerrar} />}
    </div>
  );
}

type EstadoPago = 'cargando' | 'listo' | 'confirmando' | 'tarda' | 'sin-llave' | 'error';

function Pago({ compra, alVolver, alPagar }: { compra: Compra; alVolver: () => void; alPagar: (p: Plan) => void }) {
  const lugar = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<EstadoPago>(LLAVE_PUBLICA ? 'cargando' : 'sin-llave');
  const info = NOMBRE_COMPRA[compra];
  const pagado = useRef(alPagar); // estable: que un re-render no reinicie el pago
  pagado.current = alPagar;

  useEffect(() => {
    if (!LLAVE_PUBLICA) return;
    let vivo = true;
    let checkout: StripeEmbeddedCheckout | null = null;
    let sesionId = '';

    // Stripe confirma con el webhook; si tarda, preguntamos al servidor unas veces (él revisa con Stripe).
    const confirmar = async () => {
      setEstado('confirmando');
      for (let i = 0; i < 8 && vivo; i++) {
        try {
          const r = await confirmarPago(sesionId);
          if (r.confirmado && r.plan !== 'gratis') { pagado.current(r.plan); return; }
        } catch { /* reintenta */ }
        await new Promise((res) => setTimeout(res, 1500));
      }
      if (vivo) setEstado('tarda');
    };

    (async () => {
      const stripe = await loadStripe(LLAVE_PUBLICA);
      if (!stripe || !vivo) return;
      checkout = await stripe.createEmbeddedCheckoutPage({
        fetchClientSecret: async () => {
          const r = await crearPago(compra);
          sesionId = r.sesion_id;
          return r.client_secret;
        },
        onComplete: () => { void confirmar(); },
      });
      if (!vivo) { checkout.destroy(); return; }
      checkout.mount(lugar.current!);
      setEstado('listo');
    })().catch(() => vivo && setEstado('error'));

    return () => { vivo = false; checkout?.destroy(); };
  }, [compra]);

  return (
    <section className="pw-pago">
      <header className="pw-pago__encabezado">
        <button type="button" className="pw-volver" onClick={alVolver}><Icono nombre="volver" /> Planes</button>
        <h2 id="pw-titulo" className="pw-titulo pw-titulo--chico" tabIndex={-1} data-enfocar>{info.nombre}</h2>
        <p className="pw-pago__total">{info.total}</p>
      </header>
      <div className="pw-pago__marco">
        {estado === 'cargando' && <p className="pw-pago__estado" role="status"><span className="pw-girando" aria-hidden="true" /> Abriendo el pago seguro…</p>}
        {estado === 'confirmando' && <p className="pw-pago__estado" role="status"><span className="pw-girando" aria-hidden="true" /> Confirmando tu pago…</p>}
        {estado === 'tarda' && <p className="pw-pago__estado" role="status">Tu pago entró. Lo confirmamos en un momento.</p>}
        {estado === 'sin-llave' && <p className="pw-pago__estado" role="status">Falta conectar Stripe en este panel.</p>}
        {estado === 'error' && <p className="pw-pago__estado" role="alert">No pudimos abrir el pago. Intenta otra vez.</p>}
        <div ref={lugar} className="pw-pago__stripe" hidden={estado !== 'listo'} />
      </div>
      <p className="pw-pago__prueba">Modo prueba · tarjeta 4242 4242 4242 4242</p>
    </section>
  );
}

const DESBLOQUEADO = TARJETAS.find((t) => t.id === 'pro')!.beneficios;
const CHISPAS = Array.from({ length: 12 }, (_, i) => i * 30);

function Listo({ plan, alEmpezar }: { plan: Plan; alEmpezar: () => void }) {
  const extra = plan === 'pro_recepcionista' ? TARJETAS.find((t) => t.id === 'pro_recepcionista')!.beneficios : [];
  return (
    <section className="pw-listo">
      <div className="pw-listo__escena" aria-hidden="true">
        {CHISPAS.map((a) => <span key={a} className="pw-chispa" style={{ '--ang': `${a}deg` } as React.CSSProperties} />)}
        <Estrella className="pw-listo__estrella" />
      </div>
      <h2 id="pw-titulo" className="pw-titulo pw-titulo--listo" tabIndex={-1} data-enfocar>¡Ya eres Pro!</h2>
      <ul className="pw-desbloqueado">
        {[...DESBLOQUEADO, ...extra].map((b, j) => (
          <li key={b.icono} className="pw-beneficio pw-beneficio--listo" style={{ '--j': j } as React.CSSProperties}>
            <span className="pw-beneficio__icono"><Icono nombre={b.icono} /></span>{b.texto}
          </li>
        ))}
      </ul>
      <button type="button" className="pw-boton pw-boton--listo" onClick={alEmpezar}>Empezar</button>
    </section>
  );
}
