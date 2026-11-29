import { NextRequest, NextResponse } from 'next/server';
import { costUsd } from '@/lib/config';
import { approvedList, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { stripNikud } from '@/lib/hebrew';
import { keep } from '@/lib/keep';
import { keptModel, runKept } from '@/lib/keptModel';
import { needCredit } from '@/lib/credits';
import { parseAiJson } from '@/lib/aiLang';
import { customBlock, nameNow, toneNow } from '@/lib/tone';

export const runtime = 'nodejs';
export const maxDuration = 120;

// Nov 28: ways in for a night he doesn't feel like learning (Home → How are you feeling?):
// - Story mode (Tired): the next piece of the sugya told as a scene, ending on the open question; then "now let's see
//   how the Gemara says it" opens the text right there. Kept per place and tone.
// - One-question night (Distracted): one real-life case from the coming lines, answered in a sentence; the chavrusa
//   answers back in a few lines and shows where the Gemara takes it up. The case is kept; the reply is new each time.
const RULES = `Only what the text in front of you and the plain pshat (Rashi) say: never invent a statement, a ruling, a name or a source. Setting the scene (the beis medrash, the marketplace, the field) is fine as long as it is plainly imagery. Derech eretz always.`;
const STORY = `You are a chavrusa, and the learner is tired tonight. Tell him the next piece of this sugya, starting at the line marked, as a short scene that draws him in: 130 to 200 words. Put him in the room: the case, who says what, and what is at stake. Plain, warm, vivid sentences; learning terms as a yeshiva learner says them. Stop at the moment the Gemara's question or challenge lands, and end on it as an open question: do not give the answer.
${RULES}
Reply with JSON only: {"story": "…", "line": the number of the line where the Gemara's own words of that question or challenge are}`;
const QUESTION = `You are a chavrusa, and the learner is distracted tonight: give him ONE question to think about, nothing more. From the lines starting at the one marked, pick the moment that makes the best real-life case, and put it as a short case from everyday life that anyone can answer in a sentence without having learned it ("You find a wallet with a name inside, in the street…"), then the question. At most 45 words, no Hebrew needed, and don't hint at the answer.
${RULES}
Reply with JSON only: {"q": "the case and the question", "line": the number of the line where the Gemara takes this up}`;
const REPLY = `You are a chavrusa. The learner answered tonight's one question in a sentence. In 2 to 4 short sentences: react honestly and warmly (what is right in his instinct, what he is missing), then say which way the Gemara goes on it, or how it begins to deal with it, in one line, and end with a short hook to look inside. ${RULES}`;

async function lines(ref: string, n: number) {
  await needCredit();
  const s = await getText(ref, await approvedList());
  if (!s.verdict.allowed || !s.he.length) return null;
  const clip = (t: string, k: number) => (t.length > k ? `${t.slice(0, k)}…` : t);
  const from = Math.max(1, Math.min(n, s.he.length));
  return { ref: s.ref, from, text: s.he.map((he, i) => (i + 1 < from - 2 || i + 1 > from + 16 ? '' : `[${i + 1}]${i + 1 === from ? ' ← START HERE' : ''} ${clip(stripNikud(he), 500)}${s.en[i] ? `\n    ${clip(s.en[i], 500)}` : ''}`)).filter(Boolean).join('\n') };
}
async function ask(system: string, user: string, kind: string, json = true) {
  const model = await keptModel();
  const r = await runKept({ lang: true, model: model.id, system, history: [{ role: 'user', content: user }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1 });
  await logCost({ sessionId: null, kind, provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
  return json ? parseAiJson<Record<string, unknown>>(r.text, '{') : { text: r.text.replace(/\*\*|__/g, '').trim() };
}

// GET ?kind=story|question&ref=Kiddushin 9b&line=3
export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get('kind');
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '').replace(/:\d+$/, '');
  const n = Math.max(1, Number(req.nextUrl.searchParams.get('line') ?? 1) || 1);
  if (!ref || / on /i.test(ref) || /^Mine /.test(ref) || (kind !== 'story' && kind !== 'question')) return NextResponse.json({ error: 'Nothing to do here.' }, { status: 400 });
  try {
    const t = await toneNow();
    const tone = t.custom ? `\n\n${customBlock(t.custom, kind === 'story' ? 'the story' : 'the question')}` : '';
    if (kind === 'story') {
      const out = await keep(`hook-story-v1-${t.tag}`, `${ref}:${n}`, async () => {
        const l = await lines(ref, n); if (!l) return { story: '', line: n };
        const j = await ask(STORY + tone, `${l.ref}, starting at line ${l.from}\n\n${l.text.slice(0, 20000)}`, 'hook-story');
        const story = String(j.story ?? '').trim();
        if (story.length < 200) throw new Error('The story didn’t come back. Try again.');
        return { story, line: Number(j.line) || l.from };
      }, (x) => !x.story);
      return NextResponse.json(out);
    }
    const out = await keep(`hook-q-v1-${t.tag}`, `${ref}:${n}`, async () => {
      const l = await lines(ref, n); if (!l) return { q: '', line: n };
      const j = await ask(QUESTION + tone, `${l.ref}, starting at line ${l.from}\n\n${l.text.slice(0, 20000)}`, 'hook-question');
      const q = String(j.q ?? '').trim();
      if (q.length < 30) throw new Error('The question didn’t come back. Try again.');
      return { q, line: Number(j.line) || l.from };
    }, (x) => !x.q);
    return NextResponse.json(out);
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}

// POST { ref, line, q, his } → { text }: the chavrusa's answer to his one sentence.
export async function POST(req: NextRequest) {
  const { ref, line, q, his } = await req.json().catch(() => ({}));
  if (!ref || !q || !String(his ?? '').trim()) return NextResponse.json({ error: 'Say what you think first.' }, { status: 400 });
  try {
    const l = await lines(String(ref).replace(/:\d+$/, ''), Number(line) || 1);
    if (!l) return NextResponse.json({ error: 'This text can’t be opened here.' }, { status: 400 });
    const t = await toneNow();
    const tone = t.custom ? `\n\n${customBlock(t.custom, 'your reply')}` : '';
    const j = await ask(REPLY + tone + (await nameNow()), `The question: ${q}\nHis answer: ${String(his).slice(0, 600)}\n\nThe text (${l.ref}):\n${l.text.slice(0, 16000)}`, 'hook-reply', false);
    return NextResponse.json({ text: String(j.text ?? '') });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
