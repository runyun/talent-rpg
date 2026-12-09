// Room and Showcase (spec 5.14, part of Me; 7.20): the room drawing, a companion's visit and what
// he left, the things that grow (Growing, their page, the stage panel, planting), the shelf of
// keepsakes (free; a swap when it is full), All keepsakes and Furniture.
// Nothing gets dirty, dark, broken or smaller when you don't practice; bought items stay forever.

import { el, mount } from '../dom.js';
import { text, raw, visitLine } from '../text.js';
import { CONFIG } from '../config.js';
import {
  dateKey, fmtDateKey, fromDateKey, hm, weekdayLabel, isoWeekday,
} from '../time.js';
import { state, savePlayer, talentById } from '../store.js';
import {
  ROOM_ITEMS, ROOM_DEFAULTS, BUYABLE_ROOM_ITEMS, positionsFor, POSITIONS, GROW_DIMS, GROWABLE_KINDS, GROW_PRICE,
  GROW_STAGES, PLANT_AT, SWITCH_AT, holidayOn, giftOf, SUMMER_RAIN,
} from '../data/room.js';
import {
  shownOf, thingsOf, canPlant, canSwitch, newThing, thingName, daysOf, daysTo, formalDays, visitToday, giftNow,
  weekPractice, latestBest, roomCardLine,
} from '../model/room.js';
import { COMPANIONS } from '../data/companions.js';
import { talentName } from '../data/companions.js';
import { dimLabel } from '../model/dims.js';
import { makeRng } from '../rng.js';
import {
  roomSvg, itemSvg, growThingSvg, isDay,
} from './roomArt.js';
import {
  backButton, group, navRow, openSheet, closeSheet, cancelButton, closeButton, explain,
} from './widgets.js';
import { undoNote } from './dares.js';
import { companionsOn } from './companions.js';
import { app } from './app.js';
import { playLater, seenOf, markSeen } from './anim.js';
import { reduceMotion } from '../motion.js';

const L299 = (i) => raw('L299')[i];
const keepsakeLabel = (k) => (k.stars ? `★${k.stars}` : k.rank);
const nameOf = (id) => (COMPANIONS[id - 1] ? COMPANIONS[id - 1].title : '');

function equippedRoom() {
  const room = { ...ROOM_DEFAULTS, ...((state.player.equipped && state.player.equipped.room) || {}) };
  // Bed only shows with Bed by the window.
  return room;
}

const shelfKeepsakes = () => {
  const byId = new Map((state.player.keepsakes || []).map((k) => [k.id, k]));
  return (state.player.shelf || []).map((id) => byId.get(id)).filter(Boolean);
};
const waitingKeepsakes = () => (state.player.keepsakes || []).filter((k) => k.waiting);

/** A sentence with the companion's name underlined (5.14: S670, S698). */
function withName(key, name) {
  const mark = '';
  const [before, after = ''] = text(key, { name: mark }).split(mark);
  return [before, el('span', { class: 'name-link' }, name), after];
}

// ---- The picture ----

/** Everything the drawing needs, decided now (5.14: on opening the page). */
function scene(now = new Date()) {
  const p = state.player;
  const today = dateKey(now);
  const on = companionsOn();
  const things = GROW_DIMS.map((dim) => shownOf(p, dim)).filter(Boolean);
  const gift = giftNow(p, today, on);
  const month = now.getMonth() + 1;
  return {
    room: equippedRoom(),
    things,
    shelf: shelfKeepsakes().map(keepsakeLabel),
    wall: { week: weekPractice(state, now), time: hm(now), best: latestBest(state) },
    day: isDay(now),
    month,
    rain: month >= 6 && month <= 8 && makeRng(`rain|${today}`)() < SUMMER_RAIN,
    holiday: holidayOn(today, dateKey(new Date(p.firstOpenedAt))),
    visitor: Boolean(visitToday(p, today, on)),
    gift: gift ? { ...gift } : null,
  };
}

/** The room's VoiceOver line: what the wall shows (S683-S685). */
function wallLabel(sc) {
  const w = sc.room.wall;
  if (w === 'clock') return text('S685', { time: sc.wall.time });
  if (w === 'poster-frame') return sc.wall.best ? text('S684', { talent: sc.wall.best.talent, value: `${sc.wall.best.value} ${sc.wall.best.unit}`.trim() }) : '';
  return text('S683', { n: sc.wall.week.filter(Boolean).length });
}

