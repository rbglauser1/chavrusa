import { NextRequest, NextResponse } from 'next/server';
import { MODELS, costUsd } from '@/lib/config';
import { approvedList, getSettings, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { stripNikud } from '@/lib/hebrew';
import { parseAiJson } from '@/lib/aiLang';
import { keep } from '@/lib/keep';
import { needCredit } from '@/lib/credits';
import { runKept } from '@/lib/keptModel';
import { heSentences } from '@/lib/interlinear';

// Dec 20: Script view: the Gemara (or Mishnah) laid out like a play, each speaker's name at the side in his own color.
// The AI (Haiku) only says WHO says each sentence (and how many of its first words just say who speaks, "אמר רב",
// shown gray). The sentences are cut here, by the same rule as everywhere in the app, so the text itself can never
// change. Once per amud, kept for everyone.
export const maxDuration = 120;

const SYSTEM = `You mark who is speaking in a page of Talmud or Mishnah, for a learner who sees it laid out like the script of a play.
You get the numbered sentences of the page (with the English of each line to help). For EACH sentence give:
- "he": who says it, in Hebrew letters as the text names him (רב, אביי, רבא, רבי יהושע בן לוי, רב כהנא ורב אסי, תנא קמא, רבי מאיר). Use "גמרא" for the anonymous voice of the Gemara (its questions, answers and connecting words), "ברייתא" for a quoted baraita (תנו רבנן, תניא), "משנה" for the words of a Mishnah quoted in the Gemara. In a Mishnah the unnamed first opinion is "תנא קמא".
- "en": the same name as a yeshiva learner says it in English (Rav, Abaye, Rava, Rabbi Yehoshua ben Levi, the Gemara, a baraita).
- "role": a few English words, only when it helps: "asks Rav", "answers", "objects", "brings a proof", "in Rebbi's name", "another version"; else "".
- "intro": how many of the sentence's FIRST words only say who is speaking (אמר רב = 2; אמרו ליה רב כהנא ורב אסי לרב = 7; תא שמע = 0, since that is the Gemara's own words). 0 if none.
The person who SAYS the words is the speaker, not the one who is quoted or asked. A sentence that quotes a pasuk is said by whoever brings it. Keep the same spelling for the same person every time.
Reply with JSON only, one row per sentence, in order: {"s": [["3.1", "רב", "Rav", "", 2], ["3.2", "גמרא", "the Gemara", "asks", 0]]}`;

type Turn = { he: string; en: string; role: string; intro: number };

async function make(ref: string): Promise<{ lines: Record<number, Turn[]> }> {
  if (/ on /i.test(ref) || !/^(Mishnah |[A-Z][a-z]+ \d+[ab]\b|[A-Z][a-z]+ [A-Z][a-z]+ \d+[ab]\b)/.test(ref)) return { lines: {} };
  const s = await getText(ref, await approvedList());
  if (!s.verdict.allowed || !s.he.length) return { lines: {} };
  const sents = s.he.map((he) => heSentences(he));
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  const body = s.he.map((_, i) => `${sents[i].map((x, j) => `${i + 1}.${j + 1}: ${clip(stripNikud(x), 500)}`).join('\n')}${s.en[i] ? `\n   (English of line ${i + 1}: ${clip(s.en[i].replace(/<[^>]+>/g, ''), 600)})` : ''}`).join('\n');
  await needCredit();
  const model = MODELS[(await getSettings()).provider].basic;
  const r = await runKept({ model: model.id, system: SYSTEM, history: [{ role: 'user', content: `${s.ref}\n\n${body.slice(0, 30000)}` }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 8000 });
  await logCost({ sessionId: null, kind: 'script', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
  const lines: Record<number, Turn[]> = {};
  try {
    const d = parseAiJson(r.text, '{') as { s?: unknown };
    for (const row of Array.isArray(d.s) ? d.s : []) {
      if (!Array.isArray(row)) continue;
      const m = String(row[0] ?? '').match(/^(\d+)\.(\d+)$/);
      if (!m) continue;
      const li = Number(m[1]), si = Number(m[2]), list = sents[li - 1];
      if (!list || si < 1 || si > list.length) continue;
      const he = String(row[1] ?? '').replace(/[\u0591-\u05C7]/g, '').trim().slice(0, 40);
      const en = String(row[2] ?? '').trim().slice(0, 50);
      if (!he && !en) continue;
      const nWords = list[si - 1].split(/\s+/).filter(Boolean).length;
      const intro = Math.max(0, Math.min(Math.floor(Number(row[4]) || 0), nWords - 1, 10));
      (lines[li] ??= Array.from({ length: list.length }, () => ({ he: '', en: '', role: '', intro: 0 })))[si - 1] = { he: he || en, en: en || he, role: String(row[3] ?? '').trim().slice(0, 30), intro };
    }
  } catch { /* below */ }
  if (!Object.keys(lines).length) throw new Error('The speakers did not come back in the right form.'); // not kept: tried again
  // A sentence left out is said by the one before it.
  let prev: Turn | null = null;
  for (let li = 1; li <= sents.length; li++) {
    const arr = lines[li];
    if (!arr) continue;
    arr.forEach((x, j) => { if (!x.he) arr[j] = prev ? { ...prev, role: '', intro: 0 } : { he: 'גמרא', en: 'the Gemara', role: '', intro: 0 }; prev = arr[j]; });
  }
  return { lines };
}

export async function GET(req: NextRequest) {
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '');
  if (!ref) return NextResponse.json({ lines: {} });
  try { return NextResponse.json(await keep('script-v1', ref, () => make(ref), (x) => !Object.keys(x.lines).length)); }
  catch (e) { return NextResponse.json({ lines: {}, error: (e as Error).message }); }
}
