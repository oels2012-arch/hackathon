/**
 * Paywall (T-032). Tres escenas como motion graphics:
 *   planes → el fondo cambia, la frase del motivo, los planes entran uno por uno (Pro con estrella)
 *   pago   → Stripe Embedded Checkout DENTRO de nuestra pantalla (modo prueba, tarjeta 4242);
 *            sin llave de Stripe, pago de DEMOSTRACIÓN: no cobra ni llama al servidor (pagoDemo.ts)
 *   listo  → la estrella se abre y "¡Ya eres Pro!" (o Negocio)
 * Planes finales (PRODUCT.md): Gratis · Pro $349 con 14 días de prueba (una por negocio) · Negocio $899.
 *   tope   → se acabaron los créditos de IA: lo de IA en pausa, paquete extra que se suma a la siguiente factura
 * Accesible: diálogo modal, foco atrapado, Esc cierra, foco visible; sin movimiento si el sistema lo pide.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as KE } from 'react';
import { loadStripe, type StripeEmbeddedCheckout } from '@stripe/stripe-js';
import { Estrella } from '../graficas/Estrella';
import { useSinMovimiento } from '../graficas/movimiento';
import { confirmarPago, crearPago, ErrorApi, LLAVE_PUBLICA, miPlan, PLAN_DE_COMPRA, type Compra, type Creditos, type EstadoPlan, type Plan, type PlanPaga } from './api';
import { Icono } from './iconos';
import { comprarCreditosSegun, modoPago, pagarDemo } from './pagoDemo';
import { PAQUETE, RESUMEN_COMPRA, TARJETAS, type TarjetaPlan } from './planes';
import './plan.css';

export type Escena = 'planes' | 'pago' | 'listo' | 'tope';

export interface PropsPaywall {
  motivo: string;
  recomendado?: PlanPaga;
  alCerrar: (plan: Plan | null) => void;
  /** Solo vista previa / capturas. */
  escenaInicial?: Escena;
  compraInicial?: Compra;
  /** Solo vista previa: no preguntar al servidor. */
  estadoInicial?: EstadoPlan | null;
}

const SALIDA_MS = 380; // = --dur-media

/** Recomendado primero, Gratis al final (móvil y orden de Tab). En escritorio el CSS pone Gratis a la izquierda. */
const ordenar = (recomendado: PlanPaga) =>
  [...TARJETAS].sort((a, b) => peso(a.id, recomendado) - peso(b.id, recomendado));
const peso = (id: Plan, recomendado: PlanPaga) => (id === recomendado ? 0 : id === 'gratis' ? 2 : 1);

