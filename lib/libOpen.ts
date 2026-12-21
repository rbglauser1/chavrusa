'use client';
// Dec 21: is the Library showing over the text? (The Sefer panel says so.) Used by the title at the top, the tab at the
// bottom, and the scroll button, which has nothing to scroll there.
import { useSyncExternalStore } from 'react';

let open = false;
const subs = new Set<() => void>();
export function setLibOpen(v: boolean) { if (v !== open) { open = v; subs.forEach((f) => f()); } }
export function useLibOpen(): boolean {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => open, () => false);
}
