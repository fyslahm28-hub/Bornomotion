import type { MusicStyle, SceneItem } from '../types/bornomotion';
import { normalizeMusicStyleId, normalizeSfxId, SFX_BEDS, stripVoiceTags } from './bornoCatalog';

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SynthContext {
  octx: BaseAudioContext;
  master: AudioNode;
  noise: AudioBuffer;
  stopList?: Array<() => void>;
}

function makeNoise(octx: BaseAudioContext, seed = 1234): AudioBuffer {
  const sr = octx.sampleRate || 44100;
  const len = 3 * sr;
  const buf = octx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const rnd = mulberry32(seed);
  for (let i = 0; i < len; i++) {
    d[i] = rnd() * 2 - 1;
  }
  return buf;
}

function sTone(
  snd: SynthContext,
  t0: number,
  f0: number,
  f1: number,
  dur: number,
  vol: number,
  type: OscillatorType = 'sine',
  att = 0.005,
) {
  const { octx, master } = snd;
  const o = octx.createOscillator();
  const g = octx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(1, f0), t0);
  if (f1 && f1 !== f0) {
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  }
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t0 + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.1);
  snd.stopList?.push(() => {
    try {
      o.stop();
    } catch {
      // ignore
    }
  });
}

function sNoise(
  snd: SynthContext,
  t0: number,
  dur: number,
  vol: number,
  fType: BiquadFilterType,
  f0: number,
  f1 = 0,
  Q = 1,
  att = 0.01,
) {
  const { octx, master, noise } = snd;
  const s = octx.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  const f = octx.createBiquadFilter();
  f.type = fType;
  f.frequency.setValueAtTime(Math.max(10, f0), t0);
  f.Q.value = Q;
  if (f1) {
    f.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t0 + dur);
  }
  const g = octx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t0 + att);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f);
  f.connect(g);
  g.connect(master);
  s.start(t0);
  s.stop(t0 + dur + 0.1);
  snd.stopList?.push(() => {
    try {
      s.stop();
    } catch {
      // ignore
    }
  });
}

function sBed(
  snd: SynthContext,
  t0: number,
  dur: number,
  vol: number,
  setup: (gainNode: GainNode, tt: number, dd: number) => void,
) {
  const d = Math.max(1.2, dur);
  const { octx, master } = snd;
  const g = octx.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.6);
  g.gain.setValueAtTime(vol, t0 + Math.max(0.6, d - 0.6));
  g.gain.linearRampToValueAtTime(0, t0 + d);
  g.connect(master);
  setup(g, t0, d);
}

type SfxSynthFn = (snd: SynthContext, t0: number, v: number, d?: number, seed?: number) => void;

/**
 * All 102 procedural WebAudio sound effects from Borno Motion Agent Catalog (§7, §14.5, §15.5)
 */
