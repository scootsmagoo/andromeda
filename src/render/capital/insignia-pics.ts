import * as THREE from 'three';
import type { KitUniforms } from '../citykit';
import { patchLit, type LitUniforms } from '../lit';
import { FULL, PAPER, bill, mark, rays, strutt, type Inks } from '../strutt';

type G = CanvasRenderingContext2D;
const SANS = '"Barlow Semi Condensed", "Arial Narrow", "Liberation Sans Narrow", sans-serif';
/** What a picture is: paper in a frame, what is on a great screen, or carved stone. */
export const PIC = { paper: 0, screen: 1, stone: 2 } as const;
/** What can be on a screen. The first is his, and it is always the same programme everywhere. */
export const SHOW = { his: 0, takes: 1, real: 2, fish: 3 } as const;
export const COLS = 4, ROWS = 3;

/** Paper: four sheets as printed, the same four once somebody has been at them with a pencil, and four of people's own. */
function* paper(c: HTMLCanvasElement): Generator<void> {
  const g = c.getContext('2d')!, w = c.width / COLS, h = c.height / ROWS, N = [0, 1, 2, 4]; g.fillStyle = '#cfc4a8'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 8; i++) { g.save(); g.translate((i % 4) * w, i < 4 ? 0 : h); bill(g, N[i % 4]!, w, h, PAPER, SANS); if (i >= 4) scribble(g, i % 4, w, h); g.restore(); yield; }
  for (let i = 0; i < 4; i++) { g.save(); g.translate(i * w, h * 2); g.beginPath(); g.rect(0, 0, w, h); g.clip(); childs(g, i, w, h); g.restore(); yield; }
}
const pen = (g: G, c: string, lw: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); };
const curl = (g: G, c: string, lw: number, x: number, y: number, s: number, e: number) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + e * s * 0.5, y - s * 0.25, x + e * s * 0.9, y + s * 0.3, x + e * s * 1.25, y - s * 0.35); g.stroke(); };
function scribble(g: G, i: number, w: number, h: number) {
  const k = '#1a2a6a', u = w / 100;
  if (i === 0) { for (const e of [-1, 1]) curl(g, k, u * 3.4, w * 0.66, h * 0.585, w * 0.16, e); g.strokeStyle = k; g.lineWidth = u * 2; g.beginPath(); g.arc(w * 0.615, h * 0.475, u * 7, 0, 6.3); g.moveTo(w * 0.55, h * 0.47); g.lineTo(w * 0.42, h * 0.49); g.stroke(); for (let j = 0; j < 7; j++) pen(g, k, u * 1.4, w * (0.66 + j * 0.022), h * 0.665, w * (0.67 + j * 0.026), h * (0.73 + (j % 2) * 0.02)); }
  else if (i === 1) { for (const e of [-1, 1]) { curl(g, '#e8dcc0', u * 3.4, w * 0.5, h * 0.53, w * 0.15, e); g.strokeStyle = '#e8dcc0'; g.lineWidth = u * 2; g.beginPath(); g.arc(w * (0.5 + e * 0.088), h * 0.405, u * 7, 0, 6.3); g.stroke(); } pen(g, '#e8dcc0', u * 1.8, w * 0.47, h * 0.4, w * 0.53, h * 0.4); for (const e of [-1, 1]) pen(g, '#e8dcc0', u * 3, w * (0.5 + e * 0.14), h * 0.16, w * (0.5 + e * 0.22), h * 0.06, w * (0.5 + e * 0.05), h * 0.12); }
  else if (i === 2) { pen(g, '#f2ead6', u * 3, w * 0.1, h * 0.9, w * 0.35, h * 0.86, w * 0.52, h * 0.95, w * 0.7, h * 0.85, w * 0.92, h * 0.93); for (const e of [-1, 1]) { g.fillStyle = '#f2ead6'; g.beginPath(); g.arc(w * (0.5 + e * 0.1), h * 0.34, u * 5, 0, 6.3); g.fill(); g.fillStyle = '#141012'; g.beginPath(); g.arc(w * (0.5 + e * 0.1) + u * 1.6, h * 0.345, u * 2, 0, 6.3); g.fill(); } for (const e of [-1, 1]) curl(g, '#f2ead6', u * 3, w * 0.5, h * 0.43, w * 0.17, e); }
  else { pen(g, k, u * 3, w * 0.12, h * 0.78, w * 0.3, h * 0.6, w * 0.46, h * 0.66, w * 0.58, h * 0.4, w * 0.8, h * 0.34, w * 0.88, h * 0.12); pen(g, k, u * 3, w * 0.88, h * 0.12, w * 0.74, h * 0.16); pen(g, k, u * 3, w * 0.88, h * 0.12, w * 0.92, h * 0.24); for (let j = 0; j < 6; j++) pen(g, k, u * 1.5, w * (0.2 + j * 0.11), h * (0.69 - j * 0.075), w * (0.23 + j * 0.11), h * (0.73 - j * 0.075)); }
}
/** What goes up in the frame once nobody is paid to keep him in it. */
function childs(g: G, i: number, w: number, h: number) {
  const u = w / 100, P = ['#f0e6cf', '#dfe8e6', '#f2dcc8', '#e6e2f0'][i]!, c = ['#c2452d', '#22706a', '#d79a2b', '#35407e', '#7a3d6b']; g.fillStyle = P; g.fillRect(0, 0, w, h);
  if (i === 0) { for (let k = 0; k < 9; k++) { const x = w * (0.1 + (k % 3) * 0.3), y = h * (0.1 + Math.floor(k / 3) * 0.29), a = (k * 13 % 7 - 3) * 0.06; g.save(); g.translate(x + w * 0.1, y + h * 0.1); g.rotate(a); g.fillStyle = c[k % 5]!; g.fillRect(-w * 0.1, -h * 0.06, w * 0.2, h * 0.17); g.beginPath(); g.moveTo(-w * 0.13, -h * 0.05); g.lineTo(0, -h * 0.14); g.lineTo(w * 0.13, -h * 0.05); g.fill(); g.fillStyle = P; g.fillRect(-w * 0.03, h * 0.02, w * 0.06, h * 0.09); g.fillRect(-w * 0.075, -h * 0.03, w * 0.04, h * 0.03); g.restore(); } }
  else if (i === 1) { for (let k = 0; k < 7; k++) { const x = w * (0.2 + ((k * 37) % 60) / 100), y = h * (0.12 + k * 0.12), s = w * (0.09 + (k % 3) * 0.035), e = k % 2 ? 1 : -1; g.fillStyle = c[(k + 1) % 5]!; g.beginPath(); g.ellipse(x, y, s * 1.3, s * 0.7, 0, 0, 6.3); g.fill(); g.beginPath(); g.moveTo(x - e * s, y); g.lineTo(x - e * s * 2, y - s * 0.7); g.lineTo(x - e * s * 2, y + s * 0.7); g.fill(); g.fillStyle = P; g.beginPath(); g.arc(x + e * s * 0.7, y - s * 0.15, s * 0.17, 0, 6.3); g.fill(); } }
  else if (i === 2) { g.strokeStyle = c[2]!; g.fillStyle = c[2]!; g.beginPath(); g.arc(w * 0.5, h * 0.36, w * 0.2, 0, 6.3); g.fill(); for (let k = 0; k < 14; k++) { const a = k * 0.449; pen(g, c[k % 2 ? 0 : 2]!, u * 3.4, w * 0.5 + Math.cos(a) * w * 0.25, h * 0.36 + Math.sin(a) * w * 0.25, w * 0.5 + Math.cos(a) * w * (0.35 + (k % 3) * 0.04), h * 0.36 + Math.sin(a) * w * (0.35 + (k % 3) * 0.04)); } for (let k = 0; k < 6; k++) { const x = w * (0.12 + k * 0.15), y = h * (0.86 - (k % 2) * 0.03); g.fillStyle = c[(k + 2) % 5]!; g.beginPath(); g.arc(x, y - h * 0.13, u * 4.4, 0, 6.3); g.fill(); pen(g, c[(k + 2) % 5]!, u * 2.6, x, y - h * 0.1, x, y); pen(g, c[(k + 2) % 5]!, u * 2.2, x - w * 0.075, y - h * 0.075, x, y - h * 0.06, x + w * 0.075, y - h * 0.075); pen(g, c[(k + 2) % 5]!, u * 2.2, x - u * 4, y + h * 0.06, x, y, x + u * 4, y + h * 0.06); } }
  else { for (let k = 0; k < 5; k++) { const x = w * (0.18 + ((k * 29) % 64) / 100), y = h * (0.16 + k * 0.17); for (let j = 0; j < 6; j++) { const a = j * 1.047 + k; g.fillStyle = c[k]!; g.beginPath(); g.ellipse(x + Math.cos(a) * u * 8, y + Math.sin(a) * u * 8, u * 6.4, u * 4, a, 0, 6.3); g.fill(); } g.fillStyle = c[(k + 2) % 5]!; g.beginPath(); g.arc(x, y, u * 4.5, 0, 6.3); g.fill(); pen(g, c[1]!, u * 1.8, x, y + u * 12, x + u * 3, y + u * 24); } }
}

