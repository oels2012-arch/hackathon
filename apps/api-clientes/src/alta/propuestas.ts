// Convierte lo que extrajo la IA (de un archivo o de una respuesta libre) en datos PROPUESTOS (R13, R19, R20).
// Pura: no escribe nada. Normaliza teléfonos (R30), no duplica (R31) y marca choques con lo confirmado (R22).
// Las filas omitidas se cuentan por motivo; nunca se guarda ni se registra su contenido (R30, R32).
import {
  DatoCliente, DatoHorario, DatoNegocio, DatoPersona, DatoServicio,
  type DatoAlta, type ExtraccionIA, type TipoDato,
} from './tipos';
import { normalizarTexto } from './slug';

export interface NuevoDato {
  tipo: TipoDato;
  datos: Record<string, unknown>;
  confianza: number;
  reemplaza_id: string | null;
}
export interface Omitidas {
  sin_nombre: number;
  telefono_invalido: number;
  repetidas: number;
}
export interface ResultadoPropuestas {
  nuevos: NuevoDato[];
  omitidas: Omitidas;
}

/** 10 dígitos de México: quita espacios, guiones, +52 y el 1 de celular viejo. null si no queda válido. */
export function normalizarTelefono(t: string | null | undefined): string | null {
  let d = String(t ?? '').replace(/\D/g, '');
  if (d.length === 13 && d.startsWith('521')) d = d.slice(3);
  else if (d.length === 12 && d.startsWith('52')) d = d.slice(2);
  else if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  return /^\d{10}$/.test(d) ? d : null;
}

const vivos = (datos: DatoAlta[], tipo: TipoDato) => datos.filter((d) => d.tipo === tipo && d.estado !== 'descartado');
const nombreDe = (d: DatoAlta) => normalizarTexto(String((d.datos as { nombre?: unknown }).nombre ?? ''));
const redondear = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 100) / 100;

/** Total de filas omitidas y su motivo en palabras (sin datos de nadie). */
export function resumenOmitidas(o: Omitidas): { total: number; motivo: string | null } {
  const partes: string[] = [];
  if (o.sin_nombre) partes.push(`${o.sin_nombre} sin nombre`);
  if (o.telefono_invalido) partes.push(`${o.telefono_invalido} sin teléfono válido`);
  if (o.repetidas) partes.push(`${o.repetidas} repetidas`);
  const total = o.sin_nombre + o.telefono_invalido + o.repetidas;
  return { total, motivo: partes.length ? partes.join(', ') : null };
}

