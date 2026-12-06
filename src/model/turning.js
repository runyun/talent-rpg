// Turning-point warning (spec 7.17, K11) and comparing with past you (spec 7.18, K13 / K14).
// Both only state what the data shows; no red, no guilt, no hurry.

import {
  addDays, dateKey, fromDateKey, monthDay, monthName, dayType,
} from '../time.js';
import { DAY_KINDS, recordDate } from './records.js';
import { settingFor, isOff, baseAnchor } from './anchors.js';
import { dirOf } from './practice.js';
import { practicesOf, stageOf } from './stages.js';

const plus = (key, n) => dateKey(addDays(fromDateKey(key), n));
const avg = (xs) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const fmt1 = (x) => (x === null ? null : String(Math.round(x * 10) / 10));

/** Numbers of a span: Quick share, Quick a week, Wanted to, done rate, on-time nights a week. */
function spanNumbers(state, from, to, now) {
  const days = Math.round((fromDateKey(to) - fromDateKey(from)) / 86400000) + 1;
  const recs = state.sessions.filter((r) => ['quick', ...DAY_KINDS].includes(r.kind) && recordDate(r) >= from && recordDate(r) <= to);
  const quick = recs.filter((r) => r.kind === 'quick').length;
  const wanted = [];
  for (const w of state.weeks.values()) if (w.weekStart >= plus(from, -6) && w.weekStart <= to && typeof w.wantedTo === 'number') wanted.push(w.wantedTo);
  let planned = 0;
  let done = 0;
  const today = dateKey(now);
  for (const t of state.talents.filter((x) => x.role === 'active')) {
    const doneDays = new Set(state.sessions.filter((r) => r.talentId === t.id && ['quick', ...DAY_KINDS].includes(r.kind)).map(recordDate));
    for (let d = from; d <= to && d < today; d = plus(d, 1)) {
      if (isOff(settingFor(t, dayType(fromDateKey(d))))) continue;
      planned += 1;
      if (doneDays.has(d)) done += 1;
    }
  }
  let onTime = 0;
  for (const n of (state.nights || new Map()).values()) if (n.onTime && n.night >= from && n.night <= to) onTime += 1;
  return {
    quickShare: recs.length ? quick / recs.length : null,
    quickWeek: (quick * 7) / days,
    wanted: avg(wanted),
    doneRate: planned ? done / planned : null,
    nightsWeek: (onTime * 7) / days,
  };
}

/**
 * K11 (7.17): the last 2 weeks against the 4 before; at least two of: Quick share up >= 20 points,
 * Wanted to down >= 0.8, done rate down >= 20 points, on-time nights down >= 2 a week. Returns a
 * finding (strength 'warn') or null. names: as for analyze().
 */
