// Correcting the text of a line of a stopped session, in the page: the editor that opens in the place
// of the line's source text, and the translation of the line made again after it is saved. What a
// corrected line keeps is in src/session/corrections.js; the pencil and the mark on a line are drawn
// by the transcript (src/ui/transcript-view.js).
//
// Each line has an editor of its own, so opening a second one loses nothing typed in the first. The
// correction is saved at once and the translation follows: until it arrives the line has none. Saving
// the same line again while its translation is on the way drops the earlier request. The result goes to
// the line it was asked for, also when another session is on screen by then, and nowhere when the line
// is gone (the session was deleted, or its transcript replaced).

import {
  canCorrect,
  cleanLine,
  correctLine,
  dropTranslation,
  isCorrected,
  needsTranslation,
  recognizedText,
} from '../session/corrections.js';
import { translateLines } from '../translation/batch.js';
import { translatorFor } from '../translation/translator.js';
import { addTokens, emptyUsage } from '../usage/usage.js';
import { LANGS } from './langs.js';

// t: i18n; view: the transcript (src/ui/transcript-view.js); settings: the live settings
// (translateModel, otherInto, glossary); toast(message, ms, variant); errorText(err): an error's
// message; getCurrent(), getRun(): the session on screen and the run in progress (or null);
// getApiKey(): the API key now; openSettings(): opens the settings dialog; markDirty(sess): saves it
// soon; isDeleted(sess): the user deleted it; recordUsage(sess, usage): counts what a request used;
// isRebuilding(sess): its transcript is being made again; onCorrected(): a line changed (what was
// made from the transcript is older than it now); demo: the demo (?mock=1), which shows the pencil
// but has no engine for the translation: pressing it says so.
export function createLineEditor({
  t,
  view,
  settings,
  toast,
  errorText,
  getCurrent,
  getRun,
  getApiKey,
  openSettings,
  markDirty,
  isDeleted,
  recordUsage,
  isRebuilding,
  onCorrected,
  demo = false,
}) {
  const translating = new Map(); // line -> the AbortController of its translation

  const languagesOf = (sess) =>
    [sess.langA, sess.langB, sess.langC].map((code) => LANGS.find((l) => l.code === code)).filter(Boolean);

  const button = (key, className) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.dataset.i18n = key;
    el.textContent = t(key);
    return el;
  };

  function open(seg) {
    const sess = getCurrent();
    if (!canCorrect(sess, !!getRun()) || isRebuilding(sess) || !sess.segments.includes(seg)) return;
    if (demo) return toast(t('toast.notInDemo'), 6000, 'warning');
    const editor = document.createElement('div');
    editor.className = 'line-editor';
    const input = document.createElement('textarea');
    input.className = 'text-input';
    input.rows = 2;
    input.required = true;
    input.value = seg.src;
    input.setAttribute('aria-label', t('line.text'));
    const heard = document.createElement('p');
    heard.className = 'line-heard';
    heard.textContent = t('line.recognized', { text: recognizedText(seg) });
    const save = button(sess.langB ? 'line.saveTranslate' : 'line.save', 'btn btn-primary');
    const cancel = button('line.cancel', 'btn');
    const actions = document.createElement('div');
    actions.className = 'line-actions';
    actions.append(save, cancel);
    if (isCorrected(seg)) {
      const back = button('line.useRecognized', 'btn');
      back.onclick = () => {
        input.value = recognizedText(seg);
        input.focus();
      };
      actions.append(back);
    }
    editor.append(input, heard, actions);
    const close = () => view.refreshLine(seg, { focus: true });
    cancel.onclick = close;
    save.onclick = () => {
      const text = cleanLine(input.value);
      if (!text) {
        input.value = '';
        input.focus();
        return input.reportValidity();
      }
      submit(sess, seg, text, close);
    };
    input.addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        save.click();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        close();
      }
    });
    view.editLine(seg, editor);
    input.focus();
  }

  function submit(sess, seg, text, close) {
    const langs = languagesOf(sess);
    const translate = needsTranslation(seg, text, langs.length > 1);
    if (translate && !getApiKey()) {
      toast(t('toast.apiKeyFirst'), 6000, 'warning');
      return openSettings();
    }
    const changed = correctLine(seg, text);
    if (changed) sess.transcriptChangedAt = Date.now();
    if (translate) {
      dropTranslation(seg);
      view.refreshTranslation(seg);
    }
    close();
    if (changed || translate) markDirty(sess);
    if (changed) onCorrected();
    if (translate) retranslate(sess, seg, langs);
  }

  async function retranslate(sess, seg, langs) {
    translating.get(seg)?.abort();
    const controller = new AbortController();
    translating.set(seg, controller);
    view.setText(seg, 'tgt', '…', 'pending');
    // Translated on a copy, after the lines before it, which are only its context.
    const index = sess.segments.indexOf(seg);
    const line = { src: seg.src };
    let failures;
    try {
      failures = await translateLines([...sess.segments.slice(0, index), line], {
        first: index,
        langs,
        otherInto: settings.otherInto,
        translator: translatorFor({
          apiKey: getApiKey(),
          model: settings.translateModel,
          langs,
          otherInto: settings.otherInto,
          glossary: settings.glossary,
          onUsage: (usageMetadata, model) =>
            recordUsage(sess, addTokens(emptyUsage(), 'translation', model, usageMetadata)),
        }),
        signal: controller.signal,
      });
    } catch (err) {
      if (controller.signal.aborted) return; // saved again meanwhile: that translation counts
      failures = [{ lang: null, error: err }];
    }
    if (controller.signal.aborted) return;
    translating.delete(seg);
    if (isDeleted(sess) || !sess.segments.includes(seg)) return;
    const { tgt = '', tgts, lang } = line;
    Object.assign(seg, { tgt }, tgts && { tgts }, lang && { lang });
    markDirty(sess);
    if (sess !== getCurrent() || !view.isMounted(seg)) return;
    view.refreshTranslation(seg);
    for (const { lang: code, error } of failures) view.showError(seg, code, errorText(error));
  }

  return {
    open,
    // Shows the pencil on the lines of the session on screen while they can be corrected.
    renderTools: () => {
      const sess = getCurrent();
      if (sess) view.showCorrectable(canCorrect(sess, !!getRun()) && !isRebuilding(sess));
    },
  };
}
