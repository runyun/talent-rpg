// Learning stages and the check file (spec 7.16), and the findings they give: K09 (plateau) and
// K12 (a solid check). Stages are worked out at the first open of a day; a change is written to
// player.stageLog ({ talentId: [{ stage, start, end, changes }] }) and is a "stage change" for the
// moment engine (7.13).

import { dateKey, addDays, fromDateKey } from '../time.js';
import { fmtValue, fmtNumber } from '../format.js';
import { normalizeStep, dirOf } from './practice.js';

export const STAGES = ['Start', 'Climb', 'Plateau', 'Recover'];
const MIN_PRACTICES = 6;
const plus = (key, n) => dateKey(addDays(fromDateKey(key), n));
const daysFrom = (a, b) => Math.round((fromDateKey(b) - fromDateKey(a)) / 86400000);

/** A talent's practices with a result, oldest first. */
export const practicesOf = (state, t) => state.sessions
  .filter((r) => r.talentId === t.id && r.kind === 'practice' && (r.result === 'passed' || r.result === 'notYet'))
  .sort((a, b) => (a.at || 0) - (b.at || 0));

/** The last time the talent was set back: awakened, after a break, or a step back (6.16). */
function lastSetBack(state, t) {
  const dates = [];
  if (t.dormantTarget !== undefined && t.role === 'active' && t.roleSince) dates.push(t.roleSince);
  if (t.awayEasedAt) dates.push(t.awayEasedAt);
  for (const b of (state.player && state.player.breaks) || []) if (b.end) dates.push(plus(b.end, 1));
  return dates.sort().pop() || null;
}

/** The day today's target last went up (from the values practiced), or null. */
function lastRise(t, list) {
  let last = null;
  for (let i = 1; i < list.length; i += 1) {
    if (dirOf(t) * (list[i].value - list[i - 1].value) > 1e-9) last = list[i].date;
  }
  return last;
}

/**
 * The stage of a talent now (7.16): { stage, since } or null (under 6 practices). since: the day
 * the stage began, when the rule knows it (else null: the stage log keeps it).
 */
export function stageOf(state, t, now) {
  const list = practicesOf(state, t);
  if (list.length < MIN_PRACTICES) return null;
  const today = dateKey(now);
  const back = lastSetBack(state, t);
  if (back && back <= today) {
    const passes = list.filter((r) => r.date >= back && r.result === 'passed').length;
    if (passes < 3) return { stage: 'Recover', since: back };
  }
  if (t.plateau && t.plateau.active) return { stage: 'Plateau', since: t.plateau.since || null };
  const rise = lastRise(t, list) || (list[0] && list[0].date);
  if (rise && daysFrom(rise, today) >= 10 && list.filter((r) => r.date > rise).length >= 4) return { stage: 'Plateau', since: rise };
  const last10 = list.slice(-10);
  const checks = last10.reduce((s, r) => s + (typeof r.checks === 'number' ? r.checks : 0), 0);
  const missed = last10.reduce((s, r) => s + (r.checksMissed || []).length, 0);
  if (list.length < 12 || (checks && missed / checks >= 0.4)) return { stage: 'Start', since: null };
  return { stage: 'Climb', since: null };
}

/** The current entry of the stage log of a talent, or null. */
export function currentStage(player, talentId) {
  const log = ((player && player.stageLog) || {})[talentId] || [];
  const last = log[log.length - 1];
  return last && !last.end ? last : null;
}

/** day {n} of S591: days in the stage, counted from its start. */
export const stageDay = (entry, now) => daysFrom(entry.start, dateKey(now)) + 1;

/**
 * The changes made in the 7 days before a stage ended (7.16, L270): 0 focus, 1 smaller step,
 * 2 anchor, 3 rest. metrics: the focusEdit / stepEdit / anchorEdit records of the phone.
 */
function changesBefore(state, t, end, metrics) {
  const from = fromDateKey(plus(end, -7)).getTime();
  const to = addDays(fromDateKey(end), 1).getTime();
  const out = [];
  const m = (metrics || []).filter((x) => x.talentId === t.id && x.at >= from && x.at < to);
  if (m.some((x) => x.type === 'focusEdit')) out.push(0);
  if (m.some((x) => x.type === 'stepEdit')) out.push(1);
  if (m.some((x) => x.type === 'anchorEdit')) out.push(2);
  const rest = ((state.player && state.player.restDays) || []).some((d) => d >= plus(end, -7) && d <= end);
  if (rest) out.push(3);
  return out;
}

/**
 * The stage log after today's check (first open of a day). Returns { stageLog, changed: [{ talentId,
 * stage, from }] } or null when nothing changed.
 */
