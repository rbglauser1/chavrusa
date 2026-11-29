'use client';
// Nov 28: a way in on a night he doesn't feel like learning. On Home, "How are you feeling?":
// - 😴 Tired → a story of Chazal (below).
// - 🌀 Distracted → a sharp Torah question (a riddle, a logic puzzle on a din, a sevara, a paradox) from anywhere in
//   Torah, not his last place; answer it, the chavrusa answers back, and that's the night (it counts). Another one any time.
// - 🔥 Curious → Surprise me, or From the Gemara to today (below).  🧠 Get me thinking → a sharp question that isn't Torah.  ⏱ Just N min → the five-minute promise.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBackLayer } from '@/lib/back';
import { markLearned, startFive } from '@/lib/focus';
import { spellName } from '@/lib/hebrew';
import type { ContinueInfo } from './Home';
import Icon from './Icon';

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

// Nov 28 (later): 😴 Tired → a story of Chazal: a real aggadeta, retold from its text (fetched from Sefaria), to read or
// hear with eyes closed; Another story; Open it inside. It counts as tonight.
const SEEN_C = 'chavrusa-chazal-seen', SEEN_S = 'chavrusa-surprise-seen';
const seenOf = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
const addSeen = (k: string, t: string) => { try { localStorage.setItem(k, JSON.stringify([...seenOf(k), t].slice(-30))); } catch { /* */ } };
function useHear() {
  const [playing, setPlaying] = useState<'no' | 'wait' | 'yes'>('no');
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => { audio.current?.pause(); }, []);
  const stop = () => { audio.current?.pause(); setPlaying('no'); };
  const hear = async (text: string) => {
    if (playing === 'yes') { stop(); return; }
    setPlaying('wait');
    try {
      const r = await fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      if (!r.ok) throw new Error();
      const a = new Audio(URL.createObjectURL(await r.blob())); audio.current = a;
      a.onended = () => setPlaying('no'); await a.play(); setPlaying('yes');
    } catch { setPlaying('no'); }
  };
  return { playing, hear, stop };
}
function ChazalStory({ onOpenAt, onClose }: { onOpenAt: (ref: string, line: number) => void; onClose: () => void }) {
  const [d, setD] = useState<{ title: string; ref: string; story: string; line: number } | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const { playing, hear, stop } = useHear();
  useEffect(() => {
    setErr(''); setD(null); stop();
    fetch(`/api/hook?kind=chazal&seen=${encodeURIComponent(seenOf(SEEN_C).slice(-12).join(' | '))}`).then((r) => r.json())
      .then((x) => { if (!x.story) { setErr(x.error || 'A story couldn’t be found just now.'); return; } setD(x); addSeen(SEEN_C, x.title); markLearned(); })
      .catch(() => setErr('A story couldn’t be found just now.'));
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet title="A story of Chazal" onClose={onClose}>
      {err ? <p className="hk-msg">{err} <button className="linklike" onClick={() => setTick((k) => k + 1)}>Try again</button></p>
        : !d ? <p className="hk-msg muted"><span className="wait-dots"><span /><span /><span /></span> Finding a story…</p>
        : <>
          <h3 className="hk-title" dir="auto">{d.title}<small> · {spellName(d.ref)}</small></h3>
          <button className="hk-hear" onClick={() => void hear(d.story)} disabled={playing === 'wait'}>{playing === 'yes' ? <><Icon name="stop" size={14} /> Stop</> : playing === 'wait' ? 'Getting the voice…' : <><Icon name="volume" size={16} /> Hear it, eyes closed</>}</button>
          <div className="hk-story" dir="auto">{d.story.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
          <button className="hk-go" onClick={() => setTick((k) => k + 1)}>Another story</button>
          <button className="hk-soft" onClick={() => { stop(); onClose(); onOpenAt(d.ref, d.line); }}>Open it inside ›</button>
          <div className="ai-note">Retold by AI from the Gemara’s text · AI makes mistakes · ask your rav</div>
        </>}
    </Sheet>
  );
}

// Nov 29: 💪 Chizuk: a real source on the greatness of limud haTorah, with a short chizuk built on its words; hear it,
// another one, open the source, or straight into the learning.
const SEEN_Z = 'chavrusa-chizuk-seen';
function Chizuk({ onOpenAt, onContinue, onClose }: { onOpenAt: (ref: string, line: number) => void; onContinue: () => void; onClose: () => void }) {
  const [d, setD] = useState<{ title: string; ref: string; chizuk: string; line: number } | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const { playing, hear, stop } = useHear();
  useEffect(() => {
    setErr(''); setD(null); stop();
    fetch(`/api/hook?kind=chizuk&seen=${encodeURIComponent(seenOf(SEEN_Z).slice(-12).join(' | '))}`).then((r) => r.json())
      .then((x) => { if (!x.chizuk) { setErr(x.error || 'Couldn’t find one just now.'); return; } setD(x); addSeen(SEEN_Z, x.title); })
      .catch(() => setErr('Couldn’t find one just now.'));
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet title="Chizuk in limud haTorah" onClose={onClose}>
      {err ? <p className="hk-msg">{err} <button className="linklike" onClick={() => setTick((k) => k + 1)}>Try again</button></p>
        : !d ? <p className="hk-msg muted"><span className="wait-dots"><span /><span /><span /></span> Finding words of chizuk…</p>
        : <>
          <h3 className="hk-title" dir="auto">{d.title}<small> · {spellName(d.ref)}</small></h3>
          <button className="hk-hear" onClick={() => void hear(d.chizuk)} disabled={playing === 'wait'}>{playing === 'yes' ? <><Icon name="stop" size={14} /> Stop</> : playing === 'wait' ? 'Getting the voice…' : <><Icon name="volume" size={16} /> Hear it</>}</button>
          <div className="hk-story" dir="auto">{d.chizuk.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
          <button className="hk-go" onClick={() => { stop(); onClose(); onContinue(); }}>Now into the learning ›</button>
          <button className="hk-soft" onClick={() => setTick((k) => k + 1)}>Another one</button>
          <button className="hk-soft" onClick={() => { stop(); onClose(); onOpenAt(d.ref, d.line); }}>See the source inside ›</button>
          <div className="ai-note">Written by AI from the source’s text · AI makes mistakes · ask your rav</div>
        </>}
    </Sheet>
  );
}

// Nov 29: 😄 מילי דבדיחותא: a light, clean joke first, the way Rabbah opened his shiur (Shabbos 30b); then the learning.
const SEEN_J = 'chavrusa-joke-seen';
function Joke({ onContinue, onClose }: { onContinue: () => void; onClose: () => void }) {
  const [joke, setJoke] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    setErr(''); setJoke(null);
    fetch(`/api/hook?kind=joke&seen=${encodeURIComponent(seenOf(SEEN_J).slice(-12).join(' | '))}`).then((r) => r.json())
      .then((x) => { if (!x.joke) { setErr(x.error || 'Nothing came back just now.'); return; } setJoke(x.joke); addSeen(SEEN_J, x.joke.slice(0, 80)); })
      .catch(() => setErr('Nothing came back just now.'));
  }, [tick]);
  return (
    <Sheet title="מילי דבדיחותא" onClose={onClose}>
      {err ? <p className="hk-msg">{err} <button className="linklike" onClick={() => setTick((k) => k + 1)}>Try again</button></p>
        : !joke ? <p className="hk-msg muted"><span className="wait-dots"><span /><span /><span /></span> Thinking of a good one…</p>
        : <>
          <div className="hk-story hk-joke" dir="auto">{joke.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}</div>
          <p className="hk-rav">Rabbah would open his shiur with a milsa d’bedichusa, and the talmidim would smile (Shabbos 30b).</p>
          <button className="hk-go" onClick={() => { onClose(); onContinue(); }}>Now into the learning ›</button>
          <button className="hk-soft" onClick={() => setTick((k) => k + 1)}>Another one</button>
        </>}
    </Sheet>
  );
}

// Nov 28 (later): 🔥 Curious → two ways: 🎲 Surprise me (a famous sugya anywhere in Shas, opened with a hook, then take
// me there) and 🔗 From the Gemara to today (the din where he is, traced through halacha to a modern case).
function Curious({ cont, onOpenAt, onContinue, onClose }: { cont: ContinueInfo; onOpenAt: (ref: string, line: number) => void; onContinue: () => void; onClose: () => void }) {
  const [way, setWay] = useState<'pick' | 'surprise' | 'today'>('pick');
  const [sur, setSur] = useState<{ title: string; ref: string; hook: string; line: number } | null>(null);
  const [tod, setTod] = useState<{ steps: { label: string; text: string }[]; line: number } | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (way === 'surprise') {
      setErr(''); setSur(null);
      fetch(`/api/hook?kind=surprise&seen=${encodeURIComponent(seenOf(SEEN_S).slice(-12).join(' | '))}`).then((r) => r.json())
        .then((x) => { if (!x.hook) { setErr(x.error || 'Couldn’t find one just now.'); return; } setSur(x); addSeen(SEEN_S, x.title); })
        .catch(() => setErr('Couldn’t find one just now.'));
    } else if (way === 'today') {
      setErr(''); setTod(null);
      fetch(`/api/hook?kind=today&ref=${encodeURIComponent(cont.ref ?? '')}&line=${cont.line ?? 1}`).then((r) => r.json())
        .then((x) => (x.steps?.length ? setTod(x) : setErr(x.error || 'There’s no din to trace on this page. Try Surprise me.')))
        .catch(() => setErr('It couldn’t be traced just now.'));
    }
  }, [way, tick, cont.ref, cont.line]);
  const wait = (t: string) => <p className="hk-msg muted"><span className="wait-dots"><span /><span /><span /></span> {t}</p>;
  return (
    <Sheet title={way === 'surprise' ? 'Surprise me' : way === 'today' ? 'From the Gemara to today' : 'Curious?'} onClose={onClose}>
      {way === 'pick' ? (
        <div className="hk-ways">
          <button onClick={() => setWay('surprise')}><b>🎲 Surprise me</b><span>A famous sugya from somewhere in Shas, with a hook</span></button>
          {cont.ref && <button onClick={() => setWay('today')}><b>🔗 From the Gemara to today</b><span>Your sugya, {spellName(cont.ref ?? '')}, all the way to a case today</span></button>}
          <button className="hk-soft" onClick={() => { onClose(); onContinue(); }}>Just take me to my place</button>
        </div>
      ) : err ? <p className="hk-msg">{err} <button className="linklike" onClick={() => setTick((k) => k + 1)}>Try again</button> · <button className="linklike" onClick={() => setWay('pick')}>Back</button></p>
      : way === 'surprise' ? (!sur ? wait('Searching Shas…') : <>
          <h3 className="hk-title" dir="auto">{sur.title}<small> · {spellName(sur.ref)}</small></h3>
          <div className="hk-story" dir="auto"><p>{sur.hook}</p></div>
          <button className="hk-go" onClick={() => { onClose(); onOpenAt(sur.ref, sur.line); }}>Take me there ›</button>
          <button className="hk-soft" onClick={() => setTick((k) => k + 1)}>Another one</button>
          <div className="ai-note">Written by AI from the Gemara’s text · AI makes mistakes · ask your rav</div>
        </>)
      : (!tod ? wait('Tracing it through…') : <>
          <ol className="hk-steps">{tod.steps.map((x, i) => <li key={i}><b>{x.label}</b><span dir="auto">{x.text}</span></li>)}</ol>
          <p className="hk-rav">For practical halacha, ask your rav.</p>
          <button className="hk-go" onClick={() => { onClose(); onOpenAt(cont.ref ?? '', tod.line); }}>See it in the Gemara ›</button>
          <div className="ai-note">Written by AI · AI makes mistakes · ask your rav</div>
        </>)}
    </Sheet>
  );
}

