# Guion de la voz gratis — para grabar con IQUORA

> **Estado: espera el sí de Eddy.** No se ha generado ningún audio ni se han gastado créditos de ElevenLabs.
> Generado desde el código (`apps/panel/src/voz/respuestas.ts`); `test/voz-guion.test.ts` revisa que no se desfasen.

- **Voz:** "voz de ventas IQUORA" (`5Fn67DOUB7bmJYb8tMaH`), español de México, **tono optimista** (sonrisa, energía media-alta, nada de locutor de radio).
- **Formato:** mp3 44.1 kHz mono, volumen normalizado (-16 LUFS), **sin silencio** al inicio ni al final (se pegan una tras otra).
- **Dónde van:** `apps/panel/public/voz/<archivo>.mp3` + `apps/panel/public/voz/manifiesto.json` con la lista de claves. Después se prende el interruptor `VITE_VOZ_GRABADA=1`.
- **Palabras prohibidas:** nunca "huecos" ni "llenahuecos". La función se llama **"Actualizar lista de espera"**.
- **Total a grabar: 389 piezas** (cuestan una sola vez; después la voz gratis cuesta cero).

## Ejemplos de cómo se arman
| Pregunta | Piezas | Se oye |
|---|---|---|
| ¿Cuántas citas tengo hoy? | `f-va` · `f-hoy_tienes` · `n-8` · `f-citas` · `f-la_siguiente_es` · `nom-juan` · `h-16-30` | ¡Va! Hoy tienes 8 citas. La siguiente es Juan a las cuatro y media. |
| Cancela la de las 4 | `f-listo` · `f-cancele_la_cita` · `h-16-00` · `f-se_libero_un_lugar` · `h-16-00` · `f-con` · `nom-luis` | ¡Listo! Cancelé la cita a las cuatro. ¡Se liberó un lugar a las cuatro con Luis! (la pregunta la hace el aviso) |
| ¿Cuánto vendí esta semana? | `f-va` · `f-p_semana` · `f-llevas` · `n-8` · `n-mil` · `c-400` · `n-50` · `f-pesos` | ¡Va! Esta semana llevas ocho mil cuatrocientos cincuenta pesos. |

## 1. Frases fijas (105)
Las piezas que arman cada respuesta. Tono optimista, sonrisa en la voz, ritmo ágil. Cada una se graba sola, sin pausa al inicio ni al final.

