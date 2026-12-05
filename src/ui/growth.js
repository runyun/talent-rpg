// Growth map (spec 5.24): 8 weeks on one date axis. A track per Active talent (today's target, one
// point per practice; 5 at most, S619 shows the rest), Sleep (a thin bar a night), Wanted to (a bar a
// week) and Events (L262). Weeks where a finding (7.14) or the turning point (7.17) happened together
// are marked (3 at most, S599); tapping a number shows what happened (S600, the K's Map line or S601).

import { el, mount, svg } from '../dom.js';
import { text, raw, coach } from '../text.js';
import {
  addDays, dateKey, fromDateKey, monthDay, sundayKey,
} from '../time.js';
import { fmtValue } from '../format.js';
import { state } from '../store.js';
import { DAY_KINDS, recordDate } from '../model/records.js';
import { DIMENSIONS } from '../model/dims.js';
import { coachData, findingTitle, findingKey } from './coach.js';
import { backButton } from './widgets.js';
import { app } from './app.js';

const WEEKS = 8;
const DAYS = WEEKS * 7;
const W = 280; // drawing width of a track (the 72pt name column is outside it)
const plus = (key, n) => dateKey(addDays(fromDateKey(key), n));
const dateText = (key) => monthDay(fromDateKey(key));

let offset = 0; // 0: the 8 weeks up to this week; 1: the 8 before; ...
let showAll = false; // S619 opened
let drawn = false; // the tracks draw from left to right on the first open only (3.3)
let openMark = null;

/** The first day (a Sunday) of the period. */
const periodFrom = (now) => plus(sundayKey(now), -7 * (WEEKS - 1) - 7 * WEEKS * offset);
const oldestFrom = () => sundayKey(new Date(state.player.firstOpenedAt || Date.now()));

const xOf = (from, key) => ((fromDateKey(key) - fromDateKey(from)) / 86400000 + 0.5) * (W / DAYS);

// ---- Tracks ----

function track(name, art, label, cls = '') {
  if (!drawn) art.classList.add('gm-draw');
  return el('div', { class: `gm-track ${cls}`, role: 'img', 'aria-label': label },
    el('span', { class: 'gm-name small clip' }, name),
    el('span', { class: 'gm-art' }, art));
}

function talentTrack(t, from, to) {
  const list = state.sessions.filter((r) => r.talentId === t.id && r.kind === 'practice' && typeof r.value === 'number'
    && r.date >= from && r.date <= to).sort((a, b) => (a.at || 0) - (b.at || 0));
  const H = 36;
  const vals = list.map((r) => r.value);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const y = (v) => (hi === lo ? H / 2 : H - 4 - ((H - 8) * (v - lo)) / (hi - lo));
  let m = '';
  if (list.length > 1) m += `<polyline class="gm-line" points="${list.map((r) => `${xOf(from, r.date)},${y(r.value)}`).join(' ')}"/>`;
  for (const r of list) m += `<circle class="gm-dot" cx="${xOf(from, r.date)}" cy="${y(r.value)}" r="1.8"/>`;
  const art = svg(m, `0 0 ${W} ${H}`);
  const a = list.length ? fmtValue(t, list[0].value) : '–';
  const b = list.length ? fmtValue(t, list[list.length - 1].value) : '–';
  return track(t.name, art, text('S620', { name: t.name, a, b }));
}

function sleepTrack(from, to) {
  const H = 24;
  let m = '';
  const nights = state.nights || new Map();
  const weekOn = [];
  for (let d = from, i = 0; d <= to; d = plus(d, 1), i += 1) {
    const n = nights.get(d);
    const wk = Math.floor(i / 7);
    weekOn[wk] = (weekOn[wk] || 0) + (n && n.onTime ? 1 : 0);
    if (!n) continue;
    m += `<rect class="${n.onTime ? 'gm-on' : 'gm-late'}" x="${xOf(from, d) - 1}" y="2" width="2" height="${H - 4}"/>`;
  }
  const name = raw('L261')[0];
  return track(name, svg(m, `0 0 ${W} ${H}`), text('S620', { name, a: weekOn[0] || 0, b: weekOn[weekOn.length - 1] || 0 }));
}

function wantedTrack(from) {
  const H = 30;
  let m = '';
  const scores = [];
  for (let w = 0; w < WEEKS; w += 1) {
    const ws = plus(from, 7 * w);
    const rec = state.weeks.get(ws);
    const v = rec && typeof rec.wantedTo === 'number' ? rec.wantedTo : null;
    if (v === null) continue;
    scores.push(v);
    const h = ((H - 4) * v) / 5;
    m += `<rect class="gm-on" x="${xOf(from, plus(ws, 3)) - 5}" y="${H - 2 - h}" width="10" height="${h}"/>`;
  }
  const name = raw('L261')[1];
  return track(name, svg(m, `0 0 ${W} ${H}`), text('S620', { name, a: scores.length ? scores[0] : '–', b: scores.length ? scores[scores.length - 1] : '–' }));
}

