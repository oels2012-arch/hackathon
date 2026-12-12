/** Escenas sencillas de cada sección: reusan cifras que cuentan, columnas, barras, anillos y filas. */
import type { CSSProperties } from 'react';
import { motion } from 'motion/react';
import type { Vocabulario } from '@deskathon/shared';
import { dinero, mayuscula, numero, palabras } from '../palabras';
import { Estrella } from '../graficas/Estrella';
import { APARECE, CRECE_X, DUR, FILA, PASO, REMATE, TIEMPO, TRAZO, entra } from './coreografia';
import {
  diaLargo, ejemplo, horaTexto, usar, vocabularioEjemplo,
  type DatosCancelaciones, type DatosFicha, type DatosHorarios, type DatosLista, type DatosNuevos, type DatosOcupacion, type DatosPerdidos, type DatosRanking, type DatosResumen, type DatosSiguiente, type DatosVentasFoco,
} from './datos';
import { Contador, Escena, IconoTrazo, Renglon, TRAZOS, colorPersona, useVocabulario } from './piezas';
import { Anillo, BarrasVivas, ColumnasVivas, Filas } from './vivas';
import { TextoArmado } from './textoArmado';

const voc = (v?: Vocabulario) => palabras(v ?? vocabularioEjemplo());
const primer = (s: string) => s.split(' ')[0] ?? s;

/* ── Hoy · Resumen ───────────────────────────────────────── */
const dResumen = (x: unknown) => usar<DatosResumen>(x, ['citas', 'vendido'], ejemplo.resumen);
export const SENALAR_RESUMEN = 'escena-resumen-citas';
export function fraseResumen(x?: unknown): string {
  const d = dResumen(x);
  return `Hoy tienes ${numero(d.citas)} citas. Llevas ${dinero(d.vendido, d.moneda)}.`;
}
export function EscenaResumen({ datos }: { datos?: unknown }) {
  const d = dResumen(datos);
  return (
    <Escena id="hoy.resumen" tono="hoy" clase="resumen" frase={fraseResumen(d)}>
      <div className="protagonista" id={SENALAR_RESUMEN}>
        <motion.span className="protagonista__estrella" variants={REMATE} custom={TIEMPO.grafico} aria-hidden="true"><Estrella /></motion.span>
        <Contador valor={d.citas} formato={numero} clase="protagonista__cifra" />
        <TextoArmado className="protagonista__pie" texto="citas hoy" retraso={TIEMPO.grafico + 0.3} />
      </div>
      <dl className="dupla">
        <motion.div variants={APARECE} custom={TIEMPO.remate}>
          <TextoArmado como="dt" texto="Vendido" retraso={TIEMPO.remate} />
          <dd><Contador valor={d.vendido} retraso={TIEMPO.remate} formato={(n) => dinero(Math.round(n), d.moneda)} paso={100} /></dd>
        </motion.div>
        <motion.div variants={APARECE} custom={TIEMPO.remate + 0.12}>
          <TextoArmado como="dt" texto="Por atender" retraso={TIEMPO.remate + 0.12} />
          <dd><Contador valor={d.porAtender} retraso={TIEMPO.remate + 0.12} formato={numero} /></dd>
        </motion.div>
      </dl>
    </Escena>
  );
}

/* ── Hoy · Siguiente ─────────────────────────────────────── */
const dSiguiente = (x: unknown) => usar<DatosSiguiente>(x, ['cliente', 'ini'], ejemplo.siguiente);
export const SENALAR_SIGUIENTE = 'escena-siguiente-cita';
export function fraseSiguiente(x?: unknown): string {
  const d = dSiguiente(x);
  return `Sigue ${primer(d.cliente)} a las ${horaTexto(d.ini)}, con ${d.persona}.`;
}
export function EscenaSiguiente({ datos }: { datos?: unknown }) {
  const d = dSiguiente(datos);
  const k = Math.min(1, d.faltan / 60);
  return (
    <Escena id="hoy.siguiente" tono="hoy" clase="siguiente" frase={fraseSiguiente(d)}>
      <div className="siguiente" id={SENALAR_SIGUIENTE}>
        <span className="siguiente__reloj">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="52" className="anillo__pista" />
            <motion.circle cx="60" cy="60" r="52" className="anillo__lleno" transform="rotate(-90 60 60)" variants={{ ...TRAZO, visible: { pathLength: Math.max(0.02, k), opacity: 1, transition: entra(TIEMPO.grafico, DUR.lenta * 1.5) } }} />
          </svg>
          <span className="siguiente__faltan">
            <Contador valor={d.faltan} formato={(n) => `${Math.round(n)}`} clase="siguiente__min" />
            <span>min</span>
          </span>
        </span>
        <TextoArmado como="p" className="siguiente__nombre" texto={d.cliente} retraso={TIEMPO.grafico + 0.25} />
        <TextoArmado como="p" className="siguiente__detalle" texto={`${d.servicio} · ${horaTexto(d.ini)} · ${d.persona}`} retraso={TIEMPO.grafico + 0.4} acento={false} />
      </div>
    </Escena>
  );
}

