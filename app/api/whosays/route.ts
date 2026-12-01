import { NextRequest, NextResponse } from 'next/server';
import { costUsd } from '@/lib/config';
import { approvedList, logCost } from '@/lib/db';
import { getLinks, getText } from '@/lib/sefaria';
import { stripNikud } from '@/lib/hebrew';
import { keep } from '@/lib/keep';
import { needCredit } from '@/lib/credits';
import { keptModel, runKept } from '@/lib/keptModel';
import { parseAiJson } from '@/lib/aiLang';

export const runtime = 'nodejs';
export const maxDuration = 120;

// Nov 30 / Dec 1: ⚖ Who says what: for one step of a meforesh (or a short piece), do the other meforshim on the same
// line say the same, argue, or speak of something else? Sefaria knows WHO comments on the line (free: GET gives the
// count); whether they agree is the AI's reading, made once per step and kept for everyone. Then, when asked: compare
// and contrast them, and his own questions about them (not kept).
const WHO = `You get one point (a step) of a meforesh on a line of Gemara (or Mishnah, or Chumash), the line itself, and what the OTHER meforshim on that same line say (each with its exact reference).
For each other meforesh that speaks to THIS point, say whether it agrees, argues, or adds something; leave out the ones that discuss something else entirely (list them only by name in "elsewhere").
Reply with JSON only: {"items": [{"who": "Rashba", "ref": "<its exact reference as given>", "stance": "argues" | "agrees" | "adds", "says": "<one or two plain English sentences: what he says on this point and how it differs or matches>", "quote": "<a few of his own Hebrew words that show it, copied exactly>"}], "elsewhere": ["Maharsha", "..."]}
Only what the texts you were given say: never invent a position, a name or a quote; if the texts don't make it clear, say "adds" and explain, or leave it out. Learning terms in Hebrew letters; names in English as a yeshiva learner says them.`;
const COMPARE = `You get one point (a step) of a meforesh on a line, the line itself, and what the other meforshim on that line say. Compare and contrast them on THIS point, the way a good chavrusa lays out a machlokes rishonim: what they all agree on; where exactly they split; what each one's reasoning or source is, as the texts show it; and what practical or conceptual difference comes out of it, if the texts show one. About 120 to 200 words, in short paragraphs, one per idea; name each meforesh as you go. Plain English; learning terms and the texts' words in Hebrew letters. Only what the texts support; never invent. No headings or markdown.`;
const ASK = `You are a chavrusa. You get one point (a step) of a meforesh on a line, the line, and what the other meforshim on that line say, then the conversation so far and his question. Answer it clearly and briefly (about 40 to 90 words), comparing them where he asks. Only what the texts support; if they don't say, say so. Plain English, learning terms in Hebrew letters, no markdown.`;

type Step = { label?: string; he: string; en?: string };
type Body = { ref?: string; step?: Step; k?: number; mode?: 'who' | 'compare' | 'ask'; q?: string; history?: { q: string; a: string }[] };

// "Tosafot on Yoma 2a:3:1" → "Yoma 2a:3"; "Rashi on Genesis 1:1:2" → "Genesis 1:1"
function baseLine(ref: string): string | null {
  const m = ref.match(/ on (.+?:\d+)(?::[\d-]+)?$/i) ?? ref.match(/ on (.+? \d+:\d+)/i);
  return m ? m[1] : null;
}
const titleOf = (ref: string) => (ref.match(/^(.*?) on /)?.[1] ?? '').trim();

async function others(ref: string) {
  const base = baseLine(ref);
  if (!base) return { base: null as string | null, list: [] as { title: string; refs: string[] }[] };
  const approved = await approvedList();
  const { allowed } = await getLinks(base, approved, ['Commentary'], 200);
  const own = titleOf(ref).toLowerCase();
  const by = new Map<string, string[]>();
  for (const l of allowed) {
    if (!l.title || l.title.toLowerCase() === own || /steinsaltz|translation|english/i.test(l.title)) continue;
    const a = by.get(l.title) ?? []; if (a.length < 3) a.push(l.ref); by.set(l.title, a);
  }
  return { base, list: [...by.entries()].map(([title, refs]) => ({ title, refs })) };
}

