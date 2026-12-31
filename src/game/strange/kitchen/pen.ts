import type { StrangeCtx } from '../kit';

/**
 * Ida's hand. Each letter is a few strokes of a pen: a point is a digit across and a letter up, `f` on the line, `k` the top of a small letter,
 * `p` the top of a tall one, `a` the bottom of a tail. No typeface on anybody's machine writes like she does, and hers has to be the same on all of them.
 */
const GLYPH: Record<string, string> = {
  a: '8j5k2j1h2f4f6g8j 8k8g9f', b: '1p1k1f 1i4k7j7g5f1g', c: '7j4k1i1g4f7g', d: '7j4k1i1g4f7h 7p7k7g8f', e: '1h6i6j4k1i1g4f7g', f: '6o4p3n3k3f2c 0k5j', g: '7j4k1i1g4f7i 7k7f6b3a1b', h: '1p1k1f 1i4k6j6g7f', i: '2k2g3f 2n2m', j: '3k3f2b0a 3n3m', k: '1p1f 6k1h 3i7f', l: '2p2k2g4f', m: '1k1f 1i3k4i4f 4i6k8j8f', n: '1k1f 1i4k6j6g7f', o: '4k1i1g4f7g7i5k3k', p: '1k1f1a 1i4k7j7g4f1g', q: '7j4k1i1g4f7h 7k7f7a9c', r: '1k1f 1i3k6k', s: '6j4k2j3i5h6g4f1g', t: '3o3k3g5f 1k6k', u: '1k1g3f6g 6k6g8f', v: '0k3f6k', w: '0k2f4j6f8k', x: '1k7f 7k1f', y: '1k1h3g6h 6k6f5b2a0b', z: '1k7k1f7f',
  A: '0f4p8f 2i6j', B: '1p1f 1p6o5l1k6j7g1f', C: '8n5p1m1h4f8g', D: '1p1f 1p6o8k6g1f', E: '7p1p1f7f 1k5k', F: '7p1p1f 1k5k', G: '8n5p1m1h4f8g8j5j', H: '1p1f 7p7f 1k7k', I: '3p3f', J: '5p5h3f1g', K: '1p1f 7p1j 3k8f', L: '1p1f7f', M: '0f1p4i7p9f', N: '1f1p7f7p', O: '4p1m1h4f8h8m5p', P: '1p1f 1p6o6l1j', R: '1p1f 1p6o6l1k 3k7f', S: '7o4p1n3k6i6g3f0g', T: '0p8p 4p4f', U: '1p1h4f7h7p', V: '0p4f8p', W: '0p2f4m6f9p', Y: '0p4k8p 4k4f',
  '.': '1f2f', ',': '2f1d', "'": '1p1n', '?': '1n4p6m3j3h 3f3e', '-': '1i5i', ':': '1j1i 1g1f', '!': '2p2h 2f2e',
  0: '4p1m1h4f7h7m4p', 1: '1n3p3f', 2: '1n4p6n5k1f7f', 3: '1o4p6n3k6i5f1g', 4: '5f5p1i7i', 5: '6p2p1k5k6h4f1g', 6: '6p2l1h4f6h4j1i', 7: '1p7p3f', 8: '4k1m4p6m1h4f7h4k', 9: '6l3k1m4p6m5f',
};
const WIDE: Record<string, number> = { i: 0.45, l: 0.5, j: 0.5, ' ': 0.62, '.': 0.4, ',': 0.4, "'": 0.35, m: 1.02, w: 1, f: 0.66, t: 0.68, r: 0.7, I: 0.6, M: 1.12, W: 1.12, O: 1, C: 0.95, D: 0.98, G: 1, 1: 0.55 };
export type Stroke = [number, number][];
/** The strokes of a line of writing: x along from 0, y up from the line, `size` the height of a small letter. */
export function write(text: string, size: number, seed = 1): { strokes: Stroke[]; width: number } {
  const strokes: Stroke[] = []; let x = 0, s = seed * 9301 + 49297; const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280 - 0.5);
  for (const ch of text) {
    const g = GLYPH[ch], dy = r() * 0.12, k = 1 + r() * 0.1, w = WIDE[ch] ?? 0.86;
    if (g) for (const st of g.split(' ')) {
      const p: Stroke = []; for (let i = 0; i + 1 < st.length; i += 2) { const u = +st[i]! / 10, v = (st.charCodeAt(i + 1) - 102) / 5; p.push([x + (u + v * 0.2) * size * k, (v + dy) * size * k]); }
      // Round the corners: a pen does not stop to turn.
      const q: Stroke = []; for (let i = 0; i + 1 < p.length; i++) { const a = p[Math.max(0, i - 1)]!, b = p[i]!, c = p[i + 1]!, d = p[Math.min(p.length - 1, i + 2)]!; for (let j = 0; j < 5; j++) { const t = j / 5, t2 = t * t, t3 = t2 * t, f = (e: 0 | 1) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t2 + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t3); q.push([f(0), f(1)]); } } q.push(p[p.length - 1]!);
      strokes.push(q);
    }
    x += w * size * (1 + r() * 0.06);
  }
  return { strokes, width: x };
}
type G2 = CanvasRenderingContext2D;
export function scrawl(g: G2, text: string, x: number, y: number, size: number, ink = '#1d2a55', seed = 1, upTo = 1) {
  const { strokes } = write(text, size, seed); g.strokeStyle = ink; g.lineCap = g.lineJoin = 'round'; let n = Math.ceil(strokes.reduce((a, s) => a + s.length, 0) * upTo);
  strokes.forEach((s, i) => { if (n <= 0) return; g.lineWidth = size * (0.17 + 0.05 * Math.sin(i * 1.7)); g.beginPath(); s.slice(0, n).forEach(([u, v], j) => (j ? g.lineTo(x + u, y - v) : g.moveTo(x + u, y - v))); g.stroke(); n -= s.length; });
}

