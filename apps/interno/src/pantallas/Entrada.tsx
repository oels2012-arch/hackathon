/** Entrada del equipo interno: por ahora solo la sesión demo de api-interna (POST /sesion/demo). */
import { useState } from 'react';

export function Entrada({ error, alEntrar }: { error?: string; alEntrar: () => Promise<void> }) {
  const [entrando, setEntrando] = useState(false);
  return (
    <section className="entrada" aria-labelledby="entrada-titulo">
      <h1 id="entrada-titulo" className="titulo titulo--grande">La operación, de un vistazo.</h1>
      <p className="bajada">Negocios, citas y lo recuperado con la lista de espera. Solo para el equipo.</p>
      {error && <p className="aviso" role="alert">{error}</p>}
      <button
        type="button"
        className="boton"
        disabled={entrando}
        onClick={async () => { setEntrando(true); await alEntrar(); setEntrando(false); }}
      >
        {entrando ? 'Entrando…' : 'Entrar como equipo (demo)'}
      </button>
    </section>
  );
}
