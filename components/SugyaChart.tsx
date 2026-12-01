'use client';
// Nov 21: the sugya chart, opened from Learn with me (the 🗺 button). The same map as Settings → Extras → Sugya map
// (app/api/map: made once per amud or perek and kept), drawn as a chart to see at a glance where we are and what's going
// on: the topics as a strip on top, then each topic as a track of its steps, the give and take indented (a question,
// and under it its answer or rejection), colored by kind. What we've learned is solid, the step we're on is lit with
// "You are here", what's ahead is faint. Tap a step to learn from there.
// Nov 26 (the road): the topics are stops on a road, one under the other: the ones learned ✓, the one we're on ringed,
// the ones ahead plain. Only the topic we're on shows its steps; the others open on a tap. In the look's own colors.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useSwipeDown } from '@/lib/swipeDown';
import ReadOut from './ReadOut';

export type ChartStep = { line: number; kind: string; who: string; summary: string };
export type ChartTopic = { title: string; line: number; intro: string; steps: ChartStep[]; takeaway: string };
export type ChartBegan = { ref: string; line: number; title: string; steps: ChartStep[] } | null;
export type ChartData = { overview: string; topics: ChartTopic[]; began?: ChartBegan };

// Made once per text for the session, so the chart opens instantly the second time and Learn with me can tell when a
// new topic begins.
const asked = new Map<string, Promise<ChartData>>();
export const chartKept = new Map<string, ChartData>();
export function loadChart(ref: string): Promise<ChartData> {
  if (!asked.has(ref)) {
    const p = fetch(`/api/map?ref=${encodeURIComponent(ref)}`).then((r) => r.json()).then((d) => {
      const topics: ChartTopic[] = (d.topics?.length ? d.topics : d.steps?.length ? [{ title: '', line: d.steps[0].line, intro: '', steps: d.steps, takeaway: '' }] : [])
        .map((t: ChartTopic) => ({ title: t.title ?? '', line: t.line, intro: t.intro ?? '', takeaway: t.takeaway ?? '', steps: Array.isArray(t.steps) ? t.steps : [] }));
      if (!topics.length) throw new Error(d.error || 'none');
      const data = { overview: String(d.overview ?? ''), topics, began: d.began ?? null };
      chartKept.set(ref, data);
      return data;
    });
    asked.set(ref, p);
    p.catch(() => asked.delete(ref));
  }
  return asked.get(ref)!;
}
// Nov 30: the sugya at the top of the amud began on the page before: its steps there come first, and a tap opens that
// amud at the line.
export const openAt = (ref: string, line: number) => window.dispatchEvent(new CustomEvent('chavrusa-open-at', { detail: { ref, line } }));
export function BeganBlock({ b, onClose }: { b: NonNullable<ChartBegan>; onClose: () => void }) {
  const amud = b.ref.replace(/^.* (\d+[ab])$/, '$1');
  return (
    <section className="sch-topic done sch-began">
      <button className="sch-topic-head" onClick={() => { onClose(); openAt(b.ref, b.line); }}>
        <span className="sch-topic-n" aria-hidden="true">↰</span>
        <span className="sch-topic-title">Began on {amud}{b.title ? `: ${b.title}` : ''}</span>
        <span className="sch-line">{amud}:{b.line}</span>
      </button>
      <ol className="sch-track">
        {b.steps.map((s, i) => (
          <li key={i} className={`sch-step done t-${TONE[s.kind] ?? 'base'}`}>
            <button onClick={() => { onClose(); openAt(b.ref, s.line); }}>
              <span className="sch-dot" aria-hidden="true">{MARK[s.kind] ?? '•'}</span>
              <span className="sch-body"><span className="sch-kind">{labelOf(s)}</span><span className="sch-sum">{s.summary}</span></span>
              <span className="sch-line">{amud}:{s.line}</span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}
// Nov 30: the chart as words for the voice: the big picture, where it began, then each topic: its steps and where it ends up.
export function chartScript(d: ChartData): string {
  const say = (s: ChartStep) => `${labelOf(s)}: ${s.summary}`;
  const parts: string[] = [];
  if (d.overview) parts.push(`The big picture. ${d.overview.replace(/^[-•*]\s*/gm, '').replace(/\n+/g, '. ')}`);
  if (d.began) parts.push(`It began on the page before${d.began.title ? `: ${d.began.title}` : ''}.`, ...d.began.steps.map(say));
  d.topics.forEach((t, i) => {
    if (t.title) parts.push(`${d.topics.length > 1 ? `Topic ${i + 1}: ` : ''}${t.title}.`);
    parts.push(...t.steps.map(say));
    if (t.takeaway) parts.push(`Where it ends up: ${t.takeaway}`);
  });
  return parts.join('\n');
}
export const topicStartOf = (t: ChartTopic) => Math.min(t.line, ...t.steps.map((s) => s.line));

export const VERB: Record<string, string> = { Question: 'asks', Answer: 'answers', Proof: 'brings a proof', Rejection: 'pushes it off', Statement: 'says', Opinion: 'holds', Reason: 'explains', Speech: 'speaks', Prayer: 'prays', Teaching: 'teaches', Ruling: 'rules' };
export const labelOf = (s: ChartStep) => (s.who && VERB[s.kind] ? `${s.who} ${VERB[s.kind]}` : `${s.kind}${s.who ? ` · ${s.who}` : ''}`);
export const MARK: Record<string, string> = {
  Question: '?', Rejection: '✕', Answer: '✓', Proof: '✓', Conclusion: '★', Ruling: '★', Principle: '★',
  Mishnah: '❝', Teaching: '❝', Source: '❝', Dispute: '⚖', Opinion: '◆', Statement: '•', Reason: '∴', Exception: '!', Case: '•', Story: '•',
};
export const TONE: Record<string, 'ask' | 'ans' | 'base'> = { Question: 'ask', Rejection: 'ask', Dispute: 'ask', Rebuke: 'ask', Answer: 'ans', Proof: 'ans', Conclusion: 'ans', Ruling: 'ans', Comfort: 'ans', Song: 'ans', Prayer: 'ans' };
export const INSIDE = new Set(['Answer', 'Rejection', 'Proof']); // these answer the step before them

export type SimpleNode = { kind: string; text: string; line: number };
export type SimpleChart = { topics: { title: string; line: number; nodes: SimpleNode[] }[] };
const simpleKept = new Map<string, SimpleChart>();
const SHAPE: Record<string, string> = { kashya: 'oval ask', answer: 'box ans', rejected: 'box rej', proof: 'box ans', says: 'box', machlokes: 'oval split', halacha: 'box end' };
const TAG: Record<string, string> = { kashya: 'Kashya', answer: 'Answer', rejected: 'Pushed off', proof: 'Proof', says: '', machlokes: 'Machlokes', halacha: 'Halacha' };

export default function SugyaChart({ refText, title, here, total, onGo, onClose, extra }: {
  refText: string; title: string; here: number; total: number; onGo: (line: number) => void; onClose: () => void; extra?: ReactNode;
}) {
  const [lineBig, setLineBig] = useState(false); // Nov 29: this line in the big picture (was its own ✦ button)
  const [data, setData] = useState<ChartData | null>(chartKept.get(refText) ?? null);
  const [err, setErr] = useState(false);
  const [tick, setTick] = useState(0);
  const [bigOpen, setBigOpen] = useState(false);
  // Nov 29: Simple: a short flowchart (topic box on top, kashya in an oval, answers in boxes, joined by lines). Kept.
  const [simple, setSimple] = useState<boolean>(() => { try { return localStorage.getItem('chavrusa-chart-simple') === '1'; } catch { return false; } });
  const pickSimple = (v: boolean) => { setSimple(v); try { localStorage.setItem('chavrusa-chart-simple', v ? '1' : '0'); } catch { /* */ } };
  const [flow, setFlow] = useState<SimpleChart | null>(simpleKept.get(refText) ?? null);
  const [flowErr, setFlowErr] = useState('');
  useEffect(() => {
    if (!simple || !data || simpleKept.has(refText)) { if (simpleKept.has(refText)) setFlow(simpleKept.get(refText)!); return; }
    let gone = false; setFlowErr('');
    fetch('/api/map/simple', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ref: refText, chart: data }) })
      .then((r) => r.json()).then((d) => { if (gone) return; if (d.topics?.length) { simpleKept.set(refText, d); setFlow(d); } else setFlowErr(d.error || 'It couldn’t be drawn just now.'); })
      .catch(() => { if (!gone) setFlowErr('It couldn’t be drawn just now.'); });
    return () => { gone = true; };
  }, [simple, data, refText, tick]);
  useEffect(() => {
    let gone = false;
    if (!chartKept.has(refText)) { setData(null); setErr(false); }
    loadChart(refText).then((d) => { if (!gone) setData(d); }).catch(() => { if (!gone) setErr(true); });
    return () => { gone = true; };
  }, [refText, tick]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [onClose]);
  const sheet = useSwipeDown<HTMLDivElement>(onClose);

  const all = data ? data.topics.flatMap((t) => t.steps) : [];
  const atStep = all.reduce<ChartStep | null>((k, s) => (s.line <= here ? s : k), null);
  const atTopic = data ? data.topics.reduce((k, t, i) => (topicStartOf(t) <= here ? i : k), 0) : 0;
  const hereEl = useRef<HTMLLIElement | null>(null);
  const [openT, setOpenT] = useState<Set<number>>(new Set());
  const flipT = (i: number) => setOpenT((o) => { const x = new Set(o); if (x.has(i)) x.delete(i); else x.add(i); return x; });
  const topicEls = useRef<(HTMLElement | null)[]>([]);
  useEffect(() => { // open on the step we're on
    if (!data) return;
    const t = window.setTimeout(() => hereEl.current?.scrollIntoView({ block: 'center' }), 60);
    return () => window.clearTimeout(t);
  }, [data]);

  return createPortal(
    <div className="sch-back" onClick={onClose}>
      <div ref={sheet} className="sch" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sch-head">
          <span className="sch-title">{title}<small>{refText} · line {Math.min(here, total)} of {total}</small></span>
          <span className="sch-mode" role="tablist"><button className={simple ? 'on' : ''} onClick={() => pickSimple(true)}>Simple</button><button className={!simple ? 'on' : ''} onClick={() => pickSimple(false)}>Full</button></span>
          <button className="sch-x" onClick={onClose} aria-label="Close">×</button>
        </div>
        {extra && <div className="sch-linebig"><button className="sch-linebig-btn" onClick={() => setLineBig((v) => !v)}>🔭 This line in the big picture {lineBig ? '▴' : '▾'}</button>{lineBig && <div className="sch-linebig-body">{extra}</div>}</div>}
        {!data && !err && <div className="muted sch-wait"><span className="wait-dots"><span /><span /><span /></span> Drawing the chart… (the first time on this {/\d[ab]$/.test(refText) ? 'amud' : 'perek'} takes a moment)</div>}
        {err && <div className="muted sch-wait">The chart couldn’t be made just now. <button className="linklike" onClick={() => setTick((k) => k + 1)}>Try again</button></div>}
        {data && simple && (
          !flow ? <div className="muted sch-wait">{flowErr ? <>{flowErr} <button className="linklike" onClick={() => setTick((k) => k + 1)}>Try again</button></> : <><span className="wait-dots"><span /><span /><span /></span> Drawing the simple chart…</>}</div>
          : <div className="sfc">
            {flow.topics.map((t, ti) => {
              const start = Math.min(t.line, ...t.nodes.map((x) => x.line));
              const nextStart = flow.topics[ti + 1] ? Math.min(flow.topics[ti + 1].line, ...flow.topics[ti + 1].nodes.map((x) => x.line)) : Infinity;
              const hereTopic = here >= start && here < nextStart;
              const atNode = hereTopic ? t.nodes.reduce((k, x, i) => (x.line <= here ? i : k), -1) : -1;
              return (
                <section key={ti} className={`sfc-topic${hereTopic ? ' here' : ''}`}>
                  {t.title && <button className="sfc-node box top" onClick={() => onGo(start)}>{t.title}</button>}
                  {t.nodes.map((x, i) => (
                    <div key={i} className="sfc-step">
                      <span className="sfc-link" aria-hidden="true" />
                      <button className={`sfc-node ${SHAPE[x.kind] ?? 'box'}${i === atNode ? ' me' : ''}`} onClick={() => onGo(x.line)}>
                        {TAG[x.kind] && <b>{TAG[x.kind]}</b>}<span>{x.text}</span>
                      </button>
                    </div>
                  ))}
                </section>
              );
            })}
            <div className="sfc-key" aria-hidden="true"><span className="k oval ask">Kashya</span><span className="k box ans">Answer</span><span className="k box rej">Pushed off</span><span className="k box end">Halacha</span></div>
          </div>
        )}
        {data && !simple && (
          <>
            {data.topics.length > 1 && (
              <div className="sch-strip" role="list">
                {data.topics.map((t, i) => (
                  <button key={i} role="listitem" className={`sch-seg ${i < atTopic ? 'done' : i === atTopic ? 'here' : ''}`}
                    onClick={() => topicEls.current[i]?.scrollIntoView({ block: 'start', behavior: 'smooth' })}>
                    <b>{i < atTopic ? '✓' : i + 1}</b><span>{t.title || `Part ${i + 1}`}</span>
                  </button>
                ))}
              </div>
            )}
            {data.overview && (
              <button className={`sch-big ${bigOpen ? 'open' : ''}`} onClick={() => setBigOpen((v) => !v)}>
                <span className="sch-label">The big picture {bigOpen ? '▴' : '▾'}</span>
                <span className="sch-big-text">{data.overview.replace(/^[-•*]\s*/gm, '').replace(/\n+/g, ' ')}</span>
              </button>
            )}
            {data.topics.length > 1 && <div className="sch-road-sum">The road · {data.topics.length} topics · you’re on {atTopic + 1}</div>}
            <div className="sch-key" aria-hidden="true"><span className="ask">? asks</span><span className="ans">✓ answers</span><span>• says</span><span className="me">● you</span></div>
            <ReadOut label="Read the chart to me" text={chartScript(data)} />
            {data.began && <BeganBlock b={data.began} onClose={onClose} />}
            {data.topics.map((t, ti) => {
              const state = ti < atTopic ? 'done' : ti === atTopic ? 'here' : 'ahead';
              const showSteps = !t.title || data.topics.length < 2 || ti === atTopic || openT.has(ti);
              return (
                <section key={ti} ref={(el) => { topicEls.current[ti] = el; }} className={`sch-topic ${state}${t.title ? '' : ' untitled'}`}>
                  {t.title && (
                    <button className="sch-topic-head" onClick={() => onGo(topicStartOf(t))}>
                      <span className="sch-topic-n" aria-hidden="true">{state === 'done' ? '✓' : ti + 1}</span>
                      <span className="sch-topic-title">{t.title}</span>
                      <span className="sch-line">line {topicStartOf(t)}</span>
                    </button>
                  )}
                  {t.intro && state === 'here' && <p className="sch-intro">{t.intro.replace(/^[-•*]\s*/gm, '').replace(/\n+/g, ' ')}</p>}
                  {!showSteps && t.steps.length > 0 && <button className="sch-more" onClick={() => flipT(ti)}>{t.steps.length} step{t.steps.length === 1 ? '' : 's'} ▾</button>}
                  {showSteps && <ol className="sch-track">
                    {t.steps.map((s, i) => {
                      const prev = t.steps[i - 1];
                      const inside = !!prev && INSIDE.has(s.kind) && (prev.kind === 'Question' || INSIDE.has(prev.kind));
                      const isHere = s === atStep;
                      const st = isHere ? 'here' : atStep && all.indexOf(s) < all.indexOf(atStep) ? 'done' : 'ahead';
                      return (
                        <li key={i} ref={isHere ? hereEl : undefined} className={`sch-step ${st} t-${TONE[s.kind] ?? 'base'} ${inside ? 'in' : ''}`}>
                          <button onClick={() => onGo(s.line)}>
                            <span className="sch-dot" aria-hidden="true">{MARK[s.kind] ?? '•'}</span>
                            <span className="sch-body">
                              <span className="sch-kind">{labelOf(s)}{isHere && <em className="sch-you">You are here</em>}</span>
                              <span className="sch-sum">{s.summary}</span>
                            </span>
                            <span className="sch-line">{s.line}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>}
                  {showSteps && ti !== atTopic && openT.has(ti) && <button className="sch-more" onClick={() => flipT(ti)}>Fold the steps ▴</button>}
                  {t.takeaway && showSteps && <p className="sch-take"><span className="sch-label">Where it ends up</span>{t.takeaway}</p>}
                </section>
              );
            })}
            <div className="ai-note left">Made by AI · AI makes mistakes · check it inside · tap a step to learn from there</div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
