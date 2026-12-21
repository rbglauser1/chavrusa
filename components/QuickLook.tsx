'use client';
// Dec 1: the meforshim and the ✦ AI buttons are now one choice, near the top: always shown, or on the line he taps.
// Nov 23: the "Aa" button beside ⋯ in the sefer's header: the reading options he reaches for most, one tap away, without
// going into Settings: Hebrew and English or Hebrew only, how the English is laid out (under the line, sentence by
// sentence, phrase by phrase), under each piece the full English or only the translation, the translation in bold,
// nikud, and the size of the Hebrew and the English. Nov 24: the meforshim (tap a line / under every line) and the
// ✦ AI buttons on the lines (every line / the line I tap / off). "All settings" for the rest.
import { useEffect, useRef } from 'react';
import { EN_LAYOUTS, enLayoutOf, isSefariaLook, sefariaLook, setEnLayout, type Settings, SIZE_RANGE } from '@/lib/config';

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
  const layout = enLayoutOf(s);
  const onOff: Opt<'off' | 'on'> = [['off', 'Off'], ['on', 'On']];
  const kind = typeof document !== 'undefined' ? document.documentElement.dataset.kind : undefined;
  // Dec 21: in the order one reaches for them, under four headings: the text (sizes first: that's what "Aa" says), where
  // the English goes (one choice, not three switches), help on the lines, and the two quiet screens.
  return (
    <div ref={box} className="ql" role="dialog" aria-label="Reading options">
      <h3 className="ql-h">The text</h3>
      <Size label="Hebrew size" value={s.heSize} min={SIZE_RANGE.he[0]} max={SIZE_RANGE.he[1]} onSet={(v) => onSet({ heSize: v })} sample="אבג" he />
      {en && <Size label="English size" value={s.enSize} min={SIZE_RANGE.en[0]} max={SIZE_RANGE.en[1]} onSet={(v) => onSet({ enSize: v })} sample="Abc" />}
      <Row label="Show" value={en ? 'both' : 'he'} options={[['both', 'Hebrew + English'], ['he', 'Hebrew only']]} onPick={(v) => onSet({ seferEnglish: v === 'both' })} />
      <Row label="Nikud" value={s.nikud ? 'on' : 'off'} options={onOff} onPick={(v) => onSet({ nikud: v === 'on' })} />
      <button className={`ql-sefaria ${isSefariaLook(s) ? 'on' : ''}`} onClick={() => onSet(sefariaLook(s))}>{isSefariaLook(s) ? '✓ Sefaria look' : 'Make it look like Sefaria'}<small>Sefaria’s fonts and sizes, bold translation</small></button>

      {en && <>
        <h3 className="ql-h">The English</h3>
        <Row label="Where it goes" value={layout} options={EN_LAYOUTS} onPick={(v) => onSet(setEnLayout(v))} />
        {layout === 'under' && <>
          <Row label="Under each" value={s.underWord === 'phrase' ? 'phrase' : 'word'} options={[['word', 'Word'], ['phrase', 'Phrase']]} onPick={(v) => onSet({ underWord: v as 'word' | 'phrase' })} />
          <Row label="Whose English" value={s.underSrc ?? 'ai'} options={[['ai', 'AI'], ['sefaria', 'Steinsaltz, by phrase']]} onPick={(v) => onSet({ underSrc: v as 'ai' | 'sefaria' })} />
        </>}
        {(layout === 'sentence' || layout === 'phrase') && (
          <Row label={`Under each ${layout}`} value={s.ilEn ?? (s.enMark === 'only' ? 'only' : 'full')}
            options={[['full', 'Full English'], ['only', 'Translation only']]} onPick={(v) => onSet({ ilEn: v as 'full' | 'only' })} />
        )}
        {layout === 'phrase' && <Row label="Lined up by" value={s.ilAiAll ? 'ai' : 'free'} options={[['free', 'Free'], ['ai', 'AI (more exact)']]} onPick={(v) => onSet({ ilAiAll: v === 'ai' })} />}
        {layout === 'phrase' && <Row label="Phrases" value={s.phCenter ? 'center' : 'side'} options={[['side', 'As they run'], ['center', 'Centered']]} onPick={(v) => onSet({ phCenter: v === 'center' })} />}
        {layout !== 'under' && <>
          <Row label="Side by side with the Hebrew" value={s.sbs ? 'on' : 'off'} options={onOff} onPick={(v) => onSet({ sbs: v === 'on' })} />
          <Row label="Bold translation" value={s.enBold === false ? 'off' : 'on'} options={onOff} onPick={(v) => onSet({ enBold: v === 'on' })} />
          <Row label="Matched to the right line" value={s.enFix ? 'ai' : 'off'} options={[['off', 'As Sefaria has it'], ['ai', 'AI fixes it']]} onPick={(v) => onSet({ enFix: v === 'ai' })} />
        </>}
      </>}

      <h3 className="ql-h">Help on the lines</h3>
      {/* Dec 1: one choice for both: the meforshim and the ✦ AI help (its four headings, Understand, Challenge, Sources,
          Practice, shown without the ✦) under every line, or only on the line he taps, behind the ✦. (Taking the ✦ away
          altogether is in All settings → The AI → The ✦ and its tools.) */}
      <Row label="Meforshim and ✦ AI buttons" value={s.autoComms && (s.lineAi ?? 'all') === 'all' && s.sayMenu === 'open' ? 'all' : !s.autoComms && s.lineAi === 'tap' && s.sayMenu !== 'open' ? 'tap' : ('' as 'all')}
        options={[['tap', 'When I tap a line'], ['all', 'Always shown']]} onPick={(v) => onSet(v === 'all' ? { autoComms: true, lineAi: 'all', sayMenu: 'open', sayIt: true } : { autoComms: false, lineAi: 'tap', sayMenu: 'tap', sayIt: true })} />
      <Row label="💡 Explain opens" value={s.explainAt ?? 'inline'} options={[['inline', 'Under the line'], ['bubble', 'Bubble'], ['sheet', 'From below']]} onPick={(v) => onSet({ explainAt: v as 'inline' | 'sheet' | 'bubble' })} />
      <Row label="✦ Intro before each line" value={s.lineIntro !== false ? 'on' : 'off'} options={onOff} onPick={(v) => onSet({ lineIntro: v === 'on' })} />
      <Row label="✦ Color the give and take" value={s.flowColors ? 'on' : 'off'} options={onOff} onPick={(v) => onSet({ flowColors: v === 'on' })} />
      {kind === 'mishnah' && <>
        <Row label="Bartenura in its place" value={s.bartInPlace ?? 'off'} options={[['off', 'Off'], ['shown', 'Always'], ['button', 'Button']]} onPick={(v) => onSet({ bartInPlace: v as 'off' | 'shown' | 'button' })} />
        {s.bartInPlace && s.bartInPlace !== 'off' && <Row label="Bartenura as" value={s.bartInPlaceAs ?? 'inline'} options={[['inline', 'In the text'], ['bubble', 'Bubble']]} onPick={(v) => onSet({ bartInPlaceAs: v as 'bubble' | 'inline' })} />}
      </>}
      <Size label="Size of what the AI writes" value={s.aiSize ?? Math.max(17, s.enSize)} min={SIZE_RANGE.ai[0]} max={SIZE_RANGE.ai[1]} onSet={(v) => onSet({ aiSize: v })} sample="✦ Abc" />

      <h3 className="ql-h">Quiet screens</h3>
      <div className="ql-modes">
        <button onClick={() => { window.dispatchEvent(new Event('chavrusa-reveal')); onClose(); }}><b>✨ Line by line</b><small>The line falls in word by word, then its English</small></button>
        <button onClick={() => { window.dispatchEvent(new Event('chavrusa-flash')); onClose(); }}><b>⚡ One word at a time</b><small>One big word, its meaning, the next word</small></button>
      </div>
      <button className="ql-all" onClick={() => { onClose(); onAll(); }}>All settings ›</button>
    </div>
  );
}
