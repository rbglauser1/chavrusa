// Nov 28: today's place in the Gemara learning programs that Sefaria's calendar doesn't carry, worked out from the date.
// - Amud HaYomi (Dirshu): one amud every day, no days off, in the order of Shas. Anchor: Sukkah 2a on Monday
//   19 Oct 2026 (checked against Hebcal: Yoma 38a on 10 Jul 2026, Rosh Hashanah 22a on 4 Jun 2027).
// - Oraysa (Amud v'Chazara): one amud Sunday to Thursday; Friday and Shabbos are chazara of the week. Anchor:
//   Kiddushin 2a on Sunday 1 Nov 2026. (Yom Tov breaks aren't known here, so later in the year it may drift: the
//   item says so. After Kiddushin, until the next masechta is known, it gives none.)

// [masechta (Sefaria's name), first daf, last daf, last amud] in the order of Shas (Vilna).
const SHAS: [string, number, number, 'a' | 'b'][] = [
  ['Berakhot', 2, 64, 'a'], ['Shabbat', 2, 157, 'b'], ['Eruvin', 2, 105, 'a'], ['Pesachim', 2, 121, 'b'], ['Yoma', 2, 88, 'a'],
  ['Sukkah', 2, 56, 'b'], ['Beitzah', 2, 40, 'b'], ['Rosh Hashanah', 2, 35, 'a'], ['Taanit', 2, 31, 'a'], ['Megillah', 2, 32, 'a'],
  ['Moed Katan', 2, 29, 'a'], ['Chagigah', 2, 27, 'a'], ['Yevamot', 2, 122, 'b'], ['Ketubot', 2, 112, 'b'], ['Nedarim', 2, 91, 'b'],
  ['Nazir', 2, 66, 'b'], ['Sotah', 2, 49, 'b'], ['Gittin', 2, 90, 'b'], ['Kiddushin', 2, 82, 'b'], ['Bava Kamma', 2, 119, 'b'],
  ['Bava Metzia', 2, 119, 'a'], ['Bava Batra', 2, 176, 'b'], ['Sanhedrin', 2, 113, 'b'], ['Makkot', 2, 24, 'b'], ['Shevuot', 2, 49, 'b'],
  ['Avodah Zarah', 2, 76, 'b'], ['Horayot', 2, 14, 'a'], ['Zevachim', 2, 120, 'b'], ['Menachot', 2, 110, 'a'], ['Chullin', 2, 142, 'a'],
  ['Bekhorot', 2, 61, 'a'], ['Arakhin', 2, 34, 'a'], ['Temurah', 2, 34, 'a'], ['Keritot', 2, 28, 'b'], ['Meilah', 2, 22, 'a'], ['Niddah', 2, 73, 'a'],
];
const amudim = (m: (typeof SHAS)[number]) => (m[2] - m[1]) * 2 + (m[3] === 'b' ? 2 : 1);
/** The k-th amud (0 = first) from the start of a masechta onward, through the rest of Shas. */
function amudFrom(start: string, k: number, onlyThis = false): string | null {
  let i = SHAS.findIndex((m) => m[0] === start);
  if (i < 0 || k < 0) return null;
  while (i < SHAS.length) {
    const n = amudim(SHAS[i]);
    if (k < n) return `${SHAS[i][0]} ${SHAS[i][1] + Math.floor(k / 2)}${k % 2 ? 'b' : 'a'}`;
    if (onlyThis) return null;
    k -= n; i++;
  }
  return null;
}
const dayNo = (iso: string) => Math.floor(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);

export function amudHaYomi(iso: string): string | null { return amudFrom('Sukkah', dayNo(iso) - dayNo('2026-10-19')); }

/** Oraysa: the amud of the day, or on Friday and Shabbos the week's chazara (from → to). */
export function oraysa(iso: string): { ref: string; chazara?: string } | null {
  const d = dayNo(iso), start = dayNo('2026-11-01'); // a Sunday
  if (d < start) return null;
  const weeks = Math.floor((d - start) / 7), dow = (d - start) % 7; // 0 = Sunday … 6 = Shabbos
  if (dow <= 4) { const r = amudFrom('Kiddushin', weeks * 5 + dow, true); return r ? { ref: r } : null; }
  const from = amudFrom('Kiddushin', weeks * 5, true), to = amudFrom('Kiddushin', weeks * 5 + 4, true);
  return from && to ? { ref: from, chazara: `${from} – ${to.replace(/^.* /, '')}` } : null;
}
