'use client';
// Nov 26: one ✦ button at the end of the line opens all the choices: In my words (first), Pshat, Sugya chart, and the
// Go deeper ones (Kashya, Sharp kashya, Chakira, Halacha, Meforshim, Rashi vs Tosafos, My reading vs Rashi, Widen it).
// Each choice opens its own box under the line; the follow-up box answers on whatever is open.
// Nov 23: "✦ In my words?" at the end of a line (or of each sentence, in Sentence by sentence): one tap, and the
// chavrusa says what it means and what it is doing, in its own plain words (made once and kept); under it, a box to
// ask a follow-up (and another, and another), answered right there. Settings → The AI → The ✦ and its tools, and Aa.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import SimplePop from './SimplePop';
import ExplainPop from './ExplainPop';
import MicDictate from './MicDictate';
import { isHebText } from './AiNote';
import SugyaChart from './SugyaChart';
import { GoDeeper } from './LineExtras';
import ExplainSheet from './ExplainSheet';
import { useBackLayer } from '@/lib/back';
import { useKept, wasKept } from '@/lib/uiKeep';
import { SAY_GROUPS, SAY_ITEMS, lastUsed, noteUse, useSayPrefs, type SayGroup } from '@/lib/sayPrefs';

type QA = { q: string; a: string | null; bad?: boolean };
// Nov 27: a choice that opens a box elsewhere on the line (Where it goes, By heart…): the box is brought to the place he
// tapped, so it opens right there and he doesn't scroll for it.
function runHere(ev: { currentTarget: HTMLElement }, run: () => void) {
  const btn = ev.currentTarget, line = btn.closest<HTMLElement>('[data-line]');
  // Nov 30: the ✦ menu folds away after a choice, so the box is brought to just under the ✦ (where the menu was).
  const star = btn.closest('.sayit')?.querySelector<HTMLElement>('.sayit-main');
  const y0 = btn.getBoundingClientRect().bottom;
  const before = new Set<Element>(line ? Array.from(line.querySelectorAll('*')) : []);
  run();
  if (!line) return;
  const scroller = (el: HTMLElement | null): HTMLElement => {
    for (let p = el?.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowY; if ((o === 'auto' || o === 'scroll') && p.scrollHeight > p.clientHeight) return p; }
    return (document.scrollingElement as HTMLElement) ?? document.documentElement;
  };
  const bring = () => {
    const fresh = Array.from(line.querySelectorAll<HTMLElement>('*')).find((e) => !before.has(e) && (!e.parentElement || before.has(e.parentElement)) && e.getBoundingClientRect().height > 20);
    if (!fresh) return;
    const top = star?.isConnected ? star.getBoundingClientRect().bottom : y0;
    const d = fresh.getBoundingClientRect().top - (top + 8);
    if (Math.abs(d) > 12) scroller(line).scrollBy({ top: d, behavior: 'smooth' });
  };
  window.setTimeout(bring, 220); window.setTimeout(bring, 650);
}
const MAPRE = /Sugya map|Perek map/;
// Nov 23: ✦ Go deeper, under the plain explanation: a kashya, a chakira, the halacha, the meforshim, or the wider inyan,
// each built from what Sefaria brings on this line (its meforshim and what it links to), made once and kept.
const DEEPER: [string, string][] = [['kashya', 'Kashya'], ['kashyamf', 'Meforshim’s kashya'], ['challenge', 'Sharp kashya'], ['chakira', 'Chakira'], ['halacha', 'Halacha'], ['meforshim', 'Meforshim'], ['rashitos', 'Rashi vs Tosafos'], ['compare', 'My reading vs Rashi'], ['widen', 'Widen it']]; // Nov 25: Rashi vs Tosafos side by side; Prepare, then compare
type Ex = { text?: string; sources?: string[]; err?: string; shown?: boolean; draft?: string; wait?: boolean };

