// server/scriptEngine.ts — Universal Creative Script Engine (genre-aware writing + review + revise)
// No external deps. The LLM call is injected so this file is testable offline.

export type GenreId =
  | 'comedy' | 'documentary' | 'educational' | 'emotional' | 'thriller'
  | 'promo' | 'motivational' | 'story' | 'religious' | 'general';

export interface GenreProfile {
  id: GenreId;
  label: string;
  hook: string;        // what the first 3 seconds must be
  structure: string[]; // ordered beats
  rules: string[];     // genre rules
  avoid: string[];     // genre-specific failures
  ending: string;
  factual: boolean;    // true => never invent facts/quotes/stats
}

export const GENRES: Record<GenreId, GenreProfile> = {
  comedy: {
    id: 'comedy', label: 'Comedy / Funny', factual: false,
    hook: 'Open INSIDE a funny, relatable situation or a surprising line of dialogue. Never say the video is funny.',
    structure: ['Relatable setup (who/where/what they want)', 'First complication', 'Escalation (each beat funnier than the last, same situation)', 'Callback to an earlier detail', 'Surprise twist + punchline'],
    rules: [
      'One single situation or one clearly shared theme; every joke needs setup -> payoff.',
      'Natural spoken dialogue in the audience\'s own dialect; short lines.',
      'Vary joke mechanics (misunderstanding, exaggeration, reversal, rule-of-three).',
      'Use at least one callback and end on the strongest punchline.',
    ],
    avoid: ['announcing "this is a funny video"', 'labelling a sentence as a joke', 'unrelated random incidents', 'explaining the punchline', 'same joke structure repeated'],
    ending: 'A satisfying comedic payoff that twists or calls back the setup.',
  },
  documentary: {
    id: 'documentary', label: 'Documentary', factual: true,
    hook: 'Open with a verified striking fact, a date/place scene, or an unanswered question.',
    structure: ['Striking verified opening', 'Context & background', 'Chronological or thematic progression', 'Turning point / reveal', 'Meaning & consequence'],
    rules: [
      'Evidence-based narration; attribute claims ("historians record…").',
      'NEVER invent facts, dates, numbers, quotations or events. If unsure, speak generally or omit.',
      'Each scene adds new information; no filler intros.',
    ],
    avoid: ['invented statistics', 'fake quotes', 'vague "many people say"', 'generic intro'],
    ending: 'A meaningful conclusion that connects the facts to why they matter.',
  },
  educational: {
    id: 'educational', label: 'Educational / Explainer', factual: true,
    hook: 'Open with a recognizable problem, a common misconception, or a surprising question the viewer has.',
    structure: ['Problem or misconception', 'Simple core idea', 'Everyday example/analogy', 'Step-by-step explanation', 'Common mistake', 'Practical takeaway'],
    rules: ['Match the audience knowledge level; define terms once.', 'One idea per scene.', 'Use a concrete example before abstraction.'],
    avoid: ['generic "today we will learn"', 'jargon without explanation', 'listing facts without explaining'],
    ending: 'One clear practical takeaway the viewer can use.',
  },
  emotional: {
    id: 'emotional', label: 'Emotional / Human story', factual: false,
    hook: 'Open on a small, specific human moment (an object, a line, a silence).',
    structure: ['Specific moment', 'Character want & relationship', 'Conflict / misunderstanding', 'Emotional low point', 'Quiet, authentic resolution'],
    rules: ['Show feeling through action and short natural dialogue, not adjectives.', 'Consistent characters and names.', 'Understatement beats melodrama.'],
    avoid: ['artificial emotional words ("heart-breaking tragedy")', 'melodrama', 'moral lecture', 'disconnected scenes'],
    ending: 'Authentic resolution that earns the emotion.',
  },
  thriller: {
    id: 'thriller', label: 'Thriller / Mystery', factual: false,
    hook: 'Open with an unusual clue or an unresolved situation.',
    structure: ['Strange clue', 'Question raised', 'Second clue changes meaning', 'Tension peak', 'Controlled revelation', 'Payoff / final sting'],
    rules: ['Plant clues that pay off; never reveal the central mystery early.', 'Short tense sentences; withhold information deliberately.'],
    avoid: ['revealing the answer in scene 1-2', 'random scares', 'clues that go nowhere'],
    ending: 'A payoff that recontextualizes earlier clues.',
  },
  promo: {
    id: 'promo', label: 'Promotional / Marketing', factual: true,
    hook: 'Open with the audience\'s specific problem or the most relevant benefit.',
    structure: ['Audience problem', 'Why it hurts', 'Product/service as solution', 'Credible benefits', 'Answer one objection', 'Clear call to action'],
    rules: ['Only claims supported by the user\'s brief; no fake numbers, reviews or guarantees.', 'Benefit-first language.', 'One clear CTA.'],
    avoid: ['unsupported promises', 'fake testimonials', 'vague "best quality"', 'multiple CTAs'],
    ending: 'A single, credible call to action.',
  },
  motivational: {
    id: 'motivational', label: 'Motivational', factual: false,
    hook: 'Open with a specific struggle a real person faces (not a slogan).',
    structure: ['Specific struggle', 'Honest insight', 'Small story or example', 'Actionable lesson', 'Grounded encouragement'],
    rules: ['Realistic, specific, actionable.', 'No empty slogans.'],
    avoid: ['"never give up" style clichés alone', 'toxic positivity', 'no concrete action'],
    ending: 'One concrete step the viewer can take today.',
  },
  story: {
    id: 'story', label: 'Storytelling / Fiction', factual: false,
    hook: 'Start in the middle of a moment with a character who wants something.',
    structure: ['Character + setting', 'Want & obstacle', 'Rising action', 'Turning point', 'Resolution'],
    rules: ['One continuous story; consistent names, places, cause and effect.', 'Each scene must follow from the previous.'],
    avoid: ['disconnected mini-stories', 'sudden unexplained events', 'summary instead of scenes'],
    ending: 'Resolution that answers the opening conflict.',
  },
  religious: {
    id: 'religious', label: 'Religious / Reflective', factual: true,
    hook: 'Open with a human question or feeling, then connect to the text.',
    structure: ['Human question', 'Text/reference (exact, never altered)', 'Plain explanation', 'Daily-life reflection', 'Closing dua/thought'],
    rules: ['Never alter or invent Quran/Hadith text or references; quote exactly or omit.', 'Respectful, calm tone.'],
    avoid: ['invented hadith/references', 'sectarian claims', 'preachy tone'],
    ending: 'A calm, reflective closing.',
  },
  general: {
    id: 'general', label: 'General', factual: false,
    hook: 'Open with something concrete that shows the actual content, not an announcement.',
    structure: ['Concrete hook', 'Development', 'Turn', 'Payoff'],
    rules: ['Every scene advances one central idea.', 'No filler.'],
    avoid: ['announcing the topic', 'repetition'],
    ending: 'Payoff that answers the hook.',
  },
};

