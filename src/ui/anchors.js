// Choosing a talent's anchors: Add talent page 6 (spec 5.6) and the anchor sheet (5.8.5).
// Both work on a draft: the anchors (new ones, new order) and the talent's weekday and weekend
// settings. Nothing is saved until Save. Renaming and deleting an anchor (long press in the
// sheet) are saved at once, because they change the anchor for every talent.

import { el } from '../dom.js';
import { text, raw } from '../text.js';
import {
  state, newId, saveAnchors, deleteAnchor,
} from '../store.js';
import {
  anchorList, dropAnchor, makesLoop, settingFor, settingName,
} from '../model/anchors.js';
import {
  openSheet, closeSheet, segmented, toggle, textInput, onLongPress, confirmDeleteButton, cancelButton,
} from './widgets.js';

const afterLabel = (name) => text('L188', { talent: name }, 1);

const same = (a, b) => JSON.stringify(a || null) === JSON.stringify(b || null);

/** The setting of a choice row: { kind: 'anchor' | 'after' | 'off', ... }. */
const isChosen = (setting, choice) => Boolean(setting) && same(setting, choice);

/**
 * A draft of anchors and settings. talent: the talent being changed (null on Add talent).
 * Returns the draft with helpers.
 */
function makeDraft(talent) {
  const a = (talent && talent.anchors) || { weekday: null, weekend: 'same' };
  return {
    talentId: talent ? talent.id : null,
    anchors: state.anchors.map((x) => ({ ...x })),
    added: new Set(),
    moved: new Set(),
    weekday: a.weekday === undefined ? null : a.weekday,
    weekend: a.weekend === undefined ? 'same' : a.weekend,
    get(type) {
      if (type === 'weekend' && this.weekend === 'same') return this.weekday;
      return type === 'weekend' ? this.weekend : this.weekday;
    },
    set(type, setting) {
      if (type === 'weekday') this.weekday = setting;
      else this.weekend = setting;
    },
    /** The talent's anchors to save ('same' when the weekend equals the weekday). */
    result() {
      const weekend = this.weekend === 'same' || same(this.weekend, this.weekday) ? 'same' : this.weekend;
      return { weekday: this.weekday, weekend };
    },
    /** New and reordered anchors to save. */
    changedAnchors() {
      return this.anchors.filter((x) => this.added.has(x.id) || this.moved.has(x.id));
    },
    addAnchor(name) {
      const max = (k) => this.anchors.reduce((m, x) => Math.max(m, x[k] ?? 0), -1);
      const anchor = {
        id: newId(), name, weekdayOrder: max('weekdayOrder') + 1, weekendOrder: max('weekendOrder') + 1, inWeekday: true, inWeekend: true, createdAt: Date.now(),
      };
      this.anchors.push(anchor);
      this.added.add(anchor.id);
      return anchor;
    },
  };
}

const check = (on) => el('span', { class: 'row-value', 'aria-hidden': 'true' }, on ? '✓' : '');

/** One choice row: label, optional gray value, ✓ when chosen. */
function choiceRow(label, { on, sub = null, onTap, disabled = false, handle = null }) {
  const row = el('div', {
    class: `row row-tap anchor-row${on ? ' on' : ''}${disabled ? ' off' : ''}`,
    role: 'button',
    tabindex: disabled ? '-1' : '0',
    'aria-pressed': on ? 'true' : 'false',
    'aria-disabled': disabled ? 'true' : undefined,
  },
  handle,
  el('span', { class: 'row-main' }, el('span', { class: 'row-label' }, label), sub ? el('span', { class: 'row-sub muted small' }, sub) : null),
  check(on));
  if (!disabled && onTap) {
    row.addEventListener('click', (e) => {
      if (e.target.closest('.drag-handle')) return;
      onTap();
    });
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(); } });
  }
  return row;
}