/** The room as drawn now; onThing(id) for a tap on a thing that grows (G42). */
function roomPicture({ onThing = null } = {}) {
  const sc = scene();
  const node = roomSvg({ ...sc, label: wallLabel(sc) });
  if (onThing) {
    node.addEventListener('click', (e) => {
      const hit = e.target.closest && e.target.closest('.grow-hit');
      if (hit) onThing(hit.getAttribute('data-id'));
    });
  } else {
    node.querySelectorAll('.grow-hit').forEach((x) => x.remove());
  }
  return node;
}

/** The visitor fades in the first time it is seen today (Room or Me, 3.3). */
function fadeInVisitor(node) {
  const today = dateKey(new Date());
  const v = node.querySelector('.visitor');
  if (!v || seenOf('roomVisitSeen') === today) return;
  playLater(v, 'fade-in-soft', 0);
  markSeen({ roomVisitSeen: today });
}

// ---- Me: the Room card (5.5 item 4) ----

export function roomCard() {
  const p = state.player;
  const owned = (p.owned && p.owned.room) || [];
  const bought = BUYABLE_ROOM_ITEMS.filter((x) => owned.includes(x.code)).length;
  const today = dateKey(new Date());
  const line = roomCardLine(p, today, { companionsOn: companionsOn(), owned: bought, total: BUYABLE_ROOM_ITEMS.length });
  const vars = { ...line.vars };
  if (vars.companion) vars.name = nameOf(vars.companion);
  const pic = roomPicture();
  const card = el('button', { type: 'button', class: 'room-card', onclick: () => app.room() },
    pic,
    el('span', { class: 'row' },
      el('span', { class: 'row-main' }, el('span', { class: 'row-label' }, raw('L158')[0]), el('span', { class: 'row-sub muted small' }, text(line.key, vars))),
      el('span', { class: 'chev muted' }, '›')));
  fadeInVisitor(pic);
  return card;
}

function manaLine() {
  return el('span', { class: 'muted small' }, text('S267', { n: state.player.mana || 0 }));
}

/** 8 small dots (filled = stages reached). */
function stageDots(stage, cls = '') {
  return el('span', { class: `stage-dots ${cls}`, 'aria-hidden': 'true' },
    Array.from({ length: 8 }, (_, i) => el('span', { class: `stage-dot${i < stage ? ' on' : ''}` })));
}

