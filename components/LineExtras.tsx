'use client';
import Thinking from './Thinking';
// Under a line in the Sefer, next to its meforshim (Settings → Extras):
//   Go deeper (in 💡 Explain): the line with the meforshim and sources that matter for it (Opus, once per line, kept).
//   Sources: what Sefaria links to this line (halacha, parallels, Midrash, verses, machshava), each opening right here
//            in Hebrew and English. No AI.
import { useEffect, useState } from 'react';
import { LinkRow, RefText, type Linked } from './RefText';
import NoteAdd from './NoteAdd';

// "Yoma 6a:3" → ["Yoma 6a", 3]
const split = (lineRef: string): [string, number] => { const m = lineRef.match(/^(.*?):(\d+)$/); return m ? [m[1], Number(m[2])] : [lineRef, 1]; };

// A paragraph with its sources: each ⟦reference⟧ the AI read becomes a small tappable chip that opens the source right
// there (Hebrew and English). A reference it didn't really open is shown as plain words.
export function WithSources({ text, sources, pClass = 'lx-p' }: { text: string; sources: string[]; pClass?: string }) {
  const [openRef, setOpenRef] = useState<string | null>(null);
  const short = (r: string) => r.replace(/^Mishneh Torah, /, 'Rambam, ').replace(/^Shulchan Arukh/, 'Shulchan Aruch').replace(/^Tosafot on /, 'Tosafos on ');
  return (
    <>
      {text.split(/\n\s*\n/).map((para, i) => {
        const bits = para.replace(/\(\s*(⟦[^⟧]+⟧)\s*\)/g, '$1').split(/(⟦[^⟧]+⟧)/); // "Tosafos (⟦…⟧) asks" → "Tosafos [chip] asks"
        const here = bits.filter((b) => b.startsWith('⟦')).map((b) => b.slice(1, -1).trim()).filter((r) => sources.includes(r));
        return (
          <div key={i}>
            <p className={`${pClass}${/^[\s"'(]*[\u0590-\u05FF]/.test(para) ? ' he-p' : ''}`} dir="auto">{bits.map((b, k) => {
              if (!b.startsWith('⟦')) return <span key={k}>{b}</span>;
              const r = b.slice(1, -1).trim();
              if (!sources.includes(r)) return null;
              return <button key={k} className={`lx-src ${openRef === r ? 'on' : ''}`} onClick={() => setOpenRef(openRef === r ? null : r)}>{short(r)}</button>;
            })}</p>
            {openRef && here.includes(openRef) && (
              <div className="lx-src-box">
                <div className="lx-src-head"><span>📖 The source: {short(openRef)} <small>(from Sefaria)</small></span><button className="lx-src-x" onClick={() => setOpenRef(null)} aria-label="Close the source">✕</button></div>
                <RefText refs={[openRef]} />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}

// Dec 22: Go deeper, at the end of 💡 Explain (it was the "Full depth" box under a line): what the line says and where it
// stands, with Tosafos and the other sources that matter for it, each one tappable. Made once per line and kept.
export function GoDeeper({ lineRef, onClose, onText }: { lineRef: string; onClose: () => void; onText?: (t: string) => void }) {
  const [data, setData] = useState<{ text: string; sources: string[] } | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let gone = false;
    setData(null); setErr('');
    fetch(`/api/explain?ref=${encodeURIComponent(lineRef)}`).then((r) => r.json())
      .then((d) => {
        if (gone) return;
        if (!d.text) { setErr(d.error || 'It couldn’t go deeper just now.'); return; }
        setData({ text: d.text, sources: Array.isArray(d.sources) ? d.sources : [] });
        onText?.(String(d.text).replace(/⟦[^⟧]+⟧/g, ''));
      })
      .catch(() => { if (!gone) setErr('It couldn’t go deeper just now.'); });
    return () => { gone = true; };
  }, [lineRef, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  const text = data?.text;
  return (
    <div className="sayit-ex go-deeper" onClick={(e) => e.stopPropagation()}>
      <button type="button" className="sayit-ex-x" onClick={onClose} aria-label="Close Go deeper">×</button>
      <span className="sayit-ex-label">Go deeper</span>
      {data ? <WithSources text={data.text} sources={data.sources} />
        : err ? <div className="muted">{err} <button className="linklike" onClick={() => setTick((n) => n + 1)}>Try again</button></div>
        : <div className="muted"><span className="wait-dots"><span /><span /><span /></span><Thinking /></div>}
      {text && <div className="ai-note left">Written by AI · AI makes mistakes{data.sources.length ? ' · tap a source to check it inside' : ''} <NoteAdd refText={split(lineRef)[0]} n={split(lineRef)[1]} on="the explanation" quote={text.replace(/⟦[^⟧]+⟧/g, '').slice(0, 140)} label="✎" /></div>}
    </div>
  );
}

export type Groups = { halacha: Linked[]; parallels: Linked[]; midrash: Linked[]; verses: Linked[]; thought: Linked[] };
export const sourcesCount = (g?: Groups) => (g ? g.halacha.length + g.parallels.length + g.midrash.length + g.verses.length + g.thought.length : 0);

// "Ideas from these sources": 2 to 4 points the AI draws only from the seforim linked to the line, each naming them;
// tap a source to read it right there (Opus, once per line, kept: app/api/ideas).
function Ideas({ lineRef, titles }: { lineRef: string; titles: Record<string, string> }) {
  const [points, setPoints] = useState<{ text: string; refs: string[] }[] | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const [openRef, setOpenRef] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    setPoints(null); setErr('');
    fetch(`/api/ideas?ref=${encodeURIComponent(lineRef)}`).then((r) => r.json())
      .then((d) => { if (!gone) { if (d.points?.length) setPoints(d.points); else setErr(d.error ? 'The ideas couldn’t be made just now.' : 'Nothing to add from these sources.'); } })
      .catch(() => { if (!gone) setErr('The ideas couldn’t be made just now.'); });
    return () => { gone = true; };
  }, [lineRef, tick]);
  if (err) return <div className="muted lx-ideas">{err} {err.includes('just now') && <button className="linklike" onClick={() => setTick((n) => n + 1)}>Try again</button>}</div>;
  if (!points) return <div className="muted lx-ideas"><span className="wait-dots"><span /><span /><span /></span><Thinking /></div>;
  return (
    <div className="lx-ideas">
      {points.map((p, i) => (
        <div key={i} className="lx-idea">
          <p className="lx-p">{p.text}</p>
          <div className="smap-tags lx-refs">
            {p.refs.map((r) => <button key={r} className={openRef === `${i}|${r}` ? 'on' : ''} onClick={() => setOpenRef(openRef === `${i}|${r}` ? null : `${i}|${r}`)}>{titles[r] ?? r}</button>)}
          </div>
          {openRef?.startsWith(`${i}|`) && <RefText refs={[openRef.slice(openRef.indexOf('|') + 1)]} />}
        </div>
      ))}
    </div>
  );
}

/** Whether a line has seforim the AI can draw ideas from (halacha, Midrash, machshava, the same in Shas). */
export const hasIdeas = (g?: Groups) => !!g && g.halacha.length + g.thought.length + g.midrash.length + g.parallels.length > 0;

// The Ideas box under a line (its own button, next to Explain and Sources).
export function IdeasBox({ groups, lineRef, onClose }: { groups: Groups; lineRef: string; onClose: () => void }) {
  const titles = Object.fromEntries(Object.values(groups).flat().map((x) => [x.ref, x.title]));
  return (
    <div className="comm line-x" onClick={(e) => e.stopPropagation()}>
      <div className="comm-title">✦ Ideas from the sources<NoteAdd refText={split(lineRef)[0]} n={split(lineRef)[1]} on="the ideas" label="✎" /><button className="comm-x" aria-label="Close the ideas" onClick={onClose}>✕</button></div>
      <div className="ai-note left">Drawn by AI from the sources linked to this line · AI makes mistakes · check them inside</div>
      <Ideas lineRef={lineRef} titles={titles} />
    </div>
  );
}

export function SourcesBox({ groups, tanakh, onOpen, onClose }: { groups: Groups; tanakh: boolean; onOpen?: (ref: string) => void; onClose: () => void }) {
  const parts: [keyof Groups, string][] = [
    ['halacha', 'Halacha'],
    ['parallels', tanakh ? 'Gemara and Mishnah on this pasuk' : 'The same in Shas'],
    ['midrash', 'Midrash'],
    ['verses', tanakh ? 'Related pesukim' : 'Verses quoted'],
    ['thought', 'Machshava, Mussar, Chassidus'],
  ];
  return (
    <div className="comm line-x" onClick={(e) => e.stopPropagation()}>
      <div className="comm-title">Sources<button className="comm-x" aria-label="Close the sources" onClick={onClose}>✕</button></div>
      {parts.filter(([k]) => groups[k].length).map(([k, label]) => (
        <div key={k} className="smap-links">
          <span className="smap-label">{label}</span>
          <ul>{groups[k].map((x) => <LinkRow key={x.ref} x={x} onOpen={onOpen} />)}</ul>
        </div>
      ))}
    </div>
  );
}