export function turningPoint(state, now, names) {
  const today = dateKey(now);
  const recentFrom = plus(today, -13);
  const before = spanNumbers(state, plus(today, -41), plus(today, -14), now);
  const recent = spanNumbers(state, recentFrom, today, now);
  const hits = [
    before.quickShare !== null && recent.quickShare !== null && recent.quickShare - before.quickShare >= 0.2,
    before.wanted !== null && recent.wanted !== null && before.wanted - recent.wanted >= 0.8,
    before.doneRate !== null && recent.doneRate !== null && before.doneRate - recent.doneRate >= 0.2,
    state.nights && state.nights.size && before.nightsWeek - recent.nightsWeek >= 2,
  ].filter(Boolean).length;
  if (hits < 2) return null;
  // The likely reason: the first that happened in the same 2 weeks.
  const active = state.talents.filter((t) => t.role === 'active');
  let event = null;
  let anchorId = null;
  const added = active.filter((t) => t.createdAt && dateKey(new Date(t.createdAt)) >= recentFrom).sort((a, b) => b.createdAt - a.createdAt)[0];
  if (added) {
    event = `${added.name} joined on ${monthDay(new Date(added.createdAt))}`;
    anchorId = baseAnchor(state, added, 'weekday');
  }
  if (!event) {
    const counts = new Map();
    for (const t of active) {
      const id = baseAnchor(state, t, 'weekday');
      if (id) counts.set(id, (counts.get(id) || 0) + 1);
    }
    const crowded = [...counts.entries()].find(([, n]) => n >= 3);
    if (crowded) anchorId = crowded[0];
  }
  if (!event) {
    const back = active.map((t) => (t.dormantTarget !== undefined ? t.roleSince : null)).filter((d) => d && d >= recentFrom).sort().pop();
    const brk = ((state.player && state.player.breaks) || []).map((b) => b.end).filter((d) => d && d >= recentFrom).sort().pop();
    const d = [back, brk].filter(Boolean).sort().pop();
    if (d) event = monthDay(fromDateKey(d));
  }
  const anchorName = anchorId ? names.setting({ kind: 'anchor', anchorId }) : null;
  const variant = event && anchorName ? null : 'B';
  // The two ways out: the newest talent of that anchor to the best-done anchor; or it rests 2 weeks.
  const inAnchor = active.filter((t) => anchorId && baseAnchor(state, t, 'weekday') === anchorId).sort((a, b) => b.createdAt - a.createdAt);
  const newest = inAnchor[0] || added || active.slice().sort((a, b) => b.createdAt - a.createdAt)[0] || null;
  let suggestion = null;
  if (newest) {
    const best = bestAnchor(state, anchorId, now);
    const old = names.setting(settingFor(newest, 'weekday')) || names.anytime;
    suggestion = best ? {
      kind: 'anchor',
      changes: [{ label: 3, old, new: best.name }],
      before: { anchors: newest.anchors || null },
      after: { anchors: { ...(newest.anchors || {}), weekday: { kind: 'anchor', anchorId: best.id }, weekend: 'same' } },
      goBack: old,
      vars: { talent: newest.name, old, new: best.name },
      option: 0,
    } : null;
    if (!suggestion && active.length > 1) {
      suggestion = {
        kind: 'dormant',
        changes: [{ label: 6, old: 'Active', new: 'Dormant' }],
        before: { role: 'active' },
        after: { role: 'dormant' },
        goBack: 'Active',
        vars: { talent: newest.name },
        option: 1,
      };
    }
  }
  return {
    key: 'K11',
    talentId: newest ? newest.id : null,
    strength: 'warn',
    variant,
    gap: 1,
    n: state.sessions.filter((r) => recordDate(r) >= plus(today, -41)).length,
    need: 0,
    vars: {
      anchor: anchorName, event, a: fmt1(before.quickWeek), b: fmt1(recent.quickWeek), x: fmt1(before.wanted), y: fmt1(recent.wanted),
    },
    chart: { kind: 'twoTrends', a: [before.quickWeek, recent.quickWeek], b: [before.wanted || 0, recent.wanted || 0] },
    main: fmt1(recent.quickWeek),
    compare: fmt1(before.quickWeek),
    suggestion,
  };
}

/** The anchor with the best done rate, other than `exceptId`: { id, name } or null. */
function bestAnchor(state, exceptId, now) {
  const from = plus(dateKey(now), -27);
  const rates = state.anchors.filter((a) => a.id !== exceptId).map((a) => {
    let planned = 0;
    let done = 0;
    for (const t of state.talents.filter((x) => x.role === 'active' && baseAnchor(state, x, 'weekday') === a.id)) {
      const doneDays = new Set(state.sessions.filter((r) => r.talentId === t.id && DAY_KINDS.includes(r.kind)).map(recordDate));
      for (let d = from; d < dateKey(now); d = plus(d, 1)) {
        if (isOff(settingFor(t, dayType(fromDateKey(d))))) continue;
        planned += 1;
        if (doneDays.has(d)) done += 1;
      }
    }
    return { id: a.id, name: a.name, rate: planned ? done / planned : 0.5 };
  });
  return rates.sort((a, b) => b.rate - a.rate)[0] || null;
}

