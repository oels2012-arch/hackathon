/** Publicado (R17): la liga de reservas en grande, copiar y pasar al panel. */
import { useState } from 'react';

export const RESERVAS = ((import.meta.env.VITE_RESERVAS as string | undefined) ?? 'https://deskathon-reservas.deskathon-clientes.workers.dev').replace(/\/$/, '');

export function ligaCompleta(liga: string): string {
  return /^https?:\/\//.test(liga) ? liga : RESERVAS + liga;
}

export function Publicado({ nombre, liga }: { nombre: string; liga: string }) {
  const url = ligaCompleta(liga);
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 2500); } catch { /* sin portapapeles */ }
  };
  return (
    <section className="publicado" aria-labelledby="publicado-titulo">
      <p className="publicado__chispa" aria-hidden="true">✓</p>
      <h1 id="publicado-titulo" className="publicado__titulo" tabIndex={-1} data-enfocar>{nombre} ya recibe citas</h1>
      <a className="publicado__liga" href={url} target="_blank" rel="noreferrer">{url.replace(/^https?:\/\//, '')}</a>
      <div className="publicado__botones">
        <button type="button" className="boton boton--grande" onClick={copiar}>{copiado ? 'Copiada' : 'Copiar liga'}</button>
        <a className="boton boton--principal boton--grande" href="/">Ir a mi panel</a>
      </div>
      <p className="visually-hidden" role="status">{copiado ? 'Liga copiada' : ''}</p>
    </section>
  );
}
