// Rank challenge screens (spec 5.7) and the rank-up card (7.3). Full screen.

import { el, mount } from '../dom.js';
import { text, raw, plain } from '../text.js';
import { CONFIG } from '../config.js';
import { fmtValue } from '../format.js';
import {
  state, talentById, newId, commitRecord, updateOpenMetric, saveTalent, addMetric,
} from '../store.js';
import { finishRecord } from '../model/record.js';
import { STAR, anyTimeChallenge, challengeEntry } from '../model/challenge.js';
import { dimLabel } from '../model/dims.js';
import { congratsBlock } from './companions.js';
import { backButton } from './widgets.js';
import { textSheet } from './sheets.js';
import { openMasterSheet } from './mastery.js';
import { showVault } from './tabs.js';
import { app } from './app.js';
import { arriveAtToday } from './today.js';
import { leave } from './finish.js';

const rankWord = (rank) => (rank === STAR ? 'S' : rank);

function rulesList(talent) {
  // Physical (spec 7.3): rule 1 is S502, without S196.
  const first = anyTimeChallenge(talent)
    ? el('li', {}, el('p', {}, text('S502')))
    : el('li', {}, el('p', {}, text('S195', { talent: talent.name })), el('p', { class: 'muted small' }, text('S196')));
  return el('ol', { class: 'rules' },
    first,
    el('li', {}, el('p', {}, text('S197'))),
    el('li', {}, el('p', {}, text('S198'))));
}

function valueCard(talent, value) {
  return el('div', { class: 'card challenge-card' },
    el('span', { class: 'part-label small muted' }, raw('L122')),
    el('span', { class: 'target-big num' }, fmtValue(talent, value)),
    el('span', { class: 'card-focus' }, talent.focus));
}

/** Challenge intro (5.7). */
export function renderChallengeIntro(root, talentId) {
  const t = talentById(talentId);
  if (!t) {
    app.home();
    return;
  }
  const now = new Date();
  const entry = challengeEntry(state, t, now);
  if (!entry) {
    app.home();
    return;
  }
  const start = el('button', {
    type: 'button',
    class: 'btn btn-primary btn-main',
    disabled: !entry.ready || undefined,
    onclick: () => app.challengeRun(t.id),
  }, raw('L123'));
  mount(root, el('section', { class: 'full fade-in' },
    el('div', { class: 'page-top' }, backButton(() => app.challengeBack())),
    el('h1', { class: 'page-title' }, text('S194', { rank: rankWord(entry.rank) })),
    valueCard(t, entry.value),
    rulesList(t),
    el('p', { class: 'muted small' }, text('S199')),
    el('p', { class: 'muted small' }, text('S200')),
    el('div', { class: 'stack full-bottom' },
      entry.ready ? null : el('p', { class: 'muted small' }, text('S146', { rank: rankWord(entry.rank), value: fmtValue(t, entry.value) })),
      start,
      el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => app.challengeBack() }, raw('L10')))));
}

/** During the challenge: the value, focus and checks; then Passed or Not yet. */
export function renderChallengeRun(root, talentId) {
  const t = talentById(talentId);
  const entry = t && challengeEntry(state, t, new Date());
  if (!entry || !entry.ready) {
    app.home();
    return;
  }
  const checks = (t.checks || []).filter(Boolean);
  const pick = (result) => () => record(t.id, 'challenge', result);
  mount(root, el('section', { class: 'full fade-in' },
    el('p', { class: 'muted small' }, text('S194', { rank: rankWord(entry.rank) })),
    el('div', { class: 'challenge-run' },
      el('span', { class: 'target-big num' }, fmtValue(t, entry.value)),
      el('span', { class: 'card-focus' }, t.focus)),
    checks.length ? el('div', { class: 'card' }, el('span', { class: 'part-label small muted' }, raw('L98')), ...checks.map((c) => el('span', { class: 'check-line' }, c))) : null,
    el('div', { class: 'stack full-bottom' },
      el('p', { class: 'muted small' }, text('S201')),
      el('div', { class: 'btn-pair btn-pair-big' },
        el('button', { type: 'button', class: 'btn btn-primary', onclick: pick('passed') }, raw('L111')),
        el('button', { type: 'button', class: 'btn btn-outline', onclick: pick('notYet') }, raw('L112'))))));
}

