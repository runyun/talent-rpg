// The moment engine (spec 7.13): what the coach says, and when. Slots: morning (The Ascendant's
// ANALYSIS / HEADS-UP), finish (the coach card after a practice), dayEnd (Today's day-end card) and
// sunday (the week start's experiment). Each slot picks the highest score; what was given is kept
// in player.insightLog ({ key, slot, date }, last 120 days) and not given again within 14 days.

import { addDays, dateKey, fromDateKey } from '../time.js';
import { makeRng } from '../rng.js';
import { breakToday } from './breaks.js';
import { isDismissed } from './coach.js';
import { runningOf, dueResults } from './experiments.js';
import { DAY_KINDS, recordDate } from './records.js';

const NO_REPEAT = 14;
const KEEP = 120;
const FIRST_DAYS = 7;
const plus = (key, n) => dateKey(addDays(fromDateKey(key), n));

const IMPORTANCE = {
  warn: 5, result: 5, newClear: 4, stage: 3, clear: 3, progress: 2, hint: 2, forecast: 1, past: 1,
};

/** Is the coach quiet today (Take a break, the first 7 days)? */
export function coachQuiet(state, now) {
  const p = state.player || {};
  if (breakToday(p, now)) return true;
  const first = p.firstOpenedAt ? dateKey(new Date(p.firstOpenedAt)) : dateKey(now);
  return dateKey(now) < plus(first, FIRST_DAYS);
}

const logOf = (player) => (player && player.insightLog) || [];

/** Everything the coach could say now: [{ key, kind, importance, talentId, finding?, experiment?, change?, past? }]. */
export function candidates(state, now, { data, changes = [], past = [] }) {
  const out = [];
  const log = logOf(state.player);
  const given = new Set(log.map((e) => e.key));
  for (const f of data.findings) {
    if (f.suggestion && isDismissed(state.player, f.key, f.talentId, now)) continue;
    const key = `${f.key}|${f.talentId || ''}`;
    let kind = f.strength === 'warn' ? 'warn' : (f.strength === 'clear' ? 'clear' : 'hint');
    if (f.key === 'K07') kind = 'forecast';
    if (kind === 'clear' && !given.has(key)) kind = 'newClear';
    out.push({
      key, kind, talentId: f.talentId, finding: f,
    });
  }
  for (const e of runningOf(state.player)) {
    if (e.start > dateKey(now)) continue;
    out.push({
      key: `exp|${e.id}`, kind: 'progress', talentId: e.talentId, experiment: e,
    });
  }
  for (const e of dueResults(state.player, now)) {
    out.push({
      key: `result|${e.id}`, kind: 'result', talentId: e.talentId, experiment: e,
    });
  }
  for (const c of changes) {
    out.push({
      key: `stage|${c.talentId}|${c.stage}|${c.date}`, kind: 'stage', talentId: c.talentId, change: c,
    });
  }
  for (const x of past) {
    out.push({
      key: `${x.key}|${x.talentId}`, kind: 'past', talentId: x.talentId, past: x,
    });
  }
  return out.map((c) => ({ ...c, importance: IMPORTANCE[c.kind] }));
}

/**
 * The highest scores for a slot: [candidate], at most `count`. relevant(c) -> extra points for
 * this moment (finish: same talent +3; dayEnd: today's data +2). Candidates given in the last 14
 * days, or today in another slot, cannot be picked.
 */
export function pick(state, now, slot, list, { count = 1, relevant = () => 0, only = () => true } = {}) {
  if (coachQuiet(state, now)) return [];
  const today = dateKey(now);
  const from = plus(today, -NO_REPEAT);
  const log = logOf(state.player);
  const blocked = new Set(log.filter((e) => e.date > from && !(e.date === today && e.slot === slot)).map((e) => e.key));
  const todayOther = new Set(log.filter((e) => e.date === today && e.slot !== slot).map((e) => e.key));
  const given = new Set(log.map((e) => e.key));
  const rng = makeRng(`${today}|${slot}`);
  return list
    .filter((c) => only(c) && !blocked.has(c.key) && !todayOther.has(c.key))
    .map((c) => ({
      c, score: c.importance + relevant(c) + (given.has(c.key) ? 0 : 1), r: rng(),
    }))
    .sort((a, b) => b.score - a.score || b.c.importance - a.c.importance || a.r - b.r)
    .slice(0, count)
    .map((x) => x.c);
}

/** The player with given moments logged (older than 120 days dropped). */
export function logMoments(player, picked, slot, now) {
  const today = dateKey(now);
  const from = plus(today, -KEEP);
  const kept = logOf(player).filter((e) => e.date >= from && !(e.date === today && e.slot === slot && picked.some((c) => c.key === e.key)));
  return { ...player, insightLog: [...kept, ...picked.map((c) => ({ key: c.key, slot, date: today }))] };
}

// ---- After a practice (5.3.2): only what this practice added evidence to ----

/** Did this record add evidence to a candidate? */
export function addsEvidence(c, record, talent) {
  if (!record || c.talentId !== record.talentId) return false;
  if (c.experiment) return c.kind === 'progress';
  const f = c.finding;
  if (!f) return false;
  const passed = record.result === 'passed';
  const missed = (check) => (record.checksMissed || []).includes(check);
  switch (f.key) {
    case 'K01': return !passed && missed(f.vars.check);
    case 'K02': return passed && Boolean(record.afterOnTime);
    case 'K05': return passed;
    case 'K06': return !passed || record.feel === 'hard';
    case 'K12': return !missed(f.vars.check) && (talent.checks || []).includes(f.vars.check);
    default: return false;
  }
}

// ---- The day is done (5.1): today's data added to it ----

/** Talents practiced today (counted kinds). */
export function practicedToday(state, now) {
  const today = dateKey(now);
  return new Set(state.sessions.filter((r) => DAY_KINDS.includes(r.kind) && recordDate(r) === today).map((r) => r.talentId));
}
