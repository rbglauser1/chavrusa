'use client';
// Dec 1: the meforshim and the ✦ AI buttons are now one choice, near the top: always shown, or on the line he taps.
// Nov 23: the "Aa" button beside ⋯ in the sefer's header: the reading options he reaches for most, one tap away, without
// going into Settings: Hebrew and English or Hebrew only, how the English is laid out (under the line, sentence by
// sentence, phrase by phrase), under each piece the full English or only the translation, the translation in bold,
// nikud, and the size of the Hebrew and the English. Nov 24: the meforshim (tap a line / under every line) and the
// ✦ AI buttons on the lines (every line / the line I tap / off). "All settings" for the rest.
import { useEffect, useRef } from 'react';
import { isSefariaLook, sefariaLook, type Settings, SIZE_RANGE } from '@/lib/config';

type Opt<T extends string> = [T, string][];
function Row<T extends string>({ label, value, options, onPick }: { label: string; value: T; options: Opt<T>; onPick: (v: T) => void }) {
  return (
    <div className="ql-row">
      <span className="ql-label">{label}</span>
      <div className="ql-seg" role="radiogroup" aria-label={label}>
        {options.map(([v, name]) => (
          <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onPick(v)}>{name}</button>
        ))}
      </div>
    </div>
  );
}
function Size({ label, value, min, max, onSet, sample, he }: { label: string; value: number; min: number; max: number; onSet: (v: number) => void; sample: string; he?: boolean }) {
  return (
    <div className="ql-row ql-size">
      <span className="ql-label">{label}</span>
      <div className="ql-steps">
        <button onClick={() => onSet(Math.max(min, value - 2))} disabled={value <= min} aria-label={`${label} smaller`}>A−</button>
        <span className={he ? 'he' : ''} style={{ fontSize: Math.min(value, 30) }} dir={he ? 'rtl' : 'ltr'}>{sample}</span>
        <button onClick={() => onSet(Math.min(max, value + 2))} disabled={value >= max} aria-label={`${label} bigger`}>A+</button>
      </div>
    </div>
  );
}

