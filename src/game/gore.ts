import { Rag } from './ragdoll';

/**
 * What comes off somebody, and when. Rules only: `crowd.ts` draws the halves and `render/gore.ts` the rest of the mess.
 * Harm is kept for each part by itself, so an arm that has been shot three times goes at the fourth, alive or not.
 */
export type Limb = 'head' | 'armR' | 'foreR' | 'armL' | 'foreL' | 'legR' | 'shinR' | 'legL' | 'shinL';
interface Part {
  /** The stretch of them it is, by the joints of a `Ragdoll`, and the joints that go with it. */
  a: number; b: number; lost: readonly number[];
  /** What it takes, in damage. */
  tough: number;
  /** Goes too, if this does. */
  and?: Limb;
}
export const PARTS: Record<Limb, Part> = {
  head: { a: Rag.neck, b: Rag.head, lost: [Rag.head], tough: 38 },
  armR: { a: Rag.shR, b: Rag.elR, lost: [Rag.elR, Rag.haR], tough: 52, and: 'foreR' }, foreR: { a: Rag.elR, b: Rag.haR, lost: [Rag.haR], tough: 34 },
  armL: { a: Rag.shL, b: Rag.elL, lost: [Rag.elL, Rag.haL], tough: 52, and: 'foreL' }, foreL: { a: Rag.elL, b: Rag.haL, lost: [Rag.haL], tough: 34 },
  legR: { a: Rag.hiR, b: Rag.knR, lost: [Rag.knR, Rag.ftR], tough: 66, and: 'shinR' }, shinR: { a: Rag.knR, b: Rag.ftR, lost: [Rag.ftR], tough: 46 },
  legL: { a: Rag.hiL, b: Rag.knL, lost: [Rag.knL, Rag.ftL], tough: 66, and: 'shinL' }, shinL: { a: Rag.knL, b: Rag.ftL, lost: [Rag.ftL], tough: 46 },
};
export const LIMBS = Object.keys(PARTS) as Limb[];
/** What the middle of somebody takes before there is no middle. */
const TRUNK = 165;
export interface Hurt { at: { x: number; y: number; z: number }; damage: number; how: 'shot' | 'blade' | 'blast' | string; head?: boolean; /** This is the one that did it. */ fatal?: boolean; dead: boolean }

export class Wreck {
  readonly off = new Set<Limb>();
  /** There is nothing left to speak of. */
  gone = false;
  private harm: Partial<Record<Limb, number>> = {};
  private trunk = 0;

  has(l: Limb) { return !this.off.has(l); }
  /** Which bit of them a point is nearest to. `p` is fifteen joints. */
  nearest(p: ArrayLike<number>, at: Hurt['at']): Limb | null {
    let best: Limb | null = null, bd = seg(p, Rag.pelvis, Rag.neck, at) - 0.13;
    for (const l of LIMBS) { if (this.off.has(l)) continue; const d = seg(p, PARTS[l].a, PARTS[l].b, at) - (l === 'head' ? 0.06 : 0); if (d < bd) { bd = d; best = l; } }
    return best;
  }
  /** Adds it up. Whatever comes off, largest pieces first; `gone` if that is all of it. */
  hurt(p: ArrayLike<number>, h: Hurt, luck: () => number = Math.random): Limb[] {
    if (this.gone || h.damage <= 0) return [];
    const out: Limb[] = [], k = h.damage * (h.fatal ? 1.7 : 1), take = (l: Limb) => {
      if (this.off.has(l)) return;
      this.off.add(l); out.push(l);
      const w = PARTS[l].and; if (w) this.off.add(w);
    };
    if (h.how === 'blast') {
      if (!h.dead) return [];
      this.trunk += k;
      for (const l of ['armR', 'legL', 'armL', 'legR', 'head', 'foreR', 'shinL', 'foreL', 'shinR'] as const) { if (this.off.has(l)) continue; this.harm[l] = (this.harm[l] ?? 0) + k * (0.25 + 0.75 * luck()); if (this.harm[l]! >= PARTS[l].tough) take(l); }
    } else if (h.how === 'shot' || h.how === 'blade') {
      const l = h.head && this.has('head') ? 'head' : this.nearest(p, h.at);
      if (!l) this.trunk += h.damage * (h.how === 'blade' ? 0.5 : 1);
      else {
        this.harm[l] = (this.harm[l] ?? 0) + k * (h.how === 'blade' ? 2.5 : 1);
        // Whoever is still using them keeps their head, and their feet.
        if (this.harm[l]! >= PARTS[l].tough && (h.dead || /^(arm|fore)/.test(l))) take(l);
      }
    }
    if (h.dead && this.trunk >= TRUNK) this.gone = true;
    return out;
  }
}
function seg(p: ArrayLike<number>, a: number, b: number, at: Hurt['at']) {
  const i = a * 3, j = b * 3, dx = p[j]! - p[i]!, dy = p[j + 1]! - p[i + 1]!, dz = p[j + 2]! - p[i + 2]!, x = at.x - p[i]!, y = at.y - p[i + 1]!, z = at.z - p[i + 2]!;
  const t = Math.min(1, Math.max(0, (x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1)));
  return Math.hypot(x - dx * t, y - dy * t, z - dz * t);
}
