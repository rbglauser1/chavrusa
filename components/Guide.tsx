'use client';
// The Learning guide (Settings → Learning guide, and once after the first disclaimer): a short tour of the app. Each step
// shows a drawing of the real screen, dims everything but the part being explained, and a card says what it does. ‹ ›
// (or a swipe, or the arrow keys) move between the steps; the chapters at the top jump.
//
// Dec 21: made new, and short. The old one had 129 steps, still showed the app of November (buttons and pages that are
// gone), and went through every setting, which each now explain themselves (the ⓘ in Settings).
//
// The screens are drawn here with the app's own colors and fonts, so the guide never costs anything. Every part is placed
// in percent of the phone screen: `at(top, left, width, height)`, the same numbers a step's `spot` uses, so the spotlight
// always lands on its part. To change a step: edit its title, words or spot in STEPS. When a screen of the app changes,
// change its drawing in SCREENS too.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { SandIcon } from './SandTeal';

type Rect = [number, number, number, number]; // top, left, width, height, in % of the screen
const at = ([t, l, w, h]: Rect, extra?: CSSProperties): CSSProperties => ({ position: 'absolute', top: `${t}%`, left: `${l}%`, width: `${w}%`, height: `${h}%`, ...extra });
const Box = ({ r, c, children, s }: { r: Rect; c?: string; children?: ReactNode; s?: CSSProperties }) => <div className={`gd-el ${c ?? ''}`} style={at(r, s)}>{children}</div>;
const He = ({ children }: { children: ReactNode }) => <span className="gd-he" dir="rtl">{children}</span>;

// ---------------------------------------------------------------- the screens
const Tabs = ({ on }: { on?: string }) => (<>
  <Box r={[91.5, 0, 100, 0.2]} s={{ background: 'var(--rule)' }} />
  {([['home', 'Home', 2], ['book', 'Library', 26], ['review', 'Recents', 50], ['notes', 'Notebook', 74]] as const).map(([ic, t, l]) => (
    <Box key={t} r={[92, l, 24, 7]} c={`gd-tab ${on === t ? 'gd-tab-on' : ''}`}><SandIcon name={ic} size={18} /><small>{t}</small></Box>
  ))}
</>);
const Head = ({ title }: { title: string }) => (<>
  <Box r={[1.6, 3, 10, 5]} c="gd-row"><SandIcon name="back" size={18} /></Box>
  <Box r={[1.6, 24, 40, 5]} c="gd-center"><b>{title}</b></Box>
  <Box r={[1.6, 65, 10, 5]} c="gd-center"><b>Aa</b></Box>
  <Box r={[1.6, 76, 10, 5]} c="gd-center"><SandIcon name="book" size={18} /></Box>
  <Box r={[1.6, 87, 10, 5]} c="gd-center"><SandIcon name="settings" size={18} /></Box>
</>);
const Row = ({ top, he, en, focus }: { top: number; he: string; en: string; focus?: boolean }) => (<>
  <Box r={[top, 6, 88, 5.4]} c={`gd-heline ${focus ? 'gd-focus' : ''}`}><He>{he}</He></Box>
  <Box r={[top + 5.6, 6, 88, 4]} c="gd-enline">{en}</Box>
</>);
const Dock = ({ live }: { live?: boolean }) => (<>
  <Box r={[84.6, 4, 40, 5]} c="gd-pill"><span>‹</span><He>יומא י׳ א</He><small>10a</small><span>›</span></Box>
  <Box r={[84.2, 69, 11.5, 5.6]} c="gd-circle gd-ghost">⇊</Box>
  <Box r={[84.2, 84, 11.5, 5.6]} c={`gd-circle gd-mic ${live ? 'gd-live' : ''}`} s={{ boxShadow: 'none' }}><SandIcon name="mic" size={18} /></Box>
</>);
const L1 = { he: 'תָּנוּ רַבָּנַן: כׇּל הַלְּשָׁכוֹת שֶׁהָיוּ בַּמִּקְדָּשׁ', en: 'The Sages taught: All the chambers in the Temple' };
const L2 = { he: 'לֹא הָיוּ לָהֶן מְזוּזָה', en: 'did not have a mezuzah' };
const L3 = { he: 'חוּץ מִלִּשְׁכַּת פַּרְהֶדְרִין', en: 'except for the Chamber of Parhedrin' };
const Sefer = ({ children, live }: { children?: ReactNode; live?: boolean }) => (<>
  <Head title="Yoma 10a" />
  <Row top={9} {...L1} />
  <Row top={21} {...L2} focus />
  {children ?? <><Row top={33} {...L3} /><Row top={45} {...L1} /><Row top={57} {...L2} /><Row top={69} {...L3} /></>}
  <Dock live={live} />
  <Tabs />
</>);
const Tapped = ({ star }: { star?: boolean }) => (<>
  <Box r={[32, 6, 24, 4.2]} c="gd-chip">רש״י Rashi</Box>
  <Box r={[32, 32, 30, 4.2]} c="gd-chip">תוספות Tosafos</Box>
  <Box r={[32, 64, 24, 4.2]} c="gd-chip">✎ Add a note</Box>
  <Box r={[37.6, 6, 10, 4.2]} c={`gd-chip gd-ai ${star ? 'gd-on' : ''}`}>✦</Box>
</>);