async function record(talentId, kind, result) {
  const now = new Date();
  const talent = talentById(talentId);
  const out = finishRecord({
    state, id: newId(), kind, talent, result, now,
  });
  if (out.error) return;
  await commitRecord(out);
  updateOpenMetric({ practiced: true });
  app.challengeResult({ view: out.view, talent: out.talent, recordId: out.record.id });
}

/** A small line of the rank-up screen. */
const line = (node) => el('p', { class: 'result-line' }, node);

/** Vault results and the jackpot share of this challenge (a challenge is a practice day). */
function vaultNodes(view) {
  return [
    ...(view.vaultLines || []).map((l) => (l.label
      ? el('div', { class: 'card-split result-line' }, el('span', { class: 'muted' }, text(l.label.key, l.label.vars)), el('strong', {}, text(l.key, l.vars || {})))
      : line(text(l.key, l.vars || {})))),
    view.jackpotLine ? el('p', { class: 'muted small' }, text(view.jackpotLine.key, view.jackpotLine.vars)) : null,
  ];
}

/** The oldest Needs work line (S367), or null. */
function oldestNeedsWork(t) {
  const list = (t.needsWork || []).slice().sort((a, b) => a.createdAt - b.createdAt);
  return list.length ? list[0].text : null;
}

/** New focus: one line to change the focus; saving closes the screen (5.7). */
function newFocus(t) {
  textSheet({
    title: raw('L128')[0],
    value: t.focus || '',
    maxlength: 80,
    onSave: async (v) => {
      await saveTalent({ ...talentById(t.id), focus: v });
      addMetric({ type: 'focusEdit', at: Date.now(), talentId: t.id });
      app.home();
    },
  });
}

/**
 * Challenge result (5.7). Passed = the rank-up screen (inverted): S202, the new letter big, Rank,
 * S368, S203, S204, then a new focus (Keep focus / New focus), or after S: Keep going ★ / Master it.
 * A star: S28 with Done and Share card. Not yet: S205-S209 and Done.
 */
