// Today (spec 5.1): the header (date, the five rings), the timeline (done line, the
// day's anchors with the next talent as the big card, Tomorrow) and the bottom buttons, which
// always act on the big card. Tapping a ring shows only that part (5.1.3); Rest today turns the
// day into a rest day (5.1.6). Sleep: the morning question at the top until last night is
// answered (6.20) and Tonight's bedtime near the end; the sleep ring opens the sleep page (5.18).
// The same parts draw the theme previews of Appearance (todayPreview(), X01-X12).

import { el, mount, svg } from '../dom.js';
import { isCount } from '../model/count.js';
import { countTarget, countBar } from './countParts.js';
import { text, raw } from '../text.js';
import {
  addDays, dateKey, dayType, hhmmFromMinutes, weekdayDate, weekdayLabel, isoWeekday, startOfDay,
  fromDateKey, monthName,
} from '../time.js';
import { fmtNumber, fmtStep, fmtValue } from '../format.js';
import {
  state, savePlayer, saveTalent, newId, talentById,
} from '../store.js';
import { runningFor, dayOf } from '../model/experiments.js';
import { dayEndCard } from './coach.js';
import {
  todayPlan, cardKind, easeMissed, showsWelcomeBack, comingBack, stillFixedItem, answerStillFixed,
  withRest, shownDoneToday, easesTomorrow,
} from '../model/today.js';
import { dirOf, shownTarget, stepToward } from '../model/practice.js';
import { STAR, challengeEntry } from '../model/challenge.js';
import {
  DIMENSIONS, PRACTICE_DIMENSIONS, dimLabel, allRings, restOn,
} from '../model/dims.js';
import { recordDate } from '../model/records.js';
import { dayPlan, settingFor, settingName } from '../model/anchors.js';
import { dimIcon, dimRing } from './icons.js';
import {
  openSheet, closeSheet, closeButton, cancelButton, onLongPress, showNote, hideNote,
} from './widgets.js';
import { savedPaper } from './paper.js';
import { pickHint, hintLine } from './hints.js';
import {
  seenOf, markSeen, playLater, traceRing, rollNumber,
} from './anim.js';
import { anchorGroupSheet } from './anchors.js';
import {
  needsSleepQuestion, lastNightKey, targetOf, minutesUntil,
} from '../model/sleep.js';
import { bedtimeSpan, answerOnTime, answerOtherTime } from './sleep.js';
import { CONFIG } from '../config.js';
import {
  openReport, openQuick, openMore, otherTalentSheet, openFindStart, openCheckIn,
} from './report.js';
import { skipCheckIn } from '../model/mastery.js';
import {
  breakToday, breakAhead, breakDayNumber, endBreak, nextAfter, onBreakDay,
} from '../model/breaks.js';
import { dormantInfo } from '../model/roles.js';
import { app } from './app.js';

// What Today remembers between renders: the talent picked as the big card, the done line,
// the part the timeline is filtered by, and what was drawn last (no redraw when nothing changed).
const ui = {
  pickedId: null, doneOpen: false, filter: null, signature: null,
};

// The data the parts draw from: the app state, or the sample data of a theme preview.
let cur = { st: state, preview: false };

export function rankText(talent) {
  if (talent.rank === 'S' && talent.stars) return text('S277', { count: talent.stars });
  return text('L48', { rank: talent.rank });
}

/** Show a talent as the big card (Other talent, a tapped row). Only for now (spec 5.1.2). */
export function focusTalent(talentId) {
  ui.pickedId = talentId;
  ui.filter = null;
  ui.arrival = { kind: 'pick' };
  app.refresh({ force: true });
}

/**
 * How Today is reached next (spec 3.3): 'done' after a practice (dim: the part whose ring grew),
 * 'undo' after Undo. Played once by the next drawing of Today.
 */
export function arriveAtToday(kind, dim = null, id = null) {
  ui.arrival = { kind, dim, id };
}

/** Practice now (5.8 item 11): this talent becomes the big card, then Today. */
export function practiceNow(talentId) {
  ui.pickedId = talentId;
  ui.filter = null;
  app.tab('today');
}

/** Open Today filtered by a part (Check-up S450, spec 5.20). */
export function filterToday(dim) {
  ui.filter = dim;
  ui.pickedId = null;
  app.tab('today');
}

// ---- Experiments (spec 6.22, 7.15) ----

/** Is this talent in a running experiment on that day (◆ on rows and on Tomorrow)? */
function inExperiment(talentId, day) {
  if (cur.preview) return false;
  const e = runningFor(state.player, talentId);
  return Boolean(e && e.start <= dateKey(day));
}

/** S581 on top of the big card: ◆ Experiment · {short} · day {n} of 14. */
function experimentTop(t, now) {
  const e = runningFor(state.player, t.id);
  if (!e || e.start > dateKey(now)) return null;
  return el('p', { class: 'card-top small' }, text('S581', { short: e.short, n: dayOf(state.player, e, now) }));
}

/** Forget the picked talent (after it was practiced). */
export function clearExtra(talentId) {
  if (!talentId || ui.pickedId === talentId) ui.pickedId = null;
}

/** Theme decorations (spec 3.2): hidden in Mono, shown by themes.css with the card's own facts. */
function deco(kind, ...children) {
  return el('span', { class: `deco deco-${kind}`, 'aria-hidden': 'true' }, ...children);
}

const chev = () => el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›');

// ---- Header (5.1 item 1) ----

/**
 * The same ring drawn another way, for themes (spec 3.2, hidden in Mono): the icon, the name, 5 cells
 * (the next one lit as far as its progress), and the Lv as a number and as S497.
 */
function ringAlt(dim, ring) {
  const lv = Math.max(0, Math.min(5, ring.lv || 0));
  // Today's preview (spec 6.21): gray up to today's most, the part that drops tomorrow hollow.
  const pos = ring.pos !== undefined ? ring.pos : lv + (lv < 5 ? ring.progress || 0 : 0);
  const lit = ring.dropPos !== null && ring.dropPos !== undefined && ring.dropPos < pos ? ring.dropPos : pos;
  const most = ring.maxPos !== null && ring.maxPos !== undefined ? ring.maxPos : pos;
  const share = (end, i) => Math.max(0, Math.min(1, end - i));
  const cells = Array.from({ length: 5 }, (_, i) => {
    const l = share(lit, i);
    const d = share(pos, i);
    const m = share(most, i);
    const cls = ['dc'];
    const style = [];
    if (l >= 1) cls.push('on');
    else if (l > 0) {
      cls.push('part');
      style.push(`--p:${Math.round(l * 100)}%`);
    }
    if (d > l) cls.push('drop');
    if (m > Math.max(l, d)) {
      cls.push('max');
      style.push(`--q:${Math.round(m * 100)}%`);
    }
    return el('span', { class: cls.join(' '), style: style.join(';') || undefined });
  });
  const more = (ring.maxLv || 0) > lv;
  return el('span', { class: `dalt lv-${lv}${ring.last ? ' is-last' : ''}`, 'aria-hidden': 'true' },
    el('span', { class: 'dalt-icon' }, dimIcon(dim)),
    el('span', { class: 'dalt-name' }, dimLabel(dim)),
    el('span', { class: 'dalt-lead' }),
    el('span', { class: 'dalt-cells' }, cells),
    el('span', { class: 'dalt-num num' }, String(lv), more ? el('span', { class: 'dalt-next' }, `→${ring.maxLv}`) : null),
    el('span', { class: 'dalt-lv num' }, text('S497', { lv }), more ? el('span', { class: 'dalt-next' }, ` →${ring.maxLv}`) : null));
}

/**
 * Orbit (theme 13): the five rings as one set of circles, Sleep outside, Spiritual inside; each
 * circle is closed (5 segments from 12 o'clock, spec 3.2).
 */
