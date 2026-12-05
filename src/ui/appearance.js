// Appearance (spec 5.13, 7.6): themes and finish effects. The price is written once, next to the
// group title (S334). Legendary titles became titles in data v8 (spec 4.13 item 6).
// Tap a tile for a full-screen preview with Buy / Use.
// A theme preview is the whole Today, drawn by Today's own code with the sample data (X01-X10)
// inside a small frame that carries the app's CSS and that theme, so it looks exactly like Today
// in that theme.

import { el, mount, svg } from '../dom.js';
import { text, raw } from '../text.js';
import { ITEMS } from '../strings.js';
import { CONFIG } from '../config.js';
import { state, savePlayer } from '../store.js';
import { DEFAULT_THEME, THEME_IDS } from '../themes.js';

import { FINISH_EFFECTS } from '../data/room.js';
import { effectSvg } from './effects.js';
import { backButton } from './widgets.js';
import { todayPreview } from './today.js';
import { app } from './app.js';
import { SURPRISE } from './effects.js';
import { countUp } from './anim.js';

const CHECK_ART = '<path class="check-path" d="M5 12.5l4.5 4.5L19 7.5"/>';

/** Apply a theme to the whole app right away. */
export function applyTheme(code) {
  document.documentElement.dataset.theme = THEME_IDS.includes(code) ? code : DEFAULT_THEME;
}


function owned(kind) {
  return (state.player.owned && state.player.owned[kind]) || [];
}

// ---- Theme previews ----

const SHOT = { w: 390, h: 845 }; // an iPhone screen, 9 : 19.5
let cssText = null;

/** The app's own CSS as text (read from the loaded style sheets; no network). */
function appCss() {
  if (cssText !== null) return cssText;
  const out = [];
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) out.push(rule.cssText);
    } catch {
      // not readable: skip
    }
  }
  cssText = out.join('\n');
  return cssText;
}

/**
 * Today in theme `code` at the size w x h, scaled to fit its box. The frame cannot be tapped
 * (pointer-events: none), so taps go to the tile or the preview around it.
 */
function themeShot(code, { w = SHOT.w, h = SHOT.h, lazy = true } = {}) {
  const box = el('span', { class: 'theme-shot', style: `aspect-ratio: ${w} / ${h}` });
  const fit = () => {
    const frame = box.firstChild;
    if (frame && box.clientWidth) frame.style.transform = `scale(${box.clientWidth / w})`;
  };
  const build = () => {
    if (box.firstChild) return;
    const frame = el('iframe', {
      tabindex: '-1', 'aria-hidden': 'true', title: '', width: String(w), height: String(h), style: `width:${w}px;height:${h}px`,
    });
    frame.srcdoc = `<!doctype html><html lang="en" data-theme="${code}"><head><meta charset="utf-8">`
      + `<meta name="viewport" content="width=${w}"><style>${appCss()}</style></head>`
      + '<body class="with-tabs on-today"><main id="app"></main></body></html>';
    frame.addEventListener('load', () => {
      const doc = frame.contentDocument;
      if (!doc) return;
      const [section, tabBar] = todayPreview();
      doc.getElementById('app').append(doc.adoptNode(section));
      doc.body.append(doc.adoptNode(tabBar));
    });
    box.append(frame);
    fit();
  };
  if (window.ResizeObserver) new ResizeObserver(fit).observe(box);
  if (lazy && window.IntersectionObserver) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        build();
      }
    }, { rootMargin: '200px' });
    io.observe(box);
  } else {
    build();
  }
  return box;
}

function effectTile(code) {
  return el('span', { class: 'fx-tile' }, effectSvg(code, { still: true }));
}

/** Big preview of a finish effect: a small Passed screen; plays once, Play plays again. */
function effectDemo(code) {
  const holder = el('span', {}, effectSvg(code));
  const play = el('button', {
    type: 'button',
    class: 'btn',
    onclick: () => holder.replaceChildren(effectSvg(code)),
  }, raw('L160'));
  return el('span', { class: 'stack' },
    el('span', { class: 'fx-demo' }, holder,
      el('span', { class: 'finish-big' }, raw('L111')),
      el('span', { class: 'num' }, text('S170', { old: '96', new: '100 BPM' }))),
    play);
}


// ---- Items ----

const isInUse = (item) => Boolean(state.player.equipped && state.player.equipped[item.slot] === item.code);
const isOwned = (item) => !item.price || owned(item.kind).includes(item.code);

/** Under a tile (no price): name; owned: "name · Owned"; in use: "name · In use". */
function status(item) {
  if (isInUse(item)) return `${item.name} · ${raw('L33')}`;
  if (isOwned(item)) return `${item.name} · ${raw('L171')}`;
  return item.name;
}

// The last purchase, shown on the Appearance page when it is next drawn (3.3).
let bought = null;

async function buy(item) {
  const p = state.player;
  if ((p.mana || 0) < item.price) return;
  bought = { code: item.code, from: p.mana || 0 };
  await savePlayer({ ...p, mana: p.mana - item.price, owned: { ...p.owned, [item.kind]: [...owned(item.kind), item.code] } });
}

async function use(item) {
  const p = state.player;
  await savePlayer({ ...p, equipped: { ...p.equipped, [item.slot]: item.code } });
  if (item.slot === 'theme') applyTheme(item.code);
}

