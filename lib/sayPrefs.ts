'use client';
// Nov 27: the line's ✦ menu made lighter, nothing taken away: the buttons under headings (Understand, Challenge,
// Sources, Practice, This page), each heading's buttons in the order you last used them. (A top 3 with More ▾ was
// tried and taken back the same day: he wants the headings only.) Every button has its icon. Any button can be hidden altogether (Settings → The AI → The ✦
// and its tools → ✦ buttons).
import { useEffect, useState } from 'react';

export const SAY_GROUPS = ['Understand', 'Challenge', 'Sources', 'Practice'] as const; // Nov 27: This page folded into the four
export type SayGroup = (typeof SAY_GROUPS)[number];
export type SayItem = { id: string; icon: string; label: string; group: SayGroup };
// The fixed catalog (what Settings lists). The menu also shows your own buttons, which can be hidden from the menu too.
export const SAY_ITEMS: SayItem[] = [
  { id: 'simple', icon: '🫧', label: 'Simple', group: 'Understand' }, // Dec 1: back by request: the bubble with the lit bulb, a few plain words
  { id: 'explain', icon: '💡', label: 'Explain', group: 'Understand' }, // Nov 29: Simple · Plain · Whole move, and Ask, in one
  { id: 'catchup', icon: '🔁', label: 'Catch me up', group: 'Understand' }, // Nov 30: coming back after days away
  { id: 'chart', icon: '🧭', label: 'Sugya chart', group: 'Understand' }, // Nov 29: with the line's big picture inside
  { id: 'kashya', icon: '❓', label: 'Kashya', group: 'Challenge' }, // Dec 1: the AI's own
  { id: 'kashyamf', icon: '📖', label: 'Meforshim’s kashya', group: 'Challenge' }, // Dec 1: only one a meforesh asks
  { id: 'chakira', icon: '⚖️', label: 'Chakira', group: 'Challenge' },
  { id: 'compare', icon: '🔍', label: 'My reading vs Rashi', group: 'Challenge' },
  { id: 'meforshim', icon: '📚', label: 'Meforshim', group: 'Sources' },
  { id: 'halacha', icon: '📜', label: 'Halacha', group: 'Sources' },
  { id: 'widen', icon: '🌐', label: 'Widen it', group: 'Sources' },
  { id: 'ask', icon: '💬', label: 'Ask', group: 'Understand' }, // Dec 1: under Understand
  { id: 'l:Learn with me', icon: '👥', label: 'Learn with me', group: 'Understand' },
  { id: 'l:Read & translate', icon: '🔤', label: 'Read & translate', group: 'Understand' }, // Nov 29
  { id: 'l:Where it goes', icon: '⇄', label: 'Where it goes', group: 'Sources' },
  { id: 'bechina', icon: '📝', label: 'Bechina', group: 'Practice' }, // Nov 28: moved here from the ⋯ menu
  { id: 'l:By heart', icon: '🧠', label: 'By heart', group: 'Practice' },
  { id: 'l:Where was I?', icon: '↩', label: 'Where was I?', group: 'Understand' },
  { id: 'l:Sit with me while I learn', icon: '🎙', label: 'Sit with me while I learn', group: 'Practice' },
  { id: 'p:Ask about the whole page', icon: '💬', label: 'Ask about the whole page', group: 'Practice' },
  { id: 'p:Review this passage', icon: '✓', label: 'Review this passage', group: 'Practice' },
  { id: 'p:Listen to this page', icon: '🎧', label: 'Listen to this page', group: 'Practice' },
  { id: 'p:Source sheet', icon: '📄', label: 'Source sheet', group: 'Sources' },
];

let prefs: { hide: string[]; explainAt: 'inline' | 'sheet' | 'bubble'; layout: 'groups' | 'all' } = { hide: [], explainAt: 'inline', layout: 'groups' };
const EV = 'chavrusa-sayprefs';
export function setSayPrefs(hide: string[] | undefined, explainAt?: 'inline' | 'sheet' | 'bubble', layout?: 'groups' | 'all') {
  const next = { hide: hide ?? [], explainAt: explainAt ?? 'inline', layout: layout ?? 'groups' };
  if (JSON.stringify(next) === JSON.stringify(prefs)) return;
  prefs = next;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EV));
}
export function useSayPrefs() {
  const [, bump] = useState(0);
  useEffect(() => { const h = () => bump((x) => x + 1); window.addEventListener(EV, h); return () => window.removeEventListener(EV, h); }, []);
  return { hide: prefs.hide, explainAt: prefs.explainAt, layout: prefs.layout };
}

// When each button was last used (this device), for the order under each heading.
const USE = 'chavrusa-sayuse';
export function lastUsed(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(USE) || '{}') as Record<string, number>; } catch { return {}; }
}
export function noteUse(id: string) {
  try { const u = lastUsed(); u[id] = Date.now(); localStorage.setItem(USE, JSON.stringify(u)); } catch { /* private mode */ }
}
