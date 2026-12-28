import * as THREE from 'three';
import { damp, lerp, saturate, smoothstep, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { BroodView } from '../render/brood-body';
import { CaveDeck, lightAt, loose, type Dug } from '../render/cave-deck';
import type { Glow, Spot } from '../render/cave-dress';
import { finish } from '../universe/hollow';
import { shape } from '../render/cave-shapes';
import { Tracers } from '../render/tracers';
import { densOf } from '../universe/cave-dens';
import type { Site } from '../universe/sites';
import { Brood, STATS, type Beast } from './brood';
import { Between, SAME, YIELD } from './brood-host';
import type { Lair } from './brood-rig';
import type { Act, Ctx, Room, Sight } from './field';
import type { Quarry, Target } from './munitions';
import { Seams, type Mining } from './places/cave-seams';
import { AIR, LOGS, RARE, WRECK_LOG } from './places/cave-words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
interface Thingy { spot: Spot; meshes: THREE.InstancedMesh[]; open: number; done: boolean }
interface Clutch { spot: Spot; mesh: THREE.InstancedMesh; mark: Target; hp: number; t: number; warm: number }

/** Being in a cave: what is there to take, to read, to run from and to follow back out. */
export class CaveRoom implements Room {
  readonly deck: CaveDeck; readonly lamp = { k: 0.34, wide: 0.85 }; readonly brood: Brood; readonly quarry: Quarry; readonly mining: Mining;
  private T: Tracers; private host: Between; private things: Thingy[] = []; private eggs: Clutch[] = [];
  private met = false; private away = false; private fierce = false; private rareSeen = false; private hot = 0; private hint = { at: V(), left: 0 }; private hintT = 0; private swim = 0; private ring = 0; private beat: Glow | null = null; private stepWas: (() => void) | null = null;
  constructor(private c: Ctx, readonly site: Site, readonly dug: Dug, private day: () => { k: number; rgb: Rgb }) {
    const { cave, dress } = dug, has = (w: string) => c.has(site, w), done = (w: string) => c.done(site, w), geo = (id: string) => finish(shape(id));
    const deck = (this.deck = new CaveDeck(c.world, dug, { id: `cave-${site.id}`, name: site.name, seed: site.seed })), R = cave.rock, solids = dress.solids;
    this.T = new Tracers(c.world, c.world.self); deck.fx.add(this.T.fx); deck.group.add(this.T.solid); this.T.floor = (x, y, z) => R.floor(x, y, z, 12); this.T.wall = (p, d, m) => deck.ray(p, d, m);
    const lair: Lair = { dist: (x, y, z) => R.at(x, y, z), normal: (x, y, z, o) => R.normal(x, y, z, o), ray: (p, v, m) => R.ray(p, v, m), floor: (x, y, z) => R.floor(x, y, z, 14), ceiling: (x, y, z) => R.ceiling(x, y, z), nodes: cave.nodes, push: (p, r) => { R.push(p, Math.min(r, 1.35)); for (const s of solids) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz); if (d < s.r + r && d > 1e-3) { const k = (s.r + r - d) / d; p.x += dx * k; p.z += dz * k; } } } };
    const view = new BroodView(c.world, c.world.self); deck.group.add(view.solid); deck.fx.add(view.fx);
    this.host = new Between(c, SAME, () => c.world.lamp.intensity > 1, (b) => { if (/^(h|e)\d/.test(b.id)) return; done(`b-${b.id}`); if (b.kind === 'mother') this.won(); });
    this.brood = new Brood(lair, this.host, { seed: site.seed, tier: site.tier, hue: dress.look.hue, hue2: dress.look.hue2 }, view, this.T);
    for (const d of densOf(cave)) if (!has(`b-${d.id}`)) this.brood.add({ id: d.id, kind: d.kind, at: V(...d.at), den: d.den, size: d.size, up: d.up ? V(...d.up) : undefined });
    this.mining = new Seams(c, deck, dug, geo, this.T, has, done);
    const put = (id: string, p: V3, q: THREE.Quaternion, s: number, tint: number[] = [1, 1, 1], glow: number[] = [1, 1, 1]) => { const lit = lightAt(dug, p), k = 6 / Math.max(6, lit[0]! + lit[1]! + lit[2]!), m = loose(geo(id), deck.things, tint, glow, [lit[0]! * k, lit[1]! * k, lit[2]! * k, lit[3]! * k]); m.setMatrixAt(0, M.compose(p, q, V(s, s, s))); deck.group.add(m); return m; };
    for (const s of dress.spots) {
      const q = Q.setFromUnitVectors(V(0, 0, -1), s.face.lengthSq() > 0.1 ? s.face : V(0, 0, -1)).clone(), T: Thingy = { spot: s, meshes: [], open: has(s.id) ? 1 : 0, done: has(s.id) };
      if (s.kind === 'chest' || s.kind === 'hoard') { T.meshes.push(put('chest', s.pos, q, s.size), put('lid', s.pos, q, s.size)); this.lid(T); }
      else if (s.kind === 'body') T.meshes.push(put('sitter', s.pos, q, 1)); else if (s.kind === 'camp') T.meshes.push(put('camp', s.pos, q, 1));
      else if (s.kind === 'hull') T.meshes.push(put('hull', s.pos.clone().setY(s.pos.y - 0.4), Q.setFromUnitVectors(UP, V(s.face.x * -0.3, 1, s.face.z * -0.3).normalize()).clone(), s.size));
      else if (s.kind === 'heart') { const h = dress.look.hue; T.meshes.push(put('crystal1', s.pos, q, s.size * 1.5, [h[0], h[1], h[2]], [h[0] * 1.2, h[1] * 1.2, h[2] * 1.2])); this.beat = { x: s.pos.x, y: s.pos.y + 2, z: s.pos.z, rgb: [0, 0, 0], reach: 15 }; deck.sparks.push(this.beat); }
      else if (s.kind === 'swimmer') { const h = dress.look.hue2; T.meshes.push(put('swimmer', s.pos, q, s.size, [1, 1, 1], [h[0], h[1], h[2]])); }
      else if (s.kind === 'eggs') { if (has(s.id)) continue; const mesh = put('clutch', s.pos, q, s.size); this.eggs.push({ spot: s, mesh, hp: 26, t: 0, warm: 0, mark: null! }); const e = this.eggs[this.eggs.length - 1]!; e.mark = { key: e, mid: s.pos.clone().setY(s.pos.y + 0.25), r: 0.45 * s.size, dead: true, blow: (b) => { if (e.hp <= 0 || b.how === 'pull' || b.how === 'lift') return; e.hp -= b.damage; this.T.bleed(b.at, b.dir, 0.4, [0.5, 0.3, 0.05]); c.audio.splat(0.6); if (e.hp <= 0) this.smash(e); } }; continue; }
      else continue;
      this.things.push(T);
    }
    this.quarry = {
      line: (f, d, m) => { let best = this.brood.quarry.line(f, d, m); const q = this.mining.quarry.line(f, d, best?.d ?? m); if (q) best = q; for (const e of this.eggs) { const v = e.mark.mid.clone().sub(f), t = v.dot(d), h = e.mark.r ** 2 - (v.lengthSq() - t * t); if (h > 0 && t > 0 && t - Math.sqrt(h) < (best?.d ?? m)) best = { d: Math.max(0, t - Math.sqrt(h)), head: false, t: e.mark }; } return best; },
      near: (at, r, out) => { this.brood.quarry.near(at, r, out); this.mining.quarry.near(at, r, out); for (const e of this.eggs) if (e.mark.mid.distanceTo(at) < r + e.mark.r) out.push(e.mark); },
      noise: (at, loud) => this.brood.quarry.noise!(at, loud),
    };
  }
  /** A clutch gives up what was in it, dead or alive. */
  private smash(e: Clutch, alive = 0) {
    const p = e.mark.mid; this.T.mince(p, UP, [0.5, 0.26, 0.04], 0.6); this.T.dust(p, UP, 0.5); this.c.audio.splat(0.9); this.eggs.splice(this.eggs.indexOf(e), 1); this.deck.group.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.dispose(); this.c.done(this.site, e.spot.id);
    for (let i = 0; i < alive; i++) { const a = i * 2.4; this.brood.hatch(p.clone().add(V(Math.cos(a) * 0.3, 0.35, Math.sin(a) * 0.3)), `h${e.spot.id}-${i}`, e.spot.hall, V(Math.cos(a) * 1.6, 3, Math.sin(a) * 1.6)); }
  }
  private lid(t: Thingy) { const s = t.spot, q = Q.setFromUnitVectors(V(0, 0, -1), s.face).clone(), k = s.size, w = smoothstep(0, 1, t.open); M.compose(s.pos.clone().add(V(0, 0.42, 0.3).multiplyScalar(k).applyQuaternion(q)), q.multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), w * 1.9)), V(k, k, k)); t.meshes[1]!.setMatrixAt(0, M); t.meshes[1]!.instanceMatrix.needsUpdate = true; }
  private won() { this.c.announce('She is dead', 'The rest of them seem to be taking it badly', 5); this.c.audio.discover(); }

  /** The first moment inside. */
  private arrive() {
    const { c, dug } = this, f = c.armed.fight, th = dug.cave.plan.theme, w = c.walker;
    this.met = true; c.announce(this.site.name, AIR[th], 5); c.found(this.site, AIR[th]);
    if (w) { this.stepWas = w.onStep; w.onStep = () => { const p = this.deck.pool(w.pos); if (p && p.deep > 0.06 && th !== 'lava') { this.ring = 1; c.audio.splat(0.25); } else this.stepWas?.(); }; }
    if (!f) return; f.onFall = () => c.fall();
    for (const a of c.party({ pos: c.feet!.clone(), face: this.deck.door.face.clone() })) f.addAlly(a); f.onAllyLine = (a, t) => c.shout(a.name, t); f.onAllyDown = (a) => c.shout(a.name, 'I am sitting this one out.');
  }

  update(dt: number, c: Ctx) {
    const { deck, dug, T, brood } = this, feet = c.feet, day = this.day(), th = dug.cave.plan.theme; deck.sky.setRGB(day.rgb[0] * day.k, day.rgb[1] * day.k, day.rgb[2] * day.k);
    if (feet && !this.met) this.arrive();
    this.host.update(dt, brood); brood.update(dt, c.time); brood.draw(deck.u.uEye.value); this.mining.update(dt);
    if (brood.hunting && !this.fierce) { this.fierce = true; if (c.walker && !c.armed.drawn && c.armed.kit.owned.length) c.armed.draw(true, c.walker); }
    const mum = brood.all.find((b) => b.kind === 'mother'); if (mum && mum.aware >= 1 && mum.state !== 'dead' && !this.boss) { this.boss = mum; c.announce('Brood mother', 'All of this is hers', 4); c.audio.doom(); }
    for (const t of this.things) {
      if ((t.spot.kind === 'chest' || t.spot.kind === 'hoard') && t.done && t.open < 1) { t.open = Math.min(1, t.open + dt * 2.2); this.lid(t); }
      if (t.spot.kind === 'swimmer') { this.swim += dt * 0.32; const h = dug.cave.plan.halls[t.spot.hall]!.pool!, a = this.swim, r = h.r * (0.62 + 0.12 * Math.sin(a * 2.3)), p = V(h.x + Math.cos(a) * r, h.level - 0.42 + 0.1 * Math.sin(a * 3), h.z + Math.sin(a) * r), d = V(-Math.sin(a), 0.05 * Math.cos(a * 3), Math.cos(a)).normalize(); M.compose(p, Q.setFromUnitVectors(V(0, 0, -1), d).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.16 * Math.sin(a * 17))), V(1, 1, 1).multiplyScalar(t.spot.size)); t.meshes[0]!.setMatrixAt(0, M); t.meshes[0]!.instanceMatrix.needsUpdate = true; if (feet && !this.rareSeen && feet.distanceTo(p) < 13) { this.rareSeen = true; c.say(RARE.lake, 'It has not noticed. It has not noticed anything for some time'); c.audio.discover(); } }
      else if ((t.spot.kind === 'heart' || t.spot.kind === 'hull') && feet && !this.rareSeen && feet.distanceTo(t.spot.pos) < 11 && deck.sight(feet.clone().setY(feet.y + 1.6), t.spot.pos.clone().setY(t.spot.pos.y + 1.8))) { this.rareSeen = true; c.say(RARE[t.spot.kind]); c.audio.discover(); }
    }
    if (this.beat) { const b = (c.time * 0.9) % 1, k = Math.exp(-b * 7) + 0.6 * Math.exp(-Math.abs(b - 0.22) * 14), h = dug.dress.look.hue; this.beat.rgb = [h[0] * 22 * k, h[1] * 22 * k, h[2] * 22 * k]; }
    // They can tell when somebody is standing over them.
    if (feet) for (const e of [...this.eggs]) { e.t += dt; const l = e.spot.pos.distanceTo(feet); e.warm = l < 3 ? e.warm + dt * (1 + (c.walker?.speed ?? 0) * 0.3) : Math.max(0, e.warm - dt * 0.5); const s = e.spot.size * (1 + 0.05 * saturate(e.warm) * Math.sin(e.t * 14)); e.mesh.setMatrixAt(0, M.compose(e.spot.pos, Q.setFromAxisAngle(UP, 0), V(s, s, s))); e.mesh.instanceMatrix.needsUpdate = true; if (e.warm > 4.5) { this.smash(e, 2); break; } }
    if (feet) {
      if (feet.distanceTo(deck.door.pos) > 4) this.away = true;
      const p = deck.pool(feet), sp = c.walker?.speed ?? 0; this.ring = Math.max(0, this.ring - dt * 0.8); deck.wade.set(feet.x, 0, feet.z, p ? Math.max(this.ring, saturate(sp / 3)) : lerp(deck.wade.w, 0, damp(2, dt)));
      if (th === 'lava') { let near = 0; for (const h of dug.cave.plan.halls) if (h.pool) near = Math.max(near, feet.y < h.pool.level + 0.5 ? saturate(1.5 - Math.hypot(feet.x - h.pool.x, feet.z - h.pool.z) / h.pool.r) * 2 : 0); const deep = p && p.deep > 0.03; this.hot += dt * (deep ? 3 : near > 0.5 ? 0.5 : 0); if (this.hot > 1) { this.hot = 0; if (c.armed.fight) c.armed.fight.hurt(deep ? 12 : 3, feet); else c.hurt(deep ? 12 : 3); if (deep) { c.shove(V(0, 3.4, 0), 0); T.flames(feet, 0.1, 1.4); } c.audio.beast('hiss', 1, 0.6); } }
      if ((this.hintT -= dt) < 0) { this.hintT = 0.35; this.point(feet); }
      if (this.away && feet.z > -0.15) { this.away = false; c.leave(); }
    }
  }
  private boss: Beast | null = null;
  /** The furthest bit of the way back that can be seen from here. */
  private point(feet: V3) {
    const N = this.dug.cave.nodes, eye = V(feet.x, feet.y + 1.5, feet.z); let k = -1, bd = 1e9; for (let i = 0; i < N.length; i++) { const q = N[i]!.pos, d = (q[0] - feet.x) ** 2 + 2 * (q[1] - feet.y) ** 2 + (q[2] - feet.z) ** 2; if (N[i]!.to.length && d < bd) { bd = d; k = i; } }
    if (k < 0) return; this.hint.left = N[k]!.door + Math.sqrt(bd); let at = k;
    for (let i = 0; i < 40; i++) { const n = N[at]!, j = n.to.reduce((a, b) => (N[b]!.door < N[a]!.door ? b : a), at); if (j === at) break; const q = N[j]!.pos; if (!this.deck.sight(eye, V(q[0], q[1] + 1.5, q[2]))) { if (at === k) at = j; break; } at = j; }
    const q = N[at]!.pos; this.hint.at.set(q[0], q[1] + 1.7, q[2]);
  }

  acts(feet: V3): Act[] {
    const { c, site } = this, out = this.mining.acts(feet);
    for (const t of this.things) {
      const s = t.spot, k = s.kind, near = s.pos.distanceTo(feet); if (near > 4 + s.size) continue; const salt = hash32(site.seed, s.id.length * 31 + (s.pos.x * 10 | 0)), finish1 = () => { t.done = true; c.done(site, s.id); };
      if (k === 'chest' && !t.done) out.push({ key: s.id, pos: s.pos, reach: 2.2, label: 'Open the strongbox', do: () => { finish1(); c.audio.reload(); c.loot(site, 'locker', salt, 'Strongbox'); } });
      if (k === 'hoard' && !t.done) { const busy = this.brood.all.some((b) => b.state !== 'dead' && b.aware >= 1 && b.rig.pos.distanceTo(s.pos) < 22); out.push({ key: s.id, pos: s.pos, reach: 2.4, label: 'Open the hoard', hold: 1.1, off: busy ? 'Not while something is trying to eat you' : null, do: () => { finish1(); c.loot(site, 'hoard', salt, 'The hoard'); c.audio.discover(); this.T.dust(s.pos, UP, 1.6); } }); }
      if (k === 'body') { const L = new Rng(salt).pick(LOGS); out.push({ key: s.id, pos: s.pos, reach: 2.1, label: t.done ? 'Read the log again' : 'Go through the pockets', hold: t.done ? 0 : 0.7, do: () => { if (!t.done) { finish1(); c.loot(site, 'body', salt, 'They will not miss it'); } c.read(L.title, L.text); } }); }
      if (k === 'camp') { const L = new Rng(salt + 5).pick(LOGS); out.push({ key: s.id, pos: s.pos, reach: 2.3, label: t.done ? 'Read the camp log' : 'Search the camp', do: () => { if (!t.done) { finish1(); c.loot(site, 'crate', salt, 'Somebody’s camp'); } c.read(L.title, L.text); } }); }
      if (k === 'hull') out.push({ key: s.id, pos: s.pos, reach: 2.6 + s.size, label: t.done ? 'Read the flight recorder' : 'Search the wreck', hold: t.done ? 0 : 1.2, do: () => { if (!t.done) { finish1(); c.loot(site, 'wreck', salt, 'What was up front'); } c.read(WRECK_LOG.title, WRECK_LOG.text); } });
      if (k === 'heart') out.push({ key: s.id, pos: s.pos, reach: 3.2, label: 'Put a hand on it', do: () => { const K = c.armed.kit; K.heal(); c.audio.monolith(); if (!t.done) { finish1(); c.pack.add('lumen', 3); c.say('It knew you were coming', 'Mended, and three lumen crystals the richer'); } else c.say('Still warm', 'Mended'); } });
    }
    for (const e of this.eggs) if (e.spot.pos.distanceTo(feet) < 2.4) out.push({ key: e.spot.id, pos: e.spot.pos, reach: 2.2, label: 'Lift one out, gently', hold: 1.6, do: () => { c.pack.add('egg', 1); const r = Math.random(); this.smash(e, r < 0.4 ? 1 : 0); c.say('Empty egg', r < 0.4 ? 'That one was. Its neighbour was not' : 'Nobody woke up'); } });
    for (const b of this.brood.all) if (b.state === 'dead' && !b.picked && b.t > 0.8 && b.rig.lost.size < 6 && b.rig.pos.distanceTo(feet) < 2.4 + b.rig.ride * 0.6) out.push({ key: `b${b.id}`, pos: b.rig.pos, reach: 2.3 + b.rig.ride * 0.6, label: YIELD[b.kind].label, hold: 0.5, do: () => { b.picked = true; const got: { id: string; n: number }[] = [], r = new Rng(hash32(site.seed, b.id.length, (b.age * 100) | 0)); for (const [id, p, lo, hi] of YIELD[b.kind].items) if (r.chance(p)) got.push({ id, n: r.int(lo, hi) }); c.audio.splat(0.7); c.audio.confirm(); c.say(STATS[b.kind].name, c.pack.loot({ items: got, credits: 0, arm: null })); } });
    return out;
  }
  sights(feet: V3): Sight[] {
    const out: Sight[] = []; if (feet.distanceTo(this.deck.door.pos) > 9) out.push({ key: 'wayout', pos: this.hint.at, label: 'Way out', sub: `${Math.round(this.hint.left)} m`, edge: true });
    const b = this.boss; if (b && b.state !== 'dead') out.push({ key: 'boss', pos: b.rig.pos.clone().setY(b.rig.pos.y + 2.6 * b.rig.size), label: 'Brood mother', sub: `${Math.max(1, Math.round((b.hp / b.max) * 100))}%`, job: true, edge: true });
    const h = this.things.find((t) => t.spot.kind === 'hoard'); if (h && !h.done && feet.distanceTo(h.spot.pos) < 24 && this.deck.sight(V(feet.x, feet.y + 1.5, feet.z), V(h.spot.pos.x, h.spot.pos.y + 1, h.spot.pos.z))) out.push({ key: 'hoard', pos: h.spot.pos.clone().setY(h.spot.pos.y + 1.2), label: 'Hoard', job: true });
    return out;
  }
  dispose() { this.brood.dispose(); this.mining.dispose(); for (const t of this.things) for (const m of t.meshes) { m.geometry.dispose(); m.dispose(); } for (const e of this.eggs) { e.mesh.geometry.dispose(); e.mesh.dispose(); } const f = this.c.armed.fight; if (f) f.beasts.length = 0; this.deck.dispose(); }
}
