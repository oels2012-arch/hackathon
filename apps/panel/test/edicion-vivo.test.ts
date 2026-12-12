/**
 * Pendiente 7 · Ediciones en vivo (lógica crítica: dinero y datos del negocio).
 * La ventana se abre con EL cambio que se pidió (fila correcta, antes → después) y, al confirmar, la cifra que quedó
 * guardada en el negocio es exactamente la pedida. Descartar la cierra sin tocar nada.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entender } from '../src/voz/entender';
import { contextoDemo, planearTodo } from '../src/app/acciones';
import { _reiniciarBase, base } from '../src/escenas/datos';
import { _vaciarAlmacen } from '../src/datos/almacen';
import { ventas } from '../src/datos/consultas';
import { _reiniciarEdicion, estadoEdicion, observarAlmacen } from '../src/edicion/edicion';

vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date(2026, 11, 9, 15, 0, 0));
afterAll(() => { vi.useRealTimers(); });

const oir = (t: string, seccion = 'config') => planearTodo(entender(t, contextoDemo(seccion)), { plan: 'gratis' });
const primerServicio = () => base().d.servicios[0]!;

beforeEach(() => { _vaciarAlmacen(); _reiniciarBase(); base(); _reiniciarEdicion(); observarAlmacen(); });

describe('ventana de edición en vivo', () => {
  it('cambiar un precio: se abre con la fila correcta y guarda exactamente el monto pedido', () => {
    const s = primerServicio();
    const antes = s.precio_centavos;
    expect(estadoEdicion().fase).toBe('cerrada');

    oir(`Cambia el ${s.nombre.toLowerCase()} a 250`);
    const e = estadoEdicion();
    expect(e.fase).toBe('propuesta');
    expect(e.vista?.seccion).toBe('config');
    const cambia = e.vista!.filas.filter((f) => f.modo !== 'igual');
    expect(cambia).toHaveLength(1);
    expect(cambia[0]!.id).toBe(s.id);
    expect(cambia[0]!.numero).toEqual({ de: antes, a: 25_000, formato: 'dinero' });
    // Antes de confirmar no se toca el precio.
    expect(base().d.servicios.find((x) => x.id === s.id)!.precio_centavos).toBe(antes);

    oir('Sí, cámbialo');
    const f = estadoEdicion();
    expect(f.fase).toBe('aplicada');
    expect(f.aplicado).toBe(25_000);
    expect(base().d.servicios.find((x) => x.id === s.id)!.precio_centavos).toBe(25_000);
  });

  it('decir que no cierra la ventana y el precio se queda igual', () => {
    const s = primerServicio();
    const antes = s.precio_centavos;
    oir(`Cambia el ${s.nombre.toLowerCase()} a 999`);
    expect(estadoEdicion().fase).toBe('propuesta');
    oir('No, mejor no');
    expect(estadoEdicion().fase).toBe('cerrada');
    expect(base().d.servicios.find((x) => x.id === s.id)!.precio_centavos).toBe(antes);
  });

  it('horario del sábado: solo cambia esa fila', () => {
    oir('El sábado abro de 9 a 3');
    const e = estadoEdicion();
    expect(e.fase).toBe('propuesta');
    const cambia = e.vista!.filas.filter((f) => f.modo !== 'igual');
    expect(cambia.map((f) => [f.id, f.despues])).toEqual([['dia-6', '9:00 a 15:00']]);
  });

  it('persona nueva: entra una fila con su nombre, en el color de Equipo', () => {
    oir('Agrega a Lalo al equipo de 11 a 7');
    const e = estadoEdicion();
    expect(e.vista?.seccion).toBe('equipo');
    expect(e.vista!.filas.find((f) => f.modo === 'entra')?.etiqueta).toBe('Lalo');
  });

  it('registrar una venta: la cifra de hoy rueda a lo de antes + el monto, y eso es lo que queda', () => {
    const { d, ahora } = base();
    const hoy = ventas(d, 'hoy', ahora).total;
    const s = primerServicio();
    oir(`Registra un ${s.nombre.toLowerCase()} de 320 en efectivo`, 'ventas');
    const e = estadoEdicion();
    expect(e.vista?.seccion).toBe('ventas');
    const fila = e.vista!.filas.find((f) => f.id === 'hoy')!;
    expect(fila.numero).toEqual({ de: hoy, a: hoy + 32_000, formato: 'dinero' });
    oir('Sí', 'ventas');
    expect(estadoEdicion().fase).toBe('aplicada');
    expect(estadoEdicion().aplicado).toBe(hoy + 32_000);
    expect(ventas(base().d, 'hoy', base().ahora).total).toBe(hoy + 32_000);
  });
});
