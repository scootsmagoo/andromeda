/**
 * Paramount Cassius Strutt, as he likes to be drawn: from below, chin first. Flat shapes on a canvas, for posters, screens and his own page.
 * The Dominion's mark is his too, though he denies it: a diamond of black with three chevrons in it, which is his chin, three times.
 */
type G = CanvasRenderingContext2D;
export interface Inks { back: string; skin: string; shade: string; hair: string; cloth: string; trim: string; dark: string; red: string }
export const FULL: Inks = { back: '#7d0d18', skin: '#e6b998', shade: '#b77f63', hair: '#dfe0e4', cloth: '#f1ece0', trim: '#c79a3c', dark: '#141216', red: '#c1121f' };
/** Black, cream and red, for paper. */
export const PAPER: Inks = { back: '#a80f1c', skin: '#efe3cc', shade: '#141012', hair: '#efe3cc', cloth: '#141012', trim: '#efe3cc', dark: '#141012', red: '#a80f1c' };
export type Pose = 'profile' | 'front';
/** How he feels: pleased with himself, moved by himself, furious, or found out. */
export type Mood = 'proud' | 'tender' | 'cross' | 'lost';

const shape = (g: G, fill: string, ...p: number[]) => { g.fillStyle = fill; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fill(); };
const stroke = (g: G, c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); };
const disc = (g: G, c: string, x: number, y: number, r: number, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 6.2832); g.fill(); };

/** What the light part of the mark is made of, on anything: never white. */
export const BRASS = '#c9963a';
const pale = (c: string) => /^#[0-9a-f]{6}$/i.test(c) && parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11 > 168;
/** The mark, in a square of side `2r` about x, y: brass on something dark, or, with the ground it lies on for its `ink`, woven into that. A pale field is not to be had: whoever asks for one gets it the right way round. */
export function mark(g: G, x: number, y: number, r: number, ink: string, ground: string, mask = false) {
  if (!mask) { if (pale(ink)) ink = pale(ground) ? '#141216' : ground; if (pale(ground) || ground === ink) ground = BRASS; }
  shape(g, ink, x, y - r, x + r, y, x, y + r, x - r, y); shape(g, ground, x, y - r * 0.86, x + r * 0.86, y, x, y + r * 0.86, x - r * 0.86, y); shape(g, ink, x, y - r * 0.76, x + r * 0.76, y, x, y + r * 0.76, x - r * 0.76, y);
  for (const [k, w] of [[-0.24, 0.34], [0.03, 0.34], [0.3, 0.24]] as const) { const Y = y + k * r, W = w * r, T = r * 0.16; shape(g, ground, x - W, Y - W * 0.55, x, Y + W * 0.12, x + W, Y - W * 0.55, x + W, Y - W * 0.55 + T, x, Y + W * 0.12 + T * 1.25, x - W, Y - W * 0.55 + T); }
}
/** Light from behind somebody important. */
export function rays(g: G, w: number, h: number, x: number, y: number, a: string, b: string, n = 14) {
  g.fillStyle = a; g.fillRect(0, 0, w, h); const R = w + h; for (let i = 0; i < n; i++) { const t = (i / n) * 6.2832 + 0.1, u = t + 3.1416 / n; shape(g, b, x, y, x + Math.cos(t) * R, y + Math.sin(t) * R, x + Math.cos(u) * R, y + Math.sin(u) * R); }
}

