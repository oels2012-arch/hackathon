/**
 * T-051 · Configuración → Tu página de citas. De lo general a lo particular:
 *   1) la liga en grande (copiar / ver)  2) el QR para el mostrador (descargar PNG)
 *   3) el botón para la web del dueño (fragmento HTML + vista previa)  4) dónde pegarla: Instagram, Maps, WhatsApp.
 * Funciona igual en Gratis y Pro. Sin cards: se separa con aire y una línea. Tab con foco visible, Esc regresa,
 * reduced motion = solo fundidos. Sin iframe: la página de citas no se deja meter en otra web a propósito.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { TextoArmado } from '../escenas/textoArmado';
import { caminoQr, ESTILOS_BOTON, fragmentoBoton, ligaDeCitas, ligaVisible, matrizQr, nombreArchivoQr, TEXTO_BOTON } from './liga';
import './paginaCitas.css';

const SALIDA_MS = 380; // = --dur-media

/** Copia al portapapeles; si el navegador no deja, usa un textarea escondido. */
async function copiarTexto(t: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    const a = document.createElement('textarea');
    a.value = t;
    a.setAttribute('readonly', '');
    a.style.position = 'fixed';
    a.style.opacity = '0';
    document.body.appendChild(a);
    a.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    a.remove();
    return ok;
  }
}

/** "Copiar…" → "Copiada" por 2.5 s; si falla, lo dice sin alert(). */
function useCopiar() {
  const [hecho, setHecho] = useState<string | null>(null);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  const copiar = useCallback(async (clave: string, texto: string) => {
    const ok = await copiarTexto(texto);
    setHecho(ok ? clave : `${clave}:error`);
    clearTimeout(t.current);
    t.current = setTimeout(() => setHecho(null), 2500);
  }, []);
  return { hecho, copiar };
}

/** PNG de 1024 px dibujado módulo por módulo (sin cargar imágenes). Colores fijos: se imprime en papel blanco. */
function descargarPng(m: boolean[][], nombre: string, tinta: string, papel: string) {
  const lado = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = lado;
  const g = c.getContext('2d');
  if (!g) return;
  const paso = lado / m.length;
  g.fillStyle = papel;
  g.fillRect(0, 0, lado, lado);
  g.fillStyle = tinta;
  m.forEach((fila, y) => fila.forEach((on, x) => { if (on) g.fillRect(Math.floor(x * paso), Math.floor(y * paso), Math.ceil(paso), Math.ceil(paso)); }));
  c.toBlob((b) => {
    if (!b) return;
    const u = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = u;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }, 'image/png');
}

/** La liga larga se parte solo después de "/" o "." (nunca a media palabra). */
const conSaltos = (t: string) => t.split(/(?<=[/.])/).map((p, i) => <Fragment key={i}>{i > 0 && <wbr />}{p}</Fragment>);

const ESTILO_VISTA = Object.fromEntries(ESTILOS_BOTON.map(([k, v]) => [k.replace(/-([a-z])/g, (_, l: string) => l.toUpperCase()), v])) as CSSProperties;

type Red = 'instagram' | 'maps' | 'whatsapp';
const PASOS: { red: Red; nombre: string; como: string }[] = [
  { red: 'instagram', nombre: 'Instagram', como: 'Editar perfil → Enlaces → pega tu liga' },
  { red: 'maps', nombre: 'Google Maps', como: 'Perfil de tu negocio → Reservas → Agregar liga de citas' },
  { red: 'whatsapp', nombre: 'WhatsApp Business', como: 'Perfil → Sitio web, y en tu mensaje de bienvenida' },
];

function IconoRed({ red }: { red: Red }) {
  if (red === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r="0.6" />
      </svg>
    );
  }
  if (red === 'maps') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 19.5l1.2-3.6A8 8 0 1 1 8.4 18.6z" />
      <path d="M9.2 8.6c.2-.5.6-.6.9-.6h.5l.9 2-.6.8a5.6 5.6 0 0 0 2.4 2.4l.8-.6 2 .9v.5c0 .3-.1.7-.6.9-1 .5-3 .2-4.7-1.5S8.7 9.6 9.2 8.6z" />
    </svg>
  );
}

