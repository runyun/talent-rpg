// A practice part's page (spec 5.18): the big ring, what the part means, how the ring filled each
// of the last 14 days, its Active talents and its Mastered ones. Sleep has its own page (sleep.js).

import { el, mount } from '../dom.js';
import { text, raw, dimension } from '../text.js';
import { fromDateKey, isoWeekday, weekdayLetter } from '../time.js';
import { fmtValue } from '../format.js';
import { state } from '../store.js';
import { shownTarget } from '../model/practice.js';
import {
  dimKey, dimLabel, ringCountsByDay, ringOf, slotUse, windowDays,
} from '../model/dims.js';
import { dimRing } from './icons.js';
import { backButton, group } from './widgets.js';
import { renderSleepPage } from './sleep.js';
import { app } from './app.js';

/** 14 columns, oldest on the left: one filled square per ring count, one hollow when none. */
function dayGrid(dim, now) {
  const days = windowDays(state, now).slice().reverse();
  const counts = ringCountsByDay(state, dim, days);
  return el('div', { class: 'day-grid', role: 'img', 'aria-label': text('S472') },
    days.map((key) => {
      const n = counts.get(key) || 0;
      const squares = n ? Array.from({ length: n }, () => el('span', { class: 'sq on' })) : [el('span', { class: 'sq' })];
      return el('span', { class: 'day-col' },
        el('span', { class: 'day-stack' }, squares.reverse()),
        el('span', { class: 'day-letter muted small' }, weekdayLetter(isoWeekday(fromDateKey(key)))));
    }));
}

export function renderDimension(root, dim) {
  if (dim === 'sleep') {
    renderSleepPage(root);
    return;
  }
  const now = new Date();
  const active = state.talents.filter((t) => t.dimension === dim && t.role === 'active')
    .sort((a, b) => a.createdAt - b.createdAt);
  const mastered = state.talents.filter((t) => t.dimension === dim && t.role === 'mastered');
  const use = slotUse(state, dim);
  const rows = active.map((t) => {
    const value = fmtValue(t, shownTarget(t));
    return el('button', { type: 'button', class: 'row row-tap', onclick: () => app.talent(t.id) },
      el('span', { class: 'rank-letter-col' }, t.rank),
      el('span', { class: 'row-label' }, t.name),
      value ? el('span', { class: 'row-value muted num' }, value) : null,
      el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
  });
  rows.push(el('button', { type: 'button', class: 'row row-tap', onclick: () => app.addTalent({ dimension: dim }) },
    el('span', { class: 'row-label' }, text('S474', { dimension: dimLabel(dim) }))));
  const masteredRows = mastered.map((t) => el('button', { type: 'button', class: 'row row-tap', onclick: () => app.mastered(t.id) },
    el('span', { class: 'row-label' }, `✓ ${t.name}`),
    el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')));
  mount(root, el('section', { class: 'page fade-in dim-page' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('div', { class: 'big-ring' }, dimRing(dim, ringOf(state, dim, now), { size: 120 })),
    el('h1', { class: 'page-title' }, dimLabel(dim)),
    el('p', { class: 'muted' }, dimension(dimKey(dim)).meaning),
    group(text('S472'), [el('div', { class: 'row row-chart' }, dayGrid(dim, now))]),
    group(text('S473', { n: use.open }), rows),
    masteredRows.length ? group(raw('L181')[3], masteredRows) : null));
}
