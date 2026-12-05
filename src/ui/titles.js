// Titles (spec 5.21, 7.12): the Titles page in Me, the sheet of the title in use on Today
// (5.1.7), and titles earned outside a practice (a night saved, Master it, a story read, or
// a ring that dropped and came back), checked when a tab opens.

import { el, mount } from '../dom.js';
import { text, raw, fill, title as titleEntry } from '../text.js';
import { hm, monthDay } from '../time.js';
import { state, savePlayer, savePlayerFeed } from '../store.js';
import {
  checkTitles, titleFeedItems, titleList, titleCount, earnedAt, TITLE_GROUPS,
} from '../model/titles.js';
import {
  backButton, segmented, openSheet, closeSheet, closeButton,
} from './widgets.js';
import { app } from './app.js';
import { seenOf, markSeen, playLater } from './anim.js';

/** Check the titles now; save and return how many were earned. */
export async function awardTitles(now = new Date()) {
  if (!state.player) return 0;
  const out = checkTitles(state, now);
  if (!out.changed) return 0;
  await savePlayerFeed(out.player, titleFeedItems(out.earned, now, hm(now)));
  return out.earned.length;
}

const earnedLine = (at) => text('S428', { date: monthDay(new Date(at)) });

// ---- Titles page (5.21) ----

let view = 'all';

export function renderTitles(root) {
  const now = new Date();
  const list = titleList(state, now);
  const { x, y } = titleCount(state.player);
  const L196 = raw('L196');
  const seg = segmented([
    { value: 'all', label: L196[0] },
    { value: 'earned', label: `${L196[1]} · ${x}` },
    { value: 'notYet', label: `${L196[2]} · ${y - x}` },
  ], view, (v) => { view = v; app.refresh(); });
  const inUse = state.player.titleInUse;
  const pick = async (id) => {
    await savePlayer({ ...state.player, titleInUse: inUse === id ? null : id });
    app.refresh();
  };
  const groups = TITLE_GROUPS.map((g, gi) => {
    const all = list.filter((t) => t.group === g);
    const shown = all.filter((t) => view === 'all' || (view === 'earned' ? t.earned : !t.earned));
    if (!shown.length) return null;
    const rows = shown.map((t) => {
      const lines = [
        el('span', { class: 'title-row-head' },
          el('span', { class: `row-label title-name${t.earned ? '' : ' muted'}` }, t.name),
          inUse === t.id ? el('span', { class: 'tag tag-frame small' }, raw('L33')) : null),
        el('span', { class: 'muted small' }, t.condition),
      ];
      if (t.earned) lines.push(el('span', { class: 'muted small' }, earnedLine(t.at)));
      else if (t.progress) {
        const words = fill(t.progress.template, t.progress.vars);
        lines.push(el('span', { class: 'title-progress' },
          typeof t.x === 'number' ? el('span', { class: 'bar title-bar' }, el('span', { class: 'bar-fill', style: `width:${Math.round((t.x / t.y) * 100)}%` })) : null,
          el('span', { class: 'muted small' }, words)));
      }
      const body = el('span', { class: 'row-main' }, lines);
      if (!t.earned) return el('div', { class: 'row title-row' }, body);
      return el('button', {
        type: 'button', class: 'row row-tap title-row', 'data-title': t.id, 'aria-pressed': inUse === t.id ? 'true' : 'false', onclick: () => pick(t.id),
      }, body);
    });
    return el('section', { class: 'group' },
      el('div', { class: 'group-title-row' },
        el('h2', { class: 'group-title' }, raw('L206')[gi]),
        el('span', { class: 'muted small num' }, `${all.filter((t) => t.earned).length} of ${all.length}`)),
      el('div', { class: 'group-card' }, rows));
  }).filter(Boolean);

  mount(root, el('section', { class: 'page fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.back())),
    el('h1', { class: 'page-title' }, raw('L82')[2]),
    el('p', { class: 'muted small' }, text('S427', { x, y })),
    seg.node,
    // Earned is 0 (3.1 empty state): S523 and See all.
    view === 'earned' && x === 0 ? el('div', { class: 'empty-state' },
      el('p', { class: 'muted' }, text('S523')),
      el('button', { type: 'button', class: 'btn btn-outline', onclick: () => { view = 'all'; app.refresh(); } }, raw('L233')[2])) : null,
    ...groups));
  // A title earned and not yet seen here turns over once (3.3: from gray to earned, 300 ms).
  const seenIds = seenOf('titlesSeen');
  const earnedIds = list.filter((t) => t.earned).map((t) => t.id);
  if (seenIds) {
    for (const id of earnedIds.filter((x) => !seenIds.includes(x))) playLater(root.querySelector(`[data-title="${id}"]`), 'flip-in');
  }
  if (!seenIds || earnedIds.some((x) => !seenIds.includes(x))) markSeen({ titlesSeen: earnedIds });
}

// ---- The title in use, tapped on Today (5.1.7) ----

export function openTitleSheet() {
  const id = state.player.titleInUse;
  const e = id && titleEntry(id);
  if (!e) return;
  const at = earnedAt(state.player, id);
  const { x, y } = titleCount(state.player);
  openSheet([
    el('p', { class: 'muted small' }, text('S422')),
    el('p', { class: 'title-big serif' }, e.name),
    el('p', { class: 'muted small' }, e.condition),
    at ? el('p', { class: 'muted small' }, earnedLine(at)) : null,
    el('hr', { class: 'rule' }),
    el('button', {
      type: 'button',
      class: 'row row-tap',
      onclick: () => {
        closeSheet({ instant: true });
        app.titles();
      },
    }, el('span', { class: 'row-label' }, text('S423', { x, y }))),
    closeButton(),
  ].filter(Boolean));
}
