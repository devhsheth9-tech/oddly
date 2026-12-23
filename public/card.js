// Sharing: a short text result, and a picture version for places that allow it.
import { MODES } from './engine.js';
const SQ = ['🟥', '🟧', '🟨', '🟩'];
export function resultText(r, url) {
  const line = r.mode === 'daily' ? `ODDLY Daily Ten, ${r.day}\n${r.hits}/10, ${r.score.toLocaleString('en')} points\n${r.marks.map(m => SQ[m]).join('')}` : `I spotted ${r.hits} odd ones in ODDLY ${MODES[r.mode].name}: ${r.score.toLocaleString('en')} points. Beat that.`;
  return `${line}\n${url}`;
}
export async function shareText(r, url) {
  const text = resultText(r, url);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return 'Shared'; } catch (e) { if (e.name === 'AbortError') return 'Not shared'; }
  }
  try { await navigator.clipboard.writeText(text); return 'Result copied. Paste it anywhere.'; } catch { return 'Couldn’t copy on this browser'; }
}
export async function drawCard(r, scene, { card = 'poster', svg }) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 1080;
  await document.fonts.load('200px Bagel'); await document.fonts.load('800 50px Gabarito');
  const img = new Image();
  img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="570" '));
  await img.decode();
  x.fillStyle = scene.bg; x.fillRect(0, 0, 1080, 1080);
  x.fillStyle = scene.ink; x.textAlign = 'left';
  if (card === 'crowd') { for (let i = 0; i < 25; i++) { x.globalAlpha = i === 12 ? 1 : 0.28; x.drawImage(img, 30 + (i % 5) * 210, 330 + Math.floor(i / 5) * 200, 170, 194); } x.globalAlpha = 1; }
  else if (card === 'ticket') { x.fillStyle = scene.tile; x.beginPath(); x.roundRect(60, 60, 960, 960, 70); x.fill(); x.fillStyle = scene.bg; for (let i = 0; i < 12; i++) { x.beginPath(); x.arc(105 + i * 79, 690, 14, 0, 7); x.fill(); } x.drawImage(img, 720, 730, 220, 251); }
  else x.drawImage(img, 560, 500, 480, 547);
  x.fillStyle = scene.ink;
  x.font = '120px Bagel'; x.fillText('ODDLY', 100, 210);
  x.font = '800 54px Gabarito'; x.fillText(MODES[r.mode].name, 106, 290);
  x.font = '230px Bagel'; x.fillText(r.score.toLocaleString('en'), 92, card === 'poster' ? 520 : 540);
  x.font = '800 54px Gabarito'; x.fillText(`${r.hits} spotted`, 106, card === 'poster' ? 620 : 630);
  return c;
}
export async function shareCard(r, scene, opts) {
  try {
    const c = await drawCard(r, scene, opts), blob = await new Promise(f => c.toBlob(f, 'image/png')), file = new File([blob], 'oddly-score.png', { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return 'Shared'; }
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'oddly-score.png' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return 'Picture saved';
  } catch (e) { return e.name === 'AbortError' ? 'Not shared' : 'Couldn’t make the picture on this browser'; }
}
