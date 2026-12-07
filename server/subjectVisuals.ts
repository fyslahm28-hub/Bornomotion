import { pickGenericSvg } from './genericPictures.ts';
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
  | 'clock' | 'lamp' | 'rice' | 'school' | 'prayer' | 'mountain' | 'butterfly'
  // Round 2: the live cake story (ফ্রিজ/fridge, কেক/cake) matched nothing —
  // matchSubject returned null and the scene got only a neutral sparkle.
  | 'fridge' | 'cake' | 'bread' | 'egg' | 'milk' | 'tea' | 'pot' | 'stove'
  | 'bed' | 'chair' | 'table' | 'door' | 'window' | 'fan' | 'tv'
  | 'cow' | 'goat' | 'duck' | 'chicken' | 'elephant' | 'monkey'
  | 'bus' | 'train' | 'boat' | 'bicycle' | 'rickshaw' | 'airplane'
  | 'cloud' | 'garden' | 'field' | 'market' | 'shop' | 'gift'
  | 'king' | 'teacher' | 'farmer' | 'ball';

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
  // Round 2 — food / kitchen (the live cake story matched nothing here).
  fridge: svg('<rect x="28" y="12" width="44" height="76" rx="6" fill="#E2E8F0"/><rect x="28" y="12" width="44" height="30" rx="6" fill="#F1F5F9"/><rect x="28" y="46" width="44" height="42" rx="6" fill="#E2E8F0"/><rect x="60" y="22" width="4" height="12" rx="2" fill="#64748B"/><rect x="60" y="54" width="4" height="12" rx="2" fill="#64748B"/><circle cx="40" cy="28" r="4" fill="#38BDF8"/><rect x="32" y="82" width="6" height="6" fill="#475569"/><rect x="62" y="82" width="6" height="6" fill="#475569"/>'),
  cake: svg('<ellipse cx="50" cy="82" rx="34" ry="6" fill="#E2E8F0"/><rect x="22" y="52" width="56" height="28" rx="4" fill="#F472B6"/><rect x="22" y="52" width="56" height="10" rx="4" fill="#FBCFE8"/><rect x="28" y="34" width="44" height="20" rx="4" fill="#F9A8D4"/><path d="M34 34 L34 22 M50 34 L50 20 M66 34 L66 22" stroke="#FDE68A" stroke-width="4" stroke-linecap="round"/><circle cx="34" cy="20" r="3" fill="#F59E0B"/><circle cx="50" cy="18" r="3" fill="#F59E0B"/><circle cx="66" cy="20" r="3" fill="#F59E0B"/>'),
  bread: svg('<ellipse cx="50" cy="58" rx="32" ry="20" fill="#D97706"/><path d="M26 52 Q50 38 74 52" stroke="#92400E" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M38 46 L42 56 M50 44 L54 54 M62 46 L66 56" stroke="#92400E" stroke-width="2.5" stroke-linecap="round"/>'),
  egg: svg('<ellipse cx="50" cy="54" rx="24" ry="30" fill="#F8FAFC"/><ellipse cx="42" cy="44" rx="7" ry="10" fill="#E2E8F0" transform="rotate(-20 42 44)"/>'),
  milk: svg('<rect x="38" y="18" width="24" height="62" rx="6" fill="#F8FAFC"/><rect x="44" y="10" width="12" height="10" rx="2" fill="#38BDF8"/><rect x="38" y="46" width="24" height="34" rx="6" fill="#E0F2FE"/>'),
  tea: svg('<path d="M28 40 L72 40 L68 76 Q67 82 60 82 L40 82 Q33 82 32 76 Z" fill="#F59E0B"/><path d="M72 46 Q84 46 82 58 Q80 68 68 66" stroke="#F59E0B" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M42 32 Q46 24 42 18 M58 32 Q62 24 58 18" stroke="#E2E8F0" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  pot: svg('<path d="M26 40 L74 40 L70 78 Q69 84 62 84 L38 84 Q31 84 30 78 Z" fill="#64748B"/><rect x="22" y="34" width="56" height="8" rx="4" fill="#475569"/><path d="M38 28 Q50 18 62 28" stroke="#94A3B8" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  stove: svg('<rect x="20" y="62" width="60" height="20" rx="4" fill="#334155"/><circle cx="36" cy="50" r="12" fill="#475569"/><circle cx="64" cy="50" r="12" fill="#475569"/><path d="M30 42 Q36 32 42 42 M58 42 Q64 32 70 42" stroke="#F97316" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="36" cy="50" r="5" fill="#F97316"/><circle cx="64" cy="50" r="5" fill="#F97316"/>'),
  // Home objects.
  bed: svg('<rect x="14" y="56" width="72" height="14" rx="4" fill="#8B5E34"/><rect x="14" y="40" width="72" height="18" rx="6" fill="#3B82F6"/><rect x="18" y="32" width="20" height="12" rx="6" fill="#F8FAFC"/><rect x="14" y="70" width="6" height="14" fill="#78350F"/><rect x="80" y="70" width="6" height="14" fill="#78350F"/>'),
  chair: svg('<rect x="30" y="18" width="8" height="40" fill="#8B5E34"/><rect x="62" y="18" width="8" height="40" fill="#8B5E34"/><rect x="26" y="54" width="48" height="8" rx="3" fill="#B45309"/><rect x="30" y="62" width="6" height="22" fill="#8B5E34"/><rect x="64" y="62" width="6" height="22" fill="#8B5E34"/>'),
  table: svg('<rect x="16" y="40" width="68" height="8" rx="3" fill="#B45309"/><rect x="22" y="48" width="6" height="36" fill="#8B5E34"/><rect x="72" y="48" width="6" height="36" fill="#8B5E34"/><circle cx="50" cy="34" r="8" fill="#38BDF8"/>'),
  door: svg('<rect x="32" y="10" width="36" height="78" rx="4" fill="#B45309"/><rect x="38" y="18" width="24" height="28" rx="2" fill="#D97706"/><rect x="38" y="52" width="24" height="28" rx="2" fill="#D97706"/><circle cx="60" cy="50" r="3.5" fill="#F7C948"/>'),
  window: svg('<rect x="24" y="16" width="52" height="60" rx="4" fill="#8B5E34"/><rect x="30" y="22" width="40" height="48" fill="#BFDBFE"/><rect x="48" y="22" width="4" height="48" fill="#8B5E34"/><rect x="30" y="44" width="40" height="4" fill="#8B5E34"/><circle cx="62" cy="32" r="6" fill="#F7C948"/>'),
  fan: svg('<circle cx="50" cy="46" r="8" fill="#64748B"/><ellipse cx="50" cy="22" rx="10" ry="16" fill="#94A3B8"/><ellipse cx="50" cy="70" rx="10" ry="16" fill="#94A3B8"/><ellipse cx="26" cy="46" rx="16" ry="10" fill="#94A3B8"/><ellipse cx="74" cy="46" rx="16" ry="10" fill="#94A3B8"/><rect x="46" y="82" width="8" height="8" fill="#475569"/>'),
  tv: svg('<rect x="14" y="22" width="72" height="46" rx="6" fill="#1F2937"/><rect x="20" y="28" width="60" height="34" rx="2" fill="#38BDF8"/><path d="M40 68 L60 68 M50 68 L50 80 M38 80 L62 80" stroke="#1F2937" stroke-width="4" stroke-linecap="round" fill="none"/><circle cx="62" cy="40" r="8" fill="#F7C948"/>'),
  // Animals.
  cow: svg('<ellipse cx="50" cy="58" rx="30" ry="18" fill="#F8FAFC"/><circle cx="76" cy="44" r="14" fill="#F8FAFC"/><ellipse cx="68" cy="36" rx="4" ry="8" fill="#F8FAFC" transform="rotate(-20 68 36)"/><ellipse cx="84" cy="36" rx="4" ry="8" fill="#F8FAFC" transform="rotate(20 84 36)"/><circle cx="80" cy="42" r="2" fill="#062018"/><ellipse cx="50" cy="58" rx="18" ry="10" fill="#E2E8F0"/><path d="M28 72 L28 86 M44 74 L44 86 M58 74 L58 86 M72 72 L72 86" stroke="#F8FAFC" stroke-width="5" stroke-linecap="round"/>'),
  goat: svg('<ellipse cx="48" cy="58" rx="26" ry="16" fill="#E2E8F0"/><circle cx="74" cy="44" r="13" fill="#E2E8F0"/><polygon points="66,34 64,22 72,30" fill="#E2E8F0"/><polygon points="80,34 84,22 78,32" fill="#E2E8F0"/><path d="M74 56 Q74 64 70 66" stroke="#94A3B8" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="78" cy="42" r="2" fill="#062018"/><path d="M28 70 L28 84 M44 72 L44 84 M58 72 L58 84 M70 70 L70 84" stroke="#E2E8F0" stroke-width="5" stroke-linecap="round"/>'),
  duck: svg('<ellipse cx="48" cy="60" rx="26" ry="16" fill="#F7C948"/><circle cx="70" cy="42" r="12" fill="#F7C948"/><polygon points="80,42 92,46 80,50" fill="#F97316"/><circle cx="72" cy="38" r="2.5" fill="#062018"/><path d="M30 60 Q48 72 66 60" stroke="#E3A008" stroke-width="3" fill="none" stroke-linecap="round"/>'),
  chicken: svg('<ellipse cx="48" cy="60" rx="24" ry="16" fill="#F8FAFC"/><circle cx="68" cy="42" r="12" fill="#F8FAFC"/><path d="M68 30 Q64 22 68 18 Q72 22 72 28 Q76 24 76 30 Q72 34 68 32 Z" fill="#E5484D"/><polygon points="78,42 90,46 78,50" fill="#F59E0B"/><circle cx="70" cy="38" r="2.5" fill="#062018"/><path d="M56 74 L56 84 M64 74 L64 84" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/>'),
  elephant: svg('<circle cx="50" cy="52" r="26" fill="#94A3B8"/><ellipse cx="76" cy="46" rx="14" ry="12" fill="#94A3B8"/><path d="M84 52 Q88 70 78 78 Q72 82 72 74 L72 60" stroke="#94A3B8" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="78" cy="42" r="2.5" fill="#062018"/><path d="M30 74 L30 86 M46 76 L46 86 M58 76 L58 86 M70 74 L70 86" stroke="#94A3B8" stroke-width="6" stroke-linecap="round"/><ellipse cx="62" cy="40" rx="5" ry="8" fill="#CBD5E1"/>'),
  monkey: svg('<circle cx="50" cy="42" r="18" fill="#B45309"/><ellipse cx="50" cy="50" rx="11" ry="9" fill="#FDE68A"/><circle cx="34" cy="40" r="8" fill="#B45309"/><circle cx="66" cy="40" r="8" fill="#B45309"/><circle cx="44" cy="38" r="2.5" fill="#062018"/><circle cx="56" cy="38" r="2.5" fill="#062018"/><path d="M44 50 Q50 54 56 50" stroke="#062018" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M50 60 L50 76 M50 68 Q66 72 74 62" stroke="#B45309" stroke-width="5" fill="none" stroke-linecap="round"/>'),
  // Vehicles.
  bus: svg('<rect x="16" y="28" width="68" height="38" rx="8" fill="#F59E0B"/><rect x="22" y="34" width="56" height="14" rx="2" fill="#BFDBFE"/><rect x="22" y="52" width="56" height="6" fill="#DC2626"/><circle cx="32" cy="68" r="8" fill="#111827"/><circle cx="68" cy="68" r="8" fill="#111827"/><circle cx="32" cy="68" r="3.5" fill="#9CA3AF"/><circle cx="68" cy="68" r="3.5" fill="#9CA3AF"/>'),
  train: svg('<rect x="26" y="14" width="48" height="60" rx="8" fill="#3B82F6"/><rect x="32" y="22" width="36" height="16" rx="3" fill="#BFDBFE"/><rect x="32" y="44" width="14" height="22" rx="2" fill="#1E40AF"/><rect x="52" y="44" width="14" height="22" rx="2" fill="#1E40AF"/><circle cx="38" cy="78" r="7" fill="#111827"/><circle cx="62" cy="78" r="7" fill="#111827"/>'),
  boat: svg('<path d="M22 62 L78 62 L70 78 L30 78 Z" fill="#B45309"/><rect x="48" y="22" width="4" height="40" fill="#78350F"/><polygon points="52,24 52,58 74,58" fill="#F8FAFC"/><path d="M14 84 Q28 78 42 84 T70 84 T86 84" stroke="#38BDF8" stroke-width="4" fill="none" stroke-linecap="round"/>'),
  bicycle: svg('<circle cx="28" cy="66" r="14" fill="none" stroke="#1F2937" stroke-width="4"/><circle cx="72" cy="66" r="14" fill="none" stroke="#1F2937" stroke-width="4"/><path d="M28 66 L46 44 L72 66 M46 44 L60 44 M60 44 L72 66 M38 66 L52 66" stroke="#EF4444" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M46 44 L42 34 M60 44 L66 36" stroke="#1F2937" stroke-width="4" stroke-linecap="round"/>'),
  rickshaw: svg('<circle cx="30" cy="68" r="12" fill="none" stroke="#1F2937" stroke-width="4"/><circle cx="72" cy="68" r="12" fill="none" stroke="#1F2937" stroke-width="4"/><path d="M30 68 L50 40 L72 68" stroke="#F59E0B" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M50 40 L50 28 M44 28 L58 28" stroke="#DC2626" stroke-width="4" stroke-linecap="round"/><path d="M50 52 L62 52" stroke="#1F2937" stroke-width="3" stroke-linecap="round"/>'),
  airplane: svg('<ellipse cx="50" cy="50" rx="30" ry="9" fill="#E2E8F0"/><polygon points="50,50 78,30 82,40 56,54" fill="#94A3B8"/><polygon points="50,50 30,72 38,72 54,54" fill="#94A3B8"/><circle cx="72" cy="50" r="4" fill="#38BDF8"/>'),
  // Nature / places / people.
  cloud: svg('<ellipse cx="38" cy="46" rx="18" ry="13" fill="#E2E8F0"/><ellipse cx="58" cy="40" rx="20" ry="15" fill="#F8FAFC"/><ellipse cx="64" cy="52" rx="14" ry="10" fill="#E2E8F0"/>'),
  garden: svg('<rect x="18" y="60" width="64" height="24" rx="4" fill="#2FA84F"/><circle cx="34" cy="44" r="10" fill="#EC4899"/><circle cx="52" cy="36" r="10" fill="#F59E0B"/><circle cx="68" cy="46" r="10" fill="#EC4899"/><circle cx="52" cy="44" r="4" fill="#F7C948"/><path d="M34 54 L34 60 M52 50 L52 60 M68 56 L68 60" stroke="#166534" stroke-width="3" stroke-linecap="round"/>'),
  field: svg('<rect x="12" y="56" width="76" height="28" rx="4" fill="#84CC16"/><path d="M12 64 L88 64 M12 74 L88 74" stroke="#65A30D" stroke-width="2"/><circle cx="76" cy="24" r="10" fill="#F7C948"/><path d="M30 56 L30 44 M36 56 L36 48" stroke="#166534" stroke-width="3" stroke-linecap="round"/>'),
  market: svg('<rect x="18" y="34" width="64" height="46" rx="4" fill="#F59E0B"/><polygon points="14,38 50,16 86,38" fill="#DC2626"/><rect x="28" y="48" width="12" height="12" fill="#FDE68A"/><rect x="46" y="48" width="12" height="12" fill="#BFDBFE"/><rect x="62" y="48" width="12" height="12" fill="#FDE68A"/><rect x="44" y="62" width="12" height="18" fill="#78350F"/>'),
  shop: svg('<rect x="20" y="30" width="60" height="52" rx="4" fill="#3B82F6"/><rect x="20" y="30" width="60" height="12" fill="#1E40AF"/><rect x="28" y="50" width="16" height="14" fill="#BFDBFE"/><rect x="56" y="50" width="16" height="14" fill="#BFDBFE"/><rect x="44" y="60" width="12" height="22" fill="#78350F"/>'),
  gift: svg('<rect x="26" y="36" width="48" height="44" rx="4" fill="#E5484D"/><rect x="46" y="36" width="8" height="44" fill="#F7C948"/><rect x="26" y="50" width="48" height="8" fill="#F7C948"/><path d="M50 36 Q38 22 30 28 Q32 38 50 36 Q68 38 70 28 Q62 22 50 36 Z" fill="#F7C948"/>'),
  king: svg('<circle cx="50" cy="52" r="16" fill="#F2C89B"/><polygon points="30,34 34,12 44,26 50,8 56,26 66,12 70,34" fill="#F7C948"/><rect x="32" y="66" width="36" height="18" rx="4" fill="#7C3AED"/><circle cx="50" cy="75" r="4" fill="#F7C948"/>'),
  teacher: svg('<circle cx="50" cy="30" r="15" fill="#F2C89B"/><path d="M50 48 Q28 50 24 78 L76 78 Q72 50 50 48 Z" fill="#0E7490"/><rect x="30" y="66" width="40" height="8" rx="3" fill="#F8FAFC"/><path d="M42 26 Q50 20 58 26" stroke="#062018" stroke-width="2" fill="none" stroke-linecap="round"/>'),
  farmer: svg('<circle cx="50" cy="30" r="14" fill="#F2C89B"/><path d="M32 28 Q50 8 68 28 L66 34 L34 34 Z" fill="#F59E0B"/><path d="M50 46 Q30 48 26 76 L74 76 Q70 48 50 46 Z" fill="#2FA84F"/><path d="M40 60 L60 60" stroke="#F8FAFC" stroke-width="3" stroke-linecap="round"/>'),
  ball: svg('<circle cx="50" cy="50" r="26" fill="#EF4444"/><path d="M50 24 Q62 50 50 76 M24 50 Q50 38 76 50" stroke="#F8FAFC" stroke-width="3" fill="none"/>'),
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
  door: 'door', cloud: 'cloud',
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
  { key: 'cow', words: ['গরু', 'cow', 'গরুটি'] },
  { key: 'goat', words: ['ছাগল', 'goat', 'ছাগলটি'] },
  { key: 'duck', words: ['হাঁস', 'duck', 'হাঁসটি'] },
  { key: 'chicken', words: ['মুরগি', 'chicken', 'মুরগিটি'] },
  { key: 'elephant', words: ['হাতি', 'elephant', 'হাতিটি'] },
  { key: 'monkey', words: ['বানর', 'monkey', 'বানরটি'] },
  // Places AFTER animals: a cow in a field is a cow story, not a field story.
  { key: 'garden', words: ['বাগান', 'garden', 'বাগানে'] },
  { key: 'field', words: ['মাঠ', 'field', 'মাঠে', 'খেত'] },
  { key: 'child', words: ['শিশু', 'বাচ্চা', 'ছেলে', 'মেয়ে', 'মেয়ে', 'child', 'kid', 'boy', 'girl', 'শিশুটি'] },
  { key: 'woman', words: ['মা', 'নারী', 'মহিলা', 'woman', 'mother', 'mom', 'আম্মু', 'মাকে', 'মায়ের'] },
  { key: 'king', words: ['রাজা', 'king', 'রাজার'] },
  { key: 'teacher', words: ['শিক্ষক', 'teacher', 'মাস্টার', 'স্যার'] },
  { key: 'farmer', words: ['কৃষক', 'farmer', 'চাষি', 'চাষী'] },
  { key: 'man', words: ['বাবা', 'লোক', 'মানুষ', 'man', 'father', 'dad', 'আব্বু'] },
  { key: 'banana', words: ['কলা', 'banana', 'কলাটি'] },
  { key: 'mango', words: ['আম', 'mango', 'আমটি'] },
  { key: 'apple', words: ['আপেল', 'apple'] },
  { key: 'fridge', words: ['ফ্রিজ', 'fridge', 'ফ্রিজে', 'রেফ্রিজারেটর'] },
  { key: 'cake', words: ['কেক', 'cake', 'কেকটা'] },
  { key: 'bread', words: ['রুটি', 'পাউরুটি', 'bread', 'রুটিটা'] },
  { key: 'egg', words: ['ডিম', 'egg', 'ডিমটা'] },
  { key: 'milk', words: ['দুধ', 'milk', 'দুধের'] },
  { key: 'tea', words: ['চা', 'tea', 'চায়ের'] },
  { key: 'pot', words: ['হাঁড়ি', 'হাড়ি', 'হাঁড়িতে', 'pot'] },
  { key: 'stove', words: ['চুলা', 'stove', 'চুলায়'] },
  { key: 'rice', words: ['ভাত', 'চাল', 'rice'] },
  { key: 'book', words: ['বই', 'book', 'বইটি', 'বইটা', 'কুরআন', 'কোরআন', 'quran'] },
  { key: 'key', words: ['চাবি', 'key'] },
  { key: 'clock', words: ['ঘড়ি', 'ঘড়ি', 'clock', 'সময়', 'সময়'] },
  { key: 'lamp', words: ['বাতি', 'আলো', 'lamp', 'light', 'ফানুস'] },
  { key: 'coin', words: ['টাকা', 'পয়সা', 'money', 'coin', 'টাকাটা'] },
  { key: 'heart', words: ['ভালোবাসা', 'হৃদয়', 'হৃদয়', 'প্রেম', 'love', 'heart'] },
  { key: 'fire', words: ['আগুন', 'fire', 'আগুনে'] },
  { key: 'rain', words: ['বৃষ্টি', 'rain', 'বৃষ্টিতে'] },
  { key: 'cloud', words: ['মেঘ', 'cloud', 'মেঘলা'] },
  { key: 'car', words: ['গাড়ি', 'গাড়ি', 'car'] },
  { key: 'house', words: ['বাড়ি', 'বাড়ি', 'ঘর', 'house', 'home', 'বাসা', 'ঘরে', 'ঘরের'] },
  // Home objects + vehicles AFTER house: 'বাস' (bus) must not steal 'বাসা'
  // (home) — the house rule above matches 'বাসা' first.
  { key: 'bed', words: ['বিছানা', 'bed', 'বিছানায়', 'খাট'] },
  { key: 'chair', words: ['চেয়ার', 'চেয়ার', 'chair'] },
  { key: 'table', words: ['টেবিল', 'table'] },
  { key: 'door', words: ['দরজা', 'door', 'দরজাটা'] },
  { key: 'window', words: ['জানালা', 'window', 'জানালাটা'] },
  { key: 'fan', words: ['ফ্যান', 'fan', 'ফ্যানটা'] },
  { key: 'tv', words: ['টিভি', 'টেলিভিশন', 'tv', 'television'] },
  { key: 'bus', words: ['বাস', 'bus', 'বাসটি'] },
  { key: 'train', words: ['ট্রেন', 'train', 'রেলগাড়ি'] },
  { key: 'boat', words: ['নৌকা', 'boat', 'নৌকাটা'] },
  { key: 'bicycle', words: ['সাইকেল', 'bicycle', 'বাইসাইকেল'] },
  { key: 'rickshaw', words: ['রিকশা', 'রিক্সা', 'rickshaw'] },
  { key: 'airplane', words: ['বিমান', 'এরোপ্লেন', 'airplane'] },
  { key: 'market', words: ['বাজার', 'market', 'বাজারে', 'হাট'] },
  { key: 'shop', words: ['দোকান', 'shop', 'দোকানে'] },
  { key: 'gift', words: ['উপহার', 'gift', 'উপহারটা'] },
  { key: 'ball', words: ['খেলা', 'বল', 'বলটা', 'বলটি', 'play', 'ball', 'খেলনা'] },
  { key: 'sun', words: ['সূর্য', 'sun', 'সূর্যটা'] },
  { key: 'moon', words: ['চাঁদ', 'moon', 'চাঁদটা'] },
  { key: 'star', words: ['তারা', 'star'] },
];

