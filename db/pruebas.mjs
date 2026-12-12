// pruebas.mjs · Pruebas obligatorias de T-010 contra la rama dev (requiere semillas 0001 + 9001).
//   R26  la semilla no duplica (conteos exactos tras correrla 2+ veces)
//   R10  (a) El Güero ve solo lo suyo · (b) Lupita ve solo lo suyo · (c) sin sesión, 0 filas
//   R10b la BASE lo impide aunque el código se equivoque (RLS): insertar en otro negocio falla
//   (d)  negocio_publico(slug) funciona sin sesión y no expone datos privados
//   R14  (e) la llave de clientes no entra a interno y la de interno no entra a clientes
//   T-014 candado de negocio (0601): la app no cambia slug ni publicado_en, no inserta ni borra negocios;
//        crear y publicar solo por crear_negocio_alta / publicar_alta (SECURITY DEFINER, amarrada a la sesión)
//   T-015 candado de alta (0602): la app no brinca pasos, no toca version/publicado_en/negocio_id ni crea altas,
//        no regresa un alta publicada y publicar_alta nunca copia dos veces ni republica un negocio en pausa
//   T-033 plan, conexiones e historial (0801): la app no escribe el plan ni llama stripe_* (solo app_stripe); créditos y
//        paquete amarrados a la sesión; activar idempotente; A no ve lo de B; historial sin borrar ni editar; deshacer lo propio
//   T-037 planes finales y voz (0803): prueba de Pro una por negocio y solo por app_stripe, cancelar → Gratis, Negocio con
//        tope 350, sin "pro_recepcionista"; voz Gratis 3 min/día sin carrera (8 conexiones a la vez), aislada y con tope global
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

