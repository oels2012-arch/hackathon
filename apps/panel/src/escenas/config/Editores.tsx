/**
 * T-054 · Los tres editores de Configuración: Servicios y precios, Mi negocio (datos + horario por día) y Equipo.
 * Leen el negocio de ejemplo (base()) y cada cambio se PROPONE; la barra Confirmar lo guarda con el sí.
 */
import { useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { dinero } from '../../palabras';
import { base } from '../datos';
import { horarioDelDia } from '../../datos/consultas';
import { DIAS_SEMANA, horaTexto, nuevoId, proponer, useAlmacen, type CambioConfig, type Propuesta } from '../../datos/almacen';
import { aCampoHora, Campo, deCampoDinero, deCampoHora, Fila, useRecien } from './piezasConfig';

const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function pedir(c: CambioConfig) { const { d, ahora } = base(); proponer(d, c, ahora); }

/** Lo propuesto para esta marca (para enseñar "antes → después" en su fila). */
function propuestoPara(p: Propuesta | null, marca: string): string | undefined {
  return p && p.marca === marca ? p.despues : undefined;
}

// ── Servicios y precios ────────────────────────────────────────────────────────────────────────────────────
export function EditorServicios() {
  const { propuesta } = useAlmacen();
  const { d } = base();
  const moneda = d.negocio.moneda;
  const v = d.negocio.vocabulario;
  return (
    <ul className="editor" aria-label={`${mayus(v.servicios ?? 'servicios')} y precios`}>
      <li className="editor__encabezado" aria-hidden="true"><span /><span>Dura</span><span>Precio</span><span /></li>
      <AnimatePresence initial={false}>
        {d.servicios.map((s) => <FilaServicio key={s.id} id={s.id} nombre={s.nombre} min={s.duracion_min} precio={s.precio_centavos} moneda={moneda} propuesta={propuesta} unico={d.servicios.length <= 1} />)}
      </AnimatePresence>
      <NuevoServicio />
    </ul>
  );
}

function FilaServicio({ id, nombre, min, precio, moneda, propuesta, unico }: { id: string; nombre: string; min: number; precio: number; moneda: string; propuesta: Propuesta | null; unico: boolean }) {
  const recienPrecio = useRecien(`precio:${id}`);
  const recienMin = useRecien(`duracion:${id}`);
  return (
    <Fila recien={recienPrecio || recienMin}>
      <span className="editor__nombre">{nombre}</span>
      <Campo texto={`${min} min`} inicial={String(min)} etiqueta={`Duración de ${nombre} en minutos`} tipo="numero" recien={recienMin}
        propuesto={propuestoPara(propuesta, `duracion:${id}`)}
        alCambiar={(x) => { const n = Math.round(Number(x)); if (!(n >= 5 && n <= 480)) return false; pedir({ tipo: 'duracion', servicio_id: id, min: n }); }} />
      <Campo texto={dinero(precio, moneda)} inicial={String(precio / 100)} etiqueta={`Precio de ${nombre}`} tipo="numero" recien={recienPrecio}
        propuesto={propuestoPara(propuesta, `precio:${id}`)}
        alCambiar={(x) => { const c = deCampoDinero(x); if (!c) return false; pedir({ tipo: 'precio', servicio_id: id, centavos: c }); }} />
      {!unico && <button type="button" className="editor__quitar" aria-label={`Quitar ${nombre}`} onClick={() => pedir({ tipo: 'servicio_baja', servicio_id: id })}>Quitar</button>}
    </Fila>
  );
}

function NuevoServicio() {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [min, setMin] = useState('30');
  const listo = () => {
    const c = deCampoDinero(precio);
    const n = Math.round(Number(min));
    if (!nombre.trim() || !c || !(n >= 5)) return;
    pedir({ tipo: 'servicio_nuevo', id: nuevoId('serv'), nombre: mayus(nombre.trim()), centavos: c, duracion_min: n });
    setAbierto(false); setNombre(''); setPrecio(''); setMin('30');
  };
  if (!abierto) {
    return <li className="editor__agregar"><button type="button" className="editor__mas" onClick={() => setAbierto(true)}>+ Agregar</button></li>;
  }
  return (
    <Fila clase="editor__fila--nueva">
      <input className="campo__entrada campo__entrada--largo" aria-label="Nombre del nuevo" placeholder="Nombre" value={nombre} autoFocus onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && listo()} />
      <input className="campo__entrada" aria-label="Minutos" inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && listo()} />
      <input className="campo__entrada" aria-label="Precio" inputMode="decimal" placeholder="$" value={precio} onChange={(e) => setPrecio(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && listo()} />
      <button type="button" className="boton boton--principal" onClick={listo}>Agregar</button>
    </Fila>
  );
}

