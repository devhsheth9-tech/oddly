// ODDLY engine: every puzzle and every score comes from here.
// The browser uses it to play and the server uses it to replay a game and work out the score itself.

import { WORD_SETS } from './words.js';

export const GAP = 320;          // pause between puzzles (ms)
export const MODES = {
  rush:    { name: 'Rush',      ranked: true,  bucket: 400 },
  onelife: { name: 'One Life',  ranked: true,  bucket: 300 },
  shades:  { name: 'Shades',    ranked: true,  bucket: 200 },
  misfit:  { name: 'Misfit',    ranked: true,  bucket: 150 },
  daily:   { name: 'Daily Ten', ranked: true,  bucket: 200 },
  chill:   { name: 'Chill',     ranked: false, bucket: 1 },
};
export const RANKED = Object.keys(MODES).filter(m => MODES[m].ranked);
export const DAILY_ROUNDS = 10;
export const ROOM_ROUNDS = 10;
export const ROOM_LIMIT = 12000;

// ---------- seeded randomness ----------
export function rng(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next(); next();
  const r = {
    f: next,
    int: n => Math.floor(next() * n),
    range: (lo, hi) => lo + next() * (hi - lo),
    pick: list => list[Math.floor(next() * list.length)],
    sign: () => (next() < 0.5 ? -1 : 1),
    shuffle(list) {
      const c = list.slice();
      for (let i = c.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [c[i], c[j]] = [c[j], c[i]];
      }
      return c;
    },
  };
  return r;
}

// Oklch to hex, so "a bit lighter" looks like the same step in every colour.
export function oklch(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return '#' + rgb.map(v => {
    v = Math.min(1, Math.max(0, v));
    v = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(v * 255).toString(16).padStart(2, '0');
  }).join('');
}

// ---------- puzzles ----------
const SIZES = [4, 6, 9, 12, 16, 20, 25, 30];
const COLS = { 4: 2, 6: 2, 9: 3, 12: 3, 16: 4, 20: 4, 25: 5, 30: 5 };
const MAX_TILES = { shade: 30, face: 20, tilt: 25, size: 25, dots: 12, mirror: 20, glyph: 25, pixel: 16, spin: 16, word: 9 };

const VISUAL = ['face', 'shade', 'tilt', 'glyph', 'dots', 'size', 'mirror', 'pixel', 'spin'];
const EASY = ['face', 'shade', 'glyph', 'tilt', 'size'];
export const TYPE_NAMES = {
  shade: 'Colour', face: 'Faces', tilt: 'Tilt', size: 'Size', dots: 'Counting',
  mirror: 'Mirrors', glyph: 'Letters', pixel: 'Patterns', spin: 'Spinning', word: 'Words',
};

// From easy to sneaky.
const LOOKALIKES = [['1', '7'], ['X', 'K'], ['U', 'V'], ['V', 'Y'], ['M', 'N'], ['P', 'R'], ['3', '8'], ['H', 'N'], ['E', 'F'], ['C', 'G'], ['Z', '2'], ['S', '5'], ['O', 'Q'], ['8', 'B']];
const MIRRORS = ['R', 'F', 'J', 'G', 'P', '2', '4', '7', 'K', 'S'];
// From obvious to sneaky. Each entry is [feature, normal value, odd value].
const FACE_TELLS = [
  ['mouth', 'smile', 'frown'], ['mouth', 'smile', 'oh'], ['eyes', 2, 1], ['hat', 0, 1],
  ['eyes', 2, 3], ['mouth', 'flat', 'smile'], ['hair', 3, 2], ['wink', 0, 1],
  ['look', 1, -1], ['tooth', 1, 0], ['brow', 1, -1], ['cheeks', 1, 0], ['tooth', 1, 2],
];

function gridFor(type, d, r) {
  const wobble = r.f() < 0.35 ? -1 : 0;
  const i = Math.max(0, Math.min(SIZES.length - 1, Math.round(0.6 + d * 6.6) + wobble));
  let n = SIZES[i];
  while (n > MAX_TILES[type]) n = SIZES[SIZES.indexOf(n) - 1];
  return n;
}