function orbitArt(rings) {
  let marks = '';
  DIMENSIONS.forEach((d, k) => {
    const r = 46 - k * 8;
    const c = 2 * Math.PI * r;
    const gap = 3;
    const seg = c / 5;
    const ring = rings[d] || { lv: 0, progress: 0 };
    const lv = ring.lv || 0;
    const pos = ring.pos !== undefined ? ring.pos : lv + (lv < 5 ? ring.progress || 0 : 0);
    const lit = ring.dropPos !== null && ring.dropPos !== undefined && ring.dropPos < pos ? ring.dropPos : pos;
    const most = ring.maxPos !== null && ring.maxPos !== undefined ? ring.maxPos : pos;
    const len = seg - gap;
    const part = (i, from, to, cls, width) => {
      const a = Math.max(0, from - i);
      const b = Math.min(1, to - i);
      if (b <= a + 1e-6) return '';
      const l = len * (b - a);
      const off = -(gap / 2 + i * seg + len * a);
      return `<circle class="${cls}" cx="50" cy="50" r="${r}" fill="none" stroke-width="${width}" stroke-dasharray="${l.toFixed(1)} ${(c - l).toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 50 50)"/>`;
    };
    for (let i = 0; i < 5; i += 1) {
      marks += part(i, 0, 1, 'ring-off', 5);
      marks += part(i, 0, lit, 'ring-on', 5);
      marks += part(i, lit, pos, 'ring-on', 1.5); // drops tomorrow: a thin line (spec 6.21)
      marks += part(i, pos, most, 'ring-max', 5); // today's most: gray
    }
  });
  const node = svg(marks, '0 0 100 100');
  node.classList.add('orbit-art');
  return deco('orbit', node);
}

function ringButton(dim, ring) {
  const node = dimRing(dim, ring);
  node.append(ringAlt(dim, ring));
  if (cur.preview) return el('span', { class: 'ring-btn' }, node);
  if (dim === 'sleep') {
    return el('button', { type: 'button', class: 'ring-btn', 'data-dim': 'sleep', onclick: () => app.sleep() }, node);
  }
  return el('button', {
    type: 'button',
    'data-dim': dim,
    class: `ring-btn${ui.filter === dim ? ' on' : ''}`,
    'aria-pressed': ui.filter === dim ? 'true' : 'false',
    'aria-description': ui.filter === dim ? text('S607') : undefined,
    onclick: () => {
      ui.filter = ui.filter === dim ? null : dim;
      app.refresh({ force: true });
    },
  }, node);
}

// Themes that draw the five parts one per line, and Orbit (spec 3.2): one part is too small to
// tap, so the whole block is one tap area that opens a panel with the five parts.
const BLOCK_THEMES = ['terminal', 'label', 'system', 'receipt', 'ticket', 'classic', 'orbit'];

const blockTheme = () => BLOCK_THEMES.includes(document.documentElement.dataset.theme);

/** The parts panel: one row (icon, name, Lv) per part; a row filters Today, Sleep opens Sleep. */
function openPartsSheet(rings) {
  openSheet([el('div', { class: 'group-card' }, DIMENSIONS.map((d) => el('button', {
    type: 'button',
    class: `row row-tap parts-row${ui.filter === d ? ' on' : ''}`,
    onclick: () => {
      closeSheet();
      if (d === 'sleep') {
        app.sleep();
        return;
      }
      ui.filter = d;
      app.refresh({ force: true });
    },
  },
  el('span', { class: 'feed-icon' }, dimIcon(d)),
  el('span', { class: 'row-label' }, dimLabel(d)),
  el('span', { class: 'muted num' }, text('S497', { lv: (rings[d] && rings[d].lv) || 0 }))))), cancelButton()]);
}

function ringsBlock(rings) {
  const node = el('div', { class: `today-rings${ui.filter && !cur.preview ? ' filtering' : ''}` },
    deco('status', raw('L221')),
    orbitArt(rings),
    DIMENSIONS.map((d) => ringButton(d, rings[d])));
  if (cur.preview) return node;
  // Capture: in these themes a tap anywhere on the block opens the panel instead of one ring.
  node.addEventListener('click', (e) => {
    if (!blockTheme()) return;
    e.preventDefault();
    e.stopPropagation();
    openPartsSheet(rings);
  }, true);
  return node;
}

/** "Wed 2": the date drawn large by Tear-off (spec 3.2: themes may change the date size). */
function bigDate(now) {
  if (cur.preview) {
    const m = raw('X01').match(/^(\w+),\s*\w+\s+(\d+)/);
    return m ? `${m[1]} ${m[2]}` : raw('X01');
  }
  return `${weekdayLabel(isoWeekday(now))} ${now.getDate()}`;
}

function header(now, rings) {
  return el('header', { class: 'today-top' },
    el('div', { class: 'today-head' },
      cur.preview
        ? el('p', { class: 'muted small today-date' }, raw('X01'))
        : el('button', { type: 'button', class: 'muted small today-date date-tap', onclick: () => openWeekPanel(now) }, weekdayDate(now)),
      deco('bigdate', bigDate(now))),
    ringsBlock(rings));
}

// ---- The big card (5.1.1) ----

const seenHints = new Set(); // hints already shown in this session: the drop-in plays once

function hintBox(first, second, onTap) {
  const fresh = !seenHints.has(first);
  seenHints.add(first);
  const extra = fresh ? ' hint-new' : '';
  const inner = [el('span', { class: 'hint-lines' }, el('span', {}, first), second ? el('span', { class: 'muted small' }, second) : null)];
  if (onTap) {
    inner.push(chev());
    return el('button', { type: 'button', class: `hint hint-tap${extra}`, onclick: onTap }, inner);
  }
  return el('div', { class: `hint${extra}` }, inner);
}

/** The hint box (5.1.1 item 7): challenge > plateau; at most one. */
function hintFor(t, now) {
  if (cur.preview) return [];
  const entry = challengeEntry(state, t, now);
  if (entry) {
    const out = [];
    const value = fmtValue(t, entry.value);
    if (entry.ready) {
      // Physical: any time today (spec 7.3, S501); other parts: today's first try (S145).
      const second = t.dimension === 'physical' ? text('S501') : text('S145');
      out.push(hintBox(entry.rank === STAR ? text('S211') : text('S144', { rank: entry.rank, value }), second, () => app.challenge(t.id)));
    } else {
      out.push(hintBox(text('S146', { rank: entry.rank === STAR ? 'S' : entry.rank, value }), null, null));
    }
    if (ui.hint === 'S185') out.push(hintLine('S185'));
    return out;
  }
  if (t.plateau && t.plateau.active) {
    return [hintBox(text('S147', { step: fmtStep(t, t.step, dirOf(t)) }), text('S148'), () => app.talent(t.id, { openChecks: true }))];
  }
  return [];
}

const START_MARK = '<polyline points="2,20 10,15 16,15 24,3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>';

/** The small start with a line going up, the big number, the unit (5.1.1 item 3). */
function targetRow(t, value, { approx = false } = {}) {
  const n = fmtNumber(value, t.wholeNumbers);
  const start = t.start !== null && t.start !== undefined && !approx ? fmtNumber(t.start, t.wholeNumbers) : null;
  let mark = null;
  if (start !== null) {
    mark = svg(START_MARK, '0 0 26 22');
    mark.classList.add('start-line');
    mark.setAttribute('aria-hidden', 'true');
  }
  return el('div', { class: 'card-target' },
    deco('col', raw('L151')[1]),
    el('span', { class: 'target-line' },
      start !== null ? el('span', { class: 'target-start muted num' }, deco('short', raw('L155')[1]), el('span', {}, start), mark) : null,
      el('span', { class: 'target-big num' },
        approx ? el('span', { class: 'approx' }, '≈') : null,
        el('span', { class: 'target-num' }, [...(n || '')].map((ch) => el('span', { class: 'dg' }, ch))),
        t.unit ? el('span', { class: 'target-unit muted' }, ` ${t.unit}`) : null)));
}

