// Talent page and its pages (spec 5.8): the target card, the challenge hint, the journey chart,
// Records (5.8.1, with the practice log), Checks, Settings, Talent; Target & step (5.8.2, the
// ranks already reached keep their numbers); the delete and role sheets.

import { stageCard, pastCard, checkRows } from './talentCoach.js';
import { el, mount, svg } from '../dom.js';
import { text, raw } from '../text.js';
import { dateKey, fmtDateKey, monthDay } from '../time.js';
import {
  fmtNumber, fmtStep, fmtValue, parseNumber,
} from '../format.js';
import {
  state, talentById, saveTalent, deleteTalent, applyUpdates, deleteMedia, addMetric, newId,
} from '../store.js';
import {
  dirOf, roundValue, shownTarget, stepToward, valueUnit,
} from '../model/practice.js';
import {
  roleAllowed, roleChange, changeDimension,
} from '../model/roles.js';
import { dimLabel } from '../model/dims.js';
import { recordAt } from '../model/records.js';
import { relinkAfter, settingFor, settingName } from '../model/anchors.js';
import { STAR, anyTimeChallenge, challengeEntry } from '../model/challenge.js';
import { redistribute, stepLimit, hasRankValues } from '../model/ranks.js';
import { easesTomorrow } from '../model/today.js';
import {
  backButton, group, navRow, confirmDeleteButton, swipeRow, onLongPress, openSheet, closeSheet, textInput, numberInput, setWhole, field, toggle, showNote, cancelButton, foldAway,
  explain,
} from './widgets.js';
import { textSheet } from './sheets.js';
import { anchorSheet } from './anchors.js';
import { stepBlock, dimensionTiles } from './addTalent.js';
import {
  journeyChart, rankValueLine, shownRankValues, weeklyBars,
} from './journey.js';
import { openMasterSheet, renderMastered } from './mastery.js';
import { app } from './app.js';
import { breakToday } from '../model/breaks.js';
import { practiceNow } from './today.js';
import {
  isCount, regoal, minGoal, countFields,
} from '../model/count.js';
import {
  countTarget, nextLine, goalPicker, kindCards,
} from './countParts.js';
import { CONFIG } from '../config.js';
import { pickHint, hintLine } from './hints.js';

const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
const LOG_KINDS = ['practice', 'quick', 'findStart', 'checkIn'];

function pageTop(label = null) {
  return el('div', { class: 'page-top' }, backButton(() => app.back(), label));
}

/** Old trial records with a value (shown in Challenges, spec 4.6). */
function oldTrials(talentId) {
  return state.trials.filter((r) => r.talentId === talentId && isNum(r.value));
}

function challengeRecords(talentId) {
  return state.sessions.filter((r) => r.talentId === talentId && (r.kind === 'challenge' || r.kind === 'checkpoint'));
}

function oldRecordings(talentId) {
  return state.media.filter((m) => m.talentId === talentId);
}

/** Practice log entries (5.8.1): practices, Quick, first practice and Check-in, newest first. */
function logRecords(talentId) {
  return state.sessions.filter((r) => r.talentId === talentId && LOG_KINDS.includes(r.kind))
    .sort((a, b) => recordAt(b) - recordAt(a));
}

/** Delete a talent; talents set to come right after it take its place (spec 6.8). */
export async function removeTalent(talentId) {
  await deleteTalent(talentId, relinkAfter(state, talentId));
}

// ---- Role changes (6.13, 6.18) ----

/**
 * Change a role. Dormant asks first (S322, S323, L168). Leaving Dormant is an awakening: after
 * fewer than 7 days the talent is back as it was (S325); after 7 days or more its next practice
 * is Find your start (S275). onDone({ soft: true }) when nothing changed (the sheet was closed).
 */
export async function changeRole(t, role, onDone) {
  if (role === t.role || (role !== 'dormant' && t.role !== 'dormant')) return;
  if (role === 'dormant') {
    dormantSheet(t, onDone);
    return;
  }
  if (!roleAllowed(state, t.id, 'active')) return;
  const out = roleChange(talentById(t.id), 'active', new Date(), state.player);
  await applyUpdates({ talents: [out.talent] });
  onDone({}); // redraw first: a new page clears notes
  if (out.awaken === 'findStart') showNote(text('S275', { talent: t.name, n: out.days, rank: t.rank }));
  else showNote(text('S325', { talent: t.name, value: fmtValue(t, shownTarget(t)) }));
}

/** Make dormant? (spec 6.18): S322, S323, L168 Make dormant, L03 Cancel. Tap outside = cancel. */
function dormantSheet(t, onDone) {
  let changed = false;
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S322', { talent: t.name })),
    el('p', {}, text(isCount(t) ? 'S665' : 'S323')),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        changed = true;
        await applyUpdates({ talents: [roleChange(talentById(t.id), 'dormant').talent] });
        closeSheet({ instant: true });
        onDone({});
      },
    }, raw('L168')),
    cancelButton(),
  ], { onClose: () => { if (!changed) onDone({ soft: true }); } });
}

