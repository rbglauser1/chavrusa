import { NextRequest, NextResponse } from 'next/server';
import { MODELS, costUsd } from '@/lib/config';
import { getSettings, logCost } from '@/lib/db';
import { keep } from '@/lib/keep';
import { keptModel, runKept } from '@/lib/keptModel';
import { needCredit } from '@/lib/credits';
import { parseAiJson } from '@/lib/aiLang';

export const runtime = 'nodejs';
export const maxDuration = 90;

// Nov 29: Read & translate (taitch): a line of any sefer cut into words, phrases or the whole line, each with a short,
// plain translation in the language he chose, the way a melamed taitches. Made once per line, unit and language, kept.
const LANGS: Record<string, string> = { en: 'English', he: 'simple, plain Hebrew (לשון פשוטה; Aramaic put into Hebrew)', yi: 'Yiddish, the way a melamed taitches in cheder (Hebrew letters, yeshiva spelling)', es: 'Spanish', fr: 'French', ru: 'Russian' };
// Dec 2: word by word, the words exactly as in the Chumash: the model (Haiku above all) sometimes cut off a prefix (ו, מ,
// כ…) or made a maqaf its own piece "(linking)". Each piece is now put back onto the text's own words: a word is what
// stands between spaces (a maqaf stays at the end of the word before it); pieces that make up one word are joined, their
// meanings with them. If the pieces don't spell the text, they're left as they came.
const letters = (x: string) => x.replace(/[^\u05D0-\u05EA]/g, '');
function asWords(text: string, pieces: { he: string; tr: string }[]) {
  const words = text.split(/\s+/).filter(Boolean).flatMap((t) => t.split(/(?<=\u05BE)/)).filter((w) => letters(w));
  const out: { he: string; tr: string }[] = [];
  let i = 0;
  for (const w of words) {
    const need = letters(w); let got = ''; const trs: string[] = [];
    while (got.length < need.length && i < pieces.length) {
      const b = letters(pieces[i].he), t = pieces[i].tr.trim();
      got += b; if (b && t) trs.push(t);
      i++;
    }
    if (got !== need) return pieces;
    out.push({ he: w, tr: trs.join(' ') });
  }
  while (i < pieces.length) { if (letters(pieces[i].he)) return pieces; i++; }
  return out.length ? out : pieces;
}

const UNIT: Record<string, string> = {
  word: 'word by word: every word alone exactly as written between the spaces (a prefix stays with its word: ו ה ב ל מ ש כ ד, never a piece of its own; a maqaf stays on the word before it, never a piece of its own), each with its meaning in this context',
  phrase: 'phrase by phrase: natural meaning units of 2 to 6 words, each with its meaning',
  line: 'the whole line as one piece, with its translation',
};
export async function POST(req: NextRequest) {
  const { ref, n, he, en, unit, lang, quick, mid } = await req.json().catch(() => ({}));
  const u = UNIT[unit] ? String(unit) : 'phrase', l = LANGS[lang] ? String(lang) : 'en';
  const text = String(he ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (!ref || !n || !text) return NextResponse.json({ error: 'Nothing to translate.' }, { status: 400 });
  try {
    // Nov 29: Quick = his provider's light model (Claude Haiku 5.5 / GPT-6 Luna), about 1/20 the price; kept apart.
    // Dec 2: "mid": the middle model (Claude Sonnet 5.5 / GPT-6 Sol), by his switch for Rashi in Shnayim Mikra (Rashi is
    // terse and abbreviated, where the light model can slip). Off unless he turns it on.
    const rashi = !!mid;
    const out = await keep(`taitch-${u === 'word' ? 'v2' : 'v1'}-${rashi ? 'm-' : quick ? 'q-' : ''}${u}-${l}`, `${ref}:${n}`, async () => {
      await needCredit();
      const prov = (await getSettings()).provider;
      const model = rashi ? MODELS[prov].middle : quick ? MODELS[prov].basic : await keptModel();
      const system = `You are a melamed giving taitch: the plain translation of a holy text, piece by piece, so a learner can read it and understand every word.
Cut the line ${UNIT[u]}. Keep every word of the line exactly as written, in order, with its nikud as given: no word left out, added or changed. Give each piece a short, accurate translation in ${LANGS[l]}: the plain meaning in this context (the way the meforshim understand it, Rashi for Chumash and Gemara), not a commentary. For Aramaic give its meaning, not a transliteration. Names as a yeshiva learner says them. ${en ? 'The library translation below is a guide to the meaning in context.' : ''}
Reply with JSON only: {"pieces": [{"he": "the piece, exactly as in the line", "tr": "its translation"}]}`;
      const r = await runKept({ model: model.id, system, history: [{ role: 'user', content: `${ref}, line ${n}\n\n${text.slice(0, 4000)}${en ? `\n\nLibrary translation: ${String(en).replace(/<[^>]+>/g, '').slice(0, 3000)}` : ''}` }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: u === 'word' ? 7000 : 4000 });
      await logCost({ sessionId: null, kind: 'taitch', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
      const j = parseAiJson<{ pieces?: { he?: string; tr?: string }[] }>(r.text, '{');
      const pieces = (j.pieces ?? []).map((p) => ({ he: String(p.he ?? '').trim(), tr: String(p.tr ?? '').trim() })).filter((p) => p.he);
      if (!pieces.length) throw new Error('The translation didn’t come back. Try again.');
      return { pieces };
    }, (x) => !x.pieces.length);
    return NextResponse.json(u === 'word' ? { ...out, pieces: asWords(text, out.pieces) } : out); // Dec 2: the text's own words
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
