/**
 * Lo grabado (webm/ogg/mp4, según el navegador) → WAV 16 kHz mono de 16 bits.
 * Whisper lo entiende siempre y pesa poco (~32 KB por segundo).
 */
export const HZ = 16_000;

export async function aWav(grabado: Blob): Promise<Blob> {
  const crudo = await grabado.arrayBuffer();
  const dec = new AudioContext();
  try {
    const audio = await dec.decodeAudioData(crudo);
    const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(audio.duration * HZ)), HZ);
    const src = off.createBufferSource();
    src.buffer = audio;
    src.connect(off.destination);
    src.start();
    const mono = await off.startRendering();
    return new Blob([codificarWav(mono.getChannelData(0), HZ)], { type: 'audio/wav' });
  } finally {
    void dec.close();
  }
}

export function codificarWav(muestras: Float32Array, hz: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + muestras.length * 2);
  const v = new DataView(buf);
  const txt = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); v.setUint32(4, 36 + muestras.length * 2, true); txt(8, 'WAVE');
  txt(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, hz, true); v.setUint32(28, hz * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  txt(36, 'data'); v.setUint32(40, muestras.length * 2, true);
  for (let i = 0; i < muestras.length; i++) {
    const s = Math.max(-1, Math.min(1, muestras[i]!));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buf;
}
