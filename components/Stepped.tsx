'use client';
// A meforesh broken into its steps (app/api/commsteps): a "Steps" button above a long piece. Tapped, the same words
// are shown cut into steps, each with a label, punctuation, and one line of English; tapped again, the piece as it is.
// Shown on Tosafos always (Settings → Extras → Tosafos steps), and on any other long meforesh when Steps is on.
import Thinking from './Thinking';
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Bullets } from './Bullets';
import ThinkFirst, { revealEl } from './ThinkFirst';

type Step = { label: string; he: string; en: string };
const cache = new Map<string, Step[]>();
const outlines = new Map<string, string>();
/** Long enough to be worth breaking up (about 30 words). */
export const longPiece = (he: string[]) => he.join(' ').replace(/[^א-ת ]/g, '').length >= 170;
// Nov 16: Outline and Steps on every meforesh (Rashi, Tosafos, Bartenura, Ramban…) on any text, unless the piece is
// only a few words.
export const stepsPiece = (he: string[]) => he.join(' ').replace(/[^א-ת ]/g, '').length >= 80;

export default function Stepped({ refText, children, heClass = 'he rashi' }: { refText: string; children: ReactNode; heClass?: string }) {
  const [on, setOn] = useState(false);
  const [steps, setSteps] = useState<Step[] | null>(cache.get(refText) ?? null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const [why, setWhy] = useState('');
  // Outline (Nov 13): a short bulleted outline by the AI, to read before Steps.
  const [ol, setOl] = useState(false);
  const [outline, setOutline] = useState<string | null>(outlines.get(refText) ?? null);
  const [olState, setOlState] = useState<'idle' | 'loading' | 'failed'>('idle');
  const load = () => {
    setState('loading');
    fetch(`/api/commsteps?ref=${encodeURIComponent(refText)}`).then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.steps) && d.steps.length) { cache.set(refText, d.steps); setSteps(d.steps); setState('idle'); }
        else { setWhy(d.error || ''); setState('failed'); }
      })
      .catch(() => setState('failed'));
  };
  // Keep the Steps button where it was on the screen when the piece changes height (Nov 11: on iPhone the page jumped
  // and part of the screen was left blank while scrolling back up).
  const btn = useRef<HTMLButtonElement>(null);
  const before = useRef<number | null>(null);
  const flip = (e: MouseEvent) => {
    e.stopPropagation();
    before.current = btn.current?.getBoundingClientRect().top ?? null;
    const next = !on; setOn(next); if (next && !steps && state !== 'loading') load();
  };
  useLayoutEffect(() => {
    const top = before.current, el = btn.current;
    if (top === null || !el) return;
    let box: HTMLElement | null = el.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    const d = el.getBoundingClientRect().top - top;
    if (Math.abs(d) > 1) { if (box) box.scrollTop += d; else window.scrollBy(0, d); }
    if (!steps && state === 'loading') return; // again when the steps arrive
    before.current = null;
  }, [on, steps, state, ol, outline]);
  // Outline (Nov 13): a short bulleted outline of the piece by the AI, to read before Steps. Opens above the piece.
  const loadOutline = () => {
    setOlState('loading');
    fetch(`/api/commoutline?ref=${encodeURIComponent(refText)}`).then((r) => r.json())
      .then((d) => { if (d.outline) { outlines.set(refText, d.outline); setOutline(d.outline); setOlState('idle'); } else setOlState('failed'); })
      .catch(() => setOlState('failed'));
  };
  const flipOutline = (e: MouseEvent) => {
    e.stopPropagation();
    before.current = btn.current?.getBoundingClientRect().top ?? null;
    const next = !ol; setOl(next); if (next && !outline && olState !== 'loading') loadOutline();
  };
  return (
    <>
      <div className="steps-btns">
        <button className={`steps-btn ${ol ? 'on' : ''}`} onClick={flipOutline}>{ol ? '• Outline ▴' : '• Outline'}</button>
        <button ref={btn} className={`steps-btn ${on ? 'on' : ''}`} onClick={flip}>{on ? '☰ Steps ▴' : '☰ Steps'}</button>
      </div>
      {ol && (
        <div className="comm-outline" onClick={(e) => e.stopPropagation()}>
          <div className="ai-note left">Outline by AI · AI makes mistakes · check it inside</div>
          {outline ? <Bullets text={outline} className="comm-outline-pts" />
            : olState === 'loading' ? <div className="gist muted"><span className="wait-dots"><span /><span /><span /></span><Thinking /></div>
            : <div className="gist muted">Couldn’t make the outline just now. <button className="linklike" onClick={(e) => { e.stopPropagation(); loadOutline(); }}>Try again</button></div>}
        </div>
      )}
      {!on ? children
        : steps ? (
          <div className="stepped">
            <div className="ai-note left">Divided, punctuated and explained by AI · AI makes mistakes · the Hebrew words are the meforesh’s own, checked letter by letter</div>
            {steps.map((s, k) => (
              <div key={k} className="stepped-row" data-step={k}>
                <div className="stepped-label">{s.label}</div>
                <div className={heClass} dir="rtl">{s.he}</div>
                {s.en && <div className="stepped-en">{s.en}</div>}
                <span><StepExplain refText={refText} steps={steps} k={k} /></span>
                {/* Dec 1: 🤔 on a question, before its answer (the next step) */}
                {/question|difficult|kashya|challenge|objection/i.test(s.label) && steps[k + 1] && (
                  <span className="tf-in-step"><ThinkFirst refText={refText} who={refText.match(/^(.*?) on /)?.[1]?.replace(/^Tosafot$/, 'Tosafos') ?? 'the meforesh'}
                    question={`${s.he}\n${s.en}`} answer={`${steps[k + 1].he}\n${steps[k + 1].en}`}
                    onReveal={(from) => revealEl(from.closest('.stepped')?.querySelector(`[data-step="${k + 1}"]`))} /></span>
                )}
              </div>
            ))}
          </div>
        ) : (
          <>
            {state === 'loading' ? <div className="gist muted"><span className="wait-dots"><span /><span /><span /></span><Thinking /></div>
              : <div className="gist muted">{/one step/.test(why) ? 'This piece is short: a single step.' : 'Couldn’t break this one into steps just now. The original is below, unchanged.'} {!/one step/.test(why) && <button className="linklike" onClick={(e) => { e.stopPropagation(); load(); }}>Try again</button>}</div>}
            {children}
          </>
        )}
    </>
  );
}

