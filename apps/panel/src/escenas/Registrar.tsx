/**
 * ESTRELLA · Registrar una venta.
 * T-054 · Ahora de verdad: sin datos (o con `borrador`) es el registro: servicio(s), quién atendió, monto (sugerido por
 * precio), cómo pagó y el cliente (opcional). "Registrar" propone; la barra "¿Registro…?" guarda con el sí y la venta se
 * suma a lo de hoy (todas las consultas la ven). Si la voz propuso la venta, el registro llega lleno con lo que se dijo.
 * Ya guardada: la cifra del día aparece, llega el monto nuevo ("+$150") volando desde abajo, se funde en la cifra y ésta
 * cuenta hacia arriba hasta el total nuevo. Palomita al final.
 */
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { dinero } from '../palabras';
import { Estrella } from '../graficas/Estrella';
import { useSinMovimiento } from '../graficas/movimiento';
import { APARECE, CURVA, DUR, REMATE, TIEMPO } from './coreografia';
import { base, ejemplo, type DatosRegistrar } from './datos';
import { Contador, Escena, Palomita } from './piezas';
import { METODOS, nuevoId, proponer, queSeCobro, ultimoConfirmado, useAlmacen, type CambioConfig, type Hecho } from '../datos/almacen';
import type { MetodoPago } from '../datos/ejemplo';
import { ventas } from '../datos/consultas';
import { Confirmar, ENTRA_SALE } from './config/piezasConfig';
import './config/config.css';

export const SENALAR = 'escena-registrar-total';

type Venta = Extract<CambioConfig, { tipo: 'venta' }>;
const esHecho = (x: unknown): x is DatosRegistrar =>
  !!x && typeof x === 'object' && typeof (x as DatosRegistrar).antes === 'number' && typeof (x as DatosRegistrar).monto === 'number';

export function frase(x?: unknown): string {
  if (!esHecho(x)) return '¿Qué se cobró? Elige y registra.';
  const hoy = dinero(x.antes + x.monto, x.moneda);
  return x.cliente ? `Listo: ${x.cliente} pagó ${dinero(x.monto, x.moneda)}. Hoy llevas ${hoy}.` : `Listo: registré ${dinero(x.monto, x.moneda)}. Hoy llevas ${hoy}.`;
}
/** Debajo de la cifra: quién pagó (o qué se cobró) y con quién. */
const quien = (x: DatosRegistrar) => `${x.cliente ? `${x.cliente} pagó` : x.que ?? ''}${x.persona ? ` · con ${x.persona}` : ''}`;

export function EscenaRegistrar({ datos }: { datos?: unknown }) {
  const [hecho, setHecho] = useState<DatosRegistrar | null>(null);
  useEffect(() => { setHecho(null); }, [datos]);
  const listo = esHecho(datos) ? datos : hecho;
  if (listo) return <VentaSumada d={listo} />;
  return <Registro alGuardar={setHecho} />;
}

