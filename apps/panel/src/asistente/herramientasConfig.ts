/**
 * T-054 · Herramientas del asistente (client tools de ElevenLabs, demo /pro) para CONFIGURAR y REGISTRAR:
 *   cambiar_precio · agregar_servicio · cambiar_horario · agregar_persona · registrar_venta
 * Siempre en dos tiempos: sin `confirmado` solo se PROPONE (la pantalla enseña el cambio y la herramienta le pide al
 * asistente que pregunte "¿Cambio el servicio X a $180?"); con `confirmado: true` se guarda y queda en el histórico con deshacer.
 * Si el panel ya guardó ese mismo cambio con el "sí" que oyó, no se guarda dos veces.
 */
import { base } from '../escenas/datos';
import { cambioDe, esperaActual, olvidarEspera, pasoHecho, propuestaLocalReciente, ventaDe } from '../app/acciones';
import type { Hora, Intencion } from '../voz/entender';
import {
  confirmarPropuesta, mismoCambio, proponer, propuestaActual, ultimoConfirmado, type CambioConfig, type Hecho,
} from '../datos/almacen';
import { anotarCambio } from '../historico/registro';
import type { IdEscena } from '../app/secciones';

export const HERRAMIENTAS_CONFIG = ['cambiar_precio', 'agregar_servicio', 'cambiar_horario', 'agregar_persona', 'registrar_venta'] as const;
export type HerramientaConfig = (typeof HERRAMIENTAS_CONFIG)[number];

export interface ParamsConfig {
  confirmado?: boolean;
  servicio?: string;
  precio?: number;
  nombre?: string;
  duracion_min?: number;
  dia?: string;
  abre?: string;
  cierra?: string;
  cerrado?: boolean;
  entra?: string;
  sale?: string;
  persona?: string;
  monto?: number;
  metodo?: 'efectivo' | 'tarjeta' | 'transferencia';
  cliente?: string;
}

export interface ResultadoConfig {
  /** true = se guardó en esta llamada. */
  guardado: boolean;
  /** Lo que el asistente recibe (y dice). */
  texto: string;
  /** Qué escena enseñar y con qué datos. */
  escena?: IdEscena;
  datos?: unknown;
  /** Para el histórico (solo si se guardó aquí). */
  hecho?: Hecho;
}

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** "09:00", "9", "9:30", "15", "3 pm" → Hora. */
export function horaDe(x?: string): Hora | undefined {
  if (!x) return undefined;
  const m = sinAcentos(x).match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
  if (!m) return undefined;
  let h = Number(m[1]);
  const mm = Number(m[2] ?? 0);
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  if (h > 23 || mm > 59) return undefined;
  return { h, m: mm, texto: `${h}:${String(mm).padStart(2, '0')}` };
}

/** Los parámetros de la herramienta → el cambio (o el dato que falta, en palabras). */
export function cambioDeHerramienta(nombre: HerramientaConfig, p: ParamsConfig): CambioConfig | string {
  const { d, ahora } = base();
  if (nombre === 'registrar_venta') {
    const servicios = (p.servicio ?? '').split(/\s*(?:,|\sy\s|\+)\s*/).map((s) => s.trim()).filter(Boolean);
    return ventaDe(d, ahora, { servicios, persona: p.persona, monto: p.monto, metodo: p.metodo, cliente: p.cliente });
  }
  const datos: Intencion['datos'] = (() => {
    switch (nombre) {
      case 'cambiar_precio': return { accion: 'precio' as const, servicio: p.servicio, monto: p.precio };
      case 'agregar_servicio': return { accion: 'agregar_servicio' as const, nombre: p.nombre ?? p.servicio, monto: p.precio, minutos: p.duracion_min };
      case 'cambiar_horario': {
        const dia = p.dia ? sinAcentos(p.dia).replace(/s$/, '') : 'todos';
        const k = DIAS.indexOf(dia);
        return { accion: 'horario' as const, diaSemana: k >= 0 ? k : 'todos' as const, abre: horaDe(p.abre), cierra: horaDe(p.cierra), cerrado: !!p.cerrado };
      }
      case 'agregar_persona': return { accion: 'agregar_persona' as const, nombre: p.nombre ?? p.persona, abre: horaDe(p.entra), cierra: horaDe(p.sale) };
    }
  })();
  return cambioDe({ id: 'config.inicio', datos, frase: '', puntos: 0 }, d);
}