export default function QuickLook({ settings: s, onSet, onAll, onClose }: { settings: Settings; onSet: (p: Partial<Settings>) => void; onAll: () => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const away = (e: Event) => { if (box.current && !box.current.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('.ql-btn')) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', away, true); window.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key); };
  }, [onClose]);
  const en = s.seferEnglish !== false;
  const layout = s.interlinear ? (s.ilBy === 'sentence' ? 'sentence' : 'phrase') : 'line';
  return (
    <div ref={box} className="ql" role="dialog" aria-label="Reading options">
      {/* Dec 20: the two focus ways of reading, right here (they were only in a line's ✦ menu, hard to find). */}
      <div className="ql-modes">
        <button onClick={() => { window.dispatchEvent(new Event('chavrusa-reveal')); onClose(); }}><b>✨ Line by line</b><small>A quiet screen: the line falls in word by word, then its English</small></button>
        <button onClick={() => { window.dispatchEvent(new Event('chavrusa-flash')); onClose(); }}><b>⚡ One word at a time</b><small>A quiet screen: one big word, its meaning, the next word</small></button>
      </div>
      <button className={`ql-sefaria ${isSefariaLook(s) ? 'on' : ''}`} onClick={() => onSet(sefariaLook(s))}>{isSefariaLook(s) ? '✓ Sefaria look' : 'Make it look like Sefaria'}<small>Taamey Frank · Garamond 18 · bold translation</small></button>
      <Row label="Show" value={en ? 'both' : 'he'} options={[['both', 'Hebrew + English'], ['he', 'Hebrew only']]} onPick={(v) => onSet({ seferEnglish: v === 'both' })} />
      {/* Dec 1: one choice for both: the meforshim and the ✦ AI help (its four headings, Understand, Challenge, Sources,
          Practice, shown without the ✦) under every line, or only on the line he taps, behind the ✦
          (Off for the AI buttons stays in All settings → Learning style) */}
      <Row label="Meforshim and ✦ AI buttons" value={s.autoComms && (s.lineAi ?? 'all') === 'all' && s.sayMenu === 'open' ? 'all' : !s.autoComms && s.lineAi === 'tap' && s.sayMenu !== 'open' ? 'tap' : ('' as 'all')}
        options={[['all', 'Always shown'], ['tap', 'When I tap a line']]} onPick={(v) => onSet(v === 'all' ? { autoComms: true, lineAi: 'all', sayMenu: 'open' } : { autoComms: false, lineAi: 'tap', sayMenu: 'tap' })} />
      <Row label="Where 💡 Explain opens" value={s.explainAt ?? 'inline'} options={[['inline', 'Under the line'], ['bubble', 'In a bubble'], ['sheet', 'From the bottom']]} onPick={(v) => onSet({ explainAt: v as 'inline' | 'sheet' | 'bubble' })} />
      <Row label="✦ Intro before each line" value={s.lineIntro !== false ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onPick={(v) => onSet({ lineIntro: v === 'on' })} />
      <Row label="English matched to each line" value={s.enFix ? 'ai' : 'off'} options={[['off', 'As Sefaria has it'], ['ai', 'AI fixes it']]} onPick={(v) => onSet({ enFix: v === 'ai' })} />
      <Row label="English under each Hebrew word" value={s.underWord ?? 'off'} options={[['off', 'Off'], ['word', 'Word by word'], ['phrase', 'Phrase by phrase']]} onPick={(v) => onSet({ underWord: v as 'off' | 'word' | 'phrase' })} />
      {s.underWord && s.underWord !== 'off' && <Row label="Whose English" value={s.underSrc ?? 'ai'} options={[['ai', 'AI, each word'], ['sefaria', 'Steinsaltz, by phrase']]} onPick={(v) => onSet({ underSrc: v as 'ai' | 'sefaria' })} />}
      {typeof document !== 'undefined' && document.documentElement.dataset.kind === 'mishnah' && <>
      <Row label="Bartenura in its place" value={s.bartInPlace ?? 'off'} options={[['off', 'Off'], ['shown', 'Always'], ['button', 'Button']]} onPick={(v) => onSet({ bartInPlace: v as 'off' | 'shown' | 'button' })} />
      {s.bartInPlace && s.bartInPlace !== 'off' && <Row label="Bartenura as" value={s.bartInPlaceAs ?? 'inline'} options={[['inline', 'In the text'], ['bubble', 'Bubble']]} onPick={(v) => onSet({ bartInPlaceAs: v as 'bubble' | 'inline' })} />}
      </>}
      {en && (
        <>
          <Row label="English" value={layout} options={[['line', 'Under the line'], ['sentence', 'By sentence'], ['phrase', 'By phrase']]}
            onPick={(v) => onSet(v === 'line' ? { interlinear: false } : { interlinear: true, ilBy: v as 'phrase' | 'sentence' })} />
          {s.interlinear && (
            <Row label={`Under each ${layout === 'sentence' ? 'sentence' : 'phrase'}`} value={s.ilEn ?? (s.enMark === 'only' ? 'only' : 'full')}
              options={[['full', 'Full English'], ['only', 'Translation only']]} onPick={(v) => onSet({ ilEn: v as 'full' | 'only' })} />
          )}
          {layout === 'phrase' && <Row label="Lined up by" value={s.ilAiAll ? 'ai' : 'free'} options={[['free', 'Free'], ['ai', 'AI (more exact)']]} onPick={(v) => onSet({ ilAiAll: v === 'ai' })} />}
          {layout === 'phrase' && <Row label="Phrases" value={s.phCenter ? 'center' : 'side'} options={[['side', 'As they run'], ['center', 'Centered']]} onPick={(v) => onSet({ phCenter: v === 'center' })} />}
          <Row label="Side by side (as on Sefaria)" value={s.sbs ? 'on' : 'off'} options={[['off', 'Off'], ['on', 'On']]} onPick={(v) => onSet({ sbs: v === 'on' })} />
          <Row label="Translation" value={s.enBold === false ? 'off' : 'on'} options={[['on', 'Bold'], ['off', 'Not bold']]} onPick={(v) => onSet({ enBold: v === 'on' })} />
        </>
      )}
      {(s.lineAi ?? 'all') !== 'off' && <Row label="✦ button at the end of each line (In my words, Pshat, chart, Go deeper)" value={s.sayIt === false ? 'off' : 'on'} options={[['on', 'On'], ['off', 'Off']]} onPick={(v) => onSet({ sayIt: v === 'on' })} />}
      <Row label="Color the give and take ✦ AI" value={s.flowColors ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onPick={(v) => onSet({ flowColors: v === 'on' })} />
      <Row label="Nikud" value={s.nikud ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onPick={(v) => onSet({ nikud: v === 'on' })} />
      <Size label="Hebrew size" value={s.heSize} min={SIZE_RANGE.he[0]} max={SIZE_RANGE.he[1]} onSet={(v) => onSet({ heSize: v })} sample="אבג" he />
      {en && <Size label="English size" value={s.enSize} min={SIZE_RANGE.en[0]} max={SIZE_RANGE.en[1]} onSet={(v) => onSet({ enSize: v })} sample="Abc" />}
      <Size label="AI text size (✦ In my words, notes, answers)" value={s.aiSize ?? Math.max(17, s.enSize)} min={SIZE_RANGE.ai[0]} max={SIZE_RANGE.ai[1]} onSet={(v) => onSet({ aiSize: v })} sample="✦ Abc" />
      <button className="ql-all" onClick={() => { onClose(); onAll(); }}>All settings ›</button>
    </div>
  );
}
