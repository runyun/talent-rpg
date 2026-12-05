// Dares (spec 5.26, 5.1.4): the Dares group of More, the new / edit page (5.26.1), the go screen
// (5.26.2) and the faced screen (5.26.3). Lines: L277-L284, S628-S637, S499, L02, L03, L115, L116.

import { el, mount, svg } from '../dom.js';
import { text, raw, fill } from '../text.js';
import { CONFIG } from '../config.js';
import { fromDateKey, monthDay } from '../time.js';
import { fmtNumber } from '../format.js';
import { state, savePlayer } from '../store.js';
import {
  activeDares, dareById, canAddDare, recordsOf, facedThisWeek, ratioOf, facedTotal, saveDare, deleteDare,
  logDare, undoDare, MAX_DARES,
} from '../model/dares.js';
import { PRACTICE_DIMENSIONS, dimLabel } from '../model/dims.js';
import {
  backButton, group, field, textInput, openSheet, closeSheet, cancelButton, closeButton, showNote, hideNote, navRow,
} from './widgets.js';
import { MANA_ICON } from './icons.js';
import { countUp } from './anim.js';
import { app } from './app.js';

const L = (k, i) => raw(k)[i];
const dateText = (key) => monthDay(fromDateKey(key));

/** "Saved · Undo" (or another lead) above the bottom buttons for 3 s. */
export function undoNote(lead, onUndo, ms = CONFIG.undoMs) {
  const undo = el('button', {
    type: 'button',
    class: 'note-btn',
    onclick: async () => {
      hideNote();
      await onUndo();
    },
  }, raw('L116'));
  showNote(el('span', { class: 'note-row' }, el('span', {}, lead), el('span', { class: 'muted' }, ' · '), undo), ms);
}

// ---- More: the Dares group (5.1.4) ----