export function Paywall({ motivo, recomendado = 'pro', alCerrar, escenaInicial = 'planes', compraInicial = 'pro', estadoInicial }: PropsPaywall) {
  const quieto = useSinMovimiento();
  const [escena, setEscena] = useState<Escena>(escenaInicial);
  const [estado, setEstado] = useState<EstadoPlan | null>(estadoInicial ?? null);

  // ¿Qué plan tengo y cuántos créditos me quedan? Si ya llegó al tope, la escena es el paquete extra.
  useEffect(() => {
    if (estadoInicial !== undefined) return;
    let vivo = true;
    miPlan().then((e) => {
      if (!vivo) return;
      setEstado(e);
      if (e.creditos?.pausado) setEscena((x) => (x === 'planes' ? 'tope' : x));
    }).catch(() => { /* sin servidor: se muestran los planes sin medidor */ });
    return () => { vivo = false; };
  }, [estadoInicial]);
  const planActual = estado?.plan ?? 'gratis';
  // Si ya es Pro, lo que se recomienda es Negocio.
  const reco: PlanPaga = planActual === 'pro' ? 'negocio' : recomendado;
  // La prueba de 14 días: una por negocio y solo desde Gratis. Sin servidor (demo), se ofrece.
  const conPrueba = planActual === 'gratis' && (estado?.pruebaDisponible ?? true);
  const compraDe = (t: TarjetaPlan): Compra | null => (t.prueba && conPrueba ? 'prueba_pro' : t.compra);
  const [compra, setCompra] = useState<Compra>(compraInicial);
  const [planFinal, setPlanFinal] = useState<Plan | null>(escenaInicial === 'listo' ? PLAN_DE_COMPRA[compraInicial] : null);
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
            <h2 id="pw-titulo" className="pw-titulo" tabIndex={-1} data-enfocar>{planActual === 'gratis' ? 'Eso es de Pro' : 'Súbele a Negocio'}</h2>
            {estado?.creditos && <Medidor creditos={estado.creditos} />}
          </header>
          <ul className="pw-tarjetas">
            {ordenar(reco).map((t, i) => {
              const estrella = t.compra === reco;
              const compraT = compraDe(t);
              const prueba = compraT === 'prueba_pro' ? t.prueba : undefined;
              return (
                <li key={t.id} className={`pw-tarjeta pw-tarjeta--${t.id}${estrella ? ' pw-tarjeta--recomendada' : ''}`} style={{ '--i': i, '--tono': `var(--tono-${t.tono})`, '--tono-suave': `var(--tono-${t.tono}-suave)` } as React.CSSProperties}>
                  {estrella && <Estrella className="pw-tarjeta__estrella" />}
                  {estrella && <span className="pw-tarjeta__sello">★ Recomendado</span>}
                  <h3 className="pw-tarjeta__nombre">{t.nombre}</h3>
                  <p className="pw-tarjeta__precio"><span className="pw-tarjeta__cifra">{t.precio}</span> <span className="pw-tarjeta__periodo">{t.periodo}</span></p>
                  {t.compra && <p className="pw-tarjeta__iva">IVA incluido</p>}
                  {prueba && <p className="pw-tarjeta__prueba"><Icono nombre="agenda" /> {prueba.sello}</p>}
                  {t.incluye && <p className="pw-tarjeta__incluye"><Icono nombre={t.incluye.icono} /> {t.incluye.texto}</p>}
                  <ul className="pw-beneficios">
                    {t.beneficios.map((b, j) => (
                      <li key={b.texto} className="pw-beneficio" style={{ '--j': j } as React.CSSProperties}>
                        <span className="pw-beneficio__icono"><Icono nombre={b.icono} /></span>{b.texto}
                      </li>
                    ))}
                  </ul>
                  {t.id === planActual || (planActual !== 'gratis' && t.compra) ? (
                    // Cambiar de un plan de paga a otro (actualizar la suscripción) aún no está: el servidor lo rechaza.
                    <p className="pw-boton pw-boton--actual">{t.id === planActual ? 'Tu plan' : 'Cambio de plan: pronto'}</p>
                  ) : (
                    <button
                      type="button"
                      className={`pw-boton${t.compra ? '' : ' pw-boton--suave'}`}
                      onClick={() => { if (!compraT) { cerrar(); return; } setCompra(compraT); setEscena('pago'); }}
                    >
                      {prueba ? prueba.boton : t.boton}
                    </button>
                  )}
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

      {escena === 'listo' && <Listo plan={planFinal ?? PLAN_DE_COMPRA[compra]} alEmpezar={cerrar} />}

      {escena === 'tope' && estado?.creditos && (
        <Tope estado={estado} creditos={estado.creditos} alComprar={setEstado} alVerPlanes={() => setEscena('planes')} alCerrar={cerrar} />
      )}
    </div>
  );
}

type EstadoPago = 'cargando' | 'listo' | 'confirmando' | 'tarda' | 'sin-llave' | 'error' | 'ya-usada';

interface PropsPago { compra: Compra; alVolver: () => void; alPagar: (p: Plan) => void }

/** Con llave de Stripe, el pago de verdad; sin llave, el de demostración. */
function Pago(props: PropsPago) {
  return modoPago(LLAVE_PUBLICA) === 'stripe' ? <PagoStripe {...props} /> : <PagoDemo {...props} />;
}

/** Pago de demostración: resumen, aviso y un botón. Sin campos de tarjeta, sin datos, sin red. */
function PagoDemo({ compra, alVolver, alPagar }: PropsPago) {
  const r = RESUMEN_COMPRA[compra];
  const [procesando, setProcesando] = useState(false);
  const pagado = useRef(alPagar);
  pagado.current = alPagar;
  const vivo = useRef(true);
  useEffect(() => { vivo.current = true; return () => { vivo.current = false; }; }, []);

  const pagar = async () => {
    if (procesando) return;
    setProcesando(true);
    const plan = await pagarDemo(compra);
    if (vivo.current) pagado.current(plan);
  };

  return (
    <section className="pw-pago pw-pago--demo">
      <header className="pw-pago__encabezado">
        <button type="button" className="pw-volver" onClick={alVolver}><Icono nombre="volver" /> Planes</button>
        <h2 id="pw-titulo" className="pw-titulo pw-titulo--chico" tabIndex={-1} data-enfocar>{r.plan}</h2>
        <p className="pw-pago__total">{r.precio}</p>
      </header>
      <div className="pw-pago__marco pw-demo">
        {r.prueba && <p className="pw-demo__prueba"><Icono nombre="agenda" /> {r.prueba}</p>}
        <p className="pw-demo__aviso"><Icono nombre="cobro" /> Pago de demostración: no se cobra nada</p>
        <button type="button" className="pw-boton pw-demo__boton" onClick={pagar} aria-disabled={procesando} aria-describedby="pw-demo-estado">
          {procesando ? <><span className="pw-girando" aria-hidden="true" /> Procesando…</> : 'Pagar (demostración)'}
        </button>
        <p id="pw-demo-estado" className="pw-demo__estado" role="status">{procesando ? 'Procesando tu pago de demostración' : ''}</p>
      </div>
    </section>
  );
}

function PagoStripe({ compra, alVolver, alPagar }: PropsPago) {
  const lugar = useRef<HTMLDivElement>(null);
  const [estado, setEstado] = useState<EstadoPago>(LLAVE_PUBLICA ? 'cargando' : 'sin-llave');
  const info = RESUMEN_COMPRA[compra];
  const pagado = useRef(alPagar); // estable: que un re-render no reinicie el pago
  pagado.current = alPagar;

  useEffect(() => {
    if (!LLAVE_PUBLICA) return;
    let vivo = true;
    let checkout: StripeEmbeddedCheckout | null = null;
    let sesionId = '';
    let fallo: unknown = null;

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
          const r = await crearPago(compra).catch((e: unknown) => { fallo = e; throw e; });
          sesionId = r.sesion_id;
          return r.client_secret;
        },
        onComplete: () => { void confirmar(); },
      });
      if (!vivo) { checkout.destroy(); return; }
      checkout.mount(lugar.current!);
      setEstado('listo');
    })().catch((e: unknown) => {
      if (!vivo) return;
      // 409: ya usó su prueba de 14 días (o ya tiene plan de paga). El servidor decide; aquí solo se explica.
      const f = fallo ?? e;
      setEstado(f instanceof ErrorApi && f.estado === 409 ? 'ya-usada' : 'error');
    });

    return () => { vivo = false; checkout?.destroy(); };
  }, [compra]);

  return (
    <section className="pw-pago">
      <header className="pw-pago__encabezado">
        <button type="button" className="pw-volver" onClick={alVolver}><Icono nombre="volver" /> Planes</button>
        <h2 id="pw-titulo" className="pw-titulo pw-titulo--chico" tabIndex={-1} data-enfocar>{info.plan}</h2>
        <p className="pw-pago__total">{info.prueba ? `${info.prueba} · luego ${info.precio}` : info.precio}</p>
      </header>
      <div className="pw-pago__marco">
        {estado === 'cargando' && <p className="pw-pago__estado" role="status"><span className="pw-girando" aria-hidden="true" /> Abriendo el pago seguro…</p>}
        {estado === 'confirmando' && <p className="pw-pago__estado" role="status"><span className="pw-girando" aria-hidden="true" /> Confirmando tu pago…</p>}
        {estado === 'tarda' && <p className="pw-pago__estado" role="status">Tu pago entró. Lo confirmamos en un momento.</p>}
        {estado === 'sin-llave' && <p className="pw-pago__estado" role="status">Falta conectar Stripe en este panel.</p>}
        {estado === 'error' && <p className="pw-pago__estado" role="alert">No pudimos abrir el pago. Intenta otra vez.</p>}
        {estado === 'ya-usada' && <p className="pw-pago__estado" role="alert">{compra === 'prueba_pro' ? 'Ya usaste tu prueba de 14 días.' : 'Ya tienes un plan de paga.'}</p>}
        <div ref={lugar} className="pw-pago__stripe" hidden={estado !== 'listo'} />
      </div>
      <p className="pw-pago__prueba">Modo prueba · tarjeta 4242 4242 4242 4242</p>
    </section>
  );
}

