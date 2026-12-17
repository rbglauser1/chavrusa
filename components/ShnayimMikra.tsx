'use client';
// Nov 29: Shnayim Mikra v'Echad Targum: the parsha pasuk by pasuk, each pasuk (read it twice) with Targum Onkelos under
// it (or Rashi, or both), perek after perek to the end of the parsha. With auto-scroll at his speed (it pauses when he
// touches the page), the ✦ on every pasuk (Explain, Kashya, Meforshim, Ask…), English if he wants, and his place kept
// so he can finish over the week. Nov 29: Read & translate built in: word or phrase translation under every pasuk, and
// 🔤 on each pasuk opens the Read & translate player (one piece at a time, ▶ Play, 🔊 Read aloud) from there. Opened from Library → Today's learning (the parsha) or the ⋯ menu in a Chumash.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '@/lib/back';
import SayIt from './SayIt';
import Taitch from './Taitch';
import Icon from './Icon';
import { addHistory } from '@/lib/history';
import type { Settings } from '@/lib/config';
import { markLearned, smMark, smMarks, streak, windowHole } from '@/lib/focus';
import NoteAdd from './NoteAdd';
import { stripNikud } from '@/lib/hebrew';

type Pos = { book: string; perek: number; pasuk: number };
type HeEn = { he: string; en: string };
type Perek = { perek: number; pesukim: string[]; en: string[]; onk: HeEn[]; rashi: HeEn[][] };
type Prefs = { third: 'onkelos' | 'rashi' | 'both'; english: boolean; speed: number; size: number; tr: 'off' | 'word' | 'phrase'; trLang: string; quick: boolean; trOn?: 'pasuk' | 'targum' | 'both';
  // Dec 2: each its own choice: the pasuk written out twice (the second a little smaller), the Targum on or off, Rashi on
  // or off (no longer one in place of the other), and the translation under any of the pasuk, the Targum, Rashi.
  twice?: boolean; onk?: boolean; rashi?: boolean; trPasuk?: boolean; trTargum?: boolean; trRashi?: boolean;
  // Dec 2: Rashi's letters here: Rashi script, plain Times New Roman, or the app's own choice (Settings → Fonts)
  rFont?: 'rashi' | 'noto' | 'tnr' | 'app'; // Dec 2: 'rashi' = the app's own Rashi script (Mekorot Rashi), 'noto' = Noto Rashi
  rashiSonnet?: boolean; // Dec 2: Rashi's translation by Claude Sonnet (off: the same as the rest)
  onkSize?: number; rashiSize?: number; // Dec 2: sliders: the pasuk (size), the Targum and Rashi each its own size
  doneBox?: boolean; // Dec 3: a box by each pasuk to mark it done (on unless turned off)
  aiBtn?: boolean; rtBtn?: boolean;
  noteBtn?: boolean; // Dec 3: ✎ Note on each pasuk (on unless turned off; Settings → Notes off hides it too) // Dec 2: the ✦ and the 🔤 Read & translate on each pasuk, each optional (on unless turned off)
  trPasukIn?: boolean; // Dec 2: the pasuk word by word with its translation right under each word, in place of the plain pasuk
};
const KEY = 'chavrusa-shnayim', PLACE = 'chavrusa-shnayim-place';
const SPEEDS = [6, 9, 12, 16, 21, 27, 34, 42, 52, 64]; // pixels a second
const BOOKS: Record<string, string> = { Genesis: 'בראשית', Exodus: 'שמות', Leviticus: 'ויקרא', Numbers: 'במדבר', Deuteronomy: 'דברים' };
const LEN: Record<string, number> = { Genesis: 50, Exodus: 40, Leviticus: 27, Numbers: 36, Deuteronomy: 34 };
const untag = (t: string) => t.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/[\u0002\u0003]/g, '').replace(/\{[פס]\}/g, '').replace(/\s+/g, ' ').trim();
function Bold({ t }: { t: string }) {
  const parts = t.replace(/<[^>]+>/g, '').split(/(\u0002[^\u0003]*\u0003)/);
  return <>{parts.map((p, i) => (p.startsWith('\u0002') ? <b key={i}>{p.slice(1, -1)}</b> : <span key={i}>{p}</span>))}</>;
}
export type ShnayimPos = Pos;
const after = (a: Pos, b: Pos) => a.book === b.book && (a.perek > b.perek || (a.perek === b.perek && a.pasuk > b.pasuk));

