// node prueba.mjs — reglas de la agenda sin Deska.
import assert from 'node:assert/strict';
import { estadoInicial, apartar, cancelar, marcarAtendida, anotarEspera, horasLibres, resumen, agenda } from './logica.js';
const F = '2026-12-12';
const e = estadoInicial(F);
const carlos = agenda(e, F).find((c) => c.cliente === 'Carlos Ruiz');
assert.equal(apartar(e, { fecha: F, hora: '16:00', servicio: 'Corte', cliente: 'X', barbero: 'Beto' }).error, 'conflict', 'no encima citas');
assert.equal(apartar(e, { fecha: F, hora: '19:30', servicio: 'Corte y barba', cliente: 'X' }).error, 'conflict', 'no pasa del cierre');
assert.equal(apartar(e, { fecha: 'mañana', hora: '10:00', servicio: 'Corte', cliente: 'X' }).error, 'invalid');
assert.ok(horasLibres(e, F, 'Corte').every((h) => h.hora !== '16:00' || h.barbero === 'Memo'));
assert.equal(cancelar(e, carlos.id).ok, true);
assert.equal(cancelar(e, carlos.id).error, 'conflict', 'doble cancelación');
const luis = agenda(e, F).find((c) => c.cliente === 'Luis Mora');
assert.equal(luis.origen, 'llenahuecos'); assert.equal(luis.hora, '16:00'); assert.equal(luis.barbero, 'Beto');
assert.equal(marcarAtendida(e, luis.id).ok, true);
const r = resumen(e, F);
assert.deepEqual([r.ventas_pesos, r.recuperado_pesos, r.rellenadas, r.canceladas, r.en_espera], [150, 150, 1, 1, 0]);
assert.equal(anotarEspera(e, { fecha: F, servicio: 'Corte y barba', cliente: 'Ana' }).ok, true);
const memo = agenda(e, F).find((c) => c.cliente === 'Andrés Luna');
cancelar(e, memo.id); // hueco de 30 min: Ana (60 min) no cabe
assert.equal(agenda(e, F).some((c) => c.cliente === 'Ana'), false, 'no mete un servicio que no cabe');
console.log('ok: 12 reglas');
