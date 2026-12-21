'use client';
import Thinking from './Thinking';
import { useBackLayer } from '@/lib/back';
import { isExperience } from '@/lib/experiences';
import { PaperInkStudy } from './PaperInk';
import { GuidedLearningStudy } from './GuidedLearning';
import { SandTealStudy } from './SandTeal';
// The minimalist layouts (Settings → Look → Layout). They use the same learning, voice and Sefer underneath as the
// classic screen; only what's on screen changes. Three of them:
//   page     — the sefer is the home screen; the chavrusa's last words sit under it like a caption; one Talk button.
//   quiet    — the conversation, set like a page in a book, with lines of text appearing in it as quotes.
//   shtender — the text on top, the conversation below, one bar at the bottom.
import { cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement } from 'react';
import type { SourceData } from '@/lib/db';
import type { Settings } from '@/lib/config';
import { stripNikud, yeshivishEnglish, heShower } from '@/lib/hebrew';
import { AiNotes, LineIntro } from './AiNote';
import { useFlow, flowTags, MARK } from './useFlow';
import SayIt from './SayIt';
import { Formatted } from './Message';
import { useLineIntros, useOutline } from './useOutline';
import { BoldEn } from './BoldEn';
import { Interlinear, pairPhrases } from './Interlinear';
import AutoScroll from './AutoScroll';
import DafPage from './DafPage';
import MikraosPage from './MikraosPage';
import { amudOf } from '@/lib/daf';
import { Dibbur } from './Dibbur';

export type Layout = 'page' | 'quiet' | 'shtender' | 'dock';
type Msg = { kind: string; text: string };
type InlineComm = { main: string; line: number; title: string; ref: string; he: string[]; en: string[]; key: number } | null;

interface Props {
  discussionRequested?: boolean;
  onDiscussionOpened?: () => void;
  layout: Layout;
  settings: Settings;
  current: SourceData | null;
  items: Msg[];
  busy: boolean;
  status: string;
  input: string;
  setInput: (v: string) => void;
  send: (text: string) => void;
  talk: { supported: boolean; on: boolean; state: string; heard: string; toggle: () => void; resume: () => void; error?: string };
  pointAt: (src: SourceData, n: number) => void;
  learnThis?: (x: { label: string; he: string; en: string }) => void; // Mikraos Gedolos: learn a pasuk or comment chosen on the page
  inlineComm: InlineComm;
  onMenu: () => void;       // sessions
  onSettings: () => void;
  onSet?: (patch: Partial<Settings>) => void; // Nov 23: the Aa reading options in the study header save straight to settings
  onToggle?: (patch: Partial<Settings>) => void; // Quiet chat: the text's options (nikud, translation, steps, summaries) live in the ⋯ menu
  onLibrary: () => void;
  onSefer: () => void;      // the full Sefer (commentaries, next amud, everything)
  onNewSession: () => void;
  starters: { title: string; sub: string; he: string; prompt: string }[];
  sefer?: React.ReactNode;  // Quiet chat: the Sefer itself (text, commentaries, steps, summaries…), shown in its Text tab
  textTick?: number;        // changes when the Library or the Sefer is asked for: go to the Text tab
}

const MicIcon = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
);
const MenuIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 8h16M4 16h10" /></svg>
);
const DotsIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>
);
const Chevron = ({ dir }: { dir: 'left' | 'right' }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dir === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} /></svg>
);

function talkLabel(t: Props['talk'], busy: boolean, status: string, wakes = true): string {
  if (!t.on) return t.error ? t.error : busy ? (status || 'Thinking…') : '';
  if (t.state === 'paused') return wakes ? 'Paused · just speak to go on, or tap to end' : 'Paused · tap to resume';
  if (t.state === 'connecting') return 'Connecting…';
  if (t.state === 'thinking') return status || 'Looking inside…';
  if (t.state === 'speaking') return 'Speaking · just talk to interrupt';
  return t.heard ? `“${t.heard.slice(-80)}”` : 'Listening';
}

