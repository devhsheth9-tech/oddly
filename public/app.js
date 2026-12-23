import { Run, MODES, RANKED, GAP, DAILY_ROUNDS, TYPE_NAMES, makePuzzle, dailySeed, utcDay, nickname } from './engine.js';
import { THEMES, HATS, PLUS_HATS, POPS, PLUS_POPS, CARDS, PLUS_CARDS, PALS } from './themes.js';
import { creature, lookOf, tileHTML } from './draw.js';
import { sfx, sound } from './sound.js';
import { data, save, reset, code, todaysPass } from './store.js';
import { call, net } from './net.js';
import { shareCard, shareText } from './card.js';

const app = document.getElementById('app');
const $ = (q, el = app) => el.querySelector(q), $$ = (q, el = app) => [...el.querySelectorAll(q)];
const rnd = n => Math.floor(Math.random() * n), fmt = n => Math.round(n).toLocaleString('en');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const isCalm = () => data.calm ?? still;
sound.on = data.sound; sound.buzz = data.buzz;

let preview = {};                     // PLUS looks being tried on; forgotten on reload
const has = () => !!data.plus && (data.plus.plan === 'once' || data.plus.expires > Date.now());
const pick = k => preview[k] ?? data[k];
let scene = THEMES.candy.scenes[0], cleanup = () => {};

