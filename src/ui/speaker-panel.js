// The speakers of a session in the page: the header's Speakers button, the editor of the speakers' names
// (with merging one speaker into another), the speaker control on each transcript line, and the
// speaker editor opened from it: the line's speaker, a speaker added by hand, or a range of lines
// chosen from there. Who spoke when is told when the transcript is made from a recording
// (src/ui/rebuild-panel.js, src/ui/import-panel.js); the rules about a session's labels and the
// corrections made by hand are in src/session/speaker-labels.js.
//
// A session without labels shows no speaker column; the header's Speakers button shows it (empty
// slots), so that a speaker can be added from a line. A range is chosen in two
// presses: "Choose a range from here" in a line's editor, then another line's speaker; a bar above the
// transcript says so meanwhile, and Escape or its Cancel ends it, as does closing the editor opened
// for the range. The transcript lines themselves are built elsewhere: a line's speaker control is
// `seg.speakerEl`, filled here by showSpeaker.

import { formatDateTime, formatElapsed } from '../session/exporter.js';
import {
  addSpeaker,
  assignLines,
  canAddSpeaker,
  cleanSpeakerName,
  defaultNumber,
  dropSpeakersWithoutLines,
  hasLabels,
  MAX_SPEAKER_NAME,
  mergeSpeakers,
  speakerName as nameOf,
  speakerOfLines,
} from '../session/speaker-labels.js';

