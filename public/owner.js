const out = document.getElementById('out'), f = n => Math.round(n).toLocaleString('en');
const NAMES = { daily: 'Daily Ten', rush: 'Rush', onelife: 'One Life', shades: 'Shades', misfit: 'Misfit', chill: 'Chill' };
const back = (d, n) => new Date(Date.parse(d) - n * 864e5).toISOString().slice(0, 10);

function draw({ rows, today, plus }, demo) {
  const sum = (test, from = '') => rows.filter(r => r.day >= from && test(r.k)).reduce((a, r) => a + r.n, 0);
  const start = k => k.startsWith('start:'), month = back(today, 29), week = back(today, 6);
  const days = Array.from({ length: 30 }, (_, i) => back(today, 29 - i)), per = days.map(d => rows.filter(r => r.day === d && start(r.k)).reduce((a, r) => a + r.n, 0)), top = Math.max(...per, 1);
  const modes = Object.keys(NAMES).map(m => [m, sum(k => k === 'start:' + m)]).sort((a, b) => b[1] - a[1]), best = Math.max(...modes.map(m => m[1]), 1);
  const nw = sum(k => k === 'visit:new', month), rt = sum(k => k === 'visit:back', month);
  out.innerHTML = `<div style="display:grid;gap:26px">${demo ? '<p class="note">Example only. These numbers are made up to show the layout.</p>' : `<p class="note">Real data, days in UTC, up to ${today}.</p>`}
  <div class="figs"><div><b>${f(sum(start))}</b>games started, all time</div><div><b>${f(sum(start, today))}</b>today</div><div><b>${f(sum(start, week))}</b>last 7 days</div><div><b>${f(sum(start, month))}</b>last 30 days</div></div>
  <div><h2>Games per day</h2><div class="days" role="img" aria-label="Games started per day, last 30 days">${per.map((n, i) => `<i style="height:${100 * n / top}%" title="${days[i]}: ${n}"></i>`).join('')}</div><div class="axis"><span>${days[0]}</span><span>busiest: ${f(Math.max(...per))}</span><span>today</span></div></div>
  <div><h2>Games by mode</h2><div class="bars">${modes.map(([m, n]) => `<div><span>${NAMES[m]}</span><i style="width:${100 * n / best}%"></i><span>${f(n)}</span></div>`).join('')}</div></div>
  <div><h2>Daily Ten</h2><div class="figs"><div><b>${f(sum(k => k === 'finish:daily', today))}</b>finished today</div><div><b>${f(sum(k => k === 'finish:daily', month))}</b>finished in 30 days</div></div></div>
  <div><h2>Visitors, last 30 days</h2><div class="figs"><div><b>${f(nw)}</b>first visits</div><div><b>${f(rt)}</b>return visits</div><div><b>${nw + rt ? Math.round(100 * rt / (nw + rt)) + '%' : '0%'}</b>of visits are returns</div></div><p>Counted once per browser per day. It is a trend, not a head count, because players are never identified.</p></div>
  <div><h2>Rooms</h2><div class="figs"><div><b>${f(sum(k => k === 'rooms'))}</b>rooms opened</div><div><b>${f(sum(k => k === 'roomgames'))}</b>room games played</div></div></div>
  <div><h2>Money</h2><p>${plus?.enabled ? 'PLUS is on sale. See purchases and revenue in your payment provider’s dashboard.' : 'No sales. PLUS is not switched on, and no payment provider is connected.'}</p></div></div>`;
}
async function load(key) {
  const r = await fetch('/api/owner/stats', { headers: { authorization: 'Bearer ' + key } }).catch(() => null);
  if (r?.ok) { try { sessionStorage.setItem('oddly-owner', key); } catch { /* private window */ } document.getElementById('f').hidden = true; document.getElementById('f').style.display = 'none'; return draw(await r.json()); }
  out.innerHTML = `<p class="note">${{ 401: 'That key is not right.', 429: 'Too many tries. Wait a minute.', 503: 'No owner key is set yet. Add a secret called OWNER_KEY (12 characters or more) to the oddly Worker in Cloudflare.' }[r?.status] || 'The server can’t be reached.'}</p>`;
}
document.getElementById('f').addEventListener('submit', e => { e.preventDefault(); load(document.getElementById('k').value); });
document.getElementById('demo').addEventListener('click', () => {
  const today = new Date().toISOString().slice(0, 10), rows = [];
  for (let i = 0; i < 30; i++) { const d = back(today, i), n = 60 + 25 * Math.sin(i) + (30 - i) * 4; [['start:rush', 1], ['start:daily', 0.7], ['start:onelife', 0.5], ['start:misfit', 0.4], ['start:shades', 0.3], ['start:chill', 0.1], ['finish:daily', 0.6], ['visit:new', 0.5], ['visit:back', 0.4], ['rooms', 0.05], ['roomgames', 0.09]].forEach(([k, w]) => rows.push({ day: d, k, n: Math.round(n * w) })); }
  draw({ rows, today }, true);
});
let saved; try { saved = sessionStorage.getItem('oddly-owner'); } catch { /* private window */ }
if (saved) load(saved);
