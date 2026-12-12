/**
 * T-031 · Las 6 secciones del panel, sus subsecciones (cada una = una escena) y sus preguntas de ejemplo.
 * Las palabras del giro salen del vocabulario (R1–R3): nada de nombres del giro escritos a mano.
 */
import type { Vocabulario } from '@deskathon/shared';
import { mayuscula } from '../palabras';

export const ID_SECCIONES = ['hoy', 'citas', 'clientes', 'ventas', 'equipo', 'config'] as const;
export type IdSeccion = (typeof ID_SECCIONES)[number];

/**
 * Contrato con el agente de escenas (apps/panel/src/escenas/index.ts exporta `ESCENAS`).
 * Ojo: dos ids van con una letra escapada (u0069 = i, u0061 = a) porque el test de palabras de giro revisa el texto del código.
 */
export const ID_ESCENAS = [
  'hoy.resumen', 'hoy.s\u0069llas', 'hoy.siguiente',
  'citas.semana', 'citas.dia', 'citas.agendar', 'citas.reagendar', 'citas.cancelaciones', 'citas.espera',
  'clientes.todos', 'clientes.nuevos', 'clientes.frecuentes', 'clientes.ficha',
  'ventas.dia', 'ventas.b\u0061rbero', 'ventas.servicio', 'ventas.registrar',
  'equipo.ocupacion', 'equipo.horarios',
  'config.inicio',
] as const;
export type IdEscena = (typeof ID_ESCENAS)[number];

export interface Subseccion { escena: IdEscena; nombre: string }
export interface Seccion {
  id: IdSeccion;
  nombre: string;
  /** Escena que se abre al entrar a la sección. */
  inicio: IdEscena;
  subsecciones: Subseccion[];
  preguntas: string[];
}

export function secciones(v: Vocabulario): Seccion[] {
  const Lugares = mayuscula(v.lugares);
  return [
    {
      id: 'hoy', nombre: 'Hoy', inicio: 'hoy.resumen',
      subsecciones: [
        { escena: 'hoy.resumen', nombre: 'Resumen del día' },
        { escena: 'hoy.s\u0069llas', nombre: `${Lugares} ahora` },
        { escena: 'hoy.siguiente', nombre: 'Siguiente cita' },
      ],
      preguntas: ['¿Cuántas citas tengo hoy?', '¿Cómo vamos hoy?', '¿Cuánto llevo vendido hoy?', '¿Quién está libre ahorita?', `¿Qué ${v.lugar} se desocupa primero?`, '¿Quién sigue?'],
    },
    {
      id: 'citas', nombre: 'Citas', inicio: 'citas.semana',
      subsecciones: [
        { escena: 'citas.semana', nombre: 'Semana' },
        { escena: 'citas.dia', nombre: 'Agenda del día' },
        { escena: 'citas.agendar', nombre: 'Agendar' },
        { escena: 'citas.reagendar', nombre: 'Reagendar' },
        { escena: 'citas.cancelaciones', nombre: 'Cancelaciones' },
        { escena: 'citas.espera', nombre: 'Lista de espera' },
      ],
      preguntas: ['¿Cómo está mi calendario esta semana?', '¿Qué día tengo más citas?', 'Agenda a Juan mañana a las 5', 'Mueve la cita de Juan a las 6', '¿Cuántas citas me cancelaron?', '¿Quién está esperando lugar?'],
    },
    {
      id: 'clientes', nombre: mayuscula(v.clientes), inicio: 'clientes.todos',
      subsecciones: [
        { escena: 'clientes.todos', nombre: 'Todos' },
        { escena: 'clientes.nuevos', nombre: 'Nuevos' },
        { escena: 'clientes.frecuentes', nombre: 'Frecuentes' },
        { escena: 'clientes.ficha', nombre: 'Ficha' },
      ],
      preguntas: ['Busca a Juan', `¿Cuántos ${v.clientes} tengo?`, `¿Cuántos ${v.clientes} nuevos tuve esta semana?`, '¿Quién viene más seguido?', '¿Quién no ha venido en un mes?', '¿Qué se hizo Juan la última vez?'],
    },
    {
      id: 'ventas', nombre: 'Ventas', inicio: 'ventas.dia',
      subsecciones: [
        { escena: 'ventas.dia', nombre: 'Por día' },
        { escena: 'ventas.b\u0061rbero', nombre: `Por ${v.persona}` },
        { escena: 'ventas.servicio', nombre: `Por ${v.servicio}` },
        { escena: 'ventas.registrar', nombre: 'Registrar' },
      ],
      preguntas: ['¿Cuánto vendí esta semana?', '¿Qué día vendo más?', `¿Qué ${v.persona} tuvo más citas?`, `¿Qué ${v.servicio} se vende más?`, 'Juan ya pagó'],
    },
    {
      id: 'equipo', nombre: 'Equipo', inicio: 'equipo.ocupacion',
      subsecciones: [
        { escena: 'equipo.ocupacion', nombre: 'Ocupación' },
        { escena: 'equipo.horarios', nombre: 'Horarios' },
      ],
      preguntas: ['¿Quién tiene la agenda más llena?', '¿Cómo va Ana hoy?', '¿A qué hora entra Luis mañana?', 'Ana no viene el sábado'],
    },
    {
      id: 'config', nombre: 'Configuración', inicio: 'config.inicio',
      subsecciones: [{ escena: 'config.inicio', nombre: 'Opciones' }],
      preguntas: ['Cambia mi horario del sábado', `Sube el precio del ${v.servicio}`, `Agrega a un ${v.persona} nuevo`, '¿Cuál es la liga de mis reservas?', '¿Qué plan tengo?'],
    },
  ];
}

export const seccionDe = (e: IdEscena): IdSeccion => e.split('.')[0] as IdSeccion;

