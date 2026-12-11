// Vocabulario según el giro. Tabla fija, sin IA; sin giro conocido, palabras generales.
// Forma del contrato de apps/shared (VocabularioEsquema): cliente/clientes, persona/personas, lugar/lugares, servicio/servicios.
import type { Vocabulario } from '@deskathon/shared';
import { normalizarTexto } from './slug';

export const VOCABULARIO_GENERICO: Vocabulario = {
  cliente: 'cliente', clientes: 'clientes',
  persona: 'persona del equipo', personas: 'equipo',
  lugar: 'lugar', lugares: 'lugares',
  servicio: 'servicio', servicios: 'servicios',
};

type Par = readonly [string, string];
/** Arma el vocabulario a partir de (singular, plural) de cliente, persona, lugar y servicio. */
export function voc(cliente: Par, persona: Par, lugar: Par, servicio: Par): Vocabulario {
  return {
    cliente: cliente[0], clientes: cliente[1],
    persona: persona[0], personas: persona[1],
    lugar: lugar[0], lugares: lugar[1],
    servicio: servicio[0], servicios: servicio[1],
  };
}

/** Se busca la primera palabra clave contenida en el giro (sin acentos). */
const TABLA: { claves: string[]; vocabulario: Vocabulario }[] = [
  { claves: ['barber'], vocabulario: voc(['cliente', 'clientes'], ['barbero', 'barberos'], ['silla', 'sillas'], ['servicio', 'servicios']) },
  { claves: ['consultorio', 'dentist', 'dental', 'medic', 'clinica', 'doctor', 'pediatr', 'nutri', 'psicolog', 'fisio'],
    vocabulario: voc(['paciente', 'pacientes'], ['doctor', 'doctores'], ['consultorio', 'consultorios'], ['consulta', 'consultas']) },
  { claves: ['spa', 'masaje'], vocabulario: voc(['cliente', 'clientes'], ['terapeuta', 'terapeutas'], ['cabina', 'cabinas'], ['tratamiento', 'tratamientos']) },
  { claves: ['estetica', 'salon', 'belleza', 'unas', 'peluquer'],
    vocabulario: voc(['clienta', 'clientas'], ['estilista', 'estilistas'], ['silla', 'sillas'], ['servicio', 'servicios']) },
  { claves: ['veterinari'], vocabulario: voc(['mascota', 'mascotas'], ['veterinario', 'veterinarios'], ['consultorio', 'consultorios'], ['consulta', 'consultas']) },
];

export function vocabularioPorGiro(giro: string | null | undefined): Vocabulario {
  const g = normalizarTexto(giro ?? '');
  if (!g) return structuredClone(VOCABULARIO_GENERICO);
  const fila = TABLA.find((f) => f.claves.some((k) => g.includes(k)));
  return structuredClone(fila?.vocabulario ?? VOCABULARIO_GENERICO);
}