/**
 * The role sheet (5.8 item 7): Active (gray when the part's slots are full, S379), Dormant, and
 * Master it at Rank S (opens the Master it sheet, 5.8.3).
 */
function roleSheet(t, onDone) {
  const canWake = roleAllowed(state, t.id, 'active');
  const note = el('p', { class: 'muted small', hidden: true }, text('S379', { dimension: dimLabel(t.dimension) }));
  const pick = (role) => {
    if (role === 'active' && !canWake) {
      note.hidden = false;
      return;
    }
    closeSheet({ instant: true });
    changeRole(talentById(t.id), role, onDone);
  };
  const row = (role, label) => el('button', {
    type: 'button',
    class: `row row-tap${role === 'active' && !canWake && t.role !== 'active' ? ' off' : ''}`,
    onclick: () => pick(role),
  }, el('span', { class: 'row-label' }, label), el('span', { class: 'row-value' }, t.role === role ? '✓' : ''));
  const master = t.rank === 'S' ? el('button', {
    type: 'button',
    class: 'row row-tap',
    onclick: () => {
      closeSheet({ instant: true });
      openMasterSheet(talentById(t.id));
    },
  }, el('span', { class: 'row-label' }, raw('L181')[0])) : null;
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L128')[5]),
    el('div', { class: 'group-card' }, row('active', raw('L166')), row('dormant', raw('L47')), master),
    note,
    cancelButton(),
  ]);
}

/** The part sheet (5.8 item 7): a full part makes the talent dormant (S389 first). */
function dimensionSheet(t, onDone) {
  let dim = t.dimension;
  const save = el('button', {
    type: 'button',
    class: 'btn btn-primary btn-main',
    onclick: async () => {
      if (!dim) return;
      save.disabled = true;
      await saveTalent(changeDimension(state, talentById(t.id), dim));
      closeSheet();
      onDone();
    },
  }, raw('L21'));
  const tiles = dimensionTiles(dim, (d) => { dim = d; }, { exceptId: t.id, compact: true });
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L128')[4]),
    tiles.node,
    save,
    cancelButton(),
  ]);
}

/** Rename (5.8 item 8). */
export function renameSheet(t, onDone) {
  textSheet({
    title: raw('L18'),
    value: t.name,
    maxlength: 60,
    onSave: async (v) => {
      await saveTalent({ ...talentById(t.id), name: v });
      onDone();
    },
  });
}

/** Long-press menu on a Talents row (5.2 item 3): Rename, Dormant (asks first), Delete (asks first). */
export function talentMenu(t, onDone) {
  openSheet([
    el('p', { class: 'muted' }, t.name),
    el('button', { type: 'button', class: 'btn', onclick: () => renameSheet(t, onDone) }, raw('L18')),
    t.role === 'dormant' ? null : el('button', {
      type: 'button',
      class: 'btn',
      onclick: () => {
        closeSheet({ instant: true });
        changeRole(talentById(t.id), 'dormant', () => onDone());
      },
    }, raw('L47')),
    el('button', {
      type: 'button',
      class: 'btn',
      onclick: () => {
        closeSheet({ instant: true });
        deleteSheet(talentById(t.id), onDone);
      },
    }, raw('L16')),
    cancelButton(),
  ].filter(Boolean));
}

/**
 * Delete talent? (5.8): S489, S490 with the number of practices, L217 Delete, Dormant instead
 * (when it is Active), Cancel. There is no Undo after Delete.
 */
export function deleteSheet(t, onDeleted) {
  const count = state.sessions.filter((r) => r.talentId === t.id).length;
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S489', { talent: t.name })),
    el('p', {}, text('S490', { talent: t.name, count })),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        await removeTalent(t.id);
        closeSheet({ instant: true });
        onDeleted();
      },
    }, raw('L217')),
    t.role === 'active' ? el('button', {
      type: 'button',
      class: 'btn btn-outline',
      onclick: async (e) => {
        e.currentTarget.disabled = true;
        await applyUpdates({ talents: [roleChange(talentById(t.id), 'dormant').talent] });
        closeSheet({ instant: true });
        app.refresh({ force: true });
      },
    }, raw('L47')) : null,
    cancelButton(),
  ].filter(Boolean));
}

/** The anchor of a day type for a Settings cell or a Talents row: name, Off (S380 / S381) or null. */
export function anchorText(t, type) {
  const s = settingFor(t, type);
  if (s && s.kind === 'off') return text(type === 'weekend' ? 'S380' : 'S381');
  return settingName(state, s, (name) => text('L188', { talent: name }, 1));
}

// ---- Talent page (5.8) ----

function rankLabelOf(t) {
  return t.rank === 'S' && t.stars ? text('S277', { count: t.stars }) : text('L48', { rank: t.rank });
}

const START_MARK = '<polyline points="2,20 10,15 16,15 24,3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>';

/**
 * The target card (5.8 item 2): the start and a small rising line, today's target big with its
 * unit, the preview ● ○ → {value}; the focus under it with ✎ (or —).
 */
