'use client';
// Nov 29: Read & translate (taitch), for any sefer in the library: the siddur, Chumash, Mishnah, Gemara, any sefer.
// The line is cut word by word, phrase by phrase, or line by line, and each piece shows (and, if he wants, is read
// aloud: the Hebrew, then its meaning) with its translation in the language he chose.
// - Translation: "Library" (Sefaria's own translation: whole lines, or phrase by phrase where the library marks the
//   word-for-word part) or "Simple" (a short taitch for each piece, made once per line and kept).
// - Show: one piece at a time (big), or the whole line with each piece's meaning under it.
// - ▶ Play: the piece shows, then its translation, then the next, by itself (no sound). 🔊 Read aloud: the same, spoken.
// - Tap any piece to go to it; ‹ › go piece by piece and on to the next line. The sefer behind follows the line.
// His choices are kept on this device.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointer } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '@/lib/back';
import { pairPhrases } from '@/lib/interlinear';
import { spellName } from '@/lib/hebrew';
import Icon from './Icon';

type By = 'word' | 'phrase' | 'line';
type Src = 'library' | 'simple';
type Lang = 'en' | 'he' | 'yi' | 'es' | 'fr' | 'ru';
type Prefs = { by: By; src: Src; lang: Lang; show: 'one' | 'all' | 'flow'; speed?: 'slow' | 'normal' | 'brisk' | 'fast' | 'faster'; ramp?: boolean; quick?: boolean };
type Piece = { he: string; tr: string };
const KEY = 'chavrusa-taitch';
const LANGS: [Lang, string][] = [['en', 'English'], ['he', 'עברית'], ['yi', 'Yiddish'], ['es', 'Español'], ['fr', 'Français'], ['ru', 'Русский']];
const strip = (t: string) => t.replace(/<[^>]+>/g, '').replace(/[\u0002\u0003]/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const got = new Map<string, Promise<Piece[]>>();
const audioOf = new Map<string, string>();

function Seg<T extends string>({ value, options, onPick }: { value: T; options: [T, string][]; onPick: (v: T) => void }) {
  return <span className="tt-seg">{options.map(([k, t]) => <button key={k} type="button" className={value === k ? 'on' : ''} onClick={() => onPick(k)}>{t}</button>)}</span>;
}

// A moment of silence (a tiny WAV), played inside the tap to unlock sound on the iPhone.
const SILENCE = (() => {
  const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
  const w = (o: number, t: string) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
  b.fill(128, 44);
  let bin = ''; b.forEach((x) => { bin += String.fromCharCode(x); });
  return typeof btoa === 'function' ? `data:audio/wav;base64,${btoa(bin)}` : '';
})();
export default function Taitch({ refText, he, en, enB, start, onLine, onClose }: {
  refText: string; he: string[]; en: string[]; enB?: (string | undefined)[]; start: number; onLine?: (n: number) => void; onClose: () => void;
}) {
  useBackLayer(true, onClose);
  const total = he.length;
  const [p, setP] = useState<Prefs>(() => {
    const d: Prefs = { by: 'phrase', src: 'library', lang: ((typeof document !== 'undefined' && document.documentElement.dataset.ailang) as Lang) || 'en', show: 'one' };
    if (!LANGS.some(([k]) => k === d.lang)) d.lang = 'en';
    try { return { ...d, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return d; }
  });
  const set = (x: Partial<Prefs>) => setP((o) => { const n = { ...o, ...x }; try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* */ } return n; });
  const [n, setN] = useState(Math.min(Math.max(1, start), total || 1)); // 1-based line
  const [k, setK] = useState(0); // the piece
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [tick, setTick] = useState(0);
  const [opts, setOpts] = useState(false);
  // Nov 29: the panel can be made taller or shorter: drag its top (or tap ⤢ for the whole screen); kept on this device.
  const [h, setH] = useState<number>(() => { try { return Number(localStorage.getItem('chavrusa-taitch-h')) || 72; } catch { return 72; } });
  const drag = useRef<{ y: number; h: number } | null>(null);
  const setHeight = (v: number) => { const c = Math.max(35, Math.min(96, Math.round(v))); setH(c); try { localStorage.setItem('chavrusa-taitch-h', String(c)); } catch { /* */ } };
  const grab = {
    onPointerDown: (e: RPointer) => { drag.current = { y: e.clientY, h }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); },
    onPointerMove: (e: RPointer) => { const d = drag.current; if (!d) return; setHeight(d.h + ((d.y - e.clientY) / window.innerHeight) * 100); },
    onPointerUp: () => { drag.current = null; },
    onPointerCancel: () => { drag.current = null; },
  };
  const [play, setPlay] = useState<'off' | 'wait' | 'on'>('off');
  const audio = useRef<HTMLAudioElement | null>(null);
  const [sayErr, setSayErr] = useState('');
  // Nov 29: ▶ Play (no sound): the word or phrase shows, then its translation, then the next one, by itself, line after
  // line, at his speed (Slow · Normal · Fast). Any tap on ‹ › or a piece stops it.
  const [auto, setAuto] = useState(false);
  const [phase, setPhase] = useState<'he' | 'tr'>('tr');
  const ramp = useRef(1); // Nov 29: Speed up as I go: each line a little faster
  const timer = useRef<number | null>(null);
  const clearT = () => { if (timer.current) window.clearTimeout(timer.current); timer.current = null; };
  const stopAuto = () => { clearT(); setAuto(false); setPhase('tr'); };
  const playing = useRef(false);

  // The library's own pieces, when it has them (English only; no word by word).
  const library = (i: number): Piece[] | null => {
    const t = strip(en[i - 1] ?? ''), h = strip(he[i - 1] ?? '');
    if (!t || !h || p.lang !== 'en') return null;
    if (p.by === 'line') return [{ he: h, tr: t }];
    if (p.by === 'phrase') { const pr = pairPhrases(he[i - 1], enB?.[i - 1], en[i - 1], 'phrase'); return pr && pr.length > 1 ? pr.map((x) => ({ he: strip(x.he), tr: strip(x.en) })) : null; }
    return null;
  };
  const simple = (i: number): Promise<Piece[]> => {
    const key = `${p.quick ? 'q' : ''}${p.by}|${p.lang}|${refText}:${i}`;
    if (!got.has(key)) {
      const pr = fetch('/api/taitch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refText, n: i, he: strip(he[i - 1] ?? ''), en: strip(en[i - 1] ?? ''), unit: p.by, lang: p.lang, quick: !!p.quick }) })
        .then((r) => r.json()).then((d) => { if (!d.pieces?.length) throw new Error(d.error || 'none'); return d.pieces as Piece[]; });
      got.set(key, pr); pr.catch(() => got.delete(key));
    }
    return got.get(key)!;
  };
  const piecesOf = (i: number): { lib: Piece[] | null; ai: Promise<Piece[]> | null } => {
    const lib = p.src === 'library' ? library(i) : null;
    return { lib, ai: lib ? null : simple(i) };
  };

  useEffect(() => {
    let gone = false;
    setErr(''); setPieces(null); setNote('');
    const { lib, ai } = piecesOf(n);
    if (p.src === 'library' && !lib) setNote(p.lang !== 'en' ? 'The library has English only, so this is the simple translation.' : p.by === 'word' ? 'The library has no word-by-word translation, so this is the simple one.' : 'The library has no phrase-by-phrase here, so this is the simple one.');
    if (lib) setPieces(lib);
    else ai!.then((x) => { if (!gone) setPieces(x); }).catch((e) => { if (!gone) setErr(String((e as Error).message) === 'none' ? 'It couldn’t be translated just now.' : String((e as Error).message)); });
    if (n < total && !library(n + 1)) void simple(n + 1).catch(() => {}); // the next line, ready
    onLine?.(n);
    return () => { gone = true; };
  }, [n, p.by, p.src, p.lang, p.quick, tick]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (pieces) setK((v) => Math.min(v, pieces.length - 1)); }, [pieces]);
  useEffect(() => () => { audio.current?.pause(); }, []);
  const stop = () => { playing.current = false; audio.current?.pause(); setPlay('off'); stopAuto(); };
  useEffect(() => { if (playing.current) { audio.current?.pause(); } }, [p.by, p.src, p.lang]);

  const next = () => { stop(); if (pieces && k < pieces.length - 1) setK(k + 1); else if (n < total) { setN(n + 1); setK(0); } };
  const back = () => { stop(); if (k > 0) setK(k - 1); else if (n > 1) { setN(n - 1); setK(9999); } };

  // 🔊 the line, piece by piece (the Hebrew, then its meaning), the shown piece following along; then the next line.
  const speakLine = async (ps: Piece[], from: number) => {
    const script = ps.slice(from).map((x) => `${x.he}. ${x.tr}.`).join(' ');
    const key = `${p.by}|${p.lang}|${p.src}|${refText}:${n}:${from}`;
    let url = audioOf.get(key);
    if (!url) {
      const r = await fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: script }) });
      if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d?.error || 'The voice couldn’t be made just now.'); }
      url = URL.createObjectURL(await r.blob()); audioOf.set(key, url);
    }
    if (!playing.current) return;
    // Nov 29: one sound player, started by the tap itself (the iPhone won't let a page start sound later, after the
    // voice has been fetched); each line is played on that same player.
    const a = audio.current ?? new Audio(); audio.current = a;
    a.src = url;
    const w = ps.slice(from).map((x) => x.he.length * 1.4 + x.tr.length), sum = w.reduce((s, x) => s + x, 0) || 1;
    a.ontimeupdate = () => {
      if (!a.duration) return;
      let at = (a.currentTime / a.duration) * sum, i = 0;
      while (i < w.length - 1 && at > w[i]) { at -= w[i]; i++; }
      setK(from + i);
    };
    a.onended = () => {
      if (!playing.current) return;
      if (n < total) { setN((v) => v + 1); setK(0); } else stop();
    };
    await a.play(); setPlay('on');
  };
  useEffect(() => {
    if (!playing.current || !pieces) return;
    setPlay('wait');
    speakLine(pieces, 0).catch((e) => { setSayErr(String((e as Error)?.message || 'Read aloud couldn’t play.')); stop(); });
  }, [pieces]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = () => {
    if (playing.current) { stop(); return; }
    if (!pieces) return;
    playing.current = true; setPlay('wait'); setSayErr('');
    // Unlock sound now, inside the tap: play a moment of silence on the player the lines will use.
    try {
      const a = audio.current ?? new Audio(); audio.current = a;
      a.src = SILENCE; a.play().catch(() => {});
    } catch { /* optional */ }
    speakLine(pieces, k).catch((e) => {
      const m = String((e as Error)?.message || '');
      setSayErr(/NotAllowed|interact|gesture/i.test(m) ? 'Your phone blocked the sound. Tap Read aloud again.' : m && !/^Load failed|Failed to fetch/i.test(m) ? m : 'Read aloud couldn’t play just now. Check the connection and try again.');
      stop();
    });
  };

  useEffect(() => {
    if (!auto || !pieces) return;
    const x = pieces[k]; if (!x) return;
    const f = (p.speed === 'slow' ? 1.6 : p.speed === 'brisk' ? 0.8 : p.speed === 'fast' ? 0.6 : p.speed === 'faster' ? 0.4 : 1) * (p.ramp ? ramp.current : 1);
    clearT();
    if (phase === 'he') timer.current = window.setTimeout(() => setPhase('tr'), f * (700 + x.he.length * 70));
    else timer.current = window.setTimeout(() => {
      if (k < pieces.length - 1) { setK(k + 1); setPhase('he'); }
      else if (n < total) { ramp.current = Math.max(0.5, ramp.current * 0.94); setN(n + 1); setK(0); setPhase('he'); }
      else stopAuto();
    }, f * (1100 + x.tr.length * 45));
    return clearT;
  }, [auto, phase, k, pieces]); // eslint-disable-line react-hooks/exhaustive-deps
  const startAuto = () => { ramp.current = 1; if (playing.current) { playing.current = false; audio.current?.pause(); setPlay('off'); } setPhase('he'); setAuto(true); };
  // Nov 30: Flowing: a blank screen; each piece comes in, the Hebrew on the right and then its English to its left, one
  // under the other, line after line; when the screen is full it clears and starts over from the piece we're on.
  type FlowRow = { key: string; he: string; tr: string; showTr: boolean };
  const [flow, setFlow] = useState<FlowRow[]>([]);
  const flowRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (p.show !== 'flow' || !pieces) return;
    const x = pieces[k]; if (!x) return;
    const key = `${n}:${k}`, showTr = !auto || phase === 'tr';
    setFlow((rows) => {
      const at = rows.findIndex((r) => r.key === key);
      if (at >= 0) return rows.slice(0, at).concat({ ...rows[at], showTr });
      return [...rows, { key, he: x.he, tr: x.tr, showTr }];
    });
  }, [p.show, pieces, k, n, auto, phase]);
  useLayoutEffect(() => { // full: start over with the piece we're on
    const el = flowRef.current;
    if (el && flow.length > 1 && el.scrollHeight > el.clientHeight + 2) setFlow((rows) => rows.slice(-1));
  }, [flow]);
  // Nov 30: the box keeps itself in sight as it moves down a long line
  const gridRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = gridRef.current?.querySelector('.tt-cell.on') as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [k, n, pieces]);
  const cur = pieces?.[k];
  const hint = useMemo(() => [p.by === 'word' ? 'Word by word' : p.by === 'phrase' ? 'Phrase by phrase' : 'Line by line', p.src === 'library' ? 'Library' : p.quick ? 'Simple · Haiku' : 'Simple', LANGS.find(([x]) => x === p.lang)?.[1], p.show === 'one' ? 'One at a time' : p.show === 'flow' ? 'Flowing' : 'Whole line'].join(' · '), [p]);
  return createPortal(
    <div className="tt" role="dialog" aria-label="Read and translate" style={{ height: `${h}dvh` }} onClick={(e) => e.stopPropagation()}>
      <div className="tt-grab" {...grab} aria-hidden="true"><span /></div>
      <div className="tt-head">
        <div className="tt-where"><b>Read &amp; translate</b><span>{spellName(refText)} · line {n} of {total}</span></div>
        <button className="tt-x" onClick={() => setHeight(h >= 90 ? 72 : 96)} aria-label={h >= 90 ? 'Smaller' : 'Whole screen'}><Icon name={h >= 90 ? 'shrink' : 'expand'} /></button>
        <button className="tt-x" onClick={() => setOpts((v) => !v)} aria-expanded={opts} aria-label="Choices">{opts ? 'Done' : <Icon name="sliders" />}</button>
        <button className="tt-x" onClick={() => { stop(); onClose(); }} aria-label="Close"><Icon name="x" /></button>
      </div>
      {opts && (
        <div className="tt-opts">
          <label>Translate</label><Seg<By> value={p.by} options={[['word', 'Word by word'], ['phrase', 'Phrase by phrase'], ['line', 'Line by line']]} onPick={(v) => set({ by: v })} />
          <label>Translation</label><Seg<Src> value={p.src} options={[['library', 'The library’s'], ['simple', 'Simple']]} onPick={(v) => set({ src: v })} />
          {(p.src === 'simple' || p.by === 'word' || p.lang !== 'en') && <><label>Simple translation made by</label><Seg value={p.quick ? 'quick' : 'full'} options={[['full', 'Full (main model)'], ['quick', 'Quick (Haiku)']]} onPick={(v) => set({ quick: v === 'quick' })} /></>}
          <label>Language</label><Seg<Lang> value={p.lang} options={LANGS} onPick={(v) => set({ lang: v })} />
          <label>Show</label><Seg value={p.show} options={[['one', 'One at a time'], ['all', 'Whole line'], ['flow', 'Flowing']]} onPick={(v) => set({ show: v as Prefs['show'] })} />
          <label>▶ Play speed</label><Seg value={p.speed ?? 'normal'} options={[['slow', 'Slow'], ['normal', 'Normal'], ['brisk', 'Brisk'], ['fast', 'Fast'], ['faster', 'Faster']]} onPick={(v) => set({ speed: v as Prefs['speed'] })} />
          <label>Speed up as I go</label><Seg value={p.ramp ? 'on' : 'off'} options={[['off', 'Off'], ['on', 'On']]} onPick={(v) => set({ ramp: v === 'on' })} />
          <div className="muted tt-help">The library’s translation is Sefaria’s, in English: line by line, or phrase by phrase where it marks the word-for-word part. Simple is a short taitch of each piece in your language, made once and kept: Full by your main model, or Quick by Haiku, about 1/20 the price (fine for most words; check it on hard Aramaic). Speed up as I go makes ▶ Play a little faster each line. 🔊 reads the Hebrew, then its meaning, and goes on by itself.</div>
          <button className="tt-done" onClick={() => setOpts(false)}>Done</button>
        </div>
      )}
      <button className="tt-hint" onClick={() => setOpts(true)}>{hint}</button>
      <div className="tt-body">
        {err ? <p className="muted">{err} <button className="linklike" onClick={() => setTick((t) => t + 1)}>Try again</button></p>
          : !pieces ? <p className="muted"><span className="wait-dots"><span /><span /><span /></span> Translating line {n}…</p>
          : p.show === 'flow' ? (
            <div className="tt-flow" ref={flowRef}>
              {flow.map((r) => (
                <div key={r.key} className="tt-flow-row">
                  <span className="tt-flow-he" dir="rtl">{r.he}</span>
                  <span className={`tt-flow-tr${r.showTr ? ' on' : ''}`} dir="auto">{r.tr}</span>
                </div>
              ))}
            </div>
          ) : p.show === 'all' ? (
            <div className={`tt-grid${p.by === 'phrase' ? ' tt-ph' : ''}`} dir="rtl" ref={gridRef}>
              {pieces.map((x, i) => (
                <button key={i} className={`tt-cell${i === k ? ' on' : ''}`} onClick={() => { stop(); setK(i); }}>
                  <span className="tt-he">{x.he}</span>
                  {/* Nov 30: every word's meaning shows from the start; ▶ Play only moves the box along at the same pace */}
                  <span className="tt-tr" dir="auto">{x.tr}</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="tt-line" dir="rtl">
                {pieces.map((x, i) => <button key={i} className={`tt-chip${i === k ? ' on' : ''}${i < k ? ' done' : ''}`} onClick={() => { stop(); setK(i); }}>{x.he}</button>)}
              </div>
              {cur && (
                <div className="tt-card">
                  <div className="tt-big-he" dir="rtl">{cur.he}</div>
                  <div className={`tt-big-tr${auto && phase === 'he' ? ' hid' : ''}`} dir="auto">{auto && phase === 'he' ? '…' : cur.tr}</div>
                </div>
              )}
            </>
          )}
        {note && pieces && <p className="tt-note">{note}</p>}
        {p.src === 'simple' || !library(n) ? <div className="ai-note">Translated by AI · AI makes mistakes · ask your rav</div> : null}
      </div>
      {sayErr && <p className="tt-err" role="alert">{sayErr}</p>}
      <div className="tt-foot">
        <button className="tt-nav" onClick={back} disabled={n === 1 && k === 0} aria-label="Back">‹</button>
        <button className={`tt-play${auto ? ' on' : ''}`} onClick={() => (auto ? stopAuto() : startAuto())} disabled={!pieces}>{auto ? <><Icon name="pause" size={16} /> Pause</> : <><Icon name="play" size={16} /> Play</>}</button>
        <button className={`tt-play${play !== 'off' ? ' on' : ''}`} onClick={() => { stopAuto(); toggle(); }} disabled={!pieces}>{play === 'on' ? <><Icon name="stop" size={16} /> Stop</> : play === 'wait' ? '…' : <><Icon name="volume" size={18} /> Read aloud</>}</button>
        <button className="tt-nav go" onClick={next} disabled={n === total && !!pieces && k >= pieces.length - 1} aria-label="Next">›</button>
      </div>
    </div>,
    document.body,
  );
}
