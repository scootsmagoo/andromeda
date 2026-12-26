import * as THREE from 'three';
import { damp, smoothstep } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { Crowd, type Walkers } from '../render/crowd';
import type { World } from '../render/world';
import { FACTIONS } from '../universe/civ';
import { properName } from '../universe/names';
import type { Footing } from './footing';

/** A free stretch to walk: footing axes. */
export interface Path { pos: THREE.Vector3; dir: THREE.Vector3; length: number }
/** People with names and jobs, where there are any. */
export interface Company {
  /** Somebody who belongs at a point (footing axes), or -1 for a stranger. */
  pick(p: THREE.Vector3, rng: Rng): number;
  look(id: number): { seed: number; scale: number; cast: number; uniform: readonly number[] };
  talk(id: number): { name: string; line: string };
  /** How likely somebody is to be standing at their post here, 0 to 1. */
  posted(p: THREE.Vector3): number;
}
interface Soul { /** Number on the roster, or -1. */ who: number; path: Path; at: number; way: number; pace: number; want: number; /** Chance of standing still. */ idle: number; till: number; face: THREE.Vector3; seed: number; h: number; look: number; live: boolean }

const ANY = [
  'You walk like someone with excellent knees.', 'I have been waiting for a ship since Tuesday. I do not know which Tuesday.', 'Is it true androids dream? I do, and I am not sure I recommend it.',
  'Lovely weather. For here, I mean.', 'Everyone says they are only passing through. I said it eleven years ago.', 'My cousin landed on a gas giant once. Well. Toward it.',
  'If a monolith gives you advice, get a second opinion.', 'You have kind lights.', 'The best soup is always one gate further along.', 'They say there are eighty billion stars out there. I have seen four.',
  'I collect rocks. Have you any rocks?', 'Claude, is it? There was a Claude through here last week. Also polite.', 'Do not mind me, I am working out if I left the lamp on. On another planet.',
  'I once saw a sky whale eat a kite. Nobody believes me.', 'You are taller than I thought you would be, and I had not thought about it.',
];
const LOCAL: readonly (readonly string[])[] = [
  ['Every Compact house keeps one lantern lit for strangers. Tonight that is you.', 'Buy low, sell high, and never trade with your own mother.', 'The Compact has only ever lost one war. We bought it back afterwards.'],
  ['The Assembly runs on time. Nobody is sure which time.', 'I voted on the colour of this walkway. Twice.', 'There is a committee for that. There is a committee for this conversation, too.'],
  ['That wall used to be a freighter. So did that one.', 'In Rustwake we say: if it still hums, it still has a job.', 'Careful where you stand. Somebody might fix you.'],
  ['We heard you before you landed. Your engines are a little flat.', 'I used to be three people. It is quieter now.', 'The Choir keeps a seat for you, cousin. It is not urgent. Nothing is.'],
  ['This street is a hybrid. Mostly fern.', 'Water something before you go. It is considered polite.', 'My house flowered this spring. We had to climb in through the window.'],
];

/** The people around the player, on whatever is being walked on. */
export class People {
  private group = new THREE.Group();
  private crowd: Crowd;
  private souls: Soul[] = [];
  private data: Walkers;
  private anchor = new THREE.Vector3();
  private paths: Path[] = [];
  private fetched = new THREE.Vector3(1e12, 0, 0);
  private rng: Rng;
  private turn = 0;
  private parent: THREE.Object3D;

  /** `find` lists stretches of pavement around a point. Decks have one list; streets change as you go. */
  constructor(world: World, private on: Footing, private faction: number, private find: (p: THREE.Vector3) => Path[], private max: number, seed: number, private company: Company | null = null) {
    this.rng = new Rng(seed);
    this.parent = on.body ? on.body.group : world.scene;
    this.parent.add(this.group);
    this.crowd = new Crowd(world, on.body ? on.body.lit : world.self, this.group, max);
    this.data = { count: 0, pos: new Float32Array(max * 3), dir: new Float32Array(max * 3), up: new Float32Array(max * 3), speed: new Float32Array(max), seed: new Uint32Array(max) };
    if (company) Object.assign(this.data, { scale: new Float32Array(max).fill(1), uniform: new Float32Array(max * 3).fill(-1), cast: new Uint8Array(max).fill(255) });
  }

