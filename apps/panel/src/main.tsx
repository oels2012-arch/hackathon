import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import './estilo/tokens.css';
import './estilo/panel.css';
import { App } from './app/App';

// /alta = alta platicada de un negocio nuevo (T-021, src/alta). Se carga aparte: el panel no la descarga.
const PantallaAlta = lazy(() => import('./alta/PantallaAlta'));
const esAlta = /^\/alta\/?$/.test(location.pathname);

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    {esAlta ? <Suspense fallback={null}><PantallaAlta /></Suspense> : <App />}
  </StrictMode>,
);
