// pruebas.mjs · Pruebas obligatorias de T-010 contra la rama dev (requiere semillas 0001 + 9001).
//   R26  la semilla no duplica (conteos exactos tras correrla 2+ veces)
//   R10  (a) El Güero ve solo lo suyo · (b) Lupita ve solo lo suyo · (c) sin sesión, 0 filas
//   R10b la BASE lo impide aunque el código se equivoque (RLS): insertar en otro negocio falla
//   (d)  negocio_publico(slug) funciona sin sesión y no expone datos privados
//   R14  (e) la llave de clientes no entra a interno y la de interno no entra a clientes
// Uso: node pruebas.mjs   (sale con código 1 si algo FALLA). Nunca imprime secretos.
import { leerUrl, conectar } from './lib.mjs';

const GUERO = '10000000-0000-4000-8000-000000000001';
const LUPITA = '10000000-0000-4000-8000-000000000002';
const TABLAS = ['negocio', 'persona', 'lugar', 'servicio', 'persona_servicio', 'horario', 'cliente'];

let fallas = 0;
function revisar(nombre, ok, detalle = '') {
  if (!ok) fallas++;
  console.log(`${ok ? 'PASA ' : 'FALLA'}  ${nombre}${detalle ? ` — ${detalle}` : ''}`);
}

// Corre fn dentro de una transacción con (o sin) app.negocio_id, como lo hará porNegocio(c).
async function comoNegocio(db, negocioId, fn) {
  await db.query('BEGIN');
  try {
    if (negocioId) await db.query("SELECT set_config('app.negocio_id', $1, true)", [negocioId]);
    return await fn();
  } finally {
    await db.query('ROLLBACK');
  }
}

async function conteos(db) {
  const r = {};
  for (const t of TABLAS) r[t] = Number((await db.query(`SELECT count(*) FROM ${t}`)).rows[0].count);
  return r;
}

// R26 · conteos exactos como dueño ------------------------------------------------
{
  const dueno = await conectar(leerUrl('clientes-owner-dev'));
  const c = await conteos(dueno);
  const esperado = { negocio: 2, persona: 5, lugar: 5, servicio: 5, persona_servicio: 11, horario: 28, cliente: 13 };
  const veces = (await dueno.query("SELECT nombre, veces FROM _migraciones WHERE nombre LIKE 'semilla/%' ORDER BY nombre")).rows;
  revisar('R26  semilla sin duplicados', JSON.stringify(c) === JSON.stringify(esperado),
    `${JSON.stringify(c)} · semillas corridas: ${veces.map((v) => `${v.nombre.split('/')[1]}×${v.veces}`).join(', ')}`);
  await dueno.end();
}

