import * as THREE from 'three';
import { clamp, lerp } from '../../../../core/math';
import { Rng } from '../../../../core/rng';
import type { PlanetBody } from '../../../../render/planet';
import { marvelsOf } from '../../../../universe/marvels';
import type { PlanetDef } from '../../../../universe/types';
import type { Act, Ctx, Layer } from '../../../field';
import { WAY, fall, type Fare } from '../../marvel/way';
import type { WorldLayer } from '../../kit';

type V3 = THREE.Vector3;
const DOWN = 15, HIGH = 420, R = 17, LONG = 1100, up = new THREE.Vector3(), at = new THREE.Vector3();
const BOOK = 'In the visitors’ book, on a string, half way through the world:\n\n“Lovely. Could be signposted.”\n\n“Came down with my wife. She has let go. Following.”\n\n“Parcel for the other side. Lost hold of it. Sorry. It was eggs.”\n\nThere is room for one more line, and you write it.';
/** The inside of a hole through the world. Whoever is in it is in nobody's place any more, so a layer has them until the other end is up. */
class Through implements Layer {
  private c: Ctx; private fare: Fare | null = null; private t = 0; private over = false; private held = false; private heldFor = 0; private read = false; private wait = 0; private tube: THREE.Mesh | null = null; private mat: THREE.MeshBasicMaterial | null = null; private tex: THREE.DataTexture | null = null; private hum = 0;
  constructor(private body: PlanetBody, c: Ctx) { this.c = c; WAY.ask = null; WAY.busy = false; }
  private make() {
    if (this.tube) return; const W = 128, H = 256, d = new Uint8Array(W * H * 4), r = new Rng(0x401e), band = Array.from({ length: H }, () => r.next()), n = (a: number[], x: number) => { const i = Math.floor(x), f = x - i; return lerp(a[i % a.length]!, a[(i + 1) % a.length]!, f * f * (3 - 2 * f)); }, grain = Array.from({ length: W }, () => r.next());
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = (y + 9 * Math.sin((x / W) * Math.PI * 4) + H) % H, s = 0.18 + 0.34 * n(band, v / 8) + 0.2 * n(band, v / 2) + 0.16 * n(grain, (x + y) % W), hot = r.chance(0.004) ? 1 : 0, o = (y * W + x) * 4, q = clamp(s, 0, 1) ** 1.6 * 150; d[o] = hot ? 255 : q; d[o + 1] = hot ? 240 : q * 0.9; d[o + 2] = hot ? 210 : q * 0.84; d[o + 3] = 255; }
    const T = (this.tex = new THREE.DataTexture(d, W, H)); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.magFilter = THREE.LinearFilter; T.minFilter = THREE.LinearMipmapLinearFilter; T.generateMipmaps = true; T.colorSpace = THREE.SRGBColorSpace; T.repeat.set(5, 16); T.needsUpdate = true;
    const g = new THREE.CylinderGeometry(R, R, LONG, 28, 40, false), p = g.getAttribute('position'), c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const e = Math.hypot(p.getX(i), p.getZ(i)) < 1 ? 0 : Math.max(0, 1 - Math.abs(p.getY(i)) / (LONG * 0.47)) ** 1.5; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = e; } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    this.mat = new THREE.MeshBasicMaterial({ map: T, vertexColors: true, side: THREE.BackSide, fog: false }); this.tube = new THREE.Mesh(g, this.mat); this.tube.frustumCulled = false; this.tube.visible = false; this.body.group.add(this.tube);
  }
  private end() { this.fare = null; WAY.busy = false; if (this.tube) this.tube.visible = false; }
  private hang(dir: V3, h: number) { const w = this.c.walker!; w.pos.copy(dir).setLength(this.body.def.radius + h + HIGH); w.vel.set(0, 0, 0); w.grounded = false; }
  update(dt: number, c: Ctx) {
    this.c = c; if (WAY.ask && !this.fare && c.walker && c.feet) { this.make(); this.fare = WAY.ask; WAY.ask = null; WAY.busy = true; this.t = 0; this.over = this.held = this.read = false; this.wait = this.heldFor = 0; this.hang(this.fare.from.stead.dir, this.fare.from.stead.h); c.audio.plunge(0.5); c.announce('Down', 'And then, they say, up', 3); }
    const f = this.fare; if (!f) return; const w = c.walker, here = this.over ? f.to : f.from.stead; if (!w || !c.feet || c.riding || c.room) { this.end(); return; }
    // Off somewhere else by the map, half way down: then that is where they are.
    at.copy(here.dir).setLength(this.body.def.radius + here.h + HIGH); if (at.distanceTo(w.pos) > 600) { this.end(); return; }
    if (this.held) { this.heldFor += dt; if (this.read && this.heldFor > 90) this.held = false; } else this.t += dt * (Math.abs(this.t / DOWN - 0.5) < 0.1 ? 0.42 : 1);
    if (!this.over && this.t > DOWN * 0.62) { this.over = true; this.hang(f.to.dir, f.to.h); c.audio.whoosh(0.8); } else this.hang(here.dir, here.h);
    const { f: far, v } = fall(this.t, DOWN), heat = 1 - Math.abs(far - 0.5) * 2, go = this.held ? 0.6 : v, T = this.tube!, e = clamp(1.5 * (0.6 / c.world.pipe.exposure) ** 1.45, 0.08, 1.6); up.copy(w.pos).normalize(); T.visible = true; T.position.copy(w.pos); T.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, up); this.tex!.offset.y = (this.tex!.offset.y + (go * dt * 9) / LONG * (this.over ? 1 : -1) * -1) % 1; const b = e * (0.5 + 1.9 * heat); this.mat!.color.setRGB(b * (0.7 + 1.3 * heat), b * (0.75 + 0.2 * heat), b * (1 - 0.45 * heat));
    c.shake(0.012 * clamp(go / 120, 0, 1)); if ((this.hum -= dt) < 0) { this.hum = 1.3; c.audio.whoosh(0.15 + clamp(go / 260, 0, 0.5)); if (heat > 0.75) c.audio.chime(57 + Math.floor(heat * 10) % 7, 0.25, 3); }
    if (this.t < DOWN) return; const E = WAY.up.get(f.to.id); this.wait += dt; if (E?.built) { const same = f.to.id === f.from.stead.id; this.end(); E.emerge(c, same); } else if (this.wait > 25) { w.pos.copy(f.to.dir).applyAxisAngle(at.set(f.to.dir.z, 0, -f.to.dir.x).normalize(), 290 / this.body.def.radius); w.pos.setLength(this.body.def.radius + Math.max(0, this.body.heightAt(up.copy(w.pos).normalize())) + 2); this.end(); }
  }
  acts(feet: V3): Act[] {
    if (!this.fare || this.over) return []; const m = Math.abs(this.t / DOWN - 0.5) < 0.1, pos = feet.clone(); if (!this.held) return m && !this.read ? [{ key: 'way/hold', pos, reach: 5, label: 'Catch hold of the rail', do: () => { this.held = true; this.t = DOWN * 0.5; this.c.audio.rap('metal', 1, 0.6); this.c.say('You have hold of it', 'You weigh nothing at all.'); } }] : [];
    return this.read ? [{ key: 'way/go', pos, reach: 5, label: 'Let go', do: () => { this.held = false; this.t = DOWN * 0.605; } }] : [{ key: 'way/book', pos, reach: 5, label: 'Read the visitors’ book', do: () => { this.read = true; this.c.audio.blip(); this.c.read('Half way', BOOK); this.fare?.from.half(); } }];
  }
  get indoors() { return !!this.fare; }
  dispose() { this.end(); WAY.ask = null; if (this.tube) { this.tube.removeFromParent(); this.tube.geometry.dispose(); } this.mat?.dispose(); this.tex?.dispose(); }
}
const layer: WorldLayer = { suits: (d: PlanetDef) => marvelsOf(d).includes('hole'), make: (b, c) => new Through(b, c) };
export default layer;
