'use client';
// Nov 30: a small line symbol beside each shelf of the Library (the same thin style and pale-blue tile as the Settings
// symbols). The big sections and the shelves inside them each have their own; the seforim themselves stay plain names.
import type { ReactElement } from 'react';

const P: Record<string, ReactElement> = {
  // the cards at the top
  today: <><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8 3v4M16 3v4" /><path d="M9 14h2.5v2.5H9z" /></>,
  recent: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  mine: <><path d="M5 4h9l4 4v12H5z" /><path d="M9 15l5-5 2 2-5 5H9z" /></>,
  offline: <><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M12 7v7M9.5 11.5L12 14l2.5-2.5" /></>,
  // the big sections
  tanakh: <><rect x="7.5" y="5" width="9" height="14" rx="1" /><path d="M5 3.5v17M19 3.5v17" /><path d="M10 9h4M10 12h4M10 15h2.5" /></>,
  mishnah: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 9.3h16M4 14.6h16M12 4v16" /></>,
  talmud: <><rect x="4" y="3" width="16" height="18" rx="1.5" /><rect x="9" y="8" width="6" height="8" /><path d="M6.5 5.8h11M6.5 18.2h11M6.5 8v8M17.5 8v8" /></>,
  midrash: <><path d="M3.5 15c0-2 3.5-3 8.5-3s8.5 1 8.5 3-3.5 3-8.5 3-8.5-1-8.5-3z" /><path d="M18 13.5l2.5-3" /><path d="M12 5c1.4 1.4 1.4 3 0 4-1.4-1-1.4-2.6 0-4z" /><path d="M8 20.5h8" /></>,
  halakhah: <><path d="M12 4v16M8 20h8M5 7h14" /><path d="M5 7l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6a2.5 2.5 0 0 0 5 0z" /></>,
  kabbalah: <><circle cx="12" cy="4.5" r="2" /><circle cx="6" cy="10" r="2" /><circle cx="18" cy="10" r="2" /><circle cx="12" cy="13.5" r="2" /><circle cx="12" cy="19.5" r="2" /><path d="M12 6.5v5M12 15.5v2M7.5 8.6l3 3.2M16.5 8.6l-3 3.2" /></>,
  liturgy: <><path d="M5 5a1 1 0 0 1 1-1h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /><path d="M12 4v6l2-1.4 2 1.4V4" /></>,
  thought: <><path d="M9 18h6M10 21h4" /><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" /></>,
  tosefta: <><path d="M12 4l9 4.5-9 4.5-9-4.5z" /><path d="M3 12.5L12 17l9-4.5" /><path d="M3 16.5L12 21l9-4.5" /></>,
  chasidut: <path d="M12 3c1 3 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2.6 1.5-4.2 2.6-5.2.3 2 1.2 3.1 2.4 3.6-.8-3 0-6.2 0-8.9z" />,
  musar: <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />,
  responsa: <><path d="M3 4h11v8H7.5L3 15.5z" /><path d="M17 8h4v11.5L16.5 16H10v-1.5" /></>,
  // the shelves inside them
  torah: <><path d="M6.5 3v18M17.5 3v18M4.5 3h4M15.5 3h4M4.5 21h4M15.5 21h4" /><rect x="8.5" y="5.5" width="7" height="13" /></>,
  prophets: <><path d="M3 19.5l6-8 4 5 3-3 5 6z" /><circle cx="17" cy="6" r="2.2" /></>,
  writings: <><path d="M4 20l4.5-4.5" /><path d="M8.5 15.5C8.5 9 13 4.5 20 4c-.5 7-5 11.5-11.5 11.5z" /><path d="M8.5 15.5L15 9" /></>,
  zeraim: <><path d="M12 20.5v-9" /><path d="M12 11.5c0-4-3-6-7-6 0 4 3 6 7 6zM12 10c0-3 2.5-5 6.5-5 0 3.5-2.5 5-6.5 5z" /><path d="M8 20.5h8" /></>,
  moed: <path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z" />,
  nashim: <><path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z" /><path d="M12 7.5v2" /></>, // Nov 30: a home (bayis), the learner's choice
  nezikin: <><path d="M13 3.5l7.5 7.5M10 6.5l7.5 7.5M11.5 5l-3 3 7.5 7.5 3-3" /><path d="M10 9.5l-7 7 2.5 2.5 7-7" /></>,
  kodashim: <><path d="M4 20.5h16M6.5 20.5v-6h11v6" /><path d="M12 3.5c.7 2 3 3.2 3 5.8a3 3 0 0 1-6 0c0-1.3.8-2.1 1.5-2.7.2 1 .7 1.7 1.5 2-.3-1.7 0-3.5 0-5.1z" /></>,
  tahorot: <path d="M12 3c3 4.5 6 7.8 6 11.2a6 6 0 0 1-12 0C6 10.8 9 7.5 12 3z" />,
  yerushalmi: <><path d="M3 20V10l3-2.2L9 10v10M9 20v-6.5h6V20M15 20V10l3-2.2 3 2.2v10M3 20h18" /><path d="M10.5 9.5V6l1.5-1.5L13.5 6v3.5" /></>,
  rishonim: <><path d="M4 20l4.5-4.5" /><path d="M8.5 15.5C8.5 9 13 4.5 20 4c-.5 7-5 11.5-11.5 11.5z" /><path d="M8.5 15.5L15 9" /></>,
  acharonim: <><path d="M3.5 20.5h17" /><rect x="5" y="15.5" width="14" height="5" rx="1" /><rect x="6.5" y="10.5" width="11" height="5" rx="1" /><rect x="8" y="5.5" width="8" height="5" rx="1" /></>,
  commentary: <><rect x="4" y="3" width="13" height="18" rx="1.5" /><path d="M7 7h7M7 10h7M7 13h4" /><path d="M14 15h6v4h-2l-2 2v-2h-2z" /></>,
  targum: <><path d="M3.5 5h9M8 3v2M5.5 5c.5 3 2.5 5.5 5.5 6.5M10.5 5c-.5 3-2.5 5.5-5.5 6.5" /><path d="M12 20.5l4-9 4 9M13.5 17.5h5" /></>,
  hand: <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-4.9-2.5L3.5 15a1.6 1.6 0 0 1 2.5-2l2 2" />,
  table: <><path d="M3 9.5h18" /><path d="M5 9.5v10M19 9.5v10M8.5 9.5v5M15.5 9.5v5M5 14.5h14" /><path d="M7 9.5l1-4h8l1 4" /></>,
  tur: <><rect x="3.5" y="4" width="17" height="16" rx="1.5" /><path d="M7.75 4v16M12 4v16M16.25 4v16" /></>,
  cup: <><path d="M7 4h10v4a5 5 0 0 1-10 0z" /><path d="M12 13v5M8 20.5h8" /></>,
  music: <><path d="M9 18V6l10-2v12" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="16" r="2" /></>,
  zohar: <><circle cx="12" cy="12" r="4" /><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" /></>,
  sefer: <><path d="M6.5 3.5H17a1 1 0 0 1 1 1V20H7.5a2.5 2.5 0 0 1-2.5-2.5V5a1.5 1.5 0 0 1 1.5-1.5z" /><path d="M5 17.5A2.5 2.5 0 0 1 7.5 15H18" /><path d="M9 7.5h6" /></>,
  shelf: <><path d="M3.5 20.5h17" /><path d="M6 20.5V6h3v14.5M9 20.5V4h3v16.5M12.5 20.5L15 7.5l3 .6-2.5 12.4" /></>,
};

