/**
 * Cajón `llenahuecos/` — dueño: Diego (T-040). Lista de espera y ofertas para huecos liberados. Sin IA (adr/0006).
 * Rutas declaradas en apps/shared/src/rutas.ts (cajon: 'llenahuecos'); formas en apps/shared/src/llenahuecos.ts.
 *
 * - Público (sin sesión): SOLO por funciones SECURITY DEFINER de 0401, con `sinSesion`.
 * - Del dueño: `requiereSesion` + `porNegocio` (el RLS aísla aunque el SQL no filtre por negocio).
 * - Cada petición es UN lote (o lectura + UN lote de escritura); los cambios de estado son
 *   `UPDATE … WHERE estado = <esperado>`: dos clics no avanzan dos veces.
 * - El agente propone, el dueño decide: lo único que le escribe al cliente es "avisar".
 */
import { Hono, type Context } from 'hono';
import {
  AnotadoEsquema, AnotarListaEsperaEntradaEsquema, AvisosHuecosEsquema, IdEsquema, ListaEsperaEsquema,
  OfertaPublicaEsquema, OfertaRespondidaEsquema, QuitadoEsquema, QuitarListaEsperaEntradaEsquema,
  ResponderOfertaEntradaEsquema, RespuestaAccionAvisoEsquema, SlugEsquema, type AnotarListaEsperaEntrada,
  type AvisoHueco,
} from '@deskathon/shared';
import {
  contactoDemo, enSegundoPlano, esSesionDemo, FalloApi, porNegocio, puertosDe, registrarEn, requiereSesion, sinSesion, validar, validarCuerpo,
  validarSalida, type Entorno, type Fila, type SqlTx,
} from '../base';
import { aAvisos, leerAvisos, leerNoOfrecidos, ligaDemo, proponerPara, proponerSiguiente, vencer } from './flujo';
import { leerPlanLista } from './plan';
import { alCrear } from '../reservas/eventos';

type Ctx = Context<Entorno>;
const TOKEN = /^[A-Za-z0-9_-]{1,200}$/;
const iso = (v: unknown) => new Date(v as string | Date).toISOString();
/** Avisos de las últimas 12 h hacia adelante. */
const HORAS_ATRAS_MS = 12 * 3600 * 1000;

export const llenahuecos = new Hono<Entorno>();

// ── Ayudas ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** SQLSTATE de anotar_lista_espera → error en español. */
function errorDeLista(e: unknown): unknown {
  switch ((e as { code?: unknown } | null)?.code) {
    case 'RS404': return new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese negocio no existe.' });
    case 'RS001': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Ese servicio no es de este negocio.' });
    case 'RS002': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Esa persona no hace ese servicio.' });
    case 'RS005': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Revisa el nombre y el teléfono (10 dígitos).' });
    case 'RS006': return new FalloApi('DATOS_INVALIDOS', { mensaje: 'Revisa los días y la franja de horas.' });
    case 'RS007': return new FalloApi('CONFLICTO', { mensaje: 'Ese teléfono ya está registrado con otro nombre. Usa el nombre con el que te registraste.' });
    default: return e;
  }
}

/** 0807: en el negocio de ejemplo, un teléfono ajeno con otro nombre falla (RS007) sin decir de quién es. */
function revisarTelefono(sql: SqlTx, slug: string | null, e: AnotarListaEsperaEntrada) {
  return sql`select demo_revisar_telefono(coalesce(${slug}::text, (select n.slug from negocio n)), ${e.nombre}, ${e.telefono})`;
}

/** `slug` null = el negocio de la sesión (dueño, por RLS). */
function anotar(sql: SqlTx, slug: string | null, e: AnotarListaEsperaEntrada) {
  return sql`select anotar_lista_espera(coalesce(${slug}::text, (select n.slug from negocio n)), ${e.servicio_id}::uuid,
    ${e.persona_id}::uuid, ${e.dias_semana}::int[], ${e.hora_desde}::time, ${e.hora_hasta}::time, ${e.hasta_fecha}::date,
    ${e.nombre}, ${e.telefono}) as id`;
}

function tokenDe(c: Ctx): string {
  const t = c.req.param('token') ?? '';
  if (!TOKEN.test(t)) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa liga no es válida.' });
  return t;
}