const KW: Array<[GenreId, RegExp]> = [
  ['documentary', /ডকুমেন্টারি|ঐতিহাসিক|ইতিহাস|\bdocumentary|history|historical/i],
  ['comedy', /ফানি|মজার|কৌতুক|কমেডি|হাসির|\bfunny|comedy|humou?r|joke|prank|meme/i],
  ['religious', /ইসলাম|কুরআন|কোরআন|হাদিস|দোয়া|আল্লাহ|নামাজ|রমজান|\bislam|quran|hadith|dua\b/i],
  ['thriller', /রহস্য|থ্রিলার|ভৌতিক|ভয়|\bmystery|thriller|suspense|horror/i],
  ['promo', /প্রচারণা|বিজ্ঞাপন|পণ্য|প্রোডাক্ট|মার্কেটিং|\bpromo|advert|marketing|product|brand/i],
  ['motivational', /অনুপ্রেরণা|মোটিভেশন|সফল|\bmotivat|inspir/i],
  ['emotional', /আবেগ|পরিবার|মায়ের|বাবার|সম্পর্ক|কান্না|\bemotional|family|heartfelt/i],
  ['educational', /বুঝিয়ে|শিক্ষা|ব্যাখ্যা|কীভাবে|কিভাবে|টিউটোরিয়াল|\bexplain|educat|tutorial|how to|learn/i],
  ['story', /গল্প|কাহিনী|\bstory|fiction|tale/i],
];

export function detectGenre(topic: string, notes = ''): GenreId {
  const t = `${topic}\n${notes}`;
  for (const [id, re] of KW) if (re.test(t)) return id;
  return 'general';
}

