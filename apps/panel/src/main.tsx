import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './estilo/tokens.css';
import './estilo/panel.css';
import { App } from './app/App';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