/**
 * Full-screen preview (5.13): the item's name (gray) and L03 at the top; the big preview; at the
 * bottom S336 Buy (gray with S285 when Mana is short), L32 Use, or L33 In use. Themes: swipe left
 * or right for the next or previous theme.
 */
function openPreview(items, index) {
  let at = index;
  const overlay = el('div', { class: 'preview-full', role: 'dialog', 'aria-modal': 'true' });
  const close = () => {
    overlay.remove();
    app.refresh();
  };
  const paint = () => {
    const item = items[at];
    const mana = state.player.mana || 0;
    const bottom = [];
    if (isInUse(item)) bottom.push(el('button', { type: 'button', class: 'btn btn-main on', disabled: true }, raw('L33')));
    else if (isOwned(item)) {
      bottom.push(el('button', {
        type: 'button', class: 'btn btn-primary btn-main', onclick: async () => { await use(item); paint(); },
      }, raw('L32')));
    } else {
      bottom.push(el('button', {
        type: 'button',
        class: 'btn btn-primary btn-main',
        disabled: mana < item.price || undefined,
        onclick: async () => { await buy(item); paint(); },
      }, text('S336', { price: item.price })));
      if (mana < item.price) bottom.push(el('p', { class: 'muted small' }, text('S285', { n: item.price - mana })));
    }
    overlay.replaceChildren(
      el('div', { class: 'preview-full-top' },
        el('span', { class: 'muted small' }, item.name),
        el('button', { type: 'button', class: 'btn-text', onclick: close }, raw('L03'))),
      el('div', { class: 'preview-full-body' }, item.big()),
      el('div', { class: 'preview-full-bottom' }, bottom),
    );
  };
  // Swipe between themes (not from the left edge: that is the system back gesture).
  if (items.length > 1) {
    let x0 = null;
    overlay.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      x0 = t.clientX < 24 ? null : t.clientX;
    }, { passive: true });
    overlay.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      x0 = null;
      if (Math.abs(dx) < 50) return;
      at = (at + (dx < 0 ? 1 : -1) + items.length) % items.length;
      paint();
    });
  }
  paint();
  document.body.append(overlay);
}

function tile(items, i) {
  const item = items[i];
  return el('button', { type: 'button', class: `preview-tile${isInUse(item) ? ' in-use' : ''}`, onclick: () => openPreview(item.swipe ? items : [item], item.swipe ? i : 0) },
    item.tile(),
    bought && bought.code === item.code && isOwned(item) && !isInUse(item)
      ? el('span', { class: 'tile-name small muted' }, `${item.name} · `, el('span', { class: 'owned-check' }, svg(CHECK_ART)), raw('L171'))
      : el('span', { class: 'tile-name small muted' }, status(item)));
}

function itemGroup(title, price, items, columns) {
  return el('section', { class: 'group' },
    el('div', { class: 'group-title-row' },
      el('h2', { class: 'group-title' }, title),
      price ? el('span', { class: 'muted small' }, text('S334', { price })) : null),
    items.length
      ? el('div', { class: `preview-grid cols-${columns}` }, items.map((_, i) => tile(items, i)))
      : el('div', { class: 'group-card' }, el('div', { class: 'row' }, el('span', { class: 'row-label muted' }, raw('L83')[1]))));
}

/** The size of the big theme preview: this phone's screen, so it matches Today here. */
function screenSize() {
  return { w: Math.round(window.innerWidth) || SHOT.w, h: Math.round(window.innerHeight) || SHOT.h };
}

export function renderAppearance(root) {
  const L68 = raw('L68');
  const prices = CONFIG.prices;

  const themes = THEME_IDS.map((code, i) => ({
    kind: 'themes',
    slot: 'theme',
    code,
    name: ITEMS.themes[i],
    price: i === 0 ? 0 : prices.theme,
    swipe: true,
    tile: () => themeShot(code),
    big: () => themeShot(code, { ...screenSize(), lazy: false }),
  }));
  const effects = FINISH_EFFECTS.map((f) => ({
    kind: 'finishEffects', slot: 'finishEffect', code: f.code, name: f.name, price: f.price, tile: () => effectTile(f.code), big: () => effectDemo(f.code),
    }));
  // Surprise me (5.13): free; each Passed picks one of the effects you own, by seed. Its tile is a ?.
  effects.push({
    kind: 'finishEffects',
    slot: 'finishEffect',
    code: SURPRISE,
    name: raw('L239'),
    price: 0,
    tile: () => el('span', { class: 'fx-tile fx-surprise', 'aria-hidden': 'true' }, '?'),
    big: () => el('span', { class: 'fx-demo fx-surprise-big', 'aria-hidden': 'true' }, '?'),
  });

  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, raw('L82')[3]),
    el('p', { class: 'muted mana-left' }, text('S267', { n: state.player.mana || 0 })),
    itemGroup(L68[0], prices.theme, themes, 2),
    itemGroup(L68[1], prices.finishEffect, effects, 3)));
  // After a purchase: the Mana counts down; the ✓ before Owned draws (3.3, 300 ms). Once.
  if (bought) {
    countUp(root.querySelector('.mana-left'), bought.from, state.player.mana || 0, 300, { fmt: (n) => text('S267', { n }) });
    bought = null;
  }
}
