import * as THREE from 'three';
import type { PlayerCraft } from '../render/craft';
import type { Deck } from '../render/flagship';
import { HomeDeck, hasCabin, type HomePost, type PostKind } from '../render/home';
import type { World } from '../render/world';
import { hash32 } from '../core/rng';
import { modelOf, readPrize, type ShipId } from '../universe/arms';
import { HAND, type Trade } from '../universe/hands';
import type { Ally } from './firefight';
import type { Flight } from './flight';
import type { Footing } from './footing';
import type { Hands } from './hands';
import { Mates } from './mates';
import type { Walker } from './walker';

const V = () => new THREE.Vector3();
/** Where people like to be, best first. */
const HAUNTS: Record<Trade, PostKind[]> = {
  engineer: ['engine', 'hold'], gunner: ['guns', 'galley'], pilot: ['helm', 'window'], trader: ['hold', 'galley'], medic: ['bunk', 'galley'], scout: ['window', 'helm'], marine: ['galley', 'guns'],
};
/** The seed a captured ship was boarded with, so that its rooms are the same ones. */
const seedOf = (id: ShipId) => {
  const tag = readPrize(id)?.tag;
  if (tag === undefined) return hash32(0xcab1, ...[...id].map((c) => c.charCodeAt(0)));
  const n = tag.includes('-') ? parseInt(tag.split('-')[0]!, 36) : NaN;
  return Number.isFinite(n) ? n >>> 0 : hash32(0xcab2, ...[...tag].map((c) => c.charCodeAt(0)));
};

/** The inside of the player's ship, and the crew: at home in it, or out for a walk. */
export class Cabin {
  home: HomeDeck | null = null;
  mates: Mates | null = null;
  private model = '';
  private on: Footing | null = null;

  constructor(private world: World, private hands: Hands) {}

  get inside() { return !!this.home?.inside; }
  /** The home as somewhere to stand. */
  get room(): Deck | null { return this.home?.deck ?? null; }
  has(id: ShipId) { return hasCabin(id); }

  open(id: ShipId, ship: PlayerCraft, half: THREE.Vector3): HomeDeck {
    if (this.model !== id) this.shut();
    this.model = id;
    return this.home ??= new HomeDeck(this.world, { model: id, name: modelOf(id).name, seed: seedOf(id), hullRadius: ship.radius, hullHalf: half.clone() });
  }
  /** For when the ship itself has changed. */
  shut() {
    if (!this.home) return;
    this.home.inside = false;
    this.home.dispose();
    this.home = null;
    this.model = '';
  }
  follow(f: Flight) {
    if (!this.home) return;
    this.home.pos.copy(f.pos);
    this.home.quat.copy(f.quat);
  }

  /** Brings out whoever should be here. Anybody already about stays where they are; `at` is for those who were standing somewhere as somebody else. */
  gather(on: Footing, at: { id: string; pos: THREE.Vector3 } | null = null) {
    const was = this.on === on ? this.mates : null, home = this.inside, list = home ? this.hands.aboard : this.hands.party;
    const stood = new Map(list.map((h) => [h.id, was?.where(h.id) ?? null] as const)), hidden = [...(was?.hidden ?? [])];
    this.mates?.dispose();
    this.mates = null;
    this.on = on;
    if (!list.length) return;
    const m = this.mates = new Mates(this.world, on, this.hands.mates(list));
    for (const id of hidden) m.hidden.add(id);
    const free = home ? [...this.home!.posts] : [];
    for (const h of list) {
      const w = stood.get(h.id);
      if (w) m.place(h.id, w.pos, w.face);
      else if (at?.id === h.id) m.place(h.id, at.pos);
      const p = home ? take(free, HAUNTS[HAND[h.id]!.trade]) : null;
      if (p) m.post(h.id, p);
    }
  }
  /** Sends everybody home. */
  scatter() {
    this.mates?.dispose();
    this.mates = null;
    this.on = null;
  }

  /** Those who came along and mean to help. From here on the fight moves them. */
  allies(lock: { pos: THREE.Vector3; face: THREE.Vector3 }): Ally[] {
    return this.hands.party.map((h, i) => {
      const d = HAND[h.id]!, w = this.mates?.where(h.id), side = V().set(0, 1, 0).cross(lock.face).multiplyScalar(i ? 0.8 : -0.8);
      this.mates?.hidden.add(h.id);
      return { id: d.id, name: d.name, seed: d.look.seed, arm: d.arm, skill: d.skill, look: { ...d.look, cloth: [...d.look.cloth], trim: [...d.look.trim] }, pos: w?.pos.clone() ?? lock.pos.clone().addScaledVector(lock.face, 0.7).add(side), face: w?.face.clone() ?? lock.face.clone() };
    });
  }
  /** Feet of everybody walking about, for doors. */
  feet(): THREE.Vector3[] {
    return this.mates ? (this.inside ? this.hands.aboard : this.hands.party).flatMap((h) => (this.mates!.hidden.has(h.id) ? [] : this.mates!.where(h.id)?.pos ?? [])) : [];
  }
  update(dt: number, time: number, w: Walker, cam: THREE.Vector3) {
    this.mates?.update(dt, time, w.pos, w.look, cam);
  }
}
/** Takes the first post of the first sort there is, or any at all. */
function take(posts: HomePost[], kinds: PostKind[]): HomePost | null {
  for (const k of kinds) {
    const i = posts.findIndex((p) => p.kind === k);
    if (i >= 0) return posts.splice(i, 1)[0]!;
  }
  return posts.shift() ?? null;
}
