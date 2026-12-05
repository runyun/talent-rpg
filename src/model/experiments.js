// Experiments (spec 7.15, 6.22, 4.14). One change for 14 days, then a result: It helped / No
// clear change / Ended early; Keep it or Go back. At most one per talent and three at once.
// Experiments give no Mana, no vault tickets and are not practices.
//
// An experiment: { id, talentId, key ('K01|talentId'), kind, before, after, holdTarget, holdValue,
// start, plannedEnd, end, status (running / kept / reverted / endedEarly), measure, beforeValue,
// afterValue, verdict (helped / noClear), n, short, goBack, vars, daytype }.

import { CONFIG } from '../config.js';
import {
  addDays, dateKey, fromDateKey, dayType,
} from '../time.js';
import { breakDaysBetween } from './breaks.js';
import { DAY_KINDS, recordDate } from './records.js';
import { practicesIn } from './coach.js';
import { roleChange } from './roles.js';
import { settingFor, isOff } from './anchors.js';

const plus = (key, n) => dateKey(addDays(fromDateKey(key), n));
const listOf = (player) => (player && player.experiments) || [];

export const runningOf = (player) => listOf(player).filter((e) => e.status === 'running');

/** The running experiment of a talent, or null. */
export function runningFor(player, talentId) {
  return runningOf(player).find((e) => e.talentId === talentId) || null;
}

/** Does an experiment hold this talent's target today (K01, K09)? */
export function holdsTarget(player, talentId, now = new Date()) {
  const e = runningFor(player, talentId);
  return Boolean(e && e.holdTarget && e.start <= dateKey(now));
}

/** The last day as it stands: the planned 14 days, moved later by the break days inside (7.15). */
export function lastDayOf(player, e) {
  let end = e.plannedEnd;
  for (let i = 0; i < 4; i += 1) {
    const next = plus(e.plannedEnd, breakDaysBetween(player, e.start, end));
    if (next === end) break;
    end = next;
  }
  return end;
}

/** Day n of 14 today (break days do not count); 0 before it starts. */
export function dayOf(player, e, now = new Date()) {
  const today = dateKey(now);
  if (today < e.start) return 0;
  const days = Math.round((fromDateKey(today) - fromDateKey(e.start)) / 86400000) + 1;
  return Math.max(1, Math.min(CONFIG.coach.days, days - breakDaysBetween(player, e.start, today)));
}

/** The 14 dots: how many are past (filled). */
export const dotsPast = (player, e, now) => Math.max(0, dayOf(player, e, now) - 1);

/** The first day of a new experiment: today, or tomorrow when the talent was practiced today. */
export function startDay(state, talentId, now) {
  const today = dateKey(now);
  const practiced = talentId && state.sessions.some((r) => r.talentId === talentId && DAY_KINDS.includes(r.kind) && recordDate(r) === today);
  return practiced ? plus(today, 1) : today;
}

/**
 * Can one start for this talent? { ok, why: 'talent' | 'full', date } (S616, S622): the date is the
 * day after the running one (of this talent, or the first of the three to end).
 */
export function canStart(player, talentId) {
  const mine = talentId ? runningFor(player, talentId) : null;
  if (mine) return { ok: false, why: 'talent', date: plus(lastDayOf(player, mine), 1) };
  const all = runningOf(player);
  if (all.length >= CONFIG.coach.maxRunning) {
    const first = all.map((e) => lastDayOf(player, e)).sort()[0];
    return { ok: false, why: 'full', date: plus(first, 1) };
  }
  return { ok: true };
}

/** A new experiment from a finding with a suggestion. */
export function newExperiment(state, finding, now, short) {
  const s = finding.suggestion;
  const start = startDay(state, finding.talentId, now);
  return {
    id: `x${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`,
    talentId: finding.talentId,
    key: `${finding.key}|${finding.talentId || ''}`,
    kind: s.kind,
    before: s.before,
    after: s.after,
    holdTarget: Boolean(s.hold),
    holdValue: s.hold ? s.value : null,
    start,
    plannedEnd: plus(start, CONFIG.coach.days - 1),
    end: null,
    status: 'running',
    measure: finding.key,
    beforeValue: null,
    afterValue: null,
    verdict: null,
    n: null,
    short,
    goBack: s.goBack,
    vars: { ...finding.vars, ...s.vars },
    daytype: s.daytype || null,
    changes: s.changes,
  };
}

