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
export const maxDuration = 90;

// Dec 1: ⚔ Machlokes here: when he taps a line, one quick look at the meforshim on that line: do any of them argue with
// each other? Only when the line has two or more meforshim (Sefaria's links, free); made once per line and kept for
// everyone, so each line is paid for once.
const PROMPT = `You get a line of Gemara (or Mishnah, or Chumash) and the meforshim on it, each with its exact reference.
Do any of these meforshim truly disagree with each other here: a different explanation of the same words, a different reason, or a different ruling? (Different topics are not a disagreement; one adding to another is not a disagreement.)
Reply with JSON only: {"pairs": [{"a": "Rashi", "b": "Tosafos", "about": "<what they argue about, at most 14 plain English words>"}]} — at most 4 pairs, only real disagreements the texts show; {"pairs": []} if there are none. Use the meforshim's names exactly as given. Never invent.`;

export async function GET(req: NextRequest) {
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '').slice(0, 160);
  if (!ref || !/:\d+$/.test(ref)) return NextResponse.json({ pairs: [] });
  try {
    const out = await keep('machlokes-v1', ref, async () => {
      const approved = await approvedList();
      const { allowed } = await getLinks(ref, approved, ['Commentary'], 200);
      const by = new Map<string, string[]>();
      for (const l of allowed) {
        if (!l.title || /steinsaltz|translation|english/i.test(l.title)) continue;
        const a = by.get(l.title) ?? []; if (a.length < 3) a.push(l.ref); by.set(l.title, a);
      }
      if (by.size < 2) return { pairs: [] as { a: string; b: string; about: string }[] };
      await needCredit();
      const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
      const line = await getText(ref, approved).catch(() => null);
      const parts = await Promise.all([...by.entries()].slice(0, 8).map(async ([title, refs]) => {
        const ts = await Promise.all(refs.map(async (r) => { const t = await getText(r, approved).catch(() => null); return t?.verdict.allowed && t.he.length ? `[${t.ref}] ${clip(stripNikud(t.he.join(' ')), 1100)}` : ''; }));
        const body = ts.filter(Boolean).join('\n');
        return body ? `${title}:\n${body}` : '';
      }));
      if (parts.filter(Boolean).length < 2) return { pairs: [] };
      const model = await keptModel();
      const text = `THE LINE (${ref}): ${clip(stripNikud(line?.he.join(' ') ?? ''), 900)}${line?.en.length ? `\n${clip(line.en.join(' '), 900)}` : ''}\n\nTHE MEFORSHIM ON IT:\n${parts.filter(Boolean).join('\n\n')}`;
      const r = await runKept({ lang: true, model: model.id, system: PROMPT, history: [{ role: 'user', content: text.slice(-26000) }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 700 });
      await logCost({ sessionId: null, kind: 'machlokes', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
      const d = parseAiJson(r.text, '{') as { pairs?: unknown };
      const names = [...by.keys()];
      const pairs = (Array.isArray(d.pairs) ? d.pairs : []).map((x: Record<string, unknown>) => ({ a: String(x?.a ?? '').slice(0, 60), b: String(x?.b ?? '').slice(0, 60), about: String(x?.about ?? '').slice(0, 160) }))
        .filter((x) => x.a && x.b && x.about).slice(0, 4)
        .map((x) => ({ ...x, a: names.find((n) => n.toLowerCase() === x.a.toLowerCase()) ?? x.a, b: names.find((n) => n.toLowerCase() === x.b.toLowerCase()) ?? x.b }));
      return { pairs };
    });
    return NextResponse.json(out);
  } catch (e) { return NextResponse.json({ pairs: [], error: (e as Error).message }); }
}
