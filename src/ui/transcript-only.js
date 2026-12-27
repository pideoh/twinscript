// What the screen shows of a choice not to translate (settings.langB is ''): the main button and the
// empty transcript speak of a transcript, the choices that need a second language are put away, and
// the transcript and the caption zone take one column (`.transcript-only` in styles.css).
//
// The two zones are told apart: the caption zone holds only sentences of the run in progress, so it
// follows the languages chosen; the transcript follows its session, which keeps the column of
// translations when some of its lines have one (translation switched off between two recordings).

import { isTranscriptOnly } from '../session/exporter.js';

// els: the page's elements; t: i18n; settings: the live settings; getCurrent(), getRun(): the session
// on screen (null before the first one is shown) and the run in progress (or null). render(): call it
// when the languages, the session on screen, the run or the display language changed.
export function createTranscriptOnly({ els, t, settings, getCurrent, getRun }) {
  // The key goes into the page too, so that a change of display language keeps the right text.
  function say(el, key) {
    el.dataset.i18n = key;
    el.textContent = t(key);
  }

  function render() {
    const only = !settings.langB;
    const running = !!getRun();
    const session = getCurrent();
    els.toggle.textContent = t(running ? 'toggle.stop' : only ? 'toggle.startTranscript' : 'toggle.start');
    say(els.emptyMain, only ? 'empty.mainTranscript' : 'empty.main');
    say(els.emptySub, only ? 'empty.subTranscript' : 'empty.sub');
    els.nowList.dataset.empty = t(only ? 'now.emptyTranscript' : 'now.empty');
    els.swap.disabled = running || only;
    els.langC.parentElement.hidden = only;
    els.now.classList.toggle('transcript-only', only);
    els.log.classList.toggle('transcript-only', !!session?.segments && isTranscriptOnly(session));
  }

  return { render };
}
