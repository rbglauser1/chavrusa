'use client';
// Nov 28: Settings → The AI → Your name: type it, and record yourself saying it, so the chavrusa says it right (it hears
// the recording and writes how it sounds, e.g. RAH-fee; you can fix that by hand). Used now and then, casually, in calls
// and replies; every call opens with a friendly hello, with your name.
import { useRef, useState } from 'react';

const CLIP = 'chavrusa-myname-clip';
// A small WAV recorder (16 kHz mono): what a listening model takes, and short enough to keep on the phone.
async function recordWav(maxMs: number, stopRef: { current: (() => void) | null }): Promise<Blob> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const Ctx = (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
  const ctx = new Ctx();
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: Float32Array[] = [];
  proc.onaudioprocess = (e) => chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  src.connect(proc); proc.connect(ctx.destination);
  await new Promise<void>((done) => { const t = window.setTimeout(done, maxMs); stopRef.current = () => { window.clearTimeout(t); done(); }; });
  stopRef.current = null;
  proc.disconnect(); src.disconnect(); stream.getTracks().forEach((t) => t.stop());
  const rate = ctx.sampleRate; await ctx.close().catch(() => {});
  const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0)); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const step = rate / 16000, n = Math.floor(all.length / step), pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) { const v = Math.max(-1, Math.min(1, all[Math.floor(i * step)])); pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff; }
  const buf = new ArrayBuffer(44 + pcm.length * 2), dv = new DataView(buf);
  const w = (p: number, s: string) => { for (let i = 0; i < s.length; i++) dv.setUint8(p + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, 16000, true); dv.setUint32(28, 32000, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, pcm.length * 2, true);
  new Int16Array(buf, 44).set(pcm);
  return new Blob([buf], { type: 'audio/wav' });
}

export default function MyName({ name, say, onChange }: { name?: string; say?: string; onChange: (p: { learnerName?: string; learnerSay?: string }) => void }) {
  const [rec, setRec] = useState<'idle' | 'rec' | 'think'>('idle');
  const [msg, setMsg] = useState('');
  const [hasClip, setHasClip] = useState(() => { try { return !!localStorage.getItem(CLIP); } catch { return false; } });
  const stop = useRef<(() => void) | null>(null);
  const nameIn = useRef<HTMLInputElement>(null);
  const play = (src: string) => { const a = new Audio(src); void a.play().catch(() => {}); };
  const record = async () => {
    if (rec === 'rec') { stop.current?.(); return; }
    setMsg(''); setRec('rec');
    try {
      const wav = await recordWav(4000, stop);
      setRec('think');
      const url = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(wav); });
      try { localStorage.setItem(CLIP, url); setHasClip(true); } catch { /* full */ }
      const fd = new FormData(); fd.append('audio', wav, 'name.wav'); fd.append('name', nameIn.current?.value.trim() || name || '');
      const d = await fetch('/api/myname', { method: 'POST', body: fd }).then((r) => r.json());
      if (d.error) { setMsg(d.error); return; }
      onChange({ ...(d.name && !(nameIn.current?.value.trim() || name) ? { learnerName: d.name } : {}), ...(d.say ? { learnerSay: d.say } : {}) });
      setMsg(d.say ? `Got it: ${d.say}. Tap 🔊 to hear the chavrusa say it, and fix the spelling below if it's off.` : 'Got your name. Type how it’s said below (like RAH-fee), so the voice says it right.');
    } catch { setMsg('The microphone didn’t start. Allow the microphone for this site and try again.'); }
    finally { setRec('idle'); }
  };
  const hear = async () => {
    const who = say || name; if (!who) return;
    const r = await fetch('/api/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: `Hey ${who}! Ready to learn?` }) });
    if (!r.ok) { setMsg('Couldn’t play it just now.'); return; }
    play(URL.createObjectURL(await r.blob()));
  };
  return (
    <div className="mn">
      <input ref={nameIn} key={`n${name ?? ''}`} className="mn-name" defaultValue={name ?? ''} placeholder="Your first name" maxLength={40} autoComplete="given-name"
        onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v !== (name ?? '')) onChange({ learnerName: v }); }} />
      <div className="mn-row">
        <button type="button" className={`mn-rec ${rec}`} onClick={record} disabled={rec === 'think'}>{rec === 'rec' ? '■ Stop' : rec === 'think' ? 'Listening…' : '🎙 Record how you say it'}</button>
        {hasClip && <button type="button" className="mn-ic" onClick={() => { try { const u = localStorage.getItem(CLIP); if (u) play(u); } catch { /* */ } }} aria-label="Play my recording">▶</button>}
        {(say || name) && <button type="button" className="mn-ic" onClick={hear} aria-label="Hear the chavrusa say it">🔊</button>}
      </div>
      <label className="mn-lab">How it’s said</label>
      <input key={`s${say ?? ''}`} className="mn-say" defaultValue={say ?? ''} placeholder="e.g. RAH-fee (filled in from your recording)" maxLength={60}
        onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v !== (say ?? '')) onChange({ learnerSay: v }); }} />
      {msg && <div className="mn-msg">{msg}</div>}
      <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>The chavrusa uses your name now and then, casually, the way a friend does, by voice and in its replies. Every call starts with a friendly hello. Leave it empty and it won’t use a name.</div>
    </div>
  );
}
