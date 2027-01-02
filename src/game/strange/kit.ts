import * as THREE from 'three';
import type { World } from '../../render/world';
import { Floating } from '../../render/stationkit';
import type { StepKind } from '../audio';
import type { StrangeDef, StrangeId } from '../../universe/strange';
import type { Act, Ctx, Sight } from '../field';
import type { Footing } from '../footing';
import type { Quarry } from '../munitions';
import type { Walker } from '../walker';

type V3 = THREE.Vector3;
const V = () => new THREE.Vector3(), q0 = new THREE.Quaternion();

/** What a strange place may ask of the game. `feet` is in the realm's own axes, null while the player is not in it. */
export interface StrangeCtx extends Pick<Ctx, 'time' | 'dt' | 'bag' | 'keep' | 'cam' | 'look' | 'feet' | 'free' | 'walker' | 'input' | 'world' | 'audio' | 'armed' | 'deals' | 'pack' | 'talk' | 'crew' | 'say' | 'read' | 'announce' | 'shout' | 'hurt' | 'shove' | 'shake'> {
  readonly def: StrangeDef;
  /** The ship as it is in space: system space, metres. */ readonly craft: Ctx['craft'];
  /** Whether a word has been left in the save about this place, and leaving one. */
  has(what: string): boolean; done(what: string): void; undo(what: string): void;
  /** The same of any of the others: `over` once it has been put right. */ knows(id: StrangeId, what: string): boolean;
  /** The thing it is all about has been put right: marks it `over`, hands the player this place's power, and says so. Safe to call twice. */
  finish(): void;
  /** Pays for the Paramount's page. */ member(): boolean;
  /** Puts the player somewhere else in the realm at once, looking along `face`. `dark` fades up from black. */
  put(pos: V3, face: V3, dark?: boolean): void;
  /** The screen to black, and slowly up again. */ dark(): void;
  /** Back out to the ship. */ leave(): void;
}

/** The thing as it hangs in space. Points are system space. It is made when the ship gets within `reach` and thrown away after. */
export interface Outside {
  readonly ready: boolean;
  /** Where the way in is, and how near the ship has to be, metres. */
  readonly door: { pos: V3; reach: number };
  /** What pressing L there would be called: "Fly in at the mouth". */ readonly enter: string;
  update(dt: number, c: StrangeCtx): void;
  /** How far a point is from anything solid, negative inside it. The ship is kept out. Left out if there is nothing to hit. */
  gap?(p: V3): number;
  dispose(): void;
}

/** What the player walks about in. Extend `RealmBase`, which does the dull parts. Points are in its own axes, metres. */
export interface Realm {
  readonly name: string; readonly pos: V3; readonly quat: THREE.Quaternion;
  /** Something to see. The screen stays black until then. */ readonly ready: boolean;
  /** Where they come in; being within `reach` of it offers the way out, unless `reach` is 0. */
  readonly door: { pos: V3; face: V3; reach: number; label?: string };
  readonly gravity: number;
  /** Light from nowhere in particular, how wide the eye is open (0.9 is ordinary), and a sun if it has one: `dir` towards it, own axes. It throws shadows. */
  readonly glow: THREE.Color; readonly eye: number; readonly sun?: { dir: V3; color: THREE.Color } | null;
  /** The ground, as `Footing` has it. `up` may differ from place to place and change with time. */
  up(p: V3, out: V3): V3; height(p: V3): number; setHeight(p: V3, h: number): void; floor(p: V3): number; ceiling(p: V3): number;
  collide(p: V3, radius: number): void; blocked(p: V3): boolean; stops?(p: V3): boolean; tilt?: Footing['tilt']; readonly sea?: number;
  update(dt: number, c: StrangeCtx): void;
  acts?(feet: V3): Act[]; sights?(feet: V3): Sight[]; prompts?(): [string, string][];
  /** What to do next, top right. */ goal?(): { title: string; step: string } | null;
  /** What weapons can hit. */ quarry?: Quarry;
  /** Hull gone, or fell for ever. Return true if it has seen to it; otherwise they wake up at the door. */ fell?(): boolean;
  /** What underfoot sounds like. */ readonly step?: StepKind | null;
  /** Takes over the view for this frame, if it wants it: system space. Returns the field of view, or null. */ camera?(pos: V3, quat: THREE.Quaternion, dt: number): number | null;
  /** Keeps walking and shooting out of it (a ride, a cutscene). */ readonly held?: boolean;
  /** The words under the name of the place, bottom right. */ readonly sub?: string;
  dispose(): void;
}
/** One strange place. */
export interface Strange {
  outside(c: StrangeCtx, at: V3): Outside;
  realm(c: StrangeCtx): Realm;
}

