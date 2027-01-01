import { clamp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { Noise } from '../core/noise';
import { Rng, hash32 } from '../core/rng';
import type { CityPlan, PlanetDef } from './types';

export interface SurfaceSample {
  r: number; g: number; b: number;
  /** 0 soil to 1 bare rock. */
  rock: number;
  snow: number;
  /** How well plants do here. */
  green: number;
  lava: number;
  /** 0 wild to 1 built over. */
  urban: number;
}

export interface CitySite extends CityPlan { index: number; /** Unit direction of the centre, planet axes. */ x: number; y: number; z: number; /** Ground level there. */ h: number; /** No town at all: bare ground, picked for a ship to stand on. */ wild?: boolean; /** What it is there for, to be looked at from it. */ face?: { x: number; y: number; z: number } }

/**
 * Height and surface colour of a planet at any point. Pure and deterministic, so the
 * workers that build meshes and the physics on the main thread always agree.
 * Heights are metres above the datum; where there is an ocean, its surface is 0.
 */
export class Terrain {
  private n1: Noise;
  private n2: Noise;
  get noise(): Noise {
    return this.n2;
  }
  readonly R: number;
  private hasSea: boolean;
  private lavaSea: boolean;
  readonly cityWorld: boolean;
  readonly cities: CitySite[] = [];

  constructor(readonly def: PlanetDef) {
    this.n1 = new Noise(def.seed);
    this.n2 = new Noise(hash32(def.seed, 99));
    this.R = def.radius;
    this.hasSea = !!def.ocean;
    this.lavaSea = def.type === 'molten';
    this.cityWorld = def.type === 'city';
    for (const c of def.cities) this.found(c);
  }

  /** Cities take the best flat ground they can find, well apart. Runs the same in every thread. */
  private found(plan: CityPlan) {
    const rng = new Rng(plan.seed);
    let best: CitySite | null = null, cost = Infinity;
    const e = plan.radius / this.R;
    for (let i = 0; i < 70; i++) {
      const y = rng.range(-0.72, 0.72), a = rng.range(0, 6.2832), r = Math.sqrt(1 - y * y), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (this.cities.some((c) => c.x * x + c.y * y + c.z * z > Math.cos((c.radius + plan.radius) * 3.2 / this.R))) continue;
      const h = this.wild(x, y, z, 60);
      let k = this.hasSea && h < 14 ? 900 - h : h * 0.12;
      if (k > cost) continue;
      for (const [u, v] of [[1, 0], [-0.5, 0.87], [-0.5, -0.87]] as const) {
        const l = Math.sqrt((x + u * e) ** 2 + (y + v * e) ** 2 + z * z);
        k += Math.abs(this.wild((x + u * e) / l, (y + v * e) / l, z / l, 60) - h);
      }
      if (k < cost) {
        cost = k;
        best = { ...plan, index: this.cities.length, x, y, z, h: this.hasSea ? Math.max(h, 18) : h };
      }
    }
    if (best) this.cities.push(best);
  }

  /** How built over a spot is, 0 to 1. Exactly 1 across the inner city, fading over the outskirts. */
  urban(dx: number, dy: number, dz: number): number {
    if (this.cityWorld) return 1;
    const c = this.cityAt(dx, dy, dz);
    return c ? 1 - smoothstep(0.78, 1, this.reach(c, dx, dy, dz)) : 0;
  }
  /** Distance from a city's centre as a fraction of its radius. */
  private reach(c: CitySite, dx: number, dy: number, dz: number) {
    return (Math.sqrt((dx - c.x) ** 2 + (dy - c.y) ** 2 + (dz - c.z) ** 2) * this.R) / c.radius;
  }
  /** The city whose limits include this spot. */
  cityAt(dx: number, dy: number, dz: number, margin = 1): CitySite | null {
    for (const c of this.cities) if (dx * c.x + dy * c.y + dz * c.z > 0.99 && this.reach(c, dx, dy, dz) < margin) return c;
    return null;
  }

  /** Finished ground: wild terrain, graded level where people built on it. */
  height(dx: number, dy: number, dz: number, minWave = 1.5): number {
    const c = this.cities.length ? this.cityAt(dx, dy, dz, 1.6) : null;
    if (!c) return this.wild(dx, dy, dz, minWave);
    const t = this.reach(c, dx, dy, dz);
    return t <= 1 ? c.h : lerp(c.h, this.wild(dx, dy, dz, minWave), smoothstep(1, 1.6, t));
  }

  /** dx, dy, dz is a unit direction in the planet's own frame. */
  private wild(dx: number, dy: number, dz: number, minWave: number): number {
    const { n1, n2, R } = this;
    const P = this.def.terrain;
    const x = dx * R, y = dy * R, z = dz * R;
    const cw = 1 / (P.contWave * 0.8);
    const wx = n2.get(x * cw, y * cw, z * cw), wy = n2.get(y * cw + 7.7, z * cw, x * cw), wz = n2.get(z * cw, x * cw - 3.1, y * cw);
    const warp = P.contWave * 0.3;
    const c = n1.fbm(x + wx * warp, y + wy * warp, z + wz * warp, P.contWave, 7, minWave, 0.52) + P.land;

    let h: number;
    let inland = 1;
    if (this.hasSea || this.lavaSea) {
      if (c < 0) {
        h = -P.seaDepth * smoothstep(0, 0.55, -c) - 160 * saturate(-c * 14);
      } else {
        h = P.contAmp * (Math.pow(c, 1.35) * 1.5) + 14 * saturate(c * 30);
      }
      inland = smoothstep(0.015, 0.2, c);
    } else {
      h = P.contAmp * c * 1.4;
    }

    // Mountain ranges live inside a slow mask so there are plains to land on.
    const mw = 1 / (P.contWave * 0.3);
    const mask = smoothstep(-0.02, 0.5, n2.fbm(x * mw + 11, y * mw - 4, z * mw + 2, 1, 2, 0) + P.mtnBias) * inland;
    if (mask > 0.001) h += n1.ridged(x, y, z, P.mtnWave, 10, minWave, 0.5) * P.mtnAmp * mask;

    const hillMask = 0.25 + 0.75 * saturate(n2.get(x / 9000, y / 9000, z / 9000) * 1.4 + 0.45);
    const hills = n2.fbm(x, y, z, P.hillWave, 11, minWave, 0.46) * P.hillAmp * hillMask * (0.15 + 0.85 * inland);
    h += hills;

    if (P.crackAmp > 0) {
      const k = Math.abs(n1.fbm(x + 500, y, z, 5200, 5, minWave, 0.5));
      h -= P.crackAmp * (1 - smoothstep(0, 0.07, k)) * inland;
    }
    if (P.terraceMix > 0 && P.terraceStep > 0 && h > 0) {
      const s = P.terraceStep;
      const q = h / s;
      const f = Math.floor(q);
      const t = q - f;
      const stepped = (f + smoothstep(0.62, 0.98, t)) * s + t * s * 0.12;
      const where = smoothstep(-0.15, 0.25, n2.get(x / 21000 + 5, y / 21000, z / 21000));
      h = lerp(h, stepped, P.terraceMix * where);
    }
    if (P.duneAmp > 0 && minWave < 300) {
      const flat = 1 - saturate(mask * 2.5);
      if (flat > 0) {
        const bend = n1.get(x / 2600, y / 2600, z / 2600) * 420;
        const a = n1.get((x + bend) / 620, (y + bend * 0.6) / 1500, (z - bend) / 340);
        const crest = 1 - Math.abs(a) * 1.6;
        h += flat * P.duneAmp * saturate(crest) * saturate(crest) * smoothstep(300, 80, minWave);
      }
    }
    if (P.craterAmp > 0) h += this.craters(x, y, z, minWave) * P.craterAmp;

    if (this.lavaSea && h < 0) h = Math.max(h, -3) * 0.3;
    return h;
  }

  /** Each crater sits wholly inside one 3D cell, so a lookup touches a single cell per layer. */
  private craters(x: number, y: number, z: number, minWave: number): number {
    let sum = 0;
    let cell = Math.min(110e3, this.R * 0.45);
    for (let l = 0; l < 9; l++) {
      if (cell * 0.12 < minWave) break;
      const ox = x + l * 7919.3, oy = y - l * 3571.7, oz = z + l * 1234.5;
      const ix = Math.floor(ox / cell), iy = Math.floor(oy / cell), iz = Math.floor(oz / cell);
      const s = hash32(this.def.seed, ix, iy, iz, l);
      if ((s & 255) < 170) {
        const r = cell * (0.16 + 0.17 * (((s >>> 8) & 255) / 255));
        const j = cell - 2.6 * r;
        const cx = ix * cell + cell / 2 + (((s >>> 16) & 255) / 255 - 0.5) * Math.max(0, j) * 0.8;
        const cy = iy * cell + cell / 2 + (((s >>> 24) & 255) / 255 - 0.5) * Math.max(0, j) * 0.8;
        const cz = iz * cell + cell / 2 + (((s >>> 4) & 255) / 255 - 0.5) * Math.max(0, j) * 0.8;
        const d = Math.sqrt((ox - cx) ** 2 + (oy - cy) ** 2 + (oz - cz) ** 2) / r;
        if (d < 1.3) {
          const depth = Math.min(r * 0.2, 2600 * Math.pow(r / 20e3, 0.55) * 0.55);
          const bowl = d < 1 ? (Math.max(d, 0.42) ** 2 - 1) * depth : 0;
          const rim = Math.exp(-(((d - 1) / 0.13) ** 2)) * depth * 0.28;
          const peak = r > 7000 ? Math.exp(-((d / 0.13) ** 2)) * depth * 0.45 : 0;
          sum += bowl + rim * smoothstep(1.3, 1.1, d) + peak;
        }
      }
      cell *= 0.42;
    }
    return sum;
  }

  /** slope is dot(normal, up). */
  surface(dx: number, dy: number, dz: number, h: number, slope: number, out: SurfaceSample): SurfaceSample {
    const { n1, n2, R } = this;
    const d = this.def, p = d.palette;
    const x = dx * R, y = dy * R, z = dz * R;
    const broad = n2.fbm(x, y, z, R * 0.35, 5, 400, 0.6);
    const patch = n1.fbm(x + 900, y, z, 2600, 5, 40, 0.6);
    const lat = Math.abs(dy);

    const v = saturate(0.4 + broad * 0.9 + patch * 0.35);
    let r = lerp(p.low[0], p.lowAlt[0], v), g = lerp(p.low[1], p.lowAlt[1], v), b = lerp(p.low[2], p.lowAlt[2], v);
    const blend = (c: Rgb, t: number) => {
      r += (c[0] - r) * t;
      g += (c[1] - g) * t;
      b += (c[2] - b) * t;
    };
    const alt = saturate((h + patch * 400) / 3200);
    blend(p.high, smoothstep(0.12, 0.6, alt));
    let green = this.hasSea || d.flora ? 1 - smoothstep(0.35, 0.95, v) * 0.7 : 0;
    green *= 1 - smoothstep(0.25, 0.55, alt);

    if (this.hasSea) {
      const beach = 1 - smoothstep(5, 26, h + patch * 12);
      blend(p.sand, beach);
      green *= 1 - beach;
      if (h < 0) blend(p.seabed, smoothstep(0, -40, h));
    } else if (d.terrain.duneAmp > 0) {
      blend(p.sand, smoothstep(0.25, -0.2, broad) * 0.8);
    }

    const steep = 1 - slope;
    const rock = smoothstep(0.1, 0.27, steep + patch * 0.05 + smoothstep(0.45, 0.9, alt) * 0.08);
    const strata = 0.5 + 0.5 * n1.get(x / 9000, y / 9000, h / 46 + z / 9000);
    blend([lerp(p.rock[0], p.rockAlt[0], strata), lerp(p.rock[1], p.rockAlt[1], strata), lerp(p.rock[2], p.rockAlt[2], strata)], rock);
    green *= 1 - rock;

    // Where nothing grows the ground itself has to differ: dark old floors, pale dust in between, in broad stains with finer ones on them.
    if (d.type === 'barren' || d.type === 'molten') {
      const sea = n1.fbm(x + 3100, y, z, 2100, 4, 6, 0.55), dust = n1.fbm(x, y + 700, z, 130, 3, 4, 0.55);
      blend([p.rock[0] * 0.5, p.rock[1] * 0.5, p.rock[2] * 0.52], smoothstep(0.02, 0.3, sea) * 0.62 + smoothstep(0.1, 0.4, dust) * 0.25);
      blend([p.low[0] * 1.25, p.low[1] * 1.24, p.low[2] * 1.2], smoothstep(0.08, 0.35, -dust) * 0.4);
    }

    // Snow creeps downhill toward the poles.
    const line = d.snowLine - (d.type === 'terran' || d.type === 'ocean' || d.type === 'exotic' ? smoothstep(0.62, 0.98, lat) * (d.snowLine + 500) : 0);
    let snow = d.snowLine > 1e8 ? 0 : smoothstep(-160, 260, h - line + patch * 420 + broad * 260);
    if (d.type === 'desert' || d.type === 'barren') snow = smoothstep(0.93, 0.98, lat + patch * 0.02) * 0.9;
    snow *= 1 - smoothstep(0.2, 0.42, steep);
    if (this.hasSea && h < 1) snow = 0;
    blend(p.snow, snow);
    green *= 1 - saturate(snow * 1.6);

    let lava = 0;
    if (this.lavaSea) {
      lava = smoothstep(9, -0.5, h);
      const vein = Math.abs(n1.fbm(x, y - 300, z, 1900, 4, 12, 0.55));
      lava = Math.max(lava, (1 - smoothstep(0.0, 0.035, vein)) * smoothstep(0.3, 0.0, alt) * 0.9);
      blend([0.02, 0.012, 0.01], lava * 0.8);
    } else if (d.type === 'exotic' && d.terrain.crackAmp > 0) {
      const k = Math.abs(n1.fbm(x + 500, y, z, 5200, 5, 4, 0.5));
      // Here and there, not one net over the whole country.
      lava = k < 0.014 ? (1 - smoothstep(0, 0.014, k)) * 0.6 * smoothstep(0.02, 0.3, n1.fbm(x, y + 900, z, 9000, 2, 40, 0.5)) : 0;
    }

    out.r = clamp(r, 0, 1);
    out.g = clamp(g, 0, 1);
    out.b = clamp(b, 0, 1);
    out.rock = rock;
    out.snow = snow;
    out.green = saturate(green) * (1 - (this.cities.length || this.cityWorld ? this.urban(dx, dy, dz) : 0));
    const urban = this.cities.length || this.cityWorld ? this.urban(dx, dy, dz) : 0;
    out.lava = lava * (1 - urban);
    out.urban = urban;
    return out;
  }
}
