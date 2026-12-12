/**
 * T-046 · Ventana para ARRASTRAR archivos (escritorio) o TOCAR para elegir (celular), R10–R13.
 * Toda la pantalla es la zona de soltar: sin cajas, sin tarjetas. Al arrastrar encima, el fondo se tiñe y la frase
 * cambia a "Suéltalo aquí". Los archivos recibidos entran uno por uno (nombre · peso, con su palomita trazada).
 * Accesible: role=dialog, foco atrapado, Escape = para después, el foco regresa a donde estaba.
 */
import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ACEPTA } from '../alta/archivo';
import { TextoArmado } from '../escenas/textoArmado';
import { CURVA, DUR } from '../escenas/coreografia';
import { useSinMovimiento } from '../graficas/movimiento';
import { peso, type ArchivoRecibido } from './estado';

interface Props {
  /** "tu lista de precios" */
  que: string;
  recibidos: ArchivoRecibido[];
  ocupado: boolean;
  aviso: string | null;
  onArchivos: (f: File[]) => void;
  onListo: () => void;
  onDespues: () => void;
}

const tactil = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

export function VentanaArchivos({ que, recibidos, ocupado, aviso, onArchivos, onListo, onDespues }: Props) {
  const quieto = useSinMovimiento();
  const [encima, setEncima] = useState(false);
  const capas = useRef(0);
  const entrada = useRef<HTMLInputElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const elegir = useRef<HTMLButtonElement>(null);
  const toque = tactil();

  // Foco al abrir; al cerrar regresa a donde estaba (R13).
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null;
    requestAnimationFrame(() => elegir.current?.focus({ preventScroll: true }));
    return () => { antes?.focus?.({ preventScroll: true }); };
  }, []);

  // Que el navegador no abra el archivo si se suelta fuera de la ventana.
  useEffect(() => {
    const no = (e: Event) => e.preventDefault();
    addEventListener('dragover', no);
    addEventListener('drop', no);
    return () => { removeEventListener('dragover', no); removeEventListener('drop', no); };
  }, []);

  const tecla = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.stopPropagation(); onDespues(); return; }
    if (e.key !== 'Tab' || !caja.current) return;
    const f = [...caja.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], input:not([tabindex="-1"])')];
    if (!f.length) return;
    const primero = f[0]!, ultimo = f[f.length - 1]!;
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
  };

  const entra = (e: DragEvent) => { e.preventDefault(); capas.current++; setEncima(true); };
  const sale = (e: DragEvent) => { e.preventDefault(); if (--capas.current <= 0) { capas.current = 0; setEncima(false); } };
  const suelta = (e: DragEvent) => {
    e.preventDefault();
    capas.current = 0;
    setEncima(false);
    const f = [...(e.dataTransfer?.files ?? [])];
    if (f.length) onArchivos(f);
  };

  const titulo = encima ? 'Suéltalo aquí' : `Arrastra aquí ${que}`;

  return (
    <motion.div
      ref={caja}
      className="ventana"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ventana-titulo"
      data-encima={encima || undefined}
      data-tactil={toque || undefined}
      onKeyDown={tecla}
      onDragEnter={entra}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={sale}
      onDrop={suelta}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: { duration: DUR.media, ease: CURVA.entra } }}
      exit={{ opacity: 0, transition: { duration: DUR.rapida, ease: CURVA.sale } }}
    >
      <div className="ventana__centro">
        <svg className="ventana__icono" viewBox="0 0 48 48" aria-hidden="true">
          <motion.path d="M12 6h17l9 9v27H12z M29 6v9h9" initial={{ pathLength: quieto ? 1 : 0 }} animate={{ pathLength: 1, transition: { duration: DUR.lenta, ease: CURVA.entra } }} />
          <motion.path d="M25 36V22M19 28l6-6 6 6" initial={{ pathLength: quieto ? 1 : 0 }} animate={{ pathLength: 1, transition: { duration: DUR.media, ease: CURVA.entra, delay: quieto ? 0 : DUR.media } }} />
        </svg>

        <AnimatePresence mode="wait" initial={false}>
          <TextoArmado key={titulo} texto={toque && !encima ? `Toca para elegir ${que}` : titulo} como="h2" id="ventana-titulo" className="ventana__titulo" propio acento={false} />
        </AnimatePresence>
        <p className="ventana__ayuda">Foto, PDF o Excel. Puedes subir varios.</p>

        <div className="ventana__elegir">
          <button ref={elegir} type="button" className="boton boton--principal boton--grande" disabled={ocupado} onClick={() => entrada.current?.click()}>
            {ocupado ? 'Subiendo…' : 'Elegir archivo'}
          </button>
          <input
            ref={entrada}
            type="file"
            multiple
            accept={ACEPTA}
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => { const f = [...(e.target.files ?? [])]; if (f.length) onArchivos(f); e.target.value = ''; }}
          />
        </div>

        <ul className="ventana__lista" aria-label="Archivos recibidos">
          <AnimatePresence initial={false}>
            {recibidos.map((a) => (
              <motion.li
                key={a.nombre}
                className="ventana__archivo"
                initial={quieto ? { opacity: 0 } : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0, transition: { duration: DUR.media, ease: CURVA.entra } }}
                exit={{ opacity: 0, transition: { duration: DUR.rapida } }}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" className="ventana__palomita">
                  <motion.path d="M4 12.5l5 5L20 6.5" initial={{ pathLength: quieto ? 1 : 0 }} animate={{ pathLength: 1, transition: { duration: DUR.media, ease: CURVA.entra, delay: 0.1 } }} />
                </svg>
                <span className="ventana__nombre">{a.nombre}</span>
                <span className="ventana__peso">{peso(a.bytes)}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>

        <p className="ventana__aviso" role="status" aria-live="polite">{aviso ?? (recibidos.length ? `Recibí ${recibidos.length === 1 ? '1 archivo' : `${recibidos.length} archivos`}.` : '')}</p>

        <div className="ventana__botones">
          {recibidos.length > 0 && <button type="button" className="boton boton--principal boton--grande" disabled={ocupado} onClick={onListo}>Listo</button>}
          <button type="button" className="despues" onClick={onDespues}>
            Para después
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" /></svg>
          </button>
        </div>
      </div>
    </motion.div>
  );
}