/** Which symbol a shelf of the Library gets, from its name (Sefaria's English names). */
export function libIconFor(name: string): string {
  const n = name.toLowerCase();
  const rules: [RegExp, string][] = [
    [/^tanakh$/, 'tanakh'], [/^mishnah$/, 'mishnah'], [/^talmud$/, 'talmud'], [/^midrash$/, 'midrash'], [/^halakhah$/, 'halakhah'],
    [/kabbalah/, 'kabbalah'], [/liturgy/, 'liturgy'], [/jewish thought|philosophy/, 'thought'], [/tosefta/, 'tosefta'], [/chasidut|hasidut/, 'chasidut'],
    [/musar/, 'musar'], [/responsa/, 'responsa'],
    [/^torah$/, 'torah'], [/prophets/, 'prophets'], [/writings/, 'writings'],
    [/zeraim/, 'zeraim'], [/moed/, 'moed'], [/nashim/, 'nashim'], [/nezikin/, 'nezikin'], [/kodashim/, 'kodashim'], [/tahorot|taharot/, 'tahorot'],
    [/bavli|babylonian/, 'talmud'], [/yerushalmi|jerusalem/, 'yerushalmi'],
    [/targum/, 'targum'], [/mishneh torah/, 'hand'], [/shulchan|shulhan/, 'table'], [/^tur\b|arba.ah turim/, 'tur'],
    [/haggadah/, 'cup'], [/siddur|machzor|prayer/, 'liturgy'], [/piyut/, 'music'], [/zohar/, 'zohar'], [/aggad/, 'midrash'],
    [/rishonim/, 'rishonim'], [/acharonim/, 'acharonim'], [/commentar/, 'commentary'], [/halakh/, 'halakhah'], [/minor tractates/, 'talmud'],
  ];
  for (const [re, id] of rules) if (re.test(n)) return id;
  return 'shelf';
}

/** Nov 30: a sefer's own small symbol, from the shelf it's on: a Gemara page for a masechta, the Mishnah's six boxes
 *  for a masechta of Mishnayos, a Sefer Torah for the books of the Chumash, a scroll for the rest of Tanach, and a
 *  plain sefer for everything else. */
export function libBookIconFor(trail: string[]): string {
  const [a, b] = trail;
  if (a === 'Talmud' && /bavli|yerushalmi|minor/i.test(b ?? '')) return 'talmud';
  if (a === 'Mishnah' && /^seder/i.test(b ?? '')) return 'mishnah';
  if (a === 'Tanakh' && b === 'Torah') return 'torah';
  if (a === 'Tanakh' && /prophets|writings/i.test(b ?? '')) return 'tanakh';
  return 'sefer';
}

export function LibIcon({ id, small }: { id: string; small?: boolean }) {
  const p = P[id] ?? P.shelf;
  return (
    <span className={`lib-ic${small ? ' lib-ic-sm' : ''}`} aria-hidden="true">
      <svg width={small ? 16 : 19} height={small ? 16 : 19} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{p}</svg>
    </span>
  );
}
