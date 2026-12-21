'use client';
import { baseStatus } from '@/lib/statusTint';
import { setNameFix } from '@/lib/nameFix';
import Thinking from '@/components/Thinking';
import { englishFor } from '@/lib/literal';
import { useCallback, useEffect, useRef, useState } from 'react';
import { logLine } from '@/lib/callLog';
import { colorOf, styleCard, allStyles, DEFAULT_SETTINGS, FONTS_COMM, FONTS_EN, FONTS_HE, fontStack, fontItalic, fontHeavy, fontWeight, Look, MODELS, Provider, SAVER_IDLE_SEC, Settings, styleById, Tier, TIER_LABELS } from '@/lib/config';
import type { SessionRow, SourceData } from '@/lib/db';
import { Formatted } from '@/components/Message';
import { guidedPalette } from '@/lib/guided';
import { isExperience } from '@/lib/experiences';
import ExperienceNav from '@/components/ExperienceNav';
import { LaunchNav } from '@/components/LaunchHome';
import Review from '@/components/Review';
import Bechina from '@/components/Bechina';
import Minimal from '@/components/Minimal';
import SeferPanel from '@/components/SeferPanel';
import SettingsDrawer from '@/components/SettingsDrawer';
import { Home as HomeScreen, HomePage, RecentList, type ContinueInfo } from '@/components/Home';
import HomeExtras from '@/components/HomeExtras';
import { useBackLayer } from '@/lib/back';
import DriveMode from '@/components/DriveMode';
import CallScreen from '@/components/CallScreen';
import UpdateBar from '@/components/UpdateBar';
import { getOfflineText, putText } from '@/lib/offlineStore';
import { Disclaimer, Help } from '@/components/Modals';
import { stripNikud } from '@/lib/hebrew';
import { splitSentences, useVoice } from '@/components/useVoice';
import { setStartHere, setVoiceGuide } from '@/lib/voiceGuide';
import { useLive } from '@/components/useLive';
import { useGeminiLive } from '@/components/useGeminiLive';
import Notebook from '@/components/Notebook';
import FiveMinutes from '@/components/FiveMinutes';
import LeaveQuestion from '@/components/LeaveQuestion';
import { isSitting, setSitting } from '@/lib/focus';
import { HomePhotoLayer } from '@/components/HomePhoto';
import { settingsSaving, AI_CHANGED } from '@/lib/settingsSaved';
import TalkingFace from '@/components/TalkingFace';
import { setSayPrefs } from '@/lib/sayPrefs';
import { addHistory, bookOf, readHistory, removeHistory } from '@/lib/history';
import LoopVideo from '@/components/LoopVideo';
import ShnayimMikra, { type ShnayimPos } from '@/components/ShnayimMikra';
import { stopClip, useClipPlaying } from '@/lib/voiceClip';

type Item =
  | { kind: 'user'; text: string }
  | { kind: 'assistant'; text: string; model?: string; usage?: Usage; refs?: { ref: string; heRef: string; url: string }[]; live?: boolean }
  | { kind: 'event'; text: string }
  | { kind: 'error'; text: string };

// What each reply cost and why the AI was (or wasn't) used.
type Usage = { ai: boolean; model?: string; reason: string; usd?: number; lookups?: number };
function cents(usd: number): string {
  const c = usd * 100;
  return c < 0.1 ? 'under 0.1¢' : c < 1 ? `${c.toFixed(2)}¢` : `${c.toFixed(1)}¢`;
}
function UsageLine({ u }: { u: Usage }) {
  return (
    <div className={`usage ${u.ai ? 'ai' : 'free'}`}>
      {u.ai
        ? <>AI · {u.model} · {cents(u.usd ?? 0)}{u.lookups ? ` · ${u.lookups} lookup${u.lookups > 1 ? 's' : ''}` : ''} · <span className="why">{u.reason}</span></>
        : <>No AI · free · <span className="why">{u.reason}</span></>}
    </div>
  );
}

const STARTERS = [
  { title: "Today's Daf Yomi", sub: 'Learn the daf together', he: 'דף', prompt: "Let's learn today's Daf Yomi." },
  { title: 'Suggest a sugya', sub: 'Your chavrusa picks one and tells you why', he: 'סוגיא', prompt: 'Pick a good sugya for us to learn today, and tell me in one line why.' },
  { title: 'This week’s parsha', sub: 'Start from a question on the parsha', he: 'פרשה', prompt: "Let's learn something on this week's parsha." },
  { title: 'I have a topic', sub: 'Type it below', he: 'נושא', prompt: '' },
];

