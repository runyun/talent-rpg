// Ask your data (spec 5.25): the questions Q01-Q08 in groups (L264), and an answer page. Answers
// are worked out when opened and never saved. Lines: Q (answer, more), K (title, detail, try),
// S602, S603, S570 / S575; nothing else is written here.

import { el, mount, svg } from '../dom.js';
import {
  text, raw, coachLines, question, questionLine, questionGroup,
} from '../text.js';
import { CONFIG } from '../config.js';
import {
  addDays, dateKey, fromDateKey, monthDay,
} from '../time.js';
import { fmtValue } from '../format.js';
import { state, savePlayer, talentById } from '../store.js';
import { dismiss, isDismissed } from '../model/coach.js';
import { runningFor, canStart, startDay } from '../model/experiments.js';
import { answer, QUESTIONS } from '../model/ask.js';
import { dimLabel } from '../model/dims.js';
import {
  coachData, names, chartOf, openStartSheet, findingTitle, findingDetail, findingVars,
} from './coach.js';
import {
  backButton, group, showNote, explain,
} from './widgets.js';
import { app } from './app.js';

const L = (k, i) => raw(k)[i];
const dateText = (key) => monthDay(fromDateKey(key));
const plus = (key, n) => dateKey(addDays(fromDateKey(key), n));
const nameOf = (id) => {
  const t = id ? talentById(id) : null;
  return t ? t.name : null;
};

/** {what} of S603. */
const whatWord = (w) => (w === 'exp' ? raw('L271ask') : L('L271', w));

function answerOf(q, now = new Date()) {
  return answer(state, now, q, coachData(now), names());
}

// ---- The list ----

