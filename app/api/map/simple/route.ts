import { NextRequest, NextResponse } from 'next/server';
import { costUsd } from '@/lib/config';
import { logCost } from '@/lib/db';
import { keep } from '@/lib/keep';
import { keptModel, runKept } from '@/lib/keptModel';
import { needCredit } from '@/lib/credits';
import { parseAiJson } from '@/lib/aiLang';

export const runtime = 'nodejs';
export const maxDuration = 90;

// Nov 29: the sugya chart, simple: a short flowchart for each topic (the topic in a box on top, then the kashya in an
// oval, the answer in a box, and so on, joined by lines), made from the full chart (POSTed by the page) once and kept.
const PROMPT = `You make a SIMPLE flowchart of a sugya from its full chart, for a learner who wants the shape at a glance.
For each topic: the topic in at most 6 words, then the main moves only, in order, at most 7: merge or drop the small ones (side remarks, a reason that only explains, repeats). Each move in at most 8 plain words (who, and what: "Abaye: a kashya from the Mishnah", "Answer: it's a different case", "Rejected: the braisa says otherwise", "Halacha: like Rava"). Keep each move's line number from the chart.
kind is one of: "kashya" (a question or challenge), "answer", "rejected" (an answer or proof pushed off), "proof", "says" (a statement, a Mishnah, an opinion), "machlokes" (a dispute), "halacha" (the conclusion or ruling).
Reply with JSON only: {"topics": [{"title": "…", "line": n, "nodes": [{"kind": "kashya", "text": "…", "line": n}]}]}`;
export async function POST(req: NextRequest) {
  const { ref, chart } = await req.json().catch(() => ({}));
  if (!ref || !chart?.topics?.length) return NextResponse.json({ error: 'No chart to simplify.' }, { status: 400 });
  try {
    const out = await keep('map-simple-v1', String(ref), async () => {
      await needCredit();
      const model = await keptModel();
      const r = await runKept({ lang: true, model: model.id, system: PROMPT, history: [{ role: 'user', content: `${ref}\n\n${JSON.stringify(chart).slice(0, 30000)}` }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 4000 });
      await logCost({ sessionId: null, kind: 'map-simple', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
      const j = parseAiJson<{ topics?: { title?: string; line?: number; nodes?: { kind?: string; text?: string; line?: number }[] }[] }>(r.text, '{');
      const topics = (j.topics ?? []).map((t) => ({ title: String(t.title ?? '').trim(), line: Number(t.line) || 1, nodes: (t.nodes ?? []).map((x) => ({ kind: String(x.kind ?? 'says'), text: String(x.text ?? '').trim(), line: Number(x.line) || Number(t.line) || 1 })).filter((x) => x.text) })).filter((t) => t.nodes.length || t.title);
      if (!topics.length) throw new Error('The simple chart didn’t come back. Try again.');
      return { topics };
    }, (x) => !x.topics.length);
    return NextResponse.json(out);
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