/** ● ○ → {value} (5.1.1 item 5): the next target; not shown at the goal. */
function previewDots(t) {
  if (t.target === null || t.target === undefined || t.target === t.goal || !t.step) return null;
  const next = stepToward(t, t.target);
  const one = (t.passStreak || 0) >= 1;
  return el('span', { class: 'card-next muted small num' },
    deco('short', raw('L155')[2]),
    el('span', { class: 'next-dots', 'aria-hidden': 'true' }, one ? '●' : '○', ' ○'),
    ' ', text('S421', { value: fmtValue(t, next) }));
}

function needsWorkLink(t) {
  const n = (t.needsWork || []).length;
  if (!n) return null;
  return el('button', {
    type: 'button', class: 'line-tap link-line small', onclick: cur.preview ? null : () => app.needsWork(t.id),
  }, text('S141', { count: n }));
}

/** Still fixed? (5.1.1 item 8, spec 6.6): one item at a time, on its own talent's card. */
function stillFixedPart(t, now) {
  if (cur.preview) return null;
  const ask = stillFixedItem(state, now);
  if (!ask || ask.talentId !== t.id) return null;
  const answer = (yes) => async () => {
    const latest = talentById(t.id);
    await saveTalent(answerStillFixed(latest, ask.index, yes, newId()));
    app.refresh({ force: true });
  };
  const L192 = raw('L192');
  return el('div', { class: 'card-part still-fixed' },
    el('hr', { class: 'rule' }),
    el('p', { class: 'muted small' }, text('S418')),
    el('p', {}, ask.item.text),
    el('div', { class: 'btn-pair btn-pair-small' },
      el('button', { type: 'button', class: 'btn btn-outline btn-small', onclick: answer(true) }, L192[0]),
      el('button', { type: 'button', class: 'btn btn-outline btn-small', onclick: answer(false) }, L192[1])));
}

/** A Mastered talent's Check-in (5.1.1 item 10, 6.24): S375 on top, the goal big, S376 at the bottom. */
function checkInCard(t) {
  return el('div', { class: 'card card-big card-checkin' },
    el('p', { class: 'card-top small' }, text('S375')),
    nameRow(t, { mastered: true }),
    targetRow(t, t.goal),
    t.focus ? el('p', { class: 'card-focus muted' }, t.focus) : null,
    el('p', { class: 'muted small' }, text('S376')));
}

/**
 * Gauge (theme 14): a ruler from the start to the goal under the big number; big ticks carry
 * values, a triangle points at today's target; the walked part is in the main color.
 */
function gaugeArt(t) {
  const from = t.start ?? t.estimate;
  const to = t.goal;
  if (![from, to, t.target].every((v) => typeof v === 'number') || from === to) return null;
  const n = Math.min(40, Math.max(4, Math.round(Math.abs(to - from) / (t.step || 1))));
  const big = Math.max(1, Math.round(n / 4));
  const x = (v) => 6 + ((v - from) / (to - from)) * 288;
  let marks = '';
  for (let i = 0; i <= n; i += 1) {
    const v = from + ((to - from) * i) / n;
    const xi = x(v);
    const walked = (to > from ? v <= t.target : v >= t.target);
    const tall = i % big === 0 || i === n;
    marks += `<line class="${walked ? 'g-on' : 'g-off'}" x1="${xi.toFixed(1)}" y1="${tall ? 2 : 8}" x2="${xi.toFixed(1)}" y2="18"/>`;
    if (tall) marks += `<text class="g-val" x="${xi.toFixed(1)}" y="32" text-anchor="middle">${fmtNumber(v, t.wholeNumbers)}</text>`;
  }
  const xt = x(Math.max(Math.min(t.target, Math.max(from, to)), Math.min(from, to)));
  marks += `<path class="g-mark" d="M${(xt - 5).toFixed(1)} 0 L${(xt + 5).toFixed(1)} 0 L${xt.toFixed(1)} 7 Z"/>`;
  const node = svg(marks, '0 0 300 36');
  node.classList.add('gauge-art');
  return deco('gauge', node);
}

/** The rank letter of the big card ("S ★2" after stars); none before Find your start (5.1.1 item 2). */
function rankLetter(t) {
  if (!t.rank || t.start === null || t.start === undefined) return null;
  return t.rank === 'S' && t.stars ? `S ★${t.stars}` : t.rank;
}

/**
 * The name row (5.1.1 item 2): the name and a gray ›, then the rank letter and the part icon. The
 * whole row (44pt) opens the talent page. Themes restyle it (Terminal: guitar --rank=c).
 */
function nameRow(t, { mastered = false } = {}) {
  const letter = rankLetter(t);
  const inner = [
    deco('col', raw('L151')[0]),
    el('span', { class: 'card-name' },
      el('span', { class: 'talent-name' }, t.name),
      el('span', { class: 'name-chev muted', 'aria-hidden': 'true' }, '›'),
      letter ? deco('rank', `--rank=${letter.toLowerCase()}`) : null,
      el('span', { class: 'card-name-right' },
        letter ? el('span', { class: 'card-rank', 'aria-label': rankText(t) }, deco('rank-word', `${raw('L48').replace(/\s*\{rank\}/, '')} `), letter) : null,
        t.dimension ? dimIcon(t.dimension, { label: true }) : null)),
  ];
  const open = () => (mastered ? app.mastered(t.id) : app.talent(t.id));
  if (cur.preview) return el('div', { class: 'card-head' }, inner);
  return el('button', { type: 'button', class: 'card-head name-tap', onclick: open }, inner);
}

/** Method checks (5.1.1 item 4): a thin rule under the focus, one line each with a small ✓. */
function checksPart(t) {
  const checks = (t.checks || []).filter((c) => c && String(c).trim());
  if (!checks.length) return null;
  return el('div', { class: 'card-checks muted small' },
    deco('col', raw('L151')[3]),
    el('span', { class: 'check-lines' },
      checks.map((c) => el('span', { class: 'check-line' }, el('span', { class: 'check-mark', 'aria-hidden': 'true' }, '✓'), el('span', { class: 'check-text' }, c)))));
}

/**
 * A Count talent never steps back, so on the last grace day of its part's ring it warns about the
 * ring instead (the Count side of S486): the ring, or null.
 */
function partDropsTomorrow(t) {
  if (cur.preview || !isCount(t) || !t.dimension) return null;
  const ring = cur.rings && cur.rings[t.dimension];
  return ring && ring.last && !ring.held ? ring : null;
}

/** The top line of the big card, one at most (5.1.1 item 1): S486 / S702 > S340 > S507 > S581. */
function topLine(t, now, kind) {
  if (!cur.preview && kind === 'task') {
    if (easesTomorrow(state, t, now)) return el('p', { class: 'card-top small warn-box' }, text('S486', { value: fmtValue(t, t.target) }));
    const drop = partDropsTomorrow(t);
    if (drop) return el('p', { class: 'card-top small warn-box' }, text('S702', { dimension: dimLabel(t.dimension), lv: drop.lv }));
    if (showsWelcomeBack(state, t, now)) return el('p', { class: 'card-top small' }, text('S340'));
    const back = comingBack(t);
    if (back) return el('p', { class: 'card-top small' }, text('S507', { value: fmtValue(t, back.value), n: back.n }));
  }
  return experimentTop(t, now);
}

