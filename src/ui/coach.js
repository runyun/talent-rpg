// Coach report (spec 5.20): Running experiments, Findings, Habits last week, Still learning, Past
// experiments and Past months; the finding page (5.20.2), the start sheet (5.20.3), the result
// screen (5.20.4) and the page shown while there is too little data (5.20.6). All lines come from
// the copy sheet part 16 (K, Q, S569-S622); only {variables} are filled.

import { el, mount, svg } from '../dom.js';
import {
  text, raw, coach, coachLines, question,
} from '../text.js';
import { CONFIG } from '../config.js';
import {
  addDays, dateKey, fromDateKey, monthDay, startOfDay,
} from '../time.js';
import { fmtValue } from '../format.js';
import {
  state, savePlayer, applyUpdates, talentById, loadMetrics,
} from '../store.js';
import {
  analyze, dismiss, isDismissed, practicesIn,
} from '../model/coach.js';
import {
  runningOf, runningFor, dayOf, dotsPast, canStart, newExperiment, settingsFor, withExperiment,
  resultOf, closeExperiment, lastDayOf, pastOf, spans, dueResults, startDay,
} from '../model/experiments.js';
import { settingName } from '../model/anchors.js';
import { checkup, lastFullWeek } from '../model/checkup.js';
import { dimLabel } from '../model/dims.js';
import {
  candidates, pick, logMoments, addsEvidence, practicedToday,
} from '../model/moments.js';
import { pastSelf } from '../model/turning.js';
import {
  backButton, group, navRow, openSheet, closeSheet, cancelButton, showNote, hideNote, explain,
} from './widgets.js';
import { reviewCount } from './periods.js';
import { disclosed } from './tabs.js';
import { app } from './app.js';
import { countUp } from './anim.js';
import { undoNote } from './dares.js';

const L = (k, i) => raw(k)[i];
const pct = (x) => (x === null || x === undefined ? '–' : `${Math.round(x * 100)}%`);
const dateText = (key) => monthDay(fromDateKey(key));
const plus = (key, n) => dateKey(addDays(fromDateKey(key), n));

// ---- Data (worked out once a day, kept in memory: 4.14) ----

let cache = null;

/** Words the analyses put into the lines. */
export function names() {
  return {
    daytype: (type) => L('L274', type === 'weekend' ? 1 : 0),
    setting: (s) => settingName(state, s, (name) => raw('L188')[1].replace('{talent}', name)),
    anytime: L('L189', 2),
    off: L('L83', 1),
  };
}

/** Findings and Still learning of today: worked out at the first open of a day (7.14), or with force. */
export function coachData(now = new Date(), { force = false } = {}) {
  const day = dateKey(now);
  if (!force && cache && cache.day === day) return cache.data;
  const data = analyze(state, now, names());
  cache = { day, data };
  return data;
}

/** The talent of a finding or experiment, or null. */
const talentOf = (id) => (id ? talentById(id) : null);

/** The vars of a finding's lines (its talent's name added). */
function varsOf(f) {
  const t = talentOf(f.talentId);
  return { talent: t ? t.name : null, ...f.vars };
}

const titleOf = (f) => coach(f.key, f.variant === 'B' && f.key === 'K11' ? 'titleB' : 'title', varsOf(f));
export const findingTitle = titleOf;
export const findingVars = (f) => varsOf(f);
export const findingDetail = (f) => coach(f.key, f.variant === 'B' ? 'detailB' : 'detail', varsOf(f));
export const findingKey = (f) => `${f.key}|${f.talentId || ''}`;
const detailOf = (f) => coach(f.key, f.variant === 'B' ? 'detailB' : 'detail', varsOf(f));
const findingId = (f) => `${f.key}|${f.talentId || ''}`;

/** The experiment's short name (S581 {short}), from the K's Try column. */
const shortOf = (key, vars) => coach(key, 'short', vars);

/** The subject of a finding: its talent, "talent × Sleep" for K02, or nothing. */
function subjectOf(f) {
  const t = talentOf(f.talentId);
  if (!t) return null;
  return f.key === 'K02' ? `${t.name} × ${dimLabel('sleep')}` : t.name;
}

// ---- Charts (evidence card) ----

