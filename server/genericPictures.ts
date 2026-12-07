// server/genericPictures.ts — 8 different neutral pictures for lines no subject template matches (replaces the single 3-star picture).
const wrap = (inner: string) => `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
export const GENERIC_PICTURES: string[] = [
  wrap('<circle cx="50" cy="50" r="34" fill="none" stroke="#38BDF8" stroke-width="5"/><circle cx="50" cy="50" r="22" fill="none" stroke="#34D399" stroke-width="5"/><circle cx="50" cy="50" r="10" fill="#F7C948"/><circle cx="84" cy="50" r="6" fill="#F472B6"/>'),
  wrap('<rect x="16" y="58" width="14" height="26" rx="3" fill="#38BDF8"/><rect x="36" y="44" width="14" height="40" rx="3" fill="#34D399"/><rect x="56" y="30" width="14" height="54" rx="3" fill="#F7C948"/><rect x="76" y="16" width="14" height="68" rx="3" fill="#F472B6"/>'),
  wrap('<circle cx="50" cy="50" r="9" fill="#F7C948"/><ellipse cx="50" cy="50" rx="38" ry="16" fill="none" stroke="#38BDF8" stroke-width="4"/><ellipse cx="50" cy="50" rx="38" ry="16" fill="none" stroke="#34D399" stroke-width="4" transform="rotate(60 50 50)"/><circle cx="86" cy="50" r="5" fill="#F472B6"/>'),
  wrap('<circle cx="68" cy="30" r="12" fill="#F7C948"/><polygon points="8,86 36,38 56,70 70,50 94,86" fill="#34D399"/><polygon points="36,38 30,48 36,46 42,50" fill="#ffffff"/><polygon points="8,86 94,86 94,92 8,92" fill="#38BDF8"/>'),
  wrap('<path d="M6 60 Q 28 36 50 60 T 94 60 L94 88 L6 88 Z" fill="#38BDF8"/><path d="M6 72 Q 28 52 50 72 T 94 72 L94 88 L6 88 Z" fill="#34D399"/><circle cx="74" cy="28" r="10" fill="#F7C948"/>'),
  wrap('<line x1="20" y1="70" x2="42" y2="38" stroke="#94A3B8" stroke-width="2"/><line x1="42" y1="38" x2="70" y2="52" stroke="#94A3B8" stroke-width="2"/><line x1="70" y1="52" x2="84" y2="22" stroke="#94A3B8" stroke-width="2"/><circle cx="20" cy="70" r="7" fill="#F7C948"/><circle cx="42" cy="38" r="9" fill="#38BDF8"/><circle cx="70" cy="52" r="8" fill="#34D399"/><circle cx="84" cy="22" r="6" fill="#F472B6"/>'),
  wrap('<polygon points="50,12 80,30 80,64 50,82 20,64 20,30" fill="#34D399"/><polygon points="50,28 66,38 66,56 50,66 34,56 34,38" fill="#F7C948"/><polygon points="50,40 58,45 58,52 50,57 42,52 42,45" fill="#38BDF8"/>'),
  wrap('<path d="M50 88 C 50 60 30 52 16 30 C 40 30 56 42 50 66 C 50 40 66 24 86 18 C 84 44 66 58 50 88 Z" fill="#34D399"/><path d="M50 88 L50 52" stroke="#F7C948" stroke-width="3"/><circle cx="84" cy="80" r="6" fill="#F472B6"/>'),
];
const h = (s: string) => { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) | 0; return Math.abs(x); };
/** Neighbouring indices always differ (step 3 is coprime with 8). */
export const pickGenericSvg = (index: number, text = ''): string => GENERIC_PICTURES[(index * 3 + h(text)) % GENERIC_PICTURES.length];