const SCREENS: Record<string, () => ReactNode> = {
  disclaimer: () => (<>
    <Box r={[8, 0, 100, 6]} c="gd-brand"><He>חברותא</He></Box>
    <Box r={[18, 6, 88, 42]} c="gd-panel gd-warn">
      <b>Not rabbinically approved.</b><br /><br /><b>AI makes mistakes.</b> Never rely on it for the correct understanding of the material or for halacha: ask your rav.<br /><br /><b>Never a replacement for a real chavrusa.</b>
    </Box>
    <Box r={[80, 20, 60, 6]} c="gd-btn">I understand</Box>
  </>),
  home: () => (<>
    <Box r={[1.6, 6, 50, 5]} c="gd-row"><b style={{ fontSize: 'calc(var(--u) * 5.4)' }}>Chavrusa</b></Box>
    <Box r={[1.6, 70, 11, 5]} c="gd-center"><SandIcon name="phone" size={18} /></Box>
    <Box r={[1.6, 84, 11, 5]} c="gd-center"><SandIcon name="settings" size={18} /></Box>
    <Box r={[26, 0, 100, 12]} c="gd-center"><span className="gd-hello">Make time<br />to learn.</span></Box>
    <Box r={[47, 6, 88, 27]} c="gd-card">
      <small className="gd-label">RETURN TO YOUR LEARNING</small>
    </Box>
    <Box r={[52, 11, 80, 6]} c="gd-row"><b style={{ fontSize: 'calc(var(--u) * 7)' }}>Yoma 10a</b><span className="gd-soft">· line 4</span></Box>
    <Box r={[60, 11, 38, 4.8]} c="gd-chip gd-on">Continue →</Box>
    <Box r={[67, 11, 52, 4.8]} c="gd-chip">✨ Help me get started</Box>
    <Tabs on="Home" />
  </>),
  start: () => (<>
    <Box r={[0, 0, 100, 100]} c="gd-dim" />
    <Box r={[44, 0, 100, 56]} c="gd-sheet"><div className="gd-row gd-between"><b>A way in</b><span>×</span></div><div className="gd-small gd-soft">How are you feeling?</div></Box>
    {(['😴 Tired|A story of Chazal', '🌀 Distracted|A sharp Torah question', '🔥 Curious|Surprise me', '🧠 Get me thinking|A sharp question', '💪 I need chizuk|Chazal on learning', '⏱ Just 5 min|A gentle timer']).map((x, i) => { const [a, b] = x.split('|'); return (
      <Box key={a} r={[55 + Math.floor(i / 2) * 11.5, 5 + (i % 2) * 46, 44, 10]} c="gd-panel"><b>{a}</b><br /><span className="gd-soft gd-tiny">{b}</span></Box>); })}
  </>),
  library: () => (<>
    <Head title="Library" />
    {(['📅 Today’s learning|Daf Yomi · Shnayim Mikra', 'Tanach|תנ״ך', 'Mishnah|משנה', 'Talmud|תלמוד', 'Halachah|הלכה']).map((x, i) => { const [a, b] = x.split('|'); return (
      <Box key={a} r={[10 + i * 9.4, 5, 90, 8.2]} c="gd-group"><b>{a}</b><small>{b}</small><span>›</span></Box>); })}
    <Tabs on="Library" />
  </>),
  daf: () => (<>
    <Head title="Library" />
    <Box r={[8, 5, 80, 3.4]} c="gd-row gd-soft">‹ Library › Talmud › <b>&nbsp;Yoma</b></Box>
    <Box r={[13, 5, 90, 2.6]} c="gd-soft gd-tiny">Daf (amud a / b)</Box>
    {Array.from({ length: 27 }, (_, i) => i + 2).map((d, i) => (
      <Box key={d} r={[17 + Math.floor(i / 3) * 7.8, 5 + (i % 3) * 30.5, 28, 6.4]} c={`gd-daf ${d === 10 ? 'gd-pick' : ''}`}><b>{d}</b><span>a</span><span>b</span></Box>
    ))}
    <Tabs on="Library" />
  </>),
  sefer: () => <Sefer />,
  line: () => (<Sefer><Tapped /><Row top={46} {...L3} /><Row top={58} {...L1} /><Row top={70} {...L2} /></Sefer>),
  star: () => (<Sefer><Tapped star />
    <Box r={[43.4, 6, 32, 4.6]} c="gd-chip gd-on">💡 Understand ▴</Box><Box r={[43.4, 40, 30, 4.6]} c="gd-chip">❓ Challenge ▾</Box>
    <Box r={[49.2, 6, 28, 4.6]} c="gd-chip">📚 Sources ▾</Box><Box r={[49.2, 36, 28, 4.6]} c="gd-chip">✍️ Practice ▾</Box>
    <Box r={[55.4, 6, 88, 25]} c="gd-panel" />
    {(['🫧 Simple', '💡 Explain', '🔁 Catch me up', '🧭 Sugya chart', '💬 Ask', '👥 Learn with me']).map((x, i) => <Box key={x} r={[57 + Math.floor(i / 2) * 7.4, 9 + (i % 2) * 42, 39, 5]} c="gd-chip">{x}</Box>)}
  </Sefer>),
  aa: () => (<>
    <Sefer />
    <Box r={[7.5, 12, 85, 54]} c="gd-panel">
      <b>The text</b>
      <div className="gd-soft gd-small">Hebrew size</div><div className="gd-row gd-between"><span className="gd-chip-s">A−</span><He>אבג</He><span className="gd-chip-s">A+</span></div>
      <div className="gd-soft gd-small">Show</div><span className="gd-chip-s">Hebrew + English</span> <span className="gd-chip-s">Hebrew only</span>
      <hr className="gd-hr" /><b>The English</b>
      <div className="gd-soft gd-small">Where it goes</div><span className="gd-chip-s">Under the line</span> <span className="gd-chip-s">By sentence</span> <span className="gd-chip-s">By phrase</span> <span className="gd-chip-s">Under each word</span>
      <hr className="gd-hr" /><b>Help on the lines</b>
      <div className="gd-soft gd-small">Meforshim and ✦ AI buttons</div><span className="gd-chip-s">When I tap a line</span> <span className="gd-chip-s">Always shown</span>
      <hr className="gd-hr" /><b>Quiet screens</b>
      <div className="gd-small">✨ Line by line · ⚡ One word at a time</div>
    </Box>
  </>),
  shnayim: () => (<>
    <Box r={[1.6, 5, 62, 6]} c="gd-row"><span><b><He>שנים מקרא ואחד תרגום</He></b><br /><small className="gd-soft">Vayechi · 47:28 ▾</small></span></Box>
    <Box r={[1.8, 74, 10, 5]} c="gd-circle gd-ghost">⚙</Box><Box r={[1.8, 87, 10, 5]} c="gd-circle gd-ghost">×</Box>
    <Box r={[11, 6, 88, 6]} c="gd-heline"><He>וַיְחִי יַעֲקֹב בְּאֶרֶץ מִצְרַיִם</He></Box>
    <Box r={[17.5, 6, 88, 5]} c="gd-right gd-soft"><He>תרגום · וַחֲיָא יַעֲקֹב בְּאַרְעָא דְמִצְרַיִם</He></Box>
    <Box r={[24, 6, 8, 4]} c="gd-chip gd-on">✓</Box><Box r={[24, 17, 10, 4]} c="gd-chip gd-ai">✦</Box><Box r={[24, 30, 36, 4]} c="gd-chip">🔤 Read &amp; translate</Box><Box r={[24, 76, 18, 4]} c="gd-chip">✎ Note</Box>
    <Box r={[33, 6, 88, 6]} c="gd-heline"><He>וַיִּקְרְבוּ יְמֵי יִשְׂרָאֵל לָמוּת</He></Box>
    <Box r={[39.5, 6, 88, 5]} c="gd-right gd-soft"><He>תרגום · וּקְרִיבוּ יוֹמֵי יִשְׂרָאֵל לִמְמָת</He></Box>
    <Box r={[92, 5, 16, 6]} c="gd-chip">−</Box><Box r={[92, 24, 52, 6]} c="gd-chip">▶ Auto-scroll · 5</Box><Box r={[92, 79, 16, 6]} c="gd-chip">+</Box>
  </>),
  call: () => (<Sefer live />),
  says: () => (<>
    <Sefer live />
    <Box r={[0, 0, 100, 100]} c="gd-dim" />
    <Box r={[36, 6, 88, 30]} c="gd-panel gd-says"><span>“Wait.”</span><span>“Say that again.”</span><span>“What does Rashi say?”</span><span>“Why does it ask that?”</span><span>“Go deeper.”</span><span>“Make a note: …”</span><span>“Skip the intro.”</span><span>“Go on.”</span></Box>
  </>),
  settings: () => (<>
    <Box r={[1.6, 3, 10, 5]} c="gd-row"><SandIcon name="back" size={18} /></Box><Box r={[1.6, 24, 52, 5]} c="gd-center"><b>Settings</b></Box>
    {(['The page|colors, fonts, sizes, layout', 'Learning style|how he learns with you', 'The AI|the ✦, language, depth, cost', 'Voice|which voice, speed, pauses', 'Your learning|notes, marks, goals', 'Focus help|for a distracted day', 'How I learn (your rules)|what to remember', 'Learning guide|this tour']).map((x, i) => { const [a, b] = x.split('|'); return (
      <Box key={a} r={[9 + i * 9.4, 5, 90, 8.4]} c="gd-group"><b>{a}</b><small>{b}</small><span>›</span></Box>); })}
    <Tabs />
  </>),
};