export function chartOf(f) {
  const c = f.chart || {};
  if (c.kind === 'squares') {
    const row = (label, cells) => el('div', { class: 'sq-row' },
      el('span', { class: 'muted small sq-label' }, label),
      el('span', { class: 'sq-cells' }, cells.map((on) => el('span', { class: `sq${on ? ' on' : ''}` }))));
    // One row (K12, K16) has no labels.
    if (c.rows.length === 1) return el('div', { class: 'coach-chart sq-chart', 'aria-hidden': 'true' }, row(null, c.rows[0]));
    // K17 (6.26): the 10 before, then the last 10 (L297).
    if (f.key === 'K17') return el('div', { class: 'coach-chart sq-chart', 'aria-hidden': 'true' }, c.rows.map((r, i) => row(raw('L297')[i], r)));
    return el('div', { class: 'coach-chart sq-chart', 'aria-hidden': 'true' }, row(raw('L112'), c.rows[0]), row(raw('L111'), c.rows[1]));
  }
  if (c.kind === 'bars') {
    // Each bar has its label on the left (5.20.2; the K sheet's chart column).
    const labels = BAR_LABELS[f.key] ? raw(BAR_LABELS[f.key]) : [null, null];
    return el('div', { class: 'coach-chart bar-chart', 'aria-hidden': 'true' }, c.bars.map((v, i) => el('div', { class: 'cbar-line' },
      labels[i] ? el('span', { class: 'muted small cbar-label' }, labels[i]) : null,
      el('span', { class: `cbar${i ? ' cbar-other' : ''}` }, el('span', { class: 'cbar-fill', style: `width:${Math.round((v || 0) * 100)}%` })),
      el('b', { class: 'num' }, pct(v)))));
  }
  if (c.kind === 'table') {
    return el('div', { class: 'coach-chart anchor-table', 'aria-hidden': 'true' }, c.rows.map((r) => el('div', { class: 'at-row' },
      el('span', {}, r[0]), el('span', { class: 'muted clip' }, r[1]), el('b', { class: 'num' }, `${r[2]}/${r[3]}`))));
  }
  if (c.kind === 'trend') return trendArt(c.values, { passed: c.passed, forecast: c.forecast });
  if (c.kind === 'twoTrends') {
    return el('div', { class: 'coach-chart two-trends', 'aria-hidden': 'true' }, trendArt(c.a, { small: true }), trendArt(c.b.map((x) => x ?? 0), { small: true }));
  }
  return null;
}

/** The labels of the two bars by finding (L288-L291). */
const BAR_LABELS = {
  K02: 'L288', K03: 'L289', K10: 'L290', K15: 'L291',
};

/** A small line of values (dots: filled = passed); a dashed line to a forecast. */
function trendArt(values, { passed = null, forecast = null, small = false, split = null } = {}) {
  const W = 280;
  const H = small ? 60 : 110;
  const all = values.filter((v) => typeof v === 'number');
  if (forecast) all.push(forecast.value);
  if (!all.length) return null;
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const n = values.length + (forecast ? 2 : 0);
  const x = (i) => 12 + ((W - 24) * i) / Math.max(1, n - 1);
  const y = (v) => (hi === lo ? H / 2 : H - 10 - ((H - 20) * (v - lo)) / (hi - lo));
  let m = '';
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  m += `<polyline class="tr-line" points="${pts}"/>`;
  values.forEach((v, i) => {
    m += `<circle class="tr-dot${passed && !passed[i] ? ' tr-open' : ''}" cx="${x(i)}" cy="${y(v)}" r="3.5"/>`;
  });
  if (forecast && values.length) {
    const last = values.length - 1;
    m += `<line class="tr-dash" x1="${x(last)}" y1="${y(values[last])}" x2="${x(n - 1)}" y2="${y(forecast.value)}"/>`;
  }
  if (split !== null) m += `<line class="tr-split" x1="${x(split - 0.5)}" x2="${x(split - 0.5)}" y1="4" y2="${H - 4}"/>`;
  const art = svg(m, `0 0 ${W} ${H}`);
  art.classList.add('trend-art');
  return el('div', { class: 'coach-chart', 'aria-hidden': 'true' }, art);
}

// ---- Rows ----

// CLEAR, HINT, or HEADS-UP for the turning-point warning (7.17).
export const strengthTag = (f) => el('span', { class: 'tag tag-frame' }, L('L245', { clear: 0, hint: 1, warn: 2 }[f.strength] ?? 0));

