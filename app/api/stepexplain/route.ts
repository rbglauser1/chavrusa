import { NextRequest, NextResponse } from 'next/server';
import { costUsd } from '@/lib/config';
import { approvedList, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { stripNikud } from '@/lib/hebrew';
import { keep } from '@/lib/keep';
import { needCredit } from '@/lib/credits';
import { keptModel, runKept } from '@/lib/keptModel';
import { nameNow } from '@/lib/tone';

export const runtime = 'nodejs';
export const maxDuration = 90;

// Nov 30: ✦ Explain on one step of a meforesh broken into its steps (Tosafos and the rest): what this step says and
// why, more fully than its one line: what is bothering him, what he means, how it fits the steps before and after.
// Kept per step (the first explanation is the same for everyone). Then he can ask about it: each question is answered
// from the same text, with what was said before; questions are his own and not kept.
const EXPLAIN = `You are a chavrusa helping a learner understand ONE step of a meforesh (Tosafos, Rashi, Ramban, Rashba…), which has been divided into its steps (a short piece, like most of Rashi, is one step: then explain the whole piece).
You get the line of the text it is on, then all the steps (label, the Hebrew, one line of English), with the step to explain marked >>> <<<.
Explain that step clearly and fully, the way a good chavrusa would across the table: what exactly it says (taitch the key words), what is bothering the meforesh or what he is adding, why it matters here, and how it connects to the step before it and leads to the next. If it quotes or refers to another Gemara or source, say what that source says, as far as the text shows it.
About 70 to 130 words, in 2 or 3 short paragraphs. Plain, clear English; learning terms a yeshiva learner knows, and the words of the text, in Hebrew letters (קושיא, גזירה שוה). Never invent a source, a name or an opinion that is not in what you were given; if something can't be known from it, say so. No headings, no markdown.`;
const ASK = `You are a chavrusa learning ONE step of a meforesh with the learner, in a written chat. You get the line of the text, all the steps with the one you are on marked >>> <<<, your explanation of it, and the conversation so far. Answer his question about this step clearly and briefly (about 30 to 70 words), like a chavrusa across the table. Plain English; learning terms and the text's words in Hebrew letters. Only what the text supports; if you are not sure, say so. No headings, no markdown.`;

type Step = { label: string; he: string; en: string };
type Body = { ref?: string; steps?: Step[]; k?: number; q?: string; explain?: string; history?: { q: string; a: string }[] };

async function context(ref: string, steps: Step[], k: number): Promise<string> {
  let on = '';
  const m = ref.match(/ on (.+?):(\d+)(?::[\d-]+)?$/i);
  if (m) try {
    const b = await getText(m[1], await approvedList());
    const n = Number(m[2]);
    if (b.verdict.allowed && b.he[n - 1]) on = `The line it is on (${b.ref}:${n}):\n${stripNikud(b.he[n - 1]).slice(0, 900)}${b.en[n - 1] ? `\n${b.en[n - 1].slice(0, 900)}` : ''}\n\n`;
  } catch { /* optional */ }
  const list = steps.map((s, i) => `${i === k ? '>>> ' : ''}[${i + 1}] ${s.label}: ${s.he}${s.en ? `\n    (${s.en})` : ''}${i === k ? ' <<<' : ''}`).join('\n');
  return `${on}The meforesh (${ref}), in its steps:\n${list}`;
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as Body;
  const ref = String(b.ref ?? '').slice(0, 200);
  const steps = (Array.isArray(b.steps) ? b.steps : []).slice(0, 40).map((s) => ({ label: String(s?.label ?? '').slice(0, 30), he: String(s?.he ?? '').slice(0, 1500), en: String(s?.en ?? '').slice(0, 500) }));
  const k = Math.round(Number(b.k));
  if (!ref || !steps[k]) return NextResponse.json({ error: 'A step is needed.' }, { status: 400 });
  try {
    const run = async (system: string, content: string, maxTokens: number) => {
      await needCredit();
      const model = await keptModel();
      const r = await runKept({ lang: true, model: model.id, system: system + (await nameNow()), history: [{ role: 'user', content: content.slice(-20000) }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens });
      await logCost({ sessionId: null, kind: 'stepexplain', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
      const t = r.text.trim();
      if (!t) throw new Error('The explanation did not come back.');
      return t;
    };
    const q = String(b.q ?? '').trim().slice(0, 600);
    if (!q) {
      const out = await keep('stepexplain-v1', `${ref}#${k}#${steps[k].he.slice(0, 80)}`, async () => ({ text: await run(EXPLAIN, await context(ref, steps, k), 900) }), (x) => !x.text);
      return NextResponse.json(out);
    }
    const hist = (Array.isArray(b.history) ? b.history : []).slice(-6).map((h) => `He asked: ${String(h.q).slice(0, 600)}\nYou answered: ${String(h.a).slice(0, 900)}`).join('\n\n');
    const text = await run(ASK, `${await context(ref, steps, k)}\n\nYour explanation of the step:\n${String(b.explain ?? '').slice(0, 2000)}\n\n${hist ? `${hist}\n\n` : ''}His question now: ${q}`, 600);
    return NextResponse.json({ text });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || 'Couldn’t explain it just now.' }, { status: 502 });
  }
}