/** The visitor's line and his row (under the picture, 5.14). */
function visitRows(today) {
  const v = visitToday(state.player, today, companionsOn());
  if (!v) return [];
  const c = COMPANIONS[v.companion - 1];
  const vars = { ...(v.vars || {}) };
  if (vars.dimension) vars.dimension = dimLabel(vars.dimension);
  if (v.key === 'R07') vars.companionTalent = talentName(c, vars.ti || 0);
  const line = visitLine(v.key, c.tone, vars);
  return [
    el('p', { class: 'room-quote serif' }, `“${line}”`),
    el('button', { type: 'button', class: 'row row-tap', onclick: () => app.companion(v.companion) },
      el('span', { class: 'row-label' }, withName('S670', c.title)),
      el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')),
  ];
}

/** The thing left behind: its row and its panel (5.14). */
function giftRow(today) {
  const g = giftNow(state.player, today, companionsOn());
  if (!g) return null;
  const def = giftOf(g.gift);
  if (!def) return null;
  return el('button', { type: 'button', class: 'row row-tap', onclick: () => giftSheet(g) },
    el('span', { class: 'row-label' }, text('S697', { place: g.place, gift: def.gift })),
    el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
}

function giftSheet(g) {
  const def = giftOf(g.gift);
  const until = fromDateKey(g.until);
  openSheet([
    el('h2', { class: 'sheet-title' }, def.gift),
    el('div', { class: 'gift-art' }, giftPicture(g)),
    el('p', { class: 'room-quote serif' }, `“${def.line}”`),
    el('div', { class: 'group-card' },
      el('button', { type: 'button', class: 'row row-tap', onclick: () => { closeSheet(); app.companion(g.companion); } },
        el('span', { class: 'row-label' }, withName('S698', nameOf(g.companion))),
        el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')),
      el('div', { class: 'row' },
        el('span', { class: 'row-label' }, text('S699')),
        el('span', { class: 'row-value muted' }, `${weekdayLabel(isoWeekday(until))}, ${fmtDateKey(g.until)}`))),
    closeButton(),
  ]);
}

/** The thing left behind, big (its panel). */
function giftPicture(g) {
  const node = roomSvg({
    room: equippedRoom(), things: [], shelf: [], wall: null, day: true, month: 5, gift: g,
  });
  const giftNode = node.querySelector('.gift');
  const keep = giftNode ? giftNode.outerHTML : '';
  const holder = el('span', { class: 'gift-big' });
  holder.innerHTML = `<svg class="room-art" viewBox="0 0 400 250" aria-hidden="true">${keep}</svg>`;
  const svgNode = holder.firstChild;
  // Crop to the thing.
  requestAnimationFrame(() => {
    try {
      const b = svgNode.querySelector('.gift').getBBox();
      svgNode.setAttribute('viewBox', `${b.x - 6} ${b.y - 6} ${b.width + 12} ${b.height + 12}`);
    } catch (e) { /* not drawn yet */ }
  });
  return holder;
}

// ---- Room page ----

export function renderRoom(root) {
  const p = state.player;
  const L158 = raw('L158');
  const now = new Date();
  const today = dateKey(now);
  const pic = roomPicture({ onThing: (id) => stageSheet(id) });
  const visit = visitRows(today);
  const gift = giftRow(today);
  // S700 once, the first time after the upgrade.
  const newLook = p.roomNewLook ? el('p', { class: 'muted small' }, text('S700', { m: p.roomRefund || 0 })) : null;

  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('div', { class: 'page-head page-head-split' }, el('h1', { class: 'page-title' }, L158[0]), manaLine()),
    newLook,
    el('div', { class: 'card room-big' }, pic,
      visit.length || gift ? el('div', { class: 'room-under' }, ...visit, gift) : null),
    growingGroup(),
    showcaseGroup(),
    furnitureGroup()));

  if (p.roomNewLook) savePlayer({ ...state.player, roomNewLook: false });
  playRoomAnimations(pic, today);
}

/** Once-only animations on opening Room (3.3): things that grew, a thing left behind, the visitor. */
function playRoomAnimations(pic, today) {
  const p = state.player;
  const seen = (p.animSeen && p.animSeen.growStage) || {};
  const grew = {};
  let k = 0;
  for (const dim of GROW_DIMS) {
    const t = shownOf(p, dim);
    if (!t) continue;
    const before = seen[t.id] || 0;
    if (t.stage > before) {
      grew[t.id] = t.stage;
      // The new parts grow in from 0.6 (several things: one after another).
      pic.querySelectorAll(`.grow[data-id="${t.id}"] .gs`).forEach((node) => {
        if (Number(node.getAttribute('data-s')) > before) playLater(node, 'grow-part', 400 + k * 320);
      });
      k += 1;
    }
  }
  const patch = {};
  if (Object.keys(grew).length) patch.growStage = { ...seen, ...grew };
  const gift = giftNow(p, today, companionsOn());
  if (gift && seenOf('roomGiftSeen') !== today) {
    playLater(pic.querySelector('.gift'), 'fall-in', 400);
    patch.roomGiftSeen = today;
  }
  if (Object.keys(patch).length) markSeen(patch);
  fadeInVisitor(pic);
}

// ---- Growing (5.14) ----

function growingGroup() {
  const p = state.player;
  const rows = GROW_DIMS.map((dim) => {
    const t = shownOf(p, dim);
    if (!t) return null;
    const ready = canPlant(p, dim);
    return el('button', {
      type: 'button',
      class: 'row row-tap',
      'aria-label': text('S672', { object: thingName(t), dimension: dimLabel(dim), n: t.stage }),
      onclick: () => app.growing(dim),
    },
    el('span', { class: 'row-main' },
      el('span', { class: 'row-label' }, dimLabel(dim)),
      el('span', { class: 'row-sub muted small' }, thingName(t), ready ? ' · ' : null, ready ? el('strong', { class: 'fg' }, text('S688')) : null)),
    stageDots(t.stage),
    el('span', { class: 'row-value num muted' }, `${t.stage}/8`),
    el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›'));
  });
  return el('section', { class: 'group' },
    el('div', { class: 'group-title-row' }, el('h2', { class: 'group-title' }, L299(0)), el('span', { class: 'muted small' }, text('S671'))),
    el('div', { class: 'group-card' }, rows));
}

/** The day the thing reached stage 8 (S693), from the records. */
function fullyGrownOn(t) {
  const days = [...formalDays(state, t.dimension)].filter((d) => d >= t.plantedAt).sort();
  return days[GROW_STAGES[7] - 1] || (t.grewAt ? dateKey(new Date(t.grewAt)) : t.plantedAt);
}

export function renderGrowing(root, dim, { planted = null } = {}) {
  const p = state.player;
  const shown = shownOf(p, dim);
  if (!shown) { app.back(); return; }
  const sleep = dim === 'sleep';
  const things = thingsOf(p, dim);
  const rows = things.map((t) => {
    const days = daysOf(state, t);
    const inRoom = t.id === shown.id;
    const row = el('button', { type: 'button', class: `row row-tap${planted === t.id ? ' grow-row-new' : ''}`, onclick: () => stageSheet(t.id) },
      el('span', { class: 'row-main' },
        el('span', { class: 'row-label' }, thingName(t)),
        el('span', { class: 'row-sub muted small' }, t.stage >= SWITCH_AT
          ? text('S693', { date: fmtDateKey(fullyGrownOn(t)) })
          : text('S694', { date: fmtDateKey(t.plantedAt), n: days }))),
      el('span', { class: 'stage-col' }, stageDots(t.stage),
        inRoom ? el('span', { class: 'tag-outline small' }, L299(3)) : el('span', { class: 'muted small' }, L299(4))));
    return row;
  });
  const allFour = things.length >= GROWABLE_KINDS[dim].length;
  const ready = shown.stage >= PLANT_AT;
  const days = daysOf(state, shown);
  const bottom = allFour
    ? el('p', { class: 'muted small' }, text('S701', { item: thingName(shown) }))
    : el('div', { class: 'stack' },
      ready ? null : el('p', { class: 'muted small' }, text('S692', { item: thingName(shown), d: daysTo(days, PLANT_AT, shown.stage) })),
      el('button', {
        type: 'button',
        class: `btn btn-primary${ready ? '' : ' is-off'}`,
        'aria-disabled': ready ? null : 'true',
        onclick: () => (ready ? plantSheet(dim) : explain(text('S692', { item: thingName(shown), d: daysTo(days, PLANT_AT, shown.stage) }))),
      }, L299(6)));
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, dimLabel(dim)),
    el('p', { class: 'muted' }, text(sleep ? 'S689b' : 'S689', { n: days })),
    el('section', { class: 'group' },
      el('div', { class: 'group-title-row' }, el('h2', { class: 'group-title' }, L299(2)), el('span', { class: 'muted small' }, text('S690'))),
      el('div', { class: 'group-card' }, rows),
      el('p', { class: 'muted small group-note' }, shown.stage >= SWITCH_AT ? text('S691b') : text('S691', { item: thingName(shown), d: daysTo(days, SWITCH_AT, shown.stage) }))),
    el('div', { class: 'page-end' }, bottom)));
  if (planted && !reduceMotion()) {
    const node = root.querySelector('.grow-row-new');
    playLater(node, 'plant-in', 0);
  }
}

