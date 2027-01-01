import * as THREE from 'three';
import { Rng } from '../../core/rng';
import type { Culture } from '../../universe/culture';
import type { Figure } from '../../universe/streets';
import type { Cell } from '../citysigns';

/** What is painted on the walls of one town: seven pictures on one sheet, in the signs' own code: red is the ink, green the second colour, red and green at once black, blue the tone of the ground. */
const S = 1024, T = 1280, W = 512, H = 320, INK = '#ff0080', ORN = '#00ff80', BLACK = '#ffff80', tone = (k: number) => `rgb(0,0,${Math.round(k * 255)})`;
/** Six for anybody, and a seventh for whoever the street has taken to its heart. */
export const MURALS = 6, YOU = 6;
export const muralCell = (i: number): Cell => { const x = (i % 2) * W, y = Math.floor(i / 2) * H; return [(x + 3) / S, 1 - (y + H - 3) / T, (x + W - 3) / S, 1 - (y + 3) / T]; };
type G = CanvasRenderingContext2D;
const disc = (g: G, x: number, y: number, r: number, c: string, sx = 1) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r * sx, r, 0, 0, 6.3); g.fill(); };
const path = (g: G, p: readonly number[], c: string, w = 0) => { g.beginPath(); g.moveTo(p[0]!, p[1]!); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!); if (w) { g.strokeStyle = c; g.lineWidth = w; g.stroke(); } else { g.fillStyle = c; g.fill(); } };

