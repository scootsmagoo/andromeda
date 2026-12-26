import * as THREE from 'three';
import { clamp } from '../core/math';
import { Rng } from '../core/rng';
import { readPrize, type ShipId } from '../universe/arms';
import type { Deck } from './flagship';
import { FINDS_MAX, drawFind, drawStow } from './home-fit';
import { homeMaterial } from './home-look';
import { homePlan, settleIn, type Home, type HomeId, type HomePost } from './home-plan';
import { homeLivery, homeTaste } from './home-taste';
import { PIRATES } from './hulls';
import { PrizeDeck, boardable } from './prize';
import type { Build, Taste } from './prize-build';
import { Plan, type Piece, type Room } from './prize-plan';
import { blobMesh } from './stationdeck';
import type { HullUniforms, Livery } from './stationkit';
import type { World } from './world';

export type { HomePost, PostKind } from './home-plan';

/** Whether there is anywhere to stand up in. */
export function hasCabin(id: ShipId): boolean { const p = readPrize(id); return p ? boardable(p.cls) : id !== 'needle' && id !== 'sovereign'; }

/** Things that arrive one at a time and share a mesh: the first `n` are drawn. */
interface Pile { room: Room; mesh: THREE.Mesh; blobs: THREE.Mesh | null; cuts: number[]; floor: number[]; of: number[] }

export interface HomeSpec { model: ShipId; name: string; seed: number; hullRadius: number; hullHalf: THREE.Vector3 }

/** The inside of the player's own ship, in the ship's axes: nose -Z, main deck at y 0, airlock to port. Drawn only while `inside` is set. */
export class HomeDeck extends PrizeDeck {
  /** Where hired crew stand or sit. Clear of the way, on the floor, reachable. */
  readonly posts: HomePost[];
  /** This deck without its crew posts, for anything that takes a `Deck`: there, `posts` means shopkeepers. Everything else is shared both ways. */
  readonly deck: Deck;
  /** How many boxes the hold takes. */
  readonly capacity: number;
  private home: Home;
  private piles: Pile[] = [];
  private finds: Pile | null = null;
  private full = 0;
  private found = 0;

  constructor(world: World, o: HomeSpec) {
    const p = readPrize(o.model), pirate = p?.faction === PIRATES;
    if (!hasCabin(o.model)) throw new Error(`Nowhere to stand up in a ${o.model}`);
    let plan: Plan, home: Home, taste: Taste | undefined, livery: Livery | undefined;
    if (p) { plan = new Plan(p.cls, pirate, o.seed); home = settleIn(plan, o.seed); }
    else { ({ plan, home } = homePlan(o.model as HomeId, o.seed)); taste = homeTaste(o.model as HomeId); livery = homeLivery(o.model as HomeId); }
    // Nobody to fight and nothing to steal. It is all yours.
    super(world, { id: `home:${o.model}`, name: o.name, cls: plan.cls, faction: p?.faction ?? 0, seed: o.seed, hullRadius: o.hullRadius, hullHalf: o.hullHalf, guestRadius: 0, guestClearance: 0 }, { plan, taste, livery });
    this.crates.length = this.spawns.length = 0;
    this.home = home;
    this.posts = home.posts;
    this.capacity = home.stow.length;
    this.deck = new Proxy(this as unknown as Deck, { get: (t, k) => (k === 'posts' ? undefined : Reflect.get(t, k, t)), has: (t, k) => k !== 'posts' && Reflect.has(t, k) });
    this.stack();
  }

  /** 0 empty to 1 full. Boxes come and go at once, solid and all. */
  get cargo() { return this.full; }
  set cargo(v: number) { this.full = clamp(v || 0, 0, 1); this.stack(); }
  /** How many finds are on the shelf, up to twelve. */
  get trophies() { return this.found; }
  set trophies(v: number) { this.found = clamp(Math.round(v || 0), 0, FINDS_MAX); this.show(); }
  /** Boxes in sight for the cargo aboard: none only if there is none. */
  get boxes() { return this.full > 0 ? Math.max(1, Math.round(this.full * this.home.stow.length)) : 0; }

  private stack() {
    const n = this.boxes;
    this.home.stow.forEach((p, i) => { for (const s of p.solids) s.off = i >= n; });
    this.show();
  }
  /** Sets how much of each pile is drawn. */
  private show() {
    const upto = (p: Pile, n: number) => {
      const i = p.of.filter((k) => k < n).length;
      p.mesh.geometry.setDrawRange(0, i ? p.cuts[i - 1]! : 0);
      p.blobs?.geometry.setDrawRange(0, p.floor.filter((k) => k < n).length * 6);
    };
    for (const p of this.piles) upto(p, this.boxes);
    if (this.finds) upto(this.finds, this.found);
  }

  protected override skin(u: HullUniforms): THREE.MeshStandardMaterial { return homeMaterial(this.world, u); }
  protected override shown(): boolean { return this.inside; }
  protected override *dress(b: Build, skin: (r: Room) => THREE.Material): Generator<void, void> {
    const { stow, shelf } = this.home, at = (p: Piece): [number, number, number] => [p.x, p.y, p.z], fresh = (p: Piece, i: number) => { b.rng = new Rng(p.s + i); };
    for (const room of new Set(stow.map((p) => p.room))) {
      const mine = stow.map((p, i) => ({ p, i })).filter(({ p }) => p.room === room), low = mine.filter(({ p }) => p.y - room.y < 0.05);
      const { k, cuts } = yield* b.loose(room, mine.map(({ p, i }) => ({ at: at(p), q: p.q, draw: () => { fresh(p, i); drawStow(b, p); } })));
      const blobs = blobMesh(low.map(({ p }) => { const s = p.solids[0]!; return { x: (s.x0 + s.x1) / 2, z: (s.z0 + s.z1) / 2, w: (s.x1 - s.x0) / 2, d: (s.z1 - s.z0) / 2, soft: 0.34, a: 0.62 }; }), room.y + 0.019);
      blobs.visible = false;
      this.trash.push(blobs.geometry, blobs.material);
      this.group.add(blobs);
      this.piles.push({ room, mesh: this.mesh(k, skin(room), b.alarms.get(k)!), blobs, cuts, floor: low.map(({ i }) => i), of: mine.map(({ i }) => i) });
    }
    if (shelf) {
      const all = Array.from({ length: FINDS_MAX }, (_, i) => i), { k, cuts } = yield* b.loose(shelf.room, all.map((i) => ({ at: at(shelf), q: shelf.q, draw: () => { fresh(shelf, i); drawFind(b, shelf, i); } })));
      this.finds = { room: shelf.room, mesh: this.mesh(k, skin(shelf.room), b.alarms.get(k)!), blobs: null, cuts, floor: [], of: all };
    }
    this.show();
  }
  protected override look(seen: ReadonlySet<Room>) {
    for (const p of this.finds ? [...this.piles, this.finds] : this.piles) { p.mesh.visible = seen.has(p.room); if (p.blobs) p.blobs.visible = p.mesh.visible; }
  }
  override dispose() { super.dispose(); this.piles.length = 0; this.finds = null; }
}
