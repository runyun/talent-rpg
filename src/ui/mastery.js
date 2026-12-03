// Master it (spec 5.8.3) and the Mastered page (5.8.4).

import { el, mount } from '../dom.js';
import { text, raw } from '../text.js';
import { state, talentById, saveTalent } from '../store.js';
import { dimLabel } from '../model/dims.js';
import { bringBack, masterTalent } from '../model/mastery.js';
import {
  backButton, openSheet, closeSheet, showNote,
} from './widgets.js';
import {
  journeyChart, masteredTime, rankValueLine, shownRankValues, thenNowLine, weeklyBars,
} from './journey.js';
import { app } from './app.js';

/**
 * Master {talent}? (5.8.3): the focus, Then·Now, what it does (+1, –, ↺), Master it, Cancel.
 * Mastering opens the Mastered page.
 */
export function openMasterSheet(t, { onCancel = null } = {}) {
  const dim = dimLabel(t.dimension);
  const line = (mark, words) => el('div', { class: 'row master-row' },
    el('span', { class: 'master-mark num', 'aria-hidden': 'true' }, mark),
    el('span', { class: 'row-label' }, words));
  let done = false;
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S369', { talent: t.name })),
    t.focus ? el('p', { class: 'muted' }, t.focus) : null,
    thenNowLine(t),
    el('div', { class: 'group-card' },
      line('+1', text('S370', { dimension: dim })),
      line('–', text('S371', { dimension: dim })),
      line('↺', text('S372'))),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        done = true;
        await saveTalent(masterTalent(talentById(t.id), new Date()));
        closeSheet({ instant: true });
        app.mastered(t.id);
      },
    }, raw('L181')[0]),
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ].filter(Boolean), { onClose: () => { if (!done && onCancel) onCancel(); } });
}

/** The Mastered page (5.8.4): the journey with the ranks marked, Then·Now, the weeks, Bring back. */
export function renderMastered(root, talentId) {
  const t = talentById(talentId);
  if (!t) {
    app.back();
    return;
  }
  if (t.role !== 'mastered') {
    app.talent(talentId);
    return;
  }
  const until = masteredTime(t);
  const shown = shownRankValues(t);
  const back = el('button', {
    type: 'button',
    class: 'btn btn-outline',
    onclick: async (e) => {
      e.currentTarget.disabled = true;
      const out = bringBack(state, talentById(t.id), new Date());
      await saveTalent(out.talent);
      app.talent(t.id);
      if (out.full) showNote(text('S389', { dimension: dimLabel(t.dimension) }));
    },
  }, `↺ ${raw('L181')[2]}`);
  mount(root, el('section', { class: 'page fade-in mastered-page' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L81')[1])),
    el('div', { class: 'page-head' },
      el('h1', { class: 'page-title' }, t.name),
      el('p', { class: 'muted small' }, `${raw('L181')[3]} · ${dimLabel(t.dimension)}`)),
    t.focus ? el('p', { class: 'muted small' }, t.focus) : null,
    el('div', { class: 'card journey-card mastered-card' },
      journeyChart(t, { until, marks: true }),
      shown ? el('p', { class: 'muted small num journey-values' }, rankValueLine(t, shown.values)) : null,
      thenNowLine(t, { endAt: until, endValue: t.goal }),
      weeklyBars(t, { until })),
    back));
}
