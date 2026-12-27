import * as THREE from 'three';
import { Rng } from '../core/rng';
import type { HullStyle } from '../universe/civ';

/**
 * Every written thing in a town, on one sheet drawn once. Red is lettering, green ornament, blue the
 * light and shade of the board behind; colours come from whoever hangs the sign, so one sheet serves
 * a hundred shops that all look painted by different people.
 */
export type Cell = readonly [u0: number, v0: number, u1: number, v1: number];
export type Trade = 'cup' | 'boot' | 'blades' | 'fish' | 'book' | 'cog' | 'key' | 'loaf' | 'bowl' | 'leaf' | 'eye' | 'moon' | 'flask' | 'hat' | 'lamp' | 'star';
const TRADES: readonly Trade[] = ['cup', 'boot', 'blades', 'fish', 'book', 'cog', 'key', 'loaf', 'bowl', 'leaf', 'eye', 'moon', 'flask', 'hat', 'lamp', 'star'];

const SHOPS: readonly (readonly [string, Trade])[] = [
  ['The Patient Kettle', 'cup'], ['Tea, Eventually', 'cup'], ['Second Helpings', 'bowl'], ['Mostly Noodles', 'bowl'], ['Half Past Soup', 'bowl'], ['Warm Pies', 'loaf'], ['Yesterday\'s Bread', 'loaf'], ['Bread & Remarks', 'loaf'],
  ['Fish, Allegedly', 'fish'], ['The Honest Eel', 'fish'], ['Nearly New Boots', 'boot'], ['Odd Socks & Sons', 'boot'], ['Same Feet Shoes', 'boot'], ['Haircuts While You Wait', 'blades'], ['A Little Off', 'blades'], ['Bolts, Loose', 'cog'],
  ['Small Engines', 'cog'], ['Gravity Repairs', 'cog'], ['It Was Like That', 'cog'], ['Keys Cut, Excuses Made', 'key'], ['Lost Property', 'key'], ['Left Luggage', 'key'], ['Books by Weight', 'book'], ['Maps, Mostly Right', 'book'], ['Stamps & Regrets', 'book'],
  ['Fern & Nephew', 'leaf'], ['Plants That Listen', 'leaf'], ['Air, Fresh', 'leaf'], ['The Quiet Optician', 'eye'], ['Second Sight', 'eye'], ['Moon Cheese (Local)', 'moon'], ['Beds & Lullabies', 'moon'], ['The Late Shop', 'moon'],
  ['Mild Remedies', 'flask'], ['Tonics', 'flask'], ['Soap', 'flask'], ['Sensible Hats', 'hat'], ['Hats, Reconsidered', 'hat'], ['Umbrellas (Hopeful)', 'hat'], ['Lamp Doctor', 'lamp'], ['Bright Ideas', 'lamp'], ['Wicks & Wires', 'lamp'],
  ['Nothing Over Nine', 'star'], ['Curios', 'star'], ['Gifts for Aunts', 'star'], ['Tailor of Two Towns', 'blades'], ['Hull Paint, Any Grey', 'cog'], ['The Understudy', 'star'],
];
const OWN: Record<HullStyle, readonly (readonly [string, Trade])[]> = {
  brass: [['Guild of Clerks', 'book'], ['Spice, By the Sack', 'flask'], ['Weights & Measures', 'cog'], ['The Brass Neck', 'hat'], ['Caravan Outfitters', 'boot'], ['Coin & Counsel', 'key']],
  clean: [['Studio Nine', 'star'], ['Plain Goods', 'star'], ['Desk Lunch', 'bowl'], ['Form Eleven', 'book'], ['The Window Seat', 'cup'], ['Repair Clinic', 'cog']],
  patched: [['Parts & Other Parts', 'cog'], ['Welds, Cheap', 'lamp'], ['No Questions Pawn', 'key'], ['Scrap to You', 'cog'], ['Hot Things on Sticks', 'fish'], ['Fuel & Biscuits', 'loaf']],
  crystal: [['Tuning Fork & Knife', 'bowl'], ['Resonance Repairs', 'cog'], ['The Still Note', 'cup'], ['Prisms, Polished', 'eye'], ['House of Hum', 'star'], ['Facets', 'star']],
  organic: [['Moss & Daughters', 'leaf'], ['The Slow Seed', 'leaf'], ['Broth of the Day', 'bowl'], ['Honey, Mostly', 'flask'], ['Root Cellar', 'loaf'], ['The Compost Heap', 'cup']],
};
const TALL = ['NOODLES', 'ROOMS', 'TEA', 'REPAIRS', 'BATHS', 'ARCADE', 'LATE', 'THEATRE', 'PARTS', 'SOUP', 'CLINIC', 'HOTEL', 'BOOKS', 'DANCE', 'PIES', 'MUSIC'] as const;
const WAYS = ['PORT', 'MARKET', 'OLD TOWN', 'GARDENS', 'EXCHANGE', 'FERRY', 'LANTERN ROW', 'WORKS', 'BATHS', 'HIGH TOWN', 'THE STEPS', 'NIGHT MARKET', 'LIBRARY', 'TRAMS', 'TOWN HALL', 'LONG LANE'] as const;
const BILLS: readonly (readonly [string, string, 'moon' | 'ship' | 'bowl' | 'boot' | 'wave' | 'eye' | 'bed' | 'city'])[] = [
  ['VISIT THE OTHER MOON', 'It is quieter there', 'moon'], ['YOUR SHIP MISSES YOU', 'Hangars by the night, at the port', 'ship'], ['HAVE YOU EATEN?', 'Mostly Noodles, two streets that way', 'bowl'], ['NEW SHOES, SAME FEET', 'Same Feet Shoes', 'boot'],
  ['DRINK WATER', 'A reminder from the Water Board', 'wave'], ['SOMEBODY SAW THAT', 'Neighbourhood Watch', 'eye'], ['SLEEP. STILL FREE.', 'Beds & Lullabies', 'bed'], ['STAY A WHILE', 'Your city council, with some pride', 'city'],
];
const SANS = '"Barlow Semi Condensed", "Arial Narrow", "Liberation Sans Narrow", sans-serif', SERIF = 'Georgia, "DejaVu Serif", "Liberation Serif", serif', MONO = '"Courier New", "DejaVu Sans Mono", monospace';
const FACE: Record<HullStyle, readonly string[]> = {
  brass: [`600 46px ${SERIF}`, `italic 600 46px ${SERIF}`, `600 48px ${SANS}`], clean: [`500 46px ${SANS}`, `600 48px ${SANS}`, `400 44px ${SANS}`], patched: [`700 42px ${MONO}`, `600 50px ${SANS}`, `700 46px ${SANS}`],
  crystal: [`500 44px ${SANS}`, `italic 500 46px ${SANS}`, `italic 400 44px ${SERIF}`], organic: [`italic 500 46px ${SERIF}`, `500 46px ${SANS}`, `600 44px ${SERIF}`],
};
/** Board, letters, ornament. */
const BG = '#000080', INK = '#ff0080', ORN = '#00ff80';
const S = 2048;

