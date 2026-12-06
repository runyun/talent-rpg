// Count talents (spec 6.26): done = one time; ranks come from the times added up. There is no
// start, step or target to adjust, no Find your start, no step back, no challenge and no plateau.
// talent.kind: 'measured' | 'count'; talent.count: the times so far (count talents only).

import { CONFIG } from '../config.js';
import { dateKey } from '../time.js';
import { rankSteps } from './practice.js';

const RANKS = CONFIG.ranks;
const HOUR = 3600000;

/** Is this a Count talent? (Data v13; older talents are Measured.) */
export const isCount = (t) => Boolean(t) && t.kind === 'count';

/** Rank values of a Count goal: E 0, then 1/12, 3/12, 6/12, 9/12 of the goal, S = goal; each at least 1 more. */
export function countRankValues(goal) {
  const steps = rankSteps(goal);
  return Object.fromEntries(RANKS.map((r, i) => [r, steps[i]]));
}

/**
 * A new goal (spec 6.26): ranks already reached keep their numbers; the others follow the new goal,
 * each at least 1 more than the one before it.
 */
export function regoal(t, goal) {
  const fresh = countRankValues(goal);
  const reached = RANKS.indexOf(t.rank || 'E');
  const values = {};
  RANKS.forEach((r, i) => {
    if (i <= reached && t.rankValues && typeof t.rankValues[r] === 'number') values[r] = t.rankValues[r];
    else values[r] = Math.max(fresh[r], i ? values[RANKS[i - 1]] + 1 : 0);
  });
  values.S = Math.max(values.S, goal);
  return { ...t, goal: values.S, rankValues: values };
}

/** The smallest goal allowed now: 12, and more than the times so far (spec 6.26). */
export const minGoal = (t) => Math.max(CONFIG.count.minGoal, ((t && t.count) || 0) + 1);

/** Times between two stars after Rank S: ceil(goal / 4). */
export const starEvery = (goal) => Math.ceil(goal / CONFIG.count.starEvery);

/**
 * The next mark (S652): { rank, value, more, from } for the next rank, or { star: true, value, more,
 * from } for the next star after S. from: where the current rank (or star) began, for the bar.
 */
export function nextMark(t) {
  const count = t.count || 0;
  const i = RANKS.indexOf(t.rank || 'E');
  if (i < RANKS.length - 1) {
    const rank = RANKS[i + 1];
    const value = t.rankValues[rank];
    return {
      rank, value, more: Math.max(0, value - count), from: t.rankValues[RANKS[i]] || 0,
    };
  }
  const every = starEvery(t.goal);
  const stars = t.stars || 0;
  const value = t.goal + (stars + 1) * every;
  return {
    star: true, value, more: Math.max(0, value - count), from: t.goal + stars * every,
  };
}

/**
 * Does a Done at `at` add to the count (spec 6.26)? At most 2 a day for each talent, the second 3
 * hours or more after the one before it (as the rings, 6.21). Records that added carry counted: true.
 */
export function countsNow(state, t, at) {
  const day = dateKey(new Date(at));
  const added = state.sessions
    .filter((r) => r.talentId === t.id && r.counted === true && r.date === day)
    .map((r) => r.at)
    .sort((a, b) => a - b);
  if (added.length >= CONFIG.ringCount.perTalentDay) return false;
  if (added.length && at - added[added.length - 1] < CONFIG.ringCount.gapHours * HOUR) return false;
  return true;
}

/**
 * One Done of a Count talent. Returns { talent, counted, gained: ['D', ...], star: n | null }.
 * The rank goes up as soon as the count reaches it; after S, a star each starEvery more times.
 */
export function applyDone(state, t, at) {
  const counted = countsNow(state, t, at);
  const out = { ...t };
  const gained = [];
  let star = null;
  if (counted) {
    out.count = (t.count || 0) + 1;
    let i = RANKS.indexOf(out.rank || 'E');
    while (i < RANKS.length - 1 && out.count >= out.rankValues[RANKS[i + 1]]) {
      i += 1;
      gained.push(RANKS[i]);
    }
    if (gained.length) out.rank = RANKS[i];
    else if (out.rank === 'S') {
      const every = starEvery(out.goal);
      const stars = Math.floor((out.count - out.goal) / every);
      if (stars > (out.stars || 0)) {
        out.stars = stars;
        star = stars;
      }
    }
  }
  return {
    talent: out, counted, gained, star,
  };
}

/** Months to Rank S at 3 times a week (S650). */
export const monthsToS = (goal) => Math.max(1, Math.round(goal / CONFIG.count.perWeek / (52 / 12)));

/** The fields of a new Count talent (4.3): start 0, no step, today's target 1. */
export function countFields(goal) {
  return {
    kind: 'count', count: 0, start: 0, estimate: 0, step: null, target: 1, unit: '', wholeNumbers: true,
    goal, rankValues: countRankValues(goal), bestValue: null,
  };
}

/** Easy (how hard it was to start) on the last n Dones, newest last. */
export function easyStarts(state, t) {
  return state.sessions
    .filter((r) => r.talentId === t.id && r.kind === 'practice')
    .sort((a, b) => (a.at || 0) - (b.at || 0))
    .map((r) => r.feel === 'easy');
}