export const SFX_SYNTH: Record<string, SfxSynthFn> = {
  whoosh(snd, t0, v) {
    sNoise(snd, t0, 0.9, v, 'bandpass', 300, 3200, 1.2);
    sNoise(snd, t0 + 0.45, 0.45, v * 0.7, 'bandpass', 3200, 500, 1.2);
  },
  whoosh_soft(snd, t0, v) {
    sNoise(snd, t0, 0.7, v * 0.7, 'lowpass', 900, 0, 1);
  },
  ding(snd, t0, v) {
    sTone(snd, t0, 1318, 0, 1.4, v);
    sTone(snd, t0, 2636, 0, 1, v * 0.4);
    sTone(snd, t0, 3950, 0, 0.7, v * 0.18);
  },
  chime(snd, t0, v) {
    [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => sTone(snd, t0 + i * 0.12, f, 0, 1.1, v * 0.5));
  },
  bell(snd, t0, v) {
    [1, 2.76, 5.4, 8.93].forEach((m, i) => sTone(snd, t0, 523 * m, 0, 3, v * (0.6 / (i + 1))));
  },
  drop(snd, t0, v) {
    // "আপনার হাত" spec: two droplets — main glide 420→1320 Hz, second at +0.11s (300→820 Hz).
    sTone(snd, t0, 420, 1320, 0.3, v);
    sTone(snd, t0 + 0.11, 300, 820, 0.3, v * 0.35);
  },
  bead(snd, t0, v) {
    // Spec "bead": short tick — bandpassed noise tick + quieter second tick at +0.05s.
    sNoise(snd, t0, 0.05, v * 0.9, 'bandpass', 2400, 0, 2);
    sTone(snd, t0, 1150, 0, 0.03, v * 0.5);
    sNoise(snd, t0 + 0.05, 0.04, v * 0.5, 'bandpass', 2400, 0, 2);
  },
  air(snd, t0, v) {
    // Spec "air": 0.70s gaussian band sweep 250→1500 Hz, sin² rise / cos² fall.
    sNoise(snd, t0, 0.7, v * 0.8, 'bandpass', 250, 1500, 1);
  },
  leaf(snd, t0, v) {
    // Spec "leaf": 0.60s bandpassed noise 2600–6500 Hz, slow attack, soft decay.
    sNoise(snd, t0, 0.6, v * 0.8, 'bandpass', 4500, 0, 1, 0.2);
  },
  wood(snd, t0, v) {
    // Spec "wood": soft knock — low sine glide 240→170 Hz + knock noise.
    sTone(snd, t0, 240, 170, 0.18, v);
    sNoise(snd, t0, 0.03, v * 0.7, 'bandpass', 1100, 0, 1);
  },
  hush(snd, t0, v) {
    // Spec "hush": 0.42s low breath — heavily lowpassed noise, slow attack.
    sNoise(snd, t0, 0.42, v * 0.7, 'lowpass', 480, 0, 1, 0.1);
  },
  water(snd, t0, v, d = 2.5) {
    sBed(snd, t0, d, v, (g, tt, dd) => {
      const { octx, noise } = snd;
      const s = octx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = octx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 600;
      f.Q.value = 0.8;
      const lfo = octx.createOscillator();
      const lg = octx.createGain();
      lfo.frequency.value = 0.1;
      lg.gain.value = 220;
      lfo.connect(lg);
      lg.connect(f.frequency);
      s.connect(f);
      f.connect(g);
      s.start(tt);
      s.stop(tt + dd);
      lfo.start(tt);
      lfo.stop(tt + dd);
    });
  },
  wind(snd, t0, v, d = 2.5) {
    sBed(snd, t0, d, v * 0.8, (g, tt, dd) => {
      const { octx, noise } = snd;
      const s = octx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = octx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 400;
      const lfo = octx.createOscillator();
      const lg = octx.createGain();
      lfo.frequency.value = 0.07;
      lg.gain.value = 180;
      lfo.connect(lg);
      lg.connect(f.frequency);
      s.connect(f);
      f.connect(g);
      s.start(tt);
      s.stop(tt + dd);
      lfo.start(tt);
      lfo.stop(tt + dd);
    });
  },
  birds(snd, t0, v, d = 2.5, seed = 7) {
    const rnd = mulberry32(seed);
    let tt = t0;
    while (tt < t0 + d) {
      const n = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) {
        sTone(snd, tt + k * 0.12, 2400 + rnd() * 2200, 1800 + rnd() * 2600, 0.09, v * 0.4);
      }
      tt += 3.5 + rnd() * 4;
    }
  },
  rain(snd, t0, v, d = 2.5) {
    sBed(snd, t0, d, v * 0.6, (g, tt, dd) => {
      const { octx, noise } = snd;
      const s = octx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const hp = octx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1500;
      const lp = octx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 8000;
      s.connect(hp);
      hp.connect(lp);
      lp.connect(g);
      s.start(tt);
      s.stop(tt + dd);
    });
  },
  thunder(snd, t0, v) {
    sNoise(snd, t0, 3.5, v, 'lowpass', 160, 0, 1, 0.25);
  },
  heartbeat(snd, t0, v, d = 2.2) {
    let tt = t0;
    while (tt < t0 + d) {
      sTone(snd, tt, 62, 40, 0.16, v * 0.9);
      sTone(snd, tt + 0.28, 58, 38, 0.14, v * 0.6);
      tt += 0.95;
    }
  },
  tick(snd, t0, v) {
    sNoise(snd, t0, 0.03, v * 0.8, 'bandpass', 3000, 0, 4);
  },
  pop(snd, t0, v) {
    sTone(snd, t0, 650, 140, 0.09, v);
  },
  impact(snd, t0, v) {
    sTone(snd, t0, 95, 36, 0.4, v);
    sNoise(snd, t0, 0.25, v * 0.8, 'lowpass', 500, 0, 1);
  },
  riser(snd, t0, v) {
    sNoise(snd, t0, 1.5, v, 'bandpass', 200, 6500, 1.5, 0.05);
  },
  sparkle(snd, t0, v, _d, seed = 21) {
    const rnd = mulberry32(seed);
    for (let k = 0; k < 9; k++) {
      sTone(snd, t0 + rnd() * 0.9, 3000 + rnd() * 5000, 0, 0.18, v * 0.4);
    }
  },
  page_flip(snd, t0, v) {
    sNoise(snd, t0, 0.07, v * 0.7, 'bandpass', 1200, 0, 2);
    sNoise(snd, t0 + 0.09, 0.07, v * 0.7, 'bandpass', 900, 0, 2);
  },
  splash(snd, t0, v) {
    sNoise(snd, t0, 0.3, v * 0.8, 'lowpass', 1200, 0, 1);
    sTone(snd, t0 + 0.05, 900, 300, 0.2, v * 0.5);
  },
  fire(snd, t0, v, d = 2.5, seed = 31) {
    const rnd = mulberry32(seed);
    sBed(snd, t0, d, v * 0.35, (g, tt, dd) => {
      const { octx, noise } = snd;
      const s = octx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = octx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 300;
      s.connect(f);
      f.connect(g);
      s.start(tt);
      s.stop(tt + dd);
    });
    let tt = t0;
    while (tt < t0 + d) {
      sNoise(snd, tt, 0.02, v * 0.5, 'bandpass', 1800 + rnd() * 2200, 0, 6);
      tt += 0.08 + rnd() * 0.35;
    }
  },
  success(snd, t0, v) {
    [523.25, 659.25, 783.99].forEach((f, i) => sTone(snd, t0 + i * 0.13, f, 0, 0.9, v * 0.55));
  },
  glitch(snd, t0, v, _d, seed = 41) {
    const rnd = mulberry32(seed);
    for (let k = 0; k < 6; k++) {
      sTone(snd, t0 + k * 0.06, 200 + rnd() * 2400, 0, 0.05, v * 0.5, 'square');
    }
  },
  zap(snd, t0, v) {
    sTone(snd, t0, 3000, 200, 0.3, v, 'sawtooth');
    sNoise(snd, t0, 0.2, v * 0.5, 'highpass', 2000, 0, 1);
  },
  bubble(snd, t0, v) {
    sTone(snd, t0, 400, 900, 0.12, v * 0.7);
    sTone(snd, t0 + 0.14, 500, 1000, 0.1, v * 0.5);
  },
  magic(snd, t0, v) {
    [880, 1108.7, 1318.5, 1760, 2217.5].forEach((f, i) => sTone(snd, t0 + i * 0.07, f, 0, 0.5, v * 0.45));
    sTone(snd, t0, 3520, 0, 1, v * 0.12);
  },
  swoosh_up(snd, t0, v) {
    sNoise(snd, t0, 0.5, v * 0.7, 'bandpass', 300, 3200, 1.2);
  },
  swoosh_down(snd, t0, v) {
    sNoise(snd, t0, 0.5, v * 0.7, 'bandpass', 3200, 300, 1.2);
  },
  camera_shutter(snd, t0, v) {
    sNoise(snd, t0, 0.03, v * 0.8, 'bandpass', 3000, 0, 4);
    sNoise(snd, t0 + 0.03, 0.03, v * 0.8, 'bandpass', 3000, 0, 4);
  },
  click(snd, t0, v) {
    sNoise(snd, t0, 0.02, v * 0.8, 'bandpass', 2500, 0, 4);
  },
  key_type(snd, t0, v) {
    for (let k = 0; k < 3; k++) {
      sNoise(snd, t0 + k * 0.07, 0.02, v * 0.7, 'bandpass', 2000, 0, 4);
    }
  },
  paper_rustle(snd, t0, v) {
    sNoise(snd, t0, 0.4, v * 0.6, 'highpass', 1200, 2500, 1);
  },
  clock_tick(snd, t0, v) {
    sNoise(snd, t0, 0.03, v * 0.8, 'bandpass', 2500, 0, 4);
  },
  clock_chime(snd, t0, v) {
    sTone(snd, t0, 392, 0, 1.6, v * 0.6);
    sTone(snd, t0 + 0.4, 587, 0, 1.6, v * 0.5);
  },
  door_open(snd, t0, v) {
    sTone(snd, t0, 180, 90, 0.5, v * 0.5, 'sawtooth');
    sNoise(snd, t0, 0.5, v * 0.3, 'lowpass', 500, 0, 1);
  },
  footsteps(snd, t0, v) {
    sTone(snd, t0, 90, 50, 0.12, v * 0.8);
    sTone(snd, t0 + 0.35, 90, 50, 0.12, v * 0.8);
  },
  crowd_murmur(snd, t0, v, d = 2.5) {
    sBed(snd, t0, d, v * 0.6, (g, tt, dd) => {
      const { octx, noise } = snd;
      const s = octx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = octx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 400;
      const lfo = octx.createOscillator();
      const lg = octx.createGain();
      lfo.frequency.value = 0.08;
      lg.gain.value = 120;
      lfo.connect(lg);
      lg.connect(f.frequency);
      s.connect(f);
      f.connect(g);
      s.start(tt);
      s.stop(tt + dd);
      lfo.start(tt);
      lfo.stop(tt + dd);
    });
  },
  water_drip(snd, t0, v) {
    sTone(snd, t0, 1200, 300, 0.1, v * 0.8);
    sTone(snd, t0 + 0.15, 1200, 300, 0.1, v * 0.25);
  },
  stream(snd, t0, v, d = 2.5) {
    sBed(snd, t0, d, v * 0.7, (g, tt, dd) => {
      const { octx, noise } = snd;
      const s = octx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = octx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      f.Q.value = 0.8;
      const lfo = octx.createOscillator();
      const lg = octx.createGain();
      lfo.frequency.value = 0.12;
      lg.gain.value = 300;
      lfo.connect(lg);
      lg.connect(f.frequency);
      s.connect(f);
      f.connect(g);
      s.start(tt);
      s.stop(tt + dd);
      lfo.start(tt);
      lfo.stop(tt + dd);
    });
  },
  ocean_waves(snd, t0, v, d = 2.5) {
    sBed(snd, t0, d, v * 0.7, (g, tt, dd) => {
      const { octx, noise } = snd;
      const s = octx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = octx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 500;
      const wg = octx.createGain();
      wg.gain.value = 0.6;
      const lfo = octx.createOscillator();
      const lg = octx.createGain();
      lfo.frequency.value = 0.14;
      lg.gain.value = 0.4;
      lfo.connect(lg);
      lg.connect(wg.gain);
      s.connect(f);
      f.connect(wg);
      wg.connect(g);
      s.start(tt);
      s.stop(tt + dd);
      lfo.start(tt);
      lfo.stop(tt + dd);
    });
  },
  crickets(snd, t0, v, d = 2.5, seed = 13) {
    const rnd = mulberry32(seed);
    let tt = t0;
    while (tt < t0 + d) {
      sTone(snd, tt, 4100 + rnd() * 200, 0, 0.05, v * 0.35);
      tt += 0.16 + rnd() * 0.06;
    }
  },
  owl(snd, t0, v) {
    sTone(snd, t0, 400, 350, 0.3, v * 0.7);
    sTone(snd, t0 + 0.45, 400, 350, 0.3, v * 0.7);
  },
  wind_chime(snd, t0, v, d = 2.5, seed = 17) {
    const rnd = mulberry32(seed);
    const notes = [1568, 1760, 2093, 2349, 2637];
    let tt = t0;
    while (tt < t0 + d) {
      sTone(snd, tt, notes[Math.floor(rnd() * notes.length)], 0, 1.2, v * 0.35);
      tt += 0.8 + rnd() * 1.8;
    }
  },
  singing_bowl(snd, t0, v) {
    sTone(snd, t0, 432, 0, 3, v * 0.6);
    sTone(snd, t0, 864, 0, 3, v * 0.25);
  },
  gong(snd, t0, v) {
    sTone(snd, t0, 98, 0, 4, v * 0.7);
    sTone(snd, t0, 147, 0, 3.5, v * 0.4);
    sTone(snd, t0, 205, 0, 2.5, v * 0.25);
  },
  reverse_swell(snd, t0, v) {
    sNoise(snd, t0, 1, v * 0.7, 'bandpass', 400, 2400, 1.2, 0.95);
  },
  stinger(snd, t0, v) {
    sTone(snd, t0, 70, 40, 0.8, v * 0.9);
    sNoise(snd, t0, 0.5, v * 0.6, 'lowpass', 900, 0, 1);
  },
  notification(snd, t0, v) {
    sTone(snd, t0, 880, 0, 0.25, v * 0.6);
    sTone(snd, t0 + 0.18, 1174, 0, 0.4, v * 0.6);
  },
  coin(snd, t0, v) {
    sTone(snd, t0, 988, 0, 0.15, v * 0.6);
    sTone(snd, t0 + 0.09, 1319, 0, 0.35, v * 0.6);
  },
  error_buzz(snd, t0, v) {
    sTone(snd, t0, 140, 0, 0.4, v * 0.6, 'square');
  },
  applause(snd, t0, v) {
    const rnd = mulberry32(99);
    let tt = t0;
    while (tt < t0 + 2) {
      sNoise(snd, tt, 0.04, v * 0.5, 'bandpass', 1200 + rnd() * 1800, 0, 2);
      tt += 0.05 + rnd() * 0.08;
    }
  },
  heartbeat_fast(snd, t0, v, d = 2.2) {
    let tt = t0;
    while (tt < t0 + d) {
      sTone(snd, tt, 62, 40, 0.16, v * 0.9);
      sTone(snd, tt + 0.22, 58, 38, 0.14, v * 0.6);
      tt += 0.6;
    }
  },
  breath(snd, t0, v) {
    sNoise(snd, t0, 0.9, v * 0.5, 'lowpass', 600, 0, 1, 0.45);
  },
  rumble(snd, t0, v, d = 2.5) {
    sBed(snd, t0, d, v * 0.7, (g, tt, dd) => {
      const { octx, noise } = snd;
      const s = octx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = octx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 120;
      s.connect(f);
      f.connect(g);
      s.start(tt);
      s.stop(tt + dd);
    });
  },
  sparkle_long(snd, t0, v) {
    const rnd = mulberry32(77);
    for (let k = 0; k < 12; k++) {
      sTone(snd, t0 + rnd() * 2, 3000 + rnd() * 5000, 0, 0.18, v * 0.4);
    }
  },
  whoosh_fast(snd, t0, v) {
    sNoise(snd, t0, 0.5, v * 0.8, 'bandpass', 500, 5000, 1.2);
  },
  vine_boom(snd, t0, v) {
    sTone(snd, t0, 70, 28, 0.9, v);
    sNoise(snd, t0, 0.5, v * 0.7, 'lowpass', 200, 0, 1);
  },
  bruh_tone(snd, t0, v) {
    sTone(snd, t0, 180, 90, 0.6, v * 0.8, 'sawtooth');
  },
  record_scratch(snd, t0, v) {
    sNoise(snd, t0, 0.4, v * 0.8, 'bandpass', 2500, 300, 2);
  },
  airhorn(snd, t0, v) {
    [440, 554, 659].forEach((f) => sTone(snd, t0, f, 0, 0.7, v * 0.5, 'sawtooth'));
  },
  boing(snd, t0, v) {
    sTone(snd, t0, 150, 900, 0.18, v);
    sTone(snd, t0 + 0.18, 900, 150, 0.25, v * 0.8);
  },
  spring_boing(snd, t0, v) {
    sTone(snd, t0, 200, 1200, 0.15, v);
    sTone(snd, t0 + 0.15, 1200, 300, 0.3, v * 0.8);
  },
  slide_whistle_up(snd, t0, v) {
    sTone(snd, t0, 600, 1800, 0.6, v * 0.7);
  },
  slide_whistle_down(snd, t0, v) {
    sTone(snd, t0, 1800, 600, 0.6, v * 0.7);
  },
  cartoon_slip(snd, t0, v) {
    sTone(snd, t0, 800, 200, 0.4, v * 0.7);
    sNoise(snd, t0 + 0.4, 0.15, v * 0.6, 'lowpass', 800, 0, 1);
  },
  cartoon_bonk(snd, t0, v) {
    sTone(snd, t0, 300, 120, 0.15, v);
    sTone(snd, t0 + 0.12, 200, 90, 0.2, v * 0.8);
  },
  cartoon_run(snd, t0, v) {
    for (let k = 0; k < 6; k++) {
      sTone(snd, t0 + k * 0.09, 500 + k * 80, 0, 0.05, v * 0.5);
    }
  },
  squeak_toy(snd, t0, v) {
    sTone(snd, t0, 1400, 2200, 0.12, v * 0.8);
    sTone(snd, t0 + 0.14, 1400, 2200, 0.12, v * 0.6);
  },
  clown_horn(snd, t0, v) {
    sTone(snd, t0, 466, 0, 0.18, v * 0.7, 'square');
    sTone(snd, t0 + 0.2, 466, 0, 0.18, v * 0.7, 'square');
  },
  fail_womp(snd, t0, v) {
    [392, 370, 349, 311].forEach((f, i) => sTone(snd, t0 + i * 0.22, f, 0, 0.3, v * 0.5, 'sawtooth'));
  },
  sad_trombone(snd, t0, v) {
    [233, 220, 208, 196].forEach((f, i) => sTone(snd, t0 + i * 0.35, f, f * 0.94, 0.4, v * 0.6, 'sawtooth'));
  },
  dun_dun_dun(snd, t0, v) {
    sTone(snd, t0, 220, 0, 0.25, v * 0.7);
    sTone(snd, t0 + 0.28, 220, 0, 0.25, v * 0.7);
    sTone(snd, t0 + 0.56, 175, 0, 0.6, v * 0.7);
  },
  rimshot(snd, t0, v) {
    sNoise(snd, t0, 0.05, v, 'bandpass', 2000, 0, 4);
    sTone(snd, t0, 180, 90, 0.08, v * 0.8);
  },
  censor_beep(snd, t0, v) {
    sTone(snd, t0, 1000, 0, 0.8, v * 0.6, 'square');
  },
  tape_stop(snd, t0, v) {
    sTone(snd, t0, 800, 60, 0.5, v * 0.7, 'sawtooth');
  },
  record_rewind(snd, t0, v) {
    sNoise(snd, t0, 0.6, v * 0.7, 'bandpass', 800, 4000, 2);
    sTone(snd, t0, 300, 900, 0.6, v * 0.4, 'sawtooth');
  },
  balloon_pop(snd, t0, v) {
    sNoise(snd, t0, 0.06, v, 'bandpass', 1500, 0, 3);
    sTone(snd, t0, 400, 80, 0.1, v);
  },
  cork_pop(snd, t0, v) {
    sTone(snd, t0, 900, 300, 0.08, v);
    sNoise(snd, t0, 0.05, v * 0.7, 'bandpass', 2000, 0, 3);
  },
  glass_break(snd, t0, v) {
    for (let k = 0; k < 5; k++) {
      sTone(snd, t0 + k * 0.03, 1800 + ((k * 733) % 1200), 0, 0.2, v * 0.4);
    }
    sNoise(snd, t0, 0.25, v * 0.6, 'highpass', 3000, 0, 1);
  },
  slap_whack(snd, t0, v) {
    sNoise(snd, t0, 0.08, v, 'bandpass', 900, 0, 2);
    sTone(snd, t0, 200, 80, 0.1, v * 0.8);
  },
  punch_hit(snd, t0, v) {
    sTone(snd, t0, 120, 40, 0.2, v);
    sNoise(snd, t0, 0.12, v * 0.8, 'lowpass', 600, 0, 1);
  },
  ufo_wobble(snd, t0, v) {
    sTone(snd, t0, 600, 900, 0.5, v * 0.5);
    sTone(snd, t0 + 0.1, 900, 500, 0.5, v * 0.4);
  },
  laser_pew(snd, t0, v) {
    sTone(snd, t0, 1800, 200, 0.3, v * 0.8, 'sawtooth');
  },
  level_up(snd, t0, v) {
    [523, 659, 784, 1047].forEach((f, i) => sTone(snd, t0 + i * 0.09, f, 0, 0.25, v * 0.55));
  },
  power_up(snd, t0, v) {
    [392, 523, 659, 784, 1047, 1319].forEach((f, i) => sTone(snd, t0 + i * 0.06, f, 0, 0.2, v * 0.5));
  },
  game_over(snd, t0, v) {
    [392, 330, 262, 196].forEach((f, i) => sTone(snd, t0 + i * 0.18, f, 0, 0.35, v * 0.55));
  },
  ka_ching(snd, t0, v) {
    sTone(snd, t0, 2093, 0, 0.1, v * 0.6);
    sTone(snd, t0 + 0.1, 2637, 0, 0.4, v * 0.6);
    sNoise(snd, t0, 0.1, v * 0.4, 'highpass', 5000, 0, 1);
  },
  awkward_crickets(snd, t0, v) {
    for (let k = 0; k < 4; k++) {
      sTone(snd, t0 + k * 0.3, 4200, 0, 0.05, v * 0.3);
    }
  },
  orchestral_hit(snd, t0, v) {
    [110, 165, 220, 277].forEach((f) => sTone(snd, t0, f, 0, 1.2, v * 0.5));
    sNoise(snd, t0, 0.4, v * 0.5, 'lowpass', 800, 0, 1);
  },
  braam(snd, t0, v) {
    sTone(snd, t0, 55, 0, 1.8, v * 0.9, 'sawtooth');
    sTone(snd, t0, 82.5, 0, 1.8, v * 0.6, 'sawtooth');
  },
  sub_drop(snd, t0, v) {
    sTone(snd, t0, 120, 30, 1.2, v);
  },
  bass_drop(snd, t0, v) {
    sTone(snd, t0, 100, 28, 1, v * 0.9);
    sNoise(snd, t0, 0.3, v * 0.5, 'lowpass', 300, 0, 1);
  },
  pitch_dive(snd, t0, v) {
    sTone(snd, t0, 900, 50, 0.8, v * 0.7, 'sawtooth');
  },
  suspense_sting(snd, t0, v) {
    sTone(snd, t0, 110, 0, 1.5, v * 0.7, 'sawtooth');
    sTone(snd, t0, 116.5, 0, 1.5, v * 0.7, 'sawtooth');
  },
  dramatic_hit(snd, t0, v) {
    sTone(snd, t0, 65, 0, 0.8, v);
    sNoise(snd, t0, 0.3, v * 0.7, 'lowpass', 500, 0, 1);
    sTone(snd, t0, 196, 0, 0.5, v * 0.4);
  },
  zip_zoom(snd, t0, v) {
    sNoise(snd, t0, 0.25, v * 0.7, 'bandpass', 600, 5000, 1.5);
  },
  sword_swish(snd, t0, v) {
    sNoise(snd, t0, 0.35, v * 0.8, 'bandpass', 900, 3500, 1.2);
  },
  camera_flash_click(snd, t0, v) {
    sNoise(snd, t0, 0.04, v, 'bandpass', 3000, 0, 4);
    sTone(snd, t0, 2000, 0, 0.06, v * 0.5);
  },
  ui_pop(snd, t0, v) {
    sTone(snd, t0, 800, 1400, 0.07, v * 0.7);
  },
  ui_swipe(snd, t0, v) {
    sNoise(snd, t0, 0.18, v * 0.6, 'bandpass', 1200, 3000, 1.2);
  },
  toggle_switch(snd, t0, v) {
    sNoise(snd, t0, 0.03, v * 0.8, 'bandpass', 2500, 0, 4);
    sNoise(snd, t0 + 0.06, 0.03, v * 0.8, 'bandpass', 1800, 0, 4);
  },
  typing_burst(snd, t0, v) {
    for (let k = 0; k < 5; k++) {
      sNoise(snd, t0 + k * 0.06, 0.02, v * 0.7, 'bandpass', 2000, 0, 4);
    }
  },
  custom() {
    // Custom placeholder
  },
};

