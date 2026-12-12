/** Loader de la marca: la é de ¡YAKéDO! es un reloj; sus manecillas giran mientras carga. */
export function RelojE({ texto = 'Cargando' }: { texto?: string }) {
  return (
    <span className="reloj-e" role="status">
      <svg className="reloj-e__dibujo" viewBox="0 0 48 56" aria-hidden="true">
        <path className="reloj-e__acento" d="M27 3 34 10" />
        <circle className="reloj-e__cara" cx="24" cy="33" r="19" />
        <path className="reloj-e__barra" d="M5 33h38" />
        <g className="reloj-e__minutero"><path d="M24 33V18" /></g>
        <g className="reloj-e__horario"><path d="M24 33h9" /></g>
        <circle className="reloj-e__centro" cx="24" cy="33" r="2.4" />
      </svg>
      <span className="visually-hidden">{texto}</span>
    </span>
  );
}
