import { NextRequest, NextResponse } from 'next/server';
import { costUsd } from '@/lib/config';
import { approvedList, getSettings, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { stripNikud } from '@/lib/hebrew';
import { keep } from '@/lib/keep';
import { keptModel, runKept } from '@/lib/keptModel';
import { needCredit } from '@/lib/credits';

export const runtime = 'nodejs';
export const maxDuration = 120;

// The Big picture of one line, for the ear: what the discussion is about, what this line is doing in it, and where it is
// going. Written once per line and kept (lib/keep).
const PROMPT = (nusach: string) => `You are a chavrusa. In a few spoken sentences, give the learner the big picture of the one line he is on: what the sugya here is about, what this line is doing in it (asking, answering, proving, bringing a new opinion…), and where the discussion is going next. Only the big picture: no word-by-word translation, no meforshim, no tangents.
Write for the ear: 60 to 110 words, short clear sentences, plain warm spoken English, say "we" and "the Gemara". No headings, lists, brackets, line numbers, references or symbols. No Hebrew letters at all: learning terms and names in English letters, spelled as said in ${nusach === 'sephardi' ? 'Sephardi pronunciation (Shabbat, Tosafot)' : 'an American yeshivish Ashkenazi pronunciation (Shabbos, Tosafos)'}. Call God "Hashem". Begin right in; no greeting, no sign-off.`;

async function makeText(base: string, n: number, nusach: string): Promise<{ text: string }> {
  await needCredit();
  const approved = await approvedList();
  const s = await getText(base, approved);
  if (!s.verdict.allowed || !s.he[n - 1]) return { text: '' };
  const clip = (t: string, k: number) => (t.length > k ? `${t.slice(0, k)}…` : t);
  const lines = s.he.map((he, i) => `[${i + 1}]${i + 1 === n ? ' ← THE LINE HE IS ON' : ''} ${clip(stripNikud(he), 500)}${s.en[i] ? `\n    ${clip(s.en[i], 500)}` : ''}`).join('\n');
  const model = await keptModel();
  const r = await runKept({ model: model.id, system: PROMPT(nusach), history: [{ role: 'user', content: `${s.ref}, line ${n}\n\n${lines.slice(0, 20000)}` }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1 });
  await logCost({ sessionId: null, kind: 'bigpicture-text', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
  const text = r.text.replace(/^#+.*$/gm, '').replace(/\*\*|__|[\[\]()]/g, '').replace(/[א-ת֑-ׇ]+/g, '').replace(/\s+/g, ' ').trim();
  if (text.length < 120) throw new Error('The big picture did not come back.'); // not kept: tried again
  return { text: text.slice(0, 1200) };
}

// GET ?ref=Yoma 6b:3 → { text }: what the live voice says before it reads the line (Settings → Learning style → Big
// picture first). Dec 22: the only one left: the written Big picture and its 🔊 were nearly the same as 🫧 Simple.
export async function GET(req: NextRequest) {
  const m = String(req.nextUrl.searchParams.get('ref') ?? '').match(/^(.+):(\d+)$/);
  if (!m || / on /i.test(m[1]) || /^Mine /.test(m[1])) return NextResponse.json({ error: 'Nothing to say here.' }, { status: 400 });
  try {
    const nusach = (await getSettings()).nusach === 'sephardi' ? 'sephardi' : 'ashkenaz';
    return NextResponse.json(await keep(`bigpicture-v1-${nusach}`, `${m[1]}:${m[2]}`, () => makeText(m[1], Number(m[2]), nusach), (x) => !x.text));
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