/** Two long stones: him, going somewhere, before a great many people all the same height; and the straightening of the crooked street. As slopes, for the light to find. */
const STONE: Inks = { back: '#2c2c2c', skin: '#c4c4c4', shade: '#8c8c8c', hair: '#dcdcdc', cloth: '#b4b4b4', trim: '#f0f0f0', dark: '#6a6a6a', red: '#7c7c7c' };
function* stone(W: number, H: number): Generator<void, Uint8Array<ArrayBuffer>> {
  const c = document.createElement('canvas'); c.width = W; c.height = H * 2; const g = c.getContext('2d', { willReadFrequently: true })!; g.fillStyle = '#242424'; g.fillRect(0, 0, W, H * 2);
  for (const n of [0, 1]) {
    g.save(); g.translate(0, n * H); g.beginPath(); g.rect(0, 0, W, H); g.clip();
    // Slats: what he sold, before.
    for (let y = 0; y < H; y += H / 13) { const q = g.createLinearGradient(0, y, 0, y + H / 13); q.addColorStop(0, '#161616'); q.addColorStop(0.9, '#3a3a3a'); q.addColorStop(1, '#161616'); g.fillStyle = q; g.fillRect(0, y, W, H / 13); }
    if (n === 0) {
      for (let r = 0; r < 3; r++) for (let i = 0; i < 11 + r; i++) { const s = H * (0.0036 + r * 0.0007), x = ((i + (r & 1) * 0.5) / (11 + r)) * W; if (Math.abs(x + s * 50 - W * 0.5) < W * 0.2 - r * 20) continue; const v = 70 + r * 22; g.fillStyle = `rgb(${v},${v},${v})`; const y = H * (0.34 + r * 0.15); g.beginPath(); g.arc(x + s * 50, y + s * 18, s * 15, 0, 6.3); g.fill(); g.fillStyle = `rgb(${v - 14},${v - 14},${v - 14})`; g.beginPath(); g.moveTo(x + s * 16, H); g.lineTo(x + s * 22, y + s * 42); g.lineTo(x + s * 78, y + s * 42); g.lineTo(x + s * 84, H); g.fill(); g.fillStyle = `rgb(${v + 12},${v + 12},${v + 12})`; g.fillRect(x + s * 86, y - s * 30, s * 7, H); }
      strutt(g, W * 0.5 - H * 0.47, H * 0.1, H * 0.0094, STONE, 'profile', 'proud', 0.9);
    } else {
      for (let i = 0; i < 18; i++) { const t = i / 17, x = t * W, lean = t < 0.42 ? (((i * 7) % 5) - 2) * 0.13 : 0, hh = H * (t < 0.42 ? 0.34 + ((i * 5) % 7) * 0.05 : 0.78); g.save(); g.translate(x, H); g.rotate(lean); const v = t < 0.42 ? 78 + ((i * 3) % 4) * 12 : 96; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(-W * 0.022, -hh, W * 0.044, hh); g.fillStyle = `rgb(${v - 30},${v - 30},${v - 30})`; for (let k = 0; k < 9; k++) if (hh - H * 0.05 - k * H * 0.08 > 0) g.fillRect(-W * 0.012, -hh + H * 0.05 + k * H * 0.08, W * 0.024, H * 0.035); g.restore(); }
      strutt(g, W * 0.43 - H * 0.47, H * 0.1, H * 0.0094, STONE, 'profile', 'cross', 0.9); g.fillStyle = '#d8d8d8'; g.fillRect(W * 0.43 + H * 0.5, H * 0.06, H * 0.05, H * 0.94); g.fillStyle = '#909090'; for (let k = 0; k < 22; k++) g.fillRect(W * 0.43 + H * 0.5, H * (0.1 + k * 0.042), H * (k % 5 ? 0.018 : 0.032), H * 0.007);
    }
    g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, W, H * 0.035); g.fillRect(0, H * 0.965, W, H * 0.035); g.fillRect(0, 0, H * 0.035, H); g.fillRect(W - H * 0.035, 0, H * 0.035, H); g.restore(); yield;
  }
  const d = g.getImageData(0, 0, W, H * 2).data, n = W * H * 2, a = new Float32Array(n), b = new Float32Array(n), out = new Uint8Array(n * 4); for (let i = 0; i < n; i++) a[i] = d[i * 4]! / 255; yield;
  for (let k = 0; k < 3; k++) for (const [s, t, e] of [[a, b, 1], [b, a, W]] as const) { for (let i = 0; i < n; i++) t[i] = (s[Math.max(0, i - e)]! + 2 * s[i]! + s[Math.min(n - 1, i + e)]!) * 0.25; yield; }
  for (let i = 0; i < n; i++) { const x = i % W, l = a[i - (x ? 1 : 0)]!, r = a[i + (x < W - 1 ? 1 : 0)]!, u = a[Math.max(0, i - W)]!, v = a[Math.min(n - 1, i + W)]!; out[i * 4] = Math.max(0, Math.min(255, 127.5 + (l - r) * 420)); out[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + (v - u) * 420)); out[i * 4 + 2] = a[i]! * 255; out[i * 4 + 3] = 255; if ((i & 65535) === 65535) yield; }
  c.width = c.height = 1; return out;
}

