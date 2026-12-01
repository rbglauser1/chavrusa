'use client';
// The sugya map (Settings → Extras), all in English: the big picture of the amud or perek, then each topic with its
// intro, the background it needs, its steps as a timeline, and where it ends up. Tap a step (or a topic) to go to its line.
// Beside the AI's outline, straight from Sefaria (no AI): the meforshim on each step (tap one: it opens under its line),
// and under each topic where the halacha is ruled and the pesukim it quotes (tap one: its words open right here).
import Thinking from './Thinking';
import { useSwipeDown } from '@/lib/swipeDown';
import { Bullets, GoodToKnow } from './Bullets';
import { useEffect, useState } from 'react';
import { BeganBlock, chartScript, type ChartBegan } from './SugyaChart';
import ReadOut from './ReadOut';
import { LinkRow, RefText } from './RefText';
import NoteAdd from './NoteAdd';

type Linked = { line: number; title: string; ref: string };
type Comm = { title: string; refs: string[] };
type Links = { halacha: Linked[]; verses: Linked[]; comm: Record<string, Comm[]> };
const NICE: Record<string, string> = { Tosafot: 'Tosafos', 'Tosafot Yom Tov': 'Tosfos Yom Tov', 'Rabbeinu Bahya': 'Rabbeinu Bachya' };
const FIRST = ['Rashi', 'Tosafot', 'Bartenura', 'Onkelos', 'Ramban', 'Rashbam', 'Ibn Ezra', 'Sforno', 'Tosafot Yom Tov', 'Rashba', 'Ritva', 'Ran', 'Maharsha'];
const rank = (t: string) => { const k = FIRST.indexOf(t); return k < 0 ? 99 : k; };
// A step's label reads as the flow of the text: "The Gemara asks", "Rav Pappa answers", "Proof".
const VERB: Record<string, string> = { Question: 'asks', Answer: 'answers', Proof: 'brings a proof', Rejection: 'pushes it off', Statement: 'says', Opinion: 'holds', Reason: 'explains', Speech: 'speaks', Prayer: 'prays' };
const labelOf = (s: { kind: string; who: string }) => (s.who && VERB[s.kind] ? `${s.who} ${VERB[s.kind]}` : `${s.kind}${s.who ? ` · ${s.who}` : ''}`);

type Step = { line: number; kind: string; who: string; summary: string };
type Dispute = { question: string; line: number; halacha: string; sides: { who: string; holds: string; reason: string; source: string }[] };
type Topic = { title: string; line: number; intro: string; background: string[]; steps: Step[]; takeaway: string };

