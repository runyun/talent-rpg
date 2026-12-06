// A talent's journey (spec 5.8 item 4, 5.8.3, 5.8.4): the chart of today's target over time with
// a dotted line for each rank, the rank values under it, the practices of each week, and the
// Then·Now line of the Master it sheet and the Mastered page.

import { el, svg } from '../dom.js';
import { text, raw } from '../text.js';
import { CONFIG } from '../config.js';
import {
  DAY, addDays, daysBetween, fromDateKey, monthDay, startOfDay,
} from '../time.js';
import { fmtNumber, fmtValue } from '../format.js';
import { state } from '../store.js';
import { rankIndex } from '../model/practice.js';
import { recordAt } from '../model/records.js';
import { estimatedValues, hasRankValues } from '../model/ranks.js';

const RANKS = CONFIG.ranks;
const LINE_KINDS = ['practice', 'findStart', 'challenge', 'checkIn'];
const MAX_WEEKS = 26;

/** The rank values to show: the stored ones, or cut from the estimate before Find your start. */
export function shownRankValues(t) {
  if (t.needsSetup) return null;
  if (hasRankValues(t)) return { values: t.rankValues, estimated: false };
  const v = estimatedValues(t);
  return v ? { values: v, estimated: true } : null;
}

/** "E 60 · D 64 · C 72 · B 84 · A 100 · S 120" (S223). */
export function rankValueLine(t, values) {
  const f = (r) => fmtNumber(values[r], t.wholeNumbers);
  return text('S223', {
    e: f('E'), d: f('D'), c: f('C'), b: f('B'), a: f('A'), s: f('S'),
  });
}

/** Today's target over time: the start on the day it was added, each record's value, now. */
function targetPoints(t, until) {
  const recs = state.sessions
    .filter((r) => r.talentId === t.id && r.kind === 'practice' && typeof r.value === 'number')
    .sort((a, b) => recordAt(a) - recordAt(b));
  const first = t.start ?? t.estimate;
  const pts = [];
  if (first !== null && first !== undefined) pts.push({ at: t.createdAt || (recs[0] && recordAt(recs[0])) || until, v: first });
  for (const r of recs) pts.push({ at: recordAt(r), v: r.value });
  // A Count talent's line is its count (6.26): each Done's value is the count after it.
  const now = t.kind === 'count' ? (t.count || 0) : (t.target ?? t.estimate);
  if (now !== null && now !== undefined) pts.push({ at: until, v: now });
  return pts;
}

/** Where each rank was reached: the passed challenges (5.8.4). */
function rankMarks(t) {
  if (t.kind === 'count') {
    // Count (6.26): the first Done that reached each rank.
    const recs = state.sessions.filter((r) => r.talentId === t.id && r.kind === 'practice' && r.counted !== false && typeof r.value === 'number')
      .sort((a, b) => recordAt(a) - recordAt(b));
    return RANKS.slice(1, rankIndex(t.rank) + 1).map((rank) => {
      const r = recs.find((x) => x.value >= t.rankValues[rank]);
      return r ? { at: recordAt(r), v: r.value, rank } : null;
    }).filter(Boolean);
  }
  return state.sessions
    .filter((r) => r.talentId === t.id && r.kind === 'challenge' && r.result === 'passed' && (r.ranksGained || []).length)
    .map((r) => ({ at: recordAt(r), v: r.value, rank: r.ranksGained[r.ranksGained.length - 1] }));
}

/**
 * The journey chart (5.8 item 4): time from the day the talent was added to today (or to the
 * mastered day), values up. Solid line = today's target; a dotted line per rank with its letter
 * on the right (reached in the main color, others muted; letters at least 16 apart).
 */
