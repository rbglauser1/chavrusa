'use client';
// Dec 20: Script view: who says each sentence (see app/api/script). Once per amud, kept for everyone.
import { useEffect, useState } from 'react';

export type Turn = { he: string; en: string; role: string; intro: number };
export type Script = Record<string, Turn[]>;

const cache: Record<string, Script> = {};
const asked: Record<string, Promise<void> | undefined> = {};
export function useScript(ref: string | undefined, on: boolean): Script | null {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!on || !ref || cache[ref]) return;
    asked[ref] ??= fetch(`/api/script?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => {
      const lines = d?.lines && typeof d.lines === 'object' ? (d.lines as Script) : {};
      if (Object.keys(lines).length) cache[ref] = lines; else asked[ref] = undefined; // nothing came: asked again next time
    }).catch(() => { asked[ref] = undefined; });
    let live = true;
    void asked[ref]!.then(() => { if (live) bump((v) => v + 1); });
    return () => { live = false; };
  }, [ref, on]);
  return on && ref ? cache[ref] ?? null : null;
}

// Each speaker keeps one color for the whole time he learns (Rav is the same color on every amud). The Gemara's own
// voice (and a baraita or the Mishnah quoted) is a quiet gray.
const colorOf = new Map<string, number>();
const QUIET = /^(the gemara|gemara|a baraita|baraita|the mishnah|mishnah)$/i;
export const speakerKey = (t: Turn) => (t.en || t.he).toLowerCase().replace(/[^a-z\u05D0-\u05EA ]/g, '').replace(/\s+/g, ' ').trim();
export function speakerColor(t: Turn): string {
  const k = speakerKey(t);
  if (QUIET.test(k) || /^(גמרא|ברייתא|משנה)$/.test(t.he)) return 'g';
  if (!colorOf.has(k)) colorOf.set(k, colorOf.size % 6);
  return String(colorOf.get(k));
}
