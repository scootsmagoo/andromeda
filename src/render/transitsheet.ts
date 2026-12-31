import * as THREE from 'three';
import type { Rgb } from '../core/math';
import type { HullStyle } from '../universe/civ';
import { MODE_WORD, gridOf, type Net } from '../universe/transit';
import type { Cell } from './citysigns';

/** Every written thing on one town's network, drawn once: the names of the stations, the lines, and a true list of the stops of each. Same colours as citysigns.ts, so the street's own material reads it. */
const S = 2048, ROW = 56, LIST = 1024, WIDE = 400;
/** The other way round from citysigns.ts: a block's axes are left-handed and a carriage's are not. */
const cell = (x: number, y: number, w: number, h: number): Cell => [(x + w - 1) / S, 1 - (y + h - 1) / S, (x + 1) / S, 1 - (y + 1) / S];
const SANS = '"Barlow Semi Condensed", "Arial Narrow", "Liberation Sans Narrow", sans-serif', SERIF = 'Georgia, "DejaVu Serif", "Liberation Serif", serif';
const BG = '#000080', INK = '#ff0080', ORN = '#00ff80';

export class TransitSheet {
  readonly tex: THREE.CanvasTexture;
  readonly names: Cell[] = []; readonly lines: Cell[] = []; readonly lists: Cell[] = []; readonly plain = cell(1900, 1000, 16, 16);
  private c = document.createElement('canvas');
  constructor(private net: Net, private style: HullStyle, private size: number) {
    this.c.width = this.c.height = size;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.anisotropy = 8; this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    net.stations.forEach((_, i) => this.names.push(cell((i % 4) * 512, Math.min(15, i >> 2) * ROW, 512, ROW)));
    net.lines.forEach((_, i) => { this.lines.push(cell((i % 3) * 512, 16 * ROW + Math.floor(i / 3) * ROW, 512, ROW)); this.lists.push(cell(i * WIDE, LIST, WIDE, 1024)); });
  }
  /** How far down the list a stop is, 0 to 1. */
  down(line: number, i: number) { const n = this.net.lines[line]!.stops.length; return (150 + ((i + 0.5) / n) * 850) / 1024; }
  *draw(): Generator<void, void> {
    const g = this.c.getContext('2d')!, face = this.style === 'brass' || this.style === 'organic' ? SERIF : SANS;
    g.setTransform(this.size / S, 0, 0, this.size / S, 0, 0); g.fillStyle = BG; g.fillRect(0, 0, S, S); g.textBaseline = 'middle';
    const write = (s: string, x: number, y: number, w: number, font: string, fill = INK, align: CanvasTextAlign = 'left') => { g.font = font; g.fillStyle = fill; g.textAlign = align; g.fillText(s, x, y, w); };
    for (const [i, s] of this.net.stations.entries()) { write(s.name, (i % 4) * 512 + 256, Math.min(15, i >> 2) * ROW + ROW / 2 + 2, 488, `600 42px ${face}`, INK, 'center'); if (i % 8 === 7) yield; }
    yield;
    for (const l of this.net.lines) {
      write(l.name, (l.id % 3) * 512 + 256, 16 * ROW + Math.floor(l.id / 3) * ROW + ROW / 2 + 2, 488, `600 42px ${face}`, INK, 'center');
      const x = l.id * WIDE, n = l.stops.length, step = 850 / n;
      write(l.name, x + 18, LIST + 48, WIDE - 30, `700 44px ${face}`); write(MODE_WORD[l.mode], x + 18, LIST + 96, WIDE - 30, `500 28px ${face}`); g.fillStyle = ORN; g.fillRect(x + 18, LIST + 122, WIDE - 36, 3);
      l.stops.forEach((id, i) => {
        const s = this.net.stations[id]!, y = LIST + this.down(l.id, i) * 1024, [a, b] = gridOf(s), others = new Set<string>();
        for (const q of this.net.stations) if (q.line !== l.id) { const [p, r] = gridOf(q); if (Math.abs(p - a) + Math.abs(r - b) < 2.1) others.add(this.net.lines[q.line]!.short); }
        const change = others.size && step > 44; write(s.name, x + 76, y - (change ? 10 : 0), WIDE - 90, `600 ${Math.min(34, step * 0.62)}px ${face}`);
        if (change) write(`Change: ${[...others].join(', ')}`, x + 76, y + 18, WIDE - 90, `400 ${Math.min(22, step * 0.4)}px ${SANS}`);
      });
      yield;
    }
    this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); }
}

/** What a town makes its trains and platforms of. */
export interface Taste { steel: Rgb; metal: Rgb; body: Rgb; inner: Rgb; stone: Rgb; board: Rgb; ink: Rgb; warm: Rgb }
export const TASTE: Record<HullStyle, Taste> = {
  brass: { steel: [0.13, 0.085, 0.04], metal: [0.42, 0.24, 0.08], body: [0.62, 0.54, 0.38], inner: [0.55, 0.42, 0.26], stone: [0.33, 0.28, 0.21], board: [0.05, 0.06, 0.045], ink: [0.9, 0.78, 0.5], warm: [1, 0.72, 0.42] },
  clean: { steel: [0.2, 0.21, 0.225], metal: [0.45, 0.47, 0.5], body: [0.72, 0.74, 0.76], inner: [0.6, 0.62, 0.63], stone: [0.42, 0.43, 0.43], board: [0.04, 0.06, 0.09], ink: [0.92, 0.94, 0.96], warm: [1, 0.9, 0.76] },
  patched: { steel: [0.12, 0.1, 0.085], metal: [0.22, 0.17, 0.13], body: [0.36, 0.33, 0.28], inner: [0.4, 0.38, 0.31], stone: [0.25, 0.235, 0.21], board: [0.05, 0.05, 0.045], ink: [0.88, 0.82, 0.62], warm: [1, 0.76, 0.5] },
  crystal: { steel: [0.1, 0.095, 0.15], metal: [0.3, 0.3, 0.42], body: [0.27, 0.26, 0.42], inner: [0.42, 0.42, 0.58], stone: [0.24, 0.23, 0.31], board: [0.035, 0.03, 0.08], ink: [0.8, 0.86, 1], warm: [0.82, 0.86, 1] },
  organic: { steel: [0.09, 0.075, 0.05], metal: [0.27, 0.25, 0.14], body: [0.56, 0.56, 0.4], inner: [0.52, 0.5, 0.36], stone: [0.33, 0.31, 0.24], board: [0.03, 0.055, 0.035], ink: [0.88, 0.9, 0.7], warm: [1, 0.84, 0.56] },
  iron: { steel: [0.06, 0.06, 0.064], metal: [0.16, 0.16, 0.165], body: [0.1, 0.1, 0.104], inner: [0.42, 0.4, 0.38], stone: [0.3, 0.29, 0.28], board: [0.22, 0.008, 0.012], ink: [1, 0.95, 0.9], warm: [1, 0.76, 0.6] },
};