/** Drag ≡ to reorder rows of a list (pointer events; works with touch). onDrop(ids in order). */
function makeDraggable(list, onDrop) {
  let drag = null;
  list.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.drag-handle');
    if (!handle) return;
    const row = handle.closest('[data-id]');
    if (!row) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    drag = { row, handle };
    row.classList.add('dragging');
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const rows = [...list.querySelectorAll('[data-id]')].filter((r) => r !== drag.row);
    const after = rows.find((r) => {
      const box = r.getBoundingClientRect();
      return e.clientY < box.top + box.height / 2;
    });
    if (after) list.insertBefore(drag.row, after);
    else list.append(drag.row);
  });
  const end = () => {
    if (!drag) return;
    drag.row.classList.remove('dragging');
    drag = null;
    onDrop([...list.querySelectorAll('[data-id]')].map((r) => r.dataset.id));
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);
}

/** "+ New anchor": a row that turns into a one-line input with Save. */
function newAnchorRow(onAdd) {
  const box = el('div', { class: 'anchor-new' });
  const start = () => {
    const input = textInput('', { maxlength: 40 });
    const save = el('button', {
      type: 'button',
      class: 'btn btn-small',
      onclick: () => {
        const v = input.value.trim();
        if (!v) {
          input.focus();
          return;
        }
        onAdd(v);
      },
    }, raw('L21'));
    box.replaceChildren(el('div', { class: 'row row-input' }, input, save));
    input.focus();
  };
  box.append(el('button', { type: 'button', class: 'row row-tap', onclick: start }, el('span', { class: 'row-label' }, raw('L186')[0])));
  return box;
}

/** Other talents that can come before this one (not dormant, not itself, no loop). */
function afterChoices(draft, type) {
  return state.talents
    .filter((t) => t.id !== draft.talentId && t.role === 'active')
    .map((t) => ({
      talent: t,
      loop: draft.talentId ? makesLoop(state, draft.talentId, t.id, type) : false,
      sub: settingName(state, settingFor(t, type), afterLabel),
    }));
}

