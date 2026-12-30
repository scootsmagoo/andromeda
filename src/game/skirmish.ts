import * as THREE from 'three';
import { FightScene, type FightSceneOptions } from '../render/guards';
import type { RoomDeck } from '../render/roomdeck';
import type { Seat } from '../render/seat';
import { SMALL_ARM, slotHint } from '../universe/smallarms';
import type { Act, Ctx } from './field';
import { Firefight, GroundArena, type Ally, type Arena, type CoverSpot, type Guard, type GuardSpawn } from './firefight';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3();
/** How near the player has to come for people out of doors to be there at all, and how far to go to be rid of them. */
const JOIN = 170, PART = 260;

export interface SkirmishOptions {
  /** Where: a patch of planet, or a room. Everything below is in its metres. */
  seat?: Seat; room?: RoomDeck;
  guards: readonly GuardSpawn[]; cover?: readonly CoverSpot[]; nodes?: Arena['nodes'];
  difficulty?: number; seed: number; faction?: number; /** Clothes of their own. */ dress?: FightSceneOptions['dress'];
  /** How many more might turn up later, by `reinforce`. */ reserve?: number;
  /** They do not mind the player being there, until there is shooting. */ truce?: boolean;
  /** Let the player's companions join in. On unless said. */ friends?: boolean;
  onClear?(): void; onAlarm?(): void; onDown?(g: Guard): void;
  /** What E does to somebody who is past minding. Left out: nothing is offered. */ search?: { label: string | ((g: Guard) => string); done(g: Guard): boolean; do(g: Guard): void };
}

/** Companions for a fight out of doors. Those already walking about are known by where they are on the planet, which is not how the fight sees it. */
export function friends(c: Ctx, arena: GroundArena | null, at: V3, face: V3): Ally[] {
  return c.party({ pos: at, face }).map((q) => {
    if (!arena) return q;
    const out = q.pos.distanceTo(at) > 1000, pos = out ? arena.inTo(q.pos, V()) : q.pos.clone();
    pos.y = arena.floor(pos.x, pos.y, pos.z) ?? pos.y;
    return { ...q, pos, face: out ? arena.inDir(q.face, V()) : q.face };
  });
}
/** People with guns somewhere that is not a ship. Looks after joining and leaving the fight as the player comes and goes. */
export class Skirmish {
  fight: Firefight | null = null;
  private scene: FightScene | null = null;
  private arena: GroundArena | null = null;
  private in = false;
  private over = false;
  private angry = false;
  constructor(private c: Ctx, private o: SkirmishOptions) {}

