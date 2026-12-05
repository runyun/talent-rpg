// Ask your data (spec 5.25): the answers to Q01-Q08, worked out when a question is opened (not
// saved). Each answer is { q, ok, need: { n, what } | null, talentId, vars, finding, kind, range, ... }
// where the words come from the copy sheet (Q, K and S603) in the UI.

import { CONFIG } from '../config.js';
import {
  addDays, dateKey, dayType, fromDateKey,
} from '../time.js';
import { DAY_KINDS, recordDate } from './records.js';
import { baseAnchor } from './anchors.js';
import { windowOf, plannedDays, practicesIn } from './coach.js';
import { practiceLv, PRACTICE_DIMENSIONS, DIMENSIONS } from './dims.js';
import { pastOf } from './experiments.js';
import { dirOf } from './practice.js';

export const QUESTIONS = ['Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08'];
const plus = (key, n) => dateKey(addDays(fromDateKey(key), n));
const pctOf = (x) => (x === null ? null : Math.round(x * 100));
const MIN_CELL = 6; // planned days of an anchor on a day type (as K04)
const FOUR_WEEKS = 28;
const active = (state) => state.talents.filter((t) => t.role === 'active');
const need = (n, what) => ({ n: Math.max(1, Math.ceil(n)), what });
const learnOf = (data, key, talentId = undefined) => data.learnAll
  .filter((l) => l.key === key && (talentId === undefined || l.talentId === talentId))
  .sort((a, b) => (a.need - a.have) - (b.need - b.have))[0] || null;
const findingOf = (data, key) => data.findings.find((f) => f.key === key) || null;

/** Q01: each anchor on weekdays and weekends: planned, done, passes / practices. */
function anchorCells(state, now, names) {
  const { from, to } = windowOf(now);
  const cells = new Map();
  for (const t of active(state)) {
    const pd = plannedDays(state, t, from, to, now);
    for (const type of ['weekday', 'weekend']) {
      const id = baseAnchor(state, t, type);
      if (!id) continue;
      const k = `${id}|${type}`;
      const c = cells.get(k) || {
        anchorId: id, type, planned: 0, done: 0, passed: 0, practiced: 0,
      };
      c.planned += pd[type].planned;
      c.done += pd[type].done;
      for (const r of practicesIn(state, from, to, t.id)) {
        if (dayType(fromDateKey(r.date)) !== type) continue;
        c.practiced += 1;
        if (r.result === 'passed') c.passed += 1;
      }
      cells.set(k, c);
    }
  }
  return [...cells.values()].map((c) => ({
    ...c,
    name: names.setting({ kind: 'anchor', anchorId: c.anchorId }),
    rate: c.planned ? c.done / c.planned : null,
    pass: c.practiced ? c.passed / c.practiced : null,
  })).filter((c) => c.name);
}

function q01(state, now, data, names) {
  const cells = anchorCells(state, now, names);
  const big = cells.filter((c) => c.planned >= MIN_CELL).sort((a, b) => b.rate - a.rate);
  if (big.length < 2) {
    const sizes = cells.map((c) => c.planned).sort((a, b) => b - a);
    return { ok: false, need: need(MIN_CELL - (sizes[1] || 0), 2) };
  }
  const best = big[0];
  const worst = big[big.length - 1];
  const f = data.findings.find((x) => x.key === 'K04' && x.suggestion) || null;
  return {
    ok: true,
    vars: {
      best: best.name, daytype: names.daytype(best.type), worst: worst.name, p: pctOf(best.pass), q: pctOf(worst.pass),
    },
    more: best.pass !== null && worst.pass !== null,
    chart: {
      kind: 'table',
      rows: big.map((c) => [names.daytype(c.type), c.name, c.done, c.planned]),
    },
    range: windowOf(now),
    finding: f,
  };
}

function q02(state, now, data) {
  const f = findingOf(data, 'K09');
  if (f) return { ok: true, talentId: f.talentId, finding: f, from: 'K09', range: windowOf(now) };
  // No talent in a plateau: the talent closest to having a stage (6 practices).
  const counts = active(state).map((t) => ({ t, n: state.sessions.filter((r) => r.talentId === t.id && r.kind === 'practice').length }));
  const under = counts.filter((x) => x.n < 6).sort((a, b) => b.n - a.n)[0];
  return { ok: false, need: under && under.n === Math.max(...counts.map((x) => x.n)) ? need(6 - under.n, 0) : null };
}

function q03(state, now, data) {
  const f = findingOf(data, 'K01');
  if (f) return { ok: true, talentId: f.talentId, finding: f, from: 'K01', range: windowOf(now) };
  const l = learnOf(data, 'K01');
  return { ok: false, need: l ? need(l.need - l.have, 4) : null };
}

/** Weeks (Sunday start) of the last 4 full weeks: practices and Wanted to. */
function lastWeeks(state, now, n = 4) {
  const thisWeek = dateKey(addDays(fromDateKey(dateKey(now)), -now.getDay()));
  const out = [];
  for (let i = n; i >= 1; i -= 1) {
    const ws = plus(thisWeek, -7 * i);
    const we = plus(ws, 6);
    const w = state.weeks.get(ws);
    out.push({
      weekStart: ws,
      n: state.sessions.filter((r) => DAY_KINDS.includes(r.kind) && recordDate(r) >= ws && recordDate(r) <= we).length,
      wanted: w && typeof w.wantedTo === 'number' ? w.wantedTo : null,
    });
  }
  return out;
}