/* ── Citas · Cancelaciones (T-045: ícono que se dibuja, una cifra y tres nombres) ── */
const dCancel = (x: unknown) => usar<DatosCancelaciones>(x, ['total', 'filas'], ejemplo.cancelaciones);
export const SENALAR_CANCEL = 'escena-cancelaciones-aviso';
export function fraseCancel(x?: unknown): string {
  const d = dCancel(x);
  if (!d.total) return 'Nadie canceló esta semana.';
  return `Esta semana se cayeron ${numero(d.total)} citas: ${dinero(d.perdido, d.moneda)}.`;
}
export function EscenaCancelaciones({ datos }: { datos?: unknown }) {
  const d = dCancel(datos);
  return (
    <Escena id="citas.cancelaciones" tono="alerta" clase="listado" frase={fraseCancel(d)}>
      <div className="cifra-icono">
        <IconoTrazo trazos={[...TRAZOS.cancelado]} clase="cifra-icono__icono" />
        <span className="cifra-icono__dato">
          <Contador valor={d.total} retraso={TIEMPO.grafico + 0.2} formato={numero} clase="cifra-icono__cifra" />
          <TextoArmado className="cifra-icono__pie" texto={d.total === 1 ? 'cita se cayó' : 'citas se cayeron'} retraso={TIEMPO.grafico + 0.4} acento={false} />
        </span>
      </div>
      <ol className="renglones">
        {d.filas.slice(0, 3).map((f, i) => <Renglon key={`${f.titulo}-${i}`} i={i} titulo={f.titulo} detalle={`${f.extra ? `${f.extra} · ` : ''}${f.detalle}`} />)}
      </ol>
      {d.propuesta && (
        <TextoArmado como="p" className="sugerencia" id={SENALAR_CANCEL} texto={`Se liberó un lugar a las ${d.propuesta.libre} · ¿Actualizo la lista de espera?`} retraso={TIEMPO.remate + 0.4} />
      )}
    </Escena>
  );
}

/* ── Citas · Lista de espera (T-045: reloj de arena que se dibuja, la cifra y los primeros tres) ── */
const dEspera = (x: unknown) => usar<DatosLista>(x, ['total', 'filas'], ejemplo.espera);
export const SENALAR_ESPERA = 'escena-espera-primera';
export function fraseEspera(x?: unknown, v?: Vocabulario): string {
  const d = dEspera(x);
  if (!d.total) return 'Nadie espera lugar ahorita.';
  return `${numero(d.total)} ${voc(v).clientes} esperan lugar; ${primer(d.filas[0]?.titulo ?? '')} va primero.`;
}
export function EscenaEspera({ datos }: { datos?: unknown }) {
  const d = dEspera(datos);
  const v = useVocabulario();
  return (
    <Escena id="citas.espera" tono="espera" clase="listado" frase={fraseEspera(d, v)}>
      <div className="cifra-icono">
        <IconoTrazo trazos={[...TRAZOS.espera]} clase="cifra-icono__icono" />
        <span className="cifra-icono__dato">
          <Contador valor={d.total} retraso={TIEMPO.grafico + 0.2} formato={numero} clase="cifra-icono__cifra" />
          <TextoArmado className="cifra-icono__pie" texto="esperan lugar" retraso={TIEMPO.grafico + 0.4} acento={false} />
        </span>
      </div>
      <ol className="renglones">
        {d.filas.slice(0, 3).map((f, i) => (
          <Renglon key={`${f.titulo}-${i}`} i={i} titulo={f.titulo} detalle={`${f.detalle}${f.extra ? ` · ${f.extra}` : ''}`} destacado={i === 0} id={i === 0 ? SENALAR_ESPERA : undefined} />
        ))}
      </ol>
    </Escena>
  );
}

