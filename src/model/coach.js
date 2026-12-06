// Analyses and findings (spec 7.14). Worked out again from the records at the first open of a day
// and kept in memory only (4.14). The last 8 weeks are used (K07 and K08: 4 weeks).
//
// A finding: { key, talentId, strength: 'clear' | 'hint', gap, n, vars, variant, chart, main,
// compare, suggestion }. It only says things happen together, never "because" (S570).
// suggestion: { kind, changes: [{ label, old, new }], hold, value, short } or null.
// Still learning: { key, q, talentId, have, need, what } for analyses that do not show yet.

import { dareFindings } from './dares.js';
import { CONFIG } from '../config.js';
import {
  addDays, dateKey, fromDateKey, startOfDay, dayType, sundayKey, hhmmFromMinutes, monthDay,
} from '../time.js';
import { fmtValue, fmtNumber } from '../format.js';
import { DAY_KINDS, recordDate } from './records.js';
import { settingFor, isOff, baseAnchor } from './anchors.js';
import { normalizeStep, dirOf } from './practice.js';
import { onBreakDay } from './breaks.js';
import { stageFindings } from './stages.js';
import { turningPoint } from './turning.js';
import { isCount, nextMark, easyStarts } from './count.js';

const DAY = 86400000;
export const WEEKS = 8;
const SHORT_WEEKS = 4;
const CLEAR_GAP = 0.25;
const HINT_GAP = 0.15;
const WANT_CLEAR = 0.8;
const WANT_HINT = 0.5;
const RANGE = [0.7, 0.85];

// Analyses that have a question in Still learning (copy sheet Q series), and the word of {what}.
const LEARNING = {
  K04: { q: 'Q01', what: 2 }, // planned days
  K01: { q: 'Q03', what: 4 }, // Not yet tries
  K08: { q: 'Q04', what: 3 }, // weeks
  K02: { q: 'Q08', what: 0 }, // practices
  // The analyses without a Q have their own question line (5.20.1).
  K03: { line: 'S623', what: 0 },
  K05: { line: 'S624', what: 0 },
  K07: { line: 'S625', what: 0 },
  K10: { line: 'S626', what: 0 },
};

const plusDays = (key, n) => dateKey(addDays(fromDateKey(key), n));
const daysApart = (a, b) => Math.round((fromDateKey(b) - fromDateKey(a)) / DAY);
const rate = (list) => (list.length ? list.filter((r) => r.result === 'passed').length / list.length : null);
const pctOf = (x) => Math.round(x * 100);

/** The window of the analyses: { from, to } date keys (to = yesterday's records count too, and today's). */
export function windowOf(now, weeks = WEEKS) {
  const today = dateKey(now);
  return { from: plusDays(today, -7 * weeks + 1), to: today };
}

/** Practices with a result (Passed / Not yet), oldest first, in a window, of a talent or all. */
export function practicesIn(state, from, to, talentId = null) {
  return state.sessions.filter((r) => r.kind === 'practice' && (r.result === 'passed' || r.result === 'notYet')
    && (!talentId || r.talentId === talentId) && recordDate(r) >= from && recordDate(r) <= to);
}

/** The night before a record's day: { onTime } or null. */
const nightBefore = (state, r) => (state.nights ? state.nights.get(plusDays(recordDate(r), -1)) || null : null);

/** Strength of a gap (7.14): both sides at the minimum and >= 25 points = CLEAR; 15-24, or half the data and >= 25 = HINT. */
export function strengthOf(gap, sides, min, { clear = CLEAR_GAP, hint = HINT_GAP } = {}) {
  const full = sides.every((n) => n >= min);
  const half = sides.every((n) => n >= Math.ceil(min / 2));
  if (full && gap >= clear) return 'clear';
  if (full && gap >= hint) return 'hint';
  if (half && gap >= clear) return 'hint';
  return null;
}

/** How many more records the sides need (for Still learning and S615). */
const missing = (sides, min) => sides.reduce((s, n) => s + Math.max(0, min - n), 0);

// ---- The analyses, one talent at a time ----

