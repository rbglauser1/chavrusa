'use client';
// Nov 30: 🔁 Catch me up: coming back after days away. From the bottom, in the Learn with me blue: what the sugya is
// about, its steps so far, where you stopped, your own words on this page (your step names and notes), what's next,
// one question, and "Start at line N". Made from the text by AI (app/api/catchup), kept per line.
import { useEffect, useState } from 'react';
import { useBackLayer } from '@/lib/back';
import ExplainSheet from './ExplainSheet';
import ReadOut from './ReadOut';

type Data = { topic: string; sofar: string[]; stopped: string; next?: string; ask?: string };
type Mine = { line: number; text: string };
type Easy = { oneliner: string; steps: { kind: string; who: string; text: string }[]; now: string; next?: string };
// Nov 30: Simple: colorful cards, one per step, each with its kind.
const KIND: Record<string, { icon: string; name: string }> = {
  teaches: { icon: '📜', name: 'Teaches' }, question: { icon: '❓', name: 'Question' }, answer: { icon: '💡', name: 'Answer' },
  proof: { icon: '✅', name: 'Proof' }, pushback: { icon: '✋', name: 'Pushback' }, rule: { icon: '⚖️', name: 'The rule' },
};
const MODE_KEY = 'chavrusa-catchup-mode';

export default function CatchUp({ base, n, onGo, onClose }: { base: string; n: number; onGo: (n: number) => void; onClose: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [mine, setMine] = useState<Mine[]>([]);
  const [easy, setEasy] = useState<boolean>(() => { try { return localStorage.getItem(MODE_KEY) === 'simple'; } catch { return false; } });
  const [e, setE] = useState<Easy | null>(null);
  useBackLayer(true, onClose);
  const pick = (v: boolean) => { setEasy(v); try { localStorage.setItem(MODE_KEY, v ? 'simple' : 'full'); } catch { /* optional */ } };
  useEffect(() => {
    let gone = false;
    setErr('');
    if (easy ? e : d) return;
    fetch(`/api/catchup?ref=${encodeURIComponent(`${base}:${n}`)}${easy ? '&simple=1' : ''}`).then((r) => r.json()).then((j) => {
      if (gone) return;
      if (easy) { if (j.error || (!j.oneliner && !j.steps?.length)) setErr(j.error || 'The refresher couldn’t be made just now.'); else setE(j); return; }
      if (j.error || (!j.topic && !j.sofar?.length)) setErr(j.error || 'The refresher couldn’t be made just now.'); else setD(j);
    }).catch(() => { if (!gone) setErr('The refresher couldn’t be made just now. Check the connection and try again.'); });
    return () => { gone = true; };
  }, [base, n, easy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setD(null); setE(null); }, [base, n]);
  useEffect(() => {
    let gone = false;
    // His own words on this page, up to where he stopped: his names for the steps, and his notes.
    Promise.all([
      fetch(`/api/movename?ref=${encodeURIComponent(base)}`).then((r) => r.json()).catch(() => ({})),
      fetch(`/api/notes?ref=${encodeURIComponent(base)}`).then((r) => r.json()).catch(() => ({})),
    ]).then(([a, b]) => {
      if (gone) return;
      const out: Mine[] = [];
      for (const [k, v] of Object.entries((a?.names ?? {}) as Record<string, string>)) { const line = Number(k.split(':')[0]); if (line <= n + 1) out.push({ line, text: `Step: ${v}` }); }
      for (const x of (b?.notes ?? []) as { n: number; text: string }[]) if (x.n >= 1 && x.n <= n + 1 && x.text) out.push({ line: x.n, text: x.text.length > 160 ? `${x.text.slice(0, 160)}…` : x.text });
      setMine(out.sort((p, q) => p.line - q.line).slice(-6));
    });
    return () => { gone = true; };
  }, [base, n]);
  // Nov 30: the same sheet as Explain from the bottom: drag the blue band up or down (its height is kept), most of the
  // way down to close.
  const seg = (
    <span className="sf-seg" role="radiogroup" aria-label="How to catch up">
      <button type="button" role="radio" aria-checked={!easy} className={!easy ? 'on' : ''} onClick={() => pick(false)}>Full</button>
      <button type="button" role="radio" aria-checked={easy} className={easy ? 'on' : ''} onClick={() => pick(true)}>🎈 Simple</button>
    </span>
  );
  return <ExplainSheet title="🔁 Catch me up" label="Catch me up" place={`${base} · you stopped at line ${n}`} keyH="chavrusa-catchup-h" startH={78} onClose={onClose} seg={seg} body={<div className="cu-body">
          {(easy ? !e : !d) && !err && <p className="cu-wait">Reading back over the sugya…</p>}
          {err && <p className="cu-err">{err}</p>}
          {/* Nov 30: the voice can read it out */}
          {easy && e && <ReadOut text={[e.oneliner, ...e.steps.map((x) => `${x.who ? `${x.who}: ` : ''}${x.text}`), e.now && `Where you are: ${e.now}`, e.next && `Up next: ${e.next}`].filter(Boolean).join('\n')} />}
          {!easy && d && <ReadOut text={[d.topic && `What it's about: ${d.topic}`, d.sofar.length ? `So far: ${d.sofar.join('\n')}` : '', d.stopped && `Where you stopped, line ${n}: ${d.stopped}`, d.next && `Up next: ${d.next}`, d.ask && `Think about it: ${d.ask}`].filter(Boolean).join('\n')} />}
          {easy && e && <div className="cu-easy">
            {e.oneliner && <p className="cue-one">{e.oneliner}</p>}
            <ol className="cue-steps">
              {e.steps.map((x, i) => { const k = KIND[x.kind] ?? KIND.teaches; return (
                <li key={i} className={`cue-card k-${x.kind}`}>
                  <span className="cue-tag"><span aria-hidden="true">{k.icon}</span> {k.name}{x.who ? <> · <b>{x.who}</b></> : null}</span>
                  <span className="cue-text">{x.text}</span>
                </li>
              ); })}
            </ol>
            {e.now && <div className="cue-now"><span aria-hidden="true">📍</span><span><b>You are here · line {n}</b>{e.now}</span></div>}
            {e.next && <div className="cue-next"><span aria-hidden="true">👉</span><span><b>Up next</b>{e.next}</span></div>}
            <button type="button" className="cu-go" onClick={() => onGo(n)}>Let’s go: line {n} →</button>
            <div className="ai-note">Written by AI from the text · AI makes mistakes · ask your rav</div>
          </div>}
          {!easy && d && <>
            {d.topic && <section><h4>What it’s about</h4><p>{d.topic}</p></section>}
            {d.sofar.length > 0 && <section><h4>So far</h4><ol>{d.sofar.map((x, i) => <li key={i}>{x}</li>)}</ol></section>}
            {d.stopped && <section className="cu-here"><h4>Where you stopped · line {n}</h4><p>{d.stopped}</p></section>}
            {mine.length > 0 && <section><h4>Your own words</h4><ul className="cu-mine">{mine.map((x, i) => <li key={i}><span>line {x.line}</span> {x.text}</li>)}</ul></section>}
            {d.next && <section><h4>Up next</h4><p>{d.next}</p></section>}
            {d.ask && <section className="cu-ask"><h4>Think about it</h4><p>{d.ask}</p></section>}
            <button type="button" className="cu-go" onClick={() => onGo(n)}>Start at line {n} →</button>
            <div className="ai-note">Written by AI from the text · AI makes mistakes · ask your rav</div>
          </>}
</div>} />;
}