export class CitySigns {
  readonly tex: THREE.CanvasTexture;
  readonly shops: { name: string; trade: Trade; cell: Cell }[] = [];
  readonly blades = new Map<Trade, Cell>();
  readonly tall: Cell[] = [];
  readonly bills: Cell[] = [];
  readonly ways: { name: string; cell: Cell }[] = [];
  readonly arrow: Cell;
  readonly emblem: Cell;
  readonly notice: Cell[] = [];
  readonly plain: Cell;
  private c = document.createElement('canvas');
  private dead = false;

  /** `size` in pixels a side. Layout is worked out at once; the drawing is done by `draw`, a little at a time. */
  constructor(private style: HullStyle, private seed: number, private size = 2048) {
    this.c.width = this.c.height = size;
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.anisotropy = 8;
    this.tex.generateMipmaps = true;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    const r = new Rng(seed ^ 0x51f7), pool = SHOPS.slice(), names = OWN[style].slice();
    while (names.length < 36) names.push(pool.splice(Math.floor(r.next() * pool.length), 1)[0]!);
    names.forEach(([name, trade], i) => this.shops.push({ name, trade, cell: cell((i % 4) * 512, Math.floor(i / 4) * 64, 512, 64) }));
    TRADES.forEach((t, i) => this.blades.set(t, cell(i * 128, 576, 128, 128)));
    WAYS.forEach((name, i) => this.ways.push({ name, cell: cell((i % 8) * 256, 704 + Math.floor(i / 8) * 64, 256, 64) }));
    this.arrow = cell(0, 832, 64, 64);
    this.emblem = cell(64, 832, 128, 128);
    this.plain = cell(200, 840, 16, 16);
    for (let i = 0; i < 6; i++) this.notice.push(cell(256 + i * 128, 832, 128, 192));
    TALL.forEach((_, i) => this.tall.push(cell(i * 128, 1024, 128, 512)));
    BILLS.forEach((_, i) => this.bills.push(cell((i % 4) * 512, 1536 + Math.floor(i / 4) * 256, 512, 256)));
  }