export function updateStages(state, now, metrics = []) {
  const p = state.player || {};
  const today = dateKey(now);
  const log = { ...(p.stageLog || {}) };
  const changed = [];
  for (const t of state.talents.filter((x) => x.role === 'active')) {
    const s = stageOf(state, t, now);
    if (!s) continue;
    const list = (log[t.id] || []).slice();
    const cur = list.length && !list[list.length - 1].end ? list[list.length - 1] : null;
    if (cur && cur.stage === s.stage) continue;
    if (cur) {
      const end = plus(today, -1) < cur.start ? cur.start : plus(today, -1);
      list[list.length - 1] = { ...cur, end, changes: changesBefore(state, t, end, metrics) };
    }
    list.push({ stage: s.stage, start: (!cur && s.since) || today, end: null, changes: [] });
    log[t.id] = list;
    changed.push({ talentId: t.id, stage: s.stage, from: cur ? cur.stage : null, date: today });
  }
  return changed.length ? { stageLog: log, changed } : null;
}

// ---- The check file (7.16) ----

/**
 * Each check: { check, now, before, n, label } (now / before: done in the last 10 / the 10 before;
 * label: 0 Most improved, 1 Steady, 2 Weakest, 3 Solid; one of each kind at most).
 */
export function checkFile(state, t) {
  const list = practicesOf(state, t).filter((r) => typeof r.checks !== 'number' || r.checks > 0);
  const last = list.slice(-10);
  const prev = list.slice(-20, -10);
  const done = (rs, c) => rs.filter((r) => !(r.checksMissed || []).includes(c)).length;
  const rows = (t.checks || []).filter(Boolean).map((c) => ({
    check: c, now: done(last, c), before: list.length >= 20 ? done(prev, c) : null, n: last.length, label: 1,
  }));
  if (last.length < 10) return rows;
  const improved = rows.filter((r) => r.before !== null && r.now - r.before >= 3).sort((a, b) => (b.now - b.before) - (a.now - a.before))[0];
  if (improved) improved.label = 0;
  const solid = rows.find((r) => r.now === 10 && r.label === 1);
  if (solid) solid.label = 3;
  const weakest = rows.filter((r) => r.label === 1 && r.now <= 6).sort((a, b) => a.now - b.now)[0];
  if (weakest) weakest.label = 2;
  return rows;
}

// ---- Findings from the stages: K09 plateau, K12 solid check ----

/** K09 (Plateau) and K12 (Solid) findings of a talent, in the 7.14 shape. */
export function stageFindings(state, t, now) {
  const out = [];
  const s = stageOf(state, t, now);
  const file = checkFile(state, t);
  const entry = currentStage(state.player, t.id);
  if (s && s.stage === 'Plateau') {
    const weakest = file.filter((r) => r.n >= 10).sort((a, b) => a.now - b.now)[0] || null;
    const n = entry && entry.stage === 'Plateau' ? stageDay(entry, now) : (s.since ? daysFrom(s.since, dateKey(now)) + 1 : 1);
    const half = t.step ? normalizeStep(t.step / 2, t.wholeNumbers) : null;
    const fmt = (v) => fmtNumber(v, t.wholeNumbers) + (t.unit ? ` ${String(t.unit).trim()}` : '');
    const list = practicesOf(state, t);
    out.push({
      key: 'K09',
      talentId: t.id,
      strength: 'clear',
      gap: 0.3,
      n: list.length,
      need: 0,
      vars: {
        n, value: fmtValue(t, t.target), check: weakest ? weakest.check : null, a: weakest ? weakest.now : null,
      },
      chart: { kind: 'trend', values: list.slice(-12).map((r) => r.value), passed: list.slice(-12).map((r) => r.result === 'passed') },
      main: `${n} d`,
      compare: fmtValue(t, t.target),
      suggestion: !weakest || !half || half === t.step ? null : {
        kind: 'plateau',
        changes: [{ label: 0, old: t.focus || '–', new: weakest.check }, { label: 2, old: fmt(t.step), new: fmt(half) }],
        hold: true,
        value: t.target,
        before: { focus: t.focus || '', step: t.step },
        after: { focus: weakest.check, step: half },
        goBack: t.focus || fmt(t.step),
        vars: { check: weakest.check, old: fmt(t.step), new: fmt(half) },
      },
    });
  }
  const solid = file.find((r) => r.label === 3);
  if (solid) {
    out.push({
      key: 'K12',
      talentId: t.id,
      strength: 'clear',
      gap: 0.25,
      n: 10,
      need: 0,
      vars: { check: solid.check, a: solid.now },
      ab: { a: solid.now, b: 10 },
      chart: { kind: 'squares', rows: [Array.from({ length: 10 }, () => true)] },
      main: `${solid.now}/10`,
      compare: null,
      suggestion: {
        kind: 'check',
        changes: [{ label: 0, old: solid.check, new: '–' }],
        before: { checks: (t.checks || []).slice(), retiredChecks: (t.retiredChecks || []).slice() },
        after: { checks: (t.checks || []).filter((c) => c !== solid.check), retiredChecks: [...(t.retiredChecks || []), solid.check] },
        goBack: solid.check,
        vars: { check: solid.check },
      },
    });
  }
  return out;
}

/** The next action of a stage (S596): which finding it opens, or null (Climb, Recover). */
export function stageNext(stage) {
  if (stage === 'Plateau') return 'K09';
  if (stage === 'Start') return 'K06';
  return null;
}