/** Level ground at y 0, open sky, gravity down, unless told otherwise. */
export abstract class RealmBase implements Realm {
  readonly pos = V(); readonly quat = new THREE.Quaternion();
  readonly glow = new THREE.Color(0.1, 0.1, 0.11); eye = 0.9; gravity = 9.2;
  sun: { dir: V3; color: THREE.Color } | null = null;
  /** Solid things, lit by `world.self`; and see-through things that are added over the picture. Both in the realm's axes. */
  readonly group: Floating; readonly fx: Floating;
  /** Thrown away with it: geometries, materials, textures. */
  protected readonly bin: { dispose(): void }[] = [];
  abstract readonly door: Realm['door'];
  constructor(protected readonly world: World, readonly name: string) {
    this.group = new Floating(world, this.pos); this.fx = new Floating(world, this.pos);
    world.scene.add(this.group); world.fx.add(this.fx);
  }
  get ready() { return true; }
  up(_p: V3, out: V3) { return out.set(0, 1, 0); }
  height(p: V3) { return p.y; }
  setHeight(p: V3, h: number) { p.y = h; }
  floor(_p: V3) { return 0; }
  ceiling(_p: V3) { return Infinity; }
  collide(_p: V3, _r: number) {}
  blocked(p: V3) { return this.height(p) < this.floor(p) + 0.2 || this.height(p) > this.ceiling(p) - 0.15; }
  toLocal(p: V3, out: V3) { return out.copy(p).sub(this.pos).applyQuaternion(q0.copy(this.quat).invert()); }
  toWorld(p: V3, out: V3) { return out.copy(p).applyQuaternion(this.quat).add(this.pos); }
  update(_dt: number, _c: StrangeCtx) {}
  keep<T extends { dispose(): void }>(x: T): T { this.bin.push(x); return x; }
  dispose() { this.world.scene.remove(this.group); this.world.fx.remove(this.fx); for (const b of this.bin) b.dispose(); this.world.self.uLampN.value = 0; }
}

/**
 * A sky that is always as far away as it can be. `frag` is the body of `vec3 sky(vec3 d)`: `d` is a unit direction in the realm's axes, `uT` seconds.
 * Colours are light, before the eye gets to them: 1 is about as bright as a white wall in the shade. Call `follow` once a frame.
 */
export class Heaven {
  readonly mesh: THREE.Mesh; readonly u: Record<string, THREE.IUniform>;
  constructor(r: RealmBase, frag: string, uniforms: Record<string, THREE.IUniform> = {}, pars = '') {
    this.u = { uT: { value: 0 }, ...uniforms };
    const m = r.keep(new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      vertexShader: `varying vec3 vD;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `uniform float uT; varying vec3 vD;\n#include <common>\n#include <logdepthbuf_pars_fragment>\n${pars}\nvec3 sky(vec3 d) { ${frag} }\nvoid main() {\n#include <logdepthbuf_fragment>\n gl_FragColor = vec4(max(sky(normalize(vD)), vec3(0.0)), 1.0); }`,
    }));
    this.mesh = new THREE.Mesh(r.keep(new THREE.SphereGeometry(20000, 48, 32)), m); this.mesh.renderOrder = -20; this.mesh.frustumCulled = false; r.group.add(this.mesh);
  }
  follow(r: RealmBase, cam: V3, time: number) { r.toLocal(cam, this.mesh.position); this.u.uT!.value = time % 3600; }
}

/** A realm as something for a `Walker` to stand on. */
export class RealmFooting implements Footing {
  readonly body = null; readonly station = null;
  /** Up is not the same way everywhere. */
  readonly round = true;
  constructor(readonly realm: Realm) {
    if (realm.stops) this.stops = (p) => realm.stops!(p);
    if (realm.tilt) this.tilt = (p, out) => realm.tilt!(p, out);
  }
  stops?: (p: V3) => boolean; tilt?: Footing['tilt'];
  get pos() { return this.realm.pos; }
  get quat() { return this.realm.quat; }
  get gravity() { return this.realm.gravity; }
  get sea() { return this.realm.sea ?? -Infinity; }
  up(p: V3, out: V3) { return this.realm.up(p, out); }
  height(p: V3) { return this.realm.height(p); }
  setHeight(p: V3, h: number) { this.realm.setHeight(p, h); }
  floor(p: V3) { return this.realm.floor(p); }
  ceiling(p: V3) { return this.realm.ceiling(p); }
  collide(p: V3, r: number) { this.realm.collide(p, r); }
  blocked(p: V3) { return this.realm.blocked(p); }
  toLocal(w: V3, out: V3) { return out.copy(w).sub(this.pos).applyQuaternion(q0.copy(this.quat).invert()); }
}
export type { Walker };