function bigCard(t, now) {
  if (t.role === 'mastered') return checkInCard(t);
  const kind = cardKind(t);
  const parts = [topLine(t, now, kind)];
  const letter = rankLetter(t);
  parts.push(
    deco('titlebar', el('span', { class: 'tb-box' }), el('span', { class: 'tb-name' }, t.name)),
    deco('binding', [1, 2, 3, 4].map(() => el('span', { class: 'hole' }))),
    deco('quest', raw('L150')),
    deco('stamp', letter ? [el('span', { class: 'stamp-word' }, raw('L48').replace(/\s*\{rank\}/, '')), el('span', { class: 'stamp-letter' }, letter)] : null),
    deco('emblem', letter),
    nameRow(t),
    t.identity ? el('p', { class: 'card-identity muted small' }, text('S487', { identity: t.identity })) : null,
  );
  if (kind === 'setup') {
    parts.push(el('p', { class: 'setup-line' }, text('S157', { talent: t.name })));
    return el('div', { class: 'card card-big' }, parts.filter(Boolean));
  }
  if (kind === 'findStart') {
    parts.push(targetRow(t, shownTarget(t), { approx: true }));
    if (t.focus) parts.push(el('p', { class: 'card-focus muted' }, deco('col', raw('L151')[2]), t.focus));
    parts.push(checksPart(t));
    parts.push(el('p', { class: 'muted small' }, text('S341')));
    return el('div', { class: 'card card-big' }, parts.filter(Boolean));
  }
  if (isCount(t)) {
    // Count (5.1.1 item 11): the times so far / goal, the bar to the next rank with S652; no start
    // line, preview dots, challenge or plateau hints.
    parts.push(countTarget(t), deco('tear'), countBar(t));
    if (t.focus) parts.push(el('p', { class: 'card-focus muted' }, deco('col', raw('L151')[2]), t.focus));
    parts.push(checksPart(t));
    const nwc = needsWorkLink(t);
    if (nwc) parts.push(el('div', { class: 'card-line' }, nwc));
    parts.push(stillFixedPart(t, now));
    return el('div', { class: 'card card-big card-count' }, parts.filter(Boolean));
  }
  parts.push(targetRow(t, t.target));
  parts.push(gaugeArt(t), deco('tear'));
  if (t.focus) parts.push(el('p', { class: 'card-focus muted' }, deco('col', raw('L151')[2]), t.focus));
  parts.push(checksPart(t));
  const dots = previewDots(t);
  const nw = needsWorkLink(t);
  if (dots || nw) parts.push(el('div', { class: 'card-line' }, dots, nw));
  parts.push(...hintFor(t, now));
  parts.push(stillFixedPart(t, now));
  return el('div', { class: 'card card-big' }, parts.filter(Boolean));
}

// ---- Timeline (5.1 item 2) ----

const btn = (label, onClick, cls = 'btn') => el('button', { type: 'button', class: cls, onclick: onClick }, label);

function row(t, { done = false, quick = false, onTap = null } = {}) {
  // The day before it eases, today's target shows inverted on its row (spec 6.16).
  const warn = !done && !cur.preview && easesTomorrow(state, t, new Date());
  // A Count talent shows its part's Lv inverted instead, the day before the ring drops.
  const drop = !done && !warn ? partDropsTomorrow(t) : null;
  return el('button', {
    type: 'button',
    class: `tl-row${done ? ' tl-done' : ''}`,
    tabindex: cur.preview ? '-1' : undefined,
    onclick: onTap,
  },
  el('span', { class: 'tl-row-name clip' }, done ? '✓ ' : null, !done && inExperiment(t.id, new Date()) ? '◆ ' : null, t.name,
    // Done today with only a Quick: " · Quick" (spec 5.1 item 2).
    quick ? el('span', { class: 'muted' }, ` · ${raw('L101')}`) : null),
  el('span', { class: 'tl-row-right' },
    warn ? el('span', { class: 'inv-value num small' }, fmtValue(t, t.target)) : null,
    drop ? el('span', { class: 'inv-value num small', 'aria-label': text('S702', { dimension: dimLabel(t.dimension), lv: drop.lv }) }, text('S497', { lv: drop.lv })) : null,
    t.dimension ? el('span', { class: 'muted' }, dimIcon(t.dimension, { label: true })) : null));
}

/** One stop on the line: 'past' (gray, filled), 'now' (text color, filled), 'later' (hollow). */
const stop = (kind) => el('span', { class: `tl-stop tl-stop-${kind}`, 'aria-hidden': 'true' });

/** Last night's record, when it is answered (the done line shows it). */
function lastNight(now) {
  if (cur.preview || !state.nights) return null;
  return state.nights.get(lastNightKey(now)) || null;
}

/** The sleep line of the done line: S478 on time, else "In bed · 00:30" (S426). */
function sleepDoneText(night) {
  return night.onTime ? text('S478') : `✓ ${text('S426', { time: hhmmFromMinutes(night.bedtime) })}`;
}

function doneLine(plan, now) {
  const night = lastNight(now);
  if (!plan.done.length) {
    if (!night) return null;
    return el('div', { class: 'tl-group tl-past' }, stop('past'), el('p', { class: 'tl-fold muted small' }, sleepDoneText(night)));
  }
  const open = ui.doneOpen;
  const head = el('button', {
    type: 'button',
    class: 'tl-fold muted small',
    'aria-expanded': open ? 'true' : 'false',
    onclick: cur.preview ? null : () => { ui.doneOpen = !ui.doneOpen; app.refresh({ force: true }); },
  }, text('S346', { n: plan.done.length }), ` ${open ? '⌃' : '⌄'}`);
  // A done talent becomes the big card again: it can be practiced once more (spec 5.1 item 2.2).
  const rows = open ? plan.done.map((t) => row(t, { done: true, quick: plan.quickOnly.has(t.id), onTap: () => focusTalent(t.id) })) : [];
  if (open && night) {
    rows.unshift(el('button', { type: 'button', class: 'tl-row tl-done', onclick: () => app.sleep() },
      el('span', { class: 'tl-row-name clip' }, sleepDoneText(night)),
      el('span', { class: 'muted' }, dimIcon('sleep', { label: true }))));
  }
  return el('div', { class: 'tl-group tl-past' }, stop('past'), head, ...rows);
}

function groupNode(g, nextId, now) {
  const name = g.anchor ? g.anchor.name : raw('L189')[2];
  const items = g.items.filter((i) => !i.done || i.talent.id === nextId);
  if (!items.length) return null;
  const nodes = items.map((i) => (i.talent.id === nextId
    ? bigCard(i.talent, now)
    : row(i.talent, { onTap: () => focusTalent(i.talent.id) })));
  const isNow = items.some((i) => i.talent.id === nextId);
  const label = el('p', { class: 'tl-name muted small clip' }, name);
  // Long press an anchor's name: its sheet (5.1.11). Anytime today cannot be held.
  if (g.anchor && !cur.preview) {
    onLongPress(label, () => anchorGroupSheet(g.anchor.id, dayType(now), () => app.refresh({ force: true })));
  }
  return el('div', { class: `tl-group${isNow ? ' tl-now' : ''}` },
    stop(isNow ? 'now' : 'later'), label, ...nodes);
}

function stateCard(mode) {
  const lines = {
    nothingToday: ['S163', 'S164'],
    empty: ['S165', 'S166'],
    allResting: ['S278', 'S279'],
  }[mode];
  if (!lines) return null;
  return el('div', { class: 'tl-group tl-now' }, stop('now'), el('div', { class: 'card' },
    el('p', { class: 'talent-name' }, text(lines[0])),
    el('p', { class: 'muted' }, text(lines[1]))));
}

/** Rest day (5.1.6): "Today" with Rest day and S417. */
function restCard() {
  const L191 = raw('L191');
  return el('div', { class: 'tl-group tl-now' }, stop('now'),
    el('p', { class: 'tl-name muted small' }, raw('L55')[0]),
    el('div', { class: 'card card-big card-rest' },
      el('p', { class: 'rest-big' }, L191[1]),
      el('p', { class: 'muted' }, text('S417'))));
}

/**
 * The break card (5.1.12): L240; Day d of 7 (S561) with 7 dots (past days and today filled; VoiceOver
 * reads S561); S562 with the end date.
 */
