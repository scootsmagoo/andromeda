import * as THREE from 'three';
import { Rng } from '../core/rng';
import { BILLS, bill, mark, type Inks } from './strutt';
import type { HullStyle } from '../universe/civ';
import { PEOPLE_IDS, type PeopleId } from '../universe/peoples';

/**
 * Every written thing in a town, on one sheet drawn once. Red is lettering, green ornament, blue the
 * light and shade of the board behind; colours come from whoever hangs the sign, so one sheet serves
 * a hundred shops that all look painted by different people.
 */
export type Cell = readonly [u0: number, v0: number, u1: number, v1: number];
export type Trade = 'cup' | 'boot' | 'blades' | 'fish' | 'book' | 'cog' | 'key' | 'loaf' | 'bowl' | 'leaf' | 'eye' | 'moon' | 'flask' | 'hat' | 'lamp' | 'star';

const SHOPS: readonly (readonly [string, Trade])[] = [
  ['The Copper Kettle', 'cup'], ['Harl\'s Tea Room', 'cup'], ['Corner Kitchen', 'bowl'], ['Noodles', 'bowl'], ['Soup & Rice', 'bowl'], ['Pies', 'loaf'], ['Early Bakery', 'loaf'], ['Bread', 'loaf'],
  ['Quay Fish', 'fish'], ['Smoked Eel', 'fish'], ['Boots Mended', 'boot'], ['Wool & Linen', 'boot'], ['Ostrey Shoes', 'boot'], ['Barber', 'blades'], ['Knives Ground', 'blades'], ['Bolts & Bearings', 'cog'],
  ['Small Engines', 'cog'], ['Lift Repairs', 'cog'], ['Pump Works', 'cog'], ['Keys Cut', 'key'], ['Lock & Hinge', 'key'], ['Left Luggage', 'key'], ['Second Hand Books', 'book'], ['Charts & Maps', 'book'], ['Stamps & Paper', 'book'],
  ['Fern House', 'leaf'], ['Seeds & Bulbs', 'leaf'], ['Greengrocer', 'leaf'], ['Optician', 'eye'], ['Lenses', 'eye'], ['Cheese', 'moon'], ['Beds & Blankets', 'moon'], ['The Late Shop', 'moon'],
  ['Apothecary', 'flask'], ['Tonics', 'flask'], ['Soap & Oils', 'flask'], ['Hats', 'hat'], ['Fell & Marrow Hats', 'hat'], ['Umbrellas', 'hat'], ['Lamp Repairs', 'lamp'], ['Lanterns', 'lamp'], ['Wicks & Wires', 'lamp'],
  ['Hardware', 'star'], ['Curios', 'star'], ['Gifts', 'star'], ['Tailor', 'blades'], ['Hull Paint', 'cog'], ['Instruments', 'star'],
];
const OWN: Record<HullStyle, readonly (readonly [string, Trade])[]> = {
  brass: [['Guild of Clerks', 'book'], ['Spice by the Sack', 'flask'], ['Weights & Measures', 'cog'], ['The Brass Hat', 'hat'], ['Caravan Outfitters', 'boot'], ['Coin & Counsel', 'key']],
  clean: [['Studio Nine', 'star'], ['Plain Goods', 'star'], ['Lunch', 'bowl'], ['Form Eleven', 'book'], ['The Window Seat', 'cup'], ['Repair Clinic', 'cog']],
  patched: [['Parts', 'cog'], ['Welding', 'lamp'], ['Pawnbroker', 'key'], ['Scrap Bought', 'cog'], ['Grill', 'fish'], ['Fuel & Biscuits', 'loaf']],
  crystal: [['The Tuning Fork', 'bowl'], ['Resonance Repairs', 'cog'], ['The Still Note', 'cup'], ['Prisms Polished', 'eye'], ['House of Hum', 'star'], ['Facets', 'star']],
  organic: [['Moss & Daughters', 'leaf'], ['The Slow Seed', 'leaf'], ['Broth', 'bowl'], ['Honey', 'flask'], ['Root Cellar', 'loaf'], ['The Hollow Log', 'cup']],
  iron: [['Permitted Goods', 'star'], ['Straight & Sons', 'blades'], ['Ministry of Lunch', 'bowl'], ['Official Hats', 'hat'], ['The Raised Chin', 'cup'], ['Lost Opinions', 'key']],
};
const ICONS: readonly Trade[] = ['cup', 'boot', 'blades', 'fish', 'book', 'cog', 'key', 'loaf', 'bowl', 'leaf', 'eye', 'moon', 'flask', 'hat', 'lamp', 'star'];
const WAYS = ['PORT', 'TRAMS'] as const;
const SANS = '"Barlow Semi Condensed", "Arial Narrow", "Liberation Sans Narrow", sans-serif', SERIF = 'Georgia, "DejaVu Serif", "Liberation Serif", serif', MONO = '"Courier New", "DejaVu Sans Mono", monospace';
const FACE: Record<HullStyle, readonly string[]> = {
  brass: [`600 46px ${SERIF}`, `italic 600 46px ${SERIF}`, `600 48px ${SANS}`], clean: [`500 46px ${SANS}`, `600 48px ${SANS}`, `400 44px ${SANS}`], patched: [`700 42px ${MONO}`, `600 50px ${SANS}`, `700 46px ${SANS}`],
  crystal: [`500 44px ${SANS}`, `italic 500 46px ${SANS}`, `italic 400 44px ${SERIF}`], organic: [`italic 500 46px ${SERIF}`, `500 46px ${SANS}`, `600 44px ${SERIF}`],
  iron: [`700 48px ${SANS}`, `700 46px ${SANS}`, `700 50px ${SANS}`],
};
/** Board, letters, ornament. */
const BG = '#000080', INK = '#ff0080', ORN = '#00ff80', BLACK = '#ffff80';
/** Red board, cream ink and black, as the Dominion's posters are printed. */
const PRINT: Inks = { back: BG, red: BG, skin: INK, hair: INK, trim: INK, shade: BLACK, cloth: BLACK, dark: BLACK };
const S = 2048;
const cell = (x: number, y: number, w: number, h: number): Cell => [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];

