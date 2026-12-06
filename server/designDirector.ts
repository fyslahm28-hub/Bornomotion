// Design director: skill-aware visual pools + per-scene diversification.
// Every scene differs from the previous one in camera, text animation, fx,
// elements, sfx and background palette — drawn from the active skill's pool.

interface SkillProfile {
  camera: string[];
  transition: string[];
  textAnimation: string[];
  fx: string[];
  elements: string[];
  sfx: string[];
  look: string[];
}

const P: Record<string, SkillProfile> = {
  calm: {
    // ইসলামিক / আবেগী / শান্ত
    camera: ['zoom_in', 'ken_burns', 'drift', 'orbit_slow', 'parallax', 'zoom_out'],
    transition: ['dissolve', 'light_sweep', 'arch_reveal', 'fade', 'iris'],
    textAnimation: ['fade_up', 'blur_in', 'calligraphy_reveal', 'word_by_word', 'fade_scale'],
    fx: ['stars', 'rays', 'bokeh', 'moon_glow', 'light_beams_window', 'dust', 'fireflies', 'mist'],
    elements: ['crescent', 'mosque', 'lantern', 'dome', 'minaret', 'mihrab_arch', 'tasbih', 'candle', 'ornament_divider'],
    sfx: ['chime', 'bell', 'wind', 'birds', 'water', 'singing_bowl', 'wind_chime', 'page_flip'],
    look: ['golden_hour', 'moonlight', 'dreamy', 'faded'],
  },
  'motion-graphics': {
    camera: ['push_in_fast', 'punch_in', 'parallax', 'static', 'zoom_in'],
    transition: ['cut', 'slide_up', 'wipe', 'zoom', 'slide_left'],
    textAnimation: ['hormozi_pop', 'text_slam', 'word_by_word', 'caption_bounce', 'slide_up'],
    fx: ['grain', 'geometric', 'light_leak', 'sparkles'],
    elements: ['progress_bar', 'counter', 'arrow', 'check', 'rect', 'burst'],
    sfx: ['click', 'pop', 'whoosh', 'key_type', 'success', 'tick'],
    look: ['vivid', 'high_contrast', 'cool'],
  },
  'stickman-animation': {
    camera: ['static', 'handheld', 'bounce_zoom_beat', 'punch_in'],
    transition: ['cut', 'slide_left', 'zoom', 'slide_right'],
    textAnimation: ['bounce', 'pop', 'shake_text', 'text_slam'],
    fx: ['confetti', 'bubbles', 'sparkles'],
    elements: ['speech_bubble', 'star', 'burst', 'heart'],
    sfx: ['pop', 'bubble', 'impact', 'zap', 'click'],
    look: ['vivid', 'cool'],
  },
  'foysal-ultra-fusion': {
    camera: ['ken_burns', 'drift', 'parallax', 'zoom_in', 'orbit_slow'],
    transition: ['dissolve', 'page_turn', 'iris', 'curtain', 'fade'],
    textAnimation: ['fade_up', 'blur_in', 'word_by_word', 'calligraphy_reveal'],
    fx: ['fireflies', 'clouds', 'petals', 'stars', 'mist'],
    elements: ['cloud', 'sun', 'tree', 'mountain', 'moon_full', 'bird', 'lantern'],
    sfx: ['birds', 'wind', 'chime', 'page_flip', 'water'],
    look: ['golden_hour', 'dreamy', 'vivid'],
  },
};

export const PALETTES: Record<string, Array<[string, string]>> = {
  calm: [
    ['#0B2A22', '#E5B84B'],
    ['#101C33', '#7DD3FC'],
    ['#2A1F0E', '#F0C36B'],
    ['#1B1030', '#C4B5FD'],
    ['#0F2A2E', '#5EEAD4'],
    ['#26150F', '#FCA5A5'],
  ],
  default: [
    ['#071411', '#34D399'],
    ['#0F172A', '#38BDF8'],
    ['#1E1B4B', '#A78BFA'],
    ['#2A0F1A', '#FB7185'],
    ['#1C1917', '#FBBF24'],
    ['#052E2B', '#2DD4BF'],
    ['#033328', '#D9A82E'], // "পান্না ও সোনালি" (spec "আপনার হাত")
  ],
};

