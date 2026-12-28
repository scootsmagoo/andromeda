import * as THREE from 'three';
import { cellsAround } from '../render/life-mesh';

/** Keeps one of something for each square of ground near the player that has one: made as they come up, thrown away behind them. One a frame at most. */
export class Cells<T> {
  private all = new Map<string, T | null>(); private wait = 0;
  constructor(private R: number, private size: number, private seed: number, private range: number, private make: (dir: THREE.Vector3, seed: number, key: string) => T | null, private drop: (t: T) => void) {}
  update(dt: number, at: THREE.Vector3 | null) {
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.4;
    if (!at) { this.clear(); return; }
    const dir = at.clone().normalize(), near = cellsAround(dir, this.R, this.size, this.range, this.seed), keep = new Set<string>();
    for (const c of near) { keep.add(c.key); if (!this.all.has(c.key)) { this.all.set(c.key, this.make(c.dir, c.seed, c.key)); this.wait = 0.02; break; } }
    if (this.wait > 0.1) for (const [k, t] of this.all) if (!keep.has(k)) { if (t) this.drop(t); this.all.delete(k); }
  }
  *[Symbol.iterator](): Iterator<T> { for (const t of this.all.values()) if (t) yield t; }
  clear() { for (const t of this.all.values()) if (t) this.drop(t); this.all.clear(); }
}
