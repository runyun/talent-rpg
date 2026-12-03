// Today, stage 12 (spec 5.1, simple form): the date and title, then the day's plan in anchor
// order with the next talent as the big card, the talents done today folded into one line, and
// the bottom buttons (always for the big card). Rings, Tomorrow, bedtime and rest days come in
// later stages. The same parts draw the theme previews of Appearance (todayPreview(), X01-X12).

import { el, mount } from '../dom.js';
import { text, raw, title as titleEntry } from '../text.js';
import { weekdayDate } from '../time.js';
import { fmtNumber, fmtStep, fmtValue } from '../format.js';
import { state, savePlayer } from '../store.js';
import { todayPlan, cardKind } from '../model/today.js';
import { dirOf, shownTarget, stepToward } from '../model/practice.js';
import { STAR, challengeEntry } from '../model/challenge.js';
import { dimIcon } from './icons.js';
import {
  openReport, openQuick, openMore, otherTalentSheet, openFindStart,
} from './report.js';
import { app } from './app.js';

// What Today remembers between renders: the talent picked as the big card and the done line.
const ui = { pickedId: null, doneOpen: false, signature: null };

// The data the parts draw from: the app state, or the sample data of a theme preview.
let cur = { st: state, preview: false };

export function rankText(talent) {
  if (talent.rank === 'S' && talent.stars) return text('S277', { count: talent.stars });
  return text('L48', { rank: talent.rank });
}

/** Show a talent as the big card (Other talent, a tapped row). Only for now (spec 5.1.2). */
export function focusTalent(talentId) {
  ui.pickedId = talentId;
  app.refresh({ force: true });
}

/** Forget the picked talent (after it was practiced). */
export function clearExtra(talentId) {
  if (!talentId || ui.pickedId === talentId) ui.pickedId = null;
}

/** Theme decorations (spec 3.2): hidden in Mono, shown by themes.css with the card's own facts. */
function deco(kind, ...children) {
  return el('span', { class: `deco deco-${kind}`, 'aria-hidden': 'true' }, ...children);
}

// ---- Header ----

function header(now) {
  const p = cur.st.player;
  const inUse = p.titleInUse && titleEntry(p.titleInUse);
  const name = cur.preview ? raw('X02') : inUse && inUse.name;
  return el('header', { class: 'today-top' },
    el('div', { class: 'today-head' },
      el('p', { class: 'muted small today-date' }, cur.preview ? raw('X01') : weekdayDate(now)),
      name ? el('p', { class: 'today-title clip' }, name) : null));
}

// ---- The big card (5.1.1) ----

const seenHints = new Set(); // hints already shown in this session: the drop-in plays once