const beneficiosDe = (id: Plan) => TARJETAS.find((t) => t.id === id)!.beneficios;
const CHISPAS = Array.from({ length: 12 }, (_, i) => i * 30);

function Listo({ plan, alEmpezar }: { plan: Plan; alEmpezar: () => void }) {
  // Negocio: "Todo Pro" + lo suyo (sin repetir la lista de Pro, que trae otros límites de personas).
  const desbloqueado = beneficiosDe(plan === 'negocio' ? 'negocio' : 'pro');
  return (
    <section className="pw-listo">
      <div className="pw-listo__escena" aria-hidden="true">
        {CHISPAS.map((a) => <span key={a} className="pw-chispa" style={{ '--ang': `${a}deg` } as React.CSSProperties} />)}
        <Estrella className="pw-listo__estrella" />
      </div>
      <h2 id="pw-titulo" className="pw-titulo pw-titulo--listo" tabIndex={-1} data-enfocar>{plan === 'negocio' ? '¡Ya eres Negocio!' : '¡Ya eres Pro!'}</h2>
      <ul className="pw-desbloqueado">
        {desbloqueado.map((b, j) => (
          <li key={b.texto} className="pw-beneficio pw-beneficio--listo" style={{ '--j': j } as React.CSSProperties}>
            <span className="pw-beneficio__icono"><Icono nombre={b.icono} /></span>{b.texto}
          </li>
        ))}
      </ul>
      <button type="button" className="pw-boton pw-boton--listo" onClick={alEmpezar}>Empezar</button>
    </section>
  );
}

