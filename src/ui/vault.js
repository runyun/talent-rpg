// System Vault screens (spec 5.4 item 4, 5.10 item 3, 5.11) and the jackpot screen (7.8).
// A draw where you had tickets stays hidden until it is revealed on the finish screen.

import { el, mount } from '../dom.js';
import { text, raw } from '../text.js';
import {
  fmtDateKey, fromDateKey, isoWeekday, weekdayLabel,
} from '../time.js';
import { state, saveSettings } from '../store.js';
import {
  currentPool, drawDate,
} from '../model/vault.js';
import { backButton, openSheet, closeSheet, cancelButton } from './widgets.js';
import { app } from './app.js';

export function vaultVisible() {
  return state.player.vaultUnlocked && !(state.settings && state.settings.vaultOn === false);
}

/** Draws that can be shown: computed, and not waiting to be revealed to you. */
function visibleDraws() {
  return state.draws.filter((d) => d.revealed).sort((a, b) => b.draw - a.draw);
}

// L67: Pool, Next draw, Lucky, No jackpot, Jackpot, Prize, No prize
function resultLabel(d) {
  const L67 = raw('L67');
  if (!d.you || !d.you.tickets) return null;
  if (d.you.jackpots) return L67[4];
  if (d.you.prizes.length) return L67[5];
  return L67[6];
}

/** 3 number balls: outlined (a ticket) or filled (drawn numbers). */
export function balls(numbers, { filled = false } = {}) {
  return el('span', { class: 'balls num' }, numbers.map((n) => el('span', { class: `ball${filled ? ' on' : ''}` }, String(n))));
}

/** The result of a draw (5.4 item 4): No jackpot, Jackpot, or S500 with the number of jackpot tickets. */
function drawResult(d) {
  const L67 = raw('L67');
  const n = (d.jackpotOwners || []).length;
  if (!n) return L67[3];
  return n > 1 ? text('S500', { n }) : L67[4];
}

/** Players of this draw: you and the joined companions (S542). */
function players() {
  return 1 + (state.world ? state.world.companions.filter((c) => c.joinedAt).length : 0);
}

/** A copy line with a node in place of one variable. */
function textNodes(key, vars) {
  const [name, node] = Object.entries(vars)[0];
  const marker = '';
  const parts = text(key, { [name]: marker }).split(marker);
  return parts.flatMap((p, i) => (i ? [node, p] : [p]));
}

export function renderVaultSection() {
  if (!vaultVisible() || !state.vault) return null;
  const L67 = raw('L67');
  const now = new Date();
  const next = state.vault.lastDraw + 1;
  const nextDay = fromDateKey(drawDate(next));
  const mine = state.tickets.filter((t) => t.draw === next && t.owner === 0);
  const lucky = state.settings && state.settings.luckyNumbers;
  const isLucky = (t) => lucky && lucky.length === 3 && lucky.slice().sort((a, b) => a - b).join() === t.numbers.join();
  const draws = visibleDraws();
  const last = draws[0];
  // Past draws (S71): number, date, the 3 numbers, tickets and the pool, with your result.
  const drawRow = (d) => el('div', { class: 'row' },
    el('span', { class: 'row-label num small' }, text('S71', {
      draw: d.draw,
      date: fmtDateKey(d.date),
      a: d.numbers[0],
      b: d.numbers[1],
      c: d.numbers[2],
      count: d.ticketCount,
      pool: d.poolBefore,
    })),
    el('span', { class: 'row-value muted small' }, resultLabel(d) || ''));
  return el('div', { class: 'vault' },
    el('section', { class: 'card vault-card' },
      el('div', { class: 'vault-pool' },
        el('span', { class: 'small muted' }, L67[0]),
        el('span', {}, el('span', { class: 'pool-num num' }, String(currentPool(state.vault, state.tickets, now))), ' ',
          el('span', { class: 'muted' }, raw('L174')[1])),
        // S542: you and the companions who have joined (5.4 item 4).
        el('span', { class: 'small muted' }, textNodes('S542', { n: el('span', { class: 'players-num num' }, String(players())) }))),
      el('div', { class: 'vault-next' },
        el('span', { class: 'small muted' }, L67[1]),
        el('span', { class: 'num' }, `${weekdayLabel(isoWeekday(nextDay))} 00:00`))),
    el('section', { class: 'group' },
      el('h2', { class: 'group-title' }, text('S281', { count: mine.length })),
      mine.length ? el('div', { class: 'group-card' }, mine.map((t) => el('div', { class: 'row' },
        balls(t.numbers),
        isLucky(t) ? el('span', { class: 'row-value muted small' }, L67[2]) : null))) : null,
      el('p', { class: 'muted small' }, text('S253'))),
    last ? el('section', { class: 'group' },
      el('h2', { class: 'group-title' }, text('S282', { draw: last.draw })),
      el('div', { class: 'group-card' }, el('div', { class: 'row' },
        balls(last.numbers, { filled: true }),
        el('span', { class: 'row-value muted' }, drawResult(last))))) : null,
    draws.length ? el('section', { class: 'group' },
      el('div', { class: 'group-card' }, draws.slice(0, 10).map(drawRow))) : null,
    el('section', { class: 'group' }, el('div', { class: 'group-card' },
      el('button', { type: 'button', class: 'row row-tap', onclick: () => app.vaultRules() },
        el('span', { class: 'row-label' }, raw('L37')), el('span', { class: 'chev muted' }, '›')))));
}

// ---- Rules (spec 5.11): a short list, one rule per row ----

export function renderVaultRules(root) {
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, raw('L37')),
    el('section', { class: 'group' }, el('div', { class: 'group-card' },
      ['S66', 'S67', 'S68', 'S488'].map((k) => el('div', { class: 'row' }, el('span', { class: 'row-label' }, text(k))))))));
}

// ---- Lucky numbers (spec 5.10 item 3) ----

export function luckyLabel() {
  const lucky = state.settings && state.settings.luckyNumbers;
  return lucky && lucky.length === 3 ? lucky.join(' · ') : raw('L69')[3];
}

export function luckyNumbersSheet(onSaved) {
  let picked = ((state.settings && state.settings.luckyNumbers) || []).slice();
  const buttons = [];
  const paint = () => buttons.forEach((b, i) => b.classList.toggle('on', picked.includes(i + 1)));
  for (let n = 1; n <= 14; n += 1) {
    const b = el('button', {
      type: 'button',
      class: 'seg-btn num',
      onclick: () => {
        if (picked.includes(n)) picked = picked.filter((x) => x !== n);
        else if (picked.length < 3) picked.push(n);
        paint();
      },
    }, String(n));
    buttons.push(b);
  }
  paint();
  const save = async (value) => {
    await saveSettings({ ...state.settings, luckyNumbers: value });
    closeSheet();
    onSaved();
  };
  openSheet([
    el('h2', { class: 'sheet-title' }, raw('L69')[2]),
    el('div', { class: 'lucky-grid' }, buttons),
    el('button', {
      type: 'button',
      class: 'btn btn-primary',
      onclick: () => {
        if (picked.length === 3) save(picked.slice().sort((x, y) => x - y));
      },
    }, raw('L21')),
    el('button', { type: 'button', class: 'btn', onclick: () => save(null) }, raw('L69')[3]),
    cancelButton(),
  ]);
}
