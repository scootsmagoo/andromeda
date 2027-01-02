import type { PlanetBody } from '../../../render/planet';
import { WARDS_BUILT, kitOf } from '../../capital';
import type { PlotStead } from '../../capital/kit';
import type { Act, Ctx, Layer, Place, Sight } from '../../field';
import type { Quarry } from '../../munitions';
import { Yard } from '../../capital/yards';
import type { YardWish } from '../../../universe/capital/yards/plan';
import { asSite, type Stead } from '../kit';

/** A plot of the Metropole, which has somebody else's code for an inside: until that has come, it is the building and nothing more. */
class Plot implements Place {
  readonly site; private in_: Place | null = null; /** The ground round it, once it is up: capital/yards.ts. */ yard: Yard | null = null; private off = false;
  constructor(private s: Stead, private b: PlanetBody, c: Ctx) { this.site = asSite(s); this.open(c); }
  private open(c: Ctx) { const p = this.s.plot!; if (this.in_ || !WARDS_BUILT.includes(p.ward)) return; const make = kitOf(p.ward)?.plots?.[p.def.id]; if (make) this.in_ = make(this.s as PlotStead, this.b, c); }
  /** The real one, for scripts. */ get inner() { return this.in_; } get ready() { return !WARDS_BUILT.includes(this.s.plot!.ward) || (!!this.in_ && (this.in_ as { ready?: boolean }).ready !== false); }
  private lay(c: Ctx) { if (this.yard || this.off || !this.ready || this.b.def.radius * this.s.dir.angleTo(c.near) > 620) return; const w = (this.in_ as { grounds?: YardWish } | null)?.grounds ?? {}; if (w.off) this.off = true; else this.yard = new Yard(this.s as PlotStead, this.b, c, this.in_, w); }
  update(dt: number, c: Ctx) { this.open(c); this.in_?.update(dt, c); this.lay(c); this.yard?.update(dt, c); }
  acts(f: Parameters<NonNullable<Layer['acts']>>[0]): Act[] { const l = this.in_?.acts?.(f) ?? []; return this.yard ? [...l, ...this.yard.acts(f)] : l; } sights(f: Parameters<NonNullable<Layer['sights']>>[0]): Sight[] { return this.in_?.sights?.(f) ?? []; }
  collide(p: Parameters<NonNullable<Layer['collide']>>[0], r: number) { this.in_?.collide?.(p, r); this.yard?.collide(p, r); } floor(p: Parameters<NonNullable<Layer['floor']>>[0]) { return Math.max(this.in_?.floor?.(p) ?? -Infinity, this.yard?.floor(p) ?? -Infinity); } ceiling(p: Parameters<NonNullable<Layer['ceiling']>>[0]) { return this.in_?.ceiling?.(p) ?? Infinity; } blocked(p: Parameters<NonNullable<Layer['blocked']>>[0]) { return (this.in_?.blocked?.(p) ?? false) || (this.yard?.blocked(p) ?? false); }
  get indoors() { return !!this.in_?.indoors; } get amid() { return !!this.in_?.amid; }
  readonly quarry: Quarry = { line: (a, d, m) => { const q = this.in_?.quarry?.line(a, d, m) ?? null; return this.yard?.quarry.line(a, d, q?.d ?? m) ?? q; }, near: (a, r, o) => { this.in_?.quarry?.near(a, r, o); this.yard?.quarry.near(a, r, o); }, noise: (a, l) => this.in_?.quarry?.noise?.(a, l) };
  scan(f: Parameters<NonNullable<Layer['scan']>>[0]) { return this.in_?.scan?.(f) ?? null; } prompts() { return this.in_?.prompts?.() ?? []; } goal() { return this.in_?.goal?.() ?? null; }
  dispose() { this.yard?.dispose(); this.yard = null; this.in_?.dispose(); this.in_ = null; }
}
export default (s: Stead, b: PlanetBody, c: Ctx) => new Plot(s, b, c);