function findingRow(f) {
  return el('button', { type: 'button', class: 'row row-tap finding-row', onclick: () => app.finding(findingId(f)) },
    el('span', { class: 'row-main' },
      el('span', { class: 'finding-top small' }, strengthTag(f), ' ', el('span', { class: 'muted' }, subjectOf(f))),
      el('span', { class: 'row-label' }, titleOf(f))),
    el('span', { class: 'finding-num' }, el('b', { class: 'num' }, f.main), f.compare ? el('span', { class: 'muted small num' }, f.compare) : null),
    el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
}

/** 14 dots, the past ones filled. */
function dots14(past) {
  return el('span', { class: 'dots14', 'aria-hidden': 'true' },
    Array.from({ length: CONFIG.coach.days }, (_, i) => el('span', { class: `dot${i < past ? ' on' : ''}`, style: `--i:${i}` })));
}

/** The Progress line of a running experiment (K's Progress column). */
function progressLine(e, now = new Date()) {
  const sp = spans(state.player, e, now);
  const r = resultOf(state, e, now);
  const vars = { ...e.vars, ...r.after.vars };
  if (e.measure === 'K01') Object.assign(vars, { c: r.before.vars.a, d: r.before.vars.b });
  return coach(e.measure, 'progress', vars) || `${sp.after.from}`;
}

function runningCard(e) {
  const t = talentOf(e.talentId);
  return el('button', { type: 'button', class: 'card run-card', onclick: () => app.experiment(e.id) },
    el('span', { class: 'run-head' }, el('b', {}, `${t ? t.name : ''} · ${e.short}`), el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')),
    dots14(dotsPast(state.player, e, new Date())),
    el('span', { class: 'muted small' }, progressLine(e)));
}

function pastRow(e) {
  const t = talentOf(e.talentId);
  const change = (e.changes || [])[0];
  const verdict = e.endedEarly ? L('L252', 2) : L('L252', e.verdict === 'helped' ? 0 : 1);
  return navRow(`${t ? t.name : ''} → ${change ? change.new : e.short}`, null, () => app.experiment(e.id), {
    sub: `${verdict} · ${coach(e.measure, 'measure', e.vars) || ''} ${fmtMeasure(e.measure, e.beforeValue)} → ${fmtMeasure(e.measure, e.afterValue)}`,
  });
}

const fmtMeasure = (key, v) => (v === null || v === undefined ? '–' : (key === 'K08' || key === 'K11' ? String(Math.round(v * 10) / 10) : pct(v)));

/** "n more ›" (S613) that opens the rest in place. */
function moreRow(rows, max, into) {
  if (rows.length <= max) return rows;
  const shown = rows.slice(0, max);
  const btn = el('button', { type: 'button', class: 'row row-tap muted' }, text('S613', { n: rows.length - max }));
  btn.addEventListener('click', () => {
    btn.replaceWith(...rows.slice(max));
    if (into) into();
  });
  return [...shown, btn];
}

// ---- Habits last week (moved from the Check-up page) ----

/** The big number of a habit box counts up from 0 (3.3, 300 ms); the rest of it ("/7") stays. */
function habitValue(value) {
  const node = el('span', { class: 'habit-value num' }, value);
  const m = /^(\d+)(.*)$/.exec(String(value));
  if (m) countUp(node, 0, Number(m[1]), 300, { fmt: (n) => `${n}${m[2]}` });
  return node;
}

function habitBox(h, label) {
  const worth = h.ok === false;
  const tap = h.key === 'wanted';
  return el(tap ? 'button' : 'div', {
    class: `habit${worth ? ' habit-worth' : ''}${tap ? ' habit-tap' : ''}`, type: tap ? 'button' : null, onclick: tap ? wantedSheet : null,
  },
  el('span', { class: 'muted small' }, label),
  habitValue(h.value),
  el('span', { class: 'muted small' }, text(h.goal)),
  h.ok === null ? null : el('b', { class: 'small' }, h.ok ? `✓ ${L('L79', 0)}` : L('L79', 1)));
}

/** Wanted to, the last 8 weeks (5.20.1 item 3, S567): one dot per answered week, one after another. */
function wantedSheet() {
  const sunday = addDays(startOfDay(new Date()), -new Date().getDay());
  const weeks = [];
  for (let i = 8; i >= 1; i -= 1) {
    const key = dateKey(addDays(sunday, -7 * i));
    const w = state.weeks.get(key);
    weeks.push({ key, v: w && typeof w.wantedTo === 'number' ? w.wantedTo : null });
  }
  const W = 280;
  const H = 120;
  const x = (i) => 16 + ((W - 32) * i) / 7;
  const y = (v) => H - 16 - ((H - 32) * (v - 1)) / 4;
  let marks = '';
  for (let v = 1; v <= 5; v += 1) marks += `<line class="wt-grid" x1="8" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}"/>`;
  weeks.forEach((w, i) => {
    if (w.v !== null) marks += `<circle class="wt-dot" style="--i:${i}" cx="${x(i)}" cy="${y(w.v)}" r="5"/>`;
  });
  const art = svg(marks, `0 0 ${W} ${H}`);
  art.classList.add('wanted-trend');
  openSheet([
    el('h2', { class: 'sheet-title' }, L('L220', 2)),
    el('div', { role: 'img', 'aria-label': weeks.filter((w) => w.v !== null).map((w) => `${dateText(w.key)}: ${w.v}`).join(', ') }, art),
    el('p', { class: 'muted small' }, text('S567')),
    cancelButton(),
  ]);
}

// ---- Still learning ----

function learningRow(l) {
  const t = talentOf(l.talentId);
  const left = Math.max(1, l.need - l.have);
  const shown = Math.round((Math.min(l.have, l.need) / l.need) * 8);
  return el('div', { class: 'row learn-row' },
    el('span', { class: 'row-main' },
      el('span', { class: 'row-label' }, l.q ? question(l.q, { talent: t ? t.name : null }) : text(l.line, { talent: t ? t.name : null, rank: l.rank })),
      el('span', { class: 'row-sub muted small' }, text('S571', { n: left, what: L('L271', l.what) }))),
    el('span', { class: 'dots8', 'aria-hidden': 'true' }, Array.from({ length: 8 }, (_, i) => el('span', { class: `dot${i < shown ? ' on' : ''}` }))));
}

// ---- Main page (5.20.1, 5.20.6) ----

export async function renderCoach(root) {
  const now = new Date();
  const data = coachData(now);
  const L243 = raw('L243');
  const findings = data.findings;
  const running = runningOf(state.player);
  const past = pastOf(state.player);
  const habits = checkup(state, now, await loadMetrics()).habits;
  const reviews = disclosed('monthly') ? await reviewCount() : 0;

  const firstDay = dateKey(new Date(state.player.firstOpenedAt));
  const dayN = Math.round((startOfDay(now) - fromDateKey(firstDay)) / 86400000) + 1;
  const thin = !findings.length;
  const head = thin
    ? notEnough(data, dayN)
    : [el('p', { class: 'muted small' }, text('S569', { a: data.practices, b: data.nights, date: 'today' }))];

  const sections = [
    running.length ? group(L243[1], running.map((e) => runningCard(e)), { cls: 'run-group' }) : null,
    findings.length ? group(L243[2], moreRow(findings.map(findingRow), 6)) : null,
    // Habits last week: once there was a full week since the first open (5.20.6 "when it has content").
    firstDay <= lastFullWeek(now).from ? el('section', { class: 'group' }, el('h2', { class: 'group-title' }, L243[3]),
      el('div', { class: 'habits' }, habits.map((h, i) => habitBox(h, L('L220', i))))) : null,
    !thin && data.learning.length ? group(L243[4], data.learning.map(learningRow)) : null,
    past.length ? group(L243[5], moreRow(past.map(pastRow), 5)) : null,
    reviews ? group(null, [navRow(L243[6], String(reviews), () => app.reviews())]) : null,
  ];
  mount(root, el('section', { class: 'page fade-in coach-page' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L81')[3])),
    el('h1', { class: 'page-title' }, L243[0]),
    // Growth map (5.24) and Ask your data (5.25).
    el('div', { class: 'coach-top' },
      el('button', { type: 'button', class: 'btn btn-outline coach-top-btn', onclick: () => app.growth() }, L('L244', 0)),
      el('button', { type: 'button', class: 'btn btn-outline coach-top-btn', onclick: () => app.ask() }, L('L244', 1))),
    ...head,
    ...sections,
    thin ? el('div', { class: 'fixed-bottom' }, el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => app.home() }, raw('L246'))) : null));
}

/** 5.20.6: no CLEAR or HINT yet. The closest analysis as a big ring; Still learning; S574. */
function notEnough(data, dayN) {
  // The ring: the analysis closest to done (have / need); S572 counts practices only.
  const closest = data.learning.slice().sort((a, b) => b.have / b.need - a.have / a.need || (a.need - a.have) - (b.need - b.have))[0] || null;
  const x = closest ? Math.min(closest.have, closest.need) : 0;
  const y = closest ? closest.need : 1;
  const inPractices = data.learning.filter((l) => l.what === 0 || l.what === 4).map((l) => l.need - l.have);
  const R = 52;
  const C = 2 * Math.PI * R;
  const fill = x > 0 ? `<circle class="ring-fill" cx="60" cy="60" r="${R}" stroke-dasharray="${(C * x) / y} ${C}" transform="rotate(-90 60 60)"/>` : '';
  const art = svg(`<circle class="ring-track" cx="60" cy="60" r="${R}"/>${fill}`, '0 0 120 120');
  art.classList.add('coach-ring-art');
  const left = inPractices.length ? Math.max(1, Math.min(...inPractices)) : CONFIG.coach.minPractices;
  return [
    el('p', { class: 'muted small' }, text('S618', { n: dayN, a: data.practices })),
    el('div', { class: 'coach-ring', role: 'img', 'aria-label': `${x}/${y}` }, art, el('span', { class: 'coach-ring-num num' }, `${x}/${y}`)),
    el('p', {}, el('b', {}, text('S572', { n: left }))),
    el('p', { class: 'muted small' }, text('S573')),
    data.learning.length ? group(null, data.learning.map(learningRow)) : null,
    el('p', { class: 'muted small' }, text('S574')),
  ];
}

// ---- Finding page (5.20.2) ----

export function renderFinding(root, id) {
  const now = new Date();
  const f = coachData(now).findings.find((x) => findingId(x) === id);
  if (!f) {
    app.back();
    return;
  }
  const t = talentOf(f.talentId);
  const vars = varsOf(f);
  const s = f.suggestion && !isDismissed(state.player, f.key, f.talentId, now) ? f.suggestion : null;
  const mine = f.talentId ? runningFor(state.player, f.talentId) : null;
  const resultDate = plus(startDay(state, f.talentId, now), CONFIG.coach.days);
  const tries = s ? (f.key === 'K11' ? [coachLines(f.key, 'tryOneOf', { ...vars, ...s.vars })[s.option || 0]] : coachLines(f.key, 'try', { ...vars, ...s.vars })) : [];
  // K01's Also: only when sleep and weekday / weekend look the same for this talent (7.14).
  const also = f.also ? coach(f.key, 'also', vars) : null;
  const bottom = [];
  if (f.key === 'K12' && f.retire && t) {
    // Not an experiment (5.20.2): Retire this check; Not for me as usual.
    bottom.push(el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => retireCheck(t, f.retire) }, raw('L276')));
    bottom.push(notForMe(f));
  } else if (f.key === 'K16' && f.dareId) {
    bottom.push(el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => app.dareEdit(f.dareId) }, L('L280', 1)));
  } else if (mine) {
    bottom.push(el('p', { class: 'muted small' }, text('S616', { date: dateText(plus(lastDayOf(state.player, mine), 1)) })));
  } else if (s) {
    const can = canStart(state.player, f.talentId);
    bottom.push(el('button', {
      type: 'button',
      class: `btn btn-primary btn-main${can.ok ? '' : ' btn-gray'}`,
      onclick: () => (can.ok ? openStartSheet(f, () => renderFinding(root, id)) : explain(text('S622', { date: dateText(can.date) }))),
    }, L('L248', 0)));
    bottom.push(el('button', {
      type: 'button',
      class: 'btn btn-outline btn-main',
      onclick: async () => {
        await savePlayer(dismiss(state.player, f.key, f.talentId, new Date()));
        app.back();
        setTimeout(() => showNote(text('S576'), 2000), 50);
      },
    }, L('L248', 1)));
  }
  mount(root, el('section', { class: 'page fade-in finding-page' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L243')[0])),
    el('p', { class: 'small finding-top' }, strengthTag(f), ' ', el('span', { class: 'muted' }, text('S614', { talent: t ? t.name : null, n: f.n }))),
    el('h1', { class: 'page-title finding-title' }, titleOf(f)),
    el('div', { class: 'card evidence' },
      chartOf(f),
      el('p', { class: 'muted small' }, detailOf(f)),
      also ? el('p', { class: 'muted small' }, also) : null),
    coach(f.key, 'meaning', vars) ? group(L('L247', 0), [el('p', { class: 'row group-text' }, coach(f.key, 'meaning', vars))]) : null,
    mine ? group(raw('L243')[1], [runningCard(mine)]) : null,
    !mine && s ? group(L('L247', 1), [el('div', { class: 'try-card' },
      tries.map((line) => el('p', { class: 'try-line' }, `✓ ${line}`)),
      el('p', { class: 'muted small' }, text('S575', { date: dateText(resultDate) })))]) : null,
    el('p', { class: 'muted small' }, f.strength !== 'hint' ? text('S570') : text('S615', { n: Math.max(1, f.need || CONFIG.coach.minPractices) })),
    bottom.length ? el('div', { class: 'fixed-bottom stack' }, bottom) : null));
}

