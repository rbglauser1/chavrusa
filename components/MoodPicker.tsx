'use client';
// Nov 28: a way in on a night he doesn't feel like learning. On Home, "How are you feeling?":
// - 😴 Tired → Story mode: the next piece of the sugya as a scene (read it or hear it), ending on the open question;
//   "Now let's see how the Gemara says it" opens the text right there.
// - 🌀 Distracted → a sharp Torah question (a riddle, a logic puzzle on a din, a sevara, a paradox), from the coming lines
//   when they have one; answer it, the chavrusa answers back, and that's the night (it counts). Another one any time.
// - 🔥 Curious → straight back to his place.  🧠 Get me thinking → a sharp question that isn't Torah.  ⏱ Just N min → the five-minute promise.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '@/lib/back';
import { markLearned, startFive } from '@/lib/focus';
import { spellName } from '@/lib/hebrew';
import type { ContinueInfo } from './Home';

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children?: ReactNode }) {
  useBackLayer(true, onClose);
  return createPortal(
    <div className="hk-back" onClick={onClose}>
      <section className="hk" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="hk-head"><span>{title}</span><button className="hk-x" onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </section>
    </div>,
    document.body,
  );
}

function Story({ cont, onOpenAt, onClose }: { cont: ContinueInfo; onOpenAt: (ref: string, line: number) => void; onClose: () => void }) {
  const [d, setD] = useState<{ story: string; line: number } | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const [playing, setPlaying] = useState<'no' | 'wait' | 'yes'>('no');
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    setErr(''); setD(null);
    fetch(`/api/hook?kind=story&ref=${encodeURIComponent(cont.ref ?? '')}&line=${cont.line ?? 1}`).then((r) => r.json())
      .then((x) => (x.story ? setD(x) : setErr(x.error || 'The story couldn’t be told just now.'))).catch(() => setErr('The story couldn’t be told just now.'));
  }, [cont.ref, cont.line, tick]);
  useEffect(() => () => { audio.current?.pause(); }, []);
  const hear = async () => {
    if (playing === 'yes') { audio.current?.pause(); setPlaying('no'); return; }
    if (!d) return;
    setPlaying('wait');
    try {
      const r = await fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: d.story }) });
      if (!r.ok) throw new Error();
      const a = new Audio(URL.createObjectURL(await r.blob())); audio.current = a;
      a.onended = () => setPlaying('no'); await a.play(); setPlaying('yes');
    } catch { setPlaying('no'); }
  };
  return (
    <Sheet title={`Story mode · ${spellName(cont.ref ?? '')}`} onClose={onClose}>
      {err ? <p className="hk-msg">{err} <button className="linklike" onClick={() => setTick((k) => k + 1)}>Try again</button></p>
        : !d ? <p className="hk-msg muted"><span className="wait-dots"><span /><span /><span /></span> Setting the scene…</p>
        : <>
          <button className="hk-hear" onClick={hear} disabled={playing === 'wait'}>{playing === 'yes' ? '■ Stop' : playing === 'wait' ? 'Getting the voice…' : '🔊 Hear it, eyes closed'}</button>
          <div className="hk-story" dir="auto">{d.story.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
          <button className="hk-go" onClick={() => { audio.current?.pause(); onClose(); onOpenAt(cont.ref ?? '', d.line); }}>Now let’s see how the Gemara says it ›</button>
          <div className="ai-note">Told by AI · AI makes mistakes · ask your rav</div>
        </>}
    </Sheet>
  );
}

const SEEN_T = 'chavrusa-sharp-torah-seen';
function OneQuestion({ cont, onOpenAt, onClose }: { cont: ContinueInfo; onOpenAt: (ref: string, line: number) => void; onClose: () => void }) {
  const [d, setD] = useState<{ q: string; line: number | null } | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const [his, setHis] = useState('');
  const [reply, setReply] = useState<string | 'wait' | null>(null);
  useEffect(() => {
    setErr(''); setD(null); setHis(''); setReply(null);
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(SEEN_T) || '[]'); } catch { /* */ }
    fetch(`/api/hook?kind=question&ref=${encodeURIComponent(cont.ref ?? '')}&line=${cont.line ?? 1}&seen=${encodeURIComponent(seen.slice(-8).join(' | '))}`).then((r) => r.json())
      .then((x) => {
        if (!x.q) { setErr(x.error || 'The question couldn’t be made just now.'); return; }
        setD(x);
        try { localStorage.setItem(SEEN_T, JSON.stringify([...seen, x.q.slice(0, 120)].slice(-20))); } catch { /* */ }
      }).catch(() => setErr('The question couldn’t be made just now.'));
  }, [cont.ref, cont.line, tick]);
  const send = () => {
    if (!d || !his.trim()) return;
    setReply('wait');
    fetch('/api/hook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: cont.ref, line: d.line ?? cont.line ?? 1, q: d.q, his }) })
      .then((r) => r.json()).then((x) => { setReply(x.text || x.error || 'It couldn’t answer just now.'); if (x.text) markLearned(); })
      .catch(() => setReply('It couldn’t answer just now.'));
  };
  return (
    <Sheet title="A sharp Torah question" onClose={onClose}>
      {err ? <p className="hk-msg">{err} <button className="linklike" onClick={() => setTick((k) => k + 1)}>Try again</button></p>
        : !d ? <p className="hk-msg muted"><span className="wait-dots"><span /><span /><span /></span> Thinking of a good one…</p>
        : <>
          <p className="hk-q" dir="auto">{d.q}</p>
          {reply === null || reply === 'wait' ? (
            <>
              <textarea className="hk-in" rows={2} value={his} onChange={(e) => setHis(e.target.value)} placeholder="What do you say? (or tap the keyboard’s mic)" />
              <button className="hk-go" onClick={send} disabled={!his.trim() || reply === 'wait'}>{reply === 'wait' ? 'Thinking it over…' : 'That’s my answer'}</button>
              <button className="hk-soft" onClick={() => setTick((k) => k + 1)}>Another one</button>
            </>
          ) : (
            <>
              <div className="hk-reply" dir="auto">{reply}</div>
              <div className="hk-done">✓ That counts as tonight.</div>
              {d.line ? <button className="hk-go" onClick={() => { onClose(); onOpenAt(cont.ref ?? '', d.line!); }}>Show me where the Gemara does this ›</button>
                : <button className="hk-go" onClick={() => { onClose(); onOpenAt(cont.ref ?? '', cont.line ?? 1); }}>Now into the learning ›</button>}
              <button className="hk-soft" onClick={() => setTick((k) => k + 1)}>Another one</button>
            </>
          )}
          <div className="ai-note">Written by AI · AI makes mistakes · ask your rav</div>
        </>}
    </Sheet>
  );
}

