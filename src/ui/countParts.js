// Parts of the screens of a Count talent (spec 6.26): the times so far with "/ {goal} times"
// (S651), the bar to the next rank with S652, and the goal picker of 5.6.3 (Add talent page 5 and
// the talent page's Goal sheet).

import { el } from '../dom.js';
import { text, raw } from '../text.js';
import { CONFIG } from '../config.js';
import { fmtNumber } from '../format.js';
import {
  nextMark, countRankValues, regoal, monthsToS,
} from '../model/count.js';

const MAX_SEGMENTS = 30; // more times than this between two ranks: one plain bar

/** S652 "Rank B at 30 · 7 more" (after S: "★ at 75 · 4 more"). */
export function nextLine(t) {
  const m = nextMark(t);
  return m.star
    ? text('S652_STAR', { value: fmtNumber(m.value, true), n: m.more })
    : text('S652', { rank: m.rank, value: fmtNumber(m.value, true), n: m.more });
}

/** S652 in two parts for the finish screen's preview: "Rank B at 30" and "7 more". */
export function nextLineParts(t) {
  const [a, ...b] = nextLine(t).split(' · ');
  return [a, b.join(' · ')];
}

/**
 * The big number of a Count talent (5.1.1 item 11, 5.8 item 2): the times so far and, muted,
 * "/ {goal} times" (S651). Same classes as today's target, so the themes draw it the same way.
 */
export function countTarget(t, value = t.count || 0) {
  const n = fmtNumber(value, true);
  return el('div', { class: 'card-target count-target' },
    el('span', { class: 'target-line' },
      el('span', { class: 'target-big num' },
        el('span', { class: 'target-num' }, [...n].map((ch) => el('span', { class: 'dg' }, ch))),
        el('span', { class: 'target-unit muted' }, ` ${text('S651', { goal: fmtNumber(t.goal, true) })}`))));
}

/**
 * The bar from the current rank to the next (5.1.1 item 11): one segment per time, the ones done
 * filled; then S652 in gray.
 */
export function countBar(t) {
  const m = nextMark(t);
  const span = Math.max(1, m.value - m.from);
  const done = Math.min(span, Math.max(0, (t.count || 0) - m.from));
  const bar = span <= MAX_SEGMENTS
    ? el('span', { class: 'count-segs', 'aria-hidden': 'true' },
      Array.from({ length: span }, (_, i) => el('span', { class: `count-seg${i < done ? ' on' : ''}` })))
    : el('span', { class: 'bar count-plain', 'aria-hidden': 'true' }, el('span', { class: 'bar-fill', style: `width:${Math.round((done / span) * 100)}%` }));
  return el('div', { class: 'count-next' }, bar, el('p', { class: 'muted small num' }, nextLine(t)));
}

/**
 * The two kinds (5.6 page 3, 5.8.6): Measured and Count as cards, one picked (thick frame, ✓).
 * onPick(kind) after a tap. Returns { node, value() }.
 */
export function kindCards(kind, onPick = () => {}) {
  let on = kind;
  const L292 = raw('L292');
  const node = el('div', { class: 'kind-cards', role: 'radiogroup' });
  const paint = () => {
    node.replaceChildren(...[['measured', 'S643', 'S644'], ['count', 'S645', 'S646']].map(([k, line, ex], i) => el('button', {
      type: 'button',
      class: `kind-card${on === k ? ' on' : ''}`,
      role: 'radio',
      'aria-checked': on === k ? 'true' : 'false',
      onclick: () => {
        on = k;
        paint();
        onPick(k);
      },
    },
    on === k ? el('span', { class: 'kind-tick', 'aria-hidden': 'true' }, '✓') : null,
    el('b', {}, L292[i]),
    el('p', {}, text(line)),
    el('p', { class: 'muted small' }, text(ex)))));
  };
  paint();
  return { node, value: () => on };
}

/**
 * The goal picker of 5.6.3: the goal big (light, about 72pt) with "times" under it, − and + (one
 * each; held, it keeps going; tap the number to type), the six ranks on the way (L294) and S650.
 * talent: the talent whose reached ranks stay (the Goal sheet), or null (a new talent).
 * Returns { node, value() }; onChange(goal) after each change.
 */
export function goalPicker({
  goal, min = CONFIG.count.minGoal, talent = null, onChange = () => {}, months: showMonths = true,
}) {
  let value = Math.max(min, Math.round(goal || CONFIG.count.defaultGoal));
  const input = el('input', {
    type: 'text', inputmode: 'numeric', class: 'num goal-input', value: String(value), autocomplete: 'off', 'aria-label': raw('L296')[0],
  });
  const cells = el('div', { class: 'goal-ranks' });
  const months = el('p', { class: 'muted small' });
  const paint = () => {
    const values = talent ? regoal(talent, value).rankValues : countRankValues(value);
    cells.replaceChildren(...CONFIG.ranks.map((r) => el('span', { class: 'goal-rank' },
      el('b', { class: 'serif goal-letter' }, r),
      el('span', { class: 'muted small num' }, fmtNumber(values[r], true)))));
    months.textContent = text('S650', { n: monthsToS(value) });
  };
  const set = (v) => {
    value = Math.max(min, Math.round(v));
    input.value = String(value);
    paint();
    onChange(value);
  };
  input.addEventListener('input', () => {
    const v = parseInt(input.value.replace(/[^\d]/g, ''), 10);
    if (Number.isFinite(v) && v >= min) {
      value = v;
      paint();
      onChange(value);
    }
  });
  input.addEventListener('blur', () => set(value));
  const holdButton = (label, delta) => {
    const b = el('button', { type: 'button', class: 'btn goal-btn', 'aria-label': label }, label);
    let timer = null;
    let repeated = false;
    const stop = () => {
      clearTimeout(timer);
      timer = null;
    };
    b.addEventListener('pointerdown', () => {
      repeated = false;
      const tick = (wait) => {
        timer = setTimeout(() => {
          repeated = true;
          set(value + delta);
          tick(80);
        }, wait);
      };
      tick(450);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((e) => b.addEventListener(e, stop));
    b.addEventListener('click', () => {
      if (!repeated) set(value + delta);
      repeated = false;
    });
    return b;
  };
  paint();
  const node = el('div', { class: 'goal-picker' },
    el('div', { class: 'goal-row' },
      holdButton('−', -1),
      el('span', { class: 'goal-value' }, input, el('span', { class: 'muted small' }, raw('L293'))),
      holdButton('+', 1)),
    el('p', { class: 'muted small goal-why' }, text('S660')),
    el('div', { class: 'card goal-card' }, el('p', { class: 'muted small' }, raw('L294')), cells),
    showMonths ? months : null);
  return { node, value: () => value };
}
