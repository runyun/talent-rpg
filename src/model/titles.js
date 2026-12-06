// Titles (spec 7.12, copy sheet part 9: TI01-TI35).
// Each title has a test and, when the copy has one, a progress line. A title is earned the moment
// its test passes (earnedAt in ms) and is never taken back, except when the practice that earned
// it is undone (it is part of the same saved player, spec 7.12).
// Counters that cannot be read back from the records live in player.titleStats:
//   plateausEnded, plateausEndedWithCheck (TI01, TI05, TI06), quickSaves (TI23),
//   dropped: { dim: true } a part whose ring fell below its best Lv (TI21).

import { CONFIG } from '../config.js';
import {
  addDays, dateKey, dayType, fromDateKey, sundayKey, DAY,
} from '../time.js';
import { fmtValue } from '../format.js';
import { title as titleEntry, TITLE_KEYS } from '../text.js';
import { DAY_KINDS, recordAt, recordDate } from './records.js';
import { atLeast, dirOf, rankIndex } from './practice.js';
import {
  DIMENSIONS, PRACTICE_DIMENSIONS, dimLabel, onTimeNights, ringOf,
} from './dims.js';
import { settingFor } from './anchors.js';

export const TITLE_IDS = TITLE_KEYS;
export const TITLE_GROUPS = ['Practice quality', 'Ranks and milestones', 'Coming back', 'Balance', 'Sleep'];

const statsOf = (player) => (player && player.titleStats) || {};
// Count talents (6.26) have no target to measure: titles about steps and targets leave them out.
const measured = (t) => t.kind !== 'count' && t.start !== null && t.start !== undefined && t.target !== null && t.target !== undefined && !t.needsSetup;
const fmtCount = (n) => Number(n).toLocaleString('en-US');

/** Practices with a result (not Quick, challenges, Find your start or Check-in). */
const practices = (st) => st.sessions.filter((r) => r.kind === 'practice' && r.result);

/** Complete weeks (Sunday keys) before the week of now, oldest first, from the first record. */
function pastWeeks(st, now) {
  if (!st.sessions.length) return [];
  const out = [];
  const end = sundayKey(now);
  for (let wk = sundayKey(fromDateKey(recordDate(st.sessions[0]))); wk < end; wk = dateKey(addDays(fromDateKey(wk), 7))) out.push(wk);
  return out;
}

const weekOf = (r) => sundayKey(fromDateKey(recordDate(r)));

/** Pass rate of one talent's practices in a week, or null with fewer than 4 (spec 5.20). */
function weekRate(list) {
  if (list.length < 4) return null;
  return list.filter((r) => r.result === 'passed').length / list.length;
}

/** Best of a list by score: { item, score } or null. */
function best(list, score) {
  let out = null;
  for (const item of list) {
    const s = score(item);
    if (s === null || s === undefined) continue;
    if (!out || s > out.score) out = { item, score: s };
  }
  return out;
}

/** Steps a talent's target is from its start (toward the goal). */
function stepsUp(t) {
  if (!measured(t) || !t.step) return 0;
  return Math.max(0, Math.floor(((t.target - t.start) * dirOf(t)) / t.step + 1e-9));
}

/** The value that is `times` the start (more is better) or the start / times (less is better). */
function timesValue(t, times) {
  return dirOf(t) > 0 ? t.start * times : t.start / times;
}

function timesTitle(st, times) {
  const list = st.talents.filter((t) => measured(t) && t.start > 0);
  const done = list.some((t) => atLeast(t, t.target, timesValue(t, times)));
  const b = best(list, (t) => (dirOf(t) > 0 ? t.target / timesValue(t, times) : timesValue(t, times) / t.target));
  return {
    done,
    progress: b ? { vars: { talent: b.item.name, value: fmtValue(b.item, b.item.target), goal: fmtValue(b.item, timesValue(b.item, times)) }, x: Math.min(1, b.score), y: 1 } : null,
  };
}

const count = (x, y, extra = {}) => ({ done: x >= y, progress: { vars: { x: fmtCount(Math.min(x, y)), ...extra }, x: Math.min(x, y), y } });

