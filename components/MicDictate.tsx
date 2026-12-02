'use client';
import { useEffect, useRef, useState } from 'react';

// Dec 1: 🎙 in the Ask box: speak the question instead of typing it. The phone's own speech-to-text (free, nothing
// sent to us); the words heard are put into the box (added to what's there), and he can fix them before Ask. Tap again
// to stop. Where the phone can't listen, the button isn't shown.
type Rec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null };

export default function MicDictate({ value, onText, lang = 'en-US' }: { value: string; onText: (t: string) => void; lang?: string }) {
  const [on, setOn] = useState(false);
  const rec = useRef<Rec | null>(null);
  const base = useRef('');
  useEffect(() => () => rec.current?.abort(), []);
  const W = typeof window !== 'undefined' ? (window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }) : {};
  const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  if (!Ctor) return null;
  const go = () => {
    if (on) { rec.current?.stop(); return; }
    const r = new Ctor();
    r.lang = lang; r.interimResults = true; r.continuous = false;
    base.current = value.trim() ? `${value.trim()} ` : '';
    r.onresult = (e) => { const heard = Array.from(e.results).map((x) => x[0]?.transcript ?? '').join(' ').trim(); onText(`${base.current}${heard}`); };
    r.onerror = () => setOn(false);
    r.onend = () => setOn(false);
    rec.current = r; setOn(true);
    try { r.start(); } catch { setOn(false); }
  };
  return <button type="button" className={`mic-dict${on ? ' on' : ''}`} onClick={go} aria-pressed={on} aria-label={on ? 'Stop listening' : 'Speak your question'}>🎙</button>;
}