/**
 * Named theme from the "আপনার হাত" spec — emerald + gold ("পান্না ও সোনালি").
 * Single-hero rule: gold (accent) is used in at most ONE main place per frame;
 * everything else stays green/white. Spring presets match the spec's motion
 * personality (soft, smooth, slight bounce — no shake, no sharp cuts).
 */
export const EMERALD_GOLD_THEME = {
  name: 'পান্না ও সোনালি',
  bgDeep: '#021F18',
  bg: '#033328',
  hero: '#0F6B4B',
  heroHi: '#14825B',
  accent: '#D9A82E',
  accentSoft: '#F0D283',
  lineSoft: '#6FD3A8',
  text: '#F6FAF8',
  textDim: '#B7D3C4',
  ink: '#05251C',
  singleHeroRule: 'সোনালি (accent) প্রতি ফ্রেমে সর্বোচ্চ একটি মূল জায়গায় ব্যবহার, বাকি জায়গায় সবুজ ও সাদা',
} as const;

export const SPRING_PRESETS = {
  snappy: { damping: 14, stiffness: 160, mass: 0.6 },
  smooth: { damping: 20, stiffness: 90, mass: 1 },
  bouncy: { damping: 11, stiffness: 170, mass: 0.7 },
} as const;

export function profileFor(skillId: string | undefined, isCalm: boolean): SkillProfile {
  return isCalm ? P.calm : P[skillId || ''] || P['motion-graphics'];
}

function makePicker(n: number) {
  const counts: Record<string, number> = {};
  const cnt = (k: string, v: string) => counts[k + ':' + v] || 0;
  return {
    use(k: string, v: string) {
      counts[k + ':' + v] = cnt(k, v) + 1;
    },
    // মান ঠিক থাকলে রাখো; না হলে (খালি/আগেরটার মতো/বেশিবার ব্যবহৃত) পুল থেকে সবচেয়ে কম-ব্যবহৃতটা নাও
    choose(k: string, cur: string | undefined, pool: string[], prev: string | undefined, i: number, seed: number): string {
      const cap = Math.max(1, Math.ceil(n / pool.length));
      if (cur && cur !== prev && cnt(k, cur) < cap) return cur;
      let best: string | null = null,
        bestScore = 1e9;
      for (let j = 0; j < pool.length; j++) {
        const v = pool[(i + seed + j) % pool.length];
        if (v === prev) continue;
        const sc = cnt(k, v) * 100 + j;
        if (sc < bestScore) {
          bestScore = sc;
          best = v;
        }
      }
      return best || pool[0];
    },
  };
}

export interface DiversifyContext {
  skillId?: string;
  isCalm: boolean;
  seed?: number;
  lockTransition?: boolean;
}

/**
 * Semantic visual concept of a scene (subject + location + metaphor),
 * derived deterministically from its visual prompt / narration / title.
 * Camera, colour and SFX changes do NOT make a new concept — only a
 * different subject, action, location or metaphor does.
 */
export function extractVisualConcept(scene: {
  visualPrompt?: string;
  narration?: string;
  title?: string;
  onScreenText?: string;
}): string {
  const text = `${scene.visualPrompt || ''} ${scene.title || ''} ${scene.narration || ''}`.trim();
  if (!text) return '';
  // First meaningful clause of the visual prompt carries the concept.
  const first = text.split(/[.;।\n]/)[0].trim();
  const words = first.split(/\s+/).filter(Boolean);
  return words.slice(0, 12).join(' ');
}

export interface ConceptIssue {
  sceneId: string;
  previousSceneId: string;
  similarity: number;
  detail: string;
}

/**
 * Flags adjacent scenes whose visual concepts are near-identical.
 * Uses word-overlap on concept keywords (>= 0.6 = same concept repeated).
 * Pure + deterministic — used by QA, never silently rewrites scenes.
 */
