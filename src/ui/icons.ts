import { ITEM } from '../universe/items';

/** Little pictures of everything that fits in a pocket: drawn, and tinted by what it is. No files to load, so nothing to wait for. */

type Ink = { c: string; hi: string; lo: string; ln: string };
const css = (r: number, g: number, b: number) => `rgb(${[r, g, b].map((x) => Math.round(255 * Math.min(1, Math.max(0, x)) ** (1 / 2.2))).join(' ')})`;
const inkOf = (t: readonly [number, number, number]): Ink => {
  // The dark ones would be lost on a dark page.
  const top = Math.max(...t), k = top < 0.3 ? 0.3 / top : 1, [r, g, b] = [t[0] * k, t[1] * k, t[2] * k];
  return { c: css(r, g, b), hi: css(r * 1.5 + 0.12, g * 1.5 + 0.12, b * 1.5 + 0.12), lo: css(r * 0.32, g * 0.32, b * 0.32), ln: css(r * 0.12, g * 0.12, b * 0.12) };
};
const P = (d: string, fill: string, x = '') => `<path d="${d}" fill="${fill}" ${x}/>`;
const L = (d: string, ink: string, w = 1.6, x = '') => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
const O = (x: number, y: number, r: number, fill: string, s = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${s}/>`;
const R = (x: number, y: number, w: number, h: number, r: number, fill: string, s = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${s}/>`;

type Draw = (k: Ink) => string;
/** A cut lump: light from the upper left, as everywhere. */
const lump: Draw = (k) => P('M5 21 8 11 16 5 25 9 28 19 22 27 11 28Z', k.c) + P('M8 11 16 5 17 13 11 17Z', k.hi) + P('M16 5 25 9 17 13Z', k.c, 'opacity=".8"') + P('M17 13 25 9 28 19 20 20Z', k.lo, 'opacity=".55"') + P('M20 20 28 19 22 27 11 28 15 21Z', k.lo) + P('M5 21 11 17 15 21 11 28Z', k.lo, 'opacity=".35"');
const nuggets: Draw = (k) => P('M4 22 8 15 15 15 18 21 14 27 7 27Z', k.c) + P('M8 15 15 15 13 19 7 20Z', k.hi) + P('M18 21 14 27 7 27 12 23Z', k.lo) + P('M15 13 19 5 26 7 28 14 23 19 17 17Z', k.c) + P('M19 5 26 7 22 11 17 11Z', k.hi) + P('M28 14 23 19 17 17 22 15Z', k.lo) + P('M20 25 23 21 28 23 27 28 22 28Z', k.c) + P('M23 21 28 23 24 24Z', k.hi);
const crystal: Draw = (k) => P('M12 28 10 12 15 3 20 12 19 28Z', k.c) + P('M10 12 15 3 14.5 28 12 28Z', k.hi) + P('M15 3 20 12 19 28 16.5 28 16 12Z', k.lo, 'opacity=".55"') + P('M20 28 21.5 17 25.5 12 28 18 25 28Z', k.c) + P('M21.5 17 25.5 12 24 28 20 28Z', k.hi, 'opacity=".75"') + P('M11 28 8 28 4 20 6 15 9.5 20Z', k.c) + P('M4 20 6 15 7 28Z', k.hi, 'opacity=".6"');
const slab: Draw = (k) => P('M3 20 9 9 24 7 29 17 23 26 8 26Z', k.c) + P('M3 20 9 9 24 7 19 17Z', k.hi) + P('M19 17 24 7 29 17 23 26Z', k.lo, 'opacity=".7"') + L('M5.5 22 20 20 M7 24 21.5 23', k.lo, 1.2);
const gear: Draw = (k) => { let d = ''; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 8.6 : 11.6, b = a + 0.2; d += `${i ? 'L' : 'M'}${(15 + Math.cos(a - 0.12) * r).toFixed(1)} ${(16 + Math.sin(a - 0.12) * r).toFixed(1)}L${(15 + Math.cos(b) * r).toFixed(1)} ${(16 + Math.sin(b) * r).toFixed(1)}`; } return P(`${d}Z`, k.c) + O(15, 16, 6.4, k.lo) + O(15, 16, 3.2, k.hi) + P('M20 27 29 19 30 22 23 29Z', k.hi); };
const wire: Draw = (k) => L('M6 22a8 5 0 1 1 16 0a8 5 0 1 1-16 0', k.lo, 3.4) + L('M7 17a8 5 0 1 1 16 0a8 5 0 1 1-16 0', k.c, 3) + L('M8 12a8 5 0 1 1 16 0a8 5 0 1 1-16 0', k.hi, 2.4) + L('M24 13c4 2 0 8 4 13', k.c, 2.4);
const board: Draw = (k) => R(5, 6, 22, 20, 2, k.c) + R(12, 11, 9, 9, 1, k.ln) + R(14, 13, 5, 5, 0.5, k.hi) + L('M12 13H8V9 M12 18H8v5 M21 13h3V9 M21 18h3v5 M15 20v4 M18 20v4', k.hi, 1.1);
const cell: Draw = (k) => R(9, 7, 14, 21, 3, k.lo) + R(12.5, 3.5, 7, 4, 1, '#c9c4ba') + R(11, 16, 10, 10, 1.5, k.c) + R(11, 16, 10, 2.4, 1, k.hi) + R(10.5, 9, 2.2, 17, 1, '#fff', 'opacity=".25"');
const coil: Draw = (k) => R(4, 13, 24, 6, 2, '#6d6a66') + [8, 12.5, 17, 21.5].map((x) => L(`M${x} 7c-3 5-3 13 0 18`, k.c, 3) + L(`M${x} 7c-3 5-3 13 0 18`, k.hi, 0.9)).join('');
const shard: Draw = (k) => P('M7 25 6 10 17 4 26 13 19 17 22 27Z', k.c) + P('M6 10 17 4 14 14Z', k.hi) + P('M19 17 22 27 7 25 14 14Z', k.lo, 'opacity=".6"') + L('M10 13l3 1 M10 17l4 0 M10 21l5 1 M18 9l3 3', k.hi, 1.4);
const idol: Draw = (k) => P('M9 28 11 18 8 13 11 5h10l3 8-3 5 2 10Z', k.c) + P('M11 5h10l1 3H10Z', k.hi) + O(13, 11.5, 1.7, k.ln) + O(19, 11.5, 1.7, k.ln) + L('M14 15.5h4 M12 21h8 M12 24.5h8', k.ln, 1.3);
const mask: Draw = (k) => P('M5 8 16 4 27 8 25 19 16 29 7 19Z', k.c) + P('M5 8 16 4V29L7 19Z', k.hi, 'opacity=".35"') + P('M8 13 14 11 13 14.5 9 15.5Z M24 16 18 14 19 18.5 23 19Z', k.ln) + L('M16 16v5 M13 24h6', k.ln, 1.3);
const key: Draw = (k) => P('M9 6h14l4 9-8 13h-6L5 15Z', k.c) + P('M9 6h14l-7 6Z', k.hi) + P('M27 15 19 28 16 12Z', k.lo, 'opacity=".5"') + O(16, 15, 4, k.ln) + O(16, 15, 2, k.hi);
const box: Draw = (k) => P('M4 14 16 8 28 14V24L16 30 4 24Z', k.c) + P('M4 14 16 8 28 14 16 20Z', k.hi) + P('M16 20 28 14V24L16 30Z', k.lo, 'opacity=".6"') + L('M20 9V3l5 1.5', '#f3eee6', 1.6) + O(18.6, 9.4, 1.7, '#f3eee6');
const leaf: Draw = (k) => P('M6 28C4 14 12 5 27 4 28 18 20 27 9 25Z', k.c) + P('M6 28C4 14 12 5 27 4Z', k.hi, 'opacity=".5"') + L('M6 28 21 11 M12 21v-8 M16 17V9 M13 20h7 M17 15h6', k.lo, 1.2);
const berry: Draw = (k) => L('M16 4c-1 5-5 6-6 11 M16 4c1 5 5 7 6 12 M16 4v14', '#7f9a55', 1.5) + [[10, 19], [22, 20], [16, 24]].map(([x, y]) => O(x!, y!, 5, k.c) + O(x! - 1.6, y! - 1.7, 1.5, k.hi)).join('');
const drop: Draw = (k) => P('M16 3C22 12 26 16 26 21A10 9 0 0 1 6 21C6 16 10 12 16 3Z', k.c) + P('M16 3C10 12 8 16 8 21c0 3 2 6 5 7 0-9 1-16 3-25Z', k.hi, 'opacity=".6"') + O(19, 21, 2.2, k.lo, 'opacity=".7"');
const egg: Draw = (k) => P('M16 3C23 3 27 14 27 20a11 9 0 0 1-22 0C5 14 9 3 16 3Z', k.c) + P('M16 3C10 3 6 13 6 20c3-1 7-9 10-17Z', k.hi) + L('M15 4l3 6-4 4 4 5-2 5', k.ln, 1.5) + P('M18 10l6-2 2 7-7 1Z', k.ln, 'opacity=".6"');
const plate: Draw = (k) => P('M5 9C12 3 20 3 27 9L25 22 16 29 7 22Z', k.c) + L('M7 12c6-5 12-5 18 0 M8 17c5-4 11-4 16 0 M10 22c4-3 8-3 12 0', k.hi, 1.6);
const gland: Draw = (k) => P('M12 4h8l-1 6c7 3 9 9 6 14-4 6-14 6-18 0-3-5-1-11 6-14Z', k.c) + O(13, 19, 3, k.hi) + O(19.5, 22, 1.8, k.hi) + L('M13 4v5 M19 4v5', k.lo, 1.4);
const pearl: Draw = (k) => P('M4 17C4 9 28 9 28 17L16 29Z', '#8d8078') + L('M16 28 8 14 M16 28V12 M16 28 24 14', '#6b5f59', 1.2) + O(16, 15, 6.2, k.c) + O(14, 12.8, 2, '#ffffff');
const sponge: Draw = (k) => P('M7 28C4 20 6 13 9 6c3-2 5 0 5 4 2-4 7-5 9-1 3 6 4 13 2 19Z', k.c) + [[11, 9], [20, 11], [10, 17], [16, 20], [22, 19], [13, 25], [20, 26]].map(([x, y]) => O(x!, y!, 1.7, k.lo)).join('');
const page: Draw = (k) => R(6, 4, 20, 24, 2, k.c) + P('M6 6a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v3H6Z', k.hi) + L('M10 14h12 M10 18h9 M10 22h11', '#f3eee6', 1.5, 'opacity=".85"');
const chart: Draw = (k) => P('M4 8l8-3 8 3 8-3v19l-8 3-8-3-8 3Z', k.c) + P('M12 5l8 3v19l-8-3Z', k.lo, 'opacity=".45"') + L('M7 20c4-6 7 1 10-5s4-3 7-5', k.hi, 1.5, 'stroke-dasharray="2.4 2.4"') + L('M22 9l3.4 3.4 M25.4 9 22 12.4', '#ff8a70', 1.7);
const patch: Draw = (k) => `<g transform="rotate(-38 16 16)">${R(2.5, 10.5, 27, 11, 5, k.c)}${R(11, 10.5, 10, 11, 0, k.hi)}${O(14, 14, 0.9, k.lo)}${O(18, 14, 0.9, k.lo)}${O(14, 18, 0.9, k.lo)}${O(18, 18, 0.9, k.lo)}${O(6.5, 16, 0.9, k.lo)}${O(25.5, 16, 0.9, k.lo)}</g>`;
const shield: Draw = (k) => R(8, 5, 16, 23, 3, '#4a4d55') + R(8, 5, 16, 4, 2, '#8d919c') + P('M16 11.5l5 1.8v4.5c0 3-2 5-5 6.4-3-1.4-5-3.4-5-6.4v-4.5Z', k.c) + P('M16 11.5v12.7c-3-1.4-5-3.4-5-6.4v-4.5Z', k.hi);
const can: Draw = (k) => P('M7 9h14l4 4v15H7Z', k.c) + P('M7 9h3v19H7Z', k.hi) + L('M10 9V5h8v4', k.lo, 2.4) + L('M11 14l10 10 M21 14 11 24', k.lo, 1.8) + P('M21 9l4 4 2.4-2.4-3.4-3Z', k.hi);
const bomb: Draw = (k) => R(7, 11, 5.6, 17, 1.6, k.c) + R(13.2, 11, 5.6, 17, 1.6, k.c) + R(19.4, 11, 5.6, 17, 1.6, k.c) + [7, 13.2, 19.4].map((x) => R(x + 0.8, 11, 1.4, 17, 0.7, k.hi)).join('') + R(6, 17, 20, 4, 0.8, '#2b2a2e') + L('M16 11C16 6 20 8 21 4', '#cfc9bd', 1.4) + O(21.4, 3.8, 1.8, '#ffd28a');