/* ── Clientes · Todos ────────────────────────────────────── */
const dClientes = (x: unknown) => usar<DatosLista>(x, ['total', 'filas'], ejemplo.clientes);
export const SENALAR_CLIENTES = 'escena-clientes-total';
export function fraseClientes(x?: unknown, v?: Vocabulario): string {
  const d = dClientes(x);
  return `Tienes ${numero(d.total)} ${voc(v).clientes}. Estos vinieron hace poco.`;
}
export function EscenaClientes({ datos }: { datos?: unknown }) {
  const d = dClientes(datos);
  const v = useVocabulario();
  return (
    <Escena id="clientes.todos" tono="clientes" clase="listado" frase={fraseClientes(d, v)}>
      <div className="listado">
        <p className="listado__cifra" id={SENALAR_CLIENTES}><Contador valor={d.total} formato={numero} /></p>
        <Filas filas={d.filas} />
      </div>
    </Escena>
  );
}

/* ── Clientes · Nuevos ───────────────────────────────────── */
const dNuevos = (x: unknown) => usar<DatosNuevos>(x, ['total', 'nombres'], ejemplo.nuevos);
export const SENALAR_NUEVOS = 'escena-nuevos-cifra';
export function fraseNuevos(x?: unknown, v?: Vocabulario): string {
  const d = dNuevos(x);
  if (!d.total) return `Esta semana no llegaron ${voc(v).clientes} por primera vez.`;
  return `Esta semana llegaron ${numero(d.total)} ${voc(v).clientes} por primera vez.`;
}
export function EscenaNuevos({ datos }: { datos?: unknown }) {
  const d = dNuevos(datos);
  const v = useVocabulario();
  return (
    <Escena id="clientes.nuevos" tono="clientes" clase="nuevos" frase={fraseNuevos(d, v)}>
      <div className="protagonista" id={SENALAR_NUEVOS}>
        <motion.span className="protagonista__estrella" variants={REMATE} custom={TIEMPO.grafico} aria-hidden="true"><Estrella /></motion.span>
        <Contador valor={d.total} formato={(n) => `+${Math.round(n)}`} clase="protagonista__cifra" />
      </div>
      <ul className="nombres">
        {d.nombres.map((n, i) => (
          <motion.li key={n} variants={FILA} custom={i + 6}>{n}</motion.li>
        ))}
      </ul>
    </Escena>
  );
}

/* ── Clientes · Frecuentes ───────────────────────────────── */
const dFrecuentes = (x: unknown) => usar<DatosRanking>(x, ['puntos'], ejemplo.frecuentes);
export const SENALAR_FRECUENTES = 'escena-frecuentes-primero';
export function fraseFrecuentes(x?: unknown, v?: Vocabulario): string {
  const d = dFrecuentes(x);
  if ((d as Partial<DatosPerdidos>).perdidos) {
    const n = (d as DatosPerdidos).total;
    if (!n) return `Todos tus ${voc(v).clientes} han vuelto este mes.`;
    return `${numero(n)} ${n === 1 ? voc(v).cliente : voc(v).clientes} llevan más de un mes sin venir.`;
  }
  const p = d.puntos[0];
  if (!p) return 'Aún no hay visitas.';
  return `${primer(p.etiqueta)} es tu ${voc(v).cliente} más fiel: ${numero(p.valor)} visitas.`;
}
export function EscenaFrecuentes({ datos }: { datos?: unknown }) {
  const d = dFrecuentes(datos);
  const v = useVocabulario();
  return (
    <Escena id="clientes.frecuentes" tono="clientes" clase="ranking" frase={fraseFrecuentes(d, v)}>
      <BarrasVivas puntos={d.puntos} unidad="numero" moneda={d.moneda} idMax={SENALAR_FRECUENTES} />
    </Escena>
  );
}