const diaLocal = (d: Date, zona: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(d);
const NO_EXISTE_AVISO = 'Ese aviso no existe.';
const noSePuede = (estado: string) => new FalloApi('CONFLICTO', { mensaje: `Ese aviso ya está "${estado}"; no se puede hacer eso.` });

// ── Públicas ────────────────────────────────────────────────────────────────────────────────────────────────────

// R1: anotarse en la lista de espera desde la página de reservas.
llenahuecos.post('/negocios/:slug/lista-espera', async (c) => {
  const slug = SlugEsquema.safeParse(c.req.param('slug'));
  if (!slug.success) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Ese negocio no existe.' });
  const e = await validarCuerpo(c, AnotarListaEsperaEntradaEsquema);
  let filas: Fila[][];
  try {
    filas = await sinSesion(c, (sql) => [revisarTelefono(sql, slug.data, e), anotar(sql, slug.data, e)]);
  } catch (err) {
    throw errorDeLista(err);
  }
  return c.json(validarSalida(AnotadoEsquema, { ok: true, id: filas[1]?.[0]?.id }), 201);
});

// R21: la liga del candidato muestra solo su oferta (vence al leer si el hueco ya empezó).
llenahuecos.get('/ofertas/:token', async (c) => {
  const token = tokenDe(c);
  const [[f] = []] = await sinSesion(c, (sql) => [sql`select oferta_publica(${token}) as j`]);
  const j = f?.j as Record<string, unknown> | null | undefined;
  if (!j) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa liga no es válida.' });
  return c.json(validarSalida(OfertaPublicaEsquema, { ...j, inicio: iso(j.inicio), fin: iso(j.fin) }));
});

// R16–R18: acepta (se crea la cita con las reglas de T-020, origen llenahuecos) o rechaza (se propone al siguiente).
llenahuecos.post('/ofertas/:token', async (c) => {
  const token = tokenDe(c);
  const { acepta } = await validarCuerpo(c, ResponderOfertaEntradaEsquema);
  const [[f] = []] = await sinSesion(c, (sql) => [sql`select * from responder_oferta(${token}, ${acepta})`]);
  switch (f?.resultado) {
    case 'aceptada': {
      const negocio = String(f.negocio_id);
      const datos = {
        hueco_id: f.hueco_id, cita_id: f.cita_id, servicio_id: f.servicio_id,
        monto_centavos: Number(f.precio_centavos ?? 0), moneda: String(f.moneda ?? 'MXN'),
        ocurrio_en: puertosDe(c).reloj.ahora().toISOString(),
        dia: diaLocal(new Date(f.inicio as string), String(f.zona_horaria)), // la venta cuenta el día de la cita
        // Sin `rastreo` ni nada fuera del contrato: el emisor real tiraría el aviso (T-090). El rastreo va en el log.
      };
      registrarEn(c, 'info', 'llenahuecos_aceptada', { hueco_id: f.hueco_id, cita_id: f.cita_id });
      // La cita de quien aceptó también es una cita creada (citas_creadas en interno); el hueco llenado lleva el dinero recuperado.
      enSegundoPlano(c, 'alCrear', () => alCrear(c, {
        cita_id: String(f.cita_id), negocio_id: negocio, servicio_id: String(f.servicio_id), precio_centavos: Number(f.precio_centavos ?? 0), zona: String(f.zona_horaria),
      }));
      enSegundoPlano(c, 'hueco_llenado', () => puertosDe(c).avisoInterno.avisar({ tipo: 'hueco_llenado', negocio_id: negocio, datos }));
      return c.json(validarSalida(OfertaRespondidaEsquema, { ok: true, estado: 'aceptada' }));
    }
    case 'rechazada': {
      const negocio = String(f.negocio_id), hueco = String(f.hueco_id);
      enSegundoPlano(c, 'llenahuecos_siguiente', () => proponerSiguiente(c, negocio, hueco));
      return c.json(validarSalida(OfertaRespondidaEsquema, { ok: true, estado: 'rechazada' }));
    }
    case 'perdida': throw new FalloApi('CONFLICTO', { mensaje: 'Esa hora ya se ocupó. Gracias por responder.' });
    case 'vencida': throw new FalloApi('CONFLICTO', { mensaje: 'Esta oferta ya venció.' });
    case 'ya_respondida': throw new FalloApi('CONFLICTO', { mensaje: 'Esta oferta ya se respondió.' });
    default: throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa liga no es válida.' });
  }
});

// ── Del dueño ───────────────────────────────────────────────────────────────────────────────────────────────────

// R12: avisos para el panel. Un lote: vencer + leer. T-111: sin lista automática (Gratis o plan ilegible) también
// van los huecos que no se ofrecieron por plan (`no_ofrecido_por_plan`), para que el panel pinte el candado.
llenahuecos.get('/llenahuecos/avisos', requiereSesion, async (c) => {
  const ahora = puertosDe(c).reloj.ahora();
  const desde = new Date(ahora.getTime() - HORAS_ATRAS_MS);
  const plan = await leerPlanLista(c, c.get('negocioId'));
  const filas = await porNegocio(c, (sql) => [
    ...vencer(sql, ahora),
    leerAvisos(sql, { desde }),
    ...(plan.automatica ? [] : [leerNoOfrecidos(sql, { desde, planDesde: plan.desde })]),
  ]);
  const avisos = aAvisos(filas[2] ?? []);
  if (plan.automatica) return c.json(validarSalida(AvisosHuecosEsquema, { avisos }));
  const no_ofrecido_por_plan = (filas[3] ?? []).map((f) => ({ inicio: iso(f.inicio), fin: iso(f.fin), persona: String(f.persona) }));
  return c.json(validarSalida(AvisosHuecosEsquema, { avisos, no_ofrecido_por_plan }));
});

const ACCIONES = ['avisar', 'otro', 'dejar-libre'] as const;
type Accion = (typeof ACCIONES)[number];
const NUEVO_TOKEN = "replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')";

/** R13: "sí, avísale". Un lote (vencer + propuesta→enviada con token nuevo + leer); el mensaje sale SOLO si cambió. */
async function avisar(c: Ctx, id: string) {
  const filas = await porNegocio(c, (sql) => [
    ...vencer(sql, puertosDe(c).reloj.ahora()),
    sql`update oferta o set estado = 'enviada', cambiado = now(), token = ${sql.unsafe(NUEVO_TOKEN)}
          from lista_espera l join cliente k on k.id = l.cliente_id
         where o.id = ${id} and o.estado = 'propuesta' and l.id = o.lista_espera_id
        returning o.token, o.texto_cliente, k.telefono`,
    leerAvisos(sql, { id }),
  ]);
  const [aviso] = aAvisos(filas[3] ?? []);
  if (!aviso) throw new FalloApi('NO_ENCONTRADO', { mensaje: NO_EXISTE_AVISO });
  const hecho = filas[2]?.[0];
  if (!hecho) throw noSePuede(aviso.estado);
  const deshacer = () => porNegocio(c, (sql) => [
    sql`update oferta set estado = 'propuesta', token = null, cambiado = now() where id = ${id} and estado = 'enviada'`,
  ]);
  if (!hecho.telefono) {
    await deshacer();
    throw new FalloApi('DATOS_INVALIDOS', { mensaje: 'Ese cliente no tiene teléfono.' });
  }
  try {
    // Sin WhatsApp real en el hackathon: en la nube va el envío de demo (no manda nada, solo lo anota en el log sin
    // datos personales; base/puertos.ts mensajesDemo); en pruebas, el puerto simulado. La liga se muestra en el panel.
    await puertosDe(c).mensajes.enviar({ a: String(hecho.telefono), texto: `${hecho.texto_cliente} ${ligaDemo(String(hecho.token))}`, canal: 'whatsapp' });
  } catch (e) {
    await deshacer(); // no queda "enviada" sin mensaje: el dueño puede volver a intentar
    throw e;
  }
  registrarEn(c, 'info', 'llenahuecos_avisado', { oferta_id: id });
  return { aviso };
}

/** R14: saltar a este candidato y proponer al siguiente (lectura → decide en TS → un lote de escritura). */
async function otro(c: Ctx, negocioId: string, id: string) {
  const [, , [o] = []] = await porNegocio(c, (sql) => [
    ...vencer(sql, puertosDe(c).reloj.ahora()),
    sql`select o.estado, h.cita_cancelada_id from oferta o join hueco h on h.id = o.hueco_id where o.id = ${id}`,
  ]);
  if (!o) throw new FalloApi('NO_ENCONTRADO', { mensaje: NO_EXISTE_AVISO });
  if (o.estado !== 'propuesta') throw noSePuede(String(o.estado));
  const r = await proponerPara(c, negocioId, String(o.cita_cancelada_id), {
    antes: (sql) => [sql`update oferta set estado = 'saltada', cambiado = now() where id = ${id} and estado = 'propuesta' returning id`],
    despues: (sql) => [leerAvisos(sql, { huecoDe: id })],
  });
  const avisos = aAvisos(r.despues[0] ?? []);
  const aviso = avisos.find((x) => x.id === id);
  if (!aviso) throw new FalloApi('NO_ENCONTRADO', { mensaje: NO_EXISTE_AVISO });
  if (!r.antes[0]?.length) throw noSePuede(aviso.estado);
  const siguiente = avisos.find((x) => x.id !== id && x.estado === 'propuesta') ?? null;
  return { aviso, siguiente };
}

/** R15: dejar el hueco libre. Un lote: propuesta→descartada y el hueco se cierra. */
async function dejarLibre(c: Ctx, id: string) {
  const filas = await porNegocio(c, (sql) => [
    ...vencer(sql, puertosDe(c).reloj.ahora()),
    sql`update oferta set estado = 'descartada', cambiado = now() where id = ${id} and estado = 'propuesta' returning id`,
    sql`update hueco set estado = 'cerrado', cambiado = now()
         where id = (select hueco_id from oferta where id = ${id} and estado = 'descartada') and estado = 'con_candidatos'`,
    leerAvisos(sql, { id }),
  ]);
  const [aviso] = aAvisos(filas[4] ?? []);
  if (!aviso) throw new FalloApi('NO_ENCONTRADO', { mensaje: NO_EXISTE_AVISO });
  if (!filas[2]?.length) throw noSePuede(aviso.estado);
  return { aviso };
}

llenahuecos.post('/llenahuecos/ofertas/:id/:accion', requiereSesion, async (c) => {
  const accion = c.req.param('accion') as Accion;
  if (!ACCIONES.includes(accion)) throw new FalloApi('NO_ENCONTRADO');
  const id = IdEsquema.safeParse(c.req.param('id'));
  if (!id.success) throw new FalloApi('NO_ENCONTRADO', { mensaje: NO_EXISTE_AVISO });
  let salida: { aviso: AvisoHueco; siguiente?: AvisoHueco | null };
  if (accion === 'avisar') salida = await avisar(c, id.data);
  else if (accion === 'otro') salida = await otro(c, c.get('negocioId'), id.data);
  else salida = await dejarLibre(c, id.data);
  return c.json(validarSalida(RespuestaAccionAvisoEsquema, salida));
});

// R2, R3: lista de espera activa (las vencidas por fecha se marcan al leer, en el mismo lote).
llenahuecos.get('/lista-espera', requiereSesion, async (c) => {
  const ahora = puertosDe(c).reloj.ahora().toISOString();
  const [, filas = []] = await porNegocio(c, (sql) => [
    sql`update lista_espera l set estado = 'vencida'
         where l.estado = 'activa' and l.hasta_fecha < (select (${ahora}::timestamptz at time zone n.zona_horaria)::date from negocio n)`,
    sql`select l.id, l.dias_semana, to_char(l.hora_desde, 'HH24:MI') as hora_desde, to_char(l.hora_hasta, 'HH24:MI') as hora_hasta,
               l.hasta_fecha::text as hasta_fecha, l.estado, l.creado,
               k.id as k_id, k.nombre as k_nombre, k.telefono as k_tel, s.id as s_id, s.nombre as s_nombre,
               p.id as p_id, p.nombre as p_nombre
          from lista_espera l
          join cliente k  on k.id = l.cliente_id
          join servicio s on s.id = l.servicio_id
          left join persona p on p.id = l.persona_id
         where l.estado = 'activa'
         order by l.creado, l.id`,
  ]);
  const demo = await esSesionDemo(c); // la sesión de demostración no recibe teléfonos
  return c.json(validarSalida(ListaEsperaEsquema, {
    lista: filas.map((f) => ({
      id: f.id, dias_semana: (f.dias_semana as unknown[]).map(Number), hora_desde: f.hora_desde, hora_hasta: f.hora_hasta,
      hasta_fecha: f.hasta_fecha ?? null, estado: f.estado, creado: iso(f.creado),
      cliente: { id: f.k_id, nombre: f.k_nombre, telefono: contactoDemo(demo, f.k_tel) },
      servicio: { id: f.s_id, nombre: f.s_nombre },
      persona: f.p_id ? { id: f.p_id, nombre: f.p_nombre } : null,
    })),
  }));
});

// El dueño anota a alguien (mismas reglas que la página pública; su negocio debe estar publicado).
llenahuecos.post('/lista-espera', requiereSesion, async (c) => {
  const e = await validarCuerpo(c, AnotarListaEsperaEntradaEsquema);
  let filas: Fila[][];
  try {
    filas = await porNegocio(c, (sql) => [revisarTelefono(sql, null, e), anotar(sql, null, e)]);
  } catch (err) {
    throw errorDeLista(err);
  }
  return c.json(validarSalida(AnotadoEsquema, { ok: true, id: filas[1]?.[0]?.id }), 201);
});

llenahuecos.delete('/lista-espera', requiereSesion, async (c) => {
  const { id } = validar(QuitarListaEsperaEntradaEsquema, c.req.query());
  const [quitada = [], existe = []] = await porNegocio(c, (sql) => [
    sql`update lista_espera set estado = 'retirada' where id = ${id} and estado = 'activa' returning id`,
    sql`select 1 from lista_espera where id = ${id}`,
  ]);
  if (!existe.length) throw new FalloApi('NO_ENCONTRADO', { mensaje: 'Esa persona no está en la lista.' });
  if (!quitada.length) throw new FalloApi('CONFLICTO', { mensaje: 'Esa persona ya no estaba activa en la lista.' });
  return c.json(validarSalida(QuitadoEsquema, { ok: true }));
});