export function renderAsk(root) {
  const now = new Date();
  const L264 = raw('L264');
  const rows = (g) => QUESTIONS.filter((q) => questionGroup(q) === g).map((q) => {
    const a = answerOf(q, now);
    const label = question(q, { talent: nameOf(a.talentId) || nameOf((state.talents.find((t) => t.role === 'active') || {}).id) });
    if (a.ok) {
      return el('button', { type: 'button', class: 'row row-tap', onclick: () => app.answer(q) },
        el('span', { class: 'row-label' }, label), el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
    }
    const sub = a.need ? text('S603', { n: a.need.n, what: whatWord(a.need.what) }) : null;
    return el('button', {
      type: 'button', class: 'row row-tap row-off', 'aria-disabled': 'true', onclick: () => (sub ? explain(sub) : null),
    }, el('span', { class: 'row-main' },
      el('span', { class: 'row-label muted' }, label),
      sub ? el('span', { class: 'row-sub muted small' }, sub) : null));
  });
  mount(root, el('section', { class: 'page fade-in ask-page' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L243')[0])),
    el('h1', { class: 'page-title' }, raw('L263')),
    el('p', { class: 'muted small' }, text('S602')),
    ...L264.map((g) => group(g, rows(g)))));
}

// ---- Evidence charts that are not a finding's ----

function ringsChart(parts) {
  const maxLv = CONFIG.dimLv.practiceFrom.length;
  return el('div', { class: 'coach-chart ask-rings', 'aria-hidden': 'true' }, parts.map((p) => {
    const R = 16;
    const C = 2 * Math.PI * R;
    const x = p.lv ? Math.min(1, p.lv / maxLv) : 0;
    const fill = x > 0 ? `<circle class="ring-fill" cx="20" cy="20" r="${R}" stroke-dasharray="${C * x} ${C}" transform="rotate(-90 20 20)"/>` : '';
    const art = svg(`<circle class="ring-track" cx="20" cy="20" r="${R}"/>${fill}`, '0 0 40 40');
    return el('span', { class: 'ask-ring' }, art, el('b', { class: 'num' }, String(p.n)), el('span', { class: 'muted small' }, dimLabel(p.dim)));
  }));
}

function movesChart(rows) {
  const hi = Math.max(1, ...rows.map((r) => r.steps));
  return el('div', { class: 'coach-chart ask-moves', 'aria-hidden': 'true' }, rows.map((r) => {
    const t = talentById(r.talentId);
    return el('div', { class: 'at-row' },
      el('span', { class: 'clip' }, r.name),
      el('span', { class: 'cbar' }, el('span', { class: 'cbar-fill', style: `width:${Math.round((r.steps / hi) * 100)}%` })),
      el('b', { class: 'num' }, `${fmtValue(t, r.a)} → ${fmtValue(t, r.b)}`));
  }));
}

function experimentsChart(list) {
  const fmt = (key, v) => (v === null || v === undefined ? '–' : (key === 'K08' || key === 'K11' ? String(Math.round(v * 10) / 10) : `${Math.round(v * 100)}%`));
  return el('div', { class: 'coach-chart anchor-table', 'aria-hidden': 'true' }, list.map((e) => {
    const change = (e.changes || [])[0];
    return el('div', { class: 'at-row' },
      el('span', {}, nameOf(e.talentId) || ''),
      el('span', { class: 'muted clip' }, change ? change.new : (e.short || '')),
      el('b', { class: 'num' }, `${fmt(e.measure, e.beforeValue)} → ${fmt(e.measure, e.afterValue)}`));
  }));
}

// ---- The answer page ----

export function renderAnswer(root, q) {
  const now = new Date();
  const a = answerOf(q, now);
  if (!a.ok) {
    app.back();
    return;
  }
  const talent = nameOf(a.talentId);
  const f = a.finding || null;
  let title;
  let more;
  let chart = null;
  if (a.from) {
    // Q02, Q03, Q04, Q08 with a finding: its lines (Q03's answer is its own line).
    title = q === 'Q03' ? questionLine(q, 'answer', { ...findingVars(f), talent }) : findingTitle(f);
    more = findingDetail(f);
    chart = chartOf(f);
  } else if (q === 'Q01') {
    title = questionLine(q, 'answer', a.vars);
    more = a.more ? questionLine(q, 'more', a.vars) : null;
    chart = chartOf({ chart: a.chart });
  } else if (q === 'Q04') {
    title = questionLine(q, 'answer');
    more = questionLine(q, 'more', a.vars);
    chart = chartOf({ chart: a.chart });
  } else if (q === 'Q05') {
    title = questionLine(q, 'answer', { ...a.vars, part: dimLabel(a.dim) });
    more = questionLine(q, 'more', a.vars);
    chart = ringsChart(a.chart.parts);
  } else if (q === 'Q06') {
    title = questionLine(q, 'answer', a.vars);
    more = a.held ? questionLine(q, 'more', { talent2: a.held.name, value: fmtValue(talentById(a.held.talentId), a.held.b) }) : null;
    chart = movesChart(a.rows);
  } else if (q === 'Q07') {
    title = questionLine(q, 'answer', a.vars);
    more = a.kept.length ? questionLine(q, 'more', { list: a.kept.join(', ') }) : null;
    chart = experimentsChart(a.list);
  } else if (q === 'Q08') {
    title = questionLine(q, 'answer');
    more = null;
  }
  // A suggestion (5.20.2): Try for 14 days, Try it / Not for me.
  const s = f && f.suggestion && !isDismissed(state.player, f.key, f.talentId, now) ? f.suggestion : null;
  const mine = s && f.talentId ? runningFor(state.player, f.talentId) : null;
  const vars = f ? findingVars(f) : {};
  const tries = s && !mine ? (f.key === 'K11' ? [coachLines(f.key, 'tryOneOf', { ...vars, ...s.vars })[s.option || 0]] : coachLines(f.key, 'try', { ...vars, ...s.vars })) : [];
  const bottom = [];
  if (tries.length) {
    const can = canStart(state.player, f.talentId);
    bottom.push(el('button', {
      type: 'button',
      class: `btn btn-primary btn-main${can.ok ? '' : ' btn-gray'}`,
      onclick: () => (can.ok ? openStartSheet(f, () => app.refresh()) : explain(text('S622', { date: dateText(can.date) }))),
    }, L('L248', 0)));
    bottom.push(el('button', {
      type: 'button',
      class: 'btn btn-outline btn-main',
      onclick: async () => {
        await savePlayer(dismiss(state.player, f.key, f.talentId, new Date()));
        app.refresh();
        setTimeout(() => showNote(text('S576'), 2000), 50);
      },
    }, L('L248', 1)));
  }
  const resultDate = f && f.talentId ? plus(startDay(state, f.talentId, now), CONFIG.coach.days) : null;
  mount(root, el('section', { class: 'page fade-in finding-page answer-page' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L263'))),
    el('p', { class: 'muted small' }, question(q, { talent })),
    el('h1', { class: 'page-title finding-title' }, title),
    chart || a.range ? el('div', { class: 'card evidence' },
      chart,
      a.range ? el('p', { class: 'muted small num' }, `${dateText(a.range.from)} – ${dateText(a.range.to)}`) : null) : null,
    more ? el('p', { class: 'answer-more' }, more) : null,
    tries.length ? group(L('L247', 1), [el('div', { class: 'try-card' },
      tries.map((line) => el('p', { class: 'try-line' }, `✓ ${line}`)),
      resultDate ? el('p', { class: 'muted small' }, text('S575', { date: dateText(resultDate) })) : null)]) : null,
    bottom.length ? el('div', { class: 'fixed-bottom stack' }, bottom) : null));
}
