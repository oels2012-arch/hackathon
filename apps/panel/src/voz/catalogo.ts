/**
 * Voz gratis · paso 2: el catálogo. Cada intención (= id de escena) tiene reglas con peso.
 * Las reglas se aplican a la frase ya normalizada y "etiquetada":
 *   @c0 = un cliente · @p0 = una persona del equipo · @s0 = un servicio · @h0 = una hora · @m0 = un monto
 *   y las palabras del giro ya vienen cambiadas a genéricas (lugar, persona, cliente, servicio).
 * Gana la intención con más puntos (mínimo UMBRAL). Sin palabras de un giro aquí (R2): salen del vocabulario.
 */

export const INTENCIONES = [
  'hoy.resumen', 'hoy.lugares', 'hoy.siguiente',
  'citas.semana', 'citas.dia', 'citas.agendar', 'citas.reagendar', 'citas.cancelaciones', 'citas.espera',
  'clientes.todos', 'clientes.nuevos', 'clientes.frecuentes', 'clientes.ficha',
  'ventas.dia', 'ventas.persona', 'ventas.servicio', 'ventas.registrar',
  'equipo.ocupacion', 'equipo.horarios',
  'config.inicio',
] as const;
export type IdIntencion = (typeof INTENCIONES)[number];

export const UMBRAL = 3;

/**
 * "¿Qué clientes no han regresado?" usa la escena de frecuentes, pero NO pregunta por el más fiel:
 * pregunta por los que dejaron de venir. Estas frases marcan la intención como "perdidos".
 */
export const PERDIDOS = /\bno (?:ha|han) (?:venido|vuelto|regresado)\b|\b(?:dejaron|dejo) de venir\b|\bhace (?:mucho|un mes|rato|tiempo) que no\b|\b(?:perdidos|se perdieron|se fueron)\b|\bquien(?:es)? (?:casi )?no (?:viene|vienen)\b|\bya no (?:vienen|regresan|vuelven)\b/;

type Regla = [RegExp, number];

const CITA = '(?:citas?|turnos?|reservas?|reservaciones?|chambas?|trabajos?|pendientes)';
const DIA_SEM = '(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)';
const P = '@p\\d+';
const C = '@c\\d+';
const S = '@s\\d+';
const H = '@h\\d+';
const M = '@m\\d+';
const r = (s: string) => new RegExp(s);