/** K01 method x result: a check missed far more on Not yet days than on passes. */
function k01(state, t, list) {
  const ny = list.filter((r) => r.result === 'notYet');
  const ps = list.filter((r) => r.result === 'passed');
  const checks = (t.checks || []).filter(Boolean);
  const learn = { key: 'K01', have: Math.min(ny.length, 5) + Math.min(ps.length, 5), need: 10 };
  if (!checks.length) return { learn: null };
  let best = null;
  for (const check of checks) {
    const missed = (r) => (r.checksMissed || []).includes(check);
    const a = ny.filter(missed).length;
    const c = ps.filter(missed).length;
    const gap = (ny.length ? a / ny.length : 0) - (ps.length ? c / ps.length : 0);
    if (!best || gap > best.gap) {
      best = {
        check, a, b: ny.length, c, d: ps.length, gap,
      };
    }
  }
  const strength = strengthOf(best.gap, [ny.length, ps.length], 5);
  if (!strength) return { learn };
  return {
    finding: {
      key: 'K01',
      strength,
      gap: best.gap,
      n: list.length,
      need: missing([ny.length, ps.length], 5),
      vars: {
        check: best.check, a: best.a, b: best.b, c: best.c, d: best.d, value: fmtValue(t, t.target),
      },
      ab: { a: best.a, b: best.b },
      chart: { kind: 'squares', rows: [ny.map((r) => (r.checksMissed || []).includes(best.check)), ps.map((r) => (r.checksMissed || []).includes(best.check))] },
      main: `${best.a}/${best.b}`,
      compare: `${best.c}/${best.d}`,
      suggestion: t.focus === best.check ? null : {
        kind: 'focus',
        changes: [{ label: 0, old: t.focus || '–', new: best.check }],
        hold: true,
        value: t.target,
        after: { focus: best.check },
        before: { focus: t.focus || '' },
        goBack: t.focus || '–',
        vars: { check: best.check, value: fmtValue(t, t.target) },
      },
    },
  };
}

/** K02 sleep x next day: pass rate after on-time nights and after late ones. */
function k02(state, t, list) {
  const sides = { on: [], late: [] };
  for (const r of list) {
    const night = nightBefore(state, r);
    if (night) sides[night.onTime ? 'on' : 'late'].push(r);
  }
  const ns = [sides.on.length, sides.late.length];
  const learn = { key: 'K02', have: Math.min(ns[0], 5) + Math.min(ns[1], 5), need: 10 };
  const p = rate(sides.on);
  const q = rate(sides.late);
  const gap = p !== null && q !== null ? p - q : 0;
  const strength = strengthOf(gap, ns, 5);
  // For K01's Also (7.14): how far apart the two sides are, when both have data.
  const cmp = p !== null && q !== null ? Math.abs(gap) : null;
  if (!strength) return { learn, cmp };
  const target = state.player && state.player.sleepTarget;
  const earlier = typeof target === 'number' ? (target - CONFIG.coach.bedtimeEarlierMin + 1440) % 1440 : null;
  return {
    finding: {
      key: 'K02',
      strength,
      gap,
      n: ns[0] + ns[1],
      need: missing(ns, 5),
      vars: {
        p: pctOf(p), q: pctOf(q), a: ns[0], b: ns[1], talent: t.name,
      },
      // "Passed after an on-time night. That's {a} of {b}." / S605: passes after on-time nights.
      ab: { a: sides.on.filter((r) => r.result === 'passed').length, b: ns[0] },
      chart: { kind: 'bars', bars: [p, q] },
      main: `${pctOf(p)}%`,
      compare: `${pctOf(q)}%`,
      suggestion: earlier === null ? null : {
        kind: 'bedtime',
        changes: [{ label: 4, old: hhmmFromMinutes(target), new: hhmmFromMinutes(earlier) }],
        before: { sleepTarget: target },
        after: { sleepTarget: earlier },
        goBack: hhmmFromMinutes(target),
        vars: { old: hhmmFromMinutes(target), new: hhmmFromMinutes(earlier) },
      },
    },
  };
}

