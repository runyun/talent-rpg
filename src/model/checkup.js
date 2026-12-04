// Check-up (spec 5.20): last full week (Sunday to Saturday before this week), so it changes
// every Sunday. Four habit boxes, the tips worth a look, pass rate by talent, and pass rate after
// on-time and late nights (last 4 weeks). Tips only say what to try.

import {
  addDays, dateKey, fromDateKey, sundayKey,
} from '../time.js';
import { DAY_KINDS, recordDate } from './records.js';
import { PRACTICE_DIMENSIONS } from './dims.js';

const MIN_PRACTICES = 4;
const RANGE = [0.7, 0.85];
const MIN_SLEEP_SIDE = 5;

/** The last full week: { from, to } date keys. */
export function lastFullWeek(now) {
  const sunday = fromDateKey(sundayKey(now));
  return { from: dateKey(addDays(sunday, -7)), to: dateKey(addDays(sunday, -1)) };
}

const inRange = (r, from, to) => {
  const d = recordDate(r);
  return d >= from && d <= to;
};

/** Practices with a result (not Quick, challenges, Find your start or Check-in). */
const practicesOf = (state, talentId, from, to) => state.sessions.filter((r) => r.kind === 'practice' && r.result
  && (!talentId || r.talentId === talentId) && inRange(r, from, to));

/** The Wanted to answers of the last 4 weeks (the weeks before this one). */
function wantedAvg(state, now) {
  const sunday = fromDateKey(sundayKey(now));
  const scores = [];
  for (let i = 1; i <= 4; i += 1) {
    const w = state.weeks.get(dateKey(addDays(sunday, -7 * i)));
    if (w && typeof w.wantedTo === 'number') scores.push(w.wantedTo);
  }
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
}

/** Pass rate of each Active talent last week: [{ talent, n, passed, rate (null under 4) }]. */
export function passRates(state, now) {
  const { from, to } = lastFullWeek(now);
  return state.talents.filter((t) => t.role === 'active').map((t) => {
    const list = practicesOf(state, t.id, from, to);
    const passed = list.filter((r) => r.result === 'passed').length;
    return {
      talent: t, n: list.length, passed, rate: list.length >= MIN_PRACTICES ? passed / list.length : null,
    };
  });
}

export const inPassRange = (rate) => rate !== null && rate >= RANGE[0] && rate <= RANGE[1];

/**
 * Pass rate the day after on-time nights and after late nights, last 4 weeks:
 * { onTime: { n, rate }, late: { n, rate }, shown } (shown: each side has 5 practices or more).
 */
export function sleepAndPractice(state, now) {
  const sunday = fromDateKey(sundayKey(now));
  const from = dateKey(addDays(sunday, -28));
  const to = dateKey(addDays(sunday, -1));
  const sides = { onTime: [], late: [] };
  for (const r of practicesOf(state, null, from, to)) {
    const night = state.nights && state.nights.get(dateKey(addDays(fromDateKey(recordDate(r)), -1)));
    if (!night) continue;
    sides[night.onTime ? 'onTime' : 'late'].push(r);
  }
  const side = (l) => ({ n: l.length, rate: l.length ? l.filter((r) => r.result === 'passed').length / l.length : null });
  const out = { onTime: side(sides.onTime), late: side(sides.late) };
  out.shown = out.onTime.n >= MIN_SLEEP_SIDE && out.late.n >= MIN_SLEEP_SIDE;
  return out;
}

/**
 * Everything on the Check-up page:
 * { from, to, habits: [{ key, value, goal, ok }], tips: [...], rates, inRange, rated, sleep }.
 * A tip: { kind, dim, fact: { key, vars }, idea: { key } | null, open: { page, arg } | null }.
 */
export function checkup(state, now, metrics = []) {
  const { from, to } = lastFullWeek(now);
  const fromMs = fromDateKey(from).getTime();
  const toMs = addDays(fromDateKey(to), 1).getTime();

  // Sleep on time: on-time nights of the week.
  let onTime = 0;
  for (const n of (state.nights || new Map()).values()) if (n.onTime && n.night >= from && n.night <= to) onTime += 1;

  // Parts practiced: practice parts with a talent-day.
  const partDays = {};
  for (const r of state.sessions) {
    if (!DAY_KINDS.includes(r.kind) || !inRange(r, from, to)) continue;
    const t = state.talents.find((x) => x.id === r.talentId);
    if (t && t.dimension) partDays[t.dimension] = (partDays[t.dimension] || 0) + 1;
  }
  const parts = PRACTICE_DIMENSIONS.filter((d) => partDays[d]).length;

  const wanted = wantedAvg(state, now);
  const changes = metrics.filter((m) => (m.type === 'focusEdit' || m.type === 'stepEdit') && m.at >= fromMs && m.at < toMs).length;
  const habits = [
    { key: 'sleep', value: `${onTime}/7`, goal: 'S475', ok: onTime >= 5 },
    { key: 'parts', value: `${parts}/4`, goal: 'S476', ok: parts === PRACTICE_DIMENSIONS.length },
    {
      key: 'wanted', value: wanted === null ? '–' : fmt1(wanted), goal: 'S477', ok: wanted === null ? null : wanted >= 3.5,
    },
    { key: 'changes', value: String(changes), goal: 'S480', ok: changes <= 2 },
  ];

  const tips = [];
  const rates = passRates(state, now);
  for (const r of rates) {
    if (r.rate === null) continue;
    const fact = { key: 'S446', vars: { talent: r.talent.name, x: r.passed, y: r.n } };
    if (r.rate > RANGE[1]) tips.push({ dim: r.talent.dimension, fact, idea: 'S447', open: { page: 'targetStep', arg: r.talent.id } });
    else if (r.rate < RANGE[0]) tips.push({ dim: r.talent.dimension, fact, idea: 'S448', open: { page: 'targetStep', arg: r.talent.id } });
  }
  for (const t of state.talents.filter((x) => x.role === 'active')) {
    const passes = state.sessions.filter((r) => r.talentId === t.id && r.kind === 'practice' && r.result === 'passed').slice(-5);
    if (passes.filter((r) => r.feel === 'hard').length >= 3) {
      tips.push({ dim: t.dimension, fact: { key: 'S449', vars: { talent: t.name } }, idea: null, open: { page: 'targetStep', arg: t.id } });
    }
  }
  for (const dim of PRACTICE_DIMENSIONS) {
    if (!state.talents.some((t) => t.dimension === dim && t.role === 'active')) continue;
    if (!partDays[dim]) tips.push({ dim, fact: { key: 'S450', vars: { dimension: dim } }, idea: 'S451', open: { page: 'todayFilter', arg: dim } });
  }
  if (wanted !== null && wanted < 3.5) tips.push({ dim: null, fact: { key: 'S457', vars: { x: fmt1(wanted) } }, idea: 'S87', open: { page: 'settings' } });
  if (changes > 2) tips.push({ dim: null, fact: { key: 'S79', vars: { count: changes } }, idea: 'S88', open: null });

  const rated = rates.filter((r) => r.rate !== null);
  return {
    from, to, habits, tips, rates, rated: rated.length, inRange: rated.filter((r) => inPassRange(r.rate)).length, sleep: sleepAndPractice(state, now),
  };
}

/** One decimal at most (3.5, 4). */
function fmt1(x) {
  return String(Math.round(x * 10) / 10);
}

export const pct = (rate) => Math.round(rate * 100);