// Nov 30: ✦ Explain on each step: the AI explains this step more fully (app/api/stepexplain), and then he can ask
// about it. Opening one also gets the next step's explanation ready, so it's there at once when he goes on.
const said = new Map<string, Promise<string>>();
function explainOf(refText: string, steps: Step[], k: number): Promise<string> {
  const key = `${refText}#${k}`;
  if (!said.has(key)) {
    const p = fetch('/api/stepexplain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refText, steps, k }) })
      .then((r) => r.json()).then((d) => { if (!d.text) throw new Error(d.error || 'none'); return String(d.text); });
    said.set(key, p);
    p.catch(() => said.delete(key));
  }
  return said.get(key)!;
}

export function StepExplain({ refText, steps, k }: { refText: string; steps: Step[]; k: number }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [thread, setThread] = useState<{ q: string; a: string | null; bad?: boolean }[]>([]);
  const [q, setQ] = useState('');
  const go = (e: MouseEvent) => {
    e.stopPropagation();
    const next = !open; setOpen(next);
    if (!next || text) return;
    setErr('');
    explainOf(refText, steps, k).then(setText).catch(() => setErr('Couldn’t explain this step just now.'));
    if (steps[k + 1]) explainOf(refText, steps, k + 1).catch(() => {}); // the next one, ready in the queue
  };
  const askNow = () => {
    const question = q.trim(); if (!question || !text) return;
    setQ('');
    const history = thread.filter((x) => x.a && !x.bad).map((x) => ({ q: x.q, a: x.a! }));
    setThread((t) => [...t, { q: question, a: null }]);
    fetch('/api/stepexplain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refText, steps, k, q: question, explain: text, history }) })
      .then((r) => r.json()).then((d) => setThread((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a: d.text || d.error || 'Couldn’t answer just now.', bad: !d.text } : x))))
      .catch(() => setThread((t) => t.map((x, i) => (i === t.length - 1 ? { ...x, a: 'Couldn’t answer just now.', bad: true } : x))));
  };
  return (
    <>
      <span className="step-x-row">
        <button type="button" className={`step-x-btn${open ? ' on' : ''}`} onClick={go}><span aria-hidden="true">✦</span> {open ? 'Explain ▴' : 'Explain'}</button>
        <WhoSays refText={refText} step={steps[k]} k={k} />
      </span>
      {open && (
        <div className="step-x" onClick={(e) => e.stopPropagation()}>
          {text ? text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)
            : err ? <p className="step-x-err">{err}</p>
            : <p className="step-x-wait"><span className="wait-dots"><span /><span /><span /></span> Explaining this step…</p>}
          {thread.map((x, i) => (
            <div key={i} className="step-x-qa">
              <p className="step-x-q" dir="auto">{x.q}</p>
              <p className={`step-x-a${x.bad ? ' bad' : ''}`} dir="auto">{x.a ?? <span className="wait-dots"><span /><span /><span /></span>}</p>
            </div>
          ))}
          {text && (
            <form className="step-x-ask" onSubmit={(e) => { e.preventDefault(); askNow(); }}>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about this step…" dir="auto" />
              <button type="submit" disabled={!q.trim()}>Ask</button>
            </form>
          )}
          <div className="ai-note left">Explained by AI · AI makes mistakes · check it inside</div>
        </div>
      )}
    </>
  );
}

