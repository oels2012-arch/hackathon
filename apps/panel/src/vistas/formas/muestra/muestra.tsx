/**
 * Página de muestra TEMPORAL de las formas de la respuesta (solo en `npm run dev`; no entra al build).
 * /src/vistas/formas/muestra/?p=¿Qué día vendo más?  ·  &tema=noche  ·  &habla=1 (simula que el asistente explica)
 * Renderiza la Respuesta real con los datos de ejemplo; el campo de abajo pregunta otra (prueba la rotación).
 */
import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../../estilo/tokens.css';
import '../../../estilo/panel.css';
import '../../../estilo/escenario.css';
import { crearDatos } from '../../../datos/ejemplo';
import { preguntar } from '../../../orbe/catalogo';
import { Respuesta } from '../../Respuesta';
import { seccionDeRespuesta } from '../../tema';

const datos = crearDatos(undefined, new Date());

function Muestra() {
  const q = new URLSearchParams(location.search);
  const t = q.get('tema');
  if (t) document.documentElement.dataset.tema = t;
  const [pregunta, setPregunta] = useState(q.get('p') ?? '¿Qué día vendo más?');
  const [texto, setTexto] = useState('');
  const r = useMemo(() => preguntar(pregunta, datos, new Date()), [pregunta]);
  return (
    <div className="panel" data-seccion={seccionDeRespuesta(r) ?? 'hoy'} style={{ minHeight: '100dvh' }}>
      <main className="principal" style={{ paddingTop: 'var(--esp-6)' }}>
        <section className="escenario-marco" aria-label="Respuesta">
          <Respuesta respuesta={r} pregunta={pregunta} onPreguntar={setPregunta} datos={datos} hablando={q.get('habla') === '1'} dicho={r.frase} />
        </section>
        <form onSubmit={(e) => { e.preventDefault(); if (texto.trim()) { setPregunta(texto.trim()); setTexto(''); } }}>
          <input className="muestra__pregunta" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Pregunta" placeholder="Pregunta otra…" />
        </form>
      </main>
    </div>
  );
}

createRoot(document.getElementById('raiz')!).render(<StrictMode><Muestra /></StrictMode>);