/** Medidor de créditos: usados vs. tope (incluidos + extra). */
function Medidor({ creditos }: { creditos: Creditos }) {
  const tope = creditos.incluidos + creditos.extra;
  const k = tope ? Math.min(1, creditos.usados / tope) : 1;
  return (
    <div className={`pw-medidor${creditos.pausado ? ' pw-medidor--tope' : ''}`}>
      <p className="pw-medidor__cifras">
        <span className="pw-medidor__quedan">{creditos.restantes}</span> créditos de IA te quedan
      </p>
      <div className="pw-medidor__barra" role="meter" aria-valuemin={0} aria-valuemax={tope} aria-valuenow={creditos.usados} aria-label={`Usaste ${creditos.usados} de ${tope} créditos`}>
        <span style={{ '--k': k } as React.CSSProperties} />
      </div>
      <p className="pw-medidor__pie">Usaste {creditos.usados} de {tope}</p>
    </div>
  );
}

/** Tope de gasto: lo de IA en pausa (lo gratis sigue). Paquete extra que se suma a la siguiente factura. */
function Tope({ estado, creditos, alComprar, alVerPlanes, alCerrar }: { estado: EstadoPlan; creditos: Creditos; alComprar: (e: EstadoPlan) => void; alVerPlanes: () => void; alCerrar: () => void }) {
  const clave = useRef(crypto.randomUUID()); // una por oferta: dos clics = una compra
  const [paso, setPaso] = useState<'ofrece' | 'comprando' | 'listo' | 'error'>(creditos.pausado ? 'ofrece' : 'listo');
  const comprar = async () => {
    setPaso('comprando');
    // Sin llave de Stripe, los créditos se suman de demostración (sin cobro ni servidor).
    try { alComprar(await comprarCreditosSegun(LLAVE_PUBLICA, clave.current, estado)); setPaso('listo'); } catch { setPaso('error'); }
  };
  return (
    <section className="pw-tope">
      <p className="pw-motivo"><Icono nombre={paso === 'listo' ? 'ia' : 'pausa'} /> {paso === 'listo' ? 'Lo de IA ya sigue' : 'Lo de IA está en pausa'}</p>
      <h2 id="pw-titulo" className="pw-titulo" tabIndex={-1} data-enfocar>{paso === 'listo' ? `+${PAQUETE.creditos} créditos listos` : 'Llegaste a tu tope'}</h2>
      <Medidor creditos={creditos} />
      <p className="pw-tope__sigue"><Icono nombre="agenda" /> Tu agenda y tus citas siguen igual</p>
      {estado.estado === 'prueba' && paso !== 'listo' ? (
        // En la prueba de 14 días no se suman paquetes (el servidor lo rechaza: subirían el gasto sobre el tope).
        <p className="pw-tope__sigue"><Icono nombre="ia" /> En tu prueba no hay créditos extra</p>
      ) : paso !== 'listo' ? (
        <div className="pw-paquete">
          <p className="pw-paquete__titulo"><span className="pw-tarjeta__cifra">+{PAQUETE.creditos}</span> créditos</p>
          <p className="pw-paquete__precio">{PAQUETE.precio} · se suma a tu siguiente factura</p>
          <button type="button" className="pw-boton pw-boton--listo" onClick={comprar} disabled={paso === 'comprando'}>
            {paso === 'comprando' ? 'Sumando…' : `Sumar ${PAQUETE.creditos} créditos`}
          </button>
          {paso === 'error' && <p className="pw-pago__estado" role="alert">No se pudo. Intenta otra vez.</p>}
        </div>
      ) : (
        <button type="button" className="pw-boton pw-boton--listo" onClick={alCerrar}>Seguir</button>
      )}
      <button type="button" className="pw-volver" onClick={alVerPlanes}>Ver planes</button>
    </section>
  );
}