async function material(ref: string, step: Step): Promise<{ text: string; n: number }> {
  const { base, list } = await others(ref);
  if (!base || !list.length) return { text: '', n: 0 };
  const approved = await approvedList();
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  const line = await getText(base, approved).catch(() => null);
  const parts = await Promise.all(list.slice(0, 8).map(async (o) => {
    const texts = await Promise.all(o.refs.map(async (r) => {
      const t = await getText(r, approved).catch(() => null);
      return t?.verdict.allowed && t.he.length ? `[${t.ref}] ${clip(stripNikud(t.he.join(' ')), 1400)}` : '';
    }));
    const body = texts.filter(Boolean).join('\n');
    return body ? `${o.title}:\n${body}` : '';
  }));
  const text = `THE LINE (${base}): ${line?.he[0] ? clip(stripNikud(line.he.join(' ')), 900) : ''}${line?.en[0] ? `\n${clip(line.en.join(' '), 900)}` : ''}

THE POINT (${titleOf(ref)}, ${ref}${step.label ? `, ${step.label}` : ''}): ${clip(stripNikud(step.he), 1500)}${step.en ? `\n(${step.en})` : ''}

THE OTHER MEFORSHIM ON THIS LINE:
${parts.filter(Boolean).join('\n\n')}`;
  return { text, n: parts.filter(Boolean).length };
}

// GET ?ref=… → how many other meforshim are on this line (from Sefaria, no AI)
export async function GET(req: NextRequest) {
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '').slice(0, 200);
  if (!ref) return NextResponse.json({ count: 0 });
  try {
    const o = await keep('whosays-count-v1', ref, async () => { const { list } = await others(ref); return { count: list.length, names: list.map((x) => x.title).slice(0, 12) }; });
    return NextResponse.json(o);
  } catch { return NextResponse.json({ count: 0 }); }
}

export async function POST(req: NextRequest) {
  const b = (await req.json().catch(() => ({}))) as Body;
  const ref = String(b.ref ?? '').slice(0, 200);
  const step: Step = { label: String(b.step?.label ?? '').slice(0, 30), he: String(b.step?.he ?? '').slice(0, 2000), en: String(b.step?.en ?? '').slice(0, 500) };
  const mode = b.mode ?? 'who';
  if (!ref || !step.he) return NextResponse.json({ error: 'A step is needed.' }, { status: 400 });
  const key = `${ref}#${Math.round(Number(b.k) || 0)}#${stripNikud(step.he).slice(0, 60)}`;
  const run = async (system: string, content: string, maxTokens: number) => {
    await needCredit();
    const model = await keptModel();
    const r = await runKept({ lang: true, model: model.id, system, history: [{ role: 'user', content: content.slice(-30000) }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens });
    await logCost({ sessionId: null, kind: 'whosays', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
    return r.text.trim();
  };
  try {
    if (mode === 'who') {
      const out = await keep('whosays-v1', key, async () => {
        const m = await material(ref, step);
        if (!m.n) return { items: [], elsewhere: [] as string[], none: true };
        const d = parseAiJson(await run(WHO, m.text, 1800), '{') as { items?: unknown; elsewhere?: unknown };
        const items = (Array.isArray(d.items) ? d.items : []).map((x: Record<string, unknown>) => ({
          who: String(x?.who ?? '').slice(0, 60), ref: String(x?.ref ?? '').slice(0, 160),
          stance: ['argues', 'agrees', 'adds'].includes(String(x?.stance)) ? String(x.stance) : 'adds',
          says: String(x?.says ?? '').slice(0, 500), quote: String(x?.quote ?? '').slice(0, 200),
        })).filter((x) => x.who && x.says);
        return { items, elsewhere: (Array.isArray(d.elsewhere) ? d.elsewhere : []).map((x) => String(x).slice(0, 60)).slice(0, 12) };
      }, (x) => !x.items.length && !x.elsewhere.length && !('none' in x));
      return NextResponse.json(out);
    }
    if (mode === 'compare') {
      const out = await keep('whosays-compare-v1', key, async () => {
        const m = await material(ref, step);
        return { text: m.n ? await run(COMPARE, m.text, 1200) : '' };
      }, (x) => !x.text);
      return NextResponse.json(out);
    }
    const q = String(b.q ?? '').trim().slice(0, 600);
    if (!q) return NextResponse.json({ error: 'A question is needed.' }, { status: 400 });
    const m = await material(ref, step);
    const hist = (Array.isArray(b.history) ? b.history : []).slice(-6).map((h) => `He asked: ${String(h.q).slice(0, 600)}\nYou answered: ${String(h.a).slice(0, 900)}`).join('\n\n');
    return NextResponse.json({ text: await run(ASK, `${m.text}\n\n${hist ? `${hist}\n\n` : ''}His question now: ${q}`, 700) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || 'Couldn’t compare them just now.' }, { status: 502 });
  }
}