/** Text block injected into the orchestrator systemInstruction. */
export function buildScriptDirective(genre: GenreId, language: string, totalSec: number, opts?: { compact?: boolean }): string {
  const g = GENRES[genre];
  if (opts?.compact) {
    // Compact variant for the Master Orchestrator prompt (TPM-ceilinged
    // providers): same rules, tighter prose. The "Before writing" line and
    // the COHERENCE tail are the only cuts — hook, story shape, genre
    // rules, forbidden openings, the PERFORMANCE block and the ending all
    // stay verbatim, so narration quality rules are unchanged.
    return `
SCRIPT INTELLIGENCE (mandatory — applies to narration, onScreenText, subtitleText)
Detected genre: ${g.label}. Language: ${language}. Length: ~${totalSec}s.
HOOK (scene 1, first 3 seconds): ${g.hook}
STORY SHAPE (map scenes to these beats in order): ${g.structure.join(' -> ')}
RULES:
${g.rules.map((r) => '- ' + r).join('\n')}
FORBIDDEN: ${g.avoid.join('; ')}.
GLOBAL FORBIDDEN OPENINGS (unless the user asked verbatim): "আজকের ভিডিওটি হবে…", "আজ আমরা … দেখব", "আজকের বিষয় হলো…", "এই ভিডিওতে আমরা জানব…", "Today we will…", "In this video…".
NARRATION IS PERFORMANCE, NOT INSTRUCTIONS (mandatory): narration is ONLY the dialogue and story the viewer hears on screen — a scene actually happening, not a lesson about making videos.
FORBIDDEN in narration: addressing the viewer with how-to steps ("তোমার … লাগবে", "প্রথমে… দ্বিতীয়… তৃতীয়…", "ধাপ ১…", "step 1…", "you need N things"), listing the video's own beats/structure ("৩টা বিষয়", "৩টা দৃশ্য"), announcing the genre, "আজকের ভিডিওতে শিখবেন" / "in this video you will learn". Never explain how the video was made; never tell the viewer what a funny/good video needs — PERFORM it.
${g.factual ? 'FACTUAL SAFETY: never invent facts, numbers, dates, quotations or references. If unsure, stay general.' : ''}
ENDING: ${g.ending}
COHERENCE: every scene continues the previous one; subtitleText is the narration verbatim; onScreenText is a short keyword/phrase, never the narration.
The script you write is the source of truth: visuals must illustrate what is said in each scene.`.trim();
  }
  return `
SCRIPT INTELLIGENCE (mandatory — applies to narration, onScreenText, subtitleText)
Detected genre: ${g.label}. Language: ${language}. Length: ~${totalSec}s.
Before writing, silently decide: who watches, what they know, what pulls them in, what they should feel/do at the end.
HOOK (scene 1, first 3 seconds): ${g.hook}
STORY SHAPE (map scenes to these beats in order): ${g.structure.join(' -> ')}
RULES:
${g.rules.map((r) => '- ' + r).join('\n')}
FORBIDDEN: ${g.avoid.join('; ')}.
GLOBAL FORBIDDEN OPENINGS (unless the user asked verbatim): "আজকের ভিডিওটি হবে…", "আজ আমরা … দেখব", "আজকের বিষয় হলো…", "এই ভিডিওতে আমরা জানব…", "Today we will…", "In this video…".
NARRATION IS PERFORMANCE, NOT INSTRUCTIONS (mandatory): narration is ONLY the dialogue and story the viewer hears on screen — a scene actually happening, not a lesson about making videos.
FORBIDDEN in narration: addressing the viewer with how-to steps ("তোমার … লাগবে", "প্রথমে… দ্বিতীয়… তৃতীয়…", "ধাপ ১…", "step 1…", "you need N things"), listing the video's own beats/structure ("৩টা বিষয়", "৩টা দৃশ্য"), announcing the genre, "আজকের ভিডিওতে শিখবেন" / "in this video you will learn". Never explain how the video was made; never tell the viewer what a funny/good video needs — PERFORM it.
${g.factual ? 'FACTUAL SAFETY: never invent facts, numbers, dates, quotations or references. If unsure, stay general.' : ''}
ENDING: ${g.ending}
COHERENCE: every scene continues the previous one; no unrelated mini-incidents; no repeated sentence; subtitleText is the narration verbatim; onScreenText is a short keyword/phrase and must NOT repeat the narration.
The script you write is the source of truth: visuals must illustrate what is said in each scene.`.trim();
}

/* ---------- Local lint (cheap, deterministic) ---------- */
const BAD_OPENERS = [
  /^\s*আজকের\s+ভিডিও/, /^\s*আজ\s+আমরা/, /^\s*আজকের\s+বিষয়/, /^\s*এই\s+ভিডিওতে/,
  /^\s*একদিন\s+একটি/, /^\s*(today|in this video|welcome)/i,
];
const ANNOUNCE = /(মজার|ফানি|হাসির)\s+ভিডিও|funny video|this is a (funny|comedy)/i;
const JOKE_LABEL = /(এটা|এটি|এই)\s+একটি\s+(জোকস|মজা)|here'?s a joke|জোকস\s*[:：]/i;

