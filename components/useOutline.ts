'use client';
// What goes with a whole amud or perek: its Steps, Pshat, intro, the intros to its lines, Onkelos. Each is made once on
// the server and kept there.
//
// Dec 21: also kept here while the app is open, by amud. Scrolling into the next amud makes it the main one, and each of
// these used to be thrown away and asked for again: for an instant the new amud showed the old one's intro, then nothing,
// then its own, and the page moved each time. Now what the amud below already had is simply still there.
import { useEffect, useState } from 'react';
import { aiFetch, AI_CHANGED } from '@/lib/settingsSaved';

type Json = Record<string, unknown>;
const got = new Map<string, Json>();
const going = new Map<string, Promise<void>>();
const bad = new Map<string, number>(); // when it failed: asked again the next time he comes to it, a minute or more later
let epoch = 0; // a new tone, language or model: everything is asked for again
if (typeof window !== 'undefined') window.addEventListener(AI_CHANGED, () => { epoch++; got.clear(); going.clear(); bad.clear(); });

function ask(url: string, ok: (d: Json) => boolean, ai: boolean): Promise<void> {
  const now = epoch;
  const had = going.get(url);
  if (had) return had;
  const p = (ai ? aiFetch(url) : fetch(url)).then((r) => r.json()).then((d: Json) => {
    if (now !== epoch) return;
    if (d && !d.error && ok(d)) { got.set(url, d); bad.delete(url); } else { bad.set(url, Date.now()); if (d && ok(d)) got.set(url, d); }
  }).catch(() => { if (now === epoch) bad.set(url, Date.now()); }).finally(() => { if (going.get(url) === p) going.delete(url); });
  going.set(url, p);
  return p;
}
/** The answer of `url` (null: switched off or doesn't apply): at once when it has been here before, else when it comes. */
function useKeptJson(url: string | null, ok: (d: Json) => boolean, ai = true): { d: Json | null; loading: boolean; failed: boolean; retry: () => void } {
  const [v, setV] = useState(0);
  useEffect(() => { const on = () => setV((x) => x + 1); window.addEventListener(AI_CHANGED, on); return () => window.removeEventListener(AI_CHANGED, on); }, []);
  useEffect(() => {
    if (url && !got.has(url) && Date.now() - (bad.get(url) ?? 0) > 60_000) bad.delete(url);
    if (!url || got.has(url) || bad.has(url)) return;
    let gone = false;
    void ask(url, ok, ai).then(() => { if (!gone) setV((x) => x + 1); });
    return () => { gone = true; };
  }, [url, v]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = url ? got.get(url) ?? null : null;
  const failed = !!url && bad.has(url);
  return { d, failed, loading: !!url && !d && !failed, retry: () => { if (url) { bad.delete(url); got.delete(url); setV((x) => x + 1); } } };
}
const whole = (ref: string | null | undefined, on: boolean) => (on && ref && !/ on /i.test(ref) && !/:\d+(-\d+)?$/.test(ref) ? ref : null);
const moves = (d: Json | null, key: string): Record<number, string[]> => {
  const m: Record<number, string[]> = {};
  for (const x of ((d?.moves ?? []) as Record<string, unknown>[])) (m[Number(x.line)] ??= []).push(String(x[key] ?? ''));
  return m;
};

// The outline of an amud / perek (a one-line summary above where each move begins), when switched on.
// Line number -> its summaries.
export function useOutline(ref: string | null | undefined, on: boolean): { byLine: Record<number, string[]>; loading: boolean; failed: boolean; retry: () => void } {
  const r = whole(ref, on);
  const k = useKeptJson(r && `/api/outline?ref=${encodeURIComponent(r)}`, (d) => Array.isArray(d.moves) && d.moves.length > 0);
  return { byLine: moves(k.d, 'summary'), loading: k.loading, failed: k.failed, retry: k.retry };
}

// Pshat (Nov 17): the AI says over each move in its own words, shown after the move's last line.
export function usePshat(ref: string | null | undefined, on: boolean): { byLine: Record<number, string[]>; loading: boolean } {
  const r = whole(ref, on);
  const k = useKeptJson(r && `/api/pshat?ref=${encodeURIComponent(r)}`, (d) => Array.isArray(d.moves));
  return { byLine: moves(k.d, 'pshat'), loading: k.loading };
}

// The amud intro (a paragraph on what's coming), when switched on.
export function useIntro(ref: string | null | undefined, on: boolean): string {
  const r = whole(ref, on);
  const k = useKeptJson(r && `/api/intro?ref=${encodeURIComponent(r)}`, (d) => typeof d.intro === 'string');
  return typeof k.d?.intro === 'string' ? k.d.intro : '';
}

// The Intro before every line (Dec 21): where we are and what's coming up. Line number -> its intro.
// A text opened at a line or a few lines takes them from its whole amud or perek (the numbers are the sefer's own).
export function useLineIntros(ref: string | null | undefined, on: boolean): { byLine: Record<number, string>; loading: boolean; failed: boolean; retry: () => void } {
  const base = whole(ref?.replace(/:\d+(-\d+)?$/, ''), on);
  const k = useKeptJson(base && `/api/lineintro?ref=${encodeURIComponent(base)}`, (d) => Array.isArray(d.intros));
  const m: Record<number, string> = {};
  for (const x of ((k.d?.intros ?? []) as { line: number; intro: string }[])) m[x.line] = x.intro;
  return { byLine: m, loading: k.loading, failed: k.failed, retry: k.retry };
}

// Onkelos on a perek of Chumash, when switched on: the Aramaic of each pasuk and its English (from Sefaria, no AI).
export function useTargum(ref: string | null | undefined, on: boolean): { he: string[]; en: string[] } {
  const r = on && ref && /^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) \d+$/.test(ref) ? ref : null;
  const k = useKeptJson(r && `/api/targum?ref=${encodeURIComponent(r)}`, (d) => Array.isArray(d.he), false);
  return { he: (k.d?.he as string[]) ?? [], en: (k.d?.en as string[]) ?? [] };
}