/** Not for me (5.20.2): not suggested again for 8 weeks. */
function notForMe(f) {
  return el('button', {
    type: 'button',
    class: 'btn btn-outline btn-main',
    onclick: async () => {
      await savePlayer(dismiss(state.player, f.key, f.talentId, new Date()));
      app.back();
      setTimeout(() => showNote(text('S576'), 2000), 50);
    },
  }, L('L248', 1));
}

/** K12: the check moves to Retired checks; the talent page opens at Checks; its Result line and Undo. */
async function retireCheck(t, check) {
  const before = talentById(t.id);
  await applyUpdates({
    talents: [{ ...before, checks: (before.checks || []).filter((c) => c !== check), retiredChecks: [...(before.retiredChecks || []), check] }],
  });
  coachData(new Date(), { force: true });
  app.talent(t.id, { openChecks: true });
  setTimeout(() => undoNote(coach('K12', 'result', { check }), async () => {
    const now = talentById(t.id);
    await applyUpdates({
      talents: [{ ...now, checks: [...(now.checks || []), check], retiredChecks: (now.retiredChecks || []).filter((c) => c !== check) }],
    });
    coachData(new Date(), { force: true });
    app.refresh({ force: true });
  }), 400);
}

// ---- Start sheet (5.20.3) ----