export function PaginaCitas({ slug, onCerrar }: { slug: string; onCerrar: () => void }) {
  const url = useMemo(() => ligaDeCitas(slug), [slug]);
  const qr = useMemo(() => matrizQr(url), [url]);
  const camino = useMemo(() => caminoQr(qr), [qr]);
  const codigo = useMemo(() => fragmentoBoton(url), [url]);
  const { hecho, copiar } = useCopiar();
  const [saliendo, setSaliendo] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  const qrRef = useRef<SVGSVGElement>(null);
  const seccion = useRef<HTMLElement>(null);

  useEffect(() => { titulo.current?.focus({ preventScroll: true }); seccion.current?.scrollIntoView({ block: 'start', behavior: 'auto' }); }, []);

  const cerrar = useCallback(() => {
    if (saliendo) return;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    setSaliendo(true);
    setTimeout(onCerrar, quieto ? 0 : SALIDA_MS);
  }, [onCerrar, saliendo]);

  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('[data-paywall]')) { e.preventDefault(); cerrar(); } };
    addEventListener('keydown', f, true);
    return () => removeEventListener('keydown', f, true);
  }, [cerrar]);

  const descargar = () => {
    // Los colores salen de los tokens (--qr-tinta / --qr-papel), leídos del propio QR en pantalla.
    const s = qrRef.current ? getComputedStyle(qrRef.current) : null;
    descargarPng(qr, nombreArchivoQr(slug), s?.color || '#062427', s?.backgroundColor || '#ffffff');
  };

  const estado = hecho === 'liga' ? 'Liga copiada' : hecho === 'codigo' ? 'Código copiado' : hecho?.endsWith(':error') ? 'No se pudo copiar. Selecciónalo y cópialo a mano.' : '';

  return (
    <section ref={seccion} className="pagina-citas" aria-labelledby="pagina-citas-titulo" data-fase={saliendo ? 'sale' : 'entra'}>
      <button type="button" className="pagina-citas__atras" onClick={cerrar}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12 H5 M11 5 L4 12 L11 19" /></svg>
        Configuración
      </button>

      {/* 1 · Lo general: la liga */}
      <header className="pagina-citas__liga" style={{ '--i': 0 } as CSSProperties}>
        <h2 id="pagina-citas-titulo" ref={titulo} tabIndex={-1} className="pagina-citas__titulo">
          <TextoArmado texto="Tu página de citas" retraso={0.05} acento={false} />
        </h2>
        <TextoArmado como="p" className="pagina-citas__insight" texto="Tus clientes apartan solos, a cualquier hora." retraso={0.3} acento={false} />
        <a className="pagina-citas__url" href={url} target="_blank" rel="noopener">{conSaltos(ligaVisible(url))}</a>
        <div className="pagina-citas__botones">
          <button type="button" className="boton boton--principal boton--grande" onClick={() => void copiar('liga', url)}>
            {hecho === 'liga' ? 'Copiada' : 'Copiar liga'}
          </button>
          <a className="boton boton--grande" href={url} target="_blank" rel="noopener">
            Ver mi página<span className="visually-hidden"> (se abre en otra pestaña)</span>
          </a>
        </div>
      </header>

      <div className="pagina-citas__cuerpo">
        {/* 2 · QR para el mostrador */}
        <section className="pagina-citas__bloque pagina-citas__bloque--qr" aria-labelledby="pc-qr" style={{ '--i': 1 } as CSSProperties}>
          <h3 id="pc-qr" className="pagina-citas__subtitulo">Tu QR para el mostrador</h3>
          <p className="pagina-citas__insight">Lo escanean y apartan en segundos.</p>
          <svg ref={qrRef} className="pagina-citas__qr" viewBox={`0 0 ${qr.length} ${qr.length}`} role="img" aria-label={`Código QR de ${ligaVisible(url)}`} shapeRendering="crispEdges">
            <path d={camino} fill="currentColor" stroke="none" />
          </svg>
          <button type="button" className="boton boton--grande" onClick={descargar}>Descargar QR</button>
        </section>

        {/* 3 · Botón para tu web */}
        <section className="pagina-citas__bloque" aria-labelledby="pc-web" style={{ '--i': 2 } as CSSProperties}>
          <h3 id="pc-web" className="pagina-citas__subtitulo">Botón para tu web</h3>
          <p className="pagina-citas__insight">Pégalo en tu sitio y tus visitas reservan directo.</p>
          <div className="pagina-citas__vista" aria-label="Así se verá">
            <a href={url} target="_blank" rel="noopener" style={ESTILO_VISTA}>{TEXTO_BOTON}</a>
          </div>
          <pre className="pagina-citas__codigo" tabIndex={0} aria-label="Código del botón"><code>{codigo}</code></pre>
          <button type="button" className="boton boton--grande" onClick={() => void copiar('codigo', codigo)}>
            {hecho === 'codigo' ? 'Copiado' : 'Copiar código'}
          </button>
        </section>
      </div>

      {/* 4 · Lo particular: dónde pegar la liga */}
      <section className="pagina-citas__pasos" aria-labelledby="pc-pasos" style={{ '--i': 3 } as CSSProperties}>
        <h3 id="pc-pasos" className="pagina-citas__subtitulo">Pégala donde ya te buscan</h3>
        <ol className="pagina-citas__lista">
          {PASOS.map((p) => (
            <li key={p.red} className="pagina-citas__paso" data-red={p.red}>
              <span className="pagina-citas__icono"><IconoRed red={p.red} /></span>
              <span className="pagina-citas__paso-texto">
                <strong>{p.nombre}</strong>
                <span>{p.como}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <p className="visually-hidden" role="status" aria-live="polite">{estado}</p>
      {hecho?.endsWith(':error') && <p className="pagina-citas__aviso" role="alert">{estado}</p>}
    </section>
  );
}
