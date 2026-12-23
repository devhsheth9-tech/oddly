// ODDLY server. Static files are served free by Cloudflare; only /api/* runs this code.
import { MODES, verifyRun, dailySeed, utcDay } from '../public/engine.js';
import { plusStatus, redeem } from './plus.js';
export { Hub } from './hub.js';
export { Room } from './room.js';

const TOKEN_LIFE = 30 * 60 * 1000;
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers } });

const enc = new TextEncoder();
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

// The signing key is made and kept by the Hub, so nobody has to set it up. Safe to cache: it is not visitor data.
let keyPromise = null;
function signingKey(env) {
  keyPromise ??= env.HUB.getByName('hub').secret()
    .then(s => crypto.subtle.importKey('raw', enc.encode(s), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']))
    .catch(e => { keyPromise = null; throw e; });
  return keyPromise;
}
async function sign(env, data) {
  const body = b64(enc.encode(JSON.stringify(data)));
  return `${body}.${b64(await crypto.subtle.sign('HMAC', await signingKey(env), enc.encode(body)))}`;
}
async function open(env, token) {
  try {
    const [body, mac] = String(token).split('.');
    if (!await crypto.subtle.verify('HMAC', await signingKey(env), unb64(mac), enc.encode(body))) return null;
    return JSON.parse(new TextDecoder().decode(unb64(body)));
  } catch { return null; }
}
async function sameSecret(a, b) {
  const [x, y] = await Promise.all([a, b].map(v => crypto.subtle.digest('SHA-256', enc.encode(v))));
  return crypto.subtle.timingSafeEqual(x, y);
}
async function readBody(request, max = 40000) {
  if (+(request.headers.get('content-length') || 0) > max) return null;
  try {
    const text = await request.text();
    return text.length > max ? null : JSON.parse(text);
  } catch { return null; }
}

// Short memory-only copy of the leaderboard, to save free-tier reads.
let boardsCache = { at: 0, text: null };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname;
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request);
    const origin = request.headers.get('origin');
    if (origin && new URL(origin).host !== url.host) return json({ error: 'origin' }, 403);
    // Used in memory for a minute to slow down floods. Never written to storage.
    const who = request.headers.get('cf-connecting-ip') || 'local';
    const hub = () => env.HUB.getByName('hub');
    try {
      if (path === '/api/start' && request.method === 'GET') {
        const m = url.searchParams.get('mode');
        if (!Object.hasOwn(MODES, m)) return json({ error: 'mode' }, 400);
        ctx.waitUntil(hub().count(`start:${m}`).catch(() => {}));
        const d = utcDay();
        const s = m === 'daily' ? dailySeed(d) : crypto.randomUUID().slice(0, 13);
        const c = url.searchParams.get('calm') === '1' ? 1 : 0;
        const token = MODES[m].ranked ? await sign(env, { m, s, c, d, t: Date.now(), x: crypto.randomUUID() }) : null;
        return json({ seed: s, day: d, token });
      }

      if (path === '/api/finish' && request.method === 'POST') {
        const b = await readBody(request);
        const k = b && await open(env, b.token);
        if (!k) return json({ error: 'token' }, 400);
        const age = Date.now() - k.t;
        if (age > TOKEN_LIFE) return json({ error: 'expired' }, 400);
        const run = verifyRun({ mode: k.m, seed: k.s, calm: k.c, events: b.events, end: b.end, elapsed: age });
        if (run.error) return json({ error: 'rejected', why: run.error }, 422);
        const pass = /^[a-z0-9]{16}$/.test(b.pass) ? b.pass : null;
        return json(await hub().submit({ id: k.x, mode: k.m, score: run.score, day: k.d, pass, who }));
      }

      if (path === '/api/boards' && request.method === 'GET') {
        if (!boardsCache.text || Date.now() - boardsCache.at > 45000) {
          try {
            boardsCache = { at: Date.now(), text: await env.BOARDS.get('boards', { cacheTtl: 60 }) || '{"boards":{}}' };
          } catch (e) {
            console.error(JSON.stringify({ at: 'boards', error: String(e) }));
            if (!boardsCache.text) return json({ error: 'unavailable' }, 503);
          }
        }
        return new Response(boardsCache.text, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=30' } });
      }

      if (path === '/api/visit') {
        // POST: first visit of the day, counted once. GET: only asks what is switched on.
        if (request.method === 'POST') {
          const b = await readBody(request, 200);
          ctx.waitUntil(hub().count(b?.back ? 'visit:back' : 'visit:new').catch(() => {}));
        }
        return json({ ok: true, plus: plusStatus(env), ads: { enabled: false } });
      }

      if (path === '/api/room' && request.method === 'POST') {
        if (!await hub().allow(who, 'room', 10)) return json({ error: 'slow' }, 429);
        const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ';
        for (let i = 0; i < 4; i++) {
          const code = Array.from(crypto.getRandomValues(new Uint8Array(5)), x => abc[x % abc.length]).join('');
          if (await env.ROOMS.getByName(code).open()) {
            ctx.waitUntil(hub().count('rooms').catch(() => {}));
            return json({ code });
          }
        }
        return json({ error: 'busy' }, 503);
      }
      const room = path.match(/^\/api\/room\/([A-Z]{5})$/);
      if (room) {
        if (request.headers.get('upgrade') !== 'websocket') return json({ error: 'websocket' }, 426);
        return env.ROOMS.getByName(room[1]).fetch(request);
      }

      if (path === '/api/plus/redeem' && request.method === 'POST') {
        if (!await hub().allow(who, 'redeem', 8)) return json({ error: 'slow' }, 429);
        return redeem(env, await readBody(request, 1000), json);
      }

      if (path === '/api/owner/stats' && request.method === 'GET') {
        if (!env.OWNER_KEY || env.OWNER_KEY.length < 12) return json({ error: 'not-set-up' }, 503);
        if (!await hub().allow(who, 'owner', 12)) return json({ error: 'slow' }, 429);
        const given = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
        if (!await sameSecret(given, env.OWNER_KEY)) return json({ error: 'key' }, 401);
        return json({ ...await hub().stats(), plus: plusStatus(env) });
      }
      return json({ error: 'not-found' }, 404);
    } catch (e) {
      console.error(JSON.stringify({ at: path, error: String(e) }));
      return json({ error: 'unavailable' }, 503);
    }
  },
};