/** Corre la herramienta: propone o (con `confirmado`) guarda. No toca la pantalla: quien llama la enseña. */
export function ejecutarConfig(nombre: HerramientaConfig, p: ParamsConfig): ResultadoConfig {
  const { d, ahora } = base();
  const c = cambioDeHerramienta(nombre, p);
  if (typeof c === 'string') return { guardado: false, texto: `Falta un dato: ${c} Pregúntaselo al dueño.` };
  const escenaDe = (x: CambioConfig): IdEscena => (x.tipo === 'venta' ? 'ventas.registrar' : 'config.inicio');

  if (!p.confirmado) {
    const pr = proponer(d, c, ahora);
    return {
      guardado: false, escena: escenaDe(c), datos: c.tipo === 'venta' ? { borrador: true } : undefined,
      texto: `Todavía NO se guardó. Ya está en pantalla. Pregúntale al dueño exactamente: "${pr.pregunta}". ` +
        'Solo si dice que sí, vuelve a llamar esta herramienta con los mismos datos y confirmado: true. Si dice que no, no lo guardes.',
    };
  }
  // El panel ya lo guardó con el "sí" que oyó: no se repite.
  const ya = ultimoConfirmado();
  if (ya && mismoCambio(ya.propuesta.cambio, c)) {
    return { guardado: false, texto: `Ya quedó guardado. ${ya.propuesta.listo}`, escena: escenaDe(c) };
  }
  // Lo pendiente en pantalla es este mismo cambio → se confirma ese; si no, se propone y se confirma.
  const pend = propuestaActual();
  if (!pend || !mismoCambio(pend.cambio, c)) proponer(d, c, ahora);
  const h = confirmarPropuesta(d, ahora)!;
  const paso = pasoHecho({ id: 'config.inicio', datos: {}, frase: '', puntos: 0 }, d, h);
  return { guardado: true, hecho: h, texto: h.propuesta.listo, escena: paso.escena, datos: paso.datos };
}

/**
 * Voz que actúa (14 dic) · La herramienta como la llama la IA en una plática de voz. El panel ya oyó al dueño y entiende
 * TODO lo de Configuración (también lo que estas cinco herramientas no cubren: turnos, descansos, quitar a alguien,
 * duración, datos del negocio). Así la IA y el panel nunca se contradicen:
 *   - con `confirmado`: se guarda LO QUE ESTÁ EN PANTALLA (lo mismo que picar Guardar), o se avisa que ya quedó;
 *   - sin `confirmado`: si el panel ya propuso algo con lo que oyó, la IA pregunta eso; si falta un dato, pregunta ese.
 */
export function ejecutarConfigVoz(nombre: HerramientaConfig, p: ParamsConfig): ResultadoConfig {
  const { d, ahora } = base();
  const escena: IdEscena = 'config.inicio';
  if (p.confirmado) {
    const pend = propuestaActual();
    if (pend) {
      olvidarEspera();
      const h = confirmarPropuesta(d, ahora)!;
      const paso = pasoHecho({ id: 'config.inicio', datos: {}, frase: '', puntos: 0 }, d, h);
      return { guardado: true, hecho: h, texto: h.propuesta.listo, escena: paso.escena, datos: paso.datos };
    }
    const ya = ultimoConfirmado(20_000);
    if (ya) return { guardado: false, texto: `Ya quedó guardado. ${ya.propuesta.listo}`, escena };
    return ejecutarConfig(nombre, p);
  }
  const pend = propuestaActual();
  if (pend && propuestaLocalReciente()) {
    return { guardado: false, escena, texto: `Todavía NO se guardó. Ya está en pantalla. Pregúntale al dueño exactamente: "${pend.pregunta}". Si dice que sí, llama esta herramienta con confirmado: true.` };
  }
  const falta = esperaActual();
  if (falta && !falta.corrige && falta.pregunta) return { guardado: false, texto: `Falta un dato. Pregúntale al dueño exactamente: "${falta.pregunta}"` };
  return ejecutarConfig(nombre, p);
}

/** Lo guardado va al histórico con su deshacer (el refresco de la pantalla lo hace quien llama). */
export function anotarHecho(h: Hecho, alDeshacer?: () => void) {
  anotarCambio({ que: h.propuesta.que, antes: h.propuesta.antes, despues: h.propuesta.despues, via: 'voz', deshacer: () => { h.deshacer(); alDeshacer?.(); } });
}

// ── Definición para ElevenLabs (lo que el modelo ve) ────────────────────────────────────────────────────────
const prop = (type: string, description: string, extra: Record<string, unknown> = {}) => ({ type, description, ...extra });
const CONFIRMADO = prop('boolean', 'false (o vacío) la primera vez: solo enseña el cambio y te da la pregunta para el dueño. true SOLO después de que el dueño dijo que sí.');

