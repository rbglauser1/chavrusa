import { NextRequest, NextResponse } from 'next/server';
import { costUsd } from '@/lib/config';
import { approvedList, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { stripNikud } from '@/lib/hebrew';
import { keep } from '@/lib/keep';
import { needCredit } from '@/lib/credits';
import { keptModel, runKept } from '@/lib/keptModel';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Nov 30: "Catch me up": for someone coming back to a Gemara (or Mishnah, or any sefer) after days away, who doesn't
// remember what's been going on. Longer than "Where was I?": what the sugya is about, its steps so far in order, where
// he stopped, what comes next, and one question to get him going. Made from the real text only; kept per line.
const PROMPT = `A learner is coming back to his learning after some days away and doesn't remember what was going on. You get the text with numbered lines (sometimes the end of the page before it too); he stopped at the line marked >>> <<<.
Answer in JSON only, exactly this shape:
{"topic": "...", "sofar": ["...", "..."], "stopped": "...", "next": "...", "ask": "..."}
- "topic": ONE plain sentence: what this sugya (or section) is about, the question it is working on.
- "sofar": 3 to 6 short steps, in order, from where this sugya truly begins (if it began on the page before, start there, not at the top of this amud) up to and including the marked line. Each step at most 20 words, saying who says what (the Mishnah teaches…, the Gemara asks…, Rav Huna answers…, a braisa proves…). Only what is in the text you were given.
- "stopped": 1 or 2 sentences: what is on the table at the marked line, so he can pick up right there.
- "next": ONE sentence on what the next line or two will do (a question, an answer, a proof), without giving away the answer.
- "ask": ONE short question (at most 15 words) to get him thinking as he starts again.
Plain, warm, clear English, as a chavrusa would say it (unless the instructions at the end ask for another language). Never invent a source, a name or an opinion that is not in the text.`;

type CatchUp = { topic: string; sofar: string[]; stopped: string; next?: string; ask?: string };

// Nov 30: the Simple one: short, plain and colorful, for anyone who wants it easy: each step a card with its kind
// (a question, an answer, a proof…) and who said it, in a few everyday words.
const SIMPLE = `A learner is coming back to his learning after some days away. Make it EASY and friendly, for someone who wants the simplest version. You get the text with numbered lines (sometimes the end of the page before it too); he stopped at the line marked >>> <<<.
Answer in JSON only, exactly this shape:
{"oneliner": "...", "steps": [{"kind": "question", "who": "...", "text": "..."}], "now": "...", "next": "..."}
- "oneliner": what this whole discussion is about, in at most 14 everyday words, like you'd tell a friend.
- "steps": 3 to 6 steps, in order, from where this discussion truly begins (on the page before, if it began there) up to the marked line. "kind" is one of: "teaches" (a Mishnah, braisa or teaching is stated), "question", "answer", "proof", "pushback" (a proof or idea is rejected), "rule" (a conclusion or halacha). "who": who says it, short ("the Gemara", "Rav Sheshet", "a braisa"). "text": at most 12 simple words. Translate any Hebrew or Aramaic term in plain words.
- "now": ONE short sentence (at most 16 words): what's happening right where he stopped.
- "next": ONE short sentence (at most 14 words) on what comes next, without the answer.
No jokes about the text, no slang, nothing silly about the Torah; just simple and warm. Only what is in the text you were given; never invent a name, source or opinion. Plain English (unless the instructions at the end ask for another language).`;
type Simple = { simple: true; oneliner: string; steps: { kind: string; who: string; text: string }[]; now: string; next?: string };

// The amud before (Yoma 6a → Yoma 5b), for a sugya that began there.
function prevAmud(ref: string): string | null {
  const m = ref.match(/^(.*) (\d+)([ab])$/);
  if (!m) return null;
  if (m[3] === 'b') return `${m[1]} ${m[2]}a`;
  const d = Number(m[2]) - 1;
  return d >= 2 ? `${m[1]} ${d}b` : null;
}

async function make(base: string, n: number, easy = false): Promise<CatchUp | Simple> {
  await needCredit();
  const approved = await approvedList();
  const s = await getText(base, approved);
  if (!s.verdict.allowed || !s.he.length) return { topic: '', sofar: [], stopped: '' };
  const k = Math.min(Math.max(1, n), s.he.length);
  const clip = (t: string, m: number) => (t.length > m ? `${t.slice(0, m)}…` : t);
  const fmt = (he: string[], en: string[], upto: number, mark?: number) => he.slice(0, upto).map((h, i) => {
    const on = mark === i + 1;
    return `[${i + 1}] ${on ? '>>> ' : ''}${clip(stripNikud(h), 500)}${on ? ' <<<' : ''}${en[i] ? `\n    ${clip(en[i], 500)}` : ''}`;
  }).join('\n');
  let before = '';
  // Nov 30: the page before is always given (its last 30 lines), so the steps start where the sugya really begins,
  // even when that is on the amud before (not at the top of this one).
  const pa = prevAmud(base);
  if (pa) {
    const p = await getText(pa, approved).catch(() => null);
    if (p?.verdict.allowed && p.he.length) {
      const from = Math.max(0, p.he.length - 30);
      before = `THE END OF ${p.ref} (the page before; its lines are numbered P…):\n${fmt(p.he.slice(from), p.en.slice(from), 30).replace(/^\[(\d+)\]/gm, (_x, d) => `[P${from + Number(d)}]`)}\n\n`;
    }
  }
  const text = `${before}${s.ref} (he stopped at line ${k}):\n${fmt(s.he, s.en, Math.min(s.he.length, k + 2), k)}`;
  const model = await keptModel();
  const r = await runKept({ lang: true, model: model.id, system: easy ? SIMPLE : PROMPT, history: [{ role: 'user', content: text.slice(-24000) }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 1400 });
  await logCost({ sessionId: null, kind: 'catchup', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
  const raw = r.text.trim();
  const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  const str = (x: unknown, m: number) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, m);
  if (easy) {
    const KINDS = ['teaches', 'question', 'answer', 'proof', 'pushback', 'rule'];
    const steps = (Array.isArray(j.steps) ? j.steps : []).map((x: { kind?: unknown; who?: unknown; text?: unknown }) => ({ kind: KINDS.includes(String(x?.kind)) ? String(x.kind) : 'teaches', who: str(x?.who, 40), text: str(x?.text, 160) })).filter((x: { text: string }) => x.text).slice(0, 7);
    const e: Simple = { simple: true, oneliner: str(j.oneliner, 200), steps, now: str(j.now, 220), next: str(j.next, 200) || undefined };
    if (!e.oneliner && !e.steps.length) throw new Error('The refresher did not come back.');
    return e;
  }
  const out: CatchUp = {
    topic: str(j.topic, 300),
    sofar: Array.isArray(j.sofar) ? j.sofar.map((x: unknown) => str(x, 260)).filter(Boolean).slice(0, 7) : [],
    stopped: str(j.stopped, 400),
    next: str(j.next, 260) || undefined,
    ask: str(j.ask, 160) || undefined,
  };
  if (!out.topic && !out.sofar.length) throw new Error('The refresher did not come back.');
  return out;
}

// GET ?ref=Yoma 6a:7
export async function GET(req: NextRequest) {
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '');
  const m = ref.match(/^(.*?):(\d+)$/);
  if (!m || /^Mine /.test(ref)) return NextResponse.json({ error: 'A line is needed.' }, { status: 400 });
  const easy = req.nextUrl.searchParams.get('simple') === '1';
  try {
    if (easy) return NextResponse.json(await keep('catchup-simple-v2', ref, () => make(m[1], Number(m[2]), true) as Promise<Simple>, (x) => !x.oneliner && !x.steps.length));
    return NextResponse.json(await keep('catchup-v2', ref, () => make(m[1], Number(m[2])) as Promise<CatchUp>, (x) => !x.topic && !x.sofar.length));
  }
  catch (e) { return NextResponse.json({ error: (e as Error).message || 'The refresher couldn’t be made just now.' }, { status: 502 }); }
}
