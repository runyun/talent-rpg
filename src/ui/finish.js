// Saving a practice and the finish screen (spec 5.3.2, 6.5, 6.17).
// The practice is saved first; the finish screen only shows what happened.
// About 2 s later (or on a tap) Today comes back with "Saved · Undo" for 3 s.

import { el, mount, svg } from '../dom.js';
import { text, raw } from '../text.js';
import { CONFIG } from '../config.js';
import { fmtNumber, fmtValue } from '../format.js';
import { DAY, dayLabel, dayType } from '../time.js';
import {
  state, talentById, newId, commitRecord, undoRecord, updateOpenMetric,
} from '../store.js';
import { finishRecord } from '../model/record.js';
import { dimLabel } from '../model/dims.js';
import { settingFor, settingName } from '../model/anchors.js';
import { congratsBlock, companionsOn } from './companions.js';
import { effectSvg } from './effects.js';
import { dimIcon, dimRing } from './icons.js';
import { showNote, hideNote } from './widgets.js';
import { clearExtra } from './today.js';
import { app } from './app.js';

const CHECK_ICON = '<path class="check-path" d="M5 12.5l4.5 4.5L19 7.5"/>';

/**
 * Save one practice and show the finish screen.
 * Returns false when it cannot be saved (Find your start: S243, S297).
 */
export async function completePractice({
  kind, talentId, result = null, value = null, checksMissed = [], feel = null, note = '',
}) {
  const now = new Date();
  const talent = talentById(talentId);
  if (!talent) return false;
  const out = finishRecord({
    state, id: newId(), kind, talent, result, value, checksMissed, feel, note, now,
  });
  if (out.error) return false;
  const snapshot = await commitRecord(out);
  updateOpenMetric({ practiced: true });
  clearExtra(talentId);
  app.finish({ view: out.view, snapshot, talent: out.talent });
  return true;
}

let leaveTimer = null;

function leave(snapshot) {
  clearTimeout(leaveTimer);
  leaveTimer = null;
  app.home();
  const undo = el('button', {
    type: 'button',
    class: 'note-btn',
    onclick: async () => {
      hideNote();
      await undoRecord(snapshot);
      app.refresh({ force: true });
    },
  }, raw('L116'));
  showNote(el('span', { class: 'note-row' }, el('span', {}, raw('L115')), el('span', { class: 'muted' }, ' · '), undo), CONFIG.undoMs);
}

function row(label, value, extra = null) {
  return el('div', { class: 'result-row' },
    el('span', { class: 'result-label muted small' }, label || ''),
    el('span', { class: 'result-value' }, value, extra));
}

/** "Guitar · After dinner" and the part icon (the anchor of today's day type). */
function whoLine(t, now, withAnchor = true) {
  const afterLabel = (name) => text('L188', { talent: name }, 1);
  const anchor = withAnchor ? settingName(state, settingFor(t, dayType(now)), afterLabel) : null;
  return el('p', { class: 'muted small finish-who' }, [t.name, anchor].filter(Boolean).join(' · '), ' ',
    t.dimension ? dimIcon(t.dimension, { label: true }) : null);
}

/** "96 → 100 BPM": the old value small, the new one big; one big value when it stayed. */
function targetChange(t, old, now, changed) {
  return el('p', { class: 'finish-target num' },
    changed ? el('span', { class: 'finish-old muted' }, `${fmtNumber(old, t.wholeNumbers)} → `) : null,
    el('span', { class: 'finish-new' }, fmtValue(t, now)));
}

/** S355 with the user's own numbers (5.3.2): Not yets of the last 5 that became a pass within a week. */
function notYetBecamePass(talentId, recordId) {
  const recs = state.sessions.filter((r) => r.talentId === talentId && r.kind === 'practice' && r.id !== recordId);
  const misses = recs.filter((r) => r.result === 'notYet').slice(-5);
  let x = 0;
  for (const m of misses) {
    if (recs.some((r) => r.result === 'passed' && r.at > m.at && r.at - m.at <= 7 * DAY)) x += 1;
  }
  return x;
}

/**
 * Then·Now (5.3.2): today's target of each practice from the start to now, an open dot with the
 * start on the left and a filled dot with the value now on the right.
 */