let sharedPreviewCtx: AudioContext | null = null;
let sharedNoiseBuf: AudioBuffer | null = null;

/**
 * Plays any of the 102 catalog sound effects immediately in the browser via WebAudio.
 */
export function playSfxSample(sfxType: string, volume = 0.65): void {
  const id = normalizeSfxId(sfxType);
  if (!id || !SFX_SYNTH[id]) return;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  if (!sharedPreviewCtx || sharedPreviewCtx.state === 'closed') {
    sharedPreviewCtx = new AudioCtx();
    sharedNoiseBuf = makeNoise(sharedPreviewCtx, 20261205);
  }
  const ctx = sharedPreviewCtx;
  if (!sharedNoiseBuf) {
    sharedNoiseBuf = makeNoise(ctx, 20261205);
  }
  const noiseBuf = sharedNoiseBuf;

  const triggerNow = () => {
    try {
      const master = ctx.createGain();
      master.gain.value = 1;
      master.connect(ctx.destination);

      const snd: SynthContext = {
        octx: ctx,
        master,
        noise: noiseBuf,
      };

      const now = ctx.currentTime + 0.01;
      const dur = SFX_BEDS.has(id) ? 2.2 : 0;
      SFX_SYNTH[id](snd, now, Math.max(0.05, Math.min(1.5, volume)), dur, 42);
    } catch {
      // ignore if browser blocks audio before user gesture
    }
  };

  if (ctx.state === 'suspended') {
    ctx
      .resume()
      .then(() => {
        triggerNow();
      })
      .catch(() => {
        // ignore if autoplay blocked
      });
  } else {
    triggerNow();
  }
}

