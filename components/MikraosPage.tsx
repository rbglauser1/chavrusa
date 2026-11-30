'use client';
// Mikraos Gedolos: a perek of Tanach (Nov 29: Nach too, with its own meforshim and Targum) laid out like a printed page: the pesukim at the top with Onkelos beside them,
// and the learner's meforshim below in columns, each comment with its pasuk. As many pesukim per page as fit, the
// way a printed Chumash turns its pages. Pinch, double-tap or + / − to zoom; a tap for full screen; Talk stays on screen.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import type { Settings } from '@/lib/config';
// A message about the voice not starting is shown even in full screen (the chat with it is hidden).
const isAlert = (t: string) => /^(Microphone|Could not|The voice|The live|Live voice|Gemini Live|Your OpenAI)/.test(t);
import { MG_DEFAULT, MG_DEFAULT_NACH, TANACH_LEN, meforshimFor, mgPlace } from '@/lib/mikraos';
import { pairPhrases } from '@/lib/interlinear';
import { heShower } from '@/lib/hebrew';
import SayIt from './SayIt';

type HeEn = { he: string; en: string };
type Data = { ref: string; heRef: string; pesukim: string[]; pesukimEn: string[]; onkelos: HeEn[]; targum?: { name: string; he: string } | null; meforshim: { id: string; he: string; name: string; title?: string; perPasuk: HeEn[][]; missing?: boolean }[]; onRashi?: Record<string, { title: string; refs: string[] }[]> };
// What's chosen on the page: a pasuk, or one comment of one meforesh.
type Sel = { kind: 'p'; i: number } | { kind: 'c'; m: string; i: number; k: number };
const untag = (t: string) => t.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const plain = (t: string) => t.replace(/[\u0002\u0003]/g, '');
const NAMES_ON_RASHI: Record<string, string> = { 'Siftei Chakhamim': 'Sifsei Chachamim', "Be'er BaSadeh": "Be'er BaSadeh", 'Da\'at Zekenim': 'Daas Zekeinim' };
const MIN = 1, MAX = 5;
const BOOK_HE: Record<string, string> = { Genesis: 'בראשית', Exodus: 'שמות', Leviticus: 'ויקרא', Numbers: 'במדבר', Deuteronomy: 'דברים' };
const BOOK_LEN: Record<string, number> = TANACH_LEN; // Nov 29: all of Tanach

// Hebrew numerals: 1 -> א, 15 -> טו, 16 -> טז, 18 -> יח, 120 -> קכ.
function heNum(n: number): string {
  const ones = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], tens = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'], hund = ['', 'ק', 'ר', 'ש', 'ת'];
  let s = hund[Math.floor(n / 100)] ?? '';
  const r = n % 100;
  if (r === 15) return `${s}טו`;
  if (r === 16) return `${s}טז`;
  s += tens[Math.floor(r / 10)] + ones[r % 10];
  return s;
}
// Sefaria's bold (the dibur hamaschil) kept as private marks: \u0002 … \u0003.
function Bolded({ t }: { t: string }) {
  const parts = t.split(/(\u0002[^\u0003]*\u0003)/);
  return <>{parts.map((p, i) => (p.startsWith('\u0002') ? <b key={i}>{p.slice(1, -1)}</b> : <span key={i}>{p}</span>))}</>;
}