function paint(i = 0) {
  const t = THEMES[pick('theme')] || THEMES.candy;
  scene = t.scenes[i % 6];
  for (const k of ['bg', 'ink', 'tile', 'fg', 'pal']) document.documentElement.style.setProperty('--' + k, scene[k]);
  document.querySelector('meta[name=theme-color]').content = scene.bg;
}
const PREVIEW = 'preview' in document.documentElement.dataset;   // the private try-out copy has no server
let toastTimer;
function toast(text) { const t = document.getElementById('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2800); }
function show(html, sceneNo = 0) { cleanup(); cleanup = () => {}; paint(sceneNo); app.innerHTML = html; scrollTo(0, 0); }
const on = (q, fn, ev = 'click') => $$(q).forEach(el => el.addEventListener(ev, e => fn(el, e)));
const me = (opts = {}) => creature(lookOf(data.look), PALS[data.pal], { hat: pick('hat'), ...opts });
const go = h => { if (location.hash === '#' + h || (!h && !location.hash)) route(); else location.hash = h; };
const top = '<div class="bar"><button class="link" data-home>Back</button></div>';

// ---------- home ----------
const BANDS = [
  ['daily', 'Daily Ten', 'Ten puzzles, one try, same for the whole world.', { mouth: 'smile', eyes: 2, body: 0, tooth: 2 }],
  ['rush', 'Rush', '45 seconds. Every right tap buys more time.', { mouth: 'oh', eyes: 2, body: 3, brow: -1 }],
  ['onelife', 'One Life', 'One wrong tap and it’s over. No pressure.', { mouth: 'flat', eyes: 1, body: 1 }],
  ['shades', 'Shades', 'Colours that get harder and harder to tell apart.', { mouth: 'smile', eyes: 3, body: 4 }],
  ['misfit', 'Misfit', 'Which word doesn’t belong? Three lives.', { mouth: 'smile', eyes: 2, body: 2, brow: 1, look: 1 }],
  ['rooms', 'Play with friends', 'Live rooms for up to 8. Fastest eye wins.', { mouth: 'smile', eyes: 2, body: 0, hair: 3 }],
  ['chill', 'Chill', 'No clock, no score, no judgement.', { mouth: 'smile', eyes: 2, body: 4, wink: 1, cheeks: 1 }],
];
function home() {
  const count = innerHeight < 700 ? 10 : 15;
  let odd = rnd(count);
  const base = { body: rnd(5), eyes: 2, mouth: 'smile', look: rnd(3) - 1, hair: rnd(2) * 3 };
  const twist = [{ mouth: 'frown' }, { eyes: 1 }, { eyes: 3 }, { hat: 1 }, { mouth: 'oh' }][rnd(5)];
  const scenes = (THEMES[pick('theme')] || THEMES.candy).scenes, today = utcDay();
  const note = m => m === 'daily' ? (data.daily?.day === today ? `<p class="best">Done today: ${fmt(data.daily.score)}${data.streak > 1 ? `. ${data.streak}-day streak` : ''}</p>` : data.streak && data.lastDaily === utcDay(Date.now() - 864e5) ? `<p class="best">Keep your ${data.streak}-day streak</p>` : '')
    : data.best[m] ? `<p class="best">Your best: ${fmt(data.best[m])}</p>` : '';
  show(`<div class="home"><section class="hero"><h1>ODDLY</h1><p id="line">One of us is odd. Go on, tap it.</p>
    <div class="crowd">${Array.from({ length: count }, (_, i) => `<button data-i="${i}" aria-label="Oddling ${i + 1}">${creature({ ...base, ...(i === odd ? twist : {}) }, scene.pal)}</button>`).join('')}</div></section>
    <nav class="bands" aria-label="Ways to play">${BANDS.map(([m, name, text, f], i) => { const s = scenes[(i + 1) % 6]; return `<button class="band" data-mode="${m}" style="--b:${s.bg};--i:${s.ink}"><span><h2>${name}</h2><p>${text}</p>${note(m)}</span><span class="art">${creature(f, s.pal)}</span></button>`; }).join('')}</nav>
    <footer class="foot"><button class="link" data-go="board">Leaderboard</button><button class="link" data-go="stats">Your stats</button><button class="link" data-go="options">Options</button><button class="link" data-go="plus">ODDLY PLUS</button><button class="link" data-go="privacy">Privacy</button></footer></div>`);
  const wrong = ['Nope, perfectly normal.', 'That one’s offended now.', 'Look closer…', 'Cold. Very cold.'];
  let tries = 0;
  on('.crowd button', el => {
    el.classList.remove('spun'); void el.offsetWidth; el.classList.add('spun');
    if (+el.dataset.i === odd) { sfx.hit(3); burst(el, scene.pal); $('#line').textContent = 'You’ve got the eye. Starting Rush…'; setTimeout(() => $('.home') && play('rush'), 650); }
    else { sfx.boing(); $('#line').textContent = wrong[tries++ % wrong.length]; }
  });
  on('[data-mode]', el => el.dataset.mode === 'rooms' ? go('rooms') : play(el.dataset.mode));
  on('[data-go]', el => go(el.dataset.go));
}

// ---------- effects ----------
function burst(el, color) {
  if (still) return;
  const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, style = pick('pop');
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('i'); p.className = 'bit';
    p.style.background = [color, scene.ink, scene.tile, scene.fg][i % 4];
    p.style.borderRadius = style === 'bubbles' ? '50%' : '3px';
    if (style === 'stars') p.style.clipPath = 'polygon(50% 0,62% 36%,100% 38%,70% 60%,80% 96%,50% 75%,20% 96%,30% 60%,0 38%,38% 36%)';
    document.body.append(p);
    const a = Math.random() * 6.3, d = b.width * (0.5 + Math.random() * 0.9), up = style === 'bubbles' ? -90 : 60, size = style === 'stars' ? 1.7 : 1;
    p.animate([{ transform: `translate(${x - 7}px,${y - 7}px) scale(${size})`, opacity: 1 }, { transform: `translate(${x + Math.cos(a) * d}px,${y + Math.sin(a) * d + up}px) rotate(${Math.random() * 500}deg) scale(.3)`, opacity: 0 }], { duration: 520 + Math.random() * 260, easing: 'cubic-bezier(.1,.7,.4,1)' }).onfinish = () => p.remove();
  }
}

// ---------- the board ----------
function shape(p) {
  const wide = innerWidth > innerHeight, rows = p.count / p.cols;
  return wide && p.type !== 'word' ? { cols: Math.max(p.cols, rows), rows: Math.min(p.cols, rows) } : { cols: p.cols, rows };
}
function fit(board, p) {
  const st = board.parentElement.getBoundingClientRect(), { cols, rows } = shape(p), g = p.count > 16 ? 7 : 11;
  const w = st.width - (p.type === 'shade' ? 10 : 0), h = st.height - 24;
  let W, S;
  if (p.type === 'word') { W = Math.min(w, 760); S = Math.min(130, (h - g * (rows - 1)) / rows); }
  else { S = Math.min((w - g * (cols - 1)) / cols, (h - g * (rows - 1)) / rows, 190); W = S * cols + g * (cols - 1); }
  board.style.cssText = `--w:${W}px;--s:${S}px;--g:${g}px;--k:${cols === 3 ? 0.052 : 0.07};grid-template-columns:repeat(${cols},minmax(0,1fr))`;
  board.dataset.cols = cols;
}
function drawBoard(stage, p, onTap) {
  paint(p.scene);
  stage.innerHTML = `<div class="board ${p.type === 'word' ? 'words' : p.type === 'shade' ? 'panel' : ''}">${Array.from({ length: p.count }, (_, i) =>
    `<button class="tile" data-i="${i}" aria-label="${p.type === 'word' ? p.words[i] : 'Tile ' + (i + 1)}" ${p.type === 'shade' ? `style="background:${i === p.odd ? p.oddColor : p.color}"` : ''}>${tileHTML(p, i, scene)}</button>`).join('')}</div>`;
  const board = stage.firstElementChild;
  fit(board, p);
  board.addEventListener('pointerdown', e => { const t = e.target.closest('.tile'); if (t && e.button === 0) { board.dataset.ptr = '1'; onTap(+t.dataset.i, t); } });
  board.addEventListener('click', e => { if (e.detail === 0) { const t = e.target.closest('.tile'); if (t) onTap(+t.dataset.i, t); } });
  return board;
}
function arrows(e) {
  const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 'u', ArrowDown: 'd' }[e.key];
  const board = $('.board'); if (!d || !board) return;
  e.preventDefault();
  const tiles = $$('.tile'), cols = +board.dataset.cols, at = tiles.indexOf(document.activeElement);
  const to = at < 0 ? 0 : at + (d === 'u' ? -cols : d === 'd' ? cols : d);
  tiles[to]?.focus();
}

// ---------- playing ----------
const HINT = { shade: 'One tile is a slightly different colour', face: 'One face is different', tilt: 'One is tilted differently', size: 'One is a different size', dots: 'One has a different number of dots', mirror: 'One is back to front', glyph: 'One letter is different', pixel: 'One pattern is different', spin: 'One spins the other way', word: 'Which word doesn’t belong?' };
const wait = ms => new Promise(r => setTimeout(r, ms));

