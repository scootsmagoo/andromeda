import * as THREE from 'three';
import { clamp, lerp } from '../core/math';
import { modelOf, readPrize, type PrizeId } from '../universe/arms';
import { BLACK, CH, DARK, GRAPHITE, type Rgb, Soup, beam, cbox, v3 } from './craft-kit';
import { Yard, bridge, cockpitTub, gunhouse, heavyLeg, lightLeg } from './craft-parts';
import { type Design, type PlayerCraft, Rig, type Stage } from './craft-rig';
import { type Hull, buildHull, colours, shipSkin, skinAt } from './hulls';
import { K, hullUniforms, planetshine } from './stationkit';
import type { World } from './world';

/**
 * Somebody else's ship with the player in the seat: the hull seen out in traffic, fitted with everything
 * the player's own ships have. Where the legs, guns, bridge and gangway go is worked out from the hull
 * itself, so every class of every faction gets a ship out of the same few rules.
 */

interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
interface Plan { design: Design; hull: Hull; box: Box; cabin: { mech: Soup; screen: Soup } }

function bounds(h: Hull): Box {
  const p = h.geo.pos, b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
  for (let i = 0; i < h.geo.nv * 3; i += 3) {
    b.x0 = Math.min(b.x0, p[i]!); b.x1 = Math.max(b.x1, p[i]!);
    b.y0 = Math.min(b.y0, p[i + 1]!); b.y1 = Math.max(b.y1, p[i + 1]!);
    b.z0 = Math.min(b.z0, p[i + 2]!); b.z1 = Math.max(b.z1, p[i + 2]!);
  }
  return b;
}
/** The foremost patch of glass on a hull, which is where somebody will be sitting. */
function glazing(h: Hull, L: number): Box | null {
  const { pos, col, nv } = h.geo, b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
  const each = (f: (x: number, y: number, z: number) => void) => { for (let i = 0; i < nv; i++) if (col[i * 4 + 3] === K.glass) f(pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!); };
  let z0 = Infinity;
  each((_x, _y, z) => { z0 = Math.min(z0, z); });
  if (z0 === Infinity) return null;
  each((x, y, z) => {
    if (z > z0 + Math.max(3, L * 0.06)) return;
    b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z);
  });
  return b;
}

