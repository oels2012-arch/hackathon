// T-012 tarea 6: "bitácora sin texto" (R10). La tabla no tiene dónde guardar texto, la app no lo manda y la base
// rechaza prosa en las columnas de identificadores. Se prueba con un prompt, un archivo y una respuesta marcados.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { crearBaseLocal, type BaseLocal } from '../../src/base/simulados';
import { COLUMNAS_BITACORA, filaBitacora, registrarEjecucion, type Ejecucion } from '../../src/base/ia-gasto';
import { limpiarCacheEscalera } from '../../src/base/ia-escalera';
import { IAOpenRouter } from '../../src/base/openrouter';
import { GUERO } from '../apoyo';
import { bitacora, OpenRouterSimulado, respuestaOk, segundoPlanoEsperable } from './apoyo-ia';

const AHORA = new Date('2026-12-15T18:00:00Z');
const MARCA_PROMPT = 'PROMPT_SECRETO_Ana_3312345678';
const MARCA_ARCHIVO = 'QVJDSElWT19TRUNSRVRP'; // base64 de "ARCHIVO_SECRETO"
const MARCA_RESPUESTA = 'RESPUESTA_SECRETA_Corte_150';

let b: BaseLocal;
beforeAll(async () => {
  vi.spyOn(console, 'log').mockImplementation(() => {});
  b = await crearBaseLocal();
});
afterAll(async () => {
  await b.cerrar();
  vi.restoreAllMocks();
});
beforeEach(async () => {
  limpiarCacheEscalera();
  await b.pg.exec('delete from ia_ejecucion');
});

describe('la tabla no tiene dónde guardar texto', () => {
  it('columnas exactas: las que escribe la app + `aceptado`; ninguna de prompt, respuesta ni archivo', async () => {
    const cols = (await b.pg.query<{ c: string }>(`select column_name c from information_schema.columns where table_name = 'ia_ejecucion' order by ordinal_position`)).rows.map((r) => r.c);
    expect(cols.sort()).toEqual([...COLUMNAS_BITACORA, 'aceptado', 'creado'].sort()); // creado lo pone la base
    // `archivo_id` (0806, R11) es solo el uuid del archivo leído: ni nombre ni contenido.
    expect(cols.filter((c) => c !== 'archivo_id' && /prompt|respuesta|texto|mensaje|contenido|archivo|nombre|telefono|conversacion/.test(c))).toEqual([]);
    const tipo = (await b.pg.query<{ t: string }>(`select data_type t from information_schema.columns where table_name = 'ia_ejecucion' and column_name = 'archivo_id'`)).rows[0]?.t;
    expect(tipo).toBe('uuid');
  });

  it('cada columna de texto tiene un CHECK de formato (lista cerrada o identificador sin espacios)', async () => {
    const texto = (await b.pg.query<{ c: string }>(`select column_name c from information_schema.columns
      where table_name = 'ia_ejecucion' and data_type in ('text', 'character varying', 'jsonb', 'json', 'bytea')`)).rows.map((r) => r.c);
    const conCheck = (await b.pg.query<{ c: string }>(`select distinct a.attname c from pg_constraint k
      join pg_attribute a on a.attrelid = k.conrelid and a.attnum = any (k.conkey)
      where k.conrelid = 'ia_ejecucion'::regclass and k.contype = 'c'`)).rows.map((r) => r.c);
    expect(texto.sort()).toEqual(['escalon', 'generacion_id', 'modelo_pedido', 'modelo_respondio', 'producto', 'resultado', 'tarea']);
    expect(texto.filter((c) => !conCheck.includes(c))).toEqual([]);
  });

  it('la base rechaza prosa en cualquier columna de texto', async () => {
    const prosa = 'Hola, quiero un corte mañana a las 5';
    for (const col of ['producto', 'tarea', 'escalon', 'modelo_pedido', 'modelo_respondio', 'generacion_id', 'resultado']) {
      const fila: Record<string, unknown> = { producto: 'lector', tarea: 'lector_foto', escalon: 'economico', modelo_pedido: 'a/b', resultado: 'ok', [col]: prosa };
      const cs = Object.keys(fila);
      await expect(b.pg.query(`insert into ia_ejecucion (${cs.join(', ')}) values (${cs.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(fila)), col)
        .rejects.toThrow(/check constraint/i);
    }
  });
});

describe('la app no manda texto', () => {
  it('filaBitacora solo arma las columnas de la lista, aunque le lleguen campos de más', () => {
    const e = {
      negocioId: GUERO, producto: 'lector', tarea: 'lector_foto', escalon: 'economico', modeloPedido: 'qwen/qwen3.7-flash',
      resultado: 'ok', creado: AHORA, prompt: MARCA_PROMPT, respuesta: MARCA_RESPUESTA, contenido: MARCA_ARCHIVO,
    } as unknown as Ejecucion;
    const f = filaBitacora(e);
    expect(Object.keys(f).sort()).toEqual([...COLUMNAS_BITACORA].sort());
    expect(JSON.stringify(f)).not.toMatch(/SECRET|QVJDSElW/);
  });

  it('una lectura y un turno del asistente de punta a punta (bien y con error) no dejan texto en la base', async () => {
    const or = new OpenRouterSimulado().programar(
      { json: respuestaOk(JSON.stringify({ servicios: [{ nombre: MARCA_RESPUESTA, confianza: 0.9 }] }), { modelo: 'qwen/qwen3.7-flash' }) },
      { json: respuestaOk(MARCA_RESPUESTA, { modelo: 'anthropic/claude-haiku-5.5' }) },
      // Un error de OpenRouter que repite el prompt en su mensaje.
      { estado: 400, texto: JSON.stringify({ error: { message: `bad request: ${MARCA_PROMPT}` } }) },
    );
    const sp = segundoPlanoEsperable();
    const ia = new IAOpenRouter({ llaves: { lector: 'k1', asistente: 'k2' }, sql: b.sql, negocioId: GUERO, fetch: or.fetch, segundoPlano: sp.correr });
    const s = new AbortController().signal;
    await ia.extraer({ tipo: 'imagen', contenido: MARCA_ARCHIVO, vocabulario: { nota: MARCA_PROMPT } }, s);
    await ia.redactar({ tarea: 'asistente', prompt: MARCA_PROMPT }, s);
    await ia.redactar({ tarea: 'asistente', prompt: MARCA_PROMPT }, s).catch(() => {});
    await sp.esperar();

    // A OpenRouter sí le llegó (es su trabajo)...
    expect(JSON.stringify(or.pedidos)).toContain(MARCA_PROMPT);
    // ...pero a la base no.
    const filas = await bitacora(b.pg);
    expect(filas.map((f) => f.resultado).sort()).toEqual(['error', 'ok', 'ok']);
    const todo = JSON.stringify(filas) + JSON.stringify(ia.ejecuciones);
    for (const m of [MARCA_PROMPT, MARCA_ARCHIVO, MARCA_RESPUESTA, 'SECRET', '3312345678']) expect(todo).not.toContain(m);
  });

  it('registrarEjecucion con campos de más tampoco los guarda', async () => {
    await registrarEjecucion(b.sql, {
      negocioId: null, producto: 'asistente', tarea: 'asistente', escalon: 'medio', modeloPedido: 'anthropic/claude-haiku-5.5',
      resultado: 'ok', creado: AHORA, mensajes: [{ role: 'user', content: MARCA_PROMPT }],
    } as unknown as Ejecucion);
    expect(JSON.stringify(await bitacora(b.pg))).not.toContain(MARCA_PROMPT);
  });
});