function targetCard(t, onFocus, action = null) {
  const value = shownTarget(t);
  const start = t.start ?? t.estimate;
  const mark = svg(START_MARK, '0 0 26 22');
  mark.classList.add('start-mark');
  mark.setAttribute('aria-hidden', 'true');
  const warn = easesTomorrow(state, t, new Date());
  let preview = null;
  if (t.target !== null && t.target !== undefined && t.target !== t.goal && t.step && !t.needsSetup && t.start !== null && t.start !== undefined) {
    const one = (t.passStreak || 0) >= 1;
    preview = el('span', { class: 'tc-next muted small num' },
      el('span', { 'aria-hidden': 'true' }, one ? '●' : '○', ' ○'), ' ', text('S421', { value: fmtValue(t, stepToward(t, t.target)) }));
  }
  return el('div', { class: 'card target-card' },
    el('div', { class: 'tc-row' },
      start !== null && start !== undefined ? el('span', { class: 'tc-start muted small num' }, fmtNumber(start, t.wholeNumbers), mark) : el('span'),
      el('span', { class: 'tc-big num' },
        el('span', { class: warn ? 'inv-value' : '' }, value !== null && value !== undefined ? fmtNumber(value, t.wholeNumbers) : '—'),
        t.unit ? el('span', { class: 'tc-unit muted' }, ` ${t.unit}`) : null),
      preview || el('span')),
    el('button', { type: 'button', class: 'tc-focus', onclick: onFocus },
      el('span', { class: t.focus ? '' : 'muted' }, t.focus || '—'),
      el('span', { class: 'muted', 'aria-hidden': 'true' }, '✎')),
    action);
}

/**
 * The target card of a Count talent (5.8 item 2, 6.26): the times so far / goal (S651), S652 under
 * it, the focus with ✎, and Practice now.
 */
function countCard(t, onFocus, action = null) {
  return el('div', { class: 'card target-card count-card' },
    countTarget(t),
    el('p', { class: 'muted small num' }, nextLine(t)),
    el('button', { type: 'button', class: 'tc-focus', onclick: onFocus },
      el('span', { class: t.focus ? '' : 'muted' }, t.focus || '—'),
      el('span', { class: 'muted', 'aria-hidden': 'true' }, '✎')),
    action);
}

/**
 * The Goal sheet of a Count talent (5.8 item 9): the number and the six ranks of 5.6.3, Save.
 * Ranks already reached keep their numbers; the goal is at least the count + 1 (6.26).
 */
function goalSheet(t, onDone) {
  const picker = goalPicker({
    goal: t.goal, min: minGoal(t), talent: t, months: false,
  });
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L296')[0]),
    picker.node,
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async () => {
        const latest = talentById(t.id);
        const v = Math.max(minGoal(latest), picker.value());
        await saveTalent(regoal(latest, v));
        addMetric({ type: 'stepEdit', at: Date.now(), talentId: t.id });
        closeSheet();
        onDone();
      },
    }, raw('L21')),
    cancelButton(),
  ]);
}

/** Has the talent any record yet (its kind is set from then on, 6.26)? */
const hasPracticed = (t) => state.sessions.some((r) => r.talentId === t.id);

/** The Records card (5.8 item 5): Needs work, Challenges, Fixed, Log - one tap opens Records. */
function recordsCard(t) {
  const L128 = raw('L128');
  const cell = (n, label) => el('span', { class: 'rc-cell' }, el('span', { class: 'rc-num num' }, String(n)), el('span', { class: 'rc-label muted small' }, label));
  return el('button', { type: 'button', class: `card records-card${isCount(t) ? ' rc-three' : ''}`, onclick: () => app.records(t.id) },
    cell((t.needsWork || []).length, L128[8]),
    // A Count talent has no challenges (6.26).
    isCount(t) ? null : cell(oldTrials(t.id).length + challengeRecords(t.id).length, L128[9]),
    cell((t.fixed || []).length, L128[10]),
    cell(logRecords(t.id).length, L128[11]));
}

/** A Settings cell (5.8 item 7): a small title, the value under it; tap to change. */
function settingCell(label, value, onClick, { wide = false, third = false } = {}) {
  return el('button', { type: 'button', class: `set-cell${wide ? ' set-wide' : ''}${third ? ' set-third' : ''}`, onclick: onClick },
    el('span', { class: 'set-label muted small' }, label),
    el('span', { class: 'set-value' }, value || '—'));
}

/**
 * Target & step across the row (5.8 item 7): › at the top right; Start (big value, gray unit),
 * → in the middle, Goal; a thin line; Each step (big +step, unit). No sentence.
 */