export function makePuzzle(seed, n, type, d) {
  const r = rng(`${seed}:${n}:${type}`);
  d = Math.max(0, Math.min(1, d));
  const lerp = (a, b) => a + (b - a) * Math.pow(d, 0.7);
  const p = { n, type, d, scene: r.int(6) };

  if (type === 'word') {
    const set = r.pick(WORD_SETS);
    p.count = d < 0.25 ? 4 : d < 0.65 ? 6 : 9;
    if (p.count - 1 > set.in.length) p.count = 6;
    p.cols = p.count === 9 ? 3 : 2;
    p.odd = r.int(p.count);
    const normals = r.shuffle(set.in).slice(0, p.count - 1);
    p.oddWord = r.pick(set.out);
    p.words = normals.slice();
    p.words.splice(p.odd, 0, p.oddWord);
    p.why = set.why;
    return p;
  }

  p.count = gridFor(type, d, r);
  p.cols = COLS[p.count];
  p.odd = r.int(p.count);
  p.hue = r.int(360);

  if (type === 'shade') {
    const step = lerp(0.13, 0.018), L = r.range(0.5, 0.76), C = r.range(0.09, 0.16);
    p.color = oklch(L, C, p.hue);
    p.oddColor = oklch(L + step * r.sign(), C, p.hue);
    p.gap = Math.round(step * 1000) / 10;
  } else if (type === 'tilt') {
    p.angle = r.int(8) * 45 + r.int(20);
    p.oddAngle = p.angle + lerp(48, 11) * r.sign();
    p.shape = r.pick(['arrow', 'leaf', 'pill']);
  } else if (type === 'size') {
    p.scale = 0.66;
    p.oddScale = 0.66 * (1 + lerp(0.34, 0.11) * r.sign());
    p.shape = r.pick(['dot', 'star', 'blob']);
  } else if (type === 'face') {
    const top = Math.min(FACE_TELLS.length, 4 + Math.round(d * 9));
    const from = Math.max(0, Math.round(d * 6) - 1);
    const [feature, normal, odd] = FACE_TELLS[from + r.int(top - from)];
    p.face = { body: r.int(5), mouth: 'smile', eyes: 2, look: r.pick([-1, 0, 1]), hair: r.pick([0, 3]), hat: 0, tooth: 0, brow: 0, cheeks: 0, wink: 0 };
    p.face[feature] = normal;
    if (feature === 'look' || feature === 'wink') p.face.eyes = 2;
    p.oddFace = { ...p.face, [feature]: odd };
  } else if (type === 'dots') {
    const k = Math.min(6, 3 + Math.round(d * 3));
    const layout = c => r.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]).slice(0, c).sort();
    const add = r.sign();
    p.tiles = Array.from({ length: p.count }, (_, i) => layout(i === p.odd ? k + add : k));
  } else if (type === 'mirror') {
    p.glyph = r.pick(MIRRORS);
    p.flip = r.f() < 0.3 ? 1 : 0;
    p.angle = d > 0.5 ? r.pick([0, 90, 180, 270]) : 0;
  } else if (type === 'glyph') {
    const from = Math.round(d * 8), pair = LOOKALIKES[from + r.int(6)], s = r.int(2);
    p.glyph = pair[s];
    p.oddGlyph = pair[1 - s];
  } else if (type === 'pixel') {
    const side = d < 0.4 ? 3 : 4, cells = side * side;
    const base = Array.from({ length: cells }, () => (r.f() < 0.5 ? 1 : 0));
    if (!base.includes(1)) base[r.int(cells)] = 1;
    p.side = side;
    p.cells = base;
    p.oddCells = base.slice();
    const flips = d < 0.3 ? 2 : 1;
    r.shuffle(base.map((_, i) => i)).slice(0, flips).forEach(i => { p.oddCells[i] ^= 1; });
  } else if (type === 'spin') {
    p.dir = r.sign();
    p.speed = Math.round(lerp(3.2, 2.2) * 100) / 100;
  }
  return p;
}