  *draw(): Generator<void, void> {
    const g = this.c.getContext('2d')!;
    g.setTransform(this.size / S, 0, 0, this.size / S, 0, 0);
    g.fillStyle = BG;
    g.fillRect(0, 0, S, S);
    g.textBaseline = 'middle';
    const faces = FACE[this.style], r = new Rng(this.seed ^ 0x6c1f), glyphs = script(this.style, r);
    const write = (s: string, x: number, y: number, w: number, font: string, fill = INK, align: CanvasTextAlign = 'center') => { g.font = font; g.fillStyle = fill; g.textAlign = align; g.fillText(s, x, y, w); };
    const line = (x: number, y: number, h: number, n: number, fill: string) => { g.strokeStyle = fill; g.lineWidth = h * 0.13; g.lineCap = this.style === 'organic' || this.style === 'clean' ? 'round' : 'butt'; for (let i = 0; i < n; i++) glyphs[Math.floor(r.next() * glyphs.length)]!(g, x + i * h * 0.86, y, h); };
    for (let i = 0; i < this.shops.length; i++) {
      const x = (i % 4) * 512, y = Math.floor(i / 4) * 64, kind = r.int(0, 3), font = r.pick(faces);
      g.save(); g.beginPath(); g.rect(x, y, 512, 64); g.clip();
      if (kind === 0) { g.strokeStyle = ORN; g.lineWidth = 3; g.strokeRect(x + 7, y + 7, 498, 50); }
      if (kind === 1) { g.fillStyle = ORN; g.fillRect(x, y + 57, 512, 7); g.fillRect(x, y, 512, 4); }
      const name = r.chance(0.35) ? this.shops[i]!.name.toUpperCase() : this.shops[i]!.name;
      if (kind === 2) { line(x + 14, y + 16, 32, 3, ORN); write(name, x + 304, y + 34, 380, font); }
      else if (kind === 3) { icon(g, this.shops[i]!.trade, x + 40, y + 32, 22); write(name, x + 285, y + 34, 420, font); }
      else write(name, x + 256, y + 34, 470, font);
      g.restore();
      if (i % 6 === 5) yield;
    }
    TRADES.forEach((t, i) => {
      const x = i * 128 + 64, y = 640;
      g.strokeStyle = ORN; g.lineWidth = 5;
      if (this.style === 'crystal') { g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + Math.cos(k * 1.047) * 57, y + Math.sin(k * 1.047) * 57); g.closePath(); g.stroke(); } else if (this.style === 'patched' || this.style === 'clean') g.strokeRect(x - 56, y - 56, 112, 112); else { g.beginPath(); g.arc(x, y, 56, 0, 6.3); g.stroke(); }
      icon(g, t, x, y - 6, 34);
      line(x - 30, y + 34, 13, 5, INK);
    });
    yield;
    WAYS.forEach((w, i) => write(w, (i % 8) * 256 + 128, 738 + Math.floor(i / 8) * 64, 236, `600 44px ${SANS}`));
    // Arrow, pointing the way a reader's right hand is.
    g.fillStyle = INK; g.beginPath(); for (const [px, py] of [[8, 25], [34, 25], [34, 10], [58, 32], [34, 54], [34, 39], [8, 39]] as const) g.lineTo(px, 832 + py); g.fill();
    // The town's own emblem: spokes, rings, or something like a leaf.
    g.save(); g.translate(128, 896); g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 7;
    const n = r.int(3, 8), rim = r.range(26, 40);
    g.beginPath(); g.arc(0, 0, rim, 0, 6.3); g.stroke();
    for (let i = 0; i < n; i++) { g.rotate(6.2832 / n); g.beginPath(); if (n % 2) { g.moveTo(0, -10); g.lineTo(9, -rim + 2); g.lineTo(-9, -rim + 2); } else g.arc(0, -rim - 8, 7, 0, 6.3); g.fill(); }
    g.restore();
    for (let i = 0; i < 6; i++) {
      const x = 256 + i * 128, y = 832;
      write(['PIANO', 'LOST CAT', 'TIMES', 'TONIGHT', 'WANTED', 'CLASSES'][i]!, x + 64, y + 26, 112, `600 30px ${SANS}`);
      if (i === 1) icon(g, 'eye', x + 64, y + 76, 26); else if (i === 3) icon(g, 'star', x + 64, y + 76, 28); else if (i === 0) for (let k = 0; k < 7; k++) { g.fillStyle = INK; g.fillRect(x + 22 + k * 12, y + 52, 9, 44); }
      else for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? ORN : INK; g.fillRect(x + 14, y + 52 + k * 13, 100 - r.int(0, 30), 6); }
      for (let k = 0; k < 4; k++) line(x + 14, y + 116 + k * 18, 11, r.int(6, 10), k % 2 ? ORN : INK);
    }
    yield;
    for (let i = 0; i < TALL.length; i++) {
      const x = i * 128, y = 1024, w = TALL[i]!, own = i % 3 === 2, k = own ? 5 : w.length, step = Math.min(92, 440 / k);
      g.strokeStyle = ORN; g.lineWidth = 6; g.strokeRect(x + 10, y + 10, 108, 492);
      if (own) { for (let j = 0; j < 4; j++) line(x + 32, y + 40 + j * 92, 70, 1, INK); write(w, x + 64, y + 462, 96, `600 40px ${SANS}`); }
      else for (let j = 0; j < k; j++) write(w[j]!, x + 64, y + 256 + (j - (k - 1) / 2) * step, 90, `600 ${Math.round(step * 0.98)}px ${SANS}`);
      if (i % 5 === 4) yield;
    }
    for (let i = 0; i < BILLS.length; i++) {
      const x = (i % 4) * 512, y = 1536 + Math.floor(i / 4) * 256, [a, b, pic] = BILLS[i]!;
      g.save(); g.beginPath(); g.rect(x, y, 512, 256); g.clip();
      const sky = g.createLinearGradient(x, y, x + 180, y + 256); sky.addColorStop(0, '#000048'); sky.addColorStop(1, '#0000e0'); g.fillStyle = sky; g.fillRect(x, y, 512, 256);
      picture(g, pic, x, y, r);
      const words = a.split(' '), half = words.length > 2 ? Math.ceil(words.length / 2) : 1, left = pic === 'moon' || pic === 'ship' || pic === 'eye' || pic === 'bowl', tx = left ? x + 24 : x + 488, al: CanvasTextAlign = left ? 'left' : 'right';
      write(words.slice(0, half).join(' '), tx, y + 60, 330, `600 62px ${SANS}`, INK, al); write(words.slice(half).join(' '), tx, y + 122, 330, `600 62px ${SANS}`, INK, al);
      write(b, tx, y + 226, 460, `500 27px ${SANS}`, INK, al);
      g.restore();
      if (i % 2) yield;
    }
    this.tex.needsUpdate = true;
  }
  /** Once the game's typeface has arrived, letters are drawn again with it. */
  refine(run: (g: Generator<void, void>) => void) {
    void Promise.all(['400', '500', '600'].map((w) => document.fonts?.load(`${w} 40px "Barlow Semi Condensed"`))).then(() => { if (!this.dead) run(this.draw()); }).catch(() => undefined);
  }
  dispose() { this.dead = true; this.tex.dispose(); this.c.width = this.c.height = 1; }
}

