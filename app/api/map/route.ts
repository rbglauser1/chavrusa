import { NextRequest, NextResponse } from 'next/server';
import { parseAiJson } from '@/lib/aiLang';
import { costUsd } from '@/lib/config';
import { approvedList, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { stripNikud } from '@/lib/hebrew';
import { keep } from '@/lib/keep';
import { clipWords, cutOff } from '@/lib/clip';
import { needCredit } from '@/lib/credits';
import { keptModel, runKept } from '@/lib/keptModel';

export const runtime = 'nodejs';
export const maxDuration = 120; // Opus can take a while on a long amud

// The sugya map (Settings → Extras): the amud or perek at a glance, all in plain English. On top, the big picture of the
// whole text; then its topics, each with an intro (what is being discussed and why), the background a learner needs
// where there is any, its steps (each with its kind, who says it, one line on what it says, and the line it begins on),
// and where it ends up. Made once per amud / perek by the AI, then kept a month. Each kind of text gets its own kinds
// of steps: a Gemara's give and take, a Mishnah's rulings and disputes, a perek of Tanach's story, speeches, mitzvos
// and prophecies.
type TextKind = 'gemara' | 'mishnah' | 'tanakh';
const TANAKH = /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|I Samuel|II Samuel|I Kings|II Kings|Isaiah|Jeremiah|Ezekiel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Psalms|Proverbs|Job|Song of Songs|Ruth|Lamentations|Ecclesiastes|Esther|Daniel|Ezra|Nehemiah|I Chronicles|II Chronicles)\b/;
const kindOf = (ref: string): TextKind => (/^Mishnah /.test(ref) ? 'mishnah' : TANAKH.test(ref) ? 'tanakh' : 'gemara');

const KINDS: Record<TextKind, string[]> = {
  gemara: ['Mishnah', 'Teaching', 'Statement', 'Question', 'Answer', 'Proof', 'Rejection', 'Opinion', 'Dispute', 'Story', 'Conclusion', 'Ruling'],
  mishnah: ['Ruling', 'Case', 'Dispute', 'Opinion', 'Reason', 'Exception', 'Source', 'Story', 'Principle'],
  tanakh: ['Story', 'Speech', 'Mitzvah', 'Prophecy', 'Rebuke', 'Comfort', 'Song', 'Prayer', 'Vision', 'Genealogy', 'List', 'Parable'],
};
const UNIT: Record<TextKind, string> = { gemara: 'amud of Gemara (or section of a sefer)', mishnah: 'perek of Mishnah', tanakh: 'perek of Tanach' };
const WHO: Record<TextKind, string> = {
  gemara: '"Rav Pappa", "Rabbi Akiva", "the Gemara", "a baraita"',
  mishnah: '"the first Tanna", "Rabbi Yehudah", "Beit Shammai", "the Sages"',
  tanakh: '"Hashem", "Moses", "Isaiah", "David", "the verse"',
};
const STEPS: Record<TextKind, string> = {
  gemara: 'Steps follow the argument (usually 5 to 15 in an amud); every Question is followed by its Answer or Rejection when the text gives one. "Teaching" is a baraita or other Tannaitic teaching quoted.',
  mishnah: 'Begin a new step at each new mishnah or ruling; a Dispute step is followed by an Opinion step for each side. "Source" is a verse the ruling is learned from.',
  tanakh: 'Begin a new step where the subject, the speaker or the parsha (open or closed section) changes. Explain according to Chazal and Rashi.',
};
const promptFor = (k: TextKind) => `You make a study map of a ${UNIT[k]} for a learner, so he sees the whole of it at a glance before and while he learns it.
Write in plain, clear English, the way a good chavrusa explains it across the table. For the learning terms a yeshiva learner knows, and for words the text itself quotes or learns from, write the Hebrew or Aramaic in Hebrew letters, as he knows them: גזירה שוה, קל וחומר, היקש, פרישה, the word "צוה", "וכפר". Never put such a term into an English rendering (not "verbal analogy", not "a fortiori") and never spell Hebrew out in English letters. Names of people and books in English as usual (Rashi, Rabbi Yochanan, Rav Pappa, Moses, Aaron). Call God "Hashem". Explain according to Chazal and the classic meforshim.
Be clear above all: every sentence must make sense to a learner who has not yet learned this amud. Say what is learned from where, and why it matters; spell out what a question is really asking and what the answer means. Never vague words like "linking" or "connecting".
Give:
- "overview": the big picture of this whole text, as short bullet points, not a paragraph: 2 to 4 main points ("- " at the start of the line), each one short line; under a main point, if it helps, 1 to 3 smaller points indented two spaces ("  - "). What it is about, and how it moves from one part to the next.
- "topics": the text's topics in order (usually 1 to 4). For each topic:
  - "title": a short English name for the topic (at most 7 words).
  - "line": the numbered line where it begins.
  - "intro": the big picture of this topic, as short bullet points in the same form ("- " main points, "  - " smaller points under them), 2 to 3 main points: what question or subject it deals with, why it comes up here, and (if it began before this text) where it began.
  - "background": the things a learner must know to follow this topic, if any (0 to 3), each one short line, "term: what it is" (like "גזירה שוה: learning a law from one passage to another because the Torah uses the same word in both"). Leave empty when nothing is needed.
  - "steps": the topic's steps in order. Each step: "line" (the numbered line where it begins), "kind" (exactly one of: ${KINDS[k].join(', ')}), "who" (the speaker or source, like ${WHO[k]}; empty if none), "summary" (one or two clear sentences, at most 35 words, telling what happens in this step, as a statement: never a question put to the learner, and not a test of what he knows. Not "The Gemara suggests linking commanded to the Yom Kippur passage", but "The Gemara asks: why not learn the פרישה from the word "צוה" said about Yom Kippur instead? Then פרישה would be needed only for Yom Kippur, not for the פרה אדומה.").
  The steps are the text's own flow, the way a chavrusa would trace it: who says what, what is asked, how it is answered, what is proven or pushed off.
  - "takeaway": one sentence: where the topic ends up (its conclusion, or that it is left open or continues on the next ${k === 'gemara' ? 'amud' : 'perek'}).
${STEPS[k]}
Reply with JSON only: {"overview": "...", "topics": [{"title": "...", "line": 1, "intro": "...", "background": ["..."], "steps": [{"line": 1, "kind": "${KINDS[k][0]}", "who": "", "summary": "..."}], "takeaway": "..."}]}`;

