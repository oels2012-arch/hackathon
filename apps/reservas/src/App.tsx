/** Rutas de la página: /<slug> (o /negocios/<slug>, la liga que da el alta) para apartar, /cancelar/<token> para cancelar. La raíz lleva al negocio de ejemplo (demo). */
import { Reservar } from './pantallas/Reservar';
import { Cancelar } from './pantallas/Cancelar';
import { Marco, Problema } from './pantallas/comunes';

const SLUG_DEMO = 'el-guero-barberia';

export function App() {
  const partes = location.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if (partes[0] === 'cancelar' && partes[1]) return <Cancelar token={partes[1]} />;
  if (partes.length === 1 && partes[0]) return <Reservar slug={partes[0]} />;
  if (partes.length === 2 && partes[0] === 'negocios' && partes[1]) return <Reservar slug={partes[1]} />;
  if (partes.length === 0) {
    location.replace(`/${SLUG_DEMO}${location.search}`);
    return null;
  }
  return (
    <Marco>
      <Problema titulo="Esta liga no lleva a ningún lado" texto="Abre la liga que te mandó tu negocio para apartar tu cita." />
    </Marco>
  );
}
