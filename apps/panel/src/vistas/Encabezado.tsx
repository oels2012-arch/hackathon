/** Arranque de cada vista: título + frase-insight (R15). */
export function Encabezado({ titulo, frase }: { titulo: string; frase?: string }) {
  return (
    <header className="vista__encabezado">
      <h1 className="vista__titulo" tabIndex={-1} data-enfocar>{titulo}</h1>
      {frase && <p className="vista__frase">{frase}</p>}
    </header>
  );
}

export function Cargando() {
  return <p className="vista__cargando" role="status">Armando la pantalla…</p>;
}

export function Vacio({ frase }: { frase: string }) {
  return <p className="vista__vacio">{frase}</p>;
}
