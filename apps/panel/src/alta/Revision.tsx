/**
 * Revisión antes de publicar (R16): cifras grandes que cuentan + nombres en cascada. Publicar solo con el botón
 * "Sí, publicar" (sí explícito). Nada de párrafos.
 */
import type { FormaCobro, GuionAlta, RevisionAlta } from '@deskathon/shared';
import { useConteo } from '../graficas/movimiento';
import { dinero, mayuscula } from '../palabras';

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

/** [1,2,3,4,5,6] → "Lun a Sáb"; [1,3,5] → "Lun Mié Vie". */
export function diasCortos(d: number[]): string {
  const s = [...d].sort((a, b) => a - b);
  const seguidos = s.length > 2 && s.every((x, i) => i === 0 || x === s[i - 1]! + 1);
  return seguidos ? `${DIAS[s[0]!]} a ${DIAS[s.at(-1)!]}` : s.map((x) => DIAS[x]).join(' ');
}

function Cifra({ n, texto, tono }: { n: number; texto: string; tono: string }) {
  const x = useConteo(n, 800);
  return (
    <li className="revision__cifra" data-tono={tono}>
      <span className="revision__numero" aria-hidden="true">{Math.round(x)}</span>
      <span className="revision__etiqueta">{texto}</span>
      <span className="visually-hidden">{n} {texto}</span>
    </li>
  );
}

const COBRO: Record<FormaCobro, string> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia', en_linea: 'En línea' };

interface Props { revision: RevisionAlta; guion?: GuionAlta | null; ocupado: boolean; onPublicar: () => void }

export function Revision({ revision: r, guion, ocupado, onPublicar }: Props) {
  const perfil = guion?.perfil;
  const pro = guion?.destacar ?? [];
  const v = r.vocabulario;
  const horarios = r.horarios.slice(0, 4);
  return (
    <section className="revision" aria-labelledby="revision-titulo">
      <h1 id="revision-titulo" className="revision__titulo" tabIndex={-1} data-enfocar>{r.negocio.nombre}, listo para abrir</h1>
      <ul className="revision__cifras">
        <Cifra n={r.servicios.length} texto={r.servicios.length === 1 ? v.servicio : v.servicios} tono="ventas" />
        <Cifra n={r.equipo.length} texto={r.equipo.length === 1 ? v.persona : v.personas} tono="agenda" />
        {r.clientes > 0 && <Cifra n={r.clientes} texto={v.clientes} tono="clientes" />}
        {perfil?.sucursales && perfil.sucursales > 1 ? <Cifra n={perfil.sucursales} texto="sucursales" tono="espera" /> : null}
      </ul>
      {perfil && perfil.cobro.length > 0 && (
        <p className="revision__cobro">Cobras: <strong>{perfil.cobro.map((c) => COBRO[c]).join(' · ')}</strong></p>
      )}
      <ol className="revision__lista" aria-label={mayuscula(v.servicios)}>
        {r.servicios.map((s, i) => (
          <li key={s.nombre} className="revision__fila" style={{ ['--i' as string]: i }}>
            <span className="revision__nombre">{s.nombre}</span>
            <span className="revision__dato">{s.precio_centavos !== null ? dinero(s.precio_centavos) : '—'}</span>
            <span className="revision__dato revision__dato--suave">{s.duracion_min !== null ? `${s.duracion_min} min` : '—'}</span>
          </li>
        ))}
      </ol>
      <ul className="revision__horarios" aria-label="Horarios">
        {horarios.map((h, i) => (
          <li key={i} style={{ ['--i' as string]: i + r.servicios.length }}>
            <strong>{h.persona ?? 'Todos'}</strong> {diasCortos(h.dias)} · {h.abre}–{h.cierra}
          </li>
        ))}
        {r.horarios.length > horarios.length && <li>+{r.horarios.length - horarios.length} más</li>}
      </ul>
      {pro.length > 0 && (
        <section className="revision__pro" aria-labelledby="revision-pro">
          <h2 id="revision-pro" className="revision__pro-titulo">Para ti, en Pro</h2>
          <ol className="revision__pro-lista">
            {pro.map((x, i) => (
              <li key={x.funcion} className="revision__pro-fila" style={{ ['--i' as string]: i + 4 }}>
                <span className="revision__pro-nombre">{x.titulo}</span>
                <span className="revision__pro-insight">{x.insight}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="revision__botones">
        <button type="button" className="boton boton--principal boton--grande boton--publicar" disabled={ocupado} onClick={onPublicar}>
          {ocupado ? 'Publicando…' : 'Sí, publicar'}
        </button>
      </div>
    </section>
  );
}
