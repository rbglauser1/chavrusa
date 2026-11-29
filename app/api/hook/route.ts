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
const QUESTION = `You are a sharp, friendly chavrusa, and the learner is distracted tonight: give him ONE sharp Torah question that gets him thinking, the way a good riddle or puzzle does. It can be a Torah riddle ("How can a person… ?", "When is… ?"), a logic puzzle built on a din, a sharp sevara question ("Why should it matter whether…?"), a paradox in the sugya, or a case where both sides sound right. Build it from the lines starting at the one marked when they have a good one (then give that line); otherwise from anything in Torah a yeshiva learner knows (then line is null). It must be answerable by thinking, have a real answer or line of reasoning, and stay exact to the sources. At most 50 words. Don't hint at the answer.
${RULES}
Reply with JSON only: {"q": "the question", "line": the line in this text where it is taken up, or null}`;
const REPLY = `You are a sharp, friendly chavrusa. The learner answered a sharp Torah question in a sentence or two. In 2 to 4 short sentences: say honestly how close he got and what was sharp in his thinking, give the answer or the key sevara clearly, with its source in a word (the Gemara here, Rashi, a pasuk), and end with a short hook into tonight's learning. ${RULES}`;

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

// Nov 28: 🧠 Get me thinking: a sharp question that isn't about Torah at all (logic, a lateral-thinking riddle, a
// what-would-you-do, an estimate), to wake the mind up; he answers, the chavrusa answers back. New each time.
const SHARP = `You are a sharp, friendly chavrusa warming up the learner's mind before he learns. Give him ONE sharp question that is NOT about Torah or Judaism and gets him thinking: a logic puzzle, a lateral-thinking riddle, a clever what-would-you-do, a "how would you figure out…" estimate, or a paradox. It must have a satisfying answer or a real line of reasoning, be answerable by thinking (no special knowledge), and be clean and respectful. Vary the kind from time to time. At most 50 words. Don't hint at the answer.
Reply with JSON only: {"q": "the question", "kind": "riddle|logic|dilemma|estimate|paradox"}`;
const SHARP_REPLY = `You are a sharp, friendly chavrusa. The learner answered a thinking question (not about Torah). In 2 to 4 short sentences: say honestly how close he got and what was sharp in his thinking, give the answer or the key insight clearly, and end with one short line that turns him toward tonight's learning ("Now bring that sharpness to the Gemara."). Clean, warm, no lecturing.`;

// GET ?kind=story|question&ref=Kiddushin 9b&line=3
export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get('kind');
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '').replace(/:\d+$/, '');
  const n = Math.max(1, Number(req.nextUrl.searchParams.get('line') ?? 1) || 1);
  if (kind === 'sharp') {
    try {
      await needCredit();
      const t = await toneNow();
      const tone = t.custom ? `\n\n${customBlock(t.custom, 'the question')}` : '';
      const seen = String(req.nextUrl.searchParams.get('seen') ?? '').slice(0, 1500);
      const j = await ask(SHARP + tone, `Give me tonight's question.${seen ? ` Not one of these, nor like them: ${seen}` : ''} (Random seed: ${Math.random().toString(36).slice(2, 8)})`, 'hook-sharp');
      const q = String(j.q ?? '').trim();
      return q.length > 15 ? NextResponse.json({ q }) : NextResponse.json({ error: 'The question didn’t come back. Try again.' }, { status: 500 });
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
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
    // Nov 28: a sharp Torah question, new each time (Another one), not the same one kept for the place.
    const seen = String(req.nextUrl.searchParams.get('seen') ?? '').slice(0, 1500);
    const l = await lines(ref, n);
    if (!l) return NextResponse.json({ error: 'This text can’t be opened here.' }, { status: 400 });
    const j = await ask(QUESTION + tone, `${l.ref}, starting at line ${l.from}\n\n${l.text.slice(0, 20000)}${seen ? `\n\nNot one of these, nor like them: ${seen}` : ''}\n(Random seed: ${Math.random().toString(36).slice(2, 8)})`, 'hook-question');
    const q = String(j.q ?? '').trim();
    if (q.length < 20) return NextResponse.json({ error: 'The question didn’t come back. Try again.' }, { status: 500 });
    const out = { q, line: Number(j.line) || null };
    return NextResponse.json(out);
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}

// POST { ref, line, q, his } → { text }: the chavrusa's answer to his one sentence.
export async function POST(req: NextRequest) {
  const { ref, line, q, his } = await req.json().catch(() => ({}));
  if (q && !ref && String(his ?? '').trim()) { // 🧠 Get me thinking: his answer to the sharp question
    try {
      const t = await toneNow();
      const tone = t.custom ? `\n\n${customBlock(t.custom, 'your reply')}` : '';
      const j = await ask(SHARP_REPLY + tone + (await nameNow()), `The question: ${q}\nHis answer: ${String(his).slice(0, 600)}`, 'hook-sharp-reply', false);
      return NextResponse.json({ text: String(j.text ?? '') });
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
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
