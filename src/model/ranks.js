// Rank values after Target & step is saved (spec 5.8.2, 6.3): ranks already reached keep their
// numbers; the ones not reached yet are spread again between the highest reached one and the goal,
// in the same shares (D 1/12, C 3/12, B 6/12, A 9/12, S 1), on whole steps, at least 2 steps apart.

import { CONFIG } from '../config.js';
import {
  computeRankValues, rankIndex, roundValue, valueUnit,
} from './practice.js';

const RANKS = CONFIG.ranks;
const EPS = 1e-9;
const GAP = 2; // steps between two ranks not reached yet (spec 6.3, 7.1)

/** Has the talent been measured (Find your start done), so its rank values are kept? */
export function hasRankValues(t) {
  return t.start !== null && t.start !== undefined && Boolean(t.rankValues) && !t.needsSetup;
}

/**
 * The frozen part: { index, value } of the highest rank reached, or null when nothing is frozen
 * (Rank E: the ranks are spread from the start again).
 */
export function highestReached(t) {
  if (!hasRankValues(t)) return null;
  const i = rankIndex(t.rank);
  if (i <= 0) return null;
  return { index: i, value: t.rankValues[t.rank] };
}

/** Ranks not reached yet (S included). */
function openRanks(t) {
  const top = highestReached(t);
  return RANKS.slice((top ? top.index : 0) + 1);
}

/**
 * What Target & step allows (5.8.2): the goal must be past the highest rank reached, with room
 * for 2 steps between the ranks still to go; and the most step units. Returns
 * { ok, maxUnits } (maxUnits null when there is no extra cap).
 */
export function stepLimit(t, { start, goal, wholeNumbers }) {
  const unit = valueUnit(wholeNumbers);
  const top = highestReached(t);
  const open = openRanks(t).length;
  if (!top) {
    if (start === null || start === undefined || goal === null || goal === undefined) return { ok: true, maxUnits: null };
    const maxUnits = Math.floor(Math.abs(goal - start) / (GAP * (RANKS.length - 1)) / unit + EPS);
    return { ok: maxUnits >= 1, maxUnits };
  }
  if (!open) return { ok: true, maxUnits: null }; // Rank S: every value stays
  const dir = Math.sign(t.goal - (t.start ?? t.goal)) || 1;
  if (goal === null || goal === undefined || dir * (goal - top.value) <= EPS) return { ok: false, maxUnits: 0 };
  const maxUnits = Math.floor(Math.abs(goal - top.value) / (GAP * open) / unit + EPS);
  return { ok: maxUnits >= 1, maxUnits };
}

/**
 * The new rank values (spec 6.3). Ranks reached keep their numbers; Rank E (nothing reached yet)
 * spreads from the new start. S is always the goal unless S is already reached.
 */
export function redistribute(t, {
  start, goal, step, wholeNumbers,
}) {
  const top = highestReached(t);
  if (top && top.index >= RANKS.length - 1) return { ...t.rankValues };
  const v = top ? top.value : start;
  const fromIndex = top ? top.index : 0;
  const shares = CONFIG.rankShares;
  const fv = shares[fromIndex];
  const dir = goal >= v ? 1 : -1;
  const total = Math.max(0, Math.ceil(Math.abs(goal - v) / step - EPS));
  const out = top ? { ...t.rankValues } : {};
  if (!top) out.E = roundValue(wholeNumbers, start);
  // Steps from v for each rank still to go, in order.
  const idx = [];
  for (let i = fromIndex + 1; i < RANKS.length; i += 1) idx.push(i);
  const steps = idx.map((i) => {
    if (i === RANKS.length - 1) return total;
    const share = (shares[i] - fv) / (1 - fv);
    return Math.round((Math.abs(goal - v) * share) / step);
  });
  // At least 2 steps after the one before (pushed up), and room for the ones after (pulled down).
  let prev = 0;
  for (let k = 0; k < steps.length - 1; k += 1) {
    steps[k] = Math.max(steps[k], prev + GAP);
    prev = steps[k];
  }
  for (let k = steps.length - 2; k >= 0; k -= 1) steps[k] = Math.min(steps[k], steps[k + 1] - GAP);
  idx.forEach((i, k) => {
    out[RANKS[i]] = i === RANKS.length - 1 ? roundValue(wholeNumbers, goal) : roundValue(wholeNumbers, v + dir * steps[k] * step);
  });
  return out;
}

/** The values shown before Find your start: cut from the estimate on the spot (not saved). */
export function estimatedValues(t) {
  const ok = (x) => x !== null && x !== undefined && x !== '';
  if (!ok(t.estimate) || !ok(t.goal) || !t.step || t.estimate === t.goal) return null;
  return computeRankValues({
    start: t.estimate, goal: t.goal, step: t.step, wholeNumbers: t.wholeNumbers,
  });
}
