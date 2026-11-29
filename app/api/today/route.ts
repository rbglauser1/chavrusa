import { NextRequest, NextResponse } from 'next/server';
import { amudHaYomi, oraysa } from '@/lib/yomi';

export const runtime = 'nodejs';

// Nov 28: Library → 📅 Today's learning: Daf Yomi, Amud HaYomi, Oraysa, Mishnah Yomis and the parsha, for the learner's
// own date (?d=YYYY-MM-DD, so after dark in New York it isn't already tomorrow). Daf Yomi, Mishnah and the parsha come
// from Sefaria's calendar; the amud programs are worked out from the date (lib/yomi).
type Item = { id: string; title: string; display: string; ref: string; focus?: number; note?: string; range?: string };
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('d') ?? '';
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : new Date().toISOString().slice(0, 10);
  const [y, m, d] = iso.split('-').map(Number);
  let cal: any[] = [];
  try {
    const r = await fetch(`https://www.sefaria.org/api/calendars?year=${y}&month=${m}&day=${d}&diaspora=1`, { next: { revalidate: 3600 } } as RequestInit);
    cal = (await r.json())?.calendar_items ?? [];
  } catch { /* the computed ones still come */ }
  const find = (re: RegExp) => cal.find((c) => re.test(String(c?.title?.en ?? '')));
  // A range ("Genesis 32:4-36:43", "Mishnah Kelim 17:4-5") opens at its first chapter, on its first verse.
  const at = (ref: string): { ref: string; focus?: number } => { const mm = ref.match(/^(.*? \d+):(\d+)/); return mm ? { ref: mm[1], focus: Number(mm[2]) } : { ref: ref.replace(/-.*$/, '') }; };
  const items: Item[] = [];
  const daf = find(/^Daf Yomi$/i);
  if (daf?.ref) items.push({ id: 'daf', title: 'Daf Yomi', display: String(daf.displayValue?.en ?? daf.ref), ref: `${String(daf.ref).replace(/-.*$/, '').replace(/(\d+)$/, '$1a')}` });
  const amud = amudHaYomi(iso);
  if (amud) items.push({ id: 'amud', title: 'Amud Yomi (Dirshu Amud HaYomi)', display: amud, ref: amud });
  const ory = oraysa(iso);
  if (ory) items.push({ id: 'oraysa', title: 'Oraysa', display: ory.chazara ? `Chazara: ${ory.chazara}` : ory.ref, ref: ory.ref, note: 'Worked out from the Oraysa calendar (Sunday to Thursday); around Yom Tov, check it against yours.' });
  const mish = find(/Mishnah/i);
  if (mish?.ref) items.push({ id: 'mishnah', title: 'Mishnah Yomis', display: String(mish.displayValue?.en ?? mish.ref), ...at(String(mish.ref)) });
  const par = find(/Parashat Hashavua/i);
  if (par?.ref) items.push({ id: 'parsha', title: 'Parshas Hashavua', display: String(par.displayValue?.en ?? ''), ...at(String(par.ref)), range: String(par.ref) });
  return NextResponse.json({ date: iso, items });
}
