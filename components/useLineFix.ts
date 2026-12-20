'use client';
// Dec 20: each line's English moved to the line it belongs to (see app/api/linefix): once per amud, kept for everyone.
import { useEffect, useState } from 'react';

const cache: Record<string, Record<string, string>> = {};
const asked: Record<string, Promise<void> | undefined> = {};
export function useLineFix(ref: string | undefined, on: boolean): Record<string, string> | null {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!on || !ref || cache[ref]) return;
    asked[ref] ??= fetch(`/api/linefix?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => { cache[ref] = d?.lines ?? {}; }).catch(() => { cache[ref] = {}; });
    let live = true;
    void asked[ref]!.then(() => { if (live) bump((v) => v + 1); });
    return () => { live = false; };
  }, [ref, on]);
  return on && ref ? cache[ref] ?? null : null;
}
/** "**bold** plain" → the reader's marked English (\u0002…\u0003) and the plain English. */
export const fixedEn = (x: string) => ({ enB: x.replace(/\*\*([^*]+?)\*\*/g, '\u0002$1\u0003').replace(/\*\*/g, ''), en: x.replace(/\*\*/g, '') });
