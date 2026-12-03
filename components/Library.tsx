'use client';
import { LibIcon, libBookIconFor, libIconFor } from './LibIcons';
import { shnayimPlace } from './ShnayimMikra';
import { spellName } from '@/lib/hebrew';
import { useMineTitles } from './useMineTitles';
import { useEffect, useState } from 'react';
import { useBackLayer } from '@/lib/back';
import MySeforim from './MySeforim';
import { getBook, listBooks, offlineOn, putBook, putText, removeBook, type OfflineBook } from '@/lib/offlineStore';

// Offline reading (Settings → Extras): download a whole masechta or sefer to the phone.
function Download({ shape }: { shape: Shape }) {
  const refs = shape.kind === 'talmud'
    ? Array.from({ length: Math.max(0, (shape.lastDaf ?? 0) - 1) }, (_, i) => i + 2).flatMap((d) => (shape.endsOnA && d === shape.lastDaf ? [`${shape.title} ${d}a`] : [`${shape.title} ${d}a`, `${shape.title} ${d}b`]))
    : shape.kind === 'chapters' ? Array.from({ length: shape.count ?? 0 }, (_, i) => `${shape.title} ${i + 1}`) : [];
  const [have, setHave] = useState<OfflineBook | null | undefined>(undefined);
  const [prog, setProg] = useState<string>('');
  useEffect(() => { void getBook(shape.title).then((b) => setHave(b ?? null)); }, [shape.title]);
  if (!refs.length || have === undefined) return null;
  const go = async () => {
    let done = 0, kept: string[] = [], next = 0;
    const each = async () => {
      while (next < refs.length) {
        const r = refs[next++];
        try { const d = await fetch(`/api/offline?ref=${encodeURIComponent(r)}`).then((x) => x.json()); if (d.source) { await putText(r, d.source); kept.push(r); } } catch { /* skipped */ }
        setProg(`Downloading ${++done} of ${refs.length}…`);
      }
    };
    await Promise.all([each(), each(), each()]);
    kept = refs.filter((r) => kept.includes(r));
    const b: OfflineBook = { title: shape.title, he: shape.he, kind: shape.kind, shape, refs: kept, savedAt: new Date().toISOString() };
    await putBook(b); setHave(b); setProg(kept.length < refs.length ? `Downloaded ${kept.length} of ${refs.length} (some were unavailable).` : '');
  };
  return (
    <div className="lib-offline">
      {have ? (
        <><span className="muted">✓ On this phone for offline reading ({have.refs.length})</span><button className="linklike" onClick={() => { void removeBook(shape.title).then(() => setHave(null)); }}>Remove</button></>
      ) : prog ? <span className="muted">{prog}</span> : (
        <button className="btn ghost" onClick={() => void go()}>⬇ Download for offline ({refs.length} {shape.kind === 'talmud' ? 'amudim' : 'parts'})</button>
      )}
    </div>
  );
}

// Browse Sefaria's library inside the Sefer: category -> sefer -> perek / daf / part. Free (no AI).
type Item = { kind: 'category' | 'book'; name: string; he: string; group?: string; groupHe?: string };
type Parsha = { name: string; he: string; start: string; aliyos: string[] };
const ALIYOS = ['Rishon', 'Sheni', 'Shlishi', "Revi'i", 'Chamishi', 'Shishi', "Shevi'i", 'Maftir'];
type Shape = { parshiyos?: Parsha[]; title: string; he: string; kind: 'chapters' | 'talmud' | 'parts' | 'open'; count?: number; lastDaf?: number; endsOnA?: boolean; unit?: string; parts?: { name: string; he: string }[]; error?: string };

const UNIT_LABEL: Record<string, string> = { Chapter: 'Perek', Perek: 'Perek', Siman: 'Siman', Daf: 'Daf', Parasha: 'Parsha' };

// Where the learner was in the library, kept for the whole visit (even when the Sefer is closed and reopened).
const memory: { path: string[]; book: { title: string; part?: string } | null } = { path: [], book: null };

/** A real category shortcut from the Paper and Ink Home. Existing navigation keeps this same visit memory. */
export function browseLibrary(path: string[]) { memory.path = [...path]; memory.book = null; window.dispatchEvent(new Event('lib-jump')); }

