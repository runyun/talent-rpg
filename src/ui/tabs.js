// World tab (spec 5.4), Me tab (5.5) and Settings (5.10).

import { el, mount } from '../dom.js';
import { text, raw } from '../text.js';
import { APP_VERSION } from '../version.js';
import { ITEMS } from '../strings.js';
import { THEME_IDS, DEFAULT_THEME } from '../themes.js';
import { roomCard } from './room.js';
import { dateKey } from '../time.js';
import { DIMENSIONS, dimLabel, allRings } from '../model/dims.js';
import { titleCount } from '../model/titles.js';
import { dimRing } from './icons.js';
import { checkupData } from './checkup.js';
import { reviewCount } from './periods.js';
import { copyData } from './copyData.js';
import {
  state, saveSettings, addMetric, resetAllData,
} from '../store.js';
import { renderFeedSection, renderCompanionsSection, companionsOn } from './companions.js';
import {
  renderVaultSection, luckyLabel, luckyNumbersSheet, vaultVisible,
} from './vault.js';
import {
  backButton, group, navRow, infoRow, toggle, openSheet, closeSheet, showNote, segmented,
} from './widgets.js';
import { app } from './app.js';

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
  else body = renderFeedSection();
  mount(root, el('div', { class: 'tab-page fade-in' },
    el('header', { class: 'page-head-tab' }, el('h1', { class: 'big-title' }, raw('L81')[2])),
    seg ? seg.node : null,
    body));
}

/** Open World on the Vault (S183 on the finish screen). */
export function showVault() {
  worldView = 'vault';
}

// ---- Me ----

/** Has a feature of Me appeared yet? 'mana' | 'checkup' | 'titles' | 'monthly' (spec 5.5). */
export function disclosed(what) {
  return Boolean(state.player.disclosure && state.player.disclosure[what]);
}

/**
 * Features that appear with progress (spec 5.5): Mana (with Room and Appearance) once any Mana
 * was earned, Titles once a title was earned. Check-up and Monthly reviews are marked by their
 * screens. Returns the new player or null.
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
  return changed ? { ...p, disclosure: d } : null;
}

/** The parts card: five rings with names (the last grace day inverted), then Mana. */
function partsCard(now) {
  const rings = allRings(state, now);
  return el('section', { class: 'card me-parts' },
    el('div', { class: 'me-rings' }, DIMENSIONS.map((dim) => el('button', {
      type: 'button',
      class: `me-ring${rings[dim].last ? ' is-last' : ''}`,
      onclick: () => (dim === 'sleep' ? app.sleep() : app.dimension(dim)),
    }, dimRing(dim, rings[dim], { size: 52 }), el('span', { class: `small${rings[dim].last ? '' : ' muted'}` }, dimLabel(dim))))),
    disclosed('mana') ? el('hr', { class: 'rule' }) : null,
    disclosed('mana') ? el('div', { class: 'mana-line' }, el('span', {}, raw('L141')), el('span', { class: 'mana-num num' }, String(state.player.mana || 0))) : null);
}

export async function renderMe(root) {
  const L82 = raw('L82');
  const now = new Date();
  const tips = disclosed('checkup') ? (await checkupData(now)).tips.length : 0;
  const reviews = disclosed('monthly') ? await reviewCount() : 0;
  const titles = titleCount(state.player);
  mount(root, el('div', { class: 'tab-page fade-in' },
    el('header', { class: 'page-head-tab' }, el('h1', { class: 'big-title' }, raw('L81')[3])),
    partsCard(now),
    disclosed('mana') ? roomCard() : null,
    group(raw('L142')[1], [
      navRow(L82[0], null, () => app.history()),
      disclosed('checkup') ? navRow(L82[1], tips ? text('S424', { n: tips }) : null, () => app.checkup()) : null,
      disclosed('titles') ? navRow(L82[2], text('S425', titles), () => app.titles()) : null,
      disclosed('monthly') ? navRow(L82[3], String(reviews), () => app.reviews()) : null,
    ]),
    group(raw('L142')[2], [
      disclosed('mana') ? navRow(L82[4], themeName(), () => app.appearance()) : null,
      navRow(L82[5], null, () => app.guide()),
      navRow(L82[6], null, () => app.settings()),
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
    el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => closeSheet() }, raw('L03')),
  ]);
}

// ---- Settings ----

export async function renderSettings(root) {
  const copied = el('p', { class: 'muted small', hidden: true }, text('S90'));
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

  const lockedNote = el('p', { class: 'muted small', hidden: true }, text('S268'));
  const lucky = state.player.vaultUnlocked
    ? navRow(items[2], luckyLabel(), () => luckyNumbersSheet(() => app.refresh()))
    : el('button', { type: 'button', class: 'row row-tap row-off', onclick: () => { lockedNote.hidden = false; } },
      el('span', { class: 'row-label muted' }, items[2]),
      el('span', { class: 'row-value muted' }, raw('L83')[0]));

  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, raw('L82')[6]),
    // Practice (5.10): Auto-close finish screen, on by default (4.2).
    group(raw('L170')[0], [
      el('label', { class: 'row' },
        el('span', { class: 'row-label' }, raw('L170')[1]),
        toggle(Boolean(state.settings && state.settings.finishAutoClose === true), async (v) => {
          await saveSettings({ ...state.settings, finishAutoClose: v });
          app.refresh();
        }, raw('L170')[1])),
    ], { note: text('S331') }),
    group(raw('L93')[4], [
      setting(items[0], companionsOn(), 'companionsOn', 'companions'),
      setting(items[1], vaultOn, 'vaultOn', 'vault'),
      lucky,
    ], { note: null }),
    lockedNote,
    group(raw('L157'), [
      infoRow(items[4]),
      el('button', { type: 'button', class: 'row row-tap', onclick: async () => { if (await copyData()) copied.hidden = false; } }, el('span', { class: 'row-label' }, raw('L78'))),
      navRow(raw('L163'), null, resetSheet),
    ], { note: text('S54') }),
    copied,
    el('p', { class: 'muted small num page-end' }, text('S64', { version: APP_VERSION }))));
}