// Deals puzzle types so the same kind never comes twice in a row.
function dealType(seed, n, pool, prev = null) {
  const block = Math.floor(n / pool.length);
  let bag;
  for (let b = 0; b <= block; b++) {
    bag = rng(`${seed}:bag:${b}`).shuffle(pool);
    if (bag[0] === prev) bag.push(bag.shift());
    prev = bag[bag.length - 1];
  }
  return bag[n % pool.length];
}

export function puzzleFor(mode, seed, n, calm = false) {
  const visual = calm ? VISUAL.filter(t => t !== 'spin') : VISUAL;
  if (mode === 'shades') return makePuzzle(seed, n, 'shade', n / 26);
  if (mode === 'misfit') return makePuzzle(seed, n, 'word', n / 18);
  if (mode === 'daily' || mode === 'room') {
    // Same for everyone, so never uses moving puzzles.
    const pool = [...VISUAL.filter(t => t !== 'spin'), 'word'];
    return makePuzzle(seed, n, dealType(seed, n, pool), 0.12 + n * 0.085);
  }
  if (mode === 'chill') {
    const pool = [...visual, 'word'];
    return makePuzzle(seed, n, dealType(seed, n, pool), 0.12 + rng(`${seed}:c${n}`).f() * 0.55);
  }
  const easy = rng(`${seed}:easy`).shuffle(EASY);
  const type = n < easy.length ? easy[n] : dealType(seed, n - easy.length, visual, easy[easy.length - 1]);
  return makePuzzle(seed, n, type, mode === 'onelife' ? (n + 2) / 30 : n / 36);
}

export const dailySeed = date => `daily-${date}`;
export const utcDay = (ms = Date.now()) => new Date(ms).toISOString().slice(0, 10);

// ---------- a game in progress ----------
const NO_LIMIT = Infinity;

export class Run {
  constructor(mode, seed, calm = false) {
    if (!MODES[mode]) throw new Error('unknown mode');
    this.mode = mode; this.seed = seed; this.calm = !!calm;
    this.n = 0; this.score = 0; this.combo = 0; this.bestCombo = 0;
    this.hits = 0; this.misses = 0; this.over = false; this.endedAt = 0;
    this.lives = mode === 'misfit' ? 3 : mode === 'onelife' || mode === 'shades' ? 1 : 0;
    this.clock = mode === 'rush' ? 45000 : NO_LIMIT;  // moment the Rush clock hits zero
    this.shownAt = 0;
    this.marks = [];          // Daily Ten results, for sharing
    this.reactions = [];      // [type, ms]
    this.puzzle = puzzleFor(mode, seed, 0, this.calm);
  }

  // Time allowed on the current puzzle.
  get limit() {
    if (this.mode === 'onelife') return Math.max(2600, 9000 - this.n * 230);
    if (this.mode === 'shades') return 12000;
    if (this.mode === 'misfit') return Math.max(6000, 14000 - this.n * 350);
    if (this.mode === 'daily') return 15000;
    return NO_LIMIT;
  }
  get deadline() { return Math.min(this.clock, this.shownAt + this.limit); }

  end(t) { this.over = true; this.endedAt = t; }

  next(t, gap) {
    this.n++;
    if (this.mode === 'daily' && this.n >= DAILY_ROUNDS) return this.end(t);
    this.shownAt = t + gap;
    this.puzzle = puzzleFor(this.mode, this.seed, this.n, this.calm);
  }

  fail(t) {
    this.combo = 0; this.misses++;
    if (this.mode === 'daily') { this.marks.push(0); return this.next(t, 1100); }
    this.lives--;
    if (this.lives <= 0) return this.end(t);
    this.next(t, 1900);
  }

