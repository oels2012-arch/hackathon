/**
 * Cajón `alta/` — dueño: Diego (T-021). Alta platicada: el back de las herramientas del asistente (adr/0006; T-105 suma
 * avanzar, publicar con sí claro y confirmar_propuestas en bloque) y de
 * la pantalla del alta. El back NO usa IA para preguntar ni entender: qué falta y qué preguntar son reglas.
 * Rutas declaradas en apps/shared/src/rutas.ts (cajon: 'alta'); formas en apps/shared/src/alta.ts.
 *
 * - POST /alta es público: crea negocio (sin publicar) + alta + sesión del dueño (crear_negocio_alta, SECURITY DEFINER).
 * - Lo demás: `requiereSesion` + lotes por `porNegocio` (RLS). Cada escritura = UN lote que empieza con el candado de
 *   versión (alta_tomar_version): si voz y pantalla escriben a la vez, uno entra y el otro recibe 409 (R9).
 *   `version` es opcional: sin ella se usa la que se leyó al empezar la petición (el asistente de voz no la lleva).
 * - Publicar es una función SQL (publicar_alta): todo o nada, y una sola vez. El aviso a interno va en segundo plano.
 */
import { Hono, type Context } from 'hono';
import {
  AplicarPlantillaEntradaEsquema, ConfirmarPropuestasEntradaEsquema, DecidirPropuestasEntradaEsquema, ESQUEMA_DATO_ALTA, EmpezarAltaEntradaEsquema, GIROS,
  GuardarDatoEntradaEsquema, MoverAltaEntradaEsquema, PedirArchivoEntradaEsquema, PedirArchivoEsquema, PlantillaAplicadaEsquema,
  PublicadoAltaEsquema, PublicarConfirmadoEntradaEsquema, PublicarConfirmadoEsquema, RevisionAltaEsquema, SiguienteAltaEsquema, VolverAltaEntradaEsquema, ligaDe,
  type AvanceAlta, type DatoAlta,
} from '@deskathon/shared';
import {
  abrirSesion, enSegundoPlano, FalloApi, porNegocio, puertosDe, registrarEn, requiereSesion, sinSesion, validar, validarCuerpo,
  validarSalida, type Entorno,
} from '../base';
import { armarAvance, consultasAvance, errorDeAlta, escribir, exigirEnAlta, leerAvance } from './avance';
import { validarGuardarDato } from './guardar-dato';
import {
  MENSAJE_PIDE_CONFIRMACION, accionDe, datoDeGuardar, decidirPublicar, huellaDe, idsAConfirmar, pedirArchivo, resolverPersonas,
  responderCon, resumenDe, revisionDe,
} from './herramientas';
import { ErrorTransicionAlta, mover, type EventoAlta } from './pasos';
import { PLANTILLAS, aplicarPlantilla } from './plantillas';
import { siguientePregunta } from './pregunta';
import { normalizarTelefono } from './propuestas';
import { slugDe } from './slug';
import type { PasoAlta } from './tipos';
import { vocabularioPorGiro } from './vocabulario';

type Ctx = Context<Entorno>;
export const alta = new Hono<Entorno>();

// ── Ayudas ──────────────────────────────────────────────────────────────────────────────────────────────────────
const json = (x: unknown) => JSON.stringify(x);
const esGiro = (g: string): g is (typeof GIROS)[number] => (GIROS as readonly string[]).includes(g);

/** Giro como se guarda en la ficha (texto libre, como main: "Barbería") y el vocabulario que le toca (R28). */
function giroYVocabulario(giro: string | undefined) {
  const g = (giro ?? '').trim();
  if (esGiro(g)) return { giro: PLANTILLAS[g].giro_texto || 'Otro', vocabulario: PLANTILLAS[g].vocabulario };
  return { giro: g, vocabulario: vocabularioPorGiro(g) };
}

/** R8: transición inválida → 400 con mensaje claro. */
function moverOError(paso: PasoAlta, evento: EventoAlta): PasoAlta {
  try {
    return mover(paso, evento);
  } catch (e) {
    if (e instanceof ErrorTransicionAlta) throw new FalloApi('DATOS_INVALIDOS', { mensaje: e.message, campos: [{ campo: 'paso', mensaje: e.message }] });
    throw e;
  }
}

function faltaAlgo(mensaje: string, f: AvanceAlta['faltantes'], a?: AvanceAlta): FalloApi {
  // T-105: con el avance, el mensaje dice QUÉ falta con la misma pregunta que haría siguiente_pregunta (sirve a la voz).
  const p = a ? siguientePregunta(a, f) : null;
  return new FalloApi('DATOS_INVALIDOS', {
    mensaje: p ? `${mensaje.replace(/\.$/, '')}: ${p.pregunta}` : mensaje,
    campos: f.map((x) => ({ campo: `${x.paso}.${x.campo}`, mensaje: x.tipo === 'confirmar' ? 'Falta confirmarlo.' : 'Falta este dato.' })),
  });
}