export class CitySigns {
  readonly tex: THREE.CanvasTexture;
  readonly shops: { name: string; trade: Trade; cell: Cell }[] = [];
  readonly ways: { name: string; cell: Cell }[] = [];
  readonly arrow: Cell;
  readonly emblem: Cell;
  readonly plain: Cell;
  /** Posters, where the town is of a kind to put them up: 3 wide to 4 high. */
  readonly bills: Cell[] = [];
  /** What each trade hangs out for people who cannot read. */
  readonly icons = Object.fromEntries(ICONS.map((t, i) => [t, cell(256 + i * 108, 840, 108, 108)])) as Record<Trade, Cell>;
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
    WAYS.forEach((name, i) => this.ways.push({ name, cell: cell((i % 8) * 256, 704 + Math.floor(i / 8) * 64, 256, 64) }));
    this.arrow = cell(0, 832, 64, 64);
    this.emblem = cell(64, 832, 128, 128);
    this.plain = cell(200, 840, 16, 16);
    if (style === 'iron') for (let i = 0; i < BILLS; i++) this.bills.push(cell(i * 192, 1792, 192, 256));
  }

  private own = new Map<PeopleId, CitySigns>();
  /** The same sheet as a people's quarter uses it: over a door there, the name is in their own hand. */
  of(p: PeopleId): CitySigns {
    let s = this.own.get(p);
    if (!s) { s = Object.create(this, { shops: { value: Array.from({ length: 6 }, (_, i) => ({ name: '', trade: TRADES[(i * 5 + PEOPLE_IDS.indexOf(p)) % TRADES.length]!, cell: cell(...folkCell(PEOPLE_IDS.indexOf(p) * 6 + i), 512, 64) })) } }) as CitySigns; this.own.set(p, s); }
    return s;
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
    yield;
    WAYS.forEach((w, i) => write(w, (i % 8) * 256 + 128, 738 + Math.floor(i / 8) * 64, 236, `600 44px ${SANS}`));
    // Arrow, pointing the way a reader's right hand is.
    g.fillStyle = INK; g.beginPath(); for (const [px, py] of [[8, 25], [34, 25], [34, 10], [58, 32], [34, 54], [34, 39], [8, 39]] as const) g.lineTo(px, 832 + py); g.fill();
    // The town's own emblem: spokes, rings, or something like a leaf.
    g.save(); g.translate(128, 896); g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 7;
    const n = r.int(3, 8), rim = r.range(26, 40), iron = this.style === 'iron';
    if (iron) { mark(g, 0, 0, 60, BLACK, INK, true); } else {
    g.beginPath(); g.arc(0, 0, rim, 0, 6.3); g.stroke();
    for (let i = 0; i < n; i++) { g.rotate(6.2832 / n); g.beginPath(); if (n % 2) { g.moveTo(0, -10); g.lineTo(9, -rim + 2); g.lineTo(-9, -rim + 2); } else g.arc(0, -rim - 8, 7, 0, 6.3); g.fill(); } }
    g.restore();
    if (iron) for (let i = 0; i < BILLS; i++) { g.save(); g.translate(i * 192, 1792); bill(g, i, 192, 256, PRINT, SANS); g.restore(); }
    ICONS.forEach((t, i) => icon(g, t, 256 + i * 108 + 54, 894, 38));
    for (const [k, p] of PEOPLE_IDS.entries()) {
      const own = script(HAND[p], new Rng(0x51 + k * 977)), q = new Rng(this.seed ^ (k * 7919 + 5)), soft = HAND[p] === 'organic' || HAND[p] === 'clean';
      for (let i = 0; i < 6; i++) {
        const [x, y] = folkCell(k * 6 + i), n = q.int(5, 9), w = 512 - 90, step = Math.min(44, w / n);
        g.save(); g.beginPath(); g.rect(x, y, 512, 64); g.clip(); g.strokeStyle = g.fillStyle = INK; g.lineWidth = 5.5; g.lineCap = soft ? 'round' : 'butt'; g.lineJoin = soft ? 'round' : 'miter';
        for (let j = 0; j < n; j++) own[Math.floor(q.next() * own.length)]!(g, x + 256 + (j - n / 2) * step, y + 14, 36);
        g.strokeStyle = g.fillStyle = ORN; g.lineWidth = 3;
        for (const e of [-1, 1]) { const cx = x + 256 + e * (n * step * 0.5 + 34); g.beginPath(); if (k % 4 === 0) { for (let t = 0; t < 3; t++) { g.moveTo(cx - 16, y + 22 + t * 10); g.quadraticCurveTo(cx - 8, y + 14 + t * 10, cx, y + 22 + t * 10); g.quadraticCurveTo(cx + 8, y + 30 + t * 10, cx + 16, y + 22 + t * 10); } } else if (k % 4 === 1) { g.rect(cx - 12, y + 20, 24, 24); g.rect(cx - 5, y + 27, 10, 10); } else if (k % 4 === 2) { g.moveTo(cx - 14, y + 46); g.lineTo(cx, y + 18); g.lineTo(cx + 14, y + 46); g.moveTo(cx - 8, y + 46); g.lineTo(cx, y + 30); g.lineTo(cx + 8, y + 46); } else for (let t = 0; t < 7; t++) { const a = t * 1.0472; g.lineTo(cx + Math.cos(a) * 14, y + 32 + Math.sin(a) * 14); } g.stroke(); }
        g.restore();
      }
      yield;
    }
    this.tex.needsUpdate = true;
  }
  /** Once the game's typeface has arrived, letters are drawn again with it. */
  refine(run: (g: Generator<void, void>) => void) {
    void Promise.all(['400', '500', '600'].map((w) => document.fonts?.load(`${w} 40px "Barlow Semi Condensed"`))).then(() => { if (!this.dead) run(this.draw()); }).catch(() => undefined);
  }
  dispose() { this.dead = true; this.tex.dispose(); this.c.width = this.c.height = 1; }
}

const TRADES: readonly Trade[] = ['fish', 'cog', 'bowl', 'lamp', 'leaf', 'cup', 'flask', 'key', 'blades', 'star', 'loaf'];
/** Whose letters look like whose. */
const HAND: Record<PeopleId, HullStyle> = { veshi: 'organic', korrum: 'patched', ithiri: 'crystal', tessar: 'brass', nuumi: 'clean', thessil: 'organic', kyth: 'patched', unowned: 'clean' };
const folkCell = (i: number): [number, number] => [(i % 4) * 512, 1024 + Math.floor(i / 4) * 64];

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
