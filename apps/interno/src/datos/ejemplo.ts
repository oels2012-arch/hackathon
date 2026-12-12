/**
 * Datos de EJEMPLO, solo para `npm run dev` (api-interna aún no tiene Worker para levantarla en local).
 * Imita las rutas reales con las mismas formas; cliente.ts las valida con los esquemas de @deskathon/shared.
 * Para capturas: `?simular=sin-red` (todo falla por red) y `?simular=lento` (el loader no termina).
 */
import type { VistaNegocio, VistaPorDia, VistaResumen } from '@deskathon/shared';
import type { Transporte } from './cliente';

const DIA_MS = 86_400_000;
const aDia = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const LLAVE = 'interno-ejemplo-sesion';

const NEGOCIOS: VistaNegocio[] = [
  { negocio_id: '10000000-0000-4000-8000-000000000001', slug: 'el-guero-barberia', nombre: 'El Güero Barbería', giro: 'barbería', plan: 'gratis', registrado_en: new Date(Date.now() - 26 * DIA_MS).toISOString(), pendiente_datos: false },
  { negocio_id: '10000000-0000-4000-8000-000000000002', slug: 'unas-la-reina', nombre: 'Uñas La Reina', giro: 'uñas', plan: 'gratis', registrado_en: new Date(Date.now() - 17 * DIA_MS).toISOString(), pendiente_datos: false },
  { negocio_id: '10000000-0000-4000-8000-000000000003', slug: 'consultorio-dra-vega', nombre: 'Consultorio Dra. Vega', giro: 'consultorio', plan: 'gratis', registrado_en: new Date(Date.now() - 9 * DIA_MS).toISOString(), pendiente_datos: false },
  { negocio_id: '10000000-0000-4000-8000-000000000004', slug: 'estetica-mar', nombre: 'Estética Mar', giro: 'estética', plan: 'gratis', registrado_en: new Date(Date.now() - 1 * DIA_MS).toISOString(), pendiente_datos: true },
];

function serie(): VistaPorDia[] {
  const hoy = Date.now();
  return Array.from({ length: 30 }, (_, i) => {
    const ms = hoy - (29 - i) * DIA_MS;
    const dia = aDia(ms);
    const activos = NEGOCIOS.filter((n) => Date.parse(n.registrado_en) <= ms + DIA_MS).length;
    const domingo = new Date(ms).getUTCDay() === 0;
    const citas = domingo ? 0 : activos * 3 + ((i * 7) % 5);
    return {
      dia,
      negocios_nuevos: NEGOCIOS.filter((n) => n.registrado_en.slice(0, 10) === dia).length,
      citas_creadas: citas,
      citas_canceladas: domingo ? 0 : i % 4 === 1 ? 1 : 0,
      huecos_llenados: domingo ? 0 : (i * 5) % 3,
      dinero_recuperado_centavos: domingo ? 0 : ((i * 5) % 3) * 15000,
    };
  });
}

function resumen(filas: VistaPorDia[]): VistaResumen {
  const s = (k: keyof Omit<VistaPorDia, 'dia'>) => filas.reduce((t, d) => t + d[k], 0);
  return {
    desde: filas[0]!.dia, hasta: filas.at(-1)!.dia,
    negocios_total: NEGOCIOS.length, negocios_nuevos: s('negocios_nuevos'),
    citas_creadas: s('citas_creadas'), citas_canceladas: s('citas_canceladas'),
    huecos_llenados: s('huecos_llenados'), dinero_recuperado_centavos: s('dinero_recuperado_centavos'),
  };
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
const simular = () => new URLSearchParams(location.search).get('simular');
const sinSesion = { estado: 401, json: { error: { codigo: 'NO_AUTORIZADO', mensaje: 'Necesitas iniciar sesión para ver esto.', rastreo: 'ejemplo-0000' } } };

export const transporteEjemplo: Transporte = async (metodo, ruta) => {
  await pausa(450);
  if (simular() === 'sin-red') throw new TypeError('Failed to fetch');
  if (simular() === 'lento') await new Promise(() => {});
  const conSesion = sessionStorage.getItem(LLAVE) === '1';
  if (metodo === 'POST' && ruta === '/sesion/demo') {
    sessionStorage.setItem(LLAVE, '1');
    return { estado: 200, json: { ok: true, rol: 'interno' } };
  }
  if (!conSesion) return sinSesion;
  const filas = serie();
  switch (ruta) {
    case '/yo': return { estado: 200, json: { rol: 'interno' } };
    case '/metricas/resumen': return { estado: 200, json: resumen(filas) };
    case '/metricas/por-dia': return { estado: 200, json: filas };
    case '/negocios': return { estado: 200, json: NEGOCIOS };
    default: return { estado: 404, json: { error: { codigo: 'NO_ENCONTRADO', mensaje: 'No encontramos lo que buscas.', rastreo: 'ejemplo-0000' } } };
  }
};