/** The letter, a line at a time. Which bit of the page each is on: 0 is what was left on the table, and 1 to 4 are the ones that blew away. */
export const LETTER: readonly (readonly [number, string])[] = [
  [0, '14th October'], [0, 'Dear Josie,'], [0, 'I have started this six times.'], [0, 'The tap still drips. I have got'], [0, 'used to the company.'],
  [1, 'I was wrong, what I said to you'], [1, 'at the funeral. You asked me to'], [1, 'come and live with you. All I'], [1, 'heard was you asking me to leave him.'],
  [2, 'Your father put a candle in the'], [2, 'window if one of us was out late.'], [2, 'I called it a waste of a candle.'], [2, 'I have not lit it since.'],
  [3, 'He went in March with a game half'], [3, 'played. It is my move. I know what'], [3, 'it is. I have known since March.'], [3, 'If I make it the game is over.'],
  [4, 'Tonight I put the bin out, and stood'], [4, 'in the yard, and for a moment I could'], [4, 'not think of one reason to go back in.'],
  [0, 'What I am trying to say is'],
];
/** Ways it could end. */
export const LAST = ['the light is on. Come home.', 'I am sorry. The kettle is on.', 'I would like to see that spare room.'] as const;
export const pieceText = (n: number) => LETTER.filter((l) => l[0] === n).map((l) => l[1]).join('\n');

/** The sheet of things printed and written on: where each is, in pixels of 2048. */
export const SHEET = 2048;
export const INK = { letter: [0, 0, 1024, 1448], news: [1024, 0, 1024, 1024], clock: [1024, 1024, 512, 512], tins: [1536, 1024, 512, 512], card: [1024, 1536, 512, 320], calendar: [1536, 1536, 384, 512], dial: [1024, 1856, 512, 128], box: [0, 1448, 512, 300], slip: [512, 1448, 300, 200], biscuits: [0, 1748, 512, 300], match: [512, 1648, 400, 200], last: [512, 1848, 512, 200] } as const satisfies Record<string, readonly [number, number, number, number]>;
export const inkUv = (k: keyof typeof INK, u: number, v: number): [number, number] => { const [x, y, w, h] = INK[k]; return [(x + u * w) / SHEET, 1 - (y + (1 - v) * h) / SHEET]; };
/** Centimetres of the page, and where each torn edge runs across it: down from the top. */
export const PAGE = { w: 21, h: 29.7, top: 2.2, line: 1.21 } as const;
export const lineY = (i: number) => PAGE.top + PAGE.line * (i + 0.8);
export const TEAR = [lineY(4) + 0.42, lineY(8) + 0.42, lineY(12) + 0.42, lineY(16) + 0.42, lineY(19) + 0.42] as const;
export const tearAt = (i: number, x: number) => TEAR[i]! + 0.16 * Math.sin(x * 0.9 + i * 2.1) + 0.1 * Math.sin(x * 2.7 + i) + 0.06 * Math.sin(x * 6.1 + i * 4);