/** The list of Add talent page 6 for one day type: anchors, After a talent…, + New anchor (and Not on weekends). */
function pageList(draft, type, repaint) {
  const cur = draft.get(type);
  const rows = anchorList({ anchors: draft.anchors }, type).map((a) => {
    const choice = { kind: 'anchor', anchorId: a.id };
    return choiceRow(a.name, {
      on: isChosen(cur, choice),
      onTap: () => { draft.set(type, isChosen(cur, choice) ? null : choice); repaint(); },
    });
  });
  const after = cur && cur.kind === 'after' ? state.talents.find((t) => t.id === cur.talentId) : null;
  rows.push(el('button', {
    type: 'button',
    class: `row row-tap${after ? ' on' : ''}`,
    onclick: () => {
      const list = afterChoices(draft, type);
      openSheet([
        el('h2', { class: 'sheet-title' }, raw('L188')[0]),
        el('div', { class: 'group-card' }, list.map((c) => choiceRow(afterLabel(c.talent.name), {
          on: Boolean(after && after.id === c.talent.id),
          sub: c.sub,
          disabled: c.loop,
          onTap: () => { draft.set(type, { kind: 'after', talentId: c.talent.id }); closeSheet(); repaint(); },
        }))),
        cancelButton(),
      ]);
    },
  },
  el('span', { class: 'row-label' }, after ? afterLabel(after.name) : raw('L186')[1]),
  after ? check(true) : el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')));
  if (type === 'weekend') {
    const off = { kind: 'off' };
    rows.push(choiceRow(raw('L212')[0], { on: isChosen(cur, off), onTap: () => { draft.set(type, isChosen(cur, off) ? null : off); repaint(); } }));
  }
  return el('div', { class: 'group-card' }, rows,
    newAnchorRow((name) => { const a = draft.addAnchor(name); draft.set(type, { kind: 'anchor', anchorId: a.id }); repaint(); }));
}

/**
 * Add talent page 6 (spec 5.6): the weekday list, the switch "Weekends same as weekdays"
 * (on by default) and, when off, the weekend list with "Not on weekends".
 * Returns { node, draft }.
 */
export function anchorChooser(draft = makeDraft(null)) {
  const node = el('div', { class: 'stack' });
  function repaint() {
    const sameOn = draft.weekend === 'same';
    const sw = toggle(sameOn, (on) => {
      draft.weekend = on ? 'same' : draft.weekday;
      repaint();
    }, raw('L186')[2]);
    node.replaceChildren(...[
      pageList(draft, 'weekday', repaint),
      el('label', { class: 'row row-plain' }, el('span', { class: 'row-label' }, raw('L186')[2]), sw),
      sameOn ? null : el('p', { class: 'small muted group-title' }, raw('L183')[1]),
      sameOn ? null : pageList(draft, 'weekend', repaint),
    ].filter(Boolean)); // a null child would show as the text "null"
  }
  repaint();
  return { node, draft };
}

export const newDraft = makeDraft;

/**
 * The anchor sheet (spec 5.8.5): S401, Mon–Fri | Sat–Sun, S402 / S403, the anchors (drag ≡ to set
 * the order of that day type, tap to choose), + New anchor, Right after a talent, Not on
 * weekdays / weekends, Save. Long press an anchor: Rename, Delete. onSaved(talent) after Save.
 */
export function anchorSheet(talent, onSaved, { type: startType = 'weekday' } = {}) {
  const draft = makeDraft(talent);
  let type = startType;
  const body = el('div', { class: 'stack' });

  function anchorRows() {
    const cur = draft.get(type);
    const list = el('div', { class: 'group-card anchor-list' });
    for (const a of anchorList({ anchors: draft.anchors }, type)) {
      const choice = { kind: 'anchor', anchorId: a.id };
      const handle = el('span', { class: 'drag-handle muted', 'aria-hidden': 'true' }, '≡');
      const row = choiceRow(a.name, { on: isChosen(cur, choice), handle });
      row.dataset.id = a.id;
      onLongPress(row, () => anchorMenu(a, row), (e) => {
        if (e.target.closest('.drag-handle')) return;
        draft.set(type, isChosen(cur, choice) ? null : choice);
        paint();
      });
      list.append(row);
    }
    makeDraggable(list, (ids) => {
      const key = type === 'weekend' ? 'weekendOrder' : 'weekdayOrder';
      ids.forEach((id, i) => {
        const a = draft.anchors.find((x) => x.id === id);
        if (a && a[key] !== i) {
          a[key] = i;
          draft.moved.add(id);
        }
      });
    });
    return list;
  }

  /** Long press: Rename and Delete under the row (saved at once). */
  function anchorMenu(a, row) {
    const box = el('div', { class: 'btn-pair anchor-menu' });
    const rename = el('button', {
      type: 'button',
      class: 'btn btn-small',
      onclick: () => {
        const input = textInput(a.name, { maxlength: 40 });
        const save = el('button', {
          type: 'button',
          class: 'btn btn-small',
          onclick: async () => {
            const v = input.value.trim();
            if (!v) return;
            const stored = state.anchors.find((x) => x.id === a.id);
            a.name = v;
            if (stored) await saveAnchors([{ ...stored, name: v }]);
            paint();
          },
        }, raw('L21'));
        box.replaceChildren(input, save);
        input.focus();
      },
    }, raw('L18'));
    const del = confirmDeleteButton(async () => {
      if (state.anchors.some((x) => x.id === a.id)) {
        await deleteAnchor(a.id, dropAnchor(state, a.id).filter((t) => t.id !== draft.talentId));
      }
      draft.anchors = draft.anchors.filter((x) => x.id !== a.id);
      for (const k of ['weekday', 'weekend']) {
        const s = draft[k];
        if (s && s !== 'same' && s.kind === 'anchor' && s.anchorId === a.id) draft[k] = null;
      }
      paint();
    }, 'btn btn-small');
    box.append(rename, del);
    const old = row.nextElementSibling;
    if (old && old.classList.contains('anchor-menu')) old.remove();
    else row.after(box);
  }

  function paint() {
    const cur = draft.get(type);
    const off = { kind: 'off' };
    const others = afterChoices(draft, type);
    body.replaceChildren(...[
      el('p', { class: 'muted small' }, text(type === 'weekend' ? 'S403' : 'S402')),
      anchorRows(),
      newAnchorRow((name) => { const a = draft.addAnchor(name); draft.set(type, { kind: 'anchor', anchorId: a.id }); paint(); }),
      others.length ? el('h3', { class: 'group-title' }, raw('L188')[0]) : null,
      others.length ? el('div', { class: 'group-card' }, others.map((c) => {
        const choice = { kind: 'after', talentId: c.talent.id };
        return choiceRow(afterLabel(c.talent.name), {
          on: isChosen(cur, choice),
          sub: c.sub,
          disabled: c.loop,
          onTap: () => { draft.set(type, isChosen(cur, choice) ? null : choice); paint(); },
        });
      })) : null,
      el('div', { class: 'group-card' }, choiceRow(raw('L212')[type === 'weekend' ? 0 : 1], {
        on: isChosen(cur, off),
        onTap: () => { draft.set(type, isChosen(cur, off) ? null : off); paint(); },
      })),
    ].filter(Boolean));
  }

  const seg = segmented([{ value: 'weekday', label: raw('L183')[0] }, { value: 'weekend', label: raw('L183')[1] }], type, (v) => {
    // Leaving weekends as they were on weekdays: the weekend keeps following the weekday.
    type = v;
    paint();
  });
  const save = el('button', {
    type: 'button',
    class: 'btn btn-primary btn-main',
    onclick: async () => {
      save.disabled = true;
      const updated = { ...talent, anchors: draft.result() };
      await saveAnchors(draft.changedAnchors(), [updated]);
      closeSheet();
      onSaved(updated);
    },
  }, raw('L21'));
  paint();
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S401', { talent: talent.name })),
    seg.node,
    body,
    save,
    cancelButton(),
  ]);
}

