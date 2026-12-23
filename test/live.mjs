// Checks a running server: node test/live.mjs http://127.0.0.1:8799 [owner key]
import assert from 'node:assert/strict';
import { Run, makePuzzle } from '../public/engine.js';
const base = process.argv[2] || 'http://127.0.0.1:8799', ownerKey = process.argv[3];
const api = async (p, o = {}) => { const r = await fetch(base + '/api/' + p, { ...o, body: o.body && JSON.stringify(o.body), method: o.body ? 'POST' : 'GET' }); return { status: r.status, ...(await r.json()) }; };
const wait = ms => new Promise(r => setTimeout(r, ms)), rid = n => Array.from({ length: n }, () => Math.floor(Math.random() * 36).toString(36)).join('');
const ok = t => console.log('ok  ' + t);

async function game(mode, stopAfter = 8) {
  const g = await api('start?mode=' + mode), run = new Run(mode, g.seed), events = [], t0 = Date.now(); let t = 0;
  while (!run.over) {
    t = Math.round(Math.max(t, run.shownAt) + 420 + Math.random() * 500);
    run.advance(t); if (run.over) break;
    const i = events.length < stopAfter ? run.puzzle.odd : (run.puzzle.odd + 1) % run.puzzle.count;
    events.push([i, t]); run.tap(i, t);
  }
  const end = Math.max(run.endedAt, t); await wait(Math.max(0, end - (Date.now() - t0)));
  return { token: g.token, events, end, score: run.score };
}
const finish = (g, pass) => api('finish', { body: { ...g, pass } });

const pass = rid(16);
const [a, b, d, m] = await Promise.all([game('onelife', 12), game('onelife', 5), game('daily', 10), game('misfit', 6)]);
let r = await finish(a, pass); assert.equal(r.score, a.score); assert.equal(r.places.all >= 1, true); ok('a real game is accepted: ' + r.score);
r = await finish(a, pass); assert.equal(r.error, 'used'); ok('the same game cannot be sent twice');
r = await finish(b, pass); assert.equal(r.counted, false); ok('a second, lower score from the same browser takes no extra place');
r = await finish(d, pass); assert.equal(r.score, d.score); assert.ok(r.counted); ok('Daily Ten accepted');
r = await finish({ ...m, token: m.token.slice(0, -3) + 'abc' }, pass); assert.equal(r.status, 400); ok('a forged ticket is refused');
r = await finish({ ...m, events: [] , end: 5 }, pass); assert.equal(r.status, 422); ok('a made-up result is refused');
const q = await api('start?mode=rush'); r = await finish({ token: q.token, events: [[0, 90000]], end: 90000 }, pass); assert.equal(r.why, 'clock'); ok('a 90-second game after one second is refused');
r = await finish(m, 'not a pass!'); assert.equal(r.counted, false); ok('no valid daily pass, no place');
assert.equal((await api('start?mode=__proto__')).status, 400);
const cross = await fetch(base + '/api/boards', { headers: { origin: 'https://evil.example' } }); assert.equal(cross.status, 403); ok('other websites cannot use the server');
if (ownerKey) { assert.equal((await fetch(base + '/api/owner/stats', { headers: { authorization: 'Bearer wrong-key-entirely' } })).status, 401); const s = await (await fetch(base + '/api/owner/stats', { headers: { authorization: 'Bearer ' + ownerKey } })).json(); assert.ok(s.rows.some(x => x.k === 'finish:onelife')); ok('owner statistics need the key'); }

// A live room with three players
const { code } = await api('room', { body: {} }); assert.match(code, /^[A-Z]{5}$/);
const join = (name) => new Promise((res, rej) => { const id = rid(8), w = new WebSocket(`${base.replace('http', 'ws')}/api/room/${code}`), p = { id, w, st: null, wrong: 0 }; w.onopen = () => w.send(JSON.stringify({ t: 'hi', id, name, look: name })); w.onmessage = e => { const x = JSON.parse(e.data); if (x.t === 'wrong') p.wrong++; if (x.t === 'state') { p.st = x; p.on?.(x); res(p); } }; w.onerror = rej; });
const ps = [await join(1), await join(2), await join(3)]; await wait(200);
assert.equal(ps[0].st.players.length, 3); assert.equal(ps[0].st.host, ps[0].id); ok('three players in room ' + code);
ps[1].w.send('{"t":"start"}'); await wait(150); assert.equal(ps[0].st.phase, 'lobby'); ok('only the host can start');
ps.forEach((p, k) => { p.on = s => { if (s.phase !== 'play' || p.r === s.round) return; p.r = s.round; const z = makePuzzle(s.puzzle.seed, s.round, s.puzzle.type, s.puzzle.d); if (k === 1 && s.round === 0) setTimeout(() => p.w.send(JSON.stringify({ t: 'tap', r: s.round, i: (z.odd + 1) % z.count })), s.startsIn + 200); if (k === 2 && s.round === 1) { p.w.close(); return; } setTimeout(() => p.w.readyState === 1 && p.w.send(JSON.stringify({ t: 'tap', r: s.round, i: z.odd })), s.startsIn + (k === 1 && s.round === 0 ? 2000 : 300 + k * 250)); }; });
ps[0].w.send('{"t":"start"}');
const t0 = Date.now(); while (ps[0].st.phase !== 'final' && Date.now() - t0 < 150000) await wait(200);
assert.equal(ps[0].st.phase, 'final'); assert.equal(ps[1].wrong, 1); const sc = ps[0].st.players.map(p => p.score); assert.ok(sc[0] > sc[1] && sc[1] > sc[2]); ok('ten rounds finished with one player leaving halfway: ' + sc);
const gone = await new Promise(res => { const w = new WebSocket(`${base.replace('http', 'ws')}/api/room/ZZZZZ`); w.onmessage = e => { res(JSON.parse(e.data).t); w.close(); }; }); assert.equal(gone, 'gone'); ok('a room that does not exist says so');
ps[0].w.close(); ps[1].w.close();
for (let i = 0; i < 80; i++) { r = await api('boards'); if (r.boards?.onelife?.all.length) break; await wait(3000); }
assert.ok(r.boards.onelife.all.some(x => x[0] === a.score)); assert.ok(r.boards.daily.all.length); ok('scores reached the public leaderboard');
console.log('all good'); process.exit(0);
