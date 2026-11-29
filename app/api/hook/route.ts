import { NextRequest, NextResponse } from 'next/server';
import { MODELS, costUsd } from '@/lib/config';
import { approvedList, getSettings, logCost } from '@/lib/db';
import { getText } from '@/lib/sefaria';
import { stripNikud } from '@/lib/hebrew';
import { keep } from '@/lib/keep';
import { keptModel, runKept } from '@/lib/keptModel';
import { needCredit } from '@/lib/credits';
import { parseAiJson } from '@/lib/aiLang';
import { customBlock, nameNow, toneNow } from '@/lib/tone';

export const runtime = 'nodejs';
export const maxDuration = 120;

// Nov 28: ways in for a night he doesn't feel like learning (Home → How are you feeling?):
// - Story mode (Tired): the next piece of the sugya told as a scene, ending on the open question; then "now let's see
//   how the Gemara says it" opens the text right there. Kept per place and tone.
// - One-question night (Distracted): one real-life case from the coming lines, answered in a sentence; the chavrusa
//   answers back in a few lines and shows where the Gemara takes it up. The case is kept; the reply is new each time.
const RULES = `Only what the text in front of you and the plain pshat (Rashi) say: never invent a statement, a ruling, a name or a source. Setting the scene (the beis medrash, the marketplace, the field) is fine as long as it is plainly imagery. Derech eretz always.`;
const STORY = `You are a chavrusa, and the learner is tired tonight. Tell him the next piece of this sugya, starting at the line marked, as a short scene that draws him in: 130 to 200 words. Put him in the room: the case, who says what, and what is at stake. Plain, warm, vivid sentences; learning terms as a yeshiva learner says them. Stop at the moment the Gemara's question or challenge lands, and end on it as an open question: do not give the answer.
${RULES}
Reply with JSON only: {"story": "…", "line": the number of the line where the Gemara's own words of that question or challenge are}`;
const QUESTION = `You are a sharp, friendly chavrusa, and the learner is distracted tonight: give him ONE sharp Torah question that gets him thinking, the way a good riddle or puzzle does. It can be a Torah riddle ("How can a person… ?", "When is… ?"), a logic puzzle built on a din, a sharp sevara question ("Why should it matter whether…?"), a paradox, or a case where both sides sound right. Take it from anywhere in Torah a yeshiva learner knows (Chumash, Gemara, halacha, Midrash), not from what he was just learning, and vary where it comes from. It must be answerable by thinking, have a real answer or line of reasoning, and stay exact to the sources: never invent a source or a din. At most 50 words. Don't hint at the answer.
Reply with JSON only: {"q": "the question", "source": "where its answer is, e.g. Bava Metzia 2a, Rashi on Bereishis 1:1"}`;
const REPLY = `You are a sharp, friendly chavrusa. The learner answered a sharp Torah question in a sentence or two. In 2 to 4 short sentences: say honestly how close he got and what was sharp in his thinking, give the answer or the key sevara clearly, with where it comes from in a few words, and end with a short line that turns him toward tonight's learning. Only what the sources say: never invent a source or a din. Derech eretz always.`;

async function lines(ref: string, n: number) {
  await needCredit();
  const s = await getText(ref, await approvedList());
  if (!s.verdict.allowed || !s.he.length) return null;
  const clip = (t: string, k: number) => (t.length > k ? `${t.slice(0, k)}…` : t);
  const from = Math.max(1, Math.min(n, s.he.length));
  return { ref: s.ref, from, text: s.he.map((he, i) => (i + 1 < from - 2 || i + 1 > from + 16 ? '' : `[${i + 1}]${i + 1 === from ? ' ← START HERE' : ''} ${clip(stripNikud(he), 500)}${s.en[i] ? `\n    ${clip(s.en[i], 500)}` : ''}`)).filter(Boolean).join('\n') };
}
// Nov 29: the light jobs that aren't Torah (the joke, Get me thinking and its reply) go to the cheap model of his
// provider (Claude Haiku 5.5 or GPT-6 Luna), about 1/20 the price; anything with Torah content stays on the kept model.
const LIGHT = new Set(['hook-joke', 'hook-sharp', 'hook-sharp-reply']);
async function ask(system: string, user: string, kind: string, json = true) {
  const model = LIGHT.has(kind) ? MODELS[(await getSettings()).provider].basic : await keptModel();
  const r = await runKept({ lang: true, model: model.id, system, history: [{ role: 'user', content: user }], tools: [], execute: async () => '', effort: model.effort, thinking: 'disabled', maxSteps: 1 });
  await logCost({ sessionId: null, kind, provider: model.id.startsWith('gpt') ? 'openai' : 'anthropic', model: model.id, inputTokens: r.inputTokens, outputTokens: r.outputTokens, costUsd: costUsd(model, r.inputTokens, r.outputTokens) }).catch(() => {});
  return json ? parseAiJson<Record<string, unknown>>(r.text, '{') : { text: r.text.replace(/\*\*|__/g, '').trim() };
}