// ---- Compared with past you (7.18) ----

/** Steps moved by the end of each week since the talent was added: [steps of week 1, 2, ...]. */
export function stepsByWeek(state, t, now) {
  if (!t.createdAt || !t.step) return [];
  const start = dateKey(new Date(t.createdAt));
  const list = practicesOf(state, t);
  const first = list.length ? list[0].value : t.start;
  if (first === null || first === undefined) return [];
  const weeks = Math.floor((fromDateKey(dateKey(now)) - fromDateKey(start)) / (7 * 86400000));
  const out = [];
  for (let w = 1; w <= weeks; w += 1) {
    const end = plus(start, 7 * w - 1);
    const upTo = list.filter((r) => r.date <= end);
    const v = upTo.length ? upTo[upTo.length - 1].value : first;
    out.push(Math.max(0, Math.round((dirOf(t) * (v - first)) / t.step)));
  }
  return out;
}

/** A Count talent's times by the end of each week since it was added (K14b, 7.18). */
export function timesByWeek(state, t, now) {
  if (!t.createdAt) return [];
  const start = dateKey(new Date(t.createdAt));
  const dates = state.sessions.filter((r) => r.talentId === t.id && r.kind === 'practice' && r.counted === true).map(recordDate);
  const weeks = Math.floor((fromDateKey(dateKey(now)) - fromDateKey(start)) / (7 * 86400000));
  const out = [];
  for (let w = 1; w <= weeks; w += 1) {
    const end = plus(start, 7 * w - 1);
    out.push(dates.filter((d) => d <= end).length);
  }
  return out;
}

/**
 * K13 (a past plateau) when the talent is in Plateau, else K14 (progress against another talent at the
 * same week). Returns { key, variant, vars, lines: [mine, theirs] } or null.
 */
export function pastSelf(state, t, now) {
  const stage = stageOf(state, t, now);
  if (stage && stage.stage === 'Plateau') {
    const log = (state.player && state.player.stageLog) || {};
    const past = [];
    for (const [id, list] of Object.entries(log)) {
      for (const e of list) if (e.stage === 'Plateau' && e.end && !(id === t.id && !e.end)) past.push({ id, ...e });
    }
    const last = past.sort((a, b) => (a.end < b.end ? 1 : -1))[0];
    const other = last ? state.talents.find((x) => x.id === last.id) : null;
    if (last && other) {
      const n = Math.round((fromDateKey(last.end) - fromDateKey(last.start)) / 86400000) + 1;
      const change = (last.changes || [])[0];
      return {
        key: 'K13',
        variant: change === undefined ? 'B' : null,
        vars: {
          talent: t.name, talent2: other.name, month: monthName(fromDateKey(last.end)), n, change,
        },
        lines: [stepsByWeek(state, t, now), stepsByWeek(state, other, now)],
      };
    }
  }
  // Count talents compare times, and only with Count talents (K14b); Measured with Measured.
  const count = t.kind === 'count';
  const byWeek = count ? timesByWeek : stepsByWeek;
  const mine = byWeek(state, t, now);
  if (mine.length < 3) return null;
  const others = state.talents.filter((x) => x.id !== t.id && x.createdAt && x.createdAt < t.createdAt && (x.kind === 'count') === count)
    .map((x) => ({ t: x, steps: byWeek(state, x, now) }))
    .filter((x) => x.steps.length >= mine.length);
  if (!others.length) return null;
  const same = others.filter((x) => x.t.dimension === t.dimension);
  const pickFrom = same.length ? same : others;
  const other = pickFrom.sort((a, b) => b.t.createdAt - a.t.createdAt)[0];
  const n = mine.length;
  return {
    key: count ? 'K14b' : 'K14',
    variant: null,
    vars: {
      talent: t.name, talent2: other.t.name, n, a: mine[n - 1], b: other.steps[n - 1],
    },
    lines: [mine, other.steps.slice(0, n)],
  };
}
