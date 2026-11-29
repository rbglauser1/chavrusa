// The language the AI writes in (Settings → The AI writes in; Nov 13): English, Hebrew, or both (Nov 28: or Yiddish, or Spanish). Applies to everything
// the AI writes for the screen — the chat, ✦ Chat, Explain, Ideas, the map, outlines, steps, review, Chazara, notes.
// Not to the voice (it speaks English with Ashkenazi lashon kodesh), not to translations of the texts.
import { getSettings } from './db';

export type AiLang = 'en' | 'he' | 'both' | 'yi' | 'es'; // Nov 28: + Yiddish, Spanish
export const aiLangOf = (v: unknown): AiLang => (v === 'he' || v === 'both' || v === 'yi' || v === 'es' ? v : 'en');
/** How much more room to write than English (Hebrew letters take more tokens). */
export const langRoom = (l: AiLang): number => (l === 'both' ? 3.2 : l === 'he' || l === 'yi' ? 2.5 : l === 'es' ? 1.4 : 1);
export async function aiLang(): Promise<AiLang> { return aiLangOf((await getSettings().catch(() => null))?.aiLang); }

/** Added at the end of the AI's instructions. Empty for English (the instructions are already in English). */
export function langRule(l: AiLang): string {
  if (l === 'he') return `

# Language: Hebrew
Write everything you write in clear, simple Hebrew, the Hebrew of seforim and the yeshiva (לשון הקודש as a learner reads it; no modern slang). This overrides any instruction above to write in English.
- Quotes from the text and the meforshim stay exactly as they are written.
- Names of seforim and people as a yeshiva learner says them (רש"י, תוספות, רבי יוחנן).
- Keep every required format exactly: JSON keys, "- " bullets and their nesting, labels the app reads. Only the words you write are in Hebrew. A short English label the app asks for (like a step's "label") may stay in English.
- Inside JSON, write Hebrew abbreviations with the Hebrew mark ״ (רש״י, חז״ל), never a plain " , which would break the JSON.`;
  if (l === 'yi') return `

# Language: Yiddish
Write everything you write in Yiddish: the warm, natural Yiddish of the beis medrash, the way a bochur and his chavrusa talk while learning (not a stiff, academic Yiddish), in Hebrew letters with the usual yeshiva spelling (ער איז, נישט, דער, וואס, מ'זעט, ס'איז). This overrides any instruction above to write in English.
- Lashon kodesh and Aramaic words keep their own spelling and are used freely, as in the beis medrash (גמרא, משנה, קשיא, תירוץ, סברא, פשט, ממילא, היינו).
- Quotes from the text and the meforshim stay exactly as they are written.
- Names of seforim and people as a yeshiva learner says them (רש"י, תוספות, רבי יוחנן, די גמרא).
- Keep every required format exactly: JSON keys, "- " bullets and their nesting, labels the app reads. Only the words you write are in Yiddish. A short English label the app asks for (like a step's "label") may stay in English.
- Inside JSON, write Hebrew abbreviations with the Hebrew mark ״ (רש״י, חז״ל), never a plain " , which would break the JSON.`;
  if (l === 'es') return `

# Language: Spanish
Write everything you write in clear, natural Spanish. This overrides any instruction above to write in English.
- The learning words stay as a learner says them, in their yeshiva form (Guemará/Gemara, Mishná, Rashi, Tosafot, kashya, terutz, sugya, pshat, sevará), with a few words of explanation in Spanish the first time one appears if it isn't obvious.
- Quotes from the text and the meforshim stay exactly as they are written, in Hebrew letters.
- Names of seforim and people as a yeshiva learner says them (Rashi, Tosafot, Rabí Yojanán).
- Keep every required format exactly: JSON keys, "- " bullets and their nesting, labels the app reads. Only the words you write are in Spanish. A short English label the app asks for (like a step's "label") may stay in English.
- Inside JSON, write Hebrew abbreviations with the Hebrew mark ״ (רש״י, חז״ל), never a plain " , which would break the JSON.`;
  if (l === 'both') return `

# Language: English and Hebrew
Write everything you write in English, and give each part again in clear, simple Hebrew (the Hebrew of seforim and the yeshiva) right after it. This overrides any instruction above to write only in English.
- Paragraphs: the English paragraph, then the same paragraph in Hebrew as its own paragraph.
- Bullet lists: each point in English, then, as the first smaller point under it ("  - "), the same point in Hebrew. Smaller points the same way, with the Hebrew right after each as a line of its own at the same level.
- A one-line field (like a step's "en", a question or an answer): the English, then " / ", then the Hebrew.
- Quotes from the text and the meforshim stay exactly as they are written, once.
- Keep every required format exactly: JSON keys, "- " bullets, labels the app reads.
- Inside JSON, write Hebrew abbreviations with the Hebrew mark ״ (רש״י, חז״ל), never a plain " , which would break the JSON.`;
  // English (Nov 15): said outright, since a text with no English translation (Tanya, many seforim) pulled the AI into
  // writing Hebrew though English was chosen.
  return `

# Language: English
Write in English, even when the text in front of you is only in Hebrew or Aramaic and has no translation. Hebrew letters only for quoting the text and the meforshim and for the learning terms a yeshiva learner knows.`;
}

/** Mostly Hebrew letters? (A kept answer that should be in English but came out in Hebrew is made again.) */
export function mostlyHebrew(v: unknown): boolean {
  const t = JSON.stringify(v ?? '');
  const he = (t.match(/[\u05D0-\u05EA]/g) ?? []).length, en = (t.match(/[A-Za-z]/g) ?? []).length;
  return he > 150 && he > en * 1.5;
}

/** The AI's JSON, read safely when it writes Hebrew: a Hebrew abbreviation with a plain " inside a string (רש"י, חז"ל)
 *  would end the string early, so such a " between two Hebrew letters becomes the Hebrew ״ before reading. */
export function parseAiJson<T = unknown>(text: string, open: '{' | '['): T {
  const m = text.match(open === '{' ? /\{[\s\S]*\}/ : /\[[\s\S]*\]/)?.[0];
  if (!m) throw new Error('no JSON');
  try { return JSON.parse(m) as T; }
  catch { return JSON.parse(m.replace(/([\u05D0-\u05EA])"([\u05D0-\u05EA])/g, '$1״$2').replace(/([\u05D0-\u05EA])'([\u05D0-\u05EA])/g, '$1׳$2')) as T; }
}