const SEEN_T = 'chavrusa-sharp-torah-seen';
function OneQuestion({ cont, onOpenAt, onClose }: { cont: ContinueInfo; onOpenAt: (ref: string, line: number) => void; onClose: () => void }) {
  const [d, setD] = useState<{ q: string; source?: string } | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const [his, setHis] = useState('');
  const [reply, setReply] = useState<string | 'wait' | null>(null);
  useEffect(() => {
    setErr(''); setD(null); setHis(''); setReply(null);
    let seen: string[] = [];
    try { seen = JSON.parse(localStorage.getItem(SEEN_T) || '[]'); } catch { /* */ }
    fetch(`/api/hook?kind=question&ref=${encodeURIComponent(cont.ref ?? 'Torah')}&seen=${encodeURIComponent(seen.slice(-8).join(' | '))}`).then((r) => r.json())
      .then((x) => {
        if (!x.q) { setErr(x.error || 'The question couldn’t be made just now.'); return; }
        setD(x);
        try { localStorage.setItem(SEEN_T, JSON.stringify([...seen, x.q.slice(0, 120)].slice(-20))); } catch { /* */ }
      }).catch(() => setErr('The question couldn’t be made just now.'));
  }, [tick]);
  const send = () => {
    if (!d || !his.trim()) return;
    setReply('wait');
    fetch('/api/hook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: d.q, source: d.source, his }) })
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
              <button className="hk-go" onClick={() => { onClose(); onOpenAt(cont.ref ?? '', cont.line ?? 1); }}>Now into the learning ›</button>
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
    fetch('/api/hook', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q, his, sharp: true }) })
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