const cell = (x: number, y: number, w: number, h: number): Cell => [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];

type Ctx = CanvasRenderingContext2D;
/** Letters nobody here can read: a dozen shapes in a people's own hand, each drawn in a square of height h. */
function script(style: HullStyle, r: Rng): ((g: Ctx, x: number, y: number, h: number) => void)[] {
  return Array.from({ length: 14 }, () => {
    const seed = r.seed();
    return (g: Ctx, x: number, y: number, h: number) => {
      const q = new Rng(seed), w = h * 0.62, P = (i: number, j: number) => [x + (i / 2) * w, y + (j / 3) * h] as const, dot = (i: number, j: number) => { const [a, b] = P(i, j); g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(a, b, h * 0.085, 0, 6.3); g.fill(); };
      g.beginPath();
      if (style === 'brass') { g.moveTo(...P(0, 0)); g.lineTo(...P(2, 0)); g.moveTo(...P(q.int(0, 2), 0)); g.lineTo(...P(q.int(0, 2), 3)); g.lineTo(...P(q.int(0, 2), 1.5)); g.stroke(); dot(q.int(0, 2), 2); }
      else if (style === 'clean') { const [cx, cy] = P(1, 1.5), a = q.int(0, 3) * 1.5708; g.arc(cx, cy, h * 0.3, a, a + q.pick([3.14, 4.7])); g.stroke(); if (q.chance(0.6)) { g.beginPath(); g.moveTo(...P(1, 0)); g.lineTo(...P(1, 3)); g.stroke(); } else dot(1, 1.5); }
      else if (style === 'patched') { for (let k = 0; k < 6; k++) if (q.chance(0.55)) { const [a, b] = P((k % 2) * 1.1, Math.floor(k / 2)); g.rect(a, b, w * 0.42, h * 0.27); } g.fillStyle = g.strokeStyle; g.fill(); g.beginPath(); g.moveTo(...P(0, 3)); g.lineTo(...P(2, 3)); g.stroke(); }
      else if (style === 'crystal') { const m = q.int(0, 2); g.moveTo(...P(m, 0)); g.lineTo(...P(2, 1.5 + q.next())); g.lineTo(...P(1, 3)); if (q.chance(0.6)) g.closePath(); else g.lineTo(...P(0, 1.5)); g.stroke(); }
      else { const [cx, cy] = P(1, 1.5); let a = q.range(0, 6); g.moveTo(cx, cy); for (let k = 0; k < 14; k++) { a += 0.45; g.lineTo(cx + Math.cos(a) * h * 0.03 * k, cy + Math.sin(a) * h * 0.036 * k); } g.stroke(); if (q.chance(0.5)) dot(2, 0); }
    };
  });
}

