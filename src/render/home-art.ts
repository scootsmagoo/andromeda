import type { Build } from './prize-build';

/** Everything on board made of paper or wool with a picture on: one sheet, painted once. */
type UV = [number, number, number, number];
type G = CanvasRenderingContext2D;
const W = 1600, HH = 830;
export const POSTERS = 6, RUGS = 3, PHOTOS = 10;

export function art(b: Build): UV { return b.signs.art('home-art', W, HH, paint).uv; }
/** Part of the sheet, in its own pixels from the top left. */
export function cell(b: Build, x: number, y: number, w: number, h: number): UV { const [u0, v0, u1, v1] = art(b), a = (u1 - u0) / W, c = (v1 - v0) / HH; return [u0 + (x + 1) * a, v1 - (y + h - 1) * c, u0 + (x + w - 1) * a, v1 - (y + 1) * c]; }
export const poster = (b: Build, i: number) => cell(b, (i % POSTERS) * 200, 0, 200, 296);
export const rug = (b: Build, i: number) => cell(b, (i % RUGS) * 400, 300, 400, 268);
export const photo = (b: Build, i: number) => cell(b, (i % PHOTOS) * 100, 572, 100, 76);
export const chalk = (b: Build) => cell(b, 1210, 0, 320, 200), notes = (b: Build) => cell(b, 1210, 204, 320, 196), tally = (b: Build) => cell(b, 1210, 404, 380, 150), clock = (b: Build) => cell(b, 1010, 572, 110, 110);
export const nothing = (b: Build) => cell(b, 1210, 558, 380, 110), spines = (b: Build, u: number, w: number) => cell(b, u * 1000, 652, w * 1000, 110), memo = (b: Build, i: number) => cell(b, 1130 + (i % 4) * 92, 690, 90, 90);

