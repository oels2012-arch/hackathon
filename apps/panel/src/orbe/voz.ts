/**
 * Voz — plan B (design §4): dictado del navegador. Solo escucha y entrega el texto; el que decide es el catálogo.
 * Cuando ElevenLabs esté listo (adr/0003) se cambia aquí sin tocar el orbe.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

interface Reconocedor {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}

function crear(): Reconocedor | null {
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  const C = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return C ? new C() : null;
}

export function useVoz(alTerminar: (texto: string) => void) {
  const [escuchando, setEscuchando] = useState(false);
  const [parcial, setParcial] = useState('');
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Reconocedor | null>(null);
  const texto = useRef('');
  const disponible = typeof window !== 'undefined' && !!crear();

  useEffect(() => () => rec.current?.abort(), []);

  const empezar = useCallback(() => {
    const r = crear();
    if (!r) { setError('Tu navegador no escucha. Escribe tu pregunta.'); return; }
    rec.current = r;
    texto.current = '';
    setParcial('');
    setError(null);
    r.lang = 'es-MX';
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      let t = '';
      for (let i = 0; i < e.results.length; i++) t += e.results[i]![0]!.transcript;
      texto.current = t;
      setParcial(t);
    };
    r.onerror = (e) => { if (e.error !== 'aborted' && e.error !== 'no-speech') setError('No te escuché bien. Intenta otra vez o escribe.'); };
    r.onend = () => {
      setEscuchando(false);
      const t = texto.current.trim();
      if (t) alTerminar(t);
    };
    setEscuchando(true);
    r.start();
  }, [alTerminar]);

  const parar = useCallback(() => rec.current?.stop(), []);

  return { disponible, escuchando, parcial, error, empezar, parar };
}