export const REGLAS: Record<IdIntencion, Regla[]> = {
  'hoy.resumen': [
    [r(`\\bcomo (?:vamos|voy|estamos|ando|andamos|va el dia|va la cosa|va todo)\\b`), 4],
    [r(`\\bcomo (?:esta|viene|pinta|se ve) (?:el dia|hoy|mi dia)\\b`), 4],
    [r(`\\bcuant[oa]s ${CITA} (?:tengo|tenemos|hay|tuve|tuvimos|van|llevo|llevamos)?\\s?(?:para )?(?:el dia de )?hoy\\b`), 5],
    [r(`\\bcuant[oa]s (?:clientes|gente|personas) (?:atendi|atendimos|vinieron|tuve|tuvimos|tengo|hay|van|llevo|llevamos) (?:para )?hoy\\b`), 5],
    [r(`\\bcuant[oa]s (?:vinieron|han venido|atendi|atendimos|he atendido|hemos atendido|llevo|llevamos|van)\\b`), 3],
    [r(`\\b${CITA} de hoy\\b`), 3],
    [r(`\\bresumen\\b`), 4],
    [r(`\\bque (?:tengo|tenemos|hay) (?:para )?hoy\\b`), 4],
    [r(`\\bpor atender\\b`), 3],
    // Pendiente 9 · "¿qué citas me quedan?", "¿cuántos me faltan?", "¿quién viene hoy?": la agenda de hoy (no la utilidad).
    [r(`\\b${CITA} (?:me|nos) (?:quedan|faltan)\\b|\\b(?:me|nos) (?:quedan|faltan) (?:por atender|${CITA})\\b`), 5],
    [r(`\\b(?:me|nos) (?:quedan|faltan)\\b`), 1],
    [r(`\\bquien(?:es)? (?:viene|vienen|tengo|me toca|nos toca)(?: (?:hoy|el dia de hoy))?$`), 4],
    [r(`\\b(?:cuanto|que tanto) (?:llevo|llevamos|he|hemos) (?:vendido|ganado|sacado|hecho|cobrado)\\b`), 3],
    [r(`\\b(?:vendi|vendimos|gane|ganamos|saque|sacamos|cobre|cobramos|llevo|llevamos)\\b.*\\bhoy\\b`), 3],
    [r(`\\bhoy\\b`), 1],
    [r(`\\b(?:semana|mes|ayer|${DIA_SEM}|manana)\\b`), -4],
    [r(`${P}|\\bque persona\\b`), -3],
  ],
  'hoy.lugares': [
    [r(`\\blugar(?:es)?\\b`), 2],
    [r(`\\b(?:ocupad[oa]s?|desocupad[oa]s?|se desocupa|se libera|disponibles?)\\b`), 2],
    [r(`\\bquien se (?:desocupa|libera|desocupara)\\b`), 4],
    [r(`\\bquien (?:esta|anda|queda|sigue) (?:libre|desocupad[oa]|disponible|sin nadie)\\b`), 4],
    [r(`\\bquien esta (?:atendiendo|trabajando|chambeando|ocupad[oa])\\b`), 4],
    [r(`\\bcuant[oa]s lugar`), 3],
    [r(`\\bhuecos?\\b|\\bespacios? libres?\\b`), 3],
    [r(`\\b(?:ahorita|ahora mismo|en este momento|ya mismo)\\b`), 1],
    [r(`\\blibres?\\b`), 1],
    [r(`\\b(?:manana|${DIA_SEM}|semana|${H})\\b`), -3],
    [r(`\\b(?:lugares|mapa de lugares)\\b.*\\b(?:configur|edita|cambia)`), -4],
    [r(`\\bse libero\\b`), -2],
  ],
  'hoy.siguiente': [
    [r(`\\bquien sigue\\b`), 5],
    [r(`\\b(?:a quien|quien) le toca\\b`), 5],
    [r(`\\bque sigue\\b`), 4],
    [r(`\\b(?:la |el )?(?:siguiente|proxim[oa])(?! (?:semana|mes|${DIA_SEM}))\\b`), 3],
    [r(`\\bquien viene (?:ahora|despues|luego|en un rato)\\b`), 4],
    [r(`\\bya (?:llego|vino|esta aqui)\\b`), 3],
    [r(`\\bsigue\\b`), 1],
    [r(`\\b(?:que|quien) (?:es )?(?:lo|el|la) que sigue\\b`), 2],
  ],
  'citas.semana': [
    [r(`\\bcalendario\\b`), 4],
    [r(`\\b(?:esta|la|toda la|mi|proxima|siguiente) semana\\b|\\bsemana (?:que entra|que viene|proxima)\\b`), 2],
    [r(`\\b${CITA}\\b|\\bagenda\\b|\\b(?:tengo|hay|tenemos)\\b`), 1],
    [r(`\\bque dia (?:tengo|hay|tenemos) mas (?:${CITA}|gente|clientes|trabajo)\\b`), 5],
    [r(`\\bque dia (?:esta|viene|va) mas (?:llen|cargad|ocupad|apretad)`), 5],
    [r(`\\bdia mas (?:llen|cargad|ocupad|apretad)`), 3],
    [r(`\\bque (?:tengo|hay|tenemos) (?:el |este |para el |pal )?(?:proximo |otro )?${DIA_SEM}\\b`), 4],
    [r(`\\bcomo (?:viene|esta|pinta|va|se ve) (?:la|mi|esta|la proxima) semana\\b`), 4],
    [r(`\\b(?:vend|gan[eao]|venta|ingres|cobr|nuev[oa]s|frecuent|lista de espera|cancel)`), -4],
    [r(`${P}`), -2],
  ],
  'citas.dia': [
    [r(`\\b(?:la|mi|su|tu) agenda\\b`), 2],
    [r(`\\bagenda (?:de|del|para) (?:hoy|manana|pasado manana|el dia|${DIA_SEM}|${P})\\b`), 3],
    [r(`\\bque (?:tiene|trae|le toca a) ${P}\\b`), 5],
    [r(`\\b(?:a quien|a cuantos) (?:atiende|le toca a|tiene) ${P}\\b`), 5],
    [r(`\\b${CITA} (?:de|del|para) (?:manana|pasado manana|ayer)\\b`), 4],
    [r(`\\bcuant[oa]s ${CITA} (?:tengo|hay|tenemos|tuve|tuvimos)? ?(?:para )?(?:manana|pasado manana|ayer)\\b`), 4],
    [r(`\\bque (?:tengo|hay|tenemos|tuve) (?:para )?(?:manana|pasado manana|ayer)\\b`), 4],
    [r(`\\bcuant[oa]s ${CITA} (?:tiene|trae|lleva) ${P}\\b`), 4],
    [r(`\\bagenda del dia\\b`), 4],
    [r(`\\bquien(?:es)? (?:viene|vienen) (?:manana|pasado manana|el ${DIA_SEM}|este ${DIA_SEM}|el proximo ${DIA_SEM})\\b`), 5],
    [r(`\\b(?:huecos?|espacios?|lugares?) (?:libres? )?(?:para |el |de )?(?:manana|pasado manana|${DIA_SEM})\\b|\\b(?:manana|pasado manana|${DIA_SEM}) .*\\b(?:huecos?|espacios? libres?)\\b`), 5],
    [r(`\\bsemana\\b`), -3],
    [r(`\\bagenda(?:le|me|lo|la)? (?:a |un |una |@c)`), -5],
    [r(`\\bcomo (?:va|anda|esta) ${P}`), -3],
  ],
  'citas.agendar': [
    [r(`\\bagenda(?:le|me|lo|la|les)\\b`), 5],
    [r(`\\bagenda (?:a |un |una |para |${C}|${S}|cita)`), 5],
    [r(`\\b(?:agendar|reserva(?:le|me|r)?|aparta(?:le|me|r)?|separa(?:le|me|r)?|programa(?:le|me))\\b`), 4],
    [r(`\\b(?:haz|hazme|hazle|pon|ponme|ponle|mete|meteme|metele|dale|dame|crea|creale|abre|abrele) (?:una |un |otra |otro )?(?:cita|${S}|espacio|lugar)\\b`), 5],
    [r(`\\b(?:nueva cita|cita nueva|otra cita)\\b`), 4],
    [r(`\\b(?:mete(?:le|me)?|pon(?:le|me)?) a ${C}`), 3],
    [r(`\\b(?:quiere|quiero|necesita) (?:una )?cita\\b`), 4],
    [r(`\\b(?:anota|apunta)(?:le|me|lo|la)? .*${H}`), 3],
    [r(`\\b(?:anota|apunta)(?:le|me|lo|la)? .*\\b(?:manana|pasado manana|${DIA_SEM})\\b`), 2],
    [r(`${H}`), 1],
    [r(`\\bcon ${P}\\b`), 1],
    [r(`\\b(?:mueve|cambia|pasa(?:la|le|lo)|recorre|reagenda|cancel|quita|borra|que tiene|cuant)`), -4],
  ],
  'citas.reagendar': [
    [r(`\\b(?:mueve(?:le|la|lo|las)?|muevela|muevan|recorre(?:le|la|lo)?|reagenda(?:le|la|lo|r)?|reprograma(?:le|la|lo|r)?|adelanta(?:le|la|lo)?|atrasa(?:le|la|lo)?|pospon(?:le|la|lo)?|posponer|recorrer)\\b`), 5],
    [r(`\\bpasa(?:la|le|lo|las)\\b`), 5],
    [r(`\\bpasa (?:la|el) (?:cita|${C}|de)\\b`), 4],
    [r(`\\bcambia(?:le|la|lo)? (?:la cita|la hora|el dia|${C}|la de)\\b`), 5],
    [r(`\\b(?:para otro dia|a otra hora|para otra hora|cambio de (?:hora|dia|cita))\\b`), 3],
    [r(`\\bmejor (?:a las|el|para el|para las)\\b`), 2],
    [r(`\\b(?:precio|configur|horario de)\\b`), -4],
  ],
  'citas.cancelaciones': [
    [r(`\\bcancel`), 5],
    [r(`\\b(?:quita(?:le|la)?|borra(?:le|la)?|elimina(?:la)?|tumba(?:la)?|anula(?:la)?)\\b.*(?:cita|${C}|\\bla de\\b|${H})`), 5],
    [r(`\\bno (?:vino|vinieron|llego|llegaron|se presento|se presentaron|asistio|asistieron)\\b`), 5],
    [r(`\\b(?:faltaron|falto|plantaron|planto|dejaron plantado|me dejaron)\\b`), 3],
    [r(`\\bya no (?:va a venir|viene|puede venir|vino)\\b`), 3],
    [r(`${P} (?:ya )?no (?:viene|va a venir|trabaja|va a estar|puede)\\b`), -6],
  ],
  'citas.espera': [
    [r(`\\blista de espera\\b`), 6],
    [r(`\\ben (?:la )?espera\\b`), 3],
    [r(`\\bquien(?:es)? (?:esta|estan|sigue|siguen) esperando\\b`), 5],
    [r(`\\besperando\\b`), 2],
    [r(`\\b(?:anota|apunta)(?:le|me|lo|la)? a ${C}\\b`), 4],
    [r(`\\b(?:avisale|avisales|avisa|llamale|marcale|ofrecele|escribele)\\b`), 3],
    [r(`\\bagrega(?:lo|la)? a la lista\\b`), 5],
    [r(`\\bactualiza(?:r|la|mos)? (?:la )?lista\\b`), 7],
    [r(`\\b(?:pasale|dale|ofrecele|daselo|pasaselo) (?:el|ese) lugar\\b`), 7],
    [r(`\\bespacio\\b|\\bse libero\\b`), 1],
    [r(`\\b(?:anota|apunta)(?:le|me)? (?:que|una venta|un cobro|un pago|${M})`), -6],
  ],
  'clientes.todos': [
    [r(`\\b(?:busca(?:me|le)?|encuentra(?:me)?|buscar|localiza(?:me)?)\\b`), 5],
    [r(`\\bcuant[oa]s clientes (?:tengo|hay|tenemos|son)\\b`), 5],
    [r(`\\b(?:mis|los|todos los|todos mis|lista de|la lista de) clientes\\b`), 4],
    [r(`\\bclientes\\b`), 1],
    [r(`\\btengo registrad`), 3],
    [r(`\\bnuev[oa]s\\b|\\bfrecuent|\\bseguido\\b|\\bfieles\\b|\\bmas veces\\b|\\bno (?:han|ha) (?:venido|vuelto|regresado)\\b|\\bdej(?:aron|o) de venir\\b`), -4],
  ],
  'clientes.nuevos': [
    [r(`\\bclientes? nuev[oa]s?\\b|\\bnuev[oa]s? clientes?\\b`), 5],
    [r(`\\bcuant[oa]s nuev[oa]s\\b`), 5],
    [r(`\\b(?:gente|personas|caras) nuev[oa]s\\b`), 5],
    [r(`\\b(?:primera vez|nunca habian venido|vinieron por primera)\\b`), 5],
    [r(`\\bnuev[oa]s\\b`), 2],
    [r(`\\b(?:cita nueva|nueva cita)\\b`), -6],
  ],
  'clientes.frecuentes': [
    [r(`\\b(?:viene|vienen|ha venido|han venido|vino) mas(?: seguido| veces)?\\b`), 5],
    [r(`\\bfrecuentes?\\b`), 5],
    [r(`\\b(?:mas fieles|mas fiel|mejores clientes|mejor cliente|clientes fieles|cliente fiel|consentidos|consentido|clientes de siempre|los de siempre|clientes de cajon)\\b`), 5],
    [r(`\\bno (?:ha|han) (?:venido|vuelto|regresado)\\b`), 5],
    [r(`\\b(?:dejaron|dejo) de venir\\b`), 5],
    [r(`\\b(?:perdidos|se perdieron|se fueron)\\b`), 3],
    [r(`\\bhace (?:mucho|un mes|rato|tiempo) que no\\b`), 4],
    [r(`\\bquien(?:es)? (?:casi )?no (?:viene|vienen)\\b`), 4],
    [r(`\\bmas seguido\\b`), 2],
  ],
  'clientes.ficha': [
    [r(`\\bque se (?:hizo|hace|aplico|realizo|pidio) ${C}`), 6],
    [r(`\\bque se (?:hizo|hace|pidio)\\b`), 4],
    [r(`\\b(?:la )?ultima vez\\b`), 2],
    [r(`\\bficha\\b`), 5],
    [r(`\\b(?:anota|apunta)(?:le|me)? que\\b`), 5],
    [r(`\\bprefiere\\b|\\ble gusta\\b|\\bes alergic`), 3],
    [r(`\\b(?:cuando|cada cuando) (?:vino|viene) ${C}`), 5],
    [r(`\\bcuantas veces (?:ha venido|vino|viene) ${C}`), 5],
    [r(`\\b(?:datos|info|informacion|telefono|cel|celular|cumpleanos|historial|notas) de ${C}`), 5],
    [r(`\\bque (?:sabes|sabemos|tienes) de ${C}`), 5],
    [r(`^(?:y )?(?:a |de )?${C}$`), 3],
    [r(`${C}`), 1],
  ],
  'ventas.dia': [
    [r(`\\b(?:cuanto|que tanto) (?:vendi|vendimos|he vendido|hemos vendido|se vendio|gane|ganamos|he ganado|saque|sacamos|cobre|cobramos|facture|facturamos|entro|ingreso|hice|hicimos|junte|juntamos)\\b`), 4],
    [r(`\\bventas\\b`), 2],
    [r(`\\b(?:cuanto|que tanto) (?:llevo|llevamos|va|vamos|van)\\b`), 3],
    [r(`\\bque dia (?:vendo|vendi|vendemos|vendimos|se vende|gano|gane|ganamos|cae|entra) mas\\b`), 6],
    [r(`\\b(?:mejor|peor) dia\\b|\\bdia mas (?:fuerte|flojo)\\b`), 5],
    [r(`\\b(?:ingresos?|ganancias?|lana|dinero|feria|billete|cuanto entro)\\b`), 2],
    [r(`\\b(?:semana|mes|ayer|${DIA_SEM}|quincena|ano)\\b`), 1],
    [r(`${P}|\\bque persona\\b|\\bpor persona\\b|\\bquien\\b`), -3],
    [r(`${S}|\\bservicios?\\b`), -3],
    [r(`\\bhoy\\b`), -1],
    [r(`\\bcomo (?:estuvo|fue|nos fue|me fue|salio)\\b`), 3],
  ],
  'ventas.persona': [
    [r(`\\bque persona (?:tuvo|tiene|hizo|vendio|atendio|vende|trabajo|genero|gano|saco) mas\\b`), 6],
    [r(`\\bquien (?:vendio|vende|hizo|atendio|tuvo|trabajo|chambeo|genero|gano|saco|cobro) mas\\b`), 5],
    [r(`\\bcuanto (?:vendio|ha vendido|lleva|hizo|genero|gano|saco|cobro|lleva vendido) ${P}`), 6],
    [r(`\\b(?:ventas|vendido) (?:de|por) (?:${P}|persona|cada persona)\\b`), 5],
    [r(`\\bpor persona\\b`), 3],
    [r(`${P}.*\\b(?:vend|gan[oa]|gener|cobr|sac[oa])`), 3],
    [r(`\\bmejor persona\\b`), 4],
  ],
  'ventas.servicio': [
    [r(`\\bque servicios? (?:se vende|vendo|vendi|vendemos|piden|pide|se pide|sale|deja|dejo|jala) mas\\b`), 6],
    [r(`\\b(?:que es lo que|que) mas (?:se vende|vendo|vendemos|piden|me piden|sale)\\b`), 5],
    [r(`\\bservicio (?:mas|estrella|top|que mas)\\b`), 4],
    [r(`\\bcuant[oa]s ${S} (?:vendi|vendimos|hice|hicimos|llevo|llevamos|van|se vendieron|se hicieron)\\b`), 6],
    [r(`\\b(?:ventas|vendido) (?:de|por) (?:${S}|servicio)\\b`), 5],
    [r(`\\bpor servicio\\b`), 3],
    [r(`\\bmas (?:pedido|vendido|solicitado|popular)\\b`), 4],
  ],
  'ventas.registrar': [
    [r(`\\b(?:ya )?(?:pago|pagaron|liquido|me pago|me pagaron|ya cobre|ya le cobre)\\b`), 5],
    [r(`\\bregistra(?:r|le|me)?\\b`), 5],
    [r(`\\bcobra(?:le|les|r)?\\b`), 4],
    [r(`\\b(?:anota|apunta)(?:le|me)? (?:una venta|un cobro|un pago|${M}|que pago)`), 6],
    [r(`${M}`), 2],
    [r(`\\b(?:venta|cobro|pago) de\\b`), 3],
    [r(`\\bme dejo\\b|\\bpropina\\b`), 3],
    [r(`\\b(?:cuanto|cuantos|cuantas|que dia|quien)\\b`), -6],
    // T-054 · "Cambia el servicio X a 180" es un precio, no una venta.
    [r(`\\b(?:precio|cuesta|cueste|vale|valga|tarifa|cambia|cambiale|sube|subele|baja|bajale|servicio nuevo)\\b`), -6],
  ],
  'equipo.ocupacion': [
    [r(`\\bocupacion\\b`), 5],
    [r(`\\bquien (?:tiene|trae|lleva) (?:la agenda|el dia) mas (?:llen|cargad|apretad|ocupad)`), 6],
    [r(`\\bagenda mas (?:llena|cargada|apretada|ocupada)\\b`), 4],
    [r(`\\bcomo (?:va|anda|esta|viene|lleva|le va a) ${P}`), 6],
    [r(`\\bque tan (?:llen|ocupad|cargad)`), 4],
    [r(`\\bquien (?:esta|anda) mas (?:ocupad|cargad|llen|apretad)`), 6],
    [r(`\\bquien (?:tiene|trae) mas (?:${CITA}|trabajo|gente)\\b`), 4],
    [r(`\\bquien (?:atiende|atendio|trabaja|chambea) mas\\b`), 7],
    [r(`\\bcomo (?:va|anda|esta) (?:el|mi) equipo\\b|\\bcomo van (?:las )?personas\\b|\\bcomo van mis personas\\b`), 6],
    [r(`\\b(?:porcentaje|%)\\b`), 2],
    [r(`\\bequipo\\b`), 1],
  ],
  'equipo.horarios': [
    [r(`\\bhorarios?\\b`), 3],
    [r(`\\ba que hora (?:entra|sale|se va|termina|empieza|abre|cierra|descansa)\\b`), 5],
    [r(`\\ba que hora llega ${P}`), 5],
    [r(`${P} (?:ya )?no (?:viene|va a venir|trabaja|va a trabajar|puede|va a estar|esta|llega)\\b`), 6],
    [r(`\\b(?:descansa|descanso|vacaciones|dia libre|incapacidad|permiso|se va a ausentar)\\b`), 4],
    [r(`\\bquien(?:es)? (?:trabaja|trabajan|entra|entran|abre|cierra|esta) (?:el |este |manana|hoy|pasado)`), 4],
    // Pendiente 9 · "¿cuántos empleados tengo?", "¿quiénes trabajan aquí?", "¿quién es mi equipo?"
    [r(`\\bcuant[oa]s (?:personas (?:trabajan|del equipo|tengo|hay|tenemos|son)|empleados?|trabajadores?|somos)\\b|\\bquienes trabajan\\b|\\b(?:mi|el) (?:equipo|personal)\\b|\\bempleados?\\b`), 5],
    [r(`\\b(?:entra|sale) ${P}\\b`), 3],
    [r(`\\bturno de ${P}\\b`), 4],
    [r(`${P} (?:llega|entra|sale|se va) (?:tarde|temprano|antes|mas tarde|mas temprano)\\b`), 6],
    [r(`\\b(?:horario|horarios) del negocio\\b`), -2],
  ],
  'config.inicio': [
    [r(`\\b(?:configuracion|configurar|configura|ajustes?|preferencias|opciones)\\b`), 6],
    [r(`\\bmi negocio\\b|\\bnombre del negocio\\b|\\bdireccion\\b`), 4],
    [r(`\\b(?:precios?|tarifas?|costos?)\\b`), 2],
    [r(`\\b(?:cambia|cambiar|sube|subir|subele|baja|bajar|bajale|edita|editar|modifica|modificar|actualiza|actualizar)\\b.*\\b(?:precio|tarifa|costo|servicio|horario del negocio)`), 4],
    [r(`\\b(?:mi plan|el plan|suscripcion|mensualidad|plan pro|hazme pro)\\b`), 5],
    [r(`\\b(?:conexion|conexiones|conecta|conectar|conecto|whatsapp|instagram|facebook|messenger|redes sociales|google calendar)\\b`), 4],
    // Pendiente 9 · "¿qué precios tengo?", "¿qué servicios ofrezco?", "¿a qué hora abrimos?"
    [r(`\\b(?:que|mis|cuales son (?:mis|los)) (?:precios|tarifas)\\b|\\bque servicios (?:tengo|ofrezco|ofrecemos|hay|doy|damos|hago|hacemos)\\b|\\bcuant[oa]s servicios\\b`), 5],
    [r(`\\ba que hora (?:abrimos|abro|abren|cerramos|cierro|cierran)\\b|\\bque dias (?:abrimos|abro|abren|trabajamos|cerramos)\\b`), 6],
    [r(`\\b(?:pagina de reservas|mi liga|la liga|link|enlace|codigo qr|qr)\\b`), 4],
    [r(`\\balma del asistente\\b|\\balma\\b`), 4],
    [r(`\\b(?:servicios y precios|lista de servicios|mis servicios)\\b`), 5],
    [r(`\\b(?:agrega|da de alta|dar de alta|alta de|contrata|contrate) (?:una |a una |otra |nueva )?persona\\b`), 4],
    [r(`\\bmapa de lugares\\b`), 5],
    [r(`\\bhorario del negocio\\b`), 4],
    [r(`\\bcuanto (?:vale|cuesta|cobro por|sale)\\b`), 4],
    // T-054 · Cambiar la configuración por voz (siempre se confirma antes de guardar).
    [r(`\\b(?:cambia|cambiale|sube|subele|baja|bajale|pon|ponle|deja|dejale|actualiza|ajusta|modifica)\\b.*${S}.*${M}`), 9],
    [r(`\\b(?:pon|ponle|deja|dejale|sube|subele|baja|bajale)\\b.*${M}.*${S}`), 9],
    [r(`${S}.*\\b(?:a|en|cuesta|vale|cueste|valga) ${M}`), 4],
    [r(`${S}.*\\b(?:dura|duracion|tarda)\\b|\\b(?:dura|duracion)\\b.*${S}`), 7],
    [r(`\\b(?:agrega|agregale|agregar|anade|crea|da de alta|dar de alta)(?:le)? (?:un |el |otro |nuevo |una )*servicios?\\b`), 9],
    [r(`^(?!.*\\bcita).*\\b(?:quita|quitale|borra|elimina|da de baja)\\b.*${S}`), 8],
    [r(`\\bya no (?:ofrezco|hago|damos|hacemos|vendo)\\b.*${S}`), 8],
    [r(`\\b(?:agrega|agregale|contrata|contrate|contratamos|da de alta|dar de alta|suma|mete)\\b (?:a )?\\S+ (?:al equipo|como persona|de persona)\\b`), 9],
    [r(`\\b(?:contrate|contratamos)\\b`), 6],
    [r(`\\b(?:quita|quitale|saca|da de baja|borra|elimina|despide|despedi|corre|corri)\\b (?:a )?${P}`), 9],
    [r(`${P} ya no trabaja (?:aqui|con nosotros|conmigo)\\b`), 10],
    [r(`^(?!.*${P}).*\\b(?:horario|abro|abrimos|abre)\\b.*\\b(?:de|desde) (?:las? )?(?:${H}|\\d{1,2})\\b.*\\b(?:a|hasta) (?:las? )?(?:${H}|\\d{1,2})\\b`), 9],
    [r(`^(?!.*${P}).*\\b(?:cierro|cerramos|no abro|no abrimos|no trabajamos|descansamos)\\b.*\\b(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)s?\\b`), 9],
    [r(`^(?!.*${P}).*\\b(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)s? (?:cierro|cerramos|no abro|no abrimos|no trabajamos|descansamos)\\b`), 9],
    [r(`\\b(?:telefono|direccion|nombre del negocio)\\b.*\\b(?:a|es|por|sera)\\b`), 8],
    [r(`\\b(?:el|mi) negocio (?:ahora )?se llama\\b`), 8],
  ],
};

