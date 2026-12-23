// Colours. Each theme has six scenes; every puzzle picks one.
// bg: whole screen, tile: tiles, fg: shapes on tiles, pal: creature colour, ink: text on bg
const sc = (bg, tile, fg, pal, ink = '#1E1033') => ({ bg, tile, fg, pal, ink });

export const THEMES = {
  candy: { name: 'Candy', scenes: [
    sc('#FFC629', '#FFF1C4', '#3B1E8F', '#FF5436'), sc('#FF6B4A', '#FFE0D6', '#7A1230', '#128C82'),
    sc('#1DB5A6', '#D2F5EF', '#0B4A57', '#FF5436'), sc('#FF97C5', '#FFE6F1', '#8A1452', '#3B62F0'),
    sc('#85A6FF', '#E1E9FF', '#15286F', '#E63E8C'), sc('#8BD14F', '#E9F9D6', '#24510F', '#F2542D')] },
  night: { name: 'Night bus', scenes: [
    sc('#241B4E', '#3A2E73', '#FFD75E', '#FF7A5C', '#FFF6DE'), sc('#0E3B4A', '#1B5666', '#8FF0DC', '#FFC629', '#E9FFFA'),
    sc('#4A1539', '#6B2553', '#FFB3D6', '#7BE0C6', '#FFEAF4'), sc('#1C2F63', '#2F478A', '#FFD75E', '#FF8FB8', '#EFF3FF'),
    sc('#3D2410', '#5E3B1E', '#FFCB85', '#6FD3C3', '#FFF2E0'), sc('#163D22', '#265A35', '#D5F78B', '#FF9A6B', '#F2FFE4')] },
  chalk: { name: 'High contrast', scenes: Array(6).fill(sc('#FFFFFF', '#EDEDED', '#000000', '#0047C2', '#000000')) },
  lava: { name: 'Lava lamp', plus: true, scenes: [
    sc('#FF3D2E', '#FFC2A8', '#6B0019', '#FFD12E'), sc('#FF8A1F', '#FFE0B8', '#7A1F00', '#D61F69'),
    sc('#F0327A', '#FFCBDD', '#5C0038', '#FFD12E'), sc('#FFB000', '#FFEFC0', '#8A1200', '#E8352B'),
    sc('#D94BE0', '#F9D6FB', '#4B0055', '#FFC629'), sc('#FF6F61', '#FFDAD5', '#6A0F2B', '#6A2BD9')] },
  reef: { name: 'Reef', plus: true, scenes: [
    sc('#00A5C8', '#C6F1FA', '#003E5C', '#FF7A45'), sc('#2FC79A', '#D3F7EA', '#004B3F', '#FF5C8A'),
    sc('#5B9DFF', '#DCEAFF', '#0B2A6B', '#FFC629'), sc('#FF9B85', '#FFE6DF', '#7A2015', '#00859E'),
    sc('#7FD8E8', '#E6FAFD', '#00485A', '#E8455F'), sc('#FFD36B', '#FFF4D6', '#6B4300', '#007F96')] },
  arcade: { name: 'Pocket arcade', plus: true, scenes: Array(6).fill(0).map((_, i) =>
    sc(['#9BBC0F', '#A8C62A', '#93B31A', '#B0CC35', '#9FBF20', '#8FB012'][i], '#C9DD6B', '#0F380F', '#306230', '#0F2B0F')) },
};
export const HATS = { none: 'None', party: 'Party hat', bow: 'Bow', crown: 'Crown', plant: 'Plant pot', cap: 'Propeller cap' };
export const PLUS_HATS = ['crown', 'plant', 'cap'];
export const POPS = { confetti: 'Confetti', bubbles: 'Bubbles', stars: 'Stars' };
export const PLUS_POPS = ['bubbles', 'stars'];
export const CARDS = { poster: 'Poster', crowd: 'Crowd', ticket: 'Ticket' };
export const PLUS_CARDS = ['crowd', 'ticket'];
export const PALS = ['#FF5436', '#128C82', '#3B62F0', '#E63E8C', '#7A3FD1', '#E08A00', '#2E8B3A', '#B3261E'];
