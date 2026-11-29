'use client';
// Nov 29: Shnayim Mikra v'Echad Targum: the parsha pasuk by pasuk, each pasuk (read it twice) with Targum Onkelos under
// it (or Rashi, or both), perek after perek to the end of the parsha. With auto-scroll at his speed (it pauses when he
// touches the page), the ✦ on every pasuk (Explain, Kashya, Meforshim, Ask…), English if he wants, and his place kept
// so he can finish over the week. Nov 29: Read & translate built in: word or phrase translation under every pasuk, and
// 🔤 on each pasuk opens the Read & translate player (one piece at a time, ▶ Play, 🔊 Read aloud) from there. Opened from Library → Today's learning (the parsha) or the ⋯ menu in a Chumash.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '@/lib/back';
import SayIt from './SayIt';
import Taitch from './Taitch';
import Icon from './Icon';
import { addHistory } from '@/lib/history';

type Pos = { book: string; perek: number; pasuk: number };
type HeEn = { he: string; en: string };
type Perek = { perek: number; pesukim: string[]; en: string[]; onk: HeEn[]; rashi: HeEn[][] };
type Prefs = { third: 'onkelos' | 'rashi' | 'both'; english: boolean; speed: number; size: number; tr: 'off' | 'word' | 'phrase'; trLang: string; quick: boolean; trOn?: 'pasuk' | 'targum' | 'both' };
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
function TrInline({ refText, n, he, en, by, lang, quick }: { refText: string; n: number; he: string; en: string; by: 'word' | 'phrase'; lang: string; quick: boolean }) {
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
    const key = `${quick ? 'q' : ''}${by}|${lang}|${refText}:${n}`;
    if (!trGot.has(key)) {
      const pr = fetch('/api/taitch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refText, n, he, en, unit: by, lang, quick }) })
        .then((r) => r.json()).then((d) => { if (!d.pieces?.length) throw new Error('none'); return d.pieces; });
      trGot.set(key, pr); pr.catch(() => trGot.delete(key));
    }
    trGot.get(key)!.then((x) => { if (!gone) setPieces(x); }).catch(() => { if (!gone) setBad(true); });
    return () => { gone = true; };
  }, [seen, by, lang, quick, refText, n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={el} className="sm-tr" dir="rtl">
      {bad ? <span className="muted">—</span> : !pieces ? <span className="wait-dots"><span /><span /><span /></span>
        : pieces.map((x, i) => <span key={i} className="sm-tr-cell"><span className="sm-tr-he">{x.he}</span><span className="sm-tr-tr" dir="auto">{x.tr}</span></span>)}
    </div>
  );
}