// Nov 27: the terracotta ✦ is gone; what it had that the line's ✦ didn't comes here: for the line (Learn with me from
// here, Where it goes, By heart, Sit with me) and for the page (Sugya map, Ask about the whole page,
// Review, Listen, Source sheet, your own buttons). Given by the reader (SeferPanel), only on the line's last ✦.
export type MoreActs = { line: { label: string; run: () => void }[]; page: { label: string; run: () => void }[] };
export default function SayIt({ lineRef, piece, si, pshat, shown, wholeToo, more: acts }: { lineRef: string; piece?: string; si?: number; noChart?: boolean; pshat?: string[]; shown?: boolean; wholeToo?: boolean; more?: () => MoreActs }) {
  // Nov 27: every choice on every ✦, and the repeats folded together: Whole line is inside In my words; Sharp kashya
  // inside Kashya; Rashi vs Tosafos inside Meforshim; the Sugya map inside the Sugya chart; one Big picture (read,
  // hear, talk) instead of two buttons under the line.
  // Nov 26: in Sentence by sentence, the last sentence also offers the whole line's In my words: the same one made
  // (and kept) when the English is shown alone, so switching views shows what was already made.
  const K = `say:${lineRef}:${si ?? 0}`; // Nov 26: what's open here, and what came back, stays when he goes to Settings and back
  const [whole, setWhole] = useKept<string | null | 'wait' | 'err'>(`${K}:whole`, null);
  const [wholeOpen, setWholeOpen] = useKept(`${K}:wholeOpen`, false);
  // Nov 26: ✦ Simple: the move at its most basic, in the larger picture of the sugya (made once and kept).
  const [simple, setSimple] = useKept<string | null | 'wait' | 'err'>(`${K}:simple`, null);
  const [simpleOpen, setSimpleOpen] = useKept(`${K}:simpleOpen`, false);
  const [menu, setMenu] = useKept(`${K}:menu`, !!shown); // Nov 26: shown already when Aa → ✦ choices is Always shown
  const [grp, setGrp] = useState<SayGroup | null>(null); // Nov 30: the heading opened in the ✦ menu (Four headings)
  const shownBefore = useRef(shown);
  useEffect(() => { if (shownBefore.current !== shown) { shownBefore.current = shown; setMenu(!!shown); } else if (!wasKept(`${K}:menu`) && shown) setMenu(true); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps // Nov 26: the ✦ that opens the choices
  const [showPshat, setShowPshat] = useKept(`${K}:showPshat`, false);
  const prefs = useSayPrefs();
  const usedAt = useRef<Record<string, number>>({}); // the order under each heading, read when the menu opens (so nothing jumps under the finger)
  useEffect(() => { if (menu) usedAt.current = lastUsed(); }, [menu]);
  const [open, setOpen] = useKept(`${K}:open`, false);
  const [askOpen, setAskOpen] = useKept(`${K}:ask`, false);
  // Nov 26: ✦ Ask: his own question on the line, in his own words
  const [chart, setChart] = useKept(`${K}:chart`, false); // Nov 25: ✦ Sugya chart, beside In my words
  // Nov 27: the Sugya chart always comes up from the bottom (the road, design F), as in Learn with me, on the line he's on.
  useBackLayer(chart, () => setChart(false));
  const lm = lineRef.match(/^(.*):(\d+)(?:-\d+)?$/);
  const chartRef = lm ? lm[1] : lineRef, chartHere = lm ? Number(lm[2]) : 1;
  const chartTotal = useRef(chartHere);
  const linesOnPage = () => { const n = Array.from(document.querySelectorAll<HTMLElement>('.sefer-flow [data-line]')).filter((e) => /^\d+$/.test(e.dataset.line ?? '')).length; return Math.max(n, chartHere); };
  const goChartLine = (l: number) => {
    setChart(false);
    window.setTimeout(() => document.querySelector(`.sefer-flow [data-line="${l}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
  };
  const [text, setText] = useKept<string | null>(`${K}:text`, null);
  const [err, setErr] = useState('');
  // Nov 29: one ✦ Explain, with its depth inside (Simple · Plain · Whole move), and Ask always at its end. (Simple, In my
  // words and Pshat were three buttons; Big picture moved into the Sugya chart.)
  type Lvl = 'simple' | 'plain' | 'move';
  const [exp, setExp] = useKept(`${K}:exp`, false);
  const [lvl, setLvl] = useKept<Lvl>(`${K}:lvl`, (() => { try { const v = localStorage.getItem('chavrusa-explain-lvl') as Lvl; return v === 'move' ? 'move' : 'plain'; } catch { return 'plain'; } })());
  useEffect(() => { if (lvl === 'simple') setLvl('plain'); }, [lvl]); // eslint-disable-line react-hooks/exhaustive-deps -- Dec 1: Simple is its own bubble now
  const loadLvl = (l: Lvl) => {
    if (l === 'simple' && (!simple || simple === 'err')) { setSimple('wait'); post({ simple: true, piece: piece ?? '', si: si ?? 0 }).then((d) => setSimple(d.text || 'err')).catch(() => setSimple('err')); }
    if (l === 'plain' && !text) { setErr(''); post({ say: true, piece: piece ?? '', si: si ?? 0 }).then((d) => (d.text ? setText(d.text) : setErr(d.error || 'It couldn’t explain just now.'))).catch(() => setErr('It couldn’t explain just now.')); }
  };
  const pickLvl = (l: Lvl) => { setLvl(l); try { localStorage.setItem('chavrusa-explain-lvl', l); } catch { /* */ } loadLvl(l); };
  // Nov 29: opening Explain folds the ✦ menu away (unless the menu is set to be always shown), so the box opens right
  // at the line. On a computer it opens in the chavrusa panel instead (one at a time), and Settings can have it slide
  // up from the bottom.
  const toggleExplain = () => {
    const l: Lvl = lvl === 'move' && !pshat?.length ? 'simple' : lvl;
    if (!exp) { setLvl(l); loadLvl(l); if (!shown) setMenu(false); window.dispatchEvent(new CustomEvent('chavrusa-explain-open', { detail: K })); }
    setExp((v) => !v);
  };
  const expText = (): string => (lvl === 'simple' ? (simple && simple !== 'wait' && simple !== 'err' ? simple : '') : lvl === 'plain' ? (wholeOpen && typeof whole === 'string' && whole !== 'wait' && whole !== 'err' ? whole : text ?? '') : (pshat ?? []).join('\n'));
  // Dec 22: ＋ Go deeper, at the end of Explain: the whole line with the other meforshim and the sources, each tappable
  // (it was "Full depth", which no button opened any more). Only on a line of a sefer, not of his own.
  const [full, setFull] = useKept(`${K}:full`, false);
  const [fullText, setFullText] = useState('');
  const fullRef = lm && !/^Mine /.test(lineRef) && !/ on /i.test(lineRef) ? `${lm[1]}:${lm[2]}` : null;
  const [thread, setThread] = useKept<QA[]>(`${K}:thread`, []);
  const [q, setQ] = useState('');
  const inp = useRef<HTMLTextAreaElement | null>(null);
  // Dec 1: the Ask box is a field that grows with the question (the words were cut off in a one-line box); Enter asks.
  const grow = (el: HTMLTextAreaElement | null) => { if (!el) return; el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; };
  useEffect(() => { grow(inp.current); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ex, setEx] = useKept<Record<string, Ex>>(`${K}:ex`, {});
  const [exOrder, setExOrder] = useKept<string[]>(`${K}:exOrder`, []);
  const deeper = (k: string) => {
    if (ex[k]) { setExOrder((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k])); return; }
    if (k === 'compare') { setEx((e) => ({ ...e, compare: { draft: '' } })); setExOrder((o) => [...o, k]); return; } // he writes his reading first
    setEx((e) => ({ ...e, [k]: {} })); setExOrder((o) => [...o, k]);
    post({ expand: k, piece: piece ?? '', si: si ?? 0 })
      .then((d) => setEx((e) => ({ ...e, [k]: d.text ? { text: d.text, sources: d.sources ?? [] } : { err: d.error || 'It couldn’t go deeper just now.' } })))
      .catch(() => setEx((e) => ({ ...e, [k]: { err: 'It couldn’t go deeper just now.' } })));
  };
  const compareNow = () => {
    const mine = ex.compare?.draft?.trim(); if (!mine) return;
    setEx((e) => ({ ...e, compare: { ...e.compare, wait: true } }));
    post({ compare: mine })
      .then((d) => setEx((e) => ({ ...e, compare: d.text ? { text: d.text, draft: mine } : { err: d.error || 'It couldn’t compare just now.', draft: mine } })))
      .catch(() => setEx((e) => ({ ...e, compare: { err: 'It couldn’t compare just now.', draft: mine } })));
  };
  const post = (body: object) => fetch('/api/guide', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: lineRef, ...body }) }).then((r) => r.json());
  const go = () => {
    setOpen((v) => !v);
    if (open || text) return;
    setErr('');
    post({ say: true, piece: piece ?? '', si: si ?? 0 })
      .then((d) => (d.text ? setText(d.text) : setErr(d.error || 'It couldn’t explain just now.')))
      .catch(() => setErr('It couldn’t explain just now.'));
  };
  const anyText = exOrder.some((k) => !!ex[k]?.text); // Nov 29: Explain has its own Ask
  // Nov 26: coming back (from Settings, or a redraw): anything that was still on its way when he left is asked for again
  // (it was kept on the server, so it comes right back).
  useEffect(() => {
    if (exp) loadLvl(lvl);
    if (open && !text) post({ say: true, piece: piece ?? '', si: si ?? 0 }).then((d) => (d.text ? setText(d.text) : setErr(d.error || 'It couldn’t explain just now.'))).catch(() => setErr('It couldn’t explain just now.'));
    if (simpleOpen && (simple === 'wait' || simple === null)) { setSimple('wait'); post({ simple: true, piece: piece ?? '', si: si ?? 0 }).then((d) => setSimple(d.text || 'err')).catch(() => setSimple('err')); }
    if (wholeOpen && (whole === 'wait' || whole === null)) { setWhole('wait'); post({ say: true, piece: '', si: 0 }).then((d) => setWhole(d.text || 'err')).catch(() => setWhole('err')); }
    exOrder.forEach((k) => {
      const e = ex[k];
      if (!e || e.text || e.err || k === 'compare') return;
      post({ expand: k, piece: piece ?? '', si: si ?? 0 })
        .then((d) => setEx((x) => ({ ...x, [k]: d.text ? { text: d.text, sources: d.sources ?? [] } : { err: d.error || 'It couldn’t go deeper just now.' } })))
        .catch(() => setEx((x) => ({ ...x, [k]: { err: 'It couldn’t go deeper just now.' } })));
    });
    if (ex.compare?.wait) setEx((x) => ({ ...x, compare: { ...x.compare, wait: false } }));
    if (thread.some((x) => x.a === null)) setThread((t) => t.map((x) => (x.a === null ? { ...x, a: 'This was cut off when you left. Ask it again.', bad: true } : x)));
  }, [K]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dec 1: 🎙 Talk it over, on every ✦ result: the live voice picks up from what was just shown (SeferPanel → page).
  const talkOver = (what: string, said: string) => window.dispatchEvent(new CustomEvent('chavrusa-talk-about', { detail: { lineRef, what, text: said } }));
  const talkBtn = (what: string, said?: string | null) => said ? <button type="button" className="sayit-talk" onClick={(ev) => { ev.stopPropagation(); talkOver(what, said); }}>🎙 Talk it over</button> : null;
  const simpleFrom = useRef<{ left: number; top: number; right: number; bottom: number } | null>(null); // Nov 27: the bubble grows out of the button tapped
  useBackLayer(simpleOpen, () => setSimpleOpen(false));
  const goSimple = (ev?: { currentTarget: HTMLElement }) => {
    if (ev) { const r = ev.currentTarget.getBoundingClientRect(); simpleFrom.current = { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }
    setSimpleOpen((v) => !v);
    if (simple && simple !== 'err' && simple !== 'wait') return;
    setSimple('wait');
    post({ simple: true, piece: piece ?? '', si: si ?? 0 }).then((d) => setSimple(d.text || 'err')).catch(() => setSimple('err'));
  };
  const goWhole = () => {
    setWholeOpen((v) => !v);
    if (whole && whole !== 'err') return;
    setWhole('wait');
    post({ say: true, piece: '', si: 0 }).then((d) => setWhole(d.text || 'err')).catch(() => setWhole('err'));
  };
  const ask = () => {
    const qq = q.trim(); if (!qq || (!anyText && !askOpen && !exp && !shown)) return;
    if (shown && !askOpen && !exp) setAskOpen(true); // Dec 1: from the Ask box on top (always shown)
    const before = thread.filter((x) => x.a && !x.bad).map((x) => ({ q: x.q, a: x.a as string }));
    setThread((t) => [...t, { q: qq, a: null }]); setQ('');
    const put = (a: string, bad = false) => setThread((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a, bad } : x)));
    const more = exOrder.map((k) => (ex[k]?.text ? `\n${DEEPER.find((d) => d[0] === k)?.[1]}: ${ex[k]!.text}` : '')).join('');
    post({ ask: qq, card: `${piece ? `The sentence: ${piece}\n` : ''}${exp && expText() ? `What you told him about it (${lvl === 'simple' ? 'in simple words' : lvl === 'move' ? 'the pshat of the whole move' : 'plainly'}): ${expText()}\n${full && fullText ? `Going deeper you told him: ${fullText}\n` : ''}` : ''}${more}` || '(He asks about this line.)', thread: before })
      .then((d) => (d.text ? put(d.text) : put(d.error || 'It couldn’t answer just now.', true)))
      .catch(() => put('It couldn’t answer just now.', true));
  };
  const he = !!text && isHebText(text);
  // Nov 29: where Explain shows: in the chavrusa panel on a computer, from the bottom if chosen, else under the line.
  const root = useRef<HTMLSpanElement>(null);
  // (Only for lines in the reading screen itself, not in Mikraos Gedolos or Shnayim Mikra, which cover the panel.)
  const deskSlot = exp && typeof window !== 'undefined' && !!root.current?.closest('.st-source') && window.matchMedia('(min-width:1280px)').matches && !window.matchMedia('(pointer:coarse)').matches ? document.getElementById('desk-explain-slot') : null;
  const exMode: 'panel' | 'sheet' | 'inline' | 'bubble' = deskSlot ? 'panel' : prefs.explainAt === 'sheet' ? 'sheet' : prefs.explainAt === 'bubble' ? 'bubble' : 'inline';
  const exFrom = useRef<{ left: number; top: number; right: number; bottom: number } | null>(null); // Dec 21: the bubble grows out of the Explain button
  const place = lineRef.replace(/:(\d+)$/, ' · line $1').replace('Berakhot', 'Berachos');
  useBackLayer(exp && (exMode === 'sheet' || exMode === 'bubble'), () => setExp(false));
  // Only one Explain open in the panel at a time.
  useEffect(() => {
    const other = (e: Event) => { if ((e as CustomEvent).detail !== K && exp && exMode !== 'inline') setExp(false); };
    window.addEventListener('chavrusa-explain-open', other);
    return () => window.removeEventListener('chavrusa-explain-open', other);
  }, [exp, exMode, K]); // eslint-disable-line react-hooks/exhaustive-deps
  // The line being explained stays softly lit in the text (and, from the bottom, is brought up into view above it).
  useEffect(() => {
    if (!exp || exMode === 'inline') return;
    const line = root.current?.closest<HTMLElement>('[data-line]');
    if (!line) return;
    line.classList.add('sx-lit');
    if (exMode === 'sheet') window.setTimeout(() => { const r = line.getBoundingClientRect(); if (r.top < 60 || r.bottom > window.innerHeight * 0.4) line.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
    return () => line.classList.remove('sx-lit');
  }, [exp, exMode]);
  // Nov 27: every button under its heading (Understand, Challenge, Sources, Practice), each heading in the
  // order last used; icons; hidden ones left out altogether (Settings → The AI → The ✦ and its tools → ✦ buttons).
  type It = { id: string; icon: string; label: string; group: SayGroup; on?: boolean; act?: boolean; run: (ev: { currentTarget: HTMLElement }) => void };
  const cat = (id: string) => SAY_ITEMS.find((x) => x.id === id);
  const core = (id: string, on: boolean, run: It['run'], label?: string): It => { const c = cat(id)!; return { id, icon: c.icon, label: label ?? c.label, group: c.group, on, run }; };
  const menuBody = () => {
    const items: It[] = [
      core('simple', simpleOpen, (ev) => { goSimple(ev); if (!shown) setMenu(false); }), // Dec 1: the Simple bubble, back
      core('explain', exp, (ev) => { const r = ev.currentTarget.getBoundingClientRect(); exFrom.current = { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; toggleExplain(); }),
      core('catchup', false, () => window.dispatchEvent(new CustomEvent('chavrusa-catchup', { detail: { ref: lineRef } }))), // Nov 30
      core('chart', chart, () => { chartTotal.current = linesOnPage(); setChart((v) => !v); }),
      ...DEEPER.filter(([k]) => k !== 'challenge' && k !== 'rashitos').map(([k]) => core(k, exOrder.includes(k), () => deeper(k))),
      ...(shown ? [] : [core('ask', askOpen, () => { if (shown) { setAskOpen(true); window.setTimeout(() => inp.current?.focus(), 60); return; } if (exp) { window.setTimeout(() => inp.current?.focus(), 60); return; } setAskOpen((v) => !v); window.setTimeout(() => inp.current?.focus(), 60); })]), // Dec 1: always shown: the Ask box sits on top instead
      core('bechina', false, () => window.dispatchEvent(new Event('chavrusa-bechina'))), // Nov 28: test yourself (was in the ⋯ menu)
    ];
    const m = acts?.();
    if (m) {
      const split = (l: string) => { const mm = l.match(/^([^A-Za-z\s]+)\s+(.+)$/); const name = (mm ? mm[2] : l).replace(/\s*\((I’ll lead|you lead)\)$/, ''); return { icon: mm ? mm[1] : '✦', name }; };
      for (const x of m.line) { const { icon, name } = split(x.label), id = `l:${name}`, c = cat(id); items.push({ id, icon: c?.icon ?? icon, label: name, group: c?.group ?? 'Practice', run: (ev) => (/Learn with me/.test(x.label) ? x.run() : runHere(ev, x.run)) }); }
      for (const x of m.page.filter((y) => !MAPRE.test(y.label))) { const { icon, name } = split(x.label), id = `p:${name}`, c = cat(id); items.push({ id, icon: c?.icon ?? icon, label: name, group: c?.group ?? 'Practice', run: () => x.run() }); }
    }
    const shownItems = items.filter((x) => !prefs.hide.includes(x.id));
    const used = usedAt.current;
    const btn = (x: It) => <button key={x.id} type="button" className={`${x.on ? 'on' : ''}${x.act ? ' sayit-act' : ''}`} onClick={(ev) => { noteUse(x.id); x.run(ev); if (!shown) setMenu(false); /* Nov 30: the menu folds away, so what opens is right under the ✦ */ }}><span className="sayit-ic" aria-hidden="true">{x.icon}</span>{x.label}</button>;
    const inGroup = (g: SayGroup) => shownItems.filter((x) => x.group === g).map((x, i) => ({ x, i })).sort((a, b) => (used[b.x.id] ?? 0) - (used[a.x.id] ?? 0) || a.i - b.i).map((y) => y.x);
    // Nov 30: Four headings: just Understand, Challenge, Sources and Practice; tap one and only its buttons open.
    if (prefs.layout !== 'all') {
      const ICON: Record<SayGroup, string> = { Understand: '💡', Challenge: '❓', Sources: '📚', Practice: '✍️' };
      const gs = SAY_GROUPS.filter((g) => inGroup(g).length);
      return (
        <span className="sayit-menu sayit-layered">
          <span className="sayit-cats" role="tablist" aria-label="AI help">
            {gs.map((g) => (
              <button key={g} type="button" role="tab" aria-selected={grp === g} aria-expanded={grp === g} className={`sayit-cat${grp === g ? ' open' : ''}`} onClick={() => setGrp((v) => (v === g ? null : g))}>
                <span className="sayit-ic" aria-hidden="true">{ICON[g]}</span>{g}<span className="sayit-chev" aria-hidden="true">▾</span>
              </button>
            ))}
          </span>
          {grp && gs.includes(grp) && <span className="sayit-group sayit-layer" role="tabpanel">{inGroup(grp).map(btn)}</span>}
        </span>
      );
    }
    return (
      <span className="sayit-menu">
        {SAY_GROUPS.map((g) => {
          const inG = shownItems.filter((x) => x.group === g).map((x, i) => ({ x, i })).sort((a, b) => (used[b.x.id] ?? 0) - (used[a.x.id] ?? 0) || a.i - b.i).map((y) => y.x);
          return inG.length ? <span key={g} className="sayit-group"><span className="sayit-menu-sub">{g}</span>{inG.map(btn)}</span> : null;
        })}
      </span>
    );
  };
  // Dec 1: Explain has no levels to name now (Simple is its own bubble): only "This line" or "Whole move", when there is one
  const segEl = pshat?.length ? (
          <span className="sf-seg sayit-seg" role="radiogroup" aria-label="Explain">
            <button type="button" role="radio" aria-checked={lvl !== 'move'} className={lvl !== 'move' ? 'on' : ''} onClick={() => pickLvl('plain')}>This line</button>
            <button type="button" role="radio" aria-checked={lvl === 'move'} className={lvl === 'move' ? 'on' : ''} onClick={() => pickLvl('move')}>Whole move</button>
          </span>
  ) : null;
  const expBox = exp ? (
        <span className="sayit-box sayit-explain" role="region" aria-label="Explain">
          {exMode === 'inline' && <button type="button" className="sx-x" onClick={() => setExp(false)} aria-label="Close Explain">×</button>}
          {exMode !== 'sheet' && segEl}
          {lvl === 'simple' && (() => { const t = simple && simple !== 'wait' && simple !== 'err' ? simple : null; const h = !!t && isHebText(t); return <span className={`sayit-text ${h ? 'he-note' : ''}`} dir={h ? 'rtl' : 'ltr'}>{t ?? (simple === 'err' ? <>It couldn’t explain just now. <button type="button" className="linklike" onClick={() => { setSimple(null); loadLvl('simple'); }}>Try again</button></> : <span className="wait-dots"><span /><span /><span /></span>)}</span>; })()}
          {lvl === 'plain' && <>
          {wholeToo && (
            <span className="sf-seg sayit-seg" role="radiogroup" aria-label="Explain">
              <button type="button" role="radio" aria-checked={!wholeOpen} className={!wholeOpen ? 'on' : ''} onClick={() => { if (wholeOpen) setWholeOpen(false); }}>This sentence</button>
              <button type="button" role="radio" aria-checked={wholeOpen} className={wholeOpen ? 'on' : ''} onClick={() => { if (!wholeOpen) goWhole(); }}>Whole line</button>
            </span>
          )}
          {wholeToo && wholeOpen
            ? (() => { const h = typeof whole === 'string' && whole !== 'wait' && whole !== 'err' && isHebText(whole); return <span className={`sayit-text ${h ? 'he-note' : ''}`} dir={h ? 'rtl' : 'ltr'}>{!whole || whole === 'wait' ? <span className="wait-dots"><span /><span /><span /></span> : whole === 'err' ? 'It couldn’t explain just now.' : whole}</span>; })()
            : <span className={`sayit-text ${he ? 'he-note' : ''}`} dir={he ? 'rtl' : 'ltr'}>{text ?? (err || <span className="wait-dots"><span /><span /><span /></span>)}</span>}
          </>}
          {lvl === 'move' && (pshat ?? []).map((t, k) => { const h = isHebText(t); return <span key={k} className={`pshat ${h ? 'he-note' : ''}`} dir={h ? 'rtl' : 'ltr'}>{t}</span>; })}
          {talkBtn(lvl === 'move' ? 'Whole move' : 'Explain', expText())}
          {fullRef && lvl === 'plain' && !!expText() && (full
            ? <GoDeeper lineRef={fullRef} onText={setFullText} onClose={() => setFull(false)} />
            : <button type="button" className="sayit-inner" onClick={() => setFull(true)}>＋ Go deeper, with sources</button>)}
          {thread.map((x, i) => {
            const h = !!x.a && isHebText(x.a);
            return (
              <span key={i} className="sayit-qa">
                <span className="sayit-q" dir="auto">{x.q}</span>
                <span className={`sayit-a ${x.bad ? 'bad' : ''} ${h ? 'he-note' : ''}`} dir={h ? 'rtl' : 'ltr'}>{x.a ?? <span className="wait-dots"><span /><span /><span /></span>}</span>
              </span>
            );
          })}
          <form className="sayit-ask" onSubmit={(e) => { e.preventDefault(); ask(); }}>
            <textarea ref={inp} rows={1} value={q} onChange={(e) => setQ(e.target.value)} placeholder={thread.length ? 'Ask another…' : 'Ask about it…'} dir="auto" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }} enterKeyHint="send" />
            <MicDictate value={q} onText={setQ} />
            <button type="submit" disabled={!q.trim()}>Ask</button>
          </form>
        </span>
  ) : null;
  return (
    <span ref={root} className="sayit" onClick={(e) => e.stopPropagation()}>
      {/* Dec 1: with the choices always shown (Aa → Always shown), the four headings are simply there: no ✦ to open them */}
      {!shown && <button type="button" className={`sayit-btn sayit-main ${menu ? 'on' : ''}`} onClick={() => { if (!menu) usedAt.current = lastUsed(); setMenu((v) => !v); }} aria-expanded={menu} aria-label="AI help on this line">✦</button>}
      {exMode === 'inline' && expBox}
      {shown && !exp && !anyText && !askOpen && (
        <form className="sayit-ask sayit-ask-top" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <textarea ref={inp} rows={1} value={q} onChange={(e) => setQ(e.target.value)} placeholder={thread.length ? 'Ask another…' : 'Ask about this line…'} dir="auto" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }} enterKeyHint="send" />
          <MicDictate value={q} onText={setQ} />
          <button type="submit" disabled={!q.trim()}>Ask</button>
        </form>
      )}
      {(menu || shown) && menuBody()}
      {simpleOpen && <SimplePop onTalk={(t) => talkOver('Simple', t)} text={simple} line={(() => { const m = lineRef.match(/:(\d+)(?:-\d+)?$/); return m ? `Line ${m[1]}${si ? `, sentence ${si}` : ''}` : undefined; })()} from={simpleFrom.current} onClose={() => setSimpleOpen(false)} onRetry={() => { setSimple('wait'); post({ simple: true, piece: piece ?? '', si: si ?? 0 }).then((d) => setSimple(d.text || 'err')).catch(() => setSimple('err')); }} />}
      {exp && exMode === 'sheet' && <ExplainSheet place={place} seg={segEl} body={expBox} onClose={() => setExp(false)} />}
      {exp && exMode === 'bubble' && <ExplainPop from={exFrom.current} place={place} body={expBox} onClose={() => setExp(false)} />}
      {exp && exMode === 'panel' && deskSlot && createPortal(
        <div className="sx-panel" role="region" aria-label="Explain">
          <div className="sx-head"><span>💡 Explain<small>{place}</small></span><button type="button" onClick={() => setExp(false)} aria-label="Close">×</button></div>
          {expBox}
        </div>, deskSlot)}
      {chart && <SugyaChart refText={chartRef} title={/\d+[ab]$/.test(chartRef) ? 'Sugya chart' : /^Mishnah |^[A-Z][A-Za-z' ]+ \d+$/.test(chartRef) ? 'Perek chart' : 'Chart'} here={chartHere} total={chartTotal.current} onGo={goChartLine} onClose={() => setChart(false)} />}
      {(exOrder.length > 0 || (!exp && (anyText || askOpen))) && (
        <span className="sayit-box sayit-more" role="region" aria-label="Go deeper">
          {exOrder.map((k) => {
            const e = ex[k] ?? {};
            if (k === 'compare' && !e.text && !e.err) return (
              <span key={k} className="sayit-ex"><button type="button" className="sayit-ex-x" onClick={() => setExOrder((o) => o.filter((x) => x !== k))} aria-label="Close">×</button>
                <span className="sayit-ex-label">My reading vs Rashi</span>
                <form className="sayit-ask sayit-mine" onSubmit={(ev) => { ev.preventDefault(); compareNow(); }}>
                  <textarea value={e.draft ?? ''} onChange={(ev) => setEx((x) => ({ ...x, compare: { ...x.compare, draft: ev.target.value } }))} placeholder="How do you read this line? Work it out yourself, then compare with Rashi." rows={3} dir="auto" disabled={e.wait} />
                  <button type="submit" disabled={!e.draft?.trim() || e.wait}>{e.wait ? '…' : 'Compare'}</button>
                </form>
              </span>
            );
            const h = !!e.text && isHebText(e.text);
            // Sharp kashya: the kashya first; its answer waits for a tap, so he can try first.
            const cut = k === 'challenge' && e.text ? e.text.search(/\n?\s*ANSWER:/i) : -1;
            const kq = cut >= 0 ? e.text!.slice(0, cut).trim() : null;
            const ka = cut >= 0 ? e.text!.slice(cut).replace(/^\s*ANSWER:\s*/i, '').trim() : null;
            if (kq) return (
              <span key={k} className="sayit-ex"><button type="button" className="sayit-ex-x" onClick={() => setExOrder((o) => o.filter((x) => x !== k))} aria-label="Close">×</button>
                <span className="sayit-ex-label">Sharp kashya</span>
                <span className={`sayit-ex-text ${h ? 'he-note' : ''}`} dir={h ? 'rtl' : 'ltr'}>{kq}</span>
                {e.shown
                  ? <span className="sayit-ex-ans"><b>A possible answer: </b>{ka}</span>
                  : <button type="button" className="sayit-reveal" onClick={() => setEx((x) => ({ ...x, [k]: { ...x[k], shown: true } }))}>Think it over, then tap for an answer</button>}
                {talkBtn('Sharp kashya', kq)}
              </span>
            );
            return (
              <span key={k} className="sayit-ex"><button type="button" className="sayit-ex-x" onClick={() => setExOrder((o) => o.filter((x) => x !== k))} aria-label="Close">×</button>
                <span className="sayit-ex-label">{DEEPER.find((d) => d[0] === k)?.[1]}</span>
                <span className={`sayit-ex-text ${h ? 'he-note' : ''}`} dir={h ? 'rtl' : 'ltr'}>{e.text
                  ? (k === 'rashitos' ? e.text.split('\n').filter((l) => l.trim()).map((l, i) => { const mm = l.match(/^([^:]{2,30}):\s*(.*)$/); return <span key={i} className="sayit-rt">{mm ? <><b>{mm[1]}</b>{mm[2]}</> : l}</span>; }) : e.text)
                  : e.err ?? <span className="wait-dots"><span /><span /><span /></span>}</span>
                {!!e.sources?.length && <span className="sayit-ex-src">From: {e.sources.join(' · ')}</span>}
                {talkBtn(DEEPER.find((d) => d[0] === k)?.[1] ?? 'This', e.text)}
                {/* Dec 2: clearer wording, and only once the kashya is in (not under the loading dots) */}
                {k === 'kashya' && !!e.text && !exOrder.includes('challenge') && <button type="button" className="sayit-inner" onClick={() => deeper('challenge')}>＋ A sharper kashya of my own</button>}
                {k === 'meforshim' && !exOrder.includes('rashitos') && <button type="button" className="sayit-inner" onClick={() => deeper('rashitos')}>＋ Rashi and Tosafos side by side</button>}
              </span>
            );
          })}
          {!exp && (askOpen || anyText) && thread.map((x, i) => { // Nov 26: tapping Ask again folds the questions away (kept for next time)
            const h = !!x.a && isHebText(x.a);
            return (
              <span key={i} className="sayit-qa">
                <span className="sayit-q" dir="auto">{x.q}</span>
                <span className={`sayit-a ${x.bad ? 'bad' : ''} ${h ? 'he-note' : ''}`} dir={h ? 'rtl' : 'ltr'}>{x.a ?? <span className="wait-dots"><span /><span /><span /></span>}</span>
              </span>
            );
          })}
          {!exp && !shown && askOpen && !anyText && !thread.length && <span className="sayit-ex-label">Ask</span>}
          {!exp && (anyText || askOpen) && (
            <form className="sayit-ask" onSubmit={(e) => { e.preventDefault(); ask(); }}>
              <textarea ref={inp} rows={1} value={q} onChange={(e) => setQ(e.target.value)} placeholder={thread.length ? 'Push back or ask again…' : anyText ? 'Push back or ask…' : 'Ask about this line…'} dir="auto" onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }} enterKeyHint="send" />
              <MicDictate value={q} onText={setQ} />
              <button type="submit" disabled={!q.trim()}>Ask</button>
            </form>
          )}
        </span>
      )}
    </span>
  );
}