const equipoDe = (a: AvanceAlta) =>
  a.datos.filter((d) => d.tipo === 'persona' && d.estado === 'confirmado').map((d) => String((d.datos as { nombre: unknown }).nombre));

// ── Empezar (público) ───────────────────────────────────────────────────────────────────────────────────────────

// R1, R2, R28: negocio sin publicar + alta + sesión del dueño, en un paso.
alta.post('/alta', async (c) => {
  const e = await validarCuerpo(c, EmpezarAltaEntradaEsquema);
  const { giro, vocabulario } = giroYVocabulario(e.giro);
  let negocioId: string;
  try {
    const [[fila] = []] = await sinSesion(c, (sql) => [
      sql`select * from crear_negocio_alta(${e.nombre}, ${slugDe(e.nombre)}, ${giro}, ${null}, ${json(vocabulario)}::jsonb)`,
    ]);
    negocioId = String(fila?.negocio_id ?? '');
  } catch (err) {
    throw errorDeAlta(err);
  }
  if (!negocioId) throw new FalloApi('INTERNO', { causa: 'crear_negocio_alta no devolvió fila' });
  await abrirSesion(c, negocioId);
  c.set('negocioId', negocioId);
  registrarEn(c, 'info', 'alta_creada', { negocio_id: negocioId, con_giro: Boolean(giro) });
  return c.json(await leerAvance(c), 201);
});

// ── Lectura ─────────────────────────────────────────────────────────────────────────────────────────────────────

// R5: el avance completo (voz y pantalla leen lo mismo).
alta.get('/alta', requiereSesion, async (c) => c.json(await leerAvance(c)));

// Herramienta siguiente_pregunta (R10, R15): regla fija, sin IA.
// T-105: con accion = publicar trae el resumen para leérselo al dueño y su huella (la herramienta publicar la exige).
alta.get('/alta/siguiente', requiereSesion, async (c) => {
  const a = await leerAvance(c);
  const f = a.faltantes[0] ?? null;
  const accion = accionDe(a);
  const rev = accion === 'publicar' ? revisionDe(a) : null;
  return c.json(validarSalida(SiguienteAltaEsquema, {
    version: a.version,
    paso: a.paso,
    accion,
    faltante: f,
    pregunta: f ? siguientePregunta(a, a.faltantes) : null,
    responder_con: responderCon(f, a),
    ...(rev ? { revision: { resumen: resumenDe(rev), huella: await huellaDe(rev) } } : {}),
  }));
});

// R24: resumen para revisar antes de publicar, con su huella (T-105: la misma que ve la voz en siguiente_pregunta).
alta.get('/alta/revision', requiereSesion, async (c) => {
  const rev = revisionDe(await leerAvance(c));
  return c.json(validarSalida(RevisionAltaEsquema, { ...rev, huella: await huellaDe(rev) }));
});

// ── Herramientas del asistente ─────────────────────────────────────────────────────────────────────────────────

// Herramienta guardar_dato (R14): valida y normaliza (regla pura) → alta_guardar en SQL (queda confirmado).
alta.post('/alta/datos', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, GuardarDatoEntradaEsquema);
  const r = validarGuardarDato(e.campo, e.valor);
  if (!r.ok) throw new FalloApi('DATOS_INVALIDOS', { mensaje: r.error, campos: [{ campo: 'valor', mensaje: r.error }] });
  const a = await leerAvance(c);
  exigirEnAlta(a);
  const { tipo, datos: crudos } = datoDeGuardar(r.campo, r.valor);
  const listos = resolverPersonas(tipo, crudos, equipoDe(a));
  if ('falta' in listos) {
    const mensaje = `"${listos.falta}" no está en tu equipo. Agrégalo primero.`;
    throw new FalloApi('DATOS_INVALIDOS', { mensaje, campos: [{ campo: 'valor', mensaje }] });
  }
  const origen = e.canal === 'voz' ? 'respuesta' : 'formulario';
  const { avance } = await escribir(c, e.version ?? a.version, (sql) => [
    sql`select alta_guardar(${tipo}, ${json(listos.datos)}::jsonb, ${origen}) as id`,
    ...(e.canal ? [sql`update alta set canal_ultimo = ${e.canal}`] : []),
  ]);
  registrarEn(c, 'info', 'alta_dato_guardado', { tipo, canal: e.canal ?? null });
  return c.json(avance);
});

