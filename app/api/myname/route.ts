import { NextRequest, NextResponse } from 'next/server';
import { VOICE } from '@/lib/config';
import { outOfCredit } from '@/lib/credits';
import { logCost } from '@/lib/db';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Nov 28: the learner records himself saying his name (Settings → The AI → Your name). A model that listens to audio
// writes how it sounds (RAH-fee), which the voice is told to say exactly; if none is available, a transcription gives at
// least the spelling, and he can type how it's said himself.
const LISTEN_MODELS = ['gpt-audio', 'gpt-4o-audio-preview'];
export async function POST(req: NextRequest) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return NextResponse.json({ error: 'OPENAI_API_KEY is not set.' }, { status: 500 });
  { const out = await outOfCredit(); if (out) return NextResponse.json({ error: out }, { status: 402 }); }
  const form = await req.formData();
  const audio = form.get('audio');
  const typed = String(form.get('name') ?? '').trim().slice(0, 40);
  if (!(audio instanceof Blob) || audio.size < 2000) return NextResponse.json({ error: 'The recording was too short. Hold the phone close and say your name.' }, { status: 400 });
  const b64 = Buffer.from(await audio.arrayBuffer()).toString('base64');
  const prompt = `This short recording is a person saying their own first name${typed ? ` (they wrote it "${typed}")` : ''}. Listen to exactly how THEY pronounce it, with their accent and stress (for example a yeshivish "Moishe" is MOI-shuh, not MOH-sheh). Reply with JSON only, no other words: {"name": "${typed ? typed.replace(/"/g, '') : 'the name, spelled the usual way'}", "say": "how it sounds, as a simple English respelling: syllables joined by hyphens, the stressed syllable in capitals, like RAH-fee, YAH-kov, SHLOI-mee, ah-VEE"}`;
  for (const model of LISTEN_MODELS) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, modalities: ['text'], messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'input_audio', input_audio: { data: b64, format: 'wav' } }] }] }),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) { if (/model|not found|does not exist|access|modalit|audio/i.test(String(data?.error?.message ?? '')) || res.status === 404) continue; break; }
    const text = String(data?.choices?.[0]?.message?.content ?? '');
    const j = text.match(/\{[\s\S]*\}/);
    try {
      const o = j ? JSON.parse(j[0]) : null;
      const say = String(o?.say ?? '').replace(/[^A-Za-z\- ']/g, '').trim().slice(0, 60);
      const name = typed || String(o?.name ?? '').trim().slice(0, 40);
      await logCost({ sessionId: null, kind: 'voice-in', provider: 'openai', model, inputTokens: data?.usage?.prompt_tokens ?? 0, outputTokens: data?.usage?.completion_tokens ?? 0, costUsd: 0.002 }).catch(() => {});
      if (say) return NextResponse.json({ name, say, how: 'listened' });
    } catch { /* try the next way */ }
  }
  // No model that listens: at least the spelling, from a transcription.
  for (const model of VOICE.transcribeModels) {
    const fd = new FormData();
    fd.append('file', audio, 'name.wav');
    fd.append('model', model);
    fd.append('prompt', `A person saying their own first name${typed ? `, ${typed}` : ''}.`);
    const res = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: fd });
    const data: any = await res.json().catch(() => ({}));
    if (res.ok) return NextResponse.json({ name: typed || String(data.text ?? '').replace(/[.!?,]/g, '').trim().slice(0, 40), say: '', how: 'heard' });
    if (!/model|not found|does not exist|access/i.test(String(data?.error?.message ?? '')) && res.status !== 404) break;
  }
  return NextResponse.json({ error: 'Couldn’t hear the name just now. Type how it’s said instead.' }, { status: 502 });
}