function rankTitle(st, rank) {
  const list = st.talents.filter((t) => t.rank);
  const done = list.some((t) => rankIndex(t.rank) >= rankIndex(rank));
  const b = best(list, (t) => rankIndex(t.rank));
  return { done, progress: b ? { vars: { talent: b.item.name, rank: b.item.rank }, x: b.score, y: rankIndex(rank) } : null };
}

/** Distinct days (date keys) of a talent's records. */
function daysOf(st, talentId) {
  return new Set(st.sessions.filter((r) => r.talentId === talentId).map(recordDate));
}

function nightsList(st) {
  return st.nights ? [...st.nights.values()] : [];
}

// ---- The 35 tests ----

const TESTS = {
  TI01: (st) => ({ done: (statsOf(st.player).plateausEnded || 0) >= 1 }),
  TI02: (st, now) => {
    let bestRun = 0;
    let ever = false;
    const weeks = pastWeeks(st, now);
    const list = practices(st);
    for (const t of st.talents) {
      let run = 0;
      for (const wk of weeks) {
        const rate = weekRate(list.filter((r) => r.talentId === t.id && weekOf(r) === wk));
        run = rate !== null && rate >= 0.7 && rate <= 0.85 ? run + 1 : 0;
        if (run >= 4) ever = true;
      }
      bestRun = Math.max(bestRun, run);
    }
    return { done: ever, progress: { vars: { x: Math.min(bestRun, 4) }, x: Math.min(bestRun, 4), y: 4 } };
  },
  TI03: (st) => count(st.talents.reduce((n, t) => n + (t.fixed || []).length, 0), 10),
  TI04: (st) => {
    const checksOf = (r) => {
      if (typeof r.checks === 'number') return r.checks;
      const t = st.talents.find((x) => x.id === r.talentId);
      return t ? (t.checks || []).length : 0;
    };
    return count(st.sessions.filter((r) => r.kind === 'practice' && checksOf(r) > 0 && !(r.checksMissed || []).length).length, 10);
  },
  TI05: (st) => {
    const stuck = st.talents.find((t) => t.plateau && t.plateau.active);
    return { done: (statsOf(st.player).plateausEndedWithCheck || 0) >= 1, progress: stuck ? { vars: { talent: stuck.name } } : null };
  },
  TI06: (st) => count(statsOf(st.player).plateausEnded || 0, 3),
  TI07: (st) => {
    const b = best(st.talents, stepsUp);
    const x = b ? b.score : 0;
    return { done: x >= 10, progress: b && x > 0 ? { vars: { talent: b.item.name, x: Math.min(x, 10) }, x: Math.min(x, 10), y: 10 } : null };
  },
  TI08: (st) => timesTitle(st, 2),
  TI09: (st) => timesTitle(st, 3),
  TI10: (st) => count(st.sessions.filter((r) => r.note && String(r.note).trim()).length, 30),
  TI11: (st) => ({
    done: st.sessions.some((r) => r.kind === 'challenge' && r.result === 'passed')
      || st.talents.some((t) => t.rank && rankIndex(t.rank) > 0),
  }),
  TI12: (st) => ({ done: PRACTICE_DIMENSIONS.some((d) => ((st.player.slots || {})[d] || 1) > CONFIG.talentSlots.start) }),
  TI13: (st) => rankTitle(st, 'B'),
  TI14: (st) => rankTitle(st, 'S'),
  TI15: (st) => ({ done: st.talents.some((t) => (t.stars || 0) > 0), progress: { vars: {} } }),
  TI16: (st) => count(st.talents.filter((t) => t.rank === 'S').length, 3),
  TI17: (st) => ({ done: st.talents.some((t) => t.role === 'mastered' || t.masteredAt) }),
  TI18: (st) => count(st.sessions.filter((r) => r.kind === 'challenge').length, 10),
  TI19: (st) => count(st.sessions.length, 1000),
  TI20: (st) => {
    const times = st.sessions.map(recordAt).sort((a, b) => a - b);
    let done = false;
    for (let i = 1; i < times.length && !done; i += 1) done = times[i] - times[i - 1] >= CONFIG.returnAfterDays * DAY;
    return { done };
  },
  TI21: (st, now) => {
    const dropped = statsOf(st.player).dropped || {};
    const bestLv = st.player.dimBestLv || {};
    let done = false;
    let shown = null;
    for (const dim of DIMENSIONS) {
      if (!dropped[dim] || !bestLv[dim]) continue;
      const lv = ringOf(st, dim, now).lv;
      if (lv >= bestLv[dim]) done = true;
      else if (!shown) shown = { vars: { dimension: dimLabel(dim), x: lv, y: bestLv[dim] }, x: lv, y: bestLv[dim] };
    }
    return { done, progress: shown };
  },
  TI22: (st) => {
    const slept = st.talents.filter((t) => t.dormantTarget !== null && t.dormantTarget !== undefined);
    const done = slept.some((t) => t.role === 'active' && measured(t) && t.findStart !== 'awaken' && atLeast(t, t.target, t.dormantTarget));
    return { done, progress: slept.length ? null : { vars: {} } };
  },
  TI23: (st) => count(statsOf(st.player).quickSaves || 0, 5),
  TI24: (st) => {
    const b = best(st.talents, (t) => daysOf(st, t.id).size);
    const x = b ? b.score : 0;
    return { done: x >= 100, progress: b && x > 0 ? { vars: { talent: b.item.name, x: Math.min(x, 100) }, x: Math.min(x, 100), y: 100 } : null };
  },
  TI25: (st) => count(new Set(st.sessions.map((r) => recordDate(r).slice(0, 7))).size, 6),
  TI26: (st) => count(PRACTICE_DIMENSIONS.filter((d) => st.talents.some((t) => t.dimension === d && t.role !== 'dormant')).length, 4),
  TI27: (st, now) => count(PRACTICE_DIMENSIONS.filter((d) => ringOf(st, d, now).lv >= 3).length, 4),
  TI28: (st, now) => count(DIMENSIONS.filter((d) => ringOf(st, d, now).lv >= 4).length, 5),
  TI29: (st) => {
    const parts = new Map(); // week -> set of parts
    for (const r of st.sessions) {
      if (![...DAY_KINDS, 'quick'].includes(r.kind)) continue;
      const t = st.talents.find((x) => x.id === r.talentId);
      if (!t || !PRACTICE_DIMENSIONS.includes(t.dimension)) continue;
      const wk = weekOf(r);
      if (!parts.has(wk)) parts.set(wk, new Set());
      parts.get(wk).add(t.dimension);
    }
    return count([...parts.values()].filter((s) => s.size === PRACTICE_DIMENSIONS.length).length, 4);
  },
  TI30: (st) => {
    const days = new Map(); // talentId -> set of days
    for (const r of st.sessions) {
      if (r.kind === 'checkIn') continue;
      if (!days.has(r.talentId)) days.set(r.talentId, new Set());
      days.get(r.talentId).add(recordDate(r));
    }
    let n = 0;
    for (const t of st.talents) {
      for (const day of days.get(t.id) || []) {
        const s = settingFor(t, dayType(fromDateKey(day)));
        if (s && s.kind === 'after' && (days.get(s.talentId) || new Set()).has(day)) n += 1;
      }
    }
    return count(n, 5);
  },
  TI31: (st) => {
    const by = {};
    for (const key of (st.player.owned && st.player.owned.stories) || []) {
      const c = String(key).split('-')[0];
      by[c] = (by[c] || 0) + 1;
    }
    return count(Math.max(0, ...Object.values(by)), 3);
  },
  TI32: (st, now) => {
    const x = onTimeNights(st, now);
    return { done: x >= CONFIG.dimLv.sleepFrom[4], progress: { vars: { x: Math.min(x, 13) }, x: Math.min(x, 13), y: 13 } };
  },
  TI33: (st, now) => {
    const months = new Map();
    for (const n of nightsList(st)) {
      const m = n.night.slice(0, 7);
      if (!months.has(m)) months.set(m, []);
      months.get(m).push(Math.abs(n.bedtime - n.target));
    }
    const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
    const done = [...months.values()].some((l) => l.length >= 20 && mean(l) <= 15);
    const cur = months.get(dateKey(now).slice(0, 7));
    return { done, progress: cur ? { vars: { x: Math.round(mean(cur)) } } : null };
  },
  TI34: (st) => {
    const nights = st.nights || new Map();
    const n = st.sessions.filter((r) => {
      if (r.kind !== 'challenge' || r.result !== 'passed') return false;
      const night = nights.get(dateKey(addDays(fromDateKey(recordDate(r)), -1)));
      return Boolean(night && night.onTime);
    }).length;
    return count(n, 3);
  },
  TI35: (st) => {
    const nights = st.nights || new Map();
    const n = nightsList(st).filter((f) => fromDateKey(f.night).getDay() === 5 && f.onTime).filter((f) => {
      const sat = nights.get(dateKey(addDays(fromDateKey(f.night), 1)));
      return Boolean(sat && sat.onTime);
    }).length;
    return count(n, 4);
  },
};