export const DEFINICIONES_CONFIG: Record<HerramientaConfig, { descripcion: string; parametros: Record<string, unknown> }> = {
  cambiar_precio: {
    descripcion: 'Cambia el precio de un servicio ("sube tal servicio a 180"). Primero llámala sin confirmado: enseña el cambio y te da la pregunta; pregúntala; solo con el sí del dueño llámala otra vez con confirmado=true.',
    parametros: { type: 'object', required: ['servicio', 'precio'], properties: {
      servicio: prop('string', 'El servicio tal como lo dijo el dueño.'),
      precio: prop('number', 'Precio nuevo en pesos (180, no centavos).'),
      confirmado: CONFIRMADO,
    } },
  },
  agregar_servicio: {
    descripcion: 'Agrega un servicio nuevo con su precio y duración. Primero sin confirmado (pregunta), luego con confirmado=true tras el sí.',
    parametros: { type: 'object', required: ['nombre', 'precio'], properties: {
      nombre: prop('string', 'Nombre del servicio nuevo ("Mascarilla").'),
      precio: prop('number', 'Precio en pesos.'),
      duracion_min: prop('integer', 'Cuántos minutos dura (30 si no lo dice).'),
      confirmado: CONFIRMADO,
    } },
  },
  cambiar_horario: {
    descripcion: 'Cambia el horario del negocio de un día ("el sábado abro de 9 a 3") o de todos los días, o cierra un día ("los domingos no abro"). Primero sin confirmado, luego con confirmado=true tras el sí.',
    parametros: { type: 'object', required: ['dia'], properties: {
      dia: prop('string', "Día de la semana sin acento ('sabado') o 'todos'.", { enum: [...DIAS, 'todos'] }),
      abre: prop('string', 'Hora de abrir en 24 h, "09:00".'),
      cierra: prop('string', 'Hora de cerrar en 24 h, "15:00".'),
      cerrado: prop('boolean', 'true si ese día ya no abre.'),
      confirmado: CONFIRMADO,
    } },
  },
  agregar_persona: {
    descripcion: 'Agrega a alguien al equipo con su horario. Primero sin confirmado, luego con confirmado=true tras el sí.',
    parametros: { type: 'object', required: ['nombre'], properties: {
      nombre: prop('string', 'Nombre de la persona nueva.'),
      entra: prop('string', 'Hora de entrada en 24 h, "11:00" (vacío = cuando abre el negocio).'),
      sale: prop('string', 'Hora de salida en 24 h, "19:00" (vacío = cuando cierra).'),
      confirmado: CONFIRMADO,
    } },
  },
  registrar_venta: {
    descripcion: 'Registra una venta que se cobró ("cóbrale tal servicio a Juan con Ana"): suma a lo vendido hoy. El monto se sugiere con el precio si no lo dice. Primero sin confirmado, luego con confirmado=true tras el sí.',
    parametros: { type: 'object', required: ['servicio'], properties: {
      servicio: prop('string', 'Servicio(s) tal como los dijo; varios separados con " y " ("X y Y").'),
      persona: prop('string', 'Quién del equipo lo atendió (vacío = el dueño).'),
      monto: prop('number', 'Lo que pagó en pesos, solo si lo dijo.'),
      metodo: prop('string', 'Cómo pagó (efectivo si no lo dice).', { enum: ['efectivo', 'tarjeta', 'transferencia'] }),
      cliente: prop('string', 'Nombre del cliente, solo si lo dijo.'),
      confirmado: CONFIRMADO,
    } },
  },
};

/** Lo que se agrega al prompt del agente (cuándo usarlas y que confirme antes de guardar). */
export const PROMPT_CONFIG = `

## Configurar y registrar (T-054)
Puedes CAMBIAR cosas del negocio con estas herramientas: cambiar_precio, agregar_servicio, cambiar_horario, agregar_persona y registrar_venta.
- Úsalas cuando el dueño pida cambiar un precio, agregar un servicio, cambiar el horario de un día, agregar a alguien al equipo o registrar una venta/cobro.
- SIEMPRE en dos pasos: 1) llama la herramienta SIN confirmado: el cambio aparece en pantalla y te regresa una pregunta. 2) Haz esa pregunta tal cual ("¿Cambio X de $150 a $180?").
  3) SOLO si el dueño dice que sí, vuelve a llamar la MISMA herramienta con los mismos datos y confirmado=true, y di lo que te regrese ("Listo: …"). Si dice que no, no la llames y di "Va, no cambio nada".
- Nunca digas que ya quedó antes de recibir el "Listo" de la herramienta. Todo cambio queda en el histórico y se puede deshacer.
- Para saber precios u horarios actuales usa responder_en_pantalla (servicios, horario) o datos_negocio: cambian cuando el dueño los edita.`;