// Herramienta aplicar_plantilla (R28): giro + vocabulario PROPUESTO (si el dueño no ha confirmado el suyo).
// Los servicios de ejemplo solo se devuelven para sugerirlos; no se guardan (no tapan lo que lea el Lector).
alta.post('/alta/plantilla', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, AplicarPlantillaEntradaEsquema);
  const p = aplicarPlantilla(e.giro);
  const a = await leerAvance(c);
  exigirEnAlta(a);
  const negocio = a.datos.find((d) => d.tipo === 'negocio' && d.estado === 'confirmado')?.datos as { giro?: unknown } | undefined;
  const giro = PLANTILLAS[e.giro].giro_texto || String(negocio?.giro ?? '') || 'Otro';
  const vocabulario = p.propuestas.find((x) => x.tipo === 'vocabulario')?.datos ?? {};
  const { avance } = await escribir(c, e.version ?? a.version, (sql) => [
    sql`select alta_guardar('negocio', ${json({ giro })}::jsonb, 'sistema') as id`,
    sql`update alta_dato set estado = 'descartado', cambiado = now()
         where tipo = 'vocabulario' and estado = 'propuesto'
           and not exists (select 1 from alta_dato x where x.tipo = 'vocabulario' and x.estado = 'confirmado')`,
    sql`insert into alta_dato (negocio_id, alta_id, tipo, datos, estado, origen, confianza)
        select a.negocio_id, a.id, 'vocabulario', ${json(vocabulario)}::jsonb, 'propuesto', 'sistema', 0.5 from alta a
         where not exists (select 1 from alta_dato x where x.tipo = 'vocabulario' and x.estado = 'confirmado')`,
  ]);
  return c.json(validarSalida(PlantillaAplicadaEsquema, {
    giro: p.giro,
    ejemplos: p.propuestas.filter((x) => x.tipo === 'servicio').map((x) => x.datos),
    textos: p.textos,
    avance,
  }));
});

// Herramienta pedir_archivo: qué decirle al dueño y adónde sube (POST /alta/archivos, cajón lector). No escribe.
alta.post('/alta/pedir-archivo', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, PedirArchivoEntradaEsquema);
  const a = await leerAvance(c);
  exigirEnAlta(a);
  return c.json(validarSalida(PedirArchivoEsquema, pedirArchivo(e.que, a)));
});

// ── Pantalla: confirmar propuestas y pasos ─────────────────────────────────────────────────────────────────────

// R23: confirmar, corregir (se combina con lo propuesto y se valida con su tipo) o descartar.
alta.post('/alta/propuestas', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, DecidirPropuestasEntradaEsquema);
  const a = await leerAvance(c);
  exigirEnAlta(a);
  const corregir: Record<string, unknown> = {};
  for (const x of e.corregir) {
    const d: DatoAlta | undefined = a.datos.find((y) => y.id === x.id && y.estado === 'propuesto');
    if (!d) throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'Ese dato ya no está por confirmar.', campos: [{ campo: 'corregir.id', mensaje: x.id }] });
    const junto: Record<string, unknown> = { ...d.datos, ...x.datos };
    if (d.tipo === 'cliente' && typeof junto.telefono === 'string') junto.telefono = normalizarTelefono(junto.telefono) ?? junto.telefono;
    corregir[x.id] = validar(ESQUEMA_DATO_ALTA[d.tipo], junto);
  }
  const { avance } = await escribir(c, e.version ?? a.version, (sql) => [
    sql`select alta_decidir(${e.confirmar}::uuid[], ${json(corregir)}::jsonb, ${e.descartar}::uuid[]) as n`,
  ]);
  return c.json(avance);
});

// Herramienta confirmar_propuestas (T-105): todo o una lista de ids en UNA llamada. Mismos candados que uno por uno:
// sesión + RLS, alta sin publicar, candado de versión y alta_decidir (que vuelve a revisar que cada id esté por confirmar).
alta.post('/alta/propuestas/confirmar', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, ConfirmarPropuestasEntradaEsquema);
  const a = await leerAvance(c);
  exigirEnAlta(a);
  const r = idsAConfirmar(e, a.datos);
  if ('error' in r) throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'Ese dato ya no está por confirmar.', campos: [{ campo: 'ids', mensaje: r.error }] });
  if (!r.ids.length) {
    if (e.version !== undefined && e.version !== a.version) throw new FalloApi('CONFLICTO', { mensaje: 'El avance cambió; vuelve a leerlo.' });
    return c.json(a); // nada por confirmar: no se escribe
  }
  const { avance } = await escribir(c, e.version ?? a.version, (sql) => [
    sql`select alta_decidir(${r.ids}::uuid[], '{}'::jsonb, '{}'::uuid[]) as n`,
  ]);
  registrarEn(c, 'info', 'alta_propuestas_confirmadas', { n: r.ids.length, todas: e.todas === true });
  return c.json(avance);
});