// ---------------------------------------------------------------- the steps
type Step = { chapter: string; screen: keyof typeof SCREENS; spot?: Rect; also?: Rect; title: string; text: ReactNode; round?: boolean }; // also: a second part kept lit (what the spot opens)
export const STEPS: Step[] = [
  { chapter: 'Start', screen: 'disclaimer', spot: [18, 6, 88, 42], title: 'Please read this first', text: <>This app is <b>not rabbinically approved</b>. <b>AI makes mistakes</b>: never rely on it for the correct understanding of the Gemara, the meforshim or any material, and never for halachic rulings; ask your rav. It is <b>never meant to take the place of a real chavrusa</b>, a rebbi or a shiur.</> },
  { chapter: 'Home', screen: 'home', spot: [47, 6, 88, 27], title: 'Back to your place', text: 'Home always has the place you were last learning. Continue opens it at your line.' },
  { chapter: 'Home', screen: 'start', spot: [55, 5, 90, 33], title: 'Hard to start?', text: '✨ Help me get started gives you a small way in, by how you feel today: a story of Chazal, a sharp question, or just five minutes.' },
  { chapter: 'Home', screen: 'home', spot: [92, 2, 96, 7], title: 'The four tabs', text: 'Home, the Library (every sefer), Recents (every place you opened, and your progress) and the Notebook (all your notes, by sefer).' },
  { chapter: 'Library', screen: 'library', spot: [10, 5, 90, 45.8], title: 'Choose what to learn', text: 'Today’s learning has Daf Yomi, Amud Yomi, the parsha and Shnayim Mikra. Below it, every sefer by shelf.' },
  { chapter: 'Library', screen: 'daf', spot: [32.6, 66, 28, 6.4], title: 'Choose the daf', text: 'Tap a or b for the amud. In Chumash you choose the parsha or the perek.' },
  { chapter: 'The sefer', screen: 'sefer', spot: [21, 6, 88, 10], title: 'Tap a line', text: 'What helps with that line opens right under it. Double-tap the text for full screen.' },
  { chapter: 'The sefer', screen: 'line', spot: [32, 6, 82, 4.2], title: 'Rashi, Tosafos, notes', text: 'Tap a meforesh to open it under the line. ✎ adds your own note; it goes to your Notebook under this place.' },
  { chapter: 'The sefer', screen: 'star', spot: [37.6, 6, 10, 4.2], also: [43.4, 6, 88, 37], title: 'The ✦ is the AI', text: <><b>Understand</b>: Simple, Explain, Learn with me. <b>Challenge</b>: a kashya, a chakira. <b>Sources</b>: meforshim, halacha. <b>Practice</b>: a bechina, review, Listen. Everything there is written by AI: check it inside.</> },
  { chapter: 'The sefer', screen: 'aa', spot: [1.6, 65, 10, 5], also: [7.5, 12, 85, 54], title: 'Aa: how the page looks', text: 'Sizes, where the English goes (under the line, by phrase, under each word), what shows on each line, and two quiet screens that show one line or one word at a time.' },
  { chapter: 'The sefer', screen: 'sefer', spot: [1.6, 76, 10, 5], title: 'The printed page', text: 'On a Gemara the open book shows the tzuras hadaf. In Tanach it shows a Mikraos Gedolos page.' },
  { chapter: 'The sefer', screen: 'sefer', spot: [84.6, 4, 40, 5], title: 'From amud to amud', text: 'The arrows go to the next and the previous amud. Or just keep scrolling: the next one comes by itself.' },
  { chapter: 'The sefer', screen: 'sefer', spot: [84.2, 69, 11.5, 5.6], round: true, title: 'Scroll by itself', text: 'Tap and choose a speed, and the text glides up on its own. Tap again to stop.' },
  { chapter: 'The sefer', screen: 'shnayim', spot: [24, 6, 88, 4], title: 'Shnayim Mikra', text: 'Library › Today’s learning. Each pasuk with its Targum. Check it off when you finish it; tap the place at the top to go to another aliyah, perek or parsha.' },
  { chapter: 'Out loud', screen: 'call', spot: [84.2, 84, 11.5, 5.6], round: true, title: 'Learn out loud', text: 'Tap the mic and your chavrusa starts reading at the line on your screen. Tap it again to end. On Home, the phone at the top starts a call too.' },
  { chapter: 'Out loud', screen: 'says', spot: [36, 6, 88, 30], title: 'Just say it', text: 'Talk the way you would across the table. Any words work. To hear the background before each piece, turn on Big picture first (Settings › Learning style).' },
  { chapter: 'Make it yours', screen: 'settings', spot: [9, 5, 90, 74.2], title: 'Settings', text: 'Everything can be changed. Tap the ⓘ beside any setting to see what it does. This guide is there too, whenever you want it.' },
  { chapter: 'Make it yours', screen: 'home', spot: [60, 11, 38, 4.8], title: 'That’s it', text: <>Tap Continue, or choose a sefer in the Library. And remember: <b>AI makes mistakes</b>, it is not rabbinically approved, and it never replaces a real chavrusa.</> },
];
const CHAPTERS = [...new Set(STEPS.map((s) => s.chapter))];