const PLANS = new Map<PrizeId, Plan>();
function plan(id: PrizeId): Plan {
  // The tag only tells sisters apart.
  const { cls, faction, variant } = readPrize(id)!, key: PrizeId = `prize:${cls}:${faction}:${variant}:`, have = PLANS.get(key);
  if (have) return { ...have, design: { ...have.design, id } };
  const M = modelOf(id), H = buildHull(cls, faction, variant, true, cls === 'capital' ? 2 : 1), k0 = H.geo, B = bounds(H), L = B.z1 - B.z0, small = L < 60, paint = colours(faction);
  const y = new Yard(), P = y.parts, k = clamp(L / 19, 0.9, 16), zAt = (t: number) => lerp(B.z0, B.z1, t);
  const under = (x: number, z: number) => skinAt(k0, x, z, -1), over = (x: number, z: number) => skinAt(k0, x, z, 1);
  const wide = (z: number) => { const s = H.slabs, i = clamp(Math.floor(((z + H.radius) / (H.radius * 2)) * (s.length / 6)), 0, s.length / 6 - 1) * 6; return s[i]! > s[i + 1]! ? 1 : Math.max(-s[i]!, s[i + 1]!); };

  for (const [x, yy, z, r] of H.engines) y.nozzles.push({ at: v3(x, yy, z + r * 0.12), r: r * 0.7 });
  const r0 = Math.max(...H.engines.map((e) => e[3])), zs = Math.max(...H.engines.map((e) => e[2]));
  y.pulse = { at: v3(0, H.engines.reduce((n, e) => n + e[1], 0) / H.engines.length, zs + r0 * 0.3), r: r0 * 0.6 };

  // ---- Guns: what the hull came with, then more until the paperwork is right.
  for (const g of H.guns) if (g.n[2] < 0) y.guns.push(v3(...g.p));
  for (const l of H.lances) y.guns.push(v3(...l));
  const gun = (x: number, t: number, len: number, r: number) => {
    const z = zAt(t), h = under(x, z);
    if (h === null) return;
    const block = cbox(r * 5, r * 5, len * 0.7, r, [...paint.alt]).at(x, h + r * 0.6, z - len * 0.15);
    y.paint(block);
    if (x) y.paint(block.mirror());
    y.gun(x, h - r * 1.1, z - len * 0.2, len, r);
  };
  if (cls === 'gunship') {
    y.both('mech', cbox(1.1, 0.9, 4, 0.2, GRAPHITE).at(7.6, -0.3, -7.2));
    y.gun(7.6, -0.35, -8.2, 5.4, 0.26);
  } else {
    // Under the bow, as near the middle as there is anything to hang them from.
    const big = cls === 'capital', want = Math.max(M.guns, 1), len = big ? 34 : clamp(L * 0.09, 2.4, 11), r = big ? 2.1 : clamp(L * 0.0045, 0.1, 0.55);
    for (const t of [0.2, 0.26, 0.14, 0.32, 0.1, 0.38, 0.44]) for (const x of want - y.guns.length > 1 ? [0.35, 0.6, 0.2] : [0, 0.12, 0.3]) {
      if (y.guns.length < want && !y.guns.some((g) => Math.abs(g.z - (zAt(t) - len * 1.2)) < len * 0.6 && Math.abs(Math.abs(g.x) - x * wide(zAt(t))) < r * 8)) gun(cls === 'courier' && x ? 1.3 : x * wide(zAt(t)), t, len, r);
    }
  }

  // ---- Turrets on the rings left for them, or wherever there is a flat place on the back.
  const seat = H.seats.slice(0, M.turrets).map((s) => ({ at: v3(s.p[0], s.p[1] - s.up * s.s * 0.1, s.p[2]), up: v3(0, s.up, 0), rest: v3(-Math.sin(s.aim), 0, -Math.cos(s.aim)), k: s.s * 0.6 }));
  for (let i = 0; !H.seats.length && i < M.turrets; i++) for (const t of i ? [0.12, 0.16, 0.2] : [0.9, 0.87, 0.93]) {
    const z = zAt(t), h = over(0, z);
    if (h === null) continue;
    const s = 1.7;
    P.mech.add(cbox(s * 2.4, 1.2, s * 2.4, 0.3, GRAPHITE).at(0, h - 0.2, z));
    seat.push({ at: v3(0, h + 0.3, z), up: v3(0, 1, 0), rest: v3(0, 0, i ? -1 : 1), k: s });
    break;
  }

  // ---- Standing on something. The shuttles come with feet of their own.
  let low = B.y0;
  for (const m of seat) if (m.up.y < 0) low = Math.min(low, m.at.y - m.k * 1.3);
  const shod = cls === 'shuttle', FEET = shod ? H.feet : -low + clamp(L * 0.014, 0.9, 9);
  if (!shod) {
    const stand = (t: number, xs: readonly number[]) => {
      const z = zAt(t), w = wide(z);
      for (const x of xs) {
        const h = under(x * w, z);
        if (h === null) continue;
        const size = small ? clamp(L / 22, 0.8, 1.9) : clamp(Math.pow(L / 88, 0.75) * 2, 2, 11), top = h + size * (small ? 0.35 : 0.7), len = FEET + top, s = Math.min(size, len / 1.9), leg = small ? lightLeg(len, s, x !== 0) : heavyLeg(len, s);
        for (const e of x ? [-1, 1] : [1]) {
          y.movers.push({ soup: leg, skin: 'mech', at: v3(e * x * w, top, z), axis: 'x', shut: -1.545, open: 0, part: 'leg' });
          P.mech.add(cbox(s * 1.5, s * 0.5, s * 2.2, s * 0.1, DARK).at(e * x * w, h + s * 0.12, z));
        }
        return;
      }
    };
    if (small) { stand(0.24, [0]); stand(0.66, [0.34, 0.24, 0.12]); } else { stand(0.2, [0.4, 0.28, 0.16]); stand(0.8, [0.4, 0.28, 0.16]); }
  }
  // The gangway goes where the belly is lowest, so that it need not be long.
  const door = clamp(1.2 + L * 0.012, 1.4, 5), x0 = small ? 0.5 : 2;
  let sill = -Infinity, dz = zAt(0.35);
  for (let i = 0; i <= 16; i++) {
    const z = zAt(0.2 + i * 0.022), a = under(x0, z), b = under(-x0, z);
    if (a === null || b === null) continue;
    const h = Math.max(a, b);
    if (sill === -Infinity || h < sill - 0.05) { sill = h; dz = z; }
  }
  if (sill === -Infinity) sill = B.y0 + 1;
  const foot = y.gangway(x0, sill - 0.03, dz, door, Math.max(FEET + sill, 0.8));

  // ---- Somewhere to sit.
  const g = glazing(H, L), eye = v3(0, 0, 0), cabin = { mech: new Soup(), screen: new Soup() };
  if (g && small) {
    eye.set(0, 0, lerp(g.z0, g.z1, 0.62));
    eye.y = (over(0, eye.z) ?? g.y1) - 0.62;
  } else if (g) eye.set((g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2, lerp(g.z0, g.z1, 0.4));
  else {
    // Some peoples see no need for windows. We do.
    const z = zAt(cls === 'capital' ? 0.3 : 0.17), h = over(0, z) ?? B.y1 * 0.5, s = small ? 1 : clamp(L / 200, 1, 2.6), c: Rgb = [...paint.main];
    y.paint(cbox(7 * s, 3.4 * s, 8 * s, 0.7 * s, c).at(0, h + 0.6 * s, z));
    y.paint(cbox(7.4 * s, 0.5 * s, 8.6 * s, 0.2 * s, [...paint.trim]).at(0, h + 4.4 * s, z));
    y.mech(cbox(6.8 * s, 2 * s, 7.6 * s, 0.4 * s, [0.012, 0.013, 0.016]).at(0, h + 3.2 * s, z));
    for (const e of [-1, 1]) y.paint(cbox(0.4 * s, 2.2 * s, 0.4 * s, 0.08, c).at(e * 3.5 * s, h + 3.2 * s, z - 3.9 * s));
    eye.set(0, h + 3.3 * s, z - 2 * s);
  }
  if (cls === 'interceptor') {
    const tub = cockpitTub();
    for (const [to, s] of [[cabin.mech, tub.mech], [cabin.screen, tub.screen]] as const) to.add(s.at(eye.x, eye.y - 0.95, eye.z + 4.1));
    for (const [z, w] of [[-1.15, 0.05], [0.25, 0.09]] as const) {
      const path = Array.from({ length: 13 }, (_, i) => { const a = lerp(-0.12, Math.PI + 0.12, i / 12); return v3(eye.x + Math.cos(a) * 0.98, eye.y - 0.5 + Math.sin(a) * 1.22, eye.z + z); });
      cabin.mech.add(beam(path, path.map((p) => v3(p.x - eye.x, p.y - eye.y + 0.5, 0).normalize()), w, 0.05, GRAPHITE));
    }
  } else bridge({ ...P, mech: cabin.mech, screen: cabin.screen }, eye, small ? { w: 1.5, up: 0.72, down: 0.62, ahead: 1.5, lean: -0.35, panes: 2 } : { w: 3, up: 1.0, down: 0.8, ahead: 2.6, lean: -0.5, panes: 4, helm: cls === 'capital' });

  // ---- Lamps, thrusters, and the places where it will come apart.
  for (const n of H.navs) y.nav.push({ p: n.p, c: n.c, kind: n.blink <= 0 ? 0 : n.blink < 1 ? 1 : 2, size: 1.15 * Math.sqrt(n.size) });
  const jet = (t: number): readonly [number, number, number, number] => { const z = zAt(t), w = wide(z) * 0.55; return [w, (over(w, z) ?? 0) * 0.6, z, -0.3]; };
  const wounds = [[0.62, 0.6], [0.78, -0.5], [0.45, -0.7], [0.3, 0.4], [0.86, 0.3], [0.55, -0.2]].map(([t, s]) => { const z = zAt(t!), x = wide(z) * s! * 0.8; return v3(x, over(x, z) ?? 0, z); });
  P.mech.add(cbox(0.5 * Math.sqrt(k), 0.2 * Math.sqrt(k), 0.1, 0.02, BLACK, [9, 8.2, 7, CH.gear]).at(0, (under(0, zAt(0.12)) ?? 0) + 0.05, zAt(0.12)));
  const far = Math.max(L, (B.x1 - B.x0) * 1.35) * 1.18;
  const design: Design = {
    id, parts: P, tile: [6 * Math.pow(k, 0.5), 2.6 * Math.pow(k, 0.4)], number: '', name: '', clearance: FEET, eye, ramp: foot, lamp: v3(0, 0, B.z0 + 0.5),
    chase: { dist: far + 2, height: far * 0.26 }, k, movers: y.movers, nozzles: y.nozzles, pulse: y.pulse, nav: y.nav, rcs: [jet(0.2), jet(0.82)],
    heat: { across: Math.max(k, (B.x1 - B.x0) / 17), along: L / 17.5, z: B.z0 - L * 0.045 }, guns: y.guns, turret: gunhouse([...paint.alt], [...paint.trim], 2, 2.6), mounts: seat, wounds, radius: H.radius,
  };
  const out = { design, hull: H, box: B, cabin };
  PLANS.set(key, out);
  return out;
}

/** Room it takes up on a pad: across, up from the deck, and ahead of its middle. */
export function berthing(id: PrizeId): { wide: number; high: number; ahead: number } {
  const { box, design } = plan(id);
  return { wide: box.x1 - box.x0, high: design.clearance + box.y1, ahead: -box.z0 };
}
/** Bow to stern, metres. */
export const prizeLength = (id: PrizeId) => { const { box } = plan(id); return box.z1 - box.z0; };


/** A Rig whose hull came from somebody else's yard. */
class Prize extends Rig {
  private inst: THREE.InstancedBufferAttribute;
  private body: THREE.InstancedMesh;
  private cabin: THREE.Mesh[];
  private u: ReturnType<typeof hullUniforms>;
  private glow = new THREE.Vector3();
  private studio: boolean;
  private seed: number;
  constructor(world: World, p: Plan, faction: number, tag: string, stage?: Stage) {
    super(world, p.design, stage);
    this.studio = !!stage;
    this.seed = [...tag].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) / 997;
    this.u = hullUniforms(world.tex.detail, colours(faction), null);
    this.u.uTime = this.time;
    const g = p.hull.geo.build(), mat = this.keep(shipSkin(this.stage.lit, this.u));
    this.inst = new THREE.InstancedBufferAttribute(new Float32Array([0, 1, this.seed, 0]), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInst', this.inst);
    const m = (this.body = new THREE.InstancedMesh(g, mat, 1));
    m.setMatrixAt(0, new THREE.Matrix4());
    m.frustumCulled = false;
    m.receiveShadow = true;
    // The biggest are longer than the sun's shadow can reach.
    m.castShadow = p.design.radius! < 300;
    m.onBeforeRender = (_r, _s, cam) => { (this.u.uShineV!.value as THREE.Vector3).copy(this.glow).transformDirection(cam.matrixWorldInverse); };
    // What the Rig calls the hull is only the trimmings here.
    this.group.getObjectByName('hull')!.name = 'trim';
    m.name = 'hull';
    this.group.add(m);
    for (const o of [...this.group.children]) if ((o as THREE.Mesh).geometry.getAttribute('position').count === 0) this.group.remove(o);
    this.cabin = [this.mesh(p.cabin.mech.build(p.design.tile[1]), this.mechMat), this.mesh(p.cabin.screen.build(1), this.screenMat)];
    for (const c of this.cabin) c.castShadow = false;
  }
  override update(dt: number, time: number) {
    super.update(dt, time);
    const lv = this.lv.value, n = this.world.nearest, e = this.u.uShineE!.value as THREE.Color, dim = 0.3 * this.gain.value;
    this.inst.setXYZW(0, lv[CH.engine]!, lv[CH.window]!, this.seed, this.cockpit && this.radius < 40 ? this.eye.z - 1000 : this.damage);
    this.inst.needsUpdate = true;
    // Light off the nearest world, and a breath of it from everywhere, as on the player's other ships.
    if (n && !this.studio) planetshine(n, this.world.camPos, e, this.glow); else { e.setRGB(0, 0, 0); this.glow.set(0, 1, 0); }
    e.r += dim; e.g += dim; e.b += dim * 1.1;
    for (const c of this.cabin) c.visible = this.cockpit;
  }
  override dispose() {
    super.dispose();
    this.body.geometry.dispose();
    this.body.dispose();
  }
}

/** A captured ship, ready to fly. */
export function prizeCraft(world: World, id: PrizeId, stage?: Stage): PlayerCraft {
  const { faction, tag } = readPrize(id)!;
  return new Prize(world, plan(id), faction, tag, stage);
}
