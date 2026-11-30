// Mikraos Gedolos (Chumash): the meforshim the learner can put on his page (Settings → the page's "Meforshim" panel).
// `title` gives Sefaria's name for the commentary on a book; the default page has the first five.
export interface Meforesh { id: string; he: string; name: string; title: (book: string) => string; nach?: boolean; torahToo?: boolean }
export const MEFORSHIM: Meforesh[] = [
  { id: 'Rashi', he: 'רש״י', name: 'Rashi', title: (b) => `Rashi on ${b}`, nach: true },
  { id: 'Ramban', he: 'רמב״ן', name: 'Ramban', title: (b) => `Ramban on ${b}` },
  { id: 'Ibn Ezra', he: 'אבן עזרא', name: 'Ibn Ezra', title: (b) => `Ibn Ezra on ${b}`, nach: true },
  { id: 'Sforno', he: 'ספורנו', name: 'Sforno', title: (b) => `Sforno on ${b}` },
  { id: 'Or HaChaim', he: 'אור החיים', name: 'Ohr HaChaim', title: (b) => `Or HaChaim on ${b}` },
  { id: 'Rashbam', he: 'רשב״ם', name: 'Rashbam', title: (b) => `Rashbam on ${b}` },
  { id: 'Kli Yakar', he: 'כלי יקר', name: 'Kli Yakar', title: (b) => `Kli Yakar on ${b}` },
  { id: 'Daat Zekenim', he: 'דעת זקנים', name: 'Daas Zekeinim', title: (b) => `Da'at Zekenim on ${b}` },
  { id: 'Baal HaTurim', he: 'בעל הטורים', name: 'Baal HaTurim', title: (b) => `Ba'al HaTurim on ${b}` },
  { id: 'Chizkuni', he: 'חזקוני', name: 'Chizkuni', title: (b) => `Chizkuni, ${b}` },
  { id: 'Siftei Chakhamim', he: 'שפתי חכמים', name: 'Sifsei Chachamim', title: (b) => `Siftei Chakhamim, ${b}` },
  { id: 'Haamek Davar', he: 'העמק דבר', name: 'Haamek Davar', title: (b) => `Haamek Davar on ${b}` },
  { id: 'Malbim', he: 'מלבי״ם', name: 'Malbim', title: (b) => `Malbim on ${b}`, nach: true },
  { id: 'Tur HaArokh', he: 'טור הארוך', name: 'Tur HaAroch', title: (b) => `Tur HaArokh, ${b}` },
];
export const MG_DEFAULT = ['Rashi', 'Ramban', 'Ibn Ezra', 'Sforno', 'Or HaChaim'];

// Nov 29: Mikraos Gedolos on all of Tanach. Nach has its own meforshim (Radak, the Metzudos, Ralbag) and its own
// Targum (Targum Yonasan on Neviim; the Targum on Ketuvim), and its own default page.
export const NACH_MEFORSHIM: Meforesh[] = [
  { id: 'Radak', he: 'רד״ק', name: 'Radak', title: (b) => `Radak on ${b}`, nach: true },
  { id: 'Metzudat David', he: 'מצודת דוד', name: 'Metzudas Dovid', title: (b) => `Metzudat David on ${b}`, nach: true },
  { id: 'Metzudat Zion', he: 'מצודת ציון', name: 'Metzudas Tziyon', title: (b) => `Metzudat Zion on ${b}`, nach: true },
  { id: 'Ralbag', he: 'רלב״ג', name: 'Ralbag', title: (b) => `Ralbag on ${b}`, nach: true },
];
export const ALL_MEFORSHIM: Meforesh[] = [...MEFORSHIM, ...NACH_MEFORSHIM];
export const MG_DEFAULT_NACH = ['Rashi', 'Radak', 'Metzudat David', 'Metzudat Zion', 'Malbim'];
export const TORAH_LEN: Record<string, number> = { Genesis: 50, Exodus: 40, Leviticus: 27, Numbers: 36, Deuteronomy: 34 };
export const NEVIIM_LEN: Record<string, number> = { Joshua: 24, Judges: 21, 'I Samuel': 31, 'II Samuel': 24, 'I Kings': 22, 'II Kings': 25, Isaiah: 66, Jeremiah: 52, Ezekiel: 48, Hosea: 14, Joel: 4, Amos: 9, Obadiah: 1, Jonah: 4, Micah: 7, Nahum: 3, Habakkuk: 3, Zephaniah: 3, Haggai: 2, Zechariah: 14, Malachi: 3 };
export const KETUVIM_LEN: Record<string, number> = { Psalms: 150, Proverbs: 31, Job: 42, 'Song of Songs': 8, Ruth: 4, Lamentations: 5, Ecclesiastes: 12, Esther: 10, Daniel: 12, Ezra: 10, Nehemiah: 13, 'I Chronicles': 29, 'II Chronicles': 36 };
export const TANACH_LEN: Record<string, number> = { ...TORAH_LEN, ...NEVIIM_LEN, ...KETUVIM_LEN };
const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A perek of Tanach ("Isaiah 40"), with or without a pasuk: book and perek, or null. */
export function mgPlace(ref: string): { book: string; perek: number; torah: boolean } | null {
  const m = ref.match(new RegExp(`^(${Object.keys(TANACH_LEN).map(esc).join('|')}) (\\d+)(?::|$)`));
  return m ? { book: m[1], perek: Number(m[2]), torah: m[1] in TORAH_LEN } : null;
}
/** The meforshim that can go on this book's page (Chumash: the Chumash list; Nach: Rashi, Ibn Ezra, Malbim and Nach's own). */
export const meforshimFor = (torah: boolean) => (torah ? MEFORSHIM : ALL_MEFORSHIM.filter((m) => m.nach));
/** The Targum beside the pesukim, and Sefaria's names to try for it (the first one that's there is used). */
export function targumFor(book: string): { name: string; he: string; titles: string[] } | null {
  if (book in TORAH_LEN) return { name: 'Onkelos', he: 'אונקלוס', titles: [`Onkelos ${book}`] };
  if (book in NEVIIM_LEN) return { name: 'Targum Yonasan', he: 'תרגום יונתן', titles: [`Targum Jonathan on ${book}`] };
  if (['Daniel', 'Ezra', 'Nehemiah'].includes(book)) return null; // no Targum on these
  const t = book.replace(/^(I|II) Chronicles$/, 'Chronicles');
  return { name: 'Targum', he: 'תרגום', titles: [`Aramaic Targum to ${book}`, `Aramaic Targum to ${t}`, `Targum ${book}`] };
}

