'use client';
// Nov 30: a small line symbol beside each section of Settings (the same thin style as the app's other icons).
import type { ReactElement } from 'react';

const P: Record<string, ReactElement> = {
  // the main sections
  look: <><circle cx="12" cy="12" r="9" /><circle cx="8.5" cy="10" r="1.2" /><circle cx="12" cy="7.5" r="1.2" /><circle cx="15.5" cy="10" r="1.2" /><path d="M12 21a2.5 2.5 0 0 1 0-5h1.5a2.5 2.5 0 0 0 2.5-2.5" /></>,
  style: <><path d="M4 6h10M4 12h7M4 18h10" /><path d="M17 8l3 3-6 6h-3v-3z" /></>,
  ai: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" />,
  voice: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  extras: <><path d="M2 5c3-1.3 6-1.3 10 1v14c-4-2.3-7-2.3-10-1z" /><path d="M22 5c-3-1.3-6-1.3-10 1v14c4-2.3 7-2.3 10-1z" /></>,
  focus: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.3" /></>,
  credits: <><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></>,
  memory: <><path d="M7 3h10v18l-5-4-5 4z" /><path d="M10 8h4M10 11h4" /></>,
  about: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  together: <><circle cx="8.5" cy="8" r="3" /><circle cx="16.5" cy="9" r="2.5" /><path d="M3 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5M14.5 14.2c.6-.2 1.3-.2 2-.2 2.6 0 4.5 1.7 4.5 4.5" /></>,
  guide: <><circle cx="12" cy="12" r="9" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></>,
  // inside The page
  'look-look': <><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 15l5-5 4 4 3-3 6 6" /></>,
  'look-fonts': <path d="M4 19 9.5 5h1L16 19M6.5 14h7M17 19l2.5-7 2.5 7M18 17h3" />,
  'look-colors': <><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" /></>,
  'look-sizes': <path d="M3 18 7 7h1l4 11M4.5 14h6M14 18l3-8h1l3 8M15 15.5h5" />,
  'look-comms': <><path d="M4 5h16v11H9l-5 4z" /><path d="M8 9h8M8 12h5" /></>,
  'look-lines': <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
  'shown-text': <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />,
  'shown-sef': <><path d="M5 4h4v16H5zM10 4h4v16h-4z" /><path d="m15 5 3.5-1 3 15.5-3.5 1z" /></>,
  // inside The AI
  'ai-tools': <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />,
  'ai-page': <><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4M9 12h7M9 16h5" /></>,
  'ai-write': <><path d="M4 20h4l11-11-4-4L4 16z" /><path d="M13 7l4 4" /></>,
  'ai-model': <><path d="M4 18V6M9 18v-7M14 18V9M19 18v-4" /></>,
  'ai-cost': <><circle cx="12" cy="12" r="9" /><path d="M14.5 9c-.5-1-1.4-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1.2 0-2.1-.5-2.6-1.5M12 6v1.5M12 16.5V18" /></>,
  // inside Voice
  'voice-face': <><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M8.5 14.5a4 4 0 0 0 7 0" /></>,
  'voice-which': <><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" /></>,
  'voice-speed': <><circle cx="12" cy="13" r="8" /><path d="M12 13l4-3M12 3v2" /></>,
  'voice-reads': <><path d="M2 5c3-1.3 6-1.3 10 1v14c-4-2.3-7-2.3-10-1z" /><path d="M16 9a4 4 0 0 1 0 6M19 7a7 7 0 0 1 0 10" /></>,
  'voice-save': <><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></>,
  'voice-pron': <><path d="M4 5h16v11H9l-5 4z" /><path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01" /></>,
  'voice-steady': <><path d="M3 12h4l3-7 4 14 3-7h4" /></>,
  'voice-rec': <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3.5" /></>,
  'voice-gemini': <path d="M12 3c.8 5 4 8.2 9 9-5 .8-8.2 4-9 9-.8-5-4-8.2-9-9 5-.8 8.2-4 9-9z" />,
  'voice-call': <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
};

export function SettingIcon({ id }: { id: string }) {
  const p = P[id];
  if (!p) return null;
  return (
    <span className="sg-ic" aria-hidden="true">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{p}</svg>
    </span>
  );
}