function breakCard(now) {
  const b = breakToday(state.player, now);
  const d = breakDayNumber(b, now);
  const dots = Array.from({ length: CONFIG.breaks.days }, (_, i) => el('span', { class: `break-dot${i < d ? ' on' : ''}` }));
  return el('div', { class: 'tl-group tl-now' }, stop('now'),
    el('div', { class: 'card card-big card-break' },
      el('p', { class: 'muted small' }, raw('L240')),
      el('p', { class: 'rest-big num' }, text('S561', { d })),
      el('div', { class: 'break-dots', role: 'img', 'aria-label': text('S561', { d }) }, dots),
      el('p', { class: 'muted' }, text('S562', { date: weekdayDate(fromDateKey(b.plannedEnd)) }))));
}

/** End break? (5.1.12): S563, S564, End break, Cancel. Ending: back to a normal Today, S565 for 3 s. */
function endBreakSheet(now) {
  const b = breakToday(state.player, now) || breakAhead(state.player, now);
  const yesterday = dateKey(addDays(startOfDay(now), -1));
  const next = nextAfter(b.start, b.start > yesterday ? b.start : yesterday);
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S563')),
    el('p', { class: 'muted' }, text('S564', { month: monthName(fromDateKey(next)) })),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async () => {
        await savePlayer(endBreak(state.player, new Date()));
        closeSheet();
        ui.breakEnded = true;
        app.refresh({ force: true });
      },
    }, raw('L238')),
    cancelButton(),
  ]);
}

// ---- Sleep on the timeline (5.1 items 2.1 and 2.5, spec 6.20) ----

/** The morning question: "Last night", S407 and the moon, the bedtime span; buttons when inline. */
function sleepQuestion(now, { inline }) {
  const target = targetOf(state.player);
  const night = lastNightKey(now);
  const L190 = raw('L190');
  return el('div', { class: `tl-group${inline ? '' : ' tl-now'}` },
    stop(inline ? 'later' : 'now'),
    el('p', { class: 'tl-name muted small' }, raw('L189')[0]),
    el('div', { class: `card card-sleep${inline ? '' : ' card-big'}` },
      el('div', { class: 'card-name' },
        el('span', { class: 'talent-name' }, text('S407')),
        el('span', { class: 'muted' }, dimIcon('sleep', { label: true }))),
      bedtimeSpan(target),
      inline ? el('div', { class: 'btn-pair btn-pair-small' },
        btn(L190[0], () => answerOnTime(night), 'btn btn-outline btn-small'),
        btn(L190[1], () => answerOtherTime(night), 'btn btn-outline btn-small')) : null));
}

/** "in 45 min" within 60 minutes of the bedtime; always drawn so a new minute only swaps its words. */
function soonText(target, now) {
  const n = minutesUntil(target, now);
  return el('b', { class: 'bed-soon' }, n > 0 && n <= CONFIG.sleep.soonMinutes ? text('S406', { n }) : '');
}

/** Tonight: a row "Bedtime 23:30" with the moon, or the big card when all is done. */
function tonight(now, { big }) {
  const target = targetOf(state.player);
  if (cur.preview || target === null) return null;
  const time = hhmmFromMinutes(target);
  const body = big
    ? el('div', { class: 'card card-big card-bed' },
      el('div', { class: 'card-name' },
        el('span', { class: 'talent-name' }, text('S485', { time })),
        el('span', { class: 'muted' }, dimIcon('sleep', { label: true }))),
      bedtimeSpan(target),
      soonText(target, now))
    : el('div', { class: 'tl-row tl-bed' },
      el('span', { class: 'tl-row-name clip' }, text('S405', { time })),
      el('span', { class: 'tl-bed-right' }, soonText(target, now), el('span', { class: 'muted' }, dimIcon('sleep', { label: true }))));
  return el('div', { class: `tl-group${big ? ' tl-now' : ''}` },
    stop(big ? 'now' : 'later'),
    el('p', { class: 'tl-name muted small' }, raw('L189')[1]),
    body);
}

// ---- Tomorrow (5.1 item 2.6, 5.1.5) ----

function tomorrowPlan(now) {
  return dayPlan(state, addDays(now, 1));
}

function tomorrowRow(now) {
  if (cur.preview) return null;
  const t = addDays(now, 1);
  const n = tomorrowPlan(now).reduce((sum, g) => sum + g.talents.length, 0);
  return el('button', { type: 'button', class: 'tl-tomorrow muted small', onclick: () => openTomorrow(now) },
    el('span', {}, `${raw('L55')[1]} · ${weekdayLabel(isoWeekday(t))}`),
    el('span', {}, text('S404', { n })));
}

/** Tomorrow's plan in its anchor order; look only (5.1.5). */
export function openTomorrow(now) {
  const day = addDays(now, 1);
  const groups = tomorrowPlan(now);
  const type = dayType(day);
  const rows = [];
  for (const g of groups) {
    rows.push(el('p', { class: 'muted small tomorrow-group' }, g.anchor ? g.anchor.name : raw('L189')[2]));
    for (const t of g.talents) {
      rows.push(el('div', { class: 'tomorrow-row' },
        el('span', { class: 'clip' }, inExperiment(t.id, day) ? '◆ ' : null, t.name),
        t.dimension ? el('span', { class: 'muted' }, dimIcon(t.dimension, { label: true })) : null));
    }
  }
  const target = state.player.sleepTarget;
  if (target !== null && target !== undefined) {
    rows.push(el('hr', { class: 'rule' }));
    rows.push(el('div', { class: 'tomorrow-row' },
      el('span', {}, text('S405', { time: hhmmFromMinutes(target) })),
      el('span', { class: 'muted' }, dimIcon('sleep', { label: true }))));
  }
  openSheet([
    el('div', { class: 'sheet-head' },
      el('h2', { class: 'sheet-title' }, raw('L55')[1]),
      el('span', { class: 'muted small' }, text('S419', { date: weekdayDate(day), daytype: raw('L194')[type === 'weekend' ? 1 : 0] }))),
    el('div', { class: 'card tomorrow-card' }, rows),
    el('p', { class: 'muted small' }, text('S420')),
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => closeSheet() }, raw('L195')),
  ]);
}

// ---- This week (5.1.10): tap the date in the header ----

const PAPER_ICON = '<rect x="4" y="5" width="16" height="14" rx="1" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M7 9h10M7 12h10M7 15h6" stroke="currentColor" stroke-width="1.5" fill="none"/>';

/**
 * This week: today's paper (when one came out today), the 7 days Sunday to Saturday (a dot
 * filled on a day with any practice, hollow without, fainter ahead; today framed; a rest day's
 * dot crossed), S520 and Close. A day up to today opens it in History; tomorrow opens Tomorrow.
 */
export function openWeekPanel(now = new Date()) {
  const sunday = addDays(startOfDay(now), -now.getDay());
  const today = dateKey(now);
  const days = new Set(state.sessions.map((r) => recordDate(r)));
  const L55 = raw('L55');
  let practiced = 0;
  const cells = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(sunday, i);
    const k = dateKey(d);
    const done = days.has(k);
    if (done && k <= today) practiced += 1;
    const ahead = k > today;
    const rest = restOn(state, k);
    const tomorrow = k === dateKey(addDays(startOfDay(now), 1));
    const tap = !ahead ? () => { closeSheet({ instant: true }); app.historyDay(k); }
      : (tomorrow ? () => { closeSheet({ instant: true }); openTomorrow(now); } : null);
    return el(tap ? 'button' : 'div', {
      type: tap ? 'button' : undefined,
      class: `wk-cell${k === today ? ' is-today' : ''}${ahead ? ' ahead' : ''}`,
      onclick: tap,
      'aria-label': `${weekdayDate(d)}`,
    },
    el('span', { class: 'muted small' }, L55[3 + i].slice(0, 1)),
    el('span', { class: 'num' }, String(d.getDate())),
    el('span', { class: `wk-dot${done && !ahead ? ' on' : ''}${rest ? ' rest' : ''}`, 'aria-hidden': 'true' }));
  });
  const paper = savedPaper(now);
  const head = paper && paper.items.find((i) => i.slot === 'headline');
  const paperRow = paper ? el('button', {
    type: 'button',
    class: 'card paper-row',
    onclick: () => { closeSheet({ instant: true }); app.paperAgain(); },
  },
  svg(PAPER_ICON),
  el('span', { class: 'row-main' },
    el('span', { class: 'row-label' }, raw('L266')),
    el('span', { class: 'row-sub muted small clip' }, text('S606', { n: fmtNumber(paper.issue, true), headline: head ? head.title : '' }))),
  chev()) : null;
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L218')),
    paperRow,
    el('div', { class: 'wk-row' }, cells),
    el('p', { class: 'muted small' }, text('S520', { n: practiced })),
    closeButton(),
  ]);
}

