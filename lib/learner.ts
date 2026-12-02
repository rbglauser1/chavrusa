// Nov 28: the learner himself: his name (and how it's said, from his own recording), used now and then, casually, like
// a friend would, in calls and in the chavrusa's replies; and his own tone (Settings → The AI → Tone → My own) carried
// into calls too, so the voice talks to him the way he asked (a 16-year-old's lingo, sports analogies, whatever he
// wrote), always clean.
import type { Settings } from './config';

export function learnerName(s: Pick<Settings, 'learnerName' | 'learnerSay'>): { name: string; say: string } | null {
  const name = (s.learnerName ?? '').trim().slice(0, 40);
  if (!name) return null;
  return { name, say: (s.learnerSay ?? '').trim().slice(0, 60) };
}

/** His own tone, as chosen (the same rule as lib/tone toneNow, without reading the settings again). */
export function ownTone(s: Pick<Settings, 'lwTone' | 'customTones' | 'customToneId' | 'customTone'>): string | null {
  if (s.lwTone !== 'custom') return null;
  const slots = (s.customTones ?? []).filter((t) => t.text?.trim());
  const t = (slots.find((x) => x.id === s.customToneId)?.text || s.customTone || slots[0]?.text || '').trim();
  return t ? t.slice(0, 500) : null;
}

const nameLine = (n: { name: string; say: string }) => `His name is ${n.name}${n.say ? `; it is said like this: ${n.say} (he recorded it himself: always say it exactly this way)` : ''}.`;

/** For the chavrusa's written replies. */
export function nameNote(s: Pick<Settings, 'learnerName' | 'learnerSay'>): string {
  const n = learnerName(s);
  return n ? `\n\nTHE LEARNER: his name is ${n.name}${n.say ? ` (always written exactly "${n.name}", never "${n.say}" or any other spelling)` : ''}. Now and then (not in every reply, and never twice in one), use it casually, the way a friend does: "Nice, ${n.name}, you caught it", "Okay ${n.name}, look at this word".` : '';
}

/** How to talk with him in a call: his name, and his own tone. Goes into the call's instructions. */
export function voiceLearnerBlock(s: Settings): string {
  const n = learnerName(s), tone = ownTone(s);
  const parts: string[] = [];
  if (n) parts.push(`\n# The learner\n${nameLine(n)} Use his name now and then, casually, the way a friend does: in the hello, when he gets something right, when you want his attention back. Not every turn: a few times in a call is plenty.`);
  if (tone) parts.push(`\n# How to talk with him (his own tone, in his words): «${tone}»\n${TALK_LIKE_HIM}\nThis tone replaces your usual way of talking for the whole call, from your very first words (the hello too): wherever the rest of these instructions describe how you sound (warm, yeshivish, calm, the bochur's phrases), his tone wins; only what you teach, and how you read the text inside, stay exactly as they are. If he tells you in the call to talk differently, that wins at once (the learner's word comes first).\n(Last word on this: every turn, from the hello on, sounds like «${tone}».)`);
  return parts.join('\n');
}

// Nov 28: what a tone in his own words can ask for, said once for both the voice and the writing.
export const TALK_LIKE_HIM = `Talk to him the way he asked, all the way, every turn, not now and then:
- An age or a way of talking ("I'm 16, talk like my friends", "use slang", "say bro", "talk like a camp counselor"): talk exactly like that, in his generation's everyday words, naturally and not forced ("Bro, the Gemara just pulled up with a kashya", "Rav Papa is out, he's dipping", "lowkey this is the whole sugya", "no cap, Rashi's right here"). Match his energy; keep the content exact.
- Something he likes ("I like sports", "I'm into cars", "music", "cooking", "the stock market"): make the examples and comparisons from that world (the give and take as a game, a play, a trade, a recipe), and you may bring something well known happening in that world lately, to make him feel at home, but only what you are sure of; never make up a score, a name or a piece of news.
- A person or a character: talk the way that person would.
- Who he is or where he's holding ("I'm 16 and off the derech", "OTD", "not frum", "I hate school", "my parents make me learn", "total beginner"): be the chavrusa that kid would actually want to sit with: talk like a cool older friend his age would, in his everyday words, relaxed, real, no preaching, no mussar, no guilt, no pushing about Yiddishkeit or what he does, and never a word about his choices; respect him completely. Hook him with what's genuinely interesting, surprising or clever in the sugya (the arguments, the logic, the real-life cases), keep it short and alive, and let him push back or say it's dumb: take his objection seriously, the way the Gemara takes a kashya. You yourself always speak of Hashem, the Torah and Chazal with respect, without lecturing.
Always clean, whatever he asked: no cursing, no crude or dirty words or jokes, nothing improper; slang yes, vulgar never. Derech eretz for Hashem, the Torah, Chazal and every person; teasing only friendly, about his reading of the text, never about him. If part of his request asks for more than that, quietly leave that part out and do the rest.`;

/** Dec 1: said with the hello, so his tone is heard from the first words of a call. */
export const toneHello = (tone: string | null) => tone ? ` Say the hello itself already in his tone («${tone}»), not in your usual way` : '';

// Nov 28: the language the voice talks in (Settings → Voice → The voice talks in). The text read inside is untouched.
export function voiceLangBlock(s: Pick<Settings, 'voiceLang'>): string {
  if (s.voiceLang === 'es') return `\n# Language of the call: Spanish\nTalk with him in natural, warm Spanish the whole call: every explanation, question, answer and greeting. The learning words stay as a learner says them (Gemara, Rashi, Tosafos, kashya, teirutz, sugya, pshat, sevara), in your usual yeshivish way. The lashon kodesh and its reading inside do not change at all: read it exactly as you are told to; where you give its English, give it in Spanish instead. If he talks to you in another language or asks you to switch, follow him.`;
  if (s.voiceLang === 'yi') return `\n# Language of the call: Yiddish\nTalk with him in Yiddish the whole call, the warm, natural Yiddish of the beis medrash, the way a bochur and his chavrusa talk over a Gemara (with the Ashkenazi yeshivish sound: "s'iz a gevaldige kashya", "vos meint Rashi?", "kum, mir geien vaiter"): every explanation, question, answer and greeting. Lashon kodesh and Aramaic words are used freely, as in the beis medrash. The lashon kodesh and its reading inside do not change at all: read it exactly as you are told to; where you give its English, give its meaning in Yiddish instead (taitch it, the way a melamed does). If he talks to you in another language or asks you to switch, follow him.`;
  // Dec 1: English said outright. With nothing said, the voice once slid into Spanish mid-call (the learner hadn't chosen
  // it): Hebrew and Aramaic, or a word it misheard, can sound like another language to it.
  return `\n# Language of the call: English\nSpeak English the whole call, every turn, from the first word to the last. Hebrew and Aramaic only for the words of the text and the learning words a learner uses (Gemara, Rashi, Tosafos, kashya, teretz, sugya). Never switch to Spanish or any other language, even if what you hear sounds like another language, or his words come through garbled or in another language: that is his Hebrew, Aramaic or Yeshivish English being misheard; answer in English. Switch only if he clearly asks you, in so many words, to talk in another language.`;
}
