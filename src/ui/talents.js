// Talents tab (spec 5.2): Mon–Fri | Sat–Sun, one group per practice part with its Active talents
// in anchor order, Dormant and Mastered.

import { el, mount } from '../dom.js';
import { text, raw } from '../text.js';
import { dayType, dateKey, fmtDateKey } from '../time.js';
import { dormantInfo } from '../model/roles.js';
import { fmtNumber, fmtValue } from '../format.js';
import { state } from '../store.js';
import { shownTarget } from '../model/practice.js';
import { easesTomorrow } from '../model/today.js';
import {
  STAR, challengeEntry, nextRank, openingValue, stepsToNextChallenge,
} from '../model/challenge.js';
import { PRACTICE_DIMENSIONS, dimLabel, slotUse } from '../model/dims.js';
import { anchorList, baseAnchor } from '../model/anchors.js';
import { onLongPress, segmented } from './widgets.js';
import { dimIcon } from './icons.js';
import { rankText } from './today.js';
import { talentMenu, anchorText } from './talent.js';
import { app } from './app.js';
import { pickHint, hintLine } from './hints.js';
import { seenOf, markSeen, playLater } from './anim.js';
import { CONFIG } from '../config.js';

const ui = { type: null, dormantOpen: false, masteredOpen: false };

const MARK = ''; // where today's target goes in S215, so it can be inverted

/**
 * Line 2 (5.2 item 3): anchor of the chosen day type · S215 (· Plateau). The day before the
 * talent eases (spec 6.16), today's target in it is inverted.
 */
function secondLine(t, type) {
  if (t.needsSetup) return text('S157', { talent: t.name });
  const parts = [];
  const anchor = anchorText(t, type);
  if (anchor) parts.push(anchor);
  // A Count talent: the times so far of its goal (6.26).
  const value = fmtNumber(t.kind === 'count' ? (t.count || 0) : shownTarget(t), t.wholeNumbers);
  if (value && t.goal !== null && t.goal !== undefined) parts.push(text('S215', { value: MARK, goal: fmtValue(t, t.goal) }));
  let line = parts.join(' · ');
  if (t.plateau && t.plateau.active) line += ` · ${text('S147', { step: null })}`; // "Plateau"
  const [before, after] = line.split(MARK);
  if (after === undefined) return line;
  const warn = easesTomorrow(state, t, new Date());
  return [before, warn ? el('span', { class: 'inv-value' }, value) : value, after];
}

/**
 * Line 3 (5.2 item 3): challenge progress. Not open yet: one small circle per step still needed to
 * open the next rank, counted from the current rank's value (filled = steps already made) → the
 * next letter (gray). Open: the letter in a filled box and S482. At S: ★.
 */
function progressLine(t) {
  if (t.needsSetup || !t.rankValues) return null;
  const entry = challengeEntry(state, t, new Date());
  if (entry && entry.ready) {
    return el('span', { class: 'chal-line small' },
      el('span', { class: 'chal-box' }, entry.rank === STAR ? '★' : entry.rank), ' ', el('span', { class: 'muted' }, text('S482')));
  }
  const r = nextRank(t);
  if (!r || r === STAR) return t.rank === 'S' ? el('span', { class: 'chal-line small' }, '★') : null;
  const left = stepsToNextChallenge(t);
  if (left === null) return null;
  const from = t.rankValues[t.rank];
  const total = t.step && from !== undefined
    ? Math.max(left, Math.ceil(Math.abs(openingValue(t, r) - from) / t.step - 1e-9))
    : left;
  const shown = Math.min(total, 20);
  const filled = Math.max(0, Math.min(shown, total - left));
  const dots = Array.from({ length: shown }, (_, i) => el('span', { class: 'chal-dot' }, i < filled ? '●' : '○'));
  return el('span', { class: 'chal-line small num' },
    el('span', {
      class: 'chal-dots', 'aria-hidden': 'true', 'data-id': t.id, 'data-key': `${t.rank}:${filled}`, 'data-filled': String(filled),
    }, dots), ' → ', el('span', { class: 'muted' }, r));
}

function talentRow(t, type, rerender) {
  // Eases tomorrow (6.16): line 2 becomes an inverted small box with S486.
  const warn = !t.needsSetup && easesTomorrow(state, t, new Date());
  const row = el('div', { class: 'row row-tap row-talent', role: 'button', tabindex: '0' },
    el('span', { class: 'row-main' },
      el('span', { class: 'row-label' }, el('span', { class: 'talent-name' }, t.name)),
      warn
        ? el('span', { class: 'row-sub small' }, el('span', { class: 'warn-box' }, text('S486', { value: fmtValue(t, t.target) })))
        : el('span', { class: 'row-sub muted small num' }, secondLine(t, type)),
      progressLine(t)),
    el('span', { class: 'rank-big' }, t.rank));
  onLongPress(row, () => talentMenu(t, rerender), () => app.talent(t.id));
  row.addEventListener('keydown', (e) => { if (e.key === 'Enter') app.talent(t.id); });
  return row;
}

/** Active talents of a part in anchor order (the chosen day type), then the order they were added. */
function inAnchorOrder(list, type) {
  const order = new Map(anchorList(state, type).map((a, i) => [a.id, i]));
  const pos = (t) => {
    const id = baseAnchor(state, t, type);
    return id === null ? 1e6 : (order.has(id) ? order.get(id) : 1e5);
  };
  return list.slice().sort((a, b) => pos(a) - pos(b) || a.createdAt - b.createdAt);
}

