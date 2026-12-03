import 'server-only';
// A browser for Sefaria's library: categories -> seforim -> perakim / dapim / parts. No AI.
import { indexWithCounts, rawIndex, sefariaToc } from './sefaria';

export interface LibItem { kind: 'category' | 'book'; name: string; he: string; group?: string; groupHe?: string } // group: a heading above it (Dec 3: the seder of a masechta)
// The parshiyos of a sefer of Chumash, from Sefaria's "Parasha" structure, in yeshivish names, with their aliyos.
export interface Parsha { name: string; he: string; start: string; end?: string; aliyos: string[] }
const PARSHA_NAMES: Record<string, string[]> = {
  Genesis: ['Bereishis', 'Noach', 'Lech Lecha', 'Vayeira', 'Chayei Sarah', 'Toldos', 'Vayeitzei', 'Vayishlach', 'Vayeishev', 'Mikeitz', 'Vayigash', 'Vayechi'],
  Exodus: ['Shemos', "Va'eira", 'Bo', 'Beshalach', 'Yisro', 'Mishpatim', 'Terumah', 'Tetzaveh', 'Ki Sisa', 'Vayakhel', 'Pekudei'],
  Leviticus: ['Vayikra', 'Tzav', 'Shemini', 'Tazria', 'Metzora', 'Acharei Mos', 'Kedoshim', 'Emor', 'Behar', 'Bechukosai'],
  Numbers: ['Bamidbar', 'Naso', "Beha'aloscha", "Shelach", 'Korach', 'Chukas', 'Balak', 'Pinchas', 'Matos', "Masei"],
  Deuteronomy: ['Devarim', "Va'eschanan", 'Eikev', "Re'eh", 'Shoftim', 'Ki Seitzei', 'Ki Savo', 'Nitzavim', 'Vayeilech', "Ha'azinu", "V'zos Habracha"],
};
const PARSHA_HE: Record<string, string[]> = {
  Genesis: ['בראשית', 'נח', 'לך לך', 'וירא', 'חיי שרה', 'תולדות', 'ויצא', 'וישלח', 'וישב', 'מקץ', 'ויגש', 'ויחי'],
  Exodus: ['שמות', 'וארא', 'בא', 'בשלח', 'יתרו', 'משפטים', 'תרומה', 'תצוה', 'כי תשא', 'ויקהל', 'פקודי'],
  Leviticus: ['ויקרא', 'צו', 'שמיני', 'תזריע', 'מצורע', 'אחרי מות', 'קדושים', 'אמור', 'בהר', 'בחוקותי'],
  Numbers: ['במדבר', 'נשא', 'בהעלותך', 'שלח', 'קרח', 'חקת', 'בלק', 'פינחס', 'מטות', 'מסעי'],
  Deuteronomy: ['דברים', 'ואתחנן', 'עקב', 'ראה', 'שופטים', 'כי תצא', 'כי תבוא', 'נצבים', 'וילך', 'האזינו', 'וזאת הברכה'],
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function parshiyosOf(title: string, idx: any): Parsha[] {
  const nodes = idx?.alt_structs?.Parasha?.nodes;
  if (!Array.isArray(nodes)) return [];
  const names = PARSHA_NAMES[title] ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return nodes.map((n: any, i: number) => {
    const titles: { text: string; lang: string; primary?: boolean }[] = Array.isArray(n.titles) ? n.titles : [];
    const en = names.length === nodes.length ? names[i] : String(n.sharedTitle ?? n.title ?? titles.find((t) => t.lang === 'en')?.text ?? '');
    const heList = PARSHA_HE[title] ?? [];
    const he = heList.length === nodes.length ? heList[i] : String(n.heTitle ?? titles.find((t) => t.lang === 'he' && t.primary)?.text ?? titles.find((t) => t.lang === 'he')?.text ?? '');
    const whole = String(n.wholeRef ?? (Array.isArray(n.refs) ? n.refs[0] : '') ?? '');
    const start = whole.replace(/-.*$/, '');
    const aliyos = Array.isArray(n.refs) ? n.refs.map((r: string) => String(r).replace(/-.*$/, '')) : [];
    // Dec 3: where it ends (Shnayim Mikra's parsha picker): "Genesis 1:1-6:8" → "Genesis 6:8"; "Deuteronomy 31:1-30" → "Deuteronomy 31:30"
    const em = whole.match(/^(.*?) (\d+):\d+-(?:(\d+):)?(\d+)$/);
    const end = em ? `${em[1]} ${em[3] ?? em[2]}:${em[4]}` : undefined;
    return { name: en, he, start, end, aliyos };
  }).filter((p: Parsha) => p.name && /\d+:\d+$/.test(p.start));
}

export interface BookShape {
  parshiyos?: Parsha[];
  title: string; he: string;
  // chapters: perek/chapter numbers 1..count; talmud: dapim 2..lastDaf (a/b); parts: named sections
  kind: 'chapters' | 'talmud' | 'parts' | 'open';
  count?: number; lastDaf?: number; unit?: string;
  endsOnA?: boolean; // talmud: the masechta ends on amud a of its last daf (there is no amud b)
  parts?: { name: string; he: string }[];
}

// Categories that are modern or reference material are left out of the browser (the approved-source rules still apply when opening).
const HIDDEN = /Modern|Contemporary|Reference|Second Temple|Dictionary|Academic|Translations/i;
const ORDER = ['Tanakh', 'Mishnah', 'Talmud', 'Midrash', 'Halakhah', 'Kabbalah', 'Liturgy', 'Jewish Thought', 'Tosefta', 'Chasidut', 'Musar', 'Responsa'];

export async function libraryList(path: string[]): Promise<LibItem[]> {
  const toc: any[] = await sefariaToc();
  const kids = (n: any): any[] => (Array.isArray(n?.contents) ? n.contents : []);
  // Dec 3: Talmud opens straight on every masechta of the Bavli, seder by seder; then the Bavli's other shelves, and
  // the Yerushalmi (and the rest of Talmud) last. A shelf picked from there is found under Talmud or under the Bavli.
  if (path.length === 1 && path[0] === 'Talmud') {
    const talmud = toc.find((n) => n.category === 'Talmud');
    const bavli = kids(talmud).find((n) => n.category === 'Bavli');
    if (bavli) {
      const out: LibItem[] = [];
      for (const sd of kids(bavli).filter((n) => n.category && /^Seder /i.test(n.category))) {
        for (const b of kids(sd).filter((n) => n.title && !n.category)) out.push({ kind: 'book', name: String(b.title), he: String(b.heTitle ?? ''), group: String(sd.category).replace(/^Seder /i, 'Seder '), groupHe: String(sd.heCategory ?? '') });
      }
      const shelf = (n: any): LibItem => ({ kind: 'category', name: String(n.category), he: String(n.heCategory ?? ''), group: 'More', groupHe: '' });
      const more = kids(bavli).filter((n) => n.category && !/^Seder /i.test(n.category) && !HIDDEN.test(n.category)).map(shelf);
      const rest = kids(talmud).filter((n) => n.category && n.category !== 'Bavli' && !HIDDEN.test(n.category)).sort((a, b) => (a.category === 'Yerushalmi' ? 1 : 0) - (b.category === 'Yerushalmi' ? 1 : 0)).map(shelf);
      if (out.length) return [...out, ...more, ...rest];
    }
  }
  let level: any[] = toc;
  for (let i = 0; i < path.length; i++) {
    const p = path[i];
    let next = level.find((n) => n.category === p);
    if (!next && i === 1 && path[0] === 'Talmud') next = kids(level.find((n) => n.category === 'Bavli')).find((n) => n.category === p);
    if (!next) return [];
    level = kids(next);
  }
  const items: LibItem[] = level
    .filter((n) => (n.category ? !HIDDEN.test(n.category) : !!n.title))
    .map((n) => (n.category
      ? { kind: 'category' as const, name: String(n.category), he: String(n.heCategory ?? '') }
      : { kind: 'book' as const, name: String(n.title), he: String(n.heTitle ?? '') }));
  if (!path.length) items.sort((a, b) => (ORDER.indexOf(a.name) + 1 || 99) - (ORDER.indexOf(b.name) + 1 || 99));
  return items;
}

const nodeName = (n: any): { name: string; he: string } => ({
  name: String(n?.title ?? n?.titles?.find((x: any) => x.lang === 'en' && x.primary)?.text ?? ''),
  he: String(n?.heTitle ?? n?.titles?.find((x: any) => x.lang === 'he' && x.primary)?.text ?? ''),
});
const isDefault = (n: any) => n?.default === true || !nodeName(n).name;
const DEFAULT_PART = '(main text)';

// How many sections (chapters, simanim…) a part has: from its lengths, or from Sefaria's content counts.
function sectionCount(node: any, counted: any): number {
  const lengths: number[] = Array.isArray(node?.lengths) ? node.lengths : [];
  if (lengths[0]) return lengths[0];
  const cc = counted?.content_counts ?? node?.content_counts;
  return Array.isArray(cc) ? cc.length : 0;
}

function shapeOf(title: string, he: string, node: any, counted: any): BookShape {
  const nodes: any[] = Array.isArray(node?.nodes) ? node.nodes : [];
  if (nodes.length) {
    return { title, he, kind: 'parts', parts: nodes.map((n) => (isDefault(n) ? { name: DEFAULT_PART, he: '' } : nodeName(n))).filter((p) => p.name) };
  }
  const types: string[] = Array.isArray(node?.addressTypes) ? node.addressTypes : [];
  const unitName = String((node?.sectionNames ?? [])[0] ?? 'Chapter');
  const count = sectionCount(node, counted);
  if (types[0] === 'Talmud') {
    // Sections are counted in amudim from 1a; the Gemara starts at 2a.
    return { title, he, kind: 'talmud', lastDaf: count ? Math.ceil(count / 2) : 0, endsOnA: count % 2 === 1, unit: 'Daf' };
  }
  if (count && (node?.depth ?? 2) > 1) return { title, he, kind: 'chapters', count, unit: unitName };
  return { title, he, kind: 'open' };
}

// Find a part by its path of names ("Positive Commandments", or "Part I|Chapter 2"), in both the plain and counted index.
function findPart(node: any, names: string[]): any {
  let n = node;
  for (const name of names) {
    const kids: any[] = Array.isArray(n?.nodes) ? n.nodes : [];
    n = kids.find((k) => (name === DEFAULT_PART ? isDefault(k) : nodeName(k).name === name)) ?? null;
    if (!n) return null;
  }
  return n;
}

// The shape of a sefer (or one named part of it): how to pick a place in it.
export async function bookShape(title: string, part?: string): Promise<BookShape> {
  const [idx, counted] = await Promise.all([rawIndex(title), indexWithCounts(title).catch(() => null)]);
  const name = String(idx?.title ?? title);
  const he = String(idx?.heTitle ?? idx?.schema?.heTitle ?? '');
  if (!part) {
    const sh = shapeOf(name, he, idx?.schema, counted?.schema);
    const parshiyos = parshiyosOf(name, idx);
    return parshiyos.length ? { ...sh, parshiyos } : sh;
  }
  const names = part.split('|');
  const node = findPart(idx?.schema, names);
  const cnode = findPart(counted?.schema, names);
  // A reference names each part, except the unnamed main text: "Mesillat Yesharim 3", "Sefer HaMitzvot, Positive Commandments 1".
  const refTitle = [name, ...names.filter((x) => x !== DEFAULT_PART)].join(', ');
  if (!node) return { title: refTitle, he, kind: 'open' };
  return shapeOf(refTitle, `${he}${nodeName(node).he ? `, ${nodeName(node).he}` : ''}`, node, cnode);
}
