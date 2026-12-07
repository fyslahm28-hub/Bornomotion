// server/subjectVisuals.ts — deterministic picture per scene.
//
// WHY THIS EXISTS: the model is asked for an illustrationSvg per scene, but
// the field is optional and the model often omits it or returns an SVG the
// sanitizer drops — and the agent writes one scene whose only element is a
// "?" placeholder. The phone then shows one static "?" for 45 seconds.
// This module guarantees, in code, that EVERY scene has a real picture:
//   1. the model's own illustrationSvg when it is valid, else
//   2. a flat SVG picture drawn from the scene's own subject words
//      (কলা বললে কলা, আম বললে আম, মসজিদ বললে মসজিদ), plus
//   3. a subject-matched catalog element as an accent — never question_mark.
// No model call is needed: the picture is built from the narration line.

import { sanitizeSvg } from '../src/utils/sceneImages.ts';
import { BG_STYLES } from '../src/utils/backgrounds.ts';

const SVG_OPEN = '<svg viewBox="0 0 100 100" width="100" height="100" xmlns="http://www.w3.org/2000/svg">';
const svg = (inner: string) => `${SVG_OPEN}${inner}</svg>`;

export type SubjectKey =
  | 'banana' | 'mango' | 'apple' | 'fish' | 'bird' | 'cat' | 'dog'
  | 'child' | 'man' | 'woman' | 'mosque' | 'river' | 'sea' | 'tree'
  | 'flower' | 'sun' | 'moon' | 'star' | 'book' | 'phone' | 'charger'
  | 'car' | 'house' | 'rain' | 'fire' | 'heart' | 'coin' | 'key'
  | 'clock' | 'lamp' | 'rice' | 'school' | 'prayer' | 'mountain' | 'butterfly';

/** Flat SVG picture per subject. Only rect/circle/ellipse/path/polygon/line/g
 * with flat fills — exactly what sanitizeSvg allows, no text, no gradients. */