export function renderChallengeResult(root, {
  view, talent, recordId, snapshot = null,
}) {
  const t = talent;
  const parts = [];
  const congrats = (view.congrats || []).map((c) => congratsBlock(c.kind, recordId, c.vars)).filter(Boolean);
  // Back to Today: after a pass the new letter stamps down on the card (3.3). A Count talent's new
  // rank came from a Done (6.26): Saved · Undo follows, as after any practice.
  const home = () => {
    if (view.countRank && snapshot) {
      leave(snapshot, t.dimension || null, 'rank', t.id);
      return;
    }
    arriveAtToday(view.passed ? 'rank' : 'done', t.dimension || null, t.id);
    app.home();
  };
  const done = el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: home }, raw('L02'));
  const share = el('button', { type: 'button', class: 'btn btn-text-wide', onclick: () => shareRankCard(t, view) }, raw('L124'));
  let inverse = false;
  if (view.passed) {
    inverse = true;
    // Count (6.26): no challenge value; the line names the time instead (S653, 6.26).
    parts.push(el('p', { class: 'muted small' }, view.countRank
      ? text('S653', { talent: t.name, n: view.count.new })
      : text('S202', { talent: t.name, value: fmtValue(t, view.challengeValue) })));
    if (view.star) {
      parts.push(el('p', { class: 'rankup-star' }, text('S28', { count: view.star })));
    } else {
      parts.push(el('p', { class: 'rankup-letter' }, t.rank), el('p', { class: 'rank-word' }, text('L48', { rank: t.rank })));
    }
    if (view.rankMana) parts.push(el('p', { class: 'muted small' }, text('S368', { m: view.rankMana })));
    if ((view.gained || []).length > 1) parts.push(line(text('S203', { ranks: view.gained.join(', ') })));
    if (view.slots) parts.push(line(text('S204', { ...view.slots, dimension: dimLabel(view.slots.dimension) })));
    for (const lv of view.firstLv || []) parts.push(line(text('S364', { dimension: dimLabel(view.dimension.dim), lv })));
    if (view.vaultUnlocked) {
      parts.push(el('button', { type: 'button', class: 'line-tap result-line', onclick: () => { showVault(); app.tab('world'); } }, text('S183')));
    }
    parts.push(...vaultNodes(view));
    if (view.star) {
      parts.push(...congrats, el('div', { class: 'stack full-bottom' }, done, share));
    } else if (view.askMaster) {
      // Passing S: Keep going for stars, or master it (asked once, masterAsked).
      parts.push(el('hr', { class: 'rule' }), el('p', {}, text('S377')), ...congrats,
        el('div', { class: 'stack full-bottom' },
          el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: home }, raw('L181')[1]),
          el('button', { type: 'button', class: 'btn btn-outline', onclick: () => openMasterSheet(talentById(t.id)) }, raw('L181')[0]),
          share));
    } else {
      const nw = oldestNeedsWork(t);
      parts.push(el('hr', { class: 'rule' }),
        el('p', { class: 'muted small' }, text('S366')),
        el('p', { class: 'focus-quote' }, t.focus ? `“${t.focus}”` : '—'),
        nw ? el('p', { class: 'muted small' }, text('S367', { text: nw })) : null,
        ...congrats,
        el('div', { class: 'stack full-bottom' },
          el('button', { type: 'button', class: 'btn btn-primary btn-main', onclick: home }, raw('L180')[0]),
          el('button', { type: 'button', class: 'btn btn-outline', onclick: () => newFocus(t) }, raw('L180')[1]),
          share));
    }
  } else {
    parts.push(el('p', { class: 'finish-big' }, text('S205')),
      el('p', {}, text('S206')),
      el('p', { class: 'muted small' }, text('S207')),
      ...vaultNodes(view),
      el('p', { class: 'muted small' }, text('S208')),
      el('p', { class: 'muted small' }, text('S209')),
      el('div', { class: 'full-bottom' }, done));
  }
  const screen = el('section', { class: `full finish-body rank-up anim-wait fade-in${inverse ? ' inverse' : ''}` }, parts.filter(Boolean));
  mount(root, screen);
  // The big letter appears 1 s after the screen (spec 3.3).
  setTimeout(() => screen.classList.remove('anim-wait'), CONFIG.animDelayMs);
}

// ---- Rank-up card (7.3): 1080x1350, inverted colors, thin frame ----

function wrapLines(ctx, s, max) {
  const words = String(s).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const tryLine = line ? `${line} ${w}` : w;
    if (ctx.measureText(tryLine).width > max && line) {
      lines.push(line);
      line = w;
    } else line = tryLine;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawRankCard(t, view) {
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1350;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 4;
  ctx.strokeRect(48, 48, c.width - 96, c.height - 96);
  ctx.fillStyle = '#000000';
  const font = '-apple-system, "SF Pro Text", system-ui, sans-serif';
  ctx.font = `600 64px ${font}`;
  let y = 260;
  for (const line of wrapLines(ctx, t.name, 880)) {
    ctx.fillText(line, 110, y);
    y += 80;
  }
  ctx.font = `700 104px ${font}`;
  y += 120;
  ctx.fillText(`${text('L48', { rank: view.rankOld })} → ${text('L48', { rank: t.rank })}`, 110, y);
  ctx.font = `400 52px ${font}`;
  y += 140;
  const value = view.countRank ? fmtValue(t, view.count.new) : fmtValue(t, view.challengeValue);
  for (const line of wrapLines(ctx, `${t.focus} · ${value}`, 860)) {
    ctx.fillText(line, 110, y);
    y += 68;
  }
  ctx.fillStyle = '#595959';
  ctx.font = `400 36px ${font}`;
  ctx.fillText(raw('L74'), 110, c.height - 110);
  return c;
}

async function shareRankCard(t, view) {
  const canvas = drawRankCard(t, view);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  // A Count talent's sentence tells the times (S659, 6.26).
  const words = plain(t.kind === 'count'
    ? text('S659', { talent: t.name, rank: t.rank, n: t.count })
    : text('S25', { talent: t.name, rank: t.rank, value: fmtValue(t, view.challengeValue) }));
  const file = new File([blob], `${raw('L74')}-rank-${t.rank}.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: words });
      return;
    } catch {
      return; // closed by the user
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
}