// ---- Filter by a ring (5.1.3) ----

function anchorOf(t, now) {
  const afterLabel = (name) => text('L188', { talent: name }, 1);
  return settingName(state, settingFor(t, dayType(now)), afterLabel) || raw('L189')[2];
}

/** One small card of the filtered list: name, gray "anchor · Rank" (or the reason), target. */
function filterCard(t, now, { done = false, reason = null } = {}) {
  const value = fmtValue(t, shownTarget(t));
  return el('button', {
    type: 'button',
    class: `card filter-card${done ? ' tl-done' : ''}`,
    onclick: () => focusTalent(t.id),
  },
  el('span', { class: 'filter-main' },
    el('span', { class: 'talent-name clip' }, done ? '✓ ' : null, t.name),
    el('span', { class: 'muted small clip' }, `${reason || anchorOf(t, now)} · ${rankText(t)}`)),
  value ? el('span', { class: 'num filter-value' }, value) : null);
}

/** Why an Active talent is not on today (5.1.3, L268): Off on weekends / weekdays, Rest day. */
function notTodayReason(now, rest) {
  const L268 = raw('L268');
  if (rest) return L268[2];
  return dayType(now) === 'weekend' ? L268[0] : L268[1];
}

/**
 * Today filtered by a part (5.1.3): its head with ×, S410; Today (the part's talents planned
 * today); Not today (its Active talents not planned today, with the reason; S608 under them);
 * then S411. Tapping one makes it the big card and shows the whole timeline again.
 */
function filtered(plan, now) {
  const dim = ui.filter;
  const L267 = raw('L267');
  const rest = plan.mode === 'rest';
  const list = rest ? [] : plan.groups.flatMap((g) => g.items).filter((i) => i.talent.dimension === dim);
  const planned = new Set(list.map((i) => i.talent.id));
  const others = state.talents.filter((t) => t.role === 'active' && t.dimension === dim && !planned.has(t.id));
  const today = list.map(({ talent: t }) => filterCard(t, now, { done: shownDoneToday(state, t.id, now) }));
  const reason = notTodayReason(now, rest);
  return [
    el('div', { class: 'filter-head' },
      el('span', { class: 'filter-title' }, dimIcon(dim), ' ', dimLabel(dim)),
      el('button', {
        type: 'button', class: 'icon-btn', 'aria-label': raw('L195'), onclick: () => { ui.filter = null; app.refresh({ force: true }); },
      }, '×')),
    el('p', { class: 'muted small' }, text('S410')),
    today.length ? el('p', { class: 'tl-name muted small' }, L267[0]) : null,
    ...today,
    others.length ? el('p', { class: 'tl-name muted small' }, L267[1]) : null,
    ...others.map((t) => filterCard(t, now, { reason })),
    others.length ? el('p', { class: 'muted small' }, text('S608')) : null,
    el('button', { type: 'button', class: 'row row-tap filter-history', onclick: () => app.dimension(dim) },
      el('span', { class: 'row-label' }, text('S411', { dimension: dimLabel(dim) }))),
  ].filter(Boolean);
}

// ---- Bottom buttons (always for the big card) ----

async function practiceAnyway() {
  await savePlayer(withRest(state.player, new Date(), false));
  app.refresh({ force: true });
}

function bottom(plan, now, sleepAsk) {
  const t = plan.next;
  const more = (card) => btn(raw('L102'), () => openMore(card, now));
  if (sleepAsk === 'bottom') {
    // The morning question takes the buttons until it is answered (5.1 item 3).
    const night = lastNightKey(now);
    const L190 = raw('L190');
    return el('div', { class: 'today-bottom' },
      btn(L190[0], () => answerOnTime(night), 'btn btn-primary btn-main'),
      btn(L190[1], () => answerOtherTime(night), 'btn btn-outline'));
  }
  if (plan.mode === 'empty') {
    return el('div', { class: 'today-bottom' }, btn(raw('L109'), () => app.addTalent(), 'btn btn-primary btn-main'));
  }
  if (plan.mode === 'allResting') {
    return el('div', { class: 'today-bottom' },
      btn(raw('L19'), () => app.tab('talents'), 'btn btn-primary btn-main'),
      btn(raw('L20'), () => app.addTalent(), 'btn btn-outline'));
  }
  if (plan.mode === 'break') {
    // Only End break (5.1.12).
    return el('div', { class: 'today-bottom' }, btn(raw('L238'), () => endBreakSheet(now), 'btn btn-primary btn-main'));
  }
  if (plan.mode === 'rest') {
    return el('div', { class: 'today-bottom' },
      btn(raw('L108'), practiceAnyway, 'btn btn-primary btn-main'),
      el('div', { class: 'btn-pair' }, more(null)));
  }
  if (!t) {
    // All done (Practice more) or nothing planned today (Practice anyway): the Other talent list.
    const word = plan.mode === 'allDone' ? 'L107' : 'L108';
    return el('div', { class: 'today-bottom' },
      btn(raw(word), () => otherTalentSheet(null, now), 'btn btn-primary btn-main'),
      el('div', { class: 'btn-pair' }, more(null)));
  }
  const card = { talent: t };
  if (t.role === 'mastered') {
    // Check-in (5.1 item 3): I practiced; Skip this time and More.
    return el('div', { class: 'today-bottom' },
      btn(raw('L100'), () => openCheckIn(card, now), 'btn btn-primary btn-main'),
      el('div', { class: 'btn-pair' },
        btn(raw('L182'), async () => {
          await saveTalent(skipCheckIn(talentById(t.id), now));
          ui.pickedId = null;
          app.refresh({ force: true });
        }, 'btn btn-outline'),
        more(card)));
  }
  const kind = cardKind(t);
  let primary;
  if (kind === 'setup') primary = btn(raw('L105'), () => app.setup(t.id), 'btn btn-primary btn-main');
  else if (kind === 'findStart') primary = btn(raw('L100'), () => openFindStart(card, now), 'btn btn-primary btn-main');
  else primary = btn([deco('accept', `${raw('L153')} · `), raw('L100')], () => openReport(card, now), 'btn btn-primary btn-main');
  return el('div', { class: 'today-bottom' }, primary,
    el('div', { class: 'btn-pair' }, btn(raw('L101'), () => openQuick(card, now)), more(card)));
}

// ---- Render ----

/**
 * Where the morning question's buttons go: 'bottom' (no talent picked: no big card until it is
 * answered), 'inline' (a talent was tapped, or the bottom has its own buttons), or null.
 */
function sleepAskPlace(plan, now) {
  // No sleep question on a break, nor about a night of a break (5.1.12, 6.25).
  if (cur.preview || plan.mode === 'break' || !needsSleepQuestion(state, now) || onBreakDay(state.player, lastNightKey(now), now)) return null;
  const picked = ui.pickedId && plan.next && plan.next.id === ui.pickedId;
  if (picked || ['empty', 'allResting'].includes(plan.mode)) return 'inline';
  return 'bottom';
}

