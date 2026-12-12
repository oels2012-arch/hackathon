// siguiente_pregunta (adr/0006): qué preguntar ahora. Regla fija, sin IA: toma el primer faltante de `faltantes()`
// y lo convierte en un texto fijo por campo, con las palabras del negocio.
import { GIROS, type Vocabulario } from '@deskathon/shared';
import { faltantes } from './faltantes';
import type { DatoAlta, Faltante, PasoAlta } from './tipos';

/** Lo mínimo del avance del alta que hace falta para decidir la pregunta. */
export interface AvanceParaPregunta {
  paso: PasoAlta;
  datos: DatoAlta[];
  vocabulario: Vocabulario;
}
export interface SiguientePregunta {
  campo: string;
  pregunta: string;
  opciones?: string[];
}

type D = Record<string, unknown>;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DURACIONES = ['15 min', '30 min', '45 min', '60 min', '90 min', '120 min'];
const SI_NO = ['Sí', 'No'];

const pesos = (centavos: unknown) => (typeof centavos === 'number' ? `$${(centavos / 100).toLocaleString('es-MX', { maximumFractionDigits: 2 })}` : null);
const lista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
const nombreDe = (d: DatoAlta | undefined) => String((d?.datos as D | undefined)?.nombre ?? '');

function confirmar(f: Faltante, a: AvanceParaPregunta): SiguientePregunta {
  const d = a.datos.find((x) => x.id === f.ref);
  const v = a.vocabulario;
  const x = (d?.datos ?? {}) as D;
  let texto: string;
  switch (d?.tipo) {
    case 'negocio': texto = `¿Tu negocio se llama "${x.nombre}"${x.giro ? ` y es ${x.giro}` : ''}?`; break;
    case 'persona': texto = `¿Confirmo a ${x.nombre} como ${v.persona}?`; break;
    case 'lugar': texto = `¿Confirmo "${x.nombre}" como ${v.lugar}?`; break;
    case 'servicio': {
      const partes = [pesos(x.precio_centavos), typeof x.duracion_min === 'number' ? `${x.duracion_min} min` : null].filter(Boolean);
      texto = `¿Confirmo el ${v.servicio} "${x.nombre}"${partes.length ? ` (${partes.join(', ')})` : ''}?`;
      break;
    }
    case 'horario': {
      const dias = Array.isArray(x.dias) ? lista((x.dias as number[]).map((i) => DIAS[i] ?? '?')) : '';
      texto = `¿Confirmo ${x.persona ? `el horario de ${x.persona}` : 'el horario de todos'}: ${dias} de ${x.abre} a ${x.cierra}?`;
      break;
    }
    case 'cliente': texto = `¿Confirmo a ${x.nombre} (${x.telefono}) como ${v.cliente}?`; break;
    case 'vocabulario':
      texto = `Voy a decirles "${x.clientes}" a tus clientes, "${x.personas}" a tu equipo, "${x.lugares}" a los lugares y "${x.servicios}" a lo que ofreces. ¿Está bien?`;
      break;
    default: texto = '¿Confirmo este dato?';
  }
  return { campo: f.campo, pregunta: texto, opciones: SI_NO };
}

function vacio(f: Faltante, a: AvanceParaPregunta): SiguientePregunta {
  const v = a.vocabulario;
  const d = a.datos.find((x) => x.id === f.ref);
  switch (f.campo) {
    case 'nombre': return { campo: 'nombre', pregunta: '¿Cómo se llama tu negocio?' };
    case 'giro': return { campo: 'giro', pregunta: '¿A qué se dedica tu negocio?', opciones: [...GIROS] };
    case 'personas':
      if (f.paso === 'equipo') return { campo: 'personas', pregunta: `¿Quiénes son tus ${v.personas}? Dime el nombre de cada uno; ellos atienden a tus ${v.clientes}.` };
      return {
        campo: 'personas',
        pregunta: `¿Quién hace "${nombreDe(d)}"?`,
        opciones: [...a.datos.filter((x) => x.tipo === 'persona' && x.estado === 'confirmado').map(nombreDe), 'Todos'],
      };
    case 'servicios': return { campo: 'servicios', pregunta: `¿Qué ${v.servicios} ofreces? Dime el nombre, cuánto cuesta y cuánto dura cada uno.` };
    case 'precio_centavos': return { campo: 'precio_centavos', pregunta: `¿Cuánto cuesta "${nombreDe(d)}"?` };
    case 'duracion_min': return { campo: 'duracion_min', pregunta: `¿Cuánto dura "${nombreDe(d)}"?`, opciones: DURACIONES };
    case 'horario': return { campo: 'horario', pregunta: `¿Qué días y a qué hora atiende ${nombreDe(d) || `cada ${v.persona}`}?` };
    default: return { campo: f.campo, pregunta: `Falta este dato: ${f.campo}.` };
  }
}

/**
 * La siguiente pregunta del alta, o `null` si el paso está completo (toca avanzar o publicar).
 * `lista`: lo que falta, ya calculado (en revisión, lo que falta para publicar); por defecto, lo del paso actual.
 */
export function siguientePregunta(avance: AvanceParaPregunta, lista: Faltante[] = faltantes(avance.paso, avance.datos)): SiguientePregunta | null {
  const f = lista[0];
  if (!f) return null;
  return f.tipo === 'confirmar' ? confirmar(f, avance) : vacio(f, avance);
}