/**
 * Instructional narration = the narration itself is a how-to / step list about
 * making a video ("তোমার ৩টা জিনিস লাগবে, প্রথমে… দ্বিতীয়… তৃতীয়…").
 * Tight by design: a single "প্রথমে" inside real dialogue does NOT flag —
 * it needs a step-list shape (2+ step markers in one narration) or a
 * "need N things" / "in this video you will learn" pattern.
 */
const STEP_WORDS = /প্রথমে|দ্বিতীয়|তৃতীয়/g;
const STEP_NUM = /ধাপ\s*[০-৯0-9]+|\bstep\s*[0-9]+/gi;
const NEEDS_NUMBER = /[০-৯0-9]+\s*(টা|টি)?\s*\S{0,16}?\s*লাগবে|you need\s+[0-9]+|[0-9]+\s+things?\s+(you\s+)?need/i;
const LEARN_ANNOUNCE = /আজকের ভিডিওতে শিখবেন|in this video (you will|we will) learn/i;

export function isInstructionalNarration(narration: string): boolean {
  const n = narration || '';
  const steps = (n.match(STEP_WORDS) || []).length + (n.match(STEP_NUM) || []).length;
  if (steps >= 2) return true;
  if (NEEDS_NUMBER.test(n)) return true;
  if (LEARN_ANNOUNCE.test(n)) return true;
  return false;
}

export interface SceneLite { id?: string; title?: string; narration?: string; onScreenText?: string; subtitleText?: string; durationSec?: number; }
export interface LintIssue { sceneIndex: number; code: string; message: string; }

const norm = (s = '') => s.toLowerCase().replace(/[\s\p{P}]+/gu, ' ').trim();
const words = (s: string) => new Set(norm(s).split(' ').filter(Boolean));
function overlap(a: string, b: string) {
  const A = words(a), B = words(b); if (!A.size || !B.size) return 0;
  let n = 0; A.forEach((w) => B.has(w) && n++);
  return n / Math.min(A.size, B.size);
}

export function lintScript(scenes: SceneLite[], genre: GenreId): LintIssue[] {
  const out: LintIssue[] = [];
  const first = scenes[0]?.narration || '';
  if (BAD_OPENERS.some((r) => r.test(first))) out.push({ sceneIndex: 0, code: 'weak_opener', message: 'Opening is a generic announcement; start inside the actual content.' });
  if (ANNOUNCE.test(first)) out.push({ sceneIndex: 0, code: 'announces_genre', message: 'Opening announces the genre instead of delivering it.' });
  scenes.forEach((s, i) => {
    const n = s.narration || '';
    if (JOKE_LABEL.test(n)) out.push({ sceneIndex: i, code: 'labelled_joke', message: 'Sentence is labelled as a joke instead of being funny.' });
    if (isInstructionalNarration(n)) out.push({ sceneIndex: i, code: 'instructional_narration', message: 'Narration is instructions about making a video (step list / how-to), not performed story/dialogue. Rewrite it as a scene that happens.' });
    if (n.trim().length < 12) out.push({ sceneIndex: i, code: 'too_short', message: 'Narration too short/empty.' });
    if (s.onScreenText && words(s.onScreenText).size >= 4 && overlap(s.onScreenText, n) >= 0.7) out.push({ sceneIndex: i, code: 'text_duplicates_narration', message: 'onScreenText repeats narration.' });
    if (i > 0 && overlap(n, scenes[i - 1].narration || '') >= 0.6) out.push({ sceneIndex: i, code: 'repeats_previous', message: 'Scene repeats the previous scene.' });
    for (let j = 0; j < i; j++) if (norm(n) && norm(n) === norm(scenes[j].narration || '')) { out.push({ sceneIndex: i, code: 'duplicate_scene', message: `Identical to scene ${j + 1}.` }); break; }
  });
  if (genre === 'comedy' && scenes.length >= 3) {
    const last = scenes[scenes.length - 1].narration || '';
    if (last.trim().length < 15) out.push({ sceneIndex: scenes.length - 1, code: 'no_punchline', message: 'Comedy needs a real punchline in the final scene.' });
  }
  return out;
}

/* ---------- LLM review + bounded revision ---------- */
export type LLMCall = (p: { system: string; prompt: string }) => Promise<string>; // returns raw text (JSON)

export interface ReviewReport {
  approved: boolean;
  scores: Record<string, number>; // 1-10
  issues: string[];
  rounds: number;
  remaining: string[];
}

