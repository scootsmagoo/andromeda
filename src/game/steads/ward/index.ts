import type { PlanetBody } from '../../../render/planet';
import { WARDS_BUILT, kitOf } from '../../capital';
import type { PlotStead } from '../../capital/kit';
import type { Act, Ctx, Layer, Place, Sight } from '../../field';
import type { Quarry } from '../../munitions';
import { asSite, type Stead } from '../kit';

/** A plot of the Metropole, which has somebody else's code for an inside: until that has come, it is the building and nothing more. */
class Plot implements Place {
  readonly site; private in_: Place | null = null;
  constructor(private s: Stead, private b: PlanetBody, c: Ctx) { this.site = asSite(s); this.open(c); }
  private open(c: Ctx) { const p = this.s.plot!; if (this.in_ || !WARDS_BUILT.includes(p.ward)) return; const make = kitOf(p.ward)?.plots?.[p.def.id]; if (make) this.in_ = make(this.s as PlotStead, this.b, c); }
  /** The real one, for scripts. */ get inner() { return this.in_; } get ready() { return !WARDS_BUILT.includes(this.s.plot!.ward) || (!!this.in_ && (this.in_ as { ready?: boolean }).ready !== false); }
  update(dt: number, c: Ctx) { this.open(c); this.in_?.update(dt, c); }
  acts(f: Parameters<NonNullable<Layer['acts']>>[0]): Act[] { return this.in_?.acts?.(f) ?? []; } sights(f: Parameters<NonNullable<Layer['sights']>>[0]): Sight[] { return this.in_?.sights?.(f) ?? []; }
  collide(p: Parameters<NonNullable<Layer['collide']>>[0], r: number) { this.in_?.collide?.(p, r); } floor(p: Parameters<NonNullable<Layer['floor']>>[0]) { return this.in_?.floor?.(p) ?? -Infinity; } ceiling(p: Parameters<NonNullable<Layer['ceiling']>>[0]) { return this.in_?.ceiling?.(p) ?? Infinity; } blocked(p: Parameters<NonNullable<Layer['blocked']>>[0]) { return this.in_?.blocked?.(p) ?? false; }
  get indoors() { return !!this.in_?.indoors; } get amid() { return !!this.in_?.amid; }
  readonly quarry: Quarry = { line: (a, d, m) => this.in_?.quarry?.line(a, d, m) ?? null, near: (a, r, o) => this.in_?.quarry?.near(a, r, o), noise: (a, l) => this.in_?.quarry?.noise?.(a, l) };
  scan(f: Parameters<NonNullable<Layer['scan']>>[0]) { return this.in_?.scan?.(f) ?? null; } prompts() { return this.in_?.prompts?.() ?? []; } goal() { return this.in_?.goal?.() ?? null; }
  dispose() { this.in_?.dispose(); this.in_ = null; }
}
export default (s: Stead, b: PlanetBody, c: Ctx) => new Plot(s, b, c);