// ── Mi negocio: nombre, dirección, teléfono y horario por día ──────────────────────────────────────────────
const ORDEN_DIAS = [1, 2, 3, 4, 5, 6, 0];

export function EditorNegocio() {
  const { propuesta } = useAlmacen();
  const { d } = base();
  const campos = [
    { campo: 'nombre' as const, texto: 'Nombre', valor: d.negocio.nombre },
    { campo: 'direccion' as const, texto: 'Dirección', valor: d.local?.direccion ?? '' },
    { campo: 'telefono' as const, texto: 'Teléfono', valor: d.local?.telefono ?? '' },
  ];
  return (
    <div className="editor-doble">
      <ul className="editor" aria-label="Mi negocio">
        {campos.map((c) => <FilaNegocio key={c.campo} {...c} propuesta={propuesta} />)}
      </ul>
      <ul className="editor editor--horario" aria-label="Horario del negocio">
        {ORDEN_DIAS.map((dia) => <FilaDia key={dia} dia={dia} propuesta={propuesta} />)}
      </ul>
    </div>
  );
}

function FilaNegocio({ campo, texto, valor, propuesta }: { campo: 'nombre' | 'direccion' | 'telefono'; texto: string; valor: string; propuesta: Propuesta | null }) {
  const recien = useRecien(`negocio:${campo}`);
  return (
    <Fila recien={recien}>
      <span className="editor__nombre">{texto}</span>
      <Campo texto={valor || 'Sin dato'} inicial={valor} etiqueta={texto} ancho="largo" recien={recien} propuesto={propuestoPara(propuesta, `negocio:${campo}`)}
        alCambiar={(x) => { pedir({ tipo: 'negocio', campo, valor: x }); }} />
    </Fila>
  );
}

function FilaDia({ dia, propuesta }: { dia: number; propuesta: Propuesta | null }) {
  const { d } = base();
  const recien = useRecien(`horario:${dia}`);
  const horas = horarioDelDia(d, dia);
  const nombre = mayus(DIAS_SEMANA[dia]!);
  const prop = propuestoPara(propuesta, `horario:${dia}`);
  // Solo la hora que cambia lleva su "→ nueva" (la frase completa ya está en la barra de confirmar).
  const pc = propuesta?.cambio.tipo === 'horario' && propuesta.cambio.dia === dia ? propuesta.cambio : null;
  const nuevaAbre = pc && horas && pc.abre !== null && pc.abre !== horas[0] ? horaTexto(pc.abre) : undefined;
  const nuevaCierra = pc && horas && pc.cierra !== null && pc.cierra !== horas[1] ? horaTexto(pc.cierra) : undefined;
  const cambiar = (abre: number | null, cierra: number | null) => pedir({ tipo: 'horario', dia, abre, cierra });
  return (
    <Fila recien={recien} clase={horas ? '' : 'editor__fila--cerrado'}>
      <span className="editor__nombre">{nombre}</span>
      {horas ? (
        <>
          <Campo texto={horaTexto(horas[0])} inicial={aCampoHora(horas[0])} etiqueta={`${nombre}: abre`} tipo="hora" recien={recien} propuesto={nuevaAbre}
            alCambiar={(x) => { const h = deCampoHora(x); if (h === null || h >= horas[1]) return false; cambiar(h, horas[1]); }} />
          <Campo texto={horaTexto(horas[1])} inicial={aCampoHora(horas[1])} etiqueta={`${nombre}: cierra`} tipo="hora" recien={recien} propuesto={nuevaCierra ?? (pc && pc.abre === null ? 'Cerrado' : undefined)}
            alCambiar={(x) => { const h = deCampoHora(x); if (h === null || h <= horas[0]) return false; cambiar(horas[0], h); }} />
          <button type="button" className="editor__quitar" aria-label={`Cerrar el ${DIAS_SEMANA[dia]}`} onClick={() => cambiar(null, null)}>Cerrar</button>
        </>
      ) : (
        <>
          <span className="editor__cerrado">{prop ? `→ ${prop}` : 'Cerrado'}</span>
          <span />
          <button type="button" className="editor__quitar editor__quitar--abrir" aria-label={`Abrir el ${DIAS_SEMANA[dia]}`} onClick={() => cambiar(d.abre, d.cierra)}>Abrir</button>
        </>
      )}
    </Fila>
  );
}

