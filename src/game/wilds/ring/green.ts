import * as THREE from 'three';
import { TAU, damp, type Rgb } from '../../../core/math';
import { Rng, hash32 } from '../../../core/rng';
import { ACT, Crowd, type Walkers } from '../../../render/crowd';
import { makeAir, officeMat, sees } from '../../../render/strange/office-kit';
import type { Ring } from '../../../render/wilds/ring';
import { Growth } from '../../../render/wilds/ring-green';
import { lookQuat } from '../../flight';
import type { Act, Sight } from '../../field';
import { RealmBase, type StrangeCtx } from '../../strange/kit';
import { Ground } from '../../strange/office/ground';
import { Stage } from '../../strange/office/stage';
import { TOWNS, R, near } from './plan';
import { GREEN, SEEN, WHO, type Said, type Who } from './words';

type V3 = THREE.Vector3;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), EDGE = 58, SCOPE = V(-13, 0, 13), BENCH = V(15, 0, -9), POND = V(-17, 0, -17);
interface Body { who: Who | null; at: V3; turn: number; cast: number; cloth: Rgb; trim: Rgb; size: number; walk?: { r: number; a: number; v: number; /** Stepped aside by, metres. */ o: number } }
/** What the green wants of the thing it belongs to. */
export interface Owner { readonly ring: Ring; has(w: string): boolean; go(): void; readonly busy: boolean; readonly over: boolean; lap(): number | null }

