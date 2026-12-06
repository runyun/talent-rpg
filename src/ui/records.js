// Me -> History (spec 5.15): the month, the records of a day and its night (the sleep row can be
// added or changed). Logbooks are kept read only for Copy data (spec 4.9).

import { el, mount } from '../dom.js';
import { text, raw } from '../text.js';
import {
  addDays, dateKey, fromDateKey, hhmmFromMinutes, monthDay, monthName, weekdayLetter,
} from '../time.js';
import { fmtValue } from '../format.js';
import { state, talentById, deleteRecord } from '../store.js';
import { recordDate } from '../model/records.js';
import {
  backButton, group, openSheet, closeSheet, swipeRow, onLongPress, cancelButton, foldAway,
} from './widgets.js';
import { pickHint, hintLine } from './hints.js';
import { DIMENSIONS, dimLabel } from '../model/dims.js';
import { app } from './app.js';
import { dimIcon } from './icons.js';
import { editNight } from './sleep.js';
import { fmtOff, targetOf } from '../model/sleep.js';

// ---- History (5.15) ----

let monthShown = null; // 'YYYY-MM'
let dayShown = null;
let filterShown = 'all'; // 'all' | a part | a talent id (5.15); back to All when History opens anew

/** History opens anew: All, this month, no day picked. */
export function resetHistory() {
  filterShown = 'all';
  monthShown = null;
  dayShown = null;
}

/** History opens on one day (This week panel, 5.1.10). */
export function showHistoryDay(key) {
  resetHistory();
  monthShown = key.slice(0, 7);
  dayShown = key;
}

/** One line for a record (S258-S261, S287, S288). */
export function historyLine(r) {
  const t = talentById(r.talentId);
  if (!t) return null;
  const value = fmtValue(t, r.value);
  const result = r.result ? raw(r.result === 'passed' ? 'L111' : 'L112') : null;
  switch (r.kind) {
    case 'quick': return text('S260', { talent: t.name });
    case 'findStart': return text('S288', { talent: t.name, value });
    case 'challenge': return text('S261', { talent: t.name, rank: r.star ? 'S' : r.challengeRank, result });
    case 'checkpoint': return text('S287', { talent: t.name, value, result });
    default:
      // A Count talent's Done (6.26): "{talent} · time {n}" (S653).
      if (t.kind === 'count' && r.kind === 'practice') return text('S653', { talent: t.name, n: r.value });
      if (r.result === 'passed') return text('S258', { talent: t.name, value });
      if (r.result === 'notYet') return text('S259', { talent: t.name, value });
      return t.name; // records from before version 0.8 have no result
  }
}

/** Does a record belong to the filter? */
function inFilter(r) {
  if (filterShown === 'all') return true;
  const t = talentById(r.talentId);
  if (!t) return false;
  return filterShown === t.id || filterShown === t.dimension;
}

/** The capsules (5.15): All, the five parts, then every talent (Dormant and Mastered too). */
function filterBar() {
  const chip = (value, ...label) => el('button', {
    type: 'button',
    class: `chip${filterShown === value ? ' on' : ''}`,
    'aria-pressed': filterShown === value ? 'true' : 'false',
    onclick: () => {
      filterShown = value;
      app.refresh();
    },
  }, ...label);
  return el('div', { class: 'chip-bar', role: 'group' },
    chip('all', raw('L231')),
    DIMENSIONS.map((d) => chip(d, dimIcon(d), ' ', dimLabel(d))),
    state.talents.map((t) => chip(t.id, t.name)));
}