/* ── Clientes · Ficha ────────────────────────────────────── */
const dFicha = (x: unknown) => usar<DatosFicha>(x, ['nombre', 'visitas'], ejemplo.ficha);
export const SENALAR_FICHA = 'escena-ficha-nombre';
export function fraseFicha(x?: unknown): string {
  const d = dFicha(x);
  return d.cadaCuanto ? `${primer(d.nombre)} viene cada ${d.cadaCuanto} días.` : `${primer(d.nombre)} vino ${numero(d.visitas)} veces.`;
}
export function EscenaFicha({ datos }: { datos?: unknown }) {
  const d = dFicha(datos);
  return (
    <Escena id="clientes.ficha" tono="clientes" clase="ficha" frase={fraseFicha(d)}>
      <div className="ficha">
        <TextoArmado como="p" className="ficha__nombre" id={SENALAR_FICHA} texto={d.nombre} retraso={TIEMPO.grafico} />
        <dl className="ficha__cifras">
          {[
            { t: 'Visitas', v: d.visitas, f: numero },
            { t: 'Ha dejado', v: d.gastado, f: (n: number) => dinero(Math.round(n), d.moneda) },
            { t: 'Cada', v: d.cadaCuanto, f: (n: number) => `${Math.round(n)} días` },
          ].map((c, i) => (
            <motion.div key={c.t} variants={APARECE} custom={TIEMPO.grafico + 0.3 + i * 0.12}>
              <TextoArmado como="dt" texto={c.t} retraso={TIEMPO.grafico + 0.3 + i * 0.12} />
              <dd><Contador valor={c.v} retraso={TIEMPO.grafico + 0.3 + i * 0.12} formato={c.f} /></dd>
            </motion.div>
          ))}
        </dl>
        <TextoArmado como="p" className="ficha__ultimo" texto={`Última vez: ${d.ultimo}`} retraso={TIEMPO.remate} acento={false} />
        {d.nota && <TextoArmado como="p" className="ficha__nota" texto={`“${d.nota}”`} retraso={TIEMPO.remate + 0.2} acento={false} />}
      </div>
    </Escena>
  );
}

/* ── Ventas · por día, por persona, por servicio ─────────── */
const dVentasDia = (x: unknown) => usar<DatosRanking>(x, ['puntos'], ejemplo.ventasDia);
export const SENALAR_VENTAS_DIA = 'escena-ventas-dia-max';
export function fraseVentasDia(x?: unknown): string {
  const d = dVentasDia(x);
  const f = focoDe(x);
  if (f) {
    const p = d.puntos[f.foco];
    if (!p || !p.valor) return `${mayuscula(f.dicho)} no hubo ventas.`;
    return `${mayuscula(f.dicho)} vendiste ${dinero(p.valor, d.moneda)}.`;
  }
  const max = [...d.puntos].sort((a, b) => b.valor - a.valor)[0];
  if (!max || !max.valor) return 'Aún no hay ventas esta semana.';
  return `El ${diaLargo(max.etiqueta)} es tu día más fuerte: ${dinero(max.valor, d.moneda)}.`;
}
/** Si la escena viene con un día en foco ("ayer"). */
function focoDe(x: unknown): { foco: number; dicho: string } | null {
  const f = x as Partial<DatosVentasFoco> | undefined;
  return f && typeof f.foco === 'number' && typeof f.dicho === 'string' ? { foco: f.foco, dicho: f.dicho } : null;
}
export function EscenaVentasDia({ datos }: { datos?: unknown }) {
  const d = dVentasDia(datos);
  const f = focoDe(datos);
  return (
    <Escena id="ventas.dia" tono="ventas" clase="columnas" frase={fraseVentasDia(datos)}>
      <ColumnasVivas puntos={d.puntos} unidad={d.unidad} moneda={d.moneda} idMax={SENALAR_VENTAS_DIA} foco={f?.foco} />
    </Escena>
  );
}

const dVentasPersona = (x: unknown) => usar<DatosRanking>(x, ['puntos'], ejemplo.ventasPersona);
export const SENALAR_VENTAS_PERSONA = 'escena-ventas-persona-max';
export function fraseVentasPersona(x?: unknown): string {
  const d = dVentasPersona(x);
  const p = d.puntos[0];
  if (!p || !p.valor) return 'Aún no hay ventas este mes.';
  return `${p.etiqueta} va arriba: ${dinero(p.valor, d.moneda)} este mes.`;
}
export function EscenaVentasPersona({ datos }: { datos?: unknown }) {
  const d = dVentasPersona(datos);
  return (
    <Escena id="ventas.persona" tono="ventas" clase="ranking" frase={fraseVentasPersona(d)}>
      <BarrasVivas puntos={d.puntos} unidad={d.unidad} moneda={d.moneda} idMax={SENALAR_VENTAS_PERSONA} />
    </Escena>
  );
}

