'use client';
import type React from 'react';
import MachlokesHint from './MachlokesHint';
import { meforesh } from '@/lib/meforshim';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BoldEn } from './BoldEn';
import { Interlinear, pairPhrases } from './Interlinear';
import SugyaMap from './SugyaMap';
import Review from './Review';
import { Dibbur } from './Dibbur';
import TextCredit from './TextCredit';
import NoteAdd from './NoteAdd';
import { VoiceRecord, VoicePlay } from './VoiceNote';
import MyButtonBox from './MyButtonBox';
import MapPeek from './MapPeek';
import Taitch from './Taitch';
import LearnWoven from './LearnWoven'; // Nov 18: the woven Learn with me (the older one is kept in LearnWithMe.tsx)
import LineChat from './LineChat';
import Clamp from './Clamp';
import Elsewhere from './Elsewhere';
import ByHeart from './ByHeart';
import Marks from './Marks';
import SheetView from './SheetView';
import HalachaTrail from './HalachaTrail';
import ListenBox from './ListenBox';
import Stepped, { StepExplain, stepsPiece } from './Stepped';
import WordBox, { wordAt } from './WordBox';
import { ExplainBox, IdeasBox, SourcesBox, hasIdeas, sourcesCount, type Groups } from './LineExtras';
import { useBackLayer } from '@/lib/back';
import { tintStatus, shaded } from '@/lib/statusTint';
import type { SourceData } from '@/lib/db';
import Library, { jumpLibrary, libraryTrail } from './Library';
import type { Settings } from '@/lib/config';
import { stripNikud, yeshivishEnglish, heShower } from '@/lib/hebrew';
import { nextSection, prevSection, sectionWord } from '@/lib/refs';
import { useIntro, useLineIntros, useOutline, usePshat, useTargum } from './useOutline';
import { AiNotes, LineIntro, PshatInline, isHebText } from './AiNote';
import { useFlow, flowTags, MARK } from './useFlow';
import SayIt from './SayIt';
import { getOfflineText, putText } from '@/lib/offlineStore';
import { BigPictureBox } from './BigPicture';
import FocusHelp from './FocusHelp';
import { setVoiceGuide } from '@/lib/voiceGuide';

interface Props {
  sources: SourceData[];
  selected: number;
  onSelect: (i: number) => void;
  onClose: () => void;
  settings: Settings;
  onSettings: (p: Partial<Settings>) => void;
  sessionId: string | null;
  onOpenRef: (q: string) => Promise<string | null>; // returns an error message, or null when opened
  onOpenExact?: (ref: string, focus?: number) => Promise<string | { message: string; approvable?: string } | null>; // an exact Sefaria reference (Library)
  libraryRequest?: number; // changes when the page asks to open the Library
  onLibraryOpened?: () => void; // acknowledge the pending request across screen mounts
  talk?: { on: boolean; toggle: () => void; status: string }; // start or end a voice call from here
  onPoint?: (src: SourceData, n: number) => void; // the learner tapped a line: learn from here
  onTalkAbout?: (src: SourceData, n: number, bigPicture: string, what?: string) => void; // Nov 22: Big picture → "Talk about it" with the live voice
  inlineComm?: { main: string; line: number; title: string; ref: string; he: string[]; en: string[]; key: number } | null; // a commentary the Chavrusa opened: show it under its line
  home?: { onMenu: () => void; onSettings: () => void } | null; // Sefer only: the Sefer is the whole app (sessions and settings in its header, no close)
  onDoubleTap?: () => void;
  onSeen?: (ref: string, heRef: string, line: number) => void; // the line at the top of the view (amud before / this / next), after scrolling settles
  docScroll?: boolean; // Quiet chat full screen: the whole page scrolls (so Safari lets the text slide up under its top edge) // Quiet chat: a double tap on the text goes full screen (or back)
  embedded?: boolean; // inside Quiet chat: just the text and its tools (the layout has its own header)
}

// Where the learner was, kept while the Sefer is closed (Nov 7: opening Settings from 5b and coming back put him at the
// top of 5a): the amud above and below that were showing, and how far down he was. Kept for 10 minutes.

// Nov 18: in a perek of Mishnah each line is one mishnah; a clear heading marks where each one begins.
const HE_NUM = (n: number) => { const o = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'], t = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ']; return n === 15 ? 'טו' : n === 16 ? 'טז' : t[Math.floor(n / 10)] + o[n % 10]; };
const mishnahHead = (ref: string | undefined, n: number) => (ref && /^Mishnah [^:]+ \d+$/.test(ref) ? <div className="mishnah-head" aria-hidden="true"><span>Mishnah {n}</span><span className="he" dir="rtl">משנה {HE_NUM(n)}</span></div> : null);
const kept = new Map<string, { prev: SourceData | null; next: SourceData | null; top: number; at: number; line?: number; off?: number }>();

// The reading window's shade (Settings → Reading window): size 1–9 sets how tall the clear area is, shade 1–9 how dark
// the rest is (5 and 5: the look the learner chose). Since Nov 14 a rounded box with soft edges — between the first
// straight band and the oval.
const windowHole = (size: number, dark: number, night: boolean) => sharedHole(size, dark, night) as React.CSSProperties; // Dec 3: shared (lib/focus)

import WelcomeBack, { cameBack, markBeen } from './WelcomeBack';
import { windowHole as sharedHole } from '@/lib/focus';
import { useSentAlign } from './useSentAlign';
import TrInline from './TrInline';
import { setLibOpen } from '@/lib/libOpen';
import { fixedEn, useLineFix } from './useLineFix';
import WordFlash from './WordFlash';
import { anchorsOf, withInPlace, type Piece } from './CommInPlace';
import { heSentences, reBold, voicePhrases } from '@/lib/interlinear';
import { spellName } from '@/lib/hebrew';

