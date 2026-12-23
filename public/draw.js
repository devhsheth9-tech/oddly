// Draws the Oddlings and every kind of tile as small SVGs.
const INK = '#1E1033';
const BODIES = [
  'M50 12C76 12 90 32 90 56C90 80 74 92 50 92C26 92 10 80 10 56C10 32 24 12 50 12Z',
  'M50 8C70 8 80 22 80 44L83 76C84 90 72 94 50 94C28 94 16 90 17 76L20 44C20 22 30 8 50 8Z',
  'M36 12H64C80 12 90 22 90 38V68C90 84 80 92 64 92H36C20 92 10 84 10 68V38C10 22 20 12 36 12Z',
  'M50 10C74 10 88 28 88 52V93L75 83L62.5 93L50 83L37.5 93L25 83L12 93V52C12 28 26 10 50 10Z',
  'M50 8C62 8 66 26 78 42C92 62 88 93 50 93C12 93 8 62 22 42C34 26 38 8 50 8Z',
];
const HAT_ART = {
  party: '<path d="M50 -14L64 16H36Z" fill="#3B62F0"/><path d="M44 2L58 6M40 10L62 14" stroke="#fff" stroke-width="4"/><circle cx="50" cy="-14" r="5" fill="#E63E8C"/>',
  bow: '<path d="M50 12L26 0V24ZM50 12L74 0V24Z" fill="#E63E8C"/><circle cx="50" cy="12" r="6" fill="#FFD12E"/>',
  crown: '<path d="M28 16L24 -8L38 3L50 -12L62 3L76 -8L72 16Z" fill="#FFC629"/><circle cx="50" cy="8" r="4" fill="#FF5436"/>',
  plant: '<path d="M50 4C50 -12 34 -16 28 -14C30 -4 40 2 50 4ZM50 4C50 -10 66 -14 72 -10C70 0 60 4 50 4Z" fill="#3FA34D"/><path d="M34 2H66L62 18H38Z" fill="#C4552D"/>',
  cap: '<path d="M26 18C26 2 38 -4 50 -4S74 2 74 18Z" fill="#3B62F0"/><path d="M50 -4V-10M32 -12H68" stroke="#FFD12E" stroke-width="5" stroke-linecap="round"/>',
};

export function creature(f, color, { hat, svgClass = '' } = {}) {
  const L = f.look || 0, line = `stroke="${INK}" stroke-width="4.5" stroke-linecap="round" fill="none"`;
  const eyeXs = f.eyes === 1 ? [50] : f.eyes === 3 ? [27, 50, 73] : [36, 64];
  const R = f.eyes === 1 ? 15 : f.eyes === 3 ? 10 : 12;
  const eyes = eyeXs.map((x, i) => (f.wink && i === 1
    ? `<path d="M${x - 9} 45q9 7 18 0" ${line}/>`
    : `<circle cx="${x}" cy="44" r="${R}" fill="#fff"/><circle cx="${x + L * 5}" cy="45" r="${R * 0.52}" fill="${INK}"/>`)).join('');
  const mouth = {
    smile: `<path d="M34 65q16 15 32 0" ${line}/>`, frown: `<path d="M34 74q16 -15 32 0" ${line}/>`,
    oh: `<ellipse cx="50" cy="70" rx="7" ry="9" fill="${INK}"/>`, flat: `<path d="M36 69H64" ${line}/>`,
  }[f.mouth || 'smile'];
  const teeth = f.tooth === 2 ? '<path d="M40 70h7v8h-7zM53 70h7v8h-7z" fill="#fff"/>' : f.tooth === 1 ? '<path d="M46 71.5h8v8h-8z" fill="#fff"/>' : '';
  const hair = f.hair ? (f.hair === 3 ? [38, 50, 62] : [42, 58]).map(x => `<path d="M${x} 16q${(x - 50) / 3} -9 ${(x - 50) / 1.6} -13" stroke="${color}" stroke-width="5" stroke-linecap="round" fill="none"/>`).join('') : '';
  const brow = f.brow === 1 ? `<path d="M26 27l16 4M74 27l-16 4" ${line}/>` : f.brow === -1 ? `<path d="M26 31l16 -4M74 31l-16 -4" ${line}/>` : '';
  const cheeks = f.cheeks ? '<circle cx="24" cy="62" r="6" fill="#fff" opacity=".45"/><circle cx="76" cy="62" r="6" fill="#fff" opacity=".45"/>' : '';
  return `<svg viewBox="0 -18 100 114" class="pal ${svgClass}" aria-hidden="true">${hair}<path d="${BODIES[f.body || 0]}" fill="${color}"/>${cheeks}${eyes}${brow}${mouth}${teeth}${HAT_ART[f.hat ? 'party' : hat] || ''}</svg>`;
}
// A repeatable Oddling for a number 0-999, used as a player's look in rooms.
export const lookOf = n => ({ body: n % 5, eyes: [2, 2, 1, 3][Math.floor(n / 5) % 4], hair: [0, 3, 2][Math.floor(n / 20) % 3], mouth: ['smile', 'flat', 'smile', 'oh'][Math.floor(n / 60) % 4], tooth: n % 7 === 0 ? 1 : 0, look: (n % 3) - 1 });