export function semanticDiversityIssues(
  scenes: Array<{ id: string; visualPrompt?: string; narration?: string; title?: string }>,
): ConceptIssue[] {
  const stop = new Set(
    'আর এবং কিন্তু তাই তারপর যে যা কি কে সে তার এই ওই একটি একটা করে থেকে জন্য সাথে দিয়ে নিয়ে the a an and or of to in on for with is are was were it this that by at as from'.split(
      ' ',
    ),
  );
  const keywords = (t: string) =>
    new Set(
      (t || '')
        .toLowerCase()
        .replace(/[^a-z\u0980-\u09ff\u0600-\u06ff\u0900-\u097f0-9\s]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 1 && !stop.has(w)),
    );
  const issues: ConceptIssue[] = [];
  for (let i = 1; i < scenes.length; i++) {
    const a = keywords(`${scenes[i - 1].visualPrompt || ''} ${scenes[i - 1].narration || ''}`);
    const b = keywords(`${scenes[i].visualPrompt || ''} ${scenes[i].narration || ''}`);
    if (a.size === 0 || b.size === 0) continue;
    let inter = 0;
    for (const w of a) if (b.has(w)) inter++;
    const sim = inter / (a.size + b.size - inter);
    if (sim >= 0.6) {
      issues.push({
        sceneId: scenes[i].id,
        previousSceneId: scenes[i - 1].id,
        similarity: Math.round(sim * 100) / 100,
        detail: `দৃশ্য ${scenes[i - 1].id} ও ${scenes[i].id}-এর ভিজ্যুয়াল ধারণা প্রায় একই (মিল ${Math.round(sim * 100)}%) — শুধু রং/ক্যামেরা বদলালে নতুন ধারণা হয় না।`,
      });
    }
  }
  return issues;
}

/** সব দৃশ্য জুড়ে ক্যামেরা/অ্যানিমেশন/ইফেক্ট/ট্রানজিশন/এলিমেন্ট/সাউন্ড/পটভূমি আলাদা রাখে (স্কিল অনুযায়ী পুল থেকে)। */
export function diversifyScenes<T extends Record<string, any>>(scenes: T[], ctx: DiversifyContext): T[] {
  const prof = profileFor(ctx.skillId, ctx.isCalm);
  const pal = ctx.isCalm ? PALETTES.calm : PALETTES.default;
  const seed = Number(ctx.seed) || 0,
    n = scenes.length;
  const pk = makePicker(n);
  let prev: Record<string, string | undefined> = {};
  return scenes.map((s, i) => {
    const o: Record<string, any> = { ...s },
      last = i === n - 1;
    o.camera = pk.choose('camera', o.camera, prof.camera, prev.camera, i, seed);
    pk.use('camera', o.camera);
    const ta = o.textAnimation === 'title_in_out' ? '' : o.textAnimation;
    o.textAnimation = pk.choose('ta', ta, prof.textAnimation, prev.textAnimation, i, seed);
    pk.use('ta', o.textAnimation);
    o.fx = pk.choose('fx', o.fx, prof.fx, prev.fx, i, seed);
    pk.use('fx', o.fx);
    o.look = pk.choose('look', o.look, prof.look, prev.look, i, seed);
    pk.use('look', o.look);
    if (!last && !ctx.lockTransition) {
      o.transition = pk.choose('tr', o.transition, prof.transition, prev.transition, i, seed);
      pk.use('tr', o.transition);
    }
    const els = Array.isArray(o.elements) ? o.elements : [];
    const e0 = pk.choose('el', els[0] && els[0].type, prof.elements, prev.el0, i, seed);
    o.elements =
      els.length && els[0].type === e0
        ? els
        : [{ type: e0, animation: 'pop', size: 0.12 }, ...els.filter((e: any) => e.type !== e0).slice(0, 1)];
    pk.use('el', e0);
    const sf = Array.isArray(o.sfx) ? o.sfx : [];
    const s0 = pk.choose('sfx', sf[0] && sf[0].type, prof.sfx, prev.sfx0, i, seed);
    pk.use('sfx', s0);
    o.sfx =
      sf.length && sf[0].type === s0
        ? sf
        : [{ type: s0, at: 0.1, volume: 0.5 }, ...sf.slice(1)];
    const [bg, ac] = pal[(i + seed) % pal.length];
    if (
      !o.backgroundColor ||
      o.backgroundColor === prev.bg ||
      (i > 0 && /^#06?2018$|^#062018$/i.test(o.backgroundColor))
    ) {
      o.backgroundColor = bg;
      o.accentColor = ac;
    }
    prev = {
      camera: o.camera,
      textAnimation: o.textAnimation,
      fx: o.fx,
      look: o.look,
      transition: o.transition,
      el0: e0,
      sfx0: s0,
      bg: o.backgroundColor,
    };
    return o as T;
  });
}