/** The stage panel of one thing (5.14). */
function stageSheet(id) {
  const p = state.player;
  const t = (p.growables || []).find((x) => x.id === id);
  if (!t) return;
  const sleep = t.dimension === 'sleep';
  const days = daysOf(state, t);
  const shown = shownOf(p, t.dimension);
  const switchable = shown && shown.id !== t.id && canSwitch(p, t.dimension);
  const next = t.stage >= 8 ? text('S674b') : text('S674', { n: GROW_STAGES[t.stage], d: daysTo(days, t.stage + 1, t.stage) });
  openSheet([
    el('div', { class: 'page-head-split' }, el('h2', { class: 'sheet-title' }, thingName(t)), el('span', { class: 'muted small' }, dimLabel(t.dimension))),
    el('div', { class: 'stage-hero' },
      el('span', { class: 'stage-art' }, growThingSvg(t.kind, t.dimension, t.stage)),
      el('span', { class: 'stage-num' },
        el('span', { class: 'big-num num thin' }, String(t.stage)), el('span', { class: 'muted' }, ' / 8'),
        stageDots(t.stage))),
    el('div', { class: 'group-card' },
      el('div', { class: 'row' }, el('span', { class: 'row-label' }, sleep ? text('S673b') : text('S673', { dimension: dimLabel(t.dimension) })), el('span', { class: 'row-value num' }, String(days))),
      el('div', { class: 'row' }, el('span', { class: 'row-label' }, L299(1)), el('span', { class: 'row-value muted num' }, next))),
    el('p', { class: 'muted small' }, sleep ? text('S676') : text('S675', { dimension: dimLabel(t.dimension) })),
    el('p', { class: 'muted small' }, sleep ? text('S677b') : text('S677')),
    switchable ? el('button', { type: 'button', class: 'btn btn-outline', onclick: () => putInRoom(t) }, L299(5)) : null,
    closeButton(),
  ]);
}

