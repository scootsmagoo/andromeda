import * as THREE from 'three';
import { clamp, lerp, saturate, smoothstep, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { Skin, sidesOf, type Block, type Ruin, type Vol } from '../universe/cityvol';
import { outOfBlock } from '../universe/hullhit';
import { How, SITE, heapsAt, height, phase, volume, type Wreck } from '../universe/wreck';
import type { City } from './city';
import { CityStuff } from './citykit';
import { patchLit } from './lit';
import { Pall, Puff, rnd } from './pall';
import type { PlanetBody } from './planet';
import { PrismSheet } from './prismsheet';
import type { World } from './world';

/**
 * Buildings while they come down, and what is left afterwards. A wrecked building is taken out of its tile and
 * drawn here from its own prisms: cut, holed, tipped over or sunk into its own dust. Where it ends up is what
 * universe/wreck.ts says still stands, so the show always finishes on the truth.
 */

/** How long fires burn and smoke rises, seconds of play. */
const FIRE = [240, 760] as const, NEAR = 9000, G = 9.8;
type Tone = [number, number, number, number];
interface Fire { x: number; y: number; z: number; size: number; n: number[]; owed: [number, number, number] }
interface Act {
  w: Wreck; o: Block; r: Ruin; key: string;
  /** Seconds into the fall. Infinity once it is all over. */
  t: number; len: number;
  /** How high each prism stood before this blow. */
  from: number[]; tone: Tone[]; H: number; size: number; dust: Vec3;
  sheet: PrismSheet; rubble: THREE.Mesh | null; heat: { value: number }; shown: number;
  /** Ground above the block's plane, coarse grid. */
  ground: Float32Array;
  fires: Fire[]; litter: Litter[];
  /** Metres dropped, how fast, and the lean. */
  s: number; v: number; lean: number; spin: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; stage: number; owed: number; shed: number; smoked: boolean;
}
/** A lump lying on a heap: a bit of wall or a beam, block metres. */
interface Litter { v: Vol; mid: number; lo: number; hi: number; tone: Tone; x: number; y: number; z: number; X: Vec3; Y: Vec3; Z: Vec3; burn: number }
/** The same, on its way there. Planet axes. */
interface Shard { v: Vol; mid: number; lo: number; hi: number; tone: Tone; p: THREE.Vector3; u: THREE.Vector3; X: THREE.Vector3; Z: THREE.Vector3; ax: THREE.Vector3; w: number; floor: number; t: number; rest: number; heat: number; r: number; dusty: boolean; dust: Vec3 }

const GRID = 9, V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), up = V(), e: Vec3 = [0, 0, 0], X3: Vec3 = [0, 0, 0], Z3: Vec3 = [0, 0, 0], P3: Vec3 = [0, 0, 0];
const SOOT = [0.05, 0.046, 0.043] as const;

const RUBBLE = {
  vertPars: 'attribute vec2 aMix; varying vec3 vRP; varying vec2 vMix; varying vec3 vRT;', vertBegin: 'vRP = position; vMix = aMix; vRT = mat3(modelViewMatrix) * vec3(1.0, 0.0, 0.0);',
  fragPars: /* glsl */ `uniform sampler2D uDetail; uniform float uHeat, uClock; varying vec3 vRP; varying vec2 vMix; varying vec3 vRT; vec3 gRub, gHot;`,
  color: /* glsl */ `{
    vec2 g = vRP.xz + vRP.y * vec2(0.22, 0.16); vec4 d0 = texture2D(uDetail, g / 11.0), d1 = texture2D(uDetail, g / 2.7), d2 = texture2D(uDetail, g / 0.8), k = texture2D(uDetail, floor(g / 0.34) * 0.34 / 3.3);
    float lump = d1.r * 0.55 + d2.r * 0.45, n = vMix.x;
    vec3 c = mix(vec3(0.27, 0.25, 0.225), vec3(0.25, 0.115, 0.07), smoothstep(0.5, 0.58, k.r) * 0.75); c = mix(c, vColor.rgb, smoothstep(0.52, 0.62, k.g) * 0.7); c = mix(c, vec3(0.13, 0.085, 0.05), smoothstep(0.62, 0.68, k.b));
    c *= 0.12 + 1.5 * lump * lump + 0.25 * k.r; c = mix(c, vec3(0.42, 0.385, 0.335) * (0.5 + 0.8 * d2.r), 0.4 * smoothstep(0.4, 0.62, d0.r));
    c = mix(c, vec3(0.016), smoothstep(0.45, 0.62, d0.g + n * 0.15) * 0.8); diffuseColor.rgb = c;
    vec3 T = normalize(vRT), N0 = normalize(vNormal), B = cross(N0, T); gRub = (T * (d1.g + d2.g + k.r - 1.5) + B * (d1.b + d2.b + k.g - 1.5)) * 1.5;
    float glow = smoothstep(0.44, 0.3, lump) * smoothstep(0.5, 0.64, texture2D(uDetail, g / 7.0).g + n * 0.1) * uHeat; gHot = vec3(1.0, 0.2, 0.03) * glow * (1.7 + 0.9 * sin(uClock * 2.3 + d0.r * 40.0));
  }`, normal: 'normal = normalize(normal + gRub);', rough: 'roughnessFactor = 0.96;', emissive: 'totalEmissiveRadiance += gHot;',
};

export class Wreckage {
  readonly acts = new Map<string, Act>();
  readonly pall: Pall;
  /** A jolt somewhere, planet axes, and how strong: for cameras and ears. */
  onShock: (at: THREE.Vector3, size: number, kind: 'thud' | 'crack' | 'roar') => void = () => {};
  /** Nobody sends the fire brigade into a battle. */ war = false;
  private kit: CityStuff;
  private loose: PrismSheet;
  private shards: Shard[] = [];
  private anchor = V();
  private root = new THREE.Group();
  private ready: Act[] = [];
  private clock = 0;
  private beat = 0;

  constructor(world: World, private body: PlanetBody, private city: City) {
    this.pall = new Pall(world, body);
    this.kit = new CityStuff(body.lit, city.kit, NEAR * 0.9, NEAR * 1.1, THREE.DoubleSide, false, 0, true);
    this.loose = new PrismSheet(this.kit);
    this.root.add(this.loose.group);
    body.group.add(this.root);
    const w = new Rng(body.def.seed ^ 0x51d), L = city.layout;
    this.pall.wind.set(w.gauss(), w.gauss(), w.gauss()).setLength(w.range(2, 5.5));
    this.pall.wall = (p) => { const l = p.length(); return L.roof(p.x / l, p.y / l, p.z / l) + L.R > l + 2.5; };
  }
  /** Anything still moving. */
  get busy() { for (const q of this.acts.values()) if (q.t < q.len) return true; return false; }

  // ------------------------------------------------------------ setting up

  /** The building of `w` starts to come down. Call once the layout knows. `before` is how high its prisms stood. */
  begin(w: Wreck, before: number[] | null) {
    const q = this.make(w, before);
    if (!q) return null;
    q.t = 0;
    q.len = w.how >= How.fall ? 26 : w.how === How.top ? 18 : 7;
    this.pose(q);
    return q;
  }
  /** Buildings that are on their way down just now. */
  get falling() { let n = 0; for (const q of this.acts.values()) if (q.t < q.len && q.w.how >= How.top) n++; return n; }
  /** Prism heights of a building as it stands now, if it has been hit before. */
  standing(w: Wreck) { return this.find(w)?.r.still.slice() ?? null; }
  private find(w: Wreck) { for (const q of this.acts.values()) if (q.w.k === w.k && q.w.s === w.s && Math.hypot(q.w.x - w.x, q.w.z - w.z) < 60) return q; return undefined; }
  private serial = 0;