// Nov 29: all the ways in, behind ONE button on Home (✨ Help me get started), turned on or off in Settings → Focus help
// with one switch. It opens a sheet: How are you feeling? (Tired, Distracted, Curious, Get me thinking) and Start
// small (Just N min, One line).
export default function MoodPicker({ cont, onContinue, onOpenAt, onLibrary, fiveLen = 5 }: { cont: ContinueInfo | null; onContinue: () => void; onOpenAt?: (ref: string, line: number) => void; onLibrary?: () => void; fiveLen?: number }) {
  const [open, setOpen] = useState<'menu' | 'story' | 'q' | 'sharp' | 'curious' | 'chizuk' | 'joke' | null>(null);
  const has = !!cont?.ref && !!onOpenAt;
  const go = () => (cont ? onContinue() : onLibrary?.());
  const openAt = (ref: string, line: number) => (onOpenAt ? onOpenAt(ref, line) : go());
  const c: ContinueInfo = cont ?? ({ ref: '', line: 1 } as unknown as ContinueInfo);
  return (
    <div className="mood">
      <button className="mood-open" onClick={() => setOpen('menu')}>✨ Help me get started</button>
      {open === 'menu' && (
        <Sheet title="A way in" onClose={() => setOpen(null)}>
          <span className="mood-q">How are you feeling?</span>
          <div className="mood-row">
            <button onClick={() => setOpen('story')}>😴 Tired<small>A story of Chazal</small></button>
            <button onClick={() => setOpen('q')}>🌀 Distracted<small>A sharp Torah question</small></button>
            <button onClick={() => setOpen('curious')}>🔥 Curious<small>Surprise me · to today</small></button>
            <button onClick={() => setOpen('sharp')}>🧠 Get me thinking<small>A sharp question, not Torah</small></button>
            <button onClick={() => setOpen('chizuk')}>💪 I need chizuk<small>Chazal on learning</small></button>
            <button onClick={() => setOpen('joke')}>😄 <span dir="rtl">מילי דבדיחותא</span><small>A light, clean joke</small></button>
          </div>
          <span className="mood-q" style={{ marginTop: 14 }}>Start small</span>
          <div className="mood-row">
            <button onClick={() => { setOpen(null); startFive(fiveLen); go(); }}>⏱ Just {fiveLen} min<small>A gentle timer</small></button>
            {has && <button onClick={() => { setOpen(null); try { sessionStorage.setItem('chavrusa-oneline', '1'); } catch { /* optional */ } onContinue(); }}>☝ One line<small>Just the line you’re on</small></button>}
          </div>
        </Sheet>
      )}
      {open === 'story' && <ChazalStory onOpenAt={openAt} onClose={() => setOpen(null)} />}
      {open === 'curious' && <Curious cont={c} onOpenAt={openAt} onContinue={go} onClose={() => setOpen(null)} />}
      {open === 'q' && <OneQuestion cont={c} onOpenAt={(r, l) => (r ? openAt(r, l) : go())} onClose={() => setOpen(null)} />}
      {open === 'sharp' && <Sharp onContinue={go} onClose={() => setOpen(null)} />}
      {open === 'joke' && <Joke onContinue={go} onClose={() => setOpen(null)} />}
      {open === 'chizuk' && <Chizuk onOpenAt={openAt} onContinue={go} onClose={() => setOpen(null)} />}
    </div>
  );
}
