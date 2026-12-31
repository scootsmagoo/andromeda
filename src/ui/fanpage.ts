import './fans.css';
import { EVERY, FEE, LEAVING, STRUTT, feed, followers, likes, type Post, type Prop } from '../universe/paramount';
import type { Empire } from '../game/empire';
import { FULL, mark, rays, strutt } from '../render/strutt';
import { cr } from '../game/dealings';
import { el } from './dom';
import type { Bits } from './packpage';

/** StrictlyFans: one man, a great many fans, and most of them bolted to the floor. */
type G = CanvasRenderingContext2D;
const W = 860, H = 430;
const poly = (g: G, c: string, ...p: number[]) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fill(); };
const line = (g: G, c: string, w: number, ...p: number[]) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); };
const disc = (g: G, c: string, x: number, y: number, r: number, ry = r, t = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, t, 0, 6.2832); g.fill(); };
const INK = '#17141a', BRASS = '#c79a3c', PALE = '#efe3cc', GREY = '#8b8a92';
/** The kind with blades. */
function blower(g: G, x: number, y: number, r: number, foot = 0, way = 1) {
  if (foot) { line(g, INK, r * 0.12, x, y, x, foot); poly(g, INK, x - r * 0.6, foot, x + r * 0.6, foot, x + r * 0.35, foot - r * 0.2, x - r * 0.35, foot - r * 0.2); }
  disc(g, INK, x, y, r); disc(g, '#3a3640', x, y, r * 0.93); for (let i = 0; i < 5; i++) { const a = i * 1.2566 + x; g.fillStyle = BRASS; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9, x + Math.cos(a + 0.75) * r * 0.86, y + Math.sin(a + 0.75) * r * 0.86); g.closePath(); g.fill(); }
  g.strokeStyle = PALE; g.lineWidth = Math.max(1, r * 0.018); for (const k of [0.3, 0.5, 0.7, 0.88]) { g.beginPath(); g.arc(x, y, r * k, 0, 6.2832); g.stroke(); } for (let i = 0; i < 14; i++) line(g, PALE, r * 0.014, x, y, x + Math.cos(i * 0.4488) * r * 0.92, y + Math.sin(i * 0.4488) * r * 0.92); disc(g, INK, x, y, r * 0.16);
  g.globalAlpha = 0.5; for (let i = 0; i < 6; i++) { const Y = y - r * 0.7 + i * r * 0.28, X = x + way * r * 1.15; line(g, PALE, 2, X, Y, X + way * (30 + ((i * 37) % 50)), Y - 4 + (i % 3) * 3); } g.globalAlpha = 1;
}
/** What he has with him: behind him, and then in front. */
const BACK: Partial<Record<Prop, (g: G) => void>> = {
  fan: (g) => blower(g, 170, 190, 120, 430), fans: (g) => { for (const [x, y, r] of [[95, 110, 80], [260, 80, 62], [110, 300, 88], [620, 74, 60], [765, 120, 84], [748, 310, 92], [265, 225, 46], [610, 215, 44], [430, 45, 40]] as const) blower(g, x, y, r, 0, x < 430 ? 1 : -1); },
  bed: (g) => { poly(g, '#5a0a12', 200, 20, 660, 20, 690, 430, 170, 430); poly(g, PALE, 270, 60, 590, 60, 610, 250, 250, 250); }, mirror: (g) => { g.save(); g.beginPath(); g.ellipse(650, 215, 135, 195, 0, 0, 6.2832); g.clip(); g.fillStyle = '#a7b4bd'; g.fillRect(500, 0, 320, 430); g.translate(1290, 0); g.scale(-1, 1); strutt(g, 470, 55, 3.4, FULL, 'profile', 'tender', 0.4); g.restore(); g.strokeStyle = BRASS; g.lineWidth = 14; g.beginPath(); g.ellipse(650, 215, 135, 195, 0, 0, 6.2832); g.stroke(); },
  balcony: (g) => { for (let r = 0; r < 7; r++) for (let i = 0; i < 46; i++) disc(g, r & 1 ? '#3a0a10' : '#4c0d15', i * 20 + (r & 1) * 10, 330 + r * 17, 8, 10); }, letters: (g) => { for (let i = 0; i < 60; i++) { const x = (i * 137) % 860, y = 420 - ((i * 61) % 190) * (Math.abs(x - 430) / 430); g.save(); g.translate(x, y); g.rotate(((i * 29) % 10) * 0.1 - 0.5); g.fillStyle = i % 3 ? PALE : '#d9c9a6'; g.fillRect(-34, -20, 68, 40); line(g, GREY, 1.5, -34, -20, 0, 4, 34, -20); g.restore(); } },
  carrots: (g) => { for (let i = 0; i < 11; i++) { const x = 40 + i * 78; poly(g, '#e07a2a', x - 14, 300, x + 14, 300, x, 425); for (const e of [-9, 0, 9]) line(g, '#5a8a3a', 5, x, 300, x + e, 245); } }, ruler: (g) => { poly(g, '#d8b46a', 0, 300, 860, 300, 860, 372, 0, 372); for (let i = 0; i < 86; i++) line(g, INK, 2, i * 10 + 5, 300, i * 10 + 5, i % 10 ? 316 : 336); },
  marrow: (g) => { g.save(); g.translate(690, 300); g.rotate(-0.4); g.strokeStyle = '#4f7a34'; g.lineWidth = 84; g.lineCap = 'round'; g.beginPath(); g.arc(0, 80, 120, -2.6, -0.7); g.stroke(); g.strokeStyle = '#86ad52'; g.lineWidth = 9; for (const r of [96, 120, 144]) { g.beginPath(); g.arc(0, 80, r, -2.55, -0.75); g.stroke(); } g.restore(); },
};
const FRONT: Partial<Record<Prop, (g: G) => void>> = {
  iron: (g) => { poly(g, GREY, 90, 330, 790, 330, 770, 358, 120, 358); poly(g, '#33405a', 420, 312, 700, 312, 712, 332, 410, 332); poly(g, INK, 200, 326, 360, 326, 330, 262, 236, 262); poly(g, PALE, 200, 326, 360, 326, 358, 316, 204, 316); line(g, INK, 13, 236, 258, 236, 232, 326, 232, 326, 262); g.globalAlpha = 0.4; for (const x of [230, 270, 310]) line(g, PALE, 6, x, 215, x + 12, 190, x - 4, 165); g.globalAlpha = 1; },
  kitten: (g) => cat(g, 620, 320), weights: (g) => { line(g, GREY, 9, 250, 330, 610, 330); for (const x of [232, 628]) disc(g, INK, x, 330, 13, 26); g.save(); g.translate(770, 300); disc(g, '#c79a80', 0, 0, 26, 32); line(g, '#4a4650', 34, 0, 62, 0, 130); line(g, '#c79a80', 12, -20, 60, -64, 20); line(g, '#c79a80', 12, 20, 60, 64, 20); line(g, INK, 8, -90, 14, 90, 14); disc(g, INK, -92, 14, 14, 44); disc(g, INK, 92, 14, 14, 44); line(g, INK, 3, -9, 8, 9, 8); disc(g, '#9fd0ea', 30, -14, 5, 8); g.restore(); },
  bed: (g) => { poly(g, '#7d0d18', 150, 300, 710, 300, 760, 430, 100, 430); poly(g, PALE, 150, 285, 710, 285, 716, 316, 146, 316); mark(g, 430, 376, 44, INK, PALE); }, balcony: (g) => { poly(g, '#8a8580', 250, 372, 860, 372, 860, 430, 250, 430); poly(g, '#a5a19a', 235, 356, 860, 356, 860, 376, 235, 376); for (let i = 0; i < 9; i++) mark(g, 300 + i * 68, 403, 17, INK, '#a5a19a'); },
  soup: (g) => { disc(g, '#e6e2da', 620, 356, 110, 26); poly(g, '#e6e2da', 530, 350, 710, 350, 670, 412, 570, 412); disc(g, '#b5521f', 620, 350, 92, 18); for (const [x, y] of [[590, 350], [630, 345], [655, 354]] as const) disc(g, '#e08a3a', x, y, 10, 5); line(g, GREY, 7, 660, 352, 730, 270); g.globalAlpha = 0.35; for (const x of [590, 625, 660]) line(g, PALE, 6, x, 318, x + 10, 292, x - 5, 264); g.globalAlpha = 1; },
  deskfan: (g) => { poly(g, '#6b4a30', 0, 384, 860, 384, 860, 430, 0, 430); blower(g, 640, 318, 44, 388, -1); }, dog: (g) => dog(g, 640, 340),
};
function cat(g: G, x: number, y: number) {
  const c = '#d98a3a'; disc(g, c, x, y + 62, 62, 58); disc(g, c, x, y, 46, 40); for (const e of [-1, 1]) { poly(g, c, x + e * 42, y - 12, x + e * 38, y - 62, x + e * 8, y - 36); disc(g, '#f6f1e4', x + e * 17, y - 6, 10, 11); disc(g, INK, x + e * 17, y - 5, 4, 9); disc(g, c, x + e * 26, y + 112, 16, 12); }
  for (const e of [-1, 1]) for (const k of [-6, 2, 10]) line(g, PALE, 1.8, x + e * 16, y + 15 + k * 0.3, x + e * 78, y + 12 + k * 1.5); poly(g, '#7a3a30', x - 6, y + 9, x + 6, y + 9, x, y + 16); line(g, INK, 2, x - 10, y + 24, x, y + 17, x + 10, y + 24); line(g, c, 16, x + 50, y + 100, x + 100, y + 80, x + 96, y + 30);
  g.fillStyle = '#d8b46a'; g.fillRect(x + 20, y - 26, 96, 13); for (let i = 0; i < 10; i++) line(g, INK, 1.4, x + 25 + i * 9.5, y - 26, x + 25 + i * 9.5, y - 20);
}
function dog(g: G, x: number, y: number) {
  const c = '#7a5638'; disc(g, c, x, y + 40, 96, 52); for (const e of [-64, -34, 38, 66]) line(g, c, 22, x + e, y + 60, x + e, y + 100); disc(g, c, x - 92, y - 22, 46, 40); disc(g, '#5a3c26', x - 66, y - 18, 17, 38, 0.2); disc(g, '#94704c', x - 128, y - 8, 30, 20); disc(g, INK, x - 154, y - 16, 9, 8); disc(g, INK, x - 104, y - 34, 6, 7); disc(g, '#fff', x - 106, y - 36, 2); poly(g, '#d8606a', x - 134, y + 10, x - 116, y + 10, x - 122, y + 36); line(g, c, 15, x + 88, y + 10, x + 128, y - 38, x + 116, y - 62);
}
const pics = new Map<string, HTMLCanvasElement>();
function picture(p: Post): HTMLCanvasElement {
  let c = pics.get(p.id); if (c) { const d = document.createElement('canvas'); d.width = W; d.height = H; d.getContext('2d')!.drawImage(c, 0, 0); return d; }
  c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, { pose, mood, prop, wind } = p.art, low = mood === 'lost' || p.id.startsWith('a-');
  if (low) { const k = g.createLinearGradient(0, 0, 0, H); k.addColorStop(0, '#8fa3ad'); k.addColorStop(1, '#5d6b70'); g.fillStyle = k; g.fillRect(0, 0, W, H); if (p.id === 'a-blinds') for (let i = 0; i < 17; i++) { g.save(); g.translate(430, i * 26); g.rotate(((i * 31) % 9) * 0.004 - 0.016); g.fillStyle = '#ece4cc'; g.fillRect(-440, 0, 880, 17); g.restore(); } } else rays(g, W, H, W / 2, H * 0.62, '#7d0d18', '#96141f', 16);
  BACK[prop]?.(g); const right = prop === 'mirror' || prop === 'kitten' || prop === 'soup' || prop === 'dog' || prop === 'deskfan' || prop === 'marrow', x = prop === 'fan' ? 370 : right ? 90 : 255;
  // Afterwards he goes about without the hat, or most of the chin.
  strutt(g, x, 78, 3.35, low ? { ...FULL, cloth: '#7c8a78', trim: '#5f6b5c', red: '#6a7268', dark: '#2b2a2e', back: '#5d6b70' } : FULL, pose, mood, wind); FRONT[prop]?.(g); pics.set(p.id, c); return picture(p);
}
const count = (n: number) => (n > 1e9 ? `${Math.floor(n / 1e9)} billion` : n.toLocaleString('en-US'));
const past = (s: number) => (s < 90 ? 'Just now' : s < 3600 ? `${Math.round(s / 60)} minutes ago` : s < 7200 ? 'An hour ago' : `${Math.round(s / 3600)} hours ago`);