/** K03 gap x result: back within a day off vs after 3 days off or more. */
function k03(state, t, list, names) {
  const near = [];
  const far = [];
  let prev = null;
  for (const r of list) {
    const d = recordDate(r);
    if (prev && d !== prev) {
      const off = daysApart(prev, d) - 1;
      if (off <= 1) near.push(r);
      else if (off >= 3) far.push(r);
    }
    prev = d;
  }
  const ns = [near.length, far.length];
  const p = rate(near);
  const q = rate(far);
  const gap = p !== null && q !== null ? p - q : 0;
  const strength = strengthOf(gap, ns, 4);
  const learn = { key: 'K03', have: Math.min(ns[0], 4) + Math.min(ns[1], 4), need: 8 };
  if (!strength) return { learn };
  // The suggestion: the day type that is Off comes on, with the other day type's place.
  let suggestion = null;
  for (const type of ['weekday', 'weekend']) {
    const other = type === 'weekday' ? 'weekend' : 'weekday';
    if (isOff(settingFor(t, type)) && !isOff(settingFor(t, other))) {
      const otherSetting = settingFor(t, other);
      const anchor = names.setting(otherSetting) || names.anytime;
      suggestion = {
        kind: 'schedule',
        changes: [{ label: 5, old: names.off, new: anchor, daytype: names.daytype(type) }],
        before: { anchors: t.anchors || null },
        after: { anchors: withSetting(t, type, otherSetting || null) },
        goBack: names.off,
        vars: { daytype: names.daytype(type), anchor },
        daytype: type,
      };
    }
  }
  return {
    finding: {
      key: 'K03',
      strength,
      gap,
      n: ns[0] + ns[1],
      need: missing(ns, 4),
      vars: { p: pctOf(p), q: pctOf(q) },
      chart: { kind: 'bars', bars: [p, q] },
      main: `${pctOf(p)}%`,
      compare: `${pctOf(q)}%`,
      suggestion,
    },
  };
}

/** A talent's anchors with one day type set (weekend 'same' is written out first). */
export function withSetting(t, type, setting) {
  const a = { weekday: null, weekend: 'same', ...(t.anchors || {}) };
  const out = { weekday: a.weekday === undefined ? null : a.weekday, weekend: a.weekend };
  if (out.weekend === 'same') out.weekend = out.weekday;
  out[type] = setting;
  return out;
}

/** Planned days of a talent in a window by day type: { weekday: { planned, done }, weekend: ... }. */
export function plannedDays(state, t, from, to, now) {
  const out = { weekday: { planned: 0, done: 0 }, weekend: { planned: 0, done: 0 } };
  const done = new Set(state.sessions.filter((r) => r.talentId === t.id && DAY_KINDS.includes(r.kind)).map(recordDate));
  const start = t.createdAt ? dateKey(new Date(t.createdAt)) : from;
  const rest = new Set((state.player && state.player.restDays) || []);
  for (let d = from > start ? from : start; d <= to; d = plusDays(d, 1)) {
    if (d === dateKey(now)) continue; // today is not over yet
    const type = dayType(fromDateKey(d));
    if (isOff(settingFor(t, type)) || rest.has(d) || onBreakDay(state.player, d, now)) continue;
    out[type].planned += 1;
    if (done.has(d)) out[type].done += 1;
  }
  return out;
}

/** K04 anchor x done: weekdays and weekends of the same talent. */
function k04(state, t, from, to, now, names, rates) {
  if (t.role !== 'active') return {};
  const pd = plannedDays(state, t, from, to, now);
  const ns = [pd.weekday.planned, pd.weekend.planned];
  const learn = { key: 'K04', have: Math.min(ns[0], 6) + Math.min(ns[1], 6), need: 12 };
  if (!ns[0] || !ns[1]) return { learn };
  const rw = pd.weekday.done / ns[0];
  const re = pd.weekend.done / ns[1];
  const low = rw <= re ? 'weekday' : 'weekend';
  const high = low === 'weekday' ? 'weekend' : 'weekday';
  const gap = Math.abs(rw - re);
  const strength = strengthOf(gap, ns, 6);
  if (!strength) return { learn, cmp: gap };
  const oldSetting = settingFor(t, low);
  const anchorName = names.setting(oldSetting) || names.anytime;
  // The anchor with the best done rate (all Active talents, both day types), other than this one.
  const best = rates.all.find((x) => x.anchorId !== baseAnchor(state, t, low));
  const newName = best ? best.name : null;
  return {
    finding: {
      key: 'K04',
      strength,
      gap,
      n: ns[0] + ns[1],
      need: missing(ns, 6),
      vars: {
        daytype: names.daytype(low),
        other: names.daytype(high),
        anchor: anchorName,
        a: pd[low].done,
        b: pd[low].planned,
        c: pd[high].done,
        d: pd[high].planned,
      },
      ab: { a: pd[low].done, b: pd[low].planned },
      chart: { kind: 'table', rows: [[names.daytype(low), anchorName, pd[low].done, pd[low].planned], [names.daytype(high), names.setting(settingFor(t, high)) || names.anytime, pd[high].done, pd[high].planned]] },
      main: `${pd[low].done}/${pd[low].planned}`,
      compare: `${pd[high].done}/${pd[high].planned}`,
      suggestion: !best ? null : {
        kind: 'anchor',
        changes: [{ label: 3, old: anchorName, new: newName, daytype: names.daytype(low) }],
        before: { anchors: t.anchors || null },
        after: { anchors: withSetting(t, low, { kind: 'anchor', anchorId: best.anchorId }) },
        goBack: anchorName,
        vars: {
          daytype: names.daytype(low), old: anchorName, new: newName, talent: t.name,
        },
        daytype: low,
      },
    },
  };
}