function targetStepCell(t) {
  const L132 = raw('L132');
  const unit = t.unit ? el('span', { class: 'muted small' }, ` ${t.unit}`) : null;
  const start = t.start ?? t.estimate;
  const big = (v) => el('span', { class: 'ts-big num' }, v === null || v === undefined ? '—' : fmtNumber(v, t.wholeNumbers));
  const col = (label, ...value) => el('span', { class: 'ts-col' },
    el('span', { class: 'set-label muted small' }, label),
    el('span', { class: 'ts-value' }, ...value));
  const step = t.step ? `${dirOf(t) < 0 ? '−' : '+'}${fmtNumber(t.step, t.wholeNumbers)}` : '—';
  return el('button', { type: 'button', class: 'set-cell set-wide ts-cell', onclick: () => app.targetStep(t.id) },
    el('span', { class: 'ts-head' },
      el('span', { class: 'set-label muted small' }, raw('L128')[1]),
      el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')),
    el('span', { class: 'ts-row' },
      col(L132[1], big(start), unit && unit.cloneNode(true)),
      el('span', { class: 'ts-arrow muted', 'aria-hidden': 'true' }, '→'),
      col(L132[2], big(t.goal), unit && unit.cloneNode(true)),
      el('span', { class: 'ts-rule', 'aria-hidden': 'true' }),
      col(raw('L227'), el('span', { class: 'ts-big num' }, step), unit && unit.cloneNode(true))));
}

/**
 * Goal across the row of a Count talent (5.8 item 9): › at the top right; the goal big, "times"
 * in gray. Opens the Goal sheet.
 */
function countGoalCell(t, rerender) {
  return el('button', { type: 'button', class: 'set-cell set-wide ts-cell', onclick: () => goalSheet(t, rerender) },
    el('span', { class: 'ts-head' },
      el('span', { class: 'set-label muted small' }, raw('L296')[0]),
      el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')),
    el('span', { class: 'ts-value' },
      el('span', { class: 'ts-big num' }, fmtNumber(t.goal, true)),
      el('span', { class: 'muted small' }, ` ${raw('L293')}`)));
}

/**
 * Grows by (5.8 item 9): Measured or Count. Before the first practice it opens the Grows by panel
 * (5.8.6); once practiced it is gray and says S657.
 */
function growsByCell(t, rerender) {
  const practiced = hasPracticed(t);
  return el('button', {
    type: 'button',
    class: `set-cell set-third${practiced ? ' set-off' : ''}`,
    'aria-disabled': practiced ? 'true' : undefined,
    onclick: practiced ? () => explain(text('S657')) : () => growsBySheet(t, rerender),
  },
  el('span', { class: 'set-label muted small' }, raw('L296')[1]),
  el('span', { class: 'set-value' }, raw('L292')[isCount(t) ? 1 : 0]));
}

/**
 * The Grows by panel (5.8.6). Page 1: the two kinds, the current one picked; Next (Done when it is
 * the same kind). Measured -> Count: page 2 is the goal of 5.6.3 (60 by default), Save switches.
 * Count -> Measured: page 5 of Add talent, full screen. Cancel changes nothing.
 */
export function openGrowsBy(talentId) {
  const t = talentById(talentId);
  if (t) growsBySheet(t, () => app.refresh());
}

function growsBySheet(t, rerender) {
  const box = el('div', { class: 'stack' });
  const pageOne = () => {
    const now = isCount(t) ? 'count' : 'measured';
    const go = el('button', { type: 'button', class: 'btn btn-primary btn-main' }, raw('L02'));
    const cards = kindCards(now, (k) => { go.textContent = k === now ? raw('L02') : raw('L87'); });
    go.addEventListener('click', () => {
      const k = cards.value();
      if (k === now) closeSheet();
      else if (k === 'count') pageGoal();
      else {
        closeSheet({ instant: true });
        app.toMeasured(t.id);
      }
    });
    box.replaceChildren(el('h2', { class: 'sheet-title' }, text('S642')), cards.node, go, cancelButton());
  };
  const pageGoal = () => {
    const picker = goalPicker({ goal: CONFIG.count.defaultGoal });
    box.replaceChildren(
      el('div', { class: 'sheet-top' }, backButton(pageOne)),
      el('h2', { class: 'sheet-title' }, text('S648')),
      picker.node,
      el('button', {
        type: 'button',
        class: 'btn btn-primary btn-main',
        onclick: async () => {
          const latest = talentById(t.id);
          await saveTalent({
            ...latest, ...countFields(picker.value()), findStart: null, needsSetup: false,
          });
          addMetric({ type: 'stepEdit', at: Date.now(), talentId: t.id });
          closeSheet();
          rerender();
        },
      }, raw('L21')),
      cancelButton());
  };
  pageOne();
  openSheet([box]);
}

function roleValue(t) {
  if (t.role === 'dormant') return raw('L47');
  if (t.rank === 'S') return text('S384');
  return raw('L166');
}

export function renderTalent(root, talentId, { openChecks = false } = {}) {
  const t = talentById(talentId);
  if (!t) {
    app.back();
    return;
  }
  if (t.role === 'mastered') {
    renderMastered(root, talentId);
    return;
  }
  const L127 = raw('L127');
  const L128 = raw('L128');
  const rerender = () => app.refresh();

  const editFocus = () => textSheet({
    title: L128[0],
    value: t.focus,
    maxlength: 80,
    onSave: async (v) => {
      await saveTalent({ ...talentById(t.id), focus: v });
      addMetric({ type: 'focusEdit', at: Date.now(), talentId: t.id });
      rerender();
    },
  });

  // Challenge entry (same as the Today card), and the plateau note once (5.8 item 3).
  const top = [];
  const entry = challengeEntry(state, t, new Date());
  if (entry) {
    top.push(entry.ready
      ? el('button', { type: 'button', class: 'hint hint-tap', onclick: () => app.challenge(t.id) },
        el('span', { class: 'hint-lines' }, el('span', {}, entry.rank === STAR ? text('S211') : text('S144', { rank: entry.rank, value: fmtValue(t, entry.value) })), el('span', { class: 'muted small' }, text(anyTimeChallenge(t) ? 'S501' : 'S145'))),
        el('span', { class: 'chev muted' }, '›'))
      : el('div', { class: 'hint' }, el('span', { class: 'hint-lines' }, el('span', {}, text('S146', { rank: entry.rank === STAR ? 'S' : entry.rank, value: fmtValue(t, entry.value) })))));
  }
  if (t.plateau && t.plateau.active && !t.plateau.noteShown) {
    top.push(el('p', { class: 'muted small' }, text('S225', { step: fmtStep(t, t.step, dirOf(t)) })));
    saveTalent({ ...t, plateau: { ...t.plateau, noteShown: true } });
  }

  // The journey (5.8 item 4).
  const shown = shownRankValues(t);
  const journey = el('section', { class: 'group' },
    el('h2', { class: 'group-title' }, L127[0]),
    el('div', { class: 'card journey-card' },
      journeyChart(t),
      shown ? el('p', { class: 'muted small num journey-values' }, rankValueLine(t, shown.values)) : null,
      weeklyBars(t)),
    shown && shown.estimated ? el('p', { class: 'group-note muted small' }, text('S337')) : null);

  // The check file (5.8 item 8, 7.16): last 10 times, squares and a label.
  const checks = checkRows(t, () => checksSheet(t, rerender));
  if (checks.length < 3) {
    checks.push(el('button', { type: 'button', class: 'row row-tap', onclick: () => checksSheet(t, rerender) },
      el('span', { class: 'row-label' }, raw('L130'))));
  }

  // Settings (5.8 item 9): Mon–Fri and Sat–Sun; Target & step (Count: Goal) across the whole row;
  // Part, Role and Grows by in thirds.
  const settings = el('div', { class: 'set-grid' },
    settingCell(L128[2], anchorText(t, 'weekday'), () => anchorSheet(t, rerender, { type: 'weekday' })),
    settingCell(L128[3], anchorText(t, 'weekend'), () => anchorSheet(t, rerender, { type: 'weekend' })),
    isCount(t) ? countGoalCell(t, rerender)
      : (t.needsSetup ? settingCell(raw('L105'), null, () => app.setup(t.id), { wide: true }) : targetStepCell(t)),
    settingCell(L128[4], t.dimension ? dimLabel(t.dimension) : null, () => dimensionSheet(t, rerender), { third: true }),
    settingCell(L128[5], roleValue(t), () => roleSheet(t, (o) => {
      if (o && o.soft) app.refresh();
      else rerender();
    }), { third: true }),
    growsByCell(t, rerender));

  // Talent (5.8 item 8).
  const talentRows = [
    navRow(raw('L18'), null, () => renameSheet(t, rerender)),
    navRow(L128[6], t.identity || null, () => textSheet({
      title: L128[6],
      value: t.identity || '',
      maxlength: 60,
      onSave: async (v) => {
        await saveTalent({ ...talentById(t.id), identity: v });
        rerender();
      },
    })),
    navRow(L128[7], t.quickPlan || null, () => textSheet({
      title: L128[7],
      value: t.quickPlan || '',
      maxlength: 80,
      help: text('S397'),
      onSave: async (v) => {
        await saveTalent({ ...talentById(t.id), quickPlan: v });
        rerender();
      },
    })),
    t.role === 'dormant' ? el('button', {
      type: 'button',
      class: 'row row-tap',
      onclick: () => {
        if (!roleAllowed(state, t.id, 'active')) {
          showNote(text('S379', { dimension: dimLabel(t.dimension) }));
          return;
        }
        changeRole(talentById(t.id), 'active', rerender);
      },
    }, el('span', { class: 'row-label' }, raw('L19'))) : null,
    navRow(L128[13], null, () => deleteSheet(talentById(t.id), () => app.tab('talents'))),
  ];

  const sub = [t.dimension ? dimLabel(t.dimension) : null, rankLabelOf(t)].filter(Boolean).join(' · ');
  const onBreak = Boolean(breakToday(state.player, new Date())); // Take a break (5.1.12): S568
  // Active talents only; gray on a break (S568).
  let practiceButton = null;
  if (t.role === 'active') {
    practiceButton = onBreak ? el('button', {
      type: 'button', class: 'btn btn-primary btn-main btn-off tc-practice', 'aria-disabled': 'true', onclick: () => explain(text('S568')),
    }, raw('L230')) : el('button', { type: 'button', class: 'btn btn-primary btn-main tc-practice', onclick: () => practiceNow(t.id) }, raw('L230'));
  }
  mount(root, el('section', { class: 'page fade-in talent-page' },
    pageTop(raw('L81')[1]),
    el('div', { class: 'page-head' }, el('h1', { class: 'page-title' }, t.name), el('p', { class: 'muted small' }, sub)),
    // Practice now (5.8 items 2, 11): the full-width button at the bottom of the target card.
    t.needsSetup ? null : (isCount(t) ? countCard(t, editFocus, practiceButton) : targetCard(t, editFocus, practiceButton)),
    ...top,
    t.role === 'active' ? stageCard(t) : null,
    journey,
    pastCard(t),
    el('section', { class: 'group' }, el('h2', { class: 'group-title' }, L127[1]), recordsCard(t)),
    group(el('span', {}, L127[2], el('span', { class: 'muted' }, ` ${raw('L256')}`)), checks),
    el('section', { class: 'group' }, el('h2', { class: 'group-title' }, L127[3]), settings),
    group(L127[4], talentRows),
  ));
  if (openChecks) checksSheet(t, rerender);
}

// ---- Target & step (5.8.2) ----

export function renderTargetStep(root, talentId) {
  const t = talentById(talentId);
  if (!t) {
    app.back();
    return;
  }
  const L132 = raw('L132');
  const measured = hasRankValues(t);
  const f = {
    unit: t.unit || '',
    start: t.start ?? t.estimate,
    goal: t.goal,
    wholeNumbers: t.wholeNumbers !== false,
    units: null,
  };
  if (t.step) f.units = Math.round(t.step / valueUnit(f.wholeNumbers));
  const unit = textInput(f.unit, { maxlength: 20, autocapitalize: 'none' });
  const start = numberInput(f.start === null ? '' : f.start, { whole: f.wholeNumbers });
  const goal = numberInput(f.goal === null ? '' : f.goal, { whole: f.wholeNumbers });
  const save = el('button', { type: 'button', class: 'btn-text save-top' }, raw('L21'));
  const input = () => ({
    start: roundValue(f.wholeNumbers, f.start), goal: roundValue(f.wholeNumbers, f.goal), wholeNumbers: f.wholeNumbers,
  });
  // Before Find your start nothing is reached: the values are only shown, from the start.
  const asE = { ...t, rank: 'E', rankValues: null };
  const values = (step) => redistribute(measured ? t : asE, { ...input(), step });
  const block = stepBlock({
    get: () => ({
      now: f.start, goal: f.goal, wholeNumbers: f.wholeNumbers, unit: f.unit, units: f.units,
    }),
    onUnits: (u) => { f.units = u; },
    limit: () => stepLimit(measured ? t : asE, input()),
    result: (step, n, tt) => {
      const v = values(step);
      const fv = (x) => fmtNumber(x, tt.wholeNumbers);
      return [
        el('p', { class: 'num' }, text('S221', { n })),
        el('p', { class: 'muted small' }, text('S222')),
        el('p', { class: 'muted small num' }, text('S223', {
          e: fv(v.E), d: fv(v.D), c: fv(v.C), b: fv(v.B), a: fv(v.A), s: fv(v.S),
        })),
      ];
    },
  });
  const paint = () => {
    block.paint();
    save.disabled = !block.ok();
  };
  unit.addEventListener('input', () => { f.unit = unit.value.trim(); paint(); });
  start.addEventListener('input', () => { f.start = parseNumber(start.value); paint(); });
  goal.addEventListener('input', () => { f.goal = parseNumber(goal.value); paint(); });
  block.node.addEventListener('input', () => { save.disabled = !block.ok(); });
  const whole = toggle(f.wholeNumbers, (on) => { f.wholeNumbers = on; f.units = null; setWhole(start, on); setWhole(goal, on); paint(); }, raw('L138'));
  save.addEventListener('click', async () => {
    if (save.disabled || !block.ok()) return;
    const step = block.step();
    if (!step) return;
    save.disabled = true;
    const cur = talentById(t.id);
    const { start: s, goal: g } = input();
    const dir = g >= s ? 1 : -1;
    let target = cur.target;
    if (target !== null && target !== undefined) {
      // Not worse than the new start, not past the new goal (5.8.2).
      target = roundValue(f.wholeNumbers, target);
      if (dir * (target - s) < 0) target = s;
      if (dir * (target - g) > 0) target = g;
    }
    await saveTalent({
      ...cur,
      unit: f.unit,
      wholeNumbers: f.wholeNumbers,
      start: measured ? s : cur.start,
      estimate: measured ? cur.estimate : s,
      goal: g,
      step,
      target: measured ? target : cur.target,
      rankValues: measured ? values(step) : cur.rankValues,
    });
    addMetric({ type: 'stepEdit', at: Date.now(), talentId: t.id });
    app.back();
  });
  paint();
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top page-top-split' }, backButton(() => app.back()), save),
    el('h1', { class: 'page-title' }, raw('L128')[1]),
    el('div', { class: 'triple' }, field(L132[0], unit), field(L132[1], start), field(L132[2], goal)),
    el('label', { class: 'row row-plain' }, el('span', { class: 'row-label' }, raw('L138')), whole),
    block.node));
}

