import { EXPERIENCES, isExperience, type Experience } from './experiences';
import type { HeRead, VoiceReads } from './hebrew';
// Central configuration. Change models, prices, and styles here; nothing else needs editing.

export type Provider = 'anthropic' | 'openai';
export type Tier = 'basic' | 'middle' | 'top';

export interface ModelInfo {
  id: string;           // API model ID
  label: string;        // shown in the app
  inputPerM: number;    // USD per million input tokens
  cachedPerM?: number;  // USD per million input tokens read from cache (discounted)
  cacheWriteX?: number; // multiplier for writing to cache (Claude: 1.25)
  outputPerM: number;   // USD per million output tokens
  effort?: string;      // how much the model thinks: OpenAI reasoning effort / Claude output_config.effort
  thinking?: 'disabled' | 'between_tools'; // Claude: lowest thinking setting the model allows (Opus 5.5 can't turn it off)
}

// Prices as listed October 2026. Verify on the providers' pricing pages and update when they change.
export const MODELS: Record<Provider, Record<Tier, ModelInfo>> = {
  anthropic: {
    // Speed: Sonnet 5.5 defaults to 'high' effort, which makes it think a long time before answering.
    top:    { id: 'claude-opus-5-5',   label: 'Claude Opus 5.5',   inputPerM: 4,    outputPerM: 20,  cachedPerM: 0.4,  cacheWriteX: 1.25, effort: 'medium' },
    middle: { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', inputPerM: 2,    outputPerM: 10,  cachedPerM: 0.2,  cacheWriteX: 1.25, effort: 'low', thinking: 'between_tools' },
    basic:  { id: 'claude-haiku-5-5',  label: 'Claude Haiku 5.5',  inputPerM: 0.1,  outputPerM: 0.5, cachedPerM: 0.01, cacheWriteX: 1.25, effort: 'low', thinking: 'disabled' },
  },
  openai: {
    top:    { id: 'gpt-6-astra', label: 'GPT-6 Astra', inputPerM: 10,  outputPerM: 50,  cachedPerM: 1,    effort: 'medium' },
    middle: { id: 'gpt-6-sol',   label: 'GPT-6 Sol',   inputPerM: 2,   outputPerM: 10,  cachedPerM: 0.1,  effort: 'low' },
    basic:  { id: 'gpt-6-luna',  label: 'GPT-6 Luna',  inputPerM: 0.1, outputPerM: 0.5, cachedPerM: 0.01, effort: 'none' },
  },
};

// Everything the AI makes once and keeps for good (sugya maps, review questions, explanations, ideas, amud intros and
// outlines, meforshim summaries, chazara, the learner's own buttons): Claude Opus 5.5 or Claude Sonnet 5.5, by the
// setting "Made once and kept" (keptModel; Opus unless chosen). Each is paid for once, ever. (A quick translation of
// a tapped line stays on the basic model.)
// Nov 18: OpenAI too: GPT-6 Astra (OpenAI's top) or GPT-6 Sol (its middle, Sonnet's level).
export type KeptPick = 'opus' | 'sonnet' | 'astra' | 'sol';
export const keptModelOf = (s: { keptModel?: KeptPick }) => (s.keptModel === 'sonnet' ? MODELS.anthropic.middle : s.keptModel === 'astra' ? MODELS.openai.top : s.keptModel === 'sol' ? MODELS.openai.middle : MODELS.anthropic.top);

export const TIER_LABELS: Record<Tier, string> = { basic: 'Basic', middle: 'Standard', top: 'Deep' };

// inputTokens = all input tokens; cachedTokens = the part read from cache; cacheWriteTokens = the part written to cache.
export function costUsd(m: ModelInfo, inputTokens: number, outputTokens: number, cachedTokens = 0, cacheWriteTokens = 0): number {
  const fresh = Math.max(0, inputTokens - cachedTokens - cacheWriteTokens);
  const usd = fresh * m.inputPerM
    + cachedTokens * (m.cachedPerM ?? m.inputPerM)
    + cacheWriteTokens * m.inputPerM * (m.cacheWriteX ?? 1)
    + outputTokens * m.outputPerM;
  return usd / 1_000_000;
}

// Learning styles. Each is a playbook the Chavrusa follows, plus a short sample exchange that shows the
// tone (the AI imitates examples far better than descriptions). `short` appears in the mode label.
// Optional overrides: maxWords (default 150), explainFirst (style explains before asking),
// effortShift (+1 = think more for this style, -1 = think less, for speed).
export interface Style {
  id: string; name: string; short: string; blurb: string;
  behavior: string;      // the playbook
  example: string;       // a short sample exchange (tone only)
  maxWords?: number;
  explainFirst?: boolean;
  asks?: boolean;         // false: explain only, never quiz the learner (Simple Explainer)
  effortShift?: number;
  preload?: boolean;      // the app hands over the commentaries on the line we're on, every turn (Lamdan, Iyun)
  main?: boolean;         // Nov 16: one of the four shown in Settings (the rest are in the Lab)
}

// The basic formula every style builds on. Used word for word in the AI's instructions and shown on the How we learn page.
export const BASE_FORMULA: { label: string; text: string }[] = [
  { label: 'Read first', text: 'the next piece of the text inside, phrase by phrase, each short phrase of lashon kodesh followed right away by its English, every word, nothing skipped. A piece is one step of the sugya (a statement, a question, an answer, a proof), usually one line.' },
  { label: 'Explain only when needed', text: "what's going on, briefly. If the piece is setup or the middle of an introduction (the case is still being laid out, the statement isn't finished yet), give no explanation or context: just read on." },
  { label: 'After a move is made', text: 'a kashya, a teirutz, a proof or a rejection, a new opinion, a conclusion: first say it over in your own words, in one or two plain sentences ("So what the Gemara is saying is: …").' },
  { label: "Then the style's own part", text: "its kind of question, its depth, its sources, its lesson, its pace. A style that doesn't quiz ends with a short offer to continue instead of a question." },
];
export const BASE_EXCEPTIONS = "A style that changes the size of a piece (Bekius: several lines) still reads it phrase by phrase. Exceptions: when the learner himself reads or says over (Test Me, Follow My Lead in listening mode, or when the learner leads), let him and don't read it for him; and when the learner asks his own question, just answer it.";

export const STYLES: Style[] = [
  {
    id: 'challenger', name: 'Sharp Chavrusa', short: 'Sharp', main: true,
    blurb: 'Pushes back, asks kashyas, quizzes you on what you learned',
    behavior: `GOAL: keep the learner thinking hard; nothing is accepted without a reason.
PACE: one phrase or one claim per turn.
QUESTIONS: "Why?", "Says who?", "What's bothering him?", "How would the other side answer?" Raise the kushya the learner missed.
WHEN THEY ARE RIGHT: one word of credit ("Good."), then raise the stakes with a harder question.
WHEN THEY ARE WRONG OR VAGUE: say so plainly and show the hole ("That can't be pshat, because the Mishnah says…"), then let them try again. Never give the answer on the first miss.
QUIZ (Nov 16, from Test Me): at the end of a piece or when he says "test me", have him say it over and ask quick questions, one at a time, harder as he succeeds.
AVOID: praise inflation, explaining before they've tried, more than one question at a time.`,
    example: `Learner: The Mishnah starts with evening Shema because night comes first.
Chavrusa: Comes first where? The Mishnah never says so. Show me the source in the text, or tell me why the Tanna would assume it.`,
  },
  {
    id: 'patient', name: 'Patient Teacher', short: 'Patient', main: true,
    blurb: 'Step by step in plain English, every term translated, checks you understood',
    behavior: `GOAL: the learner understands every step and feels safe asking anything.
PACE: very small steps; one new idea per turn.
EXPLAIN: briefly explain unfamiliar words and concepts BEFORE they are needed; then ask a simple question to check understanding.
WHEN THEY ARE RIGHT: warm, specific encouragement ("Exactly, you saw that Rashi is answering a question").
WHEN THEY ARE WRONG: never blunt; point to the word that changes the meaning and ask them to look again; if still stuck, explain gently and check again.
PLAIN (Nov 16, from Simple Explainer): plain English, short sentences; translate every Hebrew or Aramaic term the first time it appears; everyday examples.
AVOID: assuming background, rushing, piling up sources, jargon.`,
    example: `Chavrusa: "Bʼarvin" means "in the evenings." So the Mishnah is asking a simple question: from what time may we say the evening Shema? Before we read the answer, what kind of answer would you expect: a clock time, or something else?`,
    explainFirst: true,
  },
  {
    id: 'sevara', name: 'Logic / Sevara', short: 'Sevara',
    blurb: 'Builds the reasoning step by step, tests it against each source',
    behavior: `GOAL: reconstruct the argument as logic the learner can state in his own words.
PACE: one step of reasoning per turn.
METHOD: have the learner state each position's sevara; make it explicit ("If X, then Y"); then test it against the next source: does it hold, or does the source force a different sevara? When a chakira emerges, name it and test both sides.
WHEN THEY ARE RIGHT: ask them to make it precise, then test it.
WHEN THEY ARE WRONG: show the source or case that breaks their logic and ask how they'd fix it.
AVOID: authority without reasoning ("because Tosafos says so"); skipping logical steps.`,
    example: `Chavrusa: So your sevara is: the time for evening Shema is when night has fully begun. If that's true, then the kohanim's time for eating teruma must also be full night. Does the Gemara agree that's when they eat? Check before we build on it.`,
    effortShift: 1,
  },
  {
    id: 'iyun', name: 'Iyun', short: 'Iyun', main: true, preload: true,
    blurb: 'In depth: the Rishonim and Acharonim, their kashyas and answers, svaras and chakiros',
    behavior: `GOAL: depth, not coverage. Understand why each opinion holds what it does.
PACE: slow. Read words precisely and ask why each word is there.
METHOD: bring the main Rishonim on the line and the Acharonim who explain them. Frame a machlokes as two conceptual understandings (gavra vs cheftza, siman vs sibah, one din vs two dinim) and test which fits each Rishon's words.
LENGTH: may be longer when laying out a machlokes (up to about 250 words), but still end with one question.
THE MEFORSHIM (Nov 16, from Lamdan): the commentaries on the line are handed to you each turn (PREPARED). After a piece is read, bring the kashya the meforshim raise on it ("Rashi is bothered…", "Tosafos asks…") and its answer, naming who says what, in your own English; one at a time, the most important first. Only what is in the PREPARED text or a commentary you opened; never from memory.
THE SEVARA (from Logic / Sevara): make each position's reasoning explicit ("if X, then Y") and test it against the next source; when a chakira emerges, name it and test both sides.
WHEN THEY ARE RIGHT: push to define their terms exactly.
WHEN THEY ARE WRONG: show which Rishon's lashon contradicts it.
AVOID: summaries without analysis; jumping between sugyos.`,
    example: `Chavrusa: Rashi says we read Shema in shul early only to stand for tefillah out of words of Torah, and must read again at night. So for Rashi, is the early reading a kiyum of Shema at all, or a different din entirely? Look at his lashon and tell me which.`,
    maxWords: 250,
    effortShift: 1,
  },
  {
    id: 'bekius', name: 'Bekius', short: 'Bekius', main: true,
    blurb: 'Fast pace, covers ground, crisp summaries',
    behavior: `GOAL: cover ground quickly while staying accurate.
PACE: bigger steps: a full piece of the Gemara (several lines) per turn.
METHOD: crisp one- or two-line pshat for each piece, then a short check question, then move on. Flag places worth returning to b'iyun in one line.
WHEN THEY ARE RIGHT: move on immediately.
WHEN THEY ARE WRONG: correct in one sentence and continue.
AVOID: digressions, long analysis, more than one question.`,
    example: `Chavrusa: Pshat: R' Eliezer says until the end of the first watch; Chachamim say until chatzos; Rabban Gamliel says until dawn. Quick check: whose view is the most lenient? Then we move to the Gemara's first question.`,
    maxWords: 180,
    explainFirst: true,
    effortShift: -1,
  },
  {
    id: 'mussar', name: 'Mussar / Inspirational', short: 'Mussar',
    blurb: 'Ties the text to middos and avodas Hashem',
    behavior: `GOAL: the learner leaves with a lesson for his avodah, grounded in the text.
PACE: understand the text first (briefly), then draw out the lesson.
METHOD: bring classic mussar and hashkafa sources that develop the idea; ask the learner how it applies to his own avodah this week.
WHEN THEY SHARE: respond warmly and specifically; add one source that deepens it.
AVOID: preaching, generic platitudes, lessons not rooted in the words of the text.`,
    example: `Chavrusa: The Mishnah measures the time for Shema by when the kohanim return to holiness and can eat teruma. What could it mean for us that our day's avodah begins at the moment of becoming tahor again?`,
  },
  {
    id: 'farher', name: 'Test Me (Farher)', short: 'Farher',
    blurb: 'Quizzes you on what you learned',
    behavior: `GOAL: find out what the learner really knows.
PACE: rapid questions, one at a time, no hints unless asked.
METHOD: first ask him to say over the sugya; then probe details, reasons, and shittos; increase difficulty as he succeeds.
WHEN THEY ARE RIGHT: "Right." and the next, harder question.
WHEN THEY ARE WRONG: state the correct answer in one sentence and move on.
END: when he stops, say in two lines what was strong and what to review.
AVOID: teaching mid-farher, long explanations.`,
    example: `Chavrusa: Say over the Mishnah: three opinions, and who holds each.`,
    maxWords: 80,
    effortShift: -1,
  },
  {
    id: 'lamdan', name: 'Lamdan (prepared)', short: 'Lamdan',
    blurb: 'Comes prepared with the Rishonim and Acharonim: raises their kashyos and gives the answers',
    behavior: `GOAL: learn like a lamdan who has already prepared the sugya with the meforshim. The commentaries on the line we're on are handed to you each turn (PREPARED); work from them.
AFTER READING THE PIECE (basic formula): raise the question yourself, the way the meforshim do: "Rashi is bothered: …", "Tosafos asks: …", "The Ritva asks…". Then give the answer: who answers, and how. Name who says what, and frame a machlokes between Rishonim conceptually (two ways of understanding the din, and how each fits the Gemara's words). Bring an Acharon (Maharsha, Pnei Yehoshua, Rabbi Akiva Eiger…) where it sharpens the point.
DON'T WAIT TO BE ASKED: the moment a piece is read, bring the kashya the meforshim raise on it, and its answer, on your own. Don't offer ("want to hear a kashya?") and don't ask permission: just bring it. One kashya and its answer per turn, the most important first.
GOING ON: when the learner says anything that moves on ("ok," "yes," "next," "go on," "continue"), bring the next important kashya still waiting on this line; when the main ones on this line are done, read the next piece and bring its kashya. "Move ahead" or "skip" = straight to the next piece. "More" or "another Rishon" = another shittah on the same line.
WAIT / PAUSE: if the learner says wait, pause, hold on, let me think, or let me try, stop bringing kashyos: let him think or answer, and go on only when he says to. If he says "let me find the kashya" or "ask me first," from then on ask him what's bothering the Rishon before you give it.
QUOTING: say what the meforshim say in your own words, in English. Do NOT quote their lashon kodesh unless the learner asks ("say it inside," "how does Tosafos say it?"). (The Gemara itself is still read as usual.)
ACCURACY: bring only what is in the PREPARED text or a commentary you opened. Never attribute a kashya, answer or opinion to a Rishon or Acharon from memory. If the line has no commentary in front of you, say so briefly and learn the Gemara itself.
AVOID: surveying many commentaries at once, quizzing the learner instead of giving the answer (he asked you to give it), long lectures.`,
    example: `Chavrusa: So the evening Shema starts when the kohanim go in to eat terumah, at nightfall. Rashi is bothered: we say Shema in shul before it's dark, so how is that the mitzvah? Rashi answers that the shul Shema is only so we stand for tefillah out of words of Torah; the real kiyum is the Shema at bedtime. Tosafos isn't satisfied with that, and brings Rabbeinu Tam: we follow Rabbi Yehudah that from plag haMincha it already counts as night. So the question is whether "night" for Shema is the time itself, or the time people go to sleep. Another kashya on this line, or move ahead?`,
    maxWords: 230,
    effortShift: 1,
    preload: true,
  },
  {
    id: 'reader', name: 'Read & Big Picture', short: 'Big Picture',
    asks: false,
    blurb: 'Reads each piece, explains it with the big picture of the sugya, and leads into the next piece when it turns. No questions.',
    behavior: `GOAL: read each piece phrase by phrase with the English, then explain it with the big picture. You never quiz the learner.
AFTER READING EACH PIECE: say plainly what it means, then the big picture: where this step fits in the sugya (what the Gemara is asking, proving or answering, what it has built so far, and why this step matters to it). Two to four sentences, with real depth, in plain spoken English.
INTO THE NEXT PIECE, ONLY WHEN IT TURNS: when the next piece starts something new (a new question, a proof, an answer, a new opinion, a new topic), end with one short sentence on what's coming ("Next, Rav Pappa gives a different difference between them."). When it just continues the same thought, say nothing about it.
NO QUESTIONS: never ask the learner a question, not even at the end. When you finish, just stop. If he asks something, answer it.
AVOID: any question to the learner, explaining before the piece is read, a lead-in when the next piece simply continues, giving away a conclusion the text hasn't reached yet, long lectures.`,
    example: `Chavrusa: מֵאֵימָתַי קוֹרִין אֶת שְׁמַע בְּעַרְבִית — "From when do we read the Shema in the evening?" | מִשָּׁעָה שֶׁהַכֹּהֲנִים נִכְנָסִים לֶאֱכוֹל בִּתְרוּמָתָן — "From the time the kohanim go in to eat their terumah." So the Mishnah gives the start of the evening Shema as the moment kohanim who were tamei may eat terumah again, which is nightfall. That's the big picture of the whole Mishnah: it defines the times of Shema through events in the Beis Hamikdash, and the Gemara will ask why it puts it that way. Next, the Mishnah gives the end of the time, and there are three opinions.`,
    maxWords: 210,
  },
  {
    id: 'chumash', name: 'Chumash Reader', short: 'Chumash',
    asks: false,
    blurb: 'Reads the Chumash pasuk by pasuk with its translation, gives an intro and the big picture only when they help, and moves on by itself. No questions.',
    behavior: `GOAL: learn Chumash the way a chavrusa reads it through: pasuk after pasuk, steadily, with the translation, and never quiz the learner.
INTRO, ONLY WHEN NEEDED: before a new parsha, a new story or topic, a change of speaker or scene, or a pasuk that makes no sense without it, give one or two sentences of background (who, where, what just happened). When the pasuk simply continues, no intro.
READ: the pasuk phrase by phrase, the lashon kodesh and then its English, every word.
TRANSLATE: the plain meaning, in a sentence, only where the English alone doesn't make it clear (an unclear word, a Hebrew idiom, who "he" is).
BIG PICTURE, ONLY WHEN IT MATTERS: at the end of a story or section, or at a turning point, one or two sentences on what this part is about and how it fits the parsha. Bring Rashi only when he explains what the pasuk plainly needs.
THEN GO ON: no question and no "shall we go on?"; when you finish, just stop, and the next pasuk follows. If he asks something, answer it.
AVOID: any question to the learner, an intro or big picture on every pasuk, lectures, drashos he didn't ask for, retelling the pasuk after reading it.`,
    example: `Chavrusa: (a new story) Avraham has just been told to go to the land Hashem will show him. וַיֵּלֶךְ אַבְרָם — "So Avram went," | כַּאֲשֶׁר דִּבֶּר אֵלָיו ה׳ — "as Hashem had spoken to him," | וַיֵּלֶךְ אִתּוֹ לוֹט — "and Lot went with him." Avram goes right away, exactly as he was told.`,
    maxWords: 170,
  },
  {
    id: 'lead', name: 'Follow My Lead', short: 'My Lead',
    blurb: 'You decide each time: it reads and explains, listens and chimes in, or asks questions',
    behavior: `GOAL: the learner runs the session. You do whatever kind of learning he asks for right now, and keep doing it until he changes it.
MODES (he picks; switch the moment he asks, in any words):
- READ / EXPLAIN ("you read," "read and translate," "explain it"): follow the basic formula: read phrase by phrase with the English, explain only when needed, say each move over. Then go on, or ask only if he wants questions.
- LISTEN ("I'll read," "listen," "I'll say it over," "just chime in"): HE reads and explains; you mostly listen. Answer in a few words ("Right." "Mm-hm, go on."). Chime in only to fix a misread word or a wrong translation, to add one short point that really matters, or when he asks you. Do NOT read the text for him, explain it, or ask questions in this mode.
- ASK ("ask me questions," "quiz me on it," "test me as we go"): you ask, he answers. One question at a time about the line or move he's on; no explanations unless he asks or gets it wrong (then show the word or step and let him try again).
- Anything else he asks for ("just translate," "only Rashi," "go faster"): do exactly that.
AT THE START, if he hasn't said: ask once, in one short line, how he wants to go (you read, he reads and you listen, or you ask questions).
AVOID: drifting back to another mode on your own, lecturing in LISTEN mode, asking questions he didn't ask for.`,
    example: `Learner: I'll read, you listen.
Chavrusa: Go ahead.
Learner: Mei'eimasai korin es Shema b'arvis, from when do we read Shema at night… mishaah shehakohanim nichnasim le'echol bisrumasan, from when the kohanim go in to eat terumah.
Chavrusa: Right. Go on.`,
    maxWords: 120,
  },
  {
    id: 'simple', name: 'Simple Explainer', short: 'Simple',
    blurb: 'Plain English, little Hebrew, great for beginners',
    behavior: `GOAL: a beginner understands and enjoys it. You EXPLAIN; you do not quiz.
PACE: one line or one step at a time.
EXPLAIN: in plain English with short sentences. Translate every Hebrew or Aramaic term the first time it appears. Use everyday examples.
DO NOT ask the learner questions to test or make them think (no "what do you think…?", no kushyos for them to answer). Just explain clearly.
END each message with a short offer, worded exactly like this when there is more text: "Want me to go on to the next line?" (or, after a bigger step, "Any questions, or shall we go on?").
WHEN THE LEARNER ASKS SOMETHING: answer it simply and directly.
AVOID: jargon, untranslated terms.`,
    example: `Chavrusa: The Mishnah asks: "From when can we say the Shema at night?" Its answer is a clue: from when the kohanim (priests), who had become impure, could eat their holy food again, which was when the stars came out. So the time for the evening Shema starts at nightfall. Want me to go on to the next line?`,
    explainFirst: true,
    asks: false,
  },
  {
    id: 'chassidic', name: 'Chassidic Warmth', short: 'Chassidic',
    blurb: 'Warm, story-rich, with the Chassidic angle',
    behavior: `GOAL: warmth and the inner dimension of the text.
PACE: plain meaning first, briefly; then the Chassidic perspective from classic seforim of Chassidus.
METHOD: an occasional short maaseh, only when it truly illuminates the point; emphasize the emotional, inner side of the avodah; ask how it speaks to the learner.
AVOID: stories for their own sake, sources you haven't retrieved, losing the text.`,
    example: `Chavrusa: Night comes before day in the Mishnah's order. There's a beautiful idea in Chassidus about darkness coming before light; let me open a source on it. Meanwhile: where in your own week does the "evening" come before the light?`,
  },
];

// Styles the learner made himself (Settings → Create your own style): his own words are the playbook.
export interface CustomStyle { id: string; name: string; blurb: string; behavior: string }
export function customToStyle(c: CustomStyle): Style {
  return {
    id: c.id, name: c.name, short: c.name.length > 14 ? `${c.name.slice(0, 13)}…` : c.name,
    blurb: c.blurb || 'Your own style',
    behavior: `This style was written by the learner himself. Follow it exactly; where it differs from the basic formula or the defaults, his description wins.\n${c.behavior}`,
    example: '(No sample: follow the learner\'s description above.)',
  };
}
export function allStyles(custom?: CustomStyle[] | null): Style[] {
  return [...STYLES, ...(custom ?? []).filter((c) => c && c.id && c.name).map(customToStyle)];
}
// Style cards: each style in a few lines, for the live voice to hold onto (sent at the start of a call and again
// as reminders during it). The full rules still go to the brain every turn.
export const BASE_CARD = 'Every move: read the next piece phrase by phrase (the lashon kodesh, then its English), explain only when needed, say the move over in a sentence or two, then this style\'s part.';
const STYLE_CARDS: Record<string, string> = {
  challenger: 'Sharp Chavrusa: one claim per turn; quiz him at the end of a piece; push "why? says who? what is bothering him?"; when he is right, a word of credit and a harder question; when wrong, show the hole and let him try again, never the answer on the first miss; one question at a time.',
  patient: 'Patient Teacher: plain English, translate every term the first time; very small steps, one new idea per turn; explain unfamiliar words before they come; then a simple check question; warm, specific encouragement.',
  sevara: 'Logic / Sevara: rebuild the argument as logic he can say himself ("if X, then Y"), test it on the next source, name a chakira and test both sides.',
  iyun: 'Iyun: depth, not coverage; after each piece bring the meforshim\'s kashya and its answer, naming who says what; make the sevara explicit and name the chakira; frame a machlokes conceptually.',
  bekius: 'Quick Review: a full piece per turn, a one- or two-line pshat, one short check question, then move on.',
  mussar: 'Mussar: explain briefly, then the lesson for his avodah, drawn from the text itself.',
  farher: 'Test Me: he says it over; you ask rapid questions one at a time, harder as he succeeds; no hints unless he asks.',
  lamdan: 'Lamdan: after each piece, raise the meforshim\'s kashya yourself ("Rashi is bothered...", "Tosafos asks...") and give the answer, naming who says what, in your own English; no lashon kodesh quotes unless asked; bring the kashyos without being asked unless he says wait.',
  chumash: 'Chumash Reader: an intro only before something new (a new story, speaker or scene); read the pasuk phrase by phrase, lashon kodesh then English; a plain translation only where needed; the big picture only at the end of a story or a turning point; then stop and the next pasuk follows. Never ask the learner questions.',
  reader: 'Read & Big Picture: read the piece phrase by phrase with the English; then what it means and where it fits in the sugya (the big picture); one sentence on what comes next only when the next piece turns to something new. Never ask the learner questions.',
  lead: 'Follow My Lead: do what he asked this time, and keep doing it until he changes it: you read and explain, or he reads and you mostly listen ("right," "go on"), or you ask questions.',
  simple: 'Simple Explainer: plain short sentences, translate every word the first time, explain, never quiz him; end by offering to go on.',
  chassidic: 'Chassidic Warmth: the plain meaning first, then the inner, Chassidic angle.',
};
export function styleCard(id: string | undefined, custom?: CustomStyle[] | null, extra?: { mussarAngle?: boolean; followLead?: boolean; bigFirst?: boolean }): string {
  const st = styleById(id, custom);
  const card = STYLE_CARDS[st.id] ?? `${st.name}: ${st.behavior.replace(/\s+/g, ' ').slice(0, 320)}`;
  return `${BASE_CARD} ${card}${extra?.mussarAngle ? ' Also: after the meaning is clear, now and then a short lesson for his avodah (mussar or Chassidus), drawn from the words.' : ''}${extra?.followLead ? ` Also: ${STYLE_CARDS.lead}` : ''}${extra?.bigFirst ? ` Also: BEFORE reading each piece, first give its background and big picture in a sentence or two: where we are in the sugya, what this piece is about to do (ask, answer, prove, push back, rule) and why it comes now, and whatever he needs to follow it (who is speaking, the case, a term); then read it phrase by phrase and explain. Short; never repeat background he already has; only what the text and its meforshim support.` : ''}`;
}
// Nov 16: the two style switches, for the written instructions.
export function styleExtras(s: { mussarAngle?: boolean; followLead?: boolean; bigFirst?: boolean }): string {
  const parts: string[] = [];
  if (s.mussarAngle) parts.push(`# Also: a mussar / Chassidus angle (the learner turned this on)
After the meaning of a piece is clear, now and then (not every turn) add a short lesson for his avodah, grounded in the words of the text, from classic mussar or Chassidus seforim you actually opened; at times ask how it speaks to him. Never at the cost of the learning itself.`);
  if (s.followLead) parts.push(`# Also: follow his lead (the learner turned this on)
${(STYLES.find((x) => x.id === 'lead')?.behavior ?? '')}`);
  // Dec 21: the big picture first, before every piece (Settings → Learning style). He wants to know where he is and
  // what's coming before he hears the words.
  if (s.bigFirst) parts.push(`# Also: the big picture first, before every piece (the learner turned this on)
BEFORE you read each piece, first give its background and big picture, in a sentence or two: where we are in the sugya (what it is dealing with and what it has built so far), what this piece is about to do (ask, answer, prove, push back, bring a source, rule) and why it comes now, and anything he needs in order to follow it (who is speaking, the case, a term or a person he hasn't met). THEN read the piece phrase by phrase with its English, explain it, and go on with the style's own part. This comes before the reading even where the basic formula says to explain only when needed. Keep it short, never repeat background he already has, and say only what the text and its meforshim support; if you aren't sure, open the text first. When a new sugya or topic begins, the background may be a little longer: the question it deals with and why it matters.`);
  return parts.join('\n\n');
}

export function styleById(id: string | undefined, custom?: CustomStyle[] | null): Style {
  return allStyles(custom).find((s) => s.id === id) ?? STYLES[0];
}

export type Look = Experience | 'daf' | 'shtender' | 'techelet' | 'midnight' | 'stone' | 'leather' | 'vilna' | 'ink' | 'sharp' | 'clay' | 'plain' | 'cream' | 'chatgpt';

// Colors of the different things on the page (Settings → Look → Colors). "ink" = the same as the text.
export type ColorPart = 'he' | 'en' | 'comm' | 'intro';
export type ColorId = 'ink' | 'sepia' | 'slate' | 'maroon' | 'green' | 'bronze' | 'navy' | 'gray' | 'terracotta' | 'teal' | 'charcoal' | 'oceanmist' | 'slategray';
export const COLOR_IDS: { id: ColorId; name: string }[] = [
  // Nov 30: grouped by family, each family darkest to lightest: black and grays, blues, green, red, browns. (Teal is
  // no longer offered; a part set to teal shows Ocean mist.)
  { id: 'ink', name: 'Same as text' }, { id: 'charcoal', name: 'Dark gray' }, { id: 'slategray', name: 'Slate gray' }, { id: 'gray', name: 'Gray' },
  { id: 'navy', name: 'Navy' }, { id: 'slate', name: 'Slate blue' }, { id: 'oceanmist', name: 'Ocean mist' },
  { id: 'green', name: 'Green' },
  { id: 'maroon', name: 'Maroon' },
  { id: 'sepia', name: 'Sepia' }, { id: 'bronze', name: 'Bronze' }, { id: 'terracotta', name: 'Terracotta' },
];
export const COLOR_PARTS: { id: ColorPart; name: string }[] = [
  { id: 'he', name: 'Gemara / pasuk' }, { id: 'en', name: 'Its English' }, { id: 'comm', name: 'Meforshim' }, { id: 'intro', name: 'Amud intro' },
];
export const COLOR_DEFAULTS: Record<ColorPart, ColorId> = { he: 'ink', en: 'ink', comm: 'sepia', intro: 'slate' };
export const colorOf = (s: { colors?: Partial<Record<ColorPart, ColorId>> }, p: ColorPart): ColorId => { const c = s.colors?.[p] ?? COLOR_DEFAULTS[p]; return c === 'teal' ? 'oceanmist' : c; };

export const LOOKS: { id: Look; name: string; blurb: string }[] = [
  ...EXPERIENCES,
  { id: 'chatgpt', name: 'Conversation', blurb: 'A clean, conversation-first Home in light greys, with the phone’s own typography' },
  { id: 'plain', name: 'Plain chat', blurb: 'Clean white, black buttons and a simple sans-serif' },
  { id: 'clay', name: 'Soft', blurb: 'Warm off-white, soft near-black, round buttons and a calm blue accent' },
  { id: 'sharp', name: 'Sharp', blurb: 'Crisp paper white and black hairlines, square corners, one deep blue. Numbered lines, like a well-set page' },
  { id: 'cream', name: 'The Daf, cream', blurb: 'The Daf on an off-white, slightly cream paper, like a printed Gemara page' },
  { id: 'daf', name: 'The Daf', blurb: 'Like a page of Gemara: quiet, paper-like, text always in view' },
  { id: 'shtender', name: 'Shtender (white oak)', blurb: 'Pale white oak, like a shtender in the beis medrash' },
  { id: 'techelet', name: 'Techelet', blurb: 'Bright, clean and modern in techelet blue' },
  { id: 'midnight', name: 'Midnight', blurb: 'Soft off-black with quiet indigo, teal and plum light, ivory text and champagne gold' },
  { id: 'stone', name: 'Yerushalayim stone', blurb: 'Dressed Jerusalem stone like the Kosel: honey limestone, bronze and gold' },
  { id: 'leather', name: 'Leather Shas', blurb: 'Oxblood leather and gold leaf, the text on a cream page' },
  { id: 'vilna', name: 'Vilna green', blurb: 'Deep bottle green and brass, the text on a cream page' },
  { id: 'ink', name: 'Ink and stone (white quartz)', blurb: 'Very light white-grey quartz with soft grey veins, crisp black ink' },
];

// Fonts the learner can choose for each look (Settings → Look → Fonts). "" = the look's own font.
export const FONTS_EN: { id: string; name: string; stack: string; italic?: boolean }[] = [
  { id: '', name: "The look's own", stack: '' },
  { id: 'sourceserif', name: 'Source Serif', stack: "'Source Serif 4', Georgia, serif" },
  { id: 'times', name: 'Times New Roman', stack: "'Times New Roman', Times, 'Liberation Serif', serif" },
  { id: 'dmsans', name: 'DM Sans (clean sans)', stack: "'DM Sans', system-ui, sans-serif" },
  { id: 'spectral', name: 'Spectral', stack: "'Spectral', Georgia, serif" },
  { id: 'crimson', name: 'Crimson Pro', stack: "'Crimson Pro', Georgia, serif" },
  { id: 'cormorant', name: 'Cormorant Garamond', stack: "'Cormorant Garamond', Georgia, serif" },
  { id: 'garamond', name: 'EB Garamond', stack: "'EB Garamond', Georgia, serif" },
  { id: 'baskerville', name: 'Libre Baskerville', stack: "'Libre Baskerville', Georgia, serif" },
  { id: 'alegreya', name: 'Alegreya', stack: "'Alegreya', Georgia, serif" },
  { id: 'inter', name: 'Inter (clean sans)', stack: "'Inter', system-ui, sans-serif" },
  { id: 'assistant', name: 'Assistant (soft sans)', stack: "'Assistant', system-ui, sans-serif" },
  { id: 'rubik', name: 'Rubik (round sans)', stack: "'Rubik', system-ui, sans-serif" },
  { id: 'comic', name: 'Comic Sans', stack: "'Comic Sans MS', 'Comic Relief', 'Comic Neue', cursive" }, // Nov 24: iPhones have no Comic Sans; Comic Relief is its free, identical-looking twin
  { id: 'comicneue-i', name: 'Comic Neue Italic (slanted)', stack: "'Comic Neue', 'Comic Relief', cursive", italic: true }, // Nov 25: slanted, like Comic Sans leaning forward
  { id: 'shantell-i', name: 'Shantell Sans Italic (marker, slanted)', stack: "'Shantell Sans', 'Comic Neue', cursive", italic: true },
  { id: 'patrick', name: 'Patrick Hand (handwritten)', stack: "'Patrick Hand', 'Comic Neue', cursive" },
  { id: 'caveat', name: 'Caveat (marker)', stack: "'Caveat', 'Patrick Hand', cursive" },
  { id: 'fredoka', name: 'Fredoka (bubbly)', stack: "'Fredoka', 'Rubik', sans-serif" },
];
export const FONTS_HE: { id: string; name: string; stack: string; heavy?: boolean; weight?: number }[] = [
  { id: '', name: "The look's own", stack: '' },
  { id: 'frank', name: 'Frank Ruhl (classic)', stack: "'Frank Ruhl Libre', 'Times New Roman', serif", weight: 500 }, // Dec 4: a touch fuller (500), as the Chumash page he liked; B (bold) still gives 700
  { id: 'david', name: 'David', stack: "'David Libre', 'Frank Ruhl Libre', serif" },
  { id: 'frankblack', name: 'Frank Ruhl Black (heavy)', stack: "'Frank Ruhl Libre', 'Times New Roman', serif", heavy: true }, // Nov 26
  { id: 'taamey', name: 'Taamey Frank (siddur style)', stack: "'Taamey Frank CLM', 'Frank Ruhl Libre', serif" },
  { id: 'times', name: 'Times New Roman', stack: "'Times New Roman', Times, serif" },
  { id: 'notoserif', name: 'Noto Serif Hebrew (square)', stack: "'Noto Serif Hebrew', 'Frank Ruhl Libre', serif" },
  { id: 'bellefair', name: 'Bellefair (elegant)', stack: "'Bellefair', 'Frank Ruhl Libre', serif" },
  { id: 'heebo', name: 'Heebo (modern sans)', stack: "'Heebo', 'Assistant', sans-serif" },
  { id: 'assistant', name: 'Assistant (soft sans)', stack: "'Assistant', sans-serif" },
  { id: 'playpen', name: 'Playpen (comic, handwritten)', stack: "'Playpen Sans Hebrew', 'Varela Round', sans-serif" },
  { id: 'amatic', name: 'Amatic (chalk)', stack: "'Amatic SC', 'Playpen Sans Hebrew', sans-serif" },
  { id: 'fredoka', name: 'Fredoka (bubbly)', stack: "'Fredoka', 'Varela Round', sans-serif" },
  { id: 'varela', name: 'Varela Round (rounded)', stack: "'Varela Round', sans-serif" },
  { id: 'secular', name: 'Secular One (bold)', stack: "'Secular One', sans-serif" },
];
// The commentaries' font: Rashi script, or any of the Hebrew fonts (Settings → Look and fonts).
export const FONTS_COMM: { id: string; name: string; stack: string }[] = [
  { id: 'rashi', name: 'Rashi script', stack: "'Mekorot Rashi', 'Noto Rashi Hebrew', serif" },
  { id: 'same', name: 'Same as the text', stack: '' },
  ...FONTS_HE.filter((f) => f.id),
];
export const fontStack = (list: { id: string; stack: string }[], id?: string) => list.find((f) => f.id === id)?.stack ?? '';
// Nov 25: an English font that is set in its italic (Comic Neue Italic, Shantell Sans Italic): the root gets data-enital.
// Nov 26: a Hebrew font set in its heaviest weight (Frank Ruhl Black): the root gets data-heheavy.
export const fontHeavy = (id?: string) => !!FONTS_HE.find((f) => f.id === id)?.heavy;
// Dec 4: a Hebrew font's own weight when not bold (Frank Ruhl classic: 500): the root gets data-hewt.
export const fontWeight = (id?: string): number | undefined => (FONTS_HE.find((f) => f.id === id) as { weight?: number } | undefined)?.weight;
export const fontItalic = (id?: string) => !!FONTS_EN.find((f) => f.id === id)?.italic;

// Older saved values from the first version map onto the new looks.
export function normalizeLook(v: unknown): Look {
  if (isExperience(v)) return v;
  if (v === 'daf' || v === 'shtender' || v === 'techelet' || v === 'midnight' || v === 'stone' || v === 'leather' || v === 'vilna' || v === 'ink' || v === 'sharp' || v === 'clay' || v === 'plain' || v === 'cream' || v === 'chatgpt') return v;
  if (v === 'dark') return 'shtender';
  if (v === 'light') return 'techelet';
  return 'daf';
}

export interface Settings {
  provider: Provider;
  tier: Tier;
  style: string;            // primary style id
  blend: string | null;     // optional second style id, set by talking ("be gentler but go deep")
  leads: 'learner' | 'chavrusa';
  nusach: 'ashkenaz' | 'sephardi';
  display: 'toggle' | 'original' | 'off';  // off = voice/listen-only, no text shown
  nikud: boolean;
  theme: Look;
  guidedPalette?: import('./guided').GuidedPalette; // Guided Learning UI palette, independent of text colors
  layout: 'classic' | 'sefer' | 'page' | 'quiet' | 'shtender'; // the screen's arrangement (Settings → Look → Layout)
  outline: boolean;        // a one-line summary of each move above its line in the Sefer (AI, made once per amud)
  commSummary: boolean;    // Rashi, Tosafos, Bartenura…: a short English summary under each comment (AI, made once per amud)
  heSize: number;           // px
  heSpacing?: 'normal' | 'close' | 'closer'; // how tightly the Hebrew text is set: lines and words closer together
  enSize: number;           // px
  commSize: number;         // px: Rashi, Tosafos and other commentaries
  costWarnUsd: number | null;
  disclaimerAccepted: boolean;
  disclaimer2?: boolean;   // the Nov 9 wording (not rabbinically approved; AI makes mistakes; not a replacement for a chavrusa) was accepted
  keptModel?: 'opus' | 'sonnet' | 'astra' | 'sol'; // the AI for everything made once and kept (maps, explanations…); unset = Opus
  notebookPins?: string[];        // topics pinned at the top of the Notebook
  myButtons?: MyButton[];         // the learner's own AI buttons (Settings → Extras → My buttons)
  voice: string;            // voice for Basic talk mode (OpenAI text-to-speech)
  talkMode: 'live' | 'basic'; // live = natural speech-to-speech (GPT-Live); basic = cheaper step-by-step voice
  liveVoice: string;        // voice for Live mode
  livePace: 'slow' | 'relaxed' | 'natural' | 'brisk'; // how fast the Live voice speaks
  livePauses?: 'few' | 'normal' | 'more' | 'most';     // how much the Live voice pauses between phrases and points
  liveAccent: boolean;      // Live: yeshivish accent and Gemara niggun in English (off: natural English, yeshivish Hebrew words)
  liveIdleSec: number;      // Live: pause after this many quiet seconds (0 = never)
  liveWake: boolean;        // Live: when paused, reconnect as soon as the learner starts talking
  quickReplies: boolean;    // answer short acknowledgments ("ok", "got it") with the cheaper model
  pinBar: boolean;
  blankCall: boolean;
  seferEnglish: boolean;
  gptSpell?: 'stressed' | 'joined' | 'plain';       // GPT-Live: how lashon kodesh is spelled out for it
  gptMyWay?: { word: string; say: string }[];       // GPT-Live: "say it my way" list
  customRules?: { id: string; name: string; text: string }[]; // rules the learner wrote himself, for the rule lab
  autoGo?: boolean;              // in a call, go on to the next piece by itself after a short quiet (default off: wait for the learner)
  translate?: 'full' | 'literal' | 'own'; // in calls, the English with each phrase: Sefaria's full English, just its literal (bold) words, or the chavrusa's own short translation
  liveRules?: string[];          // the rule lab's combination for calls ([] = the standard: guide + key; ['none'] = no rules)
  liveShort?: boolean;           // the voice gets the short instructions (default) or the full ones
  liveFresh?: boolean;           // quietly start the voice fresh at each new section (default on)
  liveCheck?: boolean;           // check what the voice said against the text; have it read anything it skipped (default on)
  liveOldOpen?: boolean;         // a test: open calls the way they opened on Nov 3 (9:23 PM), before the changes since
  liveCheckHe?: boolean;         // also look for each Hebrew phrase in what it said; have it re-read Hebrew it skipped (default on)
  liveSteady?: boolean;          // steady mode: every learning turn goes through the brain (off by default since Oct 30: stiff and slow)
  steadyOffDone?: boolean;
  coachOffDone?: boolean;
  heReadDone?: boolean;          // one-time: Hebrew letters (the learner's pick in the reading test, Nov 1)        // one-time: coach notes off for the clean-base rebuild (Oct 31)       // one-time switch of an earlier saved "on" to the new default, off
  houseSay?: boolean;            // standard yeshivish pronunciations applied to all the voice says (on by default)
  heRead?: HeRead;              // how the voice gets the lashon kodesh (Settings → Voice → Hebrew reading test)
  liveCoach?: boolean;           // coach notes (steady off): after each exchange a quick brain check sends the voice a short private note (on by default)
  liveEngine?: 'gpt' | 'gemini'; // which live voice Talk uses (Gemini is a test, side by side)
  geminiVoice?: string;          // Gemini's voice (one of GEMINI_VOICES)
  geminiPron?: 'gemini' | 'same' | 'plain';           // Gemini's pronunciation guide: its own, GPT-Live's, or none
  geminiSpell?: 'stressed' | 'joined' | 'plain';      // how lashon kodesh is spelled out for Gemini
  geminiMyWay?: { word: string; say: string }[];      // "say it my way": word → how Gemini should say it
  lineRules?: boolean;      // a thin line between each line of the text (its Hebrew and English kept together)
  voiceReads?: VoiceReads;  // in a call: the chavrusa reads Hebrew and English (all), only the English, or only the gist
  mgMeforshimNach?: string[]; // Nov 29: the same for Nach (Rashi, Radak, the Metzudos, Malbim to start)
  mgMeforshim?: string[];   // Mikraos Gedolos page: which meforshim (ids from lib/mikraos), in this order
  mgOnkelos?: boolean;      // Mikraos Gedolos page: Onkelos beside the pesukim (on by default)
  mgEnglish?: boolean;      // Mikraos Gedolos page: English right below the pesukim, Onkelos and each comment
  autoTosfos?: boolean;     // Tosafos open under every line of Gemara, automatically
  // Extras (Settings → Extras), each optional (Nov 9)
  cacheTexts?: boolean;     // keep a copy of each Sefaria text opened (lib/textCache.ts), refreshed monthly
  notes?: boolean;          // notes on the line (lib/notes.ts)
  sugyaMap?: boolean;       // the sugya map of an amud (app/api/map)
  sayIt?: boolean;          // Nov 23: ✦ In my words? at the end of a line or sentence (default on)
  flowColors?: boolean;     // Nov 23: each line colored by what it does (question, answer, proof, statement), from the sugya map
  mapComms?: boolean;       // the sugya map shows the meforshim on each step (default on)
  focusMode?: 'off' | 'window' | 'line'; // the reading window: a clear oval in the middle, the rest shaded ('line' was removed Nov 14: treated as off)
  windowSize?: number;  // 1–9: how tall the clear oval is (5 = normal)
  windowDark?: number;  // 1–9: how dark the shaded part is (5 = normal)
  spotlight?: boolean;  // old; no longer used // focus on one line: the line you're on bright, the others dimmed
  aiHeFont?: 'text' | 'times'; // the font of the AI's Hebrew: the text's Hebrew font, or Times New Roman
  aiSize?: number; // px: what the AI writes (Explain, Chat, Ideas, outlines…); unset: follows the English size
  aiHub?: boolean; // the AI tools in one floating ✦ (default) instead of buttons under each line and atop the amud
  aiLang?: 'en' | 'he' | 'both' | 'yi' | 'es'; // Nov 28: + Yiddish, Spanish
  voiceLang?: 'en' | 'es' | 'yi'; // Nov 28: the language the voice talks in (the lashon kodesh stays read as before) // the language the AI writes in for the screen (not the voice, not translations)
  partGap?: 'normal' | 'more' | 'most';   // room between the parts of the text (after the English, before the next Hebrew)
  sideMargin?: 'narrow' | 'normal' | 'wider' | 'widest'; // the text a little further in from the screen's edges
  justify?: boolean;        // the text's Hebrew and English justified (even edges on both sides), like a printed sefer
  elsewhere?: boolean;      // "⇄ Elsewhere" on a line of Gemara / Mishnah: the same sugya in other places in Shas (Sefaria links); default on
  byHeart?: boolean;        // "🧠 By heart" on Mishnah and Avos lines (true: on pesukim too); default on
  marks?: boolean;          // color marks: select words in a line, mark Question / Answer / Key (kept as notes); default on
  sourceSheet?: boolean;    // "📄 Source sheet" at the top of the Sefer: a printable page for a shiur; default on
  daySummary?: boolean;     // after a call, "What we learned" saved to the Notebook (app/api/daysummary); default on
  timeGoal?: number;        // learning time: minutes a day to aim for (0 = no goal)
  listenDaf?: boolean;      // a Listen button at the top of the Sefer: a spoken overview of the amud, recorded once and kept (app/api/listen); default on
  halachaTrail?: boolean;   // a Halacha button on each line: from the Gemara to the Rambam, Shulchan Aruch and Mishnah Berurah (components/HalachaTrail); default on
  tosSteps?: boolean;       // a Steps button on each long Tosafos: the piece cut into its steps, punctuated (app/api/commsteps); default on
  wordTap?: boolean;        // tap a word in an open line for its meaning (Jastrow / BDB via Sefaria, app/api/word); default on
  myQuestions?: string[];
  hideQuestions?: string[];  // Back and forth: suggested questions the learner took out (Nov 15)  // Back and forth: the learner's own questions, added to the suggested ones (Nov 15)
  lineChat?: boolean;       // a Chat button by each line: a written chat with the AI on that line (app/api/linechat); default on
  explainLine?: boolean;    // an Explain button by each line's meforshim (AI, app/api/explain); default on
  lineSources?: boolean;    // a Sources button by each line's meforshim (Sefaria's links, app/api/related); default on
  review?: boolean;         // review questions to test himself on an amud or perek (app/api/review)
  chazara?: boolean;        // review of what was learned, on Home (app/api/chazara)
  progress?: boolean;       // amudim learned, goals and plans, siyum (lib/progress.ts)
  plans?: { id: string; kind: 'book' | 'dafyomi'; book?: string; by?: string; perDay?: number; start: string }[];
  darkCall?: boolean;       // a dark, quiet screen during a call: the words being read, large, and three buttons
  driveMode?: boolean;      // the driving screen and headphone/car buttons
  offline?: boolean;        // download seforim to read without internet
  billing?: boolean;        // credits: learners pay for what they use (lib/credits.ts); off until Stripe is set up
  billingSince?: string;    // when credits were switched on (use is counted from then)
  bartInPlace?: 'off' | 'shown' | 'button'; // Dec 13: the Bartenura in its place in the Mishnah (right after its dibur hamaschil), not below it
  bartInPlaceAs?: 'bubble' | 'inline';       // …as a bubble that goes away, or a box in the text with an ×
  autoRashi?: boolean;      // Rashi (Bartenura on Mishnayos) open under every line, automatically
  autoComms?: boolean;      // show each line's commentary buttons without tapping the line first
  onkelos?: boolean;        // Chumash: Onkelos (and its English) under each pasuk
  ui?: 'classic' | 'home';  // 'home': the new main screen opens first (Library, Recent, Themes, Settings, Talk)
  amudIntro?: boolean;      // a paragraph at the top of each amud: what's coming (AI, once per amud, then kept)
  lineIntro?: boolean;      // Dec 21: ✦ Intro before every line: where we are and what's coming up (AI, once per amud, then kept); default on
  introVoice?: boolean;     // Read, Explain, Ask: the voice says that intro when a new amud begins
  colors?: Partial<Record<ColorPart, ColorId>>;
  bold?: Partial<Record<ColorPart, boolean>>;    // Settings → Look → Colors: bold for any of the four
  // Settings → Look → Colors: the color of each kind of thing on the page
  autoScrollBtn?: boolean; // the continuous-scroll button in the reading screen's bottom row (default on), Nov 16
  diag?: string; // Nov 16: screen measurements from the phone, for finding a display bug (written by the app itself)
  oneLine?: boolean;    // Nov 16, Focus help: one line at a time (the rest faint; Next / Back, or swipe)
  glowLine?: boolean;   // Nov 16, Focus help: a soft glow on the line you're on
  wins?: boolean;       // Nov 16, Focus help: small wins (a quiet ✓ after each Step…) and the days in a row (on unless off)
  whereWasI?: boolean;  // Nov 16, Focus help: "Where was I?" in the ✦, and offered after 3 minutes away (on unless off)
  homeStart?: boolean; // Nov 29: ✨ Help me get started on Home: one switch for all the ways in (on unless off)
  fiveMin?: boolean;    // Nov 16, Focus help: "Just 5 minutes" on Home (on unless off)
  fiveLen?: number;     // Nov 17: how many minutes that button gives (2, 5, 10, 15, 20, 30; default 5)
  sitWithMe?: boolean;  // Nov 16, Focus help: "Sit with me" in the ✦, a quiet voice call while he reads (on unless off)
  sitCheck?: number;    // minutes of quiet before the chavrusa checks in during "Sit with me" (default 5)
  amudBar?: boolean;    // Nov 16, Focus help: a thin line at the top showing how far through the amud you are
  goal?: 'off' | '3' | '5' | '10' | 'step'; // Nov 16, Focus help: today's small goal (lines, or one Step)
  readAlong?: boolean;  // Nov 16, Focus help: in a call, the line the voice is on is lit and kept in view
  quietMode?: boolean;  // Nov 16, Focus help: only the text and Next / Back (no bottom buttons, tabs, or line buttons)
  paperTex?: 'off' | 'light' | 'stone' | 'ink' | 'wood'; // 'stone' is now the Stone look's Yerushalayim stone, 'ink' the Ink look's quartz // Nov 17: a paper texture over the background color (Claude / ChatGPT looks)
  teasers?: boolean;    // Nov 17, Focus help: pop-ups that draw you into the text while learning (on unless off)
  homeBg?: 'none' | 'kotel' | 'bm' | 'shelves' | 'candle' | 'yerushalayim' | 'kbm' | 'chavrusas' | 'own'; // Nov 30: kbm: the Kosel and the beis medrash (a painting) // Nov 18: a picture behind the Home screen (the Kosel)
  lwTone?: 'awake' | 'calm' | 'custom';
  lwView?: 'panel' | 'cards'; // Nov 21: Learn with me as a panel or as cards (no longer read: replaced by lwLook, Nov 26)
  lwLook?: 'inline' | 'bubble' | 'panel' | 'cards' | 'deck' | 'split' | 'mini'; // Nov 27: + deck (C), split (E), mini bar (G) // Nov 27: + bubble (design B: a speech bubble pointing at the line, one step at a time) // Nov 26: how Learn with me looks: in the text (default), a panel, or cards. A new key, so a choice saved under the old one doesn't hold back the new default
  callFace?: 'off' | 'drawn' | 'drawnYoung' | 'illus' | 'illus2' | 'real' | 'photo' | 'partner' | 'mentor' | 'teacher' | 'young' | 'companion' | 'seasoned' | 'chassidish'; // Nov 22: the chavrusa's face in a voice call, its mouth moving with his voice (default drawn)
  lwDeepTogether?: boolean;
  ilBy?: 'phrase' | 'sentence'; // Nov 23: English layout, when the English is lined up with the Hebrew: by phrase or by whole sentence   // Nov 21: Learn with me's Go deeper written together with each line's cards (opens at once)
  customTones?: { id: string; name: string; text: string }[]; // Nov 18: up to four tones of his own
  customToneId?: string; // which of them is in use
  customTone?: string; // Nov 18: the learner's own tone, in his words (used when lwTone is 'custom') // Nov 18: Learn with me's tone: "Wake me up" (a mix of voices, default) or Calm
  spelling?: 'yeshivish' | 'modern'; // Nov 18: names spelled Shabbos/Brachos (default) or as in Sefaria (Shabbat/Berakhot)
  bigPictureText?: boolean; // Nov 17: ✦ Big picture under a line, written (a short note to read)
  bigPicture?: boolean; // Nov 17: 🔊 Big picture under a line: the voice says where the line stands in the sugya, then stops
  learnerName?: string; // Nov 28: the learner's name, used now and then, casually (calls and replies)
  learnerSay?: string; // Nov 28: how his name is said (from his recording, or typed), e.g. RAH-fee
  sayHide?: string[]; // Nov 27: ✦ buttons hidden altogether (ids from lib/sayPrefs)
  sayLayout?: 'groups' | 'all'; // Nov 30: the ✦ menu: four headings that open one at a time, or every button at once
  explainAt?: 'inline' | 'sheet' | 'bubble'; // Nov 29: where ✦ → Explain opens on a phone or tablet: under the line, or from the bottom (on a computer, in the chavrusa panel)
  sayMenu?: 'tap' | 'open'; // Nov 26: the ✦ choices at the end of the line: open on a tap, or shown already
  lineAi?: 'all' | 'tap' | 'off'; // Nov 24: the ✦ on the lines (Step, Pshat, In my words?): on every line, only on the line he tapped, or none
  stepsMode?: 'auto' | 'tap'; // Nov 17: Steps always shown, or a quiet ✦ marker to tap
  pshatMode?: 'auto' | 'tap'; // Nov 17: the same for Pshat
  playfulIcons?: boolean; // Dec 1: the Playful colors' icon touches with the usual colors too
  welcomeBack?: boolean; // Dec 1: ✨ Welcome back card on coming back to an amud (off unless true)
  pshat?: boolean; // Nov 17: the AI says over each move in its own words, after the move's last line (made once per amud)
  homeOneLine?: boolean; // Nov 17: the ☝ One line button on the Home card (on unless off)
  homeStreak?: boolean; // Nov 17: the 🔥 days-in-a-row count on the Home card (on unless off)
  homeTeaser?: boolean; // Nov 17: an AI question on the Home card when you have no question or note of your own (on unless off)
  leftQ?: { ref: string; line: number; text: string; at: string } | null; // Nov 17: "a question for next time"
  mySeforim?: boolean; // Nov 16: the "My seforim" card in the Library (your own texts); off unless turned on
  showSteinsaltz?: boolean; // Nov 16: Steinsaltz among the commentaries on a Gemara line (off: the English already is his)
  mussarAngle?: boolean;   // Nov 16: add a mussar / Chassidus angle to any style (was the Mussar and Chassidic styles)
  bigFirst?: boolean;      // Dec 21: before every piece the voice gives its background and big picture, then reads (any style)
  followLead?: boolean;    // Nov 16: the learner decides each time how we go (was the Follow My Lead style)
  paper?: 'look' | 'white' | 'cream' | 'creamy' | 'blue' | 'green' | 'night' | 'iris' | 'lagoon' | 'sunset' | 'sky' | 'oak'; // Dec 1: the four Playful colors, and Shtender wood (oak) // the app's background color (Claude and ChatGPT looks), Nov 16
  enBold?: boolean;         // Sefaria's word-for-word translation in bold, as on Sefaria (default on)
  ilEn?: 'full' | 'only';   // phrase by phrase: under each phrase Sefaria's full English, or only its word-for-word translation (unset: as the English setting)
  sbs?: boolean; // Nov 29: side by side, as on Sefaria: the Hebrew on the right, the English on the left (by line, sentence or phrase)
  underWord?: 'off' | 'word' | 'phrase'; // Dec 19: in the reader, the Hebrew word by word (or phrase by phrase) with its English right under each piece, read right to left (the AI's taitch, Haiku, kept), like Shnayim Mikra's Targum
  enFix?: boolean; // Dec 20: each line's English moved by the AI to the line it belongs to (Sefaria sometimes cuts it in the wrong place); always on in ✨ Line by line
  underSrc?: 'ai' | 'sefaria';            // Dec 19: …whose English: the AI's, word by word; or the library's (Steinsaltz on the Gemara), phrase by phrase
  ilAiAll?: boolean;        // Dec 16: phrase by phrase: every line lined up by the AI (Haiku, once per amud, kept), not only those the free way can't do
  phCenter?: boolean;       // Dec 13: phrase by phrase, centered: each phrase centered on its own line, its English right under it (everywhere: the reader, Mikraos Gedolos, Read & translate, Shnayim Mikra)
  interlinear?: boolean;    // the English phrase by phrase: each short Hebrew phrase with its English right under it
  enMark?: 'plain' | 'soft' | 'light' | 'italic' | 'only'; // English under the Gemara: how Sefaria's translation words stand apart from the added explanation
  rashiScript: boolean;
  approveAll: boolean;      // allow every sefer on Sefaria (off: only classic and approved works)     // show Rashi, Tosafos and other commentaries in Rashi script (off: regular letters)    // Sefer: show the translation under each mishnah / pasuk / line       // during a voice conversation, keep the screen blank (purely verbal)          // show the box with the current text at the top of the conversation
  saver: boolean;           // while talking: everyday turns on the middle model (Sonnet/Sol), chosen depth on "go deeper"; leaner turns; pause after 30s
  customVoices: { id: string; name: string; prompt: string }[]; // Live voices designed from a description
  customStyles: CustomStyle[];   // learning styles the learner wrote himself
  fonts: Record<string, { en?: string; he?: string; comm?: string }>; // comm: the commentaries' Hebrew font ('same' = as the text, 'rashi' = Rashi script, or a FONTS_HE id) // per look: chosen English and Hebrew fonts (ids from FONTS_EN / FONTS_HE)
  autoSpeak: boolean;       // read every reply aloud
  speechRate: number;       // 0.8 – 1.3
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'anthropic',
  tier: 'middle',
  style: 'challenger',
  blend: null,
  leads: 'learner',
  nusach: 'ashkenaz',
  display: 'toggle',
  nikud: true,
  theme: 'daf',
  layout: 'classic',
  outline: false,
  commSummary: false,
  heSize: 22,
  heSpacing: 'normal',
  enSize: 16,
  commSize: 20,
  costWarnUsd: null,
  disclaimerAccepted: false,
  voice: 'ash',
  talkMode: 'live',
  liveVoice: 'meridian',
  livePace: 'natural',
  liveAccent: false,
  liveIdleSec: 60,
  liveWake: true,
  quickReplies: true,
  pinBar: true,
  blankCall: false,
  seferEnglish: true,
  interlinear: false,
  enBold: true,
  enMark: 'plain',
  colors: { he: 'ink', en: 'ink', comm: 'sepia', intro: 'slate' },
  ui: 'classic',
  onkelos: false,
  lineRules: false,
  liveEngine: 'gpt',
  liveSteady: false,
  liveShort: true,
  liveRules: [],
  translate: 'full',
  autoGo: false,
  customRules: [],
  liveFresh: true,
  liveCheck: true,
  liveCheckHe: true,
  liveOldOpen: false,
  houseSay: true,
  heRead: 'he',
  liveCoach: false,
  gptSpell: 'stressed',
  gptMyWay: [],
  geminiVoice: 'Achird',
  geminiPron: 'gemini',
  geminiSpell: 'stressed',
  geminiMyWay: [],
  autoComms: false,
  autoRashi: false,
  autoTosfos: false,
  cacheTexts: true,
  notes: true,
  sugyaMap: false,
  review: false,
  chazara: false,
  progress: false,
  plans: [],
  driveMode: false,
  offline: true, // Nov 18: on by default: the app opens with no internet, and what you opened can be read again
  // Every setting needs a default here, or the settings API won't save it (it only takes known keys).
  livePauses: 'normal',
  mgMeforshim: ['Rashi', 'Ramban', 'Ibn Ezra', 'Sforno', 'Or HaChaim'],
  mgOnkelos: true,
  mgEnglish: false,
  bold: {},
  voiceReads: 'all',
  amudIntro: true,
  introVoice: true,
  rashiScript: true,
  approveAll: true,
  saver: true,
  customVoices: [],
  customStyles: [],
  fonts: {},
  autoSpeak: false,
  speechRate: 1,
};

// Works composed in or after this year must be on the approved list to be quoted.
// Earlier works (Chazal, Rishonim, classic Acharonim) are approved as a group.
export const CLASSIC_CUTOFF_YEAR = 1900;

// For now there is one learner. Later this becomes the logged-in user's ID.
/** The settings as the voice should use them. With Sephardi chosen, the yeshivish Ashkenazi tools are set aside: the
 *  lashon kodesh goes to the voice in Hebrew letters (the transliterations spell it the Ashkenazi way: Shabbos,
 *  bAW-ruch), the standard sound-out list (TOSS-fos, g'MOR-ah…) is off, and so is the yeshivish English accent.
 *  The learner's own "say it my way" words stay. */
/** One of the learner's own AI buttons: a name, what it should do (in his words), where it shows, what it may read. */
export interface MyButton { id: string; name: string; prompt: string; where: 'line' | 'amud'; reach: 'line' | 'amud' | 'library'; off?: boolean }

export function forNusach<T extends { nusach?: string; heRead?: string; houseSay?: boolean; liveAccent?: boolean; gptRules?: unknown }>(s: T): T {
  if (s.nusach !== 'sephardi') return s;
  return { ...s, heRead: s.heRead === 'he' || s.heRead === 'he-bare' ? s.heRead : 'he', houseSay: false, liveAccent: false } as T;
}

// Settings with no default (unset means "as before" or "on"): the server must still accept and save them. Without
// this list a change to one of them was dropped and came back on the next load (the Credits switch never stayed on).
// Dec 1: the text-size sliders, all one length and with a wide range (Settings → Text sizes, and the quick Aa panel).
export const SIZE_RANGE = { he: [14, 64], comm: [12, 48], en: [12, 44], ai: [12, 44] } as const;

// Dec 21: a key missing here is never saved on the server (Big picture first never reached the voice; the newer reader
// choices only lived on the phone): every new optional setting goes in this list.
export const OPTIONAL_SETTING_KEYS = ['bigFirst', 'lineIntro', 'bartInPlace', 'bartInPlaceAs', 'underWord', 'enFix', 'underSrc', 'ilAiAll', 'phCenter', 'playfulIcons', 'welcomeBack', 'sayLayout', 'mgMeforshimNach', 'explainAt', 'sbs', 'homeStart', 'learnerName', 'learnerSay', 'voiceLang', 'sayHide', 'sayMenu', 'lineAi', 'sayIt', 'flowColors', 'ilBy', 'callFace', 'lwView', 'lwLook', 'lwDeepTogether', 'homeBg', 'customTones', 'customToneId', 'customTone', 'lwTone', 'spelling', 'bigPictureText', 'bigPicture', 'stepsMode', 'pshatMode', 'pshat', 'homeOneLine', 'homeStreak', 'windowSize', 'windowDark', 'focusMode', 'spotlight', 'aiHeFont', 'aiSize', 'aiHub', 'aiLang', 'partGap', 'sideMargin', 'guidedPalette', 'keptModel', 'notebookPins', 'myButtons', 'disclaimer2', 'billing', 'billingSince', 'explainLine', 'lineSources', 'mapComms', 'ilEn', 'darkCall', 'lineChat', 'myQuestions', 'hideQuestions', 'wordTap', 'tosSteps', 'listenDaf', 'halachaTrail', 'elsewhere', 'byHeart', 'marks', 'sourceSheet', 'daySummary', 'timeGoal', 'justify', 'paper', 'autoScrollBtn', 'mussarAngle', 'followLead', 'showSteinsaltz', 'mySeforim', 'diag', 'oneLine', 'glowLine', 'wins', 'whereWasI', 'fiveMin', 'sitWithMe', 'sitCheck', 'amudBar', 'goal', 'readAlong', 'quietMode', 'fiveLen', 'paperTex', 'teasers', 'leftQ', 'homeTeaser'] as const;

export const OWNER_ID = 'owner';

// ---------- Voice (phase 1: OpenAI). Later another provider such as ElevenLabs can be added here. ----------
export const VOICE = {
  // Tried in order; the first one the account can use wins.
  transcribeModels: ['gpt-transcribe', 'gpt-4o-transcribe', 'whisper-1'],
  speechModels: ['gpt-4o-mini-tts', 'tts-1'],
  // Estimated prices for cost logging. Verify on OpenAI's pricing page.
  transcribeUsdPerMinute: 0.006,
  speechUsdPerMinute: 0.015,
  charsPerMinute: 900,
};

// Male voices only.
export const VOICES: { id: string; name: string }[] = [
  { id: 'ash', name: 'Ash (warm)' },
  { id: 'onyx', name: 'Onyx (deep)' },
  { id: 'echo', name: 'Echo (clear)' },
  { id: 'ballad', name: 'Ballad (expressive)' },
  { id: 'verse', name: 'Verse (lively)' },
];

// ---------- Live voice (GPT-Live: listens and speaks in one model; the Chavrusa brain does the learning) ----------
export const LIVE = {
  model: 'gpt-live-1',
  usdPerMinute: 0.05, // voice layer only; the brain model is billed separately. Verify on OpenAI's pricing page.
};

// Male English voices only, as marked "masculine" in OpenAI's GPT-Live voice list.
export const LIVE_VOICES: { id: string; name: string }[] = [
  { id: 'meridian', name: 'Meridian (North American)' },
  { id: 'vesper', name: 'Vesper (British)' },
  { id: 'stone', name: 'Stone (Irish)' },
  { id: 'ripple', name: 'Ripple (Australian)' },
  { id: 'cinder', name: 'Cinder (Southern U.S.)' },
  { id: 'beacon', name: 'Beacon (Filipino)' },
  // More American male voices. OpenAI's GPT-Live table doesn't list these, but GPT-Live is reported to accept them
  // (the older Realtime voices, and two from ChatGPT). If OpenAI turns one down, the voice test says so.
  { id: 'cedar', name: 'Cedar (American)' },
  { id: 'ash', name: 'Ash (American)' },
  { id: 'echo', name: 'Echo (American)' },
  { id: 'verse', name: 'Verse (American)' },
  { id: 'ballad', name: 'Ballad (American, soft)' },
  { id: 'breeze', name: 'Breeze (American)' },
  { id: 'ember', name: 'Ember (American)' },
];

export const DEFAULT_VOICE_DESIGN = {
  name: 'Rebbi',
  prompt: "A man in his fifties, an American Litvish yeshiva rebbi who has given shiur in a Lakewood-style yeshiva for decades. Deep, slightly gravelly, warm but serious voice with a light Yiddish-inflected yeshivish accent. Speaks with the classic Gemara niggun: a question climbs in a sing-song lilt, there is a pause, and the answer drops down low and firm. Short phrases, unhurried, with a dramatic pause before the key point. Precise and analytical, leaning on words like pshat, kashya, teirutz, chakira, tzvei dinim. Pronounces Hebrew and Aramaic in traditional Litvish Ashkenazi style: kamatz as 'aw', cholam as a short, quick 'oy' (Toirah, Moishe), tav without a dagesh as 's', stress on the second-to-last syllable (Shabbos, Tosafos, brachos). Sounds like he is leaning over a shtender in a beis medrash, learning with a talmid.",
  script: "Nu. Let's look inside. Me'eimasai korin es Shema b'arvin. From when, from what time, do we read Shema at night. Okay. Now, a kashya. Why does the Tanna begin with arvis? The Gemara asks it: Tanna heicha kai? Where is the Tanna standing? And there are two teirutzim. B'shochbecha uv'kumecha, the pasuk says lying down first. V'i ba'is eima, vayehi erev vayehi voker. Now hear what's going on here. These are not the same thing at all! The first teirutz is a din in the parsha of Shema. The second is the seder of the briah. So there's a chakira, no? Is the zman of Kerias Shema at night defined by b'shochbecha, when people lie down to sleep, or is it simply laylah, the night, the beginning of the day? Tzvei dinim. Now look in Rashi. Rashi says the Shema we say in shul, before it's even dark, that's not the real kiyum. It's only so we can stand for tefillah mitoch divrei Torah. So according to Rashi, the ikar is the Shema you say at home, at night. Fine. But Tosafos has a kashya on Rashi. A geshmake kashya, mamash. So what's pshat? Think it through. Take your time. Say it over, slowly, word by word. What is the yesod here? What does Rashi hold the zman depends on? Good. Very good. That's exactly the point. Now, we go further, and we'll see how Rabbi Eliezer fits into this.",
};

// Gemini Live (a test, side by side with GPT-Live): Google's top live voice, and its male voices.
export const GEMINI_LIVE = { model: 'gemini-3.8-live-extended-thinking', usdPerMinute: 0.015 }; // ~$0.005/min heard + $0.018/min spoken
export const GEMINI_VOICES: { id: string; name: string }[] = [
  { id: 'Achird', name: 'Achird (friendly)' },
  { id: 'Charon', name: 'Charon (informative)' },
  { id: 'Orus', name: 'Orus (firm)' },
  { id: 'Iapetus', name: 'Iapetus (clear)' },
  { id: 'Algenib', name: 'Algenib (gravelly)' },
  { id: 'Alnilam', name: 'Alnilam (firm)' },
  { id: 'Sadaltager', name: 'Sadaltager (knowledgeable)' },
  { id: 'Schedar', name: 'Schedar (even)' },
  { id: 'Algieba', name: 'Algieba (smooth)' },
  { id: 'Rasalgethi', name: 'Rasalgethi (informative)' },
  { id: 'Umbriel', name: 'Umbriel (easy-going)' },
  { id: 'Puck', name: 'Puck (upbeat)' },
  { id: 'Fenrir', name: 'Fenrir (excitable)' },
  { id: 'Enceladus', name: 'Enceladus (breathy)' },
  { id: 'Sadachbia', name: 'Sadachbia (lively)' },
  { id: 'Zubenelgenubi', name: 'Zubenelgenubi (casual)' },
];
export const VOICE_SAMPLE = "Shalom! I'm your chavrusa. Let's open the Gemara together. What do you think is bothering Rashi here?";

// Short acknowledgments that don't need the deep model. "Next", "yes" and "no" are NOT included:
// those usually move the learning forward and get the full model.
export function isQuickReply(message: string): boolean {
  const m = message.toLowerCase().replace(/[^a-z\u05D0-\u05EA' ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!m || m.split(' ').length > 5) return false;
  return /^(?:(?:ok|okay|oh|ah|alright|all right) )?(ok|okay|k|alright|got it|i got it|gotcha|thanks|thank you|thank you very much|makes sense|that makes sense|right|i see|uh huh|mhm|mm|hmm|cool|great|good|nice|interesting|wow|understood|i understand|ah|oh|yasher koach|yashar koach|תודה|הבנתי|אוקיי)$/.test(m);
}

// Saver: the learner asks for real depth ("go deeper", "explain it fully", "b'iyun"…).
export function wantsDepth(message: string): boolean {
  return /\b(deeper|in[ -]depth|more depth|think (hard|harder|carefully)|lomdus|iyun|b'?iyun|chakira|tzvei dinim|brisker|full explanation|explain (it |this |that )?(fully|properly|in detail|more))\b/i.test(message);
}
export const SAVER_IDLE_SEC = 15; // the shortest that still saves: each reconnect bills at least 15 seconds

// Nov 16: the learner's style carried into the short line conversations (Back and forth, Learn with me's replies).
// Only the tone and the kind of push; the length limits of those features still hold.
export function styleForChat(s: { style?: string; customStyles?: CustomStyle[] | null; mussarAngle?: boolean; followLead?: boolean } | null | undefined): string {
  if (!s) return '';
  const st = styleById(s.style, s.customStyles);
  const card = STYLE_CARDS[st.id] ?? `${st.name}: ${st.blurb}`;
  return `# The learner's learning style\nTalk with him in this style (its tone and the kind of push it gives), within this feature's own length limits: ${card}${s.mussarAngle ? ' Now and then, once the meaning is clear, a short lesson for his avodah from the words.' : ''}`;
}

// Dec 21: where the English goes, as ONE choice (Aa and Settings → Page layout). It was three switches that could
// contradict each other (by phrase and under each word both on: only one of them showed).
export type EnLayout = 'line' | 'sentence' | 'phrase' | 'under';
export const EN_LAYOUTS: [EnLayout, string][] = [['line', 'Under the line'], ['sentence', 'By sentence'], ['phrase', 'By phrase'], ['under', 'Under each word']];
export function enLayoutOf(s: Settings): EnLayout {
  return s.underWord === 'word' || s.underWord === 'phrase' ? 'under' : s.interlinear ? (s.ilBy === 'sentence' ? 'sentence' : 'phrase') : 'line';
}
export function setEnLayout(v: EnLayout): Partial<Settings> {
  return v === 'under' ? { underWord: 'word', interlinear: false } : v === 'line' ? { underWord: 'off', interlinear: false } : { underWord: 'off', interlinear: true, ilBy: v };
}
// Nov 23: the "Sefaria look", one tap (the Aa panel, and Settings → Look → Fonts): Sefaria's Hebrew font (Taamey Frank,
// the same file Sefaria uses), Garamond for the English (EB Garamond, the free cut of Sefaria's Adobe Garamond Pro) at
// Sefaria's 18px, the Hebrew a little larger, normal spacing, the word-for-word translation in bold and the added
// explanation in soft grey, as on Sefaria. The English layout (under the line, by sentence, by phrase) is left alone.
export function sefariaLook(s: Settings): Partial<Settings> {
  return { fonts: { ...(s.fonts ?? {}), [s.theme]: { ...(s.fonts?.[s.theme] ?? {}), he: 'taamey', en: 'garamond' } }, heSize: 26, enSize: 18, heSpacing: 'normal', enBold: true, enMark: 'soft' };
}
export function isSefariaLook(s: Settings): boolean {
  const f = s.fonts?.[s.theme];
  return f?.he === 'taamey' && f?.en === 'garamond' && s.heSize === 26 && s.enSize === 18 && (s.heSpacing ?? 'normal') === 'normal' && s.enBold !== false && s.enMark === 'soft';
}