async function play(mode) {
  const today = utcDay();
  if (mode === 'daily' && data.daily?.day === today) return dailyDone();
  const calm = isCalm();
  show(`<section class="game"><div class="top"><button class="x" aria-label="Quit">✕</button><div class="score" aria-label="Score">${mode === 'chill' ? '' : 0}</div><div class="lives"></div></div><div class="time" ${mode === 'chill' ? 'style="visibility:hidden"' : ''}><i></i></div><div class="stage"></div><div class="say">${MODES[mode].name}</div></section>`, rnd(6));
  let alive = true, raf = 0, run = null;
  const stage = $('.stage'), say = $('.say'), scoreEl = $('.score'), timeEl = $('.time'), bar = $('.time i'), livesEl = $('.lives');
  const key = e => { if (e.key === 'Escape') home(); else arrows(e); };
  const size = () => { const b = $('.board'); if (b && run) fit(b, drawn); };
  addEventListener('keydown', key); addEventListener('resize', size);
  cleanup = () => { alive = false; cancelAnimationFrame(raf); removeEventListener('keydown', key); removeEventListener('resize', size); };
  $('.x').addEventListener('click', home);

  // Ask the server for a signed game while the countdown runs. No answer: play anyway, unranked.
  const ticket = call(`start?mode=${mode}&calm=${calm ? 1 : 0}`, { ms: 2600 });
  for (const n of ['3', '2', '1']) { stage.innerHTML = `<div class="count">${n}</div>`; sfx.count(); await wait(380); if (!alive) return; }
  const got = await ticket;
  if (!alive) return;
  const day = got?.day || today;
  run = new Run(mode, got?.seed || (mode === 'daily' ? dailySeed(day) : code(12)), calm);
  sfx.go();

  const events = [], t0 = performance.now(), now = () => Math.round(performance.now() - t0);
  let drawn = null, shownN = -1, lastMiss = null, seen = new Set(), lastTick = 0, chillMiss = 0;
  const tell = t => { say.textContent = t; };
  const lives = () => { livesEl.textContent = mode === 'misfit' ? '♥'.repeat(Math.max(0, run.lives)) : mode === 'daily' ? `${Math.min(run.n + 1, DAILY_ROUNDS)}/10` : ''; };

  function draw() {
    drawn = run.puzzle; shownN = run.n; chillMiss = 0;
    drawBoard(stage, drawn, tap);
    lives();
    if (!seen.has(drawn.type)) { seen.add(drawn.type); tell(HINT[drawn.type]); }
    else tell(run.combo >= 3 ? `${run.combo} in a row` : drawn.type === 'word' ? HINT.word : '');
  }
  function reveal(wrongEl) {
    sfx.miss();
    lastMiss = drawn;
    wrongEl?.classList.add('wrong');
    $$('.tile').forEach((el, i) => { if (i === drawn.odd) el.classList.add('reveal'); else if (el !== wrongEl) el.classList.add('dim'); });
    if (drawn.type === 'word') tell(`${drawn.oddWord}. ${drawn.why}.`);
    else tell(wrongEl ? 'It was this one' : 'Out of time. It was this one');
    lives();
  }
  function tap(i, el) {
    const t = now();
    if (run.over || shownN !== run.n || t < run.shownAt) return;
    const late = run.advance(t);
    if (late) { afterTimeout(); return; }
    const res = run.tap(i, t);
    if (res === 'ignored') return;
    events.push([i, t]);
    if (res === 'hit') {
      sfx.hit(run.combo); burst(el, scene.pal); el.classList.add('right');
      if (mode !== 'chill') scoreEl.textContent = fmt(run.score);
      if (drawn.type === 'word') tell(drawn.why); else tell(run.combo >= 3 ? `${run.combo} in a row  +${run.lastPoints}` : mode === 'chill' ? ['Got it', 'Sharp', 'Lovely', 'Yep'][rnd(4)] : `+${run.lastPoints}`);
      if (run.over) finish();
    } else if (shownN === run.n && !run.over) {
      sfx.miss(); el.classList.remove('wrong'); void el.offsetWidth; el.classList.add('wrong');
      if (mode === 'rush') tell('−3 seconds');
      else if (++chillMiss >= 2) { $$('.tile')[drawn.odd].classList.add('reveal'); tell('Psst. That one.'); }
      else tell('Not that one');
    } else { reveal(el); if (run.over) finish(); }
  }
  function afterTimeout() { if (run.over && mode === 'rush') { reveal(null); tell('Time’s up'); } else reveal(null); if (run.over) finish(); }

  async function finish() {
    const end = run.endedAt;
    cancelAnimationFrame(raf);
    const sent = got?.token ? call('finish', { method: 'POST', ms: 7000, body: { token: got.token, events, end: Math.max(end, events.at(-1)?.[1] || 0), pass: todaysPass(day) } }) : Promise.resolve(null);
    await wait(lastMiss === drawn ? (drawn.type === 'word' ? 2000 : 1300) : 500);
    if (alive) results(mode, run, day, sent, lastMiss);
  }
  function frame() {
    if (!alive || run.over) return;
    const t = now();
    if (run.advance(t)) { afterTimeout(); if (run.over) return; }
    // Bring in the next puzzle a moment before it starts to count.
    if (shownN !== run.n && t >= run.shownAt - 30) draw();
    const total = mode === 'rush' ? 45000 : run.limit, left = run.deadline - Math.max(t, run.shownAt);
    if (Number.isFinite(left)) {
      bar.style.transform = `scaleX(${Math.max(0, Math.min(1, left / total))})`;
      const low = left < 5000 && t >= run.shownAt; timeEl.classList.toggle('low', low && left < 3500);
      if (low && mode === 'rush' && Math.ceil(left / 1000) !== lastTick) { lastTick = Math.ceil(left / 1000); sfx.tick(); }
      if (mode === 'rush') livesEl.textContent = Math.ceil(Math.max(0, left) / 1000) + 's';
    }
    raf = requestAnimationFrame(frame);
  }
  draw(); frame();
}