/** Checks: 3 text boxes and Save (spec 5.8 item 4). */
function checksSheet(t, onSaved) {
  const current = (t.checks || []).slice();
  const inputs = [0, 1, 2].map((i) => textInput(current[i] || '', { maxlength: 80 }));
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L127')[2]),
    ...inputs,
    el('button', {
      type: 'button',
      class: 'btn btn-primary',
      onclick: async () => {
        const checks = inputs.map((i) => i.value.trim()).filter(Boolean);
        const cur = talentById(t.id);
        const changed = checks.join('|') !== (cur.checks || []).join('|');
        // A check changed during a plateau (TI05 Fresh Eyes).
        const plateau = changed && cur.plateau && cur.plateau.active ? { ...cur.plateau, checkChanged: true } : cur.plateau;
        await saveTalent({ ...cur, checks, plateau });
        closeSheet();
        onSaved();
      },
    }, raw('L21')),
    cancelButton(),
  ]);
}

// ---- Records (5.8.1) ----

function resultWord(r) {
  return raw(r.result === 'passed' ? 'L111' : 'L112');
}

/** "{value} · {result}" of a log entry, with Easy / Hard after the result. */
function logValue(t, r) {
  let result;
  if (r.kind === 'quick') result = raw('L101');
  else if (r.kind === 'findStart') result = raw('L172');
  else if (isCount(t)) result = raw('L02'); // a Count talent's Done (6.26)
  else result = resultWord(r);
  const L173 = raw('L173');
  if (r.feel === 'easy') result += ` · ${L173[0]}`;
  if (r.feel === 'hard') result += ` · ${L173[2]}`;
  return isNum(r.value) ? `${fmtValue(t, r.value)} · ${result}` : result;
}

