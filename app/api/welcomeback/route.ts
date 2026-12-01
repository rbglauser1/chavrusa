import { NextRequest, NextResponse } from 'next/server';
import { costUsd } from '@/lib/config';
import { approvedList, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { stripNikud } from '@/lib/hebrew';
import { keep } from '@/lib/keep';
import { needCredit } from '@/lib/credits';
import { keptModel, runKept } from '@/lib/keptModel';
import { parseAiJson } from '@/lib/aiLang';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Dec 1: ✨ Welcome back: when he comes back to an amud he learned before, a card greets him with a headline for
// what's happening at his spot, where the sugya stands, and one gripping question to think about before reading on.
// Made once per spot (amud + line) and kept for everyone, so each spot is paid for once.
const PROMPT = `You are a lively, warm chavrusa greeting the learner as he comes back to this exact place in his learning. You get the lines just before his spot and the lines he is about to learn. Make him excited to dive back in.
Reply with JSON only: {"title": "...", "where": "...", "question": "...", "hint": "..."}
- title: a catchy headline for what's happening right here, at most 8 words, like a chapter title (no quotation marks).
- where: 1 or 2 short sentences, at most 40 words: where we are in the sugya, what was just said and what's at stake now. Vivid, plain words.
- question: one gripping question for him to think about before reading on: the puzzle or problem the text is about to face, at most 25 words. A real question that makes him think, not a quiz on facts.
- hint: a small nudge toward thinking about it, at most 18 words, without giving the answer.
Accuracy comes first: only what these lines actually say; never invent opinions, names, reasons or rulings. Speak of Hashem, the Torah and Chazal with respect. Hebrew and Aramaic words in the Ashkenazi way (Shabbos, Tosafos).`;

export async function GET(req: NextRequest) {
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '').slice(0, 160);
  const line = Math.max(1, Math.min(400, Number(req.nextUrl.searchParams.get('line')) || 1));
  if (!ref || / on /i.test(ref)) return NextResponse.json({ error: 'No place given.' }, { status: 400 });
  try {
    const out = await keep('welcomeback-v1', `${ref}:${line}`, async () => {
      const approved = await approvedList();
      const t = await getText(ref, approved);
      if (!t.verdict.allowed || !t.he.length) return null;
      await needCredit();
      const i = Math.min(line - 1, t.he.length - 1);
      const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s);
      const take = (a: number, b: number) => t.he.slice(Math.max(0, a), b).map((h, k) => {
        const j = Math.max(0, a) + k;
        return `[line ${j + 1}] ${clip(stripNikud(h), 700)}${t.en[j] ? `\n${clip(t.en[j], 700)}` : ''}`;
      }).join('\n');
      const text = `WHERE: ${t.ref}, line ${i + 1}\n\nJUST BEFORE HIS SPOT:\n${take(i - 3, i) || '(the amud begins here)'}\n\nWHAT HE IS ABOUT TO LEARN:\n${take(i, i + 7)}`;
      const model = await keptModel();
      const r = await runKept({ lang: true, model: model.id, system: PROMPT, history: [{ role: 'user', content: text.slice(-20000) }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 500 });
      await logCost({ sessionId: null, kind: 'welcomeback', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
      const d = parseAiJson(r.text, '{') as Record<string, unknown>;
      const s = (k: string, n: number) => String(d?.[k] ?? '').trim().slice(0, n);
      const o = { title: s('title', 90), where: s('where', 320), question: s('question', 240), hint: s('hint', 180) };
      return o.title && o.question ? o : null;
    }, (v) => !v);
    if (!out) return NextResponse.json({ error: 'Nothing to show here.' }, { status: 404 });
    return NextResponse.json(out);
  } catch (e) { return NextResponse.json({ error: (e as Error).message || 'Couldn’t make it just now.' }, { status: 502 }); }
}