  private seat(s: Soul, f: THREE.Vector3, fresh: boolean) {
    const rng = this.rng;
    for (let i = 0; i < 14; i++) {
      // Long halls hold more people than doorsteps do.
      const a = rng.pick(this.paths), b = rng.pick(this.paths), p = this.on.station && b.length > a.length ? b : a;
      // One person to a stool. Whoever finds it taken goes for a walk.
      if (i < 13 && p0(p) && this.souls.some((o) => o !== s && o.path === p)) continue;
      s.path = p;
      s.at = rng.next() * p.length;
      if (fresh || this.on.station || this.where(s, tmp).distanceTo(f) > 45) break;
    }
    s.way = rng.chance(0.5) ? 1 : -1;
    s.idle = this.company?.posted(this.where(s, tmp)) ?? 0.2;
    s.want = p0(s.path) || rng.chance(s.idle) ? 0 : rng.range(0.9, 1.6);
    s.pace = s.want;
    s.till = rng.range(8, 50);
    s.face.copy(s.path.dir).multiplyScalar(s.way);
    s.who = this.company?.pick(this.where(s, tmp), rng) ?? -1;
    s.seed = s.who >= 0 ? this.company!.look(s.who).seed : rng.seed();
    s.h = this.on.floor(this.where(s, tmp));
    s.live = s.h > -Infinity;
  }
  private where(s: Soul, out: THREE.Vector3) {
    return out.copy(s.path.pos).addScaledVector(s.path.dir, s.at);
  }

  update(dt: number, time: number, focusWorld: THREE.Vector3, camWorld: THREE.Vector3) {
    const f = this.on.toLocal(focusWorld, foc);
    if (f.distanceTo(this.fetched) > 45 && (this.on.body || !this.paths.length)) {
      const first = !this.paths.length;
      this.paths = this.find(f);
      this.fetched.copy(f);
      const n = Math.min(this.max, Math.round(this.paths.length * (!this.on.station ? 1.3 : (this.company?.posted(this.paths[0]?.pos ?? f) ?? 0) > 0.5 ? 1.8 : 3)));
      while (this.paths.length && this.souls.length < n) {
        const s: Soul = { who: -1, path: this.paths[0]!, at: 0, way: 1, pace: 0, want: 0, idle: 0, till: 0, face: new THREE.Vector3(1, 0, 0), seed: 0, h: 0, look: 0, live: true };
        this.seat(s, f, first);
        if (s.who >= 0) {
          const l = this.company!.look(s.who), i = this.souls.length, D = this.data;
          D.scale![i] = l.scale;
          D.cast![i] = l.cast;
          D.uniform!.set(l.uniform, i * 3);
        }
        this.souls.push(s);
      }
    }
    if (f.distanceToSquared(this.anchor) > 300 * 300) this.anchor.copy(f);
    const D = this.data, up = upv;
    let n = 0;
    this.turn++;
    this.souls.forEach((s, i) => {
      if (this.on.body && this.paths.length && this.where(s, tmp).distanceTo(f) > 210) this.seat(s, f, false);
      const near = this.where(s, tmp).distanceTo(f);
      // People notice someone standing right in front of them.
      s.look += ((near < 2.6 ? 1 : 0) - s.look) * damp(4, dt);
      s.till -= dt;
      if (s.till < 0) {
        s.till = this.rng.range(6, 45);
        s.want = p0(s.path) || this.rng.chance(Math.max(0.25, s.idle)) ? 0 : this.rng.range(0.9, 1.6);
      }
      s.pace += (s.want * (near < 1.6 ? 0 : 1) - s.pace) * damp(3, dt);
      s.at += s.pace * s.way * dt;
      if (s.at < 0 || s.at > s.path.length) {
        s.at = Math.min(Math.max(s.at, 0), s.path.length);
        s.way *= -1;
      }
      this.where(s, tmp);
      if ((this.turn + i) % 10 === 0) s.h = this.on.floor(tmp);
      if (!s.live || s.h === -Infinity) return;
      this.on.setHeight(tmp, s.h);
      this.on.up(tmp, up);
      dir.copy(s.path.dir).multiplyScalar(s.way);
      if (s.look > 0.01) dir.lerp(aim.copy(f).sub(tmp).normalize(), s.look);
      dir.addScaledVector(up, -dir.dot(up));
      if (dir.lengthSq() > 1e-6) {
        // Turned by angle: blending two opposite directions goes nowhere, and they would walk off backwards.
        const off = Math.atan2(aim.copy(s.face).cross(dir.normalize()).dot(up), s.face.dot(dir));
        s.face.applyAxisAngle(up, off * damp(7, dt)).addScaledVector(up, -s.face.dot(up)).normalize();
        // Nobody sets off before they have come about.
        if (Math.abs(off) > 0.9 && s.look < 0.5) s.pace *= Math.exp(-dt * 14);
      }
      tmp.sub(this.anchor).toArray(D.pos, i * 3);
      s.face.toArray(D.dir, i * 3);
      up.toArray(D.up, i * 3);
      D.speed[i] = s.pace;
      D.seed[i] = s.seed;
      n = i + 1;
    });
    D.count = n;
    if (this.on.body) this.group.position.copy(this.anchor);
    else {
      this.group.quaternion.copy(this.on.quat);
      this.group.position.copy(this.anchor).applyQuaternion(this.on.quat).add(this.on.pos).sub(camWorld);
    }
    this.group.updateMatrixWorld();
    // Night streets still have lamps over them.
    const b = this.on.body;
    const night = b ? 1 - smoothstep(-0.08, 0.12, up.copy(focusWorld).sub(b.pos).normalize().dot(b.sunDir)) : 0;
    this.crowd.ambient.setRGB(0.42, 0.33, 0.23).multiplyScalar(night);
    this.crowd.update(dt, time, D, this.on.toLocal(camWorld, tmp).sub(this.anchor));
  }