// Corre sql en db dentro de un SAVEPOINT (hay que estar en una transacción). '' si pasó; si no, "SQLSTATE mensaje".
async function intento(db, sql, params = []) {
  await db.query('SAVEPOINT t015');
  try { await db.query(sql, params); await db.query('RELEASE SAVEPOINT t015'); return ''; }
  catch (e) { await db.query('ROLLBACK TO SAVEPOINT t015'); return `${e.code ?? '?'} ${e.message}`; }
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

  // T-014 · candado de negocio (0601) ----------------------------------------------
  // Corre sql dentro de un SAVEPOINT; devuelve el mensaje de error ('' si pasó).
  async function errorDe(sql, params = []) {
    await app.query('SAVEPOINT t014');
    try { await app.query(sql, params); await app.query('RELEASE SAVEPOINT t014'); return ''; }
    catch (e) { await app.query('ROLLBACK TO SAVEPOINT t014'); return e.message; }
  }
  const negado = (e) => /permission denied/i.test(e);

  await comoNegocio(app, GUERO, async () => {
    const e1 = await errorDe("UPDATE negocio SET slug = 'liga-robada' WHERE id = $1", [GUERO]);
    revisar('T014 (a) la app no puede cambiar el slug de su negocio', negado(e1), e1 || 'cambió el slug (mal)');
    const e3 = await errorDe('UPDATE negocio SET publicado_en = now() WHERE id = $1', [GUERO]);
    const e3b = await errorDe('UPDATE negocio SET publicado_en = NULL WHERE id = $1', [GUERO]);
    revisar('T014 (c) la app no puede poner publicado_en directo', negado(e3) && negado(e3b), e3 && e3b ? e3 : 'cambió publicado_en (mal)');
    const eDel = await errorDe('DELETE FROM negocio WHERE id = $1', [GUERO]);
    revisar('T014     la app no puede borrar negocios', negado(eDel), eDel || 'borró (mal)');
    const ok = await app.query('UPDATE negocio SET nombre = nombre, vocabulario = vocabulario WHERE id = $1', [GUERO]);
    revisar('T014     control: la app sí edita nombre/vocabulario de su negocio', ok.rowCount === 1, `filas=${ok.rowCount}`);
  });

  // (b) con un app.negocio_id inventado, insertar un negocio (nacería publicado por el DEFAULT) falla
  const INVENTADO = '10000000-0000-4000-8000-0000000000ff';
  await comoNegocio(app, INVENTADO, async () => {
    const e2 = await errorDe("INSERT INTO negocio (id, slug, nombre, giro) VALUES ($1, 'negocio-pirata', 'Pirata', 'barbería')", [INVENTADO]);
    revisar('T014 (b) la app no puede insertar negocios', negado(e2), e2 || 'insertó (mal)');
  });

  // (d) camino bueno: crear_negocio_alta → llenar el alta → publicar_alta. Todo se deshace al final.
  await comoNegocio(app, null, async () => {
    const nuevo = (await app.query(
      "SELECT * FROM crear_negocio_alta('Prueba Candado T014', 'prueba-candado-t014', 'barbería', NULL, NULL)")).rows[0];
    const antes = (await app.query('SELECT negocio_publicado($1) p', [nuevo.slug])).rows[0].p;
    revisar('T014 (d) crear_negocio_alta crea el negocio SIN publicar', nuevo?.negocio_id && antes === false,
      `slug=${nuevo?.slug} · publicado=${antes}`);

    // Otra sesión (El Güero, sin alta) no puede publicar el alta ajena aunque la función sea SECURITY DEFINER
    await app.query("SELECT set_config('app.negocio_id', $1, true)", [GUERO]);
    const eAjena = await errorDe('SELECT * FROM publicar_alta(0)');
    revisar('T014 (e) publicar_alta solo ve el alta de la sesión (otra sesión → sin alta)', /no tiene un alta/i.test(eAjena),
      eAjena || 'publicó un alta ajena (mal)');

    await app.query("SELECT set_config('app.negocio_id', $1, true)", [nuevo.negocio_id]);
    await app.query("SELECT alta_guardar('persona', $1::jsonb, 'formulario')", [JSON.stringify({ nombre: 'Ana' })]);
    await app.query("SELECT alta_guardar('servicio', $1::jsonb, 'formulario')",
      [JSON.stringify({ nombre: 'Corte', duracion_min: 30, precio_centavos: 15000 })]);
    await app.query("SELECT alta_guardar('horario', $1::jsonb, 'formulario')",
      [JSON.stringify({ dias: [1, 2, 3], abre: '10:00', cierra: '18:00' })]);
    // T-015: brincar a revisión directo ya no entra; se camina paso por paso como /alta/avanzar y /alta/saltar.
    const eBrinco = await intento(app, "UPDATE alta SET paso = 'revision'");
    revisar('T015 (a) la app no puede brincar de "negocio" a "revision"', /^AL422 /.test(eBrinco), eBrinco || 'brincó (mal)');
    for (const paso of ['equipo', 'servicios', 'horarios', 'clientes']) await app.query('UPDATE alta SET paso = $1', [paso]);
    const version = (await app.query("UPDATE alta SET paso = 'revision', clientes_saltado = true RETURNING version")).rows[0].version;
    revisar('T015     control: avanzar paso por paso hasta revisión sí entra', Number.isInteger(version), `version=${version}`);
    const ePublicado = await intento(app, "UPDATE alta SET paso = 'publicado'");
    revisar('T015 (a) la app no puede poner paso = "publicado" directo', /^AL422 /.test(ePublicado), ePublicado || 'lo puso (mal)');

    const pub = (await app.query('SELECT * FROM publicar_alta($1)', [version])).rows[0];
    const despues = (await app.query('SELECT negocio_publicado($1) p', [nuevo.slug])).rows[0].p;
    revisar('T014 (d) publicar_alta publica el negocio de la sesión', pub?.nuevo === true && despues === true,
      `nuevo=${pub?.nuevo} · publicado=${despues}`);
    const guero = (await app.query('SELECT count(*) FROM negocio WHERE id = $1', [GUERO])).rows[0].count;
    revisar('T014 (e) sigue el aislamiento: la sesión nueva no ve a El Güero', Number(guero) === 0, `negocios de El Güero visibles=${guero}`);

    // T-015 (b) publicar dos veces no duplica: la segunda responde nuevo = false y no escribe nada (R27).
    const cuenta = async () => (await app.query(
      'SELECT (SELECT count(*) FROM persona)::int p, (SELECT count(*) FROM servicio)::int s, (SELECT count(*) FROM horario)::int h')).rows[0];
    const c1 = await cuenta();
    const pub2 = (await app.query('SELECT * FROM publicar_alta($1)', [version])).rows[0];
    const c2 = await cuenta();
    revisar('T015 (b) publicar dos veces no duplica (la segunda: nuevo=false, sin escribir)',
      pub2?.nuevo === false && JSON.stringify(c1) === JSON.stringify(c2) && c1.p === 1 && c1.s === 1,
      `nuevo=${pub2?.nuevo} · antes=${JSON.stringify(c1)} · después=${JSON.stringify(c2)}`);
    // …y no hay forma de regresar el alta publicada para publicar otra vez.
    const eRegresa = await intento(app, "UPDATE alta SET paso = 'revision'");
    revisar('T015 (b) la app no puede regresar un alta publicada a revisión', /^AL423 /.test(eRegresa), eRegresa || 'regresó (mal)');
    const eVersion = await intento(app, 'UPDATE alta SET version = 0');
    const ePubEn = await intento(app, 'UPDATE alta SET publicado_en = NULL');
    const eNeg = await intento(app, 'UPDATE alta SET negocio_id = negocio_id');
    revisar('T015 (c) la app no toca version, publicado_en ni negocio_id del alta',
      [eVersion, ePubEn, eNeg].every(negado), [eVersion, ePubEn, eNeg].map((e) => e || 'cambió (mal)').join(' · '));
    const eExtra = await intento(app, 'UPDATE alta SET canal_ultimo = $1', ['voz']);
    revisar('T015     control: la app sí cambia canal_ultimo (lo usa /alta/datos)', eExtra === '', eExtra);
  });

  // T-015 (c) un negocio de la semilla (publicado, sin alta) no puede abrir un alta para "publicarse" otra vez
  await comoNegocio(app, GUERO, async () => {
    const eAlta = await intento(app, 'INSERT INTO alta (negocio_id, paso) VALUES ($1, $2)', [GUERO, 'revision']);
    revisar('T015 (c) la app no puede crear un alta (solo crear_negocio_alta)', negado(eAlta), eAlta || 'la creó (mal)');
  });

  // T-015 (d) sin app.negocio_id en la sesión, publicar_alta responde "sin alta"
  await comoNegocio(app, null, async () => {
    await app.query("SELECT * FROM crear_negocio_alta('Prueba Sin Sesion T015', 'prueba-sin-sesion-t015', 'barbería', NULL, NULL)");
    const eSin = await intento(app, 'SELECT * FROM publicar_alta(0)');
    revisar('T015 (d) publicar_alta sin sesión responde "sin alta" (AL404)', /^AL404 .*no tiene un alta/i.test(eSin), eSin || 'publicó (mal)');
    const eVer = await intento(app, 'SELECT alta_tomar_version(0)');
    revisar('T015 (d) alta_tomar_version sin sesión responde "sin alta" (AL404)', /^AL404 /.test(eVer), eVer || 'subió versión (mal)');
  });

  // (e) aislamiento: no puede editar otro negocio ni con las columnas permitidas
  await comoNegocio(app, GUERO, async () => {
    const upd = await app.query("UPDATE negocio SET nombre = 'Intruso' WHERE id = $1", [LUPITA]);
    revisar('T014 (e) editar el nombre de otro negocio afecta 0 filas', upd.rowCount === 0, `filas=${upd.rowCount}`);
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

  // T-033 · plan (modelo T-032 endurecido), conexiones e historial (0801) ---------------------------------
  // El plan solo lo escribe app_stripe (otra cadena: clientes-stripe-dev). Para ver el aislamiento hace falta una fila
  // real: se activa con ids de prueba, se revisa y SE BORRA al final como dueño (finally). Lo demás va con ROLLBACK.
  const sesion = (id) => app.query("SELECT set_config('app.negocio_id', $1, true)", [id ?? '']);
  const stripeDb = await conectar(leerUrl('clientes-stripe-dev'));
  const S = { sesion: 'cs_PruebaT033', evento: 'evt_PruebaT033', sub: 'sub_PruebaT033', cliente: 'cus_PruebaT033' };
  const limpiarT033 = async () => {
    const dueno = await conectar(leerUrl('clientes-owner-dev'));
    try {
      await dueno.query('DELETE FROM plan_negocio WHERE stripe_suscripcion = $1', [S.sub]);
      await dueno.query(`DELETE FROM stripe_procesado WHERE clave LIKE '%PruebaT033%'`);
    } finally { await dueno.end(); }
  };
  try {
    await limpiarT033();
    const activar = (evento, sesionPago, negocio = GUERO, sub = S.sub) => stripeDb.query(
      'SELECT stripe_activar_plan($1, $2, $3::uuid, $4, $5, $6) r', [evento, sesionPago, negocio, 'pro', S.cliente, sub]).then((r) => r.rows[0].r);
    const quienS = (await stripeDb.query('SELECT current_user u, (SELECT rolbypassrls FROM pg_roles WHERE rolname = current_user) b')).rows[0];
    const r1 = await activar(S.evento + 'a', S.sesion);
    const r2 = await activar(S.evento + 'b', S.sesion);
    const rViejo = (await stripeDb.query('SELECT stripe_bajar_plan($1, $2) r', [S.evento + 'c', 'sub_PruebaT033Vieja'])).rows[0].r;
    revisar('T033 (c) app_stripe activa; la misma sesión de pago otra vez = repetido; bajar una suscripción vieja no cambia nada',
      quienS.u === 'app_stripe' && quienS.b === false && r1 === 'activado' && r2 === 'repetido' && rViejo === 'sin_cambio',
      `rol=${quienS.u} · ${r1} · ${r2} · ${rViejo}`);
    let eS = '';
    try { await stripeDb.query(`SELECT stripe_activar_plan('evt_PruebaT033d', 'cs_PruebaT033b', '10000000-0000-4000-8000-0000000000ff'::uuid, 'pro', NULL, NULL)`); }
    catch (e) { eS = `${e.code} ${e.message}`; }
    const eLeer = await stripeDb.query('SELECT * FROM plan_negocio').then(() => '', (e) => e.message);
    const eGastar = await stripeDb.query('SELECT plan_gastar_creditos($1::uuid, 1)', [GUERO]).then(() => '', (e) => e.message);
    revisar('T033 (c) negocio inexistente → PL404; app_stripe no lee tablas ni gasta créditos',
      /^PL404 /.test(eS) && negado(eLeer) && negado(eGastar), `${eS || 'activó (mal)'} · ${eLeer || 'leyó (mal)'} · ${eGastar || 'gastó (mal)'}`);

    await comoNegocio(app, GUERO, async () => {
      const eIns = await intento(app, "INSERT INTO plan_negocio (negocio_id, plan) VALUES ($1, 'pro')", [LUPITA]);
      const eUpd = await intento(app, "UPDATE plan_negocio SET plan = 'pro_recepcionista', creditos_extra = 9999");
      const eDel = await intento(app, 'DELETE FROM plan_negocio');
      const eEvt = await intento(app, 'SELECT * FROM stripe_procesado');
      revisar('T033 (a) la app no inserta, sube, regala créditos ni borra el plan, ni ve stripe_procesado',
        [eIns, eUpd, eDel, eEvt].every(negado), [eIns, eUpd, eDel, eEvt].map((e) => e || 'lo logró (mal)').join(' · '));
      const eAct = await intento(app, `SELECT stripe_activar_plan('evt_PruebaT033e', 'cs_PruebaT033c', $1::uuid, 'pro', NULL, NULL)`, [GUERO]);
      const eBaj = await intento(app, `SELECT stripe_bajar_plan('evt_PruebaT033f', $1)`, [S.sub]);
      const eRei = await intento(app, `SELECT stripe_reiniciar_mes('evt_PruebaT033g', $1)`, [S.sub]);
      revisar('T033 (a) BLOQUEANTE: app_clientes NO puede llamar stripe_activar_plan / stripe_bajar_plan / stripe_reiniciar_mes',
        [eAct, eBaj, eRei].every(negado), [eAct, eBaj, eRei].map((e) => e || 'lo logró (mal)').join(' · '));
      const eGastaAjeno = await intento(app, 'SELECT plan_gastar_creditos($1::uuid, 1)', [LUPITA]);
      const ePaq = await intento(app, `SELECT plan_agregar_paquete($1::uuid, 'PruebaT033', 100)`, [LUPITA]);
      await sesion(null);
      const eSinSes = await intento(app, 'SELECT plan_gastar_creditos($1::uuid, 1)', [GUERO]);
      revisar('T033 (b) gastar créditos y paquete solo para el negocio de la sesión (PL403); sin sesión también PL403',
        [eGastaAjeno, ePaq, eSinSes].every((e) => /^PL403 /.test(e)), [eGastaAjeno, ePaq, eSinSes].map((e) => e || 'pasó (mal)').join(' · '));
      await sesion(GUERO);
      const propio = (await app.query('SELECT plan FROM plan_negocio')).rows;
      const gasto = (await app.query('SELECT plan_gastar_creditos($1::uuid, 1) r', [GUERO])).rows[0].r;
      revisar('T033 (b) control: El Güero ve su plan Pro y gasta un crédito', propio.length === 1 && propio[0].plan === 'pro' && gasto === true,
        `filas=${JSON.stringify(propio)} · gastó=${gasto}`);

    await app.query(`INSERT INTO conexion (negocio_id, app, estado, cuenta_id) VALUES ($1, 'whatsapp', 'conectado', 'ca_PruebaT033')`, [GUERO]);
    const h = (await app.query(`INSERT INTO historial (quien, canal, entidad, entidad_id, accion, antes, despues)
      VALUES ('dueño', 'voz', 'cita', 'c1', 'reagendar', '{"hora":"16:00"}', '{"hora":"18:00"}') RETURNING id`)).rows[0].id;

    await sesion(LUPITA);
    const ve = (await app.query(`SELECT (SELECT count(*) FROM plan_negocio)::int p, (SELECT count(*) FROM conexion)::int c,
      (SELECT count(*) FROM historial)::int h`)).rows[0];
    revisar('T033 (d) Lupita no ve el plan, las conexiones ni el historial de El Güero',
      ve.p === 0 && ve.c === 0 && ve.h === 0, JSON.stringify(ve));
    const eAjeno = await intento(app, 'SELECT * FROM historial_deshacer($1)', [h]);
    const eConAjena = await intento(app, `INSERT INTO conexion (negocio_id, app, estado) VALUES ($1, 'instagram', 'conectado')`, [GUERO]);
    revisar('T033 (f) deshacer un cambio ajeno (HI404) y escribir conexiones ajenas son rechazados',
      /^HI404 /.test(eAjeno) && /row-level security/i.test(eConAjena), `${eAjeno || 'deshizo (mal)'} · ${eConAjena || 'insertó (mal)'}`);

    await sesion(GUERO);
    const eHDel = await intento(app, 'DELETE FROM historial');
    const eHAntes = await intento(app, `UPDATE historial SET antes = '{}'::jsonb`);
    const eHDesp = await intento(app, `UPDATE historial SET despues = '{}'::jsonb`);
    const eHCreado = await intento(app, `INSERT INTO historial (quien, canal, entidad, accion, creado) VALUES ('x', 'clic', 'cita', 'crear', '2000-01-01')`);
    const eCDel = await intento(app, 'DELETE FROM conexion');
    revisar('T033 (e) historial: no se borra, no se edita antes/después, creado lo pone la base; conexiones sin DELETE',
      [eHDel, eHAntes, eHDesp, eHCreado, eCDel].every(negado), [eHDel, eHAntes, eHDesp, eHCreado, eCDel].map((e) => e || 'lo logró (mal)').join(' · '));
    const d = (await app.query('SELECT * FROM historial_deshacer($1)', [h])).rows[0];
    const eOtraVez = await intento(app, 'SELECT * FROM historial_deshacer($1)', [h]);
    revisar('T033 (f) deshacer lo propio devuelve el antes y solo una vez (HI409)',
      d?.antes?.hora === '16:00' && /^HI409 /.test(eOtraVez), `antes=${JSON.stringify(d?.antes)} · segunda: ${eOtraVez || 'deshizo dos veces (mal)'}`);

    await sesion(null);
    const sinSes = (await app.query(`SELECT (SELECT count(*) FROM plan_negocio)::int p, (SELECT count(*) FROM conexion)::int c,
      (SELECT count(*) FROM historial)::int h`)).rows[0];
    revisar('T033 (d) sin sesión: 0 filas de plan, conexiones e historial', sinSes.p + sinSes.c + sinSes.h === 0, JSON.stringify(sinSes));
  });
  } finally {
    await stripeDb.end();
    await limpiarT033();
  }

  // T-037 · planes finales, prueba de Pro y voz gratis (0803) ---------------------------------------------------
  // Escribe filas reales (la prueba y los segundos de voz tienen que COMMITEAR para probar candados entre conexiones):
  // antes se guarda lo que hubiera de El Güero y Lupita (plan y voz de hoy) y al final SE RESTAURA tal cual (finally).
  {
    const dueno = await conectar(leerUrl('clientes-owner-dev'));
    const stripe37 = await conectar(leerUrl('clientes-stripe-dev'));
    const NEG = [GUERO, LUPITA];
    const hoy = "(now() AT TIME ZONE 'America/Mexico_City')::date";
    const antesPlan = (await dueno.query('SELECT * FROM plan_negocio WHERE negocio_id = ANY($1::uuid[])', [NEG])).rows;
    const antesVoz = (await dueno.query(`SELECT negocio_id, dia::text AS dia, segundos FROM voz_consumo WHERE negocio_id = ANY($1::uuid[]) AND dia = ${hoy}`, [NEG])).rows;
    const antesGlobal = (await dueno.query(`SELECT segundos FROM voz_consumo_global WHERE dia = ${hoy}`)).rows[0]?.segundos ?? null;
    const limpiar = async () => {
      await dueno.query('DELETE FROM plan_negocio WHERE negocio_id = ANY($1::uuid[])', [NEG]);
      await dueno.query(`DELETE FROM stripe_procesado WHERE clave LIKE '%PruebaT037%'`);
      await dueno.query(`DELETE FROM voz_consumo WHERE negocio_id = ANY($1::uuid[]) AND dia = ${hoy}`, [NEG]);
      await dueno.query(`DELETE FROM voz_consumo_global WHERE dia = ${hoy}`);
    };
    // Una conexión nueva de app_clientes por llamada (para que de verdad corran a la vez).
    const vozComo = async (negocio, segundos) => {
      const db = await conectar(leerUrl('clientes-dev'));
      try {
        await db.query('BEGIN');
        await db.query("SELECT set_config('app.negocio_id', $1, true)", [negocio]);
        const r = (await db.query('SELECT * FROM voz_reservar($1::uuid, $2::int)', [negocio, segundos])).rows[0];
        await db.query('COMMIT');
        return r;
      } finally { await db.end(); }
    };
    try {
      await limpiar();
      // Planes y prueba (app_stripe)
      const activarP = (sesion, sub, negocio = GUERO) => stripe37.query(
        `SELECT stripe_activar_prueba($1, $2, $3::uuid, 'cus_PruebaT037', $4, now() + interval '14 days') r`,
        [`evt_${sesion}`, sesion, negocio, sub]).then((r) => r.rows[0].r);
      const p1 = await activarP('cs_PruebaT037a', 'sub_PruebaT037a');
      const p1b = await activarP('cs_PruebaT037a', 'sub_PruebaT037a');
      const enPrueba = (await dueno.query('SELECT plan, estado FROM plan_negocio WHERE negocio_id = $1', [GUERO])).rows[0];
      const baja = (await stripe37.query(`SELECT stripe_bajar_plan('evt_PruebaT037baja', 'sub_PruebaT037a') r`)).rows[0].r;
      const p2 = await activarP('cs_PruebaT037b', 'sub_PruebaT037b');
      const trasBaja = (await dueno.query('SELECT plan FROM plan_negocio WHERE negocio_id = $1', [GUERO])).rows[0];
      revisar('T037 (a) prueba de Pro: activa en "prueba", repetido no duplica, cancelar → Gratis, una sola por negocio',
        p1 === 'activado' && p1b === 'repetido' && enPrueba?.plan === 'pro' && enPrueba?.estado === 'prueba'
          && baja === 'bajado' && p2 === 'prueba_usada' && trasBaja?.plan === 'gratis',
        `${p1} · ${p1b} · ${enPrueba?.plan}/${enPrueba?.estado} · ${baja} · segunda: ${p2} · queda ${trasBaja?.plan}`);
      const eAppPrueba = await comoNegocio(app, GUERO, () => intento(app,
        `SELECT stripe_activar_prueba('evt_PruebaT037x', 'cs_PruebaT037x', $1::uuid, 'cus_x', 'sub_PruebaT037x', now() + interval '14 days')`, [GUERO]));
      const eViejo = await stripe37.query(`SELECT stripe_activar_plan('evt_PruebaT037v', 'cs_PruebaT037v', $1::uuid, 'pro_recepcionista', NULL, NULL)`, [LUPITA])
        .then(() => '', (e) => `${e.code} ${e.message}`);
      const neg = (await stripe37.query(`SELECT stripe_activar_plan('evt_PruebaT037n', 'cs_PruebaT037n', $1::uuid, 'negocio', 'cus_PruebaT037', 'sub_PruebaT037n') r`, [LUPITA])).rows[0].r;
      const topes = await comoNegocio(app, LUPITA, async () => ({
        no351: (await app.query('SELECT plan_gastar_creditos($1::uuid, 351) r', [LUPITA])).rows[0].r,
        si350: (await app.query('SELECT plan_gastar_creditos($1::uuid, 350) r', [LUPITA])).rows[0].r,
      }));
      revisar('T037 (b) app_clientes no activa pruebas; "pro_recepcionista" ya no existe (PL422); Negocio activa con tope 350',
        negado(eAppPrueba) && /^PL422 /.test(eViejo) && neg === 'activado' && topes.no351 === false && topes.si350 === true,
        `${eAppPrueba || 'activó (mal)'} · ${eViejo || 'aceptó recepcionista (mal)'} · ${neg} · 351=${topes.no351} 350=${topes.si350}`);

      // Voz gratis: El Güero vuelve a Gratis (tras la baja); 8 pedidos de 30 s A LA VEZ, cada uno en su conexión.
      const carrera = await Promise.all(Array.from({ length: 8 }, () => vozComo(GUERO, 30)));
      const pasaron = carrera.filter((r) => r.permitido).length;
      const mio = (await dueno.query(`SELECT segundos FROM voz_consumo WHERE negocio_id = $1 AND dia = ${hoy}`, [GUERO])).rows[0]?.segundos;
      revisar('T037 (c) voz Gratis: 8 audios de 30 s a la vez → solo 6 pasan (3 min), sin carrera',
        pasaron === 6 && mio === 180 && carrera.filter((r) => !r.permitido).every((r) => r.motivo === 'tope_negocio'),
        `pasaron=${pasaron} · contados=${mio}s`);
      const lupita = await vozComo(LUPITA, 120);
      const lupita2 = await vozComo(LUPITA, 120);
      const veGuero = await comoNegocio(app, LUPITA, async () => (await app.query('SELECT count(*)::int c FROM voz_consumo WHERE negocio_id = $1', [GUERO])).rows[0].c);
      const eGlobal = await comoNegocio(app, LUPITA, () => intento(app, 'SELECT * FROM voz_consumo_global'));
      const eAjena = await comoNegocio(app, LUPITA, () => intento(app, 'SELECT * FROM voz_reservar($1::uuid, 10)', [GUERO]));
      revisar('T037 (d) voz: Lupita (Negocio) no tiene tope por negocio ni la frena El Güero; no ve lo ajeno ni lo global; ajeno → PL403',
        lupita.permitido && lupita2.permitido && lupita2.tope_hoy === null && veGuero === 0 && negado(eGlobal) && /^PL403 /.test(eAjena),
        `${lupita.permitido}/${lupita2.permitido} tope=${lupita2.tope_hoy} · ve de El Güero=${veGuero} · ${eGlobal || 'vio global (mal)'} · ${eAjena || 'reservó ajeno (mal)'}`);
      await dueno.query(`UPDATE voz_consumo_global SET segundos = 12800 WHERE dia = ${hoy}`);
      const g1 = await vozComo(LUPITA, 40);
      const g2 = await vozComo(LUPITA, 1);
      revisar('T037 (e) voz: tope global del día (12,840 s) frena también a los de paga',
        g1.permitido === true && g2.permitido === false && g2.motivo === 'tope_global', `${g1.motivo} · ${g2.motivo}`);
    } finally {
      await limpiar();
      for (const f of antesPlan) {
        const cols = Object.keys(f);
        await dueno.query(`INSERT INTO plan_negocio (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, cols.map((k) => f[k]));
      }
      for (const f of antesVoz) await dueno.query('INSERT INTO voz_consumo (negocio_id, dia, segundos) VALUES ($1, $2, $3)', [f.negocio_id, f.dia, f.segundos]);
      if (antesGlobal !== null) await dueno.query(`INSERT INTO voz_consumo_global (dia, segundos) VALUES (${hoy}, $1)`, [antesGlobal]);
      await stripe37.end();
      await dueno.end();
    }
  }

  // (d) negocio_publico sin sesión
  const pub =(await app.query('SELECT negocio_publico($1) j', ['el-guero-barberia'])).rows[0].j;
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

// T-015 (e) negocio en pausa (despublicado por nosotros) ---------------------------------
// Despublicar solo lo hace el dueño de la base. publicar_alta es SECURITY DEFINER y se amarra a app.negocio_id,
// así que llamarla aquí como dueño recorre el mismo código que desde la app. Todo con ROLLBACK.
{
  const dueno = await conectar(leerUrl('clientes-owner-dev'));
  try {
    await dueno.query('BEGIN');
    const n = (await dueno.query(
      "SELECT * FROM crear_negocio_alta('Prueba Pausa T015', 'prueba-pausa-t015', 'barbería', NULL, NULL)")).rows[0];
    await dueno.query("SELECT set_config('app.negocio_id', $1, true)", [n.negocio_id]);
    for (const [tipo, datos] of [
      ['persona', { nombre: 'Ana' }],
      ['servicio', { nombre: 'Corte', duracion_min: 30, precio_centavos: 15000 }],
      ['horario', { dias: [1, 2, 3], abre: '10:00', cierra: '18:00' }],
    ]) {
      await dueno.query(`INSERT INTO alta_dato (negocio_id, alta_id, tipo, datos, estado, origen)
        VALUES ($1, $2, $3, $4::jsonb, 'confirmado', 'formulario')`, [n.negocio_id, n.alta_id, tipo, JSON.stringify(datos)]);
    }
    const v = (await dueno.query("UPDATE alta SET paso = 'revision' WHERE id = $1 RETURNING version", [n.alta_id])).rows[0].version;
    const p1 = (await dueno.query('SELECT * FROM publicar_alta($1)', [v])).rows[0];
    await dueno.query('UPDATE negocio SET publicado_en = NULL WHERE id = $1', [n.negocio_id]); // en pausa
    const ePausa = await intento(dueno, 'SELECT * FROM publicar_alta($1)', [v + 1]);
    revisar('T015 (e) republicar un negocio en pausa es rechazado (AL423)', p1?.nuevo === true && /^AL423 /.test(ePausa),
      `primera: nuevo=${p1?.nuevo} · segunda: ${ePausa || 'publicó otra vez (mal)'}`);
    // Aunque alguien regresara el alta a revisión por debajo, publicado_en del alta lo delata.
    await dueno.query("UPDATE alta SET paso = 'revision' WHERE id = $1", [n.alta_id]);
    const v2 = (await dueno.query('SELECT version FROM alta WHERE id = $1', [n.alta_id])).rows[0].version;
    const eRegreso = await intento(dueno, 'SELECT * FROM publicar_alta($1)', [v2]);
    const personas = (await dueno.query('SELECT count(*)::int c FROM persona WHERE negocio_id = $1', [n.negocio_id])).rows[0].c;
    revisar('T015 (e) un alta ya publicada que vuelve a revisión no copia otra vez (AL423)',
      /^AL423 /.test(eRegreso) && personas === 1, `${eRegreso || 'publicó otra vez (mal)'} · personas=${personas}`);
  } finally {
    await dueno.query('ROLLBACK');
    await dueno.end();
  }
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