  /** Everybody has been dealt with, one way or another. */
  get won() { return this.over || !!this.fight?.won; }
  get alarmed() { return !!this.fight?.alarmed; }
  /** Call every frame, from the `update` of whoever owns this. */
  update() {
    const { c, o } = this, w = c.walker, A = c.armed;
    this.arena?.stay();
    if (this.in && A.fight !== this.fight) this.in = false;
    const far = o.room ? (c.room?.deck === o.room ? 0 : 1e9) : w?.on.body && c.feet && !c.room ? c.feet.distanceTo(o.seat!.origin) : 1e9;
    if (this.in && far > PART) { A.join(null); this.in = false; }
    // Somewhere else has the player's attention: one fight at a time.
    if (!this.in && far < JOIN && w && (!A.fight || !A.fight.guards.length || A.fight.spare)) this.join();
    if (this.scene) this.scene.group.visible = this.scene.tracers.fx.visible = this.scene.tracers.solid.visible = this.in;
  }
  private join() {
    const { c, o } = this, w = c.walker!, was = c.armed.drawn;
    // Whoever lost the last one gets a fresh start, and so does whoever won it.
    if (this.fight?.lost) { this.fight.dispose(); this.fight = this.scene = null; }
    if (!this.fight) {
      const S = o.seat, put = (p: V3) => (S ? this.arena!.inTo(S.global(p.x, p.y, p.z, V()), V()) : p.clone()), turn = (d: V3) => (S ? this.arena!.inDir(S.dirGlobal(d, V()), V()) : d.clone());
      if (S) {
        this.arena = new GroundArena(w.on, V().copy(S.origin).applyQuaternion(S.body.quat).add(S.body.pos));
        this.arena.cover.push(...(o.cover ?? []).map((q) => ({ low: q.low, pos: put(q.pos), away: turn(q.away) })));
        this.arena.nodes.push(...(o.nodes ?? []).map((n) => ({ pos: put(n.pos), to: [...n.to] })));
      }
      const arena: Arena = this.arena ?? Object.assign(Object.create(o.room!) as RoomDeck, { nodes: [...(o.nodes ?? [])], cover: [...(o.cover ?? [])], spawns: [] });
      const at = this.arena ? this.arena.inTo(c.feet!, V()) : c.feet!.clone(), face = this.arena ? this.arena.inDir(w.look, V()) : w.look.clone();
      this.scene = new FightScene(c.world, { faction: o.faction, dress: o.dress, lit: S?.body.lit ?? c.world.self, max: Math.max(2, o.guards.length + (o.reserve ?? 0) + 2) });
      const allies = o.friends === false || !o.guards.length ? [] : friends(c, this.arena, at, face);
      this.fight = new Firefight(arena, { kit: c.armed.kit, frame: this.arena ?? o.room!, seed: o.seed, difficulty: (o.difficulty ?? 1) + allies.length * 0.1, allies, view: this.scene, guards: o.guards.map((g) => ({ ...g, pos: put(g.pos), face: turn(g.face) })) });
    }
    const f = this.fight, A = c.armed;
    f.truce = !!o.truce && !this.angry;
    A.join(f);
    this.in = true;
    if (this.arena && A.others) { A.others.arena = this.arena; f.quarry = A.others; } else f.quarry = c.quarry;
    A.onFire = () => {};
    f.onAlarm = () => o.onAlarm?.();
    f.onLine = (g, t) => c.shout(g.name, t);
    f.onAllyLine = (a, t) => c.shout(a.name, t);
    f.onAllyDown = (a) => c.shout(a.name, 'I am sitting this one out.');
    f.onFall = () => c.fall();
    const down = f.onDown;
    f.onDown = (g) => { down(g); o.onDown?.(g); };
    f.onClear = () => { if (this.over) return; this.over = true; o.onClear?.(); };
    if (was || (o.guards.length && f.alarmed && !f.won)) A.draw(true, w);
  }
  /** The welcome is over. */
  sour() { this.angry = true; if (this.fight) this.fight.truce = false; this.alarm(); }
  /** More of them, at a place in the owner's metres. */
  reinforce(list: readonly GuardSpawn[]) {
    const f = this.fight, S = this.o.seat, A = this.arena;
    if (!f) return;
    this.over = false;
    for (const g of list) f.reinforce({ ...g, pos: S && A ? A.inTo(S.global(g.pos.x, g.pos.y, g.pos.z, V()), V()) : g.pos.clone(), face: S && A ? A.inDir(S.dirGlobal(g.face, V()), V()) : g.face.clone() });
  }
  alarm() { if (this.fight && this.c.feet) this.fight.alarm(this.arena ? this.arena.inTo(this.c.feet, V()) : this.c.feet); }

  /** Guns on the ground, and pockets. Offer these from the owner's own `acts`. */
  acts(feet: V3): Act[] {
    const f = this.fight, { c, o } = this;
    if (!f || !this.in) return [];
    const at = this.arena ? this.arena.inTo(feet, V()) : feet, back = (p: V3) => (this.arena ? this.arena.outTo(p, V()) : p.clone()), out: Act[] = [];
    const i = f.dropNear(at);
    if (i >= 0) {
      const d = f.drops[i]!, a = SMALL_ARM[d.arm];
      if (!c.armed.kit.has(d.arm)) out.push({ key: `gun${i}`, pos: back(d.pos), reach: 2, label: `Pick up the ${a.name}`, do: () => { const id = f.take(i); if (id) { c.armed.take(id); c.audio.reload(); c.say(`${a.name}, by ${a.maker}`, slotHint(c.armed.kit.owned.indexOf(id))); } } });
    }
    if (o.search && !(f.alarmed && !f.won)) for (const g of f.guards) if ((g.state === 'down' || g.state === 'surrender') && g.pos.distanceTo(at) < 2.2 && !o.search.done(g)) out.push({ key: `body${g.id}`, pos: back(g.pos), reach: 2.2, label: typeof o.search.label === 'string' ? o.search.label : o.search.label(g), hold: 0.5, do: () => o.search!.do(g) });
    return out;
  }
  dispose() {
    if (this.in && this.c.armed.fight === this.fight) this.c.armed.join(null);
    this.fight?.dispose();
    this.fight = this.scene = null;
    this.in = false;
  }
}
