// Reglas de la agenda (sin Deska ni pantalla): se prueban solas con `node prueba.mjs`.
export const SERVICIOS = {
  'Corte': { min: 30, precio: 150 },
  'Barba': { min: 30, precio: 100 },
  'Corte y barba': { min: 60, precio: 220 },
};
export const BARBEROS = ['Beto', 'Memo'];
const ABRE = 10 * 60, CIERRA = 20 * 60, PASO = 30;

const aMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const aHora = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const fechaValida = (f) => typeof f === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f + 'T00:00:00'));
export const horaValida = (h) => typeof h === 'string' && /^\d{2}:\d{2}$/.test(h) && aMin(h) >= ABRE && aMin(h) % PASO === 0;
export function hoy(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function estadoInicial(fecha) {
  const e = { seq: 0, citas: [], espera: [], bitacora: [] };
  const poner = (hora, barbero, servicio, cliente) => apartar(e, { fecha, hora, barbero, servicio, cliente }, 'panel', false);
  poner('11:00', 'Beto', 'Corte', 'Ramiro Díaz');
  poner('12:00', 'Memo', 'Corte y barba', 'Jorge Peña');
  poner('16:00', 'Beto', 'Corte', 'Carlos Ruiz');
  poner('17:30', 'Memo', 'Barba', 'Andrés Luna');
  e.espera.push({ id: nuevoId(e, 'e'), fecha, servicio: 'Corte', cliente: 'Luis Mora', estado: 'esperando' });
  anotar(e, 'Panel', 'La agenda de hoy está lista.');
  return e;
}

function nuevoId(e, p) { e.seq += 1; return `${p}${e.seq}`; }
function anotar(e, quien, texto) {
  e.bitacora.unshift({ t: new Date().toISOString(), quien, texto });
  e.bitacora.length = Math.min(e.bitacora.length, 30);
}
const vivas = (e, fecha) => e.citas.filter((c) => c.fecha === fecha && c.estado !== 'cancelada');
function libre(e, fecha, barbero, ini, min, salvo) {
  if (ini < ABRE || ini + min > CIERRA) return false;
  return !vivas(e, fecha).some((c) => c.barbero === barbero && c.id !== salvo
    && ini < aMin(c.hora) + SERVICIOS[c.servicio].min && aMin(c.hora) < ini + min);
}

export function horasLibres(e, fecha, servicio) {
  const s = SERVICIOS[servicio];
  const horas = [];
  for (let m = ABRE; m + s.min <= CIERRA; m += PASO) {
    const b = BARBEROS.find((x) => libre(e, fecha, x, m, s.min));
    if (b) horas.push({ hora: aHora(m), barbero: b });
  }
  return horas;
}

/** Aparta. Regresa { ok, id } o { ok:false, error }. */
export function apartar(e, { fecha, hora, servicio, cliente, barbero }, quien = 'Panel', registrar = true) {
  if (!fechaValida(fecha) || !horaValida(hora) || !SERVICIOS[servicio] || !String(cliente ?? '').trim()) return { ok: false, error: 'invalid' };
  if (barbero && !BARBEROS.includes(barbero)) return { ok: false, error: 'invalid' };
  const min = SERVICIOS[servicio].min, ini = aMin(hora);
  const quien_corta = barbero ? (libre(e, fecha, barbero, ini, min) ? barbero : null) : BARBEROS.find((b) => libre(e, fecha, b, ini, min));
  if (!quien_corta) return { ok: false, error: 'conflict' };
  const c = { id: nuevoId(e, 'c'), fecha, hora, barbero: quien_corta, servicio, cliente: String(cliente).trim(), estado: 'apartada', origen: quien === 'Agente' ? 'agente' : 'panel' };
  e.citas.push(c);
  if (registrar) anotar(e, quien, `${c.cliente} apartó ${servicio} a las ${hora} con ${quien_corta}.`);
  return { ok: true, id: c.id };
}

/** Cancela y, si alguien de la lista de espera cabe en el hueco, se lo da (llenahuecos). */
export function cancelar(e, id, quien = 'Panel') {
  const c = e.citas.find((x) => x.id === id);
  if (!c) return { ok: false, error: 'not_found' };
  if (c.estado !== 'apartada') return { ok: false, error: 'conflict' };
  c.estado = 'cancelada';
  anotar(e, quien, `Se canceló la cita de ${c.cliente} (${c.hora}).`);
  const hueco = SERVICIOS[c.servicio].min;
  const candidato = e.espera.find((w) => w.estado === 'esperando' && w.fecha === c.fecha && SERVICIOS[w.servicio].min <= hueco
    && libre(e, c.fecha, c.barbero, aMin(c.hora), SERVICIOS[w.servicio].min));
  if (candidato) {
    candidato.estado = 'atendido';
    const n = { id: nuevoId(e, 'c'), fecha: c.fecha, hora: c.hora, barbero: c.barbero, servicio: candidato.servicio, cliente: candidato.cliente, estado: 'apartada', origen: 'llenahuecos', rellena: c.id };
    e.citas.push(n);
    anotar(e, 'Llenahuecos', `${candidato.cliente} tomó el hueco de las ${c.hora}: $${SERVICIOS[candidato.servicio].precio} recuperados.`);
  }
  return { ok: true, id };
}

export function marcarAtendida(e, id, quien = 'Panel') {
  const c = e.citas.find((x) => x.id === id);
  if (!c) return { ok: false, error: 'not_found' };
  if (c.estado !== 'apartada') return { ok: false, error: 'conflict' };
  c.estado = 'atendida';
  anotar(e, quien, `${c.cliente} fue atendido: $${SERVICIOS[c.servicio].precio}.`);
  return { ok: true, id };
}

export function anotarEspera(e, { fecha, servicio, cliente }, quien = 'Panel') {
  if (!fechaValida(fecha) || !SERVICIOS[servicio] || !String(cliente ?? '').trim()) return { ok: false, error: 'invalid' };
  const w = { id: nuevoId(e, 'e'), fecha, servicio, cliente: String(cliente).trim(), estado: 'esperando' };
  e.espera.push(w);
  anotar(e, quien, `${w.cliente} quedó en la lista de espera (${servicio}).`);
  return { ok: true, id: w.id };
}

export function agenda(e, fecha) {
  return e.citas.filter((c) => c.fecha === fecha).sort((a, b) => a.hora.localeCompare(b.hora))
    .map(({ id, hora, barbero, servicio, cliente, estado, origen }) => ({ id, hora, barbero, servicio, cliente, estado, origen }));
}

export function resumen(e, fecha) {
  const del = e.citas.filter((c) => c.fecha === fecha);
  const precio = (c) => SERVICIOS[c.servicio].precio;
  return {
    fecha,
    citas: del.filter((c) => c.estado !== 'cancelada').length,
    atendidas: del.filter((c) => c.estado === 'atendida').length,
    canceladas: del.filter((c) => c.estado === 'cancelada').length,
    rellenadas: del.filter((c) => c.origen === 'llenahuecos' && c.estado !== 'cancelada').length,
    ventas_pesos: del.filter((c) => c.estado === 'atendida').reduce((s, c) => s + precio(c), 0),
    recuperado_pesos: del.filter((c) => c.origen === 'llenahuecos' && c.estado !== 'cancelada').reduce((s, c) => s + precio(c), 0),
    en_espera: e.espera.filter((w) => w.fecha === fecha && w.estado === 'esperando').length,
  };
}