/** Done rate of each anchor (all Active talents, both day types): { all: [{ anchorId, name, rate }] }, best first. */
function anchorRates(state, from, to, now) {
  const out = { all: new Map() };
  for (const t of state.talents.filter((x) => x.role === 'active')) {
    const pd = plannedDays(state, t, from, to, now);
    for (const type of ['weekday', 'weekend']) {
      const id = baseAnchor(state, t, type);
      if (!id) continue;
      const m = out.all.get(id) || { anchorId: id, planned: 0, done: 0 };
      m.planned += pd[type].planned;
      m.done += pd[type].done;
      out.all.set(id, m);
    }
  }
  const list = (m) => [...m.values()].filter((x) => x.planned)
    .map((x) => ({ ...x, name: (state.anchors.find((a) => a.id === x.anchorId) || {}).name, rate: x.done / x.planned }))
    .filter((x) => x.name)
    .sort((a, b) => b.rate - a.rate);
  return { all: list(out.all) };
}

/** K05 / K06 difficulty: the last 8 practices out of 70-85%, or 3 Hard in the last 5 passes. */
function k0506(state, t, list) {
  const last = list.slice(-8);
  if (!t.step) return {};
  if (last.length < 8) return { learn: { key: 'K05', have: last.length, need: 8 } };
  const passed = last.filter((r) => r.result === 'passed').length;
  const r8 = passed / 8;
  const passes = list.filter((r) => r.result === 'passed').slice(-5);
  const hard = passes.filter((r) => r.feel === 'hard').length;
  let key = null;
  let gap = 0;
  let variant = null;
  if (r8 > RANGE[1]) {
    key = 'K05';
    gap = r8 - RANGE[1];
  } else if (r8 < RANGE[0]) {
    key = 'K06';
    gap = RANGE[0] - r8;
  } else if (passes.length >= 5 && hard >= 3) {
    key = 'K06';
    variant = 'B';
    gap = hard >= 4 ? CLEAR_GAP : HINT_GAP;
  }
  if (!key) return {};
  const strength = strengthOf(gap, [8], 8);
  if (!strength) return {};
  const bigger = key === 'K05';
  const next = normalizeStep(bigger ? t.step * 2 : t.step / 2, t.wholeNumbers);
  const fmt = (s) => fmtNumber(s, t.wholeNumbers) + (t.unit ? ` ${String(t.unit).trim()}` : '');
  return {
    finding: {
      key,
      variant,
      strength,
      gap,
      n: 8,
      need: 0,
      vars: variant ? { a: hard, b: passes.length, talent: t.name } : { a: passed, b: 8, talent: t.name },
      // K05 counts passes, K06 the Not yet tries ("Not yet again: {a} of the last {b}").
      ab: key === 'K05' ? { a: passed, b: 8 } : { a: 8 - passed, b: 8 },
      chart: { kind: 'trend', values: last.map((r) => r.value), passed: last.map((r) => r.result === 'passed') },
      main: variant ? `${hard}/${passes.length}` : `${passed}/8`,
      compare: null,
      suggestion: next === t.step || !next ? null : {
        kind: 'step',
        changes: [{ label: 2, old: fmt(t.step), new: fmt(next) }],
        before: { step: t.step },
        after: { step: next },
        goBack: fmt(t.step),
        vars: { old: fmt(t.step), new: fmt(next) },
      },
    },
  };
}

