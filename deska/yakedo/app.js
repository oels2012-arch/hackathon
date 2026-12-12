import { SERVICIOS, BARBEROS, estadoInicial, apartar, cancelar, marcarAtendida, anotarEspera, horasLibres, resumen, agenda, hoy, fechaValida } from './logica.js';

const deska = window.deska;
const LLAVE = 'yakedo-estado-v1';
let estado = null;
let fecha = hoy();
const $ = (id) => document.getElementById(id);
const pesos = (n) => `$${n.toLocaleString('es-MX')}`;

async function guardar() { await deska.storage.set(LLAVE, estado); }

// --- Acciones para otros agentes (MCP del panel). Se escucha ANTES de ready(). ---
const LEER = {
  ver_agenda: ({ fecha: f }) => { const d = fechaValida(f) ? f : hoy(); return { fecha: d, citas: agenda(estado, d) }; },
  horas_libres: ({ fecha: f, servicio }) => ({ horas: fechaValida(f) ? horasLibres(estado, f, servicio) : [] }),
  resumen_dia: ({ fecha: f }) => resumen(estado, fechaValida(f) ? f : hoy()),
};
const ESCRIBIR = {
  apartar_cita: (i) => apartar(estado, i, 'Agente'),
  cancelar_cita: ({ id }) => cancelar(estado, id, 'Agente'),
  marcar_atendida: ({ id }) => marcarAtendida(estado, id, 'Agente'),
  anotar_espera: (i) => anotarEspera(estado, i, 'Agente'),
};
deska.on('agent.action', async ({ callId, action, input }) => {
  try {
    while (!estado) await new Promise((r) => setTimeout(r, 50));
    if (LEER[action]) return void (await deska.agent.respond(callId, LEER[action](input ?? {})));
    if (!ESCRIBIR[action]) return void (await deska.agent.respond(callId, { ok: false, error: 'invalid' }));
    const r = ESCRIBIR[action](input ?? {});
    if (r.ok) {
      await guardar();
      if (input?.fecha && fechaValida(input.fecha)) fecha = input.fecha;
      pintar();
      return void (await deska.agent.respond(callId, { ok: true, revision: r.id }));
    }
    await deska.agent.respond(callId, { ok: false, error: r.error });
  } catch {
    await deska.agent.respond(callId, { ok: false, error: 'failed' });
  }
});

// --- Pantalla ---
function pintar() {
  const d = new Date(fecha + 'T12:00:00');
  const txt = d.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' });
  $('fecha').textContent = txt.charAt(0).toUpperCase() + txt.slice(1);
  const r = resumen(estado, fecha);
  $('c-citas').textContent = r.citas;
  $('c-ventas').textContent = pesos(r.ventas_pesos);
  $('c-recuperado').textContent = pesos(r.recuperado_pesos);
  $('c-espera').textContent = r.en_espera;

  const citas = agenda(estado, fecha);
  $('sillas').replaceChildren(...BARBEROS.map((b) => {
    const col = document.createElement('div');
    col.className = 'silla';
    const h = document.createElement('h3'); h.textContent = `Silla de ${b}`; col.append(h);
    const suyas = citas.filter((c) => c.barbero === b);
    if (!suyas.length) { const p = document.createElement('p'); p.className = 'vacio'; p.textContent = 'Sin citas.'; col.append(p); }
    for (const c of suyas) col.append(tarjetaCita(c));
    return col;
  }));

  const esp = estado.espera.filter((w) => w.fecha === fecha && w.estado === 'esperando');
  $('espera').replaceChildren(...(esp.length ? esp : [null]).map((w) => {
    const li = document.createElement('li');
    li.textContent = w ? `${w.cliente} · ${w.servicio}` : 'Nadie espera.';
    return li;
  }));
  $('bitacora').replaceChildren(...estado.bitacora.slice(0, 8).map((x) => {
    const li = document.createElement('li');
    const q = document.createElement('span'); q.className = x.quien === 'Panel' ? '' : 'agente'; q.textContent = x.quien === 'Panel' ? '' : `${x.quien}: `;
    li.append(q, x.texto);
    return li;
  }));
  llenarHoras();
}

function tarjetaCita(c) {
  const div = document.createElement('div');
  div.className = `cita ${c.estado} ${c.origen === 'llenahuecos' ? 'llenahuecos' : ''}`;
  const t = document.createElement('div');
  const hora = document.createElement('span'); hora.className = 'hora'; hora.textContent = c.hora;
  t.append(hora, ` ${c.cliente}`);
  if (c.origen === 'llenahuecos') { const e = document.createElement('span'); e.className = 'etiqueta'; e.textContent = 'llenahuecos'; t.append(e); }
  if (c.origen === 'agente') { const e = document.createElement('span'); e.className = 'etiqueta'; e.textContent = 'agente'; t.append(e); }
  const meta = document.createElement('div'); meta.className = 'meta';
  meta.textContent = `${c.servicio} · ${pesos(SERVICIOS[c.servicio].precio)} · ${c.estado}`;
  div.append(t, meta);
  if (c.estado === 'apartada') {
    const acc = document.createElement('div'); acc.className = 'acciones';
    const ok = document.createElement('button'); ok.textContent = 'Atendida';
    ok.onclick = async () => { marcarAtendida(estado, c.id); await guardar(); pintar(); };
    const no = document.createElement('button'); no.className = 'suave'; no.textContent = 'Cancelar';
    no.onclick = async () => { cancelar(estado, c.id); await guardar(); pintar(); };
    acc.append(ok, no); div.append(acc);
  }
  return div;
}

function llenarHoras() {
  const f = $('apartar');
  const s = f.servicio.value || 'Corte';
  const libres = horasLibres(estado, fecha, s);
  f.hora.replaceChildren(...libres.map((h) => new Option(`${h.hora} · ${h.barbero}`, h.hora)));
}

function avisar(texto, error = false) { const a = $('aviso'); a.textContent = texto; a.classList.toggle('error', error); }

function montar() {
  const f = $('apartar');
  f.servicio.replaceChildren(...Object.keys(SERVICIOS).map((s) => new Option(`${s} · ${pesos(SERVICIOS[s].precio)}`, s)));
  f.servicio.onchange = llenarHoras;
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const r = apartar(estado, { fecha, hora: f.hora.value, servicio: f.servicio.value, cliente: f.cliente.value });
    if (!r.ok) return avisar(r.error === 'conflict' ? 'Esa hora ya se ocupó.' : 'Revisa el nombre y la hora.', true);
    f.cliente.value = ''; avisar('Listo, quedó apartada.'); await guardar(); pintar();
  };
  $('a-espera').onclick = async () => {
    const r = anotarEspera(estado, { fecha, servicio: f.servicio.value, cliente: f.cliente.value });
    if (!r.ok) return avisar('Escribe el nombre del cliente.', true);
    f.cliente.value = ''; avisar('Quedó en la lista de espera.'); await guardar(); pintar();
  };
  const mover = (dias) => { const d = new Date(fecha + 'T12:00:00'); d.setDate(d.getDate() + dias); fecha = hoy(d); pintar(); };
  $('antes').onclick = () => mover(-1);
  $('despues').onclick = () => mover(1);
  $('hoy').onclick = () => { fecha = hoy(); pintar(); };
}

await deska.ready();
deska.setTitle?.('YAKéDO · El Güero');
estado = (await deska.storage.get(LLAVE)) ?? estadoInicial(hoy());
if (!estado.bitacora) estado = estadoInicial(hoy());
await guardar();
montar();
pintar();