// The text itself: the place we're on stands out; tap any line to learn from there.
function TextView({ src, settings, pointAt, dimOthers, englishAll, inlineComm }: {
  src: SourceData; settings: Settings; pointAt: (s: SourceData, n: number) => void; dimOthers: boolean; englishAll: boolean; inlineComm: InlineComm;
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const showHe = heShower(settings);
  const focus = src.focus ?? 1;
  useEffect(() => {
    const t = window.setTimeout(() => box.current?.querySelector(`[data-n="${focus}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 80);
    return () => window.clearTimeout(t);
  }, [src.ref, focus]);
  const comm = /\s(on)\s/i.test(src.ref);
  const showEn = settings.display !== 'off';
  const lineAi = settings.lineAi ?? 'all'; // Nov 24: the ✦ on the lines: every line, the line he tapped, or none
  const outline = useOutline(src.ref, !!settings.outline && lineAi !== 'off');
  const lineIntros = useLineIntros(src.ref, settings.lineIntro !== false && !comm); // Dec 21: an Intro before every line, here too
  const line1 = Number(src.ref.match(/:(\d+)(?:-\d+)?$/)?.[1] ?? 1); // opened at a few lines: their own numbers
  const flow = useFlow(src.ref, !!settings.flowColors); // Nov 23: color the give and take, here too
  const sayOn = settings.sayIt !== false && lineAi !== 'off' && !/^Mine /.test(src.ref); // Nov 23: ✦ In my words?
  return (
    <div className={`min-text${/[\u0591-\u05AF]/.test(src.he.slice(0, 4).join(' ')) ? ' pointed' : ''}`} ref={box}>
      {src.he.map((line, i) => {
        const n = i + 1, on = n === focus;
        const aiHere = lineAi === 'all' || (lineAi === 'tap' && on), sayHere = sayOn && aiHere;
        const en = src.en[i] || (src.en.length ? '' : src.altEn?.[i] ?? '');
        const c = inlineComm && inlineComm.main === src.ref && inlineComm.line === n ? inlineComm : null;
        const pairs = settings.interlinear && showEn && en && (englishAll || on) ? pairPhrases(line, src.enB?.[i], en, settings.ilBy) : null;
        const fl = flow?.(n) ?? null;
        const marks = fl?.sents && pairs && settings.ilBy === 'sentence' && pairs.length === fl.sents.length
          ? fl.sents.map((x) => ({ tone: x.tone, tag: x.change ? `${MARK[x.tone]} ${x.kind}${x.who ? ` · ${x.who}` : ''}` : undefined }))
          : null;
        const tags = fl && !marks ? flowTags(fl) : [];
        return (
          <div key={i} data-n={n} className={`min-line ${on ? 'on' : ''} ${dimOthers && !on ? 'dim' : ''} ${fl && !marks ? `flow flow-${fl.tone}` : ''}`}>
            <LineIntro text={lineIntros.byLine[line1 + i]} />
            {aiHere && <AiNotes kind="move" texts={outline.byLine[n] ?? []} tap={settings.stepsMode === 'tap'} keepKey={`${src.ref}:${n}`} />}
            {tags.length > 0 && <div className="flow-tags">{tags.map((t, k) => <span key={k} className={`flow-tag t-${t.tone}`}>{t.text}</span>)}</div>}
            <button className={`min-he ${comm ? 'rashi' : ''}`} dir="rtl" onClick={() => pointAt(src, n)} aria-label={`Learn from line ${n}`}>
              {pairs ? <Interlinear pairs={pairs} heClass={comm ? 'rashi' : ''} show={showHe} marks={marks} /> : showHe(line)}
            </button>
            {pairs && sayHere && <div className="min-sayit"><SayIt shown={settings.sayMenu === 'open'} lineRef={`${src.ref}:${n}`} /></div>}
            {!pairs && showEn && en && (englishAll || on) && <p className="min-en">{src.enB?.[i] ? <BoldEn text={src.enB[i]} /> : yeshivishEnglish(en)}{sayHere && <SayIt shown={settings.sayMenu === 'open'} lineRef={`${src.ref}:${n}`} />}</p>}
            {c && (
              <div className="min-comm">
                <span className="min-comm-title">{c.title === 'Tosafot' ? 'Tosafos' : c.title}</span>
                {c.he.map((h, k) => <p key={k} className="rashi" dir="rtl"><Dibbur text={settings.nikud ? h : stripNikud(h)} /></p>)}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Thread({ items, busy, status, endRef }: { items: Msg[]; busy: boolean; status: string; endRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div className="min-thread">
      {items.some((it) => it.kind === 'assistant') && <div className="ai-note">AI makes mistakes. Check the text inside; for halacha, ask your rav.</div>}
      {items.map((it, i) => it.kind === 'user'
        ? <div key={i} className="min-me" dir="auto">{it.text}</div>
        : it.kind === 'assistant'
          ? <div key={i} className="min-them"><Formatted text={it.text} /></div>
          : <div key={i} className={it.kind === 'error' ? 'min-error' : 'min-event'}>{it.text}</div>)}
      {busy && <div className="min-event"><span className="swirl" aria-hidden="true" /><span className="dots"><span /><span /><span /></span>{status && status !== 'Thinking…' ? status : <Thinking />}</div>}
      <div ref={endRef} />
    </div>
  );
}

// Quiet chat's conversation: casual, in small pieces, the text included (each Hebrew line and its English on their
// own), nothing to click on.
function CasualThread({ items, busy, status, endRef }: { items: Msg[]; busy: boolean; status: string; endRef: React.RefObject<HTMLDivElement | null> }) {
  const pieces = (text: string) => {
    const out: { kind: 'he' | 'en' | 'say'; text: string }[] = [];
    for (const chunk of text.replace(/\[\[\/?say\]\]/gi, '').split(/\n{2,}/)) {
      const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
      if (!lines.length) continue;
      if (lines.every((l) => l.startsWith('>'))) {
        for (const l of lines) { const t = l.replace(/^>\s?/, '').trim(); if (t) out.push({ kind: /[\u05D0-\u05EA]/.test(t) ? 'he' : 'en', text: t.replace(/^"|"$/g, '') }); }
      } else if (/^\*[^*].*\*$/.test(lines.join(' ')) && /translation/i.test(chunk)) {
        continue; // "Translation: …" notes: not needed here
      } else out.push({ kind: 'say', text: lines.join('\n') });
    }
    return out;
  };
  return (
    <div className="min-thread casual">
      {items.map((it, i) => it.kind === 'user'
        ? <div key={i} className="min-me" dir="auto">{it.text}</div>
        : it.kind === 'assistant'
          ? <div key={i} className="min-them-group">{pieces(it.text).map((pc, k) => pc.kind === 'he'
              ? <p key={k} className="c-he" dir="rtl">{pc.text}</p>
              : pc.kind === 'en' ? <p key={k} className="c-en">{pc.text}</p>
              : <div key={k} className="c-say"><Formatted text={pc.text} /></div>)}</div>
          : it.kind === 'error' ? <div key={i} className="min-error">{it.text}</div> : null)}
      {busy && <div className="min-event"><span className="swirl" aria-hidden="true" /><span className="dots"><span /><span /><span /></span>{status && status !== 'Thinking…' ? status : <Thinking />}</div>}
      <div ref={endRef} />
    </div>
  );
}

export default function Minimal(p: Props) {
  const experience = isExperience(p.settings.theme);
  const workspaceEnd = useRef<HTMLDivElement | null>(null);
  const workspaceScroll = useRef<HTMLDivElement | null>(null);
  const [menu, setMenu] = useState(false);
  const [dafOpen, setDafOpen] = useState(false);
  const [mgOpen, setMgOpen] = useState(false); // Mikraos Gedolos: the printed-Chumash page of this perek
  const [sheet, setSheet] = useState(false);     // page: the conversation pulled up
  const [typing, setTyping] = useState(false);   // shtender: show the box for typing
  const [full, setFullState] = useState(false); // quiet chat: just the text, with exit and Talk at the bottom right
  useEffect(() => { try { if (localStorage.getItem('quiet-full') === '1') setFullState(true); } catch {} }, []);
  const setFull = (v: boolean) => { setFullState(v); try { localStorage.setItem('quiet-full', v ? '1' : '0'); } catch {} };
  const [tab, setTab] = useState<'text' | 'talk'>('text'); // quiet chat: the text, or the conversation (from the ⋯ menu)
  useEffect(() => {
    if (!experience) return;
    const revealLatest = () => {
      const pane = workspaceScroll.current; if (!pane || !pane.clientHeight) return;
      const answers = pane.querySelectorAll('.min-them, .min-them-group');
      const a = answers[answers.length - 1] as HTMLElement | undefined;
      const last = p.items[p.items.length - 1];
      const q = a?.previousElementSibling as HTMLElement | null | undefined;
      const t = q?.classList.contains('min-me') ? q : a;
      if (last?.kind === 'assistant' && t) pane.scrollTop = t.getBoundingClientRect().top - pane.getBoundingClientRect().top + pane.scrollTop - 90; // the question, with the end of what came before above it
      else pane.scrollTop = pane.scrollHeight;
    };
    revealLatest();
    window.addEventListener('resize', revealLatest);
    return () => window.removeEventListener('resize', revealLatest);
  }, [experience, tab, p.settings.theme, p.items.length, p.busy, p.textTick]);
  // The Library or the Sefer was asked for, or a new place opened: show the text.
  useEffect(() => { if (p.textTick) setTab('text'); }, [p.textTick]);
  useEffect(() => { if (p.discussionRequested) { setTab('talk'); p.onDiscussionOpened?.(); } }, [p.discussionRequested, p.onDiscussionOpened]);
  // Quiet chat: the daf counter (in the bottom row) only shows with the text, not over the conversation or the keyboard.
  useEffect(() => {
    document.body.toggleAttribute('data-hide-daf', p.layout === 'quiet' && (tab !== 'text' || typing));
    return () => document.body.removeAttribute('data-hide-daf');
  }, [p.layout, tab, typing]);
  // Full screen: the whole page scrolls, so on the iPhone the words slide up under the top edge and fade.
  const fullOn = !experience && full && p.layout === 'quiet' && tab === 'text';
  useEffect(() => {
    document.body.toggleAttribute('data-full', fullOn);
    return () => document.body.removeAttribute('data-full');
  }, [fullOn]);
  // The other new looks (Midnight Sefer, Beis Medrash, Editorial, Living Page, Study Workspace): a double tap on the text
  // shows just the text too (Nov 13); again, ⤡, Esc or Back to return. Their layout stays; only the extras hide.
  const xFull = experience && p.layout === 'quiet' && full && tab === 'text' && !!p.sefer;
  useEffect(() => {
    document.documentElement.toggleAttribute('data-xfull', xFull);
    return () => document.documentElement.removeAttribute('data-xfull');
  }, [xFull]);
  useBackLayer(xFull, () => setFull(false));
  useEffect(() => {
    if (!xFull) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [xFull]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sand and Teal: a double tap on the text (or ⋯ → Full screen) shows just the text; again, ⤡, Esc or Back to return.
  const [stFullOn, setStFull] = useState(false);
  const stFull = (p.settings.theme === 'sand-teal' || p.settings.theme === 'clay' || p.settings.theme === 'chatgpt') && stFullOn && tab === 'text' && !!p.sefer;
  useEffect(() => {
    document.documentElement.toggleAttribute('data-st-full', stFull);
    return () => document.documentElement.removeAttribute('data-st-full');
  }, [stFull]);
  // Guided Learning uses the same Sefer double-tap gesture as the other reading experiences.
  const [glFullOn, setGlFull] = useState(false);
  const glFull = p.settings.theme === 'guided-learning' && glFullOn && tab === 'text' && !!p.sefer;
  useEffect(() => {
    document.documentElement.toggleAttribute('data-guided-full', glFull);
    return () => document.documentElement.removeAttribute('data-guided-full');
  }, [glFull]);
  const [paperFullOn, setPaperFull] = useState(false);
  const paperFull = p.settings.theme === 'paper-ink' && paperFullOn && tab === 'text' && !!p.sefer;
  useEffect(() => {
    document.documentElement.toggleAttribute('data-paper-full', paperFull);
    return () => document.documentElement.removeAttribute('data-paper-full');
  }, [paperFull]);
  const endRef = useRef<HTMLDivElement | null>(null);
  // Nov 18: an answer from the AI is shown from its beginning (its first line at the top), never scrolled to its end;
  // your own message and the "thinking" dots still bring the end into view.
  useEffect(() => {
    const last = p.items[p.items.length - 1];
    const answers = endRef.current?.parentElement?.querySelectorAll('.min-them, .min-them-group');
    const a = answers?.[answers.length - 1] as HTMLElement | undefined;
    const q = a?.previousElementSibling as HTMLElement | null | undefined; // your question and the end of what came before stay in view
    if (last?.kind === 'assistant' && a) (q?.classList.contains('min-me') ? q : a).scrollIntoView({ block: 'start' });
    else endRef.current?.scrollIntoView({ block: 'end' });
  }, [p.items.length, p.busy, sheet, typing, tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastSaid = [...p.items].reverse().find((x) => x.kind === 'assistant')?.text ?? '';
  const caption = lastSaid.replace(/^\s*>.*$/gm, '').replace(/\*\*|__|`|\[\[\/?say\]\]/g, '').replace(/\s+/g, ' ').trim();
  const src = p.current;
  const label = talkLabel(p.talk, p.busy, p.status, p.settings?.liveWake !== false);
  const labelErr = !p.talk.on && !!p.talk.error;
  // Paused (log of Nov 6, 10:03 AM: Saver paused the call, and tapping to turn it off resumed it instead): when the
  // call wakes up by itself when he speaks, a tap ends it; only with that off does a tap resume.
  const wakes = p.settings?.liveWake !== false;
  const onTalk = () => (p.talk.on && p.talk.state === 'paused' && !wakes ? p.talk.resume() : p.talk.toggle());
  // Next / back: in a call, move to the line (the voice reads it); otherwise ask the chavrusa (free).
  const step = (d: 1 | -1) => {
    if (src && p.talk.on) { const n = Math.min(Math.max((src.focus ?? 1) + d, 1), src.he.length); p.pointAt(src, n); return; }
    p.send(d === 1 ? 'next' : 'back');
  };
  // A typed question over the text (quiet view) opens a small reply panel: the question, "Thinking…", then the answer
  // or the error, so it is always clear that it was heard and what came back (review, Nov 11).
  const [reply, setReply] = useState<number | null>(null); // where the typed turn starts in the conversation
  const submit = () => { if (p.input.trim() && !p.busy) { setReply(p.items.length); p.send(p.input); } };

  const header = (
    <header className="min-head">
      <button className="min-icon" onClick={p.onMenu} aria-label="Sessions"><MenuIcon /></button>
      {p.layout === 'quiet'
        ? <span className="min-brand">חברותא</span>
        : <button className="min-place" onClick={p.onSefer} aria-label="Open the full Sefer">
            <span className="he">{src?.heRef ?? 'חברותא'}</span>
            <small>{src?.ref ?? 'Your learning partner'}</small>
          </button>}
      {p.layout === 'quiet' && src
        ? <button className="min-pill" onClick={p.onSefer} aria-label="Open the full Sefer"><span className="he">{src.heRef}</span></button>
        : <button className="min-icon" onClick={() => setMenu((v) => !v)} aria-label="More" aria-expanded={menu}><DotsIcon /></button>}
      {p.layout === 'quiet' && src && <button className="min-icon" onClick={() => setMenu((v) => !v)} aria-label="More" aria-expanded={menu}><DotsIcon /></button>}
      {mgOpen && src && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|I Samuel|II Samuel|I Kings|II Kings|Isaiah|Jeremiah|Ezekiel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Psalms|Proverbs|Job|Song of Songs|Ruth|Lamentations|Ecclesiastes|Esther|Daniel|Ezra|Nehemiah|I Chronicles|II Chronicles) \d/.test(src.ref) && (
        <MikraosPage startRef={src.ref.replace(/:.*$/, '')} startPasuk={src.focus ?? (Number(src.ref.match(/:(\d+)/)?.[1] ?? 1))} onClose={() => setMgOpen(false)} status={label} settings={p.settings} onChange={(x) => p.onToggle?.(x)} onLearn={p.learnThis}
          talk={p.talk.supported ? <button className={`min-round ${p.talk.on ? 'live' : ''}`} onClick={onTalk} aria-label={p.talk.on ? (p.talk.state === 'paused' && p.settings?.liveWake === false ? 'Resume the call' : 'End the call') : 'Talk'}><MicIcon size={20} /></button> : null} />
      )}
      {dafOpen && src && amudOf(src.ref) && (
        <DafPage start={amudOf(src.ref)!} onClose={() => setDafOpen(false)} status={label}
          talk={p.talk.supported ? <button className={`min-round ${p.talk.on ? 'live' : ''}`} onClick={onTalk} aria-label={p.talk.on ? (p.talk.state === 'paused' && p.settings?.liveWake === false ? 'Resume the call' : 'End the call') : 'Talk'}><MicIcon size={20} /></button> : null} />
      )}
      {menu && <div className="min-menu-scrim" onClick={() => setMenu(false)} onTouchStart={() => setMenu(false)} aria-hidden="true" />}
      {menu && (
        <div className="min-menu" role="menu">
          {p.layout === 'quiet' ? (
            <>
              <button role="menuitem" onClick={() => { setMenu(false); setTab('text'); setFull(true); }}>Full screen <span className="min-check">double-tap</span></button>
              <button role="menuitem" onClick={() => { setMenu(false); p.onSettings(); }}>Settings</button>
              {src && amudOf(src.ref) && <button role="menuitem" onClick={() => { setMenu(false); setDafOpen(true); }}>Tzuras hadaf <span className="min-check">the printed page</span></button>}
              {src && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|I Samuel|II Samuel|I Kings|II Kings|Isaiah|Jeremiah|Ezekiel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Psalms|Proverbs|Job|Song of Songs|Ruth|Lamentations|Ecclesiastes|Esther|Daniel|Ezra|Nehemiah|I Chronicles|II Chronicles) \d/.test(src.ref) && <button role="menuitem" onClick={() => { setMenu(false); setMgOpen(true); }}>Mikraos Gedolos <span className="min-check">the printed page</span></button>}
              {src && <button role="menuitem" onClick={() => { setMenu(false); p.send('Give me the big picture.'); }}>Big picture <span className="min-check">{p.talk.on ? 'or just say it' : 'where we are'}</span></button>}
              <span className="min-menu-rule" />
              <button role="menuitem" onClick={() => { setMenu(false); p.onLibrary(); }}>Library</button>
            </>
          ) : (
            <>
              <button role="menuitem" onClick={() => { setMenu(false); p.onLibrary(); }}>Library</button>
              <button role="menuitem" onClick={() => { setMenu(false); p.onSefer(); }}>The full Sefer (commentaries, next amud)</button>
            </>
          )}
          {p.onToggle && (
            <>
              <button role="menuitemcheckbox" aria-checked={p.settings.seferEnglish !== false} onClick={() => p.onToggle!({ seferEnglish: p.settings.seferEnglish === false })}>Translation <span className="min-check">{p.settings.seferEnglish !== false ? 'on' : 'off'}</span></button>
              <button role="menuitemcheckbox" aria-checked={!!p.settings.nikud} onClick={() => p.onToggle!({ nikud: !p.settings.nikud })}>Nikud <span className="min-check">{p.settings.nikud ? 'on' : 'off'}</span></button>
              {src && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) \d/.test(src.ref) && <button role="menuitemcheckbox" aria-checked={!!p.settings.onkelos} onClick={() => p.onToggle!({ onkelos: !p.settings.onkelos })}>Onkelos <span className="min-check">{p.settings.onkelos ? 'on' : 'off'}</span></button>}
              <button role="menuitemcheckbox" aria-checked={!!p.settings.autoComms} onClick={() => p.onToggle!({ autoComms: !p.settings.autoComms })}>Show commentaries <span className="min-check">{p.settings.autoComms ? 'on' : 'off'}</span></button>
              <button onClick={() => p.onToggle!({ voiceReads: (p.settings.voiceReads ?? 'all') === 'all' ? 'english' : p.settings.voiceReads === 'english' ? 'gist' : 'all' })}>Chavrusa reads <span className="min-check">{(p.settings.voiceReads ?? 'all') === 'all' ? 'all' : p.settings.voiceReads === 'english' ? 'English' : 'gist'}</span></button>
              <button role="menuitemcheckbox" aria-checked={!!p.settings.autoRashi} onClick={() => p.onToggle!({ autoRashi: !p.settings.autoRashi })}>Rashi on every line <span className="min-check">{p.settings.autoRashi ? 'on' : 'off'}</span></button>
              <button role="menuitemcheckbox" aria-checked={!!p.settings.autoTosfos} onClick={() => p.onToggle!({ autoTosfos: !p.settings.autoTosfos })}>Tosafos on every line <span className="min-check">{p.settings.autoTosfos ? 'on' : 'off'}</span></button>
              <button role="menuitemcheckbox" aria-checked={!!p.settings.lineRules} onClick={() => p.onToggle!({ lineRules: !p.settings.lineRules })}>Lines between lines <span className="min-check">{p.settings.lineRules ? 'on' : 'off'}</span></button>
              <button role="menuitemcheckbox" aria-checked={p.settings.amudIntro !== false} onClick={() => p.onToggle!({ amudIntro: p.settings.amudIntro === false })}>Amud intro <span className="min-check">{p.settings.amudIntro !== false ? 'on' : 'off'}</span></button>
              <button role="menuitemcheckbox" aria-checked={p.settings.lineIntro !== false} onClick={() => p.onToggle!({ lineIntro: p.settings.lineIntro === false })}>Intro before each line <span className="min-check">{p.settings.lineIntro !== false ? 'on' : 'off'}</span></button>
              <button role="menuitemcheckbox" aria-checked={!!p.settings.outline} onClick={() => p.onToggle!({ outline: !p.settings.outline })}>Steps <span className="min-check">{p.settings.outline ? 'on' : 'off'}</span></button>
              <button role="menuitemcheckbox" aria-checked={!!p.settings.commSummary} onClick={() => p.onToggle!({ commSummary: !p.settings.commSummary })}>Commentary summaries <span className="min-check">{p.settings.commSummary ? 'on' : 'off'}</span></button>
              <span className="min-menu-rule" />
            </>
          )}
          <button role="menuitem" onClick={() => { setMenu(false); p.onNewSession(); }}>New session</button>
          {p.layout !== 'quiet' && <button role="menuitem" onClick={() => { setMenu(false); p.onSettings(); }}>Settings</button>}
          <a role="menuitem" href="/guide">How we learn</a>
        </div>
      )}
    </header>
  );

  const composer = (autoFocus = false) => (
    <form className="min-compose" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label htmlFor="min-ask" className="sr-only">Your answer or question</label>
      <input id="min-ask" value={p.input} onChange={(e) => p.setInput(e.target.value)} placeholder="Answer, or ask…" dir="auto" autoFocus={autoFocus} />
      {p.input.trim()
        ? <button type="submit" className="min-round" aria-label="Send" disabled={p.busy}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
          </button>
        : p.talk.supported && <button type="button" className={`min-round ${p.talk.on ? 'live' : ''}`} onClick={onTalk} aria-label={p.talk.on ? 'End the call' : 'Talk'}><MicIcon size={20} /></button>}
    </form>
  );

  const welcome = (
    <div className="min-welcome">
      <h1 className="he">שלום</h1>
      <p>What shall we learn?</p>
      <div className="min-starters">
        <button onClick={p.onLibrary}><span>Browse the library</span><i className="he">ספרייה</i></button>
        {p.starters.filter((s) => s.prompt).map((s) => (
          <button key={s.title} onClick={() => p.send(s.prompt)}><span>{s.title}</span><i className="he">{s.he}</i></button>
        ))}
      </div>
    </div>
  );

  if (p.settings.theme === 'paper-ink') return <>
    <PaperInkStudy full={paperFull} setFull={setPaperFull} refText={src?.ref} heRef={src?.heRef} sefer={p.sefer && isValidElement(p.sefer) ? cloneElement(p.sefer as ReactElement<{ onDoubleTap?: () => void }>, { onDoubleTap: () => setPaperFull(v => !v) }) : p.sefer} items={p.items} busy={p.busy} status={p.status} input={p.input} setInput={p.setInput} send={p.send} settings={p.settings} onToggle={p.onToggle} talk={p.talk} view={tab} setView={setTab} onHome={p.onMenu} onSettings={p.onSettings} onLibrary={p.onLibrary} onNewSession={p.onNewSession} onReview={() => window.dispatchEvent(new Event('sand-review'))} onPrinted={() => { if (src && amudOf(src.ref)) setDafOpen(true); else if (src && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|I Samuel|II Samuel|I Kings|II Kings|Isaiah|Jeremiah|Ezekiel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Psalms|Proverbs|Job|Song of Songs|Ruth|Lamentations|Ecclesiastes|Esther|Daniel|Ezra|Nehemiah|I Chronicles|II Chronicles) \d/.test(src.ref)) setMgOpen(true); else p.onSefer(); }}/>
    {dafOpen && src && amudOf(src.ref) && <DafPage start={amudOf(src.ref)!} onClose={() => setDafOpen(false)} status={label}/>}
    {mgOpen && src && <MikraosPage startRef={src.ref.replace(/:.*$/, '')} startPasuk={src.focus ?? 1} onClose={() => setMgOpen(false)} status={label} settings={p.settings} onChange={x=>p.onToggle?.(x)} onLearn={p.learnThis}/>}
  </>;

  if (p.settings.theme === 'guided-learning') return <>
    <GuidedLearningStudy full={glFull} setFull={setGlFull} refText={src?.ref} heRef={src?.heRef} sefer={p.sefer && isValidElement(p.sefer) ? cloneElement(p.sefer as ReactElement<{ onDoubleTap?: () => void }>, { onDoubleTap: () => setGlFull(v => !v) }) : p.sefer} items={p.items} busy={p.busy} status={p.status} input={p.input} setInput={p.setInput} send={p.send} settings={p.settings} onToggle={p.onToggle} talk={p.talk} view={tab} setView={setTab} onHome={p.onMenu} onSettings={p.onSettings} onLibrary={p.onLibrary} onNewSession={p.onNewSession} onReview={() => window.dispatchEvent(new Event('sand-review'))} onPrinted={() => { if (src && amudOf(src.ref)) setDafOpen(true); else if (src && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|I Samuel|II Samuel|I Kings|II Kings|Isaiah|Jeremiah|Ezekiel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Psalms|Proverbs|Job|Song of Songs|Ruth|Lamentations|Ecclesiastes|Esther|Daniel|Ezra|Nehemiah|I Chronicles|II Chronicles) \d/.test(src.ref)) setMgOpen(true); else p.onSefer(); }}/>
    {dafOpen && src && amudOf(src.ref) && <DafPage start={amudOf(src.ref)!} onClose={() => setDafOpen(false)} status={label}/>}
    {mgOpen && src && <MikraosPage startRef={src.ref.replace(/:.*$/, '')} startPasuk={src.focus ?? 1} onClose={() => setMgOpen(false)} status={label} settings={p.settings} onChange={x=>p.onToggle?.(x)} onLearn={p.learnThis}/>}
  </>;

  // Nov 15: the Claude and ChatGPT looks learn on the Sand and teal screen too (in their own colors; app/st-shared.css)
  if (p.settings.theme === 'sand-teal' || p.settings.theme === 'clay' || p.settings.theme === 'chatgpt') return <>
    <SandTealStudy full={stFull} setFull={setStFull} refText={src?.ref} heRef={src?.heRef} sefer={p.sefer && isValidElement(p.sefer) ? cloneElement(p.sefer as ReactElement<{ onDoubleTap?: () => void; docScroll?: boolean }>, { onDoubleTap: () => setStFull((v) => !v), docScroll: stFull && p.settings.theme !== 'sand-teal' }) : p.sefer} items={p.items} busy={p.busy} status={p.status} input={p.input} setInput={p.setInput} send={p.send} settings={p.settings} onToggle={p.onToggle} onSet={p.onSet} talk={p.talk} view={tab} setView={setTab} onHome={p.onMenu} onSettings={p.onSettings} onLibrary={p.onLibrary} onNewSession={p.onNewSession} onReview={() => window.dispatchEvent(new Event('sand-review'))} onPrinted={() => { if (src && amudOf(src.ref)) setDafOpen(true); else if (src && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|I Samuel|II Samuel|I Kings|II Kings|Isaiah|Jeremiah|Ezekiel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Psalms|Proverbs|Job|Song of Songs|Ruth|Lamentations|Ecclesiastes|Esther|Daniel|Ezra|Nehemiah|I Chronicles|II Chronicles) \d/.test(src.ref)) setMgOpen(true); else p.onSefer(); }}/>
    {dafOpen && src && amudOf(src.ref) && <DafPage start={amudOf(src.ref)!} onClose={() => setDafOpen(false)} status={label}/>}
    {mgOpen && src && <MikraosPage startRef={src.ref.replace(/:.*$/, '')} startPasuk={src.focus ?? 1} onClose={() => setMgOpen(false)} status={label} settings={p.settings} onChange={x=>p.onToggle?.(x)} onLearn={p.learnThis}/>}
  </>;

  // ---------- The dock under the Sefer (Sefer only): the last words, a box, and the conversation when pulled up ----------
  if (p.layout === 'dock') {
    return (
      <div className="min-dock">
        {(caption || label) && (
          <button className="min-caption" onClick={() => setSheet(true)} aria-label="Show the conversation">
            <span className="min-grip" aria-hidden="true" />
            {label && <span className={`min-status inline ${labelErr ? 'err' : ''}`}>{label}</span>}
            {caption && <span className="min-caption-text">{caption.length > 200 ? `${caption.slice(0, 200).replace(/\s+\S*$/, '')}…` : caption}</span>}
          </button>
        )}
        {composer()}
        {sheet && (
          <>
            <div className="min-scrim" onClick={() => setSheet(false)} />
            <section className="min-sheet" aria-label="Conversation">
              <button className="min-grip-btn" onClick={() => setSheet(false)} aria-label="Back to the text"><span className="min-grip" /></button>
              <Thread items={p.items} busy={p.busy} status={p.status} endRef={endRef} />
              {composer(true)}
            </section>
          </>
        )}
      </div>
    );
  }

  // ---------- A · The page ----------
  if (p.layout === 'page') {
    return (
      <div className="min min-page">
        {header}
        <div className="min-rule" />
        <main className="min-body">
          {src ? <TextView src={src} settings={p.settings} pointAt={p.pointAt} dimOthers englishAll={false} inlineComm={p.inlineComm} /> : welcome}
        </main>
        {(caption || p.items.length > 0) && (
          <button className="min-caption" onClick={() => setSheet(true)} aria-label="Show the conversation">
            <span className="min-grip" aria-hidden="true" />
            {caption && <span className="min-caption-text">{caption.length > 230 ? `${caption.slice(0, 230).replace(/\s+\S*$/, '')}…` : caption}</span>}
          </button>
        )}
        <footer className="min-controls">
          <button className="min-step" onClick={() => step(1)} aria-label="Next line" disabled={!src}><Chevron dir="left" /></button>
          {p.talk.supported && <button className={`min-talk ${p.talk.on ? 'live' : ''}`} onClick={onTalk} aria-label={p.talk.on ? 'End the call' : 'Talk'}><MicIcon size={26} /></button>}
          <button className="min-step" onClick={() => step(-1)} aria-label="Previous line" disabled={!src}><Chevron dir="right" /></button>
        </footer>
        <div className={`min-status ${labelErr ? 'err' : ''}`}>{label || (p.talk.on ? '' : 'Tap to talk · or swipe up to type')}</div>
        {sheet && (
          <>
            <div className="min-scrim" onClick={() => setSheet(false)} />
            <section className="min-sheet" aria-label="Conversation">
              <button className="min-grip-btn" onClick={() => setSheet(false)} aria-label="Back to the text"><span className="min-grip" /></button>
              <Thread items={p.items} busy={p.busy} status={p.status} endRef={endRef} />
              {composer(true)}
            </section>
          </>
        )}
      </div>
    );
  }

  // ---------- B · Quiet chat ----------
  if (p.layout === 'quiet') {
    // The text (with the chavrusa's last words under it), or — from the ⋯ menu — the conversation, casual, text included.
    const hasText = !!p.sefer && (!!src || (p.textTick ?? 0) > 0);
    const showText = hasText && tab === 'text';
    const isFull = full && showText && !experience;
    const keyboard = (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></svg>
    );
    // One low row: a small keyboard, the four small buttons (only with the text), and a small round Talk on the right.
    const bottom = typing && !isFull ? (
      <div className="min-typing">
        {composer(true)}
        <button className="min-icon" onClick={() => setTyping(false)} aria-label="Close the keyboard">✕</button>
      </div>
    ) : (
      <footer className="min-row">
        <button className="min-icon" onClick={() => setTyping(true)} aria-label="Type instead" style={isFull ? { visibility: 'hidden' } : undefined}>{keyboard}</button>
        <div className="min-row-chips" />
        {showText && src && <AutoScroll />}
        {p.talk.supported && (
          <button className={`min-round small ${p.talk.on ? 'live' : ''}`} onClick={onTalk} aria-label={p.talk.on ? (p.talk.state === 'paused' && p.settings?.liveWake === false ? 'Resume the call' : 'End the call') : 'Talk'}>
            <MicIcon size={18} />
          </button>
        )}
        {xFull && <button className="min-icon x-exit" onClick={() => setFull(false)} aria-label="Exit full screen">⤡</button>}
      </footer>
    );
    const sefer = p.sefer && isValidElement(p.sefer)
      ? cloneElement(p.sefer as ReactElement<{ onDoubleTap?: () => void; docScroll?: boolean }>, { onDoubleTap: () => setFull(!full), docScroll: isFull })
      : p.sefer;
    const turn = reply !== null ? p.items.slice(reply) : [];
    const replyPanel = showText && reply !== null ? (
      <section className="min-reply" aria-label="Your question and the answer" aria-live="polite">
        <div className="min-reply-head">
          <button className="linklike" onClick={() => { setReply(null); setTab('talk'); }}>The whole conversation</button>
          <button className="min-icon" onClick={() => setReply(null)} aria-label="Close the answer">✕</button>
        </div>
        <div className="min-reply-body">
          {turn.some((it) => it.kind === 'assistant') && <div className="ai-note left">AI makes mistakes. Check the text inside; for halacha, ask your rav.</div>}
          {turn.map((it, i) => it.kind === 'user'
            ? <div key={i} className="min-me" dir="auto">{it.text}</div>
            : it.kind === 'assistant'
              ? <div key={i} className="min-them"><Formatted text={it.text} /></div>
              : it.kind === 'error' ? <div key={i} className="min-error">{it.text} <button className="linklike" onClick={() => { const q = [...turn].reverse().find((x) => x.kind === 'user'); if (q && !p.busy) { setReply(p.items.length); p.send(q.text); } }}>Try again</button></div> : null)}
          {p.busy && <div className="min-event"><span className="swirl" aria-hidden="true" /><span className="dots"><span /><span /><span /></span>{p.status && p.status !== 'Thinking…' ? p.status : <Thinking />}</div>}
          {!p.busy && turn.length > 0 && !turn.some((it) => it.kind === 'assistant' || it.kind === 'error') && <div className="min-event">The answer was spoken. Ask again to see it in writing.</div>}
        </div>
      </section>
    ) : null;
    return (
      <div className={`min min-quiet ${isFull ? 'full' : ''} ${experience ? `experience-learning ${showText ? 'experience-text' : 'experience-chat'}` : ''}`}>
        {isFull ? null : header}
        {experience && <div className="experience-studybar"><span>{src?.ref || 'Your learning session'}</span><div role="group" aria-label="Learning view"><button aria-pressed={showText} onClick={() => { setTab('text'); if (!hasText) p.onLibrary(); }}>Read</button><button aria-pressed={!showText} onClick={() => setTab('talk')}>Discuss</button></div></div>}
        {p.sefer && <div className="min-sefer" style={showText ? undefined : { display: 'none' }}>{sefer}</div>}
        {!showText && (
          <main className="min-body">
            {p.items.length === 0 ? welcome : <CasualThread items={p.items} busy={p.busy} status={p.status} endRef={endRef} />}
          </main>
        )}
        {/* No words above the bottom row over the text — no caption, no status line. */}
        {!showText && label && <div className={`min-status slim ${labelErr ? 'err' : ''}`}>{label}</div>}
        {replyPanel}
        {experience && showText && <aside className="experience-conversation" aria-label="Chavrusa conversation"><header><span>Your chavrusa</span><small>{src?.ref}</small></header><div className="experience-conversation-scroll" ref={workspaceScroll}>{p.items.length ? <Thread items={p.items} busy={p.busy} status={p.status} endRef={workspaceEnd} /> : <p className="muted">Ask about the passage, work through a question, or learn aloud.</p>}</div><form onSubmit={(e) => { e.preventDefault(); submit(); }}><label className="sr-only" htmlFor="workspace-question">Ask your chavrusa</label><textarea id="workspace-question" rows={2} value={p.input} onChange={(e) => p.setInput(e.target.value)} placeholder="Ask about this passage…" /><button className="btn primary" disabled={p.busy || !p.input.trim()}>Send</button></form></aside>}
        {bottom}
      </div>
    );
  }

  // ---------- C · Shtender ----------
  return (
    <div className="min min-shtender">
      <section className="min-top" aria-label="The text">
        <div className="min-top-head">
          <button className="min-place left" onClick={p.onSefer} aria-label="Open the full Sefer">
            <span className="he">{src?.heRef ?? 'חברותא'}</span>
            <small>{src ? `${src.ref}${src.focus ? ` · line ${src.focus}` : ''}` : 'Your learning partner'}</small>
          </button>
          <button className="min-icon" onClick={() => setMenu((v) => !v)} aria-label="More" aria-expanded={menu}><DotsIcon /></button>
          {menu && <div className="min-menu-scrim" onClick={() => setMenu(false)} onTouchStart={() => setMenu(false)} aria-hidden="true" />}
          {menu && (
            <div className="min-menu" role="menu">
              <button role="menuitem" onClick={() => { setMenu(false); p.onLibrary(); }}>Library</button>
              <button role="menuitem" onClick={() => { setMenu(false); p.onSefer(); }}>The full Sefer (commentaries, next amud)</button>
              <button role="menuitem" onClick={() => { setMenu(false); p.onNewSession(); }}>New session</button>
              <button role="menuitem" onClick={() => { setMenu(false); p.onSettings(); }}>Settings</button>
              <a role="menuitem" href="/guide">How we learn</a>
            </div>
          )}
        </div>
        {src ? <TextView src={src} settings={p.settings} pointAt={p.pointAt} dimOthers={false} englishAll={p.settings.seferEnglish !== false} inlineComm={p.inlineComm} /> : welcome}
        {src && (
          <div className="min-chips tight">
            <button className="he" onClick={() => p.send("let's see the Rashi")}>רש״י</button>
            <button className="he" onClick={() => p.send("let's see the Tosafos")}>תוספות</button>
            <button onClick={() => step(1)}>Next ‹</button>
          </div>
        )}
      </section>
      <section className="min-bottom" aria-label="Conversation">
        <Thread items={p.items.slice(-12)} busy={p.busy} status={p.status} endRef={endRef} />
      </section>
      {typing ? composer(true) : (
        <footer className="min-bar">
          <button className="min-icon" onClick={p.onMenu} aria-label="Sessions"><MenuIcon /></button>
          {p.talk.supported && (
            <button className={`min-talk-pill ${p.talk.on ? 'live' : ''}`} onClick={onTalk}>
              <MicIcon size={18} /> {p.talk.on ? (p.talk.state === 'paused' ? 'Resume' : 'End') : 'Talk'}
            </button>
          )}
          <button className="min-icon" onClick={() => setTyping(true)} aria-label="Type instead">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></svg>
          </button>
        </footer>
      )}
      {label && <div className={`min-status overlay ${labelErr ? 'err' : ''}`}>{label}</div>}
    </div>
  );
}