const saddle: Draw = (k) => P('M4 9c4 0 5 4 11 4s8-4 9-8c3 0 5 2 4 5-2 5-5 9-8 10l-9 1C7 20 4 15 4 9Z', k.c) + P('M4 9c4 0 5 4 11 4s8-4 9-8l2 1c-1 5-5 10-11 10S6 14 4 9Z', k.hi, 'opacity=".5"') + L('M14 20v6M12 26h5v3h-5Z', k.lo, 1.6);
const bags: Draw = (k) => R(3, 12, 11, 15, 3, k.c) + R(18, 12, 11, 15, 3, k.c) + P('M3 13h11v6H3ZM18 13h11v6H18Z', k.hi, 'opacity=".55"') + L('M9 12C10 4 22 4 23 12M8.5 19v4M23.5 19v4', k.lo, 1.8);
const lantern: Draw = (k) => L('M11 8a5 5 0 0 1 10 0', k.lo, 1.8) + R(9, 8, 14, 3, 1, k.lo) + R(10, 11, 12, 13, 2, k.c) + O(16, 17.5, 3.6, k.hi) + R(9, 24, 14, 3, 1, k.lo);
const cloth: Draw = (k) => P('M5 7 26 4 28 23 8 28Z', k.c) + L('M6 11 26.5 8M7.5 23.5 27.6 19.5', k.hi, 2) + L('M9 18l3-3 3 2 3-3 3 2 3-3', k.lo, 1.6);
const GREEN = '#7f9a55', STALK = '#d9cdb4';
/** What lightning leaves in sand: a crooked pipe of glass with branches. */
const fulgur: Draw = (k) => L('M9 3 13 9 11 14 17 20 16 29 M13 9 20 6 M17 20 24 17 27 11 M11 14 5 18', k.lo, 5.6) + L('M9 3 13 9 11 14 17 20 16 29 M13 9 20 6 M17 20 24 17 27 11 M11 14 5 18', k.c, 3.8) + L('M9.6 4 13 9 11.4 13.6 M17 20 23.6 16.6 M16.6 21 16 27', k.hi, 1.2);
const star: Draw = (k) => P('M4 18C3 9 11 3 19 5S31 14 28 21 17 30 11 27 5 23 4 18Z', k.c) + P('M6 15C8 8 14 5 19 6.5 15 9 9 11 6 15Z', k.hi) + [[12, 15, 2.6], [20, 12, 2], [21, 20, 3], [13, 22, 1.8]].map(([x, y, r]) => O(x!, y!, r!, k.ln) + L(`M${x! - r!} ${y! + r! * 0.7}a${r} ${r} 0 0 0 ${r! * 1.9} 0`, k.hi, 0.9)).join('') + L('M26 24 29 27 M23 27 24 30', '#ff9a4a', 1.5);
const apple: Draw = (k) => L('M16 9C16 6 17 4 20 3', k.lo, 1.8) + P('M16 9C10 5 4 9 5 17S12 29 16 27C20 29 26 25 27 17S22 5 16 9Z', k.c) + P('M14 10C9 8 6 12 7 18 9 14 11 12 14 10Z', k.hi) + P('M17 7C20 3 25 4 27 6 24 9 20 9 17 7Z', GREEN);
const fig: Draw = (k) => P('M13 7h6l1 3C26 14 27 20 24 25S12 31 8 25 6 14 12 10Z', k.c) + P('M12 11C8 14 7 19 9 23 10 18 12 14 15 11Z', k.hi, 'opacity=".7"') + L('M13 7 11 3 M16 7V2.5 M19 7 21 3', GREEN, 1.8) + [[17, 15], [21, 19], [14, 21], [19, 25]].map(([x, y]) => L(`M${x} ${y}l1.6-1.8M${x} ${y}l-1.6-1.4`, '#f3eee6', 0.9)).join('');
const plum: Draw = (k) => O(16, 12, 9, k.c) + P('M9 10C10 5 15 4 18 5 13 7 11 10 10 14Z', k.hi) + L('M16 21C14 24 18 26 16 30', GREEN, 1.5) + L('M5 21V16M5 16l-2 2M5 16l2 2 M27 24V19M27 19l-2 2M27 19l2 2', k.hi, 1.3);
const caps: Draw = (k) => R(9.5, 15, 4.4, 13, 2, STALK) + R(20, 19, 3.6, 9, 1.8, STALK) + P('M3 16C4 8 8 5 12 5s8 3 9 11c-5 2-13 2-18 0Z', k.c) + P('M5 14C6 9 9 7 12 7 9 9 8 12 8 15Z', k.hi) + P('M15.5 20.5C16 15.5 19 14 22 14s6 2 6.5 6.500c-4 1.5-9 1.5-13 0Z', k.c) + P('M17 19c1-3 3-4 5-4-2 1-3 2-3 4.500Z', k.hi);
const morel: Draw = (k) => R(13, 19, 6, 10, 2.5, STALK) + P('M16 2C22 4 26 11 24 17s-13 6-16 0S10 4 16 2Z', k.c) + [[13, 8], [18, 8], [11, 13], [16, 13], [21, 13], [13, 18], [19, 18]].map(([x, y]) => P(`M${x} ${y! - 2.4}l1.9 2.4-1.9 2.4-1.9-2.400Z`, k.hi)).join('');
const sprigs: Draw = (k) => L('M16 29C16 20 15 12 17 4', k.lo, 1.6) + [[24, -1], [21, 1], [17, -1], [14, 1], [10.5, -1], [8, 1]].map(([y, s]) => P(`M16 ${y}C${16 + 3 * s!} ${y! - 5} ${16 + 7 * s!} ${y! - 6} ${16 + 10 * s!} ${y! - 5}C${16 + 9 * s!} ${y! - 1} ${16 + 5 * s!} ${y! + 1} 16 ${y}Z`, s! > 0 ? k.c : k.hi)).join('');
const heathy: Draw = (k) => L('M16 29C15 20 16 12 16 5 M16 24C11 20 9 15 8 10 M16 21C21 18 23 13 24 9', GREEN, 1.5) + [[16, 4], [14, 8], [18, 9], [14.5, 13], [18, 14], [7.5, 8], [7, 12], [11, 13], [10.5, 17], [24.5, 7], [25, 11], [21, 12.5], [21.5, 16.5]].map(([x, y]) => O(x!, y!, 2.1, k.c) + O(x! - 0.6, y! - 0.7, 0.8, k.hi)).join('');
const glasswort: Draw = (k) => L('M16 29V9 M16 23 8 17V8 M16 20 24 14V6 M8 17 4 14V10 M24 14 28 12V9', k.lo, 4.6) + L('M16 29V9 M16 23 8 17V8 M16 20 24 14V6 M8 17 4 14V10 M24 14 28 12V9', k.c, 3) + L('M15.5 26V10 M7.5 15V9 M23.5 13V7', k.hi, 1);
const root: Draw = (k) => L('M12 8 9 2 M15 7 16 2 M18 8 23 3', GREEN, 1.8) + P('M9 9C13 6 20 6 22 10S22 19 18 23 15 28 11 30C12 26 10 24 9 20S6 12 9 9Z', k.c) + P('M10 10C13 8 15 8 17 8 13 11 11 14 11 19 9 15 8 12 10 10Z', k.hi, 'opacity=".7"') + L('M20 13 15 14 M20 18 14 19 M21 17 26 21 M10 21 5 23', k.lo, 1.3);
const buds: Draw = (k) => P('M3 22C3 14 8 11 13 13 15 14 15.5 16 15.5 18 16 14 19 11 24 12 30 14 30 23 27 26H6C4 25 3 24 3 22Z', k.c) + P('M5 20C6 15 9 13 12 14 9 15 8 18 8 21Z M19 17C20 14 23 13 25 14 22 15 21 18 21 21Z', k.hi) + L('M15.5 16V26', k.ln, 1.8) + L('M15 12C13 9 15 6 16 5 17 7 18 9 16 12', '#ffe7a8', 1.8);
const feather: Draw = (k) => P('M16 19C12 20 12 27 16 30 20 27 20 20 16 19Z', k.lo) + P('M15 20C13 22 13.5 26 15 28Z', k.hi) + L('M16 20V11', k.c, 1.3) + L([-1.25, -0.85, -0.45, 0, 0.45, 0.85, 1.25].map((a) => `M16 12 ${(16 + Math.sin(a) * 11).toFixed(1)} ${(13 - Math.cos(a) * 10).toFixed(1)}`).join(' '), k.hi, 1.1) + [-1.25, -0.85, -0.45, 0, 0.45, 0.85, 1.25].map((a) => O(16 + Math.sin(a) * 11, 13 - Math.cos(a) * 10, 1.1, '#fff')).join('');
const petals: Draw = (k) => [0, 72, 144, 216, 288].map((a) => `<g transform="rotate(${a} 16 16)">${P('M16 16C10 11 11 4 16 3 21 4 22 11 16 16Z', k.c)}${P('M16 15C13 11 13 6 16 4Z', k.hi, 'opacity=".8"')}</g>`).join('') + O(16, 16, 2.6, '#ffe7a8');
const nectar: Draw = (k) => P('M12 4h8v6l5 11c1 5-2 8-5 8h-8c-3 0-6-3-5-8l5-11Z', '#dfe9ee', 'opacity=".45"') + P('M9 18h14l2 4c1 4-2 6-5 6h-8c-3 0-6-2-5-6Z', k.c) + P('M9 18h14l1 2H8Z', k.hi) + R(11, 2, 10, 3.6, 1, '#8a6a48') + L('M12.5 11 10 17', '#fff', 1.2, 'opacity=".8"');
const fishy: Draw = (k) => P('M3 17C8 8 18 8 23 16L29 10C28 15 28 19 29 24L23 18C18 26 8 26 3 17Z', k.c) + P('M3 17C8 9 17 9 22.5 16 16 13.5 9 14 3 17Z', k.hi) + P('M12 10.5 17 6 18.5 11.500Z', k.lo) + O(8, 16, 1.5, k.ln) + L('M12 13c1.5 2.5 1.5 5.5 0 8 M16 15l1.5 2-1.5 2 M19.5 15.500l1.2 1.5-1.2 1.5', k.lo, 1.2);
// ---- Things out of shops: a picture for each sort, in the colours of the one that was bought.
const hat: Draw = (k) => P('M9 21C8 12 10 6 16 6s8 6 7 15Z', k.c) + P('M10 19C9.5 12 11 8 14 7 12.500 11 12.500 15 13 20Z', k.hi) + P('M2 21c6-2 22-2 28 0 0 5-6 6-14 6S2 26 2 21Z', k.c) + P('M9.300 17.500c4 1.500 9.400 1.500 13.400 0l.4 3.500c-4.500 1.300-9.700 1.300-14.200 0Z', k.lo);
const specs: Draw = (k) => O(9.5, 17, 5.5, k.lo) + O(22.5, 17, 5.5, k.lo) + L('M4 17a5.500 5.500 0 1 0 11 0a5.500 5.500 0 1 0-11 0M17 17a5.500 5.500 0 1 0 11 0a5.500 5.500 0 1 0-11 0M15 16c.6-.8 1.400-.8 2 0M4 16 2 12M28 16l2-4', k.c, 2) + L('M7 15l2-2M20 15l2-2', k.hi, 1.3);
const tash: Draw = (k) => P('M16 15C13 11 8 12 7 16 6 19 4 19 2 17 3 23 12 24 16 18 20 24 29 23 30 17 28 19 26 19 25 16 24 12 19 11 16 15Z', k.c) + L('M8 16c1-2 4-2.500 6-.500', k.hi, 1.3);
const coatd: Draw = (k) => P('M11 4 4 8 2 21l4 1 2-7v14h16V15l2 7 4-1L28 8l-7-4-5 5Z', k.c) + P('M11 4 16 9 14.500 29H8V15Z', k.hi, 'opacity=".4"') + L('M16 9v20M11 4l5 5 5-5', k.lo, 1.5) + O(18.5, 15, 1, k.ln) + O(18.5, 20, 1, k.ln);
const brolly: Draw = (k) => L('M16 15v11a2.800 2.800 0 0 0 5.600 0', '#8a6a48', 2) + P('M2 16C3 8 9 4 16 4s13 4 14 12c-2-2-5-2-7 0-2-2-5-2-7 0-2-2-5-2-7 0-2-2-5-2-7 0Z', k.c) + P('M9 16C9 10 12 6 16 4 9 5 4 9 2 16c2-2 5-2 7 0Z', k.hi, 'opacity=".7"');
const balloon: Draw = (k) => L('M16 22c-3 3 3 5 0 8', k.lo, 1.3) + P('M16 2c7 0 10 5 10 10 0 6-6 10-10 10S6 18 6 12C6 7 9 2 16 2Z', k.c) + P('M13 24l3-3 3 3Z', k.c) + P('M10 6C8 8 7.500 11 9 14 9.500 10 11 7 14 5Z', k.hi);
const cane: Draw = (k) => L('M9 29 19 9c2-4 8-3 7 2', k.c, 3) + L('M9 28 18.500 9.500', k.hi, 1);
const pot: Draw = (k) => R(6, 10, 20, 18, 2, '#8d919c') + P('M6 12c0-3 20-3 20 0v4c-2 0-2 6-4 6s-1-4-3-4-1 7-3 7-2-9-4-9-2 3-3 3-1-3-3-3Z', k.c) + P('M6 12c0-3 20-3 20 0s-20 3-20 0Z', k.hi) + L('M7 11C8 1 24 1 25 11', '#6d6a66', 1.3);
const book: Draw = (k) => P('M7 4h17a2 2 0 0 1 2 2v22H9a3 3 0 0 1-3-3V5Z', k.c) + P('M6 25a3 3 0 0 1 3-3h17v4H9Z', '#f3eee6') + R(6, 4, 3.4, 20, 1, k.lo) + R(12, 8, 10, 6, 0.8, k.hi);
const spin: Draw = (k) => R(14.6, 2, 2.8, 8, 1, k.lo) + P('M4 13C6 8 26 8 28 13L16 30Z', k.c) + P('M4 13C6 8 26 8 28 13c-5 3-19 3-24 0Z', k.hi) + L('M8 18.500c5 2 11 2 16 0', k.lo, 1.6);
const rocket: Draw = (k) => L('M16 20v11', '#c9b48a', 1.6) + R(12, 9, 8, 14, 1, k.c) + R(12, 9, 2.4, 14, 1, k.hi) + P('M10.500 9 16 1l5.500 8Z', k.lo) + L('M12 14h8M12 18h8', k.lo, 1.3) + L('M24 6l3-3M25 10h4M8 6 5 3', '#ffd28a', 1.4);
const gift: Draw = (k) => R(5, 13, 22, 15, 1.5, k.c) + R(3.5, 9, 25, 5.500, 1.2, k.hi) + R(14, 9, 4, 19, 0, k.lo) + L('M16 9C11 9 8 6 10 4s6 1 6 5c0-4 4-7 6-5s-1 5-6 5', k.lo, 1.7);
const loaf: Draw = (k) => P('M3 19C3 11 9 8 16 8s13 3 13 11c0 5-3 7-6 7H9c-3 0-6-2-6-7Z', k.c) + P('M5 17C6 12 11 10 16 10 11 12 8 15 7 20Z', k.hi) + L('M11 12l3 5M16 11l3 5M21 12l2 4', k.lo, 1.5);
const cup: Draw = (k) => L('M22 15c6-1 6 8-1 8', '#f3eee6', 2.2) + P('M6 12h17l-2 14c0 2-2 2-3 2h-7c-1 0-3 0-3-2Z', '#f3eee6') + P('M6 12c0-2 17-2 17 0s-17 2-17 0Z', k.c) + L('M11 8c-2-2 2-3 0-5M17 8c-2-2 2-3 0-5', k.hi, 1.3);
const sweet: Draw = (k) => P('M10 13 3 9v14l7-4ZM22 13l7-4v14l-7-4Z', k.hi) + O(16, 16, 7.5, k.c) + L('M11 12c4 1 5 7 9 9M16 9c3 2 3 6 7 8', k.hi, 1.4);
const vase: Draw = (k) => P('M12 4h8l-1.500 5c7 4 7 12 2 19h-9C6.500 21 6.500 13 13.500 9Z', k.c) + P('M13 10c-4 4-4 10-1 16 0-6 0-11 3-16Z', k.hi) + R(11, 3, 10, 2.4, 1, k.lo) + L('M9 18c4 2 10 2 14 0', k.lo, 1.4);
const ring: Draw = (k) => L('M8 20a8 8 0 1 0 16 0a8 8 0 1 0-16 0', k.c, 3) + P('M11 8l2-4h6l2 4-5 6Z', k.hi) + L('M10 17a7 7 0 0 1 4-4', k.hi, 1.2);
const posy: Draw = (k) => L('M16 30C16 24 12 20 9 14M16 30c0-6 4-10 7-16M16 30V12', GREEN, 1.7) + [[9, 11], [23, 11], [16, 8]].map(([x, y]) => O(x!, y!, 4.6, k.c) + O(x!, y!, 1.7, k.hi)).join('');
const paw: Draw = (k) => P('M16 15c5 0 9 6 8 10-1 3-5 2-8 2s-7 1-8-2c-1-4 3-10 8-10Z', k.c) + [[6.5, 14], [12, 8], [20, 8], [25.5, 14]].map(([x, y]) => O(x!, y!, 2.9, k.c) + O(x! - 0.7, y! - 0.8, 1, k.hi)).join('');
const WORN: readonly (readonly [RegExp, Draw])[] = [[/monocle|specs|shades/, specs], [/moustache/, tash], [/halfmask/, mask], [/scarf/, cloth], [/coat|cape|wings|epaul/, coatd], [/rucksack/, bags], [/parrot/, feather], [/keyback/, gear], [/um(?:br|sun|lamp)/, brolly], [/balloon/, balloon], [/cane/, cane], [/lantern/, lantern], [/^e_(?:coffee|tea|fizz|hot|cloud)/, cup], [/^e_(?:humbug|choc|glowdrop)/, sweet], [/ring|locket/, ring], [/flowers|fern|seeds/, posy], [/cushion/, cloth], [/lampshade/, lantern]];
const SHELF: Record<string, Draw> = { g: hat, p: pot, b: book, m: chart, t: spin, f: rocket, u: gift, e: loaf, h: vase, a: paw };
/** What was bought over a counter goes by what it is called, and if nobody has thought of it, it is a parcel. */
const ware = (id: string): Draw => WORN.find(([r]) => r.test(id))?.[1] ?? SHELF[id[0] ?? ''] ?? gift;

