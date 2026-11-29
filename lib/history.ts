'use client';
// Nov 29: Recent, in the order he last opened things: each sefer (by its latest amud / perek and line) and each Shnayim
// Mikra, newest first, kept on this device. (Sessions alone weren't enough: opening Yoma from inside a Berachos session
// left Recent showing Berachos on top, and Shnayim Mikra wasn't there at all.)
export type HistItem = { key: string; kind: 'sefer' | 'shnayim'; title: string; ref: string; line?: number; sid?: string; at: number; pos?: { book: string; perek: number; pasuk: number }; end?: { book: string; perek: number; pasuk: number } };
const KEY = 'chavrusa_history';
export const bookOf = (r: string) => r.replace(/[\s.]+[\d:ab.-]+$/i, '').trim();
export function readHistory(): HistItem[] { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
export function addHistory(x: Omit<HistItem, 'at'>) {
  try {
    const list = readHistory().filter((y) => y.key !== x.key);
    list.unshift({ ...x, at: Date.now() });
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 40)));
  } catch { /* private mode */ }
}
export function removeHistory(key: string) { try { localStorage.setItem(KEY, JSON.stringify(readHistory().filter((y) => y.key !== key))); } catch { /* */ } }