const dVentasServicio = (x: unknown) => usar<DatosRanking>(x, ['puntos'], ejemplo.ventasServicio);
export const SENALAR_VENTAS_SERVICIO = 'escena-ventas-servicio-max';
export function fraseVentasServicio(x?: unknown, v?: Vocabulario): string {
  const d = dVentasServicio(x);
  const p = d.puntos[0];
  if (!p || !p.valor) return 'Aún no hay ventas este mes.';
  return `${mayuscula(p.etiqueta)} es el ${voc(v).servicio} que más deja.`;
}
export function EscenaVentasServicio({ datos }: { datos?: unknown }) {
  const d = dVentasServicio(datos);
  const v = useVocabulario();
  return (
    <Escena id="ventas.servicio" tono="ventas" clase="ranking" frase={fraseVentasServicio(d, v)}>
      <BarrasVivas puntos={d.puntos} unidad={d.unidad} moneda={d.moneda} idMax={SENALAR_VENTAS_SERVICIO} />
    </Escena>
  );
}

/* ── Equipo · Ocupación y horarios ───────────────────────── */
const dOcupacion = (x: unknown) => usar<DatosOcupacion>(x, ['personas'], ejemplo.ocupacion);
export const SENALAR_OCUPACION = 'escena-ocupacion-max';
export function fraseOcupacion(x?: unknown): string {
  const d = dOcupacion(x);
  const top = [...d.personas].sort((a, b) => b.pct - a.pct)[0];
  if (!top) return 'Aún no hay equipo.';
  return `${top.nombre} tiene la agenda más llena: ${top.pct}%.`;
}
export function EscenaOcupacion({ datos }: { datos?: unknown }) {
  const d = dOcupacion(datos);
  const max = Math.max(...d.personas.map((p) => p.pct));
  let marcado = false;
  return (
    <Escena id="equipo.ocupacion" tono="equipo" clase="anillos" frase={fraseOcupacion(d)}>
      <ol className="anillos">
        {d.personas.map((p, i) => {
          const top = !marcado && p.pct === max;
          if (top) marcado = true;
          return <Anillo key={p.nombre} pct={p.pct} nombre={p.nombre} color={p.color} retraso={TIEMPO.grafico + i * PASO.dia} top={top} id={top ? SENALAR_OCUPACION : undefined} />;
        })}
      </ol>
    </Escena>
  );
}

const dHorarios = (x: unknown) => usar<DatosHorarios>(x, ['personas', 'abre'], ejemplo.horarios);
export const SENALAR_HORARIOS = 'escena-horarios-primero';
export function fraseHorarios(x?: unknown): string {
  const d = dHorarios(x);
  const pronto = [...d.personas].sort((a, b) => a.entra - b.entra)[0];
  const tarde = [...d.personas].sort((a, b) => b.sale - a.sale)[0];
  if (!pronto || !tarde) return 'Aún no hay horarios.';
  return `${pronto.nombre} abre a las ${horaTexto(pronto.entra)}; ${tarde.nombre} cierra a las ${horaTexto(tarde.sale)}.`;
}
export function EscenaHorarios({ datos }: { datos?: unknown }) {
  const d = dHorarios(datos);
  const rango = d.cierra - d.abre;
  const horas: number[] = [];
  for (let h = d.abre; h <= d.cierra; h += 120) horas.push(h);
  return (
    <Escena id="equipo.horarios" tono="equipo" clase="horarios" frase={fraseHorarios(d)}>
      <div className="horarios">
        <ol className="horarios__eje" aria-hidden="true">
          {horas.map((h) => (
            <motion.li key={h} style={{ left: `${((h - d.abre) / rango) * 100}%` }} variants={APARECE} custom={TIEMPO.grafico}>{(Math.floor(h / 60) % 12) || 12}</motion.li>
          ))}
        </ol>
        <ol className="horarios__filas">
          {d.personas.map((p, i) => {
            const t = TIEMPO.grafico + 0.2 + i * PASO.dia;
            return (
              <li key={p.nombre} className="horarios__fila" style={colorPersona(p.color)} id={i === 0 ? SENALAR_HORARIOS : undefined}>
                <TextoArmado className="horarios__nombre" texto={p.nombre} retraso={t} />
                <span className="horarios__pista">
                  <motion.span
                    className="horarios__franja"
                    style={{ left: `${((p.entra - d.abre) / rango) * 100}%`, width: `${((p.sale - p.entra) / rango) * 100}%` } as CSSProperties}
                    variants={CRECE_X}
                    custom={t + 0.1}
                  />
                </span>
                <TextoArmado className="horarios__horas" texto={`${horaTexto(p.entra)} – ${horaTexto(p.sale)}`} retraso={t + 0.4} acento={false} />
              </li>
            );
          })}
        </ol>
      </div>
    </Escena>
  );
}
