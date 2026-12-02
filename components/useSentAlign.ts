'use client';
import { useEffect, useState } from 'react';

// Dec 1: Sentence by sentence, lined up by the AI for free translations (app/api/sentalign): per line, the English of
// each Hebrew sentence. Fetched once per section (and kept on the server); until it comes, the usual lining-up shows.
const cache: Record<string, Record<string, string[]>> = {};
const asked: Record<string, Promise<void>> = {};
export function useSentAlign(ref: string | undefined, on: boolean): Record<string, string[]> | null {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!on || !ref || cache[ref]) return;
    asked[ref] ??= fetch(`/api/sentalign?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => { cache[ref] = d?.lines ?? {}; }).catch(() => { cache[ref] = {}; });
    let live = true;
    void asked[ref].then(() => { if (live) bump((n) => n + 1); });
    return () => { live = false; };
  }, [ref, on]);
  return on && ref ? cache[ref] ?? null : null;
}
