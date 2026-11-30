// Bottom sheets shared by several screens: move a practice day, practice days, rename.

import { el } from '../dom.js';
import { text, raw } from '../text.js';
import { CONFIG } from '../config.js';
import {
  DAY, dayLabel, fromDateKey, isoWeekday, monthDay, weekKey, weekdayLabel,
} from '../time.js';
import {
  state, saveSlot, deleteSlot, applyUpdates, newId,
} from '../store.js';
import { instancesForWeek, rescheduleDays, movedSlot } from '../model/schedule.js';
import {
  openSheet, closeSheet, segmented, field, textInput, confirmDeleteButton, showNote,
} from './widgets.js';

/**
 * Move one instance to another day of this week, this time only (spec 6.10): Tomorrow, then
 * Wed ... Sun with their dates. On Sunday only S320. onMoved() runs after the S321 note.
 */
export function rescheduleSheet(inst, onMoved) {
  const now = new Date();
  const days = rescheduleDays(now);
  const rows = days.map((day, i) => {
    const d = fromDateKey(day);
    return el('button', {
      type: 'button',
      class: 'row row-tap',
      onclick: async () => {
        await saveSlot(movedSlot(inst, day));
        closeSheet();
        showNote(text('S321', { day: dayLabel(d, new Date()) }));
        onMoved();
      },
    },
    el('span', { class: 'row-label' }, i === 0 ? raw('L55')[1] : weekdayLabel(isoWeekday(d))),
    el('span', { class: 'row-value muted num' }, monthDay(d)));
  });
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L07')),
    el('p', { class: 'muted small' }, text('S193')),
    rows.length ? el('div', { class: 'group-card' }, rows) : el('p', {}, text('S320')),
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ]);
}

export function weekdayOptions() {
  return [1, 2, 3, 4, 5, 6, 7].map((d) => ({ value: d, label: raw('L55')[d + 2] }));
}

/** This week's practice days would go over 5 in the first 4 weeks (S52, spec 5.6 page 5). */
export function overWeeklyLimit(extraDays) {
  const early = Date.now() - state.player.firstOpenedAt < CONFIG.slots.warnWeeks * 7 * DAY;
  if (!early) return false;
  const existing = instancesForWeek(weekKey(new Date()), state).length;
  return existing + extraDays > CONFIG.slots.weeklyWarnLimit;
}

/**
 * Days (several) and anchor, no time: Add talent page 5 and "+ Add days".
 * Returns { node, days(), anchor(), build(talentId, now) }.
 */
export function slotFields({
  days = [], anchor = '', anchorLabel = raw('L139'), withHelp = true,
} = {}) {
  const warn = el('p', { class: 'muted small', hidden: true }, text('S52'));
  const daySeg = segmented(weekdayOptions(), days, (v) => { warn.hidden = !overWeeklyLimit(v.length); }, { multi: true });
  const anchorInput = textInput(anchor, { maxlength: 40 });
  warn.hidden = !overWeeklyLimit(days.length);
  const node = el('div', { class: 'stack' },
    daySeg.node,
    warn,
    field(anchorLabel, anchorInput, withHelp ? el('p', { class: 'help muted small' }, text('S123')) : null));
  return {
    node,
    days: () => daySeg.value.slice().sort(),
    anchor: () => anchorInput.value.trim(),
    build: (talentId, now) => daySeg.value.slice().sort().map((weekday) => ({
      id: newId(),
      talentId,
      weekday,
      anchor: anchorInput.value.trim(),
      createdAt: now,
      overrides: {},
      schema: 7,
    })),
  };
}

/** Slots of a talent grouped by anchor ("Mon, Wed · after dinner"). */
export function slotGroups(talentId) {
  const groups = new Map();
  for (const s of state.slots.filter((x) => x.talentId === talentId)) {
    const key = s.anchor || '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  return [...groups.values()].map((slots) => slots.sort((a, b) => a.weekday - b.weekday));
}

/** Edit a group of slots for good (days, anchor) or delete them (spec 5.8 item 6, 6.11). */
export function slotGroupSheet(slots, onSaved) {
  const L62 = raw('L62');
  const first = slots[0];
  const form = slotFields({
    days: slots.map((s) => s.weekday), anchor: first.anchor || '', anchorLabel: L62[1], withHelp: false,
  });
  const save = el('button', {
    type: 'button',
    class: 'btn btn-primary',
    onclick: async () => {
      const days = form.days();
      if (!days.length) return;
      save.disabled = true;
      const now = Date.now();
      const keep = slots.filter((s) => days.includes(s.weekday));
      const drop = slots.filter((s) => !days.includes(s.weekday));
      const added = days.filter((d) => !slots.some((s) => s.weekday === d));
      const changed = keep.map((s) => ({ ...s, anchor: form.anchor() }));
      const fresh = form.build(first.talentId, now).filter((s) => added.includes(s.weekday));
      await applyUpdates({ slots: [...changed, ...fresh] });
      for (const s of drop) await deleteSlot(s.id); // eslint-disable-line no-await-in-loop
      closeSheet();
      onSaved();
    },
  }, raw('L21'));
  const del = confirmDeleteButton(async () => {
    for (const s of slots) await deleteSlot(s.id); // eslint-disable-line no-await-in-loop
    closeSheet();
    onSaved();
  });
  openSheet([
    field(L62[0], form.node),
    save,
    del,
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ]);
}

/** "+ Add days" (spec 5.8 item 6): the same fields. Dormant talents can get days too. */
export function addSlotsSheet(talent, onSaved) {
  const L62 = raw('L62');
  const form = slotFields({ anchorLabel: L62[1] });
  const save = el('button', {
    type: 'button',
    class: 'btn btn-primary',
    onclick: async () => {
      const slots = form.build(talent.id, Date.now());
      if (!slots.length) return;
      save.disabled = true;
      await applyUpdates({ slots });
      closeSheet();
      onSaved();
    },
  }, raw('L21'));
  openSheet([
    field(L62[0], form.node),
    save,
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ]);
}

/** One line of text (Rename, Focus, Needs work): input, Save, Cancel. */
export function textSheet({
  title, value = '', maxlength = 120, help = null, onSave,
}) {
  const input = textInput(value, { maxlength });
  const save = el('button', {
    type: 'button',
    class: 'btn btn-primary',
    onclick: async () => {
      const v = input.value.trim();
      if (!v) {
        input.focus();
        return;
      }
      save.disabled = true;
      await onSave(v);
      closeSheet();
    },
  }, raw('L21'));
  openSheet([
    title ? el('h2', { class: 'sheet-title' }, title) : null,
    input,
    help ? el('p', { class: 'muted small' }, help) : null,
    save,
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ].filter(Boolean));
  setTimeout(() => input.focus(), 50);
}
