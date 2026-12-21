import { NextRequest, NextResponse } from 'next/server';
import { MODELS, costUsd } from '@/lib/config';
import { approvedList, getSettings, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { heSentences, pairPhrases, voicePhrases } from '@/lib/interlinear';
import { stripNikud } from '@/lib/hebrew';
import { parseAiJson } from '@/lib/aiLang';
import { keep } from '@/lib/keep';
import { needCredit } from '@/lib/credits';
import { keptModel, runKept } from '@/lib/keptModel';

export const runtime = 'nodejs';
export const maxDuration = 120;

// Dec 1: Sentence by sentence, lined up properly where the library's English is a free translation (Chayei Adam,
// Kitzur, most seforim beyond the Gemara): the English is cut, and where needed set right, so that under each Hebrew
// sentence stands the English of exactly that sentence. (The Gemara's English marks its literal words, and lines up
// well by them; there the usual way stays.) Made once per section and kept. GET ?ref= → { lines: { "3": ["…", "…"] } }
const PROMPT = `You line up a sefer's English translation with its Hebrew, sentence by sentence. For each line you get its Hebrew already cut into numbered sentences, and the library's English for the whole line.
Give, for each line, the English of EACH Hebrew sentence, in order, so that under every Hebrew sentence stands the English of exactly that sentence and nothing else:
- Keep the library's own words wherever they fit, and move them to the sentence whose Hebrew they translate.
- Where the library's English adds an explanation in [brackets], keep it with the sentence it explains.
- Where the library's English merges, skips or misplaces something, translate that Hebrew sentence yourself, faithfully and closely, in natural English.
- Every Hebrew sentence gets its English; never leave one empty; add no commentary of your own.
- Hebrew terms as the library writes them (Shabbos, kaddish, shivah).
Reply with JSON only: {"lines": {"<line number>": ["English of sentence 1", "English of sentence 2", ...], ...}}, one array per line given, exactly as many entries as that line has Hebrew sentences.`;

// Dec 13: by=phrase: Phrase by phrase, for the lines the free lining-up can't do (Mishnah Kerisos 1:2 stayed one block):
// the Hebrew cut into short phrases (the same cut the page makes), the English of each set under it. Only those lines
// go to the AI; the rest stay as they are, free.
const PROMPT_PH = PROMPT.replace(/sentence by sentence/g, 'phrase by phrase').replace(/numbered sentences/g, 'numbered short phrases').replace(/Hebrew sentences/g, 'Hebrew phrases').replace(/Hebrew sentence/g, 'Hebrew phrase').replace(/each Hebrew sentence/g, 'each Hebrew phrase').replace(/sentence 1/g, 'phrase 1').replace(/sentence 2/g, 'phrase 2').replace(/sentence it explains/g, 'phrase it explains').replace(/sentence whose/g, 'phrase whose').replace(/that sentence/g, 'that phrase').replace(/\nReply with JSON only:[^\n]*$/, '')
  + `\nPhrases are short: give each one only the English of its own few words, in the order of the Hebrew, so that read together the English runs as one translation.`
  + `\nWhere the English marks words with ** (the word-for-word translation, the rest being added explanation), keep the ** marks around those same words in your pieces.`
  // Dec 21: Haiku cut the English at its commas instead of by meaning, so on Brachos 38a every phrase got the English
  // of the phrase before it ("ויין תפוחים" under "as we learned… date honey"). Now it first glosses each Hebrew phrase
  // itself, very literally, and only then gives it the library's English that matches that gloss.
  + `\nHOW: for each Hebrew phrase, FIRST write your own very literal gloss of its Hebrew/Aramaic words, THEN give it the piece of the library's English that translates those same words. Judge by meaning, never by where the English has commas: the English often has a comma in a different place than the Hebrew phrase ends.
Example: phrases [1] כי האי תנא דתנן דבש תמרים [2] ויין תפוחים, English: "**In accordance with** the opinion of **this tanna, as we learned** in a mishna: If a non-priest ate **date honey, apple wine**…" → [1] gloss "like this tanna, that we learned: date honey" → "**In accordance with** the opinion of **this tanna, as we learned** in a mishna: If a non-priest ate **date honey,**"; [2] gloss "and apple wine" → "**apple wine**…".
Where the English has ** marks, use the library's English only: every word of it, in order, each word once; only the cut points are yours.
Reply with JSON only: {"lines": {"<line number>": [["gloss of phrase 1", "English of phrase 1"], ["gloss of phrase 2", "English of phrase 2"], ...]}}, exactly as many pairs as that line has Hebrew phrases.`;
const enWords = (t: string) => t.replace(/\*\*/g, ' ').toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean).join(' ');