/** K07 forecast: the date of the next rank at the pace of the last 4 weeks. Always a HINT. */
function k07(state, t, now, fmtDate) {
  if (!t.rankValues || !t.step || t.target === null || t.target === undefined) return {};
  const { from } = windowOf(now, SHORT_WEEKS);
  const created = t.createdAt ? dateKey(new Date(t.createdAt)) : from;
  if (created > from) return {};
  const list = practicesIn(state, from, dateKey(now), t.id);
  const ranks = CONFIG.ranks;
  const nextRank = ranks.find((rk) => t.rankValues[rk] !== undefined && dirOf(t) * (t.rankValues[rk] - t.target) > 1e-9);
  if (!nextRank) return {};
  if (list.length < 8) return { learn: { key: 'K07', have: list.length, need: 8, rank: nextRank } };
  const startValue = list[0].value;
  const steps = (dirOf(t) * (t.target - startValue)) / t.step;
  if (!(steps > 0)) return {};
  const left = Math.ceil((dirOf(t) * (t.rankValues[nextRank] - t.target)) / t.step);
  const perPractice = steps / list.length;
  const n = Math.max(1, Math.round(list.length / SHORT_WEEKS));
  const when = (k) => (k > 0 ? addDays(startOfDay(now), Math.ceil((left / (perPractice * k)) * 7)) : null);
  const d1 = when(n);
  const d2 = when(n - 1);
  return {
    finding: {
      key: 'K07',
      strength: 'hint',
      gap: 0,
      n: list.length,
      need: 0,
      vars: {
        rank: nextRank, date: fmtDate(d1), n, m: n - 1, date2: d2 ? fmtDate(d2) : null,
      },
      chart: { kind: 'trend', values: list.map((r) => r.value), forecast: { value: t.rankValues[nextRank], at: d1 } },
      main: fmtDate(d1),
      compare: null,
      suggestion: null,
    },
  };
}

/**
 * K07 for a Count talent (6.26): the day the count reaches the next rank (or star) at the pace of
 * the last 4 weeks, n a week and n - 1 a week. Always a HINT.
 */
function k07count(state, t, now, fmtDate) {
  if (!t.rankValues) return {};
  const { from } = windowOf(now, SHORT_WEEKS);
  const created = t.createdAt ? dateKey(new Date(t.createdAt)) : from;
  if (created > from) return {};
  const list = practicesIn(state, from, dateKey(now), t.id);
  const next = nextMark(t);
  const rank = next.star ? 'S' : next.rank;
  if (list.length < 8) return { learn: { key: 'K07', have: list.length, need: 8, rank } };
  const added = list.filter((r) => r.counted !== false).length;
  if (!added || next.more <= 0) return {};
  const n = Math.max(1, Math.round(added / SHORT_WEEKS));
  const when = (k) => (k > 0 ? addDays(startOfDay(now), Math.ceil((next.more / k) * 7)) : null);
  const d1 = when(n);
  const d2 = when(n - 1);
  return {
    finding: {
      key: 'K07',
      strength: 'hint',
      gap: 0,
      n: list.length,
      need: 0,
      vars: {
        rank, date: fmtDate(d1), n, m: n - 1, date2: d2 ? fmtDate(d2) : null,
      },
      chart: { kind: 'trend', values: list.map((r) => r.value), forecast: { value: next.value, at: d1 } },
      main: fmtDate(d1),
      compare: null,
      suggestion: null,
    },
  };
}

/**
 * K17 getting easier to start (6.26): Easy on the last 10 Dones against the 10 before. 3 more =
 * HINT, 5 more = CLEAR; no suggestion (not an experiment).
 */
function k17(state, t) {
  const { window, hint, clear } = CONFIG.count.k17;
  const easy = easyStarts(state, t);
  if (easy.length < window * 2) return {};
  const recent = easy.slice(-window);
  const before = easy.slice(-window * 2, -window);
  const a = recent.filter(Boolean).length;
  const b = before.filter(Boolean).length;
  const diff = a - b;
  if (diff < hint) return {};
  return {
    finding: {
      key: 'K17',
      strength: diff >= clear ? 'clear' : 'hint',
      gap: diff / window,
      n: window * 2,
      need: 0,
      vars: { a, b },
      chart: { kind: 'squares', rows: [before, recent] },
      main: `${a}/${window}`,
      compare: `${b}/${window}`,
      suggestion: null,
    },
  };
}

// ---- Analyses of everything ----

