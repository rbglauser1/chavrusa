// Nov 22: how loud the chavrusa's voice is right now (0 to 1), for the talking face. The voice arrives over a WebRTC
// connection (GPT-Live's, or Gemini's loopback); its incoming audio level is read from the connection's stats, which
// works on the iPhone where analysing a WebRTC stream with Web Audio does not. -1: not known (no call, or the browser
// doesn't say), and the face then moves from the call's state instead.
let source: RTCPeerConnection | null = null;

export function setVoicePeer(pc: RTCPeerConnection | null) { source = pc; }
/** The call that ended lets go of the face (only if it is still the one the face listens to). */
export function clearVoicePeer(pc: RTCPeerConnection | null) { if (pc && source === pc) source = null; }

export async function voiceLevel(): Promise<number> {
  const pc = source;
  if (!pc || pc.connectionState === 'closed') return -1;
  try {
    let level = -1;
    (await pc.getStats()).forEach((r: { type?: string; kind?: string; audioLevel?: number }) => {
      if (r.type === 'inbound-rtp' && r.kind === 'audio' && typeof r.audioLevel === 'number') level = Math.max(level, r.audioLevel);
    });
    return level;
  } catch { return -1; }
}

// Nov 30: what the voice is saying, as a line of mouth shapes, so the drawn face makes the right shape for each
// syllable (ah, ee, oh, oo; lips pressed for m/b/p, lip under the teeth for f/v). The call's transcript of his words
// arrives a little ahead of the sound; the face takes the next shape each time the loudness starts a new syllable.
export type MouthShape = 'A' | 'E' | 'O' | 'U';
export type Syl = { v: MouthShape; lead?: 'M' | 'F' | 'L' };
const said: Syl[] = [];

function vowelShape(g: string): MouthShape {
  if (/oo|u/.test(g) && !/ou/.test(g)) return 'U';
  if (/au|aw|o/.test(g)) return 'O';
  if (/ai|ay|e|i|y/.test(g)) return 'E';
  return 'A';
}

function sylsOf(w: string): Syl[] {
  const out: Syl[] = [];
  if (/[א-ת]/.test(w)) { // Hebrew or Aramaic letters: about a syllable for every two letters
    const ls = Array.from(w.replace(/[^א-ת]/g, ''));
    for (let i = 0; i < ls.length; i += 2) {
      const a = ls[i], b = ls[i + 1] ?? '';
      out.push({ v: b === 'ו' || a === 'ו' ? 'O' : b === 'י' || a === 'י' ? 'E' : 'A', lead: 'במפ'.includes(a) ? 'M' : undefined });
    }
    return out;
  }
  const re = /([^aeiouy]*)([aeiouy]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(w))) {
    const cons = m[1], g = m[2];
    if (g === 'e' && m.index + m[0].length === w.length && w.length > 3 && out.length) break; // a silent final e
    const c = cons.slice(-1);
    out.push({ v: vowelShape(g), lead: 'mbp'.includes(c) && c ? 'M' : 'fv'.includes(c) && c ? 'F' : /th$|[ltdn]$/.test(cons) ? 'L' : undefined }); // Dec 1: L/t/d/n/th: the tongue just showing
  }
  if (!out.length && /[a-z]/.test(w)) out.push({ v: 'E' });
  return out;
}

/** Words the voice is saying (a piece of the call's transcript). */
export function sayText(s: string) {
  for (const w of s.toLowerCase().match(/[a-z']+|[א-תְ-ׇ]+/g) ?? []) said.push(...sylsOf(w));
  if (said.length > 400) said.splice(0, said.length - 400);
}
/** The next syllable's shape (null: nothing known; the face picks a natural one). */
export function nextSyl(): Syl | null { return said.shift() ?? null; }
/** His turn ended or was cut off: what's left wasn't said. */
export function clearSaid() { said.length = 0; }