/** Has the title been earned? */
export function hasTitle(player, id) {
  return ((player && player.titles) || []).some((x) => x.id === id);
}

/** When a title was earned (ms), or null. */
export function earnedAt(player, id) {
  const x = ((player && player.titles) || []).find((e) => e.id === id);
  if (!x) return null;
  return typeof x.earnedAt === 'number' ? x.earnedAt : new Date(x.earnedAt).getTime();
}

/**
 * Every title with its state for the Titles page: { id, group, name, condition, earned, at,
 * progressText, x, y } (x, y: the bar, only for titles with a number).
 */
export function titleList(st, now) {
  return TITLE_IDS.map((id) => {
    const e = titleEntry(id);
    const at = earnedAt(st.player, id);
    const out = {
      id, group: e.group, name: e.name, condition: e.condition, earned: at !== null, at,
    };
    if (at !== null || !e.progress) return out;
    const r = TESTS[id](st, now);
    if (r.progress) {
      out.progress = { template: e.progress, vars: r.progress.vars || {} };
      if (typeof r.progress.x === 'number' && r.progress.y) {
        out.x = r.progress.x;
        out.y = r.progress.y;
      }
    }
    return out;
  });
}

/** Earned and total: { x, y }. */
export function titleCount(player) {
  return { x: ((player && player.titles) || []).filter((e) => TITLE_IDS.includes(e.id)).length, y: TITLE_IDS.length };
}