/** Overlook Green: it stands exactly where it seems to, so that what is overhead is the real thing, going on without waiting for anybody. */
export class Green extends RealmBase {
  readonly door = { pos: V(0, 0.05, 30), face: V(0.1, 0.16, -1), reach: 4.5, label: 'Go back to your ship' }; override sun = { dir: V(0, 1, 0), color: new THREE.Color(4, 4, 4) }; override eye = 0.42; override gravity = 9.2;
  private ground = new Ground(); private air = makeAir(); private crowd: Crowd; private w: Walkers; private folk: Body[]; private talking: Who | null = null; private sky: THREE.Object3D; private looking = 0; private seen = 0; private at = V(); private v = V(); private target = V(); private ducks: THREE.Object3D[] = [];
  constructor(private c: StrangeCtx, private o: Owner) {
    super(c.world, 'Overlook Green'); const r = o.ring, t = TOWNS[0]!; sees(c.world.pipe.depthUniforms);
    // Whoever calls this puts the place somewhere far off, out of the way. This one is where it is.
    r.toWorld(r.place(t.th, t.y, t.h + 0.3, V()), this.pos); this.pos.copy = () => this.pos; this.pos.add = () => this.pos;
    const al = V(-Math.sin(t.th), 0, Math.cos(t.th)), up = V(-Math.cos(t.th), 0, -Math.sin(t.th)); al.negate(); /* Whoever arrives is looking along it, with all of it going up in front of them. */ this.quat.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(up, al), up, al)).premultiply(r.quat); this.group.quaternion.copy(this.quat); this.fx.quaternion.copy(this.quat);
    const mat = this.keep(officeMat(c.world.self, c.world.tex.detail, this.air, { key: 'hoop' })), flag = this.keep(officeMat(c.world.self, c.world.tex.detail, this.air, { key: 'hoopf', wave: 'transformed.z += 0.14 * sin(uT * 3.0 + position.x * 1.7 + position.z); transformed.y += 0.05 * sin(uT * 4.3 + position.x * 2.3);' })); const leafy = this.keep(officeMat(c.world.self, c.world.tex.detail, this.air, { key: 'hoopl', wave: 'transformed += vec3(0.05, 0.02, 0.04) * sin(uT * 1.7 + position.x * 0.9 + position.z * 0.7) * smoothstep(0.05, 2.5, position.y) + 0.018 * vec3(1.0, 0.0, 1.0) * sin(uT * 4.1 + position.z * 5.0 + position.y * 7.0) * smoothstep(0.02, 0.3, position.y);' })); this.air.uThick.value = 0; this.air.uHaze.value.setRGB(0, 0, 0); mat.side = flag.side = THREE.DoubleSide; leafy.side = leafy.shadowSide = THREE.FrontSide;
    const s = new Stage(this.ground), b = new Stage(this.ground), lv = new Stage(this.ground), gr = new Stage(this.ground), mesh = (k: Stage, m: THREE.Material) => { const q = new THREE.Mesh(this.keep(k.make([])), m); q.castShadow = q.receiveShadow = true; this.group.add(q); return q; }; this.lay(s, b, new Growth(lv, new Rng(0x1eaf)), new Growth(gr, new Rng(0x9a55)), { least: 0.3, low: 0.5, medium: 1, high: 1.4 }[c.world.tier]); mesh(s, mat); mesh(b, flag); mesh(lv, leafy); mesh(gr, leafy).castShadow = false;
    for (let i = 0; i < 4; i++) { const d = new Stage(this.ground); d.ink('plaster', i ? [0.7, 0.68, 0.6] : [0.12, 0.2, 0.1]).ball(0, 0.1, 0, 0.19, 10, 0.72); d.ball(0, 0.33, -0.16, 0.085, 8); d.ink('brass', [0.7, 0.36, 0.06]).box(0, 0.3, -0.27, 0.06, 0.03, 0.1); this.ducks.push(mesh(d, mat)); }
    const old = o.over; this.folk = [
      { who: 'wren', at: V(-5, 0, 12), turn: 0.3, cast: 0, cloth: [0.4, 0.1, 0.06], trim: [0.75, 0.6, 0.35], size: 1 }, { who: 'osric', at: V(6.5, 0, 5.5), turn: -0.3, cast: 4, cloth: [0.09, 0.14, 0.24], trim: [0.6, 0.55, 0.45], size: 1 }, { who: 'hesper', at: V(-8.4, 0, -4.5), turn: 0.9, cast: 1, cloth: [0.1, 0.19, 0.1], trim: [0.5, 0.3, 0.08], size: 1 }, { who: 'loom', at: BENCH.clone().add(V(0, 0, 2.3)), turn: Math.PI, cast: 3, cloth: [0.24, 0.19, 0.14], trim: [0.4, 0.12, 0.14], size: 0.96 },
      ...[...Array(old ? 13 : 7)].map((_, i): Body => { const q = hash32(0x66, i), kid = i % 4 === 2; return { who: null, at: V(), turn: 0, cast: q % 5, cloth: [0.1 + 0.3 * ((q >> 3) % 9) / 9, 0.1 + 0.22 * ((q >> 7) % 9) / 9, 0.08 + 0.25 * ((q >> 11) % 9) / 9], trim: [0.5, 0.42, 0.3], size: kid ? 0.66 : 1, walk: kid ? { r: 32.6, a: (i / 7) * TAU, v: 1.9, o: 0 } : { /* Keep to the path, and to the side of it that is going their way. */ r: i % 2 ? 29.7 : 28, a: (i / 7) * TAU, v: i % 2 ? 0.95 : -0.85, o: 0 } }; }),
    ];
    const n = this.folk.length; this.crowd = new Crowd(c.world, c.world.self, this.group, n, 8, 30); const w = (this.w = { count: n, pos: new Float32Array(n * 3), dir: new Float32Array(n * 3), up: new Float32Array(n * 3), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n), uniform: new Float32Array(n * 3), trim: new Float32Array(n * 3), cast: new Uint8Array(n), act: new Float32Array(n * ACT), gaze: new Float32Array(n * 2) } as Walkers);
    this.folk.forEach((f, i) => { w.up.set([0, 1, 0], i * 3); w.dir.set([Math.sin(f.turn), 0, Math.cos(f.turn)], i * 3); w.seed[i] = hash32(0x9441, i); w.cast![i] = f.cast; w.scale![i] = f.size; w.uniform!.set(f.cloth, i * 3); w.trim!.set(f.trim, i * 3); });
    // The stars are out there as well, and nobody has shut anything.
    const sky = c.world.sky; this.sky = new (class extends THREE.Object3D { override updateMatrixWorld(f?: boolean) { super.updateMatrixWorld(f); sky.box.visible = sky.points.visible = true; } })(); this.group.add(this.sky); this.light();
  }
  private lay(s: Stage, b: Stage, L: Growth, G: Growth, much: number) {
    const g = new Rng(0x62ee), GRASS: Rgb = [0.072, 0.118, 0.03], PATH: Rgb = [0.42, 0.35, 0.25], STONE: Rgb = [0.52, 0.45, 0.34], WOOD: Rgb = [0.24, 0.13, 0.06]; const disc = (x: number, z: number, r0: number, r1: number, y: number, seg = 48, wob = 0) => s.sheet(seg, 1, (i, j) => { const a = (i / seg) * TAU, r = j ? r0 : r1 * (1 + wob * Math.sin(a * 3 + 1) + wob * 0.6 * Math.sin(a * 5)); return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; }, () => false, true);
    for (let r = 0; r < 76; r += 4) { const k = (r / 4) % 2 ? 0.86 : 1.04; s.ink('plaster', [GRASS[0] * k, GRASS[1] * k, GRASS[2]]).sheet(64, 1, (i, j) => { const a = (i / 64) * TAU, q = j ? r + 0.01 : r + 4; return [Math.cos(a) * q, q > 68 ? -0.2 : 0, Math.sin(a) * q]; }, () => false, true); }
    s.ink('plaster', PATH); disc(0, 0, 27.2, 30.4, 0.02, 96); for (let k = 0; k < 4; k++) { const a = k * (Math.PI / 2) + Math.PI / 2; s.at(Math.cos(a) * 17, 0.025, Math.sin(a) * 17, () => s.box(0, -0.01, 0, 2.4, 0.03, 21), -a + Math.PI / 2); } disc(0, 0, 0.01, 7.4, 0.03);
    // The dial in the middle. It has always said noon.
    s.ink('plaster', STONE).lathe([[1.9, 0], [1.9, 0.22], [1.5, 0.3], [1.5, 0.5], [0.6, 0.6], [0.5, 1.15], [1.05, 1.25], [1.05, 1.36], [0.01, 1.38]], 32); this.ground.drum(0, 0, 0, 1.5, 1.3); s.ink('brass', [0.7, 0.47, 0.16]).lathe([[0.9, 1.37], [0.9, 1.4], [0.01, 1.4]], 32); s.box(0, 1.4, 0, 0.03, 0.42, 0.6); for (let i = 0; i < 12; i++) s.at(Math.cos((i / 12) * TAU) * 0.76, 1.4, Math.sin((i / 12) * TAU) * 0.76, () => s.box(0, 0, 0, i % 3 ? 0.03 : 0.06, 0.015, 0.14), -(i / 12) * TAU + Math.PI / 2);
    // Cottages round the path, each with its door to the green, so that nobody misses anything.
    for (let k = 0; k < 12; k++) {
      if (k % 3 === 0) continue; const a = (k / 12) * TAU + Math.PI / 2, x = Math.cos(a) * 44, z = Math.sin(a) * 44, W = g.range(8, 10.5), D = g.range(7, 8.5), H = g.range(4.2, 5.4), tint = g.range(0.82, 1.1), wall: Rgb = k % 2 ? [0.66 * tint, 0.58 * tint, 0.44 * tint] : [0.6 * tint, 0.47 * tint, 0.4 * tint];
      s.set(x, 0, z, () => {
        s.ink('plaster', wall); s.solid(0, 0, 0, W, H, D, 2); s.ink('wood', WOOD); for (const e of [-1, 1]) { s.box(e * W * 0.5, 0, D / 2, 0.28, H, 0.28); s.box(e * W * 0.17, 0, D / 2 + 0.02, 0.16, H, 0.1); } s.box(0, H * 0.55, D / 2 + 0.03, W, 0.18, 0.1);
        s.ink('wood', k % 2 ? [0.32, 0.1, 0.055] : [0.24, 0.17, 0.1]); for (const e of [-1, 1]) s.sheet(6, 4, (i, j) => [-W / 2 - 0.5 + (i / 6) * (W + 1), H - 0.35 + (j / 4) * 3.1 + 0.05 * Math.sin(i * 2 + j), e * (D / 2 + 0.7) * (1 - j / 4)], () => false, true); s.ink('plaster', wall); for (const e of [-1, 1]) s.sheet(1, 1, (i, j) => [e * W / 2, H + j * 2.9, (i - 0.5) * D * (1 - j)], () => false, true);
        s.ink('plaster', [0.36, 0.17, 0.11]); s.box(W * 0.3, H, -0.6, 0.9, 4.2, 0.9); s.ink('wood', ([[0.1, 0.22, 0.3], [0.42, 0.1, 0.06], [0.1, 0.25, 0.12], [0.5, 0.34, 0.06]] as Rgb[])[k % 4]!); s.box(0.1, 0, D / 2 + 0.06, 1.15, 2.2, 0.12); s.ink('brass', [0.7, 0.5, 0.2]).ball(0.5, 1.1, D / 2 + 0.16, 0.05, 6);
        s.ink('lamp', [0.55, 0.36, 0.17]); for (const e of [-1, 1]) for (const y of [1, 3]) if (y + 1.1 < H) s.box(e * W * 0.33, y, D / 2 + 0.04, 1.2, 1.05, 0.06); s.ink('wood', [0.75, 0.7, 0.6]); for (const e of [-1, 1]) for (const y of [1, 3]) if (y + 1.1 < H) { s.box(e * W * 0.33, y + 0.5, D / 2 + 0.07, 1.26, 0.05, 0.05); s.box(e * W * 0.33, y - 0.08, D / 2 + 0.12, 1.4, 0.1, 0.24); }
        // A telescope at every upstairs window: for the weather, they say.
        s.ink('brass', [0.62, 0.42, 0.15]).rod([W * 0.33, 3.4, D / 2], [W * 0.33 + 0.1, 4.2, D / 2 + 0.75], 0.07, 0.05, 8); 
        // A white fence, and a garden behind it that has been let go just far enough.
        s.ink('plaster', [0.72, 0.7, 0.64]); for (const e of [-1, 1]) { const x0 = e * 0.95, x1 = e * (W / 2 + 0.9), zf = D / 2 + 2.7, n = Math.round(Math.abs(x1 - x0) / 0.3); for (let i = 0; i <= n; i++) { const x = x0 + ((x1 - x0) * i) / n, post = !i || i === n; s.box(x, 0, zf, post ? 0.13 : 0.085, post ? 1.05 : 0.82 + 0.07 * Math.sin((i / n) * Math.PI), 0.05, 2); } for (const y of [0.25, 0.6]) s.box((x0 + x1) / 2, y, zf - 0.04, Math.abs(x1 - x0), 0.07, 0.03, 9); s.wall((x0 + x1) / 2, 0, zf, Math.abs(x1 - x0), 0.95, 0.1); } s.ink('plaster', PATH).box(0, 0, D / 2 + 1.9, 1.3, 0.03, 3.6, 9);
      }, Math.atan2(-x, -z));
      // Roses up the walls and everything else in the beds.
      const turn = Math.atan2(-x, -z), cs = Math.cos(turn), sn = Math.sin(turn), F: [number, number, number] = [sn, 0.1, cs], up: [number, number, number] = [sn * 0.7, 0.7, cs * 0.7], out = (lx: number, lz: number): [number, number] => [x + lx * cs + lz * sn, z - lx * sn + lz * cs], ROSE = ([[0.72, 0.07, 0.1], [0.82, 0.52, 0.5], [0.8, 0.74, 0.62], [0.85, 0.42, 0.06]] as Rgb[])[k % 4]!;
      for (let i = 0; i < 420 * much; i++) { const e = i % 2 ? 1 : -1, q = g.next(), high = H * 0.93 * Math.sqrt(q), lean = e * W * 0.5 - e * (0.15 + 0.8 * g.next() * (0.4 + 0.6 * Math.sin(high * 1.7 + k))) - (high > H * 0.72 ? e * g.next() * W * 0.3 : 0), [px, pz] = out(lean, D / 2 + g.range(0.12, 0.3)), rose = g.next() < 0.17; if (Math.abs(Math.abs(lean) - W * 0.33) < 0.72 && (high % 2 > 0.75 || high % 2 < 0.02)) continue; L.leaf(px, 0.1 + high, pz, F, up, rose ? 0.12 : 0.15, rose ? ROSE : [0.07, 0.15, 0.035], g.range(0.75, 1.3), rose ? 0.95 : 0.6); }
      for (let i = 0; i < 330 * much; i++) { const e = i % 2 ? 1 : -1, [px, pz] = out(e * g.range(0.9, W / 2 + 0.6), D / 2 + 0.25 + 2.25 * g.next()), hi = g.range(0.25, 0.75); if (g.next() < 0.55) L.bloom(px, pz, hi, g.range(0.07, 0.13), ([[0.72, 0.07, 0.1], [0.85, 0.58, 0.06], [0.36, 0.2, 0.62], [0.84, 0.78, 0.7], [0.8, 0.3, 0.45], [0.14, 0.26, 0.7]] as Rgb[])[(Math.floor(px * 0.9) + Math.floor(pz * 0.9) + 60 + g.int(0, 1)) % 6]!); else L.leaf(px, hi * 0.45, pz, [0, 1, 0], [0, 1, 0], 0.2, [0.065, 0.145, 0.035], g.range(0.7, 1.2), 0.5); }
    }
    // A hedge all the way round, and trees: some for shade, and some that are in blossom because somebody likes them to be.
    const HEDGE: Rgb = [0.05, 0.12, 0.026]; for (let k = 0; k < 64; k++) { const a = (k / 64) * TAU, x = Math.cos(a) * 53, z = Math.sin(a) * 53; s.ink('plaster', [0.03, 0.07, 0.016]).ball(x, 0.45, z, 2.75, 9, 0.6); L.clump(x, 0.5, z, 2.9, 0.64, Math.round(190 * much), 0.2, HEDGE, k % 5 ? [0.085, 0.17, 0.035] : [0.55, 0.3, 0.36], [x, -1, z]); }
    const OAK: Rgb = [0.085, 0.165, 0.03], LIME: Rgb = [0.15, 0.23, 0.04], PINK: Rgb = [0.72, 0.36, 0.44], PALE: Rgb = [0.85, 0.68, 0.68], N = Math.round(3600 * much); const tree = (x: number, z: number, h: number, c = OAK, c2 = LIME, mix = 0.25) => { L.tree(s, x, z, h, c, c2, Math.round((N * h) / 11), mix); this.ground.drum(x, 0, z, h * 0.05, h); for (let i = 0; i < 70 * much; i++) { const a = g.next() * TAU, q = h * 0.36 * Math.sqrt(g.next()); if (c === PINK && q > 0.8) L.leaf(x + Math.cos(a) * q, 0.045, z + Math.sin(a) * q, [0, 3, 0], [0, 1, 0], 0.07, PALE, 1, 0.8); else G.tuft(x + Math.cos(a) * (0.5 + q * 0.3), z + Math.sin(a) * (0.5 + q * 0.3), 0.34, [0.07, 0.13, 0.03], 2); } };
    tree(20, 15, 11); tree(-24, 6, 9, PINK, PALE, 0.45); tree(8, -22, 12); tree(-31.5, 31.5, 10, LIME, OAK); tree(31.5, -31.5, 12); tree(17.5, -11.5, 6.4, PINK, PALE, 0.45); tree(-20, 20, 6, PINK, PALE, 0.5); tree(31.5, 31.5, 9, LIME, OAK); tree(-31.5, -31.5, 10);
    // Grass that has been cut, but not lately, and what comes up in it.
    const clear = (x: number, z: number) => { const r = Math.hypot(x, z); return !(r < 7.6 || (r > 27 && r < 30.6) || (r < 28 && (Math.abs(x) < 1.4 || Math.abs(z) < 1.4)) || Math.hypot(x - POND.x, z - POND.z) < 6.5 || Math.hypot(x - SCOPE.x, z - SCOPE.z) < 1.4); }, drift = (x: number, z: number) => 0.5 + 0.28 * Math.sin(x * 0.31 + 1.3 * Math.sin(z * 0.17)) + 0.22 * Math.sin(z * 0.43 + x * 0.11);
    for (let i = 0; i < 15000 * much; i++) { const a = g.next() * TAU, r = 39 * Math.sqrt(g.next()), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!clear(x, z)) continue; const q = drift(x, z), t = g.range(0.85, 1.2); G.tuft(x, z, 0.08 + 0.13 * q * g.range(0.5, 1.2), [0.078 * t, 0.128 * t, 0.032], 2); }
    for (let i = 0; i < 2600 * much; i++) { const a = g.next() * TAU, r = 38 * Math.sqrt(g.next()), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!clear(x, z) || drift(x, z) < 0.62 + 0.25 * g.next()) continue; G.bloom(x, z, g.range(0.1, 0.19), 0.05, g.next() < 0.68 ? [0.85, 0.83, 0.76] : [0.85, 0.6, 0.06]); }
    // The pond, the bench, the pump and the good telescope.
    s.ink('plaster', STONE); disc(POND.x, POND.z, 5.1, 6, 0.06, 40, 0.07); s.ink('glass', [0.03, 0.1, 0.12]); disc(POND.x, POND.z, 0.01, 5.2, 0.05, 40, 0.07); this.ground.drum(POND.x, 0, POND.z, 5.3, 0.9); for (let i = 0; i < 26; i++) { const a = 2.2 + g.range(-0.9, 0.9) + (i % 2) * 2.6, q = g.range(3.4, 4.9), r = g.range(0.16, 0.36), X = POND.x + Math.cos(a) * q, Z = POND.z + Math.sin(a) * q; s.ink('plaster', [0.06, 0.15, 0.04]); s.sheet(12, 1, (u, w) => { const t = 0.25 + (u / 12) * (TAU - 0.5) + i; return [X + Math.cos(t) * r * (1 - w), 0.075, Z + Math.sin(t) * r * (1 - w)]; }, () => false, true); if (i % 4 === 0) for (let j = 0; j < 6; j++) L.leaf(X, 0.13 + j * 0.01, Z, [Math.cos(j) * 0.8, 1, Math.sin(j) * 0.8], [0, 1, 0], 0.13, [0.85, 0.6, 0.68], 1, 0.45); } for (let i = 0; i < 260 * much; i++) { const a = 0.4 + (i % 3) * 2 + g.range(-0.35, 0.35), q = g.range(4.9, 5.6); L.tuft(POND.x + Math.cos(a) * q, POND.z + Math.sin(a) * q, g.range(0.6, 1.3), [0.085, 0.14, 0.035], 1, 0.03); }
    s.set(BENCH.x, 0, BENCH.z, () => { s.ink('wood', WOOD); s.solid(0, 0.42, 0, 2.6, 0.08, 0.62); for (const y of [0.72, 0.96]) s.box(0, y, 0.34, 2.6, 0.14, 0.06); s.ink('brass', [0.1, 0.11, 0.11]); for (const e of [-1, 1]) { s.box(e * 1.1, 0, 0, 0.08, 0.44, 0.56); s.box(e * 1.1, 0.4, 0.36, 0.08, 0.72, 0.06); } }, Math.PI);
    s.ink('brass', [0.12, 0.24, 0.14]); s.at(-9.6, 0, -6.2, () => s.lathe([[0.3, 0], [0.3, 0.1], [0.15, 0.2], [0.15, 1.2], [0.2, 1.3], [0.01, 1.5]], 14)); s.rod([-9.6, 1.1, -6.2], [-9, 0.95, -5.9], 0.05, 0.05, 8); this.ground.drum(-9.6, 0, -6.2, 0.3, 1.5);
    s.at(SCOPE.x, 0, SCOPE.z, () => { s.ink('plaster', STONE).lathe([[1.3, 0], [1.3, 0.16], [0.01, 0.17]], 20); s.ink('brass', [0.55, 0.37, 0.13]); for (let i = 0; i < 3; i++) s.rod([Math.cos(i * 2.1) * 0.7, 0.16, Math.sin(i * 2.1) * 0.7], [0, 1.35, 0], 0.045, 0.035, 8); s.rod([0.5, 0.95, 0], [-1.5, 3, 0], 0.11, 0.2, 14); s.rod([-1.5, 3, 0], [-1.56, 3.06, 0], 0.24, 0.24, 14); }); this.ground.drum(SCOPE.x, 0, SCOPE.z, 0.7, 1.4);
    // Flags from tree to tree: there is always going to be a fête.
    const line = (a: readonly [number, number, number], c: readonly [number, number, number]) => { const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.round(L / 1.1); for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, x = a[0] + (c[0] - a[0]) * k, z = a[2] + (c[2] - a[2]) * k, y = a[1] + (c[1] - a[1]) * k - 1.5 * 4 * k * (1 - k); b.ink('cloth', ([[0.62, 0.08, 0.06], [0.7, 0.5, 0.06], [0.08, 0.28, 0.42], [0.72, 0.68, 0.56]] as Rgb[])[i % 4]!); const ux = (c[0] - a[0]) / L, uz = (c[2] - a[2]) / L; b.sheet(1, 1, (p, q) => [x + ux * (p - 0.5) * 0.7 * (1 - q), y - q * 0.75, z + uz * (p - 0.5) * 0.7 * (1 - q)], () => false, true); } }; line([20, 6.6, 15], [8, 7, -22]); line([-24, 5.6, 6], [8, 7, -22]); line([-24, 5.6, 6], [-4, 6, 34]); line([20, 6.6, 15], [-4, 6, 34]); s.ink('wood', WOOD).rod([-4, 0, 34], [-4, 6.2, 34], 0.09, 0.06, 8);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU + 0.39, x = Math.cos(a) * 25.6, z = Math.sin(a) * 25.6; s.ink('brass', [0.06, 0.07, 0.07]); s.at(x, 0, z, () => s.lathe([[0.16, 0], [0.07, 0.3], [0.05, 3], [0.15, 3.1]], 8)); s.ink('lamp', [1.1, 0.72, 0.34]).ball(x, 3.35, z, 0.2, 8); this.ground.drum(x, 0, z, 0.12, 3); }
  }
  get sub() { return 'The Hoop'; }
  get step() { return 'soft' as const; }
  override floor(p: V3) { return this.ground.floor(p, 0); }
  override ceiling(p: V3) { return this.ground.ceiling(p); }
  override collide(p: V3, r: number) { this.ground.collide(p, r); const d = Math.hypot(p.x, p.z); if (d > EDGE - 8) { p.x *= (EDGE - 8) / d; p.z *= (EDGE - 8) / d; } }
  override blocked(p: V3) { return this.ground.inside(p, 0.08) || p.y < this.floor(p) + 0.2; }
  stops(p: V3) { return this.ground.inside(p) || p.y < 0; }

  /** Whatever the sun is doing up there, down here. */
  private light() {
    const r = this.o.ring, p = r.toLocal(this.pos, this.at), day = r.dayOf(p), d = V().copy(r.L.sun).sub(p).normalize(), k = Math.min(1, day * 1.6), E = r.L.u.uSunC!.value as THREE.Color, f = day * r.L.force(p); r.dirWorld(d, d).applyQuaternion(this.quat.clone().invert()); d.x += 0.55; d.z += 0.28; this.sun.dir.copy(d.normalize()); this.sun.color.setRGB(E.r * f, E.g * f * (0.36 + 0.64 * k), E.b * f * (0.12 + 0.88 * k)); this.glow.setRGB(0.2 + 0.75 * day, 0.25 + 0.95 * day, 0.36 + 1.2 * day); this.eye = 0.75 - 0.36 * day; this.crowd.ambient.setRGB(0.3 + 0.5 * day, 0.33 + 0.55 * day, 0.42 + 0.6 * day);
  }
  private target0 = V();
  /** How far to step out of the way of whoever is standing there, and of whoever is looking over their shoulder. */
  private aside(a: number, r: number, feet: V3, cam: V3, v: number) {
    let lo = Infinity, hi = -Infinity; for (const p of [feet, cam]) { const q = Math.hypot(p.x, p.z), s = near(Math.atan2(p.z, p.x) - a) * r * Math.sign(v || 1); if (s > -3 && s < 6.5) { lo = Math.min(lo, q); hi = Math.max(hi, q); } }
    if (hi < r - 1.7 || lo > r + 1.7) return 0; return hi + 1.7 < 36 ? hi + 1.7 - r : lo - 1.7 - r;
  }
  override update(dt: number, c: StrangeCtx) {
    this.air.uT.value = c.time % 3600; this.light(); const feet = c.feet ?? this.door.pos, cam = this.toLocal(c.cam, this.target0), w = this.w, t = c.time;
    this.folk.forEach((b, i) => {
      const o = i * 3, W = b.walk; if (W) { W.a += ((W.v / W.r) * dt); const q = W.r + this.aside(W.a, W.r, feet, cam, dt ? W.v : 1); W.o += (q - W.r - W.o) * damp(2.4, dt); b.at.set(Math.cos(W.a) * (W.r + W.o), 0, Math.sin(W.a) * (W.r + W.o)); b.turn = Math.atan2(-Math.sin(W.a) * W.v, Math.cos(W.a) * W.v); }
      const close = !W && b.at.distanceTo(feet) < 7 && b.who !== 'loom', want = close ? Math.atan2(feet.x - b.at.x, feet.z - b.at.z) : b.turn, k = damp(3, dt), x = w.dir[o]! + (Math.sin(want) - w.dir[o]!) * k, z = w.dir[o + 2]! + (Math.cos(want) - w.dir[o + 2]!) * k, l = Math.hypot(x, z) || 1; w.dir[o] = x / l; w.dir[o + 2] = z / l; w.pos.set([b.at.x, 0, b.at.z], o); w.speed[i] = W ? Math.abs(W.v) : 0; const A = w.act!, s = i * ACT; A.fill(0, s, s + ACT); if (b.who && this.talking === b.who && c.talk.isOpen) { A[s] = 0.24 + 0.05 * Math.sin(t * 2.6); A[s + 1] = 1.12 + 0.07 * Math.sin(t * 3.7); A[s + 2] = -0.34; A[s + 3] = 0.8; }
    });
    if (!c.talk.isOpen) this.talking = null; this.crowd.update(dt, t, w, this.toLocal(c.cam, this.v)); this.ducks.forEach((d, i) => { const a = t * 0.13 * (i % 2 ? 1 : -1) + i * 1.7, q = 1.6 + i * 0.75; d.position.set(POND.x + Math.cos(a) * q, 0.04, POND.z + Math.sin(a) * q); d.rotation.y = -a + (i % 2 ? Math.PI : 0); });
    if (this.looking > 0 && ((this.looking -= dt) <= 0 || (this.looking < 5 && c.input.pressed('Space', 'KeyE', 'Escape')))) this.looking = 0;
  }
  get held() { return this.looking > 0; }
  prompts(): [string, string][] { return this.looking > 0 ? [['Space', 'Stop looking']] : []; }
  /** Through the good telescope, at somebody’s back garden on the other side of the sun. */
  camera(pos: V3, quat: THREE.Quaternion): number | null {
    if (this.looking <= 0) return null; const k = Math.min(1, (6 - this.looking) / 1.2); this.toWorld(this.v.set(SCOPE.x - 1.6, 3.1, SCOPE.z), pos); lookQuat(this.v.copy(this.target).sub(pos), this.at.set(0, 0, 1).applyQuaternion(this.quat), quat); return 50 - 48.4 * k * k * (3 - 2 * k);
  }
  /** Nothing in the way: a shade, or the sun. */
  private sees_(t0: number, y0: number, t1: number, y1: number) { const r = this.o.ring, p = r.place(t0, y0, 900, V()), q = r.place(t1, y1, 900, V()); for (let i = 1; i < 90; i++) if (r.gap(this.v.copy(p).lerp(q, i / 90)) < 250) return false; return true; }
  private scope() { const r = this.o.ring, n = this.seen++; const own = TOWNS[0]!, far = TOWNS.filter((t) => Math.abs(near(t.th - own.th)) > 1.1 && Math.abs(near(t.th - own.th)) < 2.6), lit = far.filter((t) => r.dayOf(r.place(t.th, t.y, 0, this.at)) > 0.5 && this.sees_(own.th, own.y, t.th, t.y)), picks = lit.length ? lit : far, t = picks[(n * 5 + 2) % picks.length]!; r.toWorld(r.place(t.th, t.y, t.h, V()), this.target); this.looking = 6; this.c.say(t.name, `${Math.round(r.place(t.th, t.y, 0, V()).distanceTo(r.place(own.th, own.y, 0, V())) / 1000)} km away, straight up`); this.c.shout('The telescope', SEEN[n % SEEN.length]!); void R; }

  private chat(who: Who, key = 'hello') {
    if (key === '!go') { this.c.talk.close(); this.o.go(); return; } const o = this.o, W = WHO[who], set = o.over ? GREEN[who].after : o.busy ? GREEN[who].busy : GREEN[who].first, d: Said = set[key] ?? set.hello!; this.talking = who; let line = d.line; if (o.over && who === 'hesper' && key === 'race') { const l = o.lap(); line = l === null ? line.replace(', if you’ve got one', ' when you’ve got one') : line.replace('They’ve chalked your time on the pier, if you’ve got one.', `They’ve chalked your time on the pier: ${l.toFixed(1)} seconds.`); }
    this.c.talk.open({ name: W.name, title: W.title, css: W.css, line, options: [...(d.ask ?? []).map((a) => ({ label: a.label, pick: () => this.chat(who, a.to) })), { label: 'I should go', pick: () => this.c.talk.close() }] });
  }
  acts(f: V3): Act[] { if (this.looking > 0) return []; const out: Act[] = []; for (const b of this.folk) if (b.who && b.at.distanceTo(f) < 4.8) { const who = b.who; out.push({ key: `talk-${who}`, pos: b.at, reach: 4.2, label: `Talk to ${WHO[who].name}`, do: () => this.chat(who) }); } if (SCOPE.distanceTo(f) < 4) out.push({ key: 'scope', pos: SCOPE, reach: 2.6, label: 'Look through the telescope', do: () => this.scope() }); return out; }
  sights(f: V3): Sight[] { if (this.looking > 0) return []; const out: Sight[] = [], want = !this.o.busy && !this.o.over; for (const b of this.folk) if (b.who && b.at.distanceTo(f) < 34) { const job = want && b.who === 'hesper'; out.push({ key: `who-${b.who}`, pos: V(b.at.x, 2.1, b.at.z), label: WHO[b.who].name, sub: WHO[b.who].title, css: WHO[b.who].css, job, edge: job }); } return out; }
  goal() { return this.o.over ? { title: 'Overlook Green', step: 'Everybody knows you here. Have a look round, or go back to your ship' } : this.o.busy ? { title: 'The old engines', step: 'Go back to your ship. Hesper will talk to you on the radio' } : { title: 'Overlook Green', step: 'Ask Hesper Quayle, by the pump, what is wrong with the sun' }; }
  override dispose() { this.crowd.dispose(); super.dispose(); }
}
