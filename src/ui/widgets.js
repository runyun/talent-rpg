// Shared UI pieces: bottom sheet, long press, swipe rows, segmented choice, switch,
// grouped lists, rank ladder, week cells, short notes.

import { el, svg } from '../dom.js';
import { raw } from '../text.js';
import { CONFIG } from '../config.js';
import { reduceMotion } from '../motion.js';

// ---- Bottom sheet (spec 2 "bottom sheet", 3.1, 3.3) ----
// Rises from the bottom over a dimmed page; the page behind is locked (no scroll, no taps:
// a tap on it closes the sheet). Dragging the handle or the sheet down also closes it.

let openSheetClose = null;
let lockedScrollY = 0;

function lockPage() {
  lockedScrollY = window.scrollY;
  document.body.classList.add('sheet-open');
  document.body.style.top = `-${lockedScrollY}px`;
}

function unlockPage() {
  document.body.classList.remove('sheet-open');
  document.body.style.top = '';
  window.scrollTo(0, lockedScrollY);
}

/** Show nodes in a bottom sheet. Returns a close() function. onClose runs after it closes. */
export function openSheet(nodes, { onClose = null } = {}) {
  if (openSheetClose) openSheetClose({ instant: true });
  const handle = el('div', { class: 'sheet-handle', 'aria-hidden': 'true' });
  const body = el('div', { class: 'sheet-body' }, ...[].concat(nodes));
  const panel = el('div', { class: 'sheet-panel', role: 'dialog', 'aria-modal': 'true' }, handle, body);
  const backdrop = el('div', { class: 'sheet-backdrop' }, panel);
  let closed = false;
  const close = ({ instant = false } = {}) => {
    if (closed) return;
    closed = true;
    if (openSheetClose === close) openSheetClose = null;
    const done = () => {
      backdrop.remove();
      if (!openSheetClose) unlockPage();
      if (onClose) onClose();
    };
    if (instant || reduceMotion()) {
      done();
      return;
    }
    backdrop.classList.add('closing');
    setTimeout(done, 250);
  };
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  // Drag down to close (from anywhere on the sheet while its content is scrolled to the top).
  let y0 = null;
  let dy = 0;
  panel.addEventListener('touchstart', (e) => {
    if (body.scrollTop > 0 && !handle.contains(e.target)) return;
    if (e.target.closest && e.target.closest('.drag-handle')) return; // reordering a list
    y0 = e.touches[0].clientY;
    dy = 0;
  }, { passive: true });
  panel.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (dy > 0) panel.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  panel.addEventListener('touchend', () => {
    if (y0 === null) return;
    y0 = null;
    panel.style.transform = '';
    if (dy > 80) close();
  });
  // The page behind never scrolls while the sheet is open.
  backdrop.addEventListener('touchmove', (e) => {
    if (!panel.contains(e.target)) e.preventDefault();
  }, { passive: false });

  if (!openSheetClose) lockPage();
  document.body.append(backdrop);
  openSheetClose = close;
  return close;
}

/** L03 Cancel: the last thing of every sheet (spec 3.1). */
export function cancelButton(onClick = () => closeSheet()) {
  return el('button', { type: 'button', class: 'btn btn-text-wide sheet-cancel', onclick: onClick }, raw('L03'));
}

/** L195 Close: the last thing of a sheet that only shows things (spec 3.1). */
export function closeButton(onClick = () => closeSheet()) {
  return el('button', { type: 'button', class: 'btn btn-outline btn-wide sheet-cancel', onclick: onClick }, raw('L195'));
}

export function closeSheet(opts) {
  if (openSheetClose) openSheetClose(opts);
}

export function sheetIsOpen() {
  return openSheetClose !== null;
}

// ---- Long press (no text selection or system menu, see theme.css) ----