export type Step = { line: number; kind: string; who: string; summary: string };
export type Topic = { title: string; line: number; intro: string; background: string[]; steps: Step[]; takeaway: string };
export type SugyaMapData = { overview: string; topics: Topic[]; steps: Step[]; model?: string; usd?: number };

async function makeMap(ref: string): Promise<SugyaMapData> {
  await needCredit(); // credits on and none left: nothing new is made (what was made before still opens)
  const approved = await approvedList();
  const s = await getText(ref, approved);
  if (!s.verdict.allowed || !s.he.length) return { overview: '', topics: [], steps: [] };
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  const lines = s.he.map((he, i) => `[${i + 1}] ${clip(stripNikud(he), 700)}${s.en[i] ? `\n    ${clip(s.en[i], 700)}` : ''}`).join('\n');
  const k = kindOf(s.ref);
  const model = await keptModel(); // Opus or Sonnet, by the setting (lib/keptModel)
  const run = runKept;
  const r = await run({
    lang: true, model: model.id, system: promptFor(k), history: [{ role: 'user', content: `${s.ref}\n\n${lines.slice(0, 24000)}` }],
    tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 6000,
  });
  await logCost({ sessionId: null, kind: 'map', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
  const n = s.he.length;
  const lineOf = (x: unknown) => Math.min(Math.max(1, Math.round(Number(x) || 1)), n);
  const str = (x: unknown, max: number) => clipWords(x, max);
  // The big picture and the intros are bullet points, one to a line ("- " and, under one, "  - "); keep the lines.
  const pts = (x: unknown, max: number) => String(x ?? '').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).filter((l) => l.trim()).join('\n').slice(0, max);
  let overview = '';
  let topics: Topic[] = [];
  try {
    const d = parseAiJson(r.text, '{') as { overview?: unknown; topics?: unknown };
    overview = pts(d.overview, 1200);
    topics = (Array.isArray(d.topics) ? d.topics : []).filter((t) => t && typeof t === 'object').map((t: Record<string, unknown>) => {
      const steps: Step[] = (Array.isArray(t.steps) ? t.steps : [])
        .filter((x: Record<string, unknown>) => x && Number.isFinite(Number(x.line)) && typeof x.summary === 'string')
        .map((x: Record<string, unknown>) => ({
          line: lineOf(x.line),
          kind: KINDS[k].includes(String(x.kind)) ? String(x.kind) : KINDS[k][0],
          who: str(x.who, 40),
          summary: str(x.summary, 420),
        }));
      return {
        title: str(t.title, 100), line: lineOf(t.line ?? steps[0]?.line), intro: pts(t.intro, 1200),
        background: (Array.isArray(t.background) ? t.background : []).map((b) => str(b, 220)).filter(Boolean).slice(0, 4),
        steps, takeaway: str(t.takeaway, 500),
      };
    }).filter((t) => t.steps.length || t.intro);
  } catch { topics = []; }
  const steps = topics.flatMap((t) => t.steps);
  if (!steps.length) throw new Error('The map did not come back in the right form.'); // not kept: tried again next time
  return { overview, topics, steps, model: model.label, usd: costUsd(model, r.inputTokens, r.outputTokens) };
}

// Kept for good (lib/keep): each amud's map is paid for once, ever. An empty one (the text couldn't be read) isn't kept.
// Maps saved before Nov 11 could have words cut in half (the old 180-letter cut); those are made again, once.
const damaged = (m: SugyaMapData) => m.topics.some((t) => cutOff(t.title, 80) || cutOff(t.takeaway, 300) || t.steps.some((x) => cutOff(x.summary, 180))) || m.steps.some((x) => cutOff(x.summary, 180));
const cached = async (ref: string) => {
  const m = await keep('sugya-map-v5-opus', ref, () => makeMap(ref), (x) => !x.steps.length);
  return damaged(m) ? keep('sugya-map-v5b-opus', ref, () => makeMap(ref), (x) => !x.steps.length) : m;
};

// Nov 30: where the sugya at the top of an amud really began. Often it began on the amud before; then the chart starts
// there: the steps on the page before, from the start of the sugya to the end of that page, are shown first ("Began on
// 2b"). Made once per amud (a small question, by the same model), kept; the amud's own map stays as it was.
export type Began = { ref: string; line: number; title: string; steps: Step[] } | null;
function prevAmud(ref: string): string | null {
  const m = ref.match(/^(.*) (\d+)([ab])$/);
  if (!m) return null;
  if (m[3] === 'b') return `${m[1]} ${m[2]}a`;
  const d = Number(m[2]) - 1;
  return d >= 2 ? `${m[1]} ${d}b` : null;
}
const BEGAN = `You get the end of the page before an amud of Gemara (lines numbered P1, P2…) and the start of the amud itself (lines numbered 1, 2…).
Does the discussion that is going on at line 1 of the amud begin on the page before? (It does if line 1 continues a question, an answer, a proof or a teaching already under way; it does not if line 1 opens a new Mishnah, a new topic or a new discussion.)
If it does not: reply {"began": null}.
If it does: reply {"began": {"line": <the P number where that discussion begins>, "title": "<a short English name for it, at most 7 words>", "steps": [{"line": <P number>, "kind": "<one of: Mishnah, Teaching, Statement, Question, Answer, Proof, Rejection, Opinion, Dispute, Story, Conclusion, Ruling>", "who": "<the speaker or source, or empty>", "summary": "<one plain English sentence on what it says, at most 25 words>"}]}}
The steps go in order from where the discussion begins to the end of the page before (usually 2 to 8). Only what is in the text you were given. JSON only.`;
async function makeBegan(ref: string): Promise<Began> {
  const pa = prevAmud(ref);
  if (!pa || kindOf(ref) !== 'gemara') return null;
  const approved = await approvedList();
  const [s, p] = await Promise.all([getText(ref, approved), getText(pa, approved)]);
  if (!s.verdict.allowed || !p.verdict.allowed || !s.he.length || !p.he.length) return null;
  await needCredit();
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  const from = Math.max(0, p.he.length - 30);
  const before = p.he.slice(from).map((he, i) => `[P${from + i + 1}] ${clip(stripNikud(he), 500)}${p.en[from + i] ? `\n    ${clip(p.en[from + i], 500)}` : ''}`).join('\n');
  const start = s.he.slice(0, 4).map((he, i) => `[${i + 1}] ${clip(stripNikud(he), 500)}${s.en[i] ? `\n    ${clip(s.en[i], 500)}` : ''}`).join('\n');
  const model = await keptModel();
  const r = await runKept({ lang: true, model: model.id, system: BEGAN, history: [{ role: 'user', content: `THE PAGE BEFORE: ${p.ref}\n${before}\n\nTHE AMUD: ${s.ref}\n${start}`.slice(-26000) }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1, maxTokens: 1600 });
  await logCost({ sessionId: null, kind: 'map', provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
  const d = parseAiJson(r.text, '{') as { began?: { line?: unknown; title?: unknown; steps?: unknown } | null };
  const b = d?.began;
  if (!b || typeof b !== 'object') return null;
  const pn = p.he.length;
  const lineOf = (x: unknown) => Math.min(Math.max(1, Math.round(Number(String(x ?? '').replace(/^P/i, '')) || 1)), pn);
  const steps: Step[] = (Array.isArray(b.steps) ? b.steps : []).filter((x: Record<string, unknown>) => x && typeof x.summary === 'string').map((x: Record<string, unknown>) => ({
    line: lineOf(x.line), kind: KINDS.gemara.includes(String(x.kind)) ? String(x.kind) : 'Statement', who: clipWords(x.who, 40), summary: clipWords(x.summary, 300),
  }));
  if (!steps.length) return null;
  return { ref: p.ref, line: Math.min(lineOf(b.line), steps[0].line), title: clipWords(b.title, 80), steps };
}
const began = (ref: string): Promise<Began> => keep('sugya-began-v1', ref, async () => ({ b: await makeBegan(ref) })).then((x) => x.b).catch(() => null);

export async function GET(req: NextRequest) {
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '');
  if (!ref) return NextResponse.json({ overview: '', topics: [], steps: [] });
  try { const [m, b] = await Promise.all([cached(ref), began(ref)]); return NextResponse.json({ ...m, began: b }); }
  catch (e) { return NextResponse.json({ overview: '', topics: [], steps: [], error: (e as Error).message }); }
}