function thenNow(t) {
  if (t.start === null || t.start === undefined) return null;
  const values = [t.start];
  for (const r of state.sessions) {
    if (r.talentId === t.id && r.kind === 'practice' && typeof r.value === 'number') values.push(r.value);
  }
  values.push(t.target);
  const w = 220;
  const h = 40;
  const pad = 5;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const dir = t.goal >= t.start ? 1 : -1;
  const y = (v) => {
    const share = (v - lo) / span;
    return pad + (h - 2 * pad) * (dir > 0 ? 1 - share : share);
  };
  const x = (i) => pad + ((w - 2 * pad) * i) / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const lastI = values.length - 1;
  const art = svg(`<polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>`
    + `<circle cx="${x(0).toFixed(1)}" cy="${y(values[0]).toFixed(1)}" r="4" class="dot-open" stroke="currentColor" stroke-width="1.5"/>`
    + `<circle cx="${x(lastI).toFixed(1)}" cy="${y(values[lastI]).toFixed(1)}" r="4" fill="currentColor"/>`, `0 0 ${w} ${h}`);
  art.classList.add('then-now-art');
  art.setAttribute('aria-hidden', 'true');
  return el('div', { class: 'then-now', role: 'img', 'aria-label': `${fmtValue(t, t.start)} → ${fmtValue(t, t.target)}` },
    el('span', { class: 'muted small num' }, fmtNumber(t.start, t.wholeNumbers)),
    art,
    el('span', { class: 'small num' }, fmtValue(t, t.target)));
}

/** The part's row: its name, ↑ when the Lv went up, and the small ring; S364 for a first Lv. */
function dimensionRows(view) {
  const out = [];
  const d = view.dimension;
  if (!d) return out;
  if (d.grew) {
    out.push(row(dimLabel(d.dim), d.new > d.old ? el('span', { class: 'ring-up' }, '↑ ') : null, dimRing(d.dim, d.ring, { size: 26 })));
  }
  for (const lv of view.firstLv || []) out.push(el('p', { class: 'result-line' }, text('S364', { dimension: dimLabel(d.dim), lv })));
  if (view.slots) out.push(el('p', { class: 'result-line' }, text('S204', { dimension: dimLabel(view.slots.dimension), old: view.slots.old, new: view.slots.new })));
  return out;
}

function vaultRows(view) {
  const out = [];
  for (const line of view.vaultLines || []) {
    if (line.label) {
      out.push(row(text(line.label.key, line.label.vars), text(line.key, line.vars)));
      if (line.numbers) out.push(el('p', { class: 'muted small num' }, line.numbers.join(' · ')));
    } else {
      out.push(el('p', { class: 'result-line' }, text(line.key, line.vars)));
    }
  }
  return out;
}