  // Moves time forward. Returns true if a puzzle timed out.
  advance(t) {
    let timedOut = false;
    while (!this.over && t >= this.deadline) {
      const at = this.deadline;
      timedOut = true;
      if (this.clock <= at) { this.end(at); break; }
      this.fail(at);
    }
    return timedOut;
  }

  tap(i, t) {
    this.advance(t);
    if (this.over || t < this.shownAt || !(i >= 0 && i < this.puzzle.count)) return 'ignored';
    const took = t - this.shownAt;
    if (i !== this.puzzle.odd) {
      if (this.mode === 'chill') { this.misses++; return 'miss'; }
      if (this.mode === 'rush') {
        this.combo = 0; this.misses++; this.clock -= 3000;
        if (this.clock <= t) this.end(t);
        return 'miss';
      }
      this.fail(t);
      return 'miss';
    }
    this.hits++; this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.reactions.push([this.puzzle.type, Math.round(took)]);
    if (this.mode === 'daily') {
      this.lastPoints = Math.round(1000 - 700 * Math.min(1, took / 15000));
      this.marks.push(took < 3000 ? 3 : took < 7000 ? 2 : 1);
    } else {
      const speed = Math.max(0, 1 - took / 5000);
      this.lastPoints = Math.round((100 + 100 * speed) * (1 + Math.min(10, this.combo - 1) * 0.1));
    }
    this.score += this.lastPoints;
    if (this.mode === 'rush') this.clock += GAP + Math.max(300, 1700 - this.n * 40);
    this.next(t, this.mode === 'misfit' ? 700 : GAP);
    return 'hit';
  }
}

// ---------- server-side checking ----------
// Replays the list of taps. Returns { score } or { error }.
export function verifyRun({ mode, seed, calm, events, end, elapsed }) {
  if (!MODES[mode]?.ranked) return { error: 'mode' };
  if (!Array.isArray(events) || events.length > 600 || !Number.isFinite(end)) return { error: 'format' };
  if (end > elapsed + 1500) return { error: 'clock' };          // played "faster" than real time
  const run = new Run(mode, seed, calm);
  let last = 0;
  for (const e of events) {
    if (!Array.isArray(e) || !Number.isInteger(e[0]) || !Number.isFinite(e[1]) || e[1] < last) return { error: 'format' };
    last = e[1];
    if (run.over) return { error: 'extra' };
    run.tap(e[0], e[1]);
  }
  if (end < last) return { error: 'format' };
  run.advance(end);
  if (!run.over) return { error: 'unfinished' };
  const times = run.reactions.map(x => x[1]);
  if (times.filter(t => t < 180).length > 2) return { error: 'speed' };
  if (times.length >= 10) {
    const sorted = times.slice().sort((a, b) => a - b), mid = sorted[times.length >> 1];
    const mean = times.reduce((a, b) => a + b, 0) / times.length;
    const spread = Math.sqrt(times.reduce((a, b) => a + (b - mean) ** 2, 0) / times.length);
    if (mid < 320) return { error: 'speed' };
    if (spread < 40) return { error: 'robotic' };
  }
  return { score: run.score, run };
}

// Friendly names for anonymous scores, worked out from the score itself. Nothing extra is stored.
const ADJ = ['Wobbly', 'Grumpy', 'Sneaky', 'Fizzy', 'Sleepy', 'Dizzy', 'Cheeky', 'Bouncy', 'Soggy', 'Jolly', 'Wonky', 'Zippy', 'Crunchy', 'Mighty', 'Curious', 'Giddy', 'Toasty', 'Lucky', 'Spiky', 'Quiet'];
const NOUN = ['Mango', 'Teapot', 'Penguin', 'Noodle', 'Cactus', 'Biscuit', 'Turnip', 'Otter', 'Pickle', 'Waffle', 'Gecko', 'Button', 'Walrus', 'Pretzel', 'Badger', 'Muffin', 'Lychee', 'Sock', 'Yak', 'Pebble'];
export function nickname(key) { const r = rng('nick' + key); return `${r.pick(ADJ)} ${r.pick(NOUN)}`; }