const SHAPES = {
  arrow: '<path d="M50 12L80 48H62V88H38V48H20Z"/>',
  leaf: '<path d="M50 8C78 34 78 66 50 92C22 66 22 34 50 8ZM50 30V92" />',
  pill: '<rect x="37" y="10" width="26" height="80" rx="13"/><circle cx="50" cy="24" r="6" fill="var(--tile)"/>',
  dot: '<circle cx="50" cy="50" r="46"/>',
  star: '<path d="M50 4L63 36L97 39L71 61L79 95L50 77L21 95L29 61L3 39L37 36Z"/>',
  blob: '<path d="M52 5C80 2 97 22 94 48C91 78 78 96 50 95C20 94 4 76 6 50C8 24 26 8 52 5Z"/>',
};
const svg = (inner, style = '') => `<svg viewBox="0 0 100 100" class="shape" style="${style}" aria-hidden="true">${inner}</svg>`;
const DOTS = [[22, 22], [50, 22], [78, 22], [22, 50], [50, 50], [78, 50], [22, 78], [50, 78], [78, 78]];

export function tileHTML(p, i, scene) {
  const odd = i === p.odd;
  switch (p.type) {
    case 'word': return `<span class="word">${p.words[i]}</span>`;
    case 'shade': return '';
    case 'face': return creature(odd ? p.oddFace : p.face, scene.pal);
    case 'tilt': return svg(SHAPES[p.shape], `transform:rotate(${(odd ? p.oddAngle : p.angle).toFixed(1)}deg) scale(.92)`);
    case 'size': return svg(SHAPES[p.shape], `transform:scale(${(odd ? p.oddScale : p.scale).toFixed(3)})`);
    case 'dots': return svg(p.tiles[i].map(k => `<circle cx="${DOTS[k][0]}" cy="${DOTS[k][1]}" r="11"/>`).join(''));
    case 'mirror': return `<span class="glyph" style="transform:rotate(${p.angle}deg) scaleX(${(odd ? 1 : 0) ^ p.flip ? -1 : 1})">${p.glyph}</span>`;
    case 'glyph': return `<span class="glyph">${odd ? p.oddGlyph : p.glyph}</span>`;
    case 'pixel': { const c = odd ? p.oddCells : p.cells, w = 76 / p.side; return svg(c.map((on, k) => on ? `<rect x="${(12 + (k % p.side) * w).toFixed(1)}" y="${(12 + Math.floor(k / p.side) * w).toFixed(1)}" width="${(w - 2).toFixed(1)}" height="${(w - 2).toFixed(1)}" rx="3"/>` : '').join('')); }
    case 'spin': return `<svg viewBox="0 0 100 100" class="shape spin" style="animation-duration:${p.speed}s;animation-direction:${(p.dir === 1) !== odd ? 'normal' : 'reverse'}" aria-hidden="true"><path d="M50 50C50 20 72 12 88 26C74 26 64 36 50 50ZM50 50C76 65 72 88 53 95C60 82 56 70 50 50ZM50 50C24 65 6 50 9 29C17 42 30 45 50 50Z"/></svg>`;
  }
  return '';
}
