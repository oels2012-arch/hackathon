// T-041 · Perfil del negocio en el alta: cómo cobra, sucursales, dolores (detectados de forma indirecta), deseos y notas.
// Puro, sin BD y sin IA. Vive en el dato `negocio` del borrador bajo la llave `perfil` (alta_guardar combina con ||):
// no hace falta columna nueva. Se escribe SIEMPRE el perfil completo ya combinado (la combinación de jsonb es superficial).
import {
  FUNCIONES_PRO, PerfilAltaEsquema, type DatoAlta, type DestacadoPro, type DolorAlta, type FuncionPro, type PerfilAlta, type TemaPerfil,
} from '@deskathon/shared';

export const PERFIL_VACIO: PerfilAlta = Object.freeze({ cobro: [], sucursales: null, dolores: [], deseos: [], notas: [], temas: [] }) as PerfilAlta;

/** El perfil vigente (del último `negocio` confirmado). Si está roto, vacío: nunca tumba la plática. */
export function perfilDe(datos: DatoAlta[]): PerfilAlta {
  const n = [...datos].reverse().find((d) => d.tipo === 'negocio' && d.estado === 'confirmado');
  const r = PerfilAltaEsquema.safeParse((n?.datos as { perfil?: unknown } | undefined)?.perfil ?? {});
  return r.success ? r.data : { ...PERFIL_VACIO, cobro: [], dolores: [], deseos: [], notas: [], temas: [] };
}

export interface CambioPerfil {
  cobro?: PerfilAlta['cobro'];
  sucursales?: number;
  dolores?: DolorAlta[];
  deseos?: FuncionPro[];
  nota?: string;
  /** Tema que se acaba de platicar (se marca aunque no deje dato). */
  tema?: TemaPerfil;
}

const unir = <T>(a: readonly T[], b: readonly T[] | undefined) => [...new Set([...a, ...(b ?? [])])];
const MAX_NOTAS = 12;

/** Combina sin perder lo que ya estaba (listas sin repetir; sucursales y notas: lo último manda / se agrega). */
export function combinarPerfil(prev: PerfilAlta, c: CambioPerfil): PerfilAlta {
  const nota = c.nota?.trim().replace(/\s+/g, ' ').slice(0, 280);
  const notas = nota && !prev.notas.includes(nota) ? [...prev.notas, nota].slice(-MAX_NOTAS) : prev.notas;
  return PerfilAltaEsquema.parse({
    cobro: unir(prev.cobro, c.cobro),
    sucursales: c.sucursales ?? prev.sucursales,
    dolores: unir(prev.dolores, c.dolores),
    deseos: unir(prev.deseos, c.deseos),
    notas,
    temas: unir(prev.temas, c.tema ? [c.tema] : []),
  });
}

/** ¿Ya se platicó este tema (por dato o porque se preguntó)? */
export function temaPerfilHecho(t: TemaPerfil, p: PerfilAlta): boolean {
  if (p.temas.includes(t)) return true;
  switch (t) {
    case 'sucursales': return p.sucursales !== null;
    case 'cobro': return p.cobro.length > 0;
    case 'faltas': return p.dolores.includes('faltas') || p.dolores.includes('cancelaciones');
    case 'agenda': return p.deseos.length > 0;
    case 'algo_mas': return false;
  }
}

const POR_DOLOR: Record<DolorAlta, FuncionPro | null> = {
  faltas: 'recordatorios_whatsapp',
  cancelaciones: 'lista_espera',
  cobro: 'cobro_en_linea',
  clientes_perdidos: 'te_extranamos',
  resenas: 'resenas',
  mensajes: 'recordatorios_whatsapp',
};

/** Nombres en pantalla (adr/0008: "Actualizar lista de espera", nunca "huecos"). Insight ≤ 6 palabras. */
export const TEXTO_PRO: Record<FuncionPro, { titulo: string; insight: string }> = {
  recordatorios_whatsapp: { titulo: 'Recordatorios por WhatsApp', insight: 'Menos citas olvidadas' },
  lista_espera: { titulo: 'Actualizar lista de espera', insight: 'Si alguien cancela, otro entra' },
  cobro_en_linea: { titulo: 'Cobro en línea', insight: 'Anticipo al reservar' },
  te_extranamos: { titulo: '"Te extrañamos"', insight: 'Regresan los que dejaron de venir' },
  resenas: { titulo: 'Reseñas', insight: 'Más estrellas sin pedirlas' },
};

/** Funciones Pro a resaltar al final: primero lo que le duele, luego lo que quiere; sin nada, las dos que más ayudan. Máx. 3. */
export function destacarPro(p: PerfilAlta): DestacadoPro[] {
  const desdeDolor = p.dolores.map((d) => POR_DOLOR[d]).filter((f): f is FuncionPro => f !== null);
  const cobraEnLinea = p.cobro.includes('en_linea') ? (['cobro_en_linea'] as FuncionPro[]) : [];
  let lista = unir(unir(desdeDolor, p.deseos), cobraEnLinea);
  // Siempre al menos dos (las que más ayudan a cualquier giro), sin repetir.
  lista = unir(lista, ['recordatorios_whatsapp', 'lista_espera'] as FuncionPro[]).slice(0, Math.max(2, lista.length));
  return lista
    .filter((f) => (FUNCIONES_PRO as readonly string[]).includes(f))
    .slice(0, 3)
    .map((funcion) => ({ funcion, ...TEXTO_PRO[funcion] }));
}