| Archivo | Se dice |
|---|---|
| `f-va.mp3` | ¡Va! |
| `f-listo.mp3` | ¡Listo! |
| `f-claro.mp3` | ¡Claro! |
| `f-excelente.mp3` | ¡Excelente! |
| `f-anotado.mp3` | ¡Anotado! |
| `f-mira.mp3` | Mira: |
| `f-hoy_tienes.mp3` | Hoy tienes |
| `f-hoy_sin_citas.mp3` | Hoy todavía no tienes citas. ¡Buen momento para llenar la agenda! |
| `f-la_siguiente_es.mp3` | La siguiente es |
| `f-llevas.mp3` | Llevas |
| `f-vendidos.mp3` | vendidos. |
| `f-y_faltan.mp3` | Y te faltan |
| `f-por_atender.mp3` | por atender. |
| `f-ahorita_hay.mp3` | Ahorita hay |
| `f-libres.mp3` | libres. |
| `f-esta_libre.mp3` | está libre. |
| `f-todo_lleno.mp3` | ¡Ahorita está todo lleno! Qué buen ritmo. |
| `f-sigue.mp3` | Sigue |
| `f-no_hay_mas.mp3` | Ya no hay más citas hoy. ¡Buen trabajo! |
| `f-cita.mp3` | cita |
| `f-citas.mp3` | citas |
| `f-una_cita.mp3` | una cita |
| `f-ninguna_cita.mp3` | ninguna cita |
| `f-tienes.mp3` | tienes |
| `f-tiene.mp3` | tiene |
| `f-esta_semana_tienes.mp3` | Esta semana tienes |
| `f-el_dia_mas_lleno_es.mp3` | El día más lleno es |
| `f-con.mp3` | con |
| `f-de.mp3` | de |
| `f-para.mp3` | para |
| `f-y.mp3` | y |
| `f-agende_a.mp3` | Agendé a |
| `f-a_que_hora.mp3` | ¿A qué hora la agendo? |
| `f-para_quien.mp3` | ¿Para quién es la cita? |
| `f-movi_la_cita_de.mp3` | Moví la cita de |
| `f-cual_muevo.mp3` | ¿Cuál cita muevo? |
| `f-cancele_la_cita_de.mp3` | Cancelé la cita de |
| `f-cancele_la_cita.mp3` | Cancelé la cita |
| `f-se_libero_un_lugar.mp3` | ¡Se liberó un lugar |
| `f-actualizo_la_lista.mp3` | ¿Actualizo la lista de espera? |
| `f-te_cancelaron.mp3` | Te cancelaron |
| `f-no_llegaron.mp3` | y no llegaron |
| `f-nadie_cancelo.mp3` | ¡Nadie te ha cancelado! Vas muy bien. |
| `f-en_la_lista_hay.mp3` | En la lista de espera hay |
| `f-la_primera_es.mp3` | La primera es |
| `f-lista_vacia.mp3` | La lista de espera está vacía. ¡Todos tienen lugar! |
| `f-anote_a.mp3` | Anoté a |
| `f-en_la_lista.mp3` | en la lista de espera. |
| `f-le_aviso_a.mp3` | Le aviso a |
| `f-que_hay_lugar.mp3` | que se liberó un lugar. |
| `f-lista_actualizada.mp3` | Actualicé la lista de espera. |
| `f-le_avise_a.mp3` | Le avisé a |
| `f-aqui_esta.mp3` | Aquí está |
| `f-no_lo_encuentro.mp3` | No lo encuentro, pero ya te muestro a los que se parecen. |
| `f-caras_nuevas.mp3` | caras nuevas |
| `f-llegaron.mp3` | Llegaron |
| `f-sin_nuevos.mp3` | Esta vez no llegó nadie nuevo. ¡Vamos por más! |
| `f-quien_mas_viene_es.mp3` | Quien más viene es |
| `f-visitas.mp3` | visitas. |
| `f-hay.mp3` | Hay |
| `f-que_no_vienen.mp3` | que no vienen desde hace un mes. ¿Les mandamos un saludo? |
| `f-la_ultima_vez.mp3` | La última vez, |
| `f-se_hizo.mp3` | se hizo |
| `f-lo_anote_en_la_ficha_de.mp3` | Lo anoté en la ficha de |
| `f-vendiste.mp3` | vendiste |
| `f-lleva.mp3` | lleva |
| `f-pesos.mp3` | pesos |
| `f-tu_mejor_dia_fue.mp3` | Tu mejor día fue |
| `f-quien_mas_vendio_fue.mp3` | Quien más vendió fue |
| `f-lo_que_mas_se_vende_es.mp3` | Lo que más se vende es |
| `f-ventas.mp3` | ventas. |
| `f-registre.mp3` | Registré |
| `f-cuanto_fue.mp3` | ¿De cuánto fue? |
| `f-de_gastos.mp3` | de gastos |
| `f-tuviste.mp3` | tuviste |
| `f-en.mp3` | en |
| `f-el_gasto_mas_alto_es.mp3` | El gasto más alto es |
| `f-gastaste.mp3` | gastaste |
| `f-tu_margen_es.mp3` | Tu margen es de |
| `f-te_quedan.mp3` | Te quedan |
| `f-te_quedaron.mp3` | Te quedaron |
| `f-de_ganancia.mp3` | de ganancia. |
| `f-vas_abajo.mp3` | Vas abajo por |
| `f-lleva_su_dia_al.mp3` | lleva su día al |
| `f-por_ciento.mp3` | por ciento. |
| `f-la_agenda_mas_llena_es_la_de.mp3` | La agenda más llena es la de |
| `f-no_viene.mp3` | no viene |
| `f-reviso_sus_citas.mp3` | Reviso sus citas para moverlas. |
| `f-entra.mp3` | entra |
| `f-y_sale.mp3` | y sale |
| `f-aqui_configuracion.mp3` | Aquí está tu configuración. |
| `f-cuesta.mp3` | cuesta |
| `f-proximamente_conexiones.mp3` | Próximamente podrás conectar WhatsApp e Instagram. |
| `f-presentacion.mp3` | Hola, soy tu asistente. Pregúntame por tu agenda, tus ventas o tu equipo, o pídeme que cambie algo. |
| `f-aqui_lo_tienes.mp3` | Aquí lo tienes. |
| `f-no_entendi.mp3` | Eso todavía no lo sé hacer. Aquí abajo te dejo ideas. |
| `f-no_te_escuche.mp3` | Uy, no te escuché bien. ¿Me lo repites? |
| `f-p_hoy.mp3` | Hoy |
| `f-p_ayer.mp3` | Ayer |
| `f-p_semana.mp3` | Esta semana |
| `f-p_semana_pasada.mp3` | La semana pasada |
| `f-p_semana_proxima.mp3` | La próxima semana |
| `f-p_fin_de_semana.mp3` | Este fin de semana |
| `f-p_quincena.mp3` | Esta quincena |
| `f-p_mes.mp3` | Este mes |
| `f-p_mes_pasado.mp3` | El mes pasado |
| `f-p_ultimo_mes.mp3` | En el último mes |

