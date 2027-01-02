import type * as THREE from 'three';
import type { Act, Ctx, Layer, Sight } from '../field';
import type { Quarry } from '../munitions';

type V3 = THREE.Vector3;

/** What is asked of the ground many times a frame, and by everybody who walks on it. */
type Often = 'acts' | 'sights' | 'collide' | 'floor' | 'ceiling' | 'blocked';
/** Several layers or places as one: what each of them has to say, put together. */
export abstract class Many implements Layer {
  protected abstract all(): readonly Layer[];
  abstract update(dt: number, c: Ctx): void; abstract dispose(): void;
  /** Those that have anything to say to each question. Most have nothing to say to most, and are not asked. */
  private say: { of: readonly Layer[]; by: Record<Often, Layer[]> } | null = null;
  private by(k: Often) { const l = this.all(); if (this.say?.of !== l) { const q = (w: Often) => l.filter((x) => !!x[w]); this.say = { of: l, by: { acts: q('acts'), sights: q('sights'), collide: q('collide'), floor: q('floor'), ceiling: q('ceiling'), blocked: q('blocked') } }; } return this.say.by[k]; }
  acts(f: V3): Act[] { const o: Act[] = []; for (const l of this.by('acts')) { const q = l.acts!(f); if (q.length) o.push(...q); } return o; }
  sights(f: V3): Sight[] { const o: Sight[] = []; for (const l of this.by('sights')) { const q = l.sights!(f); if (q.length) o.push(...q); } return o; }
  collide(p: V3, r: number) { const a = this.by('collide'); for (let i = 0; i < a.length; i++) a[i]!.collide!(p, r); }
  floor(p: V3) { let f = -Infinity; const a = this.by('floor'); for (let i = 0; i < a.length; i++) { const h = a[i]!.floor!(p); if (h > f) f = h; } return f; }
  ceiling(p: V3) { let f = Infinity; const a = this.by('ceiling'); for (let i = 0; i < a.length; i++) { const h = a[i]!.ceiling!(p); if (h < f) f = h; } return f; }
  blocked(p: V3) { const a = this.by('blocked'); for (let i = 0; i < a.length; i++) if (a[i]!.blocked!(p)) return true; return false; }
  scan(f: V3) { return [...this.all()].map((l) => l.scan?.(f) ?? null).filter(Boolean).join('. ') || null; }
  prompts(): [string, string][] { const o: [string, string][] = []; for (const l of this.all()) { const q = l.prompts?.(); if (q) o.push(...q); } return o; }
  goal(): ReturnType<NonNullable<Layer['goal']>> { for (const l of this.all()) { const g = l.goal?.(); if (g) return g; } return null; }
  get indoors() { for (const l of this.all()) if (l.indoors) return true; return false; }
  get only() { for (const l of this.all()) if (l.only) return l.only; return undefined; }
  get amid() { for (const l of this.all()) if (l.amid) return true; return false; }
  readonly quarry: Quarry = {
    line: (from, dir, max) => { let best = null as ReturnType<Quarry['line']>; for (const l of this.all()) best = l.quarry?.line(from, dir, best ? best.d : max) ?? best; return best; },
    near: (at, r, out) => { for (const l of this.all()) l.quarry?.near(at, r, out); },
    noise: (at, loud) => { for (const l of this.all()) l.quarry?.noise?.(at, loud); },
  };
}