export default function MikraosPage({ startRef, startPasuk, onClose, talk, status, settings, onChange, onLearn }: { startRef: string; startPasuk?: number; onClose: () => void; talk?: ReactNode; status?: string; settings: Settings; onChange: (p: Partial<Settings>) => void; onLearn?: (x: { label: string; he: string; en: string }) => void }) {
  const [sel, setSel] = useState<Sel | null>(null);
  const [aiFor, setAiFor] = useState<string | null>(null); // Nov 29: the ✦ (Explain, Kashya, Meforshim, Ask…) on a pasuk, as in the reader
  // Nov 17: on a phone the printed page was too small to read. There it is one pasuk at a time, in the app's own colors
  // and sizes: the pasuk, Onkelos, then each chosen meforesh in turn, scrolling down; swipe or ‹ › for the next pasuk.
  const [phone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches);
  const showHe = heShower(settings);
  // A meforesh on Rashi (Gur Aryeh, Mizrachi…), opened from its tag under a Rashi: shown in a panel over the page.
  const [sheet, setSheet] = useState<{ title: string; label: string; he: string; en: string; loading?: boolean } | null>(null);
  const pendingFocus = useRef<{ pasuk: number; who: string | null } | null>(null);
  // The learner's page: which meforshim (in the catalog's order), Onkelos, and English under everything.
  // Nov 29: Chumash and Nach each keep their own page (Nach: Rashi, Radak, the Metzudos, Malbim to start).
  const [ref, setRef] = useState(startRef.replace(/:.*$/, ''));
  const torah = mgPlace(ref)?.torah !== false;
  const CATALOG = meforshimFor(torah);
  const mine = torah ? (settings.mgMeforshim ?? MG_DEFAULT) : (settings.mgMeforshimNach ?? MG_DEFAULT_NACH);
  const chosen = CATALOG.filter((m) => mine.includes(m.id)).map((m) => m.id);
  const withOnk = settings.mgOnkelos !== false, withEn = !!settings.mgEnglish;
  const [panel, setPanel] = useState(false);
  const toggleMef = (id: string) => { const next = chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]; onChange(torah ? { mgMeforshim: next } : { mgMeforshimNach: next }); };
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  // The Targum beside the pesukim: Onkelos on Chumash, Targum Yonasan on Neviim, the Targum on Ketuvim.
  const tg = data?.targum ?? (torah ? { name: 'Onkelos', he: 'אונקלוס' } : { name: 'Targum', he: 'תרגום' });
  // The page: like a printed Mikraos Gedolos, everything for the pesukim on it fits on one page. The app tries how many
  // pesukim fit (with the chosen meforshim, Onkelos and English), and if even one pasuk's commentary is too long, sets the
  // type a little smaller, the way a printer would. Pages turn in order; the starts of the pages before are remembered.
  const [start, setStart] = useState(Math.max(0, (startPasuk ?? 1) - 1));
  const [count, setCount] = useState(phone ? 1 : 3);
  const [scale, setScale] = useState(1);
  const [phase, setPhase] = useState<'fit' | 'grow' | 'done'>('fit');
  const [history, setHistory] = useState<number[]>([]);
  const fromEnd = useRef(false); // went back into the previous perek: start at its end
  const comms = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const fullRef = useRef(full); fullRef.current = full;
  const box = useRef<HTMLDivElement | null>(null);
  const paper = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef(1);

  // Nov 29: changing the meforshim (or English, or the Targum) keeps the page showing until the new one comes, instead
  // of emptying it: on the iPhone, a scrolling box that emptied and refilled sometimes stopped scrolling.
  const loadedRef = useRef(ref);
  useEffect(() => {
    let gone = false;
    if (loadedRef.current !== ref) { setData(null); loadedRef.current = ref; }
    setErr('');
    const q = new URLSearchParams({ ref, m: chosen.join(','), onk: withOnk ? '1' : '0', en: withEn ? '1' : '0' });
    fetch(`/api/mikraos?${q}`).then((r) => r.json()).then((d) => {
      if (gone) return;
      if (d.error) { setErr(d.error); return; }
      setData(d);
    }).catch(() => { if (!gone) setErr('The page could not be loaded.'); });
    return () => { gone = true; };
  }, [ref, chosen.join(','), withOnk, withEn]); // eslint-disable-line react-hooks/exhaustive-deps

  const book = ref.replace(/ \d+$/, ''), perek = Number(ref.match(/(\d+)$/)?.[1] ?? 1);
  const n = data?.pesukim.length ?? 0;
  const first = Math.min(start, Math.max(0, n - 1));
  const shown = Math.max(1, Math.min(count, n - first));
  const range = data ? Array.from({ length: shown }, (_, k) => first + k) : [];
  const refit = (c = 3) => { shrunk.current = false; setCount(phone ? 1 : c); setScale(1); setPhase('fit'); };
  // New text, or new choices: fit again from here.
  useEffect(() => {
    if (!data) return;
    if (fromEnd.current) { fromEnd.current = false; setStart(Math.max(0, data.pesukim.length - (phone ? 1 : 3))); setHistory([]); }
    refit();
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  // Measure: does everything fit on the page? Start with a guess; if it overflows, one pasuk fewer (or, at one pasuk,
  // slightly smaller type); if it fits from the start, try one pasuk more until it doesn't.
  const shrunk = useRef(false);
  useLayoutEffect(() => {
    if (!data || phase === 'done') return;
    const pp = paper.current, cm = comms.current;
    if (!pp) return;
    const over = pp.scrollHeight > pp.clientHeight + 2 || (!!cm && cm.scrollWidth > cm.clientWidth + 2);
    const canGrow = first + shown < n && shown < 12;
    if (phase === 'fit') {
      if (over) {
        shrunk.current = true;
        if (shown > 1) setCount(shown - 1);
        else if (scale > 0.5) setScale(+(scale - 0.07).toFixed(2));
        else setPhase('done');
      } else if (!shrunk.current && canGrow) { setPhase('grow'); setCount(shown + 1); }
      else setPhase('done');
    } else if (over) { setCount(shown - 1); setPhase('done'); }
    else if (canGrow) setCount(shown + 1);
    else setPhase('done');
  });
  const goPage = (dir: 1 | -1) => {
    if (!data) return;
    box.current?.scrollTo({ top: 0, left: 0 });
    if (dir === 1) {
      if (first + shown < n) { setHistory((h) => [...h, first]); setStart(first + shown); refit(shown); return; }
      if (perek < (BOOK_LEN[book] ?? 200)) { setHistory([]); setStart(0); setRef(`${book} ${perek + 1}`); }
      return;
    }
    if (history.length) { const h = history.slice(); const s0 = h.pop()!; setHistory(h); setStart(s0); refit(); return; }
    if (first > 0) { setStart(Math.max(0, first - 3)); refit(); return; }
    if (perek > 1) { fromEnd.current = true; setRef(`${book} ${perek - 1}`); }
  };

  // Zoom around a point (where you pinch or double-tap).
  function zoomTo(z: number, cx?: number, cy?: number) {
    const el = box.current, pp = paper.current;
    const nz = Math.min(MAX, Math.max(MIN, z));
    const old = zoomRef.current;
    if (!el || !pp || nz === old) { zoomRef.current = nz; setZoom(nz); return; }
    const r = el.getBoundingClientRect();
    const px = (cx ?? r.left + r.width / 2) - r.left, py = (cy ?? r.top + r.height / 2) - r.top;
    const x = el.scrollLeft + px, y = el.scrollTop + py;
    const k = nz / old;
    pp.style.width = `${nz * 100}%`;
    pp.style.fontSize = `${nz}em`;
    zoomRef.current = nz;
    el.scrollLeft = x * k - px;
    el.scrollTop = y * k - py;
    setZoom(nz);
  }
  useEffect(() => {
    const el = box.current;
    if (!el || phone) return;
    let startDist = 0, startZoom = 1, lastTap = 0, tapTimer: number | undefined, moved = false, tapX = 0, tapY = 0, midX = 0, midY = 0;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) { startDist = dist(e.touches); startZoom = zoomRef.current; midX = (e.touches[0].clientX + e.touches[1].clientX) / 2; midY = (e.touches[0].clientY + e.touches[1].clientY) / 2; lastTap = 0; e.preventDefault(); }
      else if (e.touches.length === 1) {
        const now = Date.now();
        moved = false; tapX = e.touches[0].clientX; tapY = e.touches[0].clientY;
        if (now - lastTap < 300) { e.preventDefault(); window.clearTimeout(tapTimer); const t = e.touches[0]; zoomTo(zoomRef.current > 1.4 ? 1 : 2.5, t.clientX, t.clientY); lastTap = 0; }
        else lastTap = now;
      }
    };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length === 1 && Math.hypot(e.touches[0].clientX - tapX, e.touches[0].clientY - tapY) > 10) moved = true;
      if (e.touches.length !== 2 || !startDist) return;
      e.preventDefault();
      const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2, cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      zoomTo(startZoom * (dist(e.touches) / startDist), cx, cy);
      el.scrollLeft -= cx - midX; el.scrollTop -= cy - midY;
      midX = cx; midY = cy;
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) startDist = 0;
      const onItem = (e.target as HTMLElement | null)?.closest?.('[data-mg], button');
      if (e.touches.length === 0 && !moved && lastTap && !onItem) {
        window.clearTimeout(tapTimer);
        tapTimer = window.setTimeout(() => { if (lastTap) { setFull(!fullRef.current); lastTap = 0; } }, 320);
      }
    };
    const noGesture = (e: Event) => e.preventDefault();
    el.addEventListener('touchstart', onStart, { passive: false });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    document.addEventListener('gesturestart', noGesture);
    return () => {
      el.removeEventListener('touchstart', onStart); el.removeEventListener('touchmove', onMove); el.removeEventListener('touchend', onEnd);
      document.removeEventListener('gesturestart', noGesture);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isSel = (x: Sel) => !!sel && JSON.stringify(sel) === JSON.stringify(x);
  // The chosen item: what it's called, and its words (bold marks dropped).
  function selItem(): { label: string; he: string; en: string } | null {
    if (!sel || !data) return null;
    if (sel.kind === 'p') return { label: `${book} ${perek}:${sel.i + 1}`, he: data.pesukim[sel.i] ?? '', en: data.pesukimEn[sel.i] ?? '' };
    const m = data.meforshim.find((x) => x.id === sel.m);
    const c = m?.perPasuk[sel.i]?.[sel.k];
    if (!m || !c) return null;
    const many = (m.perPasuk[sel.i] ?? []).length > 1;
    return { label: `${m.name} on ${book} ${perek}:${sel.i + 1}${many ? ` (comment ${sel.k + 1})` : ''}`, he: plain(c.he), en: c.en };
  }
  // Next: the next comment of the same meforesh (or the next pasuk); past this page, the next page.
  function selNext() {
    if (!sel || !data) return;
    if (sel.kind === 'p') { if (range.includes(sel.i + 1)) setSel({ kind: 'p', i: sel.i + 1 }); else { setSel(null); goPage(1); } return; }
    const m = data.meforshim.find((x) => x.id === sel.m);
    if (!m) return;
    if ((m.perPasuk[sel.i] ?? [])[sel.k + 1]) { setSel({ ...sel, k: sel.k + 1 }); return; }
    const nextI = range.find((i) => i > sel.i && (m.perPasuk[i] ?? []).length);
    if (nextI !== undefined) setSel({ kind: 'c', m: sel.m, i: nextI, k: 0 });
    else { setSel(null); goPage(1); }
  }
  // The meforshim on a Rashi comment (Gur Aryeh, Mizrachi…), as small tags right after it.
  function tags(mId: string, i: number, k: number) {
    if (mId !== 'Rashi' || !data?.onRashi) return null;
    const list = data.onRashi[`${i + 1}:${k + 1}`];
    if (!list?.length) return null;
    return <span className="mg-tags">{list.map((x) => <button key={x.title} className="mg-tag" onClick={(e) => { e.stopPropagation(); void openOnRashi(x, i); }}>{NAMES_ON_RASHI[x.title] ?? x.title}</button>)}</span>;
  }
  async function openOnRashi(x: { title: string; refs: string[] }, i: number) {
    const name = NAMES_ON_RASHI[x.title] ?? x.title;
    const label = `the ${name} on Rashi, ${book} ${perek}:${i + 1}`;
    setSheet({ title: `${name} on Rashi · ${perek}:${i + 1}`, label, he: '', en: '', loading: true });
    try {
      const d = await fetch(`/api/commentary?refs=${encodeURIComponent(x.refs.slice(0, 12).join('|'))}`).then((r) => r.json());
      const parts: { he: string[]; en: string[] }[] = d.parts ?? [];
      setSheet({ title: `${name} on Rashi · ${perek}:${i + 1}`, label, he: untag(parts.flatMap((p) => p.he).join(' ')), en: untag(parts.flatMap((p) => p.en).filter(Boolean).join(' ')) });
    } catch { setSheet({ title: `${name} on Rashi · ${perek}:${i + 1}`, label, he: '', en: '' }); }
  }
  // The chavrusa is talking about a pasuk or a meforesh: go there on the page and mark it.
  useEffect(() => {
    const on = (ev: Event) => {
      const d = (ev as CustomEvent<{ perek: string; pasuk: number; who: string | null }>).detail;
      if (!d?.perek || !d.pasuk) return;
      if (d.perek !== ref) { pendingFocus.current = { pasuk: d.pasuk, who: d.who }; setStart(d.pasuk - 1); setHistory([]); setRef(d.perek); return; }
      applyFocus(d.pasuk, d.who);
    };
    window.addEventListener('mg-focus', on);
    return () => window.removeEventListener('mg-focus', on);
  });
  function applyFocus(pasuk: number, who: string | null) {
    if (!data) return;
    const i = pasuk - 1;
    if (!range.includes(i)) { setHistory((h) => [...h, first]); setStart(i); refit(); }
    const w = (who ?? '').toLowerCase();
    const m = w ? data.meforshim.find((x) => w.startsWith(x.id.toLowerCase()) || x.id.toLowerCase().startsWith(w) || (x.title ?? '').toLowerCase().startsWith(w)) : null;
    setSel(m && (m.perPasuk[i] ?? []).length ? { kind: 'c', m: m.id, i, k: 0 } : { kind: 'p', i });
  }
  // After a new perek loads for a focus, apply it.
  useEffect(() => { if (data && pendingFocus.current) { const f = pendingFocus.current; pendingFocus.current = null; applyFocus(f.pasuk, f.who); } }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  // The phone: one pasuk at a time.
  const goPasuk = (dir: 1 | -1) => {
    if (!data) return;
    setSel(null);
    box.current?.scrollTo({ top: 0 });
    const i = first + dir;
    if (i >= 0 && i < n) { setStart(i); return; }
    if (dir === 1 && perek < (BOOK_LEN[book] ?? 200)) { setStart(0); setRef(`${book} ${perek + 1}`); }
    if (dir === -1 && perek > 1) { fromEnd.current = true; setRef(`${book} ${perek - 1}`); }
  };
  const swipe = useRef<{ x: number; y: number } | null>(null);
  if (phone) {
    const i = first;
    const mine = data ? data.meforshim.filter((m) => (m.perPasuk[i] ?? []).length) : [];
    return (
      <div className={`daf-page mg mgp`} role="dialog" aria-label={`${ref}, Mikraos Gedolos`}>
        <div className="daf-page-bar mgp-bar">
          <button className="mgp-round" onClick={onClose} aria-label="Close"><span aria-hidden>✕</span></button>
          <div className="mgp-title"><b>{book} {perek}{data ? `:${i + 1}` : ''}</b><small>{BOOK_HE[book] ?? ''} {heNum(perek)}{data ? ` · ${heNum(i + 1)}` : ''}</small></div>
          <button className={`mgp-round ${panel ? 'on' : ''}`} onClick={() => setPanel((v) => !v)} aria-label="Choose meforshim and English">☰</button>
        </div>
        {panel && (
          <div className="mg-panel">
            <div className="mg-panel-row">
              <label><input type="checkbox" checked={withEn} onChange={() => onChange({ mgEnglish: !withEn })} /> English</label>
              <label><input type="checkbox" checked={withOnk} onChange={() => onChange({ mgOnkelos: !withOnk })} /> {tg.name}</label>
            </div>
            <div className="mg-panel-title">Meforshim</div>
            <div className="mg-panel-grid">
              {CATALOG.map((m) => {
                const missing = data?.meforshim.find((x) => x.id === m.id)?.missing;
                return <label key={m.id} className={missing ? 'missing' : ''}><input type="checkbox" checked={chosen.includes(m.id)} onChange={() => toggleMef(m.id)} /> {m.name} <span className="he">{m.he}</span>{missing ? <small> (not on this sefer)</small> : null}</label>;
              })}
            </div>
            <button className="btn" onClick={() => setPanel(false)}>Done</button>
          </div>
        )}
        <div key={data ? `${data.ref}|${(data.meforshim ?? []).map((x) => x.id).join(",")}|${data.onkelos.length}|${data.pesukimEn.length}` : 'wait'} className="daf-page-box mgp-box" ref={box}
          onTouchStart={(e) => { const t = e.touches[0]; swipe.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null; }}
          onTouchEnd={(e) => { const s0 = swipe.current; swipe.current = null; const t = e.changedTouches[0]; if (!s0 || !t) return; const dx = t.clientX - s0.x, dy = t.clientY - s0.y; if (Math.abs(dx) > 70 && Math.abs(dy) < 45) goPasuk(dx < 0 ? 1 : -1); }}
          onClick={(e) => {
            const t = (e.target as HTMLElement).closest('[data-mg]') as HTMLElement | null;
            if (!t || (e.target as HTMLElement).closest('button')) return;
            const [kind, a, b, c] = (t.dataset.mg ?? '').split(':');
            const next: Sel = kind === 'p' ? { kind: 'p', i: Number(a) } : { kind: 'c', m: a, i: Number(b), k: Number(c) };
            setSel((cur) => (cur && JSON.stringify(cur) === JSON.stringify(next) ? null : next));
          }}>
          {!data && <div className="daf-page-msg">{err || 'Opening…'}</div>}
          {data && (
            <div className="mgp-flow">
              <section data-mg={`p:${i}`} className={`mgp-pasuk ${isSel({ kind: 'p', i }) ? 'mg-sel' : ''}`}>
                <div className="mgp-he" dir="rtl"><span className="mgp-num">{heNum(i + 1)}</span> {showHe(data.pesukim[i] ?? '')}</div>
                {withEn && data.pesukimEn[i] && <div className="mgp-en">{data.pesukimEn[i]}</div>}
              </section>
              {withOnk && data.onkelos[i]?.he && (
                <section className="mgp-comm mgp-onk">
                  <h3><span>{tg.name}</span><span className="he">{tg.he}</span></h3>
                  <div className="mgp-ch" dir="rtl">{data.onkelos[i].he}</div>
                  {withEn && data.onkelos[i].en && <div className="mgp-en">{data.onkelos[i].en}</div>}
                </section>
              )}
              {mine.map((m) => (
                <section key={m.id} className="mgp-comm">
                  <h3><span>{m.name}</span><span className="he">{m.he}</span></h3>
                  {(m.perPasuk[i] ?? []).map((c, k) => (
                    <div key={k} data-mg={`c:${m.id}:${i}:${k}`} className={`mgp-item ${isSel({ kind: 'c', m: m.id, i, k }) ? 'mg-sel' : ''}`}>
                      <div className="mgp-ch rashi" dir="rtl"><Bolded t={c.he} /></div>
                      {tags(m.id, i, k)}
                      {withEn && c.en && <div className="mgp-en">{c.en}</div>}
                    </div>
                  ))}
                </section>
              ))}
              {!mine.length && <p className="mgp-none">None of your meforshim comment on this pasuk.</p>}
              <div className="mgp-nav">
                <button onClick={() => goPasuk(-1)} disabled={i === 0 && perek === 1}>‹ Pasuk {i > 0 ? i : 'before'}</button>
                <button onClick={() => goPasuk(1)}>Pasuk {i + 2 <= n ? i + 2 : 'after'} ›</button>
              </div>
              <div className="mg-foot">Text from Sefaria · approved sources only{withEn ? ' · English: Sefaria\'s translations' : ''}</div>
            </div>
          )}
        </div>
        {aiFor && (
          <div className="mg-sheet mg-ai-sheet" role="dialog" aria-label={`✦ ${aiFor}`}>
            <div className="mg-sheet-head"><b>✦ {aiFor}</b><button className="mg-action-x" onClick={() => setAiFor(null)} aria-label="Close">✕</button></div>
            <div className="mg-sheet-body" key={aiFor}><SayIt lineRef={aiFor} shown /></div>
          </div>
        )}
        {sel && data && selItem() && (
          <div className="mg-action">
            <span className="mg-action-label">{selItem()!.label}</span>
            <button className="btn primary" onClick={() => { const x = selItem()!; onLearn?.({ label: x.label, he: x.he, en: x.en }); }}>▶ Learn this</button>
            {sel.kind === 'p' && <button className="btn mg-ai" onClick={() => setAiFor(`${book} ${perek}:${sel.i + 1}`)}>✦ AI</button>}
            <button className="btn" onClick={selNext}>Next ›</button>
            <button className="mg-action-x" onClick={() => setSel(null)} aria-label="Clear">✕</button>
          </div>
        )}
        {sheet && (
          <div className="mg-sheet" role="dialog" aria-label={sheet.title}>
            <div className="mg-sheet-head"><b>{sheet.title}</b><button className="mg-action-x" onClick={() => setSheet(null)} aria-label="Close">✕</button></div>
            <div className="mg-sheet-body">
              {sheet.loading ? <div className="muted">Opening…</div> : (<>
                <div className="mg-sheet-he rashi" dir="rtl">{sheet.he || <span className="muted">Not found on Sefaria.</span>}</div>
                {sheet.en && <div className="mg-sheet-en" dir="ltr">{sheet.en}</div>}
              </>)}
            </div>
            {!sheet.loading && sheet.he && <div className="mg-sheet-foot"><button className="btn primary" onClick={() => onLearn?.({ label: sheet.label, he: sheet.he, en: sheet.en })}>▶ Learn this</button></div>}
          </div>
        )}
        {talk && (
          <div className="daf-page-talk">
            {status && <span className={`daf-page-status ${isAlert(status) ? 'err' : ''}`}>{status}</span>}
            {talk}
          </div>
        )}
      </div>
    );
  }

  const title = `${BOOK_HE[book] ?? book} ${heNum(perek)}`;
  return (
    <div className={`daf-page mg ${full ? 'full' : ''}`} role="dialog" aria-label={`${ref}, Mikraos Gedolos`}>
      <div className="daf-page-bar">
        <button className="daf-page-nav" onClick={() => goPage(1)} aria-label="Next page">‹</button>
        <span className="daf-page-title">{book} {perek}{data ? `:${first + 1}${shown > 1 ? `–${first + shown}` : ''}` : ''}</span>
        <button className="daf-page-nav" onClick={() => goPage(-1)} aria-label="Previous page">›</button>
        <span className="daf-page-zoom">
          <button className="daf-page-nav" onClick={() => zoomTo(zoom / 1.5)} disabled={zoom <= MIN} aria-label="Zoom out">−</button>
          <button className="daf-page-nav" onClick={() => zoomTo(zoom * 1.5)} disabled={zoom >= MAX} aria-label="Zoom in">+</button>
        </span>
        <button className={`daf-page-nav ${panel ? 'on' : ''}`} onClick={() => setPanel((v) => !v)} aria-label="Choose meforshim and English" title="Meforshim and English">☰</button>
        <button className="daf-page-nav" onClick={() => setFull(true)} aria-label="Full screen">⤢</button>
        <button className="daf-page-x" onClick={onClose} aria-label="Close">✕</button>
      </div>
      {panel && (
        <div className="mg-panel">
          <div className="mg-panel-row">
            <label><input type="checkbox" checked={withEn} onChange={() => onChange({ mgEnglish: !withEn })} /> English under everything</label>
            <label><input type="checkbox" checked={withOnk} onChange={() => onChange({ mgOnkelos: !withOnk })} /> {tg.name}</label>
          </div>
          <div className="mg-panel-title">Meforshim on your page</div>
          <div className="mg-panel-grid">
            {CATALOG.map((m) => {
              const missing = data?.meforshim.find((x) => x.id === m.id)?.missing;
              return (
                <label key={m.id} className={missing ? 'missing' : ''}>
                  <input type="checkbox" checked={chosen.includes(m.id)} onChange={() => toggleMef(m.id)} /> {m.name} <span className="he">{m.he}</span>{missing ? <small> (not on this sefer)</small> : null}
                </label>
              );
            })}
          </div>
          <button className="btn" onClick={() => setPanel(false)}>Done</button>
        </div>
      )}
      <div className="daf-page-box mg-box" ref={box} onClick={(e) => {
        const t = (e.target as HTMLElement).closest('[data-mg]') as HTMLElement | null;
        if (!t || (e.target as HTMLElement).closest('button')) return;
        const [kind, a, b, c] = (t.dataset.mg ?? '').split(':');
        const next: Sel = kind === 'p' ? { kind: 'p', i: Number(a) } : { kind: 'c', m: a, i: Number(b), k: Number(c) };
        setSel((cur) => (cur && JSON.stringify(cur) === JSON.stringify(next) ? null : next));
      }}>
        {!data && <div className="daf-page-msg">{err || 'Opening the page…'}</div>}
        {data && (
          <div className={`mg-paper ${phase !== 'done' ? 'fitting' : ''}`} ref={paper} dir="rtl" style={{ width: `${zoom * 100}%`, fontSize: `${zoom * scale}em` }}>
            <div className="mg-head"><span>{title}</span><span className="mg-head-p">{heNum(first + 1)}{shown > 1 ? `–${heNum(first + shown)}` : ''}</span></div>
            <div className="mg-top">
              <div className="mg-text">
                {range.map((i) => {
                  // Phrase by phrase (Settings → Look → English layout): each phrase of the pasuk with its English under it.
                  const pairs = withEn && settings.interlinear && data.pesukimEn[i] ? pairPhrases(data.pesukim[i], undefined, data.pesukimEn[i], settings.ilBy) : null;
                  return pairs
                  ? <div key={i} data-mg={`p:${i}`} className={`mg-pair mg-il ${isSel({ kind: 'p', i }) ? 'mg-sel' : ''}`}>{pairs.map((p, k) => <div key={k} className="mg-il-pair"><div>{k === 0 && <><span className="mg-num">{heNum(i + 1)}</span> </>}{p.he}</div><div className="mg-en" dir="ltr">{p.en.replace(/[\u0002\u0003]/g, '')}</div></div>)}</div>
                  : withEn
                  ? <div key={i} data-mg={`p:${i}`} className={`mg-pair ${isSel({ kind: 'p', i }) ? 'mg-sel' : ''}`}><div><span className="mg-num">{heNum(i + 1)}</span> {data.pesukim[i]}</div>{data.pesukimEn[i] && <div className="mg-en" dir="ltr">{data.pesukimEn[i]}</div>}</div>
                  : <span key={i} data-mg={`p:${i}`} className={isSel({ kind: 'p', i }) ? 'mg-sel' : ''}><span className="mg-num">{heNum(i + 1)}</span> {data.pesukim[i]} </span>;
                })}
              </div>
              {data.onkelos.length > 0 && (
                <div className="mg-onk">
                  <div className="mg-label">{tg.he}</div>
                  {range.map((i) => data.onkelos[i]?.he ? (withEn
                    ? <div key={i} className="mg-pair"><div><span className="mg-num">{heNum(i + 1)}</span> {data.onkelos[i].he}</div>{data.onkelos[i].en && <div className="mg-en" dir="ltr">{data.onkelos[i].en}</div>}</div>
                    : <span key={i}><span className="mg-num">{heNum(i + 1)}</span> {data.onkelos[i].he} </span>) : null)}
                </div>
              )}
            </div>
            <div className="mg-comms" ref={comms}>
            {data.meforshim.map((m) => {
              const has = range.some((i) => (m.perPasuk[i] ?? []).length);
              // (A meforesh with nothing on these pesukim is left off this page.)
              if (!has) return null;
              return (
                <div key={m.id} className={`mg-comm ${m.id === 'Rashi' ? 'mg-rashi' : ''}`}>
                  <div className="mg-label">{m.he}</div>
                  <div className={`mg-cols rashi ${withEn ? 'one' : ''}`}>
                    {range.map((i) => (m.perPasuk[i] ?? []).length ? (withEn
                      ? <div key={i}>{(m.perPasuk[i] ?? []).map((c, k) => <div key={k} data-mg={`c:${m.id}:${i}:${k}`} className={`mg-pair ${isSel({ kind: 'c', m: m.id, i, k }) ? 'mg-sel' : ''}`}>{k === 0 && <span className="mg-num">({heNum(i + 1)}) </span>}<Bolded t={c.he} />{tags(m.id, i, k)}{c.en && <div className="mg-en" dir="ltr">{c.en}</div>}</div>)}</div>
                      : <span key={i}><span className="mg-num">({heNum(i + 1)})</span> {(m.perPasuk[i] ?? []).map((c, k) => <span key={k} data-mg={`c:${m.id}:${i}:${k}`} className={isSel({ kind: 'c', m: m.id, i, k }) ? 'mg-sel' : ''}><Bolded t={c.he} />{tags(m.id, i, k)} </span>)}</span>
                    ) : null)}
                  </div>
                </div>
              );
            })}
            </div>
            <div className="mg-foot">Text from Sefaria · approved sources only{withEn ? ' · English: Sefaria\'s translations' : ''}</div>
          </div>
        )}
      </div>
      {sel && data && selItem() && (
        // What's chosen on the page: learn it with the chavrusa, or go on to the next one.
        <div className="mg-action">
          <span className="mg-action-label">{selItem()!.label}</span>
          <button className="btn primary" onClick={() => { const x = selItem()!; onLearn?.({ label: x.label, he: x.he, en: x.en }); }}>▶ Learn this</button>
          <button className="btn" onClick={selNext}>Next ›</button>
          <button className="mg-action-x" onClick={() => setSel(null)} aria-label="Clear">✕</button>
        </div>
      )}
      {sheet && (
        <div className="mg-sheet" role="dialog" aria-label={sheet.title}>
          <div className="mg-sheet-head"><b>{sheet.title}</b><button className="mg-action-x" onClick={() => setSheet(null)} aria-label="Close">✕</button></div>
          <div className="mg-sheet-body">
            {sheet.loading ? <div className="muted">Opening…</div> : (
              <>
                <div className="mg-sheet-he rashi" dir="rtl">{sheet.he || <span className="muted">Not found on Sefaria.</span>}</div>
                {sheet.en && <div className="mg-sheet-en" dir="ltr">{sheet.en}</div>}
              </>
            )}
          </div>
          {!sheet.loading && sheet.he && <div className="mg-sheet-foot"><button className="btn primary" onClick={() => onLearn?.({ label: sheet.label, he: sheet.he, en: sheet.en })}>▶ Learn this</button></div>}
        </div>
      )}
      {(talk || full) && (
        <div className="daf-page-talk">
          {full && <button className="daf-page-exit" onClick={() => setFull(false)} aria-label="Exit full screen">⤡</button>}
          {status && (!full || isAlert(status)) && <span className={`daf-page-status ${isAlert(status) ? 'err' : ''}`}>{status}</span>}
          {talk}
        </div>
      )}
    </div>
  );
}