/** Put a fully grown part's other thing in the room (5.14): Saved · Undo for 3 s. */
async function putInRoom(t) {
  const before = state.player.roomShown;
  await savePlayer({ ...state.player, roomShown: { ...before, [t.dimension]: t.id } });
  closeSheet();
  app.refresh();
  const node = document.querySelector('.grow-row-new, .page .group-card .row');
  if (node && !reduceMotion()) playLater(node, 'plant-in', 0);
  undoNote(raw('L115'), async () => {
    await savePlayer({ ...state.player, roomShown: before });
    app.refresh();
  });
}

/** Grow something new (5.14): 4 previews at stage 4; owned ones can't be picked. */
function plantSheet(dim) {
  const p = state.player;
  const shown = shownOf(p, dim);
  const mine = new Set(thingsOf(p, dim).map((t) => t.kind));
  let picked = null;
  const action = el('div', { class: 'stack' });
  const tiles = GROWABLE_KINDS[dim].map((k) => {
    const have = mine.has(k.kind);
    const sub = k.kind === shown.kind ? L299(0) : (have ? raw('L171') : null);
    const tile = el('button', {
      type: 'button',
      class: `preview-tile${have ? ' is-off' : ''}`,
      'aria-disabled': have ? 'true' : null,
      onclick: () => {
        if (have) return;
        picked = k;
        sheet.querySelectorAll('.preview-tile').forEach((x) => x.classList.toggle('on', x === tile));
        paint();
      },
    }, el('span', { class: 'item-preview' }, growThingSvg(k.kind, dim, 4)),
    el('span', { class: 'tile-name small' }, k.name),
    sub ? el('span', { class: 'muted small' }, sub) : null);
    return tile;
  });
  const sheet = el('div', { class: 'stack' },
    manaLine(),
    el('div', { class: 'page-head-split' }, el('h2', { class: 'sheet-title' }, L299(6)), el('span', { class: 'muted small' }, text('S334', { price: GROW_PRICE }))),
    el('p', { class: 'muted small' }, text('S695', { item: thingName(shown) })),
    el('div', { class: 'preview-grid cols-2' }, tiles),
    action);
  function paint() {
    if (!picked) { action.replaceChildren(); return; }
    const mana = state.player.mana || 0;
    const short = mana < GROW_PRICE;
    action.replaceChildren(
      el('button', {
        type: 'button', class: 'btn btn-primary', disabled: short || undefined, onclick: () => plant(dim, picked),
      }, text('S696', { item: picked.name, price: GROW_PRICE })),
      short ? el('p', { class: 'muted small' }, text('S285', { n: GROW_PRICE - mana })) : null,
    );
  }
  openSheet([sheet, cancelButton()]);
}

async function plant(dim, kind) {
  const p = state.player;
  if ((p.mana || 0) < GROW_PRICE) return;
  const t = newThing(state, dim, kind.kind, dateKey(new Date()));
  await savePlayer({
    ...p,
    mana: p.mana - GROW_PRICE,
    growables: [...(p.growables || []), t],
    roomShown: { ...p.roomShown, [dim]: t.id },
    // A new thing that starts at stage 1 has nothing to grow into yet.
    animSeen: { ...(p.animSeen || {}), growStage: { ...((p.animSeen && p.animSeen.growStage) || {}), [t.id]: t.stage } },
  });
  closeSheet();
  app.growing(dim, { planted: t.id });
}

// ---- Showcase (5.14) ----

