// Nov 30: each meforesh with its Hebrew name and its own color, for the commentary buttons and cards (Rashi blue,
// Tosafos maroon, the rest bronze).
const HE: [RegExp, string, string][] = [
  [/^rashi\b/i, 'רש״י', 'rashi'], [/^tosafot yeshanim/i, 'תוספות ישנים', 'tosafos'], [/^piskei tosaf/i, 'פסקי תוספות', 'tosafos'], [/^tosafot yom tov|^tosfos yom tov/i, 'תוספות יום טוב', 'other'], [/^tosaf/i, 'תוספות', 'tosafos'], [/rashbam/i, 'רשב״ם', 'other'], [/ramban/i, 'רמב״ן', 'other'],
  [/rashba/i, 'רשב״א', 'other'], [/ritva/i, 'ריטב״א', 'other'], [/maharsha/i, 'מהרש״א', 'other'], [/chananel/i, 'רבינו חננאל', 'other'],
  [/steinsaltz/i, 'שטיינזלץ', 'other'], [/meiri/i, 'מאירי', 'other'], [/^ran\b/i, 'ר״ן', 'other'], [/bartenura/i, 'ברטנורא', 'other'],
  [/tosafot yom tov|tosfos yom tov/i, 'תוספות יום טוב', 'other'], [/ibn ezra/i, 'אבן עזרא', 'other'], [/sforno/i, 'ספורנו', 'other'],
  [/onkelos/i, 'אונקלוס', 'other'], [/radak/i, 'רד״ק', 'other'], [/malbim/i, 'מלבי״ם', 'other'], [/or hachaim/i, 'אור החיים', 'other'],
  [/^rosh\b|^rabbeinu asher/i, 'רא״ש', 'other'], [/^rif\b/i, 'רי״ף', 'other'], [/mishnah berurah/i, 'משנה ברורה', 'other'], [/metzudat david/i, 'מצודת דוד', 'other'],
  [/rambam/i, 'רמב״ם', 'other'], [/kli yakar/i, 'כלי יקר', 'other'], [/chizkuni/i, 'חזקוני', 'other'],
];

export function meforesh(label: string): { he: string; who: 'rashi' | 'tosafos' | 'other' } {
  const hit = HE.find(([re]) => re.test(label.trim()));
  return { he: hit?.[1] ?? '', who: (hit?.[2] as 'rashi' | 'tosafos' | 'other') ?? 'other' };
}