/** The Dares group of More: one row per dare and + Add dare while there are fewer than 2. */
export function daresGroup(now, go) {
  const list = activeDares(state.player);
  const rows = list.map((d) => el('button', { type: 'button', class: 'row row-tap row-two', onclick: go(() => openDare(d.id)) },
    el('span', { class: 'row-main' },
      el('span', { class: 'row-label' }, d.when),
      el('span', { class: 'muted small' }, text('S628', { will: d.will }))),
    facedThisWeek(state.player, d.id, now) ? el('span', { class: 'row-value muted small' }, text('S629')) : null,
    el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')));
  if (canAddDare(state.player)) {
    rows.push(el('button', { type: 'button', class: 'row row-tap', onclick: go(() => app.dareEdit(null)) },
      el('span', { class: 'row-label' }, L('L280', 5))));
  }
  const title = el('span', {}, L('L277', 0), el('span', { class: 'muted' }, ` · ${list.length} of ${MAX_DARES}`));
  return group(title, rows);
}

// ---- New / edit (5.26.1) ----

export function renderDareEdit(root, id) {
  const d = id ? dareById(state.player, id) : null;
  if (id && (!d || d.deletedAt)) {
    app.back();
    return;
  }
  if (!d && !canAddDare(state.player)) {
    app.back();
    return;
  }
  const L279 = raw('L279');
  const L280 = raw('L280');
  // Empty fields show an example in gray (L284); it is only a hint and is never saved.
  const L284 = raw('L284');
  const when = textInput(d ? d.when : '', { maxlength: 80, 'aria-label': L279[0], placeholder: L284[0] });
  const will = textInput(d ? d.will : '', { maxlength: 80, 'aria-label': L279[1], placeholder: L284[1] });
  const why = textInput(d && d.why ? d.why : '', { maxlength: 120, 'aria-label': L279[2], placeholder: L284[2] });
  let part = d ? d.part : null;
  const save = el('button', { type: 'button', class: 'btn btn-primary btn-main' }, L280[2]);
  const ready = () => when.value.trim() && will.value.trim();
  const paint = () => {
    save.classList.toggle('btn-gray', !ready());
    save.setAttribute('aria-disabled', ready() ? 'false' : 'true');
  };
  when.addEventListener('input', paint);
  will.addEventListener('input', paint);
  const parts = el('div', { class: 'chip-bar dare-parts', role: 'group' });
  const paintParts = () => parts.replaceChildren(...PRACTICE_DIMENSIONS.map((dim) => el('button', {
    type: 'button',
    class: `chip${part === dim ? ' on' : ''}`,
    'aria-pressed': part === dim ? 'true' : 'false',
    onclick: () => {
      part = part === dim ? null : dim;
      paintParts();
    },
  }, dimLabel(dim))));
  paintParts();
  // Gray: S641 shows right above the button for 2 s (3.1, 5.26.1).
  const why0 = el('p', { class: 'muted small dare-why-not', role: 'status' });
  let whyTimer = null;
  save.onclick = async () => {
    if (!ready()) {
      why0.textContent = text('S641');
      clearTimeout(whyTimer);
      whyTimer = setTimeout(() => { why0.textContent = ''; }, CONFIG.noteMs);
      return;
    }
    await savePlayer(saveDare(state.player, d ? d.id : null, {
      when: when.value, will: will.value, why: why.value, part,
    }, new Date()));
    app.back();
  };
  paint();
  const optional = (label) => el('span', {}, label, el('span', { class: 'muted' }, ` ${L279[4]}`));
  mount(root, el('section', { class: 'page fade-in dare-edit' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L72'))),
    el('h1', { class: 'page-title' }, d ? L280[1] : L280[0]),
    el('p', { class: 'muted small' }, text('S630')),
    field(L279[0], when),
    field(L279[1], will),
    field(optional(L279[2]), why),
    field(optional(L279[3]), parts),
    el('p', { class: 'muted small' }, text('S631')),
    // Save follows the fields (not fixed at the bottom), so nothing is covered (5.26.1).
    el('div', { class: 'dare-save' }, why0, save),
    d ? group(L280[3], [navRow(L280[4], null, () => confirmDelete(d))]) : null));
  // The keyboard opens: the field in use scrolls into view.
  for (const input of [when, will, why]) {
    input.addEventListener('focus', () => setTimeout(() => input.scrollIntoView({ block: 'center' }), 300));
  }
}

function confirmDelete(d) {
  const L280 = raw('L280');
  openSheet([
    el('p', {}, text('S637')),
    el('button', {
      type: 'button',
      class: 'btn btn-primary btn-main',
      onclick: async () => {
        closeSheet({ instant: true });
        await savePlayer(deleteDare(state.player, d.id, new Date()));
        app.home();
      },
    }, L280[4]),
    cancelButton(),
  ]);
}

// ---- The go sheet (5.26.2): a bottom sheet over Today ----

export function openDare(id) {
  const d = dareById(state.player, id);
  if (!d || d.deletedAt) return;
  const L281 = raw('L281');
  const list = recordsOf(state.player, d.id);
  const ratio = ratioOf(state.player, d.id);
  const last5 = list.slice(-5);
  openSheet([
    el('div', { class: 'dare-top' },
      el('span', { class: 'muted small dare-kicker' }, L('L277', 1).toUpperCase(), d.part ? ` · ${dimLabel(d.part)}` : null),
      el('button', {
        type: 'button',
        class: 'link-btn dare-edit-link',
        onclick: () => {
          closeSheet({ instant: true });
          app.dareEdit(d.id);
        },
      }, L281[2])),
    el('p', { class: 'muted dare-when' }, d.when),
    el('h2', { class: 'dare-will' }, d.will),
    d.why ? el('p', { class: 'dare-quote' }, `“${d.why}”`) : null,
    ratio ? el('p', { class: 'dare-dots muted small' },
      el('span', { class: 'dots14', 'aria-hidden': 'true' }, last5.map((e) => el('span', { class: `dot${e.result === 'faced' ? ' on' : ''}` }))),
      ' ', text('S633', { a: last5.filter((e) => e.result === 'faced').length, b: last5.length })) : null,
    el('p', { class: 'muted small' }, text('S632')),
    el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => faced(d) }, L281[0]),
    el('button', { type: 'button', class: 'btn btn-outline btn-main', onclick: () => notThisTime(d) }, L281[1]),
    closeButton(),
  ]);
}

async function notThisTime(d) {
  const { player, entry } = logDare(state.player, d.id, 'notThisTime', new Date());
  closeSheet({ instant: true });
  await savePlayer(player);
  app.refresh({ force: true });
  setTimeout(() => undoNote(text('S636'), async () => {
    await savePlayer(undoDare(state.player, entry));
    app.refresh({ force: true });
  }), 50);
}

async function faced(d) {
  const { player, entry } = logDare(state.player, d.id, 'faced', new Date());
  closeSheet({ instant: true });
  await savePlayer(player);
  app.dareDone(d.id, entry);
}

// ---- The faced screen (5.26.3) ----

export function renderDareDone(root, id, entry) {
  const d = dareById(state.player, id);
  if (!d) {
    app.home();
    return;
  }
  const L282 = raw('L282');
  const total = facedTotal(state.player, d.id);
  const ratio = ratioOf(state.player, d.id);
  // S634 "times so far · since {date}"; one time: "time so far" (the count rule of 8).
  const [seg, since] = text('S634', { date: total.since ? dateText(total.since) : null }).split(' · ');
  const unit = fill(`{n} ${seg}`, { n: total.n }).replace(/^\S+ /, '');
  const big = el('span', { class: 'dare-total num' }, String(total.n));
  const tiles = [];
  if (entry && entry.mana) {
    const pic = svg(MANA_ICON, '0 0 24 24');
    pic.classList.add('mana-icon');
    const [gain, ...rest] = text('S499', { m: entry.mana, total: fmtNumber(state.player.mana || 0, true) }).split(' · ');
    tiles.push(el('div', { class: 'finish-tile' }, el('span', { class: 'tile-pic' }, pic),
      el('span', { class: 'tile-value num' }, gain, rest.length ? el('span', { class: 'muted' }, ` · ${rest.join(' · ')}`) : null),
      el('span', { class: 'tile-label muted small' }, raw('L174')[1])));
  }
  if (ratio) {
    tiles.push(el('div', { class: 'finish-tile' }, el('span', { class: 'tile-pic' }), el('span', { class: 'tile-value num' }, `${ratio.a} of ${ratio.b}`),
      el('span', { class: 'tile-label muted small' }, raw('L283'))));
  }
  const leave = () => {
    app.home();
    setTimeout(() => undoNote(raw('L115'), async () => {
      await savePlayer(undoDare(state.player, entry));
      app.refresh({ force: true });
    }), CONFIG.animDelayMs);
  };
  mount(root, el('section', { class: 'finish fade-in inverse dare-done' },
    el('div', { class: 'finish-body' },
      el('div', { class: 'dare-stamp', 'aria-hidden': 'true' }, el('span', { class: 'dare-stamp-check' }, '✓'), el('span', { class: 'dare-stamp-word' }, L282[1])),
      el('h1', { class: 'big-title' }, L282[0]),
      el('p', { class: 'muted' }, d.when),
      el('div', { class: 'dare-hero' }, big, el('span', { class: 'muted small' }, [unit, since].filter(Boolean).join(' · '))),
      tiles.length ? el('div', { class: 'finish-tiles' }, tiles) : null,
      d.why ? el('div', { class: 'finish-card' }, el('p', { class: 'card-line' }, text('S635', { why: d.why }))) : null,
      el('div', { class: 'finish-space' })),
    el('div', { class: 'full-bottom' }, el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: leave }, raw('L02')))));
  // The count goes up (3.3, 300 ms) after the stamp.
  countUp(big, Math.max(0, total.n - 1), total.n, 300);
}