function paint(g: G) {
  const at = (x: number, y: number, w: number, h: number, fn: () => void) => { g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(); g.restore(); };
  const box = (c: string, x: number, y: number, w: number, h: number) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, disc = (c: string, x: number, y: number, r: number, a = 0, e = 7) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, a, e); g.fill(); };
  const poly = (c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.fill(); };
  /** Somebody's handwriting, `w` pixels of it, and nobody else's business. */
  const pen = (x: number, y: number, w: number, c: string, h = 5) => { g.strokeStyle = c; g.lineWidth = 1.6; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i <= w / 3; i++) { const k = i + x * 0.7 + y; if (Math.sin(k * 0.9) > 0.93) g.moveTo(x + i * 3 + 3, y); else g.lineTo(x + i * 3, y + Math.sin(k * 2.1) * h * 0.6 + Math.sin(k * 0.83) * h * 0.5); } g.stroke(); };
  const stars = (n: number, w: number, h: number) => { for (let i = 0; i < n; i++) box('#efe6cf', (i * 73.7) % w, (i * 41.3 + i * i * 3.1) % h, 2, 2); };
  // A round pale head with a dark face: whoever took these held the camera at arm's length.
  const me = (x: number, y: number, r: number) => { g.save(); g.translate(x, y); box('#d8d0c0', -r * 0.3, r * 0.8, r * 0.6, r * 0.6); g.fillStyle = '#cf6f45'; g.beginPath(); g.ellipse(0, r * 2.4, r * 1.6, r * 1.3, 0, 0, 7); g.fill(); g.fillStyle = '#ece4d4'; g.beginPath(); g.ellipse(0, 0, r * 0.88, r, 0, 0, 7); g.fill(); g.fillStyle = '#1b1a1f'; g.beginPath(); g.ellipse(0, r * 0.08, r * 0.68, r * 0.5, 0, 0, 7); g.fill(); disc('#ffc67a', -r * 0.28, r * 0.05, r * 0.12); disc('#ffc67a', r * 0.28, r * 0.05, r * 0.12); g.restore(); };
  const cat = (x: number, y: number, s: number, c: string) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, 26, 16, 0.2, 0, 7); g.fill(); disc(c, -26, -12, 13); poly(c, -38, -16, -36, -34, -26, -22); poly(c, -28, -24, -18, -34, -14, -16); g.strokeStyle = c; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(24, 2); g.quadraticCurveTo(46, 0, 42, -26); g.stroke(); for (const q of [-14, -4, 10, 18]) { g.beginPath(); g.moveTo(q, 8); g.lineTo(q + 6, 26); g.stroke(); } disc('#f5d76a', -31, -13, 2.4); disc('#f5d76a', -22, -13, 2.4); g.restore(); };

  const bg = (...c: string[]) => c.forEach((q, i) => box(q, 0, (i * 296) / c.length, 200, 296 / c.length + 1));
  at(0, 0, 200, 296, () => { bg('#1d2440', '#2b3157', '#513f66', '#8a4b5a', '#c9694a', '#e39b52'); stars(26, 200, 130); g.save(); g.translate(100, 96); g.rotate(-0.35); for (let i = 0; i < 6; i++) { g.strokeStyle = i % 2 ? '#f3dfb4' : '#d9a9a0'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, 0, 84 - i * 13, 27 - i * 4, 0, i * 0.7, i * 0.7 + 4.6); g.stroke(); } disc('#fff3d2', 0, 0, 10); g.restore(); poly('#33233c', 0, 232, 50, 190, 92, 218, 140, 180, 200, 226, 200, 296, 0, 296); });
  at(200, 0, 200, 296, () => { bg('#0f3d42', '#0f3d42'); disc('#f0d9a4', 128, 84, 46); disc('#0f3d42', 108, 72, 42); stars(18, 200, 190); g.fillStyle = '#d6714b'; g.beginPath(); g.ellipse(100, 206, 78, 30, 0, 0, 7); g.fill(); me(62, 172, 18); box('#e8dcc0', 30, 188, 128, 12); box('#0f3d42', 0, 214, 200, 82); });
  at(400, 0, 200, 296, () => { bg('#d8a03f', '#d8a03f'); disc('#e9c06a', 100, 110, 88); cat(108, 118, 1.7, '#2b2530'); for (const q of [[30, 50], [172, 66], [40, 190], [160, 186]] as const) disc('#b8562f', q[0], q[1], 7); box('#2b2530', 0, 228, 200, 68); });
  at(600, 0, 200, 296, () => { bg('#e8dcc0', '#e8dcc0'); disc('#c9563a', 146, 66, 34); poly('#7d8f7a', 0, 200, 70, 150, 130, 186, 200, 140, 200, 240, 0, 240); poly('#23262c', 78, 206, 78, 70, 100, 58, 122, 70, 122, 206); box('#5ec6b0', 98, 84, 4, 96); poly('#4f6351', 0, 206, 200, 190, 200, 240, 0, 240); box('#23262c', 0, 232, 200, 64); });
  at(800, 0, 200, 296, () => { bg('#7c2f27', '#7c2f27'); poly('#a4452f', 0, 0, 200, 0, 0, 200); poly('#efe0bd', 100, 34, 126, 100, 122, 178, 78, 178, 74, 100); poly('#d88b3a', 74, 130, 44, 186, 78, 176); poly('#d88b3a', 126, 130, 156, 186, 122, 176); disc('#2d4a55', 100, 104, 13); poly('#f3b24a', 84, 180, 116, 180, 100, 226); });
  at(1000, 0, 200, 296, () => { bg('#2c3a34', '#2c3a34'); disc('#d9c79c', 100, 130, 70); g.strokeStyle = '#2c3a34'; g.lineWidth = 11; g.beginPath(); g.arc(144, 134, 21, 0, 7); g.stroke(); box('#c25a33', 64, 104, 76, 62); disc('#c25a33', 102, 160, 34, 0, Math.PI); g.strokeStyle = '#f3e9cf'; g.lineWidth = 5; for (const q of [84, 102, 120]) { g.beginPath(); g.moveTo(q, 94); g.quadraticCurveTo(q - 14, 78, q, 66); g.quadraticCurveTo(q + 12, 54, q, 42); g.stroke(); } });

  // Rugs: borders inside borders, and a middle somebody spent a winter on.
  const RUG = [['#5b1f1a', '#d9a551', '#1f3a40', '#c9b48a', '#a8432c'], ['#1c3440', '#d8c79d', '#a34a2e', '#d79a45', '#3f6b66'], ['#3a2a20', '#cdb58a', '#6e2b22', '#8e9a72', '#d28a3c']] as const;
  RUG.forEach((c, i) => at(i * 400, 300, 400, 268, () => {
    box(c[0], 0, 0, 400, 268); box(c[1], 12, 12, 376, 244); box(c[2], 17, 17, 366, 234); for (let x = 0; x < 26; x++) for (const y of [29, 239]) { poly(x % 2 ? c[1] : c[4], 24 + x * 14, y, 31 + x * 14, y - 8, 38 + x * 14, y, 31 + x * 14, y + 8); } for (let y = 0; y < 14; y++) for (const x of [29, 371]) poly(y % 2 ? c[1] : c[4], x, 38 + y * 14, x + 8, 45 + y * 14, x, 52 + y * 14, x - 8, 45 + y * 14);
    box(c[1], 42, 42, 316, 184); box(c[0], 46, 46, 308, 176);
    if (i === 0) for (let q = 0; q < 3; q++) for (const [s, k] of [[78, 1], [60, 2], [42, 3], [24, 4]] as const) poly(c[k]!, 100 + q * 100 - s * 0.62, 134, 100 + q * 100, 134 - s, 100 + q * 100 + s * 0.62, 134, 100 + q * 100, 134 + s);
    if (i === 1) for (let y = 0; y < 5; y++) for (let x = 0; x < 9; x++) { const X = 66 + x * 33, Y = 66 + y * 34; disc(c[(x + y) % 2 ? 3 : 4]!, X, Y, 14); disc(c[0], X, Y, 8); disc(c[1], X, Y, 3.5); }
    if (i === 2) for (let y = 0; y < 9; y++) { g.strokeStyle = c[1 + (y % 4)]!; g.lineWidth = 11; g.beginPath(); for (let x = 0; x <= 14; x++) g.lineTo(46 + x * 22, 54 + y * 20 + (x % 2 ? 9 : -9)); g.stroke(); }
    // Moths have been, and so has tea.
    g.globalAlpha = 0.14; disc('#1a0f08', 300 - i * 60, 90 + i * 40, 22); g.globalAlpha = 1;
  }));

  // Photographs.
  const sky = (a: string, d: string) => { const q = g.createLinearGradient(0, 0, 0, 70); q.addColorStop(0, a); q.addColorStop(1, d); g.fillStyle = q; g.fillRect(0, 0, 100, 76); };
  const PIC: (() => void)[] = [
    () => { sky('#3b6ea0', '#e8c9a0'); box('#5a7b4c', 0, 52, 100, 24); me(50, 38, 13); }, () => { sky('#101223', '#2a2440'); disc('#c98a52', 62, 40, 24); g.strokeStyle = '#e8d4ae'; g.lineWidth = 3; g.beginPath(); g.ellipse(62, 40, 38, 9, -0.3, 0, 7); g.stroke(); }, () => { box('#a8794f', 0, 0, 100, 76); cat(54, 42, 0.95, '#c97a36'); },
    () => { sky('#c86f4a', '#f0c987'); disc('#fff0c8', 70, 34, 9); poly('#4b3140', 0, 60, 30, 36, 56, 56, 80, 42, 100, 58, 100, 76, 0, 76); }, () => { sky('#8fb5c4', '#dfe8e2'); box('#e9edf0', 0, 50, 100, 26); me(30, 42, 10); me(56, 40, 11); me(80, 44, 9); }, () => { box('#20242b', 0, 0, 100, 76); poly('#e7e0d2', 14, 48, 44, 32, 84, 38, 92, 48, 60, 54); box('#c8733c', 46, 36, 14, 5); },
    () => { sky('#0b0d18', '#0b0d18'); disc('#35608f', 50, 96, 60); disc('#dfeaf0', 38, 60, 9); stars(14, 100, 34); }, () => { sky('#d8e4e0', '#b8d0b0'); box('#6b4a30', 46, 30, 8, 34); disc('#4f7a43', 50, 26, 20); me(76, 50, 8); }, () => { box('#0a0a0c', 0, 0, 100, 76); disc('#1c1c22', 50, 38, 22); }, () => { sky('#5a4470', '#c78aa0'); for (let i = 0; i < 6; i++) box('#2e2440', 6 + i * 16, 66 - ((i * 37) % 38), 12, 60); },
  ];
  PIC.forEach((f, i) => at(i * 100, 572, 100, 76, () => { f(); g.strokeStyle = '#ece5d6'; g.lineWidth = 9; g.strokeRect(0, 0, 100, 76); }));

  at(1210, 0, 320, 200, () => { box('#22302a', 0, 0, 320, 200); g.globalAlpha = 0.12; box('#dfe8e0', 30, 40, 190, 60); g.globalAlpha = 1; [130, 96, 170, 150, 110].forEach((w, i) => { pen(50, 58 + i * 27, w, '#dfe6d8', 7); g.strokeStyle = '#dfe6d8'; g.lineWidth = 2; g.strokeRect(22, 50 + i * 27, 14, 14); if (i < 2) { g.beginPath(); g.moveTo(24, 57 + i * 27); g.lineTo(29, 63 + i * 27); g.lineTo(38, 48 + i * 27); g.stroke(); } }); });
  at(1210, 204, 320, 196, () => { box('#a87849', 0, 0, 320, 196); for (let i = 0; i < 500; i++) box(i % 3 ? '#8f6238' : '#c0925e', (i * 61.7) % 320, (i * 37.9 + i * i) % 196, 3, 2);
    const slip = (x: number, y: number, w: number, h: number, a: number, c: string, ...t: number[]) => { g.save(); g.translate(x, y); g.rotate(a); box(c, 0, 0, w, h); t.forEach((q, i) => pen(9, 19 + i * 16, q, '#2b2622')); disc('#b8402c', w / 2, 4, 4); g.restore(); };
    slip(12, 14, 104, 64, -0.05, '#efe3a6', 60, 48, 78); slip(132, 10, 86, 82, 0.05, '#e6ddcf', 36, 60, 52); slip(232, 20, 76, 56, -0.08, '#c4dcd2', 50, 44); slip(20, 98, 120, 80, 0.03, '#e9d6c2', 92, 70, 80); slip(160, 108, 138, 72, -0.03, '#f0ead9', 90, 60, 74); });
  at(1210, 404, 380, 150, () => { box('#3a3d38', 0, 0, 380, 150); g.strokeStyle = '#e2dac2'; g.lineWidth = 3; const mark = (n: number, y: number) => { for (let i = 0; i < n; i++) { const k = Math.floor(i / 5), x = 20 + k * 46 + (i % 5) * 8; g.beginPath(); if (i % 5 === 4) { g.moveTo(x - 36, y + 20); g.lineTo(x - 2, y + 2); } else { g.moveTo(x, y); g.lineTo(x + 1, y + 22); } g.stroke(); } }; mark(13, 40); mark(31, 108); });
  at(1210, 558, 380, 110, () => { box('#d8cfb8', 0, 0, 380, 110); poly('#8fa9a4', 8, 8, 372, 8, 372, 66, 8, 66); disc('#c9563a', 292, 42, 15); poly('#5d7560', 8, 70, 90, 34, 170, 62, 250, 44, 372, 72, 372, 102, 8, 102); poly('#3f5244', 8, 84, 120, 66, 260, 88, 372, 78, 372, 102, 8, 102); });
  at(1010, 572, 110, 110, () => { box('#e9e0ca', 0, 0, 110, 110); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; disc('#2a2522', 55 + Math.sin(a) * 42, 55 - Math.cos(a) * 42, i % 3 ? 2 : 4); } g.strokeStyle = '#2a2522'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(55, 55); g.lineTo(70, 36); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(55, 55); g.lineTo(50, 16); g.stroke(); });
  // Books, spines out.
  let x = 0;
  for (let i = 0; x < 1000; i++) { const w = 13 + ((i * 17) % 19), t = 14 + ((i * 29) % 26), c = ['#7a2c24', '#c9a35a', '#23424a', '#4d5a3a', '#d8ccb0', '#4a2f45', '#a8562f', '#2a2a30'][(i * 5) % 8]!; at(x, 652, w, 110, () => { box('#120c08', 0, 0, w, 110); box(c, 0.5, t, w - 1.5, 110); box(i % 3 ? '#e6d9b8' : '#1c1814', 1, t + 9, w - 2, 2); box(i % 3 ? '#e6d9b8' : '#1c1814', 1, 98, w - 2, 2); if (w > 17) { g.translate(w / 2, t + 18); g.rotate(Math.PI / 2); pen(2, 0, 26 + ((i * 13) % 30), i % 3 ? '#efe4c8' : '#c9b98f', 6); } }); x += w; }
  ['#efe3a6', '#e6b9a0', '#c4dcd2', '#e6ddcf'].forEach((c, i) => at(1130 + i * 92, 690, 90, 90, () => { box(c, 0, 0, 90, 90); for (let k = 0; k < 3; k++) pen(12, 26 + k * 20, 34 + ((i * 17 + k * 23) % 34), '#2b2622'); }));
}