export function journeyChart(t, { until = Date.now(), marks = false } = {}) {
  const shown = shownRankValues(t);
  const pts = targetPoints(t, until);
  if (!shown && pts.length < 2) return null;
  const W = 320;
  const H = 170;
  const left = 4;
  const right = 40; // room for the letters
  const top = 14; // room for the top letter
  const bottom = 22; // room for the dates
  const values = [...pts.map((p) => p.v), ...(shown ? RANKS.map((r) => shown.values[r]) : [])].filter((v) => typeof v === 'number');
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const up = (t.goal ?? hi) >= (t.start ?? t.estimate ?? lo); // more is better: the goal at the top
  const y = (v) => {
    const share = (v - lo) / span;
    return top + (H - top - bottom) * (up ? 1 - share : share);
  };
  const t0 = startOfDay(new Date(Math.min(t.createdAt || until, ...pts.map((p) => p.at)))).getTime();
  const t1 = Math.max(until, t0 + DAY);
  const x = (at) => left + ((W - left - right) * (at - t0)) / (t1 - t0);
  let marksSvg = '';
  if (shown) {
    // Letters: pushed apart to at least 16 when the lines are close, with a thin leader line.
    const reached = rankIndex(t.rank);
    const rows = RANKS.map((r, i) => ({ r, i, ly: y(shown.values[r]) })).sort((a, b) => a.ly - b.ly);
    const pos = rows.map((row) => row.ly);
    for (let k = 1; k < pos.length; k += 1) pos[k] = Math.max(pos[k], pos[k - 1] + 16);
    const overflow = pos[pos.length - 1] - (H - bottom);
    if (overflow > 0) for (let k = 0; k < pos.length; k += 1) pos[k] -= overflow;
    for (let k = pos.length - 2; k >= 0; k -= 1) pos[k] = Math.min(pos[k], pos[k + 1] - 16);
    rows.forEach((row, k) => {
      const cls = !shown.estimated && row.i <= reached ? 'jr-on' : 'jr-off';
      const ly = row.ly.toFixed(1);
      marksSvg += `<line class="jr-rank ${cls}" x1="${left}" x2="${W - right + 4}" y1="${ly}" y2="${ly}"/>`;
      const ty = pos[k];
      if (Math.abs(ty - row.ly) > 0.5) {
        marksSvg += `<line class="jr-lead ${cls}" x1="${W - right + 4}" x2="${W - right + 12}" y1="${ly}" y2="${ty.toFixed(1)}"/>`;
      }
      marksSvg += `<text class="jr-letter ${cls}" x="${W - right + 16}" y="${(ty + 4).toFixed(1)}">${row.r}</text>`;
    });
  }
  if (pts.length > 1) {
    const line = pts.map((p) => `${x(p.at).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
    marksSvg += `<polyline class="jr-line" pathLength="1" points="${line}"/>`;
  }
  if (marks) {
    for (const m of rankMarks(t)) {
      const mx = x(m.at).toFixed(1);
      const my = y(m.v);
      marksSvg += `<circle class="jr-mark" cx="${mx}" cy="${my.toFixed(1)}" r="3.5"/>`;
      marksSvg += `<text class="jr-mark-letter" x="${mx}" y="${(my - 7).toFixed(1)}" text-anchor="middle">${m.rank}</text>`;
    }
  }
  const node = svg(marksSvg, `0 0 ${W} ${H}`);
  node.classList.add('journey-chart');
  node.setAttribute('aria-hidden', 'true');
  const endLabel = daysBetween(new Date(until), new Date()) === 0 ? raw('L55')[0] : monthDay(new Date(until));
  return el('div', { class: 'journey' },
    node,
    el('div', { class: 'journey-dates muted small num' },
      el('span', {}, monthDay(new Date(t0))),
      el('span', {}, endLabel)));
}

/** Practices of each week (Sunday start) from the week the talent was added; at most 26 weeks. */
export function weeklyCounts(t, until = Date.now()) {
  const day0 = startOfDay(new Date(t.createdAt || until));
  const sunday0 = addDays(day0, -day0.getDay());
  const end = startOfDay(new Date(until));
  const weeks = [];
  for (let d = sunday0; d <= end; d = addDays(d, 7)) weeks.push({ from: d.getTime(), to: addDays(d, 7).getTime(), n: 0 });
  let total = 0;
  for (const r of state.sessions) {
    if (r.talentId !== t.id || !LINE_KINDS.includes(r.kind)) continue;
    const at = recordAt(r);
    if (at > until + DAY) continue;
    total += 1;
    const w = weeks.find((x) => at >= x.from && at < x.to);
    if (w) w.n += 1;
  }
  return { weeks: weeks.slice(-MAX_WEEKS), total };
}

/** Small bars, one per week, with S374 as their title above (5.8, 5.8.4). */
export function weeklyBars(t, { until = Date.now() } = {}) {
  const { weeks, total } = weeklyCounts(t, until);
  const max = Math.max(1, ...weeks.map((w) => w.n));
  return el('div', { class: 'week-bars' },
    el('span', { class: 'muted small num week-bars-label' }, text('S374', { n: total })),
    el('span', { class: 'week-bars-row', 'aria-hidden': 'true' }, weeks.map((w) => {
      const bar = el('span', { class: `week-bar${w.n ? '' : ' empty'}` });
      bar.style.height = `${Math.max(2, Math.round((w.n / max) * 24))}px`;
      return bar;
    })));
}

/**
 * Then·Now (5.8.3, 5.8.4): the start date and value → the end date and value, the days between
 * in the middle (S373).
 */
export function thenNowLine(t, { endAt = Date.now(), endValue = t.goal } = {}) {
  const start = t.start ?? t.estimate;
  const from = new Date(t.createdAt || endAt);
  const days = Math.max(0, daysBetween(from, new Date(endAt)));
  const endLabel = daysBetween(new Date(endAt), new Date()) === 0 ? raw('L55')[0] : monthDay(new Date(endAt));
  return el('div', { class: 'then-now-line' },
    el('span', { class: 'tn-end' }, el('span', { class: 'muted small' }, monthDay(from)), el('span', { class: 'num' }, fmtValue(t, start))),
    el('span', { class: 'tn-mid muted small num' }, el('span', { class: 'tn-rule' }), text('S373', { n: days }), el('span', { class: 'tn-rule' })),
    el('span', { class: 'tn-end tn-right' }, el('span', { class: 'muted small' }, endLabel), el('span', { class: 'num' }, fmtValue(t, endValue))));
}

/** The mastered day as a time, or now. */
export function masteredTime(t) {
  return t.masteredAt ? Math.min(Date.now(), fromDateKey(t.masteredAt).getTime() + DAY - 1) : Date.now();
}
