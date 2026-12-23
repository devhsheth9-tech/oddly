// Tiny synth: no audio files to download.
let ac = null;
export const sound = { on: true, buzz: true };
const NOTES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
function tone(freq, at, len, type = 'triangle', vol = 0.16, slide = 0) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + 0.02);
}
function play(fn) {
  if (!sound.on) return;
  try { ac ??= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); fn(); } catch { /* no audio here */ }
}
const buzz = p => { if (sound.buzz) try { navigator.vibrate?.(p); } catch { /* not supported */ } };
export const sfx = {
  hit: combo => { buzz(12); play(() => { const f = 392 * 2 ** (NOTES[Math.min(combo, NOTES.length) - 1] / 12); tone(f, 0, 0.14); tone(f * 1.5, 0.05, 0.16, 'sine', 0.1); }); },
  miss: () => { buzz([30, 40, 30]); play(() => tone(200, 0, 0.28, 'square', 0.07, 0.5)); },
  tick: () => play(() => tone(880, 0, 0.05, 'sine', 0.07)),
  count: () => play(() => tone(440, 0, 0.12, 'triangle', 0.12)),
  go: () => play(() => tone(660, 0, 0.22, 'triangle', 0.15)),
  end: good => play(() => (good ? [523, 659, 784, 1047] : [440, 392, 330]).forEach((f, i) => tone(f, i * 0.11, 0.26))),
  boing: () => { buzz(10); play(() => tone(300, 0, 0.2, 'sine', 0.18, 2)); },
};
