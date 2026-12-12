/**
 * Página de muestra TEMPORAL de las escenas (solo en `npm run dev`; no entra al build).
 * /src/escenas/muestra/?escena=citas.semana  ·  &tema=noche  ·  botones para pasar de escena (prueba la salida).
 */
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../estilo/tokens.css';
import '../../estilo/panel.css';
import { Escenario, IDS, META, esIdEscena, type IdEscena } from '../index';

function Muestra() {
  const q = new URLSearchParams(location.search);
  const t = q.get('tema');
  if (t) document.documentElement.dataset.tema = t;
  const inicial = q.get('escena');
  const [id, setId] = useState<IdEscena>(esIdEscena(inicial) ? inicial : 'citas.semana');
  const [vez, setVez] = useState(0);
  const i = IDS.indexOf(id);
  const ir = (n: IdEscena) => { setId(n); history.replaceState(null, '', `?escena=${n}${t ? `&tema=${t}` : ''}`); };
  return (
    <main style={{ padding: 'var(--esp-4) var(--margen-lado)', display: 'grid', gap: 'var(--esp-4)' }}>
      <nav style={{ display: 'flex', gap: 'var(--esp-3)', justifyContent: 'center', flexWrap: 'wrap' }}>
        <button type="button" onClick={() => ir(IDS[(i - 1 + IDS.length) % IDS.length]!)}>← Anterior</button>
        <button type="button" onClick={() => setVez((v) => v + 1)}>Repetir</button>
        <button type="button" onClick={() => ir(IDS[(i + 1) % IDS.length]!)}>Siguiente →</button>
      </nav>
      <p className="visually-hidden" data-senalar={META[id].senalar}>{id}</p>
      <Escenario id={id} clave={vez} />
    </main>
  );
}

createRoot(document.getElementById('raiz')!).render(<StrictMode><Muestra /></StrictMode>);
