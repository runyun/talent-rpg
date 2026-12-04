// The jackpot screen (spec 7.8, 3.3): shown once on the next open after you won a jackpot, after
// the morning question and before Today. Inverted, full screen; closes only with Wow, thanks.
// Animation (1 s after it opens): the burst spreads, Jackpot pops, the 3 balls drop one by one,
// the number counts up, then the companions' congratulations fade in. Each part <= 300 ms.

import { el, mount, svg } from '../dom.js';
import { text, raw } from '../text.js';
import { CONFIG } from '../config.js';
import { state, savePlayer } from '../store.js';
import { congratsBlock } from './companions.js';
import { balls } from './vault.js';

const reduceMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The jackpot waiting to be shown, or null. */
export function jackpotDue() {
  const list = (state.player && state.player.pendingJackpotScreen) || [];
  return list.length ? list[0] : null;
}

/** 16 rays (long and short) and 12 dots around a star. */
function burst() {
  let marks = '';
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI) / 8;
    const long = i % 2 === 0;
    const r1 = 34;
    const r2 = long ? 60 : 50;
    const x1 = 100 + r1 * Math.cos(a);
    const y1 = 100 + r1 * Math.sin(a);
    const x2 = 100 + r2 * Math.cos(a);
    const y2 = 100 + r2 * Math.sin(a);
    marks += `<line class="jp-ray" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke-width="${long ? 4 : 2.5}"/>`;
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6 + 0.26;
    marks += `<circle class="jp-ray" cx="${(100 + 78 * Math.cos(a)).toFixed(1)}" cy="${(100 + 78 * Math.sin(a)).toFixed(1)}" r="${i % 2 ? 3 : 2}"/>`;
  }
  marks += '<path class="jp-star" d="M100 72 L108 92 L130 92 L112 105 L119 127 L100 114 L81 127 L88 105 L70 92 L92 92 Z"/>';
  const node = svg(marks, '0 0 200 200');
  node.classList.add('jp-burst');
  return node;
}

/** Count a number up from 0 in about 300 ms (straight to the value with Reduce Motion). */
function countUp(node, to) {
  if (reduceMotion()) {
    node.textContent = text('S499', { m: to });
    return;
  }
  const start = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - start) / 300);
    node.textContent = text('S499', { m: Math.round(to * k) });
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function renderJackpot(root, onDone) {
  const jp = jackpotDue();
  if (!jp) {
    onDone();
    return;
  }
  const d = (state.draws || []).find((x) => x.draw === jp.draw);
  const now = Math.min(CONFIG.vault.jackpotNow, jp.amount);
  const share = jp.amount ? now / jp.amount : 1;
  const amount = el('span', { class: 'jp-amount num' }, text('S499', { m: 0 }));
  const cheer = congratsBlock('C6', `jackpot|${jp.draw}`, {}, { count: 2 });
  const ballRow = d ? balls(d.numbers, { filled: true }) : null;
  const screen = el('section', { class: 'finish inverse jackpot anim-wait fade-in' },
    el('div', { class: 'finish-body jp-body' },
      el('p', { class: 'muted small jp-top' }, text('S360', { draw: jp.draw })),
      burst(),
      el('h1', { class: 'jp-title' }, raw('L177')),
      ballRow,
      el('p', { class: 'muted small' }, text('S361')),
      el('p', { class: 'jp-sum' }, amount, ' ', el('span', { class: 'muted' }, raw('L174')[1])),
      el('div', { class: 'jp-paid' },
        el('span', { class: 'bar' }, el('span', { class: 'bar-fill', style: `width:${Math.round(share * 100)}%` })),
        el('div', { class: 'jp-paid-labels muted small' },
          el('span', { class: 'num' }, text('S362', { m: now })),
          el('span', {}, text('S363')))),
      cheer ? el('div', { class: 'jp-cheer' }, cheer) : null),
    el('div', { class: 'full-bottom' },
      el('button', {
        type: 'button',
        class: 'btn btn-primary btn-main',
        onclick: async () => {
          const p = state.player;
          await savePlayer({ ...p, pendingJackpotScreen: (p.pendingJackpotScreen || []).filter((x) => x.draw !== jp.draw) });
          onDone();
        },
      }, raw('L178'))));
  if (ballRow) [...ballRow.children].forEach((b, i) => { b.style.animationDelay = `${600 + i * 150}ms`; });
  mount(root, screen);
  setTimeout(() => {
    screen.classList.remove('anim-wait');
    setTimeout(() => countUp(amount, jp.amount), reduceMotion() ? 0 : 1050);
  }, CONFIG.animDelayMs);
}
