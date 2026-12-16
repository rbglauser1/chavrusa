'use client';
import { useEffect, useState } from 'react';

// Dec 1: Sentence by sentence, lined up by the AI for free translations (app/api/sentalign): per line, the English of
// each Hebrew sentence. Fetched once per section (and kept on the server); until it comes, the usual lining-up shows.
const cache: Record<string, Record<string, string[]>> = {};
const asked: Record<string, Promise<void>> = {};
// Dec 13: by 'phrase': Phrase by phrase, for the lines the free lining-up can't do.
export function useSentAlign(ref: string | undefined, on: boolean, by: 'sentence' | 'phrase' | 'phrase-all' = 'sentence'): Record<string, string[]> | null {
  const [, bump] = useState(0);
  useEffect(() => {
    const k = `${by}|${ref}`;
    if (!on || !ref || cache[k]) return;
    asked[k] ??= fetch(`/api/sentalign?ref=${encodeURIComponent(ref)}${by === 'phrase' ? '&by=phrase' : by === 'phrase-all' ? '&by=phrase&all=1' : ''}`).then((r) => r.json()).then((d) => { cache[k] = d?.lines ?? {}; }).catch(() => { cache[k] = {}; });
    let live = true;
    void asked[k].then(() => { if (live) bump((n) => n + 1); });
    return () => { live = false; };
  }, [ref, on, by]);
  return on && ref ? cache[`${by}|${ref}`] ?? null : null;
}