// The trail to where the learner is in the library (shown above the text in the Sefer, to jump back to any level).
export function libraryTrail(): string[] {
  return [...memory.path, ...(memory.book ? [memory.book.title, ...(memory.book.part ? memory.book.part.split('|') : [])] : [])];
}
export function jumpLibrary(level: number) {
  // level counts the trail above (0 = the first category).
  const n = memory.path.length;
  if (level < n) { memory.path = memory.path.slice(0, level + 1); memory.book = null; }
  else if (memory.book && level === n) memory.book = { title: memory.book.title };
  else if (memory.book?.part) memory.book = { title: memory.book.title, part: memory.book.part.split('|').slice(0, level - n).join('|') };
  window.dispatchEvent(new Event('lib-jump'));
}

// Recently opened places (kept on this device), to go back to with one tap.
type Recent = { ref: string; trail: string[] };
function loadRecent(): Recent[] { try { return JSON.parse(localStorage.getItem('lib-recent') ?? '[]'); } catch { return []; } }
function saveRecent(r: Recent) {
  try { localStorage.setItem('lib-recent', JSON.stringify([r, ...loadRecent().filter((x) => x.ref !== r.ref)].slice(0, 8))); } catch { /* optional */ }
}

function OfflineShelf({ onPick }: { onPick: (title: string) => void }) {
  const [books, setBooks] = useState<OfflineBook[]>([]);
  useEffect(() => { void listBooks().then(setBooks); }, []);
  if (!books.length) return null;
  return (
    <div className="mine">
      <div className="lib-recent-head"><span className="muted lib-hint">On this phone (offline)</span></div>
      {books.map((b) => <button key={b.title} className="lib-item book" onClick={() => onPick(b.title)}><span className="en">{spellName(b.title)}</span><span className="muted" style={{ marginLeft: 'auto', fontSize: 12 }}>{b.refs.length}</span></button>)}
    </div>
  );
}

