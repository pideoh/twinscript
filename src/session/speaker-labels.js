// A session's speaker labels as the app shows and edits them: whether it has any, the name shown
// for a speaker, how a renamed speaker's name is cleaned, and the corrections made by hand: a speaker
// added by hand, lines given to a speaker (one or a range), speakers merged, and speakers left with
// no line dropped. Telling the speakers apart is src/session/speakers.js. Pure, DOM-free; the
// functions that correct change the session they are given.
//
// A session with labels has `speakerLabels: { speakers: [{ id, name, byHand? }], madeAt?, uncertain?,
// model? }` and each of its segments the id of its `speaker` (none when it could not be told). Ids
// are `s1`, `s2`, ...; an empty name is the default one, "Speaker n", with n from the id, so it does
// not change when another speaker is dropped (an id of another form counts by its place in the list).
// A speaker added by hand has `byHand: true` and no label from the service: a rebuilt transcript has
// it only where its lines are from a stretch without a recording (src/session/rebuild.js). A session whose speakers were all added by hand has no `madeAt`, `uncertain` or `model`.

export const MAX_SPEAKER_NAME = 40;

export const hasLabels = (sess) => Array.isArray(sess?.speakerLabels?.speakers);

// The name shown for speaker `id` of `sess`, or '' for none (no labels, no id, or an id not in
// the list). t(key, params): i18n, for the default name.
export function speakerName(sess, id, t) {
  const list = hasLabels(sess) && id ? sess.speakerLabels.speakers : [];
  const i = list.findIndex((s) => s.id === id);
  return i === -1 ? '' : list[i].name || t('speakers.default', { n: defaultNumber(list, i) });
}

const idNumber = (id) => Number(/^s(\d+)$/.exec(id ?? '')?.[1]) || 0;

// The n of the default name "Speaker n" of the i-th speaker of `list`.
export const defaultNumber = (list, i) => idNumber(list[i]?.id) || i + 1;

// A name as typed in the editor, as it is kept: runs of white space made one space, trimmed, and
// at most MAX_SPEAKER_NAME characters. An empty result means the default name.
export const cleanSpeakerName = (value) => value.replace(/\s+/g, ' ').trim().slice(0, MAX_SPEAKER_NAME);

// ---------- Corrections by hand ----------

// Whether a speaker can be added by hand to `sess`: a stopped session with a line, labelled or not.
export const canAddSpeaker = (sess, running) => !running && !!sess?.segments?.some((seg) => seg.src);

// Adds a speaker named `name` (cleaned) by hand to `sess`, giving it labels if it has none, and
// returns its id. It has no line yet: assignLines gives it some (and drops it if it still has none).
export function addSpeaker(sess, name) {
  if (!hasLabels(sess)) sess.speakerLabels = { speakers: [] };
  const list = sess.speakerLabels.speakers;
  const id = `s${Math.max(0, ...list.map((s) => idNumber(s.id))) + 1}`;
  list.push({ id, name: cleanSpeakerName(name), byHand: true });
  return id;
}

const between = (sess, from, to) => sess.segments.slice(Math.max(0, Math.min(from, to)), Math.max(from, to) + 1);

// Gives the lines of `sess` from index `from` to index `to` (in either order, both included) to the
// speaker `id`; an empty id takes their speaker away. Speakers left with no line are dropped.
export function assignLines(sess, from, to, id) {
  for (const seg of between(sess, from, to)) {
    if (id) seg.speaker = id;
    else delete seg.speaker;
  }
  dropSpeakersWithoutLines(sess);
}

// The one speaker of the lines `from` to `to` (either order): its id, '' when none of them has one,
// or null when they have different speakers.
export function speakerOfLines(sess, from, to) {
  const ids = new Set(between(sess, from, to).map((seg) => seg.speaker ?? ''));
  return ids.size === 1 ? [...ids][0] : null;
}

// Merges speakers: for each [from, into] of `merges`, in order, every line of `from` goes to `into`
// and `from` is dropped; `into` keeps its name. A merge into a speaker merged away earlier goes to
// where that one went; one of a speaker into itself, or of one no longer listed, does nothing.
export function mergeSpeakers(sess, merges) {
  if (!hasLabels(sess)) return;
  const went = new Map();
  const listed = (id) => sess.speakerLabels.speakers.some((s) => s.id === id);
  for (const [from, to] of merges) {
    let into = to;
    while (went.has(into)) into = went.get(into);
    if (from === into || !listed(from) || !listed(into)) continue;
    for (const seg of sess.segments) if (seg.speaker === from) seg.speaker = into;
    sess.speakerLabels.speakers = sess.speakerLabels.speakers.filter((s) => s.id !== from);
    went.set(from, into);
  }
  dropSpeakersWithoutLines(sess);
}

// Drops the speakers no line of `sess` has. A session whose speakers were all added by hand (no
// labels from the service) has no labels any more once none is left.
export function dropSpeakersWithoutLines(sess) {
  if (!hasLabels(sess)) return;
  const used = new Set(sess.segments.map((seg) => seg.speaker).filter(Boolean));
  sess.speakerLabels.speakers = sess.speakerLabels.speakers.filter((s) => used.has(s.id));
  if (!sess.speakerLabels.speakers.length && !sess.speakerLabels.madeAt) delete sess.speakerLabels;
}