/** Weekly practices and Wanted to for the 4 weeks before this one. */
function lastWeeks(state, now) {
  const sunday = fromDateKey(sundayKey(now));
  const weeks = [];
  for (let i = SHORT_WEEKS; i >= 1; i -= 1) {
    const from = dateKey(addDays(sunday, -7 * i));
    const to = plusDays(from, 6);
    const w = state.weeks.get(from);
    weeks.push({
      from, n: practicesIn(state, from, to).length, wanted: w && typeof w.wantedTo === 'number' ? w.wantedTo : null,
    });
  }
  return weeks;
}

/** K08 load x wanting: more practice, less wanting (4 weeks, all answered). */
function k08(state, now) {
  const weeks = lastWeeks(state, now);
  const answered = weeks.filter((w) => w.wanted !== null).length;
  const learn = {
    key: 'K08', talentId: null, have: answered, need: SHORT_WEEKS,
  };
  if (answered < SHORT_WEEKS) return { learn };
  const a = weeks[0].n;
  const b = weeks[SHORT_WEEKS - 1].n;
  const x = weeks[0].wanted;
  const y = weeks[SHORT_WEEKS - 1].wanted;
  const drop = x - y;
  if (!(b > a) || drop < WANT_HINT) return { learn };
  const strength = drop >= WANT_CLEAR ? 'clear' : 'hint';
  // The suggestion: the talent that grew least rests for 2 weeks.
  const { from } = windowOf(now, SHORT_WEEKS);
  const grew = (t) => {
    const list = practicesIn(state, from, dateKey(now), t.id);
    return list.length && t.step ? (dirOf(t) * (t.target - list[0].value)) / t.step : 0;
  };
  const active = state.talents.filter((t) => t.role === 'active');
  const least = active.slice().sort((p, q) => grew(p) - grew(q) || p.createdAt - q.createdAt)[0];
  return {
    finding: {
      key: 'K08',
      talentId: least ? least.id : null,
      strength,
      gap: drop,
      n: weeks.reduce((s, w) => s + w.n, 0),
      need: 0,
      vars: {
        a, b, x: fmt1(x), y: fmt1(y), talent: least ? least.name : null,
      },
      chart: { kind: 'twoTrends', a: weeks.map((w) => w.n), b: weeks.map((w) => w.wanted) },
      main: fmt1(y),
      compare: fmt1(x),
      suggestion: !least || active.length < 2 ? null : {
        kind: 'dormant',
        changes: [{ label: 6, old: 'Active', new: 'Dormant' }],
        before: { role: 'active' },
        after: { role: 'dormant' },
        goBack: 'Active',
        vars: { talent: least.name },
      },
    },
  };
}

/** K10 rest: the first practice after a rest day (Rest today, Take a break) vs other practices. */
function k10(state, now) {
  const { from, to } = windowOf(now);
  // Count talents have no Passed / Not yet (6.26).
  const counts = new Set(state.talents.filter(isCount).map((t) => t.id));
  const list = practicesIn(state, from, to).filter((r) => !counts.has(r.talentId));
  const rest = new Set((state.player && state.player.restDays) || []);
  const after = [];
  const other = [];
  const seenAfter = new Set();
  for (const r of list) {
    const d = recordDate(r);
    const prev = plusDays(d, -1);
    const isAfter = (rest.has(prev) || onBreakDay(state.player, prev, now)) && !seenAfter.has(d);
    if (isAfter) {
      after.push(r);
      seenAfter.add(d);
    } else other.push(r);
  }
  const p = rate(after);
  const q = rate(other);
  const gap = p !== null && q !== null ? p - q : 0;
  const strength = strengthOf(gap, [after.length, other.length], 4);
  const learn = { key: 'K10', have: Math.min(after.length, 4) + Math.min(other.length, 4), need: 8 };
  if (!strength) return { learn };
  return {
    finding: {
      key: 'K10',
      talentId: null,
      strength,
      gap,
      n: list.length,
      need: missing([after.length], 4),
      vars: { p: pctOf(p), q: pctOf(q) },
      chart: { kind: 'bars', bars: [p, q] },
      main: `${pctOf(p)}%`,
      compare: `${pctOf(q)}%`,
      suggestion: null,
    },
  };
}

function fmt1(x) {
  return x === null || x === undefined ? null : String(Math.round(x * 10) / 10);
}

/**
 * All findings and the Still learning list (7.14).
 * names: { daytype(type), setting(setting), anytime, off } from the UI (copy words).
 * Returns { findings (sorted), learning (closest 4), practices, nights }.
 */
