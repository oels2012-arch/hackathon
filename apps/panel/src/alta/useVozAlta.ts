/**
 * Voz del alta: el MISMO agente del panel (voz IQUORA), en su rama "modo alta" de ElevenLabs (branchId), con las
 * client tools de herramientasAlta.ts. No toca la rama principal del agente ni el hook del panel (useAsistente).
 * Si no hay rama configurada, ni micrófono, ni red: el alta sigue por escritura con /alta/siguiente (R5).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Conversation } from '@elevenlabs/client'; // T-053: se carga al abrir la plática
import { AGENTE_ID, type EstadoAsistente } from '../asistente/useAsistente';
import type { FlujoAlta } from './flujo';
import { herramientasAlta, type ManosAlta } from './herramientasAlta';

/** Rama "modo alta" del agente. Vacía = la voz del alta todavía no está aprobada: solo escritura. */
export const RAMA_ALTA = (import.meta.env.VITE_ELEVENLABS_RAMA_ALTA as string | undefined) ?? '';

type Sesion = Awaited<ReturnType<typeof Conversation.startSession>>;

export function useVozAlta(flujo: FlujoAlta, manos: ManosAlta) {
  const [estado, setEstado] = useState<EstadoAsistente>('reposo');
  const [modoVoz, setModoVoz] = useState(false);
  const [dicho, setDicho] = useState('');
  const [oido, setOido] = useState('');
  const voz = useRef<Sesion | null>(null);
  const manosRef = useRef(manos);
  manosRef.current = manos;

  const alternar = useCallback(async () => {
    if (voz.current) { await voz.current.endSession(); voz.current = null; setModoVoz(false); setEstado('reposo'); return; }
    if (!RAMA_ALTA) { setDicho('La voz del alta llega pronto. Por ahora toca Escribir.'); return; }
    const a = flujo.estado.avance;
    setEstado('conectando');
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });
      const v = a?.vocabulario;
      const { Conversation } = await import('@elevenlabs/client');
      voz.current = await Conversation.startSession({
        agentId: AGENTE_ID,
        branchId: RAMA_ALTA,
        connectionType: 'webrtc',
        dynamicVariables: {
          modo: 'alta',
          negocio: a?.negocio.nombre ?? 'tu negocio',
          paso: a?.paso ?? 'negocio',
          dueno: 'dueño',
          hoy: new Date().toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }),
          clientes: v?.clientes ?? 'clientes', personas: v?.personas ?? 'personas', persona: v?.persona ?? 'persona', servicios: v?.servicios ?? 'servicios',
          equipo: '', catalogo: '',
        },
        clientTools: herramientasAlta(flujo, { abrirArchivo: (q) => manosRef.current.abrirArchivo(q) }),
        onMessage: ({ message, role, source }: { message: string; role?: string; source?: string }) => {
          if ((role ?? source) === 'user') setOido(message); else setDicho(message);
        },
        onModeChange: ({ mode }: { mode: 'speaking' | 'listening' }) => setEstado(mode === 'speaking' ? 'hablando' : 'escuchando'),
        onDisconnect: () => { voz.current = null; setModoVoz(false); setEstado('reposo'); },
      } as unknown as Parameters<typeof Conversation.startSession>[0]);
      setModoVoz(true);
      setEstado('escuchando');
    } catch {
      voz.current = null;
      setEstado('reposo');
      setDicho('No pude abrir el micrófono o la conexión. Toca Escribir y seguimos.');
    }
  }, [flujo]);

  /** Lo que se escribe mientras hay voz va a la MISMA sesión (R4). */
  const enviar = useCallback((texto: string): boolean => {
    if (!voz.current) return false;
    voz.current.sendUserMessage(texto);
    setOido(texto);
    return true;
  }, []);

  const volumen = useCallback((): number => {
    const s = voz.current;
    if (!s) return 0;
    try { return Math.max(s.getInputVolume(), s.getOutputVolume()); } catch { return 0; }
  }, []);

  useEffect(() => () => { void voz.current?.endSession(); }, []);

  return { estado, modoVoz, dicho, oido, alternar, enviar, volumen, limpiarDicho: () => setDicho('') };
}