type HubAction = { label: string; run: () => void }; // one choice in a line's ✦ menu
export default function SeferPanel({ sources, selected, onSelect, onClose, settings, onSettings, sessionId, onOpenRef, onOpenExact, libraryRequest, onLibraryOpened, talk, onPoint, onTalkAbout, inlineComm, home, embedded, onDoubleTap, docScroll, onSeen }: Props) {
  const [goto, setGoto] = useState('');
  const showHe = heShower(settings); // vowels on/off; trop only when the chosen Hebrew font can draw it
  // Dec 20: a text shown from a line or a range ("Mishnah Keritot 1:2", "Genesis 37:5-11"): its whole perek / amud, at
  // the right line, for Recent and Home.
  const wholePlace = (ref: string, heRef: string, n: number) => {
    const m = ref.match(/^(.*?):(\d+)(?:-\d+(?::\d+)?)?$/);
    if (!m) return { ref, heRef, line: n };
    return { ref: m[1], heRef: heRef.replace(/[:׃]\s*[\u05D0-\u05EA"׳״']+(?:\s*-\s*[\u05D0-\u05EA"׳״':]+)?$/, '').trim() || heRef, line: Number(m[2]) + n - 1 };
  };
  const [gotoBusy, setGotoBusy] = useState(false);
  const [gotoMsg, setGotoMsg] = useState('');
  async function submitGoto(e: React.FormEvent) {
    e.preventDefault();
    if (!goto.trim() || gotoBusy) return;
    setGotoBusy(true); setGotoMsg('');
    const err = await onOpenRef(goto.trim());
    setGotoBusy(false);
    if (err) setGotoMsg(err); else setGoto('');
  }
  const src0 = sources[selected];
  // Dec 20: with "English matched to each line" (Aa), or in ✨ Line by line, each line's English is the one the AI moved
  // to the line it belongs to (once per amud, kept); the rest of the reader sees it as the text's own English.
  const lineFix = useLineFix(src0?.ref, !!src0 && !/ on /i.test(src0.ref) && !!settings.enFix);
  const src = useMemo(() => {
    if (!src0 || !lineFix || !Object.keys(lineFix).length) return src0;
    const en = [...src0.en], enB = src0.enB ? [...src0.enB] : undefined;
    for (const [k, v] of Object.entries(lineFix)) { const i = Number(k) - 1; if (i < 0 || i >= en.length) continue; const f = fixedEn(v); en[i] = f.en; if (enB) enB[i] = f.enB; }
    return { ...src0, en, enB };
  }, [src0, lineFix]);
  const [showLib, setShowLib] = useState(false);
  // Full screen: just the text, with a small bar for Talk and Exit. (Also asks the browser for full screen where it can.)
  const [full, setFullState] = useState(false);
  function setFull(on: boolean) {
    setFullState(on);
    try {
      if (on && document.documentElement.requestFullscreen && !document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => {});
      if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    } catch { /* not supported (e.g. iPhone): the app's own full screen still works */ }
  }
  const [libUsed, setLibUsed] = useState(false); // load the library only once it's first opened
  useEffect(() => { if (showLib) setLibUsed(true); }, [showLib]);
  useEffect(() => { if (!embedded) return; setLibOpen(showLib); return () => setLibOpen(false); }, [showLib, embedded]);
  // Closing the Library (✕ or back): back to the text, or, when no text is open yet, out of the Sefer altogether
  // (Nov 10: ✕ left a blank page with no way out).
  // Nov 15: after a text was opened from the Library, closing it never means "close the sefer" (the new text hasn't
  // reached `sources` yet on a fresh start, which sent the learner back to Home).
  const closeLib = (opened?: boolean) => { setShowLib(false); const back = libReopened.current; libReopened.current = false; if (!opened && (!sources.length || back)) onClose(); }; // Dec 1: reopened by ‹ from a text: ‹ again goes Home
  useBackLayer(showLib, () => closeLib()); // back closes the Library
  // The reading window shades the screen: the phone's top strip (clock, battery) takes the same shade (Nov 16).
  const windowOn = settings.focusMode === 'window' && !!sources[selected] && !showLib;
  useEffect(() => {
    if (!windowOn) return;
    const dark = settings.windowDark ?? 5, night = settings.theme === 'midnight';
    const a = Math.min(0.92, (0.16 + dark * 0.072) * (night ? 1.35 : 1));
    tintStatus(shaded(night ? [0, 0, 0] : [20, 20, 18], a));
    return () => tintStatus(null);
  }, [windowOn, settings.windowDark, settings.theme, settings.paper]);
  // Open the Library only when the page asks anew; not again whenever the Sefer comes back on screen (review, Nov 11:
  // it reopened over the text after Settings and on resume).
  useEffect(() => {
    if (!libraryRequest) return;
    setShowLib(true);
    onLibraryOpened?.();
  }, [libraryRequest, onLibraryOpened]);
  // A new text in front (picked in the Library, or asked for by name): the Library steps aside.
  const libRef = useRef(sources[selected]?.ref);
  useEffect(() => { const r = sources[selected]?.ref; if (r && r !== libRef.current) { libRef.current = r; setShowLib(false); } }, [sources, selected]);
  // Approve a translation Sefaria has (e.g. Rabbi Aryeh Kaplan's), then reload this text with it.
  const [approving, setApproving] = useState(false);
  async function approve(title: string, ref: string) {
    setApproving(true);
    try {
      await fetch('/api/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ translation: title }) });
      await onOpenRef(ref);
    } finally { setApproving(false); }
  }
  const [open, setOpen] = useState<Set<number>>(new Set());
  const showAll = settings.seferEnglish !== false; // translation under each part (Settings, or the toggle here)
  const setShowAll = (f: (v: boolean) => boolean) => onSettings({ seferEnglish: f(showAll) });
  const [aiText, setAiText] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<string | null>(null);

  // Quiet chat: a line's commentary buttons show only after you tap that line.
  const [picked, setPicked] = useState<number | null>(null);
  const [mkLines, setMkLines] = useState<Set<number>>(new Set()); // Dec 1: lines he tapped: check them for a machlokes
  useEffect(() => { if (picked != null) setMkLines((m) => (m.has(picked) ? m : new Set(m).add(picked))); }, [picked]);
  // A line tapped in the amud before or after becomes the main text (its own tab): its buttons show at once, the same
  // as a tap on a line of this amud (before, it took a second tap).
  const pickAfter = useRef<{ ref: string; i: number } | null>(null);
  useEffect(() => {
    setOpen(new Set()); setComm({}); setXOpen(new Set()); setCOpen(new Set()); setHOpen(new Set()); setEOpen(new Set()); setHeartOpen(new Set()); setWordOn(null); setSOpen(new Set()); setIOpen(new Set()); setBOpen(null); setTopOpen(null);
    const want = pickAfter.current;
    // Nov 26: coming back from Settings (or a redraw): the line he had tapped, and the lines he had opened, stay so.
    let back: { p?: number | null; o?: number[] } | null = null;
    if (src?.ref) try { back = JSON.parse(sessionStorage.getItem(`chavrusa-lineopen:${src.ref}`) ?? 'null'); } catch { /* optional */ }
    if (want && src && want.ref === src.ref) { pickAfter.current = null; setPicked(want.i); } else setPicked(back?.p ?? null);
    if (back?.o?.length) setOpen(new Set(back.o));
    // Coming back to a text: the AI boxes you had open on it (Explain, Chat, Ideas) open again (Nov 13).
    if (src?.ref) try {
      const v = JSON.parse(localStorage.getItem(`chavrusa-aiopen:${src.ref}`) ?? 'null');
      if (v) { setXOpen(new Set(v.x ?? [])); setCOpen(new Set(v.c ?? [])); setIOpen(new Set(v.i ?? [])); }
    } catch { /* optional */ }
  }, [selected, src?.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // Nov 26: remember them for this tab
    if (!src?.ref) return;
    try { sessionStorage.setItem(`chavrusa-lineopen:${src.ref}`, JSON.stringify({ p: picked, o: [...open] })); } catch { /* optional */ }
  }, [picked, open]); // eslint-disable-line react-hooks/exhaustive-deps
  // Scroll to the line the learner is on (and highlight it).
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const amudTop = useRef<HTMLDivElement | null>(null); // where the amud's AI boxes open (map, review, listen)
  // What scrolls: the Sefer's own body, or (full screen in Quiet chat) the whole page.
  const sc = (): HTMLElement | null => (docScroll && typeof document !== 'undefined' ? (document.scrollingElement as HTMLElement) : bodyRef.current);
  const viewTop = (el: HTMLElement) => (docScroll ? 0 : el.getBoundingClientRect().top);
  const viewH = (el: HTMLElement) => (docScroll ? window.innerHeight : el.clientHeight);
  // A line he tapped himself is already in front of him: don't scroll it back to its start (Nov 10).
  const tappedLine = useRef<{ ref: string; n: number; at: number } | null>(null);
  // Nov 30: landing on the place in one go. Opening to a place (Continue, coming back after a refresh) used to show the
  // page, then move it two or three times as the fonts, the Step headings, the notes and the AI boxes came in. Now the
  // text stays out of sight while it is put at the place and held there as the page fills in; it appears once it has
  // settled (at most a second and a half), and is still held there, without a visible jump, as late boxes come in above,
  // until he touches, scrolls or types (or after 8 seconds).
  const landing = useRef<(() => void) | null>(null);
  function land(put: () => void) {
    const box = bodyRef.current; if (!box) return;
    landing.current?.();
    const flow = box.querySelector('.sefer-flow') ?? box;
    box.classList.add('sefer-landing');
    let stopped = false, shown = false, changed = Date.now();
    const t0 = Date.now();
    const show = () => { if (shown) return; shown = true; box.classList.remove('sefer-landing'); };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { if (!stopped) { changed = Date.now(); put(); } }) : null;
    ro?.observe(flow);
    const evs = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const;
    const end = () => {
      if (stopped) return; stopped = true;
      ro?.disconnect(); window.clearInterval(iv); show();
      evs.forEach((e) => window.removeEventListener(e, end));
      if (landing.current === end) landing.current = null;
    };
    const iv = window.setInterval(() => {
      const now = Date.now();
      if (!shown && (now - changed > 260 || now - t0 > 1500)) { put(); show(); }
      if (now - t0 > 20000) end(); // held up to 20 s: the Steps and Pshat can take that long to come
    }, 70);
    evs.forEach((e) => window.addEventListener(e, end, { passive: true, once: true }));
    landing.current = end;
    put();
  }
  useEffect(() => () => { landing.current?.(); }, []);
  // Nov 30: back from the Library to the same page (without opening something else): the page as it was, in one go,
  // instead of the top of the amud.
  const libBack = useRef<{ ref: string; top: number; a: { line: number; off: number } | null } | null>(null);
  useEffect(() => {
    if (showLib) { if (src?.ref) libBack.current = { ref: src.ref, top: lastTop.current, a: kept.get(src.ref)?.line ? { line: kept.get(src.ref)!.line!, off: kept.get(src.ref)!.off ?? 0 } : null }; return; }
    const b = libBack.current; libBack.current = null;
    if (!b || !src || src.ref !== b.ref || b.top < 40) return;
    land(() => { const el = sc(); if (!el) return; if (!(b.a && putAnchor(b.a))) el.scrollTop = b.top; lastTop.current = el.scrollTop; });
  }, [showLib]); // eslint-disable-line react-hooks/exhaustive-deps
  const landedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!src?.focus || restoring.current) return;
    // Dec 21: he scrolled into this amud: it isn't being opened, so it isn't landed on a line (that hid the text for a
    // moment and moved him to an old line of it). When the line changes later (the voice, a link), it goes there as usual.
    // (For the first seconds a change of the line is only the page's own saved line arriving.)
    if (scrolledInto.current?.ref === src.ref && (scrolledInto.current.focus === src.focus || Date.now() - turnedAt.current < 3000)) { scrolledInto.current.focus = src.focus; landedRef.current = src.ref; return; }
    const tl = tappedLine.current;
    if (tl && tl.ref === src.ref && tl.n === src.focus && Date.now() - tl.at < 4000) return;
    // Land at the start of the line (its Hebrew first), with its Intro and the step heading above it when they are on.
    const lineTop = () => {
      let el = bodyRef.current?.querySelector(`[data-line="${src.focus}"]`) as HTMLElement | null;
      while (el?.previousElementSibling && /(^| )(move|line-intro|flow-tags|ai-dot)( |$)/.test(el.previousElementSibling.className)) el = el.previousElementSibling as HTMLElement;
      return el;
    };
    if (landedRef.current !== src.ref) {
      // The first time this page opens: straight to the place, out of sight until it settles (unless the exact spot
      // from last time is being put back, just below).
      landedRef.current = src.ref;
      let spotHere = false;
      try { const sp = JSON.parse(localStorage.getItem('chavrusa-spot') ?? 'null'); spotHere = !!sp && sp.ref === src.ref && Date.now() - sp.at < 14 * 86400_000 && Math.abs(src.focus - sp.line) <= 1; } catch { /* optional */ }
      if (spotHere || isComm) return;
      land(() => lineTop()?.scrollIntoView({ block: 'start', behavior: 'auto' }));
      return;
    }
    // Later moves on the same page (the voice, a link): a smooth scroll, as before.
    const t = window.setTimeout(() => lineTop()?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 120);
    return () => window.clearTimeout(t);
  }, [src?.ref, src?.focus, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  const canTranslate = settings.display !== 'off';

  // Commentaries on each part, like Sefaria's side panel: which ones exist comes from Sefaria's links for this
  // perek / amud / siman; tapping one opens its words right under the line (free, straight from Sefaria, no AI).
  type Comm = { loading?: boolean; he?: string[]; en?: string[]; empty?: boolean; error?: string; refs?: string[]; title?: string; parts?: { ref: string; he: string[]; en: string[] }[] };
  const [comm, setComm] = useState<Record<string, Comm>>({});
  const [conns, setConns] = useState<Record<string, { title: string; refs: string[]; era?: number; year?: number | null }[]> | null>(null);
  const [connState, setConnState] = useState<'loading' | 'ok' | 'failed'>('loading');
  const [connTry, setConnTry] = useState(0);
  const [listOpen, setListOpen] = useState<number | null>(null);
  const TANAKH = /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|I Samuel|II Samuel|I Kings|II Kings|Isaiah|Jeremiah|Ezekiel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi|Psalms|Proverbs|Job|Song of Songs|Ruth|Lamentations|Ecclesiastes|Esther|Daniel|Ezra|Nehemiah|I Chronicles|II Chronicles)\b/;
  const isComm = !!src && / on /i.test(src.ref);
  const kind = !src || isComm ? 'none' : /^Mishnah /.test(src.ref) ? 'mishnah' : /\d+[ab](:|$)/.test(src.ref) ? 'gemara' : TANAKH.test(src.ref) ? 'tanakh' : 'other';
  // Until Sefaria's list arrives (or if it can't be reached), the usual ones.
  const fallback: [string, string][] = kind === 'mishnah' ? [['bartenura', 'Bartenura'], ['tyt', 'Tosfos Yom Tov']]
    : kind === 'gemara' ? [['rashi', 'Rashi'], ['tosafot', 'Tosafos']]
    : kind === 'tanakh' ? [['rashi', 'Rashi'], ['ramban', 'Ramban']] : [];
  useEffect(() => {
    setConns(null); setListOpen(null); setConnState('loading');
    if (!src || isComm) return;
    let gone = false;
    fetch(`/api/connections?ref=${encodeURIComponent(src.ref)}`).then((r) => r.json())
      .then((d) => {
        if (gone) return;
        if (d.error) { setConnState('failed'); return; }
        setConns(d.lines ?? {}); setConnState('ok');
      })
      .catch(() => { if (!gone) setConnState('failed'); });
    return () => { gone = true; };
  }, [src?.ref, isComm, connTry]);
  // Explain and Sources under a line (Settings → Extras, both on unless switched off): which lines have them open, and
  // what Sefaria links to each line of this amud / perek (fetched once per amud / perek; free).
  const [xOpen, setXOpen] = useState<Set<number>>(new Set());
  const [cOpen, setCOpen] = useState<Set<number>>(new Set()); // the line chats open
  const [eOpen, setEOpen] = useState<Set<number>>(new Set()); // "Where else in Shas" open on these lines
  const [heartOpen, setHeartOpen] = useState<Set<number>>(new Set()); // "Learn by heart" open on these lines
  const flowEl = useCallback(() => bodyRef.current?.querySelector('.sefer-flow') as HTMLElement | null, []);
  const [hOpen, setHOpen] = useState<Set<number>>(new Set()); // "From the sugya to the halacha" open on these lines
  const [listenOpen, setListenOpen] = useState(false); // "Listen to the daf" at the top of the Sefer
  const closeWord = useCallback(() => setWordOn(null), []);
  const [wordOn, setWordOn] = useState<{ i: number; w: string; raw: string; at: DOMRect } | null>(null); // a word tapped for its meaning
  const [sOpen, setSOpen] = useState<Set<number>>(new Set());
  const [iOpen, setIOpen] = useState<Set<number>>(new Set());
  // "Where it goes" (Nov 16): Sources, Elsewhere, Halacha and the map for a line, in one box with tabs.
  const [wOpen, setWOpen] = useState<number | null>(null);
  const [wTab, setWTab] = useState<'sources' | 'elsewhere' | 'halacha'>('sources');
  const [chatAsk, setChatAsk] = useState<{ i: number; q: string } | null>(null); // a question the ✦ sends into a line's Chat
  useEffect(() => { // remember the open AI boxes on this text (above)
    if (!src?.ref) return;
    try {
      const k = `chavrusa-aiopen:${src.ref}`;
      if (xOpen.size + cOpen.size + iOpen.size) localStorage.setItem(k, JSON.stringify({ x: [...xOpen], c: [...cOpen], i: [...iOpen] }));
      else localStorage.removeItem(k);
    } catch { /* optional */ }
  }, [xOpen, cOpen, iOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  // The learner's own buttons (Settings → Extras → My buttons): which is open on which line ("line|id"), and at the top.
  const [bOpen, setBOpen] = useState<string | null>(null);
  const [topOpen, setTopOpen] = useState<string | null>(null);
  const lineButtons = (settings.myButtons ?? []).filter((b) => !b.off && b.where === 'line');
  const amudButtons = (settings.myButtons ?? []).filter((b) => !b.off && b.where === 'amud');
  const flipIn = (set: (f: (s: Set<number>) => Set<number>) => void, i: number) => set((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  // Explain, Sources, Ideas and the learner's own buttons: on every sefer in the Library (Gemara, Mishnah, Tanach, the
  // Rambam, Shulchan Aruch, Midrash, mussar…), not on a meforesh opened as its own text, nor on his own uploads.
  const lineX = kind !== 'none' && !!src && !/^Mine /.test(src.ref);
  // The AI tools (Explain, Chat, a kashya, your own buttons, the map, review): on every sefer, commentaries included (Nov 14).
  const aiX = !!src && !/^Mine /.test(src.ref);
  const lineAi = settings.lineAi ?? 'all'; // Nov 24: the ✦ on the lines: every line, the line he tapped, or none
  const sayOn = aiX && settings.sayIt !== false && lineAi !== 'off'; // Nov 23: ✦ In my words? at the end of a line or sentence
  const [rel, setRel] = useState<{ ref: string; lines: Record<string, Groups>; tanakh: boolean } | null>(null);
  useEffect(() => {
    if (!lineX || !src || (settings.lineSources === false && settings.halachaTrail === false && settings.elsewhere === false)) return;
    if (rel?.ref === src.ref) return;
    let gone = false;
    const ref = src.ref.replace(/:\d+(-\d+)?$/, '');
    fetch(`/api/related?ref=${encodeURIComponent(ref)}`).then((r) => r.json())
      .then((d) => { if (!gone) setRel({ ref: src.ref, lines: d.lines ?? {}, tanakh: !!d.tanakh }); }).catch(() => {});
    return () => { gone = true; };
  }, [src?.ref, lineX, settings.lineSources, settings.halachaTrail, settings.elsewhere]); // eslint-disable-line react-hooks/exhaustive-deps
  // The reference of part i: "Mishnah Peah 1" + 4 -> "Mishnah Peah 1:4"; "Genesis 1:3-7" + 0 -> "Genesis 1:3".
  function partRef(i: number): string {
    if (!src) return '';
    const m = src.ref.match(/^(.*?):(\d+)(?:-\d+)?$/);
    return m ? `${m[1]}:${Number(m[2]) + i}` : `${src.ref}:${i + 1}`;
  }
  const partNum = (i: number) => partRef(i).match(/:(\d+)$/)?.[1] ?? String(i + 1);
  // Printed-sefer names for Sefaria's titles.
  // Dec 15: the English Explanation of Mishnah carries its author's name (Rabbi Dr. Joshua Kulp).
  const NICE: Record<string, string> = { 'English Explanation of Mishnah': 'English Explanation (Joshua Kulp)', 'English Explanation of Pirkei Avot': 'English Explanation (Joshua Kulp)', Tosafot: 'Tosafos', 'Tosafot Yom Tov': 'Tosfos Yom Tov', 'Turei Zahav': 'Taz', 'Siftei Kohen': 'Shach', 'Magen Avraham': 'Magen Avraham', 'Be\'er HaGolah': 'Be\'er HaGolah', 'Mishnah Berurah': 'Mishnah Berurah', 'Sha\'ar HaTziyun': 'Sha\'ar HaTziyun', 'Biur Halacha': 'Biur Halacha', 'Onkelos': 'Onkelos', 'Rabbeinu Bahya': 'Rabbeinu Bachya', 'Sforno': 'Sforno', 'Rashbam': 'Rashbam' };
  const nice = (t: string) => NICE[t] ?? t;
  // Under a line: Rashi (or the Bartenura) first, then Tosafos, then the rest in the order they were opened.
  const commRank = (key: string) => { const l = key.slice(key.indexOf(':') + 1); return /^(Rashi|Bartenura)/.test(l) ? 0 : /^Tosaf/.test(l) ? 1 : 2; };
  const FIRST = ['Rashi', 'Tosafot', 'Bartenura', 'Onkelos', 'Ramban', 'Mishnah Berurah', 'Magen Avraham', 'Turei Zahav', 'Siftei Kohen', 'Tosafot Yom Tov', 'Rashbam', 'Ibn Ezra', 'Sforno', 'Biur Halacha', 'Sha\'ar HaTziyun', 'Ba\'er Hetev', 'Be\'er Hetev'];
  const rank = (t: string) => { const k = FIRST.indexOf(t); return k < 0 ? 99 : k; };
  function lineComms(i: number) {
    // Nov 16: on the Gemara, Steinsaltz only when turned on (Settings → Look → Commentaries on the page).
    const list = [...(conns?.[partNum(i)] ?? [])].filter((x) => !(kind === 'gemara' && settings.showSteinsaltz !== true && /^Steinsaltz/.test(x.title)));
    // Nov 16: the usual first ones (Rashi, Tosafos…), then Rishonim before Acharonim, each by date.
    const top = (t: string) => (rank(t) <= 2 ? rank(t) : 99);
    return list.sort((x, y) => top(x.title) - top(y.title) || (x.era ?? 3) - (y.era ?? 3) || (x.year ?? 9999) - (y.year ?? 9999) || rank(x.title) - rank(y.title) || x.title.localeCompare(y.title));
  }
  async function openComm(i: number, label: string, url: string, refs?: string[], title?: string) {
    const key = `${i}:${label}`;
    if (comm[key]) { setComm((c) => { const n = { ...c }; delete n[key]; return n; }); return; }
    setComm((c) => ({ ...c, [key]: { loading: true, refs, title } }));
    try {
      const r = await fetch(url).then((x) => x.json());
      setComm((c) => ({ ...c, [key]: r.error ? { error: r.error } : r.empty ? { empty: true } : { he: r.he, en: r.en, refs, title, parts: r.parts } }));
    } catch { setComm((c) => ({ ...c, [key]: { error: 'Could not load it.' } })); }
  }

  // Commentary summaries (optional): for a commentator opened on this amud, the AI summarizes all its comments here
  // once (then kept), and each comment shows its gist in plain English.
  const [gists, setGists] = useState<Record<string, string>>({});
  const [trOpen, setTrOpen] = useState<Set<string>>(new Set()); // comments whose translation was opened (with summaries on)
  const [gistState, setGistState] = useState<Record<string, 'loading' | 'failed' | 'done'>>({});
  useEffect(() => { setGists({}); setGistState({}); }, [src?.ref]);
  function wantGists(title: string) {
    if (!src || !conns) return;
    const k = `${src.ref}|${title}`;
    if (gistState[k] === 'loading' || gistState[k] === 'done') return;
    const refs = Object.values(conns).flatMap((list) => list.filter((x) => x.title === title).flatMap((x) => x.refs));
    if (!refs.length) return;
    setGistState((g) => ({ ...g, [k]: 'loading' }));
    fetch('/api/gist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, section: src.ref, refs }) })
      .then((r) => r.json())
      .then((d) => { const n = Object.keys(d.gists ?? {}).length; setGists((g) => ({ ...g, ...(d.gists ?? {}) })); setGistState((g) => ({ ...g, [k]: n ? 'done' : 'failed' })); })
      .catch(() => setGistState((g) => ({ ...g, [k]: 'failed' })));
  }
  // Switched on (or a box opened) while summaries are on: summarize what's open.
  useEffect(() => {
    if (!settings.commSummary) return;
    for (const c of Object.values(comm)) if (c.title && !c.loading) wantGists(c.title);
  }, [settings.commSummary, comm, conns]);
  // The Chavrusa opened a commentary on a line: open it right there under the line, and scroll to it.
  useEffect(() => {
    if (!inlineComm || !src || src.ref !== inlineComm.main) return;
    const i = inlineComm.line - 1;
    const label = nice(inlineComm.title === 'Tosafot' ? 'Tosafot' : inlineComm.title);
    setShowLib(false);
    setComm((c) => ({ ...c, [`${i}:${label}`]: { he: inlineComm.he, en: inlineComm.en, refs: [inlineComm.ref] } }));
    const t = window.setTimeout(() => bodyRef.current?.querySelector(`[data-line="${inlineComm.line}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 150);
    return () => window.clearTimeout(t);
  }, [inlineComm?.key, src?.ref]);
  const openLinked = (i: number, x: { title: string; refs: string[] }) =>
    openComm(i, nice(x.title), `/api/commentary?refs=${encodeURIComponent(x.refs.join('|'))}`, x.refs, x.title);
  const openUsual = (i: number, who: string, label: string) =>
    openComm(i, label, `/api/commentary?ref=${encodeURIComponent(partRef(i))}&who=${who}`);
  const rashi = !!src && /^(Rashi|Tosafot|Tosafos|Rashbam|Ran|Rosh) on /i.test(src.ref);

  // Rashi open on every line (Settings → Look, or the ⋯ menu): once Sefaria's list of commentaries for this amud /
  // perek arrives, Rashi (on Mishnayos, the Bartenura) opens by itself under each line that has one, a few at a time.
  // Tosafos open on every line too (Gemara only), the same way.
  // Dec 13: the Bartenura in its place (in the Mishnah, after its dibur hamaschil): then it doesn't also open below.
  // Dec 16: the page says what kind of text is open (the Aa menu shows the Bartenura choice only for a Mishnah).
  useEffect(() => { const r = document.documentElement; if (kind) r.dataset.kind = kind; else delete r.dataset.kind; return () => { delete r.dataset.kind; }; }, [kind]);
  const cipOn = kind === 'mishnah' && !!settings.bartInPlace && settings.bartInPlace !== 'off';
  const cipMode = settings.bartInPlace === 'button' ? 'button' as const : 'shown' as const;
  const cipAs = settings.bartInPlaceAs === 'bubble' ? 'bubble' as const : 'inline' as const;
  const [cip, setCip] = useState<{ ref: string; lines: Record<number, Piece[]> }>({ ref: '', lines: {} });
  useEffect(() => {
    if (!cipOn || !src) return;
    let gone = false;
    const ref = src.ref;
    setCip((c) => (c.ref === ref ? c : { ref, lines: {} }));
    src.he.forEach((_, i) => {
      fetch(`/api/commentary?ref=${encodeURIComponent(partRef(i))}&who=bartenura`).then((r) => r.json()).then((d) => {
        if (gone || !Array.isArray(d.he) || !d.he.length) return;
        const pieces: Piece[] = (d.he as string[]).map((he, k) => ({ he, en: (d.en as string[] | undefined)?.[k] || undefined })).filter((x) => x.he.trim());
        setCip((c) => (c.ref === ref ? { ref, lines: { ...c.lines, [i]: pieces } } : c));
      }).catch(() => {});
    });
    return () => { gone = true; };
  }, [cipOn, src?.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  const cipLine = (i: number) => (cipOn && src && cip.ref === src.ref ? cip.lines[i] : undefined);
  // The Hebrew of line i, whole or a phrase at a time, with the Bartenura in its places.
  const heIn = (i: number, line: string) => {
    const pcs = cipLine(i); if (!pcs?.length) return null;
    const an = anchorsOf(line, pcs);
    return {
      whole: () => withInPlace(line, showHe, 0, an, pcs, cipMode, cipAs, true),
      phrases: (pairs: { he: string }[]) => {
        const offs: number[] = []; let o = 0;
        for (const p of pairs) { offs.push(o); o += p.he.split(/\s+/).filter(Boolean).length; }
        let k = 0;
        return (he: string) => { const j = k++; return withInPlace(he, showHe, offs[j] ?? 0, an, pcs, cipMode, cipAs, j === pairs.length - 1); };
      },
    };
  };
  const autoWho = kind === 'gemara' || kind === 'tanakh' ? 'Rashi' : kind === 'mishnah' ? (cipOn ? null : 'Bartenura') : null;
  useAutoOpen(!!settings.autoRashi, autoWho);
  useAutoOpen(!!settings.autoTosfos, kind === 'gemara' ? 'Tosafot' : null);
  function useAutoOpen(on: boolean, autoWho: string | null) {
  useEffect(() => {
    if (!src || !autoWho || !conns) return;
    const label = nice(autoWho);
    if (!on) {
      // Switched off: close the boxes it opened.
      setComm((c) => { const n = { ...c }; for (const k of Object.keys(n)) if (k.endsWith(`:${label}`)) delete n[k]; return n; });
      return;
    }
    let gone = false;
    const queue = src.he.map((_, i) => i).filter((i) => !comm[`${i}:${label}`]);
    const work = async () => {
      while (queue.length && !gone) {
        const i = queue.shift()!;
        const x = lineComms(i).find((c) => c.title === autoWho);
        if (x) await openLinked(i, x);
      }
    };
    void Promise.all([work(), work(), work(), work()]);
    return () => { gone = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, autoWho, conns, src?.ref]);
  }
  // Nov 30: Steps and Pshat on "Tap to show" make nothing until he asks: a small "✦ Steps" / "✦ Pshat" at the top of
  // the amud makes them for it (then the markers show, tap one to read it). An amud he asked for is remembered.
  const [asked, setAsked] = useState<Record<string, true>>(() => { try { return JSON.parse(localStorage.getItem('chavrusa-ai-asked') || '{}'); } catch { return {}; } });
  const ask = (k: string) => setAsked((a) => { const n = { ...a, [k]: true as const }; try { localStorage.setItem('chavrusa-ai-asked', JSON.stringify(n)); } catch { /* optional */ } return n; });
  const wantSteps = (ref?: string) => !!ref && (settings.stepsMode !== 'tap' || !!asked[`s|${ref}`]);
  const wantPshat = (ref?: string) => !!ref && (settings.pshatMode !== 'tap' || !!asked[`p|${ref}`]);
  useEffect(() => { // once: Steps and Pshat move to "Tap to show" (the learner's choice, Nov 30)
    try {
      if (localStorage.getItem('chavrusa-tap-ai-v1')) return;
      localStorage.setItem('chavrusa-tap-ai-v1', '1');
      if (settings.stepsMode !== 'tap' || settings.pshatMode !== 'tap') window.dispatchEvent(new CustomEvent('chavrusa-settings', { detail: { stepsMode: 'tap', pshatMode: 'tap' } }));
    } catch { /* optional */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const outline = useOutline(src?.ref, !!settings.outline && settings.lineAi !== 'off' && wantSteps(src?.ref));
  // Nov 30: his own names for the steps of this page (✎ on a step), kept for good.
  const [moveNames, setMoveNames] = useState<Record<string, string>>({});
  useEffect(() => {
    setMoveNames({});
    if (!src?.ref || !settings.outline) return;
    let gone = false;
    fetch(`/api/movename?ref=${encodeURIComponent(src.ref)}`).then((r) => r.json()).then((d) => { if (!gone) setMoveNames(d.names ?? {}); }).catch(() => {});
    return () => { gone = true; };
  }, [src?.ref, settings.outline]);
  const nameMove = (line: number, k: number, name: string) => {
    if (!src?.ref) return;
    setMoveNames((m) => { const n = { ...m }; if (name) n[`${line}:${k}`] = name; else delete n[`${line}:${k}`]; return n; });
    fetch('/api/movename', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: src.ref, line, k, name }) }).catch(() => {});
  };
  const flow = useFlow(src?.ref, !!settings.flowColors); // Nov 23: color the give and take
  const pshat = usePshat(src?.ref, !!settings.pshat && settings.lineAi !== 'off' && wantPshat(src?.ref));

  // Scrolling up past the top: the end of the previous amud / perek appears above (kept in place while it loads).
  const prevRef = src && !isComm && !/:\d+(-\d+)?$/.test(src.ref) ? prevSection(src.ref) : null;
  const restoring = useRef((() => { const k = src ? kept.get(src.ref) : undefined; return k && Date.now() - k.at < 6 * 3600_000 && k.top > 40 ? k : null; /* Nov 30: kept 6 hours (was 10 minutes) */ })());
  const [prevSrc, setPrevSrc] = useState<SourceData | null>(restoring.current?.prev ?? null);
  const [prevState, setPrevState] = useState<'idle' | 'loading' | 'none'>('idle');
  const prevHeight = useRef<number | null>(null);
  // The amud before and after are fetched quietly as soon as this one opens, so the pull shows them at once.
  const ahead = useRef<Record<string, Promise<SourceData | null>>>({});
  // Nov 18: the amud before and after are kept on the phone too, and with no internet they come from there.
  const fetchAhead = (ref: string) => (ahead.current[ref] ??= fetch(`/api/peek?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => { const sd = (d.source ?? null) as SourceData | null; if (sd?.he?.length) void putText(ref, sd).catch(() => {}); return sd; }).catch(() => getOfflineText(ref).then((x) => { if (!x) delete ahead.current[ref]; return x ?? null; }).catch(() => { delete ahead.current[ref]; return null; })));
  // Dec 16: when the page switches to the amud above or below (scrolled into it), the amud he came from stays right
  // there, below or above, in the same paint. Before, for a moment the page had the old amud above AND the new one as
  // the page (the same amud twice), then nothing around it: the flash, and his place thrown off, even to the top.
  const carry = useRef<{ ref: string; prev: SourceData | null; next: SourceData | null } | null>(null);
  const carried = () => { const c = carry.current; return c && src && (c.ref === src.ref || c.ref === src.ref.replace(/:\d+(-\d+)?$/, '')) ? c : null; };
  function loadPrev(keep = false) {
    if (!prevRef || prevSrc || prevState !== 'idle') return;
    setPrevState('loading');
    void fetchAhead(prevRef).then((s) => {
      if (!s) { setPrevState('none'); return; }
      const el = sc();
      if (keep && el) prevKeep.current = { h: el.scrollHeight, top: el.scrollTop }; else prevHeight.current = el?.scrollHeight ?? null;
      setPrevSrc(s); setPrevState('idle');
    });
  }
  // Nov 26: the amud above came in by itself while he was reading: keep the page exactly where it was (the new text is
  // added above, so the page moves down by just its height), and again whenever it grows (its notes fill in).
  const prevKeep = useRef<{ h: number; top: number } | null>(null);
  useEffect(() => {
    const el = sc(), k = prevKeep.current;
    if (!el || !prevSrc || !k) return;
    prevKeep.current = null;
    // Dec 16: no longer set here from the place noted when it was fetched: scrolling fast, the page had moved on since,
    // and this threw him back (or to the top of the amud). The watch on the top line (below) keeps his place instead,
    // by exactly what the amud above added. Only when there is no line to hold is the old way used.
    if (!topLine.current?.el.isConnected) el.scrollTop += el.scrollHeight - k.h;
    lastTop.current = el.scrollTop;
  }, [prevSrc]); // eslint-disable-line react-hooks/exhaustive-deps
  // Dec 16: the line at the top of the screen stays put whatever changes above it. The iPhone doesn't do this by itself
  // (no scroll anchoring in Safari), so when something above grew or shrank (the amud above coming in, phrase-by-phrase
  // English lined up by the AI arriving a few seconds later, a box filling in), the page jumped to another place in the
  // amud. Now the first line on the screen is noted on every scroll, and when anything in the page changes size the
  // view is moved by exactly what that line moved. (This took over the old watch on the amud above only.)
  const topLine = useRef<{ el: HTMLElement; y: number; st: number } | null>(null); // st: how far the page was scrolled then
  const noteTop = () => {
    const box = sc(); if (!box) return;
    const top = viewTop(box) + 8;
    for (const el of Array.from(bodyRef.current?.querySelectorAll<HTMLElement>('.sefer-flow [data-line]') ?? []) as HTMLElement[]) {
      const r = el.getBoundingClientRect();
      if (r.bottom > top) { topLine.current = { el, y: r.top, st: box.scrollTop }; return; }
    }
    topLine.current = null;
  };
  // Dec 21: how much the page itself moved that line: its move on the screen, less what he scrolled. (Without taking his
  // scrolling into account, a box growing just as he scrolled was missed, and a fast flick could be pulled back.)
  const holdTop = () => {
    const box = sc(), a = topLine.current;
    if (box && a && !hold.current && !restoring.current && a.el.isConnected) {
      const d = a.el.getBoundingClientRect().top - a.y + (box.scrollTop - a.st);
      if (Math.abs(d) > 0.5) { box.scrollTop += d; lastTop.current = box.scrollTop; }
    }
    noteTop();
  };
  useEffect(() => {
    const body = bodyRef.current, flow = body?.querySelector('.sefer-flow');
    if (!body || !flow || typeof ResizeObserver === 'undefined') return;
    const keep = holdTop;
    const ro = new ResizeObserver(keep);
    // Dec 21: whatever sits above the text too (the amud's intro, its boxes), not only the text: they come and go when the
    // page changes amud, and the view moved by their height.
    const watch = () => { ro.observe(flow); for (const el of Array.from(body.children)) ro.observe(el); for (const el of Array.from(flow.parentElement?.children ?? [])) ro.observe(el); };
    const mo = new MutationObserver(() => { keep(); watch(); });
    mo.observe(body, { childList: true });
    if (flow.parentElement && flow.parentElement !== body) mo.observe(flow.parentElement, { childList: true });
    watch();
    noteTop();
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [src?.ref, docScroll]); // eslint-disable-line react-hooks/exhaustive-deps
  // The amud above appeared: show its END (where you were heading), not its top. The view is placed so the last
  // lines of the amud above sit just above where you were. Done again after the phone's pull-down bounce settles,
  // since the bounce would otherwise snap the page back to the top.
  useEffect(() => {
    const el = sc();
    if (!el || !prevSrc || prevHeight.current === null || restoring.current) return;
    prevHeight.current = null;
    const place = () => {
      const pv = prevElRef.current;
      if (!pv) return;
      const bottom = pv.getBoundingClientRect().bottom - viewTop(el) + el.scrollTop; // the end of the amud above, in the page
      const target = Math.max(0, bottom - viewH(el) * 0.55);
      if (Math.abs(el.scrollTop - target) > 40 && el.scrollTop < target) el.scrollTop = target;
    };
    requestAnimationFrame(place);
    const t1 = window.setTimeout(place, 150), t2 = window.setTimeout(place, 450), t3 = window.setTimeout(place, 800);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); window.clearTimeout(t3); };
  }, [prevSrc]);
  const scrolled = useRef(false);
  // Which amud / perek is in the middle of the screen right now (the one above, this one, or the one below).
  const prevElRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState<'prev' | 'main' | 'next'>('main');
  const promoteTimer = useRef<number | null>(null);
  const promoteTo = useRef<{ ref: string; line: number; off: number } | null>(null);
  // Dec 21: the page he scrolled into (it became the main one under his finger). The layout effect below clears promoteTo
  // before the ordinary effects run, so they look here instead: he's already in his place, nothing may move him.
  const scrolledInto = useRef<{ ref: string; focus?: number } | null>(null);
  const cameByScroll = () => !!src && scrolledInto.current?.ref === src.ref;
  const turnedAt = useRef(0); // Dec 16: when the page last switched amud (the amud above isn't brought in while it settles)
  const lastTop = useRef(0);
  // Going in or out of full screen: keep your place on the page.
  useEffect(() => {
    const t = lastTop.current;
    if (!t) return;
    const r = requestAnimationFrame(() => { const el = sc(); if (el) el.scrollTop = t; });
    return () => cancelAnimationFrame(r);
  }, [docScroll]);
  const anchorNow = (): { line: number; off: number } | null => {
    const box = sc(); if (!box) return null;
    const top = viewTop(box) + 8;
    for (const el of Array.from(bodyRef.current?.querySelectorAll<HTMLElement>('.sefer-flow [data-line]') ?? []) as HTMLElement[]) {
      const r = el.getBoundingClientRect();
      if (r.bottom > top) { const n = Number(el.dataset.line); return n > 0 ? { line: n, off: r.top - viewTop(box) } : null; }
    }
    return null;
  };
  const putAnchor = (a: { line: number; off: number }) => {
    const box = sc(), el = bodyRef.current?.querySelector<HTMLElement>(`.sefer-flow [data-line="${a.line}"]`);
    if (!box || !el) return false;
    box.scrollTop += el.getBoundingClientRect().top - viewTop(box) - a.off;
    return true;
  };
  function onBodyScroll() {
    lastScrollAt.current = Date.now(); // Dec 2: a touch while the page is still moving only stops it (see toggleLine)
    holdTop(); // Dec 16: the line at the top, kept in place if something above changes size
    const el = sc();
    if (!el) return;
    const goingUp = el.scrollTop < lastTop.current - 1;
    lastTop.current = el.scrollTop;
    // Nov 26: the same going up. Scrolling up near the top, the amud before comes in above by itself, and the page stays
    // exactly where it was (see the ResizeObserver below); once he has scrolled up into it and stopped, it becomes the page.
    if (goingUp && prevRef && !prevSrc && prevState === 'idle' && !isComm && !restoring.current && !promoteTo.current && Date.now() - turnedAt.current > 900 && el.scrollTop < viewH(el) * 0.8) loadPrev(true);
    // Nov 30: also the line at the top of the screen and how far down it sits, so coming back lands on that line even
    // while the boxes above are still filling in (the pixel place alone moved once they had).
    if (src && !restoring.current) { const a = anchorNow(); kept.set(src.ref, { prev: prevSrc, next: nextSrc, top: el.scrollTop, at: Date.now(), ...(a ?? {}) }); }
    const mid = viewTop(el) + viewH(el) / 2;
    const pv = prevElRef.current?.getBoundingClientRect(), nx = endRef.current?.getBoundingClientRect();
    const where = prevSrc && pv && pv.bottom > mid ? 'prev' : nextSrc && nx && nx.top < mid ? 'next' : 'main';
    if (where !== inView) setInView(where);
    // Nov 26: no more stopping at the end of an amud. Nearing the end (a screen and a half before it), the next amud is
    // brought in below by itself (it was fetched quietly on opening, so it's there at once). Once he has scrolled into
    // it and stopped, it becomes the amud on the page (his place kept), so the one after it comes in the same way.
    if (nextRef && !nextSrc && nextState === 'idle' && !isComm && el.scrollTop + viewH(el) >= el.scrollHeight - viewH(el) * 1.5) loadNext();
    if (promoteTimer.current) window.clearTimeout(promoteTimer.current);
    if (prevSrc && onOpenExact && !isComm && !restoring.current && !(nextSrc && endRef.current && endRef.current.getBoundingClientRect().top <= viewTop(el) + 2)) {
      promoteTimer.current = window.setTimeout(() => {
        const box = sc(), pv = prevElRef.current;
        if (!box || !pv || !prevSrc) return;
        const top = viewTop(box);
        if (pv.getBoundingClientRect().bottom < top + viewH(box) - 2) return; // this amud still on the screen: not yet
        const lines: HTMLElement[] = Array.from(pv.querySelectorAll<HTMLElement>('[data-line^="p"]'));
        const first = lines.find((e: HTMLElement) => e.getBoundingClientRect().bottom > top + 8);
        const k = first ? Number((first.dataset.line ?? 'p1').slice(1)) : 1;
        promoteTo.current = { ref: prevSrc.ref, line: k, off: first ? first.getBoundingClientRect().top - top : 0 };
        carry.current = { ref: prevSrc.ref, prev: null, next: src };
        void turn(prevSrc.ref);
      }, 450);
    }
    if (nextSrc && onOpenExact && !isComm && !restoring.current) {
      promoteTimer.current = window.setTimeout(() => {
        const box = sc(), head = endRef.current;
        if (!box || !head || !nextSrc) return;
        const top = viewTop(box);
        if (head.getBoundingClientRect().top > top + 2) return; // this amud still on the screen: not yet
        const lines: HTMLElement[] = Array.from(head.querySelectorAll<HTMLElement>('[data-line^="n"]'));
        const first = lines.find((e: HTMLElement) => e.getBoundingClientRect().bottom > top + 8);
        const k = first ? Number((first.dataset.line ?? 'n1').slice(1)) : 1;
        promoteTo.current = { ref: nextSrc.ref, line: k, off: first ? first.getBoundingClientRect().top - top : 0 };
        carry.current = { ref: nextSrc.ref, prev: src, next: null };
        void turn(nextSrc.ref);
      }, 450);
    }
    // Where he is reading: the first line at the top of the view, once the scrolling settles (Recent and "pick up
    // where you left off" open there).
    if (onSeen && !restoring.current) {
      if (seenTimer.current) window.clearTimeout(seenTimer.current);
      const sid = sessionId, from = src?.ref;
      seenTimer.current = window.setTimeout(() => {
        const box = sc();
        if (!box || !src) return;
        // Only if the same session and text are still open (Nov 10: a note from the text just left, Yehoshua, was
        // saved under the session opened next, so Recent's Yoma opened Yehoshua).
        if (latest.current.sid !== sid || latest.current.ref !== from) return;
        const top = viewTop(box) + 8;
        const els = Array.from(bodyRef.current?.querySelectorAll<HTMLElement>('.sefer-flow [data-line]') ?? []);
        const el = els.find((e) => e.getBoundingClientRect().bottom > top);
        if (!el) return;
        const d = el.dataset.line ?? '';
        const s2 = d.startsWith('p') ? prevSrc : d.startsWith('n') ? nextSrc : src;
        const n = Number(d.replace(/^[pn]/, ''));
        if (s2 && n && !/ on /i.test(s2.ref)) { const w = wholePlace(s2.ref, s2.heRef, n); onSeen(w.ref, w.heRef, w.line); markBeen(w.ref, w.line); }
        // Nov 18: the exact spot, kept on this device: the line at the top, how far into it, and which AI boxes are
        // open under the lines (Explain, the line's chat, Sources, Ideas…), so reopening the app comes back right here.
        if (s2 === src && n) {
          const arr = (x: Set<number>) => Array.from(x);
          try { localStorage.setItem('chavrusa-spot', JSON.stringify({ ref: src.ref, line: n, off: Math.round(top - el.getBoundingClientRect().top), x: arr(xOpen), c: arr(cOpen), s: arr(sOpen), i: arr(iOpen), e: arr(eOpen), h: arr(hOpen), b: bOpen, at: Date.now() })); } catch { /* */ }
        }
      }, 800);
    }
  }
  const seenTimer = useRef<number | null>(null);
  const latest = useRef({ sid: sessionId, ref: src?.ref });
  latest.current = { sid: sessionId, ref: src?.ref };
  // Dec 1: ✨ Welcome back: opening an amud he learned before (half an hour ago or more), a card greets him.
  const [wb, setWb] = useState<{ ref: string; line: number; place: string } | null>(null);
  useEffect(() => {
    if (!src || / on /i.test(src.ref) || /:\d+(-\d+)?$/.test(src.ref) || embedded) return;
    const at = cameBack(src.ref, src.focus);
    if (at && settings.welcomeBack) setWb({ ref: src.ref, line: at, place: spellName(src.ref) });
  }, [src?.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nov 29: opening a text counts as being there, even before any scrolling (Home's "Return to your learning").
  useEffect(() => {
    // Dec 20: at once (it waited 1.5 seconds, and a quick look didn't count), and a text opened at a line or a range
    // ("Mishnah Keritot 1:2") counts too, as its whole perek / amud at that line (it used to be left out of Recent).
    if (!onSeen || !src || / on /i.test(src.ref)) return;
    const sid = sessionId, from = src.ref;
    const t = window.setTimeout(() => { if (latest.current.sid === sid && latest.current.ref === from) { const w = wholePlace(src.ref, src.heRef, src.focus ?? 1); onSeen(w.ref, w.heRef, w.line); } }, 250);
    return () => window.clearTimeout(t);
  }, [src?.ref, sessionId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (seenTimer.current) window.clearTimeout(seenTimer.current); }, []);
  // Nov 18: back to the exact spot after the app was closed: the same AI boxes open, and the screen where it was.
  const spotDone = useRef<string | null>(null);
  useEffect(() => {
    if (!src || isComm || spotDone.current === src.ref) return;
    spotDone.current = src.ref;
    if (cameByScroll()) return; // Dec 21: he scrolled into this amud: not "coming back" to it (it threw him to an older spot)
    let spot: { ref: string; line: number; off: number; x?: number[]; c?: number[]; s?: number[]; i?: number[]; e?: number[]; h?: number[]; b?: string | null; at: number } | null = null;
    try { spot = JSON.parse(localStorage.getItem('chavrusa-spot') ?? 'null'); } catch { /* */ }
    if (!spot || spot.ref !== src.ref || Date.now() - spot.at > 14 * 86400_000 || (src.focus && Math.abs(src.focus - spot.line) > 1)) return;
    const s0 = spot;
    const set = (a?: number[]) => new Set((a ?? []).filter((k) => k >= 0 && k < src.he.length));
    if (s0.x?.length) setXOpen(set(s0.x));
    if (s0.c?.length) setCOpen(set(s0.c));
    if (s0.s?.length) setSOpen(set(s0.s));
    if (s0.i?.length) setIOpen(set(s0.i));
    if (s0.e?.length) setEOpen(set(s0.e));
    if (s0.h?.length) setHOpen(set(s0.h));
    if (s0.b) setBOpen(s0.b);
    const put = () => {
      const box = sc(), el = bodyRef.current?.querySelector<HTMLElement>(`.sefer-flow [data-line="${s0.line}"]`);
      if (!box || !el) return;
      box.scrollTop += el.getBoundingClientRect().top - (viewTop(box) + 8) + s0.off;
    };
    // Nov 30: out of sight until it has settled there, and held there as the boxes fill in (land, above).
    landedRef.current = src.ref;
    land(put);
  }, [src?.ref]); // eslint-disable-line react-hooks/exhaustive-deps

  // The bumper: at the very top or bottom of an amud the page stops. A gentle extra push (pulling a little further
  // with your finger, or scrolling a little further with a mouse) brings in the previous / next amud.
  const touch = useRef<{ y: number; top: boolean; bottom: boolean } | null>(null);
  const atTop = (el: HTMLElement) => el.scrollTop <= 2;
  const atBottom = (el: HTMLElement) => el.scrollTop + viewH(el) >= el.scrollHeight - 2;
  const scrollFn = useRef(onBodyScroll);
  scrollFn.current = onBodyScroll;
  useEffect(() => {
    if (!docScroll) return;
    const f = () => scrollFn.current();
    window.addEventListener('scroll', f, { passive: true });
    return () => window.removeEventListener('scroll', f);
  }, [docScroll]);
  function onTouchStart(e: React.TouchEvent) {
    stopTouch.current = Date.now() - lastScrollAt.current < 150 ? Date.now() : 0; // the page was gliding: this touch stops it
    const el = sc();
    if (!el) return;
    touch.current = { y: e.touches[0].clientY, top: atTop(el), bottom: atBottom(el) };
  }
  function onTouchMove(e: React.TouchEvent) {
    const t = touch.current;
    if (!t) return;
    const dy = e.touches[0].clientY - t.y;
    if (t.bottom && dy < -45) { touch.current = null; loadNext(); }
    else if (t.top && dy > 45) { touch.current = null; loadPrev(); }
  }
  const wheelPush = useRef(0);
  function onWheel(e: React.WheelEvent) {
    const el = sc();
    if (!el) return;
    if ((e.deltaY > 0 && atBottom(el)) || (e.deltaY < 0 && atTop(el))) {
      wheelPush.current += e.deltaY;
      if (wheelPush.current > 160) { wheelPush.current = 0; loadNext(); }
      else if (wheelPush.current < -160) { wheelPush.current = 0; loadPrev(); }
    } else wheelPush.current = 0;
  }

  // Continuous scroll (the small button by Talk in Quiet chat): the text glides up at the chosen speed.
  // At the end of an amud it brings the next one in and keeps going. Touching the text stops it.
  const autoRef = useRef<{ speed: number; raf: number; last: number; carry: number }>({ speed: 0, raf: 0, last: 0, carry: 0 });
  const loadNextRef = useRef(loadNext);
  loadNextRef.current = loadNext;
  useEffect(() => {
    if (!embedded) return;
    const PX = [0, 14, 22, 34, 50, 72]; // pixels a second for speeds 1..5
    const stopAuto = () => {
      const a = autoRef.current;
      if (a.raf) cancelAnimationFrame(a.raf);
      a.raf = 0; a.speed = 0;
      bodyRef.current?.style.removeProperty('--auto-sub');
      if (bodyRef.current) delete bodyRef.current.dataset.auto;
    };
    const step = (t: number) => {
      const a = autoRef.current, el = sc();
      if (!a.speed || !el) { a.raf = 0; return; }
      const dt = a.last ? Math.min(0.1, (t - a.last) / 1000) : 0;
      a.last = t;
      a.carry += PX[a.speed] * dt;
      const move = Math.floor(a.carry);
      if (move >= 1) { a.carry -= move; el.scrollTop += move; }
      bodyRef.current?.style.setProperty('--auto-sub', a.carry.toFixed(3)); // Dec 16: glide between whole pixels (see desk.css)
      if (el.scrollTop + viewH(el) >= el.scrollHeight - 4) loadNextRef.current();
      a.raf = requestAnimationFrame(step);
    };
    const on = (e: Event) => {
      const speed = Number((e as CustomEvent).detail?.speed ?? 0);
      const a = autoRef.current;
      if (!speed) { stopAuto(); return; }
      a.speed = Math.min(5, Math.max(1, speed));
      a.last = 0; a.carry = 0;
      if (bodyRef.current) bodyRef.current.dataset.auto = 'on';
      if (!a.raf) a.raf = requestAnimationFrame(step);
    };
    const touched = () => { if (autoRef.current.speed) { stopAuto(); window.dispatchEvent(new Event('chavrusa-autoscroll-stopped')); } };
    window.addEventListener('chavrusa-autoscroll', on);
    const body = bodyRef.current;
    body?.addEventListener('touchstart', touched, { passive: true });
    body?.addEventListener('wheel', touched, { passive: true });
    return () => {
      stopAuto();
      window.removeEventListener('chavrusa-autoscroll', on);
      body?.removeEventListener('touchstart', touched);
      body?.removeEventListener('wheel', touched);
    };
  }, [embedded, docScroll]);

  // Previous / next amud, perek or siman: open it as the page in front of you.
  const [turning, setTurning] = useState(false);
  const turningRef = useRef(false);
  async function turn(ref: string) {
    if (!onOpenExact) { void onOpenRef(ref); return; }
    setTurning(true); turningRef.current = true;
    try { await onOpenExact(ref); } finally { setTurning(false); turningRef.current = false; }
  }
  // Dec 1: a text picked in the Library: the ‹ goes back to the Library, where he was (the perakim of that sefer), not
  // Home. It stays so while he reads on into the next perek; a text opened any other way goes back Home as before.
  const libPick = useRef(false), libReopened = useRef(false);
  const [libBackOn, setLibBackOn] = useState(false);
  useEffect(() => {
    if (!src?.ref) return;
    if (libPick.current) { libPick.current = false; setLibBackOn(true); } else if (!cameByScroll() && !turningRef.current) setLibBackOn(false);
  }, [src?.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const go = (e: Event) => { const d = (e as CustomEvent<{ handled: boolean }>).detail; if (!libBackOn || !src || showLib) return; if (d) d.handled = true; libReopened.current = true; setShowLib(true); };
    window.addEventListener('chavrusa-back-lib', go);
    return () => window.removeEventListener('chavrusa-back-lib', go);
  }, [libBackOn, src, showLib]);
  // A new amud opened: start at its top (unless the chavrusa put us on a later line).
  useEffect(() => {
    scrolled.current = false;
    if (restoring.current || (src?.focus && src.focus > 1) || cameByScroll()) return;
    const t = window.setTimeout(() => { sc()?.scrollTo({ top: 0 }); }, 30);
    return () => window.clearTimeout(t);
  }, [src?.ref]);
  // Nov 26: the next amud just became the page: put him back on the line he was reading, at the same height.
  useLayoutEffect(() => {
    const p = promoteTo.current;
    if (!p || !src || p.ref !== src.ref.replace(/:\d+(-\d+)?$/, '') && p.ref !== src.ref) return;
    promoteTo.current = null;
    scrolledInto.current = { ref: src.ref, focus: src.focus };
    turnedAt.current = Date.now();
    const put = () => {
      const box = sc(), el = bodyRef.current?.querySelector<HTMLElement>(`.sefer-flow [data-line="${p.line}"]`);
      if (box && el) box.scrollTop += el.getBoundingClientRect().top - viewTop(box) - p.off;
    };
    put(); // Dec 16: at once, before the screen is painted (it runs as a layout effect now)
    // Dec 21: and only once. (It was put back again 40, 120 and 400 ms later; in a fast flick the page keeps gliding, and
    // each of those pulled him back.) As things fill in above, the top line is held in its place by the keeper above.
    topLine.current = null;
    const ts = [window.setTimeout(noteTop, 0)];
    ts.push(window.setTimeout(() => window.dispatchEvent(new Event('scroll')), 700)); // the bottom buttons re-measure (ViewportFix)
    return () => ts.forEach((t) => window.clearTimeout(t));
  }, [src?.ref]); // eslint-disable-line react-hooks/exhaustive-deps

  // (After all the effects above: a page opened any other way later, even the same one, is opened as usual.)
  useEffect(() => { if (scrolledInto.current && scrolledInto.current.ref !== src?.ref) scrolledInto.current = null; }, [src?.ref]);

  // The text keeps going: under the last line, the next amud / perek appears by itself (when you reach the end
  // or scroll down to it), and you can tap a line there to learn on from it. Free, straight from Sefaria.
  const nextRef = src && !isComm && !/:\d+(-\d+)?$/.test(src.ref) ? nextSection(src.ref) : null;
  // Notes on the line (Settings → Extras): this text's notes, an open editor, and reload when one is added by voice.
  type LineNote = { id: string; ref: string; n: number; text: string; created: string; on?: string; quote?: string; audio?: string };
  const [notes, setNotes] = useState<LineNote[]>([]);
  const [noteFor, setNoteFor] = useState<number | null>(null);
  const [mapOpen, setMapOpen] = useState(false); // the sugya map (Settings → Extras)
  const [reviewOpen, setReviewOpen] = useState(false); // review questions (Settings → Extras)
  // Back (the phone's or browser's) closes the map, the review questions, or the Library (lib/back).
  useBackLayer(mapOpen, () => setMapOpen(false));
  useBackLayer(reviewOpen, () => setReviewOpen(false));
  // The amud buttons, also at the top of the amud before and after this one (Nov 11: scrolled up into 6a, there were
  // none). On another amud, a tap first makes it the one in front, then opens (the source sheet opens at once).
  const [sheetFor, setSheetFor] = useState<SourceData | null>(null); // the source sheet, shown inside the app
  const pendingAmud = useRef<{ ref: string; what: 'map' | 'review' | 'listen' } | null>(null);
  useEffect(() => {
    const p = pendingAmud.current;
    if (!p || src?.ref !== p.ref) return;
    pendingAmud.current = null;
    window.setTimeout(() => { if (p.what === 'map') setMapOpen(true); else if (p.what === 'review') setReviewOpen(true); else setListenOpen(true); }, 300);
  }, [src?.ref]);
  const hubOn = settings.aiHub !== false;
  const amudRow = (s2: SourceData, main: boolean) => {
    if (hubOn) return null; // the ✦ has them (AiHub)
    const show = (settings.sugyaMap || settings.review || settings.listenDaf !== false || settings.sourceSheet !== false || (main && amudButtons.length > 0)) && !/:\d+(-\d+)?$/.test(s2.ref) && !/^Mine /.test(s2.ref);
    if (!show) return null;
    const open = (what: 'map' | 'review' | 'listen') => {
      if (main) { if (what === 'map') setMapOpen(true); else if (what === 'review') setReviewOpen(true); else setListenOpen((o) => !o); return; }
      pendingAmud.current = { ref: s2.ref, what };
      void onOpenExact?.(s2.ref);
    };
    return (
      <div className="smap-btns">
        {settings.sugyaMap && <button className="smap-btn" onClick={() => open('map')}>🗺 {kind === 'tanakh' || kind === 'mishnah' ? 'Perek map' : 'Sugya map'}</button>}
        {settings.review && <button className="smap-btn" onClick={() => open('review')}>✓ Review questions</button>}
        {settings.sourceSheet !== false && kind !== 'none' && <button className="smap-btn" onClick={() => setSheetFor(s2)}>📄 Source sheet</button>}
        {settings.listenDaf !== false && kind !== 'none' && <button className={`smap-btn ${main && listenOpen ? 'on' : ''}`} onClick={() => open('listen')}>🎧 Listen</button>}
        {main && amudButtons.map((b) => <button key={b.id} className={`smap-btn ${topOpen === b.id ? 'on' : ''}`} onClick={() => setTopOpen(topOpen === b.id ? null : b.id)}><span className="ai-star">✦</span> {b.name}</button>)}
      </div>
    );
  };
  const [noteText, setNoteText] = useState('');
  const [noteAudio, setNoteAudio] = useState<string | null>(null); // a voice note recorded in the box (VoiceNote)
  const loadNotes = () => { if (settings.notes !== false && src?.ref) fetch(`/api/notes?ref=${encodeURIComponent(src.ref)}`).then((r) => r.json()).then((d) => setNotes(d.notes ?? [])).catch(() => {}); else setNotes([]); };
  useEffect(loadNotes, [src?.ref, settings.notes]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = () => loadNotes(); window.addEventListener('notes-changed', f); window.addEventListener('chavrusa-notes', f); return () => { window.removeEventListener('notes-changed', f); window.removeEventListener('chavrusa-notes', f); }; }); // eslint-disable-line react-hooks/exhaustive-deps
  const saveNote = async (n: number) => {
    const text = noteText.trim();
    if ((!text && !noteAudio) || !src) return;
    await fetch('/api/notes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: src.ref, n, text, ...(noteAudio ? { audio: noteAudio } : {}) }) }).catch(() => {});
    setNoteFor(null); setNoteText(''); setNoteAudio(null); loadNotes();
  };
  const dropNote = async (id: string) => { await fetch(`/api/notes?id=${id}`, { method: 'DELETE' }).catch(() => {}); loadNotes(); };
  const [nextSrc, setNextSrc] = useState<SourceData | null>(restoring.current?.next ?? null);
  const [nextState, setNextState] = useState<'idle' | 'loading' | 'none'>('idle');
  // Dec 21: the page changed: the amudim above and below it change in the very same drawing (set while rendering, not in
  // an effect after it). Before, the page was drawn once with the old neighbor still there (the same amud twice), he was
  // put on his line, and then the extra amud was taken away: the view jumped by a whole amud, back and forth, on an
  // iPhone (Chrome covers it up by itself). This was the flash and the lost place when scrolling past an amud.
  const [aroundRef, setAroundRef] = useState(src?.ref);
  if (src?.ref !== aroundRef) {
    setAroundRef(src?.ref);
    if (!restoring.current) {
      const c = carried();
      setPrevSrc(c?.prev ?? null); setPrevState('idle'); setInView('main');
      setNextSrc(c?.next ?? null); setNextState('idle');
    }
  }
  useEffect(() => { carry.current = null; }, [src?.ref]);
  // Coming back: the same amudim, and the same place on the page (again as the page settles).
  useEffect(() => {
    const k = restoring.current;
    if (!k) return;
    const put = () => { const el = sc(); if (!el) return; if (!(k.line && putAnchor({ line: k.line, off: k.off ?? 0 }))) el.scrollTop = k.top; lastTop.current = el.scrollTop; };
    if (src) landedRef.current = src.ref;
    land(put); // Nov 30: in one go (see land)
    const done = window.setTimeout(() => { restoring.current = null; }, 1000);
    return () => { window.clearTimeout(done); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Remember the place as he reads.
  useEffect(() => { if (src && !restoring.current) kept.set(src.ref, { prev: prevSrc, next: nextSrc, top: lastTop.current, at: Date.now() }); }, [src?.ref, prevSrc, nextSrc]); // eslint-disable-line react-hooks/exhaustive-deps
  function loadNext() {
    if (!nextRef || nextSrc || nextState !== 'idle') return;
    setNextState('loading');
    void fetchAhead(nextRef).then((s) => { if (s) { setNextSrc(s); setNextState('idle'); } else setNextState('none'); });
  }
  // Fetch the neighbors quietly (a moment after opening, so the amud itself comes first). Nothing is shown until the pull.
  useEffect(() => {
    if (!src || isComm) return;
    const t = window.setTimeout(() => { if (nextRef) void fetchAhead(nextRef); if (prevRef) void fetchAhead(prevRef); }, 250); // Dec 1: sooner (was 700)
    return () => window.clearTimeout(t);
  }, [src?.ref]);
  // Dec 1: short sections (a siman of Kitzur) ran out before the one after was fetched, and the page stopped at the
  // end until it came. Now, once the next (or previous) section is in, the one after it (or before it) is fetched too.
  useEffect(() => { if (!nextSrc) return; const r = nextSection(nextSrc.ref); if (r) void fetchAhead(r); }, [nextSrc?.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!prevSrc) return; const r = prevSection(prevSrc.ref); if (r) void fetchAhead(r); }, [prevSrc?.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  const endRef = useRef<HTMLDivElement | null>(null);
  // Dec 1: Sentence by sentence, lined up by the AI where the English is a free translation (no marked literal words)
  const freeEn = (x: SourceData | null | undefined) => !!x && !x.enB?.some(Boolean);
  // Dec 13: and Phrase by phrase, for the lines the free lining-up can't do (any text; the server picks those lines).
  // Dec 19: the English right under each Hebrew word (or phrase), right to left; then not also lined up or below.
  const uw = settings.underWord === 'word' || settings.underWord === 'phrase' ? settings.underWord : null;
  const plainOf = (t: string) => t.replace(/<[^>]+>/g, '').replace(/[\u0002\u0003]/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  // Dec 19: …or the library's English (Steinsaltz on the Gemara), phrase by phrase: his words for each Hebrew phrase,
  // lined up by the AI (once per amud, kept), his translation in bold and his added explanation lighter.
  const uwSef = !!uw && settings.underSrc === 'sefaria';
  // Dec 20: English under each word, justified: the first word of each row flush with the right edge, the last word of a
  // full row flush with the left edge (a cell is as wide as its English, so its Hebrew is pushed to the cell's outer
  // side). Which word ends a row is known only after layout, so it is marked here, and again when the width changes.
  useEffect(() => {
    const body = bodyRef.current;
    if (!uw || !body || typeof ResizeObserver === 'undefined') return;
    let raf = 0;
    const mark = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        for (const g of Array.from(body.querySelectorAll<HTMLElement>('.sefer-flow .rd-tr')) as HTMLElement[]) {
          const cells = Array.from(g.querySelectorAll<HTMLElement>(':scope > .sm-tr-cell')) as HTMLElement[];
          cells.forEach((c, k) => {
            const nx = cells[k + 1], pv = cells[k - 1];
            const start = !pv || c.offsetTop > pv.offsetTop + 4, end = !start && !!nx && nx.offsetTop > c.offsetTop + 4;
            if (c.classList.contains('row-start') !== start) c.classList.toggle('row-start', start);
            if (c.classList.contains('row-end') !== end) c.classList.toggle('row-end', end);
          });
        }
      });
    };
    const ro = new ResizeObserver(mark);
    ro.observe(body);
    const mo = new MutationObserver(mark);
    mo.observe(body, { childList: true, subtree: true });
    mark();
    return () => { ro.disconnect(); mo.disconnect(); cancelAnimationFrame(raf); };
  }, [uw]);
  const underGrid = (ref: string, i: number, line: string, en: string | undefined) => {
    if (uwSef) {
      const sec = src && ref === src.ref ? src : nextSrc && ref === nextSrc.ref ? nextSrc : prevSrc && ref === prevSrc.ref ? prevSrc : null;
      const al = sec === src ? alMain : sec === nextSrc ? alNext : alPrev;
      const enB = sec?.enB?.[i];
      const a = al?.[String(i + 1)], hs = voicePhrases(line);
      const ens = a && a.length === hs.length ? reBold(a, enB) : null;
      const pieces = ens ? hs.map((he, k) => ({ he, en: ens[k] })) : en ? pairPhrases(line, enB, en, 'phrase') : null;
      if (pieces?.length) return (
        <div className="sm-tr rd-tr rd-st" dir="rtl"><span className="num">{i + 1}</span>
          {pieces.map((pc, k) => <span key={k} className="sm-tr-cell"><span className="sm-tr-he il-he">{showHe(pc.he)}</span><span className="sm-tr-tr il-en" dir="ltr"><BoldEn text={pc.en} /></span></span>)}
        </div>
      );
      // Not lined up yet (the first time, for a few seconds): the line and its English as usual.
      return <><div className="he">{showHe(line)}<span className="num">{i + 1}</span></div>{en && <div className="en">{enB ? <BoldEn text={enB} /> : yeshivishEnglish(en)}</div>}</>;
    }
    return <TrInline refText={ref.replace(/:\d+(-\d+)?$/, '')} n={i + 1} he={plainOf(showHe(line))} en={plainOf(en ?? '')} by={uw ?? 'word'} lang="en" quick cls="rd-tr" heCls="il-he" trCls="il-en" lead={<span className="num">{i + 1}</span>}
      plain={<><div className="he">{showHe(line)}<span className="num">{i + 1}</span></div>{en && <div className="en">{yeshivishEnglish(en)}</div>}</>} />;
  };
  const alPh = !!settings.interlinear && settings.ilBy !== 'sentence';
  const alWant = !!settings.interlinear && settings.ilBy === 'sentence';
  const alBy = uwSef ? 'phrase-all' as const : alPh ? (settings.ilAiAll ? 'phrase-all' as const : 'phrase' as const) : 'sentence' as const;
  const alMain = useSentAlign(src?.ref, alPh || uwSef ? !isComm : alWant && freeEn(src), alBy);
  const alNext = useSentAlign(nextSrc?.ref, alPh || uwSef ? !isComm : alWant && freeEn(nextSrc), alBy);
  const alPrev = useSentAlign(prevSrc?.ref, alPh || uwSef ? !isComm : alWant && freeEn(prevSrc), alBy);
  const aligned = (al: Record<string, string[]> | null, line: string, n: number, want: boolean, pairs: { he: string; en: string }[] | null) => {
    const a = al?.[String(n)]; if (!a || !want) return pairs;
    if (alPh) { if (pairs && !settings.ilAiAll) return pairs; const hs = voicePhrases(line); const eb = (al === alMain ? src : al === alNext ? nextSrc : al === alPrev ? prevSrc : null)?.enB?.[n - 1]; const ens = reBold(a, eb); return a.length === hs.length ? hs.map((he, k) => ({ he, en: ens[k] })) : pairs; }
    if (!pairs) return pairs;
    const hs = heSentences(line); return a.length === hs.length ? hs.map((he, k) => ({ ...pairs[0], he, en: a[k] })) : pairs;
  };
  const nextOutline = useOutline(nextSrc?.ref, !!settings.outline && settings.lineAi !== 'off' && !!nextSrc && wantSteps(nextSrc?.ref));
  const prevOutline = useOutline(prevSrc?.ref, !!settings.outline && settings.lineAi !== 'off' && !!prevSrc && wantSteps(prevSrc?.ref));
  const nextPshat = usePshat(nextSrc?.ref, !!settings.pshat && settings.lineAi === 'all' && !!nextSrc && wantPshat(nextSrc?.ref));
  const prevPshat = usePshat(prevSrc?.ref, !!settings.pshat && settings.lineAi === 'all' && !!prevSrc && wantPshat(prevSrc?.ref));
  const introOn = settings.amudIntro !== false;
  const intro = useIntro(src?.ref, introOn && !isComm);
  // Dec 21: the written Big picture first: an Intro before every line, where we are and what's coming up.
  const liOn = settings.lineIntro !== false;
  const lineIntros = useLineIntros(src?.ref, liOn && !isComm);
  const nextLineIntros = useLineIntros(nextSrc?.ref, liOn && !!nextSrc);
  const prevLineIntros = useLineIntros(prevSrc?.ref, liOn && !!prevSrc);
  const nextIntro = useIntro(nextSrc?.ref, introOn && !!nextSrc);
  const prevIntro = useIntro(prevSrc?.ref, introOn && !!prevSrc);
  // A commentary opened as its own text ("Learn it in the Sefer"): with summaries on, each comment gets its summary here too.
  const [ownGists, setOwnGists] = useState<{ ref: string; list: string[]; state: 'loading' | 'done' | 'failed' } | null>(null);
  useEffect(() => {
    setOwnGists(null);
    if (!src || !isComm || !settings.commSummary || !src.he.length) return;
    const title = src.ref.split(/ on /i)[0];
    const refs = src.he.map((_, i) => `${src.ref}:${i + 1}`);
    let gone = false;
    setOwnGists({ ref: src.ref, list: [], state: 'loading' });
    fetch('/api/gist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, section: src.ref, refs }) })
      .then((r) => r.json())
      .then((d) => { if (gone) return; const g = d.gists ?? {}; const list = refs.map((r) => g[r] ?? ''); setOwnGists({ ref: src.ref, list, state: list.some(Boolean) ? 'done' : 'failed' }); })
      .catch(() => { if (!gone) setOwnGists({ ref: src.ref, list: [], state: 'failed' }); });
    return () => { gone = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src?.ref, isComm, settings.commSummary]);
  // …and a way back to the text you were learning.
  const mainIdx = (() => { for (let k = sources.length - 1; k >= 0; k--) if (!/ on /i.test(sources[k].ref)) return k; return -1; })();
  const tg = useTargum(src?.ref, !!settings.onkelos);
  const nextTg = useTargum(nextSrc?.ref, !!settings.onkelos && !!nextSrc);
  const prevTg = useTargum(prevSrc?.ref, !!settings.onkelos && !!prevSrc);
  const tgBox = (t: { he: string[]; en: string[] }, i: number) => (t.he[i] ? (
    <div className="tg" onClick={(e) => { e.stopPropagation(); if (dbl && !(e.target as HTMLElement).closest("button")) tap(() => {}); }}>
      <span className="tg-label">Onkelos</span>
      <div className="he tg-he">{showHe(t.he[i])}</div>
      {canTranslate && showAll && t.en[i] && <div className="tg-en">{yeshivishEnglish(t.en[i])}</div>}
    </div>
  ) : null);
  const introBox = (t: string) => (t ? <div className={`amud-intro ${isHebText(t) ? 'he-note' : ''}`} dir={isHebText(t) ? 'rtl' : 'ltr'}><span>✦ Intro · this {sectionWord(src?.ref ?? '')}</span><div className="ai-note left">Written by AI · AI makes mistakes</div>{t}</div> : null);

  async function aiTranslate(key: string, text: string) {
    setLoading(key);
    try {
      const res = await fetch('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, sessionId }) });
      const data = await res.json();
      setAiText((m) => ({ ...m, [key]: data.translation ?? data.error ?? 'Translation failed.' }));
    } finally { setLoading(null); }
  }

  // Tap a line: that's where we learn from (highlighted; the Chavrusa and the voice start there).
  // With translations hidden, the tap also shows that line's translation.
  // Quiet chat: a single tap waits a moment, so a double tap (full screen) doesn't also move your place.
  const tapRef = useRef<{ t: number; timer: number | null }>({ t: 0, timer: null });
  function tap(run: () => void) {
    if (dblDone.current) return; // Nov 27: this tap was the second of a double tap, already handled (below)
    const r = tapRef.current!; const now = Date.now();
    if (now - r.t < 320) { if (r.timer) window.clearTimeout(r.timer); r.timer = null; r.t = 0; setWordOn(null); onDoubleTap?.(); return; }
    r.t = now; r.timer = window.setTimeout(() => { r.timer = null; run(); }, 300);
  }
  const dbl = embedded && !!onDoubleTap;
  // Nov 16: a double tap inside the boxes under a line (Full depth explanation, Back and forth, Where it goes, a
  // commentary) also goes in and out of full screen; those boxes keep single taps to themselves.
  const boxTap = useRef(0);
  const dblDone = useRef(false);
  useEffect(() => {
    const el = bodyRef.current;
    if (!dbl || !el) return;
    // Nov 27: everywhere on the page now (the space beside the commentary buttons, between boxes, the margins), not
    // only inside the boxes; only the buttons, links and fields themselves keep their taps. One place decides, so the
    // text's own tap doesn't count it a second time.
    const on = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest('button, a, input, textarea, select, label, [contenteditable], [role="button"], .wordbox, .word-pop')) { boxTap.current = 0; return; }
      const now = Date.now();
      if (now - boxTap.current < 320) {
        boxTap.current = 0;
        const r = tapRef.current; if (r?.timer) { window.clearTimeout(r.timer); r.timer = null; } if (r) r.t = 0;
        setWordOn(null);
        dblDone.current = true; window.setTimeout(() => { dblDone.current = false; }, 0);
        onDoubleTap?.();
      } else boxTap.current = now;
    };
    el.addEventListener('click', on, true);
    return () => el.removeEventListener('click', on, true);
  });
  // Nov 30: a tap never moves the text. The sentence (or line) tapped stays exactly where it was on the screen while
  // the line's buttons open below it, the last line's fold away above it, and anything else comes in (Rashi, the ✦…):
  // only what is below it moves down. Held for a second and a half, or until he scrolls.
  const hold = useRef<{ i: number; k: number; y: number; fix: () => void; end: () => void } | null>(null);
  function holdTap(i: number, k: number, el: HTMLElement | null) {
    hold.current?.end();
    if (!el) return;
    const y = el.getBoundingClientRect().top;
    const find = () => {
      const line = bodyRef.current?.querySelector<HTMLElement>(`.sefer-flow [data-line="${i + 1}"]`);
      if (!line) return null;
      if (k >= 0) { const p = line.querySelectorAll<HTMLElement>('.il-pair')[k]; if (p) return p; }
      return line;
    };
    let target: HTMLElement | null = el;
    const fix = () => {
      if (!target?.isConnected) target = find();
      const box = sc(); if (!target || !box) return;
      const d = target.getBoundingClientRect().top - y;
      if (Math.abs(d) > 0.5) box.scrollTop += d;
    };
    const flow = bodyRef.current?.querySelector('.sefer-flow');
    const ro = flow && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fix) : null;
    if (flow) ro?.observe(flow);
    const evs = ['touchmove', 'wheel', 'keydown'] as const;
    const end = () => { ro?.disconnect(); window.clearTimeout(tm); evs.forEach((e) => window.removeEventListener(e, end)); if (hold.current?.end === end) hold.current = null; };
    const tm = window.setTimeout(end, 1500);
    evs.forEach((e) => window.addEventListener(e, end, { passive: true, once: true }));
    hold.current = { i, k, y, fix, end };
  }
  useLayoutEffect(() => { hold.current?.fix(); }, [picked, open]);
  // Nov 30: in a line shown sentence by sentence, a tap on another sentence of the open line moves to it (and the glow
  // with it) instead of closing the line's buttons; a tap on the same sentence closes them, as before.
  const lastPiece = useRef<{ i: number; k: number } | null>(null);
  const lastScrollAt = useRef(0), stopTouch = useRef(0);
  function toggleLine(i: number, k?: number, at?: HTMLElement | null) {
    // Dec 2: a touch that only stops the page gliding isn't a tap on a line (it opened that line's buttons, folded the
    // last ones away and held the page: a blank flash and a small jump, a few times an amud).
    if (stopTouch.current && Date.now() - stopTouch.current < 1500) { stopTouch.current = 0; return; }
    if (at !== undefined) holdTap(i, k ?? -1, at);
    if (k != null && k >= 0) {
      const lp = lastPiece.current;
      lastPiece.current = { i, k };
      if (lp && lp.i === i && lp.k !== k && (embedded ? picked === i : open.has(i))) { tappedLine.current = src ? { ref: src.ref, n: i + 1, at: Date.now() } : null; return; }
    } else lastPiece.current = null;
    if (embedded) { setPicked((p) => (p === i ? null : i)); if (listOpen === i) setListOpen(null); }
    if (src) tappedLine.current = { ref: src.ref, n: i + 1, at: Date.now() };
    setMkLines((m) => (m.has(i) ? m : new Set(m).add(i)));
    if (src && onPoint && !/ on /i.test(src.ref)) onPoint(src, i + 1);
    if (!canTranslate || showAll) return;
    setOpen((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; });
  }

  // After the ✦ opens a box under a line, bring that box into view (a line can be long: it scrolls to the new box).
  // Nov 27: a choice made from the line's ✦ opens right there: the page isn't scrolled to the line's start (the ✦ brings
  // the new box to where he tapped instead), and Learn with me doesn't move the page for its first line.
  const fromStar = useRef(false);
  const lwmStill = useRef(false);
  const showLine = (i: number) => {
    if (fromStar.current) return;
    const ln = () => bodyRef.current?.querySelector(`[data-line="${i + 1}"]`);
    const before = new Set(ln()?.querySelectorAll('.line-x') ?? []);
    window.setTimeout(() => {
      const fresh = [...(ln()?.querySelectorAll('.line-x') ?? [])].find((b) => !before.has(b));
      (fresh ?? ln())?.scrollIntoView({ block: fresh ? 'center' : 'start', behavior: 'smooth' });
    }, 160);
  };
  const addIn = (set: (f: (x: Set<number>) => Set<number>) => void, i: number) => { showLine(i); set((x) => new Set(x).add(i)); };
  const toAmud = () => window.setTimeout(() => amudTop.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80);
  // Learn with me (from a line, or from the top) and this line's piece of the map (Nov 15): whole sections only.
  const [lwmAt, setLwmAt] = useState<number | null>(null);
  const [taitchAt, setTaitchAt] = useState<number | null>(null); // Nov 29: Read & translate, from this line (1-based)
  const [flashAt, setFlashAt] = useState<number | null>(null);
  const [flashMode, setFlashMode] = useState<'line' | undefined>(undefined); // Dec 20: Aa → Line by line opens it with the whole line falling in // Dec 19: ⚡ One word at a time, from this line
  const [peekAt, setPeekAt] = useState<number | null>(null);
  // Nov 18: Learn with me carries on into the next amud (or perek) without closing, from its first line.
  const lwmCarry = useRef(false);
  useEffect(() => { setLwmAt(lwmCarry.current ? 1 : null); lwmCarry.current = false; setPeekAt(null); }, [src?.ref]);
  const wholeSec = !!src && aiX && !/:\d+(-\d+)?$/.test(src.ref);
  // Learn with me by voice: start the call; if one is on, end it and start again (the new one leads).
  const [voiceRestart, setVoiceRestart] = useState(false);
  useEffect(() => { if (voiceRestart && talk && !talk.on) { setVoiceRestart(false); window.setTimeout(() => talk.toggle(), 700); } }, [voiceRestart, talk?.on]); // eslint-disable-line react-hooks/exhaustive-deps
  const voiceLead = talk ? () => { if (talk.on) { setVoiceRestart(true); talk.toggle(); } else talk.toggle(); } : undefined;
  const goLine = (n: number) => window.setTimeout(() => bodyRef.current?.querySelector(`[data-line="${n}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60);
  // The ✦ (Nov 15, simplified): four everyday tools on top, the rest under More. "Learn with me" starts at the line (or
  // the top); "Map" opens this line's part of the map (with a Full map button), or the whole map when no line is chosen.
  const mapOn = !!settings.sugyaMap && !!src && !/:\d+(-\d+)?$/.test(src.ref) && !/^Mine /.test(src.ref);
  // Nov 16, simplified: three things about the line — learn it with me, ask about it, see where it goes.
  // (What it was before: project doc "AI menu and line buttons before simplifying".)
  const whereCounts = (at: number) => {
    const L = src && rel?.ref === src.ref ? rel.lines[partNum(at)] : undefined;
    const gm = kind === 'gemara' || kind === 'mishnah';
    return {
      sources: L && settings.lineSources !== false ? sourcesCount(L) : 0,
      elsewhere: L && gm && settings.elsewhere !== false ? L.parallels.length : 0,
      halacha: L && gm && settings.halachaTrail !== false ? L.halacha.length : 0,
    };
  };
  const openWhere = (at: number) => {
    const c = whereCounts(at);
    setWTab(c.sources ? 'sources' : c.elsewhere ? 'elsewhere' : 'halacha');
    showLine(at); setWOpen(at);
  };
  const hubMain = (at: number | null): HubAction[] => {
    if (!src) return [];
    const c = at != null ? whereCounts(at) : null;
    const askOn = at != null && aiX && (settings.explainLine !== false || settings.lineChat !== false);
    return [
      ...(wholeSec ? [{ label: '✦ Learn with me (I’ll lead)', run: () => setLwmAt(at != null ? at + 1 : 1) }] : []),
      ...(src.he.length ? [{ label: '🔤 Read & translate', run: () => setTaitchAt(at != null ? at + 1 : 1) }] : []), // Nov 29
      ...(src.he.length && !isComm ? [{ label: '⚡ One word at a time', run: () => setFlashAt(at != null ? at + 1 : 1) }] : []), // Dec 19
      ...(askOn ? [{ label: '✦ Ask about this line (you lead)', run: () => { if (settings.explainLine !== false) addIn(setXOpen, at!); if (settings.lineChat !== false) addIn(setCOpen, at!); } }] : []),
      ...(at != null && c && (c.sources || c.elsewhere || c.halacha || mapOn) ? [{ label: '⇄ Where it goes', run: () => openWhere(at) }] : []),
      ...(at != null && lineX && settings.byHeart !== false && (kind === 'mishnah' || /^Pirkei Avot/.test(src.ref) || (kind === 'tanakh' && settings.byHeart === true)) ? [{ label: '🧠 By heart', run: () => addIn(setHeartOpen, at) }] : []),
      // Nov 16, Focus help: where you are, in a sentence; and a quiet call that keeps you company while you read.
      ...(wholeSec && settings.whereWasI !== false ? [{ label: '↩ Where was I?', run: () => window.dispatchEvent(new CustomEvent('chavrusa-where', { detail: at != null ? at + 1 : undefined })) }] : []),
      ...(wholeSec && voiceLead && settings.sitWithMe !== false ? [{ label: '🎙 Sit with me while I learn', run: () => { setVoiceGuide({ mode: 'sit', at: `${src.ref.replace(/:\d+(-\d+)?$/, '')}:${at != null ? at + 1 : 1}` }); voiceLead(); } }] : []),
    ];
  };
  const hubAmud: HubAction[] = !src || /:\d+(-\d+)?$/.test(src.ref) || /^Mine /.test(src.ref) ? [] : [
    ...(settings.review ? [{ label: '✓ Review questions', run: () => { setReviewOpen(true); toAmud(); } }] : []),
    ...(settings.sourceSheet !== false && kind !== 'none' ? [{ label: '📄 Source sheet', run: () => setSheetFor(src) }] : []),
    ...(settings.listenDaf !== false && kind !== 'none' ? [{ label: '🎧 Listen', run: () => { setListenOpen(true); toAmud(); } }] : []),
    ...amudButtons.map((b) => ({ label: `✦ ${b.name}`, run: () => { setTopOpen(b.id); toAmud(); } })),
  ];
  // Nov 16: every AI tool is in the ✦. The page's own: the sugya map, a chat about the whole page, review, listen.
  const hubMore = (at: number | null): HubAction[] => [
    ...(src && embedded && kind !== 'none' ? [
      { label: `🗺 ${kind === 'tanakh' || kind === 'mishnah' ? 'Perek map' : 'Sugya map'}`, run: () => { setMapOpen(true); toAmud(); } },
      { label: '✦ Ask about the whole page', run: () => window.dispatchEvent(new Event('chavrusa-ask-page')) },
      { label: '✓ Review this passage', run: () => window.dispatchEvent(new Event('sand-review')) },
      ...(settings.listenDaf !== false ? [{ label: '🎧 Listen to this page', run: () => { setListenOpen(true); toAmud(); } }] : []),
      ...(settings.sourceSheet !== false ? [{ label: '📄 Source sheet', run: () => setSheetFor(src) }] : []),
    ] : []),
    ...(at != null && aiX ? lineButtons.map((b) => ({ label: `✦ ${b.name}`, run: () => { showLine(at); setBOpen(`${at}|${b.id}`); } })) : []),
    ...amudButtons.map((b) => ({ label: `✦ ${b.name}`, run: () => { setTopOpen(b.id); toAmud(); } })),
  ];
  // The page's own tools (Source sheet, Listen, Review questions) are in the reading screen's ⋯ menu (Nov 16).
  useEffect(() => {
    if (!embedded) return;
    const on = (e: Event) => {
      const what = (e as CustomEvent<string>).detail;
      const act = hubAmud.find((x) => (what === 'sheet' && /Source sheet/.test(x.label)) || (what === 'listen' && /Listen/.test(x.label)) || (what === 'review' && /Review questions/.test(x.label)));
      if (what === 'map') { setMapOpen(true); toAmud(); return; }
      if (what === 'taitch') { setTaitchAt(picked != null ? picked + 1 : 1); return; } // Nov 29: Read & translate
      act?.run();
    };
    window.addEventListener('chavrusa-page-tool', on);
    return () => window.removeEventListener('chavrusa-page-tool', on);
  });
  // Nov 27: for the ✦ at the end of line i: the terracotta ✦'s line choices (but Ask, which the line's ✦ has) and the
  // page's.
  const lineBp = (i: number) => (aiX && (settings.bigPicture !== false || settings.bigPictureText !== false) && src
    ? () => <BigPictureBox lineRef={`${src.ref}:${i + 1}`} liveOn={!!talk?.on} onTalk={onTalkAbout && talk ? (t) => onTalkAbout(src, i + 1, t) : undefined} />
    : undefined);
  // Dec 1: 🎙 Talk it over from any ✦ result (Simple, Explain, Kashya…): the voice takes it up on that line.
  useEffect(() => {
    const go = (e: Event) => {
      const d = (e as CustomEvent<{ lineRef: string; what: string; text: string }>).detail;
      if (!d || !onTalkAbout || !talk) return;
      const m = d.lineRef.match(/^(.*?):(\d+)(?:-\d+)?$/); if (!m) return;
      const s2 = [src, nextSrc, prevSrc].find((x) => x?.ref === m[1]); if (!s2) return;
      onTalkAbout(s2, Number(m[2]), d.text, d.what);
    };
    window.addEventListener('chavrusa-talk-about', go);
    return () => window.removeEventListener('chavrusa-talk-about', go);
  }, [src, nextSrc, prevSrc, onTalkAbout, talk]);
  const starWrap = (x: HubAction): HubAction => ({ label: x.label, run: () => {
    fromStar.current = true; if (/Learn with me/.test(x.label)) lwmStill.current = true;
    x.run(); window.setTimeout(() => { fromStar.current = false; }, 500);
  } });
  // Dec 20: started from Aa: from the first line on the screen.
  // Dec 21: Talk asks where he is on the page, to start the call exactly there: the line he tapped if it's on the
  // screen, else the first line at the top of the screen (in this amud, or the one above or below it).
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail as { ref?: string; n?: number; source?: SourceData };
      const box = sc();
      if (!src || isComm || !box || !bodyRef.current) return;
      const vis = (el: Element | null | undefined) => { const r = el?.getBoundingClientRect(); return !!r && r.height > 0 && r.bottom > viewTop(box) + 8 && r.top < window.innerHeight - 120; };
      if (src.focus && vis(bodyRef.current.querySelector(`.sefer-flow [data-line="${src.focus}"]`))) { d.ref = src.ref; d.n = src.focus; d.source = src; return; }
      const top = viewTop(box) + 8;
      const el = (Array.from(bodyRef.current.querySelectorAll<HTMLElement>('.sefer-flow [data-line]')) as HTMLElement[]).find((x) => x.getBoundingClientRect().bottom > top);
      const m = (el?.dataset.line ?? '').match(/^([pn]?)(\d+)$/);
      if (!m) return;
      const s2 = m[1] === 'p' ? prevSrc : m[1] === 'n' ? nextSrc : src;
      if (!s2) return;
      d.ref = s2.ref; d.n = Number(m[2]); d.source = s2;
    };
    // (Its own name: 'chavrusa-where' is the "Where was I?" card's, which popped up at every Talk.)
    window.addEventListener('chavrusa-here', on);
    return () => window.removeEventListener('chavrusa-here', on);
  });
  const topLineNow = () => { const box = sc(); if (!box) return 0; const top = viewTop(box) + 8; const el = (Array.from(bodyRef.current?.querySelectorAll<HTMLElement>('.sefer-flow [data-line]') ?? []) as HTMLElement[]).find((e) => /^\d+$/.test(e.dataset.line ?? '') && e.getBoundingClientRect().bottom > top); return el ? Number(el.dataset.line) - 1 : 0; };
  useEffect(() => {
    const a = () => { if (!src || isComm) return; setFlashMode('line'); setFlashAt(topLineNow() + 1); };
    const b = () => { if (!src || isComm) return; setFlashMode(undefined); setFlashAt(topLineNow() + 1); };
    window.addEventListener('chavrusa-reveal', a); window.addEventListener('chavrusa-flash', b);
    return () => { window.removeEventListener('chavrusa-reveal', a); window.removeEventListener('chavrusa-flash', b); };
  });
  const lineActs = (i: number) => () => ({ line: hubMain(i).filter((x) => !/Ask about this line/.test(x.label)).map(starWrap), page: hubMore(i).map(starWrap) });
  const hub = hubOn && src && !showLib && (aiX || hubAmud.length > 0)
    ? <>
        {/* Nov 27: the floating terracotta ✦ is gone: its choices are in the ✦ at the end of each line (lineActs). */}
        {peekAt != null && <MapPeek refText={src.ref} line={peekAt} onGo={goLine} onFull={() => { setMapOpen(true); toAmud(); }} onClose={() => setPeekAt(null)} />}
        {embedded && src && !isComm && !showLib && wholeSec && <FocusHelp settings={settings} refText={src.ref} total={src.he.length} focus={src.focus} picked={picked} talkOn={!!talk?.on} />}
        {flashAt != null && src && <WordFlash refText={src.ref} he={src.he} en={src.en} enB={src.enB} mode0={flashMode} start={flashAt} show={showHe} onClose={() => setFlashAt(null)} onLine={(l) => bodyRef.current?.querySelector(`[data-line="${l}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })} />}
        {taitchAt != null && src && <Taitch refText={src.ref} he={src.he} en={src.en} enB={src.enB} start={taitchAt} onClose={() => setTaitchAt(null)} onLine={(l) => bodyRef.current?.querySelector(`[data-line="${l}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" })} />}
        {lwmAt != null && <LearnWoven still={lwmStill.current} refText={src.ref} total={src.he.length} start={lwmAt} lineEl={(n) => bodyRef.current?.querySelector<HTMLElement>(`[data-line="${n}"]`) ?? null} onNext={nextRef ? () => { lwmCarry.current = true; void turn(nextRef); } : undefined} onVoice={voiceLead} onClose={() => { lwmStill.current = false; setLwmAt(null); }} />}
      </>
    : null;
  return (
    <aside className={`sefer ${full ? 'full' : ''} ${home ? 'home' : ''} ${embedded ? 'embedded' : ''} ${embedded && settings.lineRules ? 'rules' : ''}`} aria-label="Sefer">
      {full && (
        <div className="full-bar">
          {talk && (
            <button className={`chip talk ${talk.on ? 'live' : ''}`} onClick={talk.toggle} aria-pressed={talk.on}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
              {talk.on ? (talk.status ? `${talk.status} · End` : 'End talk') : 'Talk'}
            </button>
          )}
          <button className="chip" onClick={() => setFull(false)} aria-label="Exit full screen">⤡ Exit</button>
        </div>
      )}
      <div className="sefer-head" style={embedded ? { display: 'none' } : undefined}>
        {home ? (
          <button className="icon-btn" onClick={home.onMenu} aria-label="Sessions">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
        ) : <h2>Sefer</h2>}
        <button className="btn lib-open" onClick={() => setShowLib((v) => !v)} aria-pressed={showLib}>📚 Library</button>
        <button className="btn" onClick={() => setFull(true)} aria-label="Full screen" title="Full screen">⤢</button>
        {talk && (
          <button className={`chip talk ${talk.on ? 'live' : ''}`} onClick={talk.toggle} aria-pressed={talk.on} title={talk.status || undefined}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
            {talk.on ? (talk.status ? `${talk.status} · End` : 'End talk') : 'Talk'}
          </button>
        )}
        {src && <a href={src.url} target="_blank" rel="noreferrer" style={{ fontSize: 13 }}>Open on Sefaria ↗</a>}
        {home ? (
          <button className="icon-btn" onClick={home.onSettings} aria-label="Settings">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
          </button>
        ) : <button className="icon-btn" onClick={onClose} aria-label="Close sefer">✕</button>}
      </div>

      {/* (The "Go to" box was removed: open places from the Library, or just tell the chavrusa.) */}

      {/* The library stays where you left it (hidden, not closed), so you can go back up a level later. */}
      {libUsed && <div style={showLib ? { display: 'contents' } : { display: 'none' }}><Library shown={showLib} mine={!!settings.mySeforim} onOpen={((...a: unknown[]) => { libPick.current = true; libReopened.current = false; return ((onOpenExact ?? onOpenRef) as (...x: unknown[]) => unknown)(...a); }) as typeof onOpenRef} onClose={closeLib} /></div>}

      {!showLib && sources.length > 0 && (
        <div className="sefer-tabs">
          {sources.map((s, i) => (
            <button key={`${s.ref}-${i}`} className={`sefer-tab ${i === selected ? 'on' : ''}`} onClick={() => onSelect(i)}>{s.ref}</button>
          ))}
        </div>
      )}

      {!showLib && src && (
        <div className="sefer-tools">
          <button className={`toggle ${settings.nikud ? 'on' : ''}`} onClick={() => onSettings({ nikud: !settings.nikud })}>Nikud {settings.nikud ? 'on' : 'off'}</button>
          {canTranslate && (
            <button className={`toggle ${showAll ? 'on' : ''}`} onClick={() => setShowAll((v) => !v)}>Translation {showAll ? 'on' : 'off'}</button>
          )}
          {!isComm && (
            <button className={`toggle ${settings.commSummary ? 'on' : ''}`} onClick={() => onSettings({ commSummary: !settings.commSummary })} title="Rashi, Tosafos… summarized in short English under each comment">Summaries {settings.commSummary ? 'on' : 'off'}</button>
          )}
          {!isComm && (
            <button className={`toggle ${settings.outline ? 'on' : ''}`} onClick={() => onSettings({ outline: !settings.outline })} title="A one-line summary of each step, above its line">Steps {settings.outline ? 'on' : 'off'}</button>
          )}
          {embedded && !isComm && (
            <button className={`toggle ${settings.amudIntro !== false ? 'on' : ''}`} onClick={() => onSettings({ amudIntro: settings.amudIntro === false })}>Intro {settings.amudIntro !== false ? 'on' : 'off'}</button>
          )}
          {embedded && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) \d/.test(src.ref) && (
            <button className={`toggle ${settings.onkelos ? 'on' : ''}`} onClick={() => onSettings({ onkelos: !settings.onkelos })}>Onkelos {settings.onkelos ? 'on' : 'off'}</button>
          )}
          <span className="muted" style={{ alignSelf: 'center' }}>
            {onPoint ? 'Tap a line to learn from there' : canTranslate ? (showAll ? 'Translation under each part' : 'Tap a line to translate it') : 'Original only'}
          </span>
        </div>
      )}

      {/* Nov 30: one small, clear notice (not two see-through ones over the text): at the bottom, above the buttons */}
      {(() => {
        const w = src ? sectionWord(src.ref) : 'page';
        const p1 = settings.pshat && pshat.loading && !showLib && !isComm, o1 = settings.outline && outline.loading && !showLib;
        const failed = settings.outline && outline.failed && !outline.loading && !showLib && !isComm;
        const say = p1 && o1 ? `Getting the steps and the pshat of this ${w} ready…` : p1 ? `Getting the pshat of this ${w} ready…` : o1 ? `Getting the steps of this ${w} ready…` : '';
        if (typeof document === 'undefined' || (!say && !failed)) return null;
        return createPortal(
          <div className={`move-toast${failed && !say ? ' bad' : ''}`} role="status">
            {say ? <><span className="move-toast-spin" aria-hidden="true" />{say}</>
              : <>Couldn&apos;t make the steps of this {w}. <button className="linklike" onClick={outline.retry}>Try again</button></>}
          </div>, document.body);
      })()}
      {wb && <WelcomeBack refText={wb.ref} line={wb.line} place={wb.place} name={settings.learnerName} onClose={() => setWb(null)} />}
      <div className="sefer-body" ref={bodyRef} onClick={dbl ? () => tap(() => {}) : undefined} onScroll={onBodyScroll} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onWheel={onWheel} style={showLib ? { display: 'none' } : undefined}>
        {/* The text and its page texture scroll as one (the texture is painted on this, not on the scrolling box). */}
        <div className={`sefer-flow${src && /[\u0591-\u05AF]/.test(src.he.slice(0, 4).join(' ')) ? ' pointed' : ''}`}>
          {/* Dec 1: at the top of the amud, in the text (it scrolls away with it) */}
          {src && !showLib && !isComm && settings.lineAi !== 'off' && ((settings.outline && !wantSteps(src.ref)) || (settings.pshat && !wantPshat(src.ref))) && (
            <div className="ai-ask-bar">
              {settings.outline && !wantSteps(src.ref) && <button type="button" onClick={() => ask(`s|${src.ref}`)}><span aria-hidden="true">✦</span> Steps of this {sectionWord(src.ref)}</button>}
              {settings.pshat && !wantPshat(src.ref) && <button type="button" onClick={() => ask(`p|${src.ref}`)}><span aria-hidden="true">✦</span> Pshat of this {sectionWord(src.ref)}</button>}
            </div>
          )}
        {!src && (home
          ? <div className="empty home-empty"><div className="he" style={{ fontSize: 44, fontWeight: 700 }}>שלום</div><p>What shall we learn? Open the <button className="linklike" onClick={() => setShowLib(true)}>📚 Library</button>, tap Talk, or type below (for example “Berachos 2a” or “today's daf”).</p></div>
          : <div className="empty">Sources your chavrusa brings will appear here.</div>)}
        {src && (
          <>
            {!src.en.length && src.altEn?.length && src.altTitle && canTranslate && (
              <div className="alt-note">
                English shown: <b>{src.altTitle}</b>. It isn't on your approved list yet, so the Chavrusa won't quote it.
                <button className="btn" disabled={approving} onClick={() => approve(src.altTitle as string, src.ref)}>{approving ? 'Approving…' : 'Approve this translation'}</button>
              </div>
            )}
            {libUsed && libraryTrail().length > 0 && (
              <div className="lib-trail">
                <button onClick={() => setShowLib(true)}>📚</button>
                {libraryTrail().map((c, i) => (
                  <span key={i}><span className="sep">›</span><button onClick={() => { jumpLibrary(i); setShowLib(true); }}>{c}</button></span>
                ))}
              </div>
            )}
            {prevRef && (
              <div className="prev-sec" ref={prevElRef}>
                {prevSrc ? (
                  <>
                    <div className="next-head"><span className="he">{prevSrc.heRef}</span> <small>{prevSrc.ref} · before this {sectionWord(src.ref)}</small></div>
                    {amudRow(prevSrc, false)}
                    {introBox(prevIntro)}
                    {prevSrc.he.map((line, i) => {
                      const en = prevSrc.en[i] || (prevSrc.en.length ? undefined : prevSrc.altEn?.[i]);
                      // Under each phrase here too (Nov 7: the amud before and after the chosen one showed the whole line).
                      const pairs = uw ? null : aligned(alPrev, line, i + 1, !!(settings.interlinear && canTranslate && showAll && en), settings.interlinear && canTranslate && showAll && en ? pairPhrases(line, prevSrc.enB?.[i], en, settings.ilBy) : null);
                      return (
                        <div key={`p${i}`} style={{ display: 'contents' }}>
                        {mishnahHead(prevSrc?.ref, i + 1)}
                        <LineIntro text={prevLineIntros.byLine[i + 1]} />
                        {settings.lineAi !== 'tap' && <AiNotes kind="move" texts={prevOutline.byLine[i + 1] ?? []} tap={settings.stepsMode === 'tap'} />}
                        <div data-line={`p${i + 1}`} className="line" onClick={(e) => { if (dbl) { e.stopPropagation(); tap(() => { pickAfter.current = { ref: prevSrc.ref, i }; onPoint?.(prevSrc, i + 1); }); } else { pickAfter.current = { ref: prevSrc.ref, i }; onPoint?.(prevSrc, i + 1); } }}>
                          {pairs
                            ? <Interlinear pairs={pairs} heClass="" show={showHe} num={i + 1} />
                            : <>
                              {uw && canTranslate && showAll ? underGrid(prevSrc.ref, i, line, en) : <div className="he">{showHe(line)}<span className="num">{i + 1}</span></div>}
                              {!uw && canTranslate && showAll && en && <div className="en">{prevSrc.enB?.[i] ? <BoldEn text={prevSrc.enB[i]} /> : yeshivishEnglish(en)}</div>}
                            </>}
                          {tgBox(prevTg, i)}
                        </div>
                {settings.lineAi !== 'tap' && <AiNotes kind="pshat" texts={prevPshat.byLine[i + 1] ?? []} tap={settings.pshatMode === 'tap'} />}
                        </div>
                      );
                    })}
                  </>
                ) : prevState === 'loading' ? <div className="muted next-head">Bringing {prevRef}…</div>
                  : prevState === 'none' ? null
                  : <button className="bumper" onClick={() => loadPrev()}><span>Top of {src.ref}</span><small>↑ Pull down a little more (or tap) for {prevRef}</small></button>}
              </div>
            )}
            {/* Scrolled up into the amud before: this amud gets its own heading too, so the change is clear both ways. */}
            {prevSrc && <div className="next-head here-head"><span className="he">{src.heRef}</span> <small>{src.ref}</small></div>}
            <div className="sefer-title">
              <div className="he">{src.heRef}</div>
              <small>{src.ref}{src.translation ? ` · Translation: ${src.translation}` : ''}</small>
            </div>
            <div ref={amudTop} />
            {src && amudRow(src, true)}
            {sheetFor && <SheetView src={sheetFor} opts={{ withMap: !!settings.sugyaMap, nikud: !!settings.nikud, lines: rel?.ref === sheetFor.ref ? rel.lines : undefined }} onClose={() => setSheetFor(null)} />}
            {settings.marks !== false && src && !isComm && <Marks refText={src.ref} box={flowEl} />}
            {listenOpen && src && <ListenBox refText={src.ref.replace(/:\d+(-\d+)?$/, '')} heRef={src.heRef} onClose={() => setListenOpen(false)} />}
            {topOpen && src && (() => { const b = amudButtons.find((x) => x.id === topOpen); return b ? <MyButtonBox key={b.id} id={b.id} name={b.name} refText={src.ref.replace(/:\d+(-\d+)?$/, '')} onClose={() => setTopOpen(null)} /> : null; })()}
            {reviewOpen && (
              <Review refText={src.ref} onClose={() => setReviewOpen(false)}
                onGo={(n) => { document.querySelector(`.sefer-flow [data-line="${n}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }} />
            )}
            {mapOpen && (
              <SugyaMap refText={src.ref} title={kind === 'tanakh' || kind === 'mishnah' ? 'Perek map' : kind === 'gemara' ? 'Sugya map' : 'Map'} here={src.focus} onClose={() => setMapOpen(false)}
                onGo={(n) => { const el = document.querySelector(`.sefer-flow [data-line="${n}"]`); el?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }}
                onComm={settings.mapComms === false ? undefined : (n, x) => {
                  const i = n - 1;
                  if (embedded) setPicked(i);
                  if (!comm[`${i}:${nice(x.title)}`]) void openLinked(i, x);
                  window.setTimeout(() => document.querySelector(`.sefer-flow [data-line="${n}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 150);
                }}
                onOpen={onOpenExact ? (r) => { setMapOpen(false); const m = r.match(/^(.*?):(\d+)(?:-\d+)?$/); void (m ? onOpenExact(m[1], Number(m[2])) : onOpenExact(r)); } : undefined} />
            )}
            {(() => {
              // Turn the page: the previous or next amud / perek / siman, one tap.
              const whole = !isComm && !/:\d+(-\d+)?$/.test(src.ref);
              const prev = whole ? prevSection(src.ref) : null, next = whole ? nextSection(src.ref) : null;
              if (!prev && !next) return null;
              const word = sectionWord(src.ref);
              const short = (r: string) => r.replace(/^.*? (\d+[ab]?)$/, '$1');
              return (
                <div className="page-turn">
                  {next ? <button className="btn" disabled={turning} onClick={() => turn(next)}>‹ Next {word} · {short(next)}</button> : <span />}
                  {prev ? <button className="btn" disabled={turning} onClick={() => turn(prev)}>{short(prev)} · Previous {word} ›</button> : <span />}
                </div>
              );
            })()}
            {embedded && isComm && mainIdx >= 0 && (
              <button className="back-to-main" onClick={() => onSelect(mainIdx)}>‹ Back to <span className="he">{sources[mainIdx].heRef}</span></button>
            )}
            {isComm && ownGists?.state === 'loading' && <div className="gist muted">Summarizing…</div>}
            {introBox(intro)}
            {liOn && !isComm && lineIntros.loading && <div className="ai-note left" role="status">Writing the intros to the lines…</div>}
            {liOn && !isComm && !lineIntros.loading && lineIntros.failed && <div className="ai-note left">The intros to the lines couldn&apos;t be written just now. <button className="linklike" onClick={lineIntros.retry}>Try again</button></div>}
            {Object.keys(lineIntros.byLine).length > 0 && <div className="ai-note left">The intros to the lines are written by AI · AI makes mistakes</div>}
            {settings.outline && Object.keys(outline.byLine).length > 0 && <div className="ai-note left">The step headings are written by AI · AI makes mistakes</div>}
            {settings.pshat && Object.keys(pshat.byLine).length > 0 && <div className="ai-note left">The pshat notes are written by AI · AI makes mistakes · ask your rav</div>}
            {src.he.map((line, i) => {
              const isOpen = canTranslate && (showAll || open.has(i));
              const en = src.en[i] || (src.en.length ? undefined : src.altEn?.[i]);
              const key = `${src.ref}#${i}`;
              const pairs = uw ? null : aligned(alMain, line, i + 1, !!(settings.interlinear && isOpen && en), settings.interlinear && isOpen && en ? pairPhrases(line, src.enB?.[i], en, settings.ilBy) : null);
              const fl = flow?.(i + 1) ?? null;
              // Sentence by sentence, with the sentences marked: each label and color on its own sentence.
              const marks = fl?.sents && pairs && settings.ilBy === 'sentence' && pairs.length === fl.sents.length
                ? fl.sents.map((x) => ({ tone: x.tone, tag: x.change ? `${MARK[x.tone]} ${x.kind}${x.who ? ` · ${x.who}` : ''}` : undefined }))
                : null;
              const tags = fl && !marks ? flowTags(fl) : [];
              // Pshat beside "In my words?" at the end of the move's last line (when tapped to show and the English shows).
              const pshTexts = pshat.byLine[i + 1] ?? [];
              // Nov 24: the ✦ here only on every line, or only on the line he tapped (the same tap that opens the meforshim).
              const aiHere = lineAi === 'all' || (lineAi === 'tap' && (open.has(i) || (embedded ? picked === i : src.focus === i + 1)));
              const sayHere = sayOn && aiHere;
              const pshIn = aiHere && settings.pshatMode === 'tap' && pshTexts.length > 0 && isOpen && (!!pairs || !!en);
              return (
                <div key={i} style={{ display: 'contents' }}>
                {mishnahHead(src.ref, i + 1)}
                <LineIntro text={lineIntros.byLine[Number(partNum(i))]} />
                {aiHere && <AiNotes kind="move" texts={outline.byLine[i + 1] ?? []} tap={settings.stepsMode === 'tap'} keepKey={`${src.ref}:${i + 1}`} names={(outline.byLine[i + 1] ?? []).map((_, k) => moveNames[`${i + 1}:${k}`])} onName={(k, v) => nameMove(i + 1, k, v)} />}
                {tags.length > 0 && <div className="flow-tags">{tags.map((t, k) => <span key={k} className={`flow-tag t-${t.tone}`}>{t.text}</span>)}</div>}
                <div data-line={i + 1} className={`line ${open.has(i) ? 'open' : ''} ${src.focus === i + 1 ? 'focus' : ''} ${fl && !marks ? `flow flow-${fl.tone}` : ''}`} onClick={(e) => {
                  // In a line that is already open, a tap on a Hebrew word shows its meaning (Settings → Extras).
                  const active = open.has(i) || (embedded ? picked === i : src.focus === i + 1);
                  if (active && settings.wordTap !== false && (e.target as HTMLElement).closest?.('.he')) {
                    const hit = wordAt(e.clientX, e.clientY);
                    if (hit) { e.stopPropagation(); const showWord = () => setWordOn({ i, w: hit.w, raw: hit.raw, at: hit.rect }); if (dbl) tap(showWord); else showWord(); return; }
                  }
                  const pc = (e.target as HTMLElement).closest?.('.il-pair') as HTMLElement | null, pk = pc ? Array.from(e.currentTarget.querySelectorAll('.il-pair')).indexOf(pc) : -1;
                  const atEl = pc ?? (e.currentTarget as HTMLElement);
                  if (dbl) { e.stopPropagation(); tap(() => toggleLine(i, pk, atEl)); } else toggleLine(i, pk, atEl); }}>
                  {pairs
                    ? <Interlinear pairs={pairs} heClass={rashi ? 'rashi' : ''} show={heIn(i, line)?.phrases(pairs) ?? showHe} num={i + 1} marks={marks}
                        after={sayHere || pshIn ? (k) => (<>{pshIn && !sayHere && k === pairs.length - 1 && <PshatInline texts={pshTexts} />}{sayHere && (settings.ilBy === 'sentence' ? <SayIt shown={settings.sayMenu === 'open'} lineRef={partRef(i)} piece={pairs.length > 1 ? pairs[k].he : undefined} si={pairs.length > 1 ? k + 1 : undefined} wholeToo={pairs.length > 1} pshat={pshIn ? pshTexts : undefined} more={lineActs(i)} bp={lineBp(i)} /> : k === pairs.length - 1 ? <SayIt shown={settings.sayMenu === 'open'} lineRef={partRef(i)} pshat={pshIn ? pshTexts : undefined} more={lineActs(i)} bp={lineBp(i)} /> : null)}</>) : undefined} />
                    : uw && isOpen && !isComm ? underGrid(src.ref, i, line, en) : <div className={`he ${rashi ? 'rashi' : ''}`}>{heIn(i, line)?.whole() ?? showHe(line)}<span className="num">{i + 1}</span></div>}
                  {isComm && ownGists?.ref === src.ref && ownGists.list[i] && <div className="gist"><span>AI summary</span> {ownGists.list[i]}</div>}
                  {settings.notes !== false && (() => {
                    const mine = notes.filter((x) => x.n === i + 1 && x.on !== 'a mark'); // color marks show as color, not as a note here
                    const showAdd = open.has(i) || picked === i || src.focus === i + 1;
                    if (!mine.length && !showAdd && noteFor !== i) return null;
                    return (
                      <div className="line-notes" onClick={(e) => e.stopPropagation()}>
                        {mine.map((x) => (
                          <div key={x.id} className="line-note"><span className="ln-mark">✎</span><span className="ln-text" dir="auto">{x.on && <b className="ln-on">On {x.on}: </b>}<Clamp text={x.text} lines={3} />{x.audio && <VoicePlay path={x.audio} />}</span><button className="ln-x" aria-label="Delete this note" onClick={() => { if (window.confirm('Delete this note?')) void dropNote(x.id); }}>×</button></div>
                        ))}
                        {noteFor === i ? (
                          <div className="ln-edit">
                            <textarea autoFocus rows={3} dir="auto" placeholder="Your note on this line" value={noteText} onChange={(e) => setNoteText(e.target.value)} />
                            <div className="ln-btns"><button className="btn" disabled={!noteText.trim() && !noteAudio} onClick={() => void saveNote(i + 1)}>Save</button><button className="btn ghost" onClick={() => { setNoteFor(null); setNoteText(''); setNoteAudio(null); }}>Cancel</button><VoiceRecord onDone={(a, t) => { setNoteAudio(a); setNoteText((x) => (x.trim() ? `${x.trim()}\n` : '') + t); }} />{noteAudio && <span className="muted vn-on">🎙 Recording attached</span>}</div>
                          </div>
                        ) : showAdd ? <button className="ln-add" onClick={() => { setNoteFor(i); setNoteText(''); }}>✎ Add a note</button> : null}
                      </div>
                    );
                  })()}
                  {(() => {
                    if (kind === 'none') return null;
                    if (embedded && !settings.autoComms && picked !== i) return null;
                    const all = conns ? lineComms(i) : [];
                    // Nov 16: on the Gemara only Rashi and Tosafos (whichever this line has); elsewhere the first two. The rest
                    // under one button.
                    const quick = conns ? (kind === 'gemara' ? all.filter((x) => x.title === 'Rashi' || x.title === 'Tosafot') : all.slice(0, 2)) : [];
                    return (
                      <div className="comm-btns" onClick={(e) => e.stopPropagation()}>
                        {conns === null && fallback.map(([who, label]) => (
                          <button key={who} data-who={meforesh(label).who} className={`comm-btn mf ${comm[`${i}:${label}`] ? 'on' : ''}`} onClick={() => openUsual(i, who, label)}>{meforesh(label).he && <span className="mf-he" dir="rtl">{meforesh(label).he}</span>}{label}</button>
                        ))}
                        {quick.map((x) => (
                          <button key={x.title} data-who={meforesh(nice(x.title)).who} className={`comm-btn mf ${comm[`${i}:${nice(x.title)}`] ? 'on' : ''}`} onClick={() => openLinked(i, x)}>{meforesh(nice(x.title)).he && <span className="mf-he" dir="rtl">{meforesh(nice(x.title)).he}</span>}{nice(x.title)}</button>
                        ))}
                        {mkLines.has(i) && all.length >= 2 && settings.lineAi !== 'off' && !/ on /i.test(src.ref) && (
                          <MachlokesHint lineRef={partRef(i)} nice={nice} onOpen={(t) => { const x = lineComms(i).find((y) => y.title === t || nice(y.title) === t); if (x) openLinked(i, x); }} />
                        )}
                        {/* Nov 27: Big picture is in the line's ✦ now (one button: read, hear, talk). */}
                        {aiX && !hubOn && settings.explainLine !== false && (
                          <button className={`comm-btn ai ${xOpen.has(i) ? 'on' : ''}`} onClick={() => flipIn(setXOpen, i)}><span className="ai-star">✦</span> Explain</button>
                        )}
                        {aiX && !hubOn && settings.lineChat !== false && (
                          <button className={`comm-btn ai ${cOpen.has(i) ? 'on' : ''}`} onClick={() => flipIn(setCOpen, i)}><span className="ai-star">✦</span> Back and forth</button>
                        )}
                        {lineX && !hubOn && settings.lineSources !== false && rel?.ref === src.ref && sourcesCount(rel.lines[partNum(i)]) > 0 && (
                          <button className={`comm-btn ${sOpen.has(i) ? 'on' : ''}`} onClick={() => flipIn(setSOpen, i)}>Sources ({sourcesCount(rel.lines[partNum(i)])})</button>
                        )}
                        {lineX && !hubOn && settings.elsewhere !== false && (kind === 'gemara' || kind === 'mishnah') && rel?.ref === src.ref && (rel.lines[partNum(i)]?.parallels.length ?? 0) > 0 && (
                          <button className={`comm-btn ${eOpen.has(i) ? 'on' : ''}`} onClick={() => flipIn(setEOpen, i)}>⇄ Elsewhere ({rel.lines[partNum(i)].parallels.length})</button>
                        )}
                        {lineX && !hubOn && settings.byHeart !== false && (kind === 'mishnah' || /^Pirkei Avot/.test(src.ref) || (kind === 'tanakh' && settings.byHeart === true)) && (
                          <button className={`comm-btn ${heartOpen.has(i) ? 'on' : ''}`} onClick={() => flipIn(setHeartOpen, i)}>🧠 By heart</button>
                        )}
                        {lineX && !hubOn && settings.halachaTrail !== false && (kind === 'gemara' || kind === 'mishnah') && rel?.ref === src.ref && (rel.lines[partNum(i)]?.halacha.length ?? 0) > 0 && (
                          <button className={`comm-btn ${hOpen.has(i) ? 'on' : ''}`} onClick={() => flipIn(setHOpen, i)}>⚖ Halacha</button>
                        )}
                        {lineX && !hubOn && settings.lineSources !== false && rel?.ref === src.ref && hasIdeas(rel.lines[partNum(i)]) && (
                          <button className={`comm-btn ai ${iOpen.has(i) ? 'on' : ''}`} onClick={() => flipIn(setIOpen, i)}><span className="ai-star">✦</span> Ideas</button>
                        )}
                        {aiX && !hubOn && lineButtons.map((b) => (
                          <button key={b.id} className={`comm-btn ai ${bOpen === `${i}|${b.id}` ? 'on' : ''}`} onClick={() => setBOpen(bOpen === `${i}|${b.id}` ? null : `${i}|${b.id}`)}><span className="ai-star">✦</span> {b.name}</button>
                        ))}
                        {conns === null && !fallback.length && i === 0 && connState === 'loading' && <span className="muted comm-note">Finding commentaries…</span>}
                        {conns === null && i === 0 && connState === 'failed' && (
                          <button className="comm-btn more" onClick={() => setConnTry((n) => n + 1)}>Couldn't load commentaries · try again</button>
                        )}
                        {all.length > quick.length && (
                          <button className={`comm-btn more ${listOpen === i ? 'on' : ''}`} onClick={() => { setMkLines((m) => (m.has(i) ? m : new Set(m).add(i))); setListOpen((v) => (v === i ? null : i)); }}>
                            More commentaries ({all.length - quick.length}) {listOpen === i ? '▴' : '▾'}
                          </button>
                        )}
                      </div>
                    );
                  })()}
                  {listOpen === i && (!embedded || settings.autoComms || picked === i) && (
                    <div className="comm-list" onClick={(e) => e.stopPropagation()}>
                      {lineComms(i).filter((x) => !(kind === 'gemara' ? x.title === 'Rashi' || x.title === 'Tosafot' : lineComms(i).slice(0, 2).includes(x))).map((x) => (
                        <button key={x.title} data-who={meforesh(nice(x.title)).who} className={`comm-btn mf ${comm[`${i}:${nice(x.title)}`] ? 'on' : ''}`} onClick={() => openLinked(i, x)}>{meforesh(nice(x.title)).he && <span className="mf-he" dir="rtl">{meforesh(nice(x.title)).he}</span>}{nice(x.title)}</button>
                      ))}
                    </div>
                  )}
                  {xOpen.has(i) && <ExplainBox lineRef={partRef(i)} onClose={() => flipIn(setXOpen, i)} />}
                  {wordOn?.i === i && <WordBox key={`${wordOn.w}|${wordOn.at.top}|${wordOn.at.left}`} word={wordOn.w} raw={wordOn.raw} lineRef={partRef(i)} at={wordOn.at} onClose={closeWord} />}
                  {cOpen.has(i) && <LineChat lineRef={partRef(i)} mine={settings.myQuestions} hidden={settings.hideQuestions} onClose={() => flipIn(setCOpen, i)} ask={chatAsk?.i === i ? chatAsk.q : undefined} onAsked={() => setChatAsk(null)} onVoice={talk && onPoint && src && !/:\d+(-\d+)?$/.test(src.ref) ? () => { onPoint(src, i + 1); if (!talk.on) talk.toggle(); } : undefined} />}
                  {bOpen?.startsWith(`${i}|`) && (() => { const b = lineButtons.find((x) => x.id === bOpen.slice(bOpen.indexOf('|') + 1)); return b ? <MyButtonBox key={b.id} id={b.id} name={b.name} refText={partRef(i)} onClose={() => setBOpen(null)} /> : null; })()}
                  {iOpen.has(i) && rel?.ref === src.ref && rel.lines[partNum(i)] && (
                    <IdeasBox groups={rel.lines[partNum(i)]} lineRef={partRef(i)} onClose={() => flipIn(setIOpen, i)} />
                  )}
                  {eOpen.has(i) && rel?.ref === src.ref && rel.lines[partNum(i)] && (
                    <Elsewhere items={rel.lines[partNum(i)].parallels} lineRef={partRef(i)} onClose={() => flipIn(setEOpen, i)}
                      onOpen={onOpenExact ? (r) => { const m = r.match(/^(.*?):(\d+)(?:-\d+)?$/); void (m ? onOpenExact(m[1], Number(m[2])) : onOpenExact(r)); } : undefined} />
                  )}
                  {heartOpen.has(i) && <ByHeart he={src.he[i]} nikud={!!settings.nikud} onClose={() => flipIn(setHeartOpen, i)} />}
                  {hOpen.has(i) && rel?.ref === src.ref && rel.lines[partNum(i)] && (
                    <HalachaTrail halacha={rel.lines[partNum(i)].halacha} lineLabel={`${partRef(i)}`} onClose={() => flipIn(setHOpen, i)}
                      onOpen={onOpenExact ? (r) => { const m = r.match(/^(.*?):(\d+)(?:-\d+)?$/); void (m ? onOpenExact(m[1], Number(m[2])) : onOpenExact(r)); } : undefined} />
                  )}
                  {wOpen === i && (() => {
                    const c = whereCounts(i);
                    const L = rel?.ref === src.ref ? rel.lines[partNum(i)] : undefined;
                    const go = onOpenExact ? (r: string) => { const m = r.match(/^(.*?):(\d+)(?:-\d+)?$/); void (m ? onOpenExact(m[1], Number(m[2])) : onOpenExact(r)); } : undefined;
                    const tab = (id: 'sources' | 'elsewhere' | 'halacha', label: string, n: number) => n > 0 && (
                      <button className={`comm-btn ${wTab === id ? 'on' : ''}`} onClick={() => setWTab(id)}>{label} ({n})</button>
                    );
                    return (
                      <div className="wig" onClick={(e) => e.stopPropagation()}>
                        <div className="wig-head">
                          <b>⇄ Where it goes</b>
                          <button className="icon-btn" onClick={() => setWOpen(null)} aria-label="Close">✕</button>
                        </div>
                        <div className="wig-tabs">
                          {tab('sources', 'Sources', c.sources)}
                          {tab('elsewhere', 'Elsewhere in Shas', c.elsewhere)}
                          {tab('halacha', 'Halacha', c.halacha)}
                          {mapOn && <button className="comm-btn" onClick={() => (wholeSec ? setPeekAt(i + 1) : (setMapOpen(true), toAmud()))}>🗺 Map</button>}
                          {aiX && wTab === 'sources' && L && hasIdeas(L) && <button className={`comm-btn ai ${iOpen.has(i) ? 'on' : ''}`} onClick={() => flipIn(setIOpen, i)}><span className="ai-star">✦</span> Summarize</button>}
                        </div>
                        {L && wTab === 'sources' && c.sources > 0 && <SourcesBox groups={L} tanakh={rel!.tanakh} onClose={() => setWOpen(null)} onOpen={go} />}
                        {L && wTab === 'elsewhere' && c.elsewhere > 0 && <Elsewhere items={L.parallels} lineRef={partRef(i)} onClose={() => setWOpen(null)} onOpen={go} />}
                        {L && wTab === 'halacha' && c.halacha > 0 && <HalachaTrail halacha={L.halacha} lineLabel={`${partRef(i)}`} onClose={() => setWOpen(null)} onOpen={go} />}
                        {!c.sources && !c.elsewhere && !c.halacha && <div className="muted" style={{ fontSize: 13 }}>No linked sources for this line; the map shows where it sits in the sugya.</div>}
                      </div>
                    );
                  })()}
                  {sOpen.has(i) && rel?.ref === src.ref && rel.lines[partNum(i)] && (
                    <SourcesBox groups={rel.lines[partNum(i)]} tanakh={rel.tanakh} onClose={() => flipIn(setSOpen, i)}
                      onOpen={onOpenExact ? (r) => { const m = r.match(/^(.*?):(\d+)(?:-\d+)?$/); void (m ? onOpenExact(m[1], Number(m[2])) : onOpenExact(r)); } : undefined} />
                  )}
                  {(Object.entries(comm) as [string, Comm][]).filter(([k]) => k.startsWith(`${i}:`)).sort(([a], [b]) => commRank(a) - commRank(b)).map(([k, c]) => {
                    const label = k.slice(k.indexOf(':') + 1);
                    return (
                      <div key={k} className="comm mf-card" data-who={meforesh(label).who} onClick={(e) => {
                        e.stopPropagation();
                        // A tap on a word of the meforesh: its meaning, or an abbreviation opened up (Extras → Word meanings).
                        if (settings.wordTap !== false && (e.target as HTMLElement).closest?.('.he') && !(e.target as HTMLElement).closest('button')) {
                          const hit = wordAt(e.clientX, e.clientY);
                          if (hit) { const showWord = () => setWordOn({ i, w: hit.w, raw: hit.raw, at: hit.rect }); if (dbl) tap(showWord); else showWord(); return; }
                        }
                        if (dbl && !(e.target as HTMLElement).closest("button")) tap(() => {}); }}>
                        <div className="comm-title">
                          {/* Nov 30: the meforesh's name in Hebrew, large, in its own color; the English small under it */}
                          <span className="mf-name">{meforesh(label).he && <span className="mf-name-he" dir="rtl">{meforesh(label).he}</span>}<span className="mf-name-en">{label}</span></span>
                          {/* Nov 30: no "In the Sefer ↗" here (the learner: not needed inside the meforshim) */}
                          {settings.notes !== false && <NoteAdd refText={src.ref} n={Number(k.split(':')[0]) + 1} on={label} quote={stripNikud(c.he?.[0] ?? '').slice(0, 120)} label="✎" />}
                          <button className="comm-x" aria-label={`Close ${label}`} onClick={() => setComm((m) => { const n = { ...m }; delete n[k]; return n; })}>✕</button>
                        </div>
                        {c.loading ? <div className="muted">Opening…</div>
                          : c.error ? <div className="muted">{c.error}</div>
                          : c.empty ? <div className="muted">No {label} on this part on Sefaria.</div>
                          : c.parts?.length ? c.parts.map((pt, k2) => {
                            const gk = src ? `${src.ref}|${c.title}` : '';
                            return (
                              <div key={k2} className="comm-line">
                                {/* A long piece can be broken into its steps: Tosafos always (Extras → Tosafos steps); any other meforesh when Steps is on. */}
                                {stepsPiece(pt.he) && (settings.tosSteps !== false || settings.outline)
                                  ? <Stepped refText={pt.ref}>{pt.he.map((h, k3) => <div key={k3} className="he rashi"><Dibbur text={settings.nikud ? h : stripNikud(h)} /></div>)}</Stepped>
                                  : pt.he.map((h, k3) => <div key={k3} className="he rashi"><Dibbur text={settings.nikud ? h : stripNikud(h)} /></div>)}
                                {/* Nov 30: a short piece (most of Rashi) has no steps: ✦ Explain on the whole piece, then Ask */}
                                {!stepsPiece(pt.he) && pt.he.some(Boolean) && <StepExplain refText={pt.ref} steps={[{ label: c.title ?? label, he: stripNikud(pt.he.join(' ')), en: '' }]} k={0} />}
                                {settings.commSummary && c.title && (gists[pt.ref] ? <div className="gist"><span>AI summary</span> {gists[pt.ref]}</div>
                                  : gistState[gk] === 'loading' ? <div className="gist muted">Summarizing…</div>
                                  : gistState[gk] === 'failed' ? <div className="gist muted">Couldn&apos;t summarize this. <button className="linklike" onClick={() => { setGistState((g) => { const n = { ...g }; delete n[gk]; return n; }); wantGists(c.title!); }}>Try again</button></div>
                                  : null)}
                                {/* Sefaria's translation: always shown when summaries are off; with summaries on, one tap away. */}
                                {pt.en.some(Boolean) && (settings.commSummary && c.title
                                  ? (trOpen.has(`${k}#${k2}`)
                                    ? <>{pt.en.map((e, k3) => e ? <div key={`e${k3}`} className="en tr">{yeshivishEnglish(e)}</div> : null)}<button className="tr-toggle" onClick={() => setTrOpen((t) => { const n = new Set(t); n.delete(`${k}#${k2}`); return n; })}>translation ▴</button></>
                                    : <button className="tr-toggle" onClick={() => setTrOpen((t) => new Set(t).add(`${k}#${k2}`))}>translation ▾</button>)
                                  : pt.en.map((e, k3) => e ? <div key={`e${k3}`} className="en">{yeshivishEnglish(e)}</div> : null))}
                              </div>
                            );
                          })
                          : (c.he ?? []).map((h, k2) => (
                            <div key={k2} className="comm-line">
                              <div className="he rashi"><Dibbur text={settings.nikud ? h : stripNikud(h)} /></div>
                              {c.en?.[k2] && <div className="en">{yeshivishEnglish(c.en[k2])}</div>}
                              {h && (c.refs?.[k2] ?? c.refs?.[0]) && <StepExplain refText={(c.refs?.[k2] ?? c.refs?.[0])!} steps={[{ label, he: stripNikud(h), en: c.en?.[k2] ?? '' }]} k={0} />}
                            </div>
                          ))}
                      </div>
                    );
                  })}
                  {isOpen && !pairs && (
                    <div className="en" onClick={(e) => {
                      // A tap on the English opens the line's buttons, and a second tap closes them, like the Hebrew (Nov 11).
                      e.stopPropagation();
                      if ((e.target as HTMLElement).closest('button')) return;
                      if (window.getSelection()?.toString()) return; // words being selected for a color mark
                      if (dbl) tap(() => toggleLine(i)); else toggleLine(i); }}>
                      {en ? <>{uw && !isComm ? null : src.enB?.[i] ? <BoldEn text={src.enB[i]} /> : yeshivishEnglish(en)}{pshIn && !sayHere && <PshatInline texts={pshTexts} />}{sayHere && !settings.sbs && <SayIt shown={settings.sayMenu === 'open'} lineRef={partRef(i)} pshat={pshIn ? pshTexts : undefined} more={lineActs(i)} bp={lineBp(i)} />}</> : aiText[key] ? (
                        <><span className="label-ai">AI translation · AI makes mistakes</span><div>{aiText[key]}</div></>
                      ) : (
                        <span className="tr-ai"><small>No approved translation</small>
                        <button className="btn" disabled={loading === key} onClick={() => aiTranslate(key, line)}>
                          {loading === key ? 'Translating…' : 'AI translate this line'}
                        </button></span>
                      )}
                    </div>
                  )}
                  {/* Nov 29: side by side (as on Sefaria): the line's ✦ gets the whole width under both columns */}
                  {isOpen && !pairs && sayHere && settings.sbs && en && <div className="sbs-say"><SayIt shown={settings.sayMenu === 'open'} lineRef={partRef(i)} pshat={pshIn ? pshTexts : undefined} more={lineActs(i)} bp={lineBp(i)} /></div>}
                  {tgBox(tg, i)}
                </div>
                {!pshIn && aiHere && <AiNotes kind="pshat" texts={pshTexts} tap={settings.pshatMode === 'tap'} keepKey={`${src.ref}:${i + 1}`} />}
                </div>
              );
            })}
            <TextCredit src={src} />
            {nextRef && (
              <div ref={endRef} className="next-sec">
                {nextSrc ? (
                  <>
                    <div className="next-head"><span className="he">{nextSrc.heRef}</span> <small>{nextSrc.ref} · the text continues</small></div>
                    {amudRow(nextSrc, false)}
                    {introBox(nextIntro)}
                    {nextSrc.he.map((line, i) => {
                      const en = nextSrc.en[i] || (nextSrc.en.length ? undefined : nextSrc.altEn?.[i]);
                      // Under each phrase here too (Nov 7: the amud before and after the chosen one showed the whole line).
                      const pairs = uw ? null : aligned(alNext, line, i + 1, !!(settings.interlinear && canTranslate && showAll && en), settings.interlinear && canTranslate && showAll && en ? pairPhrases(line, nextSrc.enB?.[i], en, settings.ilBy) : null);
                      return (
                        <div key={`n${i}`} style={{ display: 'contents' }}>
                        {mishnahHead(nextSrc?.ref, i + 1)}
                        <LineIntro text={nextLineIntros.byLine[i + 1]} />
                        {settings.lineAi !== 'tap' && <AiNotes kind="move" texts={nextOutline.byLine[i + 1] ?? []} tap={settings.stepsMode === 'tap'} />}
                        <div data-line={`n${i + 1}`} className="line" onClick={(e) => { if (dbl) { e.stopPropagation(); tap(() => { pickAfter.current = { ref: nextSrc.ref, i }; onPoint?.(nextSrc, i + 1); }); } else { pickAfter.current = { ref: nextSrc.ref, i }; onPoint?.(nextSrc, i + 1); } }}>
                          {pairs
                            ? <Interlinear pairs={pairs} heClass="" show={showHe} num={i + 1} />
                            : <>
                              {uw && canTranslate && showAll ? underGrid(nextSrc.ref, i, line, en) : <div className="he">{showHe(line)}<span className="num">{i + 1}</span></div>}
                              {!uw && canTranslate && showAll && en && <div className="en">{nextSrc.enB?.[i] ? <BoldEn text={nextSrc.enB[i]} /> : yeshivishEnglish(en)}</div>}
                            </>}
                          {tgBox(nextTg, i)}
                        </div>
                {settings.lineAi !== 'tap' && <AiNotes kind="pshat" texts={nextPshat.byLine[i + 1] ?? []} tap={settings.pshatMode === 'tap'} />}
                        </div>
                      );
                    })}
                  </>
                ) : nextState === 'loading' ? <div className="muted next-head">Bringing {nextRef}…</div>
                  : nextState === 'none' ? <div className="muted next-head">End of the sefer.</div>
                  : <button className="bumper" onClick={loadNext}><span>End of {src.ref}</span><small>↓ Pull up a little more (or tap) for {nextRef}</small></button>}
              </div>
            )}
            {src.he.length === 0 && src.en.map((l, i) => <div key={i} className="line"><div>{l}</div></div>)}
          </>
        )}
        {src && !isComm && (!/:\d+(-\d+)?$/.test(src.ref) || /^[^:]+ \d+[ab]:\d+(-\d+)?$/.test(src.ref)) && (() => {
          // Always in view while scrolling: which amud you're looking at, with the page turns. (Nov 16: also when
          // what is open is some lines of an amud, e.g. from a note: the counter shows the amud.)
          const v0 = inView === 'prev' && prevSrc ? prevSrc : inView === 'next' && nextSrc ? nextSrc : src;
          const v = { ...v0, ref: v0.ref.replace(/:\d+(-\d+)?$/, ''), heRef: (v0.heRef ?? '').replace(/:[^:]*$/, '') };
          const pv = prevSection(v.ref), nx = nextSection(v.ref);
          const word = sectionWord(v.ref);
          const bar = (
            <div className="daf-bar">
              <button disabled={!nx || turning} onClick={() => nx && turn(nx)} aria-label={`Next ${word}`} title={`Next ${word}`}>‹</button>
              <span className="daf-now"><span className="he">{v.heRef}</span><small>{v.ref.replace(/^.*? (\d+[ab]?)$/, '$1')}</small></span>
              <button disabled={!pv || turning} onClick={() => pv && turn(pv)} aria-label={`Previous ${word}`} title={`Previous ${word}`}>›</button>
            </div>
          );
          // Quiet chat: the counter lives in the bottom row, level with Talk (outside the text, so the top fade never touches it).
          if (embedded && typeof document !== 'undefined') return showLib ? null : createPortal(<div className="daf-dock">{bar}</div>, document.body);
          return bar;
        })()}
        </div>
      </div>
      {hub}
      {settings.focusMode === 'window' && src && !showLib && typeof document !== 'undefined' && createPortal(
        <div className="read-window" aria-hidden="true"><div style={windowHole(settings.windowSize ?? 5, settings.windowDark ?? 5, settings.theme === 'midnight')} /></div>, document.body)}
    </aside>
  );
}