/**
 * Renders the project's ambient music + all scene SFX into one offline
 * AudioBuffer, so the MP4 export carries real audio (not silence).
 * Music runs for the whole duration (with fade-out), SFX are scheduled
 * at each scene's start offset + their `at` time.
 */
export async function renderProjectSfxBuffer(
  scenes: SceneItem[],
  fps: number,
  audio?: {
    musicStyle?: string;
    musicVolume?: number;
    fadeOutAt?: number;
    sfxVolume?: number;
  },
): Promise<AudioBuffer> {
  const totalDur = Math.max(
    0.5,
    scenes.reduce((a, s) => a + (Number(s.durationSec) || 0), 0),
  );
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(totalDur * sr), sr);

  // "আপনার হাত" spec mix rule: master limiter (peak cap) on the exported mix.
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -1;
  limiter.knee.value = 0;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.12;
  limiter.connect(ctx.destination);

  const musicGain = ctx.createGain();
  musicGain.gain.value = Math.max(0, Math.min(1, audio?.musicVolume ?? 0.28));
  musicGain.connect(limiter);
  const sfxGain = ctx.createGain();
  sfxGain.gain.value = 1;
  sfxGain.connect(limiter);

  // --- Ambient music (offline render of the same pad/noise styles) ---
  const musicStyle = normalizeMusicStyleId(audio?.musicStyle || 'none');
  const fadeOutAt =
    typeof audio?.fadeOutAt === 'number' && audio.fadeOutAt > 0 && audio.fadeOutAt < totalDur
      ? audio.fadeOutAt
      : totalDur;
  if (musicStyle !== 'none') {
    musicGain.gain.setValueAtTime(musicGain.gain.value, fadeOutAt);
    musicGain.gain.linearRampToValueAtTime(0.0001, totalDur);
    if (
      musicStyle === 'rain_ambience' ||
      musicStyle === 'ocean' ||
      musicStyle === 'nature' ||
      musicStyle === 'forest'
    ) {
      const noiseBuf = makeNoise(ctx, 20261205);
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = musicStyle === 'rain_ambience' ? 'bandpass' : 'lowpass';
      filter.frequency.value =
        musicStyle === 'rain_ambience' ? 1200 : musicStyle === 'ocean' ? 420 : musicStyle === 'forest' ? 680 : 540;
      filter.Q.value = musicStyle === 'rain_ambience' ? 0.8 : 1.4;
      src.connect(filter);
      filter.connect(musicGain);
      src.start(0);
      src.stop(totalDur);
    } else if (musicStyle === 'night_crickets') {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 4150;
      amp.gain.value = 0.01;
      osc.connect(amp);
      amp.connect(musicGain);
      osc.start(0);
      osc.stop(totalDur);
      for (let t = 0; t < totalDur; t += 0.62) {
        amp.gain.linearRampToValueAtTime(0.08, t + 0.05);
        amp.gain.linearRampToValueAtTime(0.01, t + 0.16);
      }
    } else {
      const freqs =
        musicStyle === 'deep_space'
          ? [55, 110, 164.8]
          : musicStyle === 'cinematic_drone'
            ? [73.4, 110, 146.8]
            : musicStyle === 'calm_strings_pad'
              ? [130.8, 196, 261.6, 329.6]
              : musicStyle === 'soft_hum'
                ? [110, 220]
                : [146.8, 220, 293.6];
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 720;
      filter.connect(musicGain);
      for (const f of freqs) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = musicStyle === 'calm_strings_pad' ? 'triangle' : 'sine';
        osc.frequency.value = f;
        gain.gain.value = 0.14 / freqs.length;
        osc.connect(gain);
        gain.connect(filter);
        osc.start(0);
        osc.stop(totalDur);
      }
    }
  }

  // --- Scene SFX ---
  const noise = makeNoise(ctx, 42);
  const snd: SynthContext = { octx: ctx, master: sfxGain, noise };
  const sfxVol = Math.max(0.05, Math.min(1.5, audio?.sfxVolume ?? 0.65));
  // Spec mix rule: at most 3 simultaneous one-shot SFX (ambient beds excluded).
  const activeOneShots: Array<{ start: number; end: number }> = [];
  let start = 0;
  for (const sc of scenes) {
    const sfxList = Array.isArray(sc.sfx) ? sc.sfx : [];
    for (const s of sfxList) {
      const id = normalizeSfxId(s.type);
      if (!id || !SFX_SYNTH[id]) continue;
      const t0 = start + (s.at || 0);
      if (t0 >= totalDur) continue;
      if (!SFX_BEDS.has(id)) {
        const end = t0 + 0.9; // one-shot window (longest short SFX ≈ 0.9s)
        let overlapping = 0;
        for (const w of activeOneShots) if (t0 < w.end && end > w.start) overlapping++;
        if (overlapping >= 3) continue;
        activeOneShots.push({ start: t0, end });
      }
      const vol = Math.max(0.05, Math.min(1.5, (s.volume ?? sfxVol) * sfxVol));
      SFX_SYNTH[id](snd, t0, vol, SFX_BEDS.has(id) ? 2.2 : 0, 42);
    }
    start += Number(sc.durationSec) || 0;
  }

  return ctx.startRendering();
}