// ── Equipo ───────────────────────────────────────────────────────────────────────────────────────────────
export function EditorEquipo() {
  const { propuesta } = useAlmacen();
  const { d } = base();
  const v = d.negocio.vocabulario;
  return (
    <ul className="editor" aria-label={mayus(v.personas ?? 'equipo')}>
      <li className="editor__encabezado" aria-hidden="true"><span /><span>Entra</span><span>Sale</span><span /></li>
      <AnimatePresence initial={false}>
        {d.personas.map((p) => {
          const [entra, sale] = d.turnos?.[p.nombre] ?? [d.abre, d.cierra];
          const descansa = (d.descansos?.[p.nombre] ?? []).map((k) => DIAS_SEMANA[k]!.slice(0, 3)).join(', ');
          return <FilaPersona key={p.id} id={p.id} nombre={p.nombre} descansa={descansa} entra={entra} sale={sale} propuesta={propuesta} unica={d.personas.length <= 1} />;
        })}
      </AnimatePresence>
      <NuevaPersona abre={d.abre} cierra={d.cierra} />
    </ul>
  );
}

function FilaPersona({ id, nombre, descansa, entra, sale, propuesta, unica }: { id: string; nombre: string; descansa?: string; entra: number; sale: number; propuesta: Propuesta | null; unica: boolean }) {
  const recien = useRecien(`turno:${id}`);
  const cambiar = (e: number, s: number) => pedir({ tipo: 'turno', persona_id: id, entra: e, sale: s });
  return (
    <Fila recien={recien}>
      {/* Voz que actúa · Su día de descanso (se pide hablando: "Beto no trabaja el lunes"). */}
      <span className="editor__nombre">{nombre}{descansa ? ` · descansa ${descansa}` : ''}</span>
      <Campo texto={horaTexto(entra)} inicial={aCampoHora(entra)} etiqueta={`${nombre}: entra`} tipo="hora" recien={recien}
        alCambiar={(x) => { const h = deCampoHora(x); if (h === null || h >= sale) return false; cambiar(h, sale); }} />
      <Campo texto={horaTexto(sale)} inicial={aCampoHora(sale)} etiqueta={`${nombre}: sale`} tipo="hora" recien={recien} propuesto={propuestoPara(propuesta, `turno:${id}`)}
        alCambiar={(x) => { const h = deCampoHora(x); if (h === null || h <= entra) return false; cambiar(entra, h); }} />
      {!unica && <button type="button" className="editor__quitar" aria-label={`Quitar a ${nombre} del equipo`} onClick={() => pedir({ tipo: 'persona_baja', persona_id: id })}>Quitar</button>}
    </Fila>
  );
}

function NuevaPersona({ abre, cierra }: { abre: number; cierra: number }) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState('');
  const [entra, setEntra] = useState(aCampoHora(abre));
  const [sale, setSale] = useState(aCampoHora(cierra));
  const listo = () => {
    const e = deCampoHora(entra);
    const s = deCampoHora(sale);
    if (!nombre.trim() || e === null || s === null || s <= e) return;
    pedir({ tipo: 'persona_nueva', id: nuevoId('pers'), nombre: mayus(nombre.trim()), entra: e, sale: s });
    setAbierto(false); setNombre('');
  };
  if (!abierto) {
    return <li className="editor__agregar"><button type="button" className="editor__mas" onClick={() => setAbierto(true)}>+ Agregar</button></li>;
  }
  return (
    <Fila clase="editor__fila--nueva">
      <input className="campo__entrada campo__entrada--largo" aria-label="Nombre" placeholder="Nombre" value={nombre} autoFocus onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && listo()} />
      <input className="campo__entrada" aria-label="Entra" type="time" step={900} value={entra} onChange={(e) => setEntra(e.target.value)} />
      <input className="campo__entrada" aria-label="Sale" type="time" step={900} value={sale} onChange={(e) => setSale(e.target.value)} />
      <button type="button" className="boton boton--principal" onClick={listo}>Agregar</button>
    </Fila>
  );
}