// ---------- results ----------
const say = (mode, run, isBest) => {
  if (isBest && data.plays[mode] > 1) return 'Your best yet!';
  const r = run.hits;
  if (mode === 'daily') return r === 10 ? 'All ten. Outrageous.' : r >= 8 ? 'Very sharp' : r >= 5 ? 'Solid work' : 'Tomorrow is a new day';
  return r >= 40 ? 'Are you even human?' : r >= 25 ? 'Eagle eyes' : r >= 14 ? 'Nicely spotted' : r >= 6 ? 'Warming up' : 'Blink and you miss it';
};
function results(mode, run, day, sent, miss) {
  if (mode === 'chill') return home();
  const isBest = run.score > (data.best[mode] || 0);
  data.plays[mode] = (data.plays[mode] || 0) + 1;
  if (isBest) data.best[mode] = run.score;
  data.hits += run.hits; data.misses += run.misses; data.bestCombo = Math.max(data.bestCombo, run.bestCombo);
  for (const [type, ms] of run.reactions) { const r = data.react[type] ??= [0, 0]; r[0]++; r[1] += ms; }
  if (mode === 'daily') {
    data.streak = data.lastDaily === utcDay(Date.parse(day) - 864e5) ? data.streak + 1 : 1;
    data.lastDaily = day; data.daily = { day, score: run.score, marks: run.marks };
  }
  save(); sfx.end(isBest || run.hits >= 14);
  const facts = [];
  if (mode === 'shades') { const last = miss?.gap; facts.push(last ? `You were stopped by a ${last}% difference` : `${run.hits} shades spotted`); }
  else if (mode !== 'daily') facts.push(`${run.hits} spotted${run.bestCombo > 2 ? `, best run ${run.bestCombo}` : ''}`);
  else facts.push(`${run.hits} out of 10`, data.streak > 1 ? `${data.streak}-day streak` : 'First day of your streak');
  if (!isBest && mode !== 'daily') facts.push(`Your best: ${fmt(data.best[mode])}`);
  const face = run.hits >= 6 ? { ...lookOf(data.look), mouth: 'smile', tooth: 2 } : { ...lookOf(data.look), mouth: 'frown', tooth: 0 };
  show(`<section class="page over"><div class="host">${creature(face, scene.pal, { hat: pick('hat') })}</div><h2>${say(mode, run, isBest)}</h2><div class="big">${fmt(run.score)}</div>
    ${mode === 'daily' ? marks(run.marks) : ''}<ul>${facts.map(f => `<li>${f}</li>`).join('')}<li id="rank">Checking the leaderboard…</li></ul>
    <div class="row">${mode === 'daily' ? '<button class="btn" data-a="share">Share result</button><button class="btn soft" data-a="rush">Play Rush</button>' : '<button class="btn" data-a="again">Play again</button><button class="btn soft" data-a="share">Share</button>'}</div>
    <div class="row">${PREVIEW ? '' : '<button class="link" data-a="image">Score picture</button>'}<button class="link" data-a="board">Leaderboard</button><button class="link" data-a="home">All games</button></div></section>`, run.puzzle.scene);
  const result = { mode, score: run.score, marks: run.marks, hits: run.hits, day };
  bindResult(result);
  const key = e => { if (e.key === 'Enter' && e.target === document.body && mode !== 'daily') play(mode); if (e.key === 'Escape') home(); };
  addEventListener('keydown', key); cleanup = () => removeEventListener('keydown', key);
  sent.then(r => {
    if (r?.key) { data.mine = [...data.mine, r.key].slice(-60); save(); }
    const el = $('#rank'); if (!el) return;
    el.textContent = !r ? (PREVIEW ? 'Preview copy: no leaderboard' : 'Played offline, so this one isn’t on the leaderboard')
      : r.paused ? 'The leaderboard is having a rest until tomorrow'
      : r.error || r.late ? 'This one couldn’t go on the leaderboard'
      : [r.beats !== null ? `Better than ${r.beats}% of ${mode === 'daily' ? 'today’s players' : 'games'}` : '', r.places.all ? `${mode === 'daily' ? 'Today’s' : 'All-time'} number ${r.places.all}` : r.places.week ? `Number ${r.places.week} this week` : ''].filter(Boolean).join('. ') || 'Score saved';
  });
}
const marks = m => `<div class="marks" role="img" aria-label="${m.filter(Boolean).length} of 10 right">${m.map(x => `<i data-m="${x}"></i>`).join('')}</div>`;
function bindResult(result) {
  on('[data-a]', async el => {
    const a = el.dataset.a;
    if (a === 'again') play(result.mode); else if (a === 'rush') play('rush'); else if (a === 'home') home(); else if (a === 'board') go('board');
    else if (a === 'image') toast(await shareCard(result, scene, { card: pick('card'), svg: me() }));
    else toast(await shareText(result, location.origin));
  });
}
function dailyDone() {
  const d = data.daily, left = Date.parse(utcDay()) + 864e5 - Date.now(), h = Math.floor(left / 36e5), m = Math.floor(left % 36e5 / 6e4);
  show(`<section class="page over"><div class="host">${me()}</div><h2>You’ve done today’s ten</h2><div class="big">${fmt(d.score)}</div>${marks(d.marks)}<ul><li>${data.streak}-day streak</li><li>Next one in ${h} h ${m} min</li></ul>
    <div class="row"><button class="btn" data-a="share">Share result</button><button class="btn soft" data-a="rush">Play Rush</button></div><div class="row">${PREVIEW ? '' : '<button class="link" data-a="image">Score picture</button>'}<button class="link" data-a="board">Leaderboard</button><button class="link" data-a="home">All games</button></div></section>`, 1);
  bindResult({ mode: 'daily', score: d.score, marks: d.marks, hits: d.marks.filter(Boolean).length, day: d.day });
}

