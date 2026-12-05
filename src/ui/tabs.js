// World tab (spec 5.4), Me tab (5.5) and Settings (5.10).

import { el, mount, svg } from '../dom.js';
import { text, raw, title as titleEntry } from '../text.js';
import { APP_VERSION } from '../version.js';
import { ITEMS } from '../strings.js';
import { THEME_IDS, DEFAULT_THEME } from '../themes.js';
import { roomCard } from './room.js';
import { dateKey } from '../time.js';
import { DIMENSIONS, dimLabel, allRings } from '../model/dims.js';
import { titleCount } from '../model/titles.js';
import { openTitleSheet } from './titles.js';
import { dimRing, MANA_ICON } from './icons.js';
import { fmtNumber } from '../format.js';
import {
  countUp, markSeen, seenOf, playLater,
} from './anim.js';
import { CONFIG } from '../config.js';
import { copyData, shareData } from './copyData.js';
import { applyMotion } from '../motion.js';
import {
  state, saveSettings, addMetric, resetAllData,
} from '../store.js';
import { renderFeedSection, renderCompanionsSection, companionsOn } from './companions.js';
import {
  renderVaultSection, luckyLabel, luckyNumbersSheet, vaultVisible,
} from './vault.js';
import {
  backButton, group, navRow, toggle, openSheet, closeSheet, showNote, segmented, explain, cancelButton,
} from './widgets.js';
import { app } from './app.js';
import { coachRowValue } from './coach.js';

// ---- World ----

let worldView = 'feed';

/** World (5.4): Feed | Companions | Vault; no Vault before it unlocks; only Vault when companions are off. */
export function renderWorld(root) {
  const feed = companionsOn();
  const vault = vaultVisible();
  if (!feed) worldView = 'vault';
  if (!vault && worldView === 'vault') worldView = 'feed';
  const L140 = raw('L140');
  const options = feed
    ? [{ value: 'feed', label: L140[0] }, { value: 'companions', label: L140[1] }, ...(vault ? [{ value: 'vault', label: L140[2] }] : [])]
    : [];
  const seg = options.length ? segmented(options, worldView, (v) => { worldView = v; app.refresh(); }) : null;
  let body;
  if (worldView === 'vault') body = renderVaultSection();
  else if (worldView === 'companions') body = renderCompanionsSection();
  else body = renderFeedSection(() => { worldView = 'companions'; app.refresh(); });
  mount(root, el('div', { class: 'tab-page fade-in' },
    el('header', { class: 'page-head-tab' }, el('h1', { class: 'big-title' }, raw('L81')[2])),
    seg ? seg.node : null,
    body));
  worldMotion(root);
}

/**
 * World (3.3), since it was last opened: new Feed items slide in from the top (animSeen.feedAt);
 * the Vault pool counts up from the number seen last (animSeen.poolSeen; a smaller one just shows).
 */
