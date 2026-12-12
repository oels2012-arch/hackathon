// Tipos del alta: viven en el contrato (apps/shared/src/alta.ts). Aquí se re-exportan con los nombres cortos
// que usa la lógica pura del cajón (valor y tipo con el mismo nombre).
import {
  DatoAltaEsquema, DatoClienteEsquema, DatoHorarioEsquema, DatoLugarEsquema, DatoNegocioEsquema, DatoPersonaEsquema,
  DatoServicioEsquema, ExtraccionIAEsquema, FaltanteAltaEsquema,
} from '@deskathon/shared';

export {
  PASOS_ALTA, PasoAltaEsquema, type PasoAlta,
  TIPOS_DATO_ALTA as TIPOS_DATO, TipoDatoAltaEsquema as TipoDatoEsquema, type TipoDatoAlta as TipoDato,
  EstadoDatoAltaEsquema as EstadoDatoEsquema, type EstadoDatoAlta as EstadoDato,
  OrigenDatoAltaEsquema as OrigenDatoEsquema, type OrigenDatoAlta as OrigenDato,
} from '@deskathon/shared';

export const DatoNegocio = DatoNegocioEsquema;
export type DatoNegocio = import('@deskathon/shared').DatoNegocio;
export const DatoPersona = DatoPersonaEsquema;
export type DatoPersona = import('@deskathon/shared').DatoPersona;
export const DatoLugar = DatoLugarEsquema;
export type DatoLugar = import('@deskathon/shared').DatoLugar;
export const DatoServicio = DatoServicioEsquema;
export type DatoServicio = import('@deskathon/shared').DatoServicio;
export const DatoHorario = DatoHorarioEsquema;
export type DatoHorario = import('@deskathon/shared').DatoHorario;
export const DatoCliente = DatoClienteEsquema;
export type DatoCliente = import('@deskathon/shared').DatoCliente;
export const DatoAlta = DatoAltaEsquema;
export type DatoAlta = import('@deskathon/shared').DatoAlta;
export const Faltante = FaltanteAltaEsquema;
export type Faltante = import('@deskathon/shared').FaltanteAlta;
export const ExtraccionIA = ExtraccionIAEsquema;
export type ExtraccionIA = import('@deskathon/shared').ExtraccionIA;
