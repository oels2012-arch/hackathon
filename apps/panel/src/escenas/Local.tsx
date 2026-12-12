/**
 * ESTRELLA · Mapa del local visto desde arriba, estilo retrofuturista (rejilla, líneas que se trazan, brillo).
 * Un lugar por persona con su nombre. Rojo = atendiendo ahora, amarillo = cita pronto, verde = disponible.
 * Si `datos.cambio` viene (o en la demo), ese lugar cambia de color con un pulso (p. ej. amarillo → verde al cancelar).
 */
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { APARECE, DUR, PASO, TIEMPO, TRAZO, entra } from './coreografia';
import { ejemplo, usar, vocabularioEjemplo, type DatosLocal, type EstadoLugar } from './datos';
import { Escena, useVocabulario } from './piezas';
import { palabras } from '../palabras';
import { useSinMovimiento } from '../graficas/movimiento';

export const SENALAR = 'escena-mapa-cambio';

const NOMBRE_ESTADO: Record<EstadoLugar, string> = { ocupado: 'Atendiendo', reservado: 'Cita pronto', libre: 'Disponible' };

function datosDe(datos: unknown): DatosLocal {
  return usar<DatosLocal>(datos, ['lugares'], ejemplo.local);
}

export function frase(datos?: unknown, vv?: Vocabulario): string {
  const d = datosDe(datos);
  const v = palabras(vv ?? vocabularioEjemplo());
  // Con un cambio, el insight habla de lo que va a quedar (no de lo de antes).
  if (d.cambio?.a === 'libre') {
    const quien = d.lugares.find((l) => l.id === d.cambio!.id)?.persona;
    if (quien) return `${quien} quedó libre.`;
  }
  const libres = d.lugares.filter((l) => l.estado === 'libre');
  if (libres.length === 1) return `${libres[0]!.persona} está libre ahorita.`;
  if (libres.length > 1) return `${libres.length} ${v.personas} libres ahorita.`;
  return 'Nadie está libre ahorita.';
}

/** Lugar visto desde arriba: respaldo, asiento, descansabrazos y reposapiés. Se traza y luego se llena. */
function Asiento({ retraso }: { retraso: number }) {
  return (
    <svg className="local__asiento" viewBox="0 0 64 64" aria-hidden="true">
      <motion.rect x="17" y="19" width="30" height="28" rx="9" className="local__relleno" variants={APARECE} custom={retraso + 0.4} />
      <motion.path d="M13 24 C13 9 51 9 51 24" variants={TRAZO} custom={retraso} />
      <motion.rect x="17" y="19" width="30" height="28" rx="9" variants={TRAZO} custom={retraso + 0.08} />
      <motion.path d="M11 26 v16 M53 26 v16" variants={TRAZO} custom={retraso + 0.16} />
      <motion.path d="M22 55 h20" variants={TRAZO} custom={retraso + 0.24} />
    </svg>
  );
}

export function EscenaLocal({ datos }: { datos?: unknown }) {
  const d = datosDe(datos);
  const v = useVocabulario();
  const quieto = useSinMovimiento();
  const [estados, setEstados] = useState(() => Object.fromEntries(d.lugares.map((l) => [l.id, { estado: l.estado, detalle: l.detalle }])));
  const [pulso, setPulso] = useState(0);
  const cambio = d.cambio;

  useEffect(() => {
    setEstados(Object.fromEntries(d.lugares.map((l) => [l.id, { estado: l.estado, detalle: l.detalle }])));
    if (!cambio) return;
    const t = setTimeout(() => {
      setEstados((e) => ({ ...e, [cambio.id]: { estado: cambio.a, detalle: cambio.detalle } }));
      setPulso((p) => p + 1);
    }, (TIEMPO.cambio + d.lugares.length * PASO.dia + 0.6) * 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos]);

  const tLugar = (i: number) => TIEMPO.grafico + 0.5 + i * PASO.dia;

  return (
    <Escena id="hoy.lugares" tono="hoy" clase="local" frase={frase(d, v)}>
      <div className="local">
        <svg className="local__plano" viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true">
          <motion.rect x="2" y="2" width="96" height="60" rx="3" variants={TRAZO} custom={TIEMPO.grafico} />
          <motion.path d="M10 8 H90" className="local__espejo" variants={TRAZO} custom={TIEMPO.grafico + 0.2} />
          <motion.path d="M60 62 V56 M76 62 V56" variants={TRAZO} custom={TIEMPO.grafico + 0.3} />
          <motion.path d="M60 56 A16 16 0 0 1 76 56" className="local__puerta" variants={TRAZO} custom={TIEMPO.grafico + 0.4} />
          <motion.rect x="8" y="50" width="26" height="7" rx="2" variants={TRAZO} custom={TIEMPO.grafico + 0.35} />
        </svg>
        {!quieto && <motion.span className="local__barrido" aria-hidden="true" initial={{ y: '-10%', opacity: 0 }} animate={{ y: ['0%', '1600%'], opacity: [0, 1, 0] }} transition={{ duration: DUR.lenta * 2.4, delay: TIEMPO.grafico + 0.2, ease: 'linear' }} />}
        <ul className="local__lugares">
          {d.lugares.map((l, i) => {
            const e = estados[l.id] ?? { estado: l.estado, detalle: l.detalle };
            const cambia = cambio?.id === l.id;
            return (
              <li
                key={l.id}
                className="local__lugar"
                data-estado={e.estado}
                id={cambia ? SENALAR : undefined}
                style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%` }}
                aria-label={`${l.persona}: ${NOMBRE_ESTADO[e.estado]}. ${e.detalle}`}
              >
                <span className="local__luz" aria-hidden="true">
                  {cambia && pulso > 0 && (
                    <motion.span key={pulso} className="local__pulso" initial={{ scale: 0.6, opacity: 0.9 }} animate={{ scale: 2.4, opacity: 0 }} transition={entra(0, DUR.lenta * 1.4)} />
                  )}
                  <Asiento retraso={tLugar(i)} />
                </span>
                <motion.span className="local__nombre" variants={APARECE} custom={tLugar(i) + 0.3} aria-hidden="true">{l.persona}</motion.span>
                <motion.span className="local__detalle" variants={APARECE} custom={tLugar(i) + 0.4} aria-hidden="true">
                  <motion.span key={e.detalle} initial={pulso ? { opacity: 0, y: 6 } : false} animate={{ opacity: 1, y: 0 }} transition={entra(0)}>{e.detalle}</motion.span>
                </motion.span>
              </li>
            );
          })}
        </ul>
      </div>
      <motion.ul className="local__leyenda" variants={APARECE} custom={TIEMPO.grafico + 1}>
        {(Object.keys(NOMBRE_ESTADO) as EstadoLugar[]).map((k) => (
          <li key={k} data-estado={k}><span className="local__punto" aria-hidden="true" />{NOMBRE_ESTADO[k]}</li>
        ))}
      </motion.ul>
      <p className="visually-hidden">{`Mapa del local con ${d.lugares.length} ${v.lugares}.`}</p>
    </Escena>
  );
}