export async function GET(req: NextRequest) {
  const byPhrase = req.nextUrl.searchParams.get('by') === 'phrase';
  // Dec 16: all=1 (Aa → Phrases lined up by: AI): every line goes to the AI (Haiku), not only those the free way can't do.
  const all = byPhrase && req.nextUrl.searchParams.get('all') === '1';
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '').slice(0, 160);
  if (!ref) return NextResponse.json({ error: 'No text given.' }, { status: 400 });
  try {
    const out = await keep(all ? 'phrasealign-all-v2' : byPhrase ? 'phrasealign-v2' : 'sentalign-v1', ref, async () => {
      const approved = await approvedList();
      const t = await getText(ref, approved);
      if (!t.verdict.allowed || !t.he.length) return null;
      const items = t.he.map((h, i) => ({ n: i + 1, hs: byPhrase ? voicePhrases(h) : heSentences(h), en: (byPhrase && t.enB?.[i] ? t.enB[i].replace(/\u0002/g, '**').replace(/\u0003/g, '**') : (t.en[i] ?? '')).replace(/<[^>]+>/g, '').trim(), free: byPhrase ? pairPhrases(h, t.enB?.[i], t.en[i] ?? '', 'phrase') : null }))
        .filter((x) => x.hs.length >= 2 && x.en && (all || !x.free));
      if (!items.length) return { lines: {} as Record<string, string[]> };
      await needCredit();
      const model = all ? MODELS[(await getSettings()).provider].basic : await keptModel();
      const chunks: (typeof items)[] = [];
      for (let k = 0; k < Math.min(items.length, 80); k += 12) chunks.push(items.slice(k, k + 12));
      const lines: Record<string, string[]> = {};
      await Promise.all(chunks.map(async (ch) => {
        const body = ch.map((x) => `LINE ${x.n}\n${x.hs.map((h, k) => `  [${k + 1}] ${stripNikud(h)}`).join('\n')}\n  English: ${x.en}`).join('\n\n');
        const r = await runKept({ model: model.id, system: byPhrase ? PROMPT_PH : PROMPT, history: [{ role: 'user', content: `${t.ref}\n\n${body}`.slice(0, 30000) }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 6000 });
        await logCost({ sessionId: null, kind: byPhrase ? 'phrasealign' : 'sentalign', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
        const d = parseAiJson(r.text, '{') as { lines?: Record<string, unknown> };
        for (const x of ch) {
          const raw = d?.lines?.[String(x.n)];
          // [gloss, English] pairs (phrase by phrase), or plain English strings (sentence by sentence).
          const a = Array.isArray(raw) ? raw.map((e) => (Array.isArray(e) ? e[e.length - 1] : e)) : null;
          if (!a || a.length !== x.hs.length || !a.every((e) => typeof e === 'string' && e.trim())) continue;
          const got = (a as string[]).map((e) => e.trim().slice(0, 1200));
          // The Gemara's own English (marked **): the same words, in the same order, or the line stays lined up the free way.
          if (byPhrase && x.en.includes('**') && enWords(got.join(' ')) !== enWords(x.en)) continue;
          lines[String(x.n)] = got;
        }
      }));
      return { lines };
    }, (v) => !v || !Object.keys(v.lines).length);
    return NextResponse.json(out ?? { lines: {} });
  } catch (e) { return NextResponse.json({ error: (e as Error).message || 'Couldn’t line it up just now.' }, { status: 502 }); }
}
