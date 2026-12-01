'use client';
// Nov 30: 🔊 Read it to me: the voice reads out what's on the screen (the Sugya chart, Catch me up), in the app's
// voice (app/api/speak), piece by piece so a long chart doesn't wait for one long recording. The chavrusa's face shows
// and talks while it reads (lib/voiceClip), and its End stops it. Tap again to stop.
import { useEffect, useRef, useState } from 'react';
import { watchVoice } from '@/lib/voiceClip';

// Pieces of up to ~900 letters, cut at the end of a sentence.
function pieces(text: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (const s of text.replace(/\s+\n/g, '\n').split(/(?<=[.?!:])\s+|\n+/)) {
    const t = s.trim(); if (!t) continue;
    if (cur && cur.length + t.length > 900) { out.push(cur); cur = ''; }
    cur = cur ? `${cur} ${t}` : t;
  }
  if (cur) out.push(cur);
  return out;
}

export default function ReadOut({ text, label = 'Read it to me' }: { text: string; label?: string }) {
  const [on, setOn] = useState<'off' | 'wait' | 'on'>('off');
  const [err, setErr] = useState('');
  const run = useRef(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const stop = () => { run.current++; audio.current?.pause(); setOn('off'); };
  useEffect(() => () => { run.current++; audio.current?.pause(); }, []);
  const fetchPiece = (t: string) => fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t }) })
    .then(async (r) => { if (!r.ok) throw new Error((await r.json().catch(() => ({})))?.error || 'The voice couldn’t read it just now.'); return URL.createObjectURL(await r.blob()); });
  const start = async () => {
    const id = ++run.current;
    setErr(''); setOn('wait');
    const a = audio.current ?? new Audio(); audio.current = a; watchVoice(a);
    // unlock the sound inside the tap (the phone allows sound only from a tap)
    try { a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; await a.play().catch(() => {}); } catch { /* optional */ }
    const ps = pieces(text);
    let next: Promise<string> | null = ps[0] ? fetchPiece(ps[0]) : null;
    try {
      for (let i = 0; i < ps.length; i++) {
        const url = await next!;
        next = ps[i + 1] ? fetchPiece(ps[i + 1]) : null; // the next piece is made while this one plays
        if (id !== run.current) return;
        a.src = url; setOn('on');
        await new Promise<void>((res, rej) => { a.onended = () => res(); a.onerror = () => rej(new Error('The sound couldn’t play.')); a.onpause = () => { if (id !== run.current) res(); }; a.play().catch(rej); });
        if (id !== run.current) return;
      }
      setOn('off');
    } catch (e) {
      if (id !== run.current) return;
      const m = String((e as Error)?.message || '');
      setErr(/NotAllowed|interact|gesture/i.test(m) ? 'Your phone blocked the sound. Tap again.' : m || 'The voice couldn’t read it just now.');
      setOn('off');
    }
  };
  if (!text.trim()) return null;
  return (
    <div className="readout">
      <button type="button" className={`readout-btn${on !== 'off' ? ' on' : ''}`} onClick={() => (on === 'off' ? void start() : stop())}>
        {on === 'on' ? '■ Stop reading' : on === 'wait' ? 'Getting the voice ready…' : `🔊 ${label}`}
      </button>
      {err && <p className="readout-err" role="alert">{err}</p>}
    </div>
  );
}