function dimGroup(dim, type, rerender) {
  const use = slotUse(state, dim);
  const inOrder = inAnchorOrder(state.talents.filter((t) => t.dimension === dim && t.role === 'active'), type);
  // Talents that ease tomorrow come first in their group (5.2).
  const now = new Date();
  const warned = inOrder.filter((t) => !t.needsSetup && easesTomorrow(state, t, now));
  const talents = [...warned, ...inOrder.filter((t) => !warned.includes(t))];
  return el('section', { class: 'group' },
    el('div', { class: 'group-title-row dim-head' },
      // The part's name opens its page (5.18).
      el('h2', { class: 'group-title' }, el('button', { type: 'button', class: 'dim-link', onclick: () => app.dimension(dim) }, dimIcon(dim), ' ', dimLabel(dim), ' ›')),
      use.open > 0 ? el('span', { class: 'muted small' }, text('S378', { n: use.open })) : null),
    talents.length ? el('div', { class: 'group-card' }, talents.map((t) => talentRow(t, type, rerender))) : null,
    use.open === 0 ? el('p', { class: 'muted small group-note' }, text('S379', { dimension: dimLabel(dim) })) : null);
}

function foldGroup(key, label, list, onRow, { mark = '', sub = null } = {}) {
  if (!list.length) return null;
  const rows = [el('button', {
    type: 'button',
    class: 'row row-tap',
    'aria-expanded': ui[key] ? 'true' : 'false',
    onclick: () => {
      ui[key] = !ui[key];
      app.refresh({ force: true });
    },
  }, el('span', { class: 'row-label' }, mark, label), el('span', { class: 'row-value muted' }, String(list.length)), el('span', { class: 'chev muted' }, '›'))];
  if (ui[key]) {
    for (const t of list) {
      rows.push(el('button', { type: 'button', class: 'row row-tap', onclick: () => onRow(t) },
        el('span', { class: 'row-main' },
          el('span', { class: 'row-label' }, `${t.name} · ${rankText(t)}`),
          sub ? sub(t) : null)));
    }
  }
  return el('section', { class: 'group' }, el('div', { class: 'group-card' }, rows));
}

export function renderTalentsTab(root) {
  const rerender = () => app.refresh({ force: true });
  if (!ui.type) ui.type = dayType(new Date());
  const seg = segmented([{ value: 'weekday', label: raw('L183')[0] }, { value: 'weekend', label: raw('L183')[1] }], ui.type, (v) => {
    ui.type = v;
    rerender();
  });
  const dormant = state.talents.filter((t) => t.role === 'dormant');
  // Dormant (5.2, 6.18): how long each keeps its target; on its last day the list opens and that line is inverted.
  const now = new Date();
  const info = new Map(dormant.map((t) => [t.id, dormantInfo(t, now, state.player)]));
  if (dormant.some((t) => info.get(t.id).lastDay) && ui.dormantAuto !== dateKey(now)) {
    ui.dormantOpen = true;
    ui.dormantAuto = dateKey(now);
  }
  const dormantSub = (t) => {
    const d = info.get(t.id);
    if (d.keeps) return null; // Count (6.26): nothing to lose while dormant
    if (d.days >= CONFIG.awakenFindStartDays) return el('span', { class: 'row-sub muted small' }, text('S547'));
    const line = text('S546', { date: fmtDateKey(d.until) });
    return el('span', { class: 'row-sub small' }, d.lastDay ? el('span', { class: 'warn-box' }, line) : el('span', { class: 'muted' }, line));
  };
  const mastered = state.talents.filter((t) => t.role === 'mastered');
  // First time any talent is listed: S516 under the title row (3.1).
  const hint = state.talents.some((t) => t.role === 'active') ? pickHint('tab:talents', ['S516']) : null;
  mount(root, el('div', { class: 'tab-page fade-in' },
    el('header', { class: 'page-head-tab' },
      el('h1', { class: 'big-title' }, raw('L81')[1]),
      el('button', {
        type: 'button', class: 'icon-btn plus', 'aria-label': raw('L20'), onclick: () => app.addTalent(),
      }, '+')),
    hint ? hintLine(hint) : null,
    // No talent at all (3.1 empty state): S165 and Add your first talent.
    state.talents.length ? null : el('div', { class: 'empty-state' },
      el('p', { class: 'muted' }, text('S165')),
      el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: () => app.addTalent() }, raw('L109'))),
    seg.node,
    ...PRACTICE_DIMENSIONS.map((dim) => dimGroup(dim, ui.type, rerender)),
    foldGroup('dormantOpen', raw('L91'), dormant, (t) => app.talent(t.id), { sub: dormantSub }),
    foldGroup('masteredOpen', raw('L181')[3], mastered, (t) => app.mastered(t.id), { mark: '✓ ' })));
  fillNewDots(root);
}

/**
 * Talents (3.3): a talent whose challenge dots grew since Talents was last seen fills its new dots
 * once (200 ms). The last seen dots are kept in animSeen.talentsDots.
 */
function fillNewDots(root) {
  const seen = seenOf('talentsDots') || {};
  const next = { ...seen };
  let changed = false;
  for (const box of root.querySelectorAll('.chal-dots[data-id]')) {
    const { id, key } = box.dataset;
    const filled = Number(box.dataset.filled);
    const before = seen[id];
    if (before !== key) {
      const [rank, n] = String(before || '').split(':');
      const from = before && rank === key.split(':')[0] ? Number(n) : filled;
      [...box.children].slice(from, filled).forEach((d, i) => playLater(d, 'dot-fill', CONFIG.animDelayMs + i * 80));
      next[id] = key;
      changed = true;
    }
  }
  if (changed) markSeen({ talentsDots: next });
}