// Nov 29: Read & translate inside Shnayim Mikra: under each pasuk, word by word or phrase by phrase, each piece with its
// meaning (the same taitch as Read & translate, made once and kept), fetched only as the pasuk comes into view.
const trGot = new Map<string, Promise<{ he: string; tr: string }[]>>();
function TrInline({ refText, n, he, en, by, lang, quick, mid, size, lead, cls }: { refText: string; n: number; he: string; en: string; by: 'word' | 'phrase'; lang: string; quick: boolean; mid?: boolean; size?: number; lead?: React.ReactNode; cls?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  const [pieces, setPieces] = useState<{ he: string; tr: string }[] | null>(null);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    const e = el.current; if (!e || seen) return;
    const io = new IntersectionObserver((xs) => { if (xs.some((x) => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: '600px 0px' });
    io.observe(e); return () => io.disconnect();
  }, [seen]);
  useEffect(() => {
    if (!seen) return;
    let gone = false; setPieces(null); setBad(false);
    const key = `${mid ? 'm' : quick ? 'q' : ''}${by}|${lang}|${refText}:${n}`;
    if (!trGot.has(key)) {
      const pr = fetch('/api/taitch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refText, n, he, en, unit: by, lang, quick, mid: !!mid }) })
        .then((r) => r.json()).then((d) => { if (!d.pieces?.length) throw new Error('none'); return d.pieces; });
      trGot.set(key, pr); pr.catch(() => trGot.delete(key));
    }
    trGot.get(key)!.then((x) => { if (!gone) setPieces(x); }).catch(() => { if (!gone) setBad(true); });
    return () => { gone = true; };
  }, [seen, by, lang, quick, mid, refText, n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={el} className={`sm-tr${by === 'phrase' ? ' sm-ph' : ''}${cls ? ` ${cls}` : ''}`} dir="rtl" style={size ? { ['--tr-size' as string]: `${size}px` } : undefined}>
      {lead}{bad ? <span className="muted">—</span> : !pieces ? <span className="wait-dots"><span /><span /><span /></span>
        : pieces.map((x, i) => <span key={i} className="sm-tr-cell"><span className="sm-tr-he">{x.he}</span><span className="sm-tr-tr" dir="auto">{x.tr}</span></span>)}
    </div>
  );
}

type Rg = { start: Pos; end?: Pos; title?: string };
type ParshaRow = { name: string; he: string; start: string; end?: string; aliyos?: string[] };
const ALIYOS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שביעי', 'מפטיר'];
const posOf = (r?: string): Pos | undefined => { const m = r?.match(/^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) (\d+):(\d+)$/); return m ? { book: m[1], perek: +m[2], pasuk: +m[3] } : undefined; };
const parshaCache = new Map<string, Promise<ParshaRow[]>>();
const parshiyosOf = (book: string) => {
  if (!parshaCache.has(book)) {
    const pr = fetch(`/api/library?book=${encodeURIComponent(book)}`).then((r) => r.json()).then((d) => (d.parshiyos ?? []) as ParshaRow[]);
    parshaCache.set(book, pr); pr.catch(() => parshaCache.delete(book));
  }
  return parshaCache.get(book)!;
};

export default function ShnayimMikra({ start: start0, end: end0, title: title0, onClose, settings, onSettings }: { start: Pos; end?: Pos; title?: string; onClose: () => void; settings?: Settings; onSettings?: (x: Partial<Settings>) => void }) {
  useBackLayer(true, onClose);
  // Dec 3: what's open can change from inside (the ▾ picker: a parsha, or a perek on), so it is kept here.
  const [rg, setRg] = useState<Rg>({ start: start0, end: end0, title: title0 });
  const { start, end, title } = rg;
  const gen = useRef(0);
  const [go, setGo] = useState(false); // the picker
  const target = useRef<Pos | null>(null); // Dec 3: an aliyah to go to, once its perek has loaded
  const [goBook, setGoBook] = useState(start0.book);
  const [rows, setRows] = useState<ParshaRow[] | null>(null);
  useEffect(() => { if (!go) return; let gone = false; setRows(null); parshiyosOf(goBook).then((x) => { if (!gone) setRows(x); }).catch(() => { if (!gone) setRows([]); }); return () => { gone = true; }; }, [go, goBook]);
  const openRange = (x: Rg) => {
    gen.current++; placed.current = false; target.current = null;
    setRg(x); setPerakim([]); setLoading(false); setErr(''); setAt(x.start); setCur(0); setRolling(false); setGo(false); setTt(null);
    box.current?.scrollTo({ top: 0 });
  };
  const scrollToPos = (a: Pos) => window.setTimeout(() => box.current?.querySelector(`[data-p="${a.perek}:${a.pasuk}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
  // Dec 3: to an aliyah: in the parsha that's open, scroll there (loading the perakim on the way); else open its parsha there.
  const goAliyah = (r: ParshaRow, a: Pos) => {
    setGo(false);
    if (title === r.name && start.book === a.book) {
      if (perakim.some((x) => x.perek === a.perek)) { scrollToPos(a); return; }
      target.current = a; const last = perakim[perakim.length - 1]?.perek; if (last && !loading) void load(last + 1);
      return;
    }
    const s0 = posOf(r.start); if (!s0) return;
    openRange({ start: s0, end: posOf(r.end), title: r.name }); target.current = a;
  };
  const openParsha = (r: ParshaRow) => { const s = posOf(r.start); if (s) openRange({ start: s, end: posOf(r.end), title: r.name }); };
  // Opened again from the Library while open: go there.
  const firstProps = useRef(true);
  useEffect(() => { if (firstProps.current) { firstProps.current = false; return; } openRange({ start: start0, end: end0, title: title0 }); }, [start0.book, start0.perek, start0.pasuk, title0]); // eslint-disable-line react-hooks/exhaustive-deps
  // The next parsha, for the end of this one.
  const [nextP, setNextP] = useState<ParshaRow | null>(null);
  useEffect(() => {
    setNextP(null); if (!end) return; let gone = false;
    const books = Object.keys(BOOKS), bi = books.indexOf(start.book);
    parshiyosOf(start.book).then(async (xs) => {
      const k = xs.findIndex((x) => x.name === title || x.end === `${end.book} ${end.perek}:${end.pasuk}`);
      let nx: ParshaRow | undefined = k >= 0 ? xs[k + 1] : undefined;
      if (!nx && k >= 0 && bi >= 0 && bi < books.length - 1) nx = (await parshiyosOf(books[bi + 1]))[0];
      if (!gone && nx) setNextP(nx);
    }).catch(() => {});
    return () => { gone = true; };
  }, [rg]); // eslint-disable-line react-hooks/exhaustive-deps
  const [p, setP] = useState<Prefs>(() => {
    const d: Prefs = { third: 'onkelos', english: false, speed: 4, size: 26, tr: 'off', trLang: 'en', quick: true };
    let x: Prefs = d; try { x = { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* */ }
    // Dec 2: the old one-of choices carried over into the new separate ones
    const y = { ...x, onk: x.onk ?? x.third !== 'rashi', rashi: x.rashi ?? x.third !== 'onkelos', trPasuk: x.trPasuk ?? (x.trOn ?? 'pasuk') !== 'targum', trTargum: x.trTargum ?? (x.trOn ?? 'pasuk') !== 'pasuk', trRashi: x.trRashi ?? false, rFont: x.rFont ?? 'rashi', onkSize: x.onkSize ?? Math.round(x.size * .78), rashiSize: x.rashiSize ?? Math.round(x.size * .66) };
    // Dec 2: Off is now per piece (the pasuk, the Targum, Rashi); the row above only says word by word or phrase by phrase
    return y.tr === 'off' ? { ...y, tr: 'word', trPasuk: false, trTargum: false, trRashi: false } : y;
  });
  const set = (x: Partial<Prefs>) => setP((o) => { const n = { ...o, ...x }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* */ } return n; });
  const [perakim, setPerakim] = useState<Perek[]>([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [opts, setOpts] = useState(false);
  const [rolling, setRolling] = useState(false);
  // Dec 16: full screen: a double tap anywhere on the text (not on a button) shows just the pesukim; again, ⤡ or Back to return.
  const [full, setFull] = useState(false);
  useBackLayer(full, () => setFull(false));
  const lastTap = useRef(0);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const on = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest('button, a, input, textarea, select, label, [contenteditable], [role="button"], .sm-check')) { lastTap.current = 0; return; }
      const now = Date.now();
      if (now - lastTap.current < 320) { lastTap.current = 0; setFull((v) => !v); setGo(false); setOpts(false); }
      else lastTap.current = now;
    };
    el.addEventListener('click', on, true);
    return () => el.removeEventListener('click', on, true);
  });
  const [at, setAt] = useState<Pos>(start);
  const [tt, setTt] = useState<{ perek: number; pasuk: number } | null>(null);
  const [marks, setMarks] = useState<Record<string, number>>(() => smMarks()); // Dec 3: pesukim marked done this week
  // Dec 3: his notes on these pesukim (from here or from the Sefer), shown under each pasuk; ✎ Note adds one.
  const notesOn = settings?.notes !== false;
  const [pnotes, setPnotes] = useState<Record<string, { id: string; text: string; on?: string }[]>>({});
  const notesKey = useRef('');
  const [cur, setCur] = useState(0); // Dec 3: the pasuk you're on (for one at a time and the glow): at the reading point
  const [win, setWin] = useState<string | null>(null); // Dec 3: a small win
  const cheerUp = (t: string) => { setWin(t); window.setTimeout(() => setWin((w) => (w === t ? null : w)), 3200); };
  const [whereCard, setWhereCard] = useState(false); // Dec 3: "Where was I?" after a few minutes away
  useEffect(() => {
    let away = 0;
    const vis = () => { if (document.hidden) away = Date.now(); else if (away && Date.now() - away > 3 * 60_000 && settings?.whereWasI !== false) setWhereCard(true); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [settings?.whereWasI]); // Nov 29: Read & translate player on a pasuk
  const box = useRef<HTMLDivElement>(null);
  const lastPerek = Math.min(end?.perek ?? LEN[start.book] ?? start.perek, LEN[start.book] ?? 999);

  const load = async (perek: number) => {
    if (loading || perek > lastPerek || perakim.some((x) => x.perek === perek)) return;
    setLoading(true);
    const g = gen.current;
    try {
      const d = await fetch(`/api/mikraos?ref=${encodeURIComponent(`${start.book} ${perek}`)}&m=Rashi&en=1&onk=1`).then((r) => r.json());
      if (!d.pesukim?.length) throw new Error(d.error || 'The perek couldn’t be opened.');
      const rashi = (d.meforshim ?? []).find((m: { id: string }) => m.id === 'Rashi')?.perPasuk ?? [];
      if (g !== gen.current) return; // another parsha was picked meanwhile
      setPerakim((o) => o.some((x) => x.perek === perek) ? o : [...o, { perek, pesukim: d.pesukim, en: d.pesukimEn ?? [], onk: d.onkelos ?? [], rashi }].sort((a, b) => a.perek - b.perek));
    } catch (e) { if (g === gen.current) setErr((e as Error).message); }
    finally { if (g === gen.current) setLoading(false); }
  };
  useEffect(() => { void load(start.perek); }, [rg]); // eslint-disable-line react-hooks/exhaustive-deps
  // Open on the starting pasuk.
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || !perakim.length) return;
    placed.current = true;
    window.setTimeout(() => box.current?.querySelector(`[data-p="${start.perek}:${start.pasuk}"]`)?.scrollIntoView({ block: 'start' }), 60);
  }, [perakim]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = target.current; if (!t || !perakim.length) return;
    if (perakim.some((x) => x.perek === t.perek)) { target.current = null; scrollToPos(t); return; }
    const last = perakim[perakim.length - 1].perek;
    if (!loading && last < t.perek) void load(last + 1);
  }, [perakim, loading]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dec 3: the picker and the choices close with Back (or a swipe back), Done, or a tap on the text below.
  useBackLayer(go, () => setGo(false));
  useBackLayer(opts, () => setOpts(false));

  useEffect(() => {
    if (!notesOn) return;
    const refs = perakim.map((x) => `${start.book} ${x.perek}`);
    const get = (force: boolean) => {
      const k = refs.join('|'); if (!force && k === notesKey.current) return; notesKey.current = k;
      Promise.all(refs.map((r) => fetch(`/api/notes?ref=${encodeURIComponent(r)}`).then((x) => x.json()).then((d) => ({ r, notes: (d.notes ?? []) as { id: string; n: number; text: string; on?: string; created: string }[] })).catch(() => ({ r, notes: [] }))))
        .then((xs) => { const m: Record<string, { id: string; text: string; on?: string }[]> = {}; for (const { r, notes } of xs) for (const x of [...notes].sort((a, b) => a.created.localeCompare(b.created))) { const key = `${r.replace(/^.* /, '')}:${x.n}`; (m[key] ??= []).push(x); } setPnotes(m); });
    };
    get(false);
    const on = () => get(true);
    window.addEventListener('chavrusa-notes', on);
    return () => window.removeEventListener('chavrusa-notes', on);
  }, [perakim, notesOn]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nov 29: opening it counts as the last thing learned (Home's Return to your learning, and Recent), before any scrolling.
  useEffect(() => {
    try {
      localStorage.setItem('chavrusa_last', JSON.stringify({ kind: 'shnayim', ref: `${start.book} ${start.perek}:${start.pasuk}`, heRef: '', line: start.pasuk, title, pos: start, end, at: Date.now() }));
      addHistory({ key: `sm:${title ?? start.book}`, kind: 'shnayim', title: `Shnayim Mikra · ${title ?? start.book}`, ref: `${start.book} ${start.perek}:${start.pasuk}`, pos: start, end });
      window.dispatchEvent(new Event('chavrusa-last'));
    } catch { /* */ }
  }, [rg]); // eslint-disable-line react-hooks/exhaustive-deps
  // Auto-scroll: a steady glide at his speed; the next perek comes as he nears the end; any touch pauses it.
  useEffect(() => {
    if (!rolling) return;
    let raf = 0, last = performance.now(), carry = 0;
    const step = (t: number) => {
      const el = box.current; if (!el) return;
      carry += ((t - last) / 1000) * SPEEDS[p.speed]; last = t;
      const whole = Math.floor(carry); if (whole) { el.scrollTop += whole; carry -= whole; }
      // Dec 16: the page can only scroll whole pixels, so at the slow speeds it moved a pixel every few frames (choppy).
      // The part of a pixel in between is now shown by sliding the text up by that fraction, so it glides.
      el.style.setProperty('--sm-sub', carry.toFixed(3));
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2 && !loading && (perakim[perakim.length - 1]?.perek ?? 0) >= lastPerek) { setRolling(false); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); box.current?.style.removeProperty('--sm-sub'); };
  }, [rolling, p.speed, loading, perakim, lastPerek]);

  // Where he is: the pasuk at the top; kept, and the next perek loaded ahead.
  const onScroll = () => {
    const el = box.current; if (!el) return;
    if (el.scrollTop + el.clientHeight > el.scrollHeight - 900) { const last = perakim[perakim.length - 1]?.perek; if (last && last < lastPerek) void load(last + 1); }
    const top = el.getBoundingClientRect().top + 60;
    const items = Array.from(el.querySelectorAll('[data-p]')) as HTMLElement[];
    { const r = el.getBoundingClientRect(), mid = r.top + r.height * 0.42; const k = items.findIndex((x) => x.getBoundingClientRect().bottom > mid); if (k >= 0 && k !== cur) setCur(k); }
    const topEl = items.find((x) => x.getBoundingClientRect().bottom > top);
    if (topEl) {
      const [pe, pa] = (topEl.dataset.p ?? '').split(':').map(Number);
      if (pe && pa && (pe !== at.perek || pa !== at.pasuk)) {
        const pos = { book: start.book, perek: pe, pasuk: pa }; setAt(pos);
        try {
          localStorage.setItem(PLACE, JSON.stringify({ ...pos, title, end, at: Date.now() }));
          // Nov 29: Home's "Return to your learning" picks up Shnayim Mikra too, when it was the last thing learned.
          localStorage.setItem('chavrusa_last', JSON.stringify({ kind: 'shnayim', ref: `${pos.book} ${pos.perek}:${pos.pasuk}`, heRef: '', line: pos.pasuk, title, pos, end, at: Date.now() }));
          addHistory({ key: `sm:${title ?? pos.book}`, kind: 'shnayim', title: `Shnayim Mikra · ${title ?? pos.book}`, ref: `${pos.book} ${pos.perek}:${pos.pasuk}`, pos, end });
          window.dispatchEvent(new Event('chavrusa-last'));
        } catch { /* */ }
      }
    }
  };

  const shown = perakim.flatMap((pk) => pk.pesukim.map((he, i) => ({ pk, i, pos: { book: start.book, perek: pk.perek, pasuk: i + 1 } as Pos, he })))
    .filter((x) => !(x.pos.perek === start.perek && x.pos.pasuk < start.pasuk && !!end)) // the parsha begins mid-perek
    .filter((x) => !end || !after(x.pos, end));
  const done = !!end && perakim.some((x) => x.perek === end.perek);
  // Dec 3: Focus help (Settings → Focus help) here too: the reading window, one pasuk at a time, a soft glow on the
  // pasuk you're on, small wins, and "Where was I?" on coming back after a few minutes away. And a box by each pasuk
  // to mark it done, with the count in the header (the sense of getting somewhere).
  const fh = { window: settings?.focusMode === 'window', one: !!settings?.oneLine, glow: !!settings?.glowLine, wins: settings?.wins !== false, where: settings?.whereWasI !== false };
  const keyOf = (x: Pos) => `${x.book} ${x.perek}:${x.pasuk}`;
  const total = done ? shown.length : 0;
  const nDone = shown.filter((x) => marks[keyOf(x.pos)]).length;
  const toggleMark = (x: Pos) => {
    const k = keyOf(x), on = !marks[k];
    setMarks(smMark(k, on));
    if (!on) return;
    markLearned();
    const n = nDone + 1;
    if (fh.wins && total && n === total) cheerUp(`✓ The whole parsha! Yasher koach${streak() > 1 ? ` · 🔥 ${streak()} days in a row` : ''}`);
    else if (fh.wins && n % 5 === 0) cheerUp(`✓ ${n} pesukim${streak() > 1 ? ` · 🔥 ${streak()} days in a row` : ''}`);
  };
  const goOne = (d: number) => {
    const k = Math.max(0, Math.min(shown.length - 1, cur + d));
    setCur(k);
    box.current?.querySelector<HTMLElement>(`[data-p="${shown[k]?.pos.perek}:${shown[k]?.pos.pasuk}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  return createPortal(
    <div className={`sm${full ? ' sm-full' : ''}`} role="dialog" aria-label="Shnayim Mikra" style={{ ['--sm-size' as string]: `${p.size}px`, ['--sm-onk' as string]: `${p.onkSize ?? 20}px`, ['--sm-rashi' as string]: `${p.rashiSize ?? 17}px` }}>
      <div className="sm-head">
        <button className="sm-where" onClick={() => { setGoBook(start.book); setGo((v) => !v); setOpts(false); }} aria-expanded={go}><b>שְׁנַיִם מִקְרָא וְאֶחָד תַּרְגּוּם</b><span>{title ? `${title} · ` : ''}{BOOKS[start.book] ?? start.book} {at.perek}:{at.pasuk}{p.doneBox !== false && nDone > 0 ? <b className="sm-count"> · ✓ {nDone}{total ? ` of ${total}` : ''}</b> : null} <span className="sm-caret">▾</span></span></button>
        <button className="tt-x" onClick={() => { if (go) { setGo(false); return; } setOpts((v) => !v); }} aria-label={go || opts ? 'Done' : 'Choices'}>{go || opts ? 'Done' : <Icon name="sliders" />}</button>
        <button className="tt-x" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
      </div>
      {go && (
        <div className="sm-go">
          {(() => {
            const r = goBook === start.book ? rows?.find((x) => x.name === title) : undefined;
            const al = (r?.aliyos ?? []).map(posOf).filter(Boolean) as Pos[];
            if (!r || al.length < 2) return null;
            const curA = al.reduce((k, a, i) => (a.perek < at.perek || (a.perek === at.perek && a.pasuk <= at.pasuk) ? i : k), 0);
            return (<>
              <label>Aliyah · {r.name}</label>
              <div className="sm-go-aliyos">{al.map((a, i) => <button key={i} className={i === curA ? 'on' : ''} onClick={() => goAliyah(r, a)}><b>{ALIYOS[i] ?? i + 1}</b><small>{a.perek}:{a.pasuk}</small></button>)}</div>
            </>);
          })()}
          <div className="sm-go-books">{Object.entries(BOOKS).map(([b, he]) => <button key={b} className={goBook === b ? 'on' : ''} onClick={() => setGoBook(b)}>{he}</button>)}</div>
          <label>Parsha</label>
          <div className="sm-go-parshiyos">
            {rows === null ? <span className="wait-dots"><span /><span /><span /></span>
              : !rows.length ? <span className="muted">Couldn’t reach the list just now.</span>
              : rows.map((r) => <button key={r.start} className={title === r.name && start.book === goBook ? 'on' : ''} onClick={() => openParsha(r)}><b>{r.he}</b><small>{r.name}</small></button>)}
          </div>
          <label>Perek <small className="muted">(reads on from there)</small></label>
          <div className="sm-go-perakim">{Array.from({ length: LEN[goBook] ?? 0 }, (_, k) => k + 1).map((n) => <button key={n} className={!end && start.book === goBook && at.perek === n ? 'on' : ''} onClick={() => openRange({ start: { book: goBook, perek: n, pasuk: 1 } })}>{n}</button>)}</div>
          <button className="sm-go-done" onClick={() => setGo(false)}>Done</button>
        </div>
      )}
      {opts && (
        <div className="sm-opts">
          <label>The pasuk</label>
          <span className="tt-seg">{([['once', 'Once, ×2'], ['twice', 'Written twice']] as const).map(([k, t]) => <button key={k} className={(p.twice ? 'twice' : 'once') === k ? 'on' : ''} onClick={() => set({ twice: k === 'twice' })}>{t}</button>)}</span>
          <label>Translation of the pasuk</label>
          <span className="tt-seg">{([['off', 'Off'], ['under', 'Under it'], ['in', 'With translation']] as const).map(([k, t]) => <button key={k} className={(!p.trPasuk ? 'off' : p.trPasukIn ? 'in' : 'under') === k ? 'on' : ''} onClick={() => set({ trPasuk: k !== 'off', trPasukIn: k === 'in' })}>{t}</button>)}</span>
          <label>Targum Onkelos</label>
          <span className="tt-seg">{([['off', 'Off'], ['on', 'On'], ['tr', 'With translation']] as const).map(([k, t]) => <button key={k} className={(!p.onk ? 'off' : p.trTargum ? 'tr' : 'on') === k ? 'on' : ''} onClick={() => set({ onk: k !== 'off', trTargum: k === 'tr' })}>{t}</button>)}</span>
          <label>Rashi</label>
          <span className="tt-seg">{([['off', 'Off'], ['on', 'On'], ['tr', 'With translation']] as const).map(([k, t]) => <button key={k} className={(!p.rashi ? 'off' : p.trRashi ? 'tr' : 'on') === k ? 'on' : ''} onClick={() => set({ rashi: k !== 'off', trRashi: k === 'tr' })}>{t}</button>)}</span>
          {p.rashi && <>
            <label>Rashi&rsquo;s letters</label>
            <span className="tt-seg">{([['rashi', 'Rashi script'], ['noto', 'Rashi script (modern)'], ['tnr', 'Times New Roman'], ['app', 'As in the app']] as const).map(([k, t]) => <button key={k} className={(p.rFont ?? 'rashi') === k ? 'on' : ''} onClick={() => set({ rFont: k })}>{t}</button>)}</span>
          </>}
          <p className="muted tt-help" style={{ marginTop: 2 }}>With translation: each word (or phrase) with its translation right under it, in place of the plain text.</p>
          <label>Translate</label>
          <span className="tt-seg">{([['word', 'Word by word'], ['phrase', 'Phrase by phrase']] as const).map(([k, t]) => <button key={k} className={p.tr === k ? 'on' : ''} onClick={() => set({ tr: k })}>{t}</button>)}</span>
          {p.tr === 'phrase' && onSettings && <>
            <label>Phrases (the whole app)</label>
            <span className="tt-seg">{([['side', 'As they run'], ['center', 'Centered']] as const).map(([k, t]) => <button key={k} className={(settings?.phCenter ? 'center' : 'side') === k ? 'on' : ''} onClick={() => onSettings?.({ phCenter: k === 'center' })}>{t}</button>)}</span>
          </>}
          <label>In</label>
          <span className="tt-seg">{([['en', 'English'], ['he', 'עברית'], ['yi', 'Yiddish'], ['es', 'Español'], ['fr', 'Français'], ['ru', 'Русский']] as const).map(([k, t]) => <button key={k} className={p.trLang === k ? 'on' : ''} onClick={() => set({ trLang: k })}>{t}</button>)}</span>
          {p.rashi && p.trRashi && <>
            <label>Rashi&rsquo;s translation made by</label>
            <span className="tt-seg">{([['same', 'Same as the rest'], ['sonnet', 'Claude Sonnet']] as const).map(([k, t]) => <button key={k} className={(p.rashiSonnet ? 'sonnet' : 'same') === k ? 'on' : ''} onClick={() => set({ rashiSonnet: k === 'sonnet' })}>{t}</button>)}</span>
            <p className="muted tt-help" style={{ marginTop: 2 }}>Rashi is terse and abbreviated, where the quick model can slip. Sonnet is surer and costs about 20 times more (roughly $1.50–4 for a parsha&rsquo;s Rashi, once, then kept).</p>
          </>}
          <label>Made by</label>
          <span className="tt-seg">{([['quick', 'Quick (Haiku)'], ['full', 'Full (main model)']] as const).map(([k, t]) => <button key={k} className={(p.quick ? 'quick' : 'full') === k ? 'on' : ''} onClick={() => set({ quick: k === 'quick' })}>{t}</button>)}</span>
          <label>Mark each pasuk done</label>
          <span className="tt-seg">{([['on', 'On'], ['off', 'Off']] as const).map(([k, t]) => <button key={k} className={(p.doneBox !== false ? 'on' : 'off') === k ? 'on' : ''} onClick={() => set({ doneBox: k === 'on' })}>{t}</button>)}</span>
          <label>On each pasuk</label>
          <span className="tt-seg">{([['aiBtn', '✦ AI'], ['rtBtn', '🔤 Read & translate'], ['noteBtn', '✎ Note']] as const).map(([k, t]) => <button key={k} className={p[k] !== false ? 'on' : ''} aria-pressed={p[k] !== false} onClick={() => set({ [k]: p[k] === false } as Partial<Prefs>)}>{p[k] !== false ? '✓ ' : ''}{t}</button>)}</span>
          <label>English</label>
          <span className="tt-seg">{([['off', 'Off'], ['on', 'On']] as const).map(([k, t]) => <button key={k} className={(p.english ? 'on' : 'off') === k ? 'on' : ''} onClick={() => set({ english: k === 'on' })}>{t}</button>)}</span>
          <p className="muted tt-help" style={{ margin: '6px 0 0' }}>Each translation underneath follows its text&rsquo;s size, a little smaller.</p>
          <label>The pasuk (Hebrew)</label>
          <div className="range sm-range"><input type="range" min={18} max={48} step={1} value={p.size ?? 18} onChange={(e) => set({ size: Number(e.target.value) })} aria-label="The pasuk (Hebrew)" /><span className="sm-sz-he" dir="rtl" style={{ fontSize: p.size }}>בְּרֵאשִׁית</span></div>
          <label>The Targum (Aramaic)</label>
          <div className="range sm-range"><input type="range" min={14} max={40} step={1} value={p.onkSize ?? 14} onChange={(e) => set({ onkSize: Number(e.target.value) })} aria-label="The Targum (Aramaic)" /><span className="sm-sz-he" dir="rtl" style={{ fontSize: p.onkSize }}>בְּקַדְמִין</span></div>
          <label>Rashi</label>
          <div className="range sm-range"><input type="range" min={12} max={36} step={1} value={p.rashiSize ?? 12} onChange={(e) => set({ rashiSize: Number(e.target.value) })} aria-label="Rashi" /><span className="sm-sz-rashi" dir="rtl" style={{ fontSize: p.rashiSize }}>בראשית ברא</span></div>
          <p className="muted tt-help">Read each pasuk twice, then the Targum (Rashi may be learned in its place); each piece can be turned on or off, and the word-by-word translation put under any of them. The ✦ by each pasuk has Explain, Kashya, Meforshim, Ask and the rest. Auto-scroll glides at your speed and stops when you touch the page; your place is kept for the week.</p>
          <button className="tt-done" onClick={() => setOpts(false)}>Done</button>
        </div>
      )}
      <div className="sm-body" data-rolling={rolling ? 'on' : undefined} data-rfont={p.rFont ?? 'rashi'} ref={box} onScroll={onScroll} onPointerDown={() => rolling && setRolling(false)} onClickCapture={(e) => { if (go || opts) { e.stopPropagation(); e.preventDefault(); setGo(false); setOpts(false); } }}>
        {err && <p className="muted">{err}</p>}
        {!perakim.length && !err && <p className="muted"><span className="wait-dots"><span /><span /><span /></span> Opening the parsha…</p>}
        {shown.map(({ pk, i, pos, he }, idx) => (
          <div key={`${pos.perek}:${pos.pasuk}`} className={`sm-pasuk${marks[keyOf(pos)] ? ' sm-done' : ''}${(fh.glow || fh.one) && idx === cur ? ' sm-on' : ''}${fh.one && idx !== cur ? ' sm-faint' : ''}`} data-p={`${pos.perek}:${pos.pasuk}`} onClick={fh.one && idx !== cur ? () => goOne(idx - cur) : undefined}>
            {i === 0 && <div className="sm-perek">פרק {pos.perek}</div>}
            {p.trPasuk && p.trPasukIn
              ? <TrInline refText={`${start.book} ${pos.perek}`} n={pos.pasuk} he={untag(he)} en={untag(pk.en[i] ?? '')} by={p.tr === 'phrase' ? 'phrase' : 'word'} lang={p.trLang} quick={p.quick} size={p.size} lead={<span className="sm-n">{pos.pasuk}</span>} />
              : <div className="sm-mikra" dir="rtl"><span className="sm-n">{pos.pasuk}</span>{untag(he)}{!p.twice && <> <span className="sm-x2" title="Read it twice">×2</span></>}</div>}
            {p.twice && <div className="sm-mikra sm-again" dir="rtl">{untag(he)}</div>}
            {p.trPasuk && !p.trPasukIn && <TrInline refText={`${start.book} ${pos.perek}`} n={pos.pasuk} he={untag(he)} en={untag(pk.en[i] ?? '')} by={p.tr === 'phrase' ? 'phrase' : 'word'} lang={p.trLang} quick={p.quick} size={Math.round(p.size * .72)} />}
            {p.onk && !p.trTargum && pk.onk[i]?.he && <div className="sm-onk" dir="rtl"><span className="sm-lbl">תרגום</span>{untag(pk.onk[i].he)}</div>}
            {p.trTargum && p.onk && pk.onk[i]?.he && <><span className="sm-lbl sm-lbl-tr">תרגום</span><TrInline refText={`Onkelos ${start.book} ${pos.perek}`} n={pos.pasuk} he={untag(pk.onk[i].he)} en={untag(pk.onk[i].en ?? '')} by={p.tr === 'phrase' ? 'phrase' : 'word'} lang={p.trLang} quick={p.quick} size={p.onkSize} /></>}
            {p.rashi && !p.trRashi && (pk.rashi[i] ?? []).length > 0 && <div className="sm-rashi" dir="rtl"><span className="sm-lbl">רש״י</span>{pk.rashi[i].map((c, k) => <span key={k} className="sm-rc"><Bold t={c.he} /> </span>)}</div>}
            {p.trRashi && p.rashi && (pk.rashi[i] ?? []).length > 0 && <><span className="sm-lbl sm-lbl-tr">רש״י</span><TrInline refText={`Rashi on ${start.book} ${pos.perek}`} n={pos.pasuk} he={pk.rashi[i].map((c) => untag(c.he)).join(' ')} en={pk.rashi[i].map((c) => untag(c.en ?? '')).join(' ')} by={p.tr === 'phrase' ? 'phrase' : 'word'} lang={p.trLang} quick={p.quick} cls="sm-tr-rashi" size={p.rashiSize} mid={!!p.rashiSonnet} /></>}
            {p.english && pk.en[i] && <div className="sm-en">{untag(pk.en[i])}</div>}
            {notesOn && (pnotes[`${pos.perek}:${pos.pasuk}`] ?? []).length > 0 && <div className="sm-notes">{pnotes[`${pos.perek}:${pos.pasuk}`].map((x) => <div key={x.id} className="sm-note" dir="auto">✎ {x.text}</div>)}</div>}
            {(p.doneBox !== false || p.aiBtn !== false || p.rtBtn !== false || (notesOn && p.noteBtn !== false)) && <div className="sm-ai">{p.doneBox !== false && <button className={`sm-check${marks[keyOf(pos)] ? ' on' : ''}`} onClick={(e) => { e.stopPropagation(); toggleMark(pos); }} aria-pressed={!!marks[keyOf(pos)]} aria-label={marks[keyOf(pos)] ? 'Done (tap to undo)' : 'Mark this pasuk done'}>{marks[keyOf(pos)] ? '✓' : ''}</button>}{p.aiBtn !== false && <SayIt lineRef={`${start.book} ${pos.perek}:${pos.pasuk}`} />}{p.rtBtn !== false && <button className="sm-tt" onClick={() => { setRolling(false); setTt({ perek: pos.perek, pasuk: pos.pasuk }); }}>🔤 Read &amp; translate</button>}{notesOn && p.noteBtn !== false && <NoteAdd refText={`${start.book} ${pos.perek}`} n={pos.pasuk} on="Shnayim Mikra" quote={stripNikud(untag(he)).split(' ').slice(0, 7).join(' ')} label="✎ Note" />}</div>}
          </div>
        ))}
        {loading && perakim.length > 0 && <p className="muted"><span className="wait-dots"><span /><span /><span /></span></p>}
        {done && !loading && <div className="sm-end">✓ {title ?? 'The parsha'} is done. Yasher koach!{nextP && <button className="sm-next" onClick={() => openParsha(nextP)}>Next: {nextP.he} · {nextP.name} ›</button>}</div>}
      </div>
      {tt && (() => { const pk = perakim.find((x) => x.perek === tt.perek); return pk ? <Taitch refText={`${start.book} ${tt.perek}`} he={pk.pesukim.map(untag)} en={pk.en.map(untag)} start={tt.pasuk} onClose={() => setTt(null)} onLine={(l) => box.current?.querySelector(`[data-p="${tt.perek}:${l}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })} /> : null; })()}
      {full && (
        <div className="sm-fullbar">
          <button className={rolling ? 'on' : ''} onClick={() => setRolling((v) => !v)} aria-label={rolling ? 'Pause' : 'Auto-scroll'}><Icon name={rolling ? 'pause' : 'play'} size={15} /></button>
          <button onClick={() => setFull(false)} aria-label="Exit full screen">⤡</button>
        </div>
      )}
      <div className="sm-foot">
        <button className="tt-nav" onClick={() => set({ speed: Math.max(0, p.speed - 1) })} aria-label="Slower">−</button>
        <button className={`tt-play${rolling ? ' on' : ''}`} onClick={() => setRolling((v) => !v)}>{rolling ? <><Icon name="pause" size={16} /> Pause</> : <><Icon name="play" size={16} /> Auto-scroll</>}<small className="sm-speed">{p.speed + 1}</small></button>
        <button className="tt-nav" onClick={() => set({ speed: Math.min(SPEEDS.length - 1, p.speed + 1) })} aria-label="Faster">+</button>
      </div>
      {fh.one && shown.length > 0 && <div className="sm-one"><button onClick={() => goOne(-1)} disabled={cur <= 0}>‹ Back</button><span>{shown[cur] ? `${shown[cur].pos.perek}:${shown[cur].pos.pasuk}` : ''}</span><button onClick={() => goOne(1)} disabled={cur >= shown.length - 1}>Next ›</button></div>}
      {win && <div className="sm-win" role="status">{win}</div>}
      {whereCard && shown[cur] && (
        <div className="sm-where-card" role="dialog" aria-label="Where was I?">
          <b>↩ Where was I?</b>
          <p className="muted">{BOOKS[start.book] ?? start.book} {shown[cur].pos.perek}:{shown[cur].pos.pasuk}{title ? ` · ${title}` : ''}</p>
          {cur > 0 && shown[cur - 1].pk.en[shown[cur - 1].i] && <p><span className="muted">Just before: </span>{untag(shown[cur - 1].pk.en[shown[cur - 1].i])}</p>}
          {shown[cur].pk.en[shown[cur].i] && <p><span className="muted">Now: </span>{untag(shown[cur].pk.en[shown[cur].i])}</p>}
          <button className="tt-done" onClick={() => setWhereCard(false)}>Got it</button>
        </div>
      )}
      {fh.window && <div className="read-window sm-rw" aria-hidden="true"><div style={windowHole(settings?.windowSize ?? 5, settings?.windowDark ?? 5, settings?.theme === 'midnight')} /></div>}
    </div>,
    document.body,
  );
}

/** Where he stopped last time, if it's from the last week (to pick up the parsha). */
export function shnayimPlace(): (Pos & { title?: string; end?: Pos }) | null {
  try { const v = JSON.parse(localStorage.getItem(PLACE) || 'null'); return v && Date.now() - (v.at ?? 0) < 7 * 864e5 ? v : null; } catch { return null; }
}