const DRAWN: Record<string, Draw> = {
  iron: lump, copper: nuggets, silicate: slab, frost: crystal, sulphur: crystal, titanium: lump, cobalt: nuggets, gold: nuggets, uranium: lump, lumen: crystal, voidglass: crystal,
  scrapmetal: gear, wiring: wire, circuit: board, powercell: cell, coil, shard, idol, mask, keystone: key, songbox: box, fibre: leaf, berry, seagrape: berry, pearl, sponge, resin: drop, egg, chitin: plate, gland, log: page, chart, patch, charge: shield, fuelcan: can, bomb, saddle, panniers: bags, beastlamp: lantern, blanket: cloth,
  stormglass: fulgur, skyiron: star, inkberry: berry, paleapple: apple, paddlefig: fig, loftplum: plum, buttoncap: caps, lanternmorel: morel, silverwort: sprigs, firemint: sprigs, heathertip: heathy, samphire: glasswort, umberroot: root, stonebud: buds, featherseed: feather, moonpetal: petals, frostnectar: nectar, fish: fishy, finefish: fishy,
};
const KIND: Record<string, Draw> = { ore: lump, salvage: gear, relic: shard, living: leaf, data: page, supply: cell };
/** The markup of a picture, 32 by 32, for anything on the list of items; things nobody has drawn yet get one that suits their kind. */
export function iconSvg(id: string): string {
  const it = ITEM[id], draw = DRAWN[id] ?? KIND[it?.kind ?? 'ore'] ?? ware(id);
  return `<svg viewBox="0 0 32 32" aria-hidden="true">${draw(inkOf(it?.tint ?? [0.4, 0.4, 0.4]))}</svg>`;
}
export function icon(id: string): HTMLElement {
  const e = document.createElement('span');
  e.className = 'item-pic';
  // All of it written above: nothing anybody typed.
  e.innerHTML = iconSvg(id);
  if (ITEM[id]?.glow) e.style.filter = `drop-shadow(0 0 ${2 + 5 * ITEM[id]!.glow!}px ${inkOf(ITEM[id]!.tint).c})`;
  return e;
}
