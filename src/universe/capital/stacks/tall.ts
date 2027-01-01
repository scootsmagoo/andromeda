import { Solids, type Box, type Lid, type Slab } from '../../solids';

/** `Solids` for somewhere with eighty floors: the same questions, each asked only of what is at about that height. */
const BAND = 8, LOW = 40;
export class Tall extends Solids {
  private bands: Solids[] = []; /** What moves: asked last, whatever the height. */ readonly loose = new Solids();
  private of(y: number) { const i = Math.max(0, Math.floor((y + LOW) / BAND)); return (this.bands[i] ??= new Solids()); }
  private put(y0: number, y1: number, f: (s: Solids) => void) { for (let y = Math.floor((y0 - 2.5) / BAND) * BAND; y <= y1 + 2.5; y += BAND) f(this.of(y + 0.01)); }
  override box(b: Box) { this.put(b.y0, b.y1, (s) => s.box(b)); this.grow(b); return b; }
  override slab(s: Slab) { const e = Math.abs(s.sx ?? 0) * s.hx + Math.abs(s.sz ?? 0) * s.hz; this.put(s.y - e, s.y + e, (q) => q.slab(s)); this.grow(s); return s; }
  override lid(s: Lid) { this.put(s.y - 30, s.y, (q) => q.lid(s)); this.grow(s); return s; }
  private grow(b: { x: number; z: number; hx: number; hz: number }) { this.reach = Math.max(this.reach, Math.hypot(b.x, b.z) + Math.hypot(b.hx, b.hz) + 1); }
  override drop(id: string) { for (const b of this.bands) b?.drop(id); }
  override floor(x: number, y: number, z: number) { const s = this.bands[Math.max(0, Math.floor((y + LOW) / BAND))]; return Math.max(s ? s.floor(x, y, z) : -Infinity, this.loose.floor(x, y, z)); }
  override ceiling(x: number, y: number, z: number) { const s = this.bands[Math.max(0, Math.floor((y + LOW) / BAND))]; return Math.min(s ? s.ceiling(x, y, z) : Infinity, this.loose.ceiling(x, y, z)); }
  override shove(x: number, y: number, z: number, r: number) { const s = this.bands[Math.max(0, Math.floor((y + LOW) / BAND))], a = s?.shove(x, y, z, r) ?? null, b = this.loose.boxes.length ? this.loose.shove(a ? a[0] : x, y, a ? a[1] : z, r) : null; return b ?? a; }
  override inside(x: number, y: number, z: number) { const s = this.bands[Math.max(0, Math.floor((y + LOW) / BAND))]; return !!s?.inside(x, y, z) || this.loose.inside(x, y, z); }
}