export default function Home() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  // Nothing is drawn until the settings are known (from this phone's copy, or the server), so the default
  // screen never flashes before the one you chose.
  const [ready, setReady] = useState(false);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [sources, setSources] = useState<SourceData[]>([]);
  const sourcesRef = useRef<SourceData[]>([]);
  useEffect(() => { sourcesRef.current = sources; }, [sources]);
  // A commentary the Chavrusa brings up (Rashi on the line we're on) opens right under that line of the Gemara,
  // instead of as a separate page, so the Gemara stays in front of you.
  const [inlineComm, setInlineComm] = useState<{ main: string; line: number; title: string; ref: string; he: string[]; en: string[]; key: number } | null>(null);
  const [selected, setSelected] = useState(0);
  const [seferOpen, setSeferOpen] = useState(false);
  const [pinCollapsed, setPinCollapsed] = useState(true);
  const [seenDisclaimer, setSeenDisclaimer] = useState(false);
  const [quick, setQuick] = useState<'style' | 'model' | null>(null);
  const [requests, setRequests] = useState<{ id: string; content: string }[]>([]); // learner's requests for this session
  const requestsRef = useRef<{ id: string; content: string }[]>([]);
  requestsRef.current = requests;
  const [convo, setConvo] = useState(false);
  const convoRef = useRef(false);
  const sessionIdRef = useRef<string | null>(null);
  const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);
  useEffect(() => { sessionIdRef.current = sessionId; }, [sessionId]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);

  const spokeLast = useRef(false);
  const liveIdx = useRef<number | null>(null);   // the reply currently being written
  const liveText = useRef('');
  const speakTurn = useRef(false);               // speak this reply as it streams in
  const speechBuf = useRef('');
  const turnRefs = useRef<{ ref: string; heRef: string; url: string }[]>([]); // sources brought during this reply
  const voice = useVoice({
    onText: (t) => { spokeLast.current = true; send(t); },
    onError: (m) => { setItems((it) => [...it, { kind: 'error', text: m }]); setConvoMode(false); },
    sessionId: () => sessionIdRef.current,
  });

  // ---------- Live voice ----------
  const liveQueue = useRef<{ text: string; id: string }[]>([]);
  const liveDelegation = useRef<string | null>(null);
  const liveAsked = useRef(''); // the words of the request the brain is working on now
  const earlyHanded = useRef<string | null>(null); // the request whose next piece was already handed to the voice
  // The next piece, ready in advance (Nov 8; lib/nextRead.ts): fetched after each turn of a GPT-Live call, and handed to
  // the voice the moment he says "go on", without waiting for the server. Dropped whenever the place may have moved.
  const nextReady = useRef<{ early: string; at: { base: string; n: number; part?: number }; sid: string } | null>(null);
  const nextTry = useRef(0);
  // Dec 21: Big picture first (Settings → Learning style): each line's background and big picture, said by the voice
  // before it reads the line. Kept once per line on the server; fetched ahead with the next piece, so it's usually ready.
  const bigAsk = useRef(new Map<string, Promise<string>>());
  const bigText = (base: string, n: number): Promise<string> => {
    const k = `${base}:${n}`;
    let p = bigAsk.current.get(k);
    if (!p) {
      p = fetch(`/api/bigpicture?ref=${encodeURIComponent(k)}&say=1`).then((r) => r.json()).then((d) => { const t = typeof d?.text === 'string' ? d.text : ''; if (!t) bigAsk.current.delete(k); return t; })
        .catch(() => { bigAsk.current.delete(k); return ''; });
      bigAsk.current.set(k, p);
    }
    return p;
  };
  // The big picture to say before a piece, or '' (off; the later parts of a long line, whose big picture was already
  // said with its first; or it didn't come within 12 s).
  const bigFor = (at?: { base?: string; n?: number; part?: number } | null): Promise<string> => (
    settingsRef.current.bigFirst && at?.base && at.n && (at.part ?? 1) <= 1
      ? Promise.race([bigText(at.base, at.n), new Promise<string>((res) => window.setTimeout(() => res(''), 12_000))]) : Promise.resolve(''));
  const earlyGate = useRef<Promise<void>>(Promise.resolve()); // the piece goes to the voice first, then its explanation
  const prefetchNext = () => {
    const sid = sessionIdRef.current;
    nextReady.current = null;
    if (!sid || settingsRef.current.liveEngine === 'gemini') return;
    const t = ++nextTry.current;
    fetch('/api/live/next', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: sid }) })
      .then((r) => r.json()).then((d) => { if (t === nextTry.current && d?.next?.early) { nextReady.current = { ...d.next, sid }; if (settingsRef.current.bigFirst && d.next.at?.base) void bigText(d.next.at.base, d.next.at.n); } }).catch(() => {});
  };
  // "Go on" in any words ("yeah, go ahead", "go further", "next"…): a second one while the first is still coming is
  // the same request (he often says it twice while the voice says "one moment"), not a second step forward.
  const GO_WORDS = new Set('yeah yes yep ok okay sure right alright go on ahead further next continue keep going carry please let lets so and um uh the'.split(' '));
  const isGoOn = (t: string) => { const w = t.toLowerCase().replace(/[’']/g, '').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(Boolean); return w.length > 0 && w.length <= 8 && w.some((x) => /^(go|going|next|continue|further)$/.test(x)) && w.every((x) => GO_WORDS.has(x)); };
  const liveSpeech = useRef({ buf: '', out: '', sent: false }); // the answer, as it streams, for the Live voice
  const exactSent = useRef(0);      // phrases of a [[say]] block already handed to the voice
  const afterSay = useRef(false);   // the [[say]] block is done; the rest is handed over at the end
  const preStreamed = useRef(false); // something before the [[say]] block was already spoken
  // Read-through (say over the pesukim / shnayim mikra): where we are, while it's running.
  const readingRef = useRef<{ mode: string; base: string; next: number; id: number } | null>(null);
  const [readingOn, setReadingOn] = useState(false);
  // Open the Sefer straight into the Library (from the top bar or the start screen).
  const [libReq, setLibReq] = useState(0);
  const [textTick, setTextTick] = useState(0); // Quiet chat: go to its Text tab
  const openLibrary = () => { setSeferOpen(true); setLibReq((n) => n + 1); };
  const acknowledgeLibrary = useCallback(() => setLibReq(0), []);
  const coachLog = useRef<{ learner: string; said: string }[]>([]);
  const coachBusy = useRef(false);
  const liveRef = useRef<{ note: (t: string) => void } | null>(null);
  const talkTapAt = useRef(0); // when Talk was last tapped to start a call
  const [driving, setDriving] = useState(false); // driving mode (Settings → Extras)
  // Offline reading (Settings → Extras): the Library reads the switch from the phone; the app itself is kept on the
  // phone by a service worker (public/sw.js), registered only while it's on.
  useEffect(() => {
    try { localStorage.setItem('chavrusa-offline', settings.offline !== false ? '1' : '0'); } catch { /* optional */ }
    if (!('serviceWorker' in navigator)) return;
    if (settings.offline !== false) navigator.serviceWorker.register('/sw.js').catch(() => {}); // on unless turned off (Nov 18)
    else navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => { if (r.active?.scriptURL.endsWith('/sw.js')) void r.unregister(); })).catch(() => {});
  }, [settings.offline]);
  // Why the voice didn't start (or dropped), shown right by the Talk button for a few seconds: on the
  // Mikraos Gedolos page or the daf, the chat with the error message is hidden.
  const [liveErr, setLiveErr] = useState('');
  const liveErrTimer = useRef(0);
  const showLiveErr = (m: string) => { setLiveErr(m); window.clearTimeout(liveErrTimer.current); liveErrTimer.current = window.setTimeout(() => setLiveErr(''), 12_000); };
  const liveOpts: Parameters<typeof useLive>[0] = {
    bigPicture: (ref, n) => (settingsRef.current.bigFirst && !/ on /i.test(ref) ? bigText(ref.replace(/:\d+(-\d+)?$/, ''), n) : null),
    onRequest: (text, id) => {
      const dismiss = 'dismiss' in live ? live.dismiss : null; // GPT-Live (Gemini has no such step)
      if (dismiss && isGoOn(text) && ((liveDelegation.current && isGoOn(liveAsked.current)) || liveQueue.current.some((q) => isGoOn(q.text)))) { dismiss(id); return; }
      liveQueue.current.push({ text, id }); pumpLive();
    },
    onError: (m) => { setItems((it) => [...it, { kind: 'error', text: m }]); showLiveErr(m); },
    checkOn: () => settingsRef.current.liveCheck !== false,
    checkHeOn: () => settingsRef.current.liveCheckHe !== false && (settingsRef.current.voiceReads ?? 'all') === 'all',
    // Keep going by itself: the pause before going on follows the Pauses setting.
    autoGo: () => (settingsRef.current.autoGo ? ({ few: 1.5, normal: 2, more: 4, most: 6 } as Record<string, number>)[settingsRef.current.livePauses ?? 'normal'] ?? 2 : 0),
    onEnded: (seconds) => {
      liveQueue.current = [];
      liveDelegation.current = null;
      fetch('/api/live/usage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seconds, sessionId: sessionIdRef.current, engine: settingsRef.current.liveEngine === 'gemini' ? 'gemini' : 'gpt' }) }).catch(() => {});
    },
    isBusy: () => busyRef.current || !!liveDelegation.current || liveQueue.current.length > 0 || !!readingRef.current,
    sessionId: () => sessionIdRef.current,
    // The voice answered by itself: show the exchange and save it, so the brain knows what was said.
    onAside: (learner, said) => {
      setItems((it) => [...it, ...(learner ? [{ kind: 'user' as const, text: learner }] : []), { kind: 'assistant' as const, text: said, usage: { ai: false, reason: 'The voice answered by itself (part of the call)' } }]);
      fetch('/api/live/aside', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: sessionIdRef.current, user: learner, voice: said }) })
        .then((r) => r.json()).then((d) => { if (d?.session?.id) { sessionIdRef.current = d.session.id; setSessionId(d.session.id); } }).catch(() => {});
    },
    // Saver pauses sooner: never later than 15 quiet seconds.
    idleSeconds: () => { if (isSitting()) return 0; /* Sit with me: never paused for quiet (Nov 16) */ const t = settingsRef.current.liveIdleSec ?? 60; return settingsRef.current.saver !== false && t > 0 ? Math.min(t, SAVER_IDLE_SEC) : t; },
    wakeOnSpeech: () => settingsRef.current.liveWake ?? true,
    // Coach notes (Steady off): after each turn, a quick brain check of the voice against the style and the learner's
    // instructions; if it drifted, a short private note goes to the voice for its next reply. Never waited for.
    onTurn: (learner, said) => {
      const st = settingsRef.current;
      coachLog.current = [...coachLog.current, { learner, said }].slice(-4);
      if (st.liveSteady === true || st.liveCoach !== true || coachBusy.current) return;
      coachBusy.current = true;
      const reqs = requestsRef.current.map((r) => r.content).filter(Boolean);
      fetch('/api/live/coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ log: coachLog.current, requests: reqs, sessionId: sessionIdRef.current }) })
        .then((r) => r.json()).then((d) => { if (d?.note) liveRef.current?.note(d.note); }).catch(() => {})
        .finally(() => { coachBusy.current = false; });
    },
    // The call recorder's summary line: the settings that shape the voice.
    logMeta: () => {
      const st = settingsRef.current;
      return `style ${st.style}${st.blend ? `+${st.blend}` : ''} · voice ${st.liveVoice} · pace ${st.livePace ?? 'natural'} · pauses ${st.livePauses ?? 'normal'} · instructions ${st.liveShort !== false ? 'short' : 'full'} · skip check ${st.liveCheck === false ? 'off' : st.liveCheckHe === false ? 'end only' : 'end + Hebrew'} · reads ${st.voiceReads ?? 'all'} · English ${st.translate ?? 'full'} · keep going ${st.autoGo ? 'on' : 'off'} · ${st.nusach} · accent ${st.liveAccent ? 'on' : 'off'} · spelling ${st.gptSpell ?? 'stressed'} · standard words ${st.houseSay !== false ? 'on' : 'off'} · steady ${st.liveSteady === true ? 'on' : 'off'} · coach ${st.liveCoach === true ? 'on' : 'off'} · saver ${st.saver !== false ? 'on' : 'off'} · pause after ${st.liveIdleSec ?? 60}s · amud intro voice ${st.introVoice !== false ? 'on' : 'off'} · brain ${st.provider}/${st.tier}`;
    },
    // What the voice is reminded of during a call: the style in a few lines, and the learner's instructions for this session.
    reminder: () => {
      const st = settingsRef.current;
      const card = styleCard(st.style, st.customStyles, st) + (st.blend ? ` Also: ${styleCard(st.blend, st.customStyles).replace(/^.*?this style's part\. /, '')}` : '');
      const reqs = requestsRef.current.map((r) => r.content).filter(Boolean);
      return `Stay in this style every move. ${card}${reqs.length ? ` The learner's instructions for this session (they come before everything else): ${reqs.map((r) => `"${r}"`).join('; ')}.` : ''}`;
    },
  };
  // Two live voices side by side: GPT-Live, and Gemini Live as a test (Settings → Voice → Live voice).
  // Both are always ready; Talk uses the one chosen (a call already going keeps its voice until it ends).
  const liveGpt = useLive(liveOpts);
  const liveGem = useGeminiLive(liveOpts);
  const live = liveGem.active ? liveGem : liveGpt.active ? liveGpt : settings.liveEngine === 'gemini' ? liveGem : liveGpt;
  // Sit with me (Nov 16, Focus help): when the call has been quiet for a few minutes, the chavrusa checks in with one
  // short sentence. The call ends: Sit with me ends.
  const sitAct = useRef(Date.now());
  useEffect(() => { sitAct.current = Date.now(); }, [live.heard, live.state]);
  useEffect(() => {
    if (!live.active) { setSitting(false); return; }
    const id = window.setInterval(() => {
      if (!isSitting() || live.state === 'paused') return;
      const mins = settingsRef.current.sitCheck ?? 5;
      if (Date.now() - sitAct.current > mins * 60_000) { sitAct.current = Date.now(); live.nudge(); }
    }, 15_000);
    return () => window.clearInterval(id);
  }, [live.active, live.state, live]);
  liveRef.current = live;
  // A call starting: the next piece gets ready right away (the opening's "go on" uses it).
  useEffect(() => { if (live.active) prefetchNext(); else { nextReady.current = null; nextTry.current++; } }, [live.active]); // eslint-disable-line react-hooks/exhaustive-deps
  // The learner gave a new instruction, or changed the style, during a call: the voice is told at its next turn.
  useEffect(() => { if (live.active) live.remind(); }, [requests, settings.style, settings.blend]); // eslint-disable-line react-hooks/exhaustive-deps
  // Nov 22: the chavrusa's face in a voice call (Settings → Voice → His face in a call), with the call's End button,
  // on every screen. Face set to Off: just a small "Voice on · End" pill. Also whenever a recorded voice plays (Big
  // picture, the Chazara recap) when the face is chosen to be seen; then End stops the recording. And in the older
  // talk mode (not live), the same as a call.
  const clipOn = useClipPlaying();
  const faceKind = settings.callFace ?? 'drawn';
  const callState = live.active ? live.state : convo ? (voice.state === 'speaking' ? 'speaking' : voice.state === 'transcribing' ? 'thinking' : 'listening') : '';
  const faceEl = live.active || convo
    ? <TalkingFace state={clipOn ? 'speaking' : callState} kind={faceKind} onEnd={() => { if (clipOn) stopClip(); if (live.active) live.stop(); else if (convo) toggleTalk(); }} />
    : clipOn && faceKind !== 'off'
      ? <TalkingFace state="speaking" kind={faceKind} onEnd={stopClip} />
      : null;

  function pumpLive() {
    if (busyRef.current || liveDelegation.current || !liveQueue.current.length) return;
    const next = liveQueue.current.shift()!;
    liveDelegation.current = next.id;
    liveAsked.current = next.text;
    // "Go on" with the next piece already in hand: the voice gets it now; the server only records it and explains.
    const ready = nextReady.current;
    nextReady.current = null; nextTry.current++;
    if (ready && ready.sid === sessionIdRef.current && isGoOn(next.text) && 'readNow' in live && live.active) {
      const body = ready.early.match(/\[\[say\]\]([\s\S]*?)\[\[\/say\]\]/i)?.[1] ?? '';
      if (body) {
        const go = (before: string) => {
          logLine('BRAIN', `next piece handed at once (ready in advance)${before ? ', its big picture first' : ''}: ${body.slice(0, 300)}`);
          live.readNow(next.id, body, before || undefined);
          earlyHanded.current = next.id;
          send(next.text, { live: true, handed: { early: ready.early, at: ready.at } });
        };
        void bigFor(ready.at).then(go);
        return;
      }
    }
    send(next.text, { live: true });
  }

  function toggleTalk() {
    setLiveErr('');
    if (live.supported) { // the live voice only
      if (convo) setConvoMode(false);
      if (live.active) {
        // A second tap right after Talk (log of Nov 8, 8:03 AM: Gemini calls ended 1 s in, by themselves) is taken
        // as the same tap, not as "end the call".
        if (Date.now() - talkTapAt.current < 1200 && live.state === 'connecting') { logLine('──', 'a second tap while connecting: ignored'); return; }
        logLine('──', 'Talk tapped: ending the call');
        live.stop();
      } else {
        talkTapAt.current = Date.now(); voice.shutdown();
        // Dec 21: start exactly where he is on the page: the line he's looking at (the Sefer answers), saved as where
        // we are (so "go on" goes on from there) and sent with the call's setup.
        const here = { ref: '', n: 0 } as { ref: string; n: number; source?: SourceData };
        window.dispatchEvent(new CustomEvent('chavrusa-here', { detail: here }));
        if (here.ref && here.n > 0) {
          setStartHere(`${here.ref}:${here.n}`);
          if (settingsRef.current.bigFirst && !/ on /i.test(here.ref)) void bigText(here.ref, here.n); // ready by the time the call opens
          const sid = sessionIdRef.current, source = sources.find((x) => x.ref === here.ref) ?? here.source;
          if (sid) fetch('/api/place', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: sid, ref: here.ref, n: here.n, ...(source ? { source } : {}) }) }).catch(() => {});
          logLine('──', `Talk: starting where he is on the page, ${here.ref} line ${here.n}`);
        }
        live.start();
      }
    } else {
      if (live.active) live.stop();
      setConvoMode(!convo);
    }
  }
  const talking = convo || live.active;
  // "What we learned" (Settings → Extras): when a call of 3 minutes or more ends, a short summary of it goes to the
  // Notebook, on the place we ended (app/api/daysummary).
  // Learning time (Home): a minute is counted for each minute the learner is in a text and has touched, scrolled or
  // typed in the last two minutes, or a call is on (app/api/time).
  const touched = useRef(0);
  useEffect(() => {
    const t = () => { touched.current = Date.now(); };
    for (const e of ['pointerdown', 'keydown', 'scroll', 'touchstart']) window.addEventListener(e, t, { passive: true, capture: true });
    const tick = window.setInterval(() => {
      const learning = callOnRef.current || (document.visibilityState === 'visible' && viewRef.current === 'learn' && Date.now() - touched.current < 120_000);
      if (!learning) return;
      const d = new Date();
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      void fetch('/api/time', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ day, add: 1 }) }).then(() => window.dispatchEvent(new Event('chavrusa-time'))).catch(() => {});
    }, 60_000);
    return () => { window.clearInterval(tick); for (const e of ['pointerdown', 'keydown', 'scroll', 'touchstart']) window.removeEventListener(e, t, { capture: true }); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const callOnRef = useRef(false); callOnRef.current = live.active;
  const callMark = useRef<{ at: number; from: number } | null>(null);
  const itemsRef = useRef(items); itemsRef.current = items;
  useEffect(() => {
    if (live.active) { callMark.current = { at: Date.now(), from: itemsRef.current.length }; return; }
    const m = callMark.current; callMark.current = null;
    if (!m || settings.daySummary === false || Date.now() - m.at < 3 * 60_000) return;
    const said = itemsRef.current.slice(m.from).flatMap((x) => (x.kind === 'user' ? [{ who: 'me', text: x.text }] : x.kind === 'assistant' ? [{ who: 'chavrusa', text: x.text }] : []));
    const here = sources[selected];
    void fetch('/api/daysummary', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: here?.ref ?? '', n: here?.focus ?? 1, transcript: said }) })
      .then((r) => r.json()).then((d) => { if (d.note) window.dispatchEvent(new Event('chavrusa-notes')); }).catch(() => {});
  }, [live.active]); // eslint-disable-line react-hooks/exhaustive-deps
  // Blank screen during a voice conversation (purely verbal). "Show screen" peeks for the rest of this call.
  const [peek, setPeek] = useState(false);
  useEffect(() => { if (!talking) setPeek(false); }, [talking]);
  const blank = !!settings.blankCall && talking && !peek;

  function setConvoMode(on: boolean) {
    convoRef.current = on;
    setConvo(on);
    if (on) { voice.unlock(); voice.listen(); }
    else voice.stopAll();
  }

  async function sayAloud(text: string) {
    const ok = await voice.speak(text);
    if (ok && convoRef.current) voice.listen();
  }
  const [pulse, setPulse] = useState(false);
  const [drawer, setDrawer] = useState<'sessions' | 'settings' | null>(null);
  // The new main screen (Settings → Main screen): it opens first every time; 'learn' is the text and the chavrusa.
  const [view, setView] = useState<'home' | 'learn' | 'recent' | 'themes' | 'settings'>('home');
  const viewRef = useRef(view); viewRef.current = view; // for the learning-time count
  const [settingsFrom, setSettingsFrom] = useState<'home' | 'learn'>('home'); // where Settings' back arrow returns to
  const [sessionsLoaded, setSessionsLoaded] = useState(false);
  const [contInfo, setContInfoState] = useState<(ContinueInfo & { id?: string }) | null>(null);
  // Kept on the phone too, so the main screen shows the right place at once, not something else first.
  const setContInfo = (c: (ContinueInfo & { id?: string }) | null) => { setContInfoState(c); try { if (c) localStorage.setItem('chavrusa_cont', JSON.stringify(c)); } catch { /* optional */ } };
  useEffect(() => { try { const k = localStorage.getItem('chavrusa_cont'); if (k) setContInfoState(JSON.parse(k)); } catch { /* optional */ } }, []);
  const [help, setHelp] = useState(false);
  // The Notebook (components/Notebook.tsx): opened from Home, the Library, or anywhere ("chavrusa-notebook").
  const [notebook, setNotebook] = useState(false);
  useEffect(() => {
    const open = () => setNotebook(true);
    window.addEventListener('chavrusa-notebook', open);
    return () => window.removeEventListener('chavrusa-notebook', open);
  }, []);
  useBackLayer(notebook, () => setNotebook(false));
  const [sandReview, setSandReview] = useState(false);
  useBackLayer(sandReview, () => setSandReview(false));
  // Nov 25: Bechina (a test on the Gemara, with Tosafos if he wants): from the ⋯ menu or from Review.
  const [bechina, setBechina] = useState(false);
  // Nov 29: Shnayim Mikra (from Library → Today's learning, or the ⋯ menu in a Chumash)
  const [shnayim, setShnayim] = useState<{ start: ShnayimPos; end?: ShnayimPos; title?: string } | null>(null);
  useEffect(() => { const on = (e: Event) => setShnayim((e as CustomEvent).detail); window.addEventListener('chavrusa-shnayim', on); return () => window.removeEventListener('chavrusa-shnayim', on); }, []);
  useBackLayer(bechina, () => setBechina(false));
  useEffect(() => { const on = () => { setSandReview(false); setBechina(true); }; window.addEventListener('chavrusa-bechina', on); return () => window.removeEventListener('chavrusa-bechina', on); }, []);
  useEffect(() => { const go = () => { setSettingsFrom(view === 'learn' ? 'learn' : 'home'); refreshSessions(); setView('recent'); }; window.addEventListener('chavrusa-recent', go); return () => window.removeEventListener('chavrusa-recent', go); }); // Nov 16: ⋯ → Recent sessions
  useEffect(() => { const open=()=>setSandReview(true); window.addEventListener('sand-review',open); return()=>window.removeEventListener('sand-review',open); }, []);
  // Focus help's "Stop here" (Nov 17): back to Home; the place is kept.
  useEffect(() => { setNameFix(settings.learnerName, settings.learnerSay); }, [settings.learnerName, settings.learnerSay]); // Nov 30: his name written his way in the voice's words
  // Nov 30: a chart's "Began on 2b" step: open that amud at its line
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ ref: string; line: number }>).detail; if (!d?.ref) return; setView('learn'); void openExact(d.ref, d.line); };
    window.addEventListener('chavrusa-open-at', on);
    return () => window.removeEventListener('chavrusa-open-at', on);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const go = () => setView('home'); window.addEventListener('chavrusa-home', go); return () => window.removeEventListener('chavrusa-home', go); }, []);
  // "How to use the app" from Settings: back to Home, where the guide opens.
  useEffect(() => {
    const go = () => { setDrawer(null); setView('home'); window.setTimeout(() => window.dispatchEvent(new Event('chavrusa-guide')), 200); };
    window.addEventListener('chavrusa-guide-go', go);
    return () => window.removeEventListener('chavrusa-guide-go', go);
  }, []);
  // Start a call straight away ("Hey Siri, open Learn", or a Home Screen icon made from the address …/?talk=1): the app
  // opens on the place you were, with one big button. The phone asks for one tap before it lets a page use the
  // microphone and speaker, so the tap is all it takes (Settings → Extras → Start a call from Siri).
  const [quickTalk, setQuickTalk] = useState(false);
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      if (q.get('talk') !== '1') return;
      window.history.replaceState(window.history.state, '', window.location.pathname);
      setQuickTalk(true);
    } catch { /* optional */ }
  }, []);
  const startQuickTalk = async () => {
    setQuickTalk(false);
    const c = contInfo;
    try {
      if (c?.id && c.id !== sessionId) await openSession(c.id);
      else if (c?.ref) { const src = sources.find((x) => x.ref === c.ref); if (src) showSource({ ...src, focus: c.line ?? src.focus }); else await openExact(c.ref, c.line); }
    } catch { /* start the call anyway */ }
    setView('learn');
    window.setTimeout(() => { if (!live.active) toggleTalk(); }, 0);
  };
  const quickTalkCard = quickTalk ? (
    <div className="qt" role="dialog" aria-label="Start learning">
      <button className="qt-go" onClick={() => void startQuickTalk()}>
        <svg aria-hidden="true" width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        <b>Tap to start learning</b>
        <span>{contInfo?.ref ? `Where we left off: ${contInfo.ref}` : 'Your chavrusa will ask what to learn'}</span>
      </button>
      <button className="qt-x" onClick={() => setQuickTalk(false)}>Not now</button>
    </div>
  ) : null;
  // Back from Stripe (buying credit): open Settings, where Credits shows the new balance, and tidy the address.
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      if (!q.has('credit')) return;
      window.history.replaceState(window.history.state, '', window.location.pathname);
      setSettingsFrom('home'); setView('settings');
    } catch { /* optional */ }
  }, []);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  useEffect(() => { busyRef.current = busy; }, [busy]);
  const [status, setStatus] = useState('');
  const [sessionUsd, setSessionUsd] = useState(0);
  const [isWide, setIsWide] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const warned = useRef(false);

  const designPreviewOnly = useRef(false);
  // ---------- Load ----------
  useEffect(() => {
    const requestedLook = new URLSearchParams(window.location.search).get('preview-look');
    const previewLook = isExperience(requestedLook) || requestedLook === 'clay' || requestedLook === 'chatgpt' ? requestedLook : null;
    designPreviewOnly.current = !!previewLook;
    try {
      const kept = localStorage.getItem('chavrusa_settings');
      if (kept) { setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(kept), ...(previewLook ? { theme: previewLook } : {}) }); setReady(true); }
    } catch { /* storage unavailable */ }
    const fallback = window.setTimeout(() => setReady(true), 2500); // never stay blank
    fetch('/api/settings').then((r) => r.json()).then((s) => {
      window.clearTimeout(fallback);
      setReady(true);
      if (s && !s.error) { setSettings(previewLook ? { ...s, theme: previewLook } : s); try { localStorage.setItem('chavrusa_settings', JSON.stringify(s)); } catch { /* optional */ } }
      else setItems([{ kind: 'error', text: `Could not reach the database: ${s?.error ?? 'unknown error'}` }]);
      setLoaded(true);
    }).catch((e) => { window.clearTimeout(fallback); setReady(true); if (navigator.onLine !== false) setItems([{ kind: 'error', text: `Could not load settings: ${String(e)}` }]); setLoaded(true); }); // offline: the settings kept on the phone are used, quietly
    refreshSessions();
    try { if (localStorage.getItem('chavrusa_disclaimer2') === '1') setSeenDisclaimer(true); } catch { /* storage unavailable */ }
    const mq = window.matchMedia('(min-width: 1000px)');
    const on = () => setIsWide(mq.matches);
    on(); mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // Dec 1: Home never moves after it shows, and a picture behind it never shows grey first. Home is laid out hidden, and
  // shown at once when it's whole: its fonts loaded and the picture behind it (or My photo) ready. Each picture is waited
  // for once; after that Home shows at once. Never more than 1.5 seconds.
  const [homeOk, setHomeOk] = useState(false);
  const homeOkFor = useRef('');
  useEffect(() => {
    if (!ready || view !== 'home') return;
    const key = `${settings.theme}|${settings.homeBg ?? 'none'}`;
    if (homeOkFor.current === key) { setHomeOk(true); return; }
    setHomeOk(false);
    let off = false;
    const show = () => { if (off) return; off = true; homeOkFor.current = key; setHomeOk(true); };
    const cap = window.setTimeout(show, 1500);
    const img = (src: string) => new Promise<void>((res) => { const i = new Image(); i.onload = () => { i.decode().then(() => res(), () => res()); }; i.onerror = () => res(); i.src = src; });
    requestAnimationFrame(() => requestAnimationFrame(async () => {
      const waits: Promise<unknown>[] = [];
      try { if (document.fonts) waits.push(document.fonts.ready); } catch { /* no font API */ }
      const shell = document.querySelector('.home-shell:not(.inner)');
      const bg = shell ? getComputedStyle(shell).backgroundImage : '';
      for (const m of bg.matchAll(/url\(["']?([^"')]+)["']?\)/g)) waits.push(img(m[1]));
      const own = document.querySelector<HTMLImageElement>('.hb-own img');
      if (own) waits.push(own.complete ? own.decode().catch(() => undefined) : new Promise((res) => { own.onload = own.onerror = () => res(undefined); }));
      await Promise.all(waits);
      window.clearTimeout(cap); show();
    }));
    return () => { off = true; window.clearTimeout(cap); };
  }, [ready, view, settings.theme, settings.homeBg]);

  // Apply theme and text sizes.
  // Dec 1: typing in the reader (Ask, a note…), the bottom buttons (the amud pill, auto-scroll, the mic, the bar) step
  // aside, so they don't ride up over the page with the keyboard.
  useEffect(() => {
    const upd = () => { const a = document.activeElement; const on = !!a && a.matches('input, textarea') && !!a.closest('.sefer, .st-study, .st-source'); document.documentElement.toggleAttribute('data-typing', on); };
    document.addEventListener('focusin', upd); document.addEventListener('focusout', () => window.setTimeout(upd, 0));
    return () => { document.removeEventListener('focusin', upd); document.documentElement.removeAttribute('data-typing'); };
  }, []);
  // Dec 1: Playful icons take effect at once (it sat in an effect that didn't rerun for it, so it waited for a refresh).
  useEffect(() => {
    document.documentElement.dataset.funicons = settings.playfulIcons ? 'on' : 'off';
    try { document.cookie = `funicons=${settings.playfulIcons ? 'on' : 'off'}; path=/; max-age=31536000; samesite=lax`; } catch { /* optional */ }
  }, [settings.playfulIcons]);
  useEffect(() => {
    if (settings === DEFAULT_SETTINGS) return; // not loaded yet: keep the look the page opened with
    const root = document.documentElement;
    root.dataset.look = settings.theme;
    if(settings.theme==='guided-learning') root.dataset.guidedPalette=guidedPalette(settings.guidedPalette); else delete root.dataset.guidedPalette;
    if (isExperience(settings.theme)) root.dataset.experience = settings.theme; else delete root.dataset.experience;
    try { if (!designPreviewOnly.current) document.cookie = `ui=${settings.theme}|${Math.round(settings.heSize)}|${Math.round(settings.enSize)}|${settings.rashiScript ? 'on' : 'off'}|${Math.round(settings.commSize ?? 20)}|${settings.fonts?.[settings.theme]?.en ?? ''}|${settings.fonts?.[settings.theme]?.he ?? ''}|${(['he', 'en', 'comm', 'intro'] as const).map((p) => colorOf(settings, p)).join('.')}|${(['he', 'en', 'comm', 'intro'] as const).map((p) => (settings.bold?.[p] ? 'b' : '-')).join('')}|${settings.fonts?.[settings.theme]?.comm ?? ''}|${guidedPalette(settings.guidedPalette)}; path=/; max-age=31536000; samesite=lax`; } catch { /* optional */ }
    root.dataset.paper = settings.paper ?? 'look';
    root.dataset.tex = settings.paperTex ?? 'off'; // Nov 17: paper texture
    try { document.cookie = `tex=${settings.paperTex ?? 'off'}; path=/; max-age=31536000; samesite=lax`; } catch { /* optional */ }
    requestAnimationFrame(() => baseStatus()); // the clock strip takes the page's color (Nov 16)
    try { document.cookie = `paper=${settings.paper ?? 'look'}; path=/; max-age=31536000; samesite=lax`; } catch { /* optional */ }
    root.dataset.rashi = settings.rashiScript ? 'on' : 'off';
    root.dataset.justify = settings.justify ? 'on' : 'off';
    root.dataset.gap = settings.partGap ?? 'normal';
    root.dataset.margin = settings.sideMargin ?? 'normal';
    root.dataset.enmark = settings.enMark ?? 'plain';
    root.dataset.hespace = settings.heSpacing ?? 'normal';
    root.dataset.enbold = settings.enBold === false ? 'off' : 'on';
    root.dataset.sbs = settings.sbs ? 'on' : 'off'; // Nov 29: side by side
    root.dataset.ilen = settings.ilEn ?? (settings.enMark === 'only' ? 'only' : 'full');
    // Dec 13: phrase by phrase, centered (everywhere); data-ilby says whether the reader's English is by phrase
    if (settings.phCenter) root.dataset.phc = 'on'; else delete root.dataset.phc;
    root.dataset.ilby = settings.interlinear ? (settings.ilBy === 'sentence' ? 'sentence' : 'phrase') : 'line';
    for (const p of ['he', 'en', 'comm', 'intro'] as const) { root.setAttribute(`data-c-${p}`, colorOf(settings, p)); root.setAttribute(`data-b-${p}`, settings.bold?.[p] ? 'on' : 'off'); }
    root.style.setProperty('--he-size', `${settings.heSize}px`);
    root.style.setProperty('--en-size', `${settings.enSize}px`);
    root.style.setProperty('--comm-size', `${settings.commSize ?? 20}px`);
    root.dataset.aihe = settings.aiHeFont ?? 'text';
    // Dec 1: what the AI writes depends on these; when one changes, the screens showing AI text fetch again.
    const aiKeyBefore = `${root.dataset.lwtone}|${root.dataset.ailang}|${root.dataset.lstyle}`;
    root.dataset.ailang = settings.aiLang ?? 'en';
    root.dataset.spell = settings.spelling ?? 'yeshivish';
    root.dataset.homebg = settings.homeBg ?? 'none'; // Nov 18: the Kosel behind Home
    root.dataset.lwview = settings.lwLook ?? 'inline';
    setSayPrefs(settings.sayHide, settings.explainAt, settings.sayLayout); // Nov 27: the ✦ menu's hidden buttons; Nov 29: where Explain opens
    root.dataset.lwdeep = settings.lwDeepTogether ? 'with' : 'tap';
    root.dataset.lstyle = settings.style ?? ''; // Nov 21: Learn with me in Iyun brings Rashi and Tosafos
    root.dataset.lwtone = settings.lwTone === 'custom' ? `custom:${settings.customTone ?? ''}` : settings.lwTone ?? 'awake';
    { // Nov 19: the tone's name, shown at the top of Learn with me so he can see which one is writing
      const own = (settings.customTones ?? []).filter((t) => t.text?.trim());
      const cur = own.find((t) => t.id === settings.customToneId) ?? own.find((t) => t.text.trim() === settings.customTone?.trim()) ?? own[0];
      root.dataset.lwtonename = settings.lwTone === 'calm' ? 'Calm' : settings.lwTone === 'custom' && (cur || settings.customTone?.trim()) ? (cur?.name?.trim() || 'My own tone') : 'Wake me up';
    } // Learn with me's copies kept per tone // Nov 18: Shabbos or Shabbat, in titles, the Library and the English // the app's own copies of AI writing are kept per language
    if (aiKeyBefore !== `${root.dataset.lwtone}|${root.dataset.ailang}|${root.dataset.lstyle}` && !aiKeyBefore.startsWith('undefined|')) window.dispatchEvent(new Event(AI_CHANGED));
    if (settings.aiSize) root.style.setProperty('--ai-size', `${settings.aiSize}px`); else root.style.removeProperty('--ai-size');
    // Fonts chosen for this look (or the look's own).
    const f = settings.fonts?.[settings.theme] ?? {};
    const en = fontStack(FONTS_EN, f.en), he = fontStack(FONTS_HE, f.he);
    root.dataset.enfont = en ? 'chosen' : 'look';
    if (fontItalic(f.en)) root.dataset.enital = 'on'; else delete root.dataset.enital;
    if (fontHeavy(f.he)) root.dataset.heheavy = 'on'; else delete root.dataset.heheavy;
    { const w = fontWeight(f.he); if (w) root.dataset.hewt = String(w); else delete root.dataset.hewt; }
    if (en) { root.style.setProperty('--f-body', en); root.style.setProperty('--f-ui', en); } else { root.style.removeProperty('--f-body'); root.style.removeProperty('--f-ui'); }
    if (he) root.style.setProperty('--f-he', he); else root.style.removeProperty('--f-he');
    root.dataset.hefont = he ? 'chosen' : 'look'; // a chosen Hebrew font wins over the trop font (globals.css)
    // The commentaries' own font (Nov 7): Rashi script, the text's font, or any Hebrew font.
    const cf = f.comm || (settings.rashiScript ? 'rashi' : 'same');
    root.dataset.commfont = cf === 'rashi' ? 'rashi' : cf === 'same' ? 'same' : 'chosen';
    const cs = fontStack(FONTS_COMM, cf);
    if (cf !== 'rashi' && cf !== 'same' && cs) root.style.setProperty('--f-comm', cs); else root.style.removeProperty('--f-comm');
  }, [settings.guidedPalette, settings.theme, settings.heSize, settings.enSize, settings.commSize, settings.aiSize, settings.aiHeFont, settings.aiLang, settings.spelling, settings.lwTone, settings.lwLook, settings.lwDeepTogether, settings.customTone, settings.customTones, settings.customToneId, settings.homeBg, settings.rashiScript, settings.fonts, settings.enMark, settings.colors, settings.bold, settings.heSpacing, settings.enBold, settings.ilEn, settings.justify, settings.partGap, settings.sideMargin, settings.paper, settings.paperTex, settings.sayHide, settings.explainAt, settings.sayLayout, settings.sbs, settings.phCenter, settings.interlinear, settings.ilBy]);

  useEffect(() => { threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight, behavior: 'smooth' }); }, [items, status]);

  const [lastBump, setLastBump] = useState(0); // Nov 29: Shnayim Mikra (an overlay) moved the last place
  useEffect(() => { const on = () => setLastBump((v) => v + 1); window.addEventListener('chavrusa-last', on); return () => window.removeEventListener('chavrusa-last', on); }, []);
  // The new main screen's "pick up where you left off": the last session's place (only when nothing is open yet).
  useEffect(() => {
    if (view !== 'home') return;
    const id = sessionId ?? sessions[0]?.id;
    // Dec 20: the newest place kept on this phone shows at once (it waited for the server, a few seconds); the server's
    // copy below only replaces it when a message or tap there is newer.
    try {
      const g1 = JSON.parse(localStorage.getItem('chavrusa_last') ?? 'null') as { kind?: string; sid?: string; ref?: string; heRef?: string; line?: number; title?: string; pos?: ShnayimPos } | null;
      if (g1?.kind === 'shnayim' && g1.pos) setContInfo({ ref: `Shnayim Mikra · ${g1.title ?? g1.pos.book}`, title: 'shnayim' });
      else if (g1?.ref && g1.heRef) setContInfo({ id: g1.sid, title: sessions.find((x) => x.id === g1.sid)?.title, heRef: g1.heRef, ref: g1.ref, line: g1.line });
    } catch { /* optional */ }
    // Nov 29: Shnayim Mikra last (it has no session): it wins when newer than the session's last activity.
    try {
      const g0 = JSON.parse(localStorage.getItem('chavrusa_last') ?? 'null') as { kind?: string; at: number; title?: string; pos?: ShnayimPos } | null;
      const r0 = sessions.find((x) => x.id === id);
      if (g0?.kind === 'shnayim' && g0.pos && g0.at > (Date.parse(r0?.updated_at ?? '') || 0)) { setContInfo({ ref: `Shnayim Mikra · ${g0.title ?? g0.pos.book}`, title: 'shnayim' }); return; }
    } catch { /* optional */ }
    // The session list hasn't arrived yet: keep showing the place remembered on the phone (never "Begin learning" first).
    if (!id) { if (sessionsLoaded) { setContInfoState(null); try { localStorage.removeItem('chavrusa_cont'); } catch { /* optional */ } } return; }
    const row = sessions.find((x) => x.id === id);
    let gone = false;
    fetch(`/api/sessions/${id}`).then((r) => r.json()).then((d) => {
      if (gone || d?.error) return;
      // Nov 29: "Return to your learning" didn't follow him: the newest place he scrolled to anywhere (in any session)
      // wins over an older tap or message, so Home shows where he really was last.
      try {
        const g = JSON.parse(localStorage.getItem('chavrusa_last') ?? 'null') as { kind?: string; sid: string; ref: string; heRef: string; line: number; at: number; title?: string; pos?: ShnayimPos; end?: ShnayimPos } | null;
        const lastMsg = Math.max(0, ...((d.messages ?? []) as { created_at?: string }[]).map((m) => Date.parse(m.created_at ?? '') || 0));
        const lastTap = Math.max(0, ...((d.sources ?? []) as SourceData[]).map((x) => x.tappedAt ?? 0));
        if (g?.kind === 'shnayim' && g.pos && g.at > Math.max(lastMsg, lastTap)) { setContInfo({ ref: `Shnayim Mikra · ${g.title ?? g.pos.book}`, title: 'shnayim', line: g.pos.pasuk ? undefined : undefined }); return; }
        if (g?.sid && g.ref && g.at > Math.max(lastMsg, lastTap)) { setContInfo({ id: g.sid, title: sessions.find((x) => x.id === g.sid)?.title, heRef: g.heRef, ref: g.ref, line: g.line }); return; }
      } catch { /* optional */ }
      const pl = (seenFor(id, d) ?? d.place) as { ref: string; heRef: string; line: number } | null;
      if (pl) { setContInfo({ id, title: row?.title, heRef: pl.heRef, ref: pl.ref, line: pl.line }); return; }
      const main = Array.isArray(d.sources) ? [...(d.sources as SourceData[])].reverse().find((x) => !/ on /i.test(x.ref)) : null;
      setContInfo(main ? { id, title: row?.title, heRef: main.heRef, ref: main.ref, line: main.focus } : { id, title: row?.title ?? d.session?.title, when: row?.updated_at });
    }).catch(() => {});
    return () => { gone = true; };
  }, [view, sessionId, sessions, sessionsLoaded, lastBump]);

  function refreshSessions() {
    fetch('/api/sessions').then((r) => r.json()).then((d) => { if (Array.isArray(d)) { setSessions(d); setSessionsLoaded(true); } });
  }

  // Keep this phone's copy of the settings current, for the next time the app opens.
  useEffect(() => {
    if (!loaded || designPreviewOnly.current) return;
    try { localStorage.setItem('chavrusa_settings', JSON.stringify(settings)); } catch { /* optional */ }
  }, [settings, loaded]);

  const saveChain = useRef<Promise<void>>(Promise.resolve());
  const updateSettings = useCallback((patch: Partial<Settings>) => {
    if (patch.ui === 'home') { setDrawer(null); setView('home'); }
    else if (patch.ui === 'classic') setView('learn');
    setSettings((s) => ({ ...s, ...patch }));
    if (designPreviewOnly.current && 'theme' in patch) { const { theme: _theme, ...rest } = patch; if (!Object.keys(rest).length) return; patch = rest; }
    // One save at a time, in order: two changes made in quick succession used to race on the server, and the
    // second could write back the settings as they were before the first.
    saveChain.current = saveChain.current.then(() => fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) }).then(() => undefined, () => undefined));
    settingsSaving(saveChain.current); // Dec 1: AI requests wait for this save (lib/settingsSaved)
  }, []);
  // Focus help changes a setting from the reading screen (Nov 17: clearing "a question for next time").
  useEffect(() => { const on = (e: Event) => updateSettings((e as CustomEvent<Partial<Settings>>).detail ?? {}); window.addEventListener('chavrusa-settings', on); return () => window.removeEventListener('chavrusa-settings', on); }, [updateSettings]);

  // The place he last scrolled to in the Sefer, per session (on this phone). It wins over the session's own place when
  // it is newer than anything said or tapped since: Recent and "pick up where you left off" open there.
  type Seen = { ref: string; heRef: string; line: number; at: number };
  const SEEN_KEY = 'chavrusa_seen';
  const readSeen = (): Record<string, Seen> => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}'); } catch { return {}; } };
  // Nov 29: the first time, Recent's "Last opened" is filled from the places kept on this phone so far.
  useEffect(() => {
    try {
      if (readHistory().length) return;
      const seen = Object.entries(readSeen()).sort((a, b) => a[1].at - b[1].at);
      const byBook = new Map<string, { sid: string; s: Seen }>();
      for (const [sid, x] of seen) byBook.set(bookOf(x.ref), { sid, s: x });
      const list = Array.from(byBook.entries()).map(([b, v]) => ({ key: `s:${b}`, kind: 'sefer' as const, title: v.s.ref, ref: v.s.ref, line: v.s.line, sid: v.sid, at: v.s.at })).sort((a, b) => b.at - a.at);
      localStorage.setItem('chavrusa_history', JSON.stringify(list.slice(0, 40)));
    } catch { /* optional */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  function noteSeen(ref: string, heRef: string, line: number) {
    const id = sessionIdRef.current;
    try {
      // Dec 20: Recent and Home's place are kept even before the learning session exists (it is made a moment after
      // the text opens; a quick look in that moment used to be lost from Recent).
      localStorage.setItem('chavrusa_last', JSON.stringify({ kind: 'sefer', sid: id ?? undefined, ref, heRef, line, at: Date.now() })); // Nov 29: the newest place anywhere
      addHistory({ key: `s:${bookOf(ref)}`, kind: 'sefer', title: ref, ref, line, sid: id ?? undefined }); // Nov 29: Recent, newest first
      setLastBump((v) => v + 1); // Home's card follows at once
      if (!id) return;
      const all = readSeen();
      all[id] = { ref, heRef, line, at: Date.now() };
      const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 40);
      localStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries(keep)));
    } catch { /* optional */ }
  }
  /** The scrolled-to place for this session, if newer than its last message or tapped line. */
  function seenFor(id: string, d: { messages?: { created_at?: string }[]; sources?: SourceData[] }): Seen | null {
    const s = readSeen()[id];
    if (!s) return null;
    // Only a place in a sefer this session learned (the amud or perek before or after counts; another sefer doesn't).
    const book = (r: string) => r.replace(/[\s.]+[\d:ab.-]+$/i, '').trim();
    if (!(d.sources ?? []).some((x) => book(x.ref) === book(s.ref))) return null;
    const lastMsg = Math.max(0, ...(d.messages ?? []).map((m) => Date.parse(m.created_at ?? '') || 0));
    const lastTap = Math.max(0, ...(d.sources ?? []).map((x) => x.tappedAt ?? 0));
    return s.at > Math.max(lastMsg, lastTap) ? s : null;
  }

  // Nov 23: `named` = the sefer the Recents card shows (the session's first). A session can hold more than one sefer
  // (he opened Bereishis from inside a Brachos session); tapping "Brachos 37a" took him to Bereishis, where he was last.
  // Now the card's sefer opens, at the line he was on in it.
  async function openSession(id: string, named?: string | null) {
    setDrawer(null);
    const res = await fetch(`/api/sessions/${id}`);
    const d = await res.json();
    if (d.error) return;
    setSessionId(id);
    setItems(d.messages.map((m: { role: 'user' | 'assistant'; content: string; meta?: { usage?: Usage } | null }) => ({ kind: m.role, text: m.content, usage: m.meta?.usage })));
    // Land on where we were: the place's amud / perek, at its line (or where he last scrolled to, if that is newer).
    const seen = seenFor(id, d);
    let pl = (seen ?? d.place) as { ref: string; line: number } | null;
    const bookOf = (r: string) => r.replace(/[\s.]+[\d:ab.-]+$/i, '').trim();
    const want = named ? (d.sources as SourceData[]).find((x) => x.ref === named) ?? (d.sources as SourceData[]).find((x) => bookOf(x.ref) === bookOf(named)) : undefined;
    if (want && (!pl || bookOf(pl.ref) !== bookOf(want.ref))) {
      const place = d.place as { ref: string; line: number } | null;
      pl = place && bookOf(place.ref) === bookOf(want.ref) ? place : { ref: want.ref, line: want.focus ?? 1 };
    }
    let at = pl ? (d.sources as SourceData[]).findIndex((x) => x.ref === pl!.ref) : -1;
    if (at < 0 && want) { at = (d.sources as SourceData[]).indexOf(want); pl = { ref: want.ref, line: want.focus ?? 1 }; }
    setSources(at >= 0 ? (d.sources as SourceData[]).map((x, k) => (k === at ? { ...x, focus: pl!.line } : x)) : d.sources);
    setSelected(at >= 0 ? at : Math.max(0, d.sources.length - 1));
    sessionIdRef.current = id;
    setSessionUsd(d.sessionUsd ?? 0);
    setRequests(Array.isArray(d.requests) ? d.requests : []);
    setSeferOpen(isWide && d.sources.length > 0);
    warned.current = false;
    // Scrolled on to an amud this session never opened (the next or previous one): open it there.
    if (seen && at < 0 && pl === seen) await openExact(seen.ref, seen.line);
  }

  // Read straight through, piece by piece, until the learner talks or it reaches the end.
  // In a Live call the voice reads each piece aloud; when typing, one longer piece is shown at a time.
  async function readLoop() {
    const st = readingRef.current;
    if (!st) return;
    setReadingOn(true);
    try {
      while (readingRef.current === st) {
        const calling = live.active;
        const q = new URLSearchParams({ base: st.base, from: String(st.next), mode: st.mode, count: String(calling ? (st.mode === 'shnayim' ? 1 : 2) : 5) });
        if (sessionIdRef.current) q.set('session', sessionIdRef.current);
        const r = await fetch(`/api/readthrough?${q}`).then((x) => x.json()).catch(() => ({ error: 'Could not load the next pesukim.' }));
        if (readingRef.current !== st) break;
        if (r.error || r.done) {
          setItems((it) => [...it, { kind: 'event', text: r.error ?? 'That\u2019s the end of what we can read here.' }]);
          break;
        }
        st.base = r.base; st.next = r.next;
        setItems((it) => [...it, { kind: 'assistant', text: `**${r.ref}**\n\n${r.text}`, usage: { ai: false, reason: 'Read-through, straight from Sefaria' } }]);
        if (!calling) {
          setItems((it) => [...it, { kind: 'event', text: 'Say or type \u201ckeep reading\u201d for more.' }]);
          break;
        }
        // The voice gets the lashon kodesh in yeshivish transliteration with the stressed syllable in capitals.
        const spoken = (r.lines as { say: { he: string; en: string; tg: string; heTr?: string; tgTr?: string } }[]).map(({ say: l }) => {
          const he = l.heTr || l.he, tg = l.tgTr || l.tg;
          return st.mode === 'shnayim' ? `${he}\n${he}${tg ? `\n${tg}` : ''}` : st.mode === 'he' ? he : `${he}\n${l.en}`;
        }).join('\n\n');
        const finished = await live.read(spoken);
        if (!finished) break; // the learner started talking
      }
    } finally {
      if (readingRef.current === st) readingRef.current = null;
      setReadingOn(false);
    }
  }
  function stopReadThrough() { readingRef.current = null; live.stopReading(); setReadingOn(false); }

  // The learner tapped a line in the Sefer: learn from there. Saved to the session (so the Chavrusa and a new
  // call start there), and if a call is going, the voice is told right away.
  // Mikraos Gedolos: "Learn this" on a pasuk or a comment. In a call the chavrusa reads it (as "who reads" says) and
  // explains it; otherwise it goes to the chavrusa as a question.
  function learnFromPage(x: { label: string; he: string; en: string }) {
    if (live.active) { live.pointText(x.label, x.he, x.en); return; }
    send(`Let's learn ${x.label}. It says: "${x.he.slice(0, 600)}"${x.en ? ` (in English: "${x.en.slice(0, 600)}")` : ''}`);
  }
  // Nov 22: Big picture → "🎙 Talk about it": the live voice is put on that line and told what the big picture said,
  // so the conversation picks up from there. No call yet: one starts, and the voice is told once it is listening.
  const bpNote = useRef<string | null>(null);
  function talkAbout(src: SourceData, n: number, text: string, what = 'Big picture') {
    // Dec 1: also from any ✦ result (Simple, Explain, Kashya, Halacha…): "what" names it.
    const note = text
      ? `The learner just heard or read the app's "${what}" of ${src.ref}, line ${n}: "${text.slice(0, 1500)}". He tapped "Talk it over": pick up the conversation from that. Don't repeat it; build on it: ask what he'd like to go into, or tie it to the line in front of him.`
      : `The learner asked for the big picture of ${src.ref}, line ${n}: in about half a minute, where this line stands in the sugya and what it is doing; then ask what he'd like to go into.`;
    // Dec 2: a ✦ answer starting the call: the call opens right on it (lib/voiceGuide 'pickup'), not with a fresh hello
    if (!live.active && text && what !== 'Big picture') { setVoiceGuide({ mode: 'pickup', at: `${src.ref}:${n}`, what, text }); pointAt(src, n); toggleTalk(); return; }
    if (live.active && live.state !== 'connecting') live.note(note); else bpNote.current = note;
    pointAt(src, n);
    if (!live.active) toggleTalk();
  }
  useEffect(() => {
    if (!live.active) { if (Date.now() - talkTapAt.current > 15_000) bpNote.current = null; return; } // a call just asked for may still be starting
    if (bpNote.current && live.state !== 'connecting') { live.note(bpNote.current); bpNote.current = null; }
  }, [live.active, live.state]); // eslint-disable-line react-hooks/exhaustive-deps

  function pointAt(src: SourceData, n: number) {
    // The tap wins: drop what was waiting and any read-through; an answer still being written isn't spoken.
    if (live.active) { liveQueue.current = []; liveDelegation.current = null; }
    if (readingRef.current) { readingRef.current = null; setReadingOn(false); }
    showSource({ ...src, focus: n }); // also the next amud / perek shown under the text: it becomes its own tab
    const sid = sessionIdRef.current;
    nextReady.current = null; nextTry.current++;
    if (sid) fetch('/api/place', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: sid, ref: src.ref, n, source: src, ...(live.active ? { part: 1 } : {}) }) }).then(() => { if (live.active) prefetchNext(); }).catch(() => {});
    // The English as the learner chose it for the voice (the literal words, when Sefaria marks them).
    if (live.active) live.pointTo(src.ref, n, src.he[n - 1] ?? '', englishFor(src.en[n - 1] ?? src.altEn?.[n - 1] ?? '', src.enB?.[n - 1], settings.translate, false, src.he[n - 1] ?? ''), src.enB?.[n - 1], !!settings.translate && settings.translate !== 'full');
    setItems((it) => [...it, { kind: 'event', text: `📍 Learning from ${src.ref}, line ${n}.` }]);
  }

  function newSession() {
    setDrawer(null); setSessionId(null); setItems([]); setSources([]); setSelected(0); setSessionUsd(0); setRequests([]);
    warned.current = false;
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  // Clear the whole list: one tap arms it, a second tap (within a few seconds) clears. No pop-up.
  const [clearArmed, setClearArmed] = useState(false);
  async function clearAllSessions() {
    if (!clearArmed) { setClearArmed(true); window.setTimeout(() => setClearArmed(false), 4000); return; }
    setClearArmed(false);
    await fetch('/api/sessions', { method: 'DELETE' });
    newSession();
    refreshSessions();
  }

  async function deleteSessionById(id: string) {
    await fetch(`/api/sessions/${id}`, { method: 'DELETE' });
    if (id === sessionId) newSession();
    refreshSessions();
  }

  // "Rashi on Yoma 3a:4:1" -> under line 4 of Yoma 3a, if Yoma 3a is open. Otherwise it gets its own tab as before.
  function openUnderLine(src: SourceData): boolean {
    const m = src.ref.match(/^(.+?) on (.+)$/);
    if (!m) return false;
    const parts = m[2].split(':');
    const main = parts[0], line = parts[1] ? Number(parts[1].split('-')[0]) : NaN;
    const idx = sourcesRef.current.findIndex((x) => x.ref === main);
    if (idx < 0 || !Number.isFinite(line) || !src.he.length) return false;
    setSelected(idx);
    setSources((s) => s.map((x, i) => (i === idx ? { ...x, focus: line } : x)));
    setInlineComm({ main, line, title: m[1], ref: src.ref, he: src.he, en: src.en.length ? src.en : (src.altEn ?? []), key: Date.now() });
    if (window.matchMedia('(min-width: 1000px)').matches) setSeferOpen(true);
    return true;
  }

  // ---------- Send ----------
  // Put a source on screen (Sefer panel and the bar at the top).
  function showSource(src: SourceData) {
    // Nov 18: every text opened is also kept on the phone, so it opens again with no internet.
    if (settings.offline !== false && src?.ref && src.he?.length && !/ on /i.test(src.ref)) void putText(src.ref, src).catch(() => {});
    setSources((s) => {
      const existing = s.findIndex((x) => x.ref === src.ref);
      if (existing >= 0) {
        setSelected(existing);
        // Same perek/amud, new place in it: move the highlight.
        if (src.focus && src.focus !== s[existing].focus) { const copy = s.slice(); copy[existing] = { ...s[existing], focus: src.focus }; return copy; }
        return s;
      }
      setSelected(s.length);
      return [...s, src];
    });
    if (window.matchMedia('(min-width: 1000px)').matches) setSeferOpen(true);
    setPulse(true); setTimeout(() => setPulse(false), 2500);
  }

  // Fetch a source straight from Sefaria, without the AI. Returns an error message, or null when shown.
  async function openRef(q: string, direct: boolean): Promise<string | null> {
    try {
      const res = await fetch('/api/text', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q, direct, sessionId: sessionIdRef.current }) });
      const d = await res.json();
      if (d.session?.id) { sessionIdRef.current = d.session.id; setSessionId(d.session.id); refreshSessions(); }
      if (d.source) { showSource(d.source); if (!direct) setPinCollapsed(false); return null; }
      return d.message ?? null;
    } catch (e) { return (e as Error).message; }
  }

  // Open an exact Sefaria reference (from the Library), with a reason and an approve option if it's not approved.
  async function openExact(ref: string, focus?: number): Promise<string | { message: string; approvable?: string } | null> {
    try {
      const res = await fetch('/api/text', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: ref, direct: true, exact: true, sessionId: sessionIdRef.current }) });
      const d = await res.json();
      if (d.session?.id) { sessionIdRef.current = d.session.id; setSessionId(d.session.id); refreshSessions(); }
      if (d.source) {
        // Opened at a pasuk (a parsha or aliyah from the Library): learn from there.
        if (focus && focus > 1 && d.source.he?.length >= focus) pointAt(d.source, focus); else showSource(d.source);
        return null;
      }
      return d.approvable ? { message: d.message ?? 'Not on the approved list.', approvable: d.approvable } : (d.message ?? `Couldn't open ${ref}.`);
    } catch (e) {
      // No internet: a text downloaded for offline reading opens from the phone.
      const off = await getOfflineText(ref).catch(() => undefined);
      if (off) { showSource(focus && focus > 1 ? { ...off, focus } : off); return null; }
      return (e as Error).message;
    }
  }

  async function send(text: string, opts: { live?: boolean; handed?: { early: string; at: { base: string; n: number; part?: number } } } = {}) {
    const msg = text.trim();
    if (!msg || busyRef.current) return;
    busyRef.current = true;
    setInput('');
    // A reply left unfinished by an earlier error is closed, so this turn's reply starts fresh.
    setItems((it) => [...it.map((x) => (x.kind === 'assistant' && x.live ? { ...x, live: false } : x)), { kind: 'user', text: msg }]);
    setBusy(true); setStatus('Thinking…');
    liveIdx.current = null;
    liveText.current = ''; liveSpeech.current = { buf: '', out: '', sent: false }; exactSent.current = 0; afterSay.current = false; preStreamed.current = false;
    speechBuf.current = '';
    turnRefs.current = [];
    speakTurn.current = !opts.live && (convoRef.current || spokeLast.current);
    spokeLast.current = false;
    if (speakTurn.current) voice.beginSpeech();
    // Show any source the message names right away, without waiting for the AI.
    if (/\d|daf|parsh|parash|sedra/i.test(msg)) void openRef(msg, false);

    try {
      const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: msg, sessionId: sessionIdRef.current ?? sessionId, voice: convoRef.current || !!opts.live, ...(opts.handed ? { handed: opts.handed } : {}) }) });
      if (res.status === 401) { window.location.href = '/login'; return; }
      if (!res.body) throw new Error('No response from server.');
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line) handleEvent(JSON.parse(line));
        }
      }
    } catch (e) {
      setItems((it) => [...it, { kind: 'error', text: (e as Error).message }]);
    } finally {
      busyRef.current = false;
      if (liveDelegation.current) { live.answer(liveDelegation.current, 'Sorry, I lost my place for a moment. Could you say that again?'); liveDelegation.current = null; }
      setBusy(false); setStatus('');
      window.setTimeout(pumpLive, 0);
      refreshSessions();
    }
  }

  function handleEvent(e: any) {
    switch (e.type) {
      case 'session': setSessionId(e.session.id); break;
      case 'check': logLine('CHECK', e.text); break;
      // The Mikraos Gedolos page (if open) goes to the pasuk / meforesh this turn is about.
      case 'notes': window.dispatchEvent(new Event('notes-changed')); break;
      case 'mgfocus': window.dispatchEvent(new CustomEvent('mg-focus', { detail: { perek: e.perek, pasuk: e.pasuk, who: e.who } })); break;
      case 'status': setStatus(e.text); if (liveDelegation.current) logLine('BRAIN', `status: ${e.text}`); break;
      case 'source':
        nextReady.current = null; nextTry.current++; // the place may have moved: fetched again after the reply
        if (!turnRefs.current.some((r) => r.ref === e.source.ref)) turnRefs.current.push({ ref: e.source.ref, heRef: e.source.heRef, url: e.source.url });
        if (!openUnderLine(e.source)) showSource(e.source);
        break;
      case 'memory': setItems((it) => [...it, { kind: 'event', text: `Remembered: ${e.text}` }]); break;
      case 'mode': setSettings((s) => ({ ...s, ...e.settings })); break;
      case 'requests': setRequests(e.items ?? []); break;
      case 'readthrough':
        // Start reading straight through once this reply is done (the app reads; no AI).
        readingRef.current = { mode: e.mode, base: e.base, next: e.from, id: Date.now() };
        window.setTimeout(() => { void readLoop(); }, 50);
        break;
      case 'delta': {
        if (liveDelegation.current && !liveText.current) logLine('BRAIN', 'first words arriving');
        liveText.current += e.text;
        // Live call: nothing goes to the voice while the brain is writing. The whole answer is handed over at once when
        // it's finished (see 'reply'), after the app has checked the text against the sefer (Oct 31 rebuild: handing it
        // over in pieces made the voice stop and start).
        const full = liveText.current;
        setItems((it) => {
          // The reply being written is marked "live", so it is updated in place (never added twice).
          const i = it.findIndex((x) => x.kind === 'assistant' && x.live);
          if (i < 0) return [...it, { kind: 'assistant', text: full, live: true }];
          const copy = it.slice();
          copy[i] = { kind: 'assistant', text: full, live: true };
          return copy;
        });
        if (speakTurn.current) {
          speechBuf.current += e.text;
          const { sentences, rest } = splitSentences(speechBuf.current);
          sentences.forEach((x) => voice.enqueue(x));
          speechBuf.current = rest;
        }
        setStatus('');
        break;
      }
      case 'early': {
        // Read at once, explain after: the next piece goes to the voice now; the explanation follows in 'reply'.
        if (liveDelegation.current && 'readNow' in live) {
          const body = String(e.text).match(/\[\[say\]\]([\s\S]*?)\[\[\/say\]\]/i)?.[1] ?? '';
          const lead = String(e.text).split('[[say]]')[0].trim();
          if (body) { logLine('BRAIN', `next piece handed at once: ${body.slice(0, 300)}`); const id = liveDelegation.current, piece = `${lead ? `${lead} ` : ''}${body}`; earlyHanded.current = id; earlyGate.current = bigFor(e.at).then((b) => live.readNow(id, piece, b || undefined)); }
        }
        break;
      }
      case 'reply': {
        const finalText: string = e.text;
        // The place is saved by now: get the piece after it ready for his next "go on".
        if (liveDelegation.current && live.active) window.setTimeout(prefetchNext, 50);
        if (liveDelegation.current) logLine('BRAIN', `answer finished (${finalText.length} chars, model ${e.model ?? '?'}): ${finalText.slice(0, 1500)}`);
        const refs = turnRefs.current.slice();
        const streamed = liveText.current.length > 0;
        setItems((it) => {
          const i = it.findIndex((x) => x.kind === 'assistant' && x.live);
          const done = { kind: 'assistant' as const, text: finalText, model: e.model, usage: e.usage, refs };
          if (i < 0) return [...it, done];
          const copy = it.slice();
          copy[i] = done;
          return copy;
        });
        liveIdx.current = null;
        if (liveDelegation.current && e.early && earlyHanded.current === liveDelegation.current && 'explainAfter' in live) {
          // The piece is already being read: the rest (the explanation) waits until the reading is done.
          { const id = liveDelegation.current, after = String(e.after ?? ''); void earlyGate.current.then(() => live.explainAfter(id, after)); }
          earlyHanded.current = null;
          liveDelegation.current = null;
        } else if (liveDelegation.current) {
          // The whole answer, at once: the text blocks (read exactly) as TEXT … END in their places, and the rest around them.
          const whole = finalText
            .replace(/\[\[say\]\]([\s\S]*?)\[\[\/say\]\]/gi, (_m: string, body: string) => ` ⟪${body.split('|').map((x) => x.trim()).filter(Boolean).join(' … ')}⟫ `)
            .replace(/\[\[\/?say\]\]/gi, '').replace(/\s+/g, ' ').trim();
          live.answerWhole(liveDelegation.current, whole, '', '');
          liveDelegation.current = null;
        }
        liveSpeech.current = { buf: '', out: '', sent: false };
        if (speakTurn.current) {
          const leftover = streamed ? speechBuf.current : finalText;
          splitSentences(leftover, true).sentences.forEach((x) => voice.enqueue(x));
          speechBuf.current = '';
          speakTurn.current = false;
          voice.endSpeech().then((ok) => { if (ok && convoRef.current) voice.listen(); });
        }
        break;
      }
      case 'cost':
        setSessionUsd(e.sessionUsd);
        if (settings.costWarnUsd && e.sessionUsd > settings.costWarnUsd && !warned.current) {
          warned.current = true;
          setItems((it) => [...it, { kind: 'event', text: `This session has passed $${settings.costWarnUsd}.` }]);
        }
        break;
      case 'error':
        if (speakTurn.current) { speakTurn.current = false; voice.stopSpeaking(); }
        setItems((it) => [...it, { kind: 'error', text: e.text }]);
        if (convoRef.current) setConvoMode(false);
        break;
    }
  }

  const style = styleById(settings.style, settings.customStyles);
  const blend = settings.blend ? styleById(settings.blend, settings.customStyles) : null;
  const model = MODELS[settings.provider][settings.tier];
  const replies = items.filter((x): x is Extract<Item, { kind: 'assistant' }> => x.kind === 'assistant' && !!x.usage);
  const allTurns = replies.length;
  const aiTurns = replies.filter((x) => x.usage?.ai).length;
  const showSefer = settings.display !== 'off' && seferOpen;
  const current = sources[selected];
  // Fresh start (Settings → Voice): in a call, when the learning moves to a new Mishnah, amud or perek, or moves on
  // after 6 minutes on one connection, the voice reconnects at the next quiet moment so it starts clean.
  const freshAt = useRef<{ key: string | null; t: number }>({ key: null, t: 0 });
  const mainKey = current && !/ on /.test(current.ref) ? (/^Mishnah /.test(current.ref) ? `${current.ref}:${current.focus ?? 1}` : current.ref) : null;
  const lineKey = current && !/ on /.test(current.ref) ? `${current.ref}:${current.focus ?? 1}` : null;
  const lastLine = useRef<string | null>(null);
  useEffect(() => {
    if (live.state === 'connecting') freshAt.current.t = Date.now(); // every new connection is a fresh start
    if (!live.active) { freshAt.current = { key: mainKey, t: 0 }; lastLine.current = lineKey; return; }
    if (!mainKey) return;
    const moved = lastLine.current !== null && lineKey !== lastLine.current;
    const newSection = freshAt.current.key !== null && mainKey !== freshAt.current.key;
    const long = moved && freshAt.current.t > 0 && Date.now() - freshAt.current.t > 6 * 60_000;
    if ((newSection || long) && settings.liveFresh !== false && live.state !== 'connecting') { live.freshStart(); freshAt.current.t = Date.now(); }
    freshAt.current.key = mainKey;
    lastLine.current = lineKey;
  }, [mainKey, lineKey, live.active, live.state]); // eslint-disable-line react-hooks/exhaustive-deps
  const look: Look = settings.theme;
  const showPin = settings.pinBar !== false && settings.display !== 'off' && !!current && !(isWide && showSefer);
  // Back (the phone's or browser's) steps back inside the app (lib/back): away from Home → Home; Settings opened from
  // learning → back to learning; and it closes Help, the driving screen and the side drawers.
  useBackLayer(view !== 'home', () => setView('home'));
  useBackLayer((view === 'settings' || view === 'recent' || view === 'themes') && settingsFrom === 'learn', () => setView('learn'));
  useBackLayer(help, () => setHelp(false));
  useBackLayer(driving, () => setDriving(false));
  // The dark call screen (Settings → Extras): it opens when a call starts and closes when the call ends; "Text" or back closes it.
  const [callX, setCallX] = useState(false);
  useEffect(() => { setCallX(!!settings.darkCall && live.active); }, [live.active, settings.darkCall]);
  useBackLayer(callX, () => setCallX(false));
  useBackLayer(drawer !== null, () => setDrawer(null));
  const newUI = true; // one main screen for everyone: it opens first, and learning happens in Classic or Quiet chat
  // The new main screen always learns in Quiet chat. Otherwise: Quiet chat, or the classic screen, which is now
  // just the Sefer (Library, Talk, the text) with no separate conversation screen.
  const layoutEff = 'quiet' as 'quiet' | 'sefer'; // Quiet chat is the only screen
  const seferHome = layoutEff === 'sefer' && settings.display !== 'off';
  const quietSefer = layoutEff === 'quiet' && settings.display !== 'off'; // Quiet chat carries the Sefer in its Text tab
  const minimal = !seferHome; // Quiet chat (or, with the text off, the voice-only screen)
  const isCommentary = (ref: string) => /^(Rashi|Tosafot|Tosafos|Rashbam|Ran|Rosh) on /i.test(ref);

  useEffect(() => {
    if (view === 'learn' && isExperience(settings.theme)) window.scrollTo({ top: 0 });
  }, [view, settings.theme]);

  const [discussionRequested, setDiscussionRequested] = useState(false);
  const acknowledgeDiscussion = useCallback(() => setDiscussionRequested(false), []);
  const resumeLearning = async () => {
    const c=contInfo;
    if (c?.id && c.id!==sessionId) await openSession(c.id);
    else if (c?.ref) { const src=sources.find(x=>x.ref===c.ref); if(src) showSource({...src,focus:c.line??src.focus}); else await openExact(c.ref,c.line); }
    setView('learn'); setTextTick(n=>n+1);
  };
  const reviewRef=current?.ref || contInfo?.ref;
  const bechinaPanel=bechina && reviewRef && <Bechina refText={reviewRef} onClose={()=>setBechina(false)} onGo={(r,n)=>{setBechina(false);setView('learn');void openExact(r,n);}}/>;
  const sandReviewPanel=sandReview && (reviewRef ? <Review refText={reviewRef} onClose={()=>setSandReview(false)} onGo={n=>{setSandReview(false);setView('learn');void openExact(reviewRef,n);}}/> : <div className="st-overlay"><section className="st-details" role="dialog" aria-label="Review"><h2>A little learning first.</h2><p>Open a sefer, then return here to review it.</p><button className="btn" onClick={()=>{setSandReview(false);setView('learn');openLibrary();}}>Choose a sefer</button><button className="btn ghost" onClick={()=>setSandReview(false)}>Close</button></section></div>);

  // Nov 29: Voice call from the desktop side menu: in the reading screen, a call about what's open; from anywhere else,
  // a fresh call, as from Home.
  const deskTalk = () => {
    if (talking) { setView('learn'); return; }
    if (view !== 'learn') { sessionIdRef.current = null; newSession(); }
    setView('learn');
    window.setTimeout(() => toggleTalk(), 0);
  };
  const experienceNav = (look === 'clay' || look === 'chatgpt') ? (<LaunchNav dockOnly={view !== 'home'} view={view} notebook={notebook} onHome={() => { setNotebook(false); setView('home'); }} onLibrary={() => { setNotebook(false); setView('learn'); openLibrary(); setTextTick(n => n + 1); }} onNotebook={() => setNotebook(true)} onRecent={() => { setNotebook(false); setSettingsFrom(view === 'learn' ? 'learn' : 'home'); refreshSessions(); setView('recent'); }} onThemes={() => { setSettingsFrom(view === 'learn' ? 'learn' : 'home'); setView('themes'); }} onSettings={() => { setSettingsFrom(view === 'learn' ? 'learn' : 'home'); setView('settings'); }} onReview={() => setSandReview(true)} fiveLen={settings.fiveLen ?? 5} talkOn={talking} onTalk={voice.supported ? deskTalk : undefined} onGuide={() => { setView('home'); window.setTimeout(() => window.dispatchEvent(new Event('chavrusa-guide')), 200); }}/>) : <ExperienceNav look={look} view={view}
    onHome={() => setView('home')} onLearn={() => { if(look==='sand-teal'||look==='guided-learning'||look==='paper-ink'||look==='midnight-sefer') void resumeLearning(); else { setView('learn'); setTextTick((n) => n + 1); } }}
    onLibrary={() => { setView('learn'); openLibrary(); setTextTick((n) => n + 1); }}
    onNotebook={() => setNotebook(true)} onThemes={() => setView('themes')} onReview={() => setSandReview(true)} onSettings={() => {setSettingsFrom(view==='learn'?'learn':'home');setView('settings');}} />;

  if (!ready) return <div className="app boot" aria-busy="true" />;

  // ---------- The new main screen and its pages ----------
  if (newUI && view !== 'learn') {
    const cont: ContinueInfo | null = contInfo;
    const goLearn = () => setView('learn');
    const homeTalk = () => {
      if (talking) { goLearn(); return; }
      sessionIdRef.current = null;
      newSession();
      goLearn();
      window.setTimeout(() => toggleTalk(), 0); // a fresh call: the chavrusa asks what we're learning, then listens
    };
    const homeContinue = async () => {
      const c = contInfo;
      if (c?.title === 'shnayim') { try { const x = JSON.parse(localStorage.getItem('chavrusa_last') ?? 'null'); if (x?.pos) { window.dispatchEvent(new CustomEvent('chavrusa-shnayim', { detail: { start: x.pos, end: x.end, title: x.title } })); return; } } catch { /* fall through */ } }
      if (c?.id && c.id !== sessionId) await openSession(c.id); // opens it on its place
      else if (c?.ref) {
        // Already open: bring that amud / perek to the front, at the line.
        const src = sources.find((x) => x.ref === c.ref);
        if (src) showSource({ ...src, focus: c.line ?? src.focus });
        else await openExact(c.ref, c.line);
      }
      goLearn();
    };
    return (
      <div className={`home-shell${view !== 'home' ? ' inner' : ''}${view === 'home' && !homeOk ? ' home-wait' : ''}`}>
        {/* Nov 18: Candlelight behind Home: the candle and steam footage of the Midnight Sefer look, at the edges. */}
        {/* Nov 19: My photo, placed where the learner put it */}
        {view === 'home' && settings.homeBg === 'own' && <HomePhotoLayer />}
        {view === 'home' && settings.homeBg === 'candle' && (settings.theme === 'clay' || settings.theme === 'chatgpt') && (
          <div className="hb-candle" aria-hidden="true">
            <LoopVideo id="steam" className="hb-steam" poster="/media/midnight-steam.webp" src="/media/midnight-steam-loop.mp4" />
            <LoopVideo id="flame" className="hb-flame" poster="/media/midnight-candle.webp" src="/media/midnight-candle-loop.mp4" />
          </div>
        )}
        {experienceNav}
        {sandReviewPanel}{bechinaPanel}{shnayim && <ShnayimMikra start={shnayim.start} end={shnayim.end} title={shnayim.title} settings={settings} onSettings={updateSettings} onClose={() => setShnayim(null)} />}
        {quickTalkCard}
      <UpdateBar busy={live.active} />
        <UpdateBar busy={live.active} />
        {view === 'home' && (
          <HomeScreen
            look={settings.theme}
            busy={busy}
            cont={cont}
            onContinue={() => void homeContinue()}
            onReview={() => setSandReview(true)}
            onAsk={async text => { await resumeLearning(); setDiscussionRequested(true); spokeLast.current = false; void send(text); }}
            onOpenAt={(ref, line) => { goLearn(); void openExact(ref, line); }}
            onLibrary={() => { goLearn(); openLibrary(); setTextTick((n) => n + 1); }} // keep the text area up once the Library has opened
            onRecent={() => { refreshSessions(); setView('recent'); }}
            onThemes={() => setView('themes')}
            onSettings={() => { setSettingsFrom('home'); setView('settings'); }}
            onTalk={homeTalk}
            talkSupported={voice.supported}
            talkOn={talking}
            five={settings.fiveMin !== false}
            start={settings.homeStart !== false}
            fiveLen={settings.fiveLen ?? 5}
            leftQ={settings.leftQ ?? null}
            teasersOn={settings.homeTeaser !== false}
            oneLineOn={settings.homeOneLine !== false}
            streakOn={settings.homeStreak !== false}
            extras={<HomeExtras settings={settings} onSettings={updateSettings} onOpen={(ref) => { goLearn(); void openExact(ref); }} />}
          />
        )}
        {view === 'recent' && (
          <HomePage title="Recents" onBack={() => setView(settingsFrom)}>
            {/* Nov 30: Your learning (chazara, progress) lives here now, folded at the top (it was under Home's card) */}
            <details className="recent-yours"><summary>📈 Your learning</summary><HomeExtras settings={settings} onSettings={updateSettings} onOpen={(ref) => { goLearn(); void openExact(ref); }} /></details>
            <RecentList
              places={readHistory()}
              onOpenPlace={(x) => {
                if (x.kind === 'shnayim' && x.pos) { window.dispatchEvent(new CustomEvent('chavrusa-shnayim', { detail: { start: x.pos, end: x.end, title: x.title.replace(/^Shnayim Mikra · /, '') } })); return; }
                void (async () => { if (x.sid && x.sid !== sessionId && sessions.some((y) => y.id === x.sid)) await openSession(x.sid, x.ref); await openExact(x.ref, x.line); goLearn(); })();
              }}
              onRemovePlace={(k) => { removeHistory(k); setLastBump((v) => v + 1); }}
              sessions={sessions} currentId={sessionId} clearArmed={clearArmed}
              onOpen={(id, title) => { void openSession(id, title).then(goLearn); }}
              onDelete={(id) => void deleteSessionById(id)}
              onClearAll={() => void clearAllSessions()}
            />
          </HomePage>
        )}
        {view === 'themes' && (
          <HomePage title="Colors and fonts" onBack={() => setView(settingsFrom)}>
            <SettingsDrawer part="themes" asPage settings={settings} onChange={updateSettings} onClose={() => setView(settingsFrom)} onHelp={() => setHelp(true)} liveActive={live.active} />
          </HomePage>
        )}
        {view === 'settings' && (
          <HomePage title="Settings" onBack={() => setView(settingsFrom)}>
            <SettingsDrawer part="all" asPage settings={settings} onChange={updateSettings} onClose={() => setView(settingsFrom)} onHelp={() => setHelp(true)} liveActive={live.active} />
          </HomePage>
        )}
        {help && <Help onClose={() => setHelp(false)} />}
        {notebook && <Notebook onClose={() => setNotebook(false)} onOpen={(ref, n) => { setNotebook(false); setView('learn'); void openExact(ref, n); }} />}
        <FiveMinutes onDone={() => setView('home')} />
        <LeaveQuestion onSave={(q) => updateSettings({ leftQ: q })} />
        {faceEl}
      {loaded && !settings.disclaimer2 && !seenDisclaimer && (
          <Disclaimer
            look={settings.theme}
            onLook={(l) => updateSettings({ theme: l })}
            onAccept={() => {
              setSeenDisclaimer(true);
              try { localStorage.setItem('chavrusa_disclaimer2', '1'); } catch { /* storage unavailable */ }
              updateSettings({ disclaimerAccepted: true, disclaimer2: true }); try { if (!localStorage.getItem('chavrusa-guide-seen')) window.setTimeout(() => window.dispatchEvent(new Event('chavrusa-guide')), 300); } catch { /* optional */ }
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className={`app ${minimal ? 'is-min' : ''} ${seferHome ? 'is-sefer-home' : ''}`}>
      {experienceNav}
        {sandReviewPanel}{bechinaPanel}{shnayim && <ShnayimMikra start={shnayim.start} end={shnayim.end} title={shnayim.title} settings={settings} onSettings={updateSettings} onClose={() => setShnayim(null)} />}
      {quickTalkCard}
      {settings.driveMode && view === 'learn' && !driving && <button className="drive-fab" onClick={() => setDriving(true)} aria-label="Driving mode">🚗</button>}
      {driving && <DriveMode live={live} place={sources[selected]?.ref ?? ''} onExit={() => setDriving(false)} />}
      {callX && !driving && live.active && <CallScreen live={live} src={sources[selected] ?? null} nikud={!!settings.nikud} onText={() => setCallX(false)} />}
      {seferHome ? null : minimal ? (
        <div className="main">
          <Minimal
            layout="quiet"
            discussionRequested={discussionRequested}
            onDiscussionOpened={acknowledgeDiscussion}
            settings={settings}
            current={current ?? null}
            items={items}
            busy={busy}
            status={status}
            input={input}
            setInput={setInput}
            send={(t) => { spokeLast.current = false; if (!live.active) voice.unlock(); send(t); }}
            talk={{ supported: voice.supported, on: talking, state: live.active ? live.state : convo ? voice.state : 'off', heard: live.heard, toggle: toggleTalk, resume: () => { setLiveErr(''); live.start(); }, error: liveErr }}
            pointAt={pointAt}
            learnThis={learnFromPage}
            inlineComm={inlineComm}
            onMenu={() => (newUI ? setView('home') : setDrawer('sessions'))}
            onSettings={() => { if (newUI) { setSettingsFrom('learn'); setView('settings'); } else setDrawer('settings'); }}
            onLibrary={() => { setTextTick((n) => n + 1); openLibrary(); }} // the text area must stay up once the Library has opened (it acknowledges and clears libReq)
            onSefer={() => { if (quietSefer) setTextTick((n) => n + 1); else { setSeferOpen(true); setLibReq(0); } }}
            onNewSession={newSession}
            starters={STARTERS}
            textTick={quietSefer ? textTick + libReq : undefined}
            onToggle={quietSefer ? updateSettings : undefined}
            onSet={updateSettings}
            sefer={quietSefer ? (
              <SeferPanel
                embedded
                sources={sources} selected={selected} onSelect={setSelected}
                onClose={() => { if (newUI) setView('home'); }}
                settings={settings} onSettings={updateSettings} sessionId={sessionId} onSeen={noteSeen}
                libraryRequest={libReq}
                onLibraryOpened={acknowledgeLibrary}
                onPoint={pointAt}
                onTalkAbout={talkAbout}
                talk={voice.supported ? { on: talking, toggle: toggleTalk, status: live.active ? (live.state === 'paused' ? 'Paused' : live.state === 'speaking' ? 'Speaking…' : live.state === 'thinking' ? 'Thinking…' : live.state === 'connecting' ? 'Connecting…' : 'Listening…') : '' } : undefined}
                onOpenRef={(q) => openRef(q, true)}
                onOpenExact={openExact}
                inlineComm={inlineComm}
              />
            ) : undefined}
          />
        </div>
      ) : (
      <div className="main">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setDrawer('sessions')} aria-label="Sessions">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
          <div className="brand">חברותא</div>
          <div className="spacer" />
          {settings.display !== 'off' && (
            <button className="icon-btn" onClick={openLibrary} aria-label="Library" title="Library">
              <span aria-hidden="true" style={{ fontSize: 18 }}>📚</span>
              <span className="hide-mobile">Library</span>
            </button>
          )}
          {settings.display !== 'off' && (
            <button className={`icon-btn ${showSefer ? 'active' : ''} ${pulse ? 'pulse' : ''}`} onClick={() => { setSeferOpen((v) => !v); setLibReq(0); }} aria-label="Sefer">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M2 5c3-1.5 6-1.5 10 1 4-2.5 7-2.5 10-1v14c-3-1.5-6-1.5-10 1-4-2.5-7-2.5-10-1z" /><path d="M12 6v14" /></svg>
              <span className="hide-mobile">Sefer</span>
              {sources.length > 0 && <span className="badge">{sources.length}</span>}
            </button>
          )}
          <button className="icon-btn" onClick={() => setDrawer('settings')} aria-label="Settings">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
          </button>
          <div className="hero-ref" aria-hidden={!current}>
            <div className="big">{current ? current.heRef : 'חברותא'}</div>
            <div className="sub">{current ? current.ref : 'Your learning partner'}</div>
          </div>
        </header>

        <div className="modebar">
          {/* Talk comes first, so it's always in view without scrolling. */}
          {voice.supported && (
            <button className={`chip talk ${talking ? 'live' : ''}`} onClick={toggleTalk} aria-pressed={talking}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
              {talking ? 'End talk' : 'Talk'}
            </button>
          )}
          <button className={`chip accent ${quick === 'style' ? 'open' : ''}`} aria-expanded={quick === 'style'} onClick={() => setQuick((q) => (q === 'style' ? null : 'style'))}>
            {style.short}{blend ? ` + ${blend.short}` : ''} · {settings.leads === 'learner' ? 'You lead' : 'Chavrusa leads'}
          </button>
          <button className={`chip ${quick === 'model' ? 'open' : ''}`} aria-expanded={quick === 'model'} onClick={() => setQuick((q) => (q === 'model' ? null : 'model'))}>{TIER_LABELS[settings.tier]} · {model.label}</button>
          <button className="chip" onClick={() => updateSettings({ nusach: settings.nusach === 'ashkenaz' ? 'sephardi' : 'ashkenaz' })}>
            {settings.nusach === 'ashkenaz' ? 'Ashkenaz' : 'Sephardi'}
          </button>
          <span className="spacer" />
          <span className="cost" title={`Cost of this session so far. The AI answered ${aiTurns} of ${allTurns} replies; the rest were free.`}>${sessionUsd.toFixed(sessionUsd < 1 ? 3 : 2)}{allTurns > 0 && <span className="cost-ai"> · AI {aiTurns}/{allTurns}</span>}</span>
        </div>

        {requests.length > 0 && (
          <div className="reqbar" aria-label="Your requests for this session">
            <span className="req-label">This session:</span>
            {requests.map((r) => (
              <span key={r.id} className="req" title={r.content}>
                <span className="req-text">{r.content}</span>
                <button aria-label={`Cancel: ${r.content}`} onClick={async () => {
                  setRequests((list) => list.filter((x) => x.id !== r.id));
                  await fetch(`/api/memory?id=${r.id}`, { method: 'DELETE' });
                }}>×</button>
              </span>
            ))}
          </div>
        )}

        {quick === 'model' && (
          <div className="quick" role="dialog" aria-label="Choose model">
            <div className="quick-row">
              {(['anthropic', 'openai'] as Provider[]).map((p) => (
                <button key={p} className={`quick-opt ${settings.provider === p ? 'on' : ''}`} onClick={() => updateSettings({ provider: p })}>{p === 'anthropic' ? 'Claude' : 'OpenAI'}</button>
              ))}
            </div>
            <div className="quick-list">
              {(['basic', 'middle', 'top'] as Tier[]).map((t) => (
                <button key={t} className={`quick-item ${settings.tier === t ? 'on' : ''}`} onClick={() => { updateSettings({ tier: t }); setQuick(null); }}>
                  <b>{TIER_LABELS[t]}</b>
                  <span>{MODELS[settings.provider][t].label} · {t === 'basic' ? 'quick review, lowest cost' : t === 'middle' ? 'everyday learning' : 'iyun and long reasoning, highest cost'}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {quick === 'style' && (
          <div className="quick" role="dialog" aria-label="Choose style">
            <div className="quick-row">
              <button className={`quick-opt ${settings.leads === 'learner' ? 'on' : ''}`} onClick={() => updateSettings({ leads: 'learner' })}>I explain first</button>
              <button className={`quick-opt ${settings.leads === 'chavrusa' ? 'on' : ''}`} onClick={() => updateSettings({ leads: 'chavrusa' })}>Chavrusa explains first</button>
            </div>
            <div className="quick-list">
              {allStyles(settings.customStyles).map((st) => (
                <button key={st.id} className={`quick-item ${settings.style === st.id ? 'on' : ''}`} onClick={() => { updateSettings({ style: st.id, blend: null }); setQuick(null); }}>
                  <b>{st.name}</b><span>{st.blurb}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {showPin && !blank && (
          <section className={`pin ${pinCollapsed ? 'collapsed' : ''}`} aria-label="Current source">
            <div className="pin-inner">
              <div className="pin-head">
                <span className="ref">{current.heRef}</span>
                <span className="en-ref">{current.ref}</span>
                <button onClick={() => setPinCollapsed((v) => !v)}>{pinCollapsed ? 'Show text' : 'Hide'}</button>
                <button onClick={() => setSeferOpen(true)}>Open</button>
                <button className="pin-close" aria-label="Remove this box (you can bring it back in Settings, Display)" title="Remove this box" onClick={() => { updateSettings({ pinBar: false }); setItems((it) => [...it, { kind: 'event', text: 'The text box is hidden. To bring it back: Settings → Display → Text box at the top. The full text is always in the Sefer (📖).' }]); }}>✕</button>
              </div>
              <div className="pin-text">
                <div className={`he ${isCommentary(current.ref) ? 'rashi' : ''}`}>
                  {current.he.map((line, i) => {
                    const t = settings.nikud ? line : stripNikud(line);
                    if (i === 0 && (look === 'daf' || look === 'cream')) {
                      const sp = t.indexOf(' ');
                      return <span key={i}><span className="first">{sp > 0 ? t.slice(0, sp) : t}</span>{sp > 0 ? t.slice(sp) : ''} </span>;
                    }
                    return <span key={i}>{t} </span>;
                  })}
                </div>
              </div>
            </div>
          </section>
        )}

        {blank && (
          <div className="blank-call" aria-label="Voice only">
            <div className="blank-note">Voice only. The screen stays blank.</div>
            <button className="blank-peek" onClick={() => setPeek(true)}>Show screen</button>
          </div>
        )}
        <div className="thread" ref={threadRef} style={blank ? { display: 'none' } : undefined}>
          <div className="thread-inner">
            {items.length === 0 && (
              <div className="welcome">
                <div className="shalom">שלום</div>
                <p>What would you like to learn? Pick a starting point or just type. You can change how your chavrusa learns with you at any time, just by asking.</p>
                <div className="starters">
                  {settings.display !== 'off' && (
                    <button className="starter" onClick={openLibrary}>
                      <b>Browse the library</b><span>Pick any sefer, perek or daf from Sefaria</span><i>ספרייה</i>
                    </button>
                  )}
                  {STARTERS.map((s) => (
                    <button key={s.title} className="starter" onClick={() => (s.prompt ? send(s.prompt) : inputRef.current?.focus())}>
                      <b>{s.title}</b><span>{s.sub}</span><i>{s.he}</i>
                    </button>
                  ))}
                </div>
                <p style={{ fontSize: 14 }}><a href="/guide">How we learn</a> · <a href="#" onClick={(e) => { e.preventDefault(); setHelp(true); }}>What can I ask for?</a></p>
              </div>
            )}
            {items.map((it, i) => {
              if (it.kind === 'user' || it.kind === 'assistant') {
                const me = it.kind === 'user';
                return (
                  <div key={i} className={`turn ${me ? 'me' : 'them'}`}>
                    <span className="bar" aria-hidden="true" />
                    <span className="letter" aria-hidden="true">{me ? 'א' : 'ח'}</span>
                    <div>
                      <div className="name">{me ? 'You' : 'Chavrusa'}</div>
                      <div className="say"><Formatted text={it.text} /></div>
                      {!me && it.kind === 'assistant' && !!it.refs?.length && settings.display !== 'off' && (
                        <div className="refs">
                          {it.refs.map((r) => (
                            <span key={r.ref} className="ref-chip">
                              <button onClick={() => { const idx = sources.findIndex((x) => x.ref === r.ref); if (idx >= 0) setSelected(idx); setSeferOpen(true); }}>
                                <span className="he-mini" dir="rtl">{r.heRef}</span> · Read inside
                              </button>
                              <a href={r.url} target="_blank" rel="noreferrer" aria-label={`Open ${r.ref} on Sefaria`}>Sefaria ↗</a>
                            </span>
                          ))}
                        </div>
                      )}
                      {!me && it.kind === 'assistant' && it.usage && <UsageLine u={it.usage} />}
                      {!me && voice.supported && !live.active && (
                        <button className="listen" onClick={() => { voice.unlock(); sayAloud(it.text); }} aria-label="Listen to this reply">
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg>
                          Listen
                        </button>
                      )}
                    </div>
                  </div>
                );
              }
              if (it.kind === 'event') return <div key={i} className="event">{it.text}</div>;
              return <div key={i} className="error">{it.text}</div>;
            })}
            {busy && <div className="status"><span className="dots"><span /><span /><span /></span>{status}</div>}
          </div>
        </div>

        {live.active && (
          <div className="voicebar" role="status">
            <span className={`orb ${live.state === 'listening' ? 'listening' : live.state === 'speaking' ? 'speaking' : 'idle'}`} aria-hidden="true" />
            <span className="vtext" dir="auto">
              {live.state === 'paused' ? (settings.liveWake ? 'Paused to save cost. Just start talking, or tap Resume.' : 'Paused to save cost. Tap Resume to continue.')
                : live.pauseIn ? `Pausing in ${live.pauseIn}s… say something to keep going`
                : live.state === 'connecting' ? 'Connecting…'
                : live.heard && !blank ? `“${live.heard.slice(-120)}”`
                : live.state === 'thinking' ? (status || 'Looking into it…')
                : readingOn ? 'Reading… just talk to stop'
                : live.state === 'speaking' ? 'Speaking… just talk to interrupt'
                : 'Listening… just talk'}
            </span>
            {live.state === 'paused' && <button className="btn primary" onClick={() => live.start()}>Resume</button>}
            {live.pauseIn && live.state !== 'paused' && <button className="btn" onClick={() => live.keepAwake()}>Stay</button>}
            {readingOn && <button className="btn" onClick={stopReadThrough}>Stop reading</button>}
            <button className="btn" onClick={() => live.stop()}>End</button>
          </div>
        )}

        {convo && (
          <div className="voicebar" role="status">
            <span className={`orb ${voice.state}`} style={{ ['--lvl' as string]: String(voice.level) }} aria-hidden="true" />
            <span className="vtext">
              {voice.state === 'listening' ? 'Listening… pause or tap Done when you finish'
                : voice.state === 'transcribing' ? 'Got it…'
                : voice.state === 'speaking' ? 'Speaking… tap to interrupt'
                : busy ? (status && status !== 'Thinking…' ? status : <Thinking />) : 'Ready'}
            </span>
            {voice.state === 'listening' && <button className="btn primary" onClick={() => voice.stopListening()}>Done</button>}
            {voice.state === 'speaking' && <button className="btn" onClick={() => { voice.stopSpeaking(); voice.listen(); }}>Interrupt</button>}
            {voice.state === 'idle' && !busy && <button className="btn" onClick={() => voice.listen()}>Speak</button>}
            <button className="btn" onClick={() => setConvoMode(false)}>End</button>
          </div>
        )}

        <div className="composer" style={blank ? { display: 'none' } : undefined}>
          <div className="composer-inner">
            <textarea
              ref={inputRef}
              rows={1}
              placeholder={voice.state === 'listening' ? 'Listening…' : voice.state === 'transcribing' ? 'Writing down what you said…' : 'Your answer or question…'}
              value={input}
              onChange={(e) => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = `${e.target.scrollHeight}px`; }}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && isWide) { e.preventDefault(); spokeLast.current = false; if (!live.active) voice.unlock(); send(input); } }}
              dir="auto"
            />
            {voice.supported && !convo && (
              <button
                className={`mic ${voice.state}`}
                onClick={() => { voice.unlock(); if (voice.state === 'listening') voice.stopListening(); else if (voice.state === 'idle') voice.listen(); }}
                disabled={voice.state === 'transcribing' || busy}
                aria-label={voice.state === 'listening' ? 'Stop recording' : 'Speak'}
                style={{ ['--lvl' as string]: String(voice.level) }}
              >
                {voice.state === 'listening'
                  ? <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></svg>
                  : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}
              </button>
            )}
            <button className="send" disabled={!input.trim() || busy} onClick={() => { spokeLast.current = false; if (!live.active) voice.unlock(); send(input); }} aria-label="Send">
              {look === 'daf' || look === 'cream' ? 'שלח' : look === 'techelet' ? 'Send' : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
              )}
            </button>
          </div>
        </div>
      </div>
      )}

      {((showSefer && !quietSefer) || seferHome) && (
        <SeferPanel
          sources={sources} selected={selected} onSelect={setSelected}
          onClose={() => { setSeferOpen(false); setLibReq(0); }}
          settings={settings} onSettings={updateSettings} sessionId={sessionId} onSeen={noteSeen}
          libraryRequest={libReq}
          onLibraryOpened={acknowledgeLibrary}
          onPoint={pointAt}
          onTalkAbout={talkAbout}
          talk={voice.supported ? { on: talking, toggle: toggleTalk, status: live.active ? (live.state === 'paused' ? 'Paused' : live.state === 'speaking' ? 'Speaking…' : live.state === 'thinking' ? 'Thinking…' : live.state === 'connecting' ? 'Connecting…' : 'Listening…') : '' } : undefined}
          onOpenRef={(q) => openRef(q, true)}
          onOpenExact={openExact}
          inlineComm={inlineComm}
          home={seferHome ? { onMenu: () => setView('home'), onSettings: () => { setSettingsFrom('learn'); setView('settings'); } } : null}
        />
      )}

      {drawer === 'sessions' && (
        <>
          <div className="scrim" onClick={() => setDrawer(null)} />
          <div className="drawer left" role="dialog" aria-label="Sessions">
            <div className="drawer-head"><h2>Sessions</h2><button className="icon-btn" onClick={() => setDrawer(null)} aria-label="Close">✕</button></div>
            <div className="drawer-body">
              <button className="btn primary" style={{ width: '100%', margin: '8px 0 12px' }} onClick={newSession}>+ New session</button>
              {sessions.length === 0 && <div className="muted" style={{ fontSize: 14 }}>No sessions yet.</div>}
              {sessions.length > 0 && (
                <button className={`clear-all ${clearArmed ? 'armed' : ''}`} onClick={clearAllSessions}>
                  {clearArmed ? `Tap again to clear all ${sessions.length}` : 'Clear all'}
                </button>
              )}
              {sessions.map((s) => (
                <div key={s.id} className={`session-row ${s.id === sessionId ? 'on' : ''}`}>
                  <button className="session-item" onClick={() => openSession(s.id)}>
                    <span className="t" dir="auto">{s.title}</span>
                    <span className="d">{new Date(s.updated_at).toLocaleDateString()}</span>
                  </button>
                  <button className="icon-btn" style={{ color: 'var(--soft)', fontSize: 18 }} onClick={() => deleteSessionById(s.id)} aria-label="Delete session">×</button>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {drawer === 'settings' && <SettingsDrawer settings={settings} onChange={updateSettings} onClose={() => setDrawer(null)} onHelp={() => setHelp(true)} liveActive={live.active} />}
      {help && <Help onClose={() => setHelp(false)} />}
      {notebook && <Notebook onClose={() => setNotebook(false)} onOpen={(ref, n) => { setNotebook(false); setView('learn'); void openExact(ref, n); }} />}
        <FiveMinutes onDone={() => setView('home')} />
        <LeaveQuestion onSave={(q) => updateSettings({ leftQ: q })} />
        {faceEl}
      {loaded && !settings.disclaimer2 && !seenDisclaimer && (
        <Disclaimer
          look={settings.theme}
          onLook={(l) => updateSettings({ theme: l })}
          onAccept={() => {
            setSeenDisclaimer(true);
            try { localStorage.setItem('chavrusa_disclaimer2', '1'); } catch { /* storage unavailable */ }
            updateSettings({ disclaimerAccepted: true, disclaimer2: true }); try { if (!localStorage.getItem('chavrusa-guide-seen')) window.setTimeout(() => window.dispatchEvent(new Event('chavrusa-guide')), 300); } catch { /* optional */ }
          }}
        />
      )}
    </div>
  );
}