export default function SugyaMap({ refText, title = 'Sugya map', here, onGo, onClose, onComm, onOpen }: {
  refText: string; title?: string; here?: number; onGo: (line: number) => void; onClose: () => void;
  onComm?: (line: number, c: Comm) => void; // open a meforesh under its line
  onOpen?: (ref: string) => void;           // open a halacha or a pasuk in the Sefer
}) {
  const [links, setLinks] = useState<Links | null>(null);
  useEffect(() => {
    let gone = false;
    setLinks(null);
    fetch(`/api/map/links?ref=${encodeURIComponent(refText)}`).then((r) => r.json()).then((d) => { if (!gone) setLinks({ halacha: d.halacha ?? [], verses: d.verses ?? [], comm: d.comm ?? {} }); }).catch(() => {});
    return () => { gone = true; };
  }, [refText]);
  const [data, setData] = useState<{ overview: string; topics: Topic[]; model?: string; usd?: number; began?: ChartBegan } | null>(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let gone = false;
    setData(null); setErr('');
    fetch(`/api/map?ref=${encodeURIComponent(refText)}`).then((r) => r.json()).then((d) => {
      if (gone) return;
      const topics: Topic[] = d.topics?.length ? d.topics : d.steps?.length ? [{ title: '', line: d.steps[0].line, intro: '', background: [], steps: d.steps, takeaway: '' }] : [];
      if (topics.length) setData({ overview: d.overview ?? '', topics, model: d.model, usd: d.usd, began: d.began ?? null }); else setErr(d.error ? 'The map couldn’t be made just now.' : 'No map for this text.');
    }).catch(() => { if (!gone) setErr('The map couldn’t be made just now.'); });
    return () => { gone = true; };
  }, [refText, tick]);
  // The step we're in: the last one starting at or before the line we're on.
  const all = data ? data.topics.flatMap((t) => t.steps) : [];
  const atStep = here ? all.reduce<Step | null>((k, s) => (s.line <= here ? s : k), null) : null;
  const go = (line: number) => { onGo(line); onClose(); };
  // Where each step and topic ends: just before the next one begins.
  const starts = [...new Set(all.map((x) => x.line))].sort((a, b) => a - b);
  const endOf = (line: number) => { const nx = starts.find((x) => x > line); return nx ? nx - 1 : Infinity; };
  const topicStart = (t: Topic) => Math.min(t.line, ...t.steps.map((x) => x.line));
  const topicEnd = (ti: number) => { const nx = data?.topics[ti + 1]; return nx ? topicStart(nx) - 1 : Infinity; };
  // The meforshim on a step: each one once, at the first line of the step it is on; the usual ones first.
  const commsOn = (from: number, to: number) => {
    if (!links) return [];
    const got = new Map<string, { line: number; c: Comm }>();
    for (const [n, list] of Object.entries(links.comm)) {
      const ln = Number(n);
      if (ln < from || ln > to) continue;
      for (const c of list) { const had = got.get(c.title); if (!had || ln < had.line) got.set(c.title, { line: ln, c }); }
    }
    return [...got.values()].sort((a, b) => rank(a.c.title) - rank(b.c.title) || a.c.title.localeCompare(b.c.title));
  };
  // "Who holds what": each machlokes of the amud as a table, made when first tapped and then kept (app/api/map/views).
  const [views, setViews] = useState<{ disputes: Dispute[] } | 'loading' | 'failed' | null>(null);
  useEffect(() => { setViews(null); }, [refText]);
  const loadViews = () => {
    setViews('loading');
    fetch(`/api/map/views?ref=${encodeURIComponent(refText)}`).then((r) => r.json())
      .then((d) => setViews(d.error ? 'failed' : { disputes: Array.isArray(d.disputes) ? d.disputes : [] }))
      .catch(() => setViews('failed'));
  };
  const [moreFor, setMoreFor] = useState<string | null>(null);
  const [openComm, setOpenComm] = useState<string | null>(null); // the meforesh opened right in the map
  // Escape closes it (review, Nov 11).
  const sheet = useSwipeDown<HTMLDivElement>(onClose);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  return (
    <div className="smap-back" onClick={onClose}>
      <div ref={sheet} className="smap" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="smap-head"><span>{title} · {refText}</span><button className="smap-x" onClick={onClose} aria-label="Close">×</button></div>
        {!data && !err && <div className="muted smap-wait"><span className="wait-dots"><span /><span /><span /></span><Thinking /></div>}
        {err && <div className="muted smap-wait">{err} <button className="linklike" onClick={() => setTick((n) => n + 1)}>Try again</button></div>}
        {data && (
          <>
            <div className="ai-note left">Made by AI · AI makes mistakes · check it inside</div>
            {data.overview && <div className="smap-overview"><span className="smap-label">The big picture</span><Bullets text={data.overview} /></div>}
            <div className="smap-views">
              {views === null ? <button className="smap-views-btn" onClick={loadViews}>⚖ Who holds what</button>
                : views === 'loading' ? <div className="muted"><span className="wait-dots"><span /><span /><span /></span><Thinking /></div>
                : views === 'failed' ? <div className="muted">Couldn’t make the table just now. <button className="linklike" onClick={loadViews}>Try again</button></div>
                : !views.disputes.length ? <div className="muted">No machlokes on this {/\d[ab]$/.test(refText) ? 'amud' : 'text'}.</div>
                : (
                  <>
                    <span className="smap-label">Who holds what</span>
                    <div className="ai-note left">Made by AI · AI makes mistakes · check it inside</div>
                    {views.disputes.map((d, k) => (
                      <div key={k} className="smap-dispute">
                        <button className="smap-dispute-q" onClick={() => go(d.line)}><span>{d.question}</span><span className="smap-line">line {d.line}</span></button>
                        <div className="smap-sides" style={{ gridTemplateColumns: `repeat(${Math.min(d.sides.length, 2)}, minmax(0, 1fr))` }}>
                          {d.sides.map((x, j) => (
                            <div key={j} className="smap-side">
                              <b>{x.who}</b>
                              <p>{x.holds}</p>
                              {x.reason && <p><i>Why:</i> {x.reason}</p>}
                              {x.source && <p><i>From:</i> {x.source}</p>}
                            </div>
                          ))}
                        </div>
                        {d.halacha && <p className="smap-dispute-h"><i>The Gemara’s ruling:</i> {d.halacha}</p>}
                      </div>
                    ))}
                  </>
                )}
            </div>
            <ReadOut label="Read the map to me" text={chartScript({ overview: data.overview, topics: data.topics, began: data.began })} />
            {data.began && <div className="smap-began"><BeganBlock b={data.began} onClose={onClose} /></div>}
            {data.topics.map((t, ti) => (
              <section key={ti} className="smap-topic">
                {t.title && (
                  <button className="smap-topic-head" onClick={() => go(t.line)}>
                    <span className="smap-topic-n">{data.topics.length > 1 ? `${ti + 1}` : ''}</span>
                    <span className="smap-topic-title">{t.title}</span>
                    <span className="smap-line">line {t.line}</span>
                  </button>
                )}
                {t.intro && <Bullets text={t.intro} className="smap-intro" />}
                {t.background.length > 0 && (
                  <div className="smap-bg">
                    <span className="smap-label">Good to know</span>
                    <GoodToKnow items={t.background} />
                  </div>
                )}
                <ol className="smap-list">
                  {t.steps.map((s, i) => (
                    <li key={i} className={`smap-step k-${s.kind.toLowerCase()} ${s === atStep ? 'here' : ''}`}>
                      <button onClick={() => go(s.line)}>
                        <span className="smap-kind">{labelOf(s)}</span>
                        <span className="smap-sum">{s.summary}</span>
                        <span className="smap-line">line {s.line}</span>
                      </button>
                      <div className="smap-note"><NoteAdd refText={refText} n={s.line} on="the sugya map" quote={s.summary} /></div>
                      {(() => {
                        // Once per line: on the last step that begins on it (a question and its answer on one line share them).
                        const nextStep = t.steps[i + 1] ?? data.topics[ti + 1]?.steps[0];
                        if (nextStep && nextStep.line === s.line) return null;
                        const cs = commsOn(s.line, endOf(s.line));
                        if (!cs.length || !onComm) return null; // onComm unset: the meforshim are switched off for the map
                        const key = `${ti}-${i}`, all2 = moreFor === key, shown = all2 ? cs : cs.slice(0, 4);
                        const opened = cs.find(({ c }) => openComm === `${key}|${c.title}`);
                        return (
                          <>
                            <div className="smap-tags">
                              <span className="smap-tags-label">Meforshim:</span>
                              {shown.map(({ c }) => {
                                const k2 = `${key}|${c.title}`;
                                return <button key={c.title} className={openComm === k2 ? 'on' : ''} onClick={() => setOpenComm(openComm === k2 ? null : k2)}>{NICE[c.title] ?? c.title}</button>;
                              })}
                              {cs.length > 4 && <button className="more" onClick={() => setMoreFor(all2 ? null : key)}>{all2 ? 'Less' : `+${cs.length - 4}`}</button>}
                            </div>
                            {opened && (
                              <div className="smap-comm">
                                <div className="smap-comm-head"><span>{NICE[opened.c.title] ?? opened.c.title}</span><button aria-label="Close" onClick={() => setOpenComm(null)}>×</button></div>
                                <RefText refs={opened.c.refs} />
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </li>
                  ))}
                </ol>
                {t.takeaway && <p className="smap-take"><span className="smap-label">Where it ends up</span>{t.takeaway}</p>}
                {links && (() => {
                  const from = ti === 0 ? 1 : topicStart(t), to = topicEnd(ti);
                  const inT = (x: Linked) => x.line >= from && x.line <= to;
                  const hal = links.halacha.filter(inT).slice(0, 8), vs = links.verses.filter(inT).slice(0, 10);
                  return (
                    <>
                      {hal.length > 0 && <div className="smap-links"><span className="smap-label">Where the halacha is</span><ul>{hal.map((x) => <LinkRow key={x.ref} x={x} onOpen={onOpen} />)}</ul></div>}
                      {vs.length > 0 && <div className="smap-links"><span className="smap-label">Verses quoted</span><ul>{vs.map((x) => <LinkRow key={x.ref} x={x} onOpen={onOpen} />)}</ul></div>}
                    </>
                  );
                })()}
              </section>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