export function openStartSheet(f, done) {
  const now = new Date();
  const s = f.suggestion;
  const t = talentOf(f.talentId);
  const vars = { ...varsOf(f), ...s.vars };
  const short = shortOf(f.key, vars);
  const exp = newExperiment(state, f, now, short);
  const endKey = exp.plannedEnd;
  const resultKey = plus(endKey, 1);
  const L249 = raw('L249');
  const rows = s.changes.map((c) => el('div', { class: 'row' },
    el('span', { class: 'muted' }, c.daytype ? `${L249[c.label]} · ${c.daytype}` : L249[c.label]),
    el('span', { class: 'row-value' }, `${c.old} → `, el('b', {}, c.new))));
  if (s.hold) rows.push(el('div', { class: 'row' }, el('span', { class: 'muted' }, L249[1]), el('span', { class: 'row-value' }, text('S578', { value: fmtValue(t, s.value) }))));
  rows.push(el('div', { class: 'row' }, el('span', { class: 'muted' }, L249[7]), el('span', { class: 'row-value' }, dateText(resultKey))));
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S577')),
    el('div', { class: 'group-card' }, rows),
    el('div', { class: 'start-dots' }, dots14(0),
      el('div', { class: 'dots-ends muted small' }, el('span', {}, dateText(exp.start)), el('span', {}, dateText(endKey)))),
    el('div', { class: 'card preview-card' },
      el('p', { class: 'muted small' }, text('S579')),
      el('p', { class: 'small' }, text('S581', { short, n: 1 }))),
    el('p', { class: 'muted small' }, text('S580')),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async () => {
        closeSheet();
        const undo = await startExperiment(exp);
        done();
        showNote(el('span', { class: 'note-undo' }, text('S617', { date: dateText(resultKey) }), ' ',
          el('button', {
            type: 'button',
            class: 'link-btn',
            onclick: async () => {
              hideNote();
              await undo();
              done();
            },
          }, raw('L116'))), 3000);
      },
    }, raw('L250')),
    cancelButton(),
  ]);
}