// Dec 1: ⚖ Who says what: do the other meforshim on this line agree, argue, or add something on this point? Sefaria
// knows who is on the line (the count, free); the AI reads them only when tapped, once per step, kept for everyone
// (app/api/whosays). Then ⚖ Compare and contrast, and his own questions about them.
const counts = new Map<string, Promise<number>>();
const countOf = (ref: string) => {
  if (!counts.has(ref)) { const p = fetch(`/api/whosays?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => Number(d.count) || 0).catch(() => 0); counts.set(ref, p); }
  return counts.get(ref)!;
};
type Who = { who: string; ref: string; stance: 'argues' | 'agrees' | 'adds'; says: string; quote: string };
const STANCE: Record<string, string> = { argues: '⚔ Argues', agrees: '✓ Agrees', adds: '+ Adds' };

function WhoSays({ refText, step, k }: { refText: string; step: Step; k: number }) {
  const [n, setN] = useState(0);
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<{ items: Who[]; elsewhere: string[] } | null>(null);
  const [err, setErr] = useState('');
  const [cmp, setCmp] = useState<string | null | 'wait'>(null);
  const [thread, setThread] = useState<{ q: string; a: string | null; bad?: boolean }[]>([]);
  const [q, setQ] = useState('');
  useEffect(() => { let on = true; void countOf(refText).then((c) => { if (on) setN(c); }); return () => { on = false; }; }, [refText]);
  if (!n) return null;
  const post = (body: object) => fetch('/api/whosays', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refText, step, k, ...body }) }).then((r) => r.json());
  const go = (e: MouseEvent) => {
    e.stopPropagation();
    const next = !open; setOpen(next);
    if (!next || d) return;
    setErr('');
    post({ mode: 'who' }).then((x) => { if (x.error) setErr(x.error); else setD({ items: x.items ?? [], elsewhere: x.elsewhere ?? [] }); }).catch(() => setErr('Couldn’t compare them just now.'));
  };
  const compare = () => { setCmp('wait'); post({ mode: 'compare' }).then((x) => setCmp(x.text || x.error || 'Couldn’t compare them just now.')).catch(() => setCmp('Couldn’t compare them just now.')); };
  const askNow = () => {
    const question = q.trim(); if (!question) return;
    setQ('');
    const history = thread.filter((x) => x.a && !x.bad).map((x) => ({ q: x.q, a: x.a! }));
    setThread((t) => [...t, { q: question, a: null }]);
    post({ mode: 'ask', q: question, history })
      .then((x) => setThread((t) => t.map((y, i) => (i === t.length - 1 ? { ...y, a: x.text || x.error || 'Couldn’t answer just now.', bad: !x.text } : y))))
      .catch(() => setThread((t) => t.map((y, i) => (i === t.length - 1 ? { ...y, a: 'Couldn’t answer just now.', bad: true } : y))));
  };
  return (
    <>
      <button type="button" className={`step-x-btn who${open ? ' on' : ''}`} onClick={go}><span aria-hidden="true">⚖</span> Who says what · {n}</button>
      {open && (
        <span className="who-box" onClick={(e) => e.stopPropagation()}>
          {err ? <span className="step-x-err">{err}</span>
            : !d ? <span className="step-x-wait"><span className="wait-dots"><span /><span /><span /></span> Reading the other meforshim on this line…</span>
            : <>
              {!d.items.length && <span className="step-x-wait">None of the other meforshim on this line speaks to this point.</span>}
              {d.items.map((x, i) => (
                <button type="button" key={i} className={`who-item ${x.stance}`} onClick={() => x.ref && window.dispatchEvent(new CustomEvent('chavrusa-open-at', { detail: { ref: x.ref.replace(/:\d+(-\d+)?$/, '') || x.ref, line: Number(x.ref.match(/:(\d+)(?:-\d+)?$/)?.[1]) || 1 } }))}>
                  <span className="who-head"><b>{x.who}</b><span className="who-stance">{STANCE[x.stance]}</span></span>
                  <span className="who-says">{x.says}</span>
                  {x.quote && <span className="who-quote" dir="rtl">{x.quote}</span>}
                </button>
              ))}
              {d.elsewhere.length > 0 && <span className="who-else">On other points here: {d.elsewhere.join(', ')}</span>}
              {cmp === null ? <button type="button" className="who-cmp" onClick={compare}>⚖ Compare and contrast</button>
                : cmp === 'wait' ? <span className="step-x-wait"><span className="wait-dots"><span /><span /><span /></span> Comparing them…</span>
                : <span className="who-cmp-text">{cmp.split(/\n{2,}/).map((p, i) => <span key={i} className="who-p">{p}</span>)}</span>}
              {thread.map((x, i) => (
                <span key={i} className="step-x-qa"><span className="step-x-q who-p" dir="auto">{x.q}</span><span className={`step-x-a who-p${x.bad ? ' bad' : ''}`} dir="auto">{x.a ?? <span className="wait-dots"><span /><span /><span /></span>}</span></span>
              ))}
              <form className="step-x-ask" onSubmit={(e) => { e.preventDefault(); askNow(); }}>
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask: how do they differ…" dir="auto" />
                <button type="submit" disabled={!q.trim()}>Ask</button>
              </form>
              <span className="ai-note left">Compared by AI from the texts · AI makes mistakes · check them inside</span>
            </>}
        </span>
      )}
    </>
  );
}