// R6–R8: avanzar solo si al paso no le falta nada; saltar solo clientes; volver solo hacia atrás.
alta.post('/alta/avanzar', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, MoverAltaEntradaEsquema);
  const a = await leerAvance(c);
  const destino = moverOError(a.paso, { tipo: 'avanzar' });
  if (a.faltantes.length) throw faltaAlgo('Todavía falta algo en este paso.', a.faltantes, a);
  const { avance } = await escribir(c, e.version ?? a.version, (sql) => [sql`update alta set paso = ${destino} where paso = ${a.paso}`]);
  return c.json(avance);
});

alta.post('/alta/saltar', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, MoverAltaEntradaEsquema);
  const a = await leerAvance(c);
  const destino = moverOError(a.paso, { tipo: 'saltar' });
  const { avance } = await escribir(c, e.version ?? a.version, (sql) => [
    sql`update alta set paso = ${destino}, clientes_saltado = true where paso = ${a.paso}`,
  ]);
  return c.json(avance);
});

alta.post('/alta/volver', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, VolverAltaEntradaEsquema);
  const a = await leerAvance(c);
  const destino = moverOError(a.paso, { tipo: 'volver', paso: e.paso });
  const { avance } = await escribir(c, e.version ?? a.version, (sql) => [sql`update alta set paso = ${destino} where paso = ${a.paso}`]);
  return c.json(avance);
});

// ── Publicar (R25–R27) ──────────────────────────────────────────────────────────────────────────────────────────
interface FilaPublicada { negocio_id: string; slug: string; nombre: string; giro: string; nuevo: boolean }

/** publicar_alta (todo o nada, una sola vez) + aviso a interno en segundo plano. La usan la pantalla y la herramienta. */
async function publicarYa(c: Ctx, version: number) {
  // publicar_alta revisa la versión, copia todo en esta transacción y, si ya estaba publicado, devuelve lo mismo.
  let filas;
  try {
    filas = await porNegocio(c, (sql) => [sql`select * from publicar_alta(${version})`, ...consultasAvance(sql)]);
  } catch (err) {
    throw errorDeAlta(err);
  }
  const fila = filas[0]?.[0] as FilaPublicada | undefined;
  if (!fila) throw new FalloApi('INTERNO', { causa: 'publicar_alta no devolvió fila' });
  if (fila.nuevo) {
    registrarEn(c, 'info', 'alta_publicada', { negocio_id: fila.negocio_id });
    // R26: sin hacer esperar al dueño; si falla, enSegundoPlano lo registra con el rastreo y el negocio sigue publicado.
    const negocio = { slug: fila.slug, nombre: fila.nombre, giro: fila.giro };
    enSegundoPlano(c, 'aviso_negocio_nuevo', () =>
      puertosDe(c).avisoInterno.avisar({ tipo: 'negocio_nuevo', negocio_id: fila.negocio_id, datos: { negocio } }));
  }
  return { nuevo: Boolean(fila.nuevo), slug: fila.slug, liga: ligaDe(fila.slug), avance: armarAvance(filas) };
}

/** Antes de publicar: solo desde revisión y sin nada pendiente (si ya está publicado, se deja pasar: no duplica). */
function exigirListoParaPublicar(a: AvanceAlta): void {
  if (a.paso === 'publicado') return;
  moverOError(a.paso, { tipo: 'publicar' });
  if (a.faltantes.length) throw faltaAlgo('Todavía falta algo antes de publicar.', a.faltantes, a);
}

// Pantalla: el botón "Sí, publicar" es el sí explícito (R16).
alta.post('/alta/publicar', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, MoverAltaEntradaEsquema);
  const a = await leerAvance(c);
  exigirListoParaPublicar(a);
  const { nuevo: _nuevo, ...pub } = await publicarYa(c, e.version ?? a.version);
  return c.json(validarSalida(PublicadoAltaEsquema, pub));
});

// Herramienta publicar (T-105): solo con `confirmacion: "si"` exacto + la huella del resumen vigente. Si no, NO publica y
// regresa `pide_confirmacion` con el resumen para leerlo. Nunca se interpreta texto de los datos ni de otros campos.
alta.post('/alta/publicar/confirmado', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, PublicarConfirmadoEntradaEsquema);
  const a = await leerAvance(c);
  exigirListoParaPublicar(a);
  if (a.paso !== 'publicado') {
    const rev = revisionDe(a);
    const huella = await huellaDe(rev);
    const decision = decidirPublicar(e, huella);
    if (decision !== 'ok') {
      registrarEn(c, 'info', 'alta_publicar_pide_confirmacion', { motivo: decision });
      return c.json(validarSalida(PublicarConfirmadoEsquema, {
        estado: 'pide_confirmacion', mensaje: MENSAJE_PIDE_CONFIRMACION[decision], resumen: resumenDe(rev), huella,
      }));
    }
  }
  const pub = await publicarYa(c, e.version ?? a.version);
  return c.json(validarSalida(PublicarConfirmadoEsquema, { estado: 'publicado', ...pub }));
});