/** Events of the period: [{ date, word }] (L262: Rest, Break, ◆ Exp., + {talent}). */
function eventsOf(from, to) {
  const L262 = raw('L262');
  const p = state.player || {};
  const out = [];
  for (const d of p.restDays || []) if (d >= from && d <= to) out.push({ date: d, word: L262[0] });
  for (const b of p.breaks || []) if (b.start >= from && b.start <= to) out.push({ date: b.start, word: L262[1] });
  for (const e of p.experiments || []) if (e.start >= from && e.start <= to) out.push({ date: e.start, word: L262[2] });
  for (const t of state.talents) {
    const d = t.createdAt ? dateKey(new Date(t.createdAt)) : null;
    if (d && d >= from && d <= to) out.push({ date: d, word: L262[3].replace('{talent}', t.name) });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}

function eventsTrack(from, events) {
  // Events close together go on rows under each other (as many rows as needed).
  const rowsEnd = [];
  let m = '';
  for (const e of events) {
    const x = xOf(from, e.date);
    const w = e.word.length * 4.4 + 4;
    let row = rowsEnd.findIndex((end) => end < x - w / 2);
    if (row < 0) {
      row = rowsEnd.length;
      rowsEnd.push(0);
    }
    rowsEnd[row] = x + w / 2;
    m += `<text class="gm-event" x="${x}" y="${10 + row * 11}">${e.word.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`;
  }
  const H = Math.max(26, 4 + rowsEnd.length * 11);
  const name = raw('L261')[2];
  return track(name, svg(m, `0 0 ${W} ${H}`), `${name}: ${events.map((e) => `${dateText(e.date)} ${e.word}`).join(', ')}`);
}

// ---- Marked weeks ----

/** Weeks where a finding or the warning happened together: [{ weekStart, finding, line }], 3 at most. */
function markedWeeks(from, events) {
  const data = coachData();
  const byKey = (k) => data.findings.find((f) => f.key === k) || null;
  const nights = state.nights || new Map();
  const weeks = [];
  for (let w = 0; w < WEEKS; w += 1) {
    const ws = plus(from, 7 * w);
    const we = plus(ws, 6);
    const recs = state.sessions.filter((r) => ['quick', ...DAY_KINDS].includes(r.kind) && recordDate(r) >= ws && recordDate(r) <= we);
    let rec = 0;
    let on = 0;
    for (let d = ws; d <= we; d = plus(d, 1)) {
      const n = nights.get(d);
      if (n) {
        rec += 1;
        if (n.onTime) on += 1;
      }
    }
    const wk = state.weeks.get(ws);
    weeks.push({
      ws,
      n: recs.filter((r) => r.kind !== 'quick').length,
      quick: recs.filter((r) => r.kind === 'quick').length,
      wanted: wk && typeof wk.wantedTo === 'number' ? wk.wantedTo : null,
      rec,
      on,
      events: events.filter((e) => e.date >= ws && e.date <= we).map((e) => e.word),
    });
  }
  const today = dateKey(new Date());
  const out = [];
  const k02 = byKey('K02');
  if (k02) {
    const w = weeks.filter((x) => x.ws <= today && x.rec >= 5 && x.on <= 3).sort((a, b) => a.on - b.on)[0];
    if (w) out.push({ weekStart: w.ws, finding: k02, line: coach('K02', 'map', { a: w.on }) });
  }
  const k08 = byKey('K08');
  if (k08) {
    let best = null;
    for (let i = 1; i < weeks.length; i += 1) {
      const a = weeks[i - 1];
      const b = weeks[i];
      if (b.n > a.n && a.wanted !== null && b.wanted !== null && b.wanted < a.wanted) {
        const size = (b.n - a.n) + (a.wanted - b.wanted);
        if (!best || size > best.size) best = { w: b, size };
      }
    }
    if (best) out.push({ weekStart: best.w.ws, finding: k08, line: coach('K08', 'map', {}) });
  }
  const k11 = byKey('K11');
  if (k11) {
    let best = null;
    for (let i = 1; i < weeks.length; i += 1) {
      const up = weeks[i].quick - weeks[i - 1].quick;
      if (up > 0 && (!best || up > best.up)) best = { w: weeks[i], up };
    }
    if (best) {
      const line = k11.vars.event ? coach('K11', 'map', { event: k11.vars.event })
        : (best.w.events.length ? text('S601', { events: best.w.events.join(', ') }) : null);
      if (line) out.push({ weekStart: best.w.ws, finding: k11, line });
    }
  }
  const seen = new Set();
  return out.filter((m) => !seen.has(m.weekStart) && seen.add(m.weekStart))
    .sort((a, b) => (a.weekStart < b.weekStart ? -1 : 1)).slice(0, 3);
}

// ---- The page ----

export function renderGrowth(root) {
  const now = new Date();
  const from = periodFrom(now);
  const end = plus(from, DAYS - 1);
  const to = end < dateKey(now) ? end : dateKey(now);
  const canBack = from > oldestFrom();
  const canFwd = offset > 0;
  const go = (d) => {
    if ((d < 0 && !canBack) || (d > 0 && !canFwd)) return;
    offset -= d;
    openMark = null;
    renderGrowth(root);
  };

  const order = (t) => DIMENSIONS.indexOf(t.dimension);
  const talents = state.talents.filter((t) => t.role === 'active').sort((a, b) => order(a) - order(b) || (a.createdAt || 0) - (b.createdAt || 0));
  const shown = showAll ? talents : talents.slice(0, 5);
  const events = eventsOf(from, to);
  const marks = markedWeeks(from, events);

  // The marked weeks: a darker band behind the tracks and a numbered circle above.
  const bands = el('div', { class: 'gm-bands', 'aria-hidden': 'true' }, marks.map((m) => el('span', {
    class: `gm-band${openMark === m.weekStart ? ' open' : ''}`,
    style: `left:calc(72px + (100% - 72px) * ${(xOf(from, m.weekStart) - (W / DAYS) * 0.5) / W});width:calc((100% - 72px) * ${7 / DAYS})`,
  })));
  const numbers = el('div', { class: 'gm-numbers' }, marks.map((m, i) => el('button', {
    type: 'button',
    class: `gm-num${openMark === m.weekStart ? ' on' : ''}`,
    style: `left:calc(72px + (100% - 72px) * ${xOf(from, plus(m.weekStart, 3)) / W})`,
    'aria-label': text('S600', { date: dateText(m.weekStart) }),
    onclick: () => {
      openMark = openMark === m.weekStart ? null : m.weekStart;
      renderGrowth(root);
    },
  }, String(i + 1))));
  const open = marks.find((m) => m.weekStart === openMark) || null;

  const tracks = el('div', { class: 'gm-tracks' },
    bands,
    ...shown.map((t) => talentTrack(t, from, to)),
    talents.length > 5 && !showAll ? el('button', {
      type: 'button', class: 'row row-tap gm-more', onclick: () => { showAll = true; renderGrowth(root); },
    }, el('span', { class: 'row-label muted small' }, text('S619', { n: talents.length - 5 }))) : null,
    sleepTrack(from, to),
    wantedTrack(from),
    eventsTrack(from, events));

  const page = el('section', { class: 'page fade-in growth-page' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L243')[0])),
    el('div', { class: 'gm-head' },
      el('h1', { class: 'page-title' }, raw('L260')),
      el('span', { class: 'gm-period muted small num' },
        el('button', { type: 'button', class: `link-btn muted${canBack ? '' : ' off'}`, 'aria-label': '‹', onclick: () => go(-1) }, '‹'),
        ` ${dateText(from)} – ${dateText(to)} `,
        el('button', { type: 'button', class: `link-btn muted${canFwd ? '' : ' off'}`, 'aria-label': '›', onclick: () => go(1) }, '›'))),
    numbers,
    tracks,
    marks.length ? el('p', { class: 'muted small' }, text('S599')) : null,
    open ? el('div', { class: 'card gm-card' },
      el('p', { class: 'muted small' }, text('S600', { date: dateText(open.weekStart) })),
      el('p', {}, open.line),
      el('button', { type: 'button', class: 'row row-tap', onclick: () => app.finding(findingKey(open.finding)) },
        el('span', { class: 'row-label' }, findingTitle(open.finding)), el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'))) : null);
  // Swipe left / right: the 8 weeks after / before.
  let x0 = null;
  page.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  page.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (Math.abs(dx) > 60) go(dx > 0 ? -1 : 1);
  }, { passive: true });
  mount(root, page);
  drawn = true;
}

/** Back to the newest 8 weeks when the map is opened from the Coach report. */
export function resetGrowth() {
  offset = 0;
  showAll = false;
  drawn = false;
  openMark = null;
}