// ── El registro ───────────────────────────────────────────────────────────────────────────────────────────
function Registro({ alGuardar }: { alGuardar: (d: DatosRegistrar) => void }) {
  const { d, ahora } = base();
  const { propuesta } = useAlmacen();
  const pendiente = propuesta?.cambio.tipo === 'venta' ? (propuesta.cambio as Venta) : null;
  const [servicios, setServicios] = useState<string[]>(() => pendiente?.servicios ?? [d.servicios[0]!.id]);
  const [persona, setPersona] = useState(() => pendiente?.persona_id ?? d.personas[0]!.id);
  const [metodo, setMetodo] = useState<MetodoPago>(() => pendiente?.metodo ?? 'efectivo');
  const [monto, setMonto] = useState<string>(() => (pendiente ? String(pendiente.monto_centavos / 100) : ''));
  const [cliente, setCliente] = useState(() => (pendiente?.cliente_id ? d.clientes.find((c) => c.id === pendiente.cliente_id)?.nombre ?? '' : ''));

  // Si la voz propone otra venta mientras está abierto, el registro se llena con ella.
  useEffect(() => {
    if (!pendiente) return;
    setServicios(pendiente.servicios); setPersona(pendiente.persona_id); setMetodo(pendiente.metodo);
    setMonto(String(pendiente.monto_centavos / 100));
    setCliente(pendiente.cliente_id ? d.clientes.find((c) => c.id === pendiente.cliente_id)?.nombre ?? '' : '');
  }, [pendiente?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const sugerido = useMemo(() => servicios.reduce((t, id) => t + (d.servicios.find((s) => s.id === id)?.precio_centavos ?? 0), 0), [servicios, d.servicios]);
  const montoCent = monto.trim() ? Math.round(Number(monto.replace(/[$,\s]/g, '')) * 100) : sugerido;
  const valido = servicios.length > 0 && Number.isFinite(montoCent) && montoCent > 0;
  const moneda = d.negocio.moneda;
  const hoy = ventas(d, 'hoy', ahora).total;

  const alternar = (id: string) => { setServicios((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])); setMonto(''); };
  const registrar = () => {
    if (!valido) return;
    const c = d.clientes.find((x) => x.nombre.toLowerCase() === cliente.trim().toLowerCase());
    const venta: Venta = { tipo: 'venta', id: nuevoId('venta'), servicios, persona_id: persona, monto_centavos: montoCent, metodo, ...(c ? { cliente_id: c.id } : {}) };
    proponer(d, venta, ahora);
  };
  const alConfirmar = (h: Hecho) => {
    const v = h.propuesta.cambio as Venta;
    const nombre = v.cliente_id ? d.clientes.find((x) => x.id === v.cliente_id)?.nombre.split(' ')[0] : undefined;
    alGuardar({
      antes: ejemplo.registrar().antes - v.monto_centavos, monto: v.monto_centavos, moneda,
      cliente: nombre ?? '', persona: d.personas.find((p) => p.id === v.persona_id)?.nombre ?? '', que: queSeCobro(d, v.servicios),
    });
  };
  // Pendiente 7 · Si la venta se guardó desde la ventana de edición en vivo (no desde la barra), igual se ve sumada.
  const { resaltar } = useAlmacen();
  const [montado] = useState(() => Date.now());
  useEffect(() => {
    const h = ultimoConfirmado(5000);
    if (resaltar?.marca === 'venta' && resaltar.cuando >= montado && h?.propuesta.cambio.tipo === 'venta') alConfirmar(h);
  }, [resaltar]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = d.negocio.vocabulario;

  return (
    <Escena id="ventas.registrar" tono="ventas" clase="registrar" frase={frase()}>
      <motion.div className="registro" id={SENALAR} {...ENTRA_SALE}>
        <div className="registro__grupo" role="group" aria-label={v.servicios ?? 'Servicios'}>
          {d.servicios.map((s) => (
            <button key={s.id} type="button" className="eleccion" aria-pressed={servicios.includes(s.id)} onClick={() => alternar(s.id)}>
              {s.nombre}<span className="eleccion__precio">{dinero(s.precio_centavos, moneda)}</span>
            </button>
          ))}
        </div>
        <div className="registro__grupo" role="radiogroup" aria-label={v.persona ?? 'Quién atendió'}>
          {d.personas.map((p) => (
            <button key={p.id} type="button" role="radio" className="eleccion" aria-checked={persona === p.id} onClick={() => setPersona(p.id)}>{p.nombre}</button>
          ))}
        </div>
        <label className="registro__monto">
          <span className="registro__signo" aria-hidden="true">$</span>
          <input aria-label="Monto" inputMode="decimal" value={monto} placeholder={String(sugerido / 100)} onChange={(e) => setMonto(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && registrar()} />
        </label>
        <div className="registro__grupo" role="radiogroup" aria-label="Cómo pagó">
          {METODOS.map((m) => (
            <button key={m.id} type="button" role="radio" className="eleccion" aria-checked={metodo === m.id} onClick={() => setMetodo(m.id)}>{m.texto}</button>
          ))}
        </div>
        <input className="registro__cliente" aria-label={`${v.cliente ?? 'Cliente'} (opcional)`} placeholder={`${(v.cliente ?? 'cliente').replace(/^./, (x) => x.toUpperCase())} (opcional)`}
          list="registro-clientes" value={cliente} onChange={(e) => setCliente(e.target.value)} />
        <datalist id="registro-clientes">{d.clientes.slice(0, 60).map((c) => <option key={c.id} value={c.nombre} />)}</datalist>
        <AnimatePresence initial={false}>
          {!pendiente && (
            <motion.button key="registrar" type="button" className="boton boton--principal registro__boton" disabled={!valido} onClick={registrar} {...ENTRA_SALE}>
              {`Registrar ${dinero(valido ? montoCent : 0, moneda)}`}
            </motion.button>
          )}
        </AnimatePresence>
        <Confirmar cual={(p) => p.cambio.tipo === 'venta'} textoSi="Sí, registrar" />
        <p className="registro__hoy">Hoy llevas <strong>{dinero(hoy, moneda)}</strong></p>
      </motion.div>
    </Escena>
  );
}

// ── Ya guardada: el monto vuela y la cifra del día cuenta hacia arriba ──────────────────────────────────────
function VentaSumada({ d }: { d: DatosRegistrar }) {
  const quieto = useSinMovimiento();
  const [sumado, setSumado] = useState(false);
  const llega = TIEMPO.cambio;
  const funde = llega + DUR.lenta * 1.2;

  useEffect(() => {
    setSumado(false);
    const t = setTimeout(() => setSumado(true), funde * 1000);
    return () => clearTimeout(t);
  }, [d, funde]);

  const formato = (n: number) => dinero(Math.round(n / 100) * 100, d.moneda);

  return (
    <Escena id="ventas.registrar" tono="ventas" clase="registrar" frase={frase(d)}>
      <div className="protagonista registrar" id={SENALAR}>
        <motion.span className="protagonista__estrella" variants={REMATE} custom={TIEMPO.grafico} aria-hidden="true"><Estrella /></motion.span>
        <motion.span className="protagonista__pie" variants={APARECE} custom={TIEMPO.grafico}>Hoy llevas</motion.span>
        <motion.span
          className="registrar__cifra"
          initial={false}
          animate={sumado && !quieto ? { scale: [1, 1.06, 1] } : { scale: 1 }}
          transition={{ duration: DUR.media, ease: CURVA.entra }}
        >
          <Contador
            key={sumado ? 'despues' : 'antes'}
            valor={sumado ? d.antes + d.monto : d.antes}
            desde={sumado ? d.antes : 0}
            retraso={sumado ? 0 : TIEMPO.grafico}
            formato={formato}
            clase="protagonista__cifra"
          />
        </motion.span>
        {!quieto && (
          <motion.span
            className="registrar__monto"
            aria-hidden="true"
            initial={{ opacity: 0, y: 80, scale: 0.8 }}
            animate={{ opacity: [0, 1, 1, 0], y: [80, 0, -10, -60], scale: [0.8, 1, 1, 0.5] }}
            transition={{ duration: DUR.lenta * 1.6, delay: llega, times: [0, 0.35, 0.65, 1], ease: CURVA.entra }}
          >
            {`+${dinero(d.monto, d.moneda)}`}
          </motion.span>
        )}
        <motion.span className="registrar__quien" variants={APARECE} custom={llega}>{quien(d)}</motion.span>
        <Palomita retraso={funde + 0.5} clase="registrar__palomita" />
      </div>
    </Escena>
  );
}