/** Him, from the chest up, filling a box 100 wide and 110 high whose top left is x, y, at `s` to the unit. `wind` blows the cape and hair about, 0 to 1. */
export function strutt(g: G, x: number, y: number, s: number, k: Inks = FULL, pose: Pose = 'profile', mood: Mood = 'proud', wind = 0.5) {
  g.save(); g.translate(x, y); g.scale(s, s);
  if (pose === 'profile') {
    // The cape first, all of it behind him.
    g.fillStyle = k.red === k.back ? k.dark : k.red; g.beginPath(); g.moveTo(52, 92); g.bezierCurveTo(30, 78 - wind * 10, 14, 92 - wind * 22, -14 - wind * 14, 84 - wind * 26); g.bezierCurveTo(-4, 96, -6, 104, -18, 112); g.lineTo(60, 112); g.fill();
    shape(g, k.cloth, 14, 112, 20, 96, 36, 88, 62, 88, 80, 95, 90, 112);
    shape(g, k.trim, 14, 112, 20, 95, 36, 87, 41, 90, 27, 97, 21, 112); for (let i = 0; i < 6; i++) stroke(g, k.shade, 0.7, 17 + i * 2.4, 111, 22 + i * 2.6, 98 - i * 1.3);
    g.translate(48, 74); g.rotate(mood === 'lost' ? 0.2 : -0.2); g.translate(-48, -74);
    shape(g, k.skin, 38, 60, 66, 70, 62, 94, 34, 92); shape(g, k.shade, 50, 76, 66, 78, 62, 94, 44, 92);
    shape(g, k.dark, 32, 83, 64, 87, 65, 97, 30, 96); shape(g, k.trim, 32, 84.5, 64, 88.5, 64, 90, 32, 86);
    // The face, and then the chin, which is a separate matter.
    g.fillStyle = k.skin; g.beginPath(); g.moveTo(36, 30); g.lineTo(68, 30); g.lineTo(68.5, 37); g.quadraticCurveTo(69, 40, 72, 43); g.quadraticCurveTo(79, 48, 77, 50.5); g.quadraticCurveTo(73, 52, 70.5, 51.5);
    g.quadraticCurveTo(71, 53.5, 72.4, 54.6); g.lineTo(70, 57); g.lineTo(72, 59.4); g.quadraticCurveTo(70, 62, 71, 64); g.quadraticCurveTo(88, 61, 91, 70); g.quadraticCurveTo(92, 81, 82, 83); g.quadraticCurveTo(64, 84, 50, 77); g.quadraticCurveTo(40, 71, 37, 58); g.fill();
    g.fillStyle = k.shade; g.beginPath(); g.moveTo(43, 60); g.quadraticCurveTo(52, 74, 68, 78); g.quadraticCurveTo(80, 80, 90.6, 73); g.quadraticCurveTo(91, 81, 82, 83); g.quadraticCurveTo(64, 84, 50, 77); g.quadraticCurveTo(42, 71, 40, 60); g.fill();
    stroke(g, k.shade, 1.2, 84.5, 68, 86, 71.5, 85, 75);
    // Ear, hair swept back as if by something large and electric.
    disc(g, k.shade, 43, 48, 4, 6); disc(g, k.skin, 43.6, 48, 2.6, 4.4);
    g.fillStyle = k.hair; g.beginPath(); g.moveTo(52, 30); g.quadraticCurveTo(48, 40, 45, 41); g.quadraticCurveTo(38, 42, 37, 54); g.quadraticCurveTo(30, 52, 22 - wind * 9, 55 - wind * 12); g.quadraticCurveTo(26, 48, 18 - wind * 12, 46 - wind * 10); g.quadraticCurveTo(26, 42, 20 - wind * 8, 36 - wind * 6); g.lineTo(38, 28); g.fill();
    // Brow, eye and mouth.
    const b = mood === 'cross' ? 3 : mood === 'tender' ? -2 : 0; stroke(g, k.dark, 2.2, 56, 37 - b * 0.4, 62, 35.5, 68.5, 37.5 + b * 0.6); stroke(g, k.dark, 1.6, 59, 42, 66.5, 41); disc(g, k.dark, 64.5, 42.4, 1.5, mood === 'lost' ? 2.2 : 1.3); stroke(g, k.shade, 1, 59, 45, 65, 45.4);
    stroke(g, k.dark, 1.5, ...(mood === 'cross' ? [60, 60, 65, 57, 70.6, 57] : mood === 'lost' ? [62, 59, 66, 57.4, 71, 58.4] : [60, 54.5, 65, 57.4, 71, 57])); stroke(g, k.shade, 1, 56, 50, 58, 57);
    // The hat. It has been taken in twice, and let out four times.
    shape(g, k.dark, 27, 31, 24, 12, 36, 2, 66, -10, 74, -4, 70, 27, 50, 32); shape(g, k.cloth === k.dark ? k.red : k.cloth, 27, 12, 37, 4, 66, -7.5, 71.5, -3.5, 69.5, 15, 48, 21, 28, 20); shape(g, k.trim, 27, 24, 49, 26.5, 70, 21, 69.8, 24, 49, 30, 27.4, 27.6);
    shape(g, k.dark, 48, 30, 70, 23.6, 86, 30, 85, 33.4, 68, 32, 50, 34); mark(g, 62, 7, 7, k.dark, k.trim);
  } else {
    const red = k.red === k.back ? k.dark : k.red;
    g.fillStyle = red; g.beginPath(); g.moveTo(26, 88); g.bezierCurveTo(4 - wind * 10, 80 - wind * 18, -8, 96, -22 - wind * 8, 88 - wind * 26); g.lineTo(-16, 112); g.lineTo(116, 112); g.lineTo(112 + wind * 6, 96); g.bezierCurveTo(100, 92, 90, 88, 74, 88); g.fill();
    shape(g, k.cloth, 6, 112, 11, 93, 36, 85, 64, 85, 89, 93, 94, 112); shape(g, k.shade, 48.6, 90, 51.4, 90, 51.4, 112, 48.6, 112);
    for (const e of [-1, 1]) { shape(g, k.trim, 50 + e * 46, 100, 50 + e * 40, 91, 50 + e * 22, 87, 50 + e * 20, 91, 50 + e * 36, 97); for (let i = 0; i < 7; i++) stroke(g, k.trim, 1.2, 50 + e * (45 - i * 2.4), 98 - i * 0.8, 50 + e * (47 - i * 2.4), 106 - i * 0.6); }
    // Medals, for things like posture.
    for (let i = 0; i < 9; i++) { const mx = 60 + (i % 3) * 6.2, my = 97 + Math.floor(i / 3) * 5; shape(g, i % 2 ? red : k.dark, mx, my, mx + 5, my, mx + 5, my + 2, mx, my + 2); disc(g, k.trim, mx + 2.5, my + 3.4, 1.3); }
    shape(g, k.skin, 38, 70, 62, 70, 63, 90, 37, 90); shape(g, k.dark, 35, 84, 65, 84, 67, 93, 50, 97, 33, 93); shape(g, k.trim, 35, 86, 50, 89, 65, 86, 65, 87.6, 50, 90.8, 35, 87.6);
    // A face that gets wider all the way down.
    for (const e of [-1, 1]) { disc(g, k.shade, 50 + e * 21, 49, 3.6, 6); disc(g, k.skin, 50 + e * 20.6, 49, 2.4, 4.6); }
    const drop = mood === 'lost' ? -3 : 0; g.fillStyle = k.skin; g.beginPath(); g.moveTo(31, 26); g.lineTo(69, 26); g.lineTo(70, 54); g.quadraticCurveTo(74, 66, 71, 77 + drop); g.quadraticCurveTo(66, 88 + drop, 50, 88 + drop); g.quadraticCurveTo(34, 88 + drop, 29, 77 + drop); g.quadraticCurveTo(26, 66, 30, 54); g.fill();
    g.fillStyle = k.shade; g.beginPath(); g.moveTo(71, 60); g.quadraticCurveTo(73, 68, 71, 77 + drop); g.quadraticCurveTo(66, 88 + drop, 50, 88 + drop); g.quadraticCurveTo(34, 88 + drop, 29, 77 + drop); g.quadraticCurveTo(36, 82 + drop, 50, 82 + drop); g.quadraticCurveTo(64, 82 + drop, 66, 62); g.fill();
    stroke(g, k.shade, 1.6, 50, 73 + drop, 49.4, 78 + drop, 50, 81 + drop);
    for (const e of [-1, 1]) {
      g.fillStyle = k.hair; g.beginPath(); g.moveTo(50 + e * 19, 26); g.lineTo(50 + e * 19.6, 46); g.quadraticCurveTo(50 + e * 24, 44, 50 + e * (26 + wind * 5), 36); g.quadraticCurveTo(50 + e * 24, 30, 50 + e * (27 + wind * 4), 25); g.fill();
      const b = mood === 'cross' ? 3 : mood === 'tender' ? -2.6 : mood === 'lost' ? -4 : 0.5; stroke(g, k.dark, 2.4, 50 + e * 5, 38 + b * 0.7, 50 + e * 10, 35.6, 50 + e * 16.5, 37.4 - b * 0.7);
      disc(g, k.cloth === k.dark ? k.skin : '#fff', 50 + e * 10.5, 43.4, 4.2, mood === 'lost' ? 3 : 1.9); disc(g, k.dark, 50 + e * 10.5 + (mood === 'lost' ? 1 : 0), 43.8, 1.6, mood === 'lost' ? 1.6 : 1.8); stroke(g, k.dark, 1.5, 50 + e * 6, 42.6, 50 + e * 11, mood === 'lost' ? 40 : 41.4, 50 + e * 15.4, 43); stroke(g, k.shade, 0.9, 50 + e * 7, 47.4, 50 + e * 14, 47);
      stroke(g, k.shade, 1, 50 + e * 9, 56, 50 + e * 12.4, 63);
    }
    stroke(g, k.shade, 1.5, 48.4, 42, 46.6, 53, 50, 55, 53.4, 53); shape(g, k.shade, 47, 53.6, 50, 56, 53, 53.6, 50, 55);
    if (mood === 'cross') { shape(g, k.dark, 42, 62, 58, 62, 60, 69, 40, 69); shape(g, '#fff', 43, 62.6, 57, 62.6, 57, 64.4, 43, 64.4); } else stroke(g, k.dark, 1.7, ...(mood === 'lost' ? [42, 67, 47, 64.4, 53, 64.6, 58, 68] : mood === 'tender' ? [42, 63, 46, 65.6, 54, 65.6, 58, 63] : [42, 64.6, 50, 65.4, 57, 64, 60, 61.4])); stroke(g, k.shade, 1.1, 45, 70, 55, 70);
    shape(g, k.dark, 27, 29, 14, 6, 26, -4, 50, -10, 74, -4, 86, 6, 73, 29); shape(g, k.cloth === k.dark ? k.red : k.cloth, 17.5, 6.5, 27, -1.6, 50, -7.4, 73, -1.6, 82.5, 6.5, 74, 17, 26, 17); shape(g, k.trim, 26, 19.6, 74, 19.6, 73.2, 23.6, 26.8, 23.6);
    g.fillStyle = k.dark; g.beginPath(); g.moveTo(26, 26); g.quadraticCurveTo(50, 22, 74, 26); g.lineTo(77, 32); g.quadraticCurveTo(50, 40, 23, 32); g.fill(); stroke(g, k.trim, 0.8, 25, 31.6, 38, 35, 50, 35.8, 62, 35, 75, 31.6); mark(g, 50, 5.6, 9, k.dark, k.trim);
  }
  g.restore();
}