function q04(state, now, data) {
  const f = findingOf(data, 'K08');
  if (f) return { ok: true, finding: f, from: 'K08', range: windowOf(now) };
  const l = learnOf(data, 'K08');
  if (l && l.have < l.need) return { ok: false, need: need(l.need - l.have, 3) };
  const weeks = lastWeeks(state, now);
  const wanted = weeks.map((w) => w.wanted).filter((x) => x !== null);
  if (!wanted.length) return { ok: false, need: need(1, 3) };
  const last = weeks[weeks.length - 1];
  return {
    ok: true,
    vars: { x: wanted[wanted.length - 1], a: last.n },
    chart: { kind: 'twoTrends', a: weeks.map((w) => w.n), b: weeks.map((w) => w.wanted ?? 0) },
    range: { from: weeks[0].weekStart, to: plus(last.weekStart, 6) },
  };
}

function q05(state, now) {
  const from = plus(dateKey(now), -(FOUR_WEEKS - 1));
  const to = dateKey(now);
  const recs = state.sessions.filter((r) => DAY_KINDS.includes(r.kind) && recordDate(r) >= from && recordDate(r) <= to);
  if (recs.length < CONFIG.coach.minPractices) return { ok: false, need: need(CONFIG.coach.minPractices - recs.length, 0) };
  const dimOf = (id) => (state.talents.find((t) => t.id === id) || {}).dimension;
  const parts = PRACTICE_DIMENSIONS.map((dim) => ({
    dim, n: recs.filter((r) => dimOf(r.talentId) === dim).length, lv: practiceLv(state, dim, now), has: active(state).some((t) => t.dimension === dim),
  }));
  const pick = parts.filter((p) => p.has).sort((a, b) => a.n - b.n || a.lv - b.lv)[0];
  if (!pick) return { ok: false, need: null };
  const nights = [...(state.nights || new Map()).values()].filter((x) => x.onTime && x.night >= from && x.night <= to).length;
  return {
    ok: true,
    dim: pick.dim,
    vars: { a: pick.n, lv: pick.lv },
    chart: {
      kind: 'rings',
      parts: DIMENSIONS.map((dim) => (dim === 'sleep' ? { dim, n: nights } : { dim, n: parts.find((p) => p.dim === dim).n, lv: parts.find((p) => p.dim === dim).lv })),
    },
    range: { from, to },
  };
}

/** Q06: steps each talent moved in the last 4 weeks. */
function q06(state, now) {
  const today = dateKey(now);
  const from = plus(today, -FOUR_WEEKS);
  const rows = [];
  let youngest = null;
  for (const t of active(state)) {
    if (!t.step || !t.createdAt) continue;
    const born = dateKey(new Date(t.createdAt));
    if (born > from) {
      const age = Math.round((fromDateKey(today) - fromDateKey(born)) / 86400000);
      youngest = youngest === null ? age : Math.max(youngest, age);
      continue;
    }
    const list = state.sessions.filter((r) => r.talentId === t.id && r.kind === 'practice' && typeof r.value === 'number')
      .sort((a, b) => (a.at || 0) - (b.at || 0));
    if (!list.length) continue;
    const before = list.filter((r) => r.date <= from).pop() || list[0];
    const nowV = list[list.length - 1].value;
    rows.push({
      talentId: t.id, name: t.name, a: before.value, b: nowV, steps: Math.max(0, Math.round((dirOf(t) * (nowV - before.value)) / t.step)),
    });
  }
  if (!rows.length) return { ok: false, need: youngest === null ? null : need((FOUR_WEEKS - youngest) / 7, 3) };
  rows.sort((x, y) => y.steps - x.steps);
  const held = rows.find((r) => r.steps === 0 && r.talentId !== rows[0].talentId) || null;
  return {
    ok: true,
    talentId: rows[0].talentId,
    rows,
    held,
    vars: { talent: rows[0].name, a: rows[0].steps },
    range: { from, to: today },
  };
}

function q07(state) {
  const past = pastOf(state.player).filter((e) => !e.endedEarly);
  if (!past.length) return { ok: false, need: need(1, 'exp') };
  const kept = past.filter((e) => e.status === 'kept');
  const name = (id) => (state.talents.find((t) => t.id === id) || {}).name;
  return {
    ok: true,
    vars: { a: past.filter((e) => e.verdict === 'helped').length, b: past.length },
    kept: [...new Set(kept.map((e) => name(e.talentId)).filter(Boolean))],
    list: past,
    range: { from: past.map((e) => e.start).sort()[0], to: past.map((e) => e.end).sort().pop() },
  };
}

function q08(state, now, data) {
  const f = data.findings.find((x) => x.key === 'K02') || null;
  if (f) return { ok: true, talentId: f.talentId, finding: f, from: 'K02', range: windowOf(now) };
  const l = learnOf(data, 'K02');
  if (l && l.have < l.need) return { ok: false, talentId: l.talentId, need: need(l.need - l.have, 0) };
  if (!l) return { ok: false, need: null };
  return { ok: true, talentId: l.talentId, notClear: true, range: windowOf(now) };
}

/** The answer of one question. data: coachData (findings, learnAll). */
export function answer(state, now, q, data, names) {
  const fn = {
    Q01: q01, Q02: q02, Q03: q03, Q04: q04, Q05: q05, Q06: q06, Q07: q07, Q08: q08,
  }[q];
  return { q, ...fn(state, now, data, names) };
}