// ---------- leaderboard ----------
let boardMode = 'daily', boardSpan = 'all';
async function board() {
  const names = { daily: 'Daily Ten', rush: 'Rush', onelife: 'One Life', shades: 'Shades', misfit: 'Misfit' };
  show(`<section class="page">${top}<h1>Leaderboard</h1><div class="tabs">${Object.entries(names).map(([m, n]) => `<button data-m="${m}">${n}</button>`).join('')}</div><div class="tabs" id="span"><button data-s="all">All time</button><button data-s="week">This week</button></div><ol class="list" aria-live="polite"><li><span></span>Loading…</li></ol><p>Scores are anonymous, so everyone gets a silly name. New scores take a few minutes to show up.</p></section>`, 4);
  on('[data-home]', home);
  const res = await call('boards');
  if (!$('.list')) return;
  const mine = new Set(data.mine);
  const draw = () => {
    $$('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === boardMode));
    $$('[data-s]').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === boardSpan));
    $('#span').hidden = boardMode === 'daily';
    $('#span').style.display = boardMode === 'daily' ? 'none' : '';
    const b = res?.boards?.[boardMode], stale = boardMode === 'daily' && b?.day !== utcDay();
    const list = !b || stale ? [] : b[boardMode === 'daily' ? 'all' : boardSpan] || [];
    $('.list').innerHTML = !res || res.error ? `<li><span></span>${PREVIEW ? 'The leaderboard starts on the public site. Every solo game works here.' : 'The leaderboard can’t be reached right now. Every game still works.'}</li>`
      : !list.length ? `<li><span></span>${boardMode === 'daily' ? 'No scores yet today.' : 'No scores yet.'} First place is yours for the taking.</li>`
      : list.map(([s, ts], i) => { const k = `${+s}-${+ts}`, my = mine.has(k); return `<li class="${my ? 'me' : ''}"><span>${i + 1}</span><span>${my ? 'You' : nickname(k)}<small>${new Date(ts * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</small></span><b>${fmt(+s)}</b></li>`; }).join('');
  };
  on('[data-m]', b => { boardMode = b.dataset.m; draw(); }); on('[data-s]', b => { boardSpan = b.dataset.s; draw(); });
  draw();
}

// ---------- your stats ----------
function stats() {
  const plays = Object.values(data.plays).reduce((a, b) => a + b, 0), acc = data.hits + data.misses ? Math.round(100 * data.hits / (data.hits + data.misses)) : 0;
  const re = Object.entries(data.react).map(([t, [n, ms]]) => [t, ms / n]).sort((a, b) => a[1] - b[1]), slow = Math.max(...re.map(r => r[1]), 1);
  show(`<section class="page">${top}<h1>Your stats</h1>${plays ? `<div class="figs"><div><b>${fmt(plays)}</b>games played</div><div><b>${fmt(data.hits)}</b>odd ones spotted</div><div><b>${acc}%</b>right first time</div><div><b>${data.bestCombo}</b>longest run</div></div>
    <div><h2>Your bests</h2><div class="bars">${RANKED.filter(m => data.best[m]).map(m => `<div style="grid-template-columns:1fr auto"><span>${MODES[m].name}</span><span>${fmt(data.best[m])}</span></div>`).join('')}</div></div>
    <div><h2>Average spotting time</h2><div class="bars">${re.map(([t, ms]) => `<div><span>${TYPE_NAMES[t]}</span><i style="width:${Math.max(4, 100 * ms / slow)}%"></i><span>${(ms / 1000).toFixed(1)}s</span></div>`).join('')}</div></div>
    <p>These numbers live only in this browser.</p><button class="link" id="wipe" style="justify-self:start">Erase my stats and settings</button>` : '<p>Play a game and your numbers will turn up here.</p><button class="btn" id="first" style="justify-self:start">Play Rush</button>'}</section>`, 2);
  on('[data-home]', home); on('#first', () => play('rush'));
  on('#wipe', el => { if (el.dataset.sure) { reset(); toast('Erased'); stats(); } else { el.dataset.sure = 1; el.textContent = 'Tap again to erase everything'; } });
}

