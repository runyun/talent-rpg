// Check-up (spec 5.20), in Me: last full week, four habit boxes, Worth a look (each tip opens
// the place to change it), and More: Pass rate by talent, Sleep and practice. Gray only, no red.

import { el, mount, svg } from '../dom.js';
import { text, raw } from '../text.js';
import {
  fromDateKey, monthDay, sundayKey, dateKey, addDays,
} from '../time.js';
import { state, loadMetrics } from '../store.js';
import { checkup, inPassRange, pct } from '../model/checkup.js';
import { dimLabel } from '../model/dims.js';
import { dimIcon } from './icons.js';
import {
  backButton, group, navRow, openSheet, closeButton,
} from './widgets.js';
import { filterToday } from './today.js';
import { app } from './app.js';
import { reviewCount } from './periods.js';
import { disclosed } from './tabs.js';

/** The data of the page (metrics are read from the phone). */
export async function checkupData(now = new Date()) {
  return checkup(state, now, await loadMetrics());
}

function habitBox(h, label) {
  const worth = h.ok === false;
  // Wanted to opens the last 8 weeks (5.20.1 item 3, S567).
  const tap = h.key === 'wanted';
  return el(tap ? 'button' : 'div', { class: `habit${worth ? ' habit-worth' : ''}${tap ? ' habit-tap' : ''}`, type: tap ? 'button' : null, onclick: tap ? wantedSheet : null },
    el('span', { class: 'muted small' }, label),
    el('span', { class: 'habit-value num' }, h.value),
    el('span', { class: 'muted small' }, text(h.goal)),
    h.ok === null ? null : el('b', { class: 'small' }, h.ok ? `✓ ${raw('L79')[0]}` : raw('L79')[1]));
}

/**
 * Wanted to, the last 8 weeks (5.20.1): one dot per week at its answer (1-5; no dot without one),
 * appearing one after another (60 ms each, 3.3); S567 under it.
 */
function wantedSheet() {
  const sunday = fromDateKey(sundayKey(new Date()));
  const weeks = [];
  for (let i = 8; i >= 1; i -= 1) {
    const key = dateKey(addDays(sunday, -7 * i));
    const w = state.weeks.get(key);
    weeks.push({ key, v: w && typeof w.wantedTo === 'number' ? w.wantedTo : null });
  }
  const W = 280;
  const H = 120;
  const x = (i) => 16 + ((W - 32) * i) / 7;
  const y = (v) => H - 16 - ((H - 32) * (v - 1)) / 4;
  let marks = '';
  for (let v = 1; v <= 5; v += 1) marks += `<line class="wt-grid" x1="8" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}"/>`;
  weeks.forEach((w, i) => {
    if (w.v !== null) marks += `<circle class="wt-dot" style="--i:${i}" cx="${x(i)}" cy="${y(w.v)}" r="5"/>`;
  });
  const art = svg(marks, `0 0 ${W} ${H}`);
  art.classList.add('wanted-trend');
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L220')[2]),
    el('div', { role: 'img', 'aria-label': weeks.filter((w) => w.v !== null).map((w) => `${monthDay(fromDateKey(w.key))}: ${w.v}`).join(', ') }, art),
    el('p', { class: 'muted small' }, text('S567')),
    closeButton(),
  ]);
}

function openTip(open) {
  if (!open) return null;
  if (open.page === 'targetStep') return () => app.targetStep(open.arg);
  if (open.page === 'todayFilter') return () => filterToday(open.arg);
  if (open.page === 'settings') return () => app.settings();
  return null;
}