/** Start an experiment: change the settings and keep it (7.15). Returns an undo function. */
export async function startExperiment(exp, now = new Date()) {
  const beforeTalent = exp.talentId ? talentById(exp.talentId) : null;
  const beforePlayer = state.player;
  const out = settingsFor(state, exp, 'after', now);
  const player = withExperiment(out.player || state.player, exp);
  await applyUpdates({ talents: out.talent ? [out.talent] : [], player });
  return async () => {
    const list = (state.player.experiments || []).filter((x) => x.id !== exp.id);
    await applyUpdates({
      talents: beforeTalent ? [beforeTalent] : [],
      player: { ...state.player, experiments: list, sleepTarget: beforePlayer.sleepTarget },
    });
  };
}

// ---- A running experiment (5.20.1 item 1) and a past one (5.20.4 without buttons) ----

export function renderExperiment(root, id) {
  const e = (state.player.experiments || []).find((x) => x.id === id);
  if (!e) {
    app.back();
    return;
  }
  if (e.status !== 'running') {
    mount(root, resultView(e, { past: true }));
    return;
  }
  const now = new Date();
  const t = talentOf(e.talentId);
  const r = resultOf(state, e, now);
  mount(root, el('section', { class: 'page fade-in exp-page' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L243')[0])),
    el('p', { class: 'muted small' }, text('S583', { talent: t ? t.name : null, start: dateText(e.start), end: dateText(lastDayOf(state.player, e)) })),
    el('h1', { class: 'page-title' }, `${t ? t.name : ''} · ${e.short}`),
    dots14(dotsPast(state.player, e, now)),
    el('p', { class: 'muted small' }, coach(e.measure, 'measure', e.vars)),
    el('p', { class: 'exp-hero' }, el('span', { class: 'muted num' }, fmtMeasure(e.measure, r.before.value)), ' → ', el('b', { class: 'num exp-big' }, fmtMeasure(e.measure, r.after.value))),
    el('p', { class: 'muted small' }, progressLine(e, now)),
    el('div', { class: 'fixed-bottom' }, el('button', {
      type: 'button',
      class: 'btn btn-outline btn-main',
      onclick: () => confirmEnd(e),
    }, raw('L251')))));
}

/** End experiment (More, the running page): S582, then the result at once (Ended early). */
export function confirmEnd(e) {
  const t = talentOf(e.talentId);
  openSheet([
    el('p', {}, text('S582', { talent: t ? t.name : null })),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: () => {
        closeSheet();
        app.experimentResult(e.id, { early: true });
      },
    }, raw('L251')),
    cancelButton(),
  ]);
}

// ---- Result (5.20.4) ----

/** Results due now (one after another before Today). */
export const resultsDue = (now = new Date()) => dueResults(state.player, now);

/** The full-screen result; Keep it / Go back to {old} set the status and go on with onDone. */
export function renderResult(root, id, { early = false, onDone }) {
  const e = (state.player.experiments || []).find((x) => x.id === id);
  if (!e) {
    onDone();
    return;
  }
  mount(root, resultView(e, { early, onDone }));
}

function resultView(e, { past = false, early = false, onDone = null }) {
  const now = new Date();
  const t = talentOf(e.talentId);
  const r = past ? null : resultOf(state, e, now);
  const beforeV = past ? e.beforeValue : r.before.value;
  const afterV = past ? e.afterValue : r.after.value;
  const verdict = past ? e.verdict : r.verdict;
  const few = past ? e.few : r.few;
  const endedEarly = past ? e.endedEarly : early;
  const L252 = raw('L252');
  const title = endedEarly ? L252[2] : L252[verdict === 'helped' ? 0 : 1];
  const endKey = past ? e.end : (early ? dateKey(now) : lastDayOf(state.player, e));
  let line;
  if (few) line = text('S621');
  else if (verdict === 'helped') line = coach(e.measure, 'result', { ...e.vars, talent: t ? t.name : null, new: e.vars.new, y: fmtMeasure('K08', afterV) });
  else line = text('S585');
  const sp = spans(state.player, { ...e, end: endKey }, now);
  const before = practicesIn(state, sp.before.from, sp.before.to, e.talentId);
  const during = practicesIn(state, sp.after.from, sp.after.to, e.talentId);
  const rate = (l) => (l.length ? l.filter((x) => x.result === 'passed').length / l.length : null);
  const values = [...before, ...during].map((x) => x.value).filter((v) => typeof v === 'number');
  const tiles = t ? [
    tile(`${pct(rate(before))} → ${pct(rate(during))}`, raw('L111')),
    t.target !== null && t.target !== undefined ? tile(fmtValue(t, t.target), raw('L249')[1]) : null,
    tile(String(during.length), raw('L271')[0]),
  ].filter(Boolean) : [];
  const buttons = past ? null : el('div', { class: 'full-bottom stack' },
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => finish('kept') }, raw('L253')[0]),
    el('button', { type: 'button', class: 'btn btn-outline btn-main', onclick: () => finish('reverted') }, raw('L253')[1].replace('{old}', e.goBack || '')));

  async function finish(status) {
    const out = status === 'reverted' ? settingsFor(state, e, 'before', new Date()) : { talent: null, player: null };
    const base = out.player || state.player;
    const player = closeExperiment(base, e, status, r, new Date(), { early });
    await applyUpdates({ talents: out.talent ? [out.talent] : [], player });
    onDone();
  }

  return el('section', { class: `${past ? 'page' : 'full'} fade-in exp-result` },
    past ? el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L243')[0])) : null,
    el('p', { class: 'muted small' }, text('S583', { talent: t ? t.name : null, start: dateText(e.start), end: dateText(endKey) })),
    el('h1', { class: 'big-title' }, title),
    el('p', { class: 'muted small' }, coach(e.measure, 'measure', e.vars)),
    // 3.3: the old value first; the arrow and the new value slide in from the left; the line draws.
    el('p', { class: 'exp-hero' }, el('span', { class: 'muted num' }, fmtMeasure(e.measure, beforeV)),
      el('span', { class: 'exp-new' }, ' → ', el('b', { class: 'num exp-big' }, fmtMeasure(e.measure, afterV)))),
    values.length > 1 ? wipe(trendArt(values, { split: before.length })) : null,
    tiles.length ? el('div', { class: 'finish-tiles' }, tiles) : null,
    el('div', { class: 'card' }, el('p', {}, line)),
    el('p', { class: 'muted small' }, text('S584')),
    buttons);
}

