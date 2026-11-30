'use client';
// Nov 30: 🔁 Catch me up: coming back after days away. From the bottom, in the Learn with me blue: what the sugya is
// about, its steps so far, where you stopped, your own words on this page (your step names and notes), what's next,
// one question, and "Start at line N". Made from the text by AI (app/api/catchup), kept per line.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '@/lib/back';

type Data = { topic: string; sofar: string[]; stopped: string; next?: string; ask?: string };
type Mine = { line: number; text: string };

export default function CatchUp({ base, n, onGo, onClose }: { base: string; n: number; onGo: (n: number) => void; onClose: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [mine, setMine] = useState<Mine[]>([]);
  useBackLayer(true, onClose);
  useEffect(() => {
    let gone = false;
    setD(null); setErr('');
    fetch(`/api/catchup?ref=${encodeURIComponent(`${base}:${n}`)}`).then((r) => r.json()).then((j) => {
      if (gone) return;
      if (j.error || (!j.topic && !j.sofar?.length)) setErr(j.error || 'The refresher couldn’t be made just now.'); else setD(j);
    }).catch(() => { if (!gone) setErr('The refresher couldn’t be made just now. Check the connection and try again.'); });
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
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="sx-back" onClick={onClose}>
      <div className="sx-sheet cu-sheet" role="dialog" aria-label="Catch me up" onClick={(e) => e.stopPropagation()}>
        <div className="sx-band">
          <span className="sx-grab" aria-hidden="true" />
          <div className="sx-band-row">
            <span className="sx-title">🔁 Catch me up<small>{base} · you stopped at line {n}</small></span>
            <button type="button" className="sx-close" onClick={onClose} aria-label="Close">×</button>
          </div>
        </div>
        <div className="sx-body cu-body">
          {!d && !err && <p className="cu-wait">Reading back over the sugya…</p>}
          {err && <p className="cu-err">{err}</p>}
          {d && <>
            {d.topic && <section><h4>What it’s about</h4><p>{d.topic}</p></section>}
            {d.sofar.length > 0 && <section><h4>So far</h4><ol>{d.sofar.map((x, i) => <li key={i}>{x}</li>)}</ol></section>}
            {d.stopped && <section className="cu-here"><h4>Where you stopped · line {n}</h4><p>{d.stopped}</p></section>}
            {mine.length > 0 && <section><h4>Your own words</h4><ul className="cu-mine">{mine.map((x, i) => <li key={i}><span>line {x.line}</span> {x.text}</li>)}</ul></section>}
            {d.next && <section><h4>Up next</h4><p>{d.next}</p></section>}
            {d.ask && <section className="cu-ask"><h4>Think about it</h4><p>{d.ask}</p></section>}
            <button type="button" className="cu-go" onClick={() => onGo(n)}>Start at line {n} →</button>
            <div className="ai-note">Written by AI from the text · AI makes mistakes · ask your rav</div>
          </>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