const CRITERIA = ['genre_accuracy', 'originality', 'hook', 'audience_relevance', 'coherence', 'natural_dialogue', 'effectiveness', 'pacing', 'no_repetition', 'ending', 'factual_safety'];

function parse<T>(raw: string): T {
  const c = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
  const a = c.indexOf('{'), b = c.lastIndexOf('}');
  return JSON.parse(a >= 0 && b > a ? c.slice(a, b + 1) : c) as T;
}

const SYS_REVIEW = (g: GenreProfile, lang: string) => `You are a strict script editor for ${g.label} videos in ${lang}.
Score each criterion 1-10: ${CRITERIA.join(', ')}.
A script is approved only if every score >= 7 and no criterion is a generic/announcement failure.
Check: Is the opening an announcement? Are there generic/meaningless sentences? Disconnected incidents? Jokes without setup/payoff? Repeated structures? Does the ending fulfil the opening? Is the narration itself instructions about making a video (step lists, 'you need N things', 'in this video you will learn')? If yes, it must be rewritten as performed story/dialogue. ${g.factual ? 'Flag any invented fact, number, quote or reference.' : ''}
Return ONLY JSON: {"scores":{...},"issues":["specific, scene-numbered problems"],"approved":true|false}`;

const SYS_REWRITE = (g: GenreProfile, lang: string) => `You rewrite weak parts of a ${g.label} video script in ${lang}.
Keep the same number of scenes, same ids, same order and similar durations. Preserve what already works.
Fix every listed issue. Hook rule: ${g.hook} Ending rule: ${g.ending}
Never invent facts. Return ONLY JSON: {"scenes":[{"id":"sc-1","title":"","narration":"","onScreenText":"","subtitleText":""}]}`;

export async function reviewAndRevise<S extends SceneLite>(opts: {
  scenes: S[]; genre: GenreId; language: string; topic: string; call: LLMCall; maxRounds?: number;
}): Promise<{ scenes: S[]; report: ReviewReport }> {
  const g = GENRES[opts.genre];
  const maxRounds = opts.maxRounds ?? 2;
  let scenes = opts.scenes.map((s) => ({ ...s }));
  let report: ReviewReport = { approved: false, scores: {}, issues: [], rounds: 0, remaining: [] };

  for (let round = 0; round <= maxRounds; round++) {
    const lint = lintScript(scenes, opts.genre).map((l) => `Scene ${l.sceneIndex + 1}: ${l.message}`);
    let issues = [...lint], scores: Record<string, number> = {}, approved = lint.length === 0;
    try {
      const view = scenes.map((s, i) => `#${i + 1} [${s.id}] ${s.title || ''}\nNARRATION: ${s.narration}\nSCREEN: ${s.onScreenText || ''}`).join('\n\n');
      const raw = await opts.call({ system: SYS_REVIEW(g, opts.language), prompt: `Topic: ${opts.topic}\n\n${view}` });
      const r = parse<{ scores?: Record<string, number>; issues?: string[]; approved?: boolean }>(raw);
      scores = r.scores || {};
      const low = Object.values(scores).some((v) => typeof v === 'number' && v < 7);
      issues = [...issues, ...(r.issues || [])];
      approved = lint.length === 0 && r.approved !== false && !low;
    } catch { /* reviewer unavailable: rely on lint only */ }

    report = { approved, scores, issues, rounds: round, remaining: approved ? [] : issues };
    if (approved || round === maxRounds) break;

    try {
      const raw = await opts.call({
        system: SYS_REWRITE(g, opts.language),
        prompt: `Topic: ${opts.topic}\nISSUES:\n- ${issues.join('\n- ')}\n\nCURRENT SCRIPT:\n${JSON.stringify(scenes.map((s) => ({ id: s.id, title: s.title, narration: s.narration, onScreenText: s.onScreenText, subtitleText: s.subtitleText })))}`,
      });
      const r = parse<{ scenes: SceneLite[] }>(raw);
      if (Array.isArray(r.scenes) && r.scenes.length === scenes.length) {
        scenes = scenes.map((s, i) => {
          const n = r.scenes[i];
          const narration = (n.narration || s.narration || '').trim();
          return { ...s, title: n.title || s.title, narration, onScreenText: n.onScreenText ?? s.onScreenText,
            subtitleText: narration.replace(/\[[^\]]*\]/g, '').trim() }; // subtitle = narration verbatim
        });
      } else break; // shape mismatch: keep previous script, report honestly
    } catch { break; }
  }
  return { scenes, report };
}
