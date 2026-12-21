'use client';
import { useEffect, useState } from 'react';
import { aiFetch, AI_CHANGED } from '@/lib/settingsSaved';

// Dec 1: bumped when the tone etc. changes, so Steps, Pshat and the intro are fetched again in the new tone.
function useAiChanged(): number {
  const [v, setV] = useState(0);
  useEffect(() => { const on = () => setV((x) => x + 1); window.addEventListener(AI_CHANGED, on); return () => window.removeEventListener(AI_CHANGED, on); }, []);
  return v;
}

// The outline of an amud / perek (a one-line summary above where each move begins), when switched on.
// Line number -> its summaries. Made once per amud by the AI on the server, then kept.
export function useOutline(ref: string | null | undefined, on: boolean): { byLine: Record<number, string[]>; loading: boolean; failed: boolean; retry: () => void } {
  const aiV = useAiChanged();
  const [byLine, setByLine] = useState<Record<number, string[]>>({});
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setByLine({}); setFailed(false);
    if (!on || !ref || / on /i.test(ref) || /:\d+(-\d+)?$/.test(ref)) return;
    let gone = false;
    setLoading(true);
    aiFetch(`/api/outline?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => {
      if (gone) return;
      const m: Record<number, string[]> = {};
      for (const x of (d.moves ?? []) as { line: number; summary: string }[]) (m[x.line] ??= []).push(x.summary);
      setByLine(m);
      setFailed(!Object.keys(m).length);
    }).catch(() => { if (!gone) setFailed(true); }).finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [ref, on, attempt, aiV]);
  return { byLine, loading, failed, retry: () => setAttempt((n) => n + 1) };
}

// Pshat (Nov 17): the AI says over each move in its own words, shown after the move's last line. Made once per amud.
export function usePshat(ref: string | null | undefined, on: boolean): { byLine: Record<number, string[]>; loading: boolean } {
  const aiV = useAiChanged();
  const [byLine, setByLine] = useState<Record<number, string[]>>({});
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    setByLine({});
    if (!on || !ref || / on /i.test(ref) || /:\d+(-\d+)?$/.test(ref)) return;
    let gone = false;
    setLoading(true);
    aiFetch(`/api/pshat?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => {
      if (gone) return;
      const m: Record<number, string[]> = {};
      for (const x of (d.moves ?? []) as { line: number; pshat: string }[]) (m[x.line] ??= []).push(x.pshat);
      setByLine(m);
    }).catch(() => {}).finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [ref, on, aiV]);
  return { byLine, loading };
}

// The amud intro (a paragraph on what's coming), when switched on. Made once per amud on the server, then kept.
export function useIntro(ref: string | null | undefined, on: boolean): string {
  const aiV = useAiChanged();
  const [text, setText] = useState('');
  useEffect(() => {
    setText('');
    if (!on || !ref || / on /i.test(ref) || /:\d+(-\d+)?$/.test(ref)) return;
    let gone = false;
    aiFetch(`/api/intro?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => { if (!gone && typeof d.intro === 'string') setText(d.intro); }).catch(() => {});
    return () => { gone = true; };
  }, [ref, on, aiV]);
  return text;
}

// The Intro before every line (Dec 21): where we are and what's coming up. Line number -> its intro. Made once per amud.
// A text opened at a line or a few lines takes them from its whole amud or perek (the numbers are the sefer's own).
export function useLineIntros(ref: string | null | undefined, on: boolean): { byLine: Record<number, string>; loading: boolean; failed: boolean; retry: () => void } {
  const aiV = useAiChanged();
  const base = ref ? ref.replace(/:\d+(-\d+)?$/, '') : '';
  const [got, setGot] = useState<{ base: string; byLine: Record<number, string> }>({ base: '', byLine: {} });
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setGot({ base: '', byLine: {} }); setFailed(false); setLoading(false);
    if (!on || !base || / on /i.test(base)) return;
    let gone = false;
    setLoading(true);
    aiFetch(`/api/lineintro?ref=${encodeURIComponent(base)}`).then((r) => r.json()).then((d) => {
      if (gone) return;
      const m: Record<number, string> = {};
      for (const x of (d.intros ?? []) as { line: number; intro: string }[]) m[x.line] = x.intro;
      setGot({ base, byLine: m });
      setFailed(!!d.error);
    }).catch(() => { if (!gone) setFailed(true); }).finally(() => { if (!gone) setLoading(false); });
    return () => { gone = true; };
  }, [base, on, attempt, aiV]);
  return { byLine: got.base === base ? got.byLine : {}, loading, failed, retry: () => setAttempt((n) => n + 1) };
}

// Onkelos on a perek of Chumash, when switched on: the Aramaic of each pasuk and its English (from Sefaria, no AI).
export function useTargum(ref: string | null | undefined, on: boolean): { he: string[]; en: string[] } {
  const [t, setT] = useState<{ he: string[]; en: string[] }>({ he: [], en: [] });
  useEffect(() => {
    setT({ he: [], en: [] });
    if (!on || !ref || !/^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) \d+$/.test(ref)) return;
    let gone = false;
    fetch(`/api/targum?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => { if (!gone) setT({ he: d.he ?? [], en: d.en ?? [] }); }).catch(() => {});
    return () => { gone = true; };
  }, [ref, on]);
  return t;
}