// els: the page's elements; t: i18n; octicon(name): an icon; getCurrent(), getRun(): the session on
// screen and the run in progress (or null); markDirty(sess): saves it soon; isRebuilding(sess): the
// transcript of `sess` is being rebuilt, while which nothing here changes it.
export function createSpeakerPanel({ els, t, octicon, getCurrent, getRun, markDirty, isRebuilding = () => false }) {
  // { session, from, to } while the editor is open: the indexes of its first and last line, -1 when
  // it was opened from the header.
  let speakerEditing = null;
  let starting = null; // the session without labels whose speaker slots are shown
  let range = null; // { session, from, to, preview } while a range of lines is chosen (to: null until then)

  const speakerName = (sess, id) => nameOf(sess, id, t);
  const showsSlots = (sess) => hasLabels(sess) || (!!sess && starting === sess);
  // The values of the line editor's choices that are not a speaker.
  const ADD = '+add';
  const KEEP = '=keep';

  // A line's speaker: its name, quiet, in a column of its own; an empty slot (an icon on hover) without one.
  function showSpeaker(seg) {
    const button = seg.speakerEl;
    const current = getCurrent();
    if (!button || !showsSlots(current)) return;
    const name = speakerName(current, seg.speaker);
    button.classList.toggle('none', !name);
    if (name) {
      const text = document.createElement('span');
      text.className = 'speaker-name';
      text.textContent = name;
      button.replaceChildren(text);
      button.title = name;
    } else {
      button.replaceChildren(octicon('person'));
      button.removeAttribute('title');
    }
    button.setAttribute('aria-label', name ? t('speakers.lineButton', { name }) : t('speakers.lineButtonNone'));
  }
  // The speaker column of the transcript, and whether its empty slots show their icon.
  function renderSlots() {
    const current = getCurrent();
    if (!current) return;
    els.log.classList.toggle('has-speakers', showsSlots(current));
    els.log.classList.toggle('show-slots', (starting === current && !hasLabels(current)) || range?.session === current);
  }
  function renderSpeakers() {
    const current = getCurrent();
    if (!current) return;
    renderSlots();
    for (const seg of current.segments ?? []) showSpeaker(seg);
    renderSpeakerTools();
  }
  function renderSpeakerTools() {
    const sess = getCurrent();
    const running = !!getRun();
    const canAdd = canAddSpeaker(sess, running);
    if (starting && (starting !== sess || running)) {
      starting = null;
      renderSlots();
    }
    if (range && (range.session !== sess || running || isRebuilding(range.session))) endRange();
    // In the header; it steps aside while listening.
    els.speakerTools.hidden = running || isRebuilding(sess) || !(hasLabels(sess) || canAdd);
    els.editSpeakers.hidden = els.speakerTools.hidden;
    // Without labels it shows or hides the speaker column, so that a first speaker can be added.
    if (hasLabels(sess)) els.editSpeakers.removeAttribute('aria-pressed');
    else els.editSpeakers.setAttribute('aria-pressed', String(!!sess && starting === sess));
  }

  // Enter in a field of the editor saves (in a dialog form it would close the dialog without saving).
  const saveOnEnter = (input) =>
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      els.speakerSave.click();
    });
  saveOnEnter(els.speakerNewName);
  els.speakerNewName.maxLength = MAX_SPEAKER_NAME;

  // A row of the names: the speaker's name and, with two speakers or more, the one to merge it into.
  function nameRow(sess, list, s, i) {
    const row = document.createElement('div');
    row.className = 'form-control';
    const label = document.createElement('label');
    label.className = 'form-label';
    label.htmlFor = `speakerName-${s.id}`;
    label.textContent = t('speakers.default', { n: defaultNumber(list, i) });
    const fields = document.createElement('div');
    fields.className = 'speaker-name-row';
    const input = document.createElement('input');
    input.id = `speakerName-${s.id}`;
    input.className = 'text-input';
    input.type = 'text';
    input.maxLength = MAX_SPEAKER_NAME;
    input.autocomplete = 'off';
    input.dataset.id = s.id;
    input.value = s.name;
    input.placeholder = label.textContent;
    saveOnEnter(input);
    fields.append(input);
    if (list.length > 1) {
      const wrap = document.createElement('span');
      wrap.className = 'select-wrap';
      const merge = document.createElement('select');
      merge.className = 'select';
      merge.dataset.id = s.id;
      merge.setAttribute('aria-label', t('speakers.mergeLabel', { name: speakerName(sess, s.id) }));
      merge.append(
        new Option(t('speakers.mergeKeep'), ''),
        ...list
          .filter((o) => o.id !== s.id)
          .map((o) => new Option(t('speakers.mergeInto', { name: speakerName(sess, o.id) }), o.id)),
      );
      wrap.append(merge);
      fields.append(wrap);
    }
    row.append(label, fields);
    return row;
  }

  // The editor: the names of the session's speakers and, when opened from a line, that line's speaker
  // (or, at the end of a range, the speaker of its lines).
  function openSpeakerEditor(seg = null) {
    const sess = getCurrent();
    if (!showsSlots(sess) || isRebuilding(sess) || getRun()) return;
    if (!seg && !hasLabels(sess)) return;
    let from = seg ? sess.segments.indexOf(seg) : -1;
    if (seg && from === -1) return;
    const to = from;
    if (seg && range?.session === sess && range.to === null && from !== range.from) {
      range.to = to;
      from = range.from;
      showRange();
    } else endRange();
    const list = sess.speakerLabels?.speakers ?? [];
    speakerEditing = { session: sess, from, to };
    els.speakerLine.hidden = !seg;
    if (seg) {
      const count = Math.abs(to - from) + 1;
      const now = speakerOfLines(sess, from, to);
      els.speakerLineSelect.replaceChildren(
        ...(now === null ? [new Option(t('speakers.mixed'), KEEP)] : []),
        new Option(t('speakers.none'), ''),
        ...list.map((s) => new Option(speakerName(sess, s.id), s.id)),
        new Option(t('speakers.add'), ADD),
      );
      els.speakerLineSelect.value = now === null ? KEEP : list.some((s) => s.id === now) ? now : '';
      els.speakerLineLabel.dataset.i18n = count > 1 ? 'speakers.rangeSpeaker' : 'speakers.lineSpeaker';
      els.speakerLineLabel.textContent = t(els.speakerLineLabel.dataset.i18n);
      const [first, last] = [sess.segments[Math.min(from, to)], sess.segments[Math.max(from, to)]];
      els.speakerLineText.textContent =
        count > 1
          ? t('speakers.rangeText', { count, from: formatElapsed(first.elapsed), to: formatElapsed(last.elapsed) })
          : `${formatElapsed(seg.elapsed)}  ${seg.src}`;
      els.speakerNew.hidden = true;
      els.speakerNewName.value = '';
      els.speakerRangeStart.hidden = count > 1;
    }
    els.speakerNamesGroup.hidden = !list.length;
    els.speakerMergeHelp.hidden = list.length < 2;
    els.speakerNames.replaceChildren(...list.map((s, i) => nameRow(sess, list, s, i)));
    els.speakerUncertain.hidden = !sess.speakerLabels?.uncertain;
    const madeAt = sess.speakerLabels?.madeAt;
    els.speakerNote.hidden = !madeAt;
    els.speakerNote.textContent = madeAt ? t('speakers.madeAt', { date: formatDateTime(madeAt) }) : '';
    els.speakerDialog.showModal();
    (seg ? els.speakerLineSelect : els.speakerNames.querySelector('input'))?.focus();
  }
  els.editSpeakers.onclick = () => {
    const sess = getCurrent();
    if (hasLabels(sess)) return openSpeakerEditor();
    if (!canAddSpeaker(sess, !!getRun()) || isRebuilding(sess)) return;
    starting = starting === sess ? null : sess;
    renderSpeakers();
  };
  els.speakerLineSelect.addEventListener('change', () => {
    els.speakerNew.hidden = els.speakerLineSelect.value !== ADD;
  });
  els.speakerSave.onclick = () => {
    const { session: sess, from, to } = speakerEditing ?? {};
    if (!sess || !showsSlots(sess) || isRebuilding(sess)) return els.speakerDialog.close();
    let id = from >= 0 ? els.speakerLineSelect.value : KEEP;
    const newName = cleanSpeakerName(els.speakerNewName.value);
    if (id === ADD && !newName) {
      els.speakerNewName.value = '';
      els.speakerNewName.focus();
      return els.speakerNewName.reportValidity();
    }
    for (const input of els.speakerNames.querySelectorAll('input')) {
      const speaker = sess.speakerLabels?.speakers.find((s) => s.id === input.dataset.id);
      if (speaker) speaker.name = cleanSpeakerName(input.value);
    }
    const merges = [...els.speakerNames.querySelectorAll('select')]
      .filter((merge) => merge.value)
      .map((merge) => [merge.dataset.id, merge.value]);
    if (id === ADD) id = addSpeaker(sess, newName);
    if (id !== KEEP) assignLines(sess, from, to, id);
    mergeSpeakers(sess, merges);
    dropSpeakersWithoutLines(sess);
    markDirty(sess);
    if (sess === getCurrent()) renderSpeakers();
    els.speakerDialog.close();
    endRange();
  };
  els.speakerDialog.addEventListener('close', () => {
    // The event comes a moment after the dialog closed: by then it may be open again, for a range.
    if (els.speakerDialog.open) return;
    speakerEditing = null;
    if (range?.to !== null) endRange();
  });

  // ---------- A range of lines ----------
  // Marks the lines of the range (while the last one is chosen, up to the line pointed at or focused).
  function showRange() {
    const end = range.to ?? range.preview ?? range.from;
    const [a, b] = [Math.min(range.from, end), Math.max(range.from, end)];
    range.session.segments.forEach((seg, i) => {
      seg.el?.classList.toggle('in-range', i >= a && i <= b);
    });
    els.speakerRange.hidden = false;
    els.speakerRangeText.textContent =
      range.to === null ? t('speakers.rangePrompt') : t('speakers.rangeChosen', { count: b - a + 1 });
    renderSlots();
  }
  function endRange({ focus = false } = {}) {
    if (!range) return;
    const { session, from } = range;
    range = null;
    for (const seg of session.segments) seg.el?.classList.remove('in-range');
    els.speakerRange.hidden = true;
    els.speakerRangeText.textContent = '';
    renderSlots();
    if (focus) session.segments[from]?.speakerEl?.focus();
  }
  els.speakerRangeStart.onclick = () => {
    const { session, from } = speakerEditing ?? {};
    if (!session || from < 0) return;
    els.speakerDialog.close();
    range = { session, from, to: null, preview: null };
    showRange();
  };
  els.speakerRangeCancel.onclick = () => endRange({ focus: true });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && range?.to === null && !els.speakerDialog.open) endRange();
  });
  // The line pointed at or focused shows where the range would end.
  const preview = (e) => {
    const button = e.target.closest?.('.speaker');
    if (!button || range?.to !== null || range.session !== getCurrent()) return;
    const i = range.session.segments.findIndex((seg) => seg.speakerEl === button);
    if (i === -1 || i === range.preview) return;
    range.preview = i;
    showRange();
  };
  els.log.addEventListener('pointerover', preview);
  els.log.addEventListener('focusin', preview);

  return {
    speakerName,
    showSpeaker,
    render: renderSpeakers,
    renderTools: renderSpeakerTools,
    openEditor: openSpeakerEditor,
  };
}
