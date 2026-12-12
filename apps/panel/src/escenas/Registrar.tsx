/**
 * ESTRELLA · Registrar una venta. La cifra del día aparece, llega el monto nuevo ("+$150") volando desde abajo,
 * se funde en la cifra y ésta cuenta hacia arriba hasta el total nuevo. Palomita al final.
 */
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { dinero } from '../palabras';
import { Estrella } from '../graficas/Estrella';
import { useSinMovimiento } from '../graficas/movimiento';
import { APARECE, CURVA, DUR, REMATE, TIEMPO } from './coreografia';
import { ejemplo, usar, type DatosRegistrar } from './datos';
import { Contador, Escena, Palomita } from './piezas';

export const SENALAR = 'escena-registrar-total';

const datosDe = (x: unknown) => usar<DatosRegistrar>(x, ['antes', 'monto'], ejemplo.registrar);

export function frase(x?: unknown): string {
  const d = datosDe(x);
  return `Listo: ${d.cliente} pagó ${dinero(d.monto, d.moneda)}. Hoy llevas ${dinero(d.antes + d.monto, d.moneda)}.`;
}

export function EscenaRegistrar({ datos }: { datos?: unknown }) {
  const d = datosDe(datos);
  const quieto = useSinMovimiento();
  const [sumado, setSumado] = useState(false);
  const llega = TIEMPO.cambio;
  const funde = llega + DUR.lenta * 1.2;

  useEffect(() => {
    setSumado(false);
    const t = setTimeout(() => setSumado(true), funde * 1000);
    return () => clearTimeout(t);
  }, [datos, funde]);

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
        <motion.span className="registrar__quien" variants={APARECE} custom={llega}>{`${d.cliente} pagó · con ${d.persona}`}</motion.span>
        <Palomita retraso={funde + 0.5} clase="registrar__palomita" />
      </div>
    </Escena>
  );
}