const app = await conectar(leerUrl('clientes-dev'));
try {
  const quien = (await app.query('SELECT current_user u, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) b')).rows[0];
  revisar('     conectado como app_clientes sin BYPASSRLS', quien.u === 'app_clientes' && quien.b === false);

  // (a) El Güero
  await comoNegocio(app, GUERO, async () => {
    const c = await conteos(app);
    const ajenos = Number((await app.query('SELECT count(*) FROM cliente WHERE negocio_id <> $1', [GUERO])).rows[0].count);
    revisar('(a)  sesión El Güero ve solo sus datos',
      c.cliente === 10 && c.negocio === 1 && c.persona === 3 && c.servicio === 3 && ajenos === 0,
      `clientes=${c.cliente}, negocios=${c.negocio}, personas=${c.persona}, servicios=${c.servicio}, de otro negocio=${ajenos}`);
  });

  // (b) Lupita
  await comoNegocio(app, LUPITA, async () => {
    const c = await conteos(app);
    const guero = Number((await app.query('SELECT count(*) FROM cliente WHERE negocio_id = $1', [GUERO])).rows[0].count);
    revisar('(b)  sesión Uñas Lupita ve solo sus datos',
      c.cliente === 3 && c.negocio === 1 && c.persona === 2 && guero === 0,
      `clientas=${c.cliente}, negocios=${c.negocio}, personas=${c.persona}, clientes de El Güero visibles=${guero}`);
  });

  // (c) Sin sesión
  await comoNegocio(app, null, async () => {
    const c = await conteos(app);
    const total = Object.values(c).reduce((a, b) => a + b, 0);
    revisar('(c)  sin app.negocio_id ve 0 filas', total === 0, JSON.stringify(c));
  });

  // R10b · la base rechaza escribir en otro negocio aunque el código se equivoque
  await comoNegocio(app, GUERO, async () => {
    let error = '';
    try {
      await app.query('SAVEPOINT s');
      await app.query("INSERT INTO cliente (negocio_id, nombre) VALUES ($1, 'Intruso')", [LUPITA]);
    } catch (e) { error = e.message; await app.query('ROLLBACK TO SAVEPOINT s'); }
    revisar('R10b insertar en otro negocio es rechazado por RLS', /row-level security/i.test(error), error || 'se insertó (mal)');
    const upd = await app.query("UPDATE cliente SET notas = 'x' WHERE negocio_id = $1", [LUPITA]);
    revisar('R10b actualizar clientes de otro negocio afecta 0 filas', upd.rowCount === 0, `filas=${upd.rowCount}`);
  });

  // app_clientes no es dueño: no puede apagar el candado ni leer _migraciones
  for (const [nombre, sql] of [
    ['     app_clientes no puede desactivar RLS', 'ALTER TABLE cliente DISABLE ROW LEVEL SECURITY'],
    ['     app_clientes no puede leer _migraciones', 'SELECT * FROM _migraciones'],
    ['     app_clientes no puede crear tablas', 'CREATE TABLE intruso (x int)'],
  ]) {
    let error = '';
    try { await app.query(sql); } catch (e) { error = e.message; }
    revisar(nombre, /must be owner|permission denied/i.test(error), error || 'lo logró (mal)');
  }

  // (d) negocio_publico sin sesión
  const pub = (await app.query('SELECT negocio_publico($1) j', ['el-guero-barberia'])).rows[0].j;
  const texto = JSON.stringify(pub ?? {});
  const privado = /Don Beto|5501|example\.com|dueno|telefono|notas/.test(texto);
  revisar('(d)  negocio_publico("el-guero-barberia") sin sesión',
    pub?.negocio?.slug === 'el-guero-barberia' && pub.servicios.length === 3 && pub.personas.length === 3
      && pub.horarios.length === 18 && pub.lugares.length === 3 && pub.persona_servicio.length === 8 && pub.negocio.vocabulario.persona === 'barbero' && !privado,
    pub ? `${pub.negocio.nombre} · ${pub.servicios.map((s) => `${s.nombre} ${s.duracion_min}min $${s.precio_centavos / 100}`).join(', ')} · personas=${pub.personas.length} · sillas=${pub.lugares.length} · quién-hace-qué=${pub.persona_servicio.length} · horarios=${pub.horarios.length} · datos privados=${privado ? 'SÍ' : 'no'}`
      : 'devolvió NULL');
  const nada = (await app.query('SELECT negocio_publico($1) j', ['no-existe'])).rows[0].j;
  revisar('     negocio_publico de un slug inexistente devuelve NULL', nada === null);
} finally {
  await app.end();
}

// (e) R14 · llaves cruzadas ----------------------------------------------------------
function cruzar(urlLlave, urlDestino) {
  const llave = new URL(urlLlave);
  const destino = new URL(urlDestino);
  llave.hostname = destino.hostname; // misma credencial, host de la otra base
  return llave.toString();
}
async function intentar(url) {
  try { const db = await conectar(url); await db.query('SELECT 1'); await db.end(); return 'ENTRÓ'; }
  catch (e) { return e.message.replace(/postgres(ql)?:\/\/\S+/g, '[url]'); }
}
const clientesEnInterno = await intentar(cruzar(leerUrl('clientes-dev'), leerUrl('interno')));
revisar('(e)  llave de app_clientes contra host de interno es rechazada', clientesEnInterno !== 'ENTRÓ', clientesEnInterno);
const internoEnClientes = await intentar(cruzar(leerUrl('interno'), leerUrl('clientes-dev')));
revisar('(e)  llave de app_interno contra host de clientes es rechazada', internoEnClientes !== 'ENTRÓ', internoEnClientes);
const internoPropio = await intentar(leerUrl('interno'));
revisar('     control: app_interno sí entra a su propia base', internoPropio === 'ENTRÓ', internoPropio);

console.log(fallas ? `\n${fallas} prueba(s) FALLARON` : '\nTodas las pruebas PASAN');
process.exitCode = fallas ? 1 : 0;