/** Prioridad para desempatar (gana la que va antes). Acciones antes que consultas. */
export const PRIORIDAD: IdIntencion[] = [
  'ventas.registrar', 'citas.cancelaciones', 'citas.reagendar', 'citas.agendar', 'citas.espera', 'clientes.ficha',
  'equipo.horarios', 'equipo.ocupacion', 'hoy.siguiente', 'hoy.lugares', 'ventas.persona', 'ventas.servicio',
  'ventas.dia', 'clientes.nuevos', 'clientes.frecuentes', 'clientes.todos', 'citas.dia', 'citas.semana',
  'hoy.resumen', 'config.inicio',
];

/** Preguntas de ejemplo por intención. {persona} y {cliente} se llenan con nombres del negocio. */
export const EJEMPLOS: Record<IdIntencion, string> = {
  'hoy.resumen': '¿Cuántas citas tengo hoy?',
  'hoy.lugares': '¿Quién está libre ahorita?',
  'hoy.siguiente': '¿Quién sigue?',
  'citas.semana': '¿Cómo está mi calendario esta semana?',
  'citas.dia': '¿Qué tiene {persona} hoy?',
  'citas.agendar': 'Agenda a {cliente} mañana a las 5 con {persona}',
  'citas.reagendar': 'Mueve la cita de {cliente} a las 6',
  'citas.cancelaciones': '¿Cuántas citas me cancelaron?',
  'citas.espera': '¿Quién está en la lista de espera?',
  'clientes.todos': 'Busca a {cliente}',
  'clientes.nuevos': '¿Cuántos clientes nuevos tuve esta semana?',
  'clientes.frecuentes': '¿Quién viene más seguido?',
  'clientes.ficha': '¿Qué se hizo {cliente} la última vez?',
  'ventas.dia': '¿Cuánto vendí esta semana?',
  'ventas.persona': '¿Cuánto vendió {persona} este mes?',
  'ventas.servicio': '¿Qué servicio se vende más?',
  'ventas.registrar': '{cliente} ya pagó',
  'equipo.ocupacion': '¿Quién tiene la agenda más llena?',
  'equipo.horarios': '¿A qué hora entra {persona} mañana?',
  'config.inicio': 'Abre la configuración',
};

/** Las 3 que se ofrecen cuando no se entiende, por sección. */
export const SUGERENCIAS_POR_SECCION: Record<string, IdIntencion[]> = {
  hoy: ['hoy.resumen', 'hoy.siguiente', 'hoy.lugares'],
  citas: ['citas.semana', 'citas.agendar', 'citas.cancelaciones'],
  clientes: ['clientes.todos', 'clientes.frecuentes', 'clientes.nuevos'],
  ventas: ['ventas.dia', 'ventas.persona', 'ventas.servicio'],
  equipo: ['equipo.ocupacion', 'equipo.horarios', 'hoy.lugares'],
  config: ['config.inicio', 'hoy.resumen', 'citas.semana'],
};
