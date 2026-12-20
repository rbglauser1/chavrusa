import { NextRequest, NextResponse } from 'next/server';
import { MODELS, costUsd } from '@/lib/config';
import { approvedList, getSettings, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { parseAiJson } from '@/lib/aiLang';
import { keep } from '@/lib/keep';
import { needCredit } from '@/lib/credits';
import { runKept } from '@/lib/keptModel';

// Dec 20: Sefaria's English is sometimes cut differently from its Hebrew lines: one line's English runs on into the
// next line's words (Yoma 10a: Rava's line carried Abaye's objection, which is the next line's Hebrew), or leaves its
// end on the next line. Line by line then showed the wrong English under a line. Here the AI (Haiku) moves the English
// between neighbouring lines so each line has exactly the English of its own Hebrew: the same words, in the same
// order, with Steinsaltz's bold (the translation) kept as **…**. Once per amud, kept for everyone; and if the words
// that come back aren't the same words, it isn't used (the library's English stays).
export const maxDuration = 120;

const SYSTEM = `You line up a translation with its text. You get the Hebrew/Aramaic lines of one page (amud or perek) of a holy text, each with the English that the library put on it. The library sometimes cut the English in the wrong place: a line's English may run on into the translation of the NEXT line's words, or its last words may sit at the start of the next line's English.
Move English between neighbouring lines so that each line holds exactly the English that translates (and explains) its own Hebrew. Rules:
- Keep every English word, word for word, in the same order. Only the cut points between lines may move. Never add, drop, reword or reorder words.
- Keep the ** marks exactly around the same words (they mark the word-for-word translation; the rest is explanation).
- A line whose English is already right stays as it is. Most lines are right.
Reply with JSON only: {"lines": {"1": "english of line 1", "2": "..."}} with every line number given.`;

const words = (t: string) => t.replace(/\*\*/g, ' ').toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);

export async function GET(req: NextRequest) {
  const ref = req.nextUrl.searchParams.get('ref') ?? '';
  if (!ref) return NextResponse.json({ error: 'No ref.' }, { status: 400 });
  try {
    const out = await keep('linefix-v1', ref, async () => {
      const t = await getText(ref, await approvedList());
      const n = Math.min(t.he.length, t.en.length);
      if (n < 2) return { lines: {} };
      const enOf = (i: number) => (t.enB?.[i] ?? t.en[i] ?? '').replace(/\u0002/g, '**').replace(/\u0003/g, '**').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
      const items = Array.from({ length: n }, (_, i) => ({ n: i + 1, he: (t.he[i] ?? '').replace(/<[^>]+>/g, '').replace(/[\u0591-\u05C7]/g, '').trim(), en: enOf(i) }));
      if (!items.some((x) => x.en)) return { lines: {} };
      await needCredit();
      const model = MODELS[(await getSettings()).provider].basic;
      const r = await runKept({ model: model.id, system: SYSTEM, history: [{ role: 'user', content: `${ref}\n\n${JSON.stringify(items)}`.slice(0, 60000) }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 12000 });
      await logCost({ sessionId: null, kind: 'linefix', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
      let got: { lines?: Record<string, string> } | null = null; try { got = parseAiJson(r.text, '{') as { lines?: Record<string, string> }; } catch { got = null; }
      const lines = got?.lines ?? {};
      // The same words, in the same order, or nothing: the AI may only move the cut points.
      const before = items.map((x) => x.en).join(' '), after = items.map((x) => lines[String(x.n)] ?? '').join(' ');
      if (words(before).join(' ') !== words(after).join(' ')) return { lines: {}, rejected: true };
      const changed: Record<string, string> = {};
      for (const x of items) { const v = (lines[String(x.n)] ?? '').trim(); if (words(v).join(' ') !== words(x.en).join(' ')) changed[String(x.n)] = v; }
      return { lines: changed };
    }, (v) => !!(v as { rejected?: boolean }).rejected); // a rejected try isn't kept: asked again next time
    return NextResponse.json(out);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message, lines: {} }, { status: 200 });
  }
}