## 2. Números (120)
Con estos se arma cualquier cantidad y cualquier monto hasta 99,999 ("mil" + "doscientos" + "cincuenta" + "pesos"). Los que terminan en `f` son para contar citas y visitas ("una cita", "veintiuna citas"). Tono neutro y parejo para que peguen bien entre sí.

| Archivo | Se dice |
|---|---|
| `n-0.mp3` | cero |
| `n-1.mp3` | uno |
| `n-2.mp3` | dos |
| `n-3.mp3` | tres |
| `n-4.mp3` | cuatro |
| `n-5.mp3` | cinco |
| `n-6.mp3` | seis |
| `n-7.mp3` | siete |
| `n-8.mp3` | ocho |
| `n-9.mp3` | nueve |
| `n-10.mp3` | diez |
| `n-11.mp3` | once |
| `n-12.mp3` | doce |
| `n-13.mp3` | trece |
| `n-14.mp3` | catorce |
| `n-15.mp3` | quince |
| `n-16.mp3` | dieciséis |
| `n-17.mp3` | diecisiete |
| `n-18.mp3` | dieciocho |
| `n-19.mp3` | diecinueve |
| `n-20.mp3` | veinte |
| `n-21.mp3` | veintiuno |
| `n-22.mp3` | veintidós |
| `n-23.mp3` | veintitrés |
| `n-24.mp3` | veinticuatro |
| `n-25.mp3` | veinticinco |
| `n-26.mp3` | veintiséis |
| `n-27.mp3` | veintisiete |
| `n-28.mp3` | veintiocho |
| `n-29.mp3` | veintinueve |
| `n-30.mp3` | treinta |
| `n-31.mp3` | treinta y uno |
| `n-32.mp3` | treinta y dos |
| `n-33.mp3` | treinta y tres |
| `n-34.mp3` | treinta y cuatro |
| `n-35.mp3` | treinta y cinco |
| `n-36.mp3` | treinta y seis |
| `n-37.mp3` | treinta y siete |
| `n-38.mp3` | treinta y ocho |
| `n-39.mp3` | treinta y nueve |
| `n-40.mp3` | cuarenta |
| `n-41.mp3` | cuarenta y uno |
| `n-42.mp3` | cuarenta y dos |
| `n-43.mp3` | cuarenta y tres |
| `n-44.mp3` | cuarenta y cuatro |
| `n-45.mp3` | cuarenta y cinco |
| `n-46.mp3` | cuarenta y seis |
| `n-47.mp3` | cuarenta y siete |
| `n-48.mp3` | cuarenta y ocho |
| `n-49.mp3` | cuarenta y nueve |
| `n-50.mp3` | cincuenta |
| `n-51.mp3` | cincuenta y uno |
| `n-52.mp3` | cincuenta y dos |
| `n-53.mp3` | cincuenta y tres |
| `n-54.mp3` | cincuenta y cuatro |
| `n-55.mp3` | cincuenta y cinco |
| `n-56.mp3` | cincuenta y seis |
| `n-57.mp3` | cincuenta y siete |
| `n-58.mp3` | cincuenta y ocho |
| `n-59.mp3` | cincuenta y nueve |
| `n-60.mp3` | sesenta |
| `n-61.mp3` | sesenta y uno |
| `n-62.mp3` | sesenta y dos |
| `n-63.mp3` | sesenta y tres |
| `n-64.mp3` | sesenta y cuatro |
| `n-65.mp3` | sesenta y cinco |
| `n-66.mp3` | sesenta y seis |
| `n-67.mp3` | sesenta y siete |
| `n-68.mp3` | sesenta y ocho |
| `n-69.mp3` | sesenta y nueve |
| `n-70.mp3` | setenta |
| `n-71.mp3` | setenta y uno |
| `n-72.mp3` | setenta y dos |
| `n-73.mp3` | setenta y tres |
| `n-74.mp3` | setenta y cuatro |
| `n-75.mp3` | setenta y cinco |
| `n-76.mp3` | setenta y seis |
| `n-77.mp3` | setenta y siete |
| `n-78.mp3` | setenta y ocho |
| `n-79.mp3` | setenta y nueve |
| `n-80.mp3` | ochenta |
| `n-81.mp3` | ochenta y uno |
| `n-82.mp3` | ochenta y dos |
| `n-83.mp3` | ochenta y tres |
| `n-84.mp3` | ochenta y cuatro |
| `n-85.mp3` | ochenta y cinco |
| `n-86.mp3` | ochenta y seis |
| `n-87.mp3` | ochenta y siete |
| `n-88.mp3` | ochenta y ocho |
| `n-89.mp3` | ochenta y nueve |
| `n-90.mp3` | noventa |
| `n-91.mp3` | noventa y uno |
| `n-92.mp3` | noventa y dos |
| `n-93.mp3` | noventa y tres |
| `n-94.mp3` | noventa y cuatro |
| `n-95.mp3` | noventa y cinco |
| `n-96.mp3` | noventa y seis |
| `n-97.mp3` | noventa y siete |
| `n-98.mp3` | noventa y ocho |
| `n-99.mp3` | noventa y nueve |
| `n-100.mp3` | cien |
| `c-100.mp3` | ciento |
| `c-200.mp3` | doscientos |
| `c-300.mp3` | trescientos |
| `c-400.mp3` | cuatrocientos |
| `c-500.mp3` | quinientos |
| `c-600.mp3` | seiscientos |
| `c-700.mp3` | setecientos |
| `c-800.mp3` | ochocientos |
| `c-900.mp3` | novecientos |
| `n-mil.mp3` | mil |
| `n-1f.mp3` | una |
| `n-21f.mp3` | veintiuna |
| `n-31f.mp3` | treinta y una |
| `n-41f.mp3` | cuarenta y una |
| `n-51f.mp3` | cincuenta y una |
| `n-61f.mp3` | sesenta y una |
| `n-71f.mp3` | setenta y una |
| `n-81f.mp3` | ochenta y una |
| `n-91f.mp3` | noventa y una |

