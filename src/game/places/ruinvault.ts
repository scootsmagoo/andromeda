import * as THREE from 'three';
import { VaultDeck, type VaultKit } from '../../render/ruinvault';
import { COLD } from '../../render/ruinstone';
import { LEAVES, leavesRead, pickLeaf } from '../../universe/ruinlore';
import { hash32 } from '../../core/rng';
import type { Site } from '../../universe/sites';
import type { Act, Ctx, Room } from '../field';
import { Sentinel, type Yard } from '../sentinel';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Whether something minds this vault. The small ones only sometimes. */
export const minded = (site: { seed: number; tier: number }) => site.tier > 1 || hash32(site.seed, 0x9d) % 5 < 3;

/** Under a ruin: what they left, what they wrote, and what they left minding it. */
export class Vault implements Room {
  readonly deck: VaultDeck;
  readonly guard: Sentinel | null = null;
  private time = 0; private hum = 1.5; private here = 0;
  /** `took` is called whenever something leaves its box. */
  constructor(readonly kit: VaultKit, private site: Site, private c: Ctx, private took: () => void) {
    const p = kit.plan;
    this.deck = new VaultDeck(c.world, kit, `vault-${site.id}`, site.name);
    kit.chests.forEach((k, i) => { if (c.has(site, `chest${i}`)) k.already(); });
    if (minded(site)) {
      const r = this.deck.rays, copy = (q: THREE.Vector3, out: THREE.Vector3) => out.copy(q);
      const yard: Yard = { stone: p.stone, rays: r, skin: kit.skin, floor: (x, y, z) => p.stone.floor(x, y, z), haze: () => [0.07, 0.066, 0.06], to: copy, from: copy, dirTo: copy, dirFrom: copy };
      const g = this.guard = new Sentinel(site.tier, site.seed, yard, { ...p.guard, yaw: p.guard.r }, 46, 47);
      this.deck.group.add(g.body.group);
      if (c.has(site, 'guard')) g.bury();
      g.onWake = () => c.say('The guard machine has seen you', 'Shoot its eye while it winds up, or the light on its back at any time.');
      g.onDeath = () => { c.done(site, 'guard'); c.say('Guard machine destroyed', 'Search it for parts.'); };
    }
  }
  get quarry() { return this.guard ?? undefined; }
  update(dt: number, c: Ctx) {
    this.time += dt; this.here += dt;
    const r = this.deck.rays, G = this.kit.skin.glow, t = this.time, f = c.feet, g = this.guard;
    r.begin();
    this.deck.air(t);
    G[0] = 0.42 + 0.1 * Math.sin(t * 0.8); G[1] = 0.9 + 0.15 * Math.sin(t * 1.1); G[2] = 0.7 + 0.2 * Math.sin(t * 0.5);
    for (const k of this.kit.chests) k.update(dt, t, r, 0.8);
    const l = this.kit.plan.leaf; r.glow(l.x, l.y + 1.6, l.z - 0.6, 1.6, COLD, 0.1 + 0.03 * Math.sin(t));
    if (g) {
      // Those with more to mind do not wait to be robbed.
      if (g.state === 'sleep' && f && this.site.tier > 1 && this.here > 2 && Math.hypot(f.x - g.pose.x, f.z - g.pose.z) < 15) g.wake();
      g.update(dt, c, f, t);
      const E = this.deck.lights.extra; E.length = 0;
      if (!g.dead) { const hot = g.state === 'tell' || g.state === 'act', e = V(); g.body.spot(g.pose, 'eye', e); E.push({ x: e.x, y: e.y, z: e.z, r: hot ? 11 : 6, c: hot ? [6, 2.2, 0.7] : [0.5, 1.4, 1.7] }); }
    }
    if ((this.hum -= dt) < 0) { this.hum = 9 + Math.random() * 6; c.audio.drone([38, 41, 43, 33][(Math.random() * 4) | 0]!, 0.55, 9); }
    r.end(dt, t);
  }
  acts(feet: THREE.Vector3): Act[] {
    const c = this.c, s = this.site, out: Act[] = [], g = this.guard, busy = !!g?.awake;
    this.kit.chests.forEach((k, i) => { if (!k.open) out.push({ key: `chest${i}`, pos: V(k.at.x, k.at.y, k.at.z), reach: 2.3, label: k.big ? 'Open the great chest' : 'Open the chest', hold: 0.8, do: () => {
      k.open = true; c.done(s, `chest${i}`); c.audio.grind(0.8, 0.9); c.audio.chime(62 + i * 3, 0.6, 1.2);
      c.loot(s, k.big && s.tier > 1 ? 'hoard' : 'relic', 10 + i, k.big ? 'From the great chest' : 'From the chest');
      if (g?.state === 'sleep') g.wake();
      this.took();
    } }); });
    const l = this.kit.plan.leaf, at = V(l.x, l.y, l.z);
    if (at.distanceTo(feet) < 4) out.push({ key: 'leaf', pos: at, reach: 2.2, label: 'Read the wall', off: busy ? 'You cannot read this while the guard machine is active' : null, do: () => this.read() });
    if (g?.dead && !c.has(s, 'guardloot')) out.push({ key: 'wreck', pos: V(g.pose.x, g.pose.y - 0.6, g.pose.z), reach: 3, label: 'Search the machine', hold: 0.8, do: () => { c.done(s, 'guardloot'); c.loot(s, 'wreck', 60, 'From the machine'); } });
    return out;
  }
  private read() {
    const c = this.c, s = this.site;
    let k = LEAVES.findIndex((_, i) => c.has(s, `leaf${i}`));
    if (k < 0) { k = pickLeaf(s.seed, leavesRead(c.deals.p.field.sites)); c.done(s, `leaf${k}`); c.audio.monolith(); }
    c.read(...LEAVES[k]!);
  }
  dispose() { this.guard?.dispose(); if (this.guard) this.deck.group.remove(this.guard.body.group); this.deck.dispose(); }
}