// ---------- options, PLUS, privacy ----------
const toggle = (id, label, sub, val) => `<button class="opt" role="switch" aria-checked="${val}" id="${id}"><span>${label}<small>${sub}</small></span><span class="sw"></span></button>`;
const themePick = k => `<button class="pick" data-theme-id="${k}" aria-pressed="${pick('theme') === k}"><span class="chip">${THEMES[k].scenes.slice(0, 4).map(s => `<i style="background:${s.bg}"></i>`).join('')}</span>${THEMES[k].name}</button>`;
const hatPick = k => `<button class="pick" data-hat="${k}" aria-pressed="${pick('hat') === k}">${creature(lookOf(data.look), PALS[data.pal], { hat: k })}${HATS[k]}</button>`;
const wordPick = (kind, k, n) => `<button class="pick" data-${kind}="${k}" aria-pressed="${pick(kind) === k}">${n}</button>`;
function options() {
  show(`<section class="page">${top}<h1>Options</h1><div class="opts">${toggle('snd', 'Sound', 'Blips and boings', data.sound)}${toggle('bz', 'Vibration', 'On phones that support it', data.buzz)}${toggle('calm', 'No moving puzzles', 'Leaves out spinning tiles', isCalm())}</div>
    <div><h2>Your Oddling</h2><div class="row" style="align-items:center"><div style="width:110px;padding-top:14px" id="me">${me()}</div><div class="row"><button class="btn soft" id="shuf">New look</button><button class="btn soft" id="tint">New colour</button></div></div></div>
    <div><h2>Hat</h2><div class="picks">${Object.keys(HATS).filter(k => has() || !PLUS_HATS.includes(k)).map(hatPick).join('')}</div></div>
    <div><h2>Colours</h2><div class="picks">${Object.keys(THEMES).filter(k => has() || !THEMES[k].plus).map(themePick).join('')}</div></div>
    ${has() ? `<div><h2>Pop effect</h2><div class="picks">${Object.entries(POPS).map(([k, n]) => wordPick('pop', k, n)).join('')}</div></div>` : ''}</section>`, 3);
  on('[data-home]', home);
  on('#snd', () => { data.sound = sound.on = !data.sound; save(); options(); sfx.boing(); });
  on('#bz', () => { data.buzz = sound.buzz = !data.buzz; save(); options(); sfx.boing(); });
  on('#calm', () => { data.calm = !isCalm(); save(); options(); });
  on('#shuf', () => { data.look = rnd(240); save(); sfx.boing(); $('#me').innerHTML = me(); }); on('#tint', () => { data.pal = (data.pal + 1) % PALS.length; save(); sfx.boing(); $('#me').innerHTML = me(); });
  on('[data-hat]', b => { data.hat = b.dataset.hat; delete preview.hat; save(); options(); });
  on('[data-theme-id]', b => { data.theme = b.dataset.themeId; delete preview.theme; save(); options(); });
  on('[data-pop]', b => { data.pop = b.dataset.pop; delete preview.pop; save(); options(); });
}
function plus() {
  const owned = has(), y = scrollY;
  show(`<section class="page">${top}<h1>ODDLY PLUS</h1><p>Extra looks for your game. Nothing here makes you faster, and every way to play stays free.</p><p><b>${owned ? 'You have PLUS. Pick anything.' : net.plus.enabled ? 'Try anything below, then unlock it for good.' : 'PLUS isn’t on sale yet. You can try everything until you close the game.'}</b></p>
    <div><h2>Themes</h2><div class="picks">${Object.keys(THEMES).filter(k => THEMES[k].plus).map(themePick).join('')}</div></div>
    <div><h2>Hats</h2><div class="picks">${PLUS_HATS.map(hatPick).join('')}</div></div>
    <div><h2>Pop effects</h2><div class="picks">${PLUS_POPS.map(k => wordPick('pop', k, POPS[k])).join('')}</div></div>
    <div><h2>Score cards</h2><div class="picks">${PLUS_CARDS.map(k => wordPick('card', k, CARDS[k])).join('')}</div></div>
    <button class="btn soft" id="off" style="justify-self:start">Back to my usual look</button>
    ${net.plus.enabled && !owned ? '<div><h2>Unlock</h2><div class="row"><a class="btn" id="buy" rel="noopener">Get PLUS</a></div><p>Already have a code?</p><div class="codein"><input id="lic" aria-label="PLUS code" autocomplete="off"><button class="btn" id="use">Use</button></div></div>' : ''}</section>`, 5);
  scrollTo(0, y);
  if ($('#buy')) $('#buy').href = net.plus.checkout;
  on('[data-home]', home);
  const set = (k, v) => { if (owned) { data[k] = v; save(); } else preview[k] = v; sfx.boing(); plus(); };
  on('[data-theme-id]', b => set('theme', b.dataset.themeId)); on('[data-hat]', b => set('hat', b.dataset.hat)); on('[data-pop]', b => set('pop', b.dataset.pop)); on('[data-card]', b => set('card', b.dataset.card));
  on('#off', () => { preview = {}; plus(); });
  on('#use', async () => { const r = await call('plus/redeem', { method: 'POST', body: { code: $('#lic').value } }); if (r?.plan) { data.plus = r; save(); plus(); } toast(r?.plan ? 'PLUS unlocked' : 'That code didn’t work. Check it and try again.'); });
}
function privacy() {
  show(`<section class="page read">${top}<h1>Privacy</h1>
    <section><h2>What we don’t ask for</h2><p>No account, name, email, age or location. There are no ad trackers, and nothing about you is sold.</p></section>
    <section><h2>What gets stored</h2><p>For the leaderboard: the game mode, the score, the date and time, and nothing that says who played. The silly names are made from the score itself.</p><p>For our totals: how many games are played each day and in which mode, and whether a browser has been here before. That is a yes or no, never an ID.</p><p>So one browser can’t fill the leaderboard, it sends a random code that changes every day. The code is deleted from our side after that day ends.</p></section>
    <section><h2>What stays in your browser</h2><p>Your best scores, streak, look and settings. You can erase them from Your stats.</p></section>
    <section><h2>Playing with friends</h2><p>Rooms use names picked from a list, so nobody types anything about themselves. A room is deleted soon after everyone leaves.</p></section>
    <section><h2>The technical bit</h2><p>ODDLY runs on Cloudflare. Like any host, Cloudflare handles technical details such as IP addresses to deliver the site and keep it secure. Our own code looks at the IP address in memory for about a minute to stop floods of fake scores, and does not save it.</p></section></section>`, 2);
  on('[data-home]', home);
}