/** What goes on walls. Five sheets, each `w` by `h`. */
export const BILLS = 5;
export function bill(g: G, n: number, w: number, h: number, k: Inks = PAPER, font = '"Barlow Semi Condensed", "Arial Narrow", "Liberation Sans Narrow", sans-serif') {
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.fillStyle = k.back; g.fillRect(0, 0, w, h);
  const words = (t: string, y: number, px: number, c = k.trim) => { g.font = `700 ${px}px ${font}`; g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, y, w * 0.92); }, u = w / 100;
  if (n === 0) { strutt(g, w * 0.04, h * 0.17, u * 0.92, k, 'profile', 'proud', 0.6); g.fillStyle = k.dark; g.fillRect(0, h * 0.84, w, h * 0.16); words('CHINS UP', h * 0.925, h * 0.125); }
  else if (n === 1) { g.fillStyle = k.dark; g.fillRect(0, 0, w, h); strutt(g, w * 0.1, h * 0.14, u * 0.8, { ...k, back: k.dark, red: k.back }, 'front'); g.fillStyle = k.back; g.fillRect(0, h * 0.82, w, h * 0.18); words('HE NOTICED', h * 0.915, h * 0.12); }
  else if (n === 2) { mark(g, w / 2, h * 0.42, w * 0.42, k.back, k.trim); words('STRAIGHT', h * 0.9, h * 0.13); }
  else if (n === 3) {
    // Everybody, all looking the same way, which is up.
    for (let r = 0; r < 4; r++) for (let i = 0; i < 4 + r; i++) { const s = 0.12 + r * 0.05, X = w * ((i + 0.5 + (r & 1) * 0.2) / (4 + r)) - 50 * u * s * 2.2, Y = h * (0.04 + r * 0.17); strutt(g, X, Y, u * s * 2.2, k, 'profile', 'proud', 0); } g.fillStyle = k.dark; g.fillRect(0, h * 0.84, w, h * 0.16); words('ALL OF US', h * 0.925, h * 0.125);
  } else { g.fillStyle = k.trim; g.fillRect(0, 0, w, h); shape(g, k.back, 0, h * 0.7, w * 0.5, h * 0.12, w, h * 0.7, w, h * 0.9, w * 0.5, h * 0.36, 0, h * 0.9); shape(g, k.dark, 0, h * 0.42, w * 0.5, -h * 0.14, w, h * 0.42, w, h * 0.54, w * 0.5, 0, 0, h * 0.54); g.fillStyle = k.dark; g.fillRect(0, h * 0.84, w, h * 0.16); words('ENLIST', h * 0.925, h * 0.125); }
  g.restore();
}