/** Rays, waves or hills behind everything: how a flat wall gets deep. */
function ground(g: G, r: Rng, k: number) {
  g.fillStyle = tone(0.45); g.fillRect(0, 0, W, H);
  if (k === 0) for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283, b = a + 0.12; g.fillStyle = tone(i % 2 ? 0.75 : 0.3); g.beginPath(); g.moveTo(256, 170); g.lineTo(256 + Math.cos(a) * 480, 170 + Math.sin(a) * 480); g.lineTo(256 + Math.cos(b) * 480, 170 + Math.sin(b) * 480); g.fill(); }
  if (k === 1) for (let i = 0; i < 9; i++) { g.fillStyle = tone(0.2 + 0.08 * i); g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 8) g.lineTo(x, 130 + i * 24 + Math.sin(x * 0.03 + i * 1.3) * 14); g.lineTo(W, H); g.fill(); }
  if (k === 2) for (let i = 0; i < 60; i++) { disc(g, r.range(0, W), r.range(0, H * 0.8), r.range(1, 4), i % 3 ? INK : ORN); }
}
const face = (g: G, x: number, y: number, s: number) => {
  disc(g, x, y, 84 * s, INK, 0.78); path(g, [x - 50 * s, y + 60 * s, x - 150 * s, y + 110 * s, x - 190 * s, y + 220 * s, x, y + 230 * s, x + 190 * s, y + 220 * s, x + 150 * s, y + 110 * s, x + 50 * s, y + 60 * s], ORN);
  path(g, [x - 66 * s, y - 20 * s, x - 74 * s, y - 110 * s, x, y - 106 * s, x + 78 * s, y - 108 * s, x + 66 * s, y - 14 * s, x + 30 * s, y - 62 * s, x - 66 * s, y - 20 * s], BLACK);
  for (const q of [-1, 1]) { path(g, [x + q * 14 * s, y - 2 * s, x + q * 30 * s, y - 16 * s, x + q * 48 * s, y], BLACK, 6 * s); disc(g, x + q * 31 * s, y + 3 * s, 6.5 * s, BLACK); path(g, [x + q * 10 * s, y - 22 * s, x + q * 32 * s, y - 36 * s, x + q * 54 * s, y - 20 * s], BLACK, 5 * s); }
  path(g, [x, y, x + 15 * s, y + 24 * s, x - 2 * s, y + 29 * s], BLACK, 4 * s); path(g, [x - 22 * s, y + 46 * s, x, y + 58 * s, x + 24 * s, y + 44 * s], BLACK, 6 * s); disc(g, x - 42 * s, y + 28 * s, 10 * s, tone(0.9)); disc(g, x + 42 * s, y + 28 * s, 10 * s, tone(0.9));
};
/** A generator: a picture a frame. */
export function* paintWalls(seed: number, c: Culture, who: readonly Figure[], small: boolean): Generator<void, THREE.CanvasTexture> {
  const px = small ? 512 : S, e = document.createElement('canvas'); e.width = px; e.height = (px * T) / S; const g = e.getContext('2d')!, r = new Rng(seed ^ 0x3a11); g.fillStyle = tone(0.5); g.fillRect(0, 0, px, px * 2);
  const draw: ((g: G) => void)[] = [
    // Somebody everybody knows, with a name under it.
    (g) => { ground(g, r, 0); face(g, 256, 128, 1); g.fillStyle = BLACK; g.fillRect(0, 262, W, 58); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 36px Georgia, serif'; g.fillText(`${who[3]!.name}, ${who[3]!.known}`, 256, 292, 480); },
    // A whale with a town on its back.
    (g) => { ground(g, r, 1); path(g, [40, 190, 60, 90, 250, 96, 420, 100, 440, 170, 470, 140, 500, 96, 486, 190, 450, 206, 380, 270, 220, 262, 70, 260, 40, 190], BLACK); path(g, [60, 212, 200, 268, 372, 236, 220, 258, 60, 212], INK); disc(g, 96, 184, 9, INK); disc(g, 96, 184, 4, BLACK); for (let i = 0; i < 11; i++) { const x = 130 + i * 24, h = 20 + r.next() * 54, y = 104 + Math.abs(i - 5) * 1.6; g.fillStyle = i % 2 ? INK : ORN; g.fillRect(x, y - h, 19, h + 8); g.beginPath(); g.moveTo(x - 3, y - h); g.lineTo(x + 9.5, y - h - 18); g.lineTo(x + 22, y - h); g.fill(); g.fillStyle = BLACK; for (let j = 0; j < h / 15 - 1; j++) g.fillRect(x + 6, y - h + 7 + j * 14, 7, 7); } },
    // Two hands and what they are keeping warm.
    (g) => { ground(g, r, 2); for (let i = 5; i > 0; i--) disc(g, 256, 150, 26 + i * 17, i % 2 ? ORN : tone(0.9)); disc(g, 256, 150, 34, INK); for (const q of [-1, 1]) { path(g, [256 + q * 210, 322, 256 + q * 190, 210, 256 + q * 120, 196, 256 + q * 90, 190, 256 + q * 30, 222, 256 + q * 14, 240, 256 + q * 50, 250, 256 + q * 100, 262, 256 + q * 96, 322], INK); for (let i = 0; i < 4; i++) path(g, [256 + q * (124 - i * 12), 206 + i * 7, 256 + q * (92 - i * 10), 196 + i * 9, 256 + q * (46 - i * 7), 214 + i * 8], BLACK, 5); } },
    // The cat that was here before the street.
    (g) => { ground(g, r, 0); path(g, [70, 268, 60, 120, 210, 118, 330, 90, 400, 176, 450, 250, 400, 290, 230, 306, 70, 268], BLACK); disc(g, 392, 170, 62, BLACK, 1.1); for (const q of [-1, 1]) { g.fillStyle = BLACK; g.beginPath(); g.moveTo(392 + q * 62, 150); g.lineTo(392 + q * 52, 78); g.lineTo(392 + q * 12, 122); g.fill(); g.fillStyle = INK; g.beginPath(); g.moveTo(392 + q * 52, 138); g.lineTo(392 + q * 47, 98); g.lineTo(392 + q * 24, 122); g.fill(); disc(g, 392 + q * 25, 168, 14, ORN, 1.2); disc(g, 392 + q * 25, 168, 12, BLACK, 0.35); } path(g, [392, 190, 380, 204, 370, 200], INK, 4); path(g, [392, 190, 404, 204, 414, 200], INK, 4); for (let i = 0; i < 6; i++) path(g, [120 + i * 34, 140 - i * 2, 132 + i * 34, 180, 122 + i * 34, 222], INK, 9); path(g, [90, 262, 250, 312, 420, 268, 480, 246, 470, 210], ORN, 22); },
    // What is cooked here, and the steam of it.
    (g) => { ground(g, r, 1); path(g, [120, 190, 256, 176, 392, 190, 380, 300, 256, 300, 132, 300, 120, 190], INK); disc(g, 256, 190, 24, BLACK, 5.6); for (let i = 0; i < 7; i++) disc(g, 170 + i * 29, 186 + (i % 2) * 7, 12, i % 2 ? ORN : INK, 1.3); for (let i = 0; i < 5; i++) path(g, [176 + i * 40, 158, 150 + i * 46, 116, 186 + i * 38, 84, 214 + i * 34, 50, 176 + i * 42, 14], i % 2 ? tone(0.95) : ORN, 12); g.fillStyle = BLACK; for (let i = 0; i < 12; i++) { g.save(); g.translate(256 + (i - 5.5) * 20, 244); g.rotate(0.78); g.fillRect(-6, -6, 12, 12); g.restore(); } },
    // Nine people in a row who are all holding the same rope.
    (g) => { ground(g, r, 0); for (let i = 0; i < 9; i++) { const x = 34 + i * 55, h = 92 + r.next() * 40, y = 290 - h; path(g, [x - 22, 322, x - 26, y + 40, x, y + 32, x + 26, y + 40, x + 22, 322], i % 3 === 0 ? INK : i % 3 === 1 ? ORN : BLACK); disc(g, x, y + 14, 18, i % 3 === 2 ? INK : BLACK); } path(g, [0, 216, 130, 238, 256, 214, 390, 196, 512, 222], tone(1), 9); g.fillStyle = BLACK; g.fillRect(0, 0, W, 48); g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 600 24px Georgia, serif'; g.fillText(c.saying[seed % 4]!, 256, 25, 490); },
    // Somebody with kind lights, from memory.
    (g) => { ground(g, r, 0); path(g, [176, 320, 150, 230, 214, 212, 256, 204, 298, 212, 362, 230, 336, 320], ORN); disc(g, 256, 128, 78, INK, 0.9); path(g, [192, 118, 200, 62, 256, 52, 312, 62, 320, 118, 256, 138, 192, 118], BLACK); for (const q of [-1, 1]) { disc(g, 256 + q * 28, 100, 13, tone(1)); disc(g, 256 + q * 28, 100, 20, 'rgba(0,255,128,0.35)'); g.fillStyle = ORN; g.fillRect(256 + q * 76 - 7, 104, 14, 44); } path(g, [226, 160, 256, 176, 286, 160], BLACK, 6); disc(g, 256, 262, 15, tone(1)); disc(g, 256, 262, 24, 'rgba(255,0,128,0.5)'); g.strokeStyle = BLACK; g.lineWidth = 5; g.beginPath(); g.moveTo(256, 52); g.lineTo(256, 22); g.stroke(); disc(g, 256, 18, 9, INK); for (let i = 0; i < 9; i++) { const a = 3.5 + i * 0.3; disc(g, 256 + Math.cos(a) * 190, 176 + Math.sin(a) * 140, 10, i % 2 ? INK : ORN); } },
  ];
  for (let i = 0; i < draw.length; i++) { yield; g.setTransform(px / S, 0, 0, px / S, 0, 0); g.translate((i % 2) * W, Math.floor(i / 2) * H); g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); draw[i]!(g); g.restore(); }
  g.setTransform(1, 0, 0, 1, 0, 0); yield;
  const t = new THREE.CanvasTexture(e); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