// ---------- rooms ----------
function rooms() {
  if (PREVIEW) { show(`<section class="page">${top}<h1>Play with friends</h1><p>Live rooms need the ODDLY server, so they work on the public site but not in this preview.</p></section>`, 0); return on('[data-home]', home); }
  show(`<section class="page">${top}<h1>Play with friends</h1><p>Up to 8 of you get the same puzzle at the same moment. Ten rounds. Speed counts.</p>
    <button class="btn" id="make" style="justify-self:start">Start a room</button><div><h2>Got a code?</h2><form class="codein"><input id="code" maxlength="5" aria-label="Room code" placeholder="ABCDE" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="btn">Join</button></form></div>
    <div><h2>You’ll play as</h2><div class="row" style="align-items:center"><div style="width:90px;padding-top:12px" id="me">${me()}</div><div><b id="nm" style="font-size:22px"></b><br><button class="link" id="other">Pick another name</button></div></div></div></section>`, 0);
  const nm = () => { $('#nm').textContent = nickname(data.name); }; nm();
  on('[data-home]', home); on('#other', () => { data.name = rnd(400); save(); nm(); });
  on('#make', async el => { el.disabled = true; const r = await call('room', { method: 'POST', body: {} }); if (r?.code) go('room-' + r.code); else { el.disabled = false; toast(r?.error === 'slow' ? 'Too many rooms at once. Wait a minute and try again.' : 'Rooms can’t be reached right now. The solo games still work.'); } });
  on('form', (el, e) => { e.preventDefault(); const c = $('#code').value.trim().toUpperCase(); if (/^[A-Z]{5}$/.test(c)) go('room-' + c); else toast('Room codes have five letters'); }, 'submit');
}
function room(codeStr) {
  let ws, st = null, dead = false, tries = 0, timers = [], drawnRound = -1, frozen = 0, startAt = 0, raf = 0, ping;
  let id; try { id = sessionStorage.getItem('oddly-seat'); } catch { /* private window */ }
  if (!id) { id = code(8); try { sessionStorage.setItem('oddly-seat', id); } catch { /* private window */ } }
  show('<section class="page over"><h2>Joining…</h2></section>', 0);
  const link = `${location.origin}${location.pathname}#room-${codeStr}`;
  const clear = () => { timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf); };
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const key = e => { if (e.key === 'Escape') go(''); else arrows(e); };
  const size = () => { const b = $('.board'); if (b && st?.puzzle) fit(b, makePuzzle(st.puzzle.seed, st.round, st.puzzle.type, st.puzzle.d)); };
  addEventListener('keydown', key); addEventListener('resize', size);
  const stop = () => { dead = true; clear(); clearInterval(ping); removeEventListener('keydown', key); removeEventListener('resize', size); ws?.close(); };
  cleanup = stop;
  const view = (html, sc) => { cleanup = () => {}; show(html, sc); cleanup = stop; };
  const gone = text => { stop(); show(`<section class="page over"><div class="host">${creature({ mouth: 'frown', eyes: 2, body: 3 }, scene.pal)}</div><h2>${text}</h2><div class="row"><button class="btn" id="r">Back to rooms</button></div></section>`, 0); on('#r', () => go('rooms')); };

  function connect() {
    try { ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/room/${codeStr}`); } catch { return gone('Rooms can’t be reached right now'); }
    ws.onopen = () => { tries = 0; ws.send(JSON.stringify({ t: 'hi', id, name: data.name, look: data.look * 8 + data.pal })); };
    ws.onmessage = e => {
      if (e.data === 'pong') return;
      const m = JSON.parse(e.data);
      if (m.t === 'gone') return gone('That room has closed');
      if (m.t === 'full') return gone('That room is full');
      if (m.t === 'wrong') { frozen = Date.now() + m.wait; $('.say').textContent = 'Nope. Hold on…'; later(() => { if ($('.say')) $('.say').textContent = 'Go again'; }, m.wait); return; }
      if (m.t === 'state') update(m);
    };
    ws.onclose = () => { if (dead) return; if (++tries > 4) return gone('Lost touch with the room'); setTimeout(() => !dead && connect(), 700 * tries); };
  }
  clearInterval(ping); ping = setInterval(() => ws?.readyState === 1 && ws.send('ping'), 25000);

  const pals = (p, extra = '') => creature({ ...lookOf(p.look >> 3), ...extra }, PALS[p.look & 7]);
  const name = p => p.id === st.you ? 'You' : nickname(p.name);
  const race = () => { const r = $('.race'); if (r) r.innerHTML = st.players.map(p => `<span class="${p.done ? 'done' : ''}">${pals(p)}${p.done ? '✓' : ''}</span>`).join(''); };

  function update(m) {
    const was = st; st = m;
    if (m.phase === 'play') {
      if (drawnRound === `${m.round}${m.puzzle.seed}`) return race();
      drawnRound = `${m.round}${m.puzzle.seed}`; return playRound();
    }
    clear(); drawnRound = -1;
    if (m.phase === 'lobby') return lobby();
    if (m.phase === 'reveal') return standings(false);
    if (m.phase === 'final') { if (was?.phase !== 'final') sfx.end(true); return standings(true); }
  }
  function lobby() {
    const host = st.host === st.you, n = st.players.filter(p => p.here).length;
    view(`<section class="page"><div class="bar"><button class="link" id="leave">Leave</button></div><div><p>Room code</p><div class="code">${codeStr}</div></div><div class="row"><button class="btn soft" id="inv">Copy invite link</button></div>
      <ul class="crew">${st.players.map(p => `<li class="${p.here ? '' : 'away'}">${pals(p)}${name(p)}${p.id === st.host ? '<br>host' : ''}</li>`).join('')}</ul>
      ${host ? `<button class="btn" id="go">${n > 1 ? 'Start the game' : 'Start on your own'}</button>` : '<p><b>Waiting for the host to start.</b></p>'}</section>`, 0);
    on('#leave', () => go('')); on('#inv', async () => { try { await navigator.clipboard.writeText(link); toast('Link copied. Send it to your friends.'); } catch { toast(link); } });
    on('#go', () => ws.send('{"t":"start"}'));
  }
  function playRound() {
    clear(); frozen = 0;
    const p = makePuzzle(st.puzzle.seed, st.round, st.puzzle.type, st.puzzle.d);
    view(`<section class="game"><div class="top"><button class="x" aria-label="Leave">✕</button><div class="score" style="font-size:26px">Round ${st.round + 1} of ${st.rounds}</div><div></div></div><div class="time"><i></i></div><div class="stage"></div><div><div class="race"></div><div class="say"></div></div></section>`, p.scene);
    on('.x', () => go('')); race();
    startAt = performance.now() + st.startsIn;
    const end = performance.now() + st.endsIn, stage = $('.stage'), mine = st.players.find(x => x.id === st.you);
    if (st.startsIn > 200) { stage.innerHTML = '<div class="count">Ready?</div>'; $('.count').style.fontSize = '17vmin'; sfx.count(); }
    const total = end - startAt;
    const tick = () => { const left = end - Math.max(performance.now(), startAt); const b = $('.time i'); if (!b) return; b.style.transform = `scaleX(${Math.max(0, Math.min(1, left / total))})`; raf = requestAnimationFrame(tick); };
    tick();
    let solved = mine?.done;
    later(() => {
      sfx.go(); $('.say').textContent = solved ? 'Got it. Waiting for the others…' : HINT[p.type];
      drawBoard(stage, p, (i, el) => {
        if (solved || Date.now() < frozen) return;
        ws.send(JSON.stringify({ t: 'tap', r: st.round, i }));
        if (i === p.odd) { solved = true; sfx.hit(4); burst(el, scene.pal); $$('.tile').forEach(t => t !== el && t.classList.add('dim')); $('.say').textContent = 'Got it. Waiting for the others…'; }
        else { sfx.miss(); el.classList.remove('wrong'); void el.offsetWidth; el.classList.add('wrong'); }
      });
    }, Math.max(0, st.startsIn));
  }
  function standings(final) {
    const list = st.players.slice().sort((a, b) => b.score - a.score), win = list[0], host = st.host === st.you;
    view(`<section class="page">${final ? '<div class="bar"><button class="link" id="leave">Leave</button></div>' : ''}<h1>${final ? (win.id === st.you ? 'You win!' : `${name(win)} wins`) : `After round ${st.round + 1}`}</h1>
      ${final ? `<div style="width:150px;padding-top:20px">${creature({ ...lookOf(win.look >> 3), mouth: 'smile', tooth: 2 }, PALS[win.look & 7], { hat: 'crown' })}</div>` : ''}
      <ol class="list">${list.map((p, i) => `<li class="${p.id === st.you ? 'me' : ''}"><span>${i + 1}</span><span>${name(p)}${!final ? `<small>${p.got ? '+' + fmt(p.got) : 'missed it'}</small>` : ''}</span><b>${fmt(p.score)}</b></li>`).join('')}</ol>
      ${final ? (host ? '<button class="btn" id="go">Play again</button>' : '<p><b>Waiting for the host to start another.</b></p>') : ''}</section>`, final ? 0 : 4);
    on('#leave', () => go('')); on('#go', () => ws.send('{"t":"start"}'));
  }
  connect();
}

// ---------- start ----------
function route() {
  const h = location.hash.slice(1), r = h.match(/^room-([A-Za-z]{5})$/);
  if (r) return room(r[1].toUpperCase());
  ({ board, stats, options, plus, privacy, rooms }[h] || home)();
}
addEventListener('hashchange', route);

route();
const today = utcDay();
if (data.seen !== today) call('visit', { method: 'POST', body: { back: !!data.seen } }).then(r => { if (r?.ok) { data.seen = today; save(); net.plus = r.plus; } });
else call('visit').then(r => { if (r?.plus) net.plus = r.plus; });
