// Textos del aviso al dueño y del mensaje al cliente (R10). Plantillas fijas, sin IA (adr/0006).

export interface DatosTextos {
  nombre: string;
  servicio: string;
  negocio: string;
  persona?: string;
  inicio: Date;
  zona: string;
}
export interface Textos { texto_dueno: string; texto_cliente: string }
/** '4 pm', '4:30 pm', '12 am' en la zona del negocio. */
export function horaCorta(fecha: Date, zona: string): string {
  const p = new Intl.DateTimeFormat('en-US', { timeZone: zona, hourCycle: 'h23', hour: 'numeric', minute: 'numeric' })
    .formatToParts(fecha);
  const h = Number(p.find((x) => x.type === 'hour')!.value);
  const m = Number(p.find((x) => x.type === 'minute')!.value);
  const h12 = h % 12 || 12;
  return `${h12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`;
}

function plantilla(d: DatosTextos): Textos {
  const hora = horaCorta(d.inicio, d.zona);
  return {
    texto_dueno: `${d.nombre} puede a las ${hora}, ¿le aviso?`,
    texto_cliente: `Hola ${d.nombre}, se liberó un lugar a las ${hora} en ${d.negocio} para ${d.servicio}. ¿Le sirve? Responda desde su liga.`,
  };
}

/** Plantillas fijas (adr/0006: llenahuecos es una regla, sin IA). */
export function redactarTextos(datos: DatosTextos): Textos {
  return plantilla(datos);
}