/** Small pictures for people who do not read. */
function icon(g: Ctx, t: Trade, x: number, y: number, s: number) {
  g.save(); g.translate(x, y); g.scale(s / 10, s / 10); g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 1.8; g.lineJoin = 'round'; g.lineCap = 'round';
  const poly = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.closePath(); g.fill(); }, line = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!); g.stroke(); }, disc = (a: number, b: number, r: number, c = INK) => { g.fillStyle = c; g.beginPath(); g.arc(a, b, r, 0, 6.3); g.fill(); g.fillStyle = INK; }, arc = (a: number, b: number, r: number, f: number, e: number) => { g.beginPath(); g.arc(a, b, r, f, e); g.stroke(); };
  if (t === 'cup') { poly(-7, -3, 5, -3, 3, 7, -5, 7); arc(6, 1, 3, -1.4, 1.6); line(-4, -6, -3, -9); line(1, -6, 2, -9); }
  else if (t === 'boot') poly(-5, -9, 2, -9, 2, 1, 8, 4, 8, 8, -5, 8);
  else if (t === 'blades') { line(-5, -8, 4, 4); line(5, -8, -4, 4); arc(-5, 6, 2.6, 0, 6.3); arc(5, 6, 2.6, 0, 6.3); }
  else if (t === 'fish') { g.beginPath(); g.ellipse(-1, 0, 7, 4.4, 0, 0, 6.3); g.fill(); poly(4, 0, 10, -5, 10, 5); disc(-5, -1, 0.9, BG); }
  else if (t === 'book') { poly(-9, -6, -1, -4, -1, 7, -9, 5); poly(9, -6, 1, -4, 1, 7, 9, 5); }
  else if (t === 'cog') { for (let i = 0; i < 8; i++) { g.rotate(0.7854); poly(-1.7, -9, 1.7, -9, 2.2, -5, -2.2, -5); } disc(0, 0, 6.4); disc(0, 0, 2.6, BG); }
  else if (t === 'key') { arc(-5, 0, 3.4, 0, 6.3); line(-1.5, 0, 9, 0); line(6, 0, 6, 4); line(9, 0, 9, 3.4); }
  else if (t === 'loaf') { g.beginPath(); g.ellipse(0, 1, 9, 6, 0, 3.14, 6.3); g.lineTo(8, 6); g.lineTo(-8, 6); g.fill(); g.strokeStyle = BG; line(-4, -2, -2, 2); line(0, -3, 2, 1); line(4, -2, 6, 2); }
  else if (t === 'bowl') { g.beginPath(); g.arc(0, 0, 8.5, 0, 3.15); g.fill(); line(-2, -2, 6, -9); line(1, -2, 8, -8); }
  else if (t === 'leaf') { g.beginPath(); g.moveTo(-7, 7); g.quadraticCurveTo(-8, -8, 8, -8); g.quadraticCurveTo(8, 7, -7, 7); g.fill(); g.strokeStyle = BG; line(-8, 8, 4, -4); }
  else if (t === 'eye') { g.beginPath(); g.moveTo(-10, 0); g.quadraticCurveTo(0, -10, 10, 0); g.quadraticCurveTo(0, 10, -10, 0); g.fill(); disc(0, 0, 3.6, BG); disc(0, 0, 1.6); }
  else if (t === 'moon') { disc(0, 0, 8.5); disc(4, -2, 7, BG); disc(5, 5, 1); }
  else if (t === 'flask') { poly(-2, -9, 2, -9, 2, -2, 7, 8, -7, 8, -2, -2); g.fillStyle = BG; disc(0, 4, 1.4, BG); }
  else if (t === 'hat') { poly(-5, 3, -4, -8, 4, -8, 5, 3); g.beginPath(); g.ellipse(0, 4, 10, 2.4, 0, 0, 6.3); g.fill(); }
  else if (t === 'lamp') { disc(0, -2, 5.6); poly(-2.6, 3, 2.6, 3, 2, 8, -2, 8); for (let i = 0; i < 5; i++) { const a = -3.14 + (i * 3.14) / 4; line(Math.cos(a) * 7.6, -2 + Math.sin(a) * 7.6, Math.cos(a) * 10, -2 + Math.sin(a) * 10); } }
  else { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * 0.6283 - 1.5708, k = i % 2 ? 4 : 9.5; g.lineTo(Math.cos(a) * k, Math.sin(a) * k); } g.fill(); }
  g.restore();
}