/**
 * An anchor group's sheet (spec 5.1.11; long press its name on Today): the anchor's name as the
 * title, Rename (one line and Save), and the order of today's day type (drag ≡; the same order
 * as the anchor sheet 5.8.5) with this anchor in bold; Save keeps the order. onSaved() after a change.
 */
export function anchorGroupSheet(anchorId, type, onSaved) {
  const stored = state.anchors.find((a) => a.id === anchorId);
  if (!stored) return;
  const key = type === 'weekend' ? 'weekendOrder' : 'weekdayOrder';
  const title = el('h2', { class: 'sheet-title' }, stored.name);
  const renameBox = el('div', { class: 'group-card' });
  const paintRename = () => {
    renameBox.replaceChildren(el('button', {
      type: 'button',
      class: 'row row-tap',
      onclick: () => {
        const input = textInput(stored.name, { maxlength: 40, enterkeyhint: 'done' });
        const saveName = async () => {
          const v = input.value.trim();
          if (!v) return;
          const latest = state.anchors.find((a) => a.id === anchorId);
          await saveAnchors([{ ...latest, name: v }]);
          title.textContent = v;
          list.querySelector(`[data-id="${anchorId}"] .row-label`).textContent = v;
          paintRename();
          onSaved();
        };
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); saveName(); } });
        renameBox.replaceChildren(el('div', { class: 'row rename-row' }, input,
          el('button', { type: 'button', class: 'btn btn-small', onclick: saveName }, raw('L21'))));
        input.focus();
      },
    }, el('span', { class: 'row-label' }, raw('L18')), el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')));
  };
  paintRename();
  const list = el('div', { class: 'group-card anchor-list' }, anchorList(state, type).map((a) => {
    const row = el('div', { class: 'row', 'data-id': a.id },
      el('span', { class: 'drag-handle muted', 'aria-hidden': 'true' }, '≡'),
      el('span', { class: `row-label${a.id === anchorId ? ' strong' : ''}` }, a.name));
    return row;
  }));
  let order = null;
  makeDraggable(list, (ids) => { order = ids; });
  const save = el('button', {
    type: 'button',
    class: 'btn btn-primary btn-main',
    onclick: async () => {
      save.disabled = true;
      if (order) {
        const changed = [];
        order.forEach((id, i) => {
          const a = state.anchors.find((x) => x.id === id);
          if (a && a[key] !== i) changed.push({ ...a, [key]: i });
        });
        if (changed.length) await saveAnchors(changed);
      }
      closeSheet();
      onSaved();
    },
  }, raw('L21'));
  openSheet([
    title,
    renameBox,
    el('h3', { class: 'group-title' }, text('S525', { daytype: `${raw('L194')[type === 'weekend' ? 1 : 0]}s` })),
    list,
    save,
    cancelButton(),
  ]);
}
