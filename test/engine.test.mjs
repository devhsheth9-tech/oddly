import test from 'node:test';
import assert from 'node:assert/strict';
import { Run, MODES, RANKED, verifyRun, puzzleFor, makePuzzle, rng, DAILY_ROUNDS } from '../public/engine.js';
import { WORD_SETS } from '../public/words.js';
import { tileHTML } from '../public/draw.js';
import { THEMES } from '../public/themes.js';

export function human(mode, seed, { acc = 0.93, base = 700, r = rng('h' + seed) } = {}) {
  const run = new Run(mode, seed), events = [];
  let guard = 0, last = 0;
  while (!run.over && guard++ < 600) {
    const t = Math.round(Math.max(run.shownAt, last) + base + r.f() * 900 + run.n * 25);
    run.advance(t); if (run.over) break;
    if (t < run.shownAt) continue;
    const i = r.f() < acc ? run.puzzle.odd : (run.puzzle.odd + 1) % run.puzzle.count;
    events.push([i, t]); run.tap(i, t); last = t;
  }
  return { run, events, end: Math.max(run.endedAt, events.at(-1)?.[1] || 0) };
}

test('every mode ends, and the server agrees with the browser on 300 games', () => {
  for (const mode of RANKED) for (let k = 0; k < 60; k++) {
    const g = human(mode, `${mode}${k}`);
    assert.ok(g.run.over, mode);
    const v = verifyRun({ mode, seed: `${mode}${k}`, calm: 0, events: g.events, end: g.end, elapsed: g.end + 2000 });
    assert.equal(v.error, undefined, `${mode}${k} ${v.error}`);
    assert.equal(v.score, g.run.score);
    if (mode === 'daily') assert.equal(g.run.marks.length, DAILY_ROUNDS);
  }
});
test('doing nothing ends every ranked game', () => { for (const m of RANKED) { const r = new Run(m, 'x'); r.advance(1e7); assert.ok(r.over, m); assert.equal(r.score, 0); } });

test('every puzzle has exactly one odd tile, and it looks different', () => {
  const seen = {};
  for (const mode of [...Object.keys(MODES), 'room']) for (let k = 0; k < 150; k++) for (let n = 0; n < 40; n += 3) {
    const p = puzzleFor(mode, 's' + k, n); seen[p.type] = (seen[p.type] || 0) + 1;
    assert.ok(p.odd >= 0 && p.odd < p.count);
    if (p.type === 'shade') { assert.notEqual(p.color, p.oddColor); continue; }
    if (p.type === 'dots') { const c = p.tiles.map(t => t.length), o = c[p.odd]; assert.equal(new Set(c.filter((_, i) => i !== p.odd)).size, 1); assert.ok(!c.filter((_, i) => i !== p.odd).includes(o)); continue; }
    if (p.type === 'word') { assert.equal(new Set(p.words).size, p.count); continue; }
    const h = Array.from({ length: p.count }, (_, i) => tileHTML(p, i, THEMES.candy.scenes[0]));
    assert.equal(new Set(h).size, 2, p.type + JSON.stringify(p)); assert.equal(h.filter(x => x === h[p.odd]).length, 1);
  }
  assert.equal(Object.keys(seen).length, 10);
});
test('the same kind of puzzle never comes twice in a row in Rush', () => { for (let k = 0; k < 100; k++) for (let n = 1; n < 40; n++) { assert.notEqual(puzzleFor('rush', 'q' + k, n).type, puzzleFor('rush', 'q' + k, n - 1).type, k + ' ' + n); } });
test('word sets are sound', () => { for (const s of WORD_SETS) { assert.ok(s.in.length >= 5, s.why); assert.equal(s.in.filter(w => s.out.includes(w)).length, 0, s.why); assert.equal(new Set(s.in).size, s.in.length, s.why); for (const w of [...s.in, ...s.out]) assert.ok(w.length <= 13, w); }
  const w = n => WORD_SETS.find(s => s.why.includes(n));
  const pal = x => { x = x.toLowerCase(); return x === [...x].reverse().join(''); }, dbl = x => /(.)\1/i.test(x);
  assert.ok(w('palindromes').in.every(pal) && !w('palindromes').out.some(pal)); assert.ok(w('double letter').in.every(dbl) && !w('double letter').out.some(dbl));
  assert.ok(w('square numbers').in.every(x => Number.isInteger(Math.sqrt(x))) && !w('square numbers').out.some(x => Number.isInteger(Math.sqrt(x)))); });

test('cheats are refused', () => {
  const seed = 'cheat', mode = 'rush';
  const bot = (fn) => { const run = new Run(mode, seed), ev = []; let i = 0; while (!run.over && i++ < 500) { const t = run.shownAt + fn(i); run.advance(t); if (run.over) break; ev.push([run.puzzle.odd, t]); run.tap(run.puzzle.odd, t); } return { events: ev, end: Math.max(run.endedAt, ev.at(-1)[1]) }; };
  const check = (g, extra = 2000) => verifyRun({ mode, seed, calm: 0, ...g, elapsed: g.end + extra }).error;
  assert.ok(['speed','unfinished'].includes(check(bot(() => 90)))); assert.ok(['speed','unfinished'].includes(check(bot(i => 260 + i % 7)))); assert.equal(check(bot(i => 600 + i % 5)), 'robotic');
  const g = human(mode, seed); assert.equal(check(g), undefined);
  assert.equal(check(g, -5000), 'clock');
  assert.equal(check({ events: g.events.slice(0, 3), end: g.events[2][1] }), 'unfinished');
  // A tap after the end changes nothing.
  assert.equal(verifyRun({ mode, seed, calm: 0, events: [...g.events, [0, g.end + 50000]], end: g.end + 50000, elapsed: 1e6 }).score ?? g.run.score, g.run.score);
  for (const bad of [null, [[1]], [['a', 2]], [[0, 5], [0, 1]], [[0, NaN]]]) assert.equal(check({ events: bad, end: 100 }), 'format');
});
test('typical scores', () => { for (const m of RANKED) { const s = Array.from({ length: 200 }, (_, k) => human(m, 'z' + k)).map(g => [g.run.score, g.run.hits, g.end / 1000]); const med = i => s.map(x => x[i]).sort((a, b) => a - b)[100]; console.log(m, 'score', med(0), 'spotted', med(1), 'seconds', med(2).toFixed(0), 'max', Math.max(...s.map(x => x[0]))); } });