export function onLongPress(node, onLong, onTap) {
  let timer = null;
  let fired = false;
  let x0 = 0;
  let y0 = 0;
  const cancel = () => {
    clearTimeout(timer);
    timer = null;
  };
  node.addEventListener('touchstart', (e) => {
    fired = false;
    const t = e.touches[0];
    x0 = t.clientX;
    y0 = t.clientY;
    timer = setTimeout(() => {
      fired = true;
      timer = null;
      onLong(e);
    }, 500);
  }, { passive: true });
  node.addEventListener('touchmove', (e) => {
    const t = e.touches[0];
    if (Math.abs(t.clientX - x0) > 10 || Math.abs(t.clientY - y0) > 10) cancel();
  }, { passive: true });
  node.addEventListener('touchend', (e) => {
    cancel();
    // After a long press, the finger lifting must not also tap the sheet that just opened.
    if (fired && e.cancelable) e.preventDefault();
  });
  node.addEventListener('touchcancel', cancel);
  node.addEventListener('contextmenu', (e) => {
    // Desktop preview: right click acts as long press.
    e.preventDefault();
    if (!('ontouchstart' in window)) onLong(e);
  });
  node.addEventListener('click', (e) => {
    if (fired) {
      e.preventDefault();
      e.stopPropagation();
      fired = false;
      return;
    }
    if (onTap) onTap(e);
  });
}

// ---- Swipe left on a list row to show actions (spec 5.8.2) ----

/** Wrap a row so a left swipe reveals action buttons. actions: [{ label, onClick }]. */
export function swipeRow(content, actions) {
  const buttons = el('div', { class: 'swipe-actions' }, actions.map((a) => el('button', {
    type: 'button', class: 'swipe-action', onclick: a.onClick,
  }, a.label)));
  const front = el('div', { class: 'swipe-front' }, content);
  const row = el('div', { class: 'swipe-row' }, buttons, front);
  let x0 = null;
  let y0 = null;
  let open = false;
  const width = () => buttons.offsetWidth || 160;
  const set = (x) => { front.style.transform = x ? `translateX(${x}px)` : ''; };
  front.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (t.clientX < 24) return; // leave the screen edge to the system back gesture
    x0 = t.clientX;
    y0 = t.clientY;
  }, { passive: true });
  front.addEventListener('touchmove', (e) => {
    if (x0 === null) return;
    const t = e.touches[0];
    const dx = t.clientX - x0 + (open ? -width() : 0);
    if (Math.abs(t.clientY - y0) > Math.abs(t.clientX - x0)) return;
    set(Math.min(0, Math.max(-width(), dx)));
  }, { passive: true });
  front.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (!open && dx < -40) open = true;
    else if (open && dx > 40) open = false;
    set(open ? -width() : 0);
  });
  return { node: row, close: () => { open = false; set(0); } };
}

/** A row folds away and the rows below move up (3.3: 200 ms); resolves when it is done. */
export function foldAway(node, { right = false } = {}) {
  if (!node || !node.isConnected) return Promise.resolve();
  return new Promise((resolve) => {
    const h = node.offsetHeight;
    node.style.height = `${h}px`;
    node.style.overflow = 'hidden';
    // Next frame: fold (and slide right for Fixed).
    requestAnimationFrame(() => {
      node.classList.add(right ? 'fold-away-right' : 'fold-away');
      node.style.height = '0px';
    });
    setTimeout(resolve, reduceMotion() ? 150 : 210);
  });
}

/**
 * Pull down while a list is already at its top (spec 5.1 item 2): past about 60 pt, letting go
 * calls onPull. The list follows the finger a little (not with Reduced).
 */