function build(plan, now, rings, { fresh = true } = {}) {
  const timeline = el('div', { class: 'timeline', 'aria-label': raw('L55')[0] });
  const add = (node) => { if (node) timeline.append(node); };
  const ask = sleepAskPlace(plan, now);
  if (ui.filter && !cur.preview) {
    filtered(plan, now).forEach(add);
  } else {
    if (ask) add(sleepQuestion(now, { inline: ask === 'inline' }));
    add(doneLine(plan, now));
    if (plan.mode === 'break') {
      add(breakCard(now));
    } else if (plan.mode === 'rest') {
      add(restCard());
      add(tonight(now, { big: false }));
      add(tomorrowRow(now));
    } else {
      add(stateCard(plan.mode));
      const nextId = ask === 'bottom' ? null : plan.next && plan.next.id;
      // A talent picked from outside today's plan (Other talent, Not today, Practice now: 5.1.4,
      // 5.1.3, 5.8) is the big card too; it stands first, in a group named Picked now (5.1.2).
      const planned = plan.groups.some((g) => g.items.some((i) => i.talent.id === nextId));
      if (nextId && !planned) {
        add(el('div', { class: 'tl-group tl-now' }, stop('now'), el('p', { class: 'tl-name muted small clip' }, raw('L272')), bigCard(plan.next, now)));
      }
      for (const g of plan.groups) add(groupNode(g, nextId, now));
      // The day-end card (5.1, 7.13 "the day is done"): above Tonight, once all is done.
      if (plan.mode === 'allDone' && !cur.preview) add(dayEndCard(true, now));
      if (!['empty', 'allResting'].includes(plan.mode)) {
        add(tonight(now, { big: plan.mode === 'allDone' && !ask }));
        add(tomorrowRow(now));
      }
    }
  }
  return el('section', { class: `today${fresh ? ' fade-in' : ''}${plan.mode === 'break' ? ' on-break' : ''}` },
    header(now, rings),
    // First return to Today after the first practice: S515 under the header (3.1).
    !cur.preview && ui.hint === 'S515' ? hintLine('S515', 'today-hint') : null,
    el('div', { class: 'timeline-wrap' }, timeline),
    bottom(plan, now, ask));
}

/**
 * Steps back due after missed scheduled days (spec 6.16), checked when Today opens and when the
 * day changes. Returns true when a talent changed.
 */
function easeMissedTalents(now) {
  let changed = false;
  state.talents.forEach((t, i) => {
    const eased = easeMissed(state, t, now);
    if (!eased) return;
    state.talents[i] = eased;
    saveTalent(eased);
    changed = true;
  });
  return changed;
}

/**
 * Draw Today. With refresh (the clock or a return from the background), nothing is redrawn
 * unless something on the screen changed (spec 3.3: no timed flashing).
 */
export function renderToday(root, { refresh = false } = {}) {
  cur = { st: state, preview: false };
  const now = new Date();
  if (ui.pickedId && !state.talents.some((t) => t.id === ui.pickedId && ['active', 'mastered'].includes(t.role))) ui.pickedId = null;
  if (ui.filter && !PRACTICE_DIMENSIONS.includes(ui.filter)) ui.filter = null;
  easeMissedTalents(now);
  const plan = todayPlan(state, now, ui.pickedId);
  const rings = allRings(state, now);
  // On a break every ring is held (5.1.12): a thin gray circle around it; VoiceOver adds S549.
  if (plan.mode === 'break') for (const d of DIMENSIONS) rings[d].held = true;
  cur.rings = rings;
  // One first-time hint per opening of Today (3.1): S185 by the open challenge, S515 under the header.
  ui.hint = pickHint('tab:today', [
    plan.next && challengeEntry(state, plan.next, now) ? 'S185' : null,
    state.sessions.length ? 'S515' : null,
  ]);
  const section = build(plan, now, rings, { fresh: !refresh });
  // "in 45 min" is left out of the comparison: a new minute only swaps those words (5.1 item 2.5).
  const soon = section.querySelector('.bed-soon');
  const soonWords = soon ? soon.textContent : '';
  if (soon) soon.textContent = '';
  const signature = section.innerHTML;
  if (soon) soon.textContent = soonWords;
  if (refresh && signature === ui.signature && root.firstChild) {
    const shown = root.querySelector('.bed-soon');
    if (shown && shown.textContent !== soonWords) shown.textContent = soonWords;
    return;
  }
  ui.signature = signature;
  mount(root, section);
  const wait = playArrival(section, plan, now);
  // The next talent comes into view (spec 3.3): after the card has moved; a refresh keeps its place.
  const big = section.querySelector('.card-big');
  if (big && big.scrollIntoView) {
    if (refresh && !wait) big.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    else setTimeout(() => { if (big.isConnected) big.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, CONFIG.animDelayMs + wait);
  }
  playOnce(section, plan, now, rings);
}

/**
 * The way here (3.3), after the 0.4 s wait. Done: the done line's number rolls up, the next item
 * opens into the big card, the ring of that part lights its new piece. Undo: the reverse (the
 * number rolls down, the card comes back). A tapped row opens into the big card. Returns how
 * long the moves take (ms) so the scroll waits for them.
 */
function playArrival(section, plan, now) {
  const a = ui.arrival;
  ui.arrival = null;
  if (!a) return 0;
  const big = section.querySelector('.card-big');
  const count = section.querySelector('.tl-fold');
  if (a.kind === 'pick') {
    playLater(big, 'grow-in', 0);
    return 0;
  }
  if (a.kind === 'break') {
    // A break began: the break card opens and every ring gets a thin line traced around it (3.3).
    playLater(section.querySelector('.card-break'), 'grow-in', 0);
    for (const d of DIMENSIONS) traceRing(section.querySelector(`.ring-btn[data-dim="${d}"] .ring`), 300);
    return 0;
  }
  if (a.kind === 'undo') {
    rollNumber(count, 'down');
    playLater(big, 'fly-back');
    return 300;
  }
  if (a.kind === 'rank') {
    // Back from a passed challenge: the new Rank letter stamps down on its card (1.3 to 1, 150 ms).
    if (plan.next && plan.next.id === a.id && big) playLater(big.querySelector('.card-rank'), 'stamp-in');
    if (a.dim) playLater(section.querySelector(`.ring-btn[data-dim="${a.dim}"] .ring`), 'ring-lit', CONFIG.animDelayMs + 150);
    return 300;
  }
  rollNumber(count, 'up');
  playLater(big, 'grow-in', CONFIG.animDelayMs + 300);
  if (a.dim) playLater(section.querySelector(`.ring-btn[data-dim="${a.dim}"] .ring`), 'ring-lit', CONFIG.animDelayMs + 600);
  // All done: the moon of the In bed by card rises once (300 ms).
  if (plan.mode === 'allDone') playLater(section.querySelector('.card-bed .dim-icon-wrap'), 'moon-rise', CONFIG.animDelayMs + 300);
  void now;
  return 600;
}

/**
 * Animations that play once (4.1 animSeen): the S486 box slides down the first time that day; on
 * the day a talent stepped back its target rolls down one place; the day after a rest day the
 * kept rings get a thin line traced around them; a ring whose Lv dropped today fades that piece.
 */
function playOnce(section, plan, now, rings) {
  if (cur.preview) return;
  const day = dateKey(now);
  const patch = {};
  const big = section.querySelector('.card-big');
  const t = plan.next;
  if (big && t) {
    const box = big.querySelector('.warn-box');
    const warn = seenOf('warnSlide') || {};
    if (box && !(warn.date === day && (warn.ids || []).includes(t.id))) {
      playLater(box, 'slide-down');
      patch.warnSlide = { date: day, ids: [...(warn.date === day ? warn.ids || [] : []), t.id] };
    }
    const back = seenOf('stepBackSeen') || {};
    if (t.awayEasedAt === day && !(back.date === day && (back.ids || []).includes(t.id))) {
      rollNumber(big.querySelector('.target-num'), 'down');
      patch.stepBackSeen = { date: day, ids: [...(back.date === day ? back.ids || [] : []), t.id] };
    }
  }
  // On a break, the first open of each day fills today's dot on the break card (150 ms).
  if (plan.mode === 'break' && seenOf('breakDotSeen') !== day) {
    const dotsOn = section.querySelectorAll('.break-dot.on');
    playLater(dotsOn[dotsOn.length - 1], 'dot-fill');
    patch.breakDotSeen = day;
  }
  // The day after a rest day: the rings that were kept.
  const yesterday = dateKey(addDays(startOfDay(now), -1));
  if (restOn(state, yesterday) && !breakToday(state.player, now) && seenOf('ringHoldSeen') !== day) {
    for (const d of PRACTICE_DIMENSIONS) {
      if ((rings[d].lv || 0) > 0) traceRing(section.querySelector(`.ring-btn[data-dim="${d}"] .ring`));
    }
    patch.ringHoldSeen = day;
  }
  // A ring's Lv dropped since it was last seen (6.21): the dropped piece fades out, once that day.
  const lvSeen = seenOf('lvDropSeen') || {};
  const lvNow = {};
  const notes = [];
  for (const d of DIMENSIONS) {
    lvNow[d] = rings[d].lv || 0;
    const before = lvSeen.lv ? lvSeen.lv[d] : undefined;
    if (before !== undefined && before > lvNow[d] && lvSeen.date !== day) {
      const ring = section.querySelector(`.ring-btn[data-dim="${d}"] .ring`)
        || section.querySelector(`.today-rings .ring[aria-label^="${dimLabel(d)}"]`);
      if (ring) ring.append(ghostPiece(d, rings[d], before));
      // S550 above the bottom buttons, about 3 s (6.21).
      const from = d === 'sleep' ? CONFIG.dimLv.sleepFrom : CONFIG.dimLv.practiceFrom;
      const n = Math.max(1, from[before - 1] - rings[d].count);
      notes.push([text('S550', {
        dimension: dimLabel(d), lv: lvNow[d], n, count: raw('L273')[d === 'sleep' ? 1 : 0],
      }), CONFIG.lvDropNoteMs]);
    }
  }
  if (lvSeen.date !== day || JSON.stringify(lvSeen.lv) !== JSON.stringify(lvNow)) patch.lvDropSeen = { date: day, lv: lvNow };
  // A dormant talent's last day to keep its target (6.18): S548 + Awaken ›, about 4 s, once a day.
  const last = state.talents.find((x) => x.role === 'dormant' && dormantInfo(x, now, state.player).lastDay);
  if (last && seenOf('dormantNoteSeen') !== day) {
    patch.dormantNoteSeen = day;
    notes.unshift([[text('S548', { talent: last.name }), ' ', el('button', {
      type: 'button', class: 'link-btn note-link', onclick: () => { hideNote(); app.talent(last.id); },
    }, `${raw('L19')} ›`)], CONFIG.dormantNoteMs]);
  }
  // The break just ended (5.1.12): S565, about 3 s.
  if (ui.breakEnded) {
    ui.breakEnded = false;
    notes.unshift([text('S565'), CONFIG.lvDropNoteMs]);
  }
  let wait = CONFIG.animDelayMs;
  for (const [content, ms] of notes) {
    setTimeout(() => { if (section.isConnected) showNote(content, ms); }, wait);
    wait += ms + 300;
  }
  if (Object.keys(patch).length) markSeen(patch);
}

/** The piece of a ring that dropped: drawn over it, it turns gray and fades away (3.3, 300 ms). */
function ghostPiece(dim, ring, before) {
  const ghost = dimRing(dim, { lv: before, progress: 0 });
  ghost.classList.add('ring-ghost');
  ghost.removeAttribute('role');
  ghost.removeAttribute('aria-label');
  ghost.setAttribute('aria-hidden', 'true');
  void ring;
  setTimeout(() => ghost.remove(), CONFIG.animDelayMs + 700);
  return ghost;
}

export function forgetTodaySignature() {
  ui.signature = null;
}

// ---- Theme preview (spec 5.13): Today with the sample data X01-X12 ----

const FRACTIONS = {
  '½': 1 / 2, '⅓': 1 / 3, '⅔': 2 / 3, '¼': 1 / 4, '¾': 3 / 4, '⅕': 1 / 5, '⅖': 2 / 5, '⅗': 3 / 5, '⅘': 4 / 5,
};

/** "4 (½) · 3 (½) ..." -> the five sample rings. */
function sampleRings() {
  const parts = raw('X03').split(' · ');
  return Object.fromEntries(DIMENSIONS.map((d, i) => {
    const m = (parts[i] || '').match(/(\d+)\s*\(([^)]*)\)/) || [0, '0', ''];
    return [d, { lv: Number(m[1]), progress: FRACTIONS[m[2]] || 0, last: false }];
  }));
}