## 3. Horas (56)
De 8:00 a 21:45, cada 15 minutos. Ya incluyen "a las". Si la hora no está aquí (ej. 4:10), esa respuesta se dice con la voz del navegador.

| Archivo | Se dice |
|---|---|
| `h-8-00.mp3` | a las ocho |
| `h-8-15.mp3` | a las ocho y cuarto |
| `h-8-30.mp3` | a las ocho y media |
| `h-8-45.mp3` | a las ocho cuarenta y cinco |
| `h-9-00.mp3` | a las nueve |
| `h-9-15.mp3` | a las nueve y cuarto |
| `h-9-30.mp3` | a las nueve y media |
| `h-9-45.mp3` | a las nueve cuarenta y cinco |
| `h-10-00.mp3` | a las diez |
| `h-10-15.mp3` | a las diez y cuarto |
| `h-10-30.mp3` | a las diez y media |
| `h-10-45.mp3` | a las diez cuarenta y cinco |
| `h-11-00.mp3` | a las once |
| `h-11-15.mp3` | a las once y cuarto |
| `h-11-30.mp3` | a las once y media |
| `h-11-45.mp3` | a las once cuarenta y cinco |
| `h-12-00.mp3` | a las doce |
| `h-12-15.mp3` | a las doce y cuarto |
| `h-12-30.mp3` | a las doce y media |
| `h-12-45.mp3` | a las doce cuarenta y cinco |
| `h-13-00.mp3` | a la una |
| `h-13-15.mp3` | a la una y cuarto |
| `h-13-30.mp3` | a la una y media |
| `h-13-45.mp3` | a la una cuarenta y cinco |
| `h-14-00.mp3` | a las dos |
| `h-14-15.mp3` | a las dos y cuarto |
| `h-14-30.mp3` | a las dos y media |
| `h-14-45.mp3` | a las dos cuarenta y cinco |
| `h-15-00.mp3` | a las tres |
| `h-15-15.mp3` | a las tres y cuarto |
| `h-15-30.mp3` | a las tres y media |
| `h-15-45.mp3` | a las tres cuarenta y cinco |
| `h-16-00.mp3` | a las cuatro |
| `h-16-15.mp3` | a las cuatro y cuarto |
| `h-16-30.mp3` | a las cuatro y media |
| `h-16-45.mp3` | a las cuatro cuarenta y cinco |
| `h-17-00.mp3` | a las cinco |
| `h-17-15.mp3` | a las cinco y cuarto |
| `h-17-30.mp3` | a las cinco y media |
| `h-17-45.mp3` | a las cinco cuarenta y cinco |
| `h-18-00.mp3` | a las seis |
| `h-18-15.mp3` | a las seis y cuarto |
| `h-18-30.mp3` | a las seis y media |
| `h-18-45.mp3` | a las seis cuarenta y cinco |
| `h-19-00.mp3` | a las siete |
| `h-19-15.mp3` | a las siete y cuarto |
| `h-19-30.mp3` | a las siete y media |
| `h-19-45.mp3` | a las siete cuarenta y cinco |
| `h-20-00.mp3` | a las ocho |
| `h-20-15.mp3` | a las ocho y cuarto |
| `h-20-30.mp3` | a las ocho y media |
| `h-20-45.mp3` | a las ocho cuarenta y cinco |
| `h-21-00.mp3` | a las nueve |
| `h-21-15.mp3` | a las nueve y cuarto |
| `h-21-30.mp3` | a las nueve y media |
| `h-21-45.mp3` | a las nueve cuarenta y cinco |

