// First use, welcome (spec 5.17 step 2): SYSTEM, S461, S462, the five parts with their meaning,
// and Begin. The rings and the page dots of first use come in stage 17.

import { el } from '../dom.js';
import { text, raw, dimension } from '../text.js';
import { DIMENSIONS, dimKey, dimLabel } from '../model/dims.js';
import { dimIcon } from './icons.js';

export function renderWelcome({ onContinue }) {
  return el('section', { class: 'full fade-in' },
    el('p', { class: 'muted small' }, raw('L215')),
    el('h1', { class: 'page-title' }, text('S461')),
    el('p', { class: 'muted' }, text('S462')),
    el('div', { class: 'group-card' }, DIMENSIONS.map((dim) => {
      const d = dimension(dimKey(dim));
      return el('div', { class: 'row' },
        dimIcon(dim),
        el('span', { class: 'row-main' }, el('span', { class: 'row-label' }, dimLabel(dim)), el('span', { class: 'row-sub muted small' }, d ? d.meaning : '')));
    })),
    el('div', { class: 'full-bottom' },
      el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: onContinue }, raw('L203'))));
}
