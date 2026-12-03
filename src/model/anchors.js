// Anchors and the order of a day (spec 4.4, 6.8, 6.9).
// An anchor is a moment of the day without a time. Each talent has a weekday and a weekend
// setting: { kind: 'anchor', anchorId }, { kind: 'after', talentId }, { kind: 'off' } or null
// (no anchor: the last group, Anytime today). weekend may be 'same' (as on weekdays).

import { dayType } from '../time.js';

export const DAY_TYPES = ['weekday', 'weekend'];

const orderKey = (type) => (type === 'weekend' ? 'weekendOrder' : 'weekdayOrder');
const inKey = (type) => (type === 'weekend' ? 'inWeekend' : 'inWeekday');

/** Anchors of a day type in their order (anchor sheet and Add talent page 6). */
export function anchorList(state, type) {
  return state.anchors
    .filter((a) => a[inKey(type)] !== false)
    .sort((a, b) => (a[orderKey(type)] ?? 0) - (b[orderKey(type)] ?? 0));
}

/** A talent's setting for a day type (weekend 'same' = the weekday setting). */
export function settingFor(talent, type) {
  const a = talent.anchors || { weekday: null, weekend: 'same' };
  if (type === 'weekend' && a.weekend !== 'same') return a.weekend === undefined ? a.weekday : a.weekend;
  return a.weekday === undefined ? null : a.weekday;
}

export const isOff = (setting) => Boolean(setting && setting.kind === 'off');

/** Does this talent come up on a day of this type? (Active and not Off; spec 6.8) */
export function doesOn(talent, type) {
  return talent.role === 'active' && !isOff(settingFor(talent, type));
}

/** Talents of a day (Active, not Off), in the order they were added. */
export function talentsOfDay(state, date) {
  const type = dayType(date);
  return state.talents.filter((t) => doesOn(t, type)).sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * The anchor a talent sits under on a day type: an anchor id, or null (Anytime today).
 * "After {talent}" uses that talent's own place; when that talent is not on the day (dormant,
 * deleted, Off), it falls back to that talent's anchor (spec 6.8). Loops end at null.
 */
export function baseAnchor(state, talent, type, seen = new Set()) {
  const s = settingFor(talent, type);
  if (!s || s.kind === 'off') return null;
  if (s.kind === 'anchor') return state.anchors.some((a) => a.id === s.anchorId) ? s.anchorId : null;
  if (s.kind === 'after') {
    if (seen.has(talent.id)) return null;
    seen.add(talent.id);
    const prev = state.talents.find((t) => t.id === s.talentId);
    return prev ? baseAnchor(state, prev, type, seen) : null;
  }
  return null;
}

/** The talent this one comes right after on a day, when that talent is also on the day. */
function afterOf(talent, type, onDay) {
  const s = settingFor(talent, type);
  if (!s || s.kind !== 'after') return null;
  return onDay.has(s.talentId) ? s.talentId : null;
}

/**
 * The plan of a day (spec 5.1, 6.9): groups in anchor order, then Anytime today.
 * Inside a group: rank(talent) (smaller first; e.g. the part's grace runs out first), then the
 * order the talents were added; a talent set to "After {talent}" comes right after that talent.
 * Returns [{ anchorId, anchor, talents: [talent] }] (anchorId null = Anytime today).
 */
export function dayPlan(state, date, { talents = null, rank = () => 0 } = {}) {
  const type = dayType(date);
  const list = (talents || talentsOfDay(state, date)).slice();
  const onDay = new Set(list.map((t) => t.id));
  const groups = new Map();
  for (const t of list) {
    const id = baseAnchor(state, t, type);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(t);
  }
  const ordered = anchorList(state, type);
  const extra = state.anchors.filter((a) => !ordered.includes(a));
  const out = [];
  for (const a of [...ordered, ...extra]) {
    if (groups.has(a.id)) out.push({ anchorId: a.id, anchor: a, talents: orderGroup(groups.get(a.id), type, onDay, rank) });
  }
  if (groups.has(null)) out.push({ anchorId: null, anchor: null, talents: orderGroup(groups.get(null), type, onDay, rank) });
  return out;
}

function orderGroup(list, type, onDay, rank) {
  const inGroup = new Set(list.map((t) => t.id));
  const heads = list.filter((t) => {
    const prev = afterOf(t, type, onDay);
    return !prev || !inGroup.has(prev);
  }).sort((a, b) => rank(a) - rank(b) || a.createdAt - b.createdAt);
  const out = [];
  const placed = new Set();
  const place = (t) => {
    if (placed.has(t.id)) return;
    placed.add(t.id);
    out.push(t);
    list.filter((x) => afterOf(x, type, onDay) === t.id).sort((a, b) => a.createdAt - b.createdAt).forEach(place);
  };
  heads.forEach(place);
  list.forEach(place); // anything left by a loop
  return out;
}

/** Would "talentId after targetId" make a loop on this day type? (spec 5.8.5) */
export function makesLoop(state, talentId, targetId, type) {
  let cur = targetId;
  const seen = new Set();
  while (cur && !seen.has(cur)) {
    if (cur === talentId) return true;
    seen.add(cur);
    const t = state.talents.find((x) => x.id === cur);
    const s = t ? settingFor(t, type) : null;
    cur = s && s.kind === 'after' ? s.talentId : null;
  }
  return false;
}

/** The anchor's name of a setting: the anchor, "After {talent}" (L188), or null. */
export function settingName(state, setting, afterLabel) {
  if (!setting) return null;
  if (setting.kind === 'anchor') {
    const a = state.anchors.find((x) => x.id === setting.anchorId);
    return a ? a.name : null;
  }
  if (setting.kind === 'after') {
    const t = state.talents.find((x) => x.id === setting.talentId);
    return t ? afterLabel(t.name) : null;
  }
  return null;
}

/**
 * Talents that came right after a deleted (or retired) talent take its place (spec 6.8, 11 #10):
 * their setting becomes the deleted talent's own setting. Returns the changed talents.
 */
export function relinkAfter(state, goneId) {
  const gone = state.talents.find((t) => t.id === goneId);
  const out = [];
  for (const t of state.talents) {
    if (t.id === goneId) continue;
    const a = { ...(t.anchors || { weekday: null, weekend: 'same' }) };
    let changed = false;
    for (const type of DAY_TYPES) {
      const key = type;
      const s = a[key];
      if (s && s !== 'same' && s.kind === 'after' && s.talentId === goneId) {
        const own = gone ? settingFor(gone, type) : null;
        a[key] = own && own.kind === 'after' && own.talentId === t.id ? null : (own && own.kind !== 'off' ? own : null);
        changed = true;
      }
    }
    if (changed) out.push({ ...t, anchors: a });
  }
  return out;
}

/** Talents using an anchor lose it (deleting an anchor, spec 4.4). Returns the changed talents. */
export function dropAnchor(state, anchorId) {
  const out = [];
  for (const t of state.talents) {
    const a = { ...(t.anchors || { weekday: null, weekend: 'same' }) };
    let changed = false;
    for (const key of DAY_TYPES) {
      const s = a[key];
      if (s && s !== 'same' && s.kind === 'anchor' && s.anchorId === anchorId) {
        a[key] = null;
        changed = true;
      }
    }
    if (changed) out.push({ ...t, anchors: a });
  }
  return out;
}