function hintBox(first, second, onTap) {
  const fresh = !seenHints.has(first);
  seenHints.add(first);
  const extra = fresh ? ' hint-new' : '';
  const inner = [el('span', { class: 'hint-lines' }, el('span', {}, first), second ? el('span', { class: 'muted small' }, second) : null)];
  if (onTap) {
    inner.push(el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
    return el('button', { type: 'button', class: `hint hint-tap${extra}`, onclick: onTap }, inner);
  }
  return el('div', { class: `hint${extra}` }, inner);
}

/** The hint box (5.1.1 item 7): challenge > plateau; at most one. */
function hintFor(t, now) {
  if (cur.preview) return [];
  const entry = challengeEntry(state, t, now);
  if (entry) {
    const out = [];
    if (entry.ready) {
      out.push(hintBox(entry.rank === STAR ? text('S211') : text('S144', { rank: entry.rank }), text('S145'), () => app.challenge(t.id)));
    } else {
      out.push(hintBox(text('S146', { rank: entry.rank === STAR ? 'S' : entry.rank }), null, null));
    }
    const seen = state.player.seenExplanations || [];
    if (!seen.includes('S185')) {
      out.push(el('p', { class: 'muted small' }, text('S185')));
      savePlayer({ ...state.player, seenExplanations: [...seen, 'S185'] });
    }
    return out;
  }
  if (t.plateau && t.plateau.active) {
    return [hintBox(text('S147', { step: fmtStep(t, t.step, dirOf(t)) }), text('S148'), () => app.talent(t.id, { openChecks: true }))];
  }
  return [];
}

/** The big number with its small start on the left and the unit on the right (5.1.1 item 3). */
function targetRow(t, value, { approx = false } = {}) {
  const n = fmtNumber(value, t.wholeNumbers);
  const start = t.start !== null && t.start !== undefined && !approx ? fmtNumber(t.start, t.wholeNumbers) : null;
  return el('div', { class: 'card-target' },
    deco('col', raw('L151')[1]),
    el('span', { class: 'part-label small muted' }, el('span', { class: 'label-word' }, raw('L97')), deco('short', raw('L155')[0])),
    el('span', { class: 'target-line' },
      start !== null ? el('span', { class: 'target-start muted small num' }, deco('short', raw('L155')[1]), start, el('span', { class: 'start-mark', 'aria-hidden': 'true' })) : null,
      el('span', { class: 'target-big num' },
        approx ? el('span', { class: 'approx' }, '≈') : null,
        el('span', { class: 'target-num' }, [...(n || '')].map((ch) => el('span', { class: 'dg' }, ch))),
        t.unit ? el('span', { class: 'target-unit' }, ` ${t.unit}`) : null)));
}

/** ● ○ → {value} (5.1.1 item 5): the next target; not shown at the goal. */
function previewDots(t) {
  if (t.target === null || t.target === undefined || t.target === t.goal || !t.step) return null;
  const next = stepToward(t, t.target);
  const one = (t.passStreak || 0) >= 1;
  return el('p', { class: 'card-next muted small num' },
    deco('short', raw('L155')[2]),
    el('span', { class: 'next-dots', 'aria-hidden': 'true' }, one ? '●' : '○', ' ○'),
    ' ', text('S421', { value: fmtValue(t, next) }));
}

function checksPart(t) {
  const checks = (t.checks || []).filter(Boolean);
  if (!checks.length) return null;
  return el('div', { class: 'card-part card-checks' },
    deco('col', raw('L151')[3]),
    el('span', { class: 'part-label small muted' }, raw('L98')),
    ...checks.map((s) => el('span', { class: 'check-line' }, s)));
}

function needsWorkLink(t) {
  const n = (t.needsWork || []).length;
  if (!n) return null;
  return el('button', {
    type: 'button', class: 'line-tap link-line small', onclick: cur.preview ? null : () => app.needsWork(t.id),
  }, text('S141', { count: n }), el('span', { class: 'chev muted', 'aria-hidden': 'true' }, ' ›'));
}

function bigCard(t, now) {
  const kind = cardKind(t);
  const parts = [
    deco('titlebar', el('span', { class: 'tb-box' }), el('span', { class: 'tb-name' }, t.name)),
    deco('binding', [1, 2, 3, 4].map(() => el('span', { class: 'hole' }))),
    deco('quest', raw('L150')),
    deco('stamp', text('L48', { rank: t.rank })),
    deco('emblem', t.rank),
    el('div', { class: 'card-head' }, deco('col', raw('L151')[0]),
      el('div', { class: 'card-name' },
        el('span', { class: 'talent-name' }, t.name),
        t.dimension ? dimIcon(t.dimension, { label: true }) : null)),
  ];
  if (kind === 'setup') {
    parts.push(el('p', { class: 'setup-line' }, text('S157', { talent: t.name })));
    return el('div', { class: 'card card-big' }, parts);
  }
  if (kind === 'findStart') {
    parts.push(targetRow(t, shownTarget(t), { approx: true }));
    if (t.focus) parts.push(el('p', { class: 'card-focus muted' }, deco('col', raw('L151')[2]), t.focus));
    parts.push(el('p', { class: 'muted small' }, text('S341')));
    return el('div', { class: 'card card-big' }, parts);
  }
  parts.push(...hintFor(t, now));
  parts.push(targetRow(t, t.target));
  if (t.focus) parts.push(el('p', { class: 'card-focus muted' }, deco('col', raw('L151')[2]), t.focus));
  parts.push(previewDots(t));
  const checks = checksPart(t);
  if (checks) parts.push(el('hr', { class: 'rule' }), checks);
  parts.push(needsWorkLink(t));
  return el('div', { class: 'card card-big' }, parts.filter(Boolean));
}

// ---- Timeline ----

function row(t, { done = false, onTap = null } = {}) {
  return el('button', {
    type: 'button',
    class: `row row-tap tl-row${done ? ' tl-done' : ''}`,
    tabindex: cur.preview ? '-1' : undefined,
    onclick: onTap,
  },
  el('span', { class: 'row-label' }, done ? '✓ ' : null, t.name),
  t.dimension ? el('span', { class: 'row-value muted' }, dimIcon(t.dimension, { label: true })) : null);
}

function doneLine(plan) {
  if (!plan.done.length) return null;
  const open = ui.doneOpen || plan.mode === 'allDone';
  const head = el('button', {
    type: 'button',
    class: 'tl-fold muted small',
    'aria-expanded': open ? 'true' : 'false',
    onclick: cur.preview ? null : () => { ui.doneOpen = !ui.doneOpen; app.refresh({ force: true }); },
  }, text('S346', { n: plan.done.length }), ` ${open ? '⌃' : '⌄'}`);
  const rows = open ? plan.done.map((t) => row(t, { done: true, onTap: () => app.talent(t.id) })) : [];
  return el('div', { class: 'tl-group tl-past' }, head, rows.length ? el('div', { class: 'group-card' }, rows) : null);
}

function groupNode(g, nextId, now) {
  const name = g.anchor ? g.anchor.name : raw('L189')[2];
  const items = g.items.filter((i) => !i.done || i.talent.id === nextId);
  if (!items.length) return null;
  const nodes = [];
  let rows = [];
  const flush = () => {
    if (rows.length) nodes.push(el('div', { class: 'group-card' }, rows));
    rows = [];
  };
  for (const i of items) {
    if (i.talent.id === nextId) {
      flush();
      nodes.push(bigCard(i.talent, now));
    } else {
      rows.push(row(i.talent, { onTap: () => focusTalent(i.talent.id) }));
    }
  }
  flush();
  const isNow = items.some((i) => i.talent.id === nextId);
  return el('div', { class: `tl-group${isNow ? ' tl-now' : ''}` },
    el('p', { class: 'tl-name muted small' }, name), ...nodes);
}

function stateCard(mode) {
  const lines = {
    nothingToday: ['S163', 'S164'],
    empty: ['S165', 'S166'],
    allResting: ['S278', 'S279'],
  }[mode];
  if (!lines) return null;
  return el('div', { class: 'card' },
    el('p', { class: 'talent-name' }, text(lines[0])),
    el('p', { class: 'muted' }, text(lines[1])));
}

// ---- Bottom buttons (always for the big card) ----

const btn = (label, onClick, cls = 'btn') => el('button', { type: 'button', class: cls, onclick: onClick }, label);

function bottom(plan, now) {
  const t = plan.next;
  if (plan.mode === 'empty') {
    return el('div', { class: 'today-bottom' }, btn(raw('L109'), () => app.addTalent(), 'btn btn-primary btn-main'));
  }
  if (plan.mode === 'allResting') {
    return el('div', { class: 'today-bottom' },
      btn(raw('L19'), () => app.tab('talents'), 'btn btn-primary btn-main'),
      btn(raw('L20'), () => app.addTalent(), 'btn btn-outline'));
  }
  if (!t) {
    // All done (Practice more) or nothing planned today (Practice anyway): the Other talent list.
    const word = plan.mode === 'allDone' ? 'L107' : 'L108';
    return el('div', { class: 'today-bottom' },
      btn(raw(word), () => otherTalentSheet(null, now), 'btn btn-primary btn-main'),
      el('div', { class: 'btn-pair' }, btn(raw('L102'), () => openMore(null, now))));
  }
  const card = { talent: t };
  const kind = cardKind(t);
  let primary;
  if (kind === 'setup') primary = btn(raw('L105'), () => app.setup(t.id), 'btn btn-primary btn-main');
  else if (kind === 'findStart') primary = btn(raw('L100'), () => openFindStart(card, now), 'btn btn-primary btn-main');
  else primary = btn([deco('accept', `${raw('L153')} · `), raw('L100')], () => openReport(card, now), 'btn btn-primary btn-main');
  return el('div', { class: 'today-bottom' }, primary,
    el('div', { class: 'btn-pair' }, btn(raw('L101'), () => openQuick(card, now)), btn(raw('L102'), () => openMore(card, now))));
}

// ---- Render ----

function build(plan, now, { fresh = true } = {}) {
  const timeline = el('div', { class: 'timeline' });
  const done = doneLine(plan);
  if (done) timeline.append(done);
  const sc = stateCard(plan.mode);
  if (sc) timeline.append(sc);
  for (const g of plan.groups) {
    const node = groupNode(g, plan.next && plan.next.id, now);
    if (node) timeline.append(node);
  }
  return el('section', { class: `today${fresh ? ' fade-in' : ''}` }, header(now), timeline, bottom(plan, now));
}

/**
 * Draw Today. With refresh (the clock or a return from the background), nothing is redrawn
 * unless something on the screen changed (spec 3.3: no timed flashing).
 */
export function renderToday(root, { refresh = false } = {}) {
  cur = { st: state, preview: false };
  const now = new Date();
  if (ui.pickedId && !state.talents.some((t) => t.id === ui.pickedId && t.role === 'active')) ui.pickedId = null;
  const plan = todayPlan(state, now, ui.pickedId);
  const section = build(plan, now, { fresh: !refresh });
  const signature = section.textContent + section.querySelectorAll('.tl-done,[disabled]').length;
  if (refresh && signature === ui.signature && root.firstChild) return;
  ui.signature = signature;
  mount(root, section);
  // The next talent comes into view (spec 3.3).
  const big = section.querySelector('.card-big');
  if (big && big.scrollIntoView) big.scrollIntoView({ block: 'nearest' });
}

export function forgetTodaySignature() {
  ui.signature = null;
}

// ---- Theme preview (spec 5.13): Today with the sample data X01-X12 ----

/** Numbers of a sample line ("60 · 100 BPM · 104") -> [60, 100, 'BPM', 104]. */
function sampleNumbers() {
  const parts = raw('X07').split(' · ');
  const start = Number(parts[0]);
  const m = (parts[1] || '').match(/^([\d.,]+)\s*(.*)$/) || [0, '0', ''];
  return {
    start, target: Number(m[1]), unit: m[2], next: Number(parts[2]),
  };
}

/**
 * Today drawn by the same parts with the sample data (X01-X12): date and title, one done talent,
 * Guitar as the big card under its anchor, the next anchor with two talents, the bottom buttons and
 * the tab bar. Nothing can be tapped. Returns [section, tabBar].
 */
export function todayPreview() {
  const x = (k) => raw(k);
  const n = sampleNumbers();
  const [name, rank] = x('X06').split(' · ');
  const guitar = {
    id: 'x1', name, rank, stars: 0, role: 'active', dimension: 'mental', unit: n.unit, wholeNumbers: true,
    start: n.start, target: n.target, goal: n.target + 20, step: n.next - n.target, estimate: n.start,
    focus: x('X08'), checks: x('X09').split(' · '), needsWork: [], passStreak: 1, createdAt: 1,
  };
  const others = x('X11').split(' · ').map((s, i) => {
    const m = s.match(/^(.*)\s+\((\w+)\)$/) || [s, s, 'Mental'];
    return {
      id: `x${i + 2}`, name: m[1], dimension: m[2].toLowerCase(), role: 'active', createdAt: i + 2,
    };
  });
  const plan = {
    mode: 'plan',
    next: guitar,
    done: Array.from({ length: Number(x('X04')) || 1 }, (_, i) => ({ id: `d${i}`, name: '', dimension: null })),
    groups: [
      { anchor: { name: x('X05') }, items: [{ talent: guitar, done: false }] },
      { anchor: { name: x('X10') }, items: others.map((t) => ({ talent: t, done: false })) },
    ],
  };
  const saved = cur;
  const savedOpen = ui.doneOpen;
  cur = { st: { player: { seenExplanations: [] } }, preview: true };
  ui.doneOpen = false;
  try {
    const section = build(plan, new Date(), { fresh: false });
    section.querySelectorAll('button').forEach((b) => b.setAttribute('tabindex', '-1'));
    const labels = raw('L81');
    const tabBar = el('nav', { class: 'tabbar' }, labels.map((label, i) => el('button', { type: 'button', tabindex: '-1', class: `tab${i === 0 ? ' on' : ''}` }, label)));
    return [section, tabBar];
  } finally {
    cur = saved;
    ui.doneOpen = savedOpen;
  }
}