/** Numbers of a sample line ("60 · 100 BPM · 104") -> [60, 100, 'BPM', 104]. */
function sampleNumbers() {
  const parts = raw('X07').split(' · ');
  const start = Number(parts[0]);
  const m = (parts[1] || '').match(/^([\d.,]+)\s*(.*)$/) || [0, '0', ''];
  return {
    start, target: Number(m[1]), unit: m[2], next: Number(parts[2]),
  };
}

/**
 * Today drawn by the same parts with the sample data (X01, X03-X12): date and rings, one done
 * talent, Guitar as the big card under its anchor, the next anchor with two talents, the bottom
 * buttons and the tab bar. Nothing can be tapped. Returns [section, tabBar].
 */
export function todayPreview() {
  const x = (k) => raw(k);
  const n = sampleNumbers();
  const [name, rank] = x('X06').split(' · ');
  const guitar = {
    id: 'x1', name, rank, stars: 0, role: 'active', dimension: 'mental', unit: n.unit, wholeNumbers: true,
    start: n.start, target: n.target, goal: n.target + 20, step: n.next - n.target, estimate: n.start,
    focus: x('X08'), checks: x('X09').split(' · '), needsWork: [], passStreak: 1, createdAt: 1,
  };
  const others = x('X11').split(' · ').map((s, i) => {
    const m = s.match(/^(.*)\s+\((\w+)\)$/) || [s, s, 'Mental'];
    return {
      id: `x${i + 2}`, name: m[1], dimension: m[2].toLowerCase(), role: 'active', createdAt: i + 2,
    };
  });
  const plan = {
    mode: 'plan',
    next: guitar,
    done: Array.from({ length: Number(x('X04')) || 1 }, (_, i) => ({ id: `d${i}`, name: '', dimension: null })),
    quickOnly: new Set(),
    groups: [
      { anchor: { name: x('X05') }, items: [{ talent: guitar, done: false }] },
      { anchor: { name: x('X10') }, items: others.map((t) => ({ talent: t, done: false })) },
    ],
  };
  const saved = cur;
  const savedOpen = ui.doneOpen;
  cur = { st: { player: { seenExplanations: [] } }, preview: true };
  ui.doneOpen = false;
  try {
    const section = build(plan, new Date(), sampleRings(), { fresh: false });
    section.querySelectorAll('button').forEach((b) => b.setAttribute('tabindex', '-1'));
    const labels = raw('L81');
    const tabBar = el('nav', { class: 'tabbar' }, labels.map((label, i) => el('button', { type: 'button', tabindex: '-1', class: `tab${i === 0 ? ' on' : ''}` }, label)));
    return [section, tabBar];
  } finally {
    cur = saved;
    ui.doneOpen = savedOpen;
  }
}

/**
 * The big card of a talent not saved yet, drawn small and not tappable (5.6 page 6, L242 In Today):
 * the theme in use and the content of 5.1.1 with the name, numbers, focus and checks filled in.
 */
export function bigCardPreview(t) {
  const saved = cur;
  cur = { st: { player: { seenExplanations: [] } }, preview: true };
  try {
    const card = bigCard(t, new Date());
    card.querySelectorAll('button, a, [tabindex]').forEach((b) => b.setAttribute('tabindex', '-1'));
    return el('div', { class: 'card-preview', inert: '', 'aria-hidden': 'true' }, card);
  } finally {
    cur = saved;
  }
}
