// Nov 30: the voice says his name the way it's said (Settings → Your name → How it's said, e.g. "Ruven"), but what
// the voice says is also written out in the chat; there his name is written the way he spells it ("Reuven").
let pair: { name: string; say: string } | null = null;
let re: RegExp | null = null;

export function setNameFix(name?: string, say?: string) {
  const n = (name ?? '').trim(), s = (say ?? '').trim();
  if (!n || !s || n.toLowerCase() === s.toLowerCase()) { pair = null; re = null; return; }
  pair = { name: n, say: s };
  const parts = s.split(/[\s-]+/).filter(Boolean).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  re = parts.length ? new RegExp(`(?<![A-Za-z])${parts.join('[\\s-]?')}(?![A-Za-z])`, 'gi') : null;
}

/** The voice's words, with his name written his way. */
export function fixSpokenName(text: string): string {
  return pair && re ? text.replace(re, pair.name) : text;
}