function worldMotion(root) {
  const now = new Date();
  if (worldView === 'feed') {
    const last = seenOf('feedAt');
    const at = `${dateKey(now)} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (last) {
      [...root.querySelectorAll('.feed-item[data-at]')].filter((r) => r.dataset.at > last)
        .forEach((r, i) => playLater(r, 'slide-in-top', CONFIG.animDelayMs + i * 60));
    }
    if (last !== at) markSeen({ feedAt: at });
  }
  if (worldView === 'vault') {
    const node = root.querySelector('.pool-num');
    if (!node) return;
    const pool = Number(node.textContent) || 0;
    const last = seenOf('poolSeen');
    if (typeof last === 'number' && last < pool) countUp(node, last, pool, 300, { fmt: (n) => String(n) });
    const patch = {};
    if (last !== pool) patch.poolSeen = pool;
    // The players of this draw count up too (S542).
    const pn = root.querySelector('.players-num');
    if (pn) {
      const players = Number(pn.textContent) || 0;
      const seen = seenOf('playersSeen');
      if (typeof seen === 'number' && seen < players) countUp(pn, seen, players, 300, { fmt: (n) => String(n) });
      if (seen !== players) patch.playersSeen = players;
    }
    if (Object.keys(patch).length) markSeen(patch);
  }
}

/** Open World on the Vault (S183 on the finish screen). */
export function showVault() {
  worldView = 'vault';
}

/** World opens on Companions next time (The Ascendant N46, 5.22). */
export function showCompanions() {
  worldView = 'companions';
}

// ---- Me ----

/** Has a feature of Me appeared yet? 'mana' | 'checkup' | 'titles' | 'monthly' (spec 5.5). */
export function disclosed(what) {
  return Boolean(state.player.disclosure && state.player.disclosure[what]);
}

/**
 * Features that appear with progress (spec 5.5): Mana (with Room and Appearance) once any Mana
 * was earned, Titles once a title was earned, Coach report after the first practice. Monthly
 * reviews are marked by their screen. Returns the new player or null.
 */
export function disclosureUpdate(p, now = new Date()) {
  const d = { ...(p.disclosure || {}) };
  const day = dateKey(now);
  const owned = p.owned || {};
  const hadMana = (p.mana || 0) > 0 || (owned.themes || []).length > 1 || (owned.finishEffects || []).length > 1
    || (owned.stories || []).length > 0 || (p.keepsakes || []).length > 0 || Object.keys(p.dimFirstLv || {}).length > 0;
  let changed = false;
  if (!d.mana && hadMana) {
    d.mana = day;
    changed = true;
  }
  if (!d.titles && (p.titles || []).length) {
    d.titles = day;
    changed = true;
  }
  // Coach report: after the first practice (5.5).
  if (!d.checkup && state.sessions && state.sessions.length) {
    d.checkup = day;
    changed = true;
  }
  return changed ? { ...p, disclosure: d } : null;
}

/** The parts card (5.5 item 2): five rings with names (the last grace day inverted). */
function partsCard(now) {
  const rings = allRings(state, now);
  return el('section', { class: 'card me-parts' },
    el('div', { class: 'me-rings' }, DIMENSIONS.map((dim) => el('button', {
      type: 'button',
      class: `me-ring${rings[dim].last ? ' is-last' : ''}`,
      onclick: () => (dim === 'sleep' ? app.sleep() : app.dimension(dim)),
    }, dimRing(dim, rings[dim], { size: 52 }), el('span', { class: `small${rings[dim].last ? '' : ' muted'}` }, dimLabel(dim))))));
}

/**
 * Mana on the right of the title (5.5 item 1). When it grew since Me was last seen, the number
 * counts up from the old one (3.3, animSeen.meMana); a smaller number (spent) just changes.
 */
function manaHead() {
  const mana = state.player.mana || 0;
  const seen = state.player.animSeen && state.player.animSeen.meMana;
  const num = el('span', { class: 'num me-mana-num' }, fmtNumber(typeof seen === 'number' && seen < mana ? seen : mana, true));
  if (typeof seen === 'number' && seen < mana) countUp(num, seen, mana, 300);
  if (seen !== mana) markSeen({ meMana: mana });
  return el('span', { class: 'me-mana', role: 'img', 'aria-label': text('S513', { n: fmtNumber(mana, true) }) },
    svg(MANA_ICON), num);
}

/** The title in use under the big title (5.5 item 1); tapped, its sheet (5.1.7). None when no title is in use. */
function titleLine() {
  const id = state.player.titleInUse;
  const e = id && titleEntry(id);
  if (!e) return null;
  return el('button', { type: 'button', class: 'me-title serif clip', onclick: () => openTitleSheet() }, e.name);
}

export async function renderMe(root) {
  const L82 = raw('L82');
  const L142 = raw('L142');
  const now = new Date();
  const titles = titleCount(state.player);
  const mana = disclosed('mana');
  mount(root, el('div', { class: 'tab-page fade-in' },
    el('header', { class: 'page-head-tab me-head' }, el('h1', { class: 'big-title' }, raw('L81')[3]), mana ? manaHead() : null),
    titleLine(),
    partsCard(now),
    group(L142[0], [
      disclosed('checkup') || state.sessions.length ? navRow(L82[0], coachRowValue(now), () => app.coach()) : null,
      navRow(L82[1], null, () => app.history()),
      disclosed('titles') ? navRow(L82[2], text('S425', titles), () => app.titles()) : null,
    ]),
    mana ? group(L142[1], [
      roomCard(),
      navRow(L82[3], themeName(), () => app.appearance()),
    ]) : null,
    group(L142[2], [
      navRow(L82[4], null, () => app.guide()),
      navRow(L82[5], null, () => app.settings()),
    ])));
}

function themeName() {
  const id = (state.player.equipped && state.player.equipped.theme) || DEFAULT_THEME;
  const i = THEME_IDS.indexOf(id);
  return ITEMS.themes[i === -1 ? 0 : i];
}

// ---- Reset all data (5.10.1): type RESET to confirm; gray only, no red ----

function resetSheet() {
  const input = el('input', {
    type: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
  });
  const reset = el('button', { type: 'button', class: 'btn btn-primary btn-main', disabled: true }, raw('L164'));
  input.addEventListener('input', () => { reset.disabled = input.value.trim().toUpperCase() !== 'RESET'; });
  reset.addEventListener('click', async () => {
    if (reset.disabled) return;
    reset.disabled = true;
    try {
      await resetAllData();
    } catch {
      closeSheet({ instant: true });
      app.home();
      showNote(text('S317'));
      return;
    }
    window.location.reload();
  });
  openSheet([
    el('h2', { class: 'sheet-title' }, text('S312')),
    el('p', {}, text('S313')),
    el('p', { class: 'small muted' }, text('S314')),
    input,
    reset,
    cancelButton(),
  ]);
}

// ---- Settings ----

/** About your data (5.10): back to Settings, the title, S54; no buttons. */
export function renderAboutData(root) {
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back(), raw('L82')[5])),
    el('h1', { class: 'page-title' }, raw('L69')[4]),
    el('p', { class: 'about-data' }, text('S54'))));
}

export async function renderSettings(root) {
  const items = raw('L69');
  const vaultOn = !(state.settings && state.settings.vaultOn === false);
  // Each switch is recorded for the validation data (spec 10).
  const setting = (label, on, key, what) => el('label', { class: 'row' },
    el('span', { class: 'row-label' }, label),
    toggle(on, async (v) => {
      await saveSettings({ ...state.settings, [key]: v });
      addMetric({
        type: 'toggle', what, on: v, at: Date.now(),
      });
      app.refresh();
    }, label));

  // Lucky numbers before the vault opens: gray; a tap says why (S268, spec 3.1).
  const lucky = state.player.vaultUnlocked
    ? navRow(items[2], luckyLabel(), () => luckyNumbersSheet(() => app.refresh()))
    : el('button', { type: 'button', class: 'row row-tap row-off', 'aria-disabled': 'true', onclick: () => explain(text('S268')) },
      el('span', { class: 'row-label muted' }, items[2]),
      el('span', { class: 'row-value muted' }, raw('L83')[0]));
  const L229 = raw('L229');
  const motion = segmented([{ value: 'full', label: L229[2] }, { value: 'reduced', label: L229[3] }],
    (state.settings && state.settings.animations) || 'full', async (v) => {
      await saveSettings({ ...state.settings, animations: v });
      applyMotion(v);
    });

  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, raw('L82')[5]),
    // Practice (5.10): Auto-close finish screen (off by default) and Day-end card (on by default).
    group(raw('L170')[0], [
      el('label', { class: 'row' },
        el('span', { class: 'row-label' }, raw('L170')[1]),
        toggle(Boolean(state.settings && state.settings.finishAutoClose === true), async (v) => {
          await saveSettings({ ...state.settings, finishAutoClose: v });
          app.refresh();
        }, raw('L170')[1])),
      el('p', { class: 'row-note muted small' }, text('S331')),
      // Day-end card (5.10, 7.13): on by default.
      el('label', { class: 'row' },
        el('span', { class: 'row-label' }, raw('L269')),
        toggle(!(state.settings && state.settings.dayEndCard === false), async (v) => {
          await saveSettings({ ...state.settings, dayEndCard: v });
          app.refresh();
        }, raw('L269'))),
      el('p', { class: 'row-note muted small' }, text('S609')),
    ]),
    // Display: Animations Full | Reduced (3.3).
    group(L229[0], [
      el('div', { class: 'row' }, el('span', { class: 'row-label' }, L229[1]), motion.node),
    ], { note: text('S514') }),
    group(raw('L93')[4], [
      setting(items[0], companionsOn(), 'companionsOn', 'companions'),
      setting(items[1], vaultOn, 'vaultOn', 'vault'),
      lucky,
    ], { note: null }),
    group(raw('L157'), [
      // About your data (5.10): a page of its own with S54.
      navRow(items[4], null, () => app.aboutData()),
      el('button', { type: 'button', class: 'row row-tap', onclick: async () => { if (await copyData()) explain(text('S90')); } }, el('span', { class: 'row-label' }, raw('L78'))),
      el('button', { type: 'button', class: 'row row-tap', onclick: async () => { if ((await shareData()) === 'copied') explain(text('S90')); } }, el('span', { class: 'row-label' }, raw('L232'))),
      navRow(raw('L163'), null, resetSheet),
    ]),
    el('p', { class: 'muted small num page-end' }, text('S64', { version: APP_VERSION }))));
}