export function propuestasDeExtraccion(ex: ExtraccionIA, existentes: DatoAlta[]): ResultadoPropuestas {
  const nuevos: NuevoDato[] = [];
  const omitidas: Omitidas = { sin_nombre: 0, telefono_invalido: 0, repetidas: 0 };

  // Negocio: solo si cambia algo de lo confirmado (giro o nombre) → se propone como cambio.
  if (ex.negocio && (ex.negocio.nombre || ex.negocio.giro)) {
    const actual = vivos(existentes, 'negocio').find((d) => d.estado === 'confirmado');
    const base = (actual?.datos ?? {}) as Partial<DatoNegocio>;
    const datos = DatoNegocio.safeParse({ ...base, ...(ex.negocio.nombre ? { nombre: ex.negocio.nombre } : {}), ...(ex.negocio.giro ? { giro: ex.negocio.giro } : {}) });
    if (datos.success && (datos.data.nombre !== base.nombre || datos.data.giro !== base.giro)) {
      nuevos.push({ tipo: 'negocio', datos: datos.data, confianza: redondear(ex.negocio.confianza), reemplaza_id: actual?.id ?? null });
    }
  }

  // Personas: no repetir nombres que ya están (confirmados o propuestos).
  const personas = new Set(vivos(existentes, 'persona').map(nombreDe));
  for (const p of ex.personas) {
    const d = DatoPersona.safeParse({ nombre: p.nombre });
    if (!d.success) continue;
    const k = normalizarTexto(d.data.nombre);
    if (personas.has(k)) continue;
    personas.add(k);
    nuevos.push({ tipo: 'persona', datos: d.data, confianza: redondear(p.confianza), reemplaza_id: null });
  }

  // Servicios: mismo nombre que uno confirmado con otros datos → cambio propuesto (R22); igual → se ignora.
  const servicios = vivos(existentes, 'servicio');
  const vistos = new Set<string>();
  for (const s of ex.servicios) {
    const duracionValida = s.duracion_min !== undefined && s.duracion_min >= 15 && s.duracion_min <= 480 && s.duracion_min % 5 === 0;
    const d = DatoServicio.safeParse({
      nombre: s.nombre,
      ...(s.precio_centavos !== undefined ? { precio_centavos: s.precio_centavos } : {}),
      ...(duracionValida ? { duracion_min: s.duracion_min } : {}),
      ...(s.personas ? { personas: s.personas } : {}),
    });
    if (!d.success) continue;
    const k = normalizarTexto(d.data.nombre);
    if (vistos.has(k)) continue;
    vistos.add(k);
    const igual = servicios.find((x) => nombreDe(x) === k);
    let reemplaza: string | null = null;
    if (igual) {
      const previo = igual.datos as Partial<DatoServicio>;
      const cambia = (Object.keys(d.data) as (keyof DatoServicio)[])
        .some((campo) => campo !== 'nombre' && JSON.stringify(d.data[campo]) !== JSON.stringify(previo[campo]));
      if (!cambia || igual.estado === 'propuesto') continue; // nada nuevo, o ya está por confirmar
      reemplaza = igual.id;
    }
    nuevos.push({ tipo: 'servicio', datos: d.data, confianza: redondear(s.confianza), reemplaza_id: reemplaza });
  }

  for (const h of ex.horarios) {
    const d = DatoHorario.safeParse({ persona: h.persona, dias: [...new Set(h.dias)].sort(), abre: h.abre, cierra: h.cierra });
    if (d.success) nuevos.push({ tipo: 'horario', datos: d.data, confianza: redondear(h.confianza), reemplaza_id: null });
  }

  // Clientes: nombre obligatorio, teléfono de 10 dígitos, sin duplicar por teléfono (R30, R31).
  const telefonos = new Set(vivos(existentes, 'cliente').map((d) => String((d.datos as { telefono?: unknown }).telefono)));
  for (const c of ex.clientes) {
    const nombre = (c.nombre ?? '').trim();
    if (!nombre) { omitidas.sin_nombre++; continue; }
    const tel = normalizarTelefono(c.telefono);
    if (!tel) { omitidas.telefono_invalido++; continue; }
    if (telefonos.has(tel)) { omitidas.repetidas++; continue; }
    const email = c.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email.trim()) ? c.email.trim() : null;
    const d = DatoCliente.safeParse({ nombre, telefono: tel, email });
    if (!d.success) { omitidas.sin_nombre++; continue; }
    telefonos.add(tel);
    nuevos.push({ tipo: 'cliente', datos: d.data, confianza: redondear(c.confianza), reemplaza_id: null });
  }

  return { nuevos, omitidas };
}

/**
 * T-012 R11: qué lecturas del Lector acertaron. Por archivo: si el dueño CONFIRMA tal cual lo que propuso → sí;
 * si CORRIGE o DESCARTA algo de ese archivo → no (y un "no" ya no vuelve a "sí"). Solo datos de origen lector con
 * archivo. Devuelve ids de archivo (los datos y su contenido nunca salen de aquí).
 * @example aceptacionLector(avance.datos, { confirmar: [id1], corregir: [], descartar: [id2] }) // { si: [...], no: [...] }
 */
export function aceptacionLector(
  datos: readonly DatoAlta[],
  d: { confirmar: readonly string[]; corregir: readonly { id: string }[]; descartar: readonly string[] },
): { si: string[]; no: string[] } {
  const archivoDe = (id: string) => {
    const x = datos.find((y) => y.id === id);
    return x && x.origen === 'lector' && x.archivo_id ? x.archivo_id : null;
  };
  const no = new Set([...d.corregir.map((x) => x.id), ...d.descartar].map(archivoDe).filter((x): x is string => !!x));
  const si = new Set(d.confirmar.map(archivoDe).filter((x): x is string => !!x && !no.has(x)));
  return { si: [...si], no: [...no] };
}

