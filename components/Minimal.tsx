'use client';
import { SandTealStudy } from './SandTeal';
// The learning screen: the Sefer, its top bar and buttons, the conversation, and the printed pages over it (SandTeal.tsx
// draws it). Dec 21: the older arrangements (the page, quiet chat, the shtender, and the old looks' own) are gone.
import { cloneElement, isValidElement, useEffect, useState, type ReactElement } from 'react';
import type { SourceData } from '@/lib/db';
import type { Settings } from '@/lib/config';
import DafPage from './DafPage';
import MikraosPage from './MikraosPage';
import { amudOf } from '@/lib/daf';

type Msg = { kind: string; text: string };

interface Props {
  discussionRequested?: boolean;
  onDiscussionOpened?: () => void;
  settings: Settings;
  current: SourceData | null;
  items: Msg[];
  busy: boolean;
  status: string;
  input: string;
  setInput: (v: string) => void;
  send: (text: string) => void;
  talk: { supported: boolean; on: boolean; state: string; heard: string; toggle: () => void; resume: () => void; error?: string };
  learnThis?: (x: { label: string; he: string; en: string }) => void; // Mikraos Gedolos: learn a pasuk or comment chosen on the page
  onMenu: () => void;       // home
  onSettings: () => void;
  onSet?: (patch: Partial<Settings>) => void; // Nov 23: the Aa reading options in the study header save straight to settings
  onToggle?: (patch: Partial<Settings>) => void;
  onLibrary: () => void;
  onSefer: () => void;
  onNewSession: () => void;
  sefer?: React.ReactNode;  // the Sefer itself (text, commentaries, steps, summaries…)
  textTick?: number;        // changes when the Library or the Sefer is asked for: show the text
}

function talkLabel(t: Props['talk'], busy: boolean, status: string, wakes = true): string {
  if (!t.on) return t.error ? t.error : busy ? (status || 'Thinking…') : '';
  if (t.state === 'paused') return wakes ? 'Paused · just speak to go on, or tap to end' : 'Paused · tap to resume';
  if (t.state === 'connecting') return 'Connecting…';
  if (t.state === 'thinking') return status || 'Looking inside…';
  if (t.state === 'speaking') return 'Speaking · just talk to interrupt';
  return t.heard ? `“${t.heard.slice(-80)}”` : 'Listening';
}

export default function Minimal(p: Props) {
  const [dafOpen, setDafOpen] = useState(false);
  const [mgOpen, setMgOpen] = useState(false); // Mikraos Gedolos: the printed-Chumash page of this perek
  const [tab, setTab] = useState<'text' | 'talk'>('text'); // the text, or the conversation
  // The Library or the Sefer was asked for, or a new place opened: show the text.
  useEffect(() => { if (p.textTick) setTab('text'); }, [p.textTick]);
  useEffect(() => { if (p.discussionRequested) { setTab('talk'); p.onDiscussionOpened?.(); } }, [p.discussionRequested, p.onDiscussionOpened]); // eslint-disable-line react-hooks/exhaustive-deps
  // The daf counter (in the bottom row) only shows with the text, not over the conversation.
  useEffect(() => {
    document.body.toggleAttribute('data-hide-daf', tab !== 'text');
    return () => document.body.removeAttribute('data-hide-daf');
  }, [tab]);
  // A double tap on the text shows just the text; again, ⤡, Esc or Back to return.
  const [stFullOn, setStFull] = useState(false);
  const stFull = stFullOn && tab === 'text' && !!p.sefer;
  useEffect(() => {
    document.documentElement.toggleAttribute('data-st-full', stFull);
    return () => document.documentElement.removeAttribute('data-st-full');
  }, [stFull]);
  const src = p.current;
  const label = talkLabel(p.talk, p.busy, p.status, p.settings?.liveWake !== false);
  return <>
    <SandTealStudy full={stFull} setFull={setStFull} refText={src?.ref} heRef={src?.heRef} sefer={p.sefer && isValidElement(p.sefer) ? cloneElement(p.sefer as ReactElement<{ onDoubleTap?: () => void; docScroll?: boolean }>, { onDoubleTap: () => setStFull((v) => !v), docScroll: stFull }) : p.sefer} items={p.items} busy={p.busy} status={p.status} input={p.input} setInput={p.setInput} send={p.send} settings={p.settings} onToggle={p.onToggle} onSet={p.onSet} talk={p.talk} view={tab} setView={setTab} onHome={p.onMenu} onSettings={p.onSettings} onLibrary={p.onLibrary} onNewSession={p.onNewSession} onReview={() => window.dispatchEvent(new Event('sand-review'))} onPrinted={() => { if (src && amudOf(src.ref)) setDafOpen(true); else if (src && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|I Samuel|II Samuel|I Kings|II Kings|Isaiah|Jeremiah|Ezekiel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Psalms|Proverbs|Job|Song of Songs|Ruth|Lamentations|Ecclesiastes|Esther|Daniel|Ezra|Nehemiah|I Chronicles|II Chronicles) \d/.test(src.ref)) setMgOpen(true); else p.onSefer(); }}/>
    {dafOpen && src && amudOf(src.ref) && <DafPage start={amudOf(src.ref)!} onClose={() => setDafOpen(false)} status={label}/>}
    {mgOpen && src && <MikraosPage startRef={src.ref.replace(/:.*$/, '')} startPasuk={src.focus ?? 1} onClose={() => setMgOpen(false)} status={label} settings={p.settings} onChange={x=>p.onToggle?.(x)} onLearn={p.learnThis}/>}
  </>;
}
