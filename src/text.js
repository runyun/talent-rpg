// Text lookup and filling. English only; this is not a multi-language layer.
// Rules (spec section 8):
// - Fill {variable} placeholders.
// - If a variable has no value, remove its whole unit: the (...) group it is in,
//   otherwise the " | " or " · " segment it is in, otherwise just the placeholder.
//   Never show blanks or "undefined".
// - Count 1 uses the singular of the following plural noun; any other count uses the plural.

import {
  S, E, C, L, G, H, X, D, TI, W, R, N, T, K, Q, ITEMS,
} from './strings.js';

const TABLES = [S, E, L, X];

// System tags like [TRIAL] (spec 3): each theme shows them with its own symbols.
// In the copy they are always written [TAG]. text() marks them with two private-use
// characters; dom.js turns a marked tag into <span class="sys-tag">TAG</span>, and the
// theme's CSS adds the symbols. plain() gives the [TAG] form for non-DOM uses (share text).
export const TAG_OPEN = '\uE000';
export const TAG_CLOSE = '\uE001';
const TAG_RE = /\[([A-Z][A-Z ]*[A-Z])\]/g;

function markTags(template) {
  return template.replace(TAG_RE, (m, name) => `${TAG_OPEN}${name}${TAG_CLOSE}`);
}

/** Text with marked tags back to the copy form ("[TRIAL] ..."). */
export function plain(s) {
  return String(s).replace(/\uE000([^\uE001]*)\uE001/g, '[$1]');
}

// Plural nouns that appear right after a count in the copy sheet.
const STOP_WORDS = ['of', 'in', 'on', 'at', 'to', 'for', 'from', 'by', 'with', 'and', 'or'];

const SINGULAR = {
  tickets: 'ticket',
  slots: 'slot',
  days: 'day',
  draws: 'draw',
  sessions: 'session',
  prizes: 'prize',
  jackpots: 'jackpot',
  differences: 'difference',
  weeks: 'week',
  steps: 'step',
  practices: 'practice',
  passes: 'pass',
  companions: 'companion',
  checks: 'check',
  keepsakes: 'keepsake',
  tips: 'tip',
  times: 'time',
  nights: 'night',
  experiments: 'experiment',
  tries: 'try',
  talents: 'talent',
};

function isMissing(value) {
  return value === undefined || value === null || value === '' || (typeof value === 'number' && Number.isNaN(value));
}

/** Raw entry for a code (string or array). Throws for unknown codes so gaps show up in development. */
export function raw(key) {
  for (const table of TABLES) {
    if (Object.prototype.hasOwnProperty.call(table, key)) return table[key];
  }
  throw new Error(`Unknown text key: ${key}`);
}