function tipRow(tip) {
  const vars = { ...tip.fact.vars };
  if (tip.fact.key === 'S450') vars.dimension = dimLabel(vars.dimension);
  const body = [
    tip.dim ? el('span', { class: 'muted tip-icon' }, dimIcon(tip.dim, { label: true })) : el('span', { class: 'tip-icon' }),
    el('span', { class: 'row-main' },
      el('span', { class: 'row-label' }, text(tip.fact.key, vars)),
      tip.idea ? el('span', { class: 'row-sub muted small' }, text(tip.idea)) : null),
  ];
  const onTap = openTip(tip.open);
  if (!onTap) return el('div', { class: 'row tip-row' }, body);
  return el('button', { type: 'button', class: 'row row-tap tip-row', onclick: onTap },
    body, el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
}

export async function renderCheckup(root) {
  const c = await checkupData();
  const L201 = raw('L201');
  const L220 = raw('L220');
  // Past months (5.20) lived under Me until 1.2.0; until the Coach report comes it is here.
  const reviews = disclosed('monthly') ? await reviewCount() : 0;
  const more = [
    reviews ? navRow(raw('L243')[6], String(reviews), () => app.reviews()) : null,
    navRow(L201[2], c.rated ? text('S494', { x: c.inRange, y: c.rated }) : null, () => app.checkupPage('rates')),
    c.sleep.shown
      ? navRow(L201[3], text('S495', { a: pct(c.sleep.onTime.rate), b: pct(c.sleep.late.rate) }), () => app.checkupPage('sleep'))
      : null,
  ];
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, raw('L82')[0]),
    el('p', { class: 'muted small' }, text('S445', { start: monthDay(fromDateKey(c.from)), end: monthDay(fromDateKey(c.to)) })),
    el('div', { class: 'habits' }, c.habits.map((h, i) => habitBox(h, L220[i]))),
    c.tips.length ? group(`${L201[0]} · ${c.tips.length}`, c.tips.map(tipRow)) : null,
    group(L201[1], more),
    el('p', { class: 'muted small page-end' }, text('S458'))));
}

/** A bar filled to a rate; 70-85% marked with two thin lines; white in range, gray outside. */
function rateBar(rate, { marks = true } = {}) {
  return el('span', { class: `rate-bar${rate !== null && inPassRange(rate) ? ' in' : ''}` },
    el('span', { class: 'rate-fill', style: `width:${Math.round((rate || 0) * 100)}%` }),
    marks ? el('span', { class: 'rate-mark', style: 'left:70%' }) : null,
    marks ? el('span', { class: 'rate-mark', style: 'left:85%' }) : null);
}

/** More: Pass rate by talent, or Sleep and practice. */
export async function renderCheckupPage(root, which) {
  const c = await checkupData();
  const L201 = raw('L201');
  const back = el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L82')[0]));
  if (which === 'sleep') {
    const L202 = raw('L202');
    const side = (label, s) => el('div', { class: 'rate-line' },
      el('div', { class: 'rate-head' }, el('span', {}, label), el('b', { class: 'num' }, s.rate === null ? '–' : `${pct(s.rate)}%`)),
      rateBar(s.rate, { marks: false }),
      el('p', { class: 'muted small' }, text('S454', { n: s.n })));
    mount(root, el('section', { class: 'page fade-in' }, back,
      el('h1', { class: 'page-title' }, L201[3]),
      el('p', { class: 'muted small' }, L201[4]),
      el('div', { class: 'card stack' }, side(L202[0], c.sleep.onTime), side(L202[1], c.sleep.late))));
    return;
  }
  const rows = c.rates.map((r) => el('div', { class: 'row rate-row' },
    r.talent.dimension ? el('span', { class: 'muted' }, dimIcon(r.talent.dimension, { label: true })) : el('span'),
    el('span', { class: 'rate-name clip' }, r.talent.name),
    r.rate === null
      ? el('span', { class: 'muted small rate-wait' }, text('S452', { n: 4 - r.n }))
      : rateBar(r.rate),
    r.rate === null ? null : el('b', { class: 'num rate-pct' }, `${pct(r.rate)}%`)));
  mount(root, el('section', { class: 'page fade-in' }, back,
    el('h1', { class: 'page-title' }, L201[2]),
    el('p', { class: 'muted small' }, text('S492')),
    rows.length ? el('div', { class: 'group' }, el('div', { class: 'group-card' }, rows)) : null,
    el('p', { class: 'muted small' }, text('S493'))));
}