function showcaseGroup() {
  const L158 = raw('L158');
  const rows = waitingKeepsakes().map((k) => {
    const t = talentById(k.talentId);
    return el('div', { class: 'row' },
      el('span', { class: 'row-main' },
        el('span', { class: 'row-label' }, text('S255', { talent: t ? t.name : '', rank: keepsakeLabel(k), date: fmtDateKey(k.date) }))),
      el('button', { type: 'button', class: 'btn-small', onclick: () => placeKeepsake(k) }, raw('L143')));
  });
  rows.push(navRow(L158[3], String((state.player.keepsakes || []).length), () => app.keepsakes()));
  return el('section', { class: 'group' },
    el('div', { class: 'group-title-row' }, el('h2', { class: 'group-title' }, L158[1]), el('span', { class: 'muted small' }, text('S678', { n: shelfKeepsakes().length }))),
    el('div', { class: 'group-card' }, rows));
}

/** Place a keepsake: onto the shelf while it has room, otherwise the swap panel. */
async function placeKeepsake(k) {
  const p = state.player;
  const shelf = p.shelf || [];
  if (shelf.length >= CONFIG.room.shelfMax) {
    swapSheet(k);
    return;
  }
  await savePlayer({
    ...p,
    shelf: [...shelf, k.id],
    keepsakes: (p.keepsakes || []).map((x) => (x.id === k.id ? { ...x, waiting: false } : x)),
  });
  app.refresh();
  // The keepsake falls onto the shelf from above (3.3, 250 ms).
  const plaques = document.querySelectorAll('.room-art [class^="plaque-"]');
  playLater(plaques[plaques.length - 1], 'fall-in', 0);
}

/** The shelf is full: pick one to take down (5.14). */
function swapSheet(k) {
  const t = talentById(k.talentId);
  let picked = null;
  const tiles = shelfKeepsakes().map((x) => {
    const xt = talentById(x.talentId);
    const tile = el('button', {
      type: 'button',
      class: 'keepsake keepsake-pick',
      onclick: () => {
        picked = x;
        panel.querySelectorAll('.keepsake-pick').forEach((n) => n.classList.toggle('on', n === tile));
        paint();
      },
    }, el('span', { class: 'keepsake-rank num' }, keepsakeLabel(x)),
    el('span', { class: 'small clip' }, xt ? xt.name : ''),
    el('span', { class: 'muted small num' }, fmtDateKey(x.date)));
    return tile;
  });
  const button = el('button', { type: 'button', class: 'btn btn-primary is-off', 'aria-disabled': 'true' }, text('S681', { talent: '', rank: '' }));
  function paint() {
    const pt = picked ? talentById(picked.talentId) : null;
    button.textContent = picked ? text('S681', { talent: pt ? pt.name : '', rank: keepsakeLabel(picked) }) : text('S681', {});
    button.classList.toggle('is-off', !picked);
    button.setAttribute('aria-disabled', picked ? 'false' : 'true');
  }
  button.addEventListener('click', async () => {
    if (!picked) { explain(text('S686')); return; }
    const p = state.player;
    await savePlayer({
      ...p,
      shelf: [...(p.shelf || []).filter((id) => id !== picked.id), k.id],
      keepsakes: (p.keepsakes || []).map((x) => (x.id === k.id || x.id === picked.id ? { ...x, waiting: false } : x)),
    });
    closeSheet();
    app.refresh();
    const plaques = document.querySelectorAll('.room-art [class^="plaque-"]');
    playLater(plaques[plaques.length - 1], 'fall-in', 0);
  });
  const panel = el('div', { class: 'stack' },
    el('h2', { class: 'sheet-title' }, text('S679')),
    el('p', { class: 'muted small' }, text('S680', { talent: t ? t.name : '', rank: keepsakeLabel(k) })),
    el('div', { class: 'keepsake-grid' }, tiles),
    button);
  paint();
  openSheet([panel, cancelButton()]);
}

export function renderKeepsakes(root) {
  const on = new Set(state.player.shelf || []);
  const all = (state.player.keepsakes || []).slice().sort((a, b) => (a.date < b.date ? 1 : (a.date > b.date ? -1 : 0)));
  const tiles = all.map((k) => {
    const t = talentById(k.talentId);
    const shelved = on.has(k.id);
    const body = [
      el('span', { class: 'keepsake-rank num' }, keepsakeLabel(k)),
      el('span', { class: 'small clip' }, t ? t.name : ''),
      el('span', { class: 'muted small num' }, fmtDateKey(k.date)),
      shelved ? el('span', { class: 'muted small' }, text('S682')) : null,
    ];
    if (shelved) return el('div', { class: 'keepsake on-shelf' }, body);
    return el('button', { type: 'button', class: 'keepsake', onclick: () => placeKeepsake(k) }, body);
  });
  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, raw('L158')[3]),
    el('p', { class: 'muted small' }, text('S257')),
    el('div', { class: 'keepsake-grid' }, tiles)));
}