/** Fill a template string with values. */
export function fill(template, vars = {}) {
  let out = template;

  // 1. Remove units that contain a missing variable.
  const names = [...out.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  for (const name of new Set(names)) {
    if (!isMissing(vars[name])) continue;
    out = removeUnit(out, `{${name}}`);
  }

  // 2. Singular after a count of 1 (look at most 3 words ahead; stop at a placeholder, a number
  //    or a word like "of" that starts another count: "1 of 7 days" stays as it is).
  const tokens = out.split(/(\s+)/); // words at even indexes, spaces at odd indexes
  for (let i = 0; i < tokens.length; i += 2) {
    const m = tokens[i].match(/\{(\w+)\}/);
    if (!m) continue;
    const value = vars[m[1]];
    if (typeof value === 'boolean' || Number(value) !== 1) continue;
    for (let j = i + 2; j <= i + 6 && j < tokens.length; j += 2) {
      if (tokens[j].includes('{') || /^\d/.test(tokens[j]) || STOP_WORDS.includes(tokens[j])) break;
      const word = tokens[j].replace(/[.,:;!?]+$/, '');
      if (SINGULAR[word]) {
        tokens[j] = SINGULAR[word] + tokens[j].slice(word.length);
        break;
      }
    }
  }
  out = tokens.join('');

  // 3. Substitute.
  out = out.replace(/\{(\w+)\}/g, (m, name) => String(vars[name]));
  return out;
}

function removeUnit(str, placeholder) {
  let s = str;
  while (s.includes(placeholder)) {
    const at = s.indexOf(placeholder);

    // Inside a (...) group: remove the group and the space before it.
    const open = s.lastIndexOf('(', at);
    const close = s.indexOf(')', at);
    if (open !== -1 && close !== -1 && s.lastIndexOf(')', at) < open) {
      s = (s.slice(0, open).replace(/\s+$/, '') + s.slice(close + 1)).trim();
      continue;
    }

    // Inside a " | " or " · " segment.
    const sepRe = / [|·] /g;
    const seps = [...s.matchAll(sepRe)].map((m) => m.index);
    if (seps.length > 0) {
      const before = seps.filter((i) => i < at).pop();
      const after = seps.find((i) => i > at);
      const start = before === undefined ? 0 : before;
      const end = after === undefined ? s.length : after;
      if (before === undefined) {
        // First segment: remove it and the separator after it.
        s = s.slice(end + 3);
      } else {
        s = s.slice(0, start) + s.slice(end);
      }
      continue;
    }

    // Plain placeholder: remove it and collapse spaces.
    s = s.replace(placeholder, '').replace(/ {2,}/g, ' ').replace(/ ([.,:])/g, '$1').trim();
  }
  return s;
}

/** Look up a code and fill it. For array entries, pass an index: text('L81', {}, 2). */
export function text(key, vars = {}, index) {
  let entry = raw(key);
  if (Array.isArray(entry)) {
    if (index === undefined) throw new Error(`Text key ${key} is a list; pass an index`);
    entry = entry[index];
  }
  return fill(markTags(entry), vars);
}

/** The tag of a copy entry without its symbols, e.g. tagOf('S157') -> 'SET UP'. */
export function tagOf(key) {
  const m = String(raw(key)).match(/\[([A-Z][A-Z ]*[A-Z])\]/);
  return m ? m[1] : '';
}

/** Guide entry (G series): { group, title, text, unlock }. */
export function guide(key) {
  return G[key];
}

export const GUIDE_KEYS = Object.keys(G);

/** How it works step (H series): { title, text, example }. */
export function how(key) {
  return H[key];
}

export const HOW_KEYS = Object.keys(H);

/** A part of you (D series): { name, meaning, examples }. */
export function dimension(key) {
  return D[key];
}

/** A title (TI series): { group, name, condition, progress }. */
export function title(key) {
  return TI[key];
}

export const TITLE_KEYS = Object.keys(TI);

/** Week start companion line (W series) by situation key and tone. */
export function weekLine(key, tone, vars = {}) {
  return fill(W[key][tone], vars);
}

/** Companion visit line in Room (R series, spec 7.20) by situation key and tone. */
export function visitLine(key, tone, vars = {}) {
  return fill(R[key][tone], vars);
}

/** Congratulation line by tone: 'gentle' | 'brief' | 'firedUp'. */
export function congrats(key, tone, vars = {}) {
  return fill(C[key][tone], vars);
}

/** A story of The Ascendant (N series): { type, title, lead }. */
export function story(key) {
  return N[key];
}

export const STORY_KEYS = Object.keys(N);

/** A companion tip (T series): { dim, text }. */
export function tip(key) {
  return T[key];
}

export const TIP_KEYS = Object.keys(T);

/** A coach line (copy sheet part 16): K{nn}'s field filled, or null when it has none. */
export function coach(key, field, vars = {}) {
  const k = K[key];
  return k && k[field] ? fill(k[field], vars) : null;
}

/** A coach column that holds several lines (Try): each filled. */
export function coachLines(key, field, vars = {}) {
  const k = K[key];
  const v = k && k[field];
  if (!v) return [];
  return (Array.isArray(v) ? v : [v]).map((t) => fill(t, vars));
}

/** A question of the Q series, filled. */
export function question(key, vars = {}) {
  return Q[key] ? fill(Q[key].question, vars) : null;
}

/** A line of a question's answer (Ask your data, 5.25): field 'answer' or 'more'; null when there is none. */
export function questionLine(key, field, vars = {}) {
  return Q[key] && Q[key][field] ? fill(Q[key][field], vars) : null;
}

/** The group of a question (L264 word). */
export const questionGroup = (key) => (Q[key] ? Q[key].group : null);

export { ITEMS };