/** The picture half of a billboard. */
function picture(g: Ctx, k: string, x: number, y: number, r: Rng) {
  const disc = (a: number, b: number, s: number, c: string) => { g.fillStyle = c; g.beginPath(); g.arc(x + a, y + b, s, 0, 6.3); g.fill(); };
  if (k === 'moon') { for (let i = 0; i < 40; i++) disc(r.range(0, 512), r.range(0, 256), r.range(0.8, 2.2), INK); disc(408, 128, 86, ORN); disc(384, 108, 74, '#80ff80'); for (const [a, b, s] of [[430, 160, 13], [370, 90, 10], [400, 190, 8], [446, 100, 9]] as const) disc(a, b, s, '#00a060'); disc(296, 52, 12, INK); }
  else if (k === 'ship') { g.fillStyle = ORN; g.beginPath(); for (const [a, b] of [[300, 176], [390, 96], [486, 70], [440, 150], [352, 196]] as const) g.lineTo(x + a, y + b); g.fill(); g.fillStyle = INK; g.beginPath(); for (const [a, b] of [[414, 98], [452, 88], [430, 122]] as const) g.lineTo(x + a, y + b); g.fill(); g.strokeStyle = INK; g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x + 300 - i * 16, y + 190 + i * 9); g.lineTo(x + 250 - i * 22, y + 212 + i * 7); g.stroke(); } }
  else if (k === 'bowl') { g.fillStyle = ORN; g.beginPath(); g.arc(x + 404, y + 118, 88, 0, 3.1416); g.fill(); g.fillRect(x + 366, y + 200, 76, 14); g.strokeStyle = INK; g.lineWidth = 6; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(x + 336 + i * 26, y + 116); g.bezierCurveTo(x + 326 + i * 26, y + 90, x + 352 + i * 26, y + 80, x + 340 + i * 26, y + 48); g.stroke(); } g.lineWidth = 7; g.beginPath(); g.moveTo(x + 372, y + 110); g.lineTo(x + 500, y + 22); g.moveTo(x + 392, y + 112); g.lineTo(x + 508, y + 44); g.stroke(); }
  else if (k === 'boot') { g.fillStyle = ORN; for (const o of [0, 74]) { g.beginPath(); for (const [a, b] of [[30, 40], [72, 40], [74, 130], [128, 154], [130, 184], [30, 184]] as const) g.lineTo(x + a + o * 0.75, y + b + o * 0.2); g.fill(); g.fillStyle = INK; } }
  else if (k === 'wave') { for (let j = 0; j < 5; j++) { g.strokeStyle = j % 2 ? INK : ORN; g.lineWidth = 11; g.beginPath(); for (let i = 0; i <= 26; i++) g.lineTo(x + i * 7, y + 70 + j * 34 + Math.sin(i * 0.75 + j) * 12); g.stroke(); } }
  else if (k === 'eye') { g.fillStyle = ORN; g.beginPath(); g.moveTo(x + 280, y + 128); g.quadraticCurveTo(x + 388, y + 10, x + 498, y + 128); g.quadraticCurveTo(x + 388, y + 246, x + 280, y + 128); g.fill(); disc(388, 128, 46, '#000030'); disc(388, 128, 22, INK); disc(400, 114, 8, '#ffff80'); }
  else if (k === 'bed') { disc(96, 84, 48, ORN); disc(120, 70, 42, '#000070'); g.fillStyle = INK; g.fillRect(x + 28, y + 180, 170, 18); g.fillRect(x + 28, y + 146, 12, 66); g.fillRect(x + 186, y + 164, 12, 48); g.fillStyle = ORN; g.fillRect(x + 48, y + 160, 40, 20); g.fillRect(x + 92, y + 152, 94, 28); }
  else for (let i = 0; i < 12; i++) { const h = r.range(40, 170); g.fillStyle = i % 3 ? ORN : INK; g.fillRect(x + 10 + i * 16, y + 256 - h - 40, 14, h + 40); }
}
