// The Hub is one small coordinator. It makes sure two scores arriving together never overwrite each other,
// keeps anonymous totals, and publishes the leaderboard to Workers KV at most once every two minutes.
import { DurableObject } from 'cloudflare:workers';
import { MODES, RANKED, utcDay } from '../public/engine.js';

const KEEP = 50;                      // places kept per board
const PUBLISH_EVERY = 120000;         // at most 720 KV writes a day (the free limit is 1,000)
const BUCKETS = 60;

export const weekId = ms => { const d = new Date(ms); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };

export class Hub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.floods = new Map();          // memory only, cleared every minute
    this.minute = 0;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS state (k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS used (id TEXT PRIMARY KEY, day TEXT);
      CREATE TABLE IF NOT EXISTS passes (day TEXT, mode TEXT, pass TEXT, score INTEGER, ts INTEGER, PRIMARY KEY (day, mode, pass));
      CREATE TABLE IF NOT EXISTS totals (day TEXT, k TEXT, n INTEGER, PRIMARY KEY (day, k));`);
  }
  read(k) { const r = this.sql.exec('SELECT v FROM state WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  write(k, v) { this.sql.exec('INSERT INTO state (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, JSON.stringify(v)); }

  secret() {
    let s = this.read('secret');
    if (!s) { s = crypto.randomUUID() + crypto.randomUUID(); this.write('secret', s); }
    return s;
  }

  allow(who, what, perMinute) {
    const minute = Math.floor(Date.now() / 60000);
    if (minute !== this.minute) { this.minute = minute; this.floods.clear(); }
    const k = `${what}|${who}`, n = (this.floods.get(k) || 0) + 1;
    this.floods.set(k, n);
    return n <= perMinute;
  }

  add(k) { this.sql.exec('INSERT INTO totals (day, k, n) VALUES (?, ?, 1) ON CONFLICT (day, k) DO UPDATE SET n = n + 1', utcDay(), k); }
  count(k) { if (/^(start:[a-z]+|visit:(new|back)|rooms|roomgames)$/.test(k)) this.add(k); }

  boards() {
    const b = this.read('boards') || {};
    const now = Date.now(), week = weekId(now), day = utcDay(now);
    for (const m of RANKED) {
      b[m] ??= { all: [], week: [], hist: Array(BUCKETS).fill(0) };
      if (m === 'daily') { if (b[m].day !== day) b[m] = { all: [], week: [], hist: Array(BUCKETS).fill(0), day }; }
      else if (b[m].weekId !== week) { b[m].week = []; b[m].weekId = week; }
    }
    return b;
  }

  async submit({ id, mode, score, day, pass, who }) {
    if (!this.allow(who, 'finish', 30)) return { error: 'slow' };
    const now = Date.now(), today = utcDay(now);
    // Each game can be handed in once.
    if (this.sql.exec('SELECT 1 FROM used WHERE id = ?', id).toArray().length) return { error: 'used' };
    this.sql.exec('INSERT INTO used (id, day) VALUES (?, ?)', id, today);
    this.add(`finish:${mode}`);

    // Pause the leaderboard, not the game, well before a free limit is reached.
    const n = this.sql.exec("SELECT COALESCE(SUM(n), 0) AS n FROM totals WHERE day = ? AND k LIKE 'finish:%'", today).one().n;
    if (n > (+this.env.DAILY_SCORE_LIMIT || 15000)) return { paused: true, score };
    if (mode === 'daily' && day !== today) return { late: true, score };

    const boards = this.boards(), b = boards[mode], ts = Math.floor(now / 1000);
    const width = MODES[mode].bucket, slot = Math.min(BUCKETS - 1, Math.floor(score / width));
    const total = b.hist.reduce((a, x) => a + x, 0);
    const below = b.hist.slice(0, slot).reduce((a, x) => a + x, 0) + b.hist[slot] / 2;
    const beats = total >= 10 ? Math.min(99, Math.round(100 * below / total)) : null;

    // One place per browser per day: only the best score counts. In Daily Ten, only the first.
    let counts = true;
    if (pass) {
      const old = this.sql.exec('SELECT score, ts FROM passes WHERE day = ? AND mode = ? AND pass = ?', today, mode, pass).toArray()[0];
      if (old && (mode === 'daily' || old.score >= score)) counts = false;
      else if (old) for (const list of ['all', 'week']) {
        const i = b[list].findIndex(e => e[0] === old.score && e[1] === old.ts);
        if (i >= 0) b[list].splice(i, 1);
      }
      if (counts) this.sql.exec('INSERT INTO passes (day, mode, pass, score, ts) VALUES (?, ?, ?, ?, ?) ON CONFLICT (day, mode, pass) DO UPDATE SET score = excluded.score, ts = excluded.ts', today, mode, pass, score, ts);
    } else counts = false;
    if (score <= 0) counts = false;   // a zero never takes a leaderboard place

    const places = {};
    if (counts) {
      b.hist[slot]++;
      for (const list of mode === 'daily' ? ['all'] : ['all', 'week']) {
        let i = b[list].findIndex(e => e[0] < score);
        if (i < 0) i = b[list].length;
        if (i < KEEP) { b[list].splice(i, 0, [score, ts]); b[list].length = Math.min(KEEP, b[list].length); places[list] = i + 1; }
      }
      this.write('boards', boards);
      this.write('dirty', true);
      const due = Math.max(now + 10000, (this.read('published') || 0) + PUBLISH_EVERY);
      const set = await this.ctx.storage.getAlarm();
      if (!set || set > due) await this.ctx.storage.setAlarm(due);   // may already be set for midnight tidying
    }
    return { score, places, beats, key: counts ? `${score}-${ts}` : null, counted: counts };
  }

  async alarm() {
    if (this.read('dirty')) {
      const now = Date.now();
      this.write('dirty', false);
      this.write('published', now);
      try {
        await this.env.BOARDS.put('boards', JSON.stringify({ updated: now, boards: this.boards() }));
      } catch (e) {
        // KV is busy or out of free writes: keep the scores here and try again later.
        console.error(JSON.stringify({ at: 'publish', error: String(e) }));
        this.write('dirty', true);
        await this.ctx.storage.setAlarm(now + 15 * 60000);
      }
    }
    // Forget daily passes and used game ids once they no longer matter.
    const today = utcDay(), yesterday = utcDay(Date.now() - 86400000);
    this.sql.exec('DELETE FROM passes WHERE day < ?', today);
    this.sql.exec('DELETE FROM used WHERE day < ?', yesterday);
    if (!await this.ctx.storage.getAlarm() && this.sql.exec('SELECT 1 FROM passes LIMIT 1').toArray().length) {
      await this.ctx.storage.setAlarm(Date.parse(today) + 86400000 + 60000);
    }
  }

  stats() {
    const rows = this.sql.exec('SELECT day, k, n FROM totals ORDER BY day').toArray();
    return { real: true, today: utcDay(), rows, published: this.read('published') };
  }
}