function logRow(t, r) {
  return el('div', { class: 'row row-log' },
    el('span', { class: 'row-main' },
      el('span', { class: 'row-label num' }, monthDay(new Date(recordAt(r)))),
      r.note ? el('span', { class: 'row-sub muted small' }, r.note) : null),
    el('span', { class: 'row-value muted small num' }, logValue(t, r)));
}

/** Records page (5.8.1): Needs work, Challenges, Fixed, Practice log, Old recordings. */
export function renderRecords(root, talentId) {
  const t = talentById(talentId);
  if (!t) {
    app.back();
    return;
  }
  const L128 = raw('L128');
  const L185 = raw('L185');
  const rerender = () => app.refresh();
  const save = (patch) => saveTalent({ ...talentById(t.id), ...patch });
  const list = (t.needsWork || []).slice().sort((a, b) => a.createdAt - b.createdAt);

  const rename = (item) => textSheet({
    title: raw('L18'),
    value: item.text,
    onSave: async (v) => {
      await save({ needsWork: talentById(t.id).needsWork.map((x) => (x.id === item.id ? { ...x, text: v } : x)) });
      rerender();
    },
  });
  // A deleted row folds away and the rows below move up (3.3, 200 ms).
  const rowOf = new Map();
  const remove = async (item) => {
    await save({ needsWork: talentById(t.id).needsWork.filter((x) => x.id !== item.id) });
    await foldAway(rowOf.get(item.id));
    rerender();
  };
  const options = (item) => openSheet([
    el('p', { class: 'muted' }, item.text),
    el('button', { type: 'button', class: 'btn', onclick: () => rename(item) }, raw('L18')),
    el('button', { type: 'button', class: 'btn', onclick: () => { closeSheet(); remove(item); } }, raw('L16')),
    cancelButton(),
  ]);

  const nwRows = list.map((item) => {
    const fixedBtn = el('button', { type: 'button', class: 'btn-small' }, raw('L129'));
    const content = el('div', { class: 'row' }, el('span', { class: 'row-label' }, item.text), fixedBtn);
    const sw = swipeRow(content, [
      { label: raw('L18'), onClick: () => { sw.close(); rename(item); } },
      { label: raw('L16'), onClick: () => remove(item) },
    ]);
    fixedBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      // Slides out to the right; the rows below move up (spec 3.3).
      const cur = talentById(t.id);
      await Promise.all([save({
        needsWork: cur.needsWork.filter((x) => x.id !== item.id),
        fixed: [...(cur.fixed || []), { text: item.text, createdAt: item.createdAt, fixedAt: dateKey(new Date()), recheck: 'pending' }],
      }), foldAway(sw.node, { right: true })]);
      rerender();
    });
    onLongPress(content, () => options(item));
    rowOf.set(item.id, sw.node);
    return sw.node;
  });
  nwRows.push(el('button', {
    type: 'button',
    class: 'row row-tap',
    onclick: () => textSheet({
      title: raw('L99'),
      help: text('S327'),
      onSave: async (v) => {
        const cur = talentById(t.id);
        await save({ needsWork: [...(cur.needsWork || []), { id: newId(), text: v, createdAt: Date.now() }] });
        rerender();
      },
    }),
  }, el('span', { class: 'row-label' }, raw('L130'))));

  // Challenges: newest first, read only.
  const challenges = [
    ...oldTrials(t.id).map((r) => ({ at: r.at || 0, line: text('S283', { date: fmtDateKey(r.date), value: fmtValue(t, r.value) }) })),
    ...challengeRecords(t.id).map((r) => ({
      at: r.at,
      line: r.kind === 'checkpoint'
        ? text('S287', { talent: t.name, value: fmtValue(t, r.value), result: resultWord(r) })
        : text('S220', {
          date: monthDay(new Date(r.at)), rank: r.star ? 'S ★' : r.challengeRank, value: fmtValue(t, r.value), result: resultWord(r),
        }),
    })),
  ].sort((a, b) => b.at - a.at).map((x) => el('div', { class: 'row' }, el('span', { class: 'row-label num small' }, x.line)));

  // Fixed: newest first; long-press to delete.
  const fixed = (t.fixed || []).map((f, i) => {
    const row = el('div', { class: 'row' }, el('span', { class: 'row-label' }, f.text), el('span', { class: 'row-value muted small num' }, f.fixedAt ? fmtDateKey(f.fixedAt) : ''));
    onLongPress(row, () => openSheet([
      el('p', { class: 'muted' }, f.text),
      confirmDeleteButton(async () => {
        const cur = talentById(t.id);
        await saveTalent({ ...cur, fixed: (cur.fixed || []).filter((x, j) => j !== i) });
        closeSheet();
        rerender();
      }),
      cancelButton(),
    ]));
    return row;
  }).reverse();

  // Practice log: the last 3 and All {n} entries.
  const log = logRecords(t.id);
  const logRows = log.slice(0, 3).map((r) => logRow(t, r));
  if (log.length) logRows.push(navRow(text('L185', { n: log.length }, 1), null, () => app.talentPage(t.id, 'log')));

  const media = oldRecordings(t.id);
  mount(root, el('section', { class: 'page fade-in' },
    pageTop(t.name),
    el('p', { class: 'muted small' }, t.name),
    el('h1', { class: 'page-title' }, raw('L127')[1]),
    el('p', { class: 'muted small' }, text('S218')),
    // First time a row that swipes is on screen: S517 above its group (3.1).
    list.length && pickHint('records', ['S517']) ? hintLine('S517') : null,
    group(text('S141', { count: list.length }), nwRows, { note: text('S219') }),
    // A Count talent has no challenges (6.26).
    isCount(t) ? null : group(`${L128[9]} · ${challenges.length}`, challenges),
    group(`${L128[10]} · ${fixed.length}`, fixed),
    group(`${L185[0]} · ${log.length}`, logRows),
    // Checks moved out by a kept K12 experiment (7.16): Retired checks.
    (t.retiredChecks || []).length ? group(raw('L259'), t.retiredChecks.map((c) => el('div', { class: 'row' }, el('span', { class: 'row-label' }, c)))) : null,
    media.length ? group(null, [navRow(L128[12], String(media.length), () => app.talentPage(t.id, 'recordings'))]) : null));
}

