/**
 * "Siguiente día con lugar": cuando el día elegido ya no tiene horas, busca el siguiente día abierto que sí tenga.
 * Pregunta día por día (en orden) y para en el primero con horas. Si una consulta falla, ese día se salta.
 */
export async function siguienteDiaConLugar(
  dias: string[],
  desde: string,
  abre: (fecha: string) => boolean,
  tieneHoras: (fecha: string) => Promise<boolean>,
): Promise<string | null> {
  for (const f of dias) {
    if (f <= desde || !abre(f)) continue;
    try {
      if (await tieneHoras(f)) return f;
    } catch { /* sin red o error: se prueba el siguiente */ }
  }
  return null;
}
