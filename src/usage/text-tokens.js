// An estimate of how many tokens the live transcription bills for the text it recognized. The live
// connection reports no usage, so the app counts from the text itself. Pure, DOM-free.
//
// Measured on 2027-01-01 against the usage page of Google AI Studio, five minutes each of Japanese,
// English and silence: the output billed is the tokens of the final results (834 counted, 836 billed;
// 845 and 847; next to none for silence). The interim results, about 14 times as much text, are not
// billed.
//
// The weights are fitted to the service's token counter. Japanese varies most (0.4 per character for
// words in katakana, about 1 where the recognizer puts spaces between words, which are counted
// separately for that reason), so a single sentence can be off by a third; on three recognized clips
// of 75 seconds the estimate was within 4 %.

const CJK = '[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}ー、。！？「」]'; // written without spaces
const DENSE_CHARS = new RegExp(`${CJK}|\\p{Script=Hangul}`, 'gu');
const GAPS = new RegExp(`(?<=${CJK})\\s+(?=${CJK})`, 'gu');

const PER_DENSE_CHAR = 0.65; // a character of a script in which one carries a syllable or a word
const PER_GAP = 0.5; // a space put between two characters of a script written without
const PER_CHAR = 0.25; // any other character that is not a space

const count = (text, pattern) => text.match(pattern)?.length ?? 0;

/** The tokens `text` is estimated to have; not rounded, so that short texts add up. */
export function estimateTokens(text) {
  const dense = count(text, DENSE_CHARS);
  const others = [...text.replace(/\s+/g, '')].length - dense;
  return dense * PER_DENSE_CHAR + count(text, GAPS) * PER_GAP + others * PER_CHAR;
}
