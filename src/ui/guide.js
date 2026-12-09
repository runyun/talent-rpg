// Guide (spec 5.12): How it works (10 steps) and one row per feature; Locked / Off (L83) only
// when a feature is not open.
// Explains only: no "unlock now" buttons, progress hints or countdowns.

import { el, mount } from '../dom.js';
import {
  raw, text, guide, how, dimension, GUIDE_KEYS, HOW_KEYS,
} from '../text.js';
import { DIMENSIONS, dimKey, dimLabel } from '../model/dims.js';
import { dimIcon } from './icons.js';
import { state } from '../store.js';
import { companionsOn } from './companions.js';
import { disclosed } from './tabs.js';
import { backButton, group, navRow } from './widgets.js';
import { app } from './app.js';
import { reduceMotion } from '../motion.js';

// Groups in L93 order (index 1-6); the group of each feature is in the copy (G series).
const GROUPS = ['Practice', 'Growth', 'Records', 'World', 'Rewards', 'Gestures'];

/** Has the feature been met yet? Features without an Unlock line are open from the start. */
const UNLOCKED = {
  G18: () => state.talents.some((t) => t.challenge && (t.challenge.openRank || t.challenge.lastAttemptDate)),
  G19: () => state.talents.some((t) => t.plateau && (t.plateau.active || t.plateau.since)),
  // Coach report and Experiments: after the first practice (5.5, G28, G38).
  G28: () => disclosed('checkup') || state.sessions.length > 0,
  G38: () => disclosed('checkup') || state.sessions.length > 0,
  G39: () => disclosed('checkup') || state.sessions.length > 0,
  G29: () => disclosed('monthly'), // after the first monthly review was saved
  G09: () => disclosed('mana'), // after the first Mana
  G22: () => disclosed('mana'),
  G42: () => disclosed('mana'),
  G12: () => Boolean(state.player.vaultUnlocked),
};

/** Settings that switch a feature off (G11 Companions, G24 stories, G12 System Vault). */
const OFF = {
  G11: () => !companionsOn(),
  G24: () => !companionsOn(),
  G12: () => Boolean(state.settings && state.settings.vaultOn === false),
};

/** 'open' | 'locked' | 'off' */
export function guideStatus(key) {
  if (OFF[key] && OFF[key]()) return 'off';
  if (!guide(key).unlock) return 'open';
  return UNLOCKED[key] && UNLOCKED[key]() ? 'open' : 'locked';
}

/** Under G26 Five rings: each part with its meaning and examples (D01-D05). */
function partsList() {
  return el('div', { class: 'stack' }, DIMENSIONS.map((dim) => {
    const d = dimension(dimKey(dim));
    return el('div', { class: 'row-media' }, dimIcon(dim),
      el('span', {}, el('p', { class: 'small' }, `${dimLabel(dim)} · ${d.meaning}`), el('p', { class: 'muted small' }, d.examples)));
  }));
}

// ---- Gesture demos (5.12, 3.3): a small screen and a finger dot doing the gesture, once ----

const GESTURE_DEMOS = ['G31', 'G32', 'G33', 'G34', 'G36', 'G42'];

/**
 * A small demo above a gesture's text: plays once when the row opens; a tap on it plays it again;
 * it never loops. With Reduced animations only the last frame shows.
 */
function gestureDemo(key) {
  const node = el('span', {
    class: `gx gx-${key.toLowerCase()}`,
    role: 'button',
    'aria-hidden': 'true',
  },
  el('span', { class: 'gx-screen' },
    el('span', { class: 'gx-page' },
      el('span', { class: 'gx-top' },
        el('span', { class: 'gx-date' }),
        el('span', { class: 'gx-rings' }, [0, 1, 2, 3, 4].map((i) => el('span', { class: `gx-ring${i === 2 ? ' gx-ring-on' : ''}` })))),
      el('span', { class: 'gx-rows' }, [0, 1, 2].map((i) => el('span', { class: `gx-row${i === 1 ? ' gx-row-on' : ''}` },
        i === 1 ? el('span', { class: 'gx-del' }) : null)))),
    el('span', { class: 'gx-panel' }),
    el('span', { class: 'gx-finger' })));
  const play = () => {
    node.classList.remove('gx-play', 'gx-end');
    if (reduceMotion()) {
      node.classList.add('gx-end');
      return;
    }
    void node.offsetWidth; // restart the animation
    node.classList.add('gx-play');
  };
  node.addEventListener('click', (e) => {
    e.stopPropagation();
    play();
  });
  return { node, play };
}

export function renderGuide(root) {
  const L83 = raw('L83');
  const L93 = raw('L93');
  const groups = GROUPS.map((name, gi) => group(L93[gi + 1], GUIDE_KEYS.filter((k) => guide(k).group === name).map((key) => {
    const g = guide(key);
    const st = guideStatus(key);
    const demo = GESTURE_DEMOS.includes(key) ? gestureDemo(key) : null;
    const details = el('div', { class: 'row-details', hidden: true },
      demo ? demo.node : null,
      el('p', { class: 'small' }, g.text),
      st === 'locked' ? el('p', { class: 'muted small' }, g.unlock) : null,
      key === 'G26' ? partsList() : null);
    const row = el('button', {
      type: 'button',
      class: 'row row-tap row-guide',
      'aria-expanded': 'false',
      onclick: () => {
        details.hidden = !details.hidden;
        row.setAttribute('aria-expanded', details.hidden ? 'false' : 'true');
        if (demo && !details.hidden) demo.play();
      },
    },
    el('span', { class: 'row-main' }, el('span', { class: 'row-label' }, g.title), details),
    st === 'open' ? null : el('span', { class: 'tag tag-frame small' }, st === 'off' ? L83[1] : L83[0]));
    return row;
  })));

  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, raw('L82')[4]),
    group(null, [navRow(L93[0], text('L156', { n: HOW_KEYS.length }), () => app.howItWorks())]),
    ...groups));
}

export function renderHowItWorks(root) {
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.guide())),
    el('h1', { class: 'page-title' }, raw('L93')[0]),
    el('ol', { class: 'how' }, HOW_KEYS.map((key) => {
      const h = how(key);
      return el('li', { class: 'how-step' },
        el('p', { class: 'row-label' }, h.title),
        el('p', { class: 'small' }, h.text),
        el('p', { class: 'muted small' }, h.example));
    }))));
}