const press = (g: G2, t: string, x: number, y: number, px: number, w = 'normal', f = 'Georgia, "Times New Roman", serif', al: CanvasTextAlign = 'left') => { g.font = `${w} ${px}px ${f}`; g.textAlign = al; g.fillText(t, x, y); };
/** The crossword: she had got as far as the one that mattered. */
const GRID = ['HO..#KETTLE', 'E#A#E#A#A#V', 'ARRIVE#MOTE', 'R#R#E#S#I#N', 'TO#CRUMB#AT', 'H#S#Y#O#U#I', '#LETTER#ALD', 'B#T#H#D#N#E', 'UNTIL#ORT..', 'T#L#N#O#L#.', 'TEEPOT#LY..'];
/** Draws the whole sheet. `last` is the line that was chosen to end the letter, if it has been. */
export function drawInk(g: G2) {
  const box = (k: keyof typeof INK, css: string) => { const [x, y, w, h] = INK[k]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = css; g.fillRect(x, y, w, h); g.translate(x, y); return [w, h] as const; };
  { const [w] = box('letter', '#efe6d0'), k = w / PAGE.w; g.strokeStyle = 'rgba(90,120,160,.28)'; g.lineWidth = 1.5; for (let i = 0; i < 24; i++) { const y = (lineY(i) + 0.12) * k; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } g.strokeStyle = 'rgba(190,80,80,.35)'; g.beginPath(); g.moveTo(1.4 * k, 0); g.lineTo(1.4 * k, 2000); g.stroke(); LETTER.forEach(([, t], i) => scrawl(g, t, (i === 0 ? 13 : 1.9) * k, lineY(i) * k, 0.46 * k, '#1b2850', i + 2)); g.restore(); }
  { const [w] = box('news', '#d8cfb8'); g.fillStyle = '#26221c'; press(g, 'THE EVENING POST', w / 2, 84, 70, 'bold', undefined, 'center'); g.fillRect(40, 104, w - 80, 3); press(g, 'FOG EXPECTED LATE. MOST THINGS FOUND BY MORNING', w / 2, 150, 29, 'bold', undefined, 'center'); g.fillRect(40, 168, w - 80, 2);
    const s = 50, X = 60, Y = 210; GRID.forEach((row, j) => [...row].forEach((ch, i) => { g.fillStyle = ch === '#' ? '#26221c' : '#efe8d6'; g.fillRect(X + i * s, Y + j * s, s - 2, s - 2); if (ch !== '#' && ch !== '.' && (j < 7 || ch === 'E')) scrawl(g, ch, X + i * s + 13, Y + j * s + 38, 13, '#23367a', i * 7 + j); })); g.fillStyle = '#26221c'; press(g, 'ACROSS', 640, 236, 26, 'bold'); ['1  Where the light is (4)', '3  It sings when it is ready (6)', '6  Get there in the end (6)', '9  What toast leaves (5)', '12 Somebody is owed one (6)', '15 Not before (5)'].forEach((t, i) => press(g, t, 640, 274 + i * 32, 21)); press(g, 'DOWN', 640, 500, 26, 'bold'); ['1  By the fire (6)', '2  Come to stop (6)', '5  A while (4)', '8  Stay (6)'].forEach((t, i) => press(g, t, 640, 538 + i * 32, 21));
    g.fillStyle = '#4a4338'; for (let c = 0; c < 4; c++) for (let i = 0; i < 9; i++) { let x = 50 + c * 238; const y = 800 + i * 24, e = x + 214 - (i === 8 ? 90 : 0); while (x < e) { const l = 12 + ((x * 7 + i * 31 + c * 17) % 38); g.fillRect(x, y, Math.min(l, e - x), 8); x += l + 8; } } g.restore(); }
  { const [w] = box('clock', '#efe7d2'); g.translate(w / 2, w / 2); g.fillStyle = '#2b2722'; for (let i = 0; i < 60; i++) { g.save(); g.rotate((i / 60) * Math.PI * 2); g.fillRect(-2, -238, i % 5 ? 3 : 7, i % 5 ? 12 : 24); g.restore(); } for (let i = 1; i <= 12; i++) { const a = (i / 12) * Math.PI * 2; press(g, String(i), Math.sin(a) * 188, -Math.cos(a) * 188 + 18, 54, 'bold', undefined, 'center'); } press(g, 'Smith & Daughter', 0, 86, 22, 'italic', undefined, 'center'); g.restore(); }
  { const [w, h] = box('tins', '#b8402e'); const L: [string, string, string][] = [['TEA', '#2f6b62', '#f1e4c0'], ['FLOUR', '#e8dcc0', '#8a2f22'], ['SUGAR', '#c98a2c', '#2b2017'], ['RICE', '#8fb0b4', '#1d2f3a']]; L.forEach(([t, bg, fg], i) => { const y = (i * h) / 4; g.fillStyle = bg; g.fillRect(0, y, w, h / 4); g.fillStyle = fg; g.fillRect(0, y + 8, w, 4); g.fillRect(0, y + h / 4 - 12, w, 4); for (let k = 0; k < 2; k++) press(g, t, w * (0.25 + k * 0.5), y + 90, 70, 'bold', undefined, 'center'); }); g.restore(); }
  { const [w, h] = box('card', '#f4ecd6'); g.fillStyle = '#7fb0c8'; g.fillRect(16, 16, w - 32, h - 32); g.fillStyle = '#e9d7a4'; g.fillRect(16, 200, w - 32, h - 216); g.fillStyle = '#4f86a0'; g.fillRect(16, 150, w - 32, 60); g.fillStyle = '#f7f0dc'; g.beginPath(); g.arc(380, 84, 34, 0, 7); g.fill(); g.fillStyle = '#c4553e'; g.beginPath(); g.moveTo(140, 150); g.lineTo(140, 60); g.lineTo(210, 150); g.fill(); g.fillStyle = '#5a4030'; g.fillRect(110, 150, 120, 16); scrawl(g, 'Wish you were here', 40, 282, 20, '#7a3324', 3); g.restore(); }
  { const [w, h] = box('calendar', '#efe7d2'); g.fillStyle = '#a63a2c'; g.fillRect(0, 0, w, 120); g.fillStyle = '#f3ead4'; press(g, 'OCTOBER', w / 2, 82, 60, 'bold', undefined, 'center'); g.fillStyle = '#2b2722'; for (let i = 0; i < 31; i++) { const x = 34 + ((i + 3) % 7) * 51, y = 176 + Math.floor((i + 3) / 7) * 62; press(g, String(i + 1), x, y, 27, 'bold', undefined, 'center'); if (i < 13) { g.strokeStyle = '#23367a'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 16, y + 6); g.lineTo(x + 16, y - 24); g.stroke(); } } g.strokeStyle = '#a63a2c'; g.lineWidth = 4; g.beginPath(); g.ellipse(34 + (16 % 7) * 51, 166 + 62 * 2, 24, 22, 0, 0, 7); g.stroke(); scrawl(g, 'ring Josie', 60, h - 18, 15, '#23367a', 5); g.restore(); }
  { const [, h] = box('dial', '#f0d9a0'); g.fillStyle = '#4a3420'; for (let i = 0; i < 60; i++) g.fillRect(20 + i * 8, 34, 2, i % 5 ? 12 : 24); ['Hilversum', 'Light', 'Home', 'Athlone', 'Elsewhere'].forEach((t, i) => press(g, t, 60 + i * 98, h - 26, 22, 'bold', undefined, 'center')); g.restore(); }
  { const [w] = box('box', '#e9c25a'); g.fillStyle = '#23404a'; g.fillRect(0, 210, w, 60); press(g, 'KITCHEN MATCHES', w / 2, 90, 46, 'bold', undefined, 'center'); g.fillStyle = '#b8402e'; press(g, 'Strike gently', w / 2, 150, 34, 'italic', undefined, 'center'); g.restore(); }
  { box('slip', '#f2ead2'); scrawl(g, 'Your move.', 24, 90, 26, '#3a3027', 9); scrawl(g, 'T.', 190, 160, 28, '#3a3027', 4); g.restore(); }
  { const [w] = box('biscuits', '#27606a'); g.fillStyle = '#f3e4bd'; press(g, 'CAT BISCUITS', w / 2, 100, 58, 'bold', undefined, 'center'); press(g, 'With real fish', w / 2, 150, 28, 'italic', undefined, 'center'); g.beginPath(); g.ellipse(w / 2, 220, 90, 34, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(w / 2 + 70, 220); g.lineTo(w / 2 + 130, 185); g.lineTo(w / 2 + 130, 255); g.fill(); g.restore(); }
  { box('match', '#efe6d0'); g.restore(); } { box('last', '#efe6d0'); g.restore(); }
}
export type { StrangeCtx };
