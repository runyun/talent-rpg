// What Today shows and in what order (spec 5.1, 6.8, 6.9).
// Stage 12: the day's plan by anchors, the next talent, done talents and the empty states.

import { dateKey } from '../time.js';
import { DAY_KINDS, recordDate } from './records.js';
import { dayPlan } from './anchors.js';
import { needsFindStart, needsSetup } from './practice.js';

/** 'setup' | 'findStart' | 'task' */
export function cardKind(talent) {
  if (needsSetup(talent)) return 'setup';
  if (needsFindStart(talent)) return 'findStart';
  return 'task';
}

/** Has this talent a talent-day today? (Quick alone does not count, spec 6.9) */
export function doneToday(state, talentId, now) {
  const today = dateKey(now);
  return state.sessions.some((r) => r.talentId === talentId && DAY_KINDS.includes(r.kind) && recordDate(r) === today);
}

/** Any record today (Rest today and the challenge rule use this). */
export function practicedToday(state, now, talentId = null) {
  const today = dateKey(now);
  return state.sessions.some((r) => (!talentId || r.talentId === talentId) && recordDate(r) === today);
}

/**
 * Today's plan (spec 5.1): { groups, next, done, mode }.
 * groups: [{ anchorId, anchor, items: [{ talent, done }] }] in anchor order (Anytime today last).
 * next: the talent of the big card: the picked one (pickedId, still to do), else the first one
 * still to do. done: talents with a talent-day today, in the order they were done.
 * mode: 'plan' | 'allDone' | 'nothingToday' (all Off today) | 'allResting' | 'empty'.
 */
export function todayPlan(state, now, pickedId = null) {
  const groups = dayPlan(state, now).map((g) => ({
    ...g, items: g.talents.map((talent) => ({ talent, done: doneToday(state, talent.id, now) })),
  }));
  const todo = groups.flatMap((g) => g.items.filter((i) => !i.done).map((i) => i.talent));
  const today = dateKey(now);
  const doneIds = [];
  for (const r of state.sessions) {
    if (DAY_KINDS.includes(r.kind) && recordDate(r) === today && !doneIds.includes(r.talentId)) doneIds.push(r.talentId);
  }
  const done = doneIds.map((id) => state.talents.find((t) => t.id === id)).filter(Boolean);
  const picked = pickedId && state.talents.find((t) => t.id === pickedId && t.role === 'active');
  const next = picked || todo[0] || null;
  let mode = 'plan';
  if (!state.talents.length) mode = 'empty';
  else if (!state.talents.some((t) => t.role === 'active')) mode = 'allResting';
  else if (!groups.length) mode = 'nothingToday';
  else if (!todo.length) mode = 'allDone';
  return {
    groups, next, done, mode,
  };
}
