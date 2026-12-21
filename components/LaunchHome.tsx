'use client';
import { spellName } from '@/lib/hebrew';
import { useLibOpen } from '@/lib/libOpen';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ContinueInfo } from './Home';
import { SandIcon } from './SandTeal';
import { useBackLayer } from '@/lib/back';
import { fiveEnd, startFive, stopFive, streak } from '@/lib/focus';
import MoodPicker from './MoodPicker';

type View = 'home' | 'learn' | 'recent' | 'themes' | 'settings';
export function LaunchNav(p: { dockOnly?: boolean; notebook?: boolean; view: View; onHome: () => void; onLibrary: () => void; onNotebook: () => void; onRecent: () => void; onThemes: () => void; onSettings: () => void; onReview: () => void; onTalk?: () => void; talkOn?: boolean; onGuide?: () => void; fiveLen?: number }) {
  const lib = useLibOpen() && p.view === 'learn';
  const [more, setMore] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useBackLayer(more, () => setMore(false));
  useEffect(() => {
    if (!more) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMore(false); moreButton.current?.focus(); } };
    const outside = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node) && !moreButton.current?.contains(e.target as Node)) setMore(false); };
    window.addEventListener('keydown', close); window.addEventListener('pointerdown', outside);
    return () => { window.removeEventListener('keydown', close); window.removeEventListener('pointerdown', outside); };
  }, [more]);
  const go = (fn: () => void) => { setMore(false); fn(); };
  return <><DeskNav {...p} />{!p.dockOnly && <header className="launch-header"><button className="launch-brand" onClick={() => go(p.onHome)}>Chavrusa</button>{p.onTalk && <button className={`launch-icon launch-call${p.talkOn ? ' on' : ''}`} aria-label={p.talkOn ? 'Return to call' : 'Voice call'} title={p.talkOn ? 'Return to call' : 'Voice call'} onClick={() => go(p.onTalk!)}><SandIcon name="phone" size={23}/></button>}<button className="launch-icon" aria-label="Settings" onClick={() => go(p.onSettings)}><SandIcon name="settings" size={25}/></button></header>}<nav className="launch-dock" aria-label="Main navigation"><button aria-current={p.view === 'home' ? 'page' : undefined} onClick={() => go(p.onHome)}><SandIcon name="home"/><span>Home</span></button><button aria-current={!p.notebook && lib ? 'page' : undefined} onClick={() => go(p.onLibrary)}><SandIcon name="book"/><span>Library</span></button><button aria-current={!p.notebook && p.view === 'recent' ? 'page' : undefined} onClick={() => go(p.onRecent)}><SandIcon name="review"/><span>Recents</span></button><button aria-current={p.notebook ? 'page' : undefined} onClick={() => go(p.onNotebook)}><SandIcon name="notes"/><span>Notebook</span></button></nav></>; // Nov 16: Home, Library, Recents, Notebook
}
// Nov 29: the desktop and tablet side menu (the learner's mockup and Claude's desktop design). Shown from 1050px wide
// (app/desk.css): a full menu with words on a computer, a slim strip of icons on a tablet held sideways. Under that,
// phones and upright tablets keep the tabs at the bottom.
function DeskNav(p: { view: View; onHome: () => void; onLibrary: () => void; onNotebook: () => void; onRecent: () => void; onSettings: () => void; onTalk?: () => void; talkOn?: boolean; onGuide?: () => void; fiveLen?: number }) {
  const learn = p.view === 'learn';
  const [days, setDays] = useState(0);
  const [end, setEnd] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [one, setOne] = useState(false);
  useEffect(() => {
    setDays(streak());
    const read = () => { setEnd(fiveEnd()); try { setOne(sessionStorage.getItem('chavrusa-oneline') === '1'); } catch { /* optional */ } };
    read();
    window.addEventListener('chavrusa-five', read); window.addEventListener('chavrusa-oneline', read);
    return () => { window.removeEventListener('chavrusa-five', read); window.removeEventListener('chavrusa-oneline', read); };
  }, [p.view]);
  useEffect(() => { if (!end) return; const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, [end]);
  const left = end ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;
  const len = p.fiveLen ?? 5;
  const toggleOne = () => {
    try { if (one) sessionStorage.removeItem('chavrusa-oneline'); else sessionStorage.setItem('chavrusa-oneline', '1'); } catch { /* optional */ }
    window.dispatchEvent(new Event('chavrusa-oneline'));
  };
  const item = (cur: boolean, icon: Parameters<typeof SandIcon>[0]['name'], label: string, go: () => void) => (
    <button aria-current={cur ? 'page' : undefined} onClick={go} title={label}><SandIcon name={icon} size={20} /><span>{label}</span></button>
  );
  return (
    <aside className="desk-nav" aria-label="Main menu">
      <button className="desk-brand" onClick={p.onHome} title="Home"><span className="desk-star" aria-hidden="true">✦</span><span>Chavrusa</span></button>
      <nav className="desk-main" aria-label="Main navigation">
        {item(p.view === 'home', 'home', 'Home', p.onHome)}
        {learn && item(true, 'open', 'Learning now', () => {})}
        {item(false, 'library', 'Library', p.onLibrary)}
        {item(p.view === 'recent', 'clock', 'Recents', p.onRecent)}
        {item(false, 'notes', 'Notebook', p.onNotebook)}
      </nav>
      {learn && (
        <div className="desk-focus" aria-label="Focus">
          <span className="desk-focus-label">FOCUS</span>
          {left > 0
            ? <button className="on" onClick={stopFive} aria-label="Stop the timer">⏱ {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} left</button>
            : <button className="first" onClick={() => startFive(len)}>Just {len} minutes</button>}
          <button className={one ? 'on' : undefined} aria-pressed={one} onClick={toggleOne}>One line at a time</button>
          {days >= 1 && <span className="desk-days">{days === 1 ? 'Learning today' : `${days} days in a row`}</span>}
        </div>
      )}
      <div className="desk-foot">
        {p.onTalk && item(false, 'phone', p.talkOn ? 'Return to call' : 'Voice call', p.onTalk)}
        {p.onGuide && item(false, 'compass', 'Learning guide', p.onGuide)}
        {item(p.view === 'settings', 'settings', 'Settings', p.onSettings)}
      </div>
    </aside>
  );
}
export type LaunchHomeProps = { start?: boolean; five?: boolean; fiveLen?: number; leftQ?: { ref: string; line: number; text: string; at: string } | null; teasersOn?: boolean; oneLineOn?: boolean; streakOn?: boolean; busy?: boolean; cont: ContinueInfo | null; onContinue: () => void; onLibrary: () => void; onRecent: () => void; onThemes: () => void; onTalk: () => void; talkSupported: boolean; talkOn: boolean; extras?: ReactNode; onGuide: () => void; onReview?: () => void; onAsk?: (text: string) => void | Promise<void>; onOpenAt?: (ref: string, line: number) => void };
function Overview({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  useBackLayer(true, onClose);
  useEffect(() => { const previous = document.activeElement as HTMLElement | null; close.current?.focus(); return () => previous?.focus(); }, []);
  return <div className="launch-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}><section ref={panel} className="launch-overview" role="dialog" aria-modal="true" aria-label="Your learning" onKeyDown={e => { if (e.key === 'Escape') onClose(); if (e.key === 'Tab') { const items = Array.from(panel.current?.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea') ?? []).filter(x => !x.hasAttribute('disabled')); if (e.shiftKey && document.activeElement === items[0]) { e.preventDefault(); items.at(-1)?.focus(); } else if (!e.shiftKey && document.activeElement === items.at(-1)) { e.preventDefault(); items[0]?.focus(); } } }}><header><h2>Your learning</h2><button ref={close} className="launch-icon" aria-label="Close learning overview" onClick={onClose}><SandIcon name="close"/></button></header>{children}</section></div>;
}
// Nov 16: the place (Yoma 4a), never the chavrusa's first words; a talk with no text open is "Your last conversation".
const titleOf = (c: ContinueInfo | null) => spellName(c ? (c.ref || c.heRef || 'Your last conversation') : 'Choose a sefer');
// Nov 29: an open book with a ribbon bookmark, in thin pencil lines, for the Continue card on a computer or tablet.
function BookSketch() {
  const leftLines = Array.from({ length: 9 }, (_, i) => 92 + i * 13);
  return (
    <svg className="launch-book" viewBox="0 0 320 230" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M38 196c40-14 82-14 122 4 40-18 82-18 122-4" strokeWidth="1.2" opacity=".55" />
      <path d="M30 186c44-16 88-14 130 6 42-20 86-22 130-6" strokeWidth="1.1" opacity=".4" />
      <path d="M40 60c40-18 82-16 120 8v124c-38-22-80-24-120-8z" strokeWidth="1.5" />
      <path d="M280 60c-40-18-82-16-120 8v124c38-22 80-24 120-8z" strokeWidth="1.5" />
      <path d="M46 66c36-14 74-12 108 8M274 66c-36-14-74-12-108 8" strokeWidth=".8" opacity=".5" />
      {leftLines.map((y, i) => <path key={`l${i}`} d={`M58 ${y - 6 - i * .4}c24-8 52-8 88 6`} strokeWidth=".9" opacity={i % 3 === 2 ? .35 : .6} />)}
      {leftLines.map((y, i) => <path key={`r${i}`} d={`M262 ${y - 6 - i * .4}c-24-8-52-8-88 6`} strokeWidth=".9" opacity={i % 4 === 3 ? .35 : .6} />)}
      <path d="M160 68v124" strokeWidth="1.3" />
      <path d="M200 52v78l9-9 9 9V48" className="launch-book-ribbon" strokeWidth="1.4" />
      <path d="M52 192l-6 8M86 186l-4 9M124 190l-3 8M196 190l3 8M236 186l4 9M270 192l6 8" strokeWidth=".7" opacity=".35" />
    </svg>
  );
}
export function SplitCanvasHome(p: LaunchHomeProps) {
  // Dec 1: everything kept on the phone is read at once, as Home is first drawn, so nothing appears a moment later and
  // pushes the card around (Home is only drawn in the browser, so reading the phone's storage here is safe).
  const [days] = useState(() => { try { return streak(); } catch { return 0; } });
  // Nov 30: away a day or more since the last place was opened: offer "Catch me up first".
  const awayNow = () => {
    try {
      const l = JSON.parse(localStorage.getItem('chavrusa_last') ?? 'null');
      const t = typeof l?.at === 'number' ? l.at : Date.parse(l?.at ?? '');
      return !!l && l.kind !== 'shnayim' && Number.isFinite(t) && Date.now() - t > 20 * 3600 * 1000;
    } catch { return false; }
  };
  const [away, setAway] = useState(awayNow);
  // Nov 30: on a picture, the card can be tucked down to just Continue, so the whole picture shows (kept on this device)
  const [tucked, setTucked] = useState(() => { try { return localStorage.getItem('chavrusa-home-tuck') === '1'; } catch { return false; } });
  const tuck = (v: boolean) => { setTucked(v); try { localStorage.setItem('chavrusa-home-tuck', v ? '1' : '0'); } catch { /* optional */ } };
  const firstRef = useRef(p.cont?.ref);
  useEffect(() => { if (p.cont?.ref !== firstRef.current) { firstRef.current = p.cont?.ref; setAway(awayNow()); } }, [p.cont?.ref]);
  // Back into the sugya (Nov 17): one invitation inside the Continue card, the best one there is: the question he left
  // himself, then a note of his own on that page, then a teaser for where he stopped (written by AI, and labeled so).
  // Dec 1: the invitation that came last time for this place is shown at once (kept on the phone); a new one that comes
  // after Home is showing is kept for next time instead of popping in and pushing the card down.
  type Invite = { label: string; text: string; own: boolean } | null;
  const contRef = p.cont?.ref ?? '', contLine = p.cont?.line ?? 0;
  const inviteKey = `chavrusa-invite:${contRef}:${contLine}`;
  const ownQ = (): Invite => (p.teasersOn && p.leftQ?.text ? { label: `You asked yourself · ${p.leftQ.ref.replace('Berakhot', 'Berachos')}, line ${p.leftQ.line}`, text: p.leftQ.text, own: true } : null);
  const keptInvite = (): Invite => {
    if (!p.teasersOn) return null;
    const q = ownQ(); if (q) return q;
    try { return JSON.parse(localStorage.getItem(inviteKey) ?? 'null'); } catch { return null; }
  };
  const [invite, setInviteNow] = useState<Invite>(keptInvite);
  const shownAt = useRef(Date.now());
  const setInvite = (v: Invite) => {
    try { if (v) localStorage.setItem(inviteKey, JSON.stringify(v)); } catch { /* optional */ }
    // in the first moment (before Home shows) it goes in; later only if a box is already there (no new box popping in)
    setInviteNow((cur) => (Date.now() - shownAt.current < 600 || (cur && v) ? v : cur));
  };
  const inviteFor = useRef(inviteKey);
  useEffect(() => {
    if (inviteFor.current !== inviteKey) { inviteFor.current = inviteKey; setInviteNow(keptInvite()); } // another place: its own kept one
    if (!p.teasersOn) { setInviteNow(null); return; } // the switch hides the whole box: your question, your note and the AI question
    if (p.leftQ?.text) { setInviteNow(ownQ()); return; }
    if (!contRef) return;
    let off = false;
    const base = contRef.replace(/:\d+(-\d+)?$/, '');
    (async () => {
      try {
        const n = await fetch(`/api/notes?ref=${encodeURIComponent(base)}`).then((r) => r.json());
        const mine = (n.notes ?? []).find((x: { text?: string }) => (x.text ?? '').trim().length > 3);
        if (mine && !off) { setInvite({ label: `Your note on line ${mine.n}`, text: String(mine.text).slice(0, 160), own: true }); return; }
        const t = await fetch(`/api/teasers?ref=${encodeURIComponent(base)}`).then((r) => r.json());
        const items: { line: number; kind: string; text: string }[] = t.items ?? [];
        const next = items.find((x) => x.kind === 'guess' && x.line >= contLine) ?? items.find((x) => x.line >= contLine);
        const text = next?.text || t.hook;
        if (text && !off) setInvite({ label: next?.kind === 'guess' ? 'What would you say?' : 'Something to think about', text, own: false });
      } catch { /* no invitation */ }
    })();
    return () => { off = true; };
  }, [p.leftQ?.text, p.leftQ?.ref, p.leftQ?.line, contRef, contLine, p.teasersOn]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className={`launch-home split-home no-pull${tucked ? ' tucked' : ''}`} aria-label="Claude split canvas Home">
      <header className="split-intro">
        <h1>Make time{' '}<br />to learn.</h1>
      </header>
      <div className="split-panels one">
        <section className="split-panel">
          <button className="launch-tuck" onClick={() => tuck(!tucked)} aria-label={tucked ? 'Show the whole card' : 'Tuck the card down, to see the picture'}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={tucked ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} /></svg>
          </button>
          <div className="split-words">
          <span className="launch-eyebrow">{p.cont ? 'Return to your learning' : 'Begin your learning'}</span>
          <h2 dir="auto">{titleOf(p.cont)}{p.cont?.ref && p.cont.line ? <span className="launch-line"> · line {p.cont.line}</span> : null}</h2>
          {p.cont?.ref && p.cont.line ? <span className="launch-line-sub">Line {p.cont.line}</span> : null}
          {p.cont && <p>Your place, ready when you are.</p>}
          {invite && <div className={`launch-invite ${invite.own ? 'own' : ''}`}>
            <span>{invite.label}{invite.own ? '' : ' · AI'}</span>
            <q dir="auto" className={/[\u0590-\u05FF]/.test(invite.text) && !/[A-Za-z]{4}/.test(invite.text) ? 'he' : undefined}>{invite.text}</q>
          </div>}
          <div className="launch-actions">
            <button className="launch-primary" onClick={p.cont ? p.onContinue : p.onLibrary}>
              {p.cont ? 'Continue' : 'Open the Library'} <SandIcon name="arrow" size={18} />
            </button>
            {/* Nov 29: on a computer or tablet, the two small ways in sit beside Continue (the learner's mockup) */}
            {p.cont && <button className="launch-outline" onClick={() => { startFive(p.fiveLen ?? 5); p.onContinue(); }}>Just {p.fiveLen ?? 5} min</button>}
            {/* Nov 30: back after a while (a day or more): a refresher of the sugya before going on */}
            {p.cont && away && <button className="launch-outline launch-catchup" onClick={() => { try { sessionStorage.setItem('chavrusa-catchup', String(Date.now())); } catch { /* optional */ } p.onContinue(); }}>🔁 Catch me up first</button>}
            {p.cont && <button className="launch-outline" onClick={() => { try { sessionStorage.setItem('chavrusa-oneline', '1'); } catch { /* optional */ } p.onContinue(); }}>One line</button>}
          </div>
          {/* Nov 29: every way in behind one button (Settings → Focus help → Ways in on Home) */}
          {p.start !== false && <MoodPicker cont={p.cont} onContinue={p.onContinue} onOpenAt={p.onOpenAt} onLibrary={p.onLibrary} fiveLen={p.fiveLen ?? 5} />}
          {days >= 2 && p.streakOn !== false && <span className="launch-streak">🔥 {days} days in a row</span>}
          </div>
          <BookSketch />
        </section>
      </div>
      {/* Nov 30: Voice call is the phone at the top of Home, Your learning is in Recents, the Learning guide in Settings and the ⋯ menu */}
    </main>
  );
}
export function ChatGPTHome(p: LaunchHomeProps) {
  const [tools, setTools] = useState(false);
  const [question, setQuestion] = useState('');
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState('');
  return <main className="launch-home cg-home no-pull" aria-label="ChatGPT style Home"><header className="cg-intro"><h1>What shall we learn?</h1></header>{p.start !== false && <MoodPicker cont={p.cont} onContinue={p.onContinue} onOpenAt={p.onOpenAt} onLibrary={p.onLibrary} fiveLen={p.fiveLen ?? 5} />}<form className="cg-home-composer" onSubmit={async e => { e.preventDefault(); const text = question.trim(); if (!text || opening || p.busy || !p.onAsk) return; setOpening(true); setError(''); try { await p.onAsk(text); } catch { setError('Could not open the conversation. Please try again.'); } finally { setOpening(false); } }}><label className="sr-only" htmlFor="home-question">Ask your chavrusa</label><textarea id="home-question" rows={2} value={question} onChange={e => setQuestion(e.target.value)} placeholder="Ask your chavrusa" disabled={opening || p.busy}/><div className="cg-home-tools"><button type="button" className="launch-icon cg-plus" aria-label="More learning tools" onClick={() => setTools(true)}>+</button><button type="button" className="cg-choose" onClick={p.onLibrary}><SandIcon name="book" size={17}/>Choose a sefer</button>{p.talkSupported && <button type="button" className="launch-icon cg-voice" onClick={p.onTalk} aria-label={p.talkOn ? 'Return to voice learning' : 'Start voice learning'}><SandIcon name="mic" size={20}/></button>}<button type="submit" className="cg-home-send" disabled={!question.trim() || opening || p.busy} aria-label="Send question"><SandIcon name="arrow" size={20}/></button></div>{p.busy && <p role="status" className="cg-home-wait">Your chavrusa is preparing a reply. Use Continue to return.</p>}{error && <p role="alert" className="cg-home-error">{error}</p>}</form><section className="cg-home-suggestions" aria-label="Learning shortcuts"><button onClick={p.cont ? p.onContinue : p.onLibrary}><SandIcon name="book" size={16}/>Read inside</button><button onClick={p.onReview ?? p.onContinue}><SandIcon name="review" size={16}/>Review</button><button onClick={p.onRecent}><SandIcon name="chat" size={16}/>Recent</button></section><button className="cg-home-return" onClick={p.cont ? p.onContinue : p.onLibrary}><span><small>{p.cont ? 'Continue where you left off' : 'Begin your learning'}</small><strong dir="auto">{titleOf(p.cont)}</strong></span><SandIcon name="arrow" size={19}/></button><footer className="cg-home-bottom"><p>AI can make mistakes. Check the sources.<br/>For halacha, ask your rav.</p><button onClick={p.onGuide}>Learning guide</button></footer>{tools && <Overview onClose={() => setTools(false)}><div className="launch-overview-actions"><button className="launch-primary" onClick={p.onLibrary}>Choose a sefer</button><button className="launch-primary" onClick={p.onThemes}>Look and fonts</button></div>{p.extras}</Overview>}</main>;
}
