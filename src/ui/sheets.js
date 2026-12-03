// Bottom sheets shared by several screens: one line of text (rename, focus, needs work).

import { el } from '../dom.js';
import { raw } from '../text.js';
import {
  openSheet, closeSheet, textInput,
} from './widgets.js';

/** One line of text (Rename, Focus, Needs work): input, Save, Cancel. */
export function textSheet({
  title, value = '', maxlength = 120, help = null, onSave,
}) {
  const input = textInput(value, { maxlength });
  const save = el('button', {
    type: 'button',
    class: 'btn btn-primary',
    onclick: async () => {
      const v = input.value.trim();
      if (!v) {
        input.focus();
        return;
      }
      save.disabled = true;
      await onSave(v);
      closeSheet();
    },
  }, raw('L21'));
  openSheet([
    title ? el('h2', { class: 'sheet-title' }, title) : null,
    input,
    help ? el('p', { class: 'muted small' }, help) : null,
    save,
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ].filter(Boolean));
  setTimeout(() => input.focus(), 50);
}
