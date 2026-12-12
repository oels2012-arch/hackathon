/** Flujo: revisar sesión (loader) → entrada (sesión demo) → vista general. Sin red → problema con reintento. */
import { useCallback, useEffect, useState } from 'react';
import { api } from './datos/api';
import { FalloInterno } from './datos/cliente';
import { Cargador, Marco, Problema } from './pantallas/comunes';
import { Entrada } from './pantallas/Entrada';
import { General, type DatosGeneral } from './pantallas/General';

type Estado =
  | { paso: 'cargando' }
  | { paso: 'entrada'; error?: string }
  | { paso: 'general'; datos: DatosGeneral }
  | { paso: 'problema'; mensaje: string };

export function App() {
  const [estado, setEstado] = useState<Estado>({ paso: 'cargando' });

  const cargar = useCallback(async () => {
    setEstado({ paso: 'cargando' });
    try {
      await api.yo();
      const [resumen, porDia, negocios, eventos] = await Promise.all([api.resumen(), api.porDia(), api.negocios(), api.eventos()]);
      setEstado({ paso: 'general', datos: { resumen, porDia, negocios, eventos } });
    } catch (e) {
      if (e instanceof FalloInterno && e.sinSesion) return setEstado({ paso: 'entrada' });
      setEstado({ paso: 'problema', mensaje: e instanceof FalloInterno ? e.message : 'Algo salió mal. Intenta en un momento.' });
    }
  }, []);

  useEffect(() => { void cargar(); }, [cargar]);

  const entrar = async () => {
    try {
      await api.entrarDemo();
      await cargar();
    } catch (e) {
      setEstado({ paso: 'entrada', error: e instanceof FalloInterno ? e.message : 'No pudimos entrar. Intenta de nuevo.' });
    }
  };

  return (
    <Marco conMenu={estado.paso === 'general'}>
      {estado.paso === 'cargando' && <Cargador texto="Trayendo la operación…" />}
      {estado.paso === 'entrada' && <Entrada error={estado.error} alEntrar={entrar} />}
      {estado.paso === 'general' && <General datos={estado.datos} />}
      {estado.paso === 'problema' && (
        <Problema titulo="Sin conexión" texto={estado.mensaje} accion={{ texto: 'Intentar de nuevo', hacer: () => void cargar() }} />
      )}
    </Marco>
  );
}