export function onPullDown(scroller, onPull, { distance = 60 } = {}) {
  let y0 = null;
  let pulled = 0;
  const reset = () => {
    y0 = null;
    pulled = 0;
    scroller.style.transform = '';
  };
  scroller.addEventListener('touchstart', (e) => {
    y0 = scroller.scrollTop <= 0 && e.touches.length === 1 ? e.touches[0].clientY : null;
    pulled = 0;
  }, { passive: true });
  scroller.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    pulled = e.touches[0].clientY - y0;
    if (pulled <= 0) return;
    if (!reduceMotion()) scroller.style.transform = `translateY(${Math.min(pulled, distance * 1.5) / 3}px)`;
  }, { passive: true });
  scroller.addEventListener('touchend', () => {
    const go = y0 !== null && pulled > distance;
    reset();
    if (go) onPull();
  });
  scroller.addEventListener('touchcancel', reset);
}

// ---- Segmented choice ----

/**
 * options: [{ value, label, disabled? }]. onDisabled(opt) runs when a disabled option is tapped.
 * Returns { node, value }.
 */
export function segmented(options, value, onChange, { multi = false, onDisabled = null } = {}) {
  let current = multi ? new Set(value || []) : value;
  const buttons = options.map((opt) => {
    const b = el('button', { type: 'button', class: `seg-btn${opt.disabled ? ' off' : ''}`, 'aria-disabled': opt.disabled ? 'true' : undefined }, opt.label);
    b.addEventListener('click', () => {
      if (opt.disabled) {
        if (onDisabled) onDisabled(opt);
        return;
      }
      if (multi) {
        if (current.has(opt.value)) current.delete(opt.value);
        else current.add(opt.value);
      } else {
        current = opt.value;
      }
      paint();
      if (onChange) onChange(multi ? [...current] : current);
    });
    return b;
  });
  const node = el('div', { class: 'seg' }, buttons);
  function paint() {
    options.forEach((opt, i) => {
      const on = multi ? current.has(opt.value) : current === opt.value;
      buttons[i].classList.toggle('on', on);
      buttons[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  paint();
  return {
    node,
    get value() {
      return multi ? [...current] : current;
    },
    set value(v) {
      current = multi ? new Set(v) : v;
      paint();
    },
  };
}

// ---- System-style switch ----

export function toggle(on, onChange, label) {
  const input = el('input', {
    type: 'checkbox', class: 'switch', role: 'switch', checked: on || undefined, 'aria-label': label,
  });
  input.addEventListener('change', () => onChange(input.checked));
  return input;
}

// ---- Inputs ----

export function field(label, ...controls) {
  // A div, not a <label>: a label would forward taps on its text to the first button inside.
  return el('div', { class: 'field' }, el('span', { class: 'field-label' }, label), ...controls);
}

export function textInput(value = '', attrs = {}) {
  return el('input', {
    type: 'text', value: value === null || value === undefined ? '' : value, autocomplete: 'off', autocapitalize: 'sentences', ...attrs,
  });
}

/**
 * A number field: the number keyboard (spec 2), with a decimal point unless whole is true
 * (Whole numbers). setWhole(input, on) changes it later.
 */
export function numberInput(value = '', { whole = false, ...attrs } = {}) {
  return el('input', {
    type: 'text',
    inputmode: whole ? 'numeric' : 'decimal',
    value: value === null || value === undefined ? '' : value,
    class: 'num',
    autocomplete: 'off',
    ...attrs,
  });
}

export function setWhole(input, whole) {
  input.setAttribute('inputmode', whole ? 'numeric' : 'decimal');
}

const FIELDS = 'input:not([type="hidden"]):not([type="checkbox"]):not([type="range"]):not([disabled]), textarea:not([disabled])';

/** The fields of the screen or sheet a field is on, in order, that can be seen. */
function fieldsNear(field) {
  const box = field.closest('.sheet-panel') || field.closest('#app') || document.body;
  return [...box.querySelectorAll(FIELDS)].filter((f) => f.offsetParent !== null);
}

/** The screen's or sheet's main button (Next or Save), if one can be pressed. */
function mainButtonNear(field) {
  const box = field.closest('.sheet-panel') || document.getElementById('app') || document.body;
  const list = [...box.querySelectorAll('.btn-primary, .btn-main')].filter((b) => b.offsetParent !== null);
  return list[list.length - 1] || null;
}

/**
 * The keyboard's return key (spec 2): goes to the next field of the same page; on the last field
 * it presses the page's main button (Next or Save). The key shows "next" or the final word.
 * A field that handles return itself (calls preventDefault) is left alone. Multi-line fields keep
 * their new line.
 */
export function startReturnKey() {
  document.addEventListener('focusin', (e) => {
    const f = e.target;
    if (!f.matches || !f.matches('input') || f.hasAttribute('data-own-hint')) return;
    if (f.getAttribute('enterkeyhint') && f.dataset.autoHint !== '1') return;
    const list = fieldsNear(f);
    f.dataset.autoHint = '1';
    f.setAttribute('enterkeyhint', list.indexOf(f) < list.length - 1 ? 'next' : 'done');
  });
  document.addEventListener('keydown', (e) => {
    const f = e.target;
    if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || !f.matches || !f.matches('input')) return;
    const list = fieldsNear(f);
    const i = list.indexOf(f);
    if (i < 0) return;
    e.preventDefault();
    if (i < list.length - 1) {
      list[i + 1].focus();
      return;
    }
    const main = mainButtonNear(f);
    if (main && !main.disabled) main.click();
    else f.blur();
  });
}

// ---- Buttons and page tops ----

const BACK_ICON = '<path d="M15 5l-7 7 7 7"/>';

export function backButton(onClick, label = null) {
  if (!label) return el('button', { type: 'button', class: 'icon-btn', 'aria-label': raw('L72'), onclick: onClick }, svg(BACK_ICON));
  // "‹ Talents": the arrow and the name of the page it goes back to (5.8, 5.8.1).
  return el('button', { type: 'button', class: 'back-btn', onclick: onClick }, svg(BACK_ICON), el('span', { class: 'back-label clip' }, label));
}

/** "Delete" that turns into "Tap again to delete" (L16 / L17). */
export function confirmDeleteButton(onConfirm, cls = 'btn') {
  let armed = false;
  const b = el('button', { type: 'button', class: cls }, raw('L16'));
  b.addEventListener('click', () => {
    if (!armed) {
      armed = true;
      b.textContent = raw('L17');
      return;
    }
    b.disabled = true;
    onConfirm();
  });
  return b;
}

// ---- Grouped lists (spec 3.1) ----

/** A group: small title above a rounded card with one row per item. */
export function group(title, rows, { note = null, cls = '' } = {}) {
  const items = rows.filter(Boolean);
  return el('section', { class: `group ${cls}` },
    title ? el('h2', { class: 'group-title' }, title) : null,
    items.length ? el('div', { class: 'group-card' }, items) : null,
    note ? el('p', { class: 'group-note muted small' }, note) : null);
}

/** A tappable row: left label, right value (gray) and a chevron. */
export function navRow(label, value, onClick, { sub = null } = {}) {
  return el('button', { type: 'button', class: 'row row-tap', onclick: onClick },
    el('span', { class: 'row-main' }, el('span', { class: 'row-label' }, label), sub ? el('span', { class: 'row-sub muted small' }, sub) : null),
    value !== null && value !== undefined && value !== '' ? el('span', { class: 'row-value muted' }, value) : null,
    el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
}

/** A plain row (not tappable). */
export function infoRow(label, value = null) {
  return el('div', { class: 'row' },
    el('span', { class: 'row-main' }, el('span', { class: 'row-label' }, label)),
    value !== null && value !== undefined ? el('span', { class: 'row-value muted' }, value) : null);
}

// ---- Same things look the same (spec 3.1) ----

/**
 * E -> S ladder: 6 dots, reached ones filled, the current rank with a thick ring.
 * values (talent page, spec 5.8 item 1): { list: [6 numbers as text], unit } shows each rank's
 * value under its dot and the unit once on the right. When the numbers do not fit, they shrink
 * to 11pt, and then only E, C and S keep theirs (fitLadder, after the page is on screen).
 */
export function rankLadder(rank, values = null) {
  const ranks = CONFIG.ranks;
  const at = ranks.indexOf(rank);
  const node = el('span', { class: `ladder${values ? ' ladder-values' : ''}`, role: 'img', 'aria-label': ranks.slice(0, at + 1).join(' ') },
    ranks.map((r, i) => el('span', { class: `ladder-step${i <= at ? ' on' : ''}${i === at ? ' now' : ''}` },
      el('span', { class: 'ladder-dot' }),
      el('span', { class: 'ladder-letter small' }, r),
      values ? el('span', { class: `ladder-value num${[0, 2, 5].includes(i) ? ' keep' : ''}` }, values.list[i]) : null)),
    values && values.unit ? el('span', { class: 'ladder-unit muted small' }, values.unit) : null);
  if (values) requestAnimationFrame(() => fitLadder(node));
  return node;
}

function fitLadder(node) {
  const steps = [...node.querySelectorAll('.ladder-step')];
  const overflows = () => {
    const boxes = steps.map((s) => s.querySelector('.ladder-value')).filter((v) => v && getComputedStyle(v).visibility !== 'hidden').map((v) => v.getBoundingClientRect());
    for (let i = 1; i < boxes.length; i += 1) if (boxes[i].left < boxes[i - 1].right + 2) return true;
    return node.scrollWidth > node.clientWidth + 1 || (node.parentElement && node.getBoundingClientRect().right > node.parentElement.getBoundingClientRect().right + 1);
  };
  if (!overflows()) return;
  node.classList.add('values-small');
  if (overflows()) node.classList.add('values-ecs');
}

// ---- Short note under Today (S321, Saved · Undo) ----

let noteNode = null;
let noteTimer = null;

/** Show a short note above the bottom buttons for ms. content: text or a node. */
export function showNote(content, ms = CONFIG.noteMs) {
  hideNote();
  noteNode = el('div', { class: 'note', role: 'status' }, content);
  // The note rises right above the bottom buttons (Today, a page's fixed button, an open sheet's
  // last button), never over them.
  const sheet = document.querySelector('.sheet-panel');
  const buttons = sheet || document.querySelector('.today-bottom, .fixed-bottom');
  if (buttons) noteNode.style.bottom = `${Math.max(0, window.innerHeight - buttons.getBoundingClientRect().top + 8)}px`;
  if (sheet) noteNode.classList.add('note-over');
  document.body.append(noteNode);
  noteTimer = setTimeout(hideNote, ms);
  return hideNote;
}

export function hideNote() {
  clearTimeout(noteTimer);
  noteTimer = null;
  if (noteNode) {
    const n = noteNode;
    noteNode = null;
    n.classList.add('closing');
    setTimeout(() => n.remove(), reduceMotion() ? 0 : 200);
  }
}

/**
 * Something gray was tapped (spec 3.1): say why in one line above the bottom buttons or the tab
 * bar for 2 seconds, and do nothing else.
 */
export function explain(reason) {
  return showNote(reason, CONFIG.noteMs);
}

/** Copy text with the browser clipboard (spec 2); falls back to a hidden text box. */
export async function copyText(s) {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    const area = el('textarea', { readonly: true, class: 'offscreen' });
    area.value = s;
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

/** The example box (L86): one example, shown as written (spec 5.6). */
export function exampleBox(key, textOf) {
  return el('div', { class: 'example' },
    el('span', { class: 'example-title small' }, raw('L86')),
    el('span', { class: 'muted small' }, textOf(key)));
}

/** Page dots of a short flow (n dots, the one at index `on` filled). */
export function pageDots(n, on) {
  return el('div', { class: 'dots page-dots', 'aria-hidden': 'true' },
    Array.from({ length: n }, (_, i) => el('span', { class: `dot${i === on ? ' on' : ''}` })));
}
