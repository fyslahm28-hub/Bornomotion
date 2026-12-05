import type { MusicStyle, SceneItem } from '../types/bornomotion';

/**
 * Generates clean procedural ambient music & soundscapes using Web Audio API
 * so the 11 v17 music styles play smoothly offline without fragile external URLs.
 */
export class AmbientAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stopNodes: Array<() => void> = [];
  private activeStyle: MusicStyle = 'none';

  public start(style: MusicStyle, volume: number) {
    this.stop();
    if (style === 'none') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = Math.max(0, Math.min(1, volume));
    this.masterGain.connect(this.ctx.destination);
    this.activeStyle = style;

    if (style === 'rain' || style === 'ocean' || style === 'nature' || style === 'forest') {
      this.createFilteredNoise(style);
    } else if (style === 'night-crickets') {
      this.createCricketPulse();
    } else {
      this.createHarmonicPad(style);
    }
  }

  public setVolume(volume: number) {
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)), this.ctx.currentTime, 0.08);
    }
  }

  public getStyle(): MusicStyle {
    return this.activeStyle;
  }

  public stop() {
    for (const fn of this.stopNodes) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    this.stopNodes = [];
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch {
        // ignore
      }
      this.ctx = null;
    }
    this.masterGain = null;
    this.activeStyle = 'none';
  }

  private createFilteredNoise(style: MusicStyle) {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.03 * white) / 1.03;
      lastOut = data[i];
      data[i] *= 2.8;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = style === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.value =
      style === 'rain' ? 1200 : style === 'ocean' ? 420 : style === 'forest' ? 680 : 540;
    filter.Q.value = style === 'rain' ? 0.8 : 1.4;

    noise.connect(filter);
    filter.connect(this.masterGain);
    noise.start();
    this.stopNodes.push(() => noise.stop());
  }

  private createCricketPulse() {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 4150;
    amp.gain.value = 0.04;
    osc.connect(amp);
    amp.connect(this.masterGain);
    osc.start();

    const interval = window.setInterval(() => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      amp.gain.cancelScheduledValues(now);
      amp.gain.setValueAtTime(0.01, now);
      amp.gain.linearRampToValueAtTime(0.08, now + 0.05);
      amp.gain.linearRampToValueAtTime(0.01, now + 0.16);
    }, 620);

    this.stopNodes.push(() => {
      clearInterval(interval);
      osc.stop();
    });
  }

  private createHarmonicPad(style: MusicStyle) {
    if (!this.ctx || !this.masterGain) return;
    const freqs =
      style === 'deep-space'
        ? [55, 110, 164.8]
        : style === 'cinematic-drone'
          ? [73.4, 110, 146.8]
          : style === 'calm-strings-pad'
            ? [130.8, 196, 261.6, 329.6]
            : style === 'soft-hum'
              ? [110, 220]
              : [146.8, 220, 293.6];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    filter.connect(this.masterGain);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = style === 'calm-strings-pad' ? 'triangle' : 'sine';
      osc.frequency.value = f;
      gain.gain.value = 0.14 / freqs.length;
      osc.connect(gain);
      gain.connect(filter);
      osc.start();
      this.stopNodes.push(() => osc.stop());
    }
  }
}

export function generateSrtFromScenes(scenes: SceneItem[]): string {
  let cursor = 0;
  return scenes
    .map((sc, idx) => {
      const start = formatSrtTime(cursor);
      cursor += Math.max(1, sc.durationSec);
      const end = formatSrtTime(cursor);
      const text = sc.subtitleText || sc.narration || sc.onScreenText || sc.title;
      return `${idx + 1}\n${start} --> ${end}\n${text.trim()}`;
    })
    .join('\n\n');
}

function formatSrtTime(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = Math.floor(totalSec % 60);
  const ms = Math.round((totalSec - Math.floor(totalSec)) * 1000);
  const pad = (n: number, len = 2) => String(n).padStart(len, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)},${pad(ms, 3)}`;
}

export function getAspectDimensions(
  aspectRatio: '9:16' | '16:9' | '1:1' | '4:5',
  quality: '720p' | '1080p' | '4K' = '1080p',
): { width: number; height: number } {
  const scale = quality === '720p' ? 720 : quality === '4K' ? 2160 : 1080;
  if (aspectRatio === '9:16') {
    return { width: Math.round((scale * 9) / 16), height: scale };
  }
  if (aspectRatio === '1:1') {
    return { width: scale, height: scale };
  }
  if (aspectRatio === '4:5') {
    return { width: Math.round((scale * 4) / 5), height: scale };
  }
  return { width: Math.round((scale * 16) / 9), height: scale };
}