/**
 * Check the titles against a state whose player may change (st.player is the base player).
 * Marks parts whose ring dropped below their best Lv (TI21), then adds the titles earned now.
 * Returns { player, earned: [ids], changed }.
 */
export function checkTitles(st, now) {
  const p = st.player;
  let player = p;
  const stats = statsOf(p);
  const dropped = { ...(stats.dropped || {}) };
  let markDrop = false;
  for (const dim of DIMENSIONS) {
    const bestLv = (p.dimBestLv || {})[dim] || 0;
    if (!bestLv || dropped[dim]) continue;
    if (ringOf(st, dim, now).lv < bestLv) {
      dropped[dim] = true;
      markDrop = true;
    }
  }
  if (markDrop) player = { ...player, titleStats: { ...stats, dropped } };
  const view = { ...st, player };
  const at = now.getTime();
  const earned = TITLE_IDS.filter((id) => !hasTitle(player, id) && TESTS[id](view, now).done);
  if (earned.length) {
    player = {
      ...player,
      titles: [...(player.titles || []), ...earned.map((id) => ({ id, earnedAt: at }))],
      disclosure: { ...(player.disclosure || {}), titles: (player.disclosure && player.disclosure.titles) || dateKey(now) },
    };
  }
  return { player, earned, changed: player !== p };
}

/** S460 feed items for titles earned now. */
export function titleFeedItems(ids, now, hhmm) {
  return ids.map((id) => ({
    date: dateKey(now), time: hhmm, type: 'you', companionId: null, key: 'S460', vars: { title: titleEntry(id).name },
  }));
}

/** Count the plateau end and the Quick that kept a part (titleStats; spec 7.12 TI01, TI05, TI06, TI23). */
export function bumpStats(player, { plateauEnded = false, withCheck = false, quickSave = false }) {
  if (!plateauEnded && !quickSave) return player;
  const s = { ...statsOf(player) };
  if (plateauEnded) {
    s.plateausEnded = (s.plateausEnded || 0) + 1;
    if (withCheck) s.plateausEndedWithCheck = (s.plateausEndedWithCheck || 0) + 1;
  }
  if (quickSave) s.quickSaves = (s.quickSaves || 0) + 1;
  return { ...player, titleStats: s };
}
