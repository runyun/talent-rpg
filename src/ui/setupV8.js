// After the update to data v8 (spec 4.13 items 1-4): before Today, pick a part of you for each
// talent (S479; Done when all are picked), then the bedtime page of first use (5.17 step 3).

import { el, mount } from '../dom.js';
import { text, raw } from '../text.js';
import { CONFIG } from '../config.js';
import { hhmmFromMinutes } from '../time.js';
import { state, applyUpdates, savePlayer } from '../store.js';
import { PRACTICE_DIMENSIONS, dimLabel, finishDimensions } from '../model/dims.js';
import { targetOf, wheelTimes } from '../model/sleep.js';
import { dimIcon } from './icons.js';
import { pageDots } from './widgets.js';

/** Does the app still need the part of some talent? */
export function needsDimensions() {
  return state.talents.some((t) => !t.dimension);
}

/** Does the app still need the bedtime (after the update)? */
export function needsBedtime() {
  const s = state.player.v8Setup;
  return Boolean(s && s.bedtime) && (state.player.sleepTarget === null || state.player.sleepTarget === undefined);
}

/** S479: one row per talent, 4 part buttons on the right; Done once every talent has one. */
export function renderDimensionPick(root, onDone) {
  const picks = {};
  for (const t of state.talents) if (t.dimension) picks[t.id] = t.dimension;
  const done = el('button', { type: 'button', class: 'btn btn-primary btn-main' }, raw('L02'));
  const paintDone = () => { done.disabled = !state.talents.every((t) => picks[t.id]); };
  const rows = state.talents.map((t) => {
    const buttons = PRACTICE_DIMENSIONS.map((dim) => {
      const b = el('button', {
        type: 'button',
        class: `icon-btn dim-pick${picks[t.id] === dim ? ' on' : ''}`,
        'aria-label': dimLabel(dim),
        'aria-pressed': picks[t.id] === dim ? 'true' : 'false',
      }, dimIcon(dim));
      b.addEventListener('click', () => {
        picks[t.id] = dim;
        b.parentNode.querySelectorAll('.dim-pick').forEach((x) => {
          const on = x === b;
          x.classList.toggle('on', on);
          x.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
        paintDone();
      });
      return b;
    });
    return el('div', { class: 'row dim-pick-row' },
      el('span', { class: 'row-label clip' }, t.name),
      el('span', { class: 'dim-pick-set' }, buttons));
  });
  done.addEventListener('click', async () => {
    if (done.disabled) return;
    done.disabled = true;
    const out = finishDimensions(state, picks, new Date());
    await applyUpdates(out);
    onDone();
  });
  paintDone();
  mount(root, el('section', { class: 'full fade-in' },
    el('h1', { class: 'page-title' }, text('S479')),
    el('div', { class: 'dim-legend muted small' }, PRACTICE_DIMENSIONS.map((dim) => el('span', {}, dimIcon(dim), ' ', dimLabel(dim)))),
    el('div', { class: 'group-card' }, rows),
    el('div', { class: 'full-bottom' }, done)));
}

/** Bedtime (5.17 step 3): S463, S464, a 15-minute wheel (default 23:30), S465, L204 "Set {time}". */
export function renderBedtime(root, onDone, { firstUse = false } = {}) {
  let value = targetOf(state.player) ?? CONFIG.sleep.defaultTarget;
  // A native select is the iPhone time wheel; times run from noon to the next noon
  // (after midnight stored as 24:00 and later, spec 4.1).
  const options = wheelTimes();
  const wheel = el('select', { class: 'time-wheel num', 'aria-label': text('S463') },
    options.map((m) => el('option', { value: String(m), selected: m === value || undefined }, hhmmFromMinutes(m))));
  const go = el('button', { type: 'button', class: 'btn btn-primary btn-main' });
  const paint = () => { go.textContent = text('L204', { time: hhmmFromMinutes(value) }); };
  wheel.addEventListener('change', () => {
    value = Number(wheel.value);
    paint();
  });
  go.addEventListener('click', async () => {
    go.disabled = true;
    const p = state.player;
    await savePlayer({
      ...p,
      sleepTarget: value,
      v8Setup: { ...(p.v8Setup || {}), bedtime: false },
    });
    onDone();
  });
  paint();
  mount(root, el('section', { class: 'full fade-in' },
    el('p', { class: 'muted small' }, dimIcon('sleep'), ' ', dimLabel('sleep')),
    el('h1', { class: 'page-title' }, text('S463')),
    el('p', { class: 'muted' }, text('S464')),
    wheel,
    el('p', { class: 'muted small' }, text('S465')),
    el('div', { class: 'full-bottom' }, firstUse ? pageDots(3, 1) : null, go)));
}