## 4. Días (12)
Para "Agendé a Juan **mañana** a las 5".

| Archivo | Se dice |
|---|---|
| `dia-hoy.mp3` | hoy |
| `dia-manana.mp3` | mañana |
| `dia-pasado-manana.mp3` | pasado mañana |
| `dia-ayer.mp3` | ayer |
| `dia-antier.mp3` | antier |
| `dia-el-lunes.mp3` | el lunes |
| `dia-el-martes.mp3` | el martes |
| `dia-el-miercoles.mp3` | el miércoles |
| `dia-el-jueves.mp3` | el jueves |
| `dia-el-viernes.mp3` | el viernes |
| `dia-el-sabado.mp3` | el sábado |
| `dia-el-domingo.mp3` | el domingo |

## 5. Nombres comunes en México (99)
Se usa el primer nombre (o los dos primeros) del cliente o de la persona del equipo. Cada negocio nuevo agrega sus nombres raros en una segunda tanda.

| Archivo | Se dice |
|---|---|
| `nom-juan.mp3` | Juan |
| `nom-jose.mp3` | José |
| `nom-luis.mp3` | Luis |
| `nom-carlos.mp3` | Carlos |
| `nom-jorge.mp3` | Jorge |
| `nom-miguel.mp3` | Miguel |
| `nom-pedro.mp3` | Pedro |
| `nom-antonio.mp3` | Antonio |
| `nom-francisco.mp3` | Francisco |
| `nom-alejandro.mp3` | Alejandro |
| `nom-ricardo.mp3` | Ricardo |
| `nom-fernando.mp3` | Fernando |
| `nom-roberto.mp3` | Roberto |
| `nom-eduardo.mp3` | Eduardo |
| `nom-daniel.mp3` | Daniel |
| `nom-javier.mp3` | Javier |
| `nom-raul.mp3` | Raúl |
| `nom-sergio.mp3` | Sergio |
| `nom-manuel.mp3` | Manuel |
| `nom-arturo.mp3` | Arturo |
| `nom-oscar.mp3` | Óscar |
| `nom-mario.mp3` | Mario |
| `nom-hector.mp3` | Héctor |
| `nom-rafael.mp3` | Rafael |
| `nom-diego.mp3` | Diego |
| `nom-santiago.mp3` | Santiago |
| `nom-mateo.mp3` | Mateo |
| `nom-sebastian.mp3` | Sebastián |
| `nom-emiliano.mp3` | Emiliano |
| `nom-leonardo.mp3` | Leonardo |
| `nom-gael.mp3` | Gael |
| `nom-ivan.mp3` | Iván |
| `nom-hugo.mp3` | Hugo |
| `nom-andres.mp3` | Andrés |
| `nom-rodrigo.mp3` | Rodrigo |
| `nom-pablo.mp3` | Pablo |
| `nom-tomas.mp3` | Tomás |
| `nom-adrian.mp3` | Adrián |
| `nom-joel.mp3` | Joel |
| `nom-kevin.mp3` | Kevin |
| `nom-angel.mp3` | Ángel |
| `nom-martin.mp3` | Martín |
| `nom-enrique.mp3` | Enrique |
| `nom-gerardo.mp3` | Gerardo |
| `nom-alberto.mp3` | Alberto |
| `nom-ruben.mp3` | Rubén |
| `nom-victor.mp3` | Víctor |
| `nom-beto.mp3` | Beto |
| `nom-tono.mp3` | Toño |
| `nom-memo.mp3` | Memo |
| `nom-pepe.mp3` | Pepe |
| `nom-paco.mp3` | Paco |
| `nom-lalo.mp3` | Lalo |
| `nom-chuy.mp3` | Chuy |
| `nom-nacho.mp3` | Nacho |
| `nom-quique.mp3` | Quique |
| `nom-rafa.mp3` | Rafa |
| `nom-chava.mp3` | Chava |
| `nom-poncho.mp3` | Poncho |
| `nom-guero.mp3` | Güero |
| `nom-maria.mp3` | María |
| `nom-guadalupe.mp3` | Guadalupe |
| `nom-lupita.mp3` | Lupita |
| `nom-ana.mp3` | Ana |
| `nom-sofia.mp3` | Sofía |
| `nom-valeria.mp3` | Valeria |
| `nom-camila.mp3` | Camila |
| `nom-fernanda.mp3` | Fernanda |
| `nom-daniela.mp3` | Daniela |
| `nom-andrea.mp3` | Andrea |
| `nom-mariana.mp3` | Mariana |
| `nom-gabriela.mp3` | Gabriela |
| `nom-alejandra.mp3` | Alejandra |
| `nom-karla.mp3` | Karla |
| `nom-paola.mp3` | Paola |
| `nom-laura.mp3` | Laura |
| `nom-patricia.mp3` | Patricia |
| `nom-veronica.mp3` | Verónica |
| `nom-claudia.mp3` | Claudia |
| `nom-monica.mp3` | Mónica |
| `nom-rosa.mp3` | Rosa |
| `nom-carmen.mp3` | Carmen |
| `nom-lucia.mp3` | Lucía |
| `nom-ximena.mp3` | Ximena |
| `nom-regina.mp3` | Regina |
| `nom-renata.mp3` | Renata |
| `nom-diana.mp3` | Diana |
| `nom-elena.mp3` | Elena |
| `nom-isabel.mp3` | Isabel |
| `nom-natalia.mp3` | Natalia |
| `nom-jose-luis.mp3` | José Luis |
| `nom-juan-carlos.mp3` | Juan Carlos |
| `nom-miguel-angel.mp3` | Miguel Ángel |
| `nom-luis-fernando.mp3` | Luis Fernando |
| `nom-alejandro-flores.mp3` | Alejandro Flores |
| `nom-jorge-morales.mp3` | Jorge Morales |
| `nom-eduardo-cruz.mp3` | Eduardo Cruz |
| `nom-francisco-reyes.mp3` | Francisco Reyes |
| `nom-santiago-mendoza.mp3` | Santiago Mendoza |

## 6. Palabras del negocio de la demo (barbería) (9)
Salen del vocabulario y de los servicios del negocio; cada giro graba las suyas al darse de alta.

| Archivo | Se dice |
|---|---|
| `v-barbero.mp3` | barbero |
| `v-barberos.mp3` | barberos |
| `v-silla.mp3` | silla |
| `v-sillas.mp3` | sillas |
| `v-cliente.mp3` | cliente |
| `v-clientes.mp3` | clientes |
| `v-corte.mp3` | Corte |
| `v-barba.mp3` | Barba |
| `v-corte-y-barba.mp3` | Corte y barba |