export interface FanHooks { empire: Empire; /** To where he speaks. */ live(): void; /** Draw the page again. */ again(): void }
let leaving = false;
export function fanPage(o: FanHooks, b: Bits): HTMLElement[] {
  const E = o.empire, F = E.save, fell = E.fell, now = E.now, top = document.createElement('canvas'); top.width = 1720; top.height = 380; const g = top.getContext('2d')!;
  if (fell) { g.fillStyle = '#6f7f86'; g.fillRect(0, 0, 1720, 380); } else { rays(g, 1720, 380, 860, 300, '#7d0d18', '#96141f', 26); for (let i = 0; i < 13; i++) if (i !== 6) mark(g, 80 + i * 130, 60, 34, INK, PALE); strutt(g, 690, 46, 3.4, FULL, 'front', 'proud', 1); g.save(); g.scale(2, 2); blower(g, 130, 116, 58, 190); blower(g, 730, 116, 58, 190, -1); g.restore(); }
  if (fell && fell !== 'killed') strutt(g, 690, 46, 3.4, { ...FULL, cloth: '#7c8a78', trim: '#5f6b5c', red: '#6a7268', dark: '#2b2a2e', back: '#6f7f86' }, 'front', 'lost', 0.1);
  const head = fell === 'killed' ? 'Major Biscuit' : fell ? 'Cassius' : STRUTT.name, n = followers(now, fell), todo = (why: string | null, title: string, sub = '') => { if (why) b.tell(why); else b.tell(title, sub); o.again(); };
  const posts = feed(now, fell, E.since).map(({ post: p, ago }) => {
    const shut = !fell && (p.dear ? !F.paid.includes(p.id) : !!p.locked && !F.on), pic = el('div', shut ? 'fans-pic fans-shut' : 'fans-pic', picture(p));
    if (shut) pic.append(el('div', 'fans-over', el('span', '', p.dear ? 'This post is sold separately' : 'This post is for subscribers'), p.dear ? b.act(`Buy for ${cr(p.dear)}`, () => todo(E.buy(p), 'You bought the post'), null, 'primary') : b.act(`Subscribe for ${cr(FEE)}`, () => todo(E.subscribe(), 'You have subscribed'), null, 'primary')));
    return el('article', 'fans-post', pic, el('div', 'fans-text', el('p', '', p.text), el('small', '', `${past(ago)}. Liked by ${count(likes(p, ago, fell))}`), el('ul', 'fans-says', ...p.says.map(([who, t]) => el('li', '', el('b', '', who), t)))));
  });
  const side = fell ? el('div', 'desk-big', el('b', '', 'Free to read'), el('p', '', 'Nobody has to pay for this page any more.'))
    : F.on ? el('div', 'desk-big', el('b', '', 'You are a subscriber'), el('p', '', `${cr(FEE)} every ${EVERY / 60} minutes. Next payment in ${Math.max(1, Math.ceil((F.due - now) / 60))} minutes.`), leaving ? el('footer', '', el('p', '', `Leaving costs ${cr(LEAVING)}. If you leave without paying, armed ships will come after you.`), b.act(`Pay ${cr(LEAVING)} and leave`, () => { leaving = false; todo(E.leave(true), 'You have left StrictlyFans'); }), b.act('Leave without paying', () => { leaving = false; todo(E.leave(false), 'You have left StrictlyFans', 'Retention officers are on their way.'); }), b.act('Stay', () => { leaving = false; o.again(); }, null, 'primary')) : el('footer', '', b.act('Cancel the subscription', () => { leaving = true; o.again(); })))
      : el('div', 'desk-big', el('b', '', 'Subscribe'), el('p', '', `${cr(FEE)} every ${EVERY / 60} minutes. You can see every post for subscribers, and it gets you backstage at the Grand Parade.`), el('footer', '', b.act(`Subscribe for ${cr(FEE)}`, () => todo(E.subscribe(), 'You have subscribed', 'Backstage at the Grand Parade is open to you.'), E.short(FEE), 'primary')));
  return [el('div', 'fans', el('div', '', el('div', 'fans-top', top), el('div', 'fans-who', el('b', '', head), el('span', '', `${count(n)} ${n === 1 ? 'subscriber' : 'subscribers'}`)), el('div', 'fans-feed', ...posts)), el('aside', 'fans-side', side, el('div', 'desk-big', el('b', '', 'The Grand Parade'), el('p', '', fell ? 'He does not speak there any more. You can go and look round.' : 'He speaks there all day, in space over the Dominion’s capital. You can walk in.'), el('footer', '', b.act('Appear there', () => o.live())))))];
}
