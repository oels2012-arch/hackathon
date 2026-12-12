/** La estrellita (referencia de Eddy): acento gráfico detrás de la cifra protagonista. Color por tono. */
const BRAZOS: [number, number][] = [[-102, 36], [-22, 50], [48, 28], [140, 46], [208, 30]];

function ruta(interior = 13): string {
  const p = (ang: number, r: number) => [50 + Math.cos((ang * Math.PI) / 180) * r, 50 + Math.sin((ang * Math.PI) / 180) * r].map((n) => n.toFixed(2)).join(',');
  let d = `M${p(BRAZOS[0]![0], BRAZOS[0]![1])}`;
  BRAZOS.forEach(([a], i) => {
    const [sa, sl] = BRAZOS[(i + 1) % BRAZOS.length]!;
    const sig = sa + (i === BRAZOS.length - 1 ? 360 : 0);
    const medio = (a + sig) / 2;
    d += ` Q${p(a + 10, interior + 5)} ${p(medio, interior)} Q${p(sig - 10, interior + 5)} ${p(sig, sl)}`;
  });
  return d + ' Z';
}
const RUTA = ruta();

export function Estrella({ className = '' }: { className?: string }) {
  return (
    <svg className={`estrella ${className}`} viewBox="0 0 100 100" aria-hidden="true">
      <path d={RUTA} />
      <path d={RUTA} transform="translate(50 50) scale(0.32) translate(-50 -50)" className="estrella__hueco" />
    </svg>
  );
}
