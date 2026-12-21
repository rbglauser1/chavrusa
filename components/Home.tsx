'use client';
import type { HistItem } from '@/lib/history';
import { spellName } from '@/lib/hebrew';
import { SplitCanvasHome } from './LaunchHome';
import { useMineTitles } from './useMineTitles';
// The new main screen (Settings → Main screen → New): one home that always opens first.
// A card to pick up where you left off, four circles (Library, Recent, Themes, Settings), and a Talk button
// that starts a fresh call and waits for the learner to say what he wants to learn.
import { useBackLayer, closeTop } from '@/lib/back';
import { useEffect, useState, type ReactNode } from 'react';
import { HowTo } from '@/components/HowTo';
import Guide, { guideSeen } from '@/components/Guide';

type SessionRow = { id: string; title: string; updated_at: string };

const Icon = ({ d, size = 22 }: { d: ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
export const ICONS = {
  library: <><path d="M5 4h3.5v16H5zM10 4h3.5v16H10z" /><path d="M15.6 4.6l3.4.9-3.9 14.9-3.4-.9z" /></>,
  recent: <><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" /></>,
  themes: <><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.1 0 1.6-.8 1.6-1.6 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.7-1.6 1.6-1.6h1.9a4.4 4.4 0 0 0 4.4-4.4C20.5 6.7 16.7 3.5 12 3.5z" /><circle cx="7.6" cy="11.2" r="1" /><circle cx="10.4" cy="7.6" r="1" /><circle cx="14.8" cy="7.8" r="1" /></>,
  settings: <><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></>,
  notebook: <><path d="M6 3h11a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6zM6 3v18M10 8h5M10 12h5" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  chevron: <path d="M9 5l7 7-7 7" />,
};

export function when(iso: string) {
  const d = new Date(iso), now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86400000);
  if (diff <= 0) return `Today · ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return d.toLocaleDateString([], { weekday: 'long' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export interface ContinueInfo { heRef?: string; ref?: string; line?: number; title?: string; when?: string }

export function Home(p: {
  cont: ContinueInfo | null;
  onContinue: () => void;
  onLibrary: () => void;
  onRecent: () => void;
  onThemes: () => void;
  onSettings: () => void;
  onTalk: () => void;
  talkSupported: boolean;
  talkOn: boolean;
  busy?: boolean;
  onAsk?: (text: string) => void | Promise<void>;
  onOpenAt?: (ref: string, line: number) => void; // Nov 28: story mode / one question open the text at a line
  onReview?: () => void;
  extras?: ReactNode; // the optional cards (Settings → Extras): chazara, progress
  five?: boolean; // Nov 16: "Just 5 minutes" on Home
  start?: boolean; // Nov 29: ✨ Help me get started (all the ways in, behind one button)
  fiveLen?: number;
  leftQ?: { ref: string; line: number; text: string; at: string } | null;
  teasersOn?: boolean;
  oneLineOn?: boolean;
  streakOn?: boolean;
}) {
  // The guide (components/Guide.tsx): one tap away, and it opens by itself the first time, once the disclaimer has
  // been accepted (the page sends "chavrusa-guide" then). The short film is still there, from the guide's last step.
  const [guide, setGuide] = useState(false);
  const [howTo, setHowTo] = useState(false);
  useEffect(() => {
    const open = () => setGuide(true);
    window.addEventListener('chavrusa-guide', open);
    try { if (!guideSeen() && localStorage.getItem('chavrusa_disclaimer2') === '1') setGuide(true); } catch { /* optional */ }
    return () => window.removeEventListener('chavrusa-guide', open);
  }, []);
  useBackLayer(guide, () => setGuide(false)); // back closes the guide
  useBackLayer(howTo, () => setHowTo(false)); // back closes the short film
  return <><SplitCanvasHome {...p} onGuide={() => setGuide(true)} />{guide && <Guide onClose={() => setGuide(false)} />}{howTo && <HowTo onClose={() => setHowTo(false)} />}</>;
}

// A full-screen page of the new main screen (Recent, Themes, Settings): a back arrow, a title, and its content.
export function HomePage({ title, onBack, children }: { title: string; onBack: () => void; children?: ReactNode }) {
  return (
    <div className="hpage">
      <header className="hpage-head">
        <button className="hpage-back" onClick={() => { if (!closeTop()) onBack(); }} aria-label="Back"><Icon d={ICONS.back} /></button>
        <h1>{title}</h1>
        <span className="hpage-spacer" />
      </header>
      <div className="hpage-body">{children}</div>
    </div>
  );
}

export function RecentList({ sessions, currentId, onOpen, onDelete, onClearAll, clearArmed, places, onOpenPlace, onRemovePlace }: {
  sessions: SessionRow[]; currentId: string | null;
  onOpen: (id: string, title?: string | null) => void; onDelete: (id: string) => void; onClearAll: () => void; clearArmed: boolean;
  places?: HistItem[]; onOpenPlace?: (x: HistItem) => void; onRemovePlace?: (key: string) => void;
}) {
  // The 8 newest; the rest stay one tap away.
  const [all, setAll] = useState(false);
  const [allP, setAllP] = useState(false); // Dec 20: Last opened has its own "show all" (past 10 were hidden, with no way to see them)
  const nice = useMineTitles(sessions.some((x) => /^Mine /.test(x.title ?? '')));
  // Nov 29: what he last opened, newest first (each sefer at its latest amud / perek, and Shnayim Mikra), then the sessions.
  const placeList = places ?? [];
  if (!sessions.length && !placeList.length) return <div className="recent-empty">Nothing here yet. Open the Library and choose something to learn.</div>;
  const shown = all ? sessions : sessions.slice(0, 8);
  return (
    <>
      {placeList.length > 0 && <>
        <div className="recent-head">Last opened</div>
        <ul className="recent-list">
          {placeList.slice(0, allP ? 40 : 10).map((x) => (
            <li key={x.key} className="recent-row">
              <button className="recent-open" onClick={() => onOpenPlace?.(x)}>
                <span className="recent-title" dir="auto">{x.kind === 'shnayim' ? `📜 ${x.title}` : spellName(x.ref)}{x.kind === 'sefer' && x.line ? <span className="recent-line"> · line {x.line}</span> : x.pos ? <span className="recent-line"> · {x.pos.perek}:{x.pos.pasuk}</span> : null}</span>
                <span className="recent-when">{when(new Date(x.at).toISOString())}</span>
              </button>
              <button className="recent-x" onClick={() => onRemovePlace?.(x.key)} aria-label="Remove from Recent">×</button>
            </li>
          ))}
        </ul>
        {placeList.length > 10 && <button className="recent-clear" onClick={() => setAllP(!allP)}>{allP ? 'Show fewer' : `Show all ${placeList.length}`}</button>}
        {sessions.length > 0 && <div className="recent-head">Sessions</div>}
      </>}
      <ul className="recent-list">
        {shown.map((s) => (
          <li key={s.id} className={`recent-row ${s.id === currentId ? 'on' : ''}`}>
            <button className="recent-open" onClick={() => onOpen(s.id, s.title)}>
              <span className="recent-title" dir="auto">{nice(s.title) || 'Untitled session'}</span>
              <span className="recent-when">{when(s.updated_at)}</span>
            </button>
            <button className="recent-x" onClick={() => onDelete(s.id)} aria-label="Delete this session">×</button>
          </li>
        ))}
      </ul>
      {sessions.length > 8 && <button className="recent-clear" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${sessions.length}`}</button>}
      <button className={`recent-clear ${clearArmed ? 'armed' : ''}`} onClick={onClearAll}>
        {clearArmed ? `Tap again to clear all ${sessions.length}` : 'Clear all'}
      </button>
    </>
  );
}
