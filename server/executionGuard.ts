// server/executionGuard.ts — stops the agent from "advising" instead of producing the video.

/** Put at the very TOP of the orchestrator systemInstruction (before the skill fence). */
export const EXECUTION_CONTRACT = `EXECUTION MODE — read first
You are not a chatbot and not a consultant. You are the production engine of a video app. The user's message is a COMMAND to make a finished video, not a question.
- Produce the finished storyboard JSON now. Every field is content for the video or the app, never a message to the user.
- NEVER address the user ("you/your/তুমি/আপনি/তোমার/আপনার"). NEVER ask questions. NEVER list what the user needs, requires or should prepare. NEVER explain how to make this kind of video. NEVER say "to make a funny video you need…".
- If the brief is short or vague, decide topic details, characters, jokes, facts and style yourself and create the video. Record your assumptions in "autoDecisions" only.
- "narration", "onScreenText", "subtitleText" are the words the AUDIENCE hears/reads. They must be finished script lines, not instructions, tips or analysis.
- "summary" = 1–2 sentences describing THIS video (what happens in it). "skillReason" = a short internal reason, not advice.
- The skill rules below are INTERNAL production rules. Apply them silently. Do not quote, list or teach them in any field.`;

export const RETRY_NOTE = `YOUR PREVIOUS OUTPUT WAS ADVICE/EXPLANATION INSTEAD OF A VIDEO. Regenerate. Write the actual finished video: real narration lines, real on-screen text, a summary of THIS video. Do not address the user, do not list requirements, do not explain how to make videos. One scene per sentence: if the story has N sentences, return N scenes — one sentence per scene, never two sentences in one scene. The story is TOO SHORT: expand a vague topic into a full multi-sentence story — at least 5 sentences (at least 5 scenes) with a beginning, middle and end. Never return a 1–2 sentence story; a 1-sentence video is one static frame and counts as a failure.`;

const PATTERNS: Array<[string, RegExp]> = [
  ['addresses_user', /(তুমি|আপনি|তোমার|আপনার)[^।\n]{0,60}(চাইলে|চান\b|চাও\b|বানাতে|তৈরি করতে|করতে চা)/],
  ['needs_list', /(তোমার|আপনার|তোমাকে|আপনাকে)[^।\n]{0,40}(লাগবে|প্রয়োজন|দরকার)/],
  ['numbered_requirements', /([৩৪৫3-5]\s*(টি)?|তিন|চার|পাঁচ)\s*(টি)?\s*(বিষয়|জিনিস|উপাদান|ধাপ|শর্ত)[^।\n]{0,30}(লাগবে|প্রয়োজন|দরকার|থাকতে হবে)/],
  ['ordinal_lecture', /প্রথমত[\s\S]{0,300}দ্বিতীয়ত/],
  ['asks_question_to_user', /(অনুগ্রহ করে|দয়া করে)[^।\n]{0,40}(জানান|দিন|বলুন|পাঠান)|(আপনি|তুমি)[^।\n]{0,30}কি\s*(চান|চাও)\s*[?？]/],
  ['en_advice', /\b(to make (a|an) [\w\s-]{0,30}video,? you (need|should|must)|you(?:'ll| will)? need (to|these|the following)|if you want to (make|create))/i],
  ['en_ask', /\b(please (provide|tell|share|specify)|could you (please )?(provide|tell|share))\b/i],
];

export interface GuardInput { summary?: string; skillReason?: string; scenes: Array<{ narration?: string; onScreenText?: string; subtitleText?: string; title?: string }>; stepDescriptions?: string[]; generatedMode?: boolean; }

export function findAdviceMode(inp: GuardInput): string[] {
  const hits = new Set<string>();
  const check = (where: string, text?: string) => {
    if (!text) return;
    for (const [code, re] of PATTERNS) if (re.test(text)) hits.add(`${code}@${where}`);
  };
  check('summary', inp.summary); check('skillReason', inp.skillReason);
  (inp.stepDescriptions || []).forEach((d, i) => check(`step${i + 1}`, d));
  inp.scenes.forEach((s, i) => { check(`scene${i + 1}.narration`, s.narration); check(`scene${i + 1}.text`, s.onScreenText); check(`scene${i + 1}.subtitle`, s.subtitleText); });
  const narrations = inp.scenes.map((s) => s.narration || '').join(' ');
  // scenes that are meta-description rather than content
  if (inp.scenes.length > 0 && inp.scenes.length <= 2 && narrations.length > 0 && /(ভিডিও|video)[^।.]{0,30}(বানাতে|make|create)/i.test(narrations)) hits.add('too_few_scenes_meta');
  // ONE scene carrying a whole multi-sentence story: the phone shows one
  // static frame for the full video. One scene per sentence is mandatory.
  const sentenceCount = narrations
    .split(/[।.!?…]+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 3).length;
  if (inp.scenes.length === 1 && sentenceCount >= 3) hits.add('single_scene_multi_sentence');
  if (inp.scenes.length === 2 && sentenceCount >= 6) hits.add('single_scene_multi_sentence');
  // TOO SHORT A STORY (generated mode only — a user-supplied script/SRT is
  // never expanded): the model may write a 1-sentence story, and one scene
  // per sentence then correctly yields 1 scene — one static frame for the
  // whole video. Generated videos need at least 5 sentences / 5 scenes.
  if (inp.generatedMode === true && (inp.scenes.length < 3 || sentenceCount < 3)) {
    hits.add('too_short_story');
  }
  return [...hits];
}

/** Run once; if the result is advice, retry once with RETRY_NOTE. `run(extra)` returns the parsed plan JSON. */
export async function guardAdvice<T>(
  run: (extraSystem: string) => Promise<T>,
  view: (t: T) => GuardInput,
  log: (msg: string) => void = () => {},
): Promise<{ result: T; retried: boolean; hits: string[] }> {
  const first = await run('');
  const h1 = findAdviceMode(view(first));
  if (h1.length === 0) return { result: first, retried: false, hits: [] };
  log(`[executionGuard] advice-mode detected: ${h1.join(', ')} — retrying once`);
  const second = await run(RETRY_NOTE);
  const h2 = findAdviceMode(view(second));
  return { result: h2.length <= h1.length ? second : first, retried: true, hits: h2 };
}