const wipe = (node) => {
  node.classList.add('wipe-in');
  return node;
};

function tile(value, label) {
  return el('div', { class: 'finish-tile' }, el('span', { class: 'tile-value num' }, value), el('span', { class: 'tile-label muted small' }, label));
}

// ---- Me (5.5): the right side of the Coach report row ----

export function coachRowValue(now = new Date()) {
  const running = runningOf(state.player);
  if (running.length) return text('S610', { n: dayOf(state.player, running[0], now) });
  const n = coachData(now).findings.length;
  return n ? text('S611', { n }) : null;
}

// ---- The moment engine's places (7.13) ----

/** Stage changes of yesterday and today (from the stage log) for the engine and N52. */
function recentChanges(now) {
  const from = dateKey(addDays(startOfDay(now), -1));
  const out = [];
  for (const [talentId, list] of Object.entries(state.player.stageLog || {})) {
    list.forEach((e, i) => {
      if (i > 0 && e.start >= from) out.push({ talentId, stage: e.stage, date: e.start });
    });
  }
  return out;
}

/** K13 / K14 of each Active talent (7.18). */
function pastList(now) {
  return state.talents.filter((t) => t.role === 'active')
    .map((t) => {
      const x = pastSelf(state, t, now);
      return x ? { ...x, talentId: t.id } : null;
    })
    .filter(Boolean);
}

/** Everything the coach could say now. */
export function momentList(now = new Date()) {
  return candidates(state, now, { data: coachData(now), changes: recentChanges(now), past: pastList(now) });
}

/** The words of a past-you line (K13 / K14 Title, Detail). */
export function pastWords(x) {
  const vars = { ...x.vars, change: x.vars.change === undefined ? null : raw('L270')[x.vars.change] };
  return {
    title: coach(x.key, 'title', vars),
    detail: coach(x.key, x.variant === 'B' ? 'detailB' : 'detail', vars),
  };
}

/** Open what a moment is about: the finding, or the experiment. */
const openMoment = (c) => () => {
  if (c.experiment) app.experiment(c.experiment.id);
  else if (c.finding) app.finding(findingKey(c.finding));
  else if (c.talentId) app.talent(c.talentId);
};

/**
 * The coach card after a practice (5.3.2 item 5): only what this practice added evidence to.
 * Logged when it is shown. Returns a node or null.
 */
export function finishCoachCard(recordId) {
  const now = new Date();
  const record = state.sessions.find((r) => r.id === recordId);
  const t = record ? talentById(record.talentId) : null;
  if (!record || !t || record.kind !== 'practice') return null;
  const night = state.nights && state.nights.get(dateKey(addDays(fromDateKey(record.date), -1)));
  const rec = { ...record, afterOnTime: Boolean(night && night.onTime) };
  const [c] = pick(state, now, 'finish', momentList(now), {
    only: (x) => addsEvidence(x, rec, t),
    relevant: (x) => (x.talentId === t.id ? 3 : 0),
  });
  if (!c) return null;
  savePlayer(logMoments(state.player, [c], 'finish', now));
  let label;
  let line;
  let dots = null;
  if (c.experiment) {
    const e = c.experiment;
    const r = resultOf(state, e, now);
    label = text('S590', { n: dayOf(state.player, e, now) });
    const v = r.after.vars;
    line = coach(e.measure, 'finish', {
      ...e.vars, ...v, a: e.measure === 'K01' ? r.after.held : v.a, b: v.b, talent: t.name,
    }) || progressLine(e, now);
    dots = dots14(dotsPast(state.player, e, now) + 1);
  } else {
    // The numbers with this practice counted (the day's findings were worked out this morning).
    const fresh = analyze(state, now, names()).findings.find((x) => x.key === c.finding.key && x.talentId === c.finding.talentId) || c.finding;
    label = [strengthTag(fresh), ' ', t.name];
    line = coach(fresh.key, 'findFinish', { ...varsOf(fresh), ...(fresh.ab || {}) }) || findingTitle(fresh);
  }
  return el('button', { type: 'button', class: 'finish-card coach-card seq', onclick: openMoment(c) },
    el('span', { class: 'coach-card-head muted small' }, el('span', {}, label), el('span', { class: 'chev', 'aria-hidden': 'true' }, '›')),
    el('span', { class: 'coach-card-line' }, line),
    dots);
}

