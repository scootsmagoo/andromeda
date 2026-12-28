import * as THREE from 'three';
import { saturate, smoothstep } from '../../core/math';
import { hash32 } from '../../core/rng';
import { sculpt } from '../../render/brood-body';
import { digDeck, type Dug } from '../../render/cave-deck';
import { moodOf } from '../../render/cave-dress';
import { mouthOf, type Mouth } from '../../render/cave-mouth';
import type { PlanetBody } from '../../render/planet';
import { Seat } from '../../render/seat';
import { themeOf } from '../../universe/cave';
import { densOf } from '../../universe/cave-dens';
import { finish } from '../../universe/hollow';
import type { Site } from '../../universe/sites';
import { CaveRoom } from '../cave-room';
import type { Act, Ctx, Place, PlaceMaker } from '../field';

const V = () => new THREE.Vector3(), a = V(), b = V();
/** Milliseconds a frame to spend on a cave nobody has reached yet. */
const SPARE = 3.5;

/** Somewhere to go in. The inside is dug while the player is still walking up, and kept until they have gone away again. */
class CavePlace implements Place {
  private seat: Seat; private mouth: Mouth | null = null; private dug: Dug | null = null; private armed = false;
  private work: Generator<void, void> | null; private room: CaveRoom | null = null;
  constructor(readonly site: Site, private body: PlanetBody, private c: Ctx) { this.seat = new Seat(body, site.dir, site.h, site.turn); this.work = this.build(); }
  private get theme() { return themeOf(this.body.def.type, this.site.seed); }
  private *build(): Generator<void, void> {
    const { site, c } = this, th = this.theme, m = yield* mouthOf(c.world, this.seat, site.seed, moodOf(th, site.seed).hue);
    this.mouth = m; this.body.group.add(m.group); yield;
    this.dug = yield* digDeck(hash32(site.seed, 0xca5e), site.tier, th); yield;
    yield* sculpt([...new Set(['skitter' as const, ...densOf(this.dug.cave).map((d) => d.kind)])]);
  }
  update(_dt: number, c: Ctx) {
    if (this.work && !c.room) { const t = performance.now(); while (this.work && performance.now() - t < SPARE) if (this.work.next().done) this.work = null; }
    const m = this.mouth, feet = c.room ? null : c.feet; if (!m) return;
    m.glow.value = 0.75 + 0.25 * Math.sin(c.time * 0.8);
    if (!feet) return;
    const p = this.seat.local(feet, a), far = Math.hypot(p.x - m.inside.x, p.z - m.inside.z);
    if (far > m.reach + 1.6) this.armed = true;
    if (this.armed && far < m.reach && Math.abs(p.y - m.inside.y) < 1.6) this.enter();
  }
  private enter() {
    const { c, mouth: m, seat } = this; if (!m || c.room || !c.walker) return;
    if (this.work) { finish(this.work); this.work = null; }
    this.armed = false; const w = c.walker, out = m.outside; w.pos.copy(seat.global(out.x, seat.ground(out.x, out.z) + 0.05, out.z, V())); w.vel.set(0, 0, 0);
    const air = this.body.def.atmosphere; this.room = new CaveRoom(c, this.site, this.dug!, () => { const k = smoothstep(-0.12, 0.35, b.copy(this.site.dir).applyQuaternion(this.body.quat).dot(this.body.sunDir)); return { k: 0.03 + 0.97 * k, rgb: air ? [0.86, 0.95, 1] : [1, 0.97, 0.92] }; });
    c.audio.land(0.3); c.enter(this.room, this.site);
  }
  acts(feet: THREE.Vector3): Act[] { const m = this.mouth; if (!m || this.seat.local(feet, a).distanceTo(m.inside) > 9) return []; const at = m.kind === 'sink' ? m.inside : m.inside.clone().lerp(m.outside, 0.45); return [{ key: 'in', pos: this.seat.global(at.x, at.y, at.z, V()), reach: m.kind === 'sink' ? m.pit + 2 : 3.6, label: m.kind === 'sink' ? 'Climb down' : 'Go in', do: () => this.enter() }]; }
  private near(p: THREE.Vector3) { const l = this.seat.local(p, a), R = this.mouth?.rock; return R && l.x > R.min[0] && l.x < R.max[0] && l.z > R.min[2] && l.z < R.max[2] && l.y < R.max[1] + 3 && l.y > R.min[1] ? l : null; }
  collide(p: THREE.Vector3, r: number) { const l = this.near(p); if (!l) return; const x = l.x, z = l.z, y = l.y; this.mouth!.rock.push(l, r); if (Math.abs(l.x - x) + Math.abs(l.z - z) + Math.abs(l.y - y) > 1e-5) this.seat.global(l.x, l.y, l.z, p); }
  floor(p: THREE.Vector3) { const l = this.near(p); if (!l) return -Infinity; const f = this.mouth!.rock.floor(l.x, l.y, l.z, 12); return f === null ? -Infinity : f + this.site.h; }
  ceiling(p: THREE.Vector3) { const l = this.near(p); if (!l || l.y < this.mouth!.rock.min[1]) return Infinity; const f = this.mouth!.rock.ceiling(l.x, l.y, l.z, 9); return Number.isFinite(f) && f < l.y + 9 ? f + this.site.h : Infinity; }
  blocked(p: THREE.Vector3) { const l = this.near(p); return !!l && this.mouth!.rock.at(l.x, l.y, l.z) < 0; }
  scan(feet: THREE.Vector3) { if (this.site.dir.distanceTo(V().copy(feet).normalize()) * this.body.def.radius > 300) return null; return { crystal: 'Crystal underneath, a good deal of it', ice: 'Hollow ice below', lava: 'Hot voids below. Mind the floor', fungal: 'Something is growing under here, in the dark', flooded: 'Water below, standing still', bone: 'A dry cave, and calcium' }[this.theme] + (this.dug ? `. ${saturate(densOf(this.dug.cave).length / 14) > 0.7 ? 'A great many things are moving about in it' : 'It is not empty'}` : ''); }
  dispose() { if (this.mouth) { this.body.group.remove(this.mouth.group); this.mouth.dispose(); } this.dug?.dispose(); }
}
export const cave: PlaceMaker = (site, body, c) => new CavePlace(site, body, c);