  private make(w: Wreck, before: number[] | null): Act | null {
    const L = this.city.layout, k = w.k, o = L.fetch(Math.floor(k / 67108864), Math.floor(k / 8192) % 8192, k % 8192), r = o?.ruins?.find((q) => q.w.s === w.s && Math.hypot(q.w.x - w.x, q.w.z - w.z) < 90);
    if (!o || !r) return null;
    const old = this.find(w);
    if (old) this.remove(old);
    const H = height(r.was), rng = new Rng(hash32(w.s, w.k, 7)), tone = r.was.map((v) => this.city.paint(o, v)), t0 = tone.reduce<Vec3>((m, t) => [m[0] + t[0] / tone.length, m[1] + t[1] / tone.length, m[2] + t[2] / tone.length], [0, 0, 0]);
    const g = new Float32Array(GRID * GRID), l = L.R + o.ground;
    for (let i = 0; i < GRID; i++) for (let j = 0; j < GRID; j++) { outOfBlock(o, L.R, (i / (GRID - 1) - 0.5) * 200, 0, (j / (GRID - 1) - 0.5) * 200, e); a.set(e[0], e[1], e[2]).normalize(); g[i * GRID + j] = o.kind === 'port' && o.slab ? o.slab.t : clamp(this.body.heightAt(a) - o.ground, -12, 12); }
    const q: Act = { w, o, r, key: `${++this.serial}`, t: Infinity, len: 0, from: before ?? r.was.map((v) => v.t), tone, H, size: Math.cbrt(volume(r.was)), dust: [lerp(0.36, t0[0], 0.35), lerp(0.325, t0[1], 0.35), lerp(0.28, t0[2], 0.35)],
      sheet: new PrismSheet(this.kit, H + 160), rubble: null, heat: { value: 0 }, shown: -1, ground: g, fires: [], litter: [], s: 0, v: 0, lean: 0, spin: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, stage: 0, owed: 0, shed: 0, smoked: false };
    q.sheet.group.position.set(o.dir[0] * l, o.dir[1] * l, o.dir[2] * l);
    q.sheet.group.updateMatrix();
    this.root.add(q.sheet.group);
    this.strew(q, rng);
    this.kindle(q, rng);
    this.acts.set(q.key, q);
    return q;
  }
  private groundAt(q: Act, x: number, z: number) {
    const u = clamp((x / 200 + 0.5) * (GRID - 1), 0, GRID - 1.001), v = clamp((z / 200 + 0.5) * (GRID - 1), 0, GRID - 1.001), i = Math.floor(u), j = Math.floor(v), g = q.ground;
    return lerp(lerp(g[i * GRID + j]!, g[(i + 1) * GRID + j]!, u - i), lerp(g[i * GRID + j + 1]!, g[(i + 1) * GRID + j + 1]!, u - i), v - j);
  }