/** All log entries, or the old recordings (5.8.1). */
export function renderTalentPage(root, talentId, which) {
  const t = talentById(talentId);
  if (!t) {
    app.back();
    return;
  }
  const rerender = () => app.refresh();
  let title;
  let body;
  if (which === 'log') {
    const log = logRecords(t.id);
    title = `${raw('L185')[0]} · ${log.length}`;
    body = [group(null, log.map((r) => logRow(t, r)))];
  } else {
    title = raw('L128')[12];
    const rows = oldRecordings(t.id).slice().reverse().map((m) => el('div', { class: 'row row-media' },
      el('span', { class: 'row-label small muted num' }, monthDay(new Date(m.createdAt))),
      mediaNode(m),
      confirmDeleteButton(async () => {
        await deleteMedia(m.id);
        rerender();
      }, 'btn-small')));
    body = [el('p', { class: 'muted small' }, text('S224')), group(null, rows)];
  }
  mount(root, el('section', { class: 'page fade-in' }, pageTop(t.name), el('h1', { class: 'page-title' }, title), ...body));
}

/** An old recording: audio with the system player, a photo, or text. */
function mediaNode(m) {
  if (m.media === 'text') return el('p', { class: 'media-text' }, m.text || '');
  if (!m.blob) return null;
  const url = URL.createObjectURL(m.blob);
  if (m.media === 'photo') return el('img', { class: 'media-photo', alt: '', src: url });
  return el('audio', { controls: true, preload: 'none', src: url });
}
