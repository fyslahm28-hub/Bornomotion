// src/utils/syncedVoice.ts — one voice clip per scene, scene lengths follow the REAL voice length, merged into one WAV.
// The merged WAV is stored in project.audio.voiceoverDataUrl, so the existing preview + server MP4 render keep working.
export interface VoiceScene { id: string; narration: string; durationSec: number; }
export interface SyncedVoiceOptions {
  tts: (text: string) => Promise<ArrayBuffer>;                       // returns encoded audio (mp3/wav) for one scene
  decode: (data: ArrayBuffer) => Promise<{ sampleRate: number; channel: Float32Array }>; // mono PCM
  pad?: number;                                                      // seconds of air after each line (default 0.35)
  minScene?: number;                                                 // never shorter than this (default 2)
  onProgress?: (done: number, total: number) => void;
}
export interface SyncedVoiceResult { scenes: VoiceScene[]; wav: ArrayBuffer; totalSec: number; }

export function planTimeline(voiceSecs: number[], current: number[], pad = 0.35, minScene = 2): { durations: number[]; starts: number[]; total: number } {
  const durations = voiceSecs.map((v, i) => (v > 0 ? Math.max(minScene, +(v + pad).toFixed(2)) : Math.max(minScene, current[i] || minScene)));
  const starts: number[] = []; let acc = 0; for (const d of durations) { starts.push(+acc.toFixed(3)); acc += d; }
  return { durations, starts, total: +acc.toFixed(3) };
}

export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const s = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return buf;
}

export async function buildSyncedVoiceover(scenes: VoiceScene[], o: SyncedVoiceOptions): Promise<SyncedVoiceResult> {
  const clips: Array<{ sr: number; ch: Float32Array } | null> = [];
  for (let i = 0; i < scenes.length; i++) {
    const text = (scenes[i].narration || '').replace(/\[[^\]]*\]/g, '').trim();
    if (!text) clips.push(null); else { const d = await o.decode(await o.tts(text)); clips.push({ sr: d.sampleRate, ch: d.channel }); }
    o.onProgress?.(i + 1, scenes.length);
  }
  const sr = clips.find(Boolean)?.sr || 24000;
  const plan = planTimeline(clips.map((c) => (c ? c.ch.length / c.sr : 0)), scenes.map((s) => s.durationSec), o.pad ?? 0.35, o.minScene ?? 2);
  const out = new Float32Array(Math.ceil(plan.total * sr) + sr);
  clips.forEach((c, i) => { if (!c) return; const off = Math.round(plan.starts[i] * sr); const ratio = c.sr / sr; for (let n = 0; n < c.ch.length / ratio && off + n < out.length; n++) out[off + n] = c.ch[Math.min(c.ch.length - 1, Math.floor(n * ratio))]; });
  return { scenes: scenes.map((s, i) => ({ ...s, durationSec: plan.durations[i] })), wav: encodeWav(out, sr), totalSec: plan.total };
}

/** Browser glue: wires fetch(/api/narration/tts) + WebAudio decode. `postTts(text)` must return the endpoint's dataUrl. */
export async function browserSyncedVoice(scenes: VoiceScene[], postTts: (text: string) => Promise<string>, onProgress?: (d: number, t: number) => void) {
  const AC: typeof AudioContext = (window as any).AudioContext || (window as any).webkitAudioContext; const ac = new AC();
  try {
    const r = await buildSyncedVoiceover(scenes, {
      onProgress,
      tts: async (text) => (await fetch(await postTts(text))).arrayBuffer(),
      decode: async (buf) => { const a = await ac.decodeAudioData(buf.slice(0)); const ch = a.getChannelData(0); return { sampleRate: a.sampleRate, channel: new Float32Array(ch) }; },
    });
    const blob = new Blob([r.wav], { type: 'audio/wav' });
    const dataUrl: string = await new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.onerror = rej; f.readAsDataURL(blob); });
    return { scenes: r.scenes, voiceoverDataUrl: dataUrl, totalSec: r.totalSec };
  } finally { void ac.close(); }
}