// Nov 28: 🧠 Get me thinking: a sharp question, not about Torah, to wake the mind up; then into the learning.
const SEEN = 'chavrusa-sharp-seen';
function Sharp({ onContinue, onClose }: { onContinue: () => void; onClose: () => void }) {
  const [q, setQ] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const [his, setHis] = useState('');
  const [reply, setReply] = useState<string | 'wait' | null>(null);
  useEffect(() => {
    setErr(''); setQ(null); setHis(''); setReply(null);
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(SEEN) || '[]'); } catch { /* */ }
    fetch(`/api/hook?kind=sharp&seen=${encodeURIComponent(seen.slice(-8).join(' | '))}`).then((r) => r.json())
      .then((x) => {
        if (!x.q) { setErr(x.error || 'The question couldn’t be made just now.'); return; }
        setQ(x.q);
        try { localStorage.setItem(SEEN, JSON.stringify([...seen, x.q.slice(0, 120)].slice(-20))); } catch { /* */ }
      }).catch(() => setErr('The question couldn’t be made just now.'));
  }, [tick]);
  const send = () => {
    if (!q || !his.trim()) return;
    setReply('wait');
    fetch('/api/hook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q, his }) })
      .then((r) => r.json()).then((x) => setReply(x.text || x.error || 'It couldn’t answer just now.'))
      .catch(() => setReply('It couldn’t answer just now.'));
  };
  return (
    <Sheet title="Get me thinking" onClose={onClose}>
      {err ? <p className="hk-msg">{err} <button className="linklike" onClick={() => setTick((k) => k + 1)}>Try again</button></p>
        : !q ? <p className="hk-msg muted"><span className="wait-dots"><span /><span /><span /></span> Thinking of a good one…</p>
        : <>
          <p className="hk-q" dir="auto">{q}</p>
          {reply === null || reply === 'wait' ? (
            <>
              <textarea className="hk-in" rows={2} value={his} onChange={(e) => setHis(e.target.value)} placeholder="What do you say? (or tap the keyboard’s mic)" />
              <button className="hk-go" onClick={send} disabled={!his.trim() || reply === 'wait'}>{reply === 'wait' ? 'Thinking it over…' : 'That’s my answer'}</button>
              <button className="hk-soft" onClick={() => setTick((k) => k + 1)}>Another one</button>
            </>
          ) : (
            <>
              <div className="hk-reply" dir="auto">{reply}</div>
              <button className="hk-go" onClick={() => { onClose(); onContinue(); }}>Now into the learning ›</button>
              <button className="hk-soft" onClick={() => setTick((k) => k + 1)}>Another one</button>
            </>
          )}
          <div className="ai-note">Written by AI · AI makes mistakes</div>
        </>}
    </Sheet>
  );
}

export default function MoodPicker({ cont, onContinue, onOpenAt, fiveLen = 5, five = true }: { cont: ContinueInfo | null; onContinue: () => void; onOpenAt?: (ref: string, line: number) => void; fiveLen?: number; five?: boolean }) {
  const [open, setOpen] = useState<'story' | 'q' | 'sharp' | null>(null);
  if (!cont?.ref || !onOpenAt) return null;
  return (
    <div className="mood">
      <span className="mood-q">How are you feeling?</span>
      <div className="mood-row">
        <button onClick={() => setOpen('story')}>😴 Tired</button>
        <button onClick={() => setOpen('q')}>🌀 Distracted</button>
        <button onClick={onContinue}>🔥 Curious</button>
        <button onClick={() => setOpen('sharp')}>🧠 Get me thinking</button>
        {five && <button onClick={() => { startFive(fiveLen); onContinue(); }}>⏱ Just {fiveLen} min</button>}
      </div>
      {open === 'story' && <Story cont={cont} onOpenAt={onOpenAt} onClose={() => setOpen(null)} />}
      {open === 'q' && <OneQuestion cont={cont} onOpenAt={onOpenAt} onClose={() => setOpen(null)} />}
      {open === 'sharp' && <Sharp onContinue={onContinue} onClose={() => setOpen(null)} />}
    </div>
  );
}
