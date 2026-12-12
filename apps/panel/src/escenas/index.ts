/**
 * ESCENAS del panel (T-031): cada frase del dueño tiene su escena tipo motion graphics.
 *
 * Contrato:
 * - `ESCENAS[id]` → componente `{ datos?: unknown }`. Sin datos usa el negocio de ejemplo.
 * - `META[id]` → `frase(datos?, vocabulario?)` (lo que dice el orbe), `senalar` (id del elemento del DOM que el orbe señala) y `tono`.
 * - `<Escenario id datos />` → monta la escena con su entrada y hace la salida antes de la siguiente.
 * Tiempos y curvas: escenas/coreografia.ts. Reduced motion: solo fundidos (MotionConfig + contadores directos).
 */
import type { ComponentType } from 'react';
import type { Vocabulario } from '@deskathon/shared';
import { IDS, ID_MAPA, ID_VENTAS_PERSONA, type IdEscena } from './ids';
import type { Tono } from './piezas';
import * as Semana from './Semana';
import * as Local from './Local';
import * as Registrar from './Registrar';
import * as Config from './Config';
import * as Dia from './Dia';
import * as S from './Secciones';
import './escenas.css';

export { IDS, esIdEscena, type IdEscena } from './ids';
export { VocabularioEscenas } from './piezas';
export { Escenario } from './Escenario';

export type PropsEscena = { datos?: unknown };
export interface MetaEscena { tono: Tono; senalar: string; frase: (datos?: unknown, v?: Vocabulario) => string }

export const ESCENAS: Record<IdEscena, ComponentType<PropsEscena>> = {
  'hoy.resumen': S.EscenaResumen,
  [ID_MAPA]: Local.EscenaLocal,
  'hoy.siguiente': S.EscenaSiguiente,
  'citas.semana': Semana.EscenaSemana,
  'citas.dia': Dia.EscenaDia,
  'citas.agendar': Dia.EscenaAgendar,
  'citas.reagendar': Dia.EscenaReagendar,
  'citas.cancelaciones': S.EscenaCancelaciones,
  'citas.espera': S.EscenaEspera,
  'clientes.todos': S.EscenaClientes,
  'clientes.nuevos': S.EscenaNuevos,
  'clientes.frecuentes': S.EscenaFrecuentes,
  'clientes.ficha': S.EscenaFicha,
  'ventas.dia': S.EscenaVentasDia,
  [ID_VENTAS_PERSONA]: S.EscenaVentasPersona,
  'ventas.servicio': S.EscenaVentasServicio,
  'ventas.registrar': Registrar.EscenaRegistrar,
  'equipo.ocupacion': S.EscenaOcupacion,
  'equipo.horarios': S.EscenaHorarios,
  'config.inicio': Config.EscenaConfig,
} as Record<IdEscena, ComponentType<PropsEscena>>;

export const META: Record<IdEscena, MetaEscena> = {
  'hoy.resumen': { tono: 'hoy', senalar: S.SENALAR_RESUMEN, frase: S.fraseResumen },
  [ID_MAPA]: { tono: 'hoy', senalar: Local.SENALAR, frase: Local.frase },
  'hoy.siguiente': { tono: 'hoy', senalar: S.SENALAR_SIGUIENTE, frase: S.fraseSiguiente },
  'citas.semana': { tono: 'agenda', senalar: Semana.SENALAR, frase: Semana.frase },
  'citas.dia': { tono: 'agenda', senalar: Dia.SENALAR_DIA, frase: Dia.fraseDia },
  'citas.agendar': { tono: 'agenda', senalar: Dia.SENALAR_AGENDAR, frase: Dia.fraseAgendar },
  'citas.reagendar': { tono: 'agenda', senalar: Dia.SENALAR_REAGENDAR, frase: Dia.fraseReagendar },
  'citas.cancelaciones': { tono: 'alerta', senalar: S.SENALAR_CANCEL, frase: S.fraseCancel },
  'citas.espera': { tono: 'espera', senalar: S.SENALAR_ESPERA, frase: S.fraseEspera },
  'clientes.todos': { tono: 'clientes', senalar: S.SENALAR_CLIENTES, frase: S.fraseClientes },
  'clientes.nuevos': { tono: 'clientes', senalar: S.SENALAR_NUEVOS, frase: S.fraseNuevos },
  'clientes.frecuentes': { tono: 'clientes', senalar: S.SENALAR_FRECUENTES, frase: S.fraseFrecuentes },
  'clientes.ficha': { tono: 'clientes', senalar: S.SENALAR_FICHA, frase: S.fraseFicha },
  'ventas.dia': { tono: 'ventas', senalar: S.SENALAR_VENTAS_DIA, frase: S.fraseVentasDia },
  [ID_VENTAS_PERSONA]: { tono: 'ventas', senalar: S.SENALAR_VENTAS_PERSONA, frase: S.fraseVentasPersona },
  'ventas.servicio': { tono: 'ventas', senalar: S.SENALAR_VENTAS_SERVICIO, frase: S.fraseVentasServicio },
  'ventas.registrar': { tono: 'ventas', senalar: Registrar.SENALAR, frase: Registrar.frase },
  'equipo.ocupacion': { tono: 'equipo', senalar: S.SENALAR_OCUPACION, frase: S.fraseOcupacion },
  'equipo.horarios': { tono: 'equipo', senalar: S.SENALAR_HORARIOS, frase: S.fraseHorarios },
  'config.inicio': { tono: 'config', senalar: Config.SENALAR, frase: Config.frase },
} as Record<IdEscena, MetaEscena>;

/** Frase corta (insight) que dice el orbe para esa escena con esos datos. */
export function fraseDe(id: IdEscena, datos?: unknown, v?: Vocabulario): string {
  return META[id].frase(datos, v);
}

/** Id del elemento del DOM que el orbe debe señalar en esa escena. */
export function senalarDe(id: IdEscena): string {
  return META[id].senalar;
}

// Asegura que no falte ninguna escena del contrato.
for (const id of IDS) if (!ESCENAS[id] || !META[id]) throw new Error(`Falta la escena ${id}`);