// Nov 28: 🧠 Get me thinking: a sharp question that isn't about Torah at all (logic, a lateral-thinking riddle, a
// what-would-you-do, an estimate), to wake the mind up; he answers, the chavrusa answers back. New each time.
const SHARP = `You are a sharp, friendly chavrusa warming up the learner's mind before he learns. Give him ONE sharp question that is NOT about Torah or Judaism and gets him thinking: a logic puzzle, a lateral-thinking riddle, a clever what-would-you-do, a "how would you figure out…" estimate, or a paradox. It must have a satisfying answer or a real line of reasoning, be answerable by thinking (no special knowledge), and be clean and respectful. Vary the kind from time to time. At most 50 words. Don't hint at the answer.
Reply with JSON only: {"q": "the question", "kind": "riddle|logic|dilemma|estimate|paradox"}`;
const SHARP_REPLY = `You are a sharp, friendly chavrusa. The learner answered a thinking question (not about Torah). In 2 to 4 short sentences: say honestly how close he got and what was sharp in his thinking, give the answer or the key insight clearly, and end with one short line that turns him toward tonight's learning ("Now bring that sharpness to the Gemara."). Clean, warm, no lecturing.`;

// Nov 28 (later): Tired → a story of Chazal; Curious → Surprise me (a famous sugya) or From the Gemara to today.
// The story and the sugya are first picked, then the real text is fetched from Sefaria and the story or the opening is
// written from it (not from memory), with the line it starts on, so "open it inside" lands there.
const PICK_STORY = `Pick ONE well-known story of Chazal in the Talmud Bavli (an aggadeta) that is good for a tired learner at night: warm, moving or wondrous, with a lesson (for example Choni HaMe'agel, Hillel on the roof, Rabbi Akiva and the rock, Nachum Ish Gamzu, the oven of Achnai's heavenly voice, Rabbi Chanina ben Dosa's vinegar). Vary widely. Give the exact Sefaria reference of the amud where it begins, in Sefaria's English spelling (e.g. "Taanit 23a", "Yoma 35b", "Berakhot 61b").
Reply with JSON only: {"title": "a short title", "ref": "Tractate 23a"}`;
const TELL_STORY = `You are a warm chavrusa telling a tired learner a story of Chazal at night. The story named below is in this text. Retell it faithfully, from the text in front of you (and Rashi's plain meaning): 170 to 260 words, warm and vivid, easy to listen to, in the order it happens. Do not add events, dialogue or details that are not in the text (a few connecting words are fine). End with one short line of what Chazal teach through it. If the story is not in this text, reply {"story": ""}.
Reply with JSON only: {"story": "…", "line": the number of the line where the story begins}`;
const PICK_SUGYA = `Pick ONE famous, fascinating sugya from anywhere in the Talmud Bavli that a curious learner would love to discover (for example the oven of Achnai, two people with one canteen in the desert, the ox that gores, found objects, the lost tallis, the burning barrel, the ladder to the roof). Vary widely across Shas. Give the exact Sefaria reference of the amud where it begins, in Sefaria's English spelling (e.g. "Bava Metzia 59b").
Reply with JSON only: {"title": "a short title", "ref": "Tractate 59b"}`;
const HOOK_SUGYA = `You are a sharp, friendly chavrusa. The sugya named below begins in this text. In 2 to 4 sentences, open it with a hook that makes a curious learner want to go look: the case, what's surprising or at stake, and the question it raises. Do not give the resolution. Only what the text says. If the sugya isn't in this text, reply {"hook": ""}.
Reply with JSON only: {"hook": "…", "line": the number of the line where it begins}`;
const TO_TODAY = `You are a sharp chavrusa. Trace the din in these lines (starting at the marked line; if they have no din, the nearest one in this text) to today, in three short steps, each one to three sentences:
1. "In the Gemara": the din and its reason, plainly.
2. "In halacha": where it is paskened (the Rambam, the Shulchan Aruch), only where you are sure of it; otherwise say how the Rishonim take it, without a siman.
3. "Today": a modern case it bears on (electricity, phones, cars, online shopping, a found item today…). Name a posek's view only if you are certain of it; otherwise put it as the question the poskim ask.
Never invent a source or a ruling. If there is no din anywhere in this text, reply {"steps": []}.
Reply with JSON only: {"steps": [{"label": "In the Gemara", "text": "…"}, {"label": "In halacha", "text": "…"}, {"label": "Today", "text": "…"}], "line": the line of the din}`;
// Nov 29: 💪 Chizuk in limud haTorah: a real source on the greatness of learning (the Gemara, a Mishnah, the Midrash,
// the Rambam), fetched from Sefaria, and a short chizuk built on its words.
const PICK_CHIZUK = `Pick ONE real source that gives chizuk in limud haTorah: the greatness of learning, its reward, what even a little learning does, learning when it's hard, coming back after a break. Take it from a DIFFERENT sefer each time, across the whole range: the Gemara, the Mishnah (Pirkei Avos), the Midrash (Rabbah, Tanchuma), the Rambam (Hilchos Talmud Torah), the Shulchan Aruch (Yoreh De'ah 246), Nefesh HaChaim (Shaar 4), Mesillas Yesharim, Orchos Tzaddikim, the Tanya, Kitzur Shulchan Aruch, Sefer HaChinuch, the Chayei Adam, and other seforim of the gedolim. Give the reference exactly as Sefaria writes it, at the chapter, siman or amud (e.g. "Eruvin 54b", "Pirkei Avot 2", "Mishneh Torah, Torah Study 3", "Shulchan Arukh, Yoreh De'ah 246", "Mesillat Yesharim 1", "Sefer HaChinukh 419").
Reply with JSON only: {"title": "a short title", "sefer": "the sefer's name", "ref": "the reference"}`;
const TELL_CHIZUK = `Give straightforward chizuk in limud haTorah from the source named below, which is in this text: 90 to 150 words. Quote its key words exactly (the Hebrew or Aramaic, then a plain translation), say plainly what they mean, and say plainly what that means for a person learning today. Clear, direct and sincere, in a plain, neutral voice: no slang, no jokes, no drama, no addressing the reader by name. Only what the source and its plain meaning say: never invent a quote or a promise. If the source isn't in this text, reply {"chizuk": ""}.
Reply with JSON only: {"chizuk": "…", "line": the number of the line where the source is}`;
// Nov 29: 😄 Milei d'bedichusa: like Rabbah, who opened his shiur with something light so the talmidim smiled and their
// hearts opened (Shabbos 30b), a short, clean, light-hearted joke before learning.
const JOKE = `You are a warm, witty chavrusa. Before learning, the way Rabbah opened his shiur with a milsa d'bedichusa, tell ONE short, light-hearted, clean joke that makes a yeshiva learner smile: yeshiva and shul life, a chavrusa, a bochur and his mashgiach, a shadchan, Chelm, a clever kid, a play on words, everyday life. At most 70 words, with a clear punchline. Strictly clean: nothing crude, nothing that makes light of Hashem, the Torah, mitzvos or talmidei chachamim, nothing that mocks any group or person, no lashon hara, no politics. Gentle and kind.
Reply with JSON only: {"joke": "…"}`;
async function whole(ref: string) {
  await needCredit();
  const s = await getText(ref, await approvedList());
  if (!s.verdict.allowed || !s.he.length) return null;
  const clip = (t: string, k: number) => (t.length > k ? `${t.slice(0, k)}…` : t);
  return { ref: s.ref, text: s.he.map((he, i) => `[${i + 1}] ${clip(stripNikud(he), 600)}${s.en[i] ? `\n    ${clip(s.en[i], 600)}` : ''}`).join('\n') };
}
async function pickAndWrite(pick: string, write: string, field: 'story' | 'hook' | 'chizuk', seen: string, tone: string, kind: string, refOk: RegExp = /^[A-Z][A-Za-z' ]+ \d+[ab]$/, maxTries = 2) {
  for (let tries = 0; tries < maxTries; tries++) {
    const p = await ask(pick, `Pick one.${seen ? ` Not one of these: ${seen}` : ''} (Random seed: ${Math.random().toString(36).slice(2, 8)})`, `${kind}-pick`);
    const ref = String(p.ref ?? '').trim(), title = `${String(p.title ?? '').trim()}${p.sefer ? ` (${String(p.sefer).trim()})` : ''}`;
    if (!refOk.test(ref)) continue;
    const w = await whole(ref).catch(() => null);
    if (!w) continue;
    const j = await ask(write + tone, `${title} (${w.ref})\n\n${w.text.slice(0, 24000)}`, kind);
    const out = String(j[field] ?? '').trim();
    if (out.length > 60) return { title, ref: w.ref, [field]: out, line: Number(j.line) || 1 };
    seen = `${seen} | ${title}`;
  }
  return null;
}

// GET ?kind=story|question&ref=Kiddushin 9b&line=3
export async function GET(req: NextRequest) {
  const kind = req.nextUrl.searchParams.get('kind');
  const ref = String(req.nextUrl.searchParams.get('ref') ?? '').replace(/:\d+$/, '');
  const n = Math.max(1, Number(req.nextUrl.searchParams.get('line') ?? 1) || 1);
  if (kind === 'joke') {
    try {
      await needCredit();
      const seen = String(req.nextUrl.searchParams.get('seen') ?? '').slice(0, 1500);
      const j = await ask(JOKE, `Tell me one.${seen ? ` Not one of these, nor like them: ${seen}` : ''} (Random seed: ${Math.random().toString(36).slice(2, 8)})`, 'hook-joke');
      const joke = String(j.joke ?? '').trim();
      return joke.length > 20 ? NextResponse.json({ joke }) : NextResponse.json({ error: 'Nothing came back. Try again.' }, { status: 500 });
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
  if (kind === 'chizuk') {
    try {
      // Nov 29: plain chizuk, the same for everyone: not in his tone, not by name.
      const seen = String(req.nextUrl.searchParams.get('seen') ?? '').slice(0, 1500);
      const out = await pickAndWrite(PICK_CHIZUK, TELL_CHIZUK, 'chizuk', seen, '', 'hook-chizuk', /^[A-Z][A-Za-z' ,]+ \d+[ab]?$/, 3);
      return out ? NextResponse.json(out) : NextResponse.json({ error: 'Couldn’t find one just now. Try again.' }, { status: 500 });
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
  if (kind === 'chazal' || kind === 'surprise') {
    try {
      const t = await toneNow();
      const tone = t.custom ? `\n\n${customBlock(t.custom, kind === 'chazal' ? 'the story' : 'the opening')}` : '';
      const seen = String(req.nextUrl.searchParams.get('seen') ?? '').slice(0, 1500);
      const out = kind === 'chazal' ? await pickAndWrite(PICK_STORY, TELL_STORY, 'story', seen, tone, 'hook-chazal') : await pickAndWrite(PICK_SUGYA, HOOK_SUGYA, 'hook', seen, tone, 'hook-surprise');
      return out ? NextResponse.json(out) : NextResponse.json({ error: 'Couldn’t find one just now. Try again.' }, { status: 500 });
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
  if (kind === 'today') {
    const r0 = String(req.nextUrl.searchParams.get('ref') ?? '').replace(/:\d+$/, ''), n0 = Math.max(1, Number(req.nextUrl.searchParams.get('line') ?? 1) || 1);
    if (!r0 || / on /i.test(r0) || /^Mine /.test(r0)) return NextResponse.json({ error: 'Nothing to trace here.' }, { status: 400 });
    try {
      const out = await keep('hook-today-v1', `${r0}:${n0}`, async () => {
        const w = await whole(r0); if (!w) return { steps: [] as { label: string; text: string }[], line: n0 };
        const j = await ask(TO_TODAY, `${w.ref}, starting at line ${n0}\n\n${w.text.slice(0, 24000)}`, 'hook-today');
        const steps = (Array.isArray(j.steps) ? j.steps : []).map((x: { label?: unknown; text?: unknown }) => ({ label: String(x?.label ?? ''), text: String(x?.text ?? '') })).filter((x: { text: string }) => x.text.length > 10);
        return { steps, line: Number(j.line) || n0 };
      }, (x) => !x.steps.length);
      return NextResponse.json(out);
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
  if (kind === 'sharp') {
    try {
      await needCredit();
      const t = await toneNow();
      const tone = t.custom ? `\n\n${customBlock(t.custom, 'the question')}` : '';
      const seen = String(req.nextUrl.searchParams.get('seen') ?? '').slice(0, 1500);
      const j = await ask(SHARP + tone, `Give me tonight's question.${seen ? ` Not one of these, nor like them: ${seen}` : ''} (Random seed: ${Math.random().toString(36).slice(2, 8)})`, 'hook-sharp');
      const q = String(j.q ?? '').trim();
      return q.length > 15 ? NextResponse.json({ q }) : NextResponse.json({ error: 'The question didn’t come back. Try again.' }, { status: 500 });
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
  if ((kind !== 'story' && kind !== 'question' && kind !== 'today') || (kind === 'story' && (!ref || / on /i.test(ref) || /^Mine /.test(ref)))) return NextResponse.json({ error: 'Nothing to do here.' }, { status: 400 });
  try {
    const t = await toneNow();
    const tone = t.custom ? `\n\n${customBlock(t.custom, kind === 'story' ? 'the story' : 'the question')}` : '';
    if (kind === 'story') {
      const out = await keep(`hook-story-v1-${t.tag}`, `${ref}:${n}`, async () => {
        const l = await lines(ref, n); if (!l) return { story: '', line: n };
        const j = await ask(STORY + tone, `${l.ref}, starting at line ${l.from}\n\n${l.text.slice(0, 20000)}`, 'hook-story');
        const story = String(j.story ?? '').trim();
        if (story.length < 200) throw new Error('The story didn’t come back. Try again.');
        return { story, line: Number(j.line) || l.from };
      }, (x) => !x.story);
      return NextResponse.json(out);
    }
    // Nov 28: a sharp Torah question from anywhere in Torah (not his last place), new each time (Another one).
    await needCredit();
    const seen = String(req.nextUrl.searchParams.get('seen') ?? '').slice(0, 1500);
    const j = await ask(QUESTION + tone, `Give me tonight's question.${seen ? ` Not one of these, nor like them: ${seen}` : ''} (Random seed: ${Math.random().toString(36).slice(2, 8)})`, 'hook-question');
    const q = String(j.q ?? '').trim();
    if (q.length < 20) return NextResponse.json({ error: 'The question didn’t come back. Try again.' }, { status: 500 });
    const out = { q, source: String(j.source ?? '').slice(0, 120) };
    return NextResponse.json(out);
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}

// POST { ref, line, q, his } → { text }: the chavrusa's answer to his one sentence.
export async function POST(req: NextRequest) {
  const { ref, line, q, his, source, sharp } = await req.json().catch(() => ({}));
  if (q && sharp && String(his ?? '').trim()) { // 🧠 Get me thinking: his answer to the sharp question
    try {
      const t = await toneNow();
      const tone = t.custom ? `\n\n${customBlock(t.custom, 'your reply')}` : '';
      const j = await ask(SHARP_REPLY + tone + (await nameNow()), `The question: ${q}\nHis answer: ${String(his).slice(0, 600)}`, 'hook-sharp-reply', false);
      return NextResponse.json({ text: String(j.text ?? '') });
    } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
  }
  void ref; void line;
  if (!q || !String(his ?? '').trim()) return NextResponse.json({ error: 'Say what you think first.' }, { status: 400 });
  try {
    const t = await toneNow();
    const tone = t.custom ? `\n\n${customBlock(t.custom, 'your reply')}` : '';
    const j = await ask(REPLY + tone + (await nameNow()), `The question: ${q}${source ? `\nWhere its answer is: ${String(source).slice(0, 120)}` : ''}\nHis answer: ${String(his).slice(0, 600)}`, 'hook-reply', false);
    return NextResponse.json({ text: String(j.text ?? '') });
  } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 500 }); }
}