/** Is everything of today done (all planned talents)? Passed in by Today. */
export function dayEndCard(allDone, now = new Date()) {
  if (!allDone || !state.settings || state.settings.dayEndCard === false) return null;
  const today = dateKey(now);
  const list = momentList(now);
  let c = null;
  const saved = state.player.coachDayCard;
  if (saved && saved.date === today) c = list.find((x) => x.key === saved.key) || null;
  else {
    const practiced = practicedToday(state, now);
    [c] = pick(state, now, 'dayEnd', list, {
      only: (x) => (x.kind === 'progress' || ((x.kind === 'newClear' || x.kind === 'clear') && x.finding.ab)) && practiced.has(x.talentId),
      relevant: (x) => (practiced.has(x.talentId) ? 2 : 0),
    });
    if (!c) return null;
    savePlayer({ ...logMoments(state.player, [c], 'dayEnd', now), coachDayCard: { date: today, key: c.key } });
  }
  if (!c) return null;
  let line;
  let dots = null;
  if (c.experiment) {
    const e = c.experiment;
    line = text('S604', { n: dayOf(state.player, e, now), progress: progressLine(e, now) });
    dots = dots14(dotsPast(state.player, e, now) + 1);
  } else {
    const f = c.finding;
    line = text('S605', { finding: findingTitle(f), ...(f.ab || {}) });
  }
  return el('button', { type: 'button', class: 'card day-end-card', onclick: openMoment(c) },
    el('span', { class: 'coach-card-head muted small' }, el('span', {}, raw('L265')), el('span', { class: 'chev', 'aria-hidden': 'true' }, '›')),
    el('span', { class: 'coach-card-line' }, line),
    dots);
}

/**
 * The ANALYSIS and HEADS-UP stories of the morning (5.22): up to 3, picked by the engine.
 * [{ id, key, title, lead, talentId, open, newClear }] for the paper.
 */
export function paperAnalysis(now = new Date()) {
  const list = momentList(now);
  // Dares findings (K15, K16) stay on the Coach report (7.19).
  const picked = pick(state, now, 'morning', list, { count: 3, only: (c) => !(c.finding && ['K15', 'K16'].includes(c.finding.key)) });
  return picked.map((c) => {
    const t = talentOf(c.talentId);
    const base = { key: c.key, talentId: c.talentId, moment: c };
    if (c.kind === 'warn') {
      return {
        ...base, id: 'N54', title: findingTitle(c.finding), lead: `${findingDetail(c.finding)} ${coach('K11', 'meaning', {})}`, open: { page: 'finding', arg: findingKey(c.finding) },
      };
    }
    if (c.kind === 'result') return { ...base, id: 'N50', vars: { talent: t ? t.name : null }, open: null };
    if (c.kind === 'progress') {
      const e = c.experiment;
      return {
        ...base, id: 'N49', vars: { n: dayOf(state.player, e, now), talent: t ? t.name : null }, lead: progressLine(e, now), open: { page: 'experiment', arg: e.id },
      };
    }
    if (c.kind === 'stage') {
      const stage = raw('L255')[1 + ['Start', 'Climb', 'Plateau', 'Recover'].indexOf(c.change.stage)];
      const lines = t && t.kind === 'count' ? ['S662', 'S663', 'S662', 'S664'] : ['S592', 'S593', 'S594', 'S595'];
      const lead = text(lines[['Start', 'Climb', 'Plateau', 'Recover'].indexOf(c.change.stage)], { value: t ? fmtValue(t, t.target) : null, n: 1 });
      return {
        ...base, id: 'N52', vars: { talent: t ? t.name : null, stage }, lead, open: { page: 'talent', arg: c.talentId },
      };
    }
    if (c.kind === 'past') {
      const w = pastWords(c.past);
      return {
        ...base, id: 'N53', title: w.title, lead: w.detail, open: { page: 'talent', arg: c.talentId },
      };
    }
    const f = c.finding;
    return {
      ...base, id: f.key === 'K07' ? 'N51' : 'N48', title: findingTitle(f), lead: findingDetail(f), newClear: c.kind === 'newClear', open: { page: f.key === 'K07' ? 'talent' : 'finding', arg: f.key === 'K07' ? f.talentId : findingKey(f) },
    };
  });
}

/** Log the morning moments that made the paper. */
export function logPaperMoments(stories, now = new Date()) {
  const used = stories.filter((s) => s && s.moment).map((s) => s.moment);
  if (!used.length) return null;
  return logMoments(state.player, used, 'morning', now);
}