// ---- What is on

const say = (g: G, t: string, x: number, y: number, px: number, c: string, align: CanvasTextAlign = 'left', most = 1e4, weight = 700) => { g.font = `${weight} ${px}px ${SANS}`; g.fillStyle = c; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(t, x, y, most); };
/** Lines of a sentence that fit a width. */
function wrap(g: G, t: string, x: number, y: number, px: number, c: string, width: number, most = 4): number { g.font = `600 ${px}px ${SANS}`; let l = '', n = 0; for (const w of t.split(' ')) { const q = l ? `${l} ${w}` : w; if (g.measureText(q).width > width && l) { say(g, l, x, y + n * px * 1.15, px, c, 'left', width, 600); l = w; if (++n >= most) return n; } else l = q; } if (l) { say(g, l, x, y + n * px * 1.15, px, c, 'left', width, 600); n++; } return n; }
const RED = '#a30f1c', CREAM = '#f3e7cd', BLACK = '#0d0b0e';
/** His channel. Everything on it is live, including the repeats. */
function his(g: G, w: number, h: number, t: number, news: readonly string[]) {
  const part = Math.floor(t / 9) % 5, s = t % 9, u = w / 100, blink = Math.floor(t * 1.6) % 2 === 0;
  if (part === 0 || part === 3) {
    rays(g, w, h, w * 0.5, h * 0.5, '#5c0a14', '#7d0d18', 16); const talk = Math.sin(t * 9) * Math.sin(t * 2.3); strutt(g, w * 0.03 + Math.sin(t * 0.7) * u, h * 0.2 + talk * u * 0.5, u * 0.98, FULL, part ? 'front' : 'profile', s > 6.2 && part ? 'tender' : talk > 0.55 ? 'cross' : 'proud', 0.5 + 0.35 * Math.sin(t * 1.7));
    g.fillStyle = BLACK; g.fillRect(0, h * 0.84, w, h * 0.16); g.fillStyle = CREAM; g.fillRect(0, h * 0.84, w, u * 0.8); say(g, 'Paramount Cassius Strutt', w * 0.05, h * 0.893, u * 8.4, CREAM, 'left', w * 0.9); say(g, part ? 'On posture' : 'To all of you, at once', w * 0.05, h * 0.955, u * 6, '#c79a3c', 'left', w * 0.9, 500);
    if (blink) { g.fillStyle = '#ff3326'; g.beginPath(); g.arc(w * 0.08, h * 0.055, u * 2.2, 0, 6.3); g.fill(); } say(g, 'Live', w * 0.12, h * 0.057, u * 6.4, CREAM);
  } else if (part === 1) {
    g.fillStyle = '#16131a'; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, h * 0.12); mark(g, w * 0.1, h * 0.06, u * 6, BLACK, CREAM); say(g, 'StrictlyFans', w * 0.2, h * 0.063, u * 9.5, CREAM);
    g.save(); g.beginPath(); g.rect(w * 0.06, h * 0.15, w * 0.88, h * 0.56); g.clip(); rays(g, w, h, w * 0.5, h * 0.45, '#b9862c', '#d6a445', 18); strutt(g, w * 0.13, h * 0.2, u * 0.74, FULL, 'front', s > 5 ? 'tender' : 'proud', 0.3 + 0.2 * Math.sin(t * 2)); g.restore();
    const likes = 41_000_000 + Math.floor(t * 731); say(g, '♥', w * 0.07, h * 0.755, u * 10, '#ff3b4a'); say(g, likes.toLocaleString('en'), w * 0.19, h * 0.757, u * 8, CREAM); say(g, 'This morning’s posture.', w * 0.07, h * 0.83, u * 7, CREAM, 'left', w * 0.86, 500); say(g, 'Members may see the other side of it.', w * 0.07, h * 0.89, u * 5.6, '#a39a8c', 'left', w * 0.86, 500);
  } else if (part === 2) {
    g.fillStyle = CREAM; g.fillRect(0, 0, w, h); g.fillStyle = BLACK; g.fillRect(0, 0, w, h * 0.14); say(g, 'The weather', w * 0.06, h * 0.072, u * 10, CREAM);
    ['Today', 'Tomorrow', 'The day after', 'Every day after'].forEach((d, i) => { const y = h * (0.235 + i * 0.145); if (s < i * 0.7) return; say(g, d, w * 0.06, y, u * 7.4, BLACK, 'left', w * 0.46, 600); g.fillStyle = RED; g.beginPath(); g.arc(w * 0.66, y, u * 5, 0, 6.3); g.fill(); for (let k = 0; k < 8; k++) { const a = k * 0.785; pen(g, RED, u * 1.3, w * 0.66 + Math.cos(a) * u * 7, y + Math.sin(a) * u * 7, w * 0.66 + Math.cos(a) * u * 9.4, y + Math.sin(a) * u * 9.4); } say(g, '21°', w * 0.94, y, u * 10, BLACK, 'right'); g.fillStyle = '#c9bb9a'; g.fillRect(w * 0.06, y + h * 0.07, w * 0.88, 1.5); });
    g.fillStyle = RED; g.fillRect(0, h * 0.84, w, h * 0.16); say(g, 'Rain has been spoken to.', w * 0.06, h * 0.922, u * 7.6, CREAM, 'left', w * 0.88);
  } else {
    g.fillStyle = BLACK; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.fillRect(0, 0, w, h * 0.15); say(g, 'What did not happen', w * 0.06, h * 0.078, u * 9, CREAM, 'left', w * 0.88); let y = h * 0.24; const all = news.length ? news : ['Nobody is unhappy', 'There is no queue at the Water Office', 'The city has room for everybody in it'];
    for (const [i, n] of all.slice(0, 4).entries()) { if (s < i * 1.1) break; g.fillStyle = RED; g.fillRect(w * 0.06, y - u * 2.6, u * 2, u * 5.2); y += wrap(g, n, w * 0.12, y, u * 7.2, CREAM, w * 0.82, 3) * u * 8.3 + h * 0.05; }
  }
  // Every so often everything is the mark, to be on the safe side.
  if (s < 0.5) { const k = 1 - s / 0.5; g.save(); g.globalAlpha = Math.min(1, k * 2); g.fillStyle = RED; g.fillRect(0, 0, w, h); mark(g, w / 2, h / 2, w * (0.3 + 0.3 * k), BLACK, CREAM); g.restore(); }
}
/** What was cut. */
function takes(g: G, w: number, h: number, t: number) {
  const n = Math.floor(t / 6), s = t % 6, u = w / 100, k = n % 4; g.fillStyle = '#23303a'; g.fillRect(0, 0, w, h); g.fillStyle = '#1a242c'; g.fillRect(0, h * 0.7, w, h * 0.3);
  if (s < 0.9) { g.fillStyle = '#e9e5da'; g.fillRect(w * 0.14, h * 0.34, w * 0.72, h * 0.34); g.fillStyle = BLACK; for (let i = 0; i < 6; i++) { g.save(); g.beginPath(); g.rect(w * 0.14, h * 0.27, w * 0.72, h * 0.07); g.clip(); g.translate(w * (0.14 + i * 0.14), h * 0.27); g.transform(1, 0, -0.6, 1, 0, 0); g.fillRect(0, 0, w * 0.07, h * 0.07); g.restore(); } say(g, `Take ${14 + ((n * 7) % 60)}`, w * 0.5, h * 0.51, u * 15, BLACK, 'center'); return; }
  const wob = Math.sin(t * 14) * u, lost = s > 2.6;
  if (k === 0) { strutt(g, w * 0.02 + (lost ? wob * 0.4 : 0), h * 0.22, u * 0.96, FULL, 'front', lost ? 'lost' : 'proud', 0.2); if (lost) { const y = h * (0.05 + Math.min(1, (s - 2.6) * 1.6) * 0.33); g.save(); g.translate(w * 0.5, y); g.rotate((s - 2.6) * 1.1); g.fillStyle = '#d9a441'; g.fillRect(-u * 15, -u * 4, u * 30, u * 3); g.fillStyle = '#5c8a3a'; g.fillRect(-u * 16, -u, u * 32, u * 2); g.fillStyle = '#d9a441'; g.fillRect(-u * 15, u, u * 30, u * 3.4); g.restore(); } }
  else if (k === 1) { strutt(g, w * 0.02, h * 0.22, u * 0.96, FULL, 'profile', lost ? 'cross' : 'proud', lost ? 1 + Math.sin(t * 9) * 0.3 : 0.4); if (lost) { g.save(); g.translate(w * (0.35 - (s - 2.6) * 0.3), h * (0.2 - Math.sin((s - 2.6) * 1.4) * 0.16)); g.rotate((s - 2.6) * -3); g.fillStyle = CREAM; g.fillRect(-u * 20, -u * 7, u * 40, u * 12); g.fillStyle = BLACK; g.fillRect(-u * 24, u * 4, u * 50, u * 4); g.restore(); } }
  else if (k === 2) { g.save(); if (lost) { g.translate(w / 2, h * 0.7); g.rotate(Math.min(1.5, (s - 2.6) ** 2 * 1.1)); g.translate(-w / 2, -h * 0.7); } strutt(g, w * 0.02, h * 0.22, u * 0.96, FULL, 'front', lost ? 'lost' : 'tender', 0.3); g.restore(); }
  else { strutt(g, w * 0.02 + wob * (lost ? 0.5 : 0), h * 0.22, u * 0.96, FULL, 'front', lost ? 'cross' : 'tender', 0.4); if (lost) { const x = w * (0.5 + 0.09 * Math.sin(t * 2.1)), y = h * (0.44 + 0.03 * Math.sin(t * 5)); g.fillStyle = BLACK; g.beginPath(); g.arc(x, y, u * 2, 0, 6.3); g.fill(); g.fillStyle = 'rgba(220,230,240,0.7)'; for (const e of [-1, 1]) { g.beginPath(); g.ellipse(x + e * u * 2.4, y - u * 1.6, u * 2.6, u * (0.5 + 1.2 * Math.abs(Math.sin(t * 40))), e * 0.5, 0, 6.3); g.fill(); } } }
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = u; for (const [x, y, a, b] of [[0.06, 0.05, 1, 1], [0.94, 0.05, -1, 1], [0.06, 0.95, 1, -1], [0.94, 0.95, -1, -1]] as const) { g.beginPath(); g.moveTo(w * x + a * u * 9, h * y); g.lineTo(w * x, h * y); g.lineTo(w * x, h * y + b * u * 9); g.stroke(); }
}
/** What it is really like, from somebody who has looked out of the window. */
function real(g: G, w: number, h: number, t: number) {
  const u = w / 100, rows = [['Rain after six. Take a coat', '#8fb7c9'], ['Water Office: four hours, one window', '#e0b04a'], ['Bread on Ninth Street until it’s gone', '#e6d9b8'], ['Inspectors at Cross Lane. Walk round', '#e2674e'], ['Lost: one grey cat. Answers to nobody', '#b9a6d6'], ['Dancing tonight, same place', '#8ecb95']] as const; g.fillStyle = '#152028'; g.fillRect(0, 0, w, h); say(g, 'As it is', w * 0.06, h * 0.075, u * 11, '#f3ead6'); const d = Math.floor(t) % 2; say(g, d ? '·' : ' ', w * 0.9, h * 0.07, u * 14, '#8ecb95');
  const o = (t * 0.16) % rows.length; g.save(); g.beginPath(); g.rect(0, h * 0.13, w, h * 0.87); g.clip(); for (let i = 0; i < 8; i++) { const r = rows[(Math.floor(o) + i) % rows.length]!, y = h * (0.21 + (i - (o % 1)) * 0.155); g.fillStyle = r[1]; g.fillRect(w * 0.06, y - h * 0.028, u * 2.4, h * 0.085); wrap(g, r[0], w * 0.12, y, u * 7.6, '#f3ead6', w * 0.82, 2); } g.restore();
}
function fish(g: G, w: number, h: number, t: number) {
  const q = g.createLinearGradient(0, 0, 0, h), u = w / 100; q.addColorStop(0, '#2b9db0'); q.addColorStop(1, '#083348'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(200,245,240,0.07)'; for (let i = 0; i < 5; i++) { const x = w * (0.1 + i * 0.22) + Math.sin(t * 0.3 + i) * u * 9; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + u * 9, 0); g.lineTo(x + u * 26, h); g.lineTo(x - u * 10, h); g.fill(); }
  for (let i = 0; i < 9; i++) { const x = w * (0.05 + i * 0.12); g.strokeStyle = i % 2 ? '#1f6b4f' : '#2f8a55'; g.lineWidth = u * 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, h); for (let k = 1; k < 7; k++) g.lineTo(x + Math.sin(t * 1.1 + i + k * 0.8) * k * u * 0.9, h - k * h * (0.03 + (i % 3) * 0.013)); g.stroke(); }
  const c = ['#f0a13a', '#e6533f', '#f3e3b0', '#7cc4e0', '#e07fa8', '#f2c94c', '#9ad17b'];
  for (let i = 0; i < 9; i++) { const e = i % 2 ? 1 : -1, v = 0.05 + (i % 4) * 0.018, x = ((((e * t * v + i * 0.37) % 1.4) + 1.4) % 1.4) * w - w * 0.2, y = h * (0.14 + i * 0.085) + Math.sin(t * 1.3 + i * 2) * u * 3, s = u * (5 + (i * 5 % 7)), f = Math.sin(t * 8 + i) * 0.35; g.fillStyle = c[i % 7]!; g.beginPath(); g.ellipse(x, y, s * 1.5, s * 0.8, 0, 0, 6.3); g.fill(); g.beginPath(); g.moveTo(x - e * s * 1.2, y); g.lineTo(x - e * s * 2.3, y - s * (0.8 + f)); g.lineTo(x - e * s * 2.3, y + s * (0.8 - f)); g.fill(); g.fillStyle = '#10242c'; g.beginPath(); g.arc(x + e * s * 0.9, y - s * 0.15, s * 0.16, 0, 6.3); g.fill(); }
  g.strokeStyle = 'rgba(230,250,255,0.6)'; g.lineWidth = u * 0.7; for (let i = 0; i < 12; i++) { const y = h * (1 - ((t * (0.07 + (i % 3) * 0.03) + i * 0.13) % 1.1)); g.beginPath(); g.arc(w * (0.15 + (i % 3) * 0.33) + Math.sin(t * 2 + i) * u * 2, y, u * (1 + (i % 3)), 0, 6.3); g.stroke(); }
}
const SHOWS = [his, takes, real, fish] as const;
/** Whoever makes the programme (game/capital/voice) may paint it instead: true if it has. `n` is the channel, as SHOW. */
export const AIR: { paint: ((g: G, w: number, h: number, t: number, n: number) => boolean) | null } = { paint: null };