export function renderHistory(root) {
  const now = new Date();
  if (!monthShown) monthShown = dateKey(now).slice(0, 7);
  const [y, m] = monthShown.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const sleepToo = filterShown === 'all' || filterShown === 'sleep';
  const days = new Map();
  for (const r of state.sessions) {
    if (!inFilter(r)) continue;
    const k = recordDate(r);
    if (!days.has(k)) days.set(k, []);
    days.get(k).push(r);
  }
  // Sleep: only All and Sleep count the nights.
  const nightDays = new Set();
  if (filterShown === 'sleep') for (const k of state.nights.keys()) nightDays.add(k);
  const marked = (k) => days.has(k) || nightDays.has(k);
  const monthDays = [...new Set([...days.keys(), ...nightDays])].filter((k) => k.startsWith(monthShown)).length;
  const go = (delta) => {
    const d = new Date(y, m - 1 + delta, 1);
    monthShown = dateKey(d).slice(0, 7);
    dayShown = null;
    app.refresh();
  };
  const cells = [];
  // The calendar starts on Sunday (spec 5.15).
  for (let i = 0; i < first.getDay(); i += 1) cells.push(el('span'));
  for (let d = first; d.getMonth() === m - 1; d = addDays(d, 1)) {
    const k = dateKey(d);
    cells.push(el('button', {
      type: 'button',
      class: `day-cell num${marked(k) ? ' done' : ''}${k === dateKey(now) ? ' is-today' : ''}${k === dayShown ? ' on' : ''}`,
      onclick: () => { dayShown = k; app.refresh(); },
    }, String(d.getDate())));
  }
  // Each record of the day can be deleted: swipe left or long-press (spec 5.15).
  const rows = dayShown && days.has(dayShown) ? days.get(dayShown).map((r) => {
    const line = historyLine(r);
    if (!line) return null;
    const t = talentById(r.talentId);
    const content = el('div', { class: 'row history-row' },
      t && t.dimension ? el('span', { class: 'muted history-icon' }, dimIcon(t.dimension, { label: true })) : null,
      el('span', { class: 'row-label' }, line));
    const sw = swipeRow(content, [{ label: raw('L16'), onClick: () => { sw.close(); deleteSheet(r, sw.node); } }]);
    onLongPress(content, () => deleteSheet(r, sw.node));
    return sw.node;
  }).filter(Boolean) : [];
  const swipeable = rows.length > 0;
  if (dayShown && sleepToo) rows.push(sleepRow(dayShown, now));
  // First time a row that swipes is on screen: S517 above its group (3.1).
  const hint = swipeable ? pickHint('history', ['S517']) : null;
  const picked = dayShown && rows.some(Boolean)
    ? el('div', {}, hint === 'S517' ? hintLine('S517') : null, group(monthDay(fromDateKey(dayShown)), rows))
    : null;
  // Nothing this month (3.1 empty state): S521 and Go to Today.
  const empty = monthDays === 0 ? el('div', { class: 'empty-state' },
    el('p', { class: 'muted' }, text('S521')),
    el('button', { type: 'button', class: 'btn btn-outline', onclick: () => app.home() }, raw('L233')[0])) : null;
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('div', { class: 'page-head page-head-split' },
      el('h1', { class: 'page-title' }, monthName(first)),
      el('span', { class: 'month-nav' },
        el('button', { type: 'button', class: 'icon-btn', onclick: () => go(-1) }, '‹'),
        el('button', { type: 'button', class: 'icon-btn', onclick: () => go(1) }, '›'))),
    el('p', { class: 'muted small' }, text('S59', { count: monthDays })),
    filterBar(),
    el('div', { class: 'month-grid' }, [7, 1, 2, 3, 4, 5, 6].map((d) => el('span', { class: 'muted small month-head' }, weekdayLetter(d))), cells),
    empty,
    picked));
}

/**
 * The night of a day (last in the list): the moon, S426, and ✓ (on time) or minutes off the
 * target. Tap to add or change its bedtime (5.1.8). Only nights that have passed, since the
 * first open, once there is a target.
 */
function sleepRow(key, now) {
  const first = state.player.firstOpenedAt ? dateKey(new Date(state.player.firstOpenedAt)) : key;
  if (key >= dateKey(now) || key < first || targetOf(state.player) === null) return null;
  const n = state.nights.get(key);
  let right = null;
  if (n) right = n.onTime ? '✓' : text('S409', { x: fmtOff(n.bedtime - n.target) });
  return el('button', { type: 'button', class: 'row row-tap history-row', onclick: () => editNight(key) },
    el('span', { class: 'muted history-icon' }, dimIcon('sleep', { label: true })),
    el('span', { class: 'row-label' }, text('S426', { time: n ? hhmmFromMinutes(n.bedtime) : null })),
    right ? el('span', { class: 'row-value muted num' }, right) : null);
}

/** Delete this practice? (S329, S328): Delete or Cancel. The row folds away (3.3). */
function deleteSheet(r, rowNode = null) {
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S329')),
    el('p', {}, text('S328')),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        await deleteRecord(r.id);
        closeSheet({ instant: true });
        await foldAway(rowNode);
        app.refresh();
      },
    }, raw('L16')),
    cancelButton(),
  ]);
}