  /** Mounds of it, and lumps lying on top. */
  private strew(q: Act, r: Rng) {
    const H = q.r.heaps, walls = q.r.was.map((v, i) => ({ v, i })).filter((p) => p.v.hx > 1.5 && p.v.hz > 1.5 && p.v.skin !== Skin.Lamp && p.v.skin !== Skin.Water);
    if (!H.length || !walls.length) return;
    const pos: number[] = [], mix: number[] = [], col: number[] = [], idx: number[] = [];
    for (const p of H) {
      const nx = clamp(Math.round(p.rx / 0.6), 8, 44), nz = clamp(Math.round(p.rz / 0.6), 8, 44), base = pos.length / 3, t = q.tone[walls[p.s % walls.length]!.i]!;
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const x = p.x + (i / nx * 2 - 1) * p.rx, z = p.z + (j / nz * 2 - 1) * p.rz, h = heapsAt([p], x, z);
        pos.push(x, this.groundAt(q, x, z) + (h > 0 ? h : -0.5), z); mix.push(r.next(), h); col.push(t[0], t[1], t[2]);
        if (i < nx && j < nz) { const k = base + i * (nz + 1) + j; idx.push(k, k + 1, k + nz + 1, k + 1, k + nz + 2, k + nz + 1); }
      }
      for (let i = 0, n = clamp(Math.round(p.rx * p.rz * 0.5), 14, 170); i < n; i++) {
        const w = r.pick(walls), an = r.next() * 6.283, d = Math.pow(r.next(), 0.6) * (r.chance(0.15) ? 1.3 : 0.95), x = p.x + Math.cos(an) * d * p.rx, z = p.z + Math.sin(an) * d * p.rz;
        q.litter.push(this.lump(q, w.v, q.tone[w.i]!, r, x, z, Math.min(1, p.h / 3)));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.96, vertexColors: true, side: THREE.DoubleSide }), this.body.lit, { key: 'rubble', uniforms: { uDetail: this.city.kit.uDetail, uClock: this.city.kit.uClock, uHeat: q.heat }, ...RUBBLE });
    const { eu, ev, dir } = q.o;
    q.rubble = new THREE.Mesh(g, m);
    q.rubble.receiveShadow = q.rubble.castShadow = true;
    q.rubble.matrixAutoUpdate = false;
    q.rubble.matrix.set(eu[0], dir[0], ev[0], 0, eu[1], dir[1], ev[1], 0, eu[2], dir[2], ev[2], 0, 0, 0, 0, 1);
    q.sheet.group.add(q.rubble);
  }
  private lump(q: Act, w: Vol, tone: Tone, r: Rng, x: number, z: number, k: number): Litter {
    const kind = r.next(), slab = kind < 0.36, beam = kind > 0.88, s = 0.35 + 0.65 * k, y = r.range(1, Math.max(2, w.t - 4));
    const v: Vol = slab ? { ...w, x: 0, z: 0, n: 4, taper: 1, hx: r.range(0.7, 2.6) * s, hz: 0.16 } : beam ? { ...w, x: 0, z: 0, n: 4, taper: 1, hx: r.range(1.2, 4.5) * s, hz: 0.11, skin: Skin.Metal } : { ...w, x: 0, z: 0, n: 4, taper: r.range(0.6, 1), hx: r.range(0.2, 0.95) * s, hz: r.range(0.18, 0.7) * s, skin: r.chance(0.4) ? Skin.Brick : Skin.Solid };
    const tall = slab ? r.range(1, 3.4) * s : beam ? 0.24 : r.range(0.25, 1.1) * s;
    // Mostly lying flat, some stuck in at an angle.
    const yaw = r.next() * 6.283, tip = slab ? 1.5708 + r.gauss() * 0.3 : beam ? r.gauss() * 0.3 : r.gauss() * 0.5, roll = r.gauss() * (beam ? 0.3 : 0.22);
    a.set(1, 0, 0); b.set(0, 1, 0); c.set(0, 0, 1);
    qq.setFromEuler(eul.set(tip, yaw, roll, 'YXZ'));
    a.applyQuaternion(qq); b.applyQuaternion(qq); c.applyQuaternion(qq);
    const g = this.groundAt(q, x, z) + heapsAt(q.r.heaps, x, z) * 0.97 + (slab ? 0.1 : tall * 0.2);
    return { v, mid: y + tall / 2, lo: y, hi: y + tall, tone: beam ? [0.12, 0.08, 0.06, 5] : [tone[0] * 0.8, tone[1] * 0.8, tone[2] * 0.8, 5], x, y: g, z, X: [a.x, a.y, a.z], Y: [b.x, b.y, b.z], Z: [c.x, c.y, c.z], burn: r.range(0.2, 0.9) };
  }

  /** Where it burns. */
  private kindle(q: Act, r: Rng) {
    const { w } = q, add = (x: number, y: number, z: number, size: number, n: number[]) => q.fires.push({ x, y, z, size, n, owed: [r.next(), r.next(), r.next()] });
    if (w.how === How.mark) { if (w.hurt > 120) add(w.x, w.y, w.z, 1.2, [Math.cos(w.a + Math.PI), 0, Math.sin(w.a + Math.PI)]); return; }
    if (w.how === How.hole) {
      const n = [-Math.cos(w.a), 0, -Math.sin(w.a)];
      add(w.x + n[0]! * 0.6, w.y - w.r * 0.55, w.z + n[2]! * 0.6, clamp(w.r * 0.75, 1.5, 9), n);
      for (let i = 0; i < 2; i++) { const s = r.range(-0.8, 0.8) * w.r; add(w.x - n[2]! * s, w.y + r.range(-0.6, 0.3) * w.r, w.z + n[0]! * s, clamp(w.r * 0.4, 1, 5), n); }
      return;
    }
    const top = w.how === How.top, tops = q.r.was.map((v, i) => ({ v, y: q.r.still[i]! })).filter((p) => p.y >= w.cut * 0.6 && Math.min(p.v.hx, p.v.hz) > 2);
    if (top && tops.length) for (let i = 0; i < 4; i++) { const p = r.pick(tops), k = 0.7; add(p.v.x + r.range(-k, k) * p.v.hx, p.y - 2, p.v.z + r.range(-k, k) * p.v.hz, clamp(Math.min(p.v.hx, p.v.hz) * r.range(0.25, 0.5), 1.2, 7), [0, 1, 0]); }
    q.r.heaps.forEach((p, i) => { for (let j = 0; j < (i || top ? 1 : 3); j++) { const x = p.x + r.range(-0.55, 0.55) * p.rx, z = p.z + r.range(-0.55, 0.55) * p.rz; add(x, this.groundAt(q, x, z) + heapsAt(q.r.heaps, x, z) * 0.9, z, clamp(Math.min(p.rx, p.rz) * r.range(0.14, 0.3), 0.9, 6), [0, 1, 0]); } });
  }

  private remove(q: Act) {
    this.acts.delete(q.key);
    q.sheet.dispose();
    if (q.rubble) { q.rubble.geometry.dispose(); (q.rubble.material as THREE.Material).dispose(); }
  }

  // ------------------------------------------------------------ drawing one

  /** A prism of the block, moved by `s` down and tipped by `lean` about the act's pivot if `free`. */
  private prism(q: Act, sheet: PrismSheet, i: number, lo: number, hi: number, burn: number, heat: number, drop: number, lean: number, free: boolean): Vol | undefined {
    const v = q.r.was[i]!, { eu, ev, dir } = q.o, y0 = v.b > 0 ? v.b : -14;
    if (hi - Math.max(lo, v.b) < 0.4 || (hi - lo < 1.5 && v.t - v.b > 3)) return undefined;
    let x = v.x, y = -drop, z = v.z;
    if (lean || free) {
      const C = Math.cos(q.w.a), S = Math.sin(q.w.a), k = Math.cos(lean), m = Math.sin(lean), turn = (px: number, py: number, pz: number, out: Vec3) => { const l = px * C + pz * S, n = l * k + py * m; out[0] = px + (n - l) * C; out[1] = py * k - l * m; out[2] = pz + (n - l) * S; };
      turn(x - q.x, -q.y, z - q.z, P3); x = P3[0] + q.x + q.vx; y = P3[1] + q.y - drop + q.vy; z = P3[2] + q.z + q.vz;
      const c = Math.cos(v.a ?? 0), s = Math.sin(v.a ?? 0); turn(c, 0, s, X3); turn(-s, 0, c, Z3);
      this.turned(q.o, X3); this.turned(q.o, Z3);
    } else if (v.a || v.lean) sidesOf(v, eu, ev, dir, X3, Z3); else { X3[0] = eu[0]; X3[1] = eu[1]; X3[2] = eu[2]; Z3[0] = ev[0]; Z3[1] = ev[1]; Z3[2] = ev[2]; }
    const slim = Math.min(v.hx, v.hz) < 1.6;
    sheet.put(v, eu[0] * x + dir[0] * y + ev[0] * z, eu[1] * x + dir[1] * y + ev[1] * z, eu[2] * x + dir[2] * y + ev[2] * z, X3, Z3, q.tone[i]!, lo > v.b + 0.01 ? lo : y0, hi < v.t - 0.01 ? hi : v.t, burn, slim || v.skin === Skin.Lamp ? 1 : heat * 0.47, y0, v.t);
    return v;
  }
  private turned(o: Block, d: Vec3) { const x = d[0], y = d[1], z = d[2]; for (let i = 0; i < 3; i++) d[i] = o.eu[i]! * x + o.dir[i]! * y + o.ev[i]! * z; }

  /** Lays out everything of one building as it is at this moment. */
  private pose(q: Act) {
    const { w, r } = q, t = q.t, s = q.sheet, over = t >= q.len, heat = q.heat.value, vs = r.was, site = r.phase === 1;
    s.begin();
    if (site) {
      vs.forEach((v, i) => { const h = r.still[i]!; if (h > v.b) { this.prism(q, s, i, v.b, h, 0, -2.2, 0, 0, false); } });
      for (const v of r.extra) this.plain(q, s, v, [0.55, 0.36, 0.05, 10]);
      s.end(); q.shown = heat;
      return;
    }
    const razed = w.how >= How.fall, top = w.how === How.top, burn = (w.how === How.mark ? 0 : w.how === How.hole ? 0.34 : 0.72) * smoothstep(0, 3, t), grow = 0.75 + 0.25 * smoothstep(0, 5, t);
    vs.forEach((v, i) => {
      const was = q.from[i]!, still = r.still[i]!;
      if (was <= v.b) return;
      if (over) { if (still > v.b) this.wound(q, s, this.prism(q, s, i, v.b, still, burn, heat, 0, 0, false), grow); return; }
      if (razed) {
        // What is under the front stands until it arrives; the rest rides down on top.
        const front = Math.max(q.y - q.s, still);
        if (v.b < q.y) this.wound(q, s, this.prism(q, s, i, v.b, Math.min(was, q.s > 0 ? front : q.y), burn, heat, 0, 0, false), 1);
        if (was > Math.max(q.y, q.s)) this.prism(q, s, i, Math.max(v.b, q.y, q.s - 3), was, burn, heat, q.s, q.lean, true);
      } else if (top) {
        this.wound(q, s, this.prism(q, s, i, v.b, Math.min(was, Math.max(still, v.b)), burn, heat, 0, 0, false), 1);
        if (was > w.cut && q.stage < 3) this.prism(q, s, i, Math.max(v.b, w.cut), was, burn, heat, 0, q.lean, true);
      } else this.wound(q, s, this.prism(q, s, i, v.b, was, burn, heat, 0, 0, false), grow);
    });
    const rise = over ? 1 : razed || top ? smoothstep(0, 1, (t - (q.stage >= 3 ? q.shed : Infinity)) / 1.6) : 1, deep = (1 - rise) * 14;
    if (q.rubble) { q.rubble.visible = rise > 0; const d = q.o.dir; q.rubble.position.set(-d[0] * deep, -d[1] * deep, -d[2] * deep); const E = q.rubble.matrix.elements; E[12] = q.rubble.position.x; E[13] = q.rubble.position.y; E[14] = q.rubble.position.z; }
    if (rise > 0) for (const l of q.litter) {
      const { eu, ev, dir } = q.o, y = l.y - deep;
      X3[0] = l.X[0]; X3[1] = l.X[1]; X3[2] = l.X[2]; Z3[0] = l.Z[0]; Z3[1] = l.Z[1]; Z3[2] = l.Z[2];
      this.turned(q.o, X3); this.turned(q.o, Z3);
      const x = l.x - l.Y[0] * l.mid, h = y - l.Y[1] * l.mid, z = l.z - l.Y[2] * l.mid;
      s.put(l.v, eu[0] * x + dir[0] * h + ev[0] * z, eu[1] * x + dir[1] * h + ev[1] * z, eu[2] * x + dir[2] * h + ev[2] * z, X3, Z3, l.tone, l.lo, l.hi, l.burn, heat * 0.2, Math.max(0, l.lo - 3), l.hi + 3);
    }
    s.end();
    q.shown = heat;
  }
  private plain(q: Act, s: PrismSheet, v: Vol, tone: Tone) {
    const { eu, ev } = q.o;
    s.put(v, eu[0] * v.x + ev[0] * v.z, eu[1] * v.x + ev[1] * v.z, eu[2] * v.x + ev[2] * v.z, eu, ev, tone, v.b, v.t, 0, 1);
  }
  /** The hole itself, and a smaller one where things came out of the far side. */
  private wound(q: Act, s: PrismSheet, v: Vol | undefined, k: number) {
    const w = q.w;
    if (!v || Math.min(v.hx, v.hz) < 1.6) return;
    const R = w.r * k, x = w.x - v.x, z = w.z - v.z;
    if (Math.abs(x) < v.hx + R && Math.abs(z) < v.hz + R && w.y + R > v.b && w.y - R < v.t) s.hole(false, x, w.y, z, R);
    if (w.r < 5) return;
    const far = Math.min(2 * v.hx / Math.max(0.05, Math.abs(Math.cos(w.a))), 2 * v.hz / Math.max(0.05, Math.abs(Math.sin(w.a))));
    if (far < w.r * 6) s.hole(true, x + Math.cos(w.a) * far, w.y - far * 0.08, z + Math.sin(w.a) * far, R * 0.6);
  }

  // ------------------------------------------------------------ every frame

  /** `cam` in planet axes. */
  update(dt: number, time: number, cam: THREE.Vector3) {
    const L = this.city.layout, now = L.now;
    this.clock = time;
    this.beat -= dt;
    if (this.beat <= 0) { this.beat = 1.2; this.survey(cam, now); }
    // One building a frame, so coming back to a battered town costs nothing you could notice.
    const next = this.ready.pop();
    if (next && this.acts.get(next.key) === next) this.pose(next);
    this.loose.begin();
    for (const q of this.acts.values()) {
      const age = Math.max(0, now - q.w.t), hot = q.w.how === How.mark && q.w.hurt < 120 ? 0.3 : 1;
      q.heat.value = hot * (1 - smoothstep(FIRE[0], FIRE[1], age));
      if (q.t < q.len) {
        this.play(q, dt);
        q.t += dt;
        if (q.t >= q.len) q.t = Infinity;
        this.pose(q);
      } else if (Math.abs(q.heat.value - q.shown) > 0.04) this.pose(q);
      if (q.r.phase === 0) this.smoulder(q, dt, age, cam);
      if (q.w.how !== How.mark && age < 900 && q.r.phase === 0) this.crews(q, dt, age, cam);
    }
    this.fling(dt);
    this.loose.end();
    this.pall.update(dt, time);
  }

  /** Puts up what is near and has been hit, and takes down what is far or has been mended. */
  private survey(cam: THREE.Vector3, now: number) {
    const L = this.city.layout;
    let fresh = false;
    for (const q of [...this.acts.values()]) {
      const p = phase(q.w, now);
      if (p !== q.r.phase) {
        // The builders have moved in, or moved out.
        if (!fresh) { fresh = true; L.refresh(q.w.k); }
        const o = q.o;
        this.remove(q);
        if (p === 2) this.city.rebuild(o);
        this.city.redress(o);
      } else if (a.copy(q.sheet.group.position).distanceTo(cam) > NEAR * 1.25) this.remove(q);
    }
    let best: Wreck | null = null, far = NEAR;
    for (const l of L.wrecks.values()) for (const w of l) {
      if (this.find(w) || phase(w, now) === 2) continue;
      const k = w.k;
      L.at({ face: Math.floor(k / 67108864), cx: Math.floor(k / 8192) % 8192, cy: k % 8192, lu: 1, lv: 1 } as Block, 0, 0, e);
      const d = a.set(e[0], e[1], e[2]).multiplyScalar(L.R).distanceTo(cam);
      if (d < far) { far = d; best = w; }
    }
    if (!best) return;
    const q = this.make(best, null);
    if (q) { this.ready.push(q); this.beat = 0.05; }
  }

  /** Dust and smoke by the block's own axes. */
  private puff(q: Act, x: number, y: number, z: number, vx: number, vy: number, vz: number, s0: number, s1: number, dur: number, rgb: readonly [number, number, number], alpha: number, heat = 0, crawl = false, lift = 0.3, drag = 0.55) {
    outOfBlock(q.o, this.city.layout.R, x, y, z, e);
    const { eu, ev, dir } = q.o;
    this.pall.puff(a.set(e[0], e[1], e[2]), b.set(eu[0] * vx + dir[0] * vy + ev[0] * vz, eu[1] * vx + dir[1] * vy + ev[1] * vz, eu[2] * vx + dir[2] * vy + ev[2] * vz), { dur, s0, s1, rgb, alpha, heat, crawl, lift, drag, wind: 0.45 });
  }
  /** A spot on some wall of the building at height `y`: place and way out. */
  private brink(q: Act, y: number, out: { x: number; z: number; nx: number; nz: number; i: number }) {
    const vs = q.r.was;
    let sum = 0, pick = -1;
    vs.forEach((v, i) => { if (v.b > y + 2 || q.from[i]! < y - 1 || v.hx < 1.5 || v.hz < 1.5) return; const k = v.hx + v.hz; sum += k; if (Math.random() * sum < k) pick = i; });
    if (pick < 0) return false;
    const v = vs[pick]!, k = lerp(1, v.taper, saturate((y - v.b) / (v.t - v.b))), s = Math.random() < v.hz / (v.hx + v.hz), d = Math.random() < 0.5 ? -1 : 1, u = rnd(-0.95, 0.95);
    out.x = v.x + (s ? d : u) * v.hx * k; out.z = v.z + (s ? u : d) * v.hz * k; out.nx = s ? d : 0; out.nz = s ? 0 : d; out.i = pick;
    return true;
  }
  /** Rolls down the streets from the foot of it. */
  private surge(q: Act, x: number, z: number, n: number, m: number) {
    for (let i = 0; i < n; i++) {
      const an = (i + Math.random()) / n * 6.283, v = rnd(9, 24) * clamp(m / 22, 0.5, 1.35), d = m * rnd(0.2, 0.6), k = rnd(0.8, 1.15);
      this.puff(q, x + Math.cos(an) * d, this.groundAt(q, x, z) + rnd(0.5, 3), z + Math.sin(an) * d, Math.cos(an) * v, rnd(0, 2.5), Math.sin(an) * v, rnd(1.6, 3.2) * clamp(m / 16, 0.6, 1.6), rnd(7, 13) * clamp(m / 18, 0.5, 1.8), rnd(9, 22), [q.dust[0] * k, q.dust[1] * k, q.dust[2] * k], rnd(0.75, 1), 0, true, 0.06, 0.2);
    }
  }

  private play(q: Act, dt: number) {
    const { w } = q, m = q.size, t = q.t, P = spot;
    const first = t === 0;
    const boom = (x: number, y: number, z: number, size: number, kind: 'thud' | 'crack' | 'roar') => { outOfBlock(q.o, this.city.layout.R, x, y, z, e); this.onShock(a.set(e[0], e[1], e[2]), size, kind); };
    if (first) {
      this.strike(q);
      q.y = w.how >= How.fall ? clamp(w.y - w.r * 0.3, 0.5, Math.max(0.5, q.H * 0.75)) : w.cut;
      if (w.how === How.top) {
        // It goes over the edge on the side it was pushed to.
        const at = q.r.was.reduce<Vol | null>((s, v) => (v.b <= w.cut && v.t > w.cut - 0.1 && (!s || v.hx * v.hz > s.hx * s.hz) ? v : s), null) ?? q.r.was[0]!, C = Math.cos(w.a), S = Math.sin(w.a), k = lerp(1, at.taper, saturate((w.cut - at.b) / (at.t - at.b))), far = Math.min((at.hx * k) / Math.max(Math.abs(C), 0.02), (at.hz * k) / Math.max(Math.abs(S), 0.02)) * 0.8;
        q.x = at.x + C * far; q.z = at.z + S * far;
      }
    }
    if (w.how === How.top) return this.topple(q, dt, boom);
    if (w.how < How.fall) {
      // Bits keep coming away for a while.
      q.owed += dt * (w.how === How.hole ? 9 : 2) * Math.exp(-t * 0.45);
      while (q.owed > 1) { q.owed--; const an = rnd(0, 6.28), d = w.r * rnd(0.6, 1.1), n = -Math.cos(w.a), s = -Math.sin(w.a); this.chuck(q, w.x - s * Math.cos(an) * d + n * 0.4, w.y + Math.sin(an) * d, w.z + n * Math.cos(an) * d + s * 0.4, n * rnd(0.5, 4), rnd(-1, 1), s * rnd(0.5, 4), clamp(w.r * 0.22, 0.3, 1.5), 0.4); }
      return;
    }
    // Held up by habit for a moment, then not.
    const flat = w.how === How.flat, hold = flat ? 0.05 : 0.95;
    if (t < hold) {
      q.owed += dt * 26;
      while (q.owed > 1) { q.owed--; const y = q.y + rnd(-3, 4); if (this.brink(q, y, P)) this.puff(q, P.x, y, P.z, P.nx * rnd(2, 7), rnd(-1, 1), P.nz * rnd(2, 7), 1, m * 0.22 + 2, rnd(3, 6), q.dust, 0.8, 0, false, -0.1, 1.2); }
      return;
    }
    if (!q.stage) { q.stage = 1; boom(w.x, q.y, w.z, m, 'roar'); }
    const goal = q.H - 0.5, was = q.y - q.s;
    if (q.s < goal) {
      q.v = Math.min(q.v + G * (flat ? 1 : 0.6) * dt, 46);
      q.s = Math.min(goal, q.s + q.v * dt);
      const tilt = clamp(9 / Math.max(q.H, 20), 0.03, 0.22);
      q.lean = tilt * smoothstep(0, q.H * 0.5, q.s) + 0.012 * Math.sin(t * 2.1) * smoothstep(0, 5, q.s);
      // Pivot stays at the foot, which is under the dust by then.
      q.x = w.x * 0.2; q.z = w.z * 0.2;
      const front = Math.max(q.y - q.s, 0.5), k = clamp(m / 20, 0.5, 2);
      q.owed += dt * clamp(m * 2.6, 22, 85);
      while (q.owed > 1) {
        q.owed--;
        const y = front + rnd(-1, 5) * k;
        if (!this.brink(q, y + q.s * +(y + q.s < q.H), P) && !this.brink(q, 1, P)) break;
        const v = rnd(4, 15) * k, d = rnd(0.75, 1.15);
        this.puff(q, P.x, Math.max(y, 0.5), P.z, P.nx * v + rnd(-3, 3), rnd(-2, 4), P.nz * v + rnd(-3, 3), rnd(1.5, 3.5) * k, rnd(7, 13) * k, rnd(7, 15), [q.dust[0] * d, q.dust[1] * d, q.dust[2] * d], rnd(0.8, 1), Math.random() < 0.12 ? 0.8 : 0, false, 0.12, 0.7);
      }
      if (this.shards.length < 420) for (let n = dt * clamp(m * 1.3, 12, 42); n > Math.random(); n--) {
        const y = Math.random() < 0.6 ? front + rnd(0, 6) : front + rnd(0, Math.max(2, q.H - q.s - front));
        if (this.brink(q, Math.min(y + q.s, q.H - 1), P)) this.chuck(q, P.x, y, P.z, P.nx * rnd(2, 11), rnd(-q.v * 0.6, 3), P.nz * rnd(2, 11), clamp(m * 0.07, 0.5, 3), 0.25, P.i, y + q.s);
      }
      // A thump for every floor or so.
      if (Math.floor(was / 7.3) !== Math.floor((q.y - q.s) / 7.3)) boom(w.x, front, w.z, m * 0.45, 'thud');
      if (was > 0 && q.y - q.s <= 0) { this.surge(q, 0.5 * w.x, 0.5 * w.z, Math.round(clamp(m * 2.4, 14, 90)), m); boom(w.x, 0, w.z, m, 'crack'); }
      if (q.s >= goal || q.y - q.s < -q.H * 0.35) { if (q.stage < 3) { q.stage = 3; q.shed = t; this.surge(q, q.r.heaps[0]?.x ?? 0, q.r.heaps[0]?.z ?? 0, Math.round(clamp(m * 2.6, 16, 110)), m); boom(w.x, 0, w.z, m * 1.3, 'crack'); } }
      return;
    }
    // Hanging over the place afterwards.
    if (t < 13) { q.owed += dt * 9 * (1 - (t - 4) / 9); while (q.owed > 1) { q.owed--; const p = q.r.heaps[0]; if (!p) break; const k = rnd(0.8, 1.1), s = clamp(m / 18, 0.5, 1.8); this.puff(q, p.x + rnd(-1, 1) * p.rx, rnd(2, 9) * s, p.z + rnd(-1, 1) * p.rz, rnd(-3, 3), rnd(1, 5), rnd(-3, 3), 4 * s, rnd(11, 18) * s, rnd(12, 24), [q.dust[0] * k, q.dust[1] * k, q.dust[2] * k], 0.62, 0, false, 0.25, 0.6); } }
  }

  /** The top leans, lets go, and comes down beside the rest. */
  private topple(q: Act, dt: number, boom: (x: number, y: number, z: number, s: number, k: 'thud' | 'crack' | 'roar') => void) {
    const { w } = q, t = q.t, m = Math.cbrt(volume(q.r.was.filter((v) => v.t > w.cut).map((v) => (v.b > w.cut ? v : { ...v, b: w.cut })))), tall = q.H - w.cut, P = spot, C = Math.cos(w.a), S = Math.sin(w.a);
    const dusty = (n: number, y: number, k: number) => { q.owed += dt * n; while (q.owed > 1) { q.owed--; if (!this.brink(q, y - 0.5, P)) break; const d = rnd(0.8, 1.1); this.puff(q, P.x, y + rnd(-1, 2), P.z, P.nx * rnd(2, 7), rnd(-3, 1), P.nz * rnd(2, 7), 1.2, rnd(4, 9) * k, rnd(4, 9), [q.dust[0] * d, q.dust[1] * d, q.dust[2] * d], 0.85, 0, false, -0.15, 0.9); if (Math.random() < 0.4) this.chuck(q, P.x, y, P.z, P.nx * rnd(1, 5), rnd(-2, 1), P.nz * rnd(1, 5), clamp(m * 0.08, 0.4, 1.8), 0.4, P.i, y + 1); } };
    if (q.stage === 0) { dusty(24, w.cut, 1); if (t > 0.7) { q.stage = 1; q.spin = 0.06; boom(q.x, w.cut, q.z, m, 'roar'); } return; }
    if (q.stage === 1) {
      q.spin += ((1.9 * G) / Math.max(tall, 6)) * Math.sin(q.lean + 0.05) * dt;
      q.lean += q.spin * dt;
      dusty(34, w.cut, 1.1);
      if (q.lean > 0.62) { q.stage = 2; const v = q.spin * tall * 0.4; q.shed = 0; q.v = -v * Math.sin(q.lean); q.s = v * Math.cos(q.lean) + 1.5; boom(q.x, w.cut, q.z, m * 0.6, 'crack'); }
      return;
    }
    if (q.stage === 2) {
      q.v -= G * dt;
      q.lean += q.spin * dt;
      q.vx += C * q.s * dt; q.vz += S * q.s * dt; q.vy += q.v * dt;
      if (Math.random() < dt * 14) { const l = rnd(0, tall); this.puff(q, q.x + q.vx + C * Math.sin(q.lean) * l, w.cut + q.vy + Math.cos(q.lean) * l, q.z + q.vz + S * Math.sin(q.lean) * l, 0, q.v * 0.3, 0, 1.5, rnd(4, 8), rnd(4, 8), q.dust, 0.7, 0, false, 0, 1.2); }
      // Its lowest corner decides when.
      const low = w.cut + q.vy + Math.min(0, tall * Math.cos(q.lean)), h = this.groundAt(q, q.x + q.vx, q.z + q.vz);
      if (low < h) {
        const hp = q.r.heaps[0];
        q.stage = 3; q.shed = t; q.owed = 0;
        const x = hp?.x ?? q.x + q.vx, z = hp?.z ?? q.z + q.vz;
        this.surge(q, x, z, Math.round(clamp(m * 3.4, 18, 80)), m * 1.3);
        for (let i = 0; i < clamp(m * 2.5, 14, 60); i++) { const an = rnd(0, 6.28), k = rnd(0.8, 1.1), v = rnd(3, 13); this.puff(q, x + rnd(-1, 1) * m * 0.5, h + rnd(0, m * 0.6), z + rnd(-1, 1) * m * 0.5, Math.cos(an) * v, rnd(3, 14), Math.sin(an) * v, rnd(2, 4), rnd(7, 14) * clamp(m / 15, 0.6, 1.5), rnd(7, 16), [q.dust[0] * k, q.dust[1] * k, q.dust[2] * k], 0.95, 0, false, 0.1, 0.8); }
        for (let i = 0; i < clamp(m * 3, 16, 70); i++) { const an = rnd(0, 6.28), v = rnd(3, 16); this.chuck(q, x + rnd(-1, 1) * m * 0.4, h + rnd(1, m * 0.7), z + rnd(-1, 1) * m * 0.4, Math.cos(an) * v, rnd(2, 13), Math.sin(an) * v, clamp(m * 0.1, 0.4, 2.2), 0.3); }
        boom(x, h, z, m * 1.6, 'crack');
      }
    }
  }

  /** The moment of the blow: a ball of burning fuel, and wall going everywhere. */
  private strike(q: Act) {
    const { w } = q, R = clamp(w.r, 1.5, 26), C = Math.cos(w.a), S = Math.sin(w.a), big = w.how !== How.mark;
    if (big) for (let i = 0; i < clamp(R * 5, 12, 46); i++) {
      const back = Math.random() < 0.7, k = back ? -1 : 0.6, v = rnd(3, 20) * Math.sqrt(R / 6), an = rnd(-1.1, 1.1), cx = Math.cos(an) * C - Math.sin(an) * S, cz = Math.sin(an) * C + Math.cos(an) * S, dark = rnd(0.7, 2);
      this.puff(q, w.x + rnd(-0.4, 0.4) * R, w.y + rnd(-0.4, 0.5) * R, w.z + rnd(-0.4, 0.4) * R, cx * k * v, rnd(0, 13) * Math.sqrt(R / 6), cz * k * v, R * rnd(0.2, 0.4), R * rnd(0.8, 1.7), rnd(3, 8), [SOOT[0] * dark, SOOT[1] * dark, SOOT[2] * dark], 0.95, rnd(1.1, 2.1), false, 1.6, 0.9);
    }
    for (let i = 0; i < clamp(R * 4, 6, 34); i++) { const d = rnd(0.8, 1.15); this.puff(q, w.x - C, w.y + rnd(-0.5, 0.5) * R, w.z - S, -C * rnd(2, 14) + rnd(-6, 6), rnd(-3, 6), -S * rnd(2, 14) + rnd(-6, 6), R * 0.2, R * rnd(0.6, 1.4) + 1, rnd(4, 10), [q.dust[0] * d, q.dust[1] * d, q.dust[2] * d], 0.85, 0, false, -0.05, 1); }
    for (let i = 0; i < clamp(R * 7, 7, 70); i++) { const out = Math.random() < 0.7 ? -1 : 1, v = rnd(4, 26); this.chuck(q, w.x + rnd(-0.6, 0.6) * R, w.y + rnd(-0.6, 0.6) * R, w.z + rnd(-0.6, 0.6) * R, out * C * v + rnd(-8, 8), rnd(-2, 14), out * S * v + rnd(-8, 8), clamp(R * 0.14, 0.18, 1.7), big ? 0.9 : 0.2); }
    this.sparks(q, w.x, w.y, w.z, big ? clamp(R * 6, 12, 60) : 8, 30);
  }
  private sparks(q: Act, x: number, y: number, z: number, n: number, v: number) {
    outOfBlock(q.o, this.city.layout.R, x, y, z, e);
    a.set(e[0], e[1], e[2]);
    for (let i = 0; i < n; i++) this.pall.puff(a, b.randomDirection().multiplyScalar(rnd(3, v)), { kind: Puff.Ember, dur: rnd(0.8, 3.2), s0: 0.09, s1: 0.03, rgb: [9, rnd(2.4, 4.2), 0.7], drag: 0.7, lift: -5, wind: 0.8 });
  }

  /** Throws a bit of wall. `i` and `h` say which wall and how high up it is from. */
  private chuck(q: Act, x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number, heat: number, i = -1, h = -1) {
    if (this.shards.length > 520) return;
    const vs = q.r.was;
    if (i < 0) { for (let n = 0; n < 6 && i < 0; n++) { const j = Math.floor(Math.random() * vs.length); if (vs[j]!.hx > 1.5 && vs[j]!.hz > 1.5) i = j; } if (i < 0) i = 0; h = y; }
    const { eu, ev, dir } = q.o, L = this.city.layout, w = vs[i]!, slab = Math.random() < 0.55, hi = s * rnd(0.5, 1.6), t = q.tone[i]!, lo = clamp(h, 0.5, Math.max(0.6, w.t - 1));
    outOfBlock(q.o, L.R, x, y, z, e);
    const T = Math.max(0.3, (vy + Math.sqrt(vy * vy + 2 * G * Math.max(y, 0.1))) / G), gx = x + vx * T, gz = z + vz * T;
    this.shards.push({ v: { ...w, x: 0, z: 0, n: 4, taper: 1, hx: s * rnd(0.4, 1.5), hz: slab ? Math.min(0.25, s * 0.2) : s * rnd(0.25, 0.7), skin: slab ? w.skin : Math.random() < 0.5 ? Skin.Brick : Skin.Solid }, lo, hi: lo + hi, mid: lo + hi / 2, tone: [t[0], t[1], t[2], 5],
      p: new THREE.Vector3(e[0], e[1], e[2]), u: new THREE.Vector3(eu[0] * vx + dir[0] * vy + ev[0] * vz, eu[1] * vx + dir[1] * vy + ev[1] * vz, eu[2] * vx + dir[2] * vy + ev[2] * vz), X: new THREE.Vector3(...eu), Z: new THREE.Vector3(...ev), ax: new THREE.Vector3().randomDirection(), w: rnd(1, 7) / Math.sqrt(Math.max(s, 0.4)), floor: L.R + q.o.ground + this.groundAt(q, gx, gz) + s * 0.12, t: 0, rest: 0, heat, r: s, dusty: s > 0.7 && Math.random() < (heat > 0.6 ? 0.14 : 0.3), dust: q.dust });
  }
  /** Chips off a wall, a street or a parked car: `size` is about how big the largest are. For anything that is hit, by anyone. */
  chips(p: THREE.Vector3, n: THREE.Vector3, size: number, count: number, tone: readonly [number, number, number], glass = 0) {
    const l = p.length(), floor = l - Math.max(0, l - this.city.layout.R - this.body.heightAt(a.copy(p).divideScalar(l)));
    for (let i = 0; i < count && this.shards.length < 520; i++) {
      const s = size * rnd(0.3, 1), v = new THREE.Vector3().randomDirection().multiplyScalar(rnd(1, 5)).addScaledVector(n, rnd(1, 8)), X = new THREE.Vector3().randomDirection(), Z = new THREE.Vector3().randomDirection().cross(X).normalize(), pane = i < glass;
      this.shards.push({ v: { x: 0, z: 0, hx: s, hz: pane ? 0.012 : s * rnd(0.3, 0.8), b: 0, t: 9, n: 4, taper: 1, skin: pane ? Skin.Crystal : Skin.Solid, seed: hash32(i, 3, 5) }, lo: 1, hi: 1 + s * rnd(0.6, 1.6), mid: 1 + s * 0.5, tone: pane ? [0.35, 0.45, 0.5, 5] : [tone[0], tone[1], tone[2], 5], p: p.clone(), u: v, X, Z, ax: new THREE.Vector3().randomDirection(), w: rnd(3, 12), floor: floor + s * 0.1, t: 0, rest: 0, heat: 0, r: s, dusty: false, dust: [0.4, 0.36, 0.31] });
    }
    if (size > 0.05) for (let i = 0; i < Math.min(8, 2 + count * 0.4); i++) this.pall.puff(p, b.randomDirection().multiplyScalar(2).addScaledVector(n, rnd(1, 5)), { dur: rnd(1.2, 3.5), s0: size * 1.2, s1: size * rnd(5, 10), rgb: [0.38, 0.345, 0.3], alpha: 0.6, drag: 1.4, wind: 0.5 });
  }
  /** Sparks in the open. */
  scrape(p: THREE.Vector3, v: THREE.Vector3, n: number) { for (let i = 0; i < n; i++) this.pall.puff(p, c.randomDirection().multiplyScalar(rnd(2, 14)).addScaledVector(v, rnd(0.2, 0.9)), { kind: Puff.Ember, dur: rnd(0.3, 1.1), s0: 0.06, s1: 0.02, rgb: [11, rnd(5, 8), 2.4], drag: 0.6, lift: -9, wind: 0 }); }

  private fling(dt: number) {
    const S = this.shards;
    if (!S.length) return;
    this.loose.group.position.copy(this.anchor.copy(S[0]!.p));
    this.loose.group.updateMatrix();
    for (let i = S.length - 1; i >= 0; i--) {
      const s = S[i]!;
      up.copy(s.p).normalize();
      if (!s.rest) {
        s.t += dt;
        s.u.addScaledVector(up, -G * dt).multiplyScalar(1 - 0.05 * dt);
        s.p.addScaledVector(s.u, dt);
        s.X.applyAxisAngle(s.ax, s.w * dt).normalize(); s.Z.applyAxisAngle(s.ax, s.w * dt);
        s.Z.addScaledVector(s.X, -s.Z.dot(s.X)).normalize();
        if (s.dusty && Math.random() < dt * 7) this.pall.puff(s.p, b.copy(s.u).multiplyScalar(0.25), { dur: s.heat > 0.6 ? rnd(0.9, 2) : rnd(2, 4.5), s0: s.r * 0.6, s1: s.r * 2.6, rgb: s.heat > 0.6 ? SOOT : s.dust, alpha: 0.55, heat: s.heat > 0.6 ? 0.7 : 0, drag: 1.2 });
        const h = s.p.length() - s.floor;
        if (h < 0) {
          s.p.addScaledVector(up, -h);
          const fall = s.u.dot(up);
          if (fall < -5 && s.r < 2) {
            // One bounce, mostly sideways.
            s.u.addScaledVector(up, -fall * 1.22).multiplyScalar(0.45); s.w *= 0.6;
            if (s.r > 0.35 && this.pall.room > 0.3) this.pall.puff(s.p, b.copy(up).multiplyScalar(1.5), { dur: rnd(1.5, 3.5), s0: s.r, s1: s.r * rnd(2.5, 4.5), rgb: s.dust, alpha: 0.6, drag: 1.5 });
          } else { s.rest = 1e-3; b.copy(s.X).addScaledVector(up, -0.85 * s.X.dot(up)); if (b.lengthSq() > 0.01) s.X.copy(b.normalize()); s.Z.addScaledVector(s.X, -s.Z.dot(s.X)).normalize(); }
        }
        if (s.t > 30) s.rest = 40;
      } else if ((s.rest += dt) > 26) { s.p.addScaledVector(up, -dt * 0.4); if (s.rest > 32) { S[i] = S[S.length - 1]!; S.pop(); continue; } }
      c.crossVectors(s.X, s.Z);
      const p = this.anchor, m = s.mid;
      this.loose.put(s.v, s.p.x - p.x - c.x * m, s.p.y - p.y - c.y * m, s.p.z - p.z - c.z * m, xyz(s.X, X3), xyz(s.Z, Z3), s.tone, s.lo, s.hi, s.heat > 0.5 ? 0.6 : 0.2, 0.02, Math.max(0, s.lo - 3), s.hi + 3);
    }
  }

  /** Flames, embers and the column over it that the whole town can see. */
  private smoulder(q: Act, dt: number, age: number, cam: THREE.Vector3) {
    if (!q.fires.length || age > SITE) return;
    const far = a.copy(q.sheet.group.position).distanceTo(cam), hot = q.heat.value, thick = clamp(1.15 - age / 1500, 0.14, 1), late = q.t < q.len && q.w.how >= How.top ? smoothstep(q.w.how === How.top ? 2.5 : 5, q.w.how === How.top ? 6 : 10, q.t) : 1;
    // Coming upon one that has been burning for a while: its smoke is already up there.
    if (!q.smoked && q.t === Infinity) { q.smoked = true; for (let t = 24; t > 0; t -= 0.8) for (const f of q.fires) if (Math.random() < 0.5 * clamp(3 / q.fires.length, 0.3, 1)) this.column(q, f, thick, t); }
    q.smoked = true;
    if (!late || this.pall.room < 0.08) return;
    for (const f of q.fires) {
      const o = f.owed, share = clamp(3 / q.fires.length, 0.3, 1);
      o[0] += dt * 0.85 * (0.4 + 0.6 * thick) * share * late;
      if (o[0] > 1) { o[0]--; this.column(q, f, thick, 0); }
      if (far > 1800 || hot < 0.05) continue;
      o[1] += dt * 6.5 * (0.3 + 0.7 * hot) * late; o[2] += dt * 3 * hot * late;
      const s = f.size * (0.5 + 0.5 * hot);
      if (o[1] > 1) { o[1] %= 1; outOfBlock(q.o, this.city.layout.R, f.x + rnd(-0.6, 0.6) * s + f.n[0]! * 0.3, f.y + rnd(-0.1, 0.2) * s, f.z + rnd(-0.6, 0.6) * s + f.n[2]! * 0.3, e); this.pall.puff(a.set(e[0], e[1], e[2]), b.copy(a).normalize().multiplyScalar(s * 0.6), { kind: Puff.Flame, dur: rnd(0.7, 1.4), s0: s * rnd(0.5, 0.8), s1: s * rnd(0.8, 1.3), rgb: [1, 1, 1], drag: 0.3, wind: 0.2, lift: 1 }); }
      if (o[2] > 1) { o[2] %= 1; outOfBlock(q.o, this.city.layout.R, f.x, f.y + s, f.z, e); this.pall.puff(a.set(e[0], e[1], e[2]), b.copy(a).normalize().multiplyScalar(rnd(3, 8)).addScaledVector(c.randomDirection(), 2.5), { kind: Puff.Ember, dur: rnd(1.5, 4.5), s0: 0.05, s1: 0.025, rgb: [7, 2.2, 0.4], drag: 0.4, lift: 1.4, wind: 0.9 }); }
      if (Math.random() < dt * 1.6) { outOfBlock(q.o, this.city.layout.R, f.x + f.n[0]! * 2, f.y + 1, f.z + f.n[2]! * 2, e); this.pall.puff(a.set(e[0], e[1], e[2]), b.set(0, 0, 0), { kind: Puff.Glow, dur: 1.1, s0: s * 4.5, s1: s * 5, rgb: [0.5 * hot, 0.17 * hot, 0.035 * hot], wind: 0 }); }
    }
  }
  private column(q: Act, f: Fire, thick: number, age: number) {
    const s = f.size, k = rnd(0.8, 1.6) * lerp(2.6, 1, thick), hot = q.heat.value;
    outOfBlock(q.o, this.city.layout.R, f.x + rnd(-0.5, 0.5) * s, f.y + s * 0.7, f.z + rnd(-0.5, 0.5) * s, e);
    a.set(e[0], e[1], e[2]); b.copy(a).normalize().multiplyScalar(rnd(3.4, 5.6)).addScaledVector(c.randomDirection(), 0.8);
    this.pall.puff(a, b, { dur: rnd(22, 32), s0: s * rnd(0.5, 0.8), s1: 6 + s * rnd(3.2, 5), rgb: [SOOT[0] * k, SOOT[1] * k, SOOT[2] * k], alpha: 0.35 + 0.55 * thick, heat: hot * rnd(0.2, 0.75), drag: 0.16, lift: 0.75, wind: 1, age });
  }

  /** Two to four fire drones: they come down out of the sky, play water on it, and blink. */
  private crews(q: Act, dt: number, age: number, cam: THREE.Vector3) {
    if (this.war || age < 8 || a.copy(q.sheet.group.position).distanceTo(cam) > 1600 || !q.fires.length) return;
    if (!this.shards.length) { this.loose.group.position.copy(this.anchor.copy(q.sheet.group.position)); this.loose.group.updateMatrix(); }
    const n = clamp(Math.round(q.size / 9) + 1, 2, 4), T = this.clock, r = new Rng(q.w.s), in_ = smoothstep(8, 19, age), out = smoothstep(860, 900, age), { eu, ev, dir } = q.o;
    for (let i = 0; i < n; i++) {
      const f = q.fires[i % q.fires.length]!, wide = 11 + f.size * 1.6 + r.range(0, 7), base = f.n[1] ? r.next() * 6.28 : Math.atan2(f.n[2]!, f.n[0]!) + (i - (n - 1) / 2) * 0.7, an = base + Math.sin(T * 0.16 + i * 2) * 0.35, ph = r.next() * 9;
      const high = f.y + 5 + r.range(0, 7) + Math.sin(T * 0.9 + ph) * 0.5 + (1 - in_ + out) * 160, x = f.x + Math.cos(an) * (wide + (1 - in_ + out) * 220), z = f.z + Math.sin(an) * (wide + (1 - in_ + out) * 220);
      const tip = 0.05 * Math.sin(T * 1.3 + ph), fx = -Math.cos(an), fz = -Math.sin(an);
      // Nose to the fire: Z is forward, X to its side.
      const put = (sx: number, sy: number, sz: number, hx: number, hy: number, hz: number, tone: Tone, skin: Vol['skin'], sides = 4) => {
        const px = x + -fz * sx + fx * sz, pz = z + fx * sx + fz * sz, py = high + sy + sx * tip - hy;
        X3[0] = -fz; X3[1] = tip; X3[2] = fx; Z3[0] = fx; Z3[1] = 0; Z3[2] = fz;
        this.turned(q.o, X3); this.turned(q.o, Z3);
        // Which way is up comes from the cross of the two, so a flipped pair would hang upside down.
        const g = q.sheet.group.position, A = this.anchor;
        this.loose.put({ x: 0, z: 0, hx, hz, b: 0, t: hy * 2, n: sides, taper: skin === Skin.Lamp ? 0.7 : 0.86, skin, seed: 5 }, g.x - A.x + eu[0] * px + dir[0] * py + ev[0] * pz, g.y - A.y + eu[1] * px + dir[1] * py + ev[1] * pz, g.z - A.z + eu[2] * px + dir[2] * py + ev[2] * pz, X3, Z3, tone, 0, hy * 2, 0, 1);
      };
      const red: Tone = [0.42, 0.035, 0.02, 5], dark: Tone = [0.05, 0.05, 0.055, 5], blink = (T * 1.7 + ph) % 1;
      put(0, 0, 0, 0.95, 0.42, 1.7, red, Skin.Solid); put(0, 0.5, 0.35, 0.6, 0.2, 0.8, [0.62, 0.6, 0.56, 5], Skin.Solid); put(0, -0.5, 1.5, 0.16, 0.16, 0.7, dark, Skin.Metal);
      for (const s of [-1, 1]) for (const k of [-1, 1]) { put(s * 1.7, 0.25, k * 1.25, 0.75, 0.11, 0.75, dark, Skin.Metal, 8); put(s * 1.2, 0.2, k * 1.25, 0.5, 0.06, 0.1, dark, Skin.Metal); }
      put(-0.45, 0.78, 0.2, 0.17, 0.09, 0.17, [1, 0.06, 0.03, blink < 0.18 || (blink > 0.28 && blink < 0.42) ? 60 : 1], Skin.Lamp); put(0.45, 0.78, 0.2, 0.17, 0.09, 0.17, [0.05, 0.2, 1, blink > 0.5 && (blink < 0.68 || (blink > 0.78 && blink < 0.92)) ? 60 : 1], Skin.Lamp);
      put(0, -0.3, 1.75, 0.2, 0.1, 0.06, [1, 0.93, 0.8, 30], Skin.Lamp);
      if (in_ < 0.98 || out > 0 || dt <= 0 || q.heat.value < 0.03) continue;
      // Water: an arc that breaks up into spray.
      if (Math.random() < dt * 15) {
        const dx = f.x - x, dz = f.z - z, d = Math.hypot(dx, dz), v = 19, t = d / v, vy = (f.y - high) / t + 0.5 * 7 * t;
        this.puff(q, x + fx * 2.2, high - 0.4, z + fz * 2.2, (dx / d) * v + rnd(-0.6, 0.6), vy, (dz / d) * v + rnd(-0.6, 0.6), 0.13, rnd(0.8, 1.7), t * 1.2 + 0.2, [0.6, 0.64, 0.68], 0.3, 0, false, -7, 0.02);
        if (Math.random() < 0.16) this.puff(q, f.x + rnd(-1, 1) * f.size, f.y + 1, f.z + rnd(-1, 1) * f.size, rnd(-1, 1), rnd(2, 4), rnd(-1, 1), 1, f.size + rnd(3, 6), rnd(4, 8), [0.6, 0.6, 0.6], 0.24, 0, false, 0.8, 0.4);
      }
    }
  }

  /** Nearest fresh ruin, for those who stop to stare: planet axes, or null. */
  spectacle(p: THREE.Vector3, within: number, out: THREE.Vector3) {
    let far = within, hit = false;
    for (const q of this.acts.values()) {
      if (q.w.how === How.mark || q.r.phase || this.city.layout.now - q.w.t > 1100) continue;
      const h = q.r.heaps[0]; outOfBlock(q.o, this.city.layout.R, h?.x ?? q.w.x, 2, h?.z ?? q.w.z, e);
      const d = a.set(e[0], e[1], e[2]).distanceTo(p) - q.size * 0.6;
      if (d < far) { far = d; out.copy(a); hit = true; }
    }
    return hit ? Math.max(0, far) : -1;
  }
  dispose() {
    for (const q of [...this.acts.values()]) this.remove(q);
    this.loose.dispose();
    this.kit.dispose();
    this.body.group.remove(this.root);
    this.pall.dispose();
  }
}
const xyz = (v: THREE.Vector3, out: Vec3) => { out[0] = v.x; out[1] = v.y; out[2] = v.z; return out; };
const qq = new THREE.Quaternion(), eul = new THREE.Euler();
const spot = { x: 0, z: 0, nx: 0, nz: 0, i: 0 };