/**
 * The settings written by an experiment: which 'after' (start) or 'before' (Go back).
 * Returns { talent, player } with the changed records (either may be null).
 */
export function settingsFor(state, e, which, now = new Date()) {
  const values = e[which] || {};
  const t = e.talentId ? state.talents.find((x) => x.id === e.talentId) : null;
  if (e.kind === 'bedtime') return { talent: null, player: { ...state.player, sleepTarget: values.sleepTarget } };
  if (!t) return { talent: null, player: null };
  if (e.kind === 'dormant') {
    const role = values.role === 'dormant' ? 'dormant' : 'active';
    if (t.role === role) return { talent: null, player: null };
    return { talent: roleChange(t, role, now, state.player).talent, player: null };
  }
  return { talent: { ...t, ...values }, player: null };
}

/** The player with an experiment added or replaced. */
export function withExperiment(player, e) {
  const list = listOf(player).filter((x) => x.id !== e.id);
  return { ...player, experiments: [...list, e] };
}

// ---- Measures (7.15) ----

const passRate = (list) => (list.length ? list.filter((r) => r.result === 'passed').length / list.length : null);
const distance = (r) => (r === null ? null : (r < 0.7 ? 0.7 - r : (r > 0.85 ? r - 0.85 : 0)));

/** Done rate of a talent's planned days of one type in a span. */
function doneRate(state, t, type, from, to) {
  if (!t) return { a: 0, b: 0, rate: null };
  const done = new Set(state.sessions.filter((r) => r.talentId === t.id && DAY_KINDS.includes(r.kind)).map(recordDate));
  let a = 0;
  let b = 0;
  for (let d = from; d <= to; d = plus(d, 1)) {
    const dt = dayType(fromDateKey(d));
    if (dt !== type || isOff(settingFor(t, dt))) continue;
    b += 1;
    if (done.has(d)) a += 1;
  }
  return { a, b, rate: b ? a / b : null };
}

function wantedIn(state, from, to) {
  const out = [];
  for (const w of state.weeks.values()) {
    if (w.weekStart >= plus(from, -6) && w.weekStart <= to && typeof w.wantedTo === 'number') out.push(w.wantedTo);
  }
  return out.length ? out.reduce((s, x) => s + x, 0) / out.length : null;
}

/**
 * The value of an experiment's measure over a span, and the numbers of its Progress line.
 * Returns { value, vars, n } (value: a share 0-1, or Wanted to 1-5; lower is better for K01, K05, K06).
 */
export function measureSpan(state, e, from, to) {
  const t = e.talentId ? state.talents.find((x) => x.id === e.talentId) : null;
  const list = practicesIn(state, from, to, e.talentId);
  const n = list.length;
  const check = e.vars && e.vars.check;
  switch (e.measure) {
    case 'K01': {
      const missed = list.filter((r) => (r.checksMissed || []).includes(check)).length;
      const ny = list.filter((r) => r.result === 'notYet');
      const nyMissed = ny.filter((r) => (r.checksMissed || []).includes(check)).length;
      return {
        value: ny.length ? nyMissed / ny.length : null, n, vars: { check, a: missed, b: n }, held: list.filter((r) => !(r.checksMissed || []).includes(check)).length,
      };
    }
    case 'K02': {
      let on = 0;
      let nights = 0;
      for (let d = from; d <= to; d = plus(d, 1)) {
        const night = state.nights && state.nights.get(d);
        if (night) {
          nights += 1;
          if (night.onTime) on += 1;
        }
      }
      const after = list.filter((r) => state.nights && state.nights.get(plus(recordDate(r), -1)));
      return { value: passRate(after), n, vars: { a: on, b: nights } };
    }
    case 'K03': {
      let longest = 0;
      let prev = null;
      for (const r of list) {
        const d = recordDate(r);
        if (prev && d !== prev) longest = Math.max(longest, Math.round((fromDateKey(d) - fromDateKey(prev)) / 86400000) - 1);
        prev = d;
      }
      return { value: passRate(list), n, vars: { a: n, m: longest } };
    }
    case 'K04': {
      const r = doneRate(state, t, e.daytype, from, to);
      return { value: r.rate, n, vars: { a: r.a, b: r.b, daytype: e.vars.daytype } };
    }
    case 'K05':
    case 'K06': {
      const passed = list.filter((r) => r.result === 'passed').length;
      return { value: distance(passRate(list)), rate: passRate(list), n, vars: { a: passed, b: n } };
    }
    case 'K09': {
      const done = list.filter((r) => !(r.checksMissed || []).includes(check)).length;
      return { value: n ? done / n : null, n, vars: { check, a: done, b: n } };
    }
    case 'K11': {
      const x = wantedIn(state, from, to);
      const quick = state.sessions.filter((r) => r.kind === 'quick' && recordDate(r) >= from && recordDate(r) <= to).length;
      const days = Math.max(1, Math.round((fromDateKey(to) - fromDateKey(from)) / 86400000) + 1);
      return { value: x, n: practicesIn(state, from, to).length, vars: { a: String(Math.round((quick * 70) / days) / 10) } };
    }
    case 'K12':
      return { value: null, n, vars: { check } };
    case 'K08': {
      const x = wantedIn(state, from, to);
      return { value: x, n: practicesIn(state, from, to).length, vars: { x: x === null ? '–' : String(Math.round(x * 10) / 10) } };
    }
    default:
      return { value: passRate(list), n, vars: {} };
  }
}

