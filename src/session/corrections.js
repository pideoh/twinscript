// Corrections made by hand to the text of a line of a stopped session: when they are offered, what a
// line keeps, and whether its translation still matches. Pure, DOM-free; the editor on the page is
// src/ui/line-editor.js.
//
// The model: `src` is always the text shown, summarized and exported; `was` is there only on a
// corrected line and is the text that was recognized. Correcting a line again leaves `was` as it is,
// and putting the recognized text back removes it. A corrected line is never half translated: its
// translation is dropped with the text it was made from, and stays empty if the new one fails.

// Offered for a stopped session with something said in it.
export const canCorrect = (sess, running) => !running && !!sess?.segments?.some((seg) => seg.src);

// A line is one paragraph: typed or pasted line breaks and runs of spaces become one space.
export const cleanLine = (text) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();

export const isCorrected = (seg) => seg.was !== undefined;
export const recognizedText = (seg) => seg.was ?? seg.src;
export const correctedCount = (sess) => (sess?.segments ?? []).filter(isCorrected).length;

// Whether a line saved as `text` has to be translated (again): the session is translated, and the
// text changed or there is no translation (an earlier attempt failed).
export const needsTranslation = (seg, text, translated) => translated && (text !== seg.src || !seg.tgt);

/** Gives a line the text typed for it (already cleaned, not empty). Returns whether the line changed. */
export function correctLine(seg, text) {
  if (!text || text === seg.src) return false;
  const was = recognizedText(seg);
  seg.src = text;
  if (text === was) delete seg.was;
  else seg.was = was;
  return true;
}

/** Drops a line's translation, whatever its shape (one line, or one per target language). */
export function dropTranslation(seg) {
  seg.tgt = '';
  delete seg.tgts;
  delete seg.lang;
}
