// Week start, new month, new quarter and new year (spec 5.19, 6.22, 4.8).
// Which screen is due today, and the numbers each screen shows. A week runs Sunday to Saturday.
// The numbers of a new month / quarter / year are saved once as a monthly review (4.8) and
// shown from that saved copy afterwards; the week start screen is not saved.

import {
  addDays, dateKey, fromDateKey, startOfDay, sundayKey, daysBetween, monthName,
} from '../time.js';
import { fmtNumber, fmtValue } from '../format.js';
import { makeRng, pick } from '../rng.js';
import { DAY_KINDS, recordDate } from './records.js';
import { dirOf } from './practice.js';
import { DIMENSIONS, dimLabel, ringOf } from './dims.js';
import { joinedInOrder } from './companionSim.js';
import { COMPANIONS } from '../data/companions.js';
import { breakDaysBetween } from './breaks.js';
import { weekLine } from '../text.js';

// ---- What is due today ----

const quarterOf = (d) => `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
const monthOf = (d) => dateKey(d).slice(0, 7);

/** Is the first week over? (No screens before the first Sunday after the first open.) */
function pastFirstWeek(player, now) {
  if (!player.firstOpenedAt) return false;
  return sundayKey(new Date(player.firstOpenedAt)) < sundayKey(now);
}

/**
 * The screen due on this open, or null: { kind: 'week'|'month'|'quarter'|'year', withWeek }.
 * The biggest kind of the day only (year > quarter > month > week); on a Sunday the week's
 * second page follows it (withWeek).
 */
export function dueScreen(state, now) {
  const p = state.player;
  if (!p || !p.onboardingDone) return null;
  const today = dateKey(now);
  const first = p.firstOpenedAt ? dateKey(new Date(p.firstOpenedAt)) : today;
  const sunday = now.getDay() === 0 && p.weekStartShown !== today && pastFirstWeek(p, now);
  let kind = null;
  // None while the first week is not over (spec 5.19).
  if (now.getDate() === 1 && first < today && pastFirstWeek(p, now)) {
    const shown = p.periodShown || {};
    const m = now.getMonth();
    if (m === 0 && shown.year !== String(now.getFullYear())) kind = 'year';
    else if (m % 3 === 0 && shown.quarter !== quarterOf(now)) kind = 'quarter';
    else if (shown.month !== monthOf(now)) kind = 'month';
  }
  if (kind) return { kind, withWeek: sunday };
  return sunday ? { kind: 'week', withWeek: false } : null;
}

/**
 * Is today a day of the week start / new month / quarter / year screen (shown or not)? The Ascendant
 * does not come out on those days (spec 5.22).
 */
export function periodDay(state, now) {
  const p = state.player;
  if (!p || !p.onboardingDone) return false;
  const today = dateKey(now);
  const first = p.firstOpenedAt ? dateKey(new Date(p.firstOpenedAt)) : today;
  if (!pastFirstWeek(p, now)) return false;
  return now.getDay() === 0 || (now.getDate() === 1 && first < today);
}

/** The player after a screen was closed (periodShown / weekStartShown). */
export function markShown(player, due, now) {
  const today = dateKey(now);
  const out = { ...player };
  if (due.kind === 'week' || due.withWeek) out.weekStartShown = today;
  if (due.kind !== 'week') {
    // The biggest kind covers the smaller ones of the same day.
    const shown = { ...(player.periodShown || {}), month: monthOf(now) };
    if (due.kind !== 'month') shown.quarter = quarterOf(now);
    if (due.kind === 'year') shown.year = String(now.getFullYear());
    out.periodShown = shown;
  }
  return out;
}

// ---- Counting a range of days ----

/** Distinct talent-days (practice, challenge, Find your start) from..to (date keys, inclusive). */
function talentDayKeys(state, from, to) {
  const out = new Set();
  for (const r of state.sessions) {
    if (!DAY_KINDS.includes(r.kind)) continue;
    const d = recordDate(r);
    if (d >= from && d <= to) out.add(`${r.talentId}|${d}`);
  }
  return out;
}

/** Days of a practice part with a talent-day, from..to. */
function partDays(state, dim, from, to) {
  const ids = new Set(state.talents.filter((t) => t.dimension === dim).map((t) => t.id));
  const days = new Set();
  for (const k of talentDayKeys(state, from, to)) {
    const [id, d] = k.split('|');
    if (ids.has(id)) days.add(d);
  }
  return days.size;
}

/** On-time nights from..to (nights are named by their evening). */
function onTimeIn(state, from, to) {
  let n = 0;
  for (const night of (state.nights || new Map()).values()) {
    if (night.onTime && night.night >= from && night.night <= to) n += 1;
  }
  return n;
}

/** Days of a talent with a talent-day, from..to. */
function talentDaysOf(state, talentId, from, to) {
  let n = 0;
  for (const k of talentDayKeys(state, from, to)) if (k.startsWith(`${talentId}|`)) n += 1;
  return n;
}

/** The numbers under the five rings: sleep "x/7", others "n d"; '–' for 0 (spec 5.19). */
function ringNumbers(state, from, to, nightsTotal) {
  const out = {};
  for (const dim of DIMENSIONS) {
    const n = dim === 'sleep' ? onTimeIn(state, from, to) : partDays(state, dim, from, to);
    out[dim] = { n, text: n ? (dim === 'sleep' ? `${n}/${nightsTotal}` : `${n} d`) : '–' };
  }
  return out;
}

/** The Ring Lv of each part on a day (saved with a review: the Lv at the end of the period). */
function ringLvs(state, day) {
  return Object.fromEntries(DIMENSIONS.map((d) => [d, ringOf(state, d, day).lv]));
}

// ---- The companion line (W01-W15) ----

const companionsShown = (state) => !(state.settings && state.settings.companionsOn === false);

function companionLine(state, situation, seed, vars = {}) {
  if (!state.world || (state.settings && state.settings.companionsOn === false)) return null;
  const joined = joinedInOrder(state.world, state.player && state.player.companionOrder);
  if (!joined.length) return null;
  const c = COMPANIONS[pick(makeRng(`line|${seed}`), joined).id - 1];
  return { text: weekLine(situation, c.tone, vars), name: c.title };
}

// ---- Week start (5.19) ----

/** Week n, counted from the week of the first open (that week is Week 1). */
export function weekNumber(player, now) {
  const first = fromDateKey(sundayKey(new Date(player.firstOpenedAt || now.getTime())));
  return Math.floor(daysBetween(first, fromDateKey(sundayKey(now))) / 7) + 1;
}

/** Talent-days of a week's talents: id -> days. */
function daysByTalent(state, from, to) {
  const out = new Map();
  for (const k of talentDayKeys(state, from, to)) {
    const id = k.split('|')[0];
    out.set(id, (out.get(id) || 0) + 1);
  }
  return out;
}

/** A new best last week: the passed value beat every earlier pass of the talent. */
function newBests(state, from, to) {
  const out = [];
  for (const t of state.talents) {
    const passes = state.sessions.filter((r) => r.talentId === t.id && r.result === 'passed'
      && ['practice', 'challenge'].includes(r.kind) && typeof r.value === 'number');
    const before = passes.filter((r) => recordDate(r) < from).map((r) => r.value);
    const during = passes.filter((r) => recordDate(r) >= from && recordDate(r) <= to).map((r) => r.value);
    if (!before.length || !during.length) continue;
    const dir = dirOf(t);
    const old = dir > 0 ? Math.max(...before) : Math.min(...before);
    const neu = dir > 0 ? Math.max(...during) : Math.min(...during);
    if ((neu - old) * dir > 0) out.push({ t, value: neu, gain: t.step ? ((neu - old) * dir) / t.step : 0 });
  }
  return out.sort((a, b) => b.gain - a.gain);
}

/**
 * Page 1 of the week start screen: last week (Sunday to Saturday before today).
 * Returns { date, week, from, to, talentDays, fresh, rings, numbers, lines, line }.
 * lines: up to 3 of { kind: 'lv'|'one'|'best'|'bed'|'met', ... } in that order.
 */
export function lastWeek(state, now, oneThingId = null) {
  const today = startOfDay(now);
  const from = dateKey(addDays(today, -7));
  const to = dateKey(addDays(today, -1));
  const talentDays = talentDayKeys(state, from, to).size;
  // New week (spec 5.19); days of a break are not held against it (6.25): a week with a break is not low.
  const fresh = talentDays <= 2 && !breakDaysBetween(state.player, from, to);
  const lines = [];
  let grewDim = null;
  if (!fresh) {
    const first = state.player.dimFirstLv || {};
    for (const dim of DIMENSIONS) {
      const lvs = Object.entries(first[dim] || {}).filter(([, d]) => d >= from && d <= to).map(([lv]) => Number(lv));
      if (lvs.length) {
        lines.push({ kind: 'lv', dim, lv: Math.max(...lvs) });
        if (!grewDim) grewDim = dim;
      }
    }
    const one = oneThingId && state.talents.find((t) => t.id === oneThingId);
    if (one) lines.push({ kind: 'one', talent: one.name, dim: one.dimension, n: talentDaysOf(state, one.id, from, to) });
    const bests = newBests(state, from, to);
    if (bests.length) {
      const b = bests[0];
      lines.push({ kind: 'best', talent: b.t.name, dim: b.t.dimension, value: fmtValue(b.t, b.value) });
      if (!grewDim) grewDim = b.t.dimension;
    }
    const change = (state.player.sleepTargetChanges || []).find((c) => c.date === dateKey(now));
    if (change) lines.push({ kind: 'bed', old: change.old, new: change.new });
    // S541: companions who joined last week (their parts on the right).
    const met = state.world ? state.world.companions.filter((c) => c.joinedAt && c.joinedAt >= from && c.joinedAt <= to) : [];
    if (met.length && companionsShown(state)) lines.push({ kind: 'met', n: met.length, dims: met.map((c) => COMPANIONS[c.id - 1].dimension) });
  }
  let situation = 'W04';
  if (fresh) situation = 'W07';
  else if (grewDim) situation = 'W01';
  return {
    date: dateKey(now),
    week: weekNumber(state.player, now),
    from,
    to,
    talentDays,
    fresh,
    numbers: ringNumbers(state, from, to, 7),
    lines: lines.slice(0, 3),
    line: companionLine(state, situation, `week|${dateKey(now)}`, { dimension: grewDim ? dimLabel(grewDim) : null }),
  };
}

/**
 * The one thing picked by default (page 2): last week's when it is still Active; on a New week,
 * the Active talent with the fewest days last week that has a 2-minute version or whose target
 * is closest to its start ({ id, easiest: true }).
 */
export function defaultOneThing(state, now, lastId, fresh) {
  const active = state.talents.filter((t) => t.role === 'active');
  if (!fresh) {
    return lastId && active.some((t) => t.id === lastId) ? { id: lastId, easiest: false } : null;
  }
  if (!active.length) return null;
  const today = startOfDay(now);
  const days = daysByTalent(state, dateKey(addDays(today, -7)), dateKey(addDays(today, -1)));
  const stepsFromStart = (t) => (t.step && t.start !== null && t.start !== undefined && t.target !== null && t.target !== undefined
    ? Math.abs(t.target - t.start) / t.step : Infinity);
  const sorted = active.slice().sort((a, b) => (days.get(a.id) || 0) - (days.get(b.id) || 0)
    || (b.quickPlan ? 1 : 0) - (a.quickPlan ? 1 : 0)
    || stepsFromStart(a) - stepsFromStart(b)
    || a.createdAt - b.createdAt);
  return { id: sorted[0].id, easiest: true };
}

// ---- New month, quarter, year (5.19) ----

/** The period that just ended: { from, to, nights, label, key }. */
function endedPeriod(kind, now) {
  const today = startOfDay(now);
  const to = addDays(today, -1);
  let from;
  if (kind === 'year') from = new Date(today.getFullYear() - 1, 0, 1);
  else if (kind === 'quarter') from = new Date(today.getFullYear(), today.getMonth() - 3, 1);
  else from = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const label = kind === 'year' ? String(from.getFullYear())
    : (kind === 'quarter' ? `Q${Math.floor(from.getMonth() / 3) + 1} ${from.getFullYear()}` : `${monthName(from)} ${from.getFullYear()}`);
  return {
    from: dateKey(from), to: dateKey(to), nights: daysBetween(from, today), label, key: `review:${kind}:${dateKey(from).slice(0, 7)}`, last: to,
  };
}

/** The target a talent had when the period began, from its records. */
function targetAt(state, t, from) {
  const recs = state.sessions.filter((r) => r.talentId === t.id && typeof r.value === 'number'
    && ['practice', 'findStart', 'quick'].includes(r.kind));
  const before = recs.filter((r) => recordDate(r) < from);
  if (before.length) return before[before.length - 1].value;
  const during = recs.filter((r) => recordDate(r) >= from);
  return during.length ? during[0].value : null;
}

/** The talents that moved most in the period: up to n of { name, dim, start, now }. */
function mostProgress(state, from, to, n) {
  const out = [];
  for (const t of state.talents) {
    if (t.target === null || t.target === undefined || !t.step) continue;
    if (!state.sessions.some((r) => r.talentId === t.id && recordDate(r) >= from && recordDate(r) <= to)) continue;
    const start = targetAt(state, t, from);
    if (start === null) continue;
    const steps = ((t.target - start) * dirOf(t)) / t.step;
    if (steps <= 0) continue;
    out.push({
      name: t.name, dim: t.dimension, start: fmtNumber(start, t.wholeNumbers), now: fmtValue(t, t.target), steps,
    });
  }
  return out.sort((a, b) => b.steps - a.steps).slice(0, n).map(({ steps, ...rest }) => rest);
}

/**
 * The review of the period that just ended (saved as is, spec 4.8):
 * { key, kind, period, savedAt, data: { date, newName, label, talentDays, numbers, lvs, rows,
 *   ranks, clicked, tiles, line } }.
 */
export function buildReview(state, kind, now) {
  const p = endedPeriod(kind, now);
  const recs = state.sessions.filter((r) => recordDate(r) >= p.from && recordDate(r) <= p.to);
  const ranks = recs.filter((r) => r.kind === 'challenge' && r.result === 'passed')
    .reduce((n, r) => n + ((r.ranksGained && r.ranksGained.length) || 1), 0);
  const notes = recs.filter((r) => r.note && String(r.note).trim());
  const note = notes.length ? pick(makeRng(`clicked|${p.key}`), notes) : null;
  const fromMs = fromDateKey(p.from).getTime();
  const toMs = fromDateKey(dateKey(now)).getTime();
  const titles = (state.player.titles || []).filter((x) => {
    const at = typeof x.earnedAt === 'number' ? x.earnedAt : new Date(x.earnedAt).getTime();
    return at >= fromMs && at < toMs;
  }).length;
  const talentDays = talentDayKeys(state, p.from, p.to).size;
  return {
    key: p.key,
    kind,
    period: p.from,
    savedAt: now.getTime(),
    data: {
      date: dateKey(now),
      label: p.label,
      month: monthName(fromDateKey(p.to)), // S439: the last month of the period
      newName: kind === 'year' ? String(now.getFullYear()) : monthName(now),
      talentDays,
      numbers: ringNumbers(state, p.from, p.to, p.nights),
      lvs: ringLvs(state, p.last),
      rows: mostProgress(state, p.from, p.to, kind === 'year' ? 3 : 2),
      ranks,
      titles,
      clicked: note ? { text: String(note.note).trim(), date: recordDate(note) } : null,
      line: companionLine(state, kind === 'year' ? 'W13' : 'W10', p.key),
    },
  };
}