export const GUIDE_SEEN_KEY = 'chavrusa-guide-seen';
export function guideSeen(): boolean { try { return localStorage.getItem(GUIDE_SEEN_KEY) === '1'; } catch { return true; } }

// ---------------------------------------------------------------- the tour
// The screen is drawn as wide as the space allows, and a "camera" moves and zooms onto the part being explained,
// so the words on the drawn screen are as large as the real ones (or larger). Everything else is dimmed.
export default function Guide({ onClose, start = 0 }: { onClose: () => void; start?: number }) {
  const [i, setI] = useState(start);
  const step = STEPS[i];
  const Screen = SCREENS[step.screen];
  const view = useRef<HTMLDivElement>(null);
  const [vw, setVw] = useState(340), [vh, setVh] = useState(420);
  useEffect(() => { try { localStorage.setItem(GUIDE_SEEN_KEY, '1'); } catch { /* optional */ } }, []);
  useEffect(() => {
    const el = view.current;
    if (!el) return;
    const ro = new ResizeObserver(() => { setVw(el.clientWidth); setVh(el.clientHeight); });
    ro.observe(el); setVw(el.clientWidth); setVh(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  const go = (n: number) => setI(Math.max(0, Math.min(STEPS.length - 1, n)));
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') go(i + 1); if (e.key === 'ArrowLeft') go(i - 1); if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const touch = useRef<number | null>(null);

  // The drawn screen: a phone's shape, as wide as the view (at most 440 px).
  const w = Math.min(vw, 440), h = w * 2.05;
  const px = (r: Rect) => ({ x: (r[1] / 100) * w, y: (r[0] / 100) * h, w: (r[2] / 100) * w, h: (r[3] / 100) * h });
  const spot = step.spot ? px(step.spot) : null;
  const also = step.also ? px(step.also) : null;
  // What the camera frames: the part, and what it opens.
  const f = spot ? (also ? { x: Math.min(spot.x, also.x), y: Math.min(spot.y, also.y), x2: Math.max(spot.x + spot.w, also.x + also.w), y2: Math.max(spot.y + spot.h, also.y + also.h) } : { x: spot.x, y: spot.y, x2: spot.x + spot.w, y2: spot.y + spot.h }) : { x: 0, y: 0, x2: w, y2: h };
  const fitZ = Math.min(vw / w, vh / h);
  const z = Math.max(fitZ, Math.min(2.2, (vw * 0.94) / (f.x2 - f.x + 24), (vh * 0.86) / (f.y2 - f.y + 24)));
  const place = (view: number, size: number, c: number) => (size <= view ? (view - size) / 2 : Math.min(0, Math.max(view - size, view / 2 - c)));
  const tx = place(vw, w * z, ((f.x + f.x2) / 2) * z), ty = place(vh, h * z, ((f.y + f.y2) / 2) * z);

  return (
    <div className="gd" role="dialog" aria-modal="true" aria-label="How to use the app"
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { const s = touch.current; touch.current = null; if (s === null) return; const d = e.changedTouches[0].clientX - s; if (Math.abs(d) > 60) go(i + (d < 0 ? 1 : -1)); }}>
      <div className="gd-top">
        <div className="gd-chapters">{CHAPTERS.map((c) => <button key={c} ref={c === step.chapter ? (el) => { const row = el?.parentElement; if (el && row) row.scrollLeft = el.offsetLeft - row.offsetLeft - 40; } : undefined} className={c === step.chapter ? 'on' : ''} onClick={() => go(STEPS.findIndex((s) => s.chapter === c))}>{c}</button>)}</div>
        <button className="gd-x" onClick={onClose} aria-label="Close">×</button>
      </div>
      <div className="gd-view" ref={view}>
        <div className="gd-cam" style={{ width: w, height: h, transform: `translate(${tx}px, ${ty}px) scale(${z})`, '--u': `${w / 100}px` } as CSSProperties}>
          <div className="gd-screen" key={step.screen}><Screen /></div>
          {spot && (
            // The dimming, with a hole for the part explained (and for what it opens, when there is one).
            <svg className="gd-dimmer" width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
              <defs><mask id="gd-holes"><rect width={w} height={h} fill="#fff" />
                {step.round ? <ellipse cx={spot.x + spot.w / 2} cy={spot.y + spot.h / 2} rx={spot.w / 2 + 4} ry={spot.h / 2 + 4} fill="#000" /> : <rect x={spot.x - 4} y={spot.y - 4} width={spot.w + 8} height={spot.h + 8} rx={6} fill="#000" />}
                {also && <rect x={also.x - 3} y={also.y - 3} width={also.w + 6} height={also.h + 6} rx={6} fill="#000" />}
              </mask></defs>
              <rect width={w} height={h} fill="rgba(0,0,0,.55)" mask="url(#gd-holes)" />
            </svg>
          )}
          {spot && <div className={`gd-spot ${step.round ? 'round' : ''}`} style={{ left: spot.x - 4, top: spot.y - 4, width: spot.w + 8, height: spot.h + 8 }} />}
          {also && <div className="gd-spot gd-also" style={{ left: also.x - 3, top: also.y - 3, width: also.w + 6, height: also.h + 6 }} />}
        </div>
      </div>
      <div className="gd-card" key={`c${i}`}>
        <div className="gd-count"><b>{i + 1}</b> of {STEPS.length} · {step.chapter}</div>
        <h2>{step.title}</h2>
        <div className="gd-text">{step.text}</div>
        <div className="gd-nav">
          <button className="btn ghost" onClick={() => go(i - 1)} disabled={i === 0}>‹ Back</button>
          {i < STEPS.length - 1
            ? <button className="btn primary" onClick={() => go(i + 1)}>Next ›</button>
            : <button className="btn primary" onClick={onClose}>Start learning</button>}
        </div>
      </div>
    </div>
  );
}