export function renderFinish(root, { view, snapshot, talent }) {
  clearTimeout(leaveTimer);
  const L174 = raw('L174');
  const t = talent || talentById(view.talentId);
  const now = new Date();
  const passed = (view.kind === 'practice' && view.passed) || (view.kind === 'findStart' && view.awakened);
  const parts = [];
  const rows = [];

  if (view.kind === 'practice' && view.passed) {
    // The finish effect in use (spec 3.3; default Check) on the Passed screen only.
    parts.push(el('span', { class: 'check-icon' }, effectSvg((state.player.equipped && state.player.equipped.finishEffect) || 'check')));
    parts.push(el('p', { class: 'finish-big' }, raw('L111')));
    parts.push(whoLine(t, now));
    parts.push(targetChange(t, view.old, view.new, view.changed));
    parts.push(el('p', { class: 'muted small' }, raw('L97')));
    const line = thenNow(view.talentAfter || t);
    if (line) rows.push(line);
    if (view.newBest !== undefined) rows.push(row(L174[0], text('S352', { value: fmtValue(t, view.newBest) })));
  } else if (view.kind === 'practice') {
    parts.push(el('p', { class: 'finish-big' }, raw('L118')));
    parts.push(whoLine(t, now));
    parts.push(el('p', { class: 'finish-target num' }, el('span', { class: 'finish-new' }, fmtValue(t, view.new))));
    parts.push(el('p', { class: 'muted small' }, view.changed
      ? text('S170', { old: fmtValue(t, view.old), new: fmtValue(t, view.new) })
      : text('S171', { value: fmtValue(t, view.new) })));
    parts.push(el('p', { class: 'muted small' }, text('S177')));
    const x = notYetBecamePass(t.id, snapshot.recordId);
    parts.push(el('div', { class: 'hint' }, el('span', { class: 'hint-lines' },
      x >= 1 ? el('span', {}, text('S355', { x })) : null,
      el('span', { class: 'muted small' }, text('S356')))));
  } else if (view.kind === 'quick') {
    parts.push(el('p', { class: 'finish-big' }, raw('L176')));
    parts.push(whoLine(t, now, false));
    if (view.safeUntil) parts.push(el('p', { class: 'finish-target' }, text('S353', { day: dayLabel(view.safeUntil, now) })));
    parts.push(el('p', { class: 'muted small' }, text('S354')));
  } else if (view.kind === 'findStart' && view.awakened) {
    parts.push(el('span', { class: 'check-icon' }, svg(CHECK_ICON)));
    parts.push(el('p', { class: 'finish-big' }, raw('L111')));
    parts.push(whoLine(t, now));
    parts.push(el('p', { class: 'finish-target num' }, view.changed
      ? text('S170', { old: fmtValue(t, view.old), new: fmtValue(t, view.new) })
      : text('S171', { value: fmtValue(t, view.new) })));
  } else if (view.kind === 'findStart') {
    parts.push(el('p', { class: 'finish-big' }, raw('L172')));
    parts.push(whoLine(t, now));
    parts.push(el('p', { class: 'finish-target num' }, el('span', { class: 'finish-new' }, fmtValue(t, view.startSet.value))));
    parts.push(el('p', { class: 'muted small' }, text('S156', { n: view.startSet.n })));
    if (t.rankValues) {
      parts.push(el('div', { class: 'rank-values num' }, CONFIG.ranks.map((r) => el('span', { class: 'rank-value' },
        el('span', { class: 'rank-letter' }, r), el('span', { class: 'small muted' }, fmtNumber(t.rankValues[r], t.wholeNumbers))))));
    }
  }

  rows.push(...dimensionRows(view));
  rows.push(...vaultRows(view));
  if (view.manaGained > 0) {
    rows.push(row(L174[1], text('S176', { m: view.manaGained, n: view.manaTotal })));
    if (view.jackpotLine) rows.push(el('p', { class: 'muted small' }, text(view.jackpotLine.key, view.jackpotLine.vars)));
  }
  if (view.joined && companionsOn()) rows.push(el('p', { class: 'result-line' }, text('S135', { count: view.joined })));
  if (rows.length) parts.push(el('div', { class: 'result-rows' }, rows));

  for (const c of view.congrats || []) {
    const node = congratsBlock(c.kind, snapshot.recordId, c.vars);
    if (node) parts.push(node);
  }

  // I'm becoming: one more vote (5.3.2), on Passed and Not yet.
  if (view.kind === 'practice' && t.identity) {
    const n = state.sessions.filter((r) => r.talentId === t.id && r.kind !== 'quick').length;
    parts.push(el('p', { class: 'muted small' }, text('S357', { n, identity: t.identity })));
  }

  if (view.kind !== 'quick' && view.next !== null && view.next !== undefined) {
    parts.push(el('div', { class: 'finish-next' },
      el('p', { class: 'num' }, text('S178', { value: fmtValue(t, view.next) })),
      view.preview ? el('p', { class: 'muted small' }, text(view.preview.key, view.preview.vars)) : null));
  }

  // Auto-close off (spec 3.3, 5.10): a Done button; the screen stays until Done or a tap.
  const autoClose = !(state.settings && state.settings.finishAutoClose === false);
  const done = autoClose ? null : el('div', { class: 'full-bottom' },
    el('button', { type: 'button', class: 'btn btn-primary btn-main' }, raw('L02')));
  const screen = el('section', { class: `finish fade-in${passed ? ' inverse' : ''}` }, el('div', { class: 'finish-body' }, parts), done);
  screen.addEventListener('click', () => leave(snapshot));
  mount(root, screen);
  if (!autoClose) return;
  leaveTimer = setTimeout(function tick() {
    // Not while a text field is in use (spec 3.3).
    const a = document.activeElement;
    if (a && ['INPUT', 'TEXTAREA'].includes(a.tagName)) {
      leaveTimer = setTimeout(tick, 500);
      return;
    }
    leave(snapshot);
  }, CONFIG.finishStayMs);
}

export function stopFinish() {
  clearTimeout(leaveTimer);
  leaveTimer = null;
}
