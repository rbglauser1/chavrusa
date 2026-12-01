'use client';
// Nov 30: inside every Settings page (Focus help, Voice, The page and text…), each option is its own card with its own
// symbol on a pale-blue tile, like the rows on the main Settings page. Its name is at the top; tap the name to show
// (or hide) the line explaining it. The choices themselves are always there to tap.
// The options are written as before (<div className="field"><label>…</label>…</div>, and the on/off rows inside
// one); this marks each of them once it's on the screen, so nothing about how each setting works changes.
import { useEffect, type RefObject } from 'react';

// Symbols, as the path of a 24×24 line drawing.
const I: Record<string, string> = {
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="15.5" cy="10" r="1.2"/><path d="M12 21a2.5 2.5 0 0 1 0-5h1.5a2.5 2.5 0 0 0 2.5-2.5"/>',
  font: '<path d="M3 19L8.5 5h1L15 19M5 14h8"/><path d="M15.5 12.5a3 3 0 0 1 5.5 1.7V19M21 16.2c-1-.6-5.5-1-5.5 1.3 0 2 3.5 2 5.5 0"/>',
  size: '<path d="M3 7V5h11v2M8.5 5v14M6.5 19h4"/><path d="M14 12v-1.5h7V12M17.5 10.5V19M16 19h3"/>',
  layout: '<path d="M4 6h16M4 10h16M4 14h16M4 18h10"/>',
  margins: '<path d="M4 4v16M20 4v16"/><path d="M8 8h8M8 12h8M8 16h5"/>',
  commentary: '<rect x="4" y="3" width="13" height="18" rx="1.5"/><path d="M7 7h7M7 10h7M7 13h4"/><path d="M14 15h6v4h-2l-2 2v-2h-2z"/>',
  book: '<path d="M2 5c3-1.3 6-1.3 10 1v14c-4-2.3-7-2.3-10-1z"/><path d="M22 5c-3-1.3-6-1.3-10 1v14c4-2.3 7-2.3 10-1z"/>',
  translate: '<path d="M3.5 5h9M8 3v2M5.5 5c.5 3 2.5 5.5 5.5 6.5M10.5 5c-.5 3-2.5 5.5-5.5 6.5"/><path d="M12 20.5l4-9 4 9M13.5 17.5h5"/>',
  scroll: '<path d="M7 6l5 5 5-5M7 13l5 5 5-5"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.3A5 5 0 0 1 21 19"/>',
  ai: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  gauge: '<circle cx="12" cy="13" r="8"/><path d="M12 13l4-3M12 3v2"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.2c-.6-.8-1.5-1.2-2.5-1.2-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1 0-2-.4-2.6-1.2M12 6.5V8M12 16v1.5"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  speaker: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  bubble: '<path d="M4 5h16v11H9l-5 4z"/><path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01"/>',
  steady: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  screen: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z"/>',
  window: '<ellipse cx="12" cy="12" rx="9" ry="5"/><path d="M3 5h18M3 19h18"/>',
  oneline: '<path d="M4 12h16"/><path d="M4 6.5h16M4 17.5h16" opacity=".35"/>',
  glow: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  star: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  question: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01"/>',
  flame: '<path d="M12 3c1 3 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2.6 1.5-4.2 2.6-5.2.3 2 1.2 3.1 2.4 3.6-.8-3 0-6.2 0-8.9z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  progress: '<rect x="3" y="9" width="18" height="6" rx="3"/><path d="M6 12h7"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.3"/>',
  moon: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
};

// Which symbol an option gets, from its name (first match wins).
const RULES: [RegExp, string][] = [
  [/welcome back/i, 'star'],
  [/reading window/i, 'window'], [/one line at a time/i, 'oneline'], [/glow/i, 'glow'], [/small wins/i, 'star'], [/where was i/i, 'pin'],
  [/sit with me: check/i, 'clock'], [/sit with me/i, 'people'], [/teaser/i, 'question'], [/days in a row/i, 'flame'], [/reminder/i, 'bell'],
  [/progress/i, 'progress'], [/goal/i, 'target'], [/read along/i, 'speaker'], [/quiet/i, 'moon'], [/ways in|home/i, 'home'],
  [/scroll/i, 'scroll'], [/mussar|chassidus/i, 'heart'], [/follow my lead|who explains|who reads/i, 'people'],
  [/font/i, 'font'], [/size/i, 'size'], [/color|colour|background|look\b/i, 'palette'],
  [/margin/i, 'margins'], [/spacing|space|alignment|layout|lines between|bold/i, 'layout'],
  [/steinsaltz|rashi|tosafos|commentar/i, 'commentary'], [/seforim|sefaria|library|onkelos|source text/i, 'book'],
  [/english|translation|nikud|spelling|nusach|pronunciation|vowel|hebrew/i, 'translate'],
  [/✦|ai\b|a\.i\.|explain|steps|pshat|amud intro|summar|deeper|learn with me|writes in/i, 'ai'],
  [/depth|kept/i, 'gauge'], [/saver|cost|warn|usd/i, 'coin'], [/quick replies/i, 'bubble'],
  [/speed/i, 'gauge'], [/pause|paused/i, 'pause'], [/instructions|coach/i, 'bubble'], [/steady/i, 'steady'], [/screen/i, 'screen'],
  [/voice|speak|talks|call|after each piece/i, 'mic'],
  [/name|company|tone|description|describe|how should/i, 'pen'],
];
const iconFor = (text: string) => RULES.find(([re]) => re.test(text))?.[1] ?? 'sliders';

const masks: Record<string, string> = {};
function maskOf(id: string): string {
  if (!masks[id]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${I[id] ?? I.sliders}</svg>`;
    masks[id] = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  }
  return masks[id];
}

function mark(page: HTMLElement) {
  const fields = Array.from(page.querySelectorAll(':scope > .field')) as HTMLElement[];
  for (const f of fields) {
    const first = f.firstElementChild;
    // A field of several on/off rows: each row is its own card.
    const rows = (Array.from(f.children) as HTMLElement[]).filter((c) => c.tagName === 'DIV' && c.firstElementChild?.tagName === 'LABEL');
    const units = first?.tagName === 'LABEL' ? [f] : rows;
    if (first?.tagName !== 'LABEL' && rows.length) f.setAttribute('data-ocwrap', '');
    for (const u of units) {
      if (u.hasAttribute('data-oc')) continue;
      const label = u.firstElementChild as HTMLElement;
      u.setAttribute('data-oc', '');
      u.style.setProperty('--oi', maskOf(iconFor(label.textContent ?? '')));
      if (u.querySelector(':scope > .muted')) u.setAttribute('data-ochas', '');
    }
  }
}

/** Marks the options in a Settings page as cards, and lets a tap on an option's name show its explanation. */
export function useOptionCards(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const page = ref.current;
    if (!page) return;
    mark(page);
    const mo = new MutationObserver(() => mark(page));
    mo.observe(page, { childList: true, subtree: true });
    const tap = (e: MouseEvent) => {
      const label = (e.target as HTMLElement).closest('[data-oc] > label:first-child');
      if (!label || !page.contains(label)) return;
      const u = label.parentElement as HTMLElement;
      if (!u.hasAttribute('data-ochas')) return;
      if (u.hasAttribute('data-open')) u.removeAttribute('data-open'); else u.setAttribute('data-open', '');
    };
    page.addEventListener('click', tap);
    return () => { mo.disconnect(); page.removeEventListener('click', tap); };
  }, [ref]);
}