function tokenize(text: string): string[] {
  const hay = (text || '').toLowerCase();
  if (!hay.trim()) return [];
  return hay.split(/[\s।,.!?;:"'()\[\]{}—–\-/]+/).filter(Boolean);
}

const isLatinWord = (w: string) => /^[a-z]+$/.test(w);

/** Word-token matching, not raw substring: 'আম' must not match 'আমি',
 *  'কল' must not match 'কলা', 'man' must not match 'many'.
 *  Short keywords (<=2 chars, or 3-char Latin words) need an exact word;
 *  longer keywords match a word prefix, so Bengali inflections work
 *  ('নদীতে', 'মসজিদে', 'গাছটি', 'বাবার'). */
function keywordHits(word: string, kw: string): boolean {
  if (kw.length <= 2) return word === kw;
  if (kw.length === 3 && isLatinWord(kw)) return word === kw;
  return word.startsWith(kw);
}

/** All subjects found in the text, in rule order (most specific first).
 *  The first one is the primary subject; the rest are alternates a
 *  neighbouring scene can fall back to when the primary repeats. */
export function matchAllSubjects(text: string): SubjectKey[] {
  const words = tokenize(text);
  if (words.length === 0) return [];
  const out: SubjectKey[] = [];
  for (const rule of SUBJECT_RULES) {
    if (rule.words.some((w) => words.some((word) => keywordHits(word, w.toLowerCase())))) {
      out.push(rule.key);
    }
  }
  return out.slice(0, 4);
}

export function matchSubject(text: string): SubjectKey | null {
  return matchAllSubjects(text)[0] ?? null;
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

/** Deterministic string hash (tells two model SVGs apart). */
function svgHash(svg: string): string {
  let h = 5381;
  for (let i = 0; i < svg.length; i++) h = ((h << 5) + h + svg.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Palette for recolouring a single-colour picture (tasbih beads etc.). */
const VARIANT_COLORS = ['#F7C948', '#34D399', '#38BDF8', '#F472B6', '#F59E0B', '#A78BFA'];

/**
 * Recolour a picture that uses exactly ONE fill colour (e.g. the purple
 * tasbih beads): swap it for the next palette colour. Multi-colour
 * pictures return null — a blind global replace would wreck them.
 */
function recolourVariant(svg: string, variant: number): string | null {
  const fills = [...svg.matchAll(/fill="([^"]+)"/gi)].map((m) => m[1].toLowerCase());
  const distinct = [...new Set(fills)];
  if (distinct.length !== 1 || !distinct[0].startsWith('#')) return null;
  const orig = distinct[0];
  const at = VARIANT_COLORS.findIndex((c) => c.toLowerCase() === orig);
  const next = VARIANT_COLORS[(at < 0 ? variant - 1 : at + variant) % VARIANT_COLORS.length];
  if (next.toLowerCase() === orig) return null;
  const esc = orig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return svg.replace(new RegExp(esc, 'gi'), next);
}

/**
 * Shrink + shift the picture inside its 100x100 box, so the same drawing
 * reads as a different composition (smaller hero, off-centre). Pure SVG —
 * <g transform> survives sanitizeSvg and the save/load normalizer, and
 * the content stays inside the box (scale 0.72–0.86 + a small offset).
 */
function geometricVariant(svg: string, variant: number): string {
  const m = svg.match(/^(<svg[^>]*>)([\s\S]*?)(<\/svg>)\s*$/i);
  if (!m) return svg;
  const scales = [0.78, 0.86, 0.72];
  const offsets: Array<[number, number]> = [[-9, -7], [9, -6], [-7, 9]];
  const sc = scales[(variant - 1) % scales.length];
  const [dx, dy] = offsets[(variant - 1) % offsets.length];
  return `${m[1]}<g transform="translate(50 50) scale(${sc}) translate(-50 -50) translate(${dx} ${dy})">${m[2]}</g>${m[3]}`;
}

function firstWords(text: string, count: number, start = 0): string {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  return words.slice(start, start + count).join(' ');
}

/** A headline for this scene from its own sentence, different from every
 *  headline in `forbidden` (the previous scenes' titles/on-screen text).
 *  Tries the first 6 words, then later windows, then the last 6 words.
 *  Returns null only when no window differs (near-identical sentences —
 *  upstream dedupe drops exact duplicate scenes, so this is vanishingly
 *  rare). */
function distinctHook(narration: string, forbidden: string[]): string | null {
  const norm = (t: string) => (t || '').trim().replace(/\s+/g, ' ');
  const banned = new Set(forbidden.map(norm).filter(Boolean));
  const words = (narration || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  const candidates = [firstWords(narration, 6, 0), firstWords(narration, 6, 1), firstWords(narration, 6, 2)];
  if (words.length > 6) candidates.push(words.slice(-6).join(' '));
  for (const c of candidates) {
    if (c && !banned.has(norm(c))) return c;
  }
  return null;
}

/**
 * ROUND 3 — adjacent-scene diversity (live failure 2026-12-07, Foysal's
 * phone video): the ending was 2–3 scenes about tasbih/prayer, but every
 * one showed the SAME purple tasbih picture and the SAME model-written
 * title, so the cut between them was nearly invisible — only the subtitle
 * changed. assignSceneVisuals matched each scene INDEPENDENTLY, so a
 * repeated subject always gave the same picture, and nothing forced
 * distinct titles. This post-pass guarantees no picture or headline
 * repeats within any 3 consecutive scenes (a 2-scene window — the live
 * ending was tasbih, bed, tasbih, and the first and third frames matched):
 *   - picture: a repeated subject first tries a SECONDARY subject from the
 *     scene's own words (bed, book, …); the model's own picture is never
 *     replaced — it is varied in-SVG instead (recolour + shrink/shift).
 *     If no secondary subject exists, the template picture is varied the
 *     same way. The accent element is also forced different.
 *   - title/onScreenText: a repeated adjacent headline is rewritten from
 *     the scene's own sentence (first 6 words, then later windows).
 *   - background: forced different from the previous scene (the index
 *     rotation already does this; this is belt-and-braces).
 * Runs inside assignSceneVisuals, after the per-scene pass, so it is the
 * last word on pictures — nothing after it can re-homogenise the scenes.
 */
export function diversifyAdjacentScenes<S extends Record<string, any>>(scenes: S[]): S[] {
  if (scenes.length < 2) return scenes;
  const out = scenes.map((s) => ({ ...s }) as Record<string, any>);
  const norm = (t: unknown) => String(t || '').trim().replace(/\s+/g, ' ');
  const meta = out.map((s) => {
    const hay = [s.narration, s.visualConcept, s.onScreenText].filter(Boolean).join(' ');
    const subjects = matchAllSubjects(hay);
    const svg = typeof s.illustrationSvg === 'string' ? s.illustrationSvg : '';
    const hadModelSvg = svg !== '' && !(subjects[0] && svg === SUBJECT_SVG[subjects[0]]) && svg !== GENERIC_SVG;
    const base = hadModelSvg ? `model:${svgHash(svg)}` : subjects[0] ? `subject:${subjects[0]}` : 'generic';
    return { hay, subjects, svg, base, key: base, hadModelSvg };
  });
  const baseOf = (key: string) => key.replace(/:v\d+$/, '');
  for (let i = 1; i < out.length; i++) {
    const prev = out[i - 1];
    const prev2 = i >= 2 ? out[i - 2] : null;
    const cur = out[i];
    // --- (a) picture must differ from the previous TWO scenes ---
    // Window of 2 (not just the neighbour): a picture that returns after
    // one different scene still reads as a repeat — the live ending was
    // tasbih, bed, tasbih, and the first and third frames matched.
    // Compare BASE pictures, not diversified keys: if scene i-1 was
    // already varied to :v1, scene i keeping the plain template would
    // still alternate plain/v1/plain — so a repeated base is diversified
    // again, with a higher variant number (v2, v3, …).
    const prevBases = [baseOf(meta[i - 1].key), prev2 ? baseOf(meta[i - 2].key) : ''];
    const prevKeys = [meta[i - 1].key, prev2 ? meta[i - 2].key : ''];
    const prevSvgs = [
      typeof prev.illustrationSvg === 'string' ? prev.illustrationSvg : '',
      prev2 && typeof prev2.illustrationSvg === 'string' ? prev2.illustrationSvg : '',
    ];
    if (prevBases.includes(baseOf(meta[i].key))) {
      // Variant number: how many times this base picture has repeated in a row.
      let variant = 0;
      for (let j = i - 1; j >= 0 && baseOf(meta[j].key) === meta[i].base; j--) variant++;
      variant = Math.max(1, variant);
      let diversified = false;
      if (!meta[i].hadModelSvg) {
        const alt = meta[i].subjects.find(
          (k) => `subject:${k}` !== meta[i].base && !prevKeys.includes(`subject:${k}`) && !prevSvgs.includes(SUBJECT_SVG[k]),
        );
        if (alt) {
          cur.illustrationSvg = SUBJECT_SVG[alt];
          meta[i].key = `subject:${alt}`;
          meta[i].svg = cur.illustrationSvg;
          cur.elements = assignElements(cur.elements, alt, i);
          diversified = true;
        }
      }
      if (!diversified) {
        // No usable secondary subject (or the picture is the model's own):
        // vary the picture itself — recolour when it is single-colour,
        // always shrink + shift it inside its box.
        const svg = meta[i].svg || GENERIC_SVG;
        cur.illustrationSvg = geometricVariant(recolourVariant(svg, variant) || svg, variant);
        meta[i].key = `${meta[i].base}:v${variant}`;
        meta[i].svg = cur.illustrationSvg;
        cur.elements = assignElements(cur.elements, null, i + 1);
      }
      // The accent element must differ from the previous scene's too.
      const prevFirst = Array.isArray(prev.elements) && prev.elements[0] ? String(prev.elements[0].type) : '';
      const curFirst = Array.isArray(cur.elements) && cur.elements[0] ? String(cur.elements[0].type) : '';
      if (prevFirst && curFirst === prevFirst) {
        const other = NEUTRALS.find((n) => n !== prevFirst) || 'star';
        cur.elements = [{ ...(cur.elements[0] as any), type: other }, ...(cur.elements as any[]).slice(1)];
      }
    }
    // --- (b) headline must differ from the previous TWO scenes ---
    const prevTitles = [prev.title, prev.onScreenText, prev2?.title, prev2?.onScreenText].filter(Boolean) as string[];
    if (prevTitles.some((t) => (cur.title && norm(cur.title) === norm(t)) || (cur.onScreenText && norm(cur.onScreenText) === norm(t)))) {
      const hook = distinctHook(String(cur.narration || cur.subtitleText || ''), prevTitles);
      if (hook) {
        cur.title = hook;
        cur.onScreenText = hook;
      }
    }
    // --- (c) background must differ from the previous scene ---
    if (cur.backgroundStyle && prev.backgroundStyle && cur.backgroundStyle === prev.backgroundStyle) {
      const idx = BG_STYLES.indexOf(prev.backgroundStyle as any);
      cur.backgroundStyle = BG_STYLES[(idx + 1) % BG_STYLES.length];
    }
  }
  return out as S[];
}

/**
 * diversifyAdjacentScenes only looks back 2 scenes, so a title repeated
 * every 3rd scene (live observation: same title 8 times in a 22-scene
 * video) slips through. This pass catches a repeated title ANYWHERE
 * earlier in the video, not just the last two scenes, reusing the same
 * distinctHook() rewrite helper.
 */
export function enforceGlobalTitleUniqueness<S extends Record<string, any>>(scenes: S[]): S[] {
  const out = scenes.map((s) => ({ ...s }) as Record<string, any>);
  const normKey = (t: unknown) => String(t || '').trim().replace(/\s+/g, ' ').toLowerCase();
  const seenKeys = new Set<string>();
  const seenTitles: string[] = [];
  for (const s of out) {
    const key = normKey(s.title);
    if (key && seenKeys.has(key)) {
      const hook = distinctHook(String(s.narration || s.subtitleText || ''), seenTitles);
      if (hook) {
        const wasOnScreenSame = normKey(s.onScreenText) === key;
        s.title = hook;
        if (wasOnScreenSame) s.onScreenText = hook;
      }
    }
    seenKeys.add(normKey(s.title));
    seenTitles.push(String(s.title || ''));
  }
  return out as S[];
}

/**
 * Give every scene a real picture + a subject element + a rotating background.
 * Runs AFTER diversify/enforceRhythm/beatSync, so nothing overwrites it.
 * - illustrationSvg: the model's own valid SVG wins; otherwise the subject
 *   template (or a generic sparkle picture) — a scene is never picture-less.
 * - elements: subject-matched hero accent; a lone "?" is always replaced.
 * - backgroundStyle: rotates through the 8 styles so neighbours differ.
 * - then diversifyAdjacentScenes: neighbours never share the same picture
 *   or headline (round 3 — a repeated tasbih + repeated title made the
 *   ending look like one frozen frame on the phone).
 */
export function assignSceneVisuals<S extends Record<string, any>>(scenes: S[]): S[] {
  const assigned = scenes.map((scene, i) => {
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
      s.illustrationSvg = pickGenericSvg(i, hay);
    }
    s.backgroundStyle = BG_STYLES[i % BG_STYLES.length];
    // hasRealElements: a recipe scene keeps its real elements (counter/checklist/VS); a lone '?' placeholder is still replaced.
    const hasRealElements = !!(s as any).recipe && Array.isArray(s.elements) && s.elements.some((e: any) => e && typeof e.type === 'string' && !PLACEHOLDERS.has(e.type));
    if (!hasRealElements) s.elements = assignElements(s.elements, subject, i);
    return s as S;
  });
  return diversifyAdjacentScenes(assigned);
}