export function analyze(state, now, names, { fmtDate = monthDay } = {}) {
  const { from, to } = windowOf(now);
  const findings = [];
  const learning = [];
  const rates = anchorRates(state, from, to, now);
  const add = (out, t) => {
    if (out.finding) findings.push({ talentId: t ? t.id : null, ...out.finding });
    if (out.learn && LEARNING[out.learn.key]) learning.push({ talentId: t ? t.id : null, ...out.learn, ...LEARNING[out.learn.key] });
  };
  for (const t of state.talents.filter((x) => x.role === 'active')) {
    if (isCount(t)) {
      // Count (6.26): K04, K07 (the next rank by the times), K17; nothing that needs Passed / Not yet.
      add(k04(state, t, from, to, now, names, rates), t);
      add(k07count(state, t, now, fmtDate), t);
      add(k17(state, t), t);
      continue;
    }
    const list = practicesIn(state, from, to, t.id);
    const o1 = k01(state, t, list);
    const o2 = k02(state, t, list);
    const o4 = k04(state, t, from, to, now, names, rates);
    // K01's Also (7.14): only when sleep (K02) and weekday / weekend (K04) both look the same (< 15 points).
    const apart = (o) => (o.finding ? Math.abs(o.finding.gap) : (o.cmp ?? null));
    if (o1.finding && apart(o2) !== null && apart(o4) !== null && apart(o2) < HINT_GAP && apart(o4) < HINT_GAP) o1.finding.also = true;
    add(o1, t);
    add(o2, t);
    add(k03(state, t, list, names), t);
    add(o4, t);
    add(k0506(state, t, list), t);
    add(k07(state, t, now, fmtDate), t);
  }
  add(k08(state, now), null);
  add(k10(state, now), null);
  // Dares (7.19): K15 and K16, on the Coach report only.
  for (const f of dareFindings(state.player)) findings.push(f);
  // From the stages (7.16): K09 plateau, K12 a solid check; and the turning-point warning (7.17).
  for (const t of state.talents.filter((x) => x.role === 'active')) {
    for (const f of stageFindings(state, t, now)) {
      if (f.key === 'K12' && isDismissed(state.player, f.key, f.talentId, now)) continue; // Not for me
      findings.push(f);
    }
  }
  const warn = turningPoint(state, now, names);
  if (warn && !isDismissed(state.player, warn.key, warn.talentId, now)) findings.push(warn);
  for (const f of findings) {
    if (f.suggestion) f.suggestion.dismissed = isDismissed(state.player, f.key, f.talentId, now);
  }
  const rankOf = (f) => ['warn', 'clear', 'hint'].indexOf(f.strength);
  findings.sort((a, b) => rankOf(a) - rankOf(b)
    || (hasTry(b) - hasTry(a))
    || b.gap - a.gap);
  // Still learning: the 4 closest, one row per question (the same question for two talents: the closer one).
  const byQ = new Map();
  for (const l of learning.filter((x) => x.have < x.need).sort((a, b) => (a.need - a.have) - (b.need - b.have))) {
    if (!byQ.has(l.q || l.line)) byQ.set(l.q || l.line, l);
  }
  const shownKeys = new Set(findings.map((f) => `${f.key}|${f.talentId}`));
  const still = [...byQ.values()].filter((l) => !shownKeys.has(`${l.key}|${l.talentId}`)).slice(0, 4);
  const nights = state.nights ? [...state.nights.keys()].filter((k) => k >= plusDays(from, -1) && k <= to).length : 0;
  return {
    findings, learning: still, learnAll: learning, practices: practicesIn(state, from, to).length, nights,
  };
}

const hasTry = (f) => (f.suggestion && !f.suggestion.dismissed ? 1 : 0);

/** Not for me (7.15): the same suggestion (K code + talent) does not come back for 8 weeks. */
export function isDismissed(player, key, talentId, now) {
  const id = `${key}|${talentId || ''}`;
  return ((player && player.dismissed) || []).some((d) => d.key === id && d.until > dateKey(now));
}

/** The player after Not for me on a finding. */
export function dismiss(player, key, talentId, now) {
  const until = plusDays(dateKey(now), CONFIG.coach.dismissWeeks * 7);
  const id = `${key}|${talentId || ''}`;
  return { ...player, dismissed: [...(player.dismissed || []).filter((d) => d.key !== id), { key: id, until }] };
}