export default function ShnayimMikra({ start, end, title, onClose }: { start: Pos; end?: Pos; title?: string; onClose: () => void }) {
  useBackLayer(true, onClose);
  const [p, setP] = useState<Prefs>(() => { const d: Prefs = { third: 'onkelos', english: false, speed: 4, size: 26, tr: 'off', trLang: 'en', quick: true }; try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return d; } });
  const set = (x: Partial<Prefs>) => setP((o) => { const n = { ...o, ...x }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* */ } return n; });
  const [perakim, setPerakim] = useState<Perek[]>([]);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [opts, setOpts] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [at, setAt] = useState<Pos>(start);
  const [tt, setTt] = useState<{ perek: number; pasuk: number } | null>(null); // Nov 29: Read & translate player on a pasuk
  const box = useRef<HTMLDivElement>(null);
  const lastPerek = Math.min(end?.perek ?? LEN[start.book] ?? start.perek, LEN[start.book] ?? 999);

  const load = async (perek: number) => {
    if (loading || perek > lastPerek || perakim.some((x) => x.perek === perek)) return;
    setLoading(true);
    try {
      const d = await fetch(`/api/mikraos?ref=${encodeURIComponent(`${start.book} ${perek}`)}&m=Rashi&en=1&onk=1`).then((r) => r.json());
      if (!d.pesukim?.length) throw new Error(d.error || 'The perek couldn’t be opened.');
      const rashi = (d.meforshim ?? []).find((m: { id: string }) => m.id === 'Rashi')?.perPasuk ?? [];
      setPerakim((o) => [...o, { perek, pesukim: d.pesukim, en: d.pesukimEn ?? [], onk: d.onkelos ?? [], rashi }].sort((a, b) => a.perek - b.perek));
    } catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(start.perek); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Open on the starting pasuk.
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current || !perakim.length) return;
    placed.current = true;
    window.setTimeout(() => box.current?.querySelector(`[data-p="${start.perek}:${start.pasuk}"]`)?.scrollIntoView({ block: 'start' }), 60);
  }, [perakim]); // eslint-disable-line react-hooks/exhaustive-deps

  // Nov 29: opening it counts as the last thing learned (Home's Return to your learning, and Recent), before any scrolling.
  useEffect(() => {
    try {
      localStorage.setItem('chavrusa_last', JSON.stringify({ kind: 'shnayim', ref: `${start.book} ${start.perek}:${start.pasuk}`, heRef: '', line: start.pasuk, title, pos: start, end, at: Date.now() }));
      addHistory({ key: `sm:${title ?? start.book}`, kind: 'shnayim', title: `Shnayim Mikra · ${title ?? start.book}`, ref: `${start.book} ${start.perek}:${start.pasuk}`, pos: start, end });
      window.dispatchEvent(new Event('chavrusa-last'));
    } catch { /* */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Auto-scroll: a steady glide at his speed; the next perek comes as he nears the end; any touch pauses it.
  useEffect(() => {
    if (!rolling) return;
    let raf = 0, last = performance.now(), carry = 0;
    const step = (t: number) => {
      const el = box.current; if (!el) return;
      carry += ((t - last) / 1000) * SPEEDS[p.speed]; last = t;
      const whole = Math.floor(carry); if (whole) { el.scrollTop += whole; carry -= whole; }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2 && !loading && (perakim[perakim.length - 1]?.perek ?? 0) >= lastPerek) { setRolling(false); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [rolling, p.speed, loading, perakim, lastPerek]);

  // Where he is: the pasuk at the top; kept, and the next perek loaded ahead.
  const onScroll = () => {
    const el = box.current; if (!el) return;
    if (el.scrollTop + el.clientHeight > el.scrollHeight - 900) { const last = perakim[perakim.length - 1]?.perek; if (last && last < lastPerek) void load(last + 1); }
    const top = el.getBoundingClientRect().top + 60;
    const items = Array.from(el.querySelectorAll('[data-p]')) as HTMLElement[];
    const cur = items.find((x) => x.getBoundingClientRect().bottom > top);
    if (cur) {
      const [pe, pa] = (cur.dataset.p ?? '').split(':').map(Number);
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
  return createPortal(
    <div className="sm" role="dialog" aria-label="Shnayim Mikra" style={{ ['--sm-size' as string]: `${p.size}px` }}>
      <div className="sm-head">
        <div className="sm-where"><b>שְׁנַיִם מִקְרָא וְאֶחָד תַּרְגּוּם</b><span>{title ? `${title} · ` : ''}{BOOKS[start.book] ?? start.book} {at.perek}:{at.pasuk}</span></div>
        <button className="tt-x" onClick={() => setOpts((v) => !v)} aria-label="Choices">{opts ? 'Done' : <Icon name="sliders" />}</button>
        <button className="tt-x" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
      </div>
      {opts && (
        <div className="sm-opts">
          <label>With each pasuk</label>
          <span className="tt-seg">{([['onkelos', 'Targum Onkelos'], ['rashi', 'Rashi'], ['both', 'Both']] as const).map(([k, t]) => <button key={k} className={p.third === k ? 'on' : ''} onClick={() => set({ third: k })}>{t}</button>)}</span>
          <label>Translate under each pasuk</label>
          <span className="tt-seg">{([['off', 'Off'], ['word', 'Word by word'], ['phrase', 'Phrase by phrase']] as const).map(([k, t]) => <button key={k} className={p.tr === k ? 'on' : ''} onClick={() => set({ tr: k })}>{t}</button>)}</span>
          {p.tr !== 'off' && <>
            <label>Under</label>
            <span className="tt-seg">{([['pasuk', 'The pasuk (Hebrew)'], ['targum', 'The Targum (Aramaic)'], ['both', 'Both']] as const).map(([k, t]) => <button key={k} className={(p.trOn ?? 'pasuk') === k ? 'on' : ''} onClick={() => set({ trOn: k })}>{t}</button>)}</span>
            <label>In</label>
            <span className="tt-seg">{([['en', 'English'], ['he', 'עברית'], ['yi', 'Yiddish'], ['es', 'Español'], ['fr', 'Français'], ['ru', 'Русский']] as const).map(([k, t]) => <button key={k} className={p.trLang === k ? 'on' : ''} onClick={() => set({ trLang: k })}>{t}</button>)}</span>
            <label>Made by</label>
            <span className="tt-seg">{([['quick', 'Quick (Haiku)'], ['full', 'Full (main model)']] as const).map(([k, t]) => <button key={k} className={(p.quick ? 'quick' : 'full') === k ? 'on' : ''} onClick={() => set({ quick: k === 'quick' })}>{t}</button>)}</span>
          </>}
          <label>English</label>
          <span className="tt-seg">{([['off', 'Off'], ['on', 'On']] as const).map(([k, t]) => <button key={k} className={(p.english ? 'on' : 'off') === k ? 'on' : ''} onClick={() => set({ english: k === 'on' })}>{t}</button>)}</span>
          <label>Size</label>
          <span className="tt-seg">{[22, 26, 30, 34, 39, 45].map((n, k) => <button key={n} className={p.size === n ? 'on' : ''} onClick={() => set({ size: n })}>{`A${'+'.repeat(k)}`}</button>)}</span>
          <p className="muted tt-help">Read each pasuk twice, then the Targum (Rashi may be learned in its place). The ✦ by each pasuk has Explain, Kashya, Meforshim, Ask and the rest. Auto-scroll glides at your speed and stops when you touch the page; your place is kept for the week.</p>
          <button className="tt-done" onClick={() => setOpts(false)}>Done</button>
        </div>
      )}
      <div className="sm-body" ref={box} onScroll={onScroll} onPointerDown={() => rolling && setRolling(false)}>
        {err && <p className="muted">{err}</p>}
        {!perakim.length && !err && <p className="muted"><span className="wait-dots"><span /><span /><span /></span> Opening the parsha…</p>}
        {shown.map(({ pk, i, pos, he }) => (
          <div key={`${pos.perek}:${pos.pasuk}`} className="sm-pasuk" data-p={`${pos.perek}:${pos.pasuk}`}>
            {i === 0 && <div className="sm-perek">פרק {pos.perek}</div>}
            <div className="sm-mikra" dir="rtl"><span className="sm-n">{pos.pasuk}</span>{untag(he)} <span className="sm-x2" title="Read it twice">×2</span></div>
            {p.tr !== 'off' && (p.trOn ?? 'pasuk') !== 'targum' && <TrInline refText={`${start.book} ${pos.perek}`} n={pos.pasuk} he={untag(he)} en={untag(pk.en[i] ?? '')} by={p.tr} lang={p.trLang} quick={p.quick} />}
            {(p.third === 'onkelos' || p.third === 'both') && pk.onk[i]?.he && <div className="sm-onk" dir="rtl"><span className="sm-lbl">תרגום</span>{untag(pk.onk[i].he)}</div>}
            {p.tr !== 'off' && (p.trOn ?? 'pasuk') !== 'pasuk' && (p.third === 'onkelos' || p.third === 'both') && pk.onk[i]?.he && <TrInline refText={`Onkelos ${start.book} ${pos.perek}`} n={pos.pasuk} he={untag(pk.onk[i].he)} en={untag(pk.onk[i].en ?? '')} by={p.tr} lang={p.trLang} quick={p.quick} />}
            {(p.third === 'rashi' || p.third === 'both') && (pk.rashi[i] ?? []).length > 0 && <div className="sm-rashi" dir="rtl"><span className="sm-lbl">רש״י</span>{pk.rashi[i].map((c, k) => <span key={k} className="sm-rc"><Bold t={c.he} /> </span>)}</div>}
            {p.english && pk.en[i] && <div className="sm-en">{untag(pk.en[i])}</div>}
            <div className="sm-ai"><SayIt lineRef={`${start.book} ${pos.perek}:${pos.pasuk}`} /><button className="sm-tt" onClick={() => { setRolling(false); setTt({ perek: pos.perek, pasuk: pos.pasuk }); }}>🔤 Read &amp; translate</button></div>
          </div>
        ))}
        {loading && perakim.length > 0 && <p className="muted"><span className="wait-dots"><span /><span /><span /></span></p>}
        {done && !loading && <div className="sm-end">✓ {title ?? 'The parsha'} is done. Yasher koach!</div>}
      </div>
      {tt && (() => { const pk = perakim.find((x) => x.perek === tt.perek); return pk ? <Taitch refText={`${start.book} ${tt.perek}`} he={pk.pesukim.map(untag)} en={pk.en.map(untag)} start={tt.pasuk} onClose={() => setTt(null)} onLine={(l) => box.current?.querySelector(`[data-p="${tt.perek}:${l}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })} /> : null; })()}
      <div className="sm-foot">
        <button className="tt-nav" onClick={() => set({ speed: Math.max(0, p.speed - 1) })} aria-label="Slower">−</button>
        <button className={`tt-play${rolling ? ' on' : ''}`} onClick={() => setRolling((v) => !v)}>{rolling ? <><Icon name="pause" size={16} /> Pause</> : <><Icon name="play" size={16} /> Auto-scroll</>}<small className="sm-speed">{p.speed + 1}</small></button>
        <button className="tt-nav" onClick={() => set({ speed: Math.min(SPEEDS.length - 1, p.speed + 1) })} aria-label="Faster">+</button>
      </div>
    </div>,
    document.body,
  );
}

/** Where he stopped last time, if it's from the last week (to pick up the parsha). */
export function shnayimPlace(): (Pos & { title?: string; end?: Pos }) | null {
  try { const v = JSON.parse(localStorage.getItem(PLACE) || 'null'); return v && Date.now() - (v.at ?? 0) < 7 * 864e5 ? v : null; } catch { return null; }
}