/**
 * Generates clean procedural ambient music & soundscapes using Web Audio API
 * supporting all 11 Borno Catalog music styles + scheduled scene SFX playback.
 */
export class AmbientAudioController {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private stopNodes: Array<() => void> = [];
  private activeStyle: MusicStyle = 'none';

  public start(style: MusicStyle, volume: number) {
    this.stop();
    const normStyle = normalizeMusicStyleId(style);
    if (normStyle === 'none') return;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = Math.max(0, Math.min(1, volume));
    this.masterGain.connect(this.ctx.destination);
    this.activeStyle = style;

    if (
      normStyle === 'rain_ambience' ||
      normStyle === 'ocean' ||
      normStyle === 'nature' ||
      normStyle === 'forest'
    ) {
      this.createFilteredNoise(normStyle);
    } else if (normStyle === 'night_crickets') {
      this.createCricketPulse();
    } else {
      this.createHarmonicPad(normStyle);
    }
  }

  public resumeIfSuspended() {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (sharedPreviewCtx && sharedPreviewCtx.state === 'suspended') {
      void sharedPreviewCtx.resume().catch(() => {});
    }
  }

  public isRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state !== 'closed' && this.activeStyle !== 'none');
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

  private createFilteredNoise(style: string) {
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
    filter.type = style === 'rain_ambience' ? 'bandpass' : 'lowpass';
    filter.frequency.value =
      style === 'rain_ambience' ? 1200 : style === 'ocean' ? 420 : style === 'forest' ? 680 : 540;
    filter.Q.value = style === 'rain_ambience' ? 0.8 : 1.4;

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

  private createHarmonicPad(style: string) {
    if (!this.ctx || !this.masterGain) return;
    const freqs =
      style === 'deep_space'
        ? [55, 110, 164.8]
        : style === 'cinematic_drone'
          ? [73.4, 110, 146.8]
          : style === 'calm_strings_pad'
            ? [130.8, 196, 261.6, 329.6]
            : style === 'soft_hum'
              ? [110, 220]
              : [146.8, 220, 293.6];

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    filter.connect(this.masterGain);

    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = style === 'calm_strings_pad' ? 'triangle' : 'sine';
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
      const text = stripVoiceTags(sc.subtitleText || sc.narration || sc.onScreenText || sc.title);
      return `${idx + 1}\n${start} --> ${end}\n${text}`;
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