const SUBJECT_SVG: Record<SubjectKey, string> = {
  banana: svg('<path d="M30 15 C60 5 85 25 80 55 C76 80 55 90 38 84 C22 78 16 55 22 35 C25 25 26 18 30 15 Z" fill="#F7C948"/><circle cx="30" cy="14" r="5" fill="#8B5E34"/><path d="M38 82 Q55 88 70 78" stroke="#E3A008" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  mango: svg('<ellipse cx="52" cy="60" rx="27" ry="24" fill="#FF9F1C"/><ellipse cx="44" cy="54" rx="9" ry="6" fill="#FFB84D" transform="rotate(-25 44 54)"/><path d="M52 36 Q70 18 86 26 Q72 42 52 40 Z" fill="#2FA84F"/><rect x="50" y="28" width="4" height="12" fill="#8B5E34"/>'),
  apple: svg('<circle cx="50" cy="58" r="26" fill="#E5484D"/><path d="M50 34 Q50 22 58 16" stroke="#8B5E34" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="65" cy="24" rx="11" ry="5" fill="#2FA84F" transform="rotate(-30 65 24)"/><ellipse cx="40" cy="50" rx="6" ry="9" fill="#F87171" transform="rotate(-20 40 50)"/>'),
  fish: svg('<ellipse cx="46" cy="55" rx="26" ry="16" fill="#38BDF8"/><polygon points="70,55 92,40 92,70" fill="#38BDF8"/><circle cx="32" cy="50" r="4" fill="#062018"/><path d="M20 55 Q46 40 68 55" stroke="#0EA5E9" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M52 44 Q58 55 52 66" stroke="#0EA5E9" stroke-width="2.5" fill="none"/>'),
  bird: svg('<ellipse cx="48" cy="56" rx="24" ry="16" fill="#F59E0B"/><circle cx="68" cy="42" r="12" fill="#F59E0B"/><polygon points="78,40 91,44 78,48" fill="#F97316"/><circle cx="70" cy="38" r="2.5" fill="#062018"/><path d="M38 58 Q54 72 70 56" stroke="#D97706" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  cat: svg('<circle cx="50" cy="48" r="22" fill="#F59E0B"/><polygon points="32,34 28,12 46,26" fill="#F59E0B"/><polygon points="68,34 72,12 54,26" fill="#F59E0B"/><circle cx="42" cy="45" r="3" fill="#062018"/><circle cx="58" cy="45" r="3" fill="#062018"/><path d="M44 56 Q50 60 56 56" stroke="#062018" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M18 50 L32 52 M68 52 L82 50" stroke="#F59E0B" stroke-width="2" stroke-linecap="round"/>'),
  dog: svg('<circle cx="50" cy="48" r="22" fill="#B45309"/><ellipse cx="28" cy="48" rx="8" ry="16" fill="#92400E"/><ellipse cx="72" cy="48" rx="8" ry="16" fill="#92400E"/><circle cx="42" cy="44" r="3" fill="#FFFFFF"/><circle cx="58" cy="44" r="3" fill="#FFFFFF"/><ellipse cx="50" cy="58" rx="8" ry="6" fill="#FDE68A"/><circle cx="50" cy="54" r="3.5" fill="#062018"/>'),
  child: svg('<circle cx="50" cy="28" r="14" fill="#FCD34D"/><path d="M50 44 L50 68 M50 52 L34 62 M50 52 L66 62 M50 68 L38 88 M50 68 L62 88" stroke="#FCD34D" stroke-width="5" stroke-linecap="round" fill="none"/><circle cx="45" cy="26" r="1.8" fill="#062018"/><circle cx="55" cy="26" r="1.8" fill="#062018"/><path d="M45 33 Q50 37 55 33" stroke="#062018" stroke-width="2" fill="none" stroke-linecap="round"/>'),
  man: svg('<circle cx="50" cy="30" r="15" fill="#F2C89B"/><path d="M50 48 Q28 50 24 78 L76 78 Q72 50 50 48 Z" fill="#3B82F6"/><path d="M42 34 Q50 39 58 34" stroke="#062018" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M38 22 Q50 12 62 22" stroke="#3F2D20" stroke-width="5" fill="none" stroke-linecap="round"/>'),
  woman: svg('<path d="M50 10 C32 10 26 28 26 46 L26 80 L74 80 L74 46 C74 28 68 10 50 10 Z" fill="#7C3AED"/><circle cx="50" cy="36" r="14" fill="#F2C89B"/><circle cx="45" cy="34" r="1.6" fill="#062018"/><circle cx="55" cy="34" r="1.6" fill="#062018"/><path d="M45 41 Q50 44 55 41" stroke="#062018" stroke-width="2" fill="none" stroke-linecap="round"/>'),
  mosque: svg('<rect x="20" y="55" width="60" height="28" fill="#E8B84B"/><path d="M50 18 C38 26 32 38 32 55 L68 55 C68 38 62 26 50 18 Z" fill="#E8B84B"/><rect x="14" y="38" width="6" height="45" fill="#E8B84B"/><rect x="80" y="38" width="6" height="45" fill="#E8B84B"/><path d="M50 6 Q56 12 50 18 Q44 12 50 6 Z" fill="#F7C948"/><rect x="44" y="62" width="12" height="21" fill="#062018"/>'),
  river: svg('<circle cx="76" cy="18" r="10" fill="#F7C948"/><path d="M5 42 Q20 32 35 42 T65 42 T95 42" stroke="#38BDF8" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M5 60 Q20 50 35 60 T65 60 T95 60" stroke="#0EA5E9" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M5 78 Q20 68 35 78 T65 78 T95 78" stroke="#0369A1" stroke-width="6" fill="none" stroke-linecap="round"/>'),
  sea: svg('<path d="M30 58 L70 58 L62 72 L38 72 Z" fill="#B45309"/><rect x="48" y="36" width="4" height="22" fill="#78350F"/><polygon points="52,38 52,56 70,56" fill="#F8FAFC"/><path d="M5 80 Q20 72 35 80 T65 80 T95 80" stroke="#38BDF8" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="78" cy="18" r="9" fill="#F7C948"/>'),
  tree: svg('<rect x="46" y="56" width="8" height="28" fill="#8B5E34"/><circle cx="50" cy="38" r="20" fill="#2FA84F"/><circle cx="34" cy="48" r="12" fill="#34A853"/><circle cx="66" cy="48" r="12" fill="#22C55E"/>'),
  flower: svg('<circle cx="50" cy="26" r="9" fill="#EC4899"/><circle cx="66" cy="36" r="9" fill="#EC4899"/><circle cx="60" cy="54" r="9" fill="#EC4899"/><circle cx="40" cy="54" r="9" fill="#EC4899"/><circle cx="34" cy="36" r="9" fill="#EC4899"/><circle cx="50" cy="41" r="8" fill="#F7C948"/><rect x="48" y="56" width="4" height="28" fill="#2FA84F"/><ellipse cx="60" cy="70" rx="9" ry="4" fill="#2FA84F" transform="rotate(-30 60 70)"/>'),
  sun: svg('<circle cx="50" cy="50" r="18" fill="#F7C948"/><path d="M50 16 L50 26 M50 74 L50 84 M16 50 L26 50 M74 50 L84 50 M26 26 L33 33 M67 67 L74 74 M74 26 L67 33 M33 67 L26 74" stroke="#F7C948" stroke-width="5" stroke-linecap="round"/>'),
  moon: svg('<path d="M65 10 A40 40 0 1 0 65 90 A32 32 0 1 1 65 10 Z" fill="#FDE68A"/><circle cx="70" cy="30" r="3" fill="#F7C948"/><circle cx="76" cy="48" r="2.5" fill="#F7C948"/>'),
  star: svg('<polygon points="50,12 61,38 88,39 66,55 74,82 50,66 26,82 34,55 12,39 39,38" fill="#F7C948"/>'),
  book: svg('<rect x="22" y="22" width="56" height="58" rx="4" fill="#3B82F6"/><rect x="30" y="30" width="40" height="42" rx="2" fill="#F8FAFC"/><path d="M38 40 L62 40 M38 50 L62 50 M38 60 L54 60" stroke="#3B82F6" stroke-width="3" stroke-linecap="round"/>'),
  phone: svg('<rect x="32" y="12" width="36" height="76" rx="8" fill="#1F2937"/><rect x="38" y="22" width="24" height="52" rx="2" fill="#38BDF8"/><circle cx="50" cy="80" r="3" fill="#F8FAFC"/>'),
  charger: svg('<rect x="40" y="16" width="20" height="16" rx="3" fill="#F8FAFC"/><rect x="44" y="8" width="4" height="10" fill="#F8FAFC"/><rect x="52" y="8" width="4" height="10" fill="#F8FAFC"/><path d="M50 32 L50 44 Q50 58 62 62" stroke="#F8FAFC" stroke-width="4" fill="none" stroke-linecap="round"/><polygon points="66,58 56,72 64,72 60,86 74,68 66,68" fill="#F7C948"/>'),
  car: svg('<rect x="14" y="48" width="72" height="20" rx="8" fill="#EF4444"/><path d="M28 48 L34 34 Q36 30 42 30 L58 30 Q64 30 66 34 L72 48 Z" fill="#F87171"/><circle cx="30" cy="68" r="9" fill="#111827"/><circle cx="70" cy="68" r="9" fill="#111827"/><circle cx="30" cy="68" r="4" fill="#9CA3AF"/><circle cx="70" cy="68" r="4" fill="#9CA3AF"/>'),
  house: svg('<rect x="24" y="46" width="52" height="38" fill="#F59E0B"/><polygon points="18,48 50,20 82,48" fill="#DC2626"/><rect x="44" y="60" width="12" height="24" fill="#78350F"/><rect x="30" y="54" width="10" height="10" fill="#BFDBFE"/><rect x="60" y="54" width="10" height="10" fill="#BFDBFE"/>'),
  rain: svg('<circle cx="38" cy="38" r="14" fill="#E2E8F0"/><circle cx="56" cy="32" r="16" fill="#E2E8F0"/><circle cx="64" cy="42" r="12" fill="#E2E8F0"/><path d="M34 60 L30 74 M48 60 L44 74 M62 60 L58 74" stroke="#38BDF8" stroke-width="4" stroke-linecap="round"/>'),
  fire: svg('<path d="M50 12 C58 26 72 34 72 56 C72 72 62 84 50 84 C38 84 28 72 28 56 C28 46 34 40 38 32 C40 40 44 42 46 38 C46 30 46 20 50 12 Z" fill="#F97316"/><path d="M50 48 C55 56 60 60 60 68 C60 76 55 80 50 80 C45 80 40 76 40 68 C40 60 45 56 50 48 Z" fill="#F7C948"/>'),
  heart: svg('<path d="M50 84 C20 62 12 46 12 34 C12 22 22 14 32 14 C40 14 47 19 50 26 C53 19 60 14 68 14 C78 14 88 22 88 34 C88 46 80 62 50 84 Z" fill="#E5484D"/>'),
  coin: svg('<circle cx="50" cy="50" r="30" fill="#F7C948"/><circle cx="50" cy="50" r="22" fill="#F59E0B"/><circle cx="50" cy="50" r="10" fill="#F7C948"/>'),
  key: svg('<circle cx="34" cy="50" r="14" fill="#F7C948"/><rect x="44" y="46" width="34" height="8" fill="#F7C948"/><rect x="70" y="54" width="6" height="10" fill="#F7C948"/><rect x="60" y="54" width="6" height="10" fill="#F7C948"/>'),
  clock: svg('<circle cx="50" cy="50" r="30" fill="#F8FAFC"/><circle cx="50" cy="50" r="26" fill="none" stroke="#1F2937" stroke-width="3"/><path d="M50 50 L50 30 M50 50 L64 56" stroke="#1F2937" stroke-width="4" stroke-linecap="round" fill="none"/><circle cx="50" cy="50" r="3" fill="#1F2937"/>'),
  lamp: svg('<rect x="38" y="20" width="24" height="46" rx="6" fill="#F59E0B"/><rect x="32" y="14" width="36" height="8" rx="3" fill="#B45309"/><rect x="42" y="66" width="16" height="6" rx="2" fill="#B45309"/><circle cx="50" cy="43" r="8" fill="#FDE68A"/>'),
  rice: svg('<path d="M22 52 L78 52 Q74 76 50 76 Q26 76 22 52 Z" fill="#38BDF8"/><ellipse cx="50" cy="50" rx="24" ry="10" fill="#F8FAFC"/><path d="M40 40 Q44 32 40 26 M52 40 Q56 32 52 26" stroke="#CBD5E1" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  school: svg('<rect x="20" y="40" width="60" height="44" fill="#F59E0B"/><polygon points="16,42 50,20 84,42" fill="#DC2626"/><rect x="44" y="60" width="12" height="24" fill="#78350F"/><rect x="50" y="8" width="3" height="14" fill="#78350F"/><polygon points="53,8 53,16 66,12" fill="#16A34A"/>'),
  prayer: svg('<circle cx="50" cy="22" r="5" fill="#A78BFA"/><circle cx="68" cy="30" r="5" fill="#A78BFA"/><circle cx="76" cy="48" r="5" fill="#A78BFA"/><circle cx="68" cy="66" r="5" fill="#A78BFA"/><circle cx="50" cy="72" r="5" fill="#A78BFA"/><circle cx="32" cy="66" r="5" fill="#A78BFA"/><circle cx="24" cy="48" r="5" fill="#A78BFA"/><circle cx="32" cy="30" r="5" fill="#A78BFA"/><path d="M50 76 L50 90" stroke="#A78BFA" stroke-width="4" stroke-linecap="round"/>'),
  mountain: svg('<polygon points="8,84 36,30 52,58 64,34 92,84" fill="#64748B"/><polygon points="36,30 44,44 30,44" fill="#F8FAFC"/><polygon points="64,34 70,46 58,46" fill="#F8FAFC"/>'),
  butterfly: svg('<ellipse cx="36" cy="38" rx="14" ry="18" fill="#EC4899" transform="rotate(-20 36 38)"/><ellipse cx="64" cy="38" rx="14" ry="18" fill="#EC4899" transform="rotate(20 64 38)"/><ellipse cx="38" cy="64" rx="10" ry="14" fill="#F472B6" transform="rotate(-15 38 64)"/><ellipse cx="62" cy="64" rx="10" ry="14" fill="#F472B6" transform="rotate(15 62 64)"/><rect x="46" y="26" width="8" height="46" rx="4" fill="#78350F"/>'),
};

/** Generic picture for subjects with no template: sparkles, never a "?". */
const GENERIC_SVG = svg('<polygon points="50,12 58,34 80,34 62,48 68,70 50,56 32,70 38,48 20,34 42,34" fill="#F7C948"/><polygon points="76,60 80,70 90,70 82,76 85,86 76,80 67,86 70,76 62,70 72,70" fill="#34D399"/><circle cx="28" cy="72" r="5" fill="#38BDF8"/>');

/** Catalog element id for the subject, when the catalog has one. */
const SUBJECT_ELEMENT: Partial<Record<SubjectKey, string>> = {
  bird: 'bird', child: 'stick_figure', man: 'stick_figure', woman: 'stick_figure',
  mosque: 'mosque', river: 'ripple', tree: 'tree', flower: 'flower', sun: 'sun',
  moon: 'moon_full', star: 'star', book: 'book', phone: 'phone_frame',
  charger: 'lightning_bolt', house: 'door', rain: 'cloud', fire: 'fire_icon',
  heart: 'heart', coin: 'coin_stack', key: 'key', clock: 'clock', lamp: 'lantern',
  school: 'book', prayer: 'tasbih', mountain: 'mountain', butterfly: 'butterfly',
};

/** Most-specific first: mosque before house, prayer before clock, child before man. */
const SUBJECT_RULES: Array<{ key: SubjectKey; words: string[] }> = [
  { key: 'mosque', words: ['মসজিদ', 'mosque', 'মসজিদে'] },
  { key: 'prayer', words: ['নামাজ', 'নামায', 'দোয়া', 'দোয়া', 'prayer', 'dua', 'তাসবিহ', 'তসবিহ'] },
  { key: 'school', words: ['স্কুল', 'মাদ্রাসা', 'school', 'মাদরাসা', 'ক্লাস'] },
  { key: 'charger', words: ['চার্জার', 'charger'] },
  { key: 'phone', words: ['ফোন', 'মোবাইল', 'phone', 'mobile', 'কল'] },
  { key: 'river', words: ['নদী', 'river', 'নদীর'] },
  { key: 'sea', words: ['সাগর', 'সমুদ্র', 'sea', 'ocean', 'সাগরে'] },
  { key: 'mountain', words: ['পাহাড়', 'পাহাড়', 'mountain'] },
  { key: 'butterfly', words: ['প্রজাপতি', 'butterfly'] },
  { key: 'flower', words: ['ফুল', 'flower', 'ফুলটি'] },
  { key: 'tree', words: ['গাছ', 'tree', 'গাছটি', 'খেজুর'] },
  { key: 'bird', words: ['পাখি', 'bird', 'পাখিটি'] },
  { key: 'fish', words: ['মাছ', 'fish', 'মাছটি'] },
  { key: 'cat', words: ['বিড়াল', 'বিড়াল', 'cat'] },
  { key: 'dog', words: ['কুকুর', 'dog'] },
  { key: 'child', words: ['শিশু', 'বাচ্চা', 'ছেলে', 'মেয়ে', 'মেয়ে', 'child', 'kid', 'boy', 'girl', 'শিশুটি'] },
  { key: 'woman', words: ['মা', 'নারী', 'মহিলা', 'woman', 'mother', 'mom', 'আম্মু', 'মাকে', 'মায়ের'] },
  { key: 'man', words: ['বাবা', 'লোক', 'মানুষ', 'man', 'father', 'dad', 'আব্বু'] },
  { key: 'banana', words: ['কলা', 'banana', 'কলাটি'] },
  { key: 'mango', words: ['আম', 'mango', 'আমটি'] },
  { key: 'apple', words: ['আপেল', 'apple'] },
  { key: 'rice', words: ['ভাত', 'চাল', 'rice'] },
  { key: 'book', words: ['বই', 'book', 'বইটি', 'বইটা', 'কুরআন', 'কোরআন', 'quran'] },
  { key: 'key', words: ['চাবি', 'key'] },
  { key: 'clock', words: ['ঘড়ি', 'ঘড়ি', 'clock', 'সময়', 'সময়'] },
  { key: 'lamp', words: ['বাতি', 'আলো', 'lamp', 'light', 'ফানুস'] },
  { key: 'coin', words: ['টাকা', 'পয়সা', 'money', 'coin', 'টাকাটা'] },
  { key: 'heart', words: ['ভালোবাসা', 'হৃদয়', 'হৃদয়', 'প্রেম', 'love', 'heart'] },
  { key: 'fire', words: ['আগুন', 'fire', 'আগুনে'] },
  { key: 'rain', words: ['বৃষ্টি', 'rain', 'বৃষ্টিতে'] },
  { key: 'car', words: ['গাড়ি', 'গাড়ি', 'car'] },
  { key: 'house', words: ['বাড়ি', 'বাড়ি', 'ঘর', 'house', 'home', 'বাসা', 'ঘরে', 'ঘরের'] },
  { key: 'sun', words: ['সূর্য', 'sun', 'সূর্যটা'] },
  { key: 'moon', words: ['চাঁদ', 'moon', 'চাঁদটা'] },
  { key: 'star', words: ['তারা', 'star'] },
];

export function matchSubject(text: string): SubjectKey | null {
  // Word-token matching, not raw substring: 'আম' must not match 'আমি',
  // 'কল' must not match 'কলা', 'man' must not match 'many'.
  // Short keywords (<=2 chars, or 3-char Latin words) need an exact word;
  // longer keywords match a word prefix, so Bengali inflections work
  // ('নদীতে', 'মসজিদে', 'গাছটি', 'বাবার').
  const hay = (text || '').toLowerCase();
  if (!hay.trim()) return null;
  const words = hay.split(/[\s।,.!?;:"'()\[\]{}—–\-/]+/).filter(Boolean);
  if (words.length === 0) return null;
  const isLatin = (w: string) => /^[a-z]+$/.test(w);
  const hits = (word: string, kw: string): boolean => {
    if (kw.length <= 2) return word === kw;
    if (kw.length === 3 && isLatin(kw)) return word === kw;
    return word.startsWith(kw);
  };
  for (const rule of SUBJECT_RULES) {
    for (const w of rule.words) {
      const kw = w.toLowerCase();
      if (words.some((word) => hits(word, kw))) return rule.key;
    }
  }
  return null;
}

export function subjectSvg(key: SubjectKey): string {
  return SUBJECT_SVG[key];
}

export function subjectElement(key: SubjectKey): string | null {
  return SUBJECT_ELEMENT[key] || null;
}

const PLACEHOLDERS = new Set([
  'question_mark', 'exclamation_mark', 'warning_triangle', 'red_x', 'loading_spinner',
]);

const NEUTRALS = ['sparkle', 'star', 'heart', 'circle'];

function assignElements(
  existing: unknown,
  subject: SubjectKey | null,
  sceneIndex: number,
): Array<Record<string, any>> {
  const real = (Array.isArray(existing) ? existing : []).filter(
    (e: any) => e && typeof e.type === 'string' && !PLACEHOLDERS.has(e.type),
  ) as Array<Record<string, any>>;
  // The first slot is the primary visual: it is ALWAYS the subject accent
  // (or a neutral sparkle/star/heart/circle) — never a leftover generic
  // pool pick (check/rect/burst) the diversifier prepended, and never "?".
  // At most one other real element is kept as a small bottom accent.
  const heroType = subject ? subjectElement(subject) : null;
  const accentType = heroType || NEUTRALS[sceneIndex % NEUTRALS.length];
  const accent = { type: accentType, animation: 'pop', x: 0.5, y: 0.13, size: 0.14 };
  const others = real
    .filter((e) => e.type !== accentType)
    .slice(0, 1)
    .map((e) => ({ ...e, x: 0.5, y: 0.73, size: 0.12 }));
  return [accent, ...others];
}

/**
 * Give every scene a real picture + a subject element + a rotating background.
 * Runs AFTER diversify/enforceRhythm/beatSync, so nothing overwrites it.
 * - illustrationSvg: the model's own valid SVG wins; otherwise the subject
 *   template (or a generic sparkle picture) — a scene is never picture-less.
 * - elements: subject-matched hero accent; a lone "?" is always replaced.
 * - backgroundStyle: rotates through the 8 styles so neighbours differ.
 */
export function assignSceneVisuals<S extends Record<string, any>>(scenes: S[]): S[] {
  return scenes.map((scene, i) => {
    const s = { ...scene } as Record<string, any>;
    // Subject words come from THIS line only (narration + visual concept +
    // on-screen hook). The scene title is story-level ("চার্জারের
    // বিনিময়ে...") — including it would give every split sentence the
    // title's subject instead of its own line's subject.
    const hay = [s.narration, s.visualConcept, s.onScreenText]
      .filter(Boolean)
      .join(' ');
    const subject = matchSubject(hay);
    const existing = typeof s.illustrationSvg === 'string' ? sanitizeSvg(s.illustrationSvg) : '';
    if (existing) {
      s.illustrationSvg = existing;
    } else if (subject) {
      s.illustrationSvg = SUBJECT_SVG[subject];
    } else {
      s.illustrationSvg = GENERIC_SVG;
    }
    s.backgroundStyle = BG_STYLES[i % BG_STYLES.length];
    s.elements = assignElements(s.elements, subject, i);
    return s as S;
  });
}