// ---- Furniture (5.14) ----

function furnitureGroup() {
  const L159 = raw('L159');
  const room = equippedRoom();
  const rows = positionsFor(room.layout).map((pos) => {
    const item = ROOM_ITEMS[pos].find((x) => x.code === room[pos]) || ROOM_ITEMS[pos][0];
    return navRow(L159[POSITIONS.indexOf(pos)], item.name, () => furnitureSheet(pos));
  });
  return group(raw('L158')[2], rows);
}

/** One position: its items to buy or use. Bought items are put in use at once. */
function furnitureSheet(pos) {
  const owned = () => (state.player.owned && state.player.owned.room) || [];
  const inUse = () => equippedRoom()[pos];
  let picked = inUse();
  const action = el('div', { class: 'stack' });
  const sc = scene();
  const tiles = ROOM_ITEMS[pos].map((item) => {
    // No price on a tile (5.13 rule): name, "name · Owned" or "name · In use".
    const status = () => {
      if (inUse() === item.code) return `${item.name} · ${raw('L33')}`;
      if (!item.price || owned().includes(item.code)) return `${item.name} · ${raw('L171')}`;
      return item.name;
    };
    const tile = el('button', {
      type: 'button',
      class: `preview-tile${picked === item.code ? ' on' : ''}`,
      onclick: () => {
        picked = item.code;
        sheet.querySelectorAll('.preview-tile').forEach((x) => x.classList.toggle('on', x === tile));
        paintAction();
      },
    }, el('span', { class: `item-preview${pos === 'layout' ? ' item-preview-room' : ''}` }, itemSvg(pos, item.code, sc)),
    el('span', { class: 'tile-name small muted' }, status()));
    return tile;
  });
  const price = Math.max(...ROOM_ITEMS[pos].map((x) => x.price || 0));
  const sheet = el('div', { class: 'stack' },
    manaLine(),
    el('div', { class: 'page-head-split' }, el('h2', { class: 'sheet-title' }, raw('L159')[POSITIONS.indexOf(pos)]), el('span', { class: 'muted small' }, text('S334', { price }))),
    el('div', { class: 'preview-grid cols-2' }, tiles),
    action);
  function paintAction() {
    const item = ROOM_ITEMS[pos].find((x) => x.code === picked);
    const mana = state.player.mana || 0;
    const have = !item.price || owned().includes(item.code);
    if (inUse() === item.code) {
      action.replaceChildren(el('button', { type: 'button', class: 'btn on', disabled: true }, raw('L33')));
    } else if (have) {
      action.replaceChildren(el('button', { type: 'button', class: 'btn btn-primary', onclick: () => equip(item, false) }, raw('L32')));
    } else {
      action.replaceChildren(
        el('button', {
          type: 'button', class: 'btn btn-primary', disabled: mana < item.price || undefined, onclick: () => equip(item, true),
        }, text('S336', { price: item.price })),
        mana < item.price ? el('p', { class: 'muted small' }, text('S285', { n: item.price - mana })) : null,
      );
    }
  }
  async function equip(item, buy) {
    const p = state.player;
    if (buy && (p.mana || 0) < item.price) return;
    await savePlayer({
      ...p,
      mana: buy ? p.mana - item.price : p.mana,
      owned: buy ? { ...p.owned, room: [...owned(), item.code] } : p.owned,
      equipped: { ...p.equipped, room: { ...equippedRoom(), [pos]: item.code } },
    });
    closeSheet();
    app.refresh();
    // The new item falls into place; a new layout moves everything (3.3).
    const art = document.querySelector('.room-big .room-art');
    if (!art) return;
    const nodes = pos === 'layout' ? art.querySelectorAll('.pos, .grow, .gift') : art.querySelectorAll(`.pos-${pos}`);
    nodes.forEach((n) => playLater(n, 'fall-in', 0));
  }
  paintAction();
  openSheet([sheet, cancelButton()]);
}
