import { NextRequest, NextResponse } from 'next/server';
import { costUsd } from '@/lib/config';
import { logCost } from '@/lib/db';
import { needCredit } from '@/lib/credits';
import { keptModel, runKept } from '@/lib/keptModel';
import { nameNow } from '@/lib/tone';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Dec 1: 🤔 Think first: the learner tried to answer a question himself (a kashya in the Gemara, or a question in a
// meforesh's steps) before looking. The chavrusa answers his try warmly and briefly, measured against the real answer,
// without lecturing; then he looks. Not kept: each try is his own.
const PROMPT = `You are a warm, encouraging chavrusa. The learner was asked a question from the text (a kashya in the Gemara, or a question in a meforesh) and tried to answer it himself before looking. You get the question, the text's own answer, and his try.
Reply in 2 or 3 short sentences (at most 60 words): first what he got right or what's good in his thinking (be specific; if it's a real alternative answer, say so); then, gently, the key thing the text's answer adds or does differently, without fully giving it away; end by inviting him to look at the answer. If his try is empty or off, still encourage and give a small hint. Plain English; learning terms in Hebrew letters. No headings or markdown.`;

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as { ref?: string; question?: string; answer?: string; mine?: string };
  const question = String(b.question ?? '').slice(0, 2500), answer = String(b.answer ?? '').slice(0, 3000), mine = String(b.mine ?? '').trim().slice(0, 1200);
  if (!question || !mine) return NextResponse.json({ error: 'A question and his answer are needed.' }, { status: 400 });
  try {
    await needCredit();
    const model = await keptModel();
    const content = `WHERE: ${String(b.ref ?? '').slice(0, 160)}\n\nTHE QUESTION:\n${question}\n\nTHE TEXT'S ANSWER:\n${answer || '(not given; judge his try on its own merits)'}\n\nHIS TRY:\n${mine}`;
    const r = await runKept({ lang: true, model: model.id, system: PROMPT + (await nameNow()), history: [{ role: 'user', content }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 400 });
    await logCost({ sessionId: null, kind: 'thinkfirst', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
    return NextResponse.json({ text: r.text.trim() });
  } catch (e) { return NextResponse.json({ error: (e as Error).message || 'Couldn’t look at it just now.' }, { status: 502 }); }
}
