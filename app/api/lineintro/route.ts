import { NextRequest, NextResponse } from 'next/server';
import { costUsd } from '@/lib/config';
import { approvedList, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { sectionText } from '@/lib/guideText';
import { clipWords } from '@/lib/clip';
import { parseAiJson } from '@/lib/aiLang';
import { keep } from '@/lib/keep';
import { needCredit } from '@/lib/credits';
import { keptModel, runKept } from '@/lib/keptModel';

export const runtime = 'nodejs';
export const maxDuration = 120;

// "Intro" (Dec 21): the written twin of the voice's Big picture first: before every line, a sentence or two on where we
// are and what's coming up, then the line itself. Basic and simple, always in plain words (the tones of the Steps are
// not used here). The whole amud or perek is made in one go and kept, so it is paid for once.
const PROMPT = `You are a chavrusa learning a section of a sefer with the learner. Before EACH line you give him a very short, simple intro, so that he always knows the big picture and what's coming up before he reads the words.
For each line write ONE or TWO short sentences, at most 35 words in all:
- where we are: what is being discussed at this point (only as much as he needs; don't repeat what the intro before it already said);
- what's coming up in this line: a question, an answer, a proof, a new opinion, a case, a story, the next halacha or pasuk, and what it is about;
- only where the line begins a new move (a new question, answer, proof, rejection or opinion): in a few more words, why it matters (what the difficulty is, what it would prove). For such a line you may use up to 45 words.
Basic and simple: everyday words, the way you'd say it to a friend across the table. If the line uses a term or brings in a person he needs to know in order to follow, say it in a few words.
It is an intro, not a translation and not an explanation: don't translate the line, don't go phrase by phrase, and don't tell him the answer before he reads it. Say only what the text and its standard meforshim support. The first line's intro says what the whole section is dealing with (if it begins in the middle of a discussion, where that is picking up from).
Use yeshivish Ashkenazi transliteration for names and terms (Shabbos, Rav Yehudah, Tosafos), say Hashem for G-d's Name. No line numbers, no headings, no markdown, and don't begin with a label such as "Intro:".
Reply with JSON only, no other words, one entry for every line you are asked for, in order: [{"line": 1, "intro": "..."}, ...]`;

type LineIntro = { line: number; intro: string };
const AT_ONCE = 30; // a long perek is written in parts, side by side, so none of it is cut off

async function makeIntros(ref: string): Promise<{ intros: LineIntro[] }> {
  await needCredit(); // credits on and none left: nothing new is made (what was made before still opens)
  const s = await getText(ref, await approvedList());
  if (!s.verdict.allowed || !s.he.length) return { intros: [] };
  const model = await keptModel();
  const text = sectionText(s.he, s.en, 40000);
  const got = new Map<number, string>();
  const write = async (lines: number[]) => {
    const which = lines.length === s.he.length ? 'every line' : `these lines only: ${lines.join(', ')}`;
    const r = await runKept({
      lang: true, model: model.id, system: PROMPT, maxTokens: 6000, history: [{ role: 'user', content: `${s.ref}\n\n${text}\n\nWrite the intro for ${which}.` }],
      tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1,
    });
    await logCost({ sessionId: null, kind: 'line-intro', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
    const ask = new Set(lines);
    for (const x of parseAiJson<LineIntro[]>(r.text, '[')) {
      const n = Number(x?.line), t = typeof x?.intro === 'string' ? x.intro.replace(/\*\*|__/g, '').replace(/^\s*intro\s*[:—–-]\s*/i, '').trim() : '';
      if (ask.has(n) && t) got.set(n, clipWords(t, 700));
    }
  };
  const inParts = async (lines: number[]) => {
    const parts: number[][] = [];
    for (let i = 0; i < lines.length; i += AT_ONCE) parts.push(lines.slice(i, i + AT_ONCE));
    return Promise.allSettled(parts.map(write));
  };
  const all = s.he.map((h, i) => (h.trim() ? i + 1 : 0)).filter(Boolean);
  const first = await inParts(all);
  const missed = all.filter((n) => !got.has(n));
  if (missed.length && got.size) await inParts(missed); // a part that didn't come back is asked for once more
  if (all.some((n) => !got.has(n))) { // not kept with holes in it: tried again next time
    const why = first.find((x): x is PromiseRejectedResult => x.status === 'rejected');
    throw new Error((why?.reason as Error | undefined)?.message ?? 'The intros did not all come back.');
  }
  return { intros: all.map((n) => ({ line: n, intro: got.get(n)! })) };
}

// GET ?ref=Yoma 6b → { intros: [{ line, intro }] }
export async function GET(req: NextRequest) {
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '').replace(/:\d+(-\d+)?$/, '');
  if (!ref || / on /i.test(ref)) return NextResponse.json({ intros: [] });
  try { return NextResponse.json(await keep('line-intro-v1', ref, () => makeIntros(ref), (x) => !x.intros.length)); }
  catch (e) { return NextResponse.json({ intros: [], error: (e as Error).message }); }
}
