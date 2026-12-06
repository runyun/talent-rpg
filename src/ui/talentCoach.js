// The coach on the talent page (spec 5.8 items 4, 6, 8; 7.16, 7.18): Stage, Compared with past you
// and the check file. Lines come from the copy sheet (S591-S598, S612, L255-L258, K13, K14).

import { el, svg } from '../dom.js';
import { text, raw, fill } from '../text.js';
import { challengeEntry } from '../model/challenge.js';
import { fmtValue } from '../format.js';
import { state } from '../store.js';
import {
  stageOf, currentStage, stageDay, checkFile, practicesOf, STAGES,
} from '../model/stages.js';
import { pastSelf } from '../model/turning.js';
import { coachData, pastWords, findingKey } from './coach.js';
import { app } from './app.js';

const STAGE_LINE = { Start: 'S592', Climb: 'S593', Plateau: 'S594', Recover: 'S595' };
// A Count talent (7.16): its own lines, and no Next row.
export const COUNT_LINE = { Start: 'S662', Climb: 'S663', Recover: 'S664' };

/** The finding of a talent with this key, or null. */
const findingOf = (key, talentId) => coachData().findings.find((f) => f.key === key && f.talentId === talentId) || null;

/** Stage (item 4): shown from 6 practices on. */
export function stageCard(t, now = new Date()) {
  const s = stageOf(state, t, now);
  if (!s) return null;
  const L255 = raw('L255');
  const entry = currentStage(state.player, t.id);
  const n = entry && entry.stage === s.stage ? stageDay(entry, now) : 1;
  const name = L255[1 + STAGES.indexOf(s.stage)];
  const plateauDays = s.stage === 'Plateau' ? n : null;
  // Next (S596, L275, 7.16): Start -> Try a smaller step (K06); Climb -> the open challenge;
  // Plateau -> Make {check} your focus (K09); Recover -> none.
  const L275 = raw('L275');
  let action = null;
  let open = null;
  if (s.stage === 'Start') {
    const f = findingOf('K06', t.id);
    if (f) [action, open] = [L275[0], () => app.finding(findingKey(f))];
  } else if (s.stage === 'Climb') {
    const c = challengeEntry(state, t, now);
    if (c) [action, open] = [fill(L275[1], { rank: c.rank }), () => app.challenge(t.id)];
  } else if (s.stage === 'Plateau') {
    const f = findingOf('K09', t.id);
    if (f && f.vars.check) [action, open] = [fill(L275[2], { check: f.vars.check }), () => app.finding(findingKey(f))];
  }
  // A Count talent has no Plateau (6.26): Start, Climb, Recover.
  const shown = t.kind === 'count' ? STAGES.filter((x) => x !== 'Plateau') : STAGES;
  return el('section', { class: 'group' },
    el('h2', { class: 'group-title' }, L255[0]),
    el('div', { class: 'card stage-card' },
      el('div', { class: 'stage-bar', 'aria-hidden': 'true' }, shown.map((x) => el('span', { class: `stage-seg${x === s.stage ? ' on' : ''}` }))),
      el('div', { class: 'stage-names small' }, shown.map((x) => el('span', { class: x === s.stage ? 'on' : 'muted' }, L255[1 + STAGES.indexOf(x)]))),
      el('p', {}, el('b', {}, text('S591', { stage: name, n }))),
      el('p', { class: 'muted small' }, text((t.kind === 'count' ? COUNT_LINE : STAGE_LINE)[s.stage], { value: fmtValue(t, t.target), n: plateauDays })),
      action && t.kind !== 'count' ? el('button', { type: 'button', class: 'row row-tap stage-next', onclick: open },
        el('span', { class: 'row-label' }, text('S596', { action })), el('span', { class: 'chev muted', 'aria-hidden': 'true' }, '›')) : null));
}

/** Compared with past you (item 6, 7.18): K14, or K13 in a plateau; two lines of steps by week. */
export function pastCard(t, now = new Date()) {
  const x = pastSelf(state, t, now);
  if (!x) return null;
  const w = pastWords(x);
  const [mine, theirs] = x.lines;
  const all = [...mine, ...theirs];
  const W = 280;
  const H = 90;
  const hi = Math.max(1, ...all);
  const n = Math.max(mine.length, theirs.length);
  const px = (i) => 10 + ((W - 20) * i) / Math.max(1, n - 1);
  const py = (v) => H - 10 - ((H - 20) * v) / hi;
  const line = (vals, cls) => `<polyline class="${cls}" points="${vals.map((v, i) => `${px(i)},${py(v)}`).join(' ')}"/>`;
  const art = svg(line(theirs, 'past-other') + line(mine, 'past-mine'), `0 0 ${W} ${H}`);
  art.classList.add('past-art');
  return el('section', { class: 'group' },
    el('h2', { class: 'group-title' }, raw('L258')),
    el('div', { class: 'card past-card' },
      el('p', {}, w.detail || w.title),
      el('div', { 'aria-hidden': 'true' }, art),
      el('p', { class: 'muted small' }, text(x.key === 'K14b' ? 'S666' : 'S598', {
        n: mine.length, talent: t.name, a: mine[mine.length - 1], talent2: x.vars.talent2, b: theirs[Math.min(theirs.length, mine.length) - 1],
      }))));
}

/**
 * The check file (item 8): name; S597 (10 before -> last 10, or x/n under 20); 10 squares; the
 * label (L257; Weakest with S612 opening the finding that uses it).
 */
export function checkRows(t, onTap) {
  const rows = checkFile(state, t);
  const n = practicesOf(state, t).length;
  const L257 = raw('L257');
  const weakFinding = findingOf('K09', t.id) || findingOf('K01', t.id);
  return rows.map((r) => {
    const last = practicesOf(state, t).slice(-10);
    const squares = el('span', { class: 'check-squares', 'aria-hidden': 'true' },
      last.map((rec, i) => el('span', { class: `sq${(rec.checksMissed || []).includes(r.check) ? '' : ' on'}`, style: `--i:${i}` })));
    const counts = r.before !== null && n >= 20
      ? el('span', { class: 'muted small num' }, `${r.before}/10 → `, el('b', {}, `${r.now}/10`))
      : el('span', { class: 'muted small num' }, `${r.now}/${r.n}`);
    const weakLink = r.label === 2 && weakFinding && weakFinding.vars.check === r.check;
    // Solid: "· retire it ›" opens the K12 finding (S638).
    const solidFinding = r.label === 3 ? coachData().findings.find((f) => f.key === 'K12' && f.talentId === t.id && f.retire === r.check) : null;
    return el('div', { class: 'row check-file-row' },
      el('button', { type: 'button', class: 'check-file-main', onclick: onTap },
        el('span', { class: 'check-file-head' }, el('span', { class: 'row-label' }, r.check), counts),
        r.n ? squares : null),
      r.n >= 10 ? el('span', { class: 'muted small' }, L257[r.label],
        weakLink ? el('button', { type: 'button', class: 'link-btn muted small', onclick: () => app.finding(findingKey(weakFinding)) }, ` ${text('S612')}`) : null,
        solidFinding ? el('button', { type: 'button', class: 'link-btn muted small', onclick: () => app.finding(findingKey(solidFinding)) }, ` ${text('S638')}`) : null) : null);
  });
}