export default function Library({ onOpen, onClose, shown = true, mine = false }: { mine?: boolean; onOpen: (ref: string, focus?: number) => Promise<string | { message: string; approvable?: string } | null>; onClose: (opened?: boolean) => void; shown?: boolean }) {
  const [openParsha, setOpenParsha] = useState<number | null>(null);
  const [path, setPathState] = useState<string[]>(memory.path);
  const setPath = (p: string[]) => { memory.path = p; setPathState(p); };
  const [items, setItems] = useState<Item[] | null>(null);
  const [book, setBookState] = useState<{ title: string; part?: string } | null>(memory.book);
  const setBook = (b: { title: string; part?: string } | null) => { memory.book = b; setBookState(b); };
  const [shape, setShape] = useState<Shape | null>(null);
  const [msg, setMsg] = useState('');
  const [approvable, setApprovable] = useState<{ work: string; ref: string } | null>(null);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [showRecent, setShowRecent] = useState(false);
  // Nov 28: one card, 📅 Today's learning, that opens to Daf Yomi, Amud Yomi, Oraysa, Mishnah Yomis and the parsha.
  const [showToday, setShowToday] = useState(false);
  const [today, setToday] = useState<{ id: string; title: string; display: string; ref: string; focus?: number; note?: string; range?: string }[] | null>(null);
  useEffect(() => {
    if (!showToday || today) return;
    const t = new Date(), iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
    fetch(`/api/today?d=${iso}`).then((r) => r.json()).then((d) => setToday(d.items ?? [])).catch(() => setToday([]));
  }, [showToday, today]);
  useBackLayer(shown && showToday, () => setShowToday(false));
  const [showMine, setShowMine] = useState(false); // Nov 16: "My seforim" is one card; it opens your own texts
  useEffect(() => { setRecent(loadRecent()); }, [path, book]);
  const nice = useMineTitles(recent.some((r) => /^Mine /.test(r.ref)));
  // Jumps from the trail shown in the Sefer.
  useEffect(() => {
    const on = () => { setPathState(memory.path); setBookState(memory.book); };
    window.addEventListener('lib-jump', on);
    return () => window.removeEventListener('lib-jump', on);
  }, []);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (book) return;
    setItems(null); setMsg('');
    fetch(`/api/library?path=${encodeURIComponent(path.join('|'))}`).then((r) => r.json())
      .then((d) => { if (d.error) setMsg(d.error); setItems(d.items ?? []); })
      .catch(() => setMsg("Couldn't reach Sefaria's library."));
  }, [path, book]);

  useEffect(() => {
    if (!book) return;
    setShape(null); setMsg('');
    const q = new URLSearchParams({ book: book.title, ...(book.part ? { part: book.part } : {}) });
    fetch(`/api/library?${q}`).then((r) => r.json()).then((d) => { if (d.error) setMsg(d.error); else setShape(d); })
      .catch(async () => {
        // No internet: a sefer downloaded for offline still opens.
        const b = await getBook(book.title);
        if (b) setShape(b.shape as Shape); else setMsg("Couldn't load this sefer.");
      });
  }, [book]);

  async function open(ref: string, focus?: number) {
    setBusy(true); setMsg(''); setApprovable(null);
    const err = await onOpen(ref, focus);
    setBusy(false);
    if (!err) { saveRecent({ ref, trail: libraryTrail() }); onClose(true); return; } // opened: not "close the sefer"
    if (typeof err === 'string') { setMsg(err); return; }
    setMsg(err.message);
    if (err.approvable) setApprovable({ work: err.approvable, ref });
  }
  async function approveAndOpen() {
    if (!approvable) return;
    setBusy(true);
    await fetch('/api/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ work: approvable.work }) }).catch(() => {});
    setBusy(false);
    await open(approvable.ref);
  }

  const partPath = book?.part ? book.part.split('|') : [];
  // Dec 2: Recent, My seforim and Today's learning sit in the one trail at the top ("Library › Recent"), with Library as the
  // one way back (their own "‹ Recent" links are gone).
  const sub = !book && !path.length ? (showRecent ? 'Recent' : showMine ? 'My seforim' : showToday ? 'Today’s learning' : null) : null;
  const crumbs = ['Library', ...(sub ? [sub] : []), ...path, ...(book ? [book.title, ...partPath] : [])];
  function goCrumb(i: number) {
    if (i === 0) { setBook(null); setPath([]); setShowRecent(false); setShowMine(false); setShowToday(false); return; }
    if (sub) return;
    if (i <= path.length) { setBook(null); setPath(path.slice(0, i)); return; }
    if (book && i === path.length + 1) { setBook({ title: book.title }); return; }
    if (book && i > path.length + 1) setBook({ title: book.title, part: partPath.slice(0, i - path.length - 1).join('|') });
  }
  // Back (the phone's or browser's) goes up one level in the Library, the same as tapping the crumb before (lib/back).
  const depth = crumbs.length - 1;
  useBackLayer(shown && depth >= 1, () => goCrumb(0));
  useBackLayer(shown && depth >= 2, () => goCrumb(1));
  useBackLayer(shown && depth >= 3, () => goCrumb(2));
  useBackLayer(shown && depth >= 4, () => goCrumb(3));
  useBackLayer(shown && depth >= 5, () => goCrumb(4));
  useBackLayer(shown && depth >= 6, () => goCrumb(5));

  return (
    <div className="lib">
      <div className="lib-crumbs">
        {crumbs.map((c, i) => (
          <span key={i}>{i > 0 && <span className="sep">›</span>}<button onClick={() => goCrumb(i)} disabled={i === crumbs.length - 1}>{i === 0 && crumbs.length > 1 ? `‹ ${c}` : c}</button></span>
        ))}
        <button className="lib-close" onClick={() => onClose()} aria-label="Close library">✕</button>
      </div>
      {msg && <div className="goto-msg">{msg}</div>}
      {approvable && <button className="btn" disabled={busy} onClick={approveAndOpen}>Approve this sefer and open it</button>}

      {!book && !path.length && offlineOn() && <OfflineShelf onPick={(t) => setBook({ title: t })} />}
      {mine && !book && !path.length && !showRecent && (
        <div className="lib-recent">
          {!showMine ? (
            <button className="lib-item category" onClick={() => setShowMine(true)}>
              <LibIcon id="mine" /><span className="en">My seforim</span>
              <span className="muted lib-sub">Add your own</span>
              <span className="chev" aria-hidden="true">›</span>
            </button>
          ) : (
            <>
              <MySeforim busy={busy} onOpen={(ref) => open(ref)} />
            </>
          )}
        </div>
      )}
      {!book && !path.length && !showMine && !showRecent && (
        <div className="lib-recent">
          {!showToday ? (
            <button className="lib-item category" onClick={() => setShowToday(true)}>
              <LibIcon id="today" /><span className="en">Today’s learning</span>
              <span className="muted lib-sub">Daf Yomi · Amud Yomi · Oraysa · Mishnah · Parsha</span>
              <span className="chev" aria-hidden="true">›</span>
            </button>
          ) : (
            <>
              {today === null ? <div className="muted lib-hint">Looking up today…</div>
                : !today.length ? <div className="muted lib-hint">Couldn’t look up today’s learning just now.</div>
                : today.map((x) => (
                  <div key={x.id} style={{ display: 'contents' }}>
                    <button className="lib-item book lib-today" disabled={busy} onClick={() => open(x.ref, x.focus)}>
                      <span className="en">{x.title}</span>
                      <span className="lib-today-v">{spellName(x.display)}</span>
                    </button>
                    {/* Nov 29: Shnayim Mikra for this week's parsha (picks up where he stopped this week) */}
                    {x.id === 'parsha' && x.range && (() => {
                      const m = x.range.match(/^(Genesis|Exodus|Leviticus|Numbers|Deuteronomy) (\d+):(\d+)-(?:(\d+):)?(\d+)$/);
                      if (!m) return null;
                      const start = { book: m[1], perek: +m[2], pasuk: +m[3] }, end = { book: m[1], perek: m[4] ? +m[4] : +m[2], pasuk: +m[5] };
                      return <button className="lib-item book lib-today lib-sm" onClick={() => { const last = shnayimPlace(); const from = last && last.title === x.display && last.book === start.book ? { book: last.book, perek: last.perek, pasuk: last.pasuk } : start; window.dispatchEvent(new CustomEvent('chavrusa-shnayim', { detail: { start: from, end, title: x.display } })); }}><span className="en">📜 Shnayim Mikra</span><span className="lib-today-v">{spellName(x.display)}{shnayimPlace()?.title === x.display ? ' · continue' : ''}</span></button>;
                    })()}
                  </div>
                ))}
              {today?.some((x) => x.note) && <div className="muted lib-hint">{today.find((x) => x.note)?.note}</div>}
            </>
          )}
        </div>
      )}
      {/* Nov 16: one "Recent" card; it opens your last 8 places */}
      {!book && !path.length && !showMine && !showToday && recent.length > 0 && (
        <div className="lib-recent">
          {!showRecent ? (
            <button className="lib-item category" onClick={() => setShowRecent(true)}>
              <LibIcon id="recent" /><span className="en">Recent</span>
              <span className="muted lib-sub">{recent.length} {recent.length === 1 ? 'place' : 'places'}</span>
              <span className="chev" aria-hidden="true">›</span>
            </button>
          ) : (
            <>
              <div className="lib-recent-head">
                <button className="clear-all" onClick={() => { try { localStorage.removeItem('lib-recent'); } catch { /* optional */ } setRecent([]); setShowRecent(false); }}>Clear</button>
              </div>
              {recent.slice(0, 8).map((r) => (
                <button key={r.ref} className="lib-item book" disabled={busy} onClick={() => open(r.ref)}>
                  <LibIcon small id={libBookIconFor(r.trail ?? [])} /><span className="en">{nice(r.ref)}</span>
                  <span className="muted" style={{ marginLeft: 'auto', fontSize: 12 }}>{r.trail.slice(0, -1).join(' › ')}</span>
                </button>
              ))}
            </>
          )}
        </div>
      )}
      {!book && !showMine && !showRecent && (
        <div className="lib-list">
          {!items && !msg && <div className="muted">Opening the library…</div>}
          {items?.map((it, i, arr) => (
            <div key={`${it.kind}-${it.name}`} style={{ display: 'contents' }}>
            {it.group && it.group !== arr[i - 1]?.group && <div className="lib-group"><span>{spellName(it.group)}</span>{it.groupHe && <span dir="rtl">{it.groupHe}</span>}</div>}
            <button className={`lib-item ${it.kind}`} onClick={() => (it.kind === 'category' ? setPath([...path, it.name]) : setBook({ title: it.name }))}>
              {it.kind === 'category' ? <LibIcon id={libIconFor(it.name)} /> : <LibIcon small id={it.group && path[0] === 'Talmud' && path.length === 1 ? 'talmud' : libBookIconFor(path)} />}
              <span className="en">{spellName(it.name)}</span>
              {it.he && <span className="he" dir="rtl">{it.he}</span>}
              <span className="chev" aria-hidden="true">{it.kind === 'category' ? '›' : ''}</span>
            </button>
            </div>
          ))}
          {items && !items.length && !msg && <div className="muted">Nothing here.</div>}
        </div>
      )}

      {book && (
        <div className="lib-book">
          {!shape && !msg && <div className="muted">Opening…</div>}
          {shape && <div className="lib-title"><span>{shape.title}</span>{shape.he && <span className="he" dir="rtl">{shape.he}</span>}</div>}
          {shape && offlineOn() && <Download shape={shape} />}
          {shape?.parshiyos && shape.parshiyos.length > 0 && (
            <>
              <div className="muted lib-hint">Parsha</div>
              <div className="lib-list parsha-list">
                {shape.parshiyos.map((p, i) => {
                  // A parsha (or an aliyah) opens its perek, at the pasuk where it begins.
                  const at = (ref: string) => { const m = ref.match(/^(.*) (\d+):(\d+)$/); if (m) void open(`${m[1]} ${m[2]}`, Number(m[3])); };
                  return (
                    <div key={p.name} className={`parsha ${openParsha === i ? 'on' : ''}`}>
                      <button className="lib-item book" onClick={() => setOpenParsha((v) => (v === i ? null : i))} aria-expanded={openParsha === i}>
                        <LibIcon small id="sefer" /><span className="en">{spellName(p.name)}</span>
                        {p.he && <span className="he" dir="rtl">{p.he}</span>}
                        <span className="chev" aria-hidden="true">{openParsha === i ? '▴' : '▾'}</span>
                      </button>
                      {openParsha === i && (
                        <div className="aliyos">
                          {!p.aliyos.length && <button className="aliyah first" disabled={busy} onClick={() => at(p.start)}>From the beginning <small>{p.start.replace(/^.* /, '')}</small></button>}
                          {p.aliyos.map((a, k) => (
                            <button key={a + k} className="aliyah" disabled={busy} onClick={() => at(a)}>{ALIYOS[k] ?? `Aliyah ${k + 1}`} <small>{a.replace(/^.* /, '')}</small></button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="muted lib-hint" style={{ marginTop: 16 }}>Or by perek</div>
            </>
          )}
          {shape?.kind === 'chapters' && (
            <>
              {!shape.parshiyos?.length && <div className="muted lib-hint">{UNIT_LABEL[shape.unit ?? ''] ?? shape.unit}</div>}
              <div className="lib-grid">
                {Array.from({ length: shape.count ?? 0 }, (_, i) => i + 1).map((n) => (
                  <button key={n} disabled={busy} onClick={() => open(`${shape.title} ${n}`)}>{n}</button>
                ))}
              </div>
            </>
          )}
          {shape?.kind === 'talmud' && (
            <>
              <div className="muted lib-hint">Daf (amud a / b)</div>
              <div className="lib-grid daf">
                {Array.from({ length: Math.max(0, (shape.lastDaf ?? 0) - 1) }, (_, i) => i + 2).map((d) => (
                  <span key={d} className="daf-cell">
                    <b>{d}</b>
                    <button disabled={busy} onClick={() => open(`${shape.title} ${d}a`)}>a</button>
                    {!(shape.endsOnA && d === shape.lastDaf) && <button disabled={busy} onClick={() => open(`${shape.title} ${d}b`)}>b</button>}
                  </span>
                ))}
              </div>
            </>
          )}
          {shape?.kind === 'parts' && (
            <div className="lib-list">
              {shape.parts?.map((p) => (
                <button key={p.name} className="lib-item category" onClick={() => setBook({ title: book.title, part: book.part ? `${book.part}|${p.name}` : p.name })}>
                  <span className="en">{p.name}</span>{p.he && <span className="he" dir="rtl">{p.he}</span>}<span className="chev">›</span>
                </button>
              ))}
            </div>
          )}
          {shape?.kind === 'open' && (
            <button className="btn primary" disabled={busy} onClick={() => open(shape.title)}>{busy ? 'Opening…' : 'Open'}</button>
          )}
        </div>
      )}
    </div>
  );
}
