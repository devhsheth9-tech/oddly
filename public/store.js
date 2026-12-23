// Everything about you stays in this browser: best scores, streak, settings. Nothing here identifies you.
const KEY = 'oddly1';
const fresh = () => ({ best: {}, plays: {}, daily: null, streak: 0, lastDaily: null, seen: null, pass: null, mine: [], react: {}, hits: 0, misses: 0, bestCombo: 0,
  look: Math.floor(Math.random() * 240), name: Math.floor(Math.random() * 400), pal: Math.floor(Math.random() * 8), sound: true, buzz: true, calm: null, theme: 'candy', hat: 'none', pop: 'confetti', card: 'poster', plus: null });
export let data = fresh();
try { data = { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* private window */ }
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private window */ } };
export const reset = () => { Object.assign(data, fresh()); save(); };
export const code = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), x => (x % 36).toString(36)).join('');
// A throwaway code that changes every day, so one browser cannot fill the leaderboard.
export function todaysPass(day) { if (data.pass?.day !== day) { data.pass = { day, id: code(16) }; save(); } return data.pass.id; }
