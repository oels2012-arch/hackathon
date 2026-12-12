/** T-034 · Demo suelta de Conexiones (vite dev: /src/conexiones/demo.html?abierto=1&inicial=whatsapp:conectado). */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../estilo/tokens.css';
import '../estilo/panel.css';
import { Conexiones } from './Conexiones';

const abierto = new URLSearchParams(location.search).get('abierto') === '1';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <main className="principal" style={{ paddingTop: 'var(--esp-7)', alignItems: 'center' }}>
      <Conexiones abiertoAlInicio={abierto} />
    </main>
  </StrictMode>,
);
