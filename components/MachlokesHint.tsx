'use client';
// Dec 1: ⚔ Machlokes here: once he taps a line that has two or more meforshim, a quick check (app/api/machlokes,
// once per line, kept) says whether any of them argue; if so, a small ⚔ button on the line's buttons, and tapped, who
// argues with whom and about what (tap a name to open him).
import { useEffect, useState } from 'react';

type Pair = { a: string; b: string; about: string };
const asked = new Map<string, Promise<Pair[]>>();
const pairsOf = (ref: string) => {
  if (!asked.has(ref)) {
    const p = fetch(`/api/machlokes?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => { if (d.error && !d.pairs?.length) throw new Error(d.error); return Array.isArray(d.pairs) ? d.pairs as Pair[] : []; });
    asked.set(ref, p); p.catch(() => asked.delete(ref));
  }
  return asked.get(ref)!;
};

export default function MachlokesHint({ lineRef, nice, onOpen }: { lineRef: string; nice: (t: string) => string; onOpen: (title: string) => void }) {
  const [pairs, setPairs] = useState<Pair[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [tick, setTick] = useState(0);
  useEffect(() => { let on = true; setFailed(false); pairsOf(lineRef).then((p) => { if (on) setPairs(p); }).catch(() => { if (on) setFailed(true); }); return () => { on = false; }; }, [lineRef, tick]);
  // Dec 1: say what it's doing: checking, nothing found, or couldn't check
  if (failed) return <button type="button" className="comm-btn mk-note" onClick={(e) => { e.stopPropagation(); setTick((t) => t + 1); }}>⚔ Couldn’t check for a machlokes · try again</button>;
  if (!pairs) return <span className="comm-btn mk-note" aria-live="polite"><span className="mk-spin" aria-hidden="true" /> Checking for a machlokes…</span>;
  if (!pairs.length) return <span className="comm-btn mk-note">No machlokes among them here</span>;
  return (
    <>
      <button type="button" className={`comm-btn mk-btn${open ? ' on' : ''}`} onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}>⚔ Machlokes here</button>
      {open && (
        <span className="mk-box" onClick={(e) => e.stopPropagation()}>
          {pairs.map((p, i) => (
            <span key={i} className="mk-pair">
              <span className="mk-who"><button type="button" onClick={() => onOpen(p.a)}>{nice(p.a)}</button><span aria-hidden="true">⚔</span><button type="button" onClick={() => onOpen(p.b)}>{nice(p.b)}</button></span>
              <span className="mk-about">{p.about}</span>
            </span>
          ))}
          <span className="ai-note left">Found by AI from the texts · tap a name to read him · AI makes mistakes</span>
        </span>
      )}
    </>
  );
}
