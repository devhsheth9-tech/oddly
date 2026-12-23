// One live room. Players race on the same puzzles; the room decides who was right and how fast.
// Rooms hold no personal data and delete themselves.
import { DurableObject } from 'cloudflare:workers';
import { makePuzzle, puzzleFor, ROOM_ROUNDS, ROOM_LIMIT } from '../public/engine.js';

const MAX = 8, LEAD = 2600, REVEAL = 3600, FREEZE = 1500;
const EMPTY = 90000, IDLE = 20 * 60000;

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => { this.s = await ctx.storage.get('s') || null; });
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  save() { return this.ctx.storage.put('s', this.s); }
  wake(ms) { return this.ctx.storage.setAlarm(Date.now() + ms); }

  async open() {
    if (this.s) return false;
    this.s = { phase: 'lobby', players: {}, order: [], host: null, round: 0 };
    await this.save();
    await this.wake(EMPTY);
    return true;
  }

  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    if (!this.s) { server.send('{"t":"gone"}'); server.close(4004, 'gone'); }
    return new Response(null, { status: 101, webSocket: client });
  }

  online(except) { return new Set(this.ctx.getWebSockets().filter(w => w !== except && w.readyState === 1).map(w => w.deserializeAttachment()?.id).filter(Boolean)); }

  view(id, except) {
    const s = this.s, now = Date.now(), here = this.online(except);
    return JSON.stringify({
      t: 'state', you: id, phase: s.phase, host: s.host, round: s.round, rounds: ROOM_ROUNDS,
      players: s.order.map(p => { const q = s.players[p]; return { id: p, name: q.name, look: q.look, score: q.score, got: q.got, done: q.got !== null, here: here.has(p) }; }),
      puzzle: s.phase === 'play' ? { seed: s.seed, type: s.type, d: s.d } : null,
      startsIn: s.phase === 'play' ? s.startAt - now : 0,
      endsIn: s.phase === 'play' ? s.startAt + ROOM_LIMIT - now : 0,
    });
  }
  tellAll(except) {
    for (const w of this.ctx.getWebSockets()) {
      const id = w.deserializeAttachment()?.id;
      if (id && w !== except) try { w.send(this.view(id, except)); } catch { /* closing */ }
    }
  }

  async webSocketMessage(ws, raw) {
    if (!this.s || typeof raw !== 'string' || raw.length > 500) return;
    let m; try { m = JSON.parse(raw); } catch { return; }
    const s = this.s;
    if (m.t === 'hi') {
      const id = /^[a-z0-9]{8}$/.test(m.id) ? m.id : null;
      if (!id) return;
      if (!s.players[id]) {
        if (s.order.length >= MAX) { ws.send('{"t":"full"}'); return ws.close(4003, 'full'); }
        // Names are picked from a fixed list by number, so nobody can type anything about themselves.
        const num = (v, max) => (Number.isInteger(v) && v >= 0 && v < max ? v : 0);
        s.players[id] = { name: num(m.name, 400), look: num(m.look, 8000), score: 0, got: null, frozen: 0 };
        s.order.push(id);
      }
      ws.serializeAttachment({ id });
      if (!s.host || !this.online().has(s.host)) s.host = id;
      if (s.phase === 'lobby' || s.phase === 'final') await this.wake(IDLE);
      await this.save();
      return this.tellAll();
    }
    const id = ws.deserializeAttachment()?.id, me = s.players[id];
    if (!me) return;
    if (m.t === 'start' && id === s.host && (s.phase === 'lobby' || s.phase === 'final')) {
      const here = this.online();
      s.order = s.order.filter(p => here.has(p) || delete s.players[p] && false);
      for (const p of s.order) s.players[p].score = 0;
      s.round = -1;
      s.deal = crypto.randomUUID();
      this.ctx.waitUntil(this.env.HUB.getByName('hub').count('roomgames').catch(() => {}));
      return this.nextRound();
    }
    if (m.t === 'tap' && s.phase === 'play' && m.r === s.round && me.got === null) {
      const now = Date.now(), took = now - s.startAt;
      if (took < 100 || now < me.frozen || took > ROOM_LIMIT) return;
      if (m.i !== s.odd) { me.frozen = now + FREEZE; ws.send(JSON.stringify({ t: 'wrong', wait: FREEZE })); return this.save(); }
      const first = s.order.every(p => !s.players[p].got);
      me.got = 500 + Math.round(500 * (1 - took / ROOM_LIMIT)) + (first ? 100 : 0);
      me.score += me.got;
      const here = this.online();
      if (s.order.every(p => s.players[p].got !== null || !here.has(p))) return this.reveal();
      await this.save();
      this.tellAll();
    }
  }

  async nextRound() {
    const s = this.s;
    s.round++;
    if (s.round >= ROOM_ROUNDS) { s.phase = 'final'; await this.save(); await this.wake(IDLE); return this.tellAll(); }
    const plan = puzzleFor('room', s.deal, s.round);
    s.seed = crypto.randomUUID().slice(0, 13); s.type = plan.type; s.d = plan.d;
    s.odd = makePuzzle(s.seed, s.round, s.type, s.d).odd;
    s.phase = 'play'; s.startAt = Date.now() + LEAD;
    for (const p of s.order) { s.players[p].got = null; s.players[p].frozen = 0; }
    await this.save();
    await this.wake(LEAD + ROOM_LIMIT);
    this.tellAll();
  }
  async reveal() {
    for (const p of this.s.order) this.s.players[p].got ??= 0;
    this.s.phase = 'reveal';
    await this.save();
    await this.wake(REVEAL);
    this.tellAll();
  }

  async alarm() {
    if (!this.s) return;
    if (!this.online().size) return this.close();
    if (this.s.phase === 'play') return this.reveal();
    if (this.s.phase === 'reveal') return this.nextRound();
    return this.close();   // nobody has done anything for a long time
  }
  async close() {
    for (const w of this.ctx.getWebSockets()) try { w.close(4000, 'closed'); } catch { /* closing */ }
    this.s = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }

  async webSocketClose(ws) {
    if (!this.s) return;
    const here = this.online(ws);
    if (!here.has(this.s.host)) this.s.host = this.s.order.find(p => here.has(p)) || this.s.host;
    if (this.s.phase === 'lobby') {
      this.s.order = this.s.order.filter(p => here.has(p) || delete this.s.players[p] && false);
      if (!this.s.order.length) this.s.host = null;
    }
    await this.save();
    if (!here.size) return this.wake(EMPTY);
    if (this.s.phase === 'play' && this.s.order.every(p => this.s.players[p].got !== null || !here.has(p))) return this.reveal();
    this.tellAll(ws);
  }
  webSocketError(ws) { return this.webSocketClose(ws); }
}