const LOWER_BETTER = ['K01', 'K05', 'K06'];

/** The spans compared: before = the 4 weeks before the start; after = the experiment so far. */
export function spans(player, e, now) {
  const today = dateKey(now);
  const last = e.end || lastDayOf(player, e);
  return {
    before: { from: plus(e.start, -7 * CONFIG.coach.beforeWeeks), to: plus(e.start, -1) },
    after: { from: e.start, to: last < today ? last : today },
  };
}

/**
 * The result (7.15): { before, after, verdict: 'helped' | 'noClear', few (under 4 practices), n }.
 * Ended early is the status, not the verdict: the numbers are worked out the same way.
 */
export function resultOf(state, e, now) {
  const sp = spans(state.player, e, now);
  const b = measureSpan(state, e, sp.before.from, sp.before.to);
  const a = measureSpan(state, e, sp.after.from, sp.after.to);
  const wantedOnly = e.measure === 'K08' || e.measure === 'K11';
  const few = !wantedOnly && e.measure !== 'K12' && a.n < CONFIG.coach.minPractices;
  // K12 has nothing to measure: the check moved to Retired checks (its Result line).
  let verdict = e.measure === 'K12' ? 'helped' : 'noClear';
  if (!few && a.value !== null && b.value !== null) {
    const diff = LOWER_BETTER.includes(e.measure) ? b.value - a.value : a.value - b.value;
    const need = wantedOnly ? CONFIG.coach.helpedWanted : CONFIG.coach.helped;
    if (diff >= need - 1e-9) verdict = 'helped';
  }
  return {
    before: b, after: a, verdict, few, n: a.n,
  };
}

/** Experiments whose time is up (the day after their last day): their result shows once. */
export function dueResults(player, now) {
  const today = dateKey(now);
  return runningOf(player).filter((e) => lastDayOf(player, e) < today);
}

/** The player with an experiment closed: status kept / reverted / endedEarly, with its numbers. */
export function closeExperiment(player, e, status, result, now, { early = false } = {}) {
  const today = dateKey(now);
  const end = early ? (e.start > today ? e.start : today) : lastDayOf(player, e);
  return withExperiment(player, {
    ...e,
    status,
    end,
    endedEarly: early || e.endedEarly || false,
    beforeValue: result ? result.before.value : null,
    afterValue: result ? result.after.value : null,
    verdict: result ? result.verdict : null,
    few: result ? result.few : false,
    n: result ? result.n : null,
  });
}

/**
 * A running experiment whose talent is gone, Dormant (not by the experiment itself) or Mastered
 * ends (6.22): endedEarly, the settings stay, no result screen. Returns the new player or null.
 */
export function closeOrphans(player, talents) {
  let changed = false;
  const list = listOf(player).map((e) => {
    if (e.status !== 'running' || !e.talentId) return e;
    const t = talents.find((x) => x.id === e.talentId);
    const gone = !t || t.role === 'mastered' || (t.role === 'dormant' && e.kind !== 'dormant');
    if (!gone) return e;
    changed = true;
    return {
      ...e, status: 'endedEarly', endedEarly: true, end: dateKey(new Date()), silent: true,
    };
  });
  return changed ? { ...player, experiments: list } : null;
}

/** Ended experiments, newest first (Past experiments). */
export const pastOf = (player) => listOf(player).filter((e) => e.status !== 'running')
  .sort((a, b) => (a.end < b.end ? 1 : -1));