  /** Whoever is around, nearest first, for the display. */
  around(focusWorld: THREE.Vector3, reach: number, count: number): THREE.Vector3[] {
    const f = this.on.toLocal(focusWorld, foc);
    return this.souls.filter((s) => s.live).map((s) => ({ s, d: this.where(s, tmp).distanceTo(f) })).filter((x) => x.d < reach && x.d > 3).sort((a, b) => a.d - b.d).slice(0, count)
      .map(({ s }) => {
        const p = this.where(s, new THREE.Vector3());
        this.on.setHeight(p, s.h + 2.1);
        return p.applyQuaternion(this.on.quat).add(this.on.pos);
      });
  }

  /** Someone close enough to talk to. */
  nearest(focusWorld: THREE.Vector3, reach: number): { id: number; pos: THREE.Vector3 } | null {
    const f = this.on.toLocal(focusWorld, foc);
    let best: Soul | null = null, bd = reach;
    for (const s of this.souls) {
      const d = this.where(s, tmp).distanceTo(f);
      if (s.live && d < bd) {
        bd = d;
        best = s;
      }
    }
    return best && { id: best.seed, pos: this.where(best, new THREE.Vector3()) };
  }

  talk(id: number, times: number): { name: string; line: string } {
    const known = this.souls.find((s) => s.seed === id && s.who >= 0);
    if (known) return this.company!.talk(known.who);
    const rng = new Rng(hash32(id, 5)), name = properName(rng);
    const lines = [...ANY, ...(LOCAL[this.faction] ?? []), ...(LOCAL[this.faction] ?? [])];
    return { name: `${name}, ${FACTIONS[this.faction]?.short ?? 'free'} ${rng.pick(['trader', 'pilot', 'cook', 'surveyor', 'mechanic', 'clerk', 'gardener', 'student', 'courier', 'nobody in particular'])}`, line: lines[(rng.int(0, 999) + times * 7) % lines.length]! };
  }

  dispose() {
    this.crowd.dispose();
    this.parent.remove(this.group);
  }
}
const p0 = (p: Path) => p.length < 1.5;
const tmp = new THREE.Vector3(), foc = new THREE.Vector3(), dir = new THREE.Vector3(), aim = new THREE.Vector3(), upv = new THREE.Vector3();