const FRAG = /* glsl */ `
uniform sampler2D uDetail, uPaper, uLive, uStone; uniform vec3 uCLight; uniform float uClock; uniform vec2 uReach;
varying vec2 vP; varying vec4 vC; varying vec4 vM;
vec3 sAlb, sEmit, sTilt; float sRo, sMe;
float h11(float x) { return fract(sin(x * 127.1) * 43758.5453); }
void pic() {
  float dist = length(vViewPosition), speck = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))); if (speck < smoothstep(uReach.x, uReach.y, dist)) discard;
  vec2 p = vP; int m = int(vC.x + 0.5); vec3 up = normalize(-vViewPosition - uPC); float night = 1.0 - smoothstep(-0.05, 0.12, dot(up, uSunV)); vec3 lamp = mix(vec3(1.0, 0.66, 0.38), uCLight, 0.35) * night; sMe = 0.0; sTilt = vec3(0.0); sEmit = vec3(0.0);
  vec2 g = p * vM.xy; vec3 d = texture2D(uDetail, g * 0.5 + vC.z).rgb;
  if (m == 0) {
    float c = floor(vC.y + 0.5); vec2 q = clamp(p, 0.004, 0.996); sAlb = texture2D(uPaper, vec2((mod(c, 4.0) + q.x) / 4.0, 1.0 - (floor(c / 4.0) + 1.0 - q.y) / 3.0)).rgb * (0.82 + 0.25 * d.r); sRo = 0.35; sEmit = sAlb * (lamp * 0.9 + night * vec3(0.5, 0.36, 0.22));
  } else if (m == 1) {
    float ch = floor(vC.y + 0.5), fl = vM.z, tick = floor(uClock * 9.0), bad = fl > 0.0 ? step(1.0 - fl * 0.55, h11(tick + vC.z * 99.0)) : 0.0; vec2 q = p;
    if (fl > 0.0) { float row = floor(p.y * 26.0); q.x = fract(q.x + (h11(row + tick * 3.0) - 0.5) * 0.35 * fl * step(0.6, h11(row * 1.7 + tick))); q.y = fract(q.y + bad * 0.3 * h11(tick)); }
    vec3 a = texture2D(uLive, vec2((mod(ch, 2.0) + clamp(q.x, 0.003, 0.997)) * 0.5, 1.0 - (floor(ch / 2.0) + 1.0 - clamp(q.y, 0.003, 0.997)) * 0.5)).rgb; a = max(a, 0.0);
    // Close to, it is lamps.
    vec2 n = p * vM.xy * 9.0, f = fract(n) - 0.5, w = fwidth(n); float px = max(w.x, w.y), dots = mix(smoothstep(0.55, 0.2, length(f)) * 1.9, 1.0, smoothstep(0.25, 0.9, px)); float on = vM.w * (bad > 0.5 ? 0.12 : 1.0);
    sAlb = mix(vec3(0.018), a * 0.06, on); sRo = 0.22; sEmit = a * dots * on * mix(1.25, 1.05, night); if (fl > 0.0) sEmit += vec3(0.25, 0.28, 0.33) * bad * h11(floor(p.y * 90.0) + tick) * 0.8;
    if (vM.w < 0.5) { float r = length(p - vec2(0.55, 0.6)), a1 = atan(p.y - 0.6, p.x - 0.551), k = abs(fract(a1 * 1.91 + 0.1 * sin(r * 19.0)) - 0.5); sAlb = vec3(0.012) + 0.25 * smoothstep(0.46, 0.5, k) * smoothstep(0.6, 0.1, r) + 0.1 * step(r, 0.06); }
  } else {
    float n = floor(vC.y + 0.5); vec3 t = texture2D(uStone, vec2(clamp(p.x, 0.002, 0.998), 1.0 - (n + 1.0 - clamp(p.y, 0.004, 0.996)) * 0.5)).rgb; sTilt = vec3((t.xy - 0.498) * 2.0, 0.0); float cut = t.b; sAlb = mix(vec3(0.13, 0.125, 0.115), vec3(0.4, 0.375, 0.33), smoothstep(0.1, 0.8, cut)) * (0.72 + 0.56 * d.r); float gold = smoothstep(0.82, 0.9, cut); sAlb = mix(sAlb, vec3(0.75, 0.48, 0.14), gold); sMe = gold * 0.8; sRo = mix(0.85, 0.32, gold);
    // Lit from under it after dark.
    sEmit = sAlb * lamp * (0.35 + 2.2 * (1.0 - p.y) * (1.0 - p.y)) * clamp(0.7 - sTilt.y * 1.1, 0.15, 1.8);
    if (vM.z > 0.02) { vec2 c = (p - vec2(n < 0.5 ? 0.57 : 0.5, 0.62)) * vec2(vM.x / vM.y, 1.0) * 5.0; vec2 s = vec2(abs(c.x - 0.1), c.y + 0.3); float w = 0.06, k = smoothstep(w, 0.02, abs(s.y - 0.16 * sin(s.x * 4.2) - 0.02)) * step(s.x, 1.1) + smoothstep(w, 0.02, abs(length(c - vec2(0.02, 0.42)) - 0.3)); k = min(k, 1.0) * smoothstep(0.2, 0.45, d.g * 0.6 + d.b * 0.4); sAlb = mix(sAlb, vec3(0.85, 0.82, 0.75), k * 0.9); sEmit += vec3(0.25) * k * night; sMe *= 1.0 - k; }
  }
}`;
export interface Pic { /** Middle of it; faces +z. */ m: THREE.Matrix4; w: number; h: number; kind: number; cell: number; seed: number; /** Flicker, or what has been drawn on stone. */ harm: number; /** 1 is on. */ on: number }
/** Every picture of his, and what has been put up instead: paper, screens and stone in one draw, and the programme, painted as it goes out. */
export class Pics {
  readonly mesh: THREE.InstancedMesh; private mat: THREE.MeshStandardMaterial; private paper: THREE.CanvasTexture; private live: THREE.CanvasTexture; private stone: THREE.DataTexture; private next = 0; private drawn = -1; private gone = false; private turn = 0;
  /** What did not happen, newest first. */ news: readonly string[] = [];
  constructor(lit: LitUniforms, kit: KitUniforms, readonly most: number, near: number, far: number, private lean: boolean) {
    const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.fillStyle = '#0d0b0e'; g.fillRect(0, 0, w, h); return c; }, tex = (c: HTMLCanvasElement, mip: boolean) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; return t; };
    this.paper = tex(canvas(lean ? 512 : 1024, lean ? 512 : 1024), true); this.live = tex(canvas(lean ? 384 : 768, lean ? 512 : 1024), !lean); this.stone = new THREE.DataTexture(new Uint8Array([127, 127, 60, 255]), 1, 1); this.stone.needsUpdate = true;
    const u = { ...kit, uPaper: { value: this.paper }, uLive: { value: this.live }, uStone: { value: this.stone as THREE.Texture }, uReach: { value: new THREE.Vector2(near, far) } }; this.u = u;
    this.mat = patchLit(new THREE.MeshStandardMaterial(), lit, { key: 'prime-pic', uniforms: u, vertPars: 'attribute vec4 aPic; attribute vec4 aMore; varying vec2 vP; varying vec4 vC; varying vec4 vM; varying vec3 vTx; varying vec3 vTy;', vertBegin: 'vP = position.xy * 0.5 + 0.5; vC = aPic; vM = aMore; transformed = vec3(position.xy * aMore.xy * 0.5, 0.0); vTx = normalMatrix * mat3(instanceMatrix) * vec3(1.0, 0.0, 0.0); vTy = normalMatrix * mat3(instanceMatrix) * vec3(0.0, 1.0, 0.0);',
      fragPars: `varying vec3 vTx; varying vec3 vTy;\n${FRAG}`, color: 'pic(); diffuseColor.rgb = sAlb;', rough: 'roughnessFactor = sRo;', normal: 'normal = normalize(normal + normalize(vTx) * sTilt.x + normalize(vTy) * sTilt.y);', emissive: 'totalEmissiveRadiance += sEmit;' });
    const base = this.mat.onBeforeCompile; this.mat.onBeforeCompile = (s, r) => { base.call(this.mat, s, r); s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = sMe;'); };
    const g = new THREE.PlaneGeometry(2, 2); for (const k of ['aPic', 'aMore']) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)); this.mesh = new THREE.InstancedMesh(g, this.mat, most); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.onBeforeRender = this.hand;
  }
  private u: Record<string, THREE.IUniform>;
  /** Prints the paper and cuts the stone, a little at a time. */
  *make(): Generator<void> { for (const q of paper(this.paper.image as HTMLCanvasElement)) { yield q; if (this.gone) return; } this.paper.needsUpdate = true; yield; const W = this.lean ? 512 : 1024, H = this.lean ? 195 : 390, it = stone(W, H); let n = it.next(); while (!n.done) { yield; if (this.gone) return; n = it.next(); } const t = new THREE.DataTexture(n.value, W, H * 2); t.flipY = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; this.stone.dispose(); this.stone = t; this.u.uStone!.value = t; }
  lay(list: readonly Pic[]) { const M = this.mesh, a = M.geometry.attributes.aPic as THREE.BufferAttribute, b = M.geometry.attributes.aMore as THREE.BufferAttribute, n = Math.min(list.length, this.most); for (let i = 0; i < n; i++) { const q = list[i]!; M.setMatrixAt(i, q.m); a.setXYZW(i, q.kind, q.cell, q.seed, 0); b.setXYZW(i, q.w, q.h, q.harm, q.on); } M.count = n; M.visible = n > 0; M.instanceMatrix.needsUpdate = a.needsUpdate = b.needsUpdate = true; }
  /** A sheet for each channel. Only the one just painted goes to the card: all four together, nine times a second, were the longest thing in a street. */ private sheets: THREE.Texture[] = []; private fresh = new Set<number>();
  private hand = (r: THREE.WebGLRenderer) => { if (!this.fresh.size) return; const c = this.live.image as HTMLCanvasElement, w = c.width / 2, h = c.height / 2; for (const n of this.fresh) r.copyTextureToTexture(this.sheets[n]!, this.live, null, new THREE.Vector2((n % 2) * w, (1 - (n >> 1)) * h)); this.fresh.clear(); };
  /** Goes on with the programme: one channel at a time, and only those somebody could see. */
  play(time: number, want: readonly number[], dt: number) {
    if (!want.length || (this.next -= dt) > 0) return; this.next = this.lean ? 0.2 : 0.11; const n = want[this.turn++ % want.length]!, live = this.live.image as HTMLCanvasElement, w = live.width / 2, h = live.height / 2, T = (this.sheets[n] ??= (() => { const c = document.createElement('canvas'); c.width = w; c.height = h; return new THREE.Texture(c); })()), g = (T.image as HTMLCanvasElement).getContext('2d')!;
    g.save(); if (!AIR.paint?.(g, w, h, time % 3600, n)) SHOWS[n]!(g, w, h, time % 3600, this.news); g.restore(); this.fresh.add(n); this.drawn = n;
  }
  get last() { return this.drawn; }
  dispose() { this.gone = true; this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.dispose(); this.mat.dispose(); this.paper.dispose(); this.live.dispose(); this.stone.dispose(); for (const t of [this.paper, this.live, ...this.sheets]) if (t) (t.image as HTMLCanvasElement).width = 1; }
}
