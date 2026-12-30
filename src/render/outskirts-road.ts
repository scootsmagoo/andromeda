import * as THREE from 'three';
import { clamp, lerp, type Rgb } from '../core/math';
import type { Leg } from '../universe/outskirts';
import type { SurfaceSample } from '../universe/terrain';
import { patchLit } from './lit';
import type { PlanetBody } from './planet';
import type { Seat } from './seat';
import { K, Kit } from './stationkit';

/** Roads across open country: a ribbon laid over the ground on a bank of its own dirt, on piers where the ground drops away, with a lit post every sixty metres. */

type V3 = THREE.Vector3;
/** Points between posts, and between piers. */
export const POSTS = 10, PIERS = 4;
/** Deeper than this under the deck and it stands on legs. */
export const HIGH = 3.2;
/** Width of the dirt beside it, given how high it is banked. */
export const bank = (fill: number) => 1.1 + clamp(fill, 0, HIGH) * 1.5;
export const POST_H = 1.35;
/** Whether the road is a bridge at a point: short dips do not count. */
export function spans(l: Leg): boolean[] { const up = l.deck.map((h, i) => h - l.bed[i]! > HIGH); return up.map((u, i) => u || (up[i - 1] ?? false) || (up[i + 1] ?? false)); }

export function roadMaterial(body: PlanetBody, detail: THREE.Texture, dim: { value: number }): THREE.MeshStandardMaterial {
  const m = patchLit(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide }), body.lit, {
    key: 'country-road', uniforms: { uDetail: { value: detail }, uNight: dim },
    vertPars: 'attribute vec4 aRoad; attribute vec4 aCol; attribute vec3 aTile; varying vec4 vRoad; varying vec4 vCol; varying vec3 vTile; varying vec3 vUpN;', vertBegin: 'vRoad = aRoad; vCol = aCol; vTile = aTile; vUpN = normal;',
    fragPars: 'uniform sampler2D uDetail; uniform float uNight; varying vec4 vRoad; varying vec4 vCol; varying vec3 vTile; varying vec3 vUpN; float gRo, gPool; float triR(float s, vec3 w) { return texture2D(uDetail, vTile.yz / s).r * w.x + texture2D(uDetail, vTile.xz / s).r * w.y + texture2D(uDetail, vTile.xy / s).r * w.z; }',
    // x metres across, y posts passed, z half its width, w kind: 0 dirt, 1 paved, 2 the side of a bridge.
    color: /* glsl */ `
      {
        float x = vRoad.x, hw = vRoad.z, s = vRoad.y * 60.0, ax = abs(x), kind = vRoad.w, vd = length(vViewPosition); vec2 q = vec2(x, s);
        float n0 = texture2D(uDetail, q / 1.3).r, n1 = texture2D(uDetail, q / 6.0).r, n2 = texture2D(uDetail, q / 37.0).r, fine = 1.0 - smoothstep(30.0, 160.0, vd);
        // Lighter and darker where the ground beside it is: the same patches, from the same picture (lit.ts).
        vec3 w = pow(abs(normalize(vUpN)), vec3(5.0)); w /= w.x + w.y + w.z; float h2 = triR(32.0, w), h3 = triR(256.0, w), h4 = triR(2048.0, w);
        vec3 soil = vCol.rgb * vCol.rgb * clamp(1.0 + (n1 - 0.5) * 0.5 * fine + (h2 - 0.5) * 0.55 + (h3 - 0.5) * 0.7 + (h4 - 0.5) * 0.6, 0.35, 1.7); soil = mix(soil, soil * vec3(1.12, 1.0, 0.84), clamp((h3 - 0.45) * 2.0, 0.0, 1.0)) * 0.9; float lum = dot(soil, vec3(0.3, 0.6, 0.1)); gRo = 0.95;
        if (kind > 1.5) { diffuseColor.rgb = vec3(0.17, 0.165, 0.155) * (0.7 + 0.6 * n1) * (0.8 + 0.4 * n0); }
        else {
          // Dirt: the ground it runs over, packed, dusty in the middle and pressed smooth where the wheels go.
          float wheel = exp(-pow((ax - hw * 0.44) / 0.42, 2.0)) * (0.65 + 0.35 * n2);
          vec3 dirt = mix(soil, vec3(lum) * vec3(1.06, 1.0, 0.9), 0.35) * (0.86 + 0.5 * (n1 - 0.5) + 0.3 * (n0 - 0.5) * fine); dirt = mix(dirt * 1.12, dirt * 0.68, wheel);
          vec3 tar = vec3(0.075, 0.077, 0.082) * (0.8 + 0.5 * n1 + 0.35 * (n0 - 0.5) * fine); tar = mix(tar, soil * 0.75, clamp(smoothstep(hw - 1.1, hw + 0.1, ax + (n1 - 0.5) * 1.5) + smoothstep(0.66, 0.8, n2 * 0.6 + n1 * 0.4) * 0.6 * (1.0 - wheel), 0.0, 1.0)); tar *= 1.0 - 0.22 * wheel;
          float dash = step(fract(s / 12.0), 0.42) * (1.0 - smoothstep(0.07, 0.1, ax)), edge = 1.0 - smoothstep(0.06, 0.09, abs(ax - hw + 0.55)), paint = max(dash, edge) * smoothstep(0.34, 0.52, n0 * 0.5 + n1 * 0.5 + 0.08) * (1.0 - smoothstep(140.0, 420.0, vd));
          tar = mix(tar, vec3(0.55, 0.5, 0.38), paint * 0.8);
          float on = kind > 0.5 ? 1.0 - smoothstep(hw - 0.15, hw + 0.35, ax + (n1 - 0.5) * 0.9) : 1.0 - smoothstep(hw - 0.7, hw + 0.7, ax + (n1 - 0.5) * 1.8);
          diffuseColor.rgb = mix(soil * (0.9 + 0.35 * (n1 - 0.5) + 0.3 * (n0 - 0.5) * fine), kind > 0.5 ? tar : dirt, on); gRo = mix(0.95, kind > 0.5 ? 0.82 - 0.2 * paint : 0.9, on);
          // Nobody could say where the bank ends and the country begins.
          if (ax > hw + 0.5 && vCol.a < n1 * 0.55 + n0 * 0.45 - 0.12) discard;
        }
        // What the post beside it throws on the ground after dark.
        float k = floor(vRoad.y + 0.5), along = (vRoad.y - k) * 60.0, side = mod(k, 2.0) < 0.5 ? 1.0 : -1.0, far = length(vec2(along, x - side * (hw + 0.7)));
        gPool = kind > 1.5 || kind < -0.5 ? 0.0 : uNight * (0.5 * exp(-far * far / 5.0) + 0.1 * exp(-far * far / 46.0));
      }`,
    rough: 'roughnessFactor = gRo;', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.7, 0.36) * gPool * 5.0;',
  });
  // The ground is drawn coarser the farther off it is, and would swallow the road. So the road is a hair nearer the eye than it looks: same pixels, less depth.
  const was = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (s, r) => { was(s, r); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ float d = length(mvPosition.xyz); gl_Position = projectionMatrix * vec4(mvPosition.xyz * (1.0 - clamp(d * 1.4e-5, 0.0004, 0.012)), 1.0); }'); };
  return m;
}

const p = new THREE.Vector3(), q = new THREE.Vector3();
/** Lays one stretch, some points at a time. Positions are from `leg.mid`, planet axes. */
export function* pave(l: Leg, body: PlanetBody): Generator<void, THREE.BufferGeometry> {
  const T = body.terrain!, R = body.def.radius, n = l.dir.length, hw = l.road.half, up = spans(l), paved = l.road.towns[1] ? 1 : 0, o: SurfaceSample = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 };
  const base = l.mid.clone().divideScalar(2048).floor().multiplyScalar(2048), tile: number[] = [], pos: number[] = [], nor: number[] = [], col: number[] = [], road: number[] = [], idx: number[] = [];
  const M = 9, vert = (at: V3, N: V3, c: Rgb, a: number, x: number, s: number, kind: number) => { pos.push(at.x - l.mid.x, at.y - l.mid.y, at.z - l.mid.z); tile.push(at.x - base.x, at.y - base.y, at.z - base.z); nor.push(N.x, N.y, N.z); col.push(Math.sqrt(clamp(c[0], 0, 1)), Math.sqrt(clamp(c[1], 0, 1)), Math.sqrt(clamp(c[2], 0, 1)), a); road.push(x, s, hw, kind); return pos.length / 3 - 1; };
  const spot = (i: number, x: number, h: number, out: V3) => out.copy(l.dir[i]!).multiplyScalar(R).addScaledVector(l.side[i]!, x).setLength(R + h), bedAt = (i: number, x: number) => { spot(i, x, 0, q).normalize(); return T.height(q.x, q.y, q.z); };
  const N = new THREE.Vector3(), rows: number[][] = [], edges: { l: number; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    if (i % 14 === 13) yield;
    const D = l.deck[i]!, gl = bedAt(i, -hw), gr = bedAt(i, hw), wl = up[i] ? 0.02 : bank(D - gl), wr = up[i] ? 0.02 : bank(D - gr), s = i / POSTS, xs = [-hw - wl, -hw - wl * 0.5, -hw, -hw * 0.45, 0, hw * 0.45, hw, hw + wr * 0.5, hw + wr], row: number[] = []; edges.push({ l: wl, r: wr });
    const slope = (l.deck[Math.min(n - 1, i + 1)]! - l.deck[Math.max(0, i - 1)]!) / (Math.max(1, Math.min(n - 1, i + 1) - Math.max(0, i - 1)) * 6), u = l.dir[i]!;
    T.surface(u.x, u.y, u.z, l.bed[i]!, 0.97, o); const c: Rgb = [o.r, o.g, o.b], keep = lerp(1, 0.92, o.snow); c[0] *= keep; c[1] *= keep; c[2] *= keep;
    for (let j = 0; j < M; j++) {
      const x = xs[j]!, out = j === 0 || j === M - 1, half = j === 1 || j === M - 2, w = x < 0 ? wl : wr, g = out || half ? bedAt(i, x) : 0;
      // A camber, a shoulder, and an outer edge that goes under the ground.
      const h = out ? (up[i] ? D - 0.1 : g - 0.12) : half ? (up[i] ? D - 0.02 : Math.max(lerp(D, g, 0.42), g + 0.03)) : D + (j === 4 ? 0.07 : Math.abs(x) < hw * 0.9 ? 0.05 : 0);
      N.copy(u).addScaledVector(l.on[i]!, -slope); if (!up[i]) N.addScaledVector(l.side[i]!, out || half ? Math.sign(x) * clamp((D - g) / Math.max(0.5, w), 0, 1) * 0.8 : x / hw * 0.03); N.normalize();
      row.push(vert(spot(i, x, h, p), N, c, out ? 0 : half ? 0.62 : 1, x, s, paved));
    }
    rows.push(row);
    if (i) for (let j = 0; j < M - 1; j++) { const a = rows[i - 1]![j]!, b = rows[i - 1]![j + 1]!, e = row[j + 1]!, d = row[j]!; idx.push(a, b, e, a, e, d); }
  }
  yield;
  // The side and underside of whatever is up on legs.
  for (let i = 1; i < n; i++) if (up[i] || up[i - 1]) for (const [x0, h0, x1, h1, sx, uy] of [[-hw, 0, -hw, -0.9, -1, 0], [hw, 0, hw, -0.9, 1, 0], [-hw, -0.9, hw, -0.9, 0, -1]] as const) {
    const v = [[i - 1, x0, h0], [i - 1, x1, h1], [i, x1, h1], [i, x0, h0]].map(([j, x, h]) => { N.copy(l.side[j!]!).multiplyScalar(sx).addScaledVector(l.dir[j!]!, uy); return vert(spot(j!, x!, l.deck[j!]! + h!, p), N, [0.2, 0.2, 0.2], 1, x! + h!, j! / POSTS, 2); });
    idx.push(v[0]!, v[1]!, v[2]!, v[0]!, v[2]!, v[3]!);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('aRoad', new THREE.Float32BufferAttribute(road, 4)); g.setAttribute('aTile', new THREE.Float32BufferAttribute(tile, 3)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), l.reach + hw + 8);
  return g;
}

export interface Post { pos: V3; /** Its lamp. */ top: V3; q: THREE.Quaternion }
/** Where the posts are, and the piers and rails of its bridges. */
export function furniture(l: Leg, R: number): { posts: Post[]; piers: { pos: V3; h: number; q: THREE.Quaternion }[]; rails: { pos: V3; q: THREE.Quaternion }[] } {
  const up = spans(l), out = { posts: [] as Post[], piers: [] as { pos: V3; h: number; q: THREE.Quaternion }[], rails: [] as { pos: V3; q: THREE.Quaternion }[] }, m = new THREE.Matrix4();
  l.dir.forEach((d, i) => {
    const quat = () => new THREE.Quaternion().setFromRotationMatrix(m.makeBasis(l.side[i]!, d, new THREE.Vector3().crossVectors(l.side[i]!, d))), at = (x: number, h: number) => new THREE.Vector3().copy(d).multiplyScalar(R).addScaledVector(l.side[i]!, x).setLength(R + l.deck[i]! + h), hw = l.road.half;
    if (i % POSTS === 0 && i < l.dir.length - 1) { const s = (i / POSTS) % 2 ? -1 : 1, x = s * (hw + (up[i] ? 0.02 : 0.7)), y = up[i] ? 0 : -0.35; out.posts.push({ pos: at(x, y), top: at(x, y + POST_H - 0.06), q: quat() }); }
    if (up[i]) { if (i % PIERS === 0 && l.deck[i]! - l.bed[i]! > 1.5) out.piers.push({ pos: at(0, -0.9), h: l.deck[i]! - l.bed[i]! + 1.5, q: quat() }); if (i < l.dir.length - 1) for (const s of [-1, 1]) out.rails.push({ pos: at(s * (hw - 0.12), 0), q: quat() }); }
  });
  return out;
}
export function postKit(): Kit { const k = new Kit(); k.mat([0.3, 0.29, 0.27], K.metal, 2).lathe([[0.09, -0.6], [0.09, 0.02], [0.055, 0.06], [0.05, POST_H - 0.18], [0.075, POST_H - 0.16], [0.075, POST_H - 0.13]], 7, { crease: 0.4 }); k.glow([1, 0.68, 0.32], 4.5).lathe([[0.062, POST_H - 0.13], [0.062, POST_H - 0.03]], 7); k.mat([0.12, 0.12, 0.12]).lathe([[0.08, POST_H - 0.03], [0.05, POST_H + 0.03], [0, POST_H + 0.04]], 7); return k; }
export function railKit(): Kit { const k = new Kit(); k.mat([0.26, 0.25, 0.24], K.metal, 3).box(0, -0.2, 0, 0.12, 1.15, 0.14, 0.02); k.box(0, 0.86, 0, 0.09, 0.08, 6.6); k.box(0, 0.46, 0, 0.05, 0.05, 6.6); return k; }
/** One metre high, to be stretched downwards. */
export function pierKit(half: number): Kit { const k = new Kit(); k.mat([0.2, 0.195, 0.185], K.wall, 5); for (const s of [-1, 1]) k.box(s * half * 0.55, -1, 0, 0.9, 1, 1.1, 0.02); k.box(0, -0.08, 0, half * 1.9, 0.08, 1.3); return k; }

/** Where people have walked and wheels have turned: strips of bare dirt through patch points, laid on the ground. `half` metres to each side; a ring closes itself. */
export function* trails(seat: Seat, body: PlanetBody, ground: (x: number, z: number) => number, list: readonly { way: readonly (readonly [number, number])[]; half: number }[]): Generator<void, THREE.BufferGeometry> {
  const T = body.terrain!, o: SurfaceSample = { r: 0, g: 0, b: 0, rock: 0, snow: 0, green: 0, lava: 0, urban: 0 }, pos: number[] = [], nor: number[] = [], col: number[] = [], road: number[] = [], tile: number[] = [], idx: number[] = [], base = seat.origin.clone().divideScalar(2048).floor().multiplyScalar(2048), N = new THREE.Vector3();
  for (const { way, half } of list) {
    const pts: [number, number][] = []; way.forEach((w, i) => { const v = way[i + 1]; if (!v) { pts.push([w[0], w[1]]); return; } const n = Math.max(1, Math.ceil(Math.hypot(v[0] - w[0], v[1] - w[1]) / 1.8)); for (let j = 0; j < n; j++) pts.push([lerp(w[0], v[0], j / n), lerp(w[1], v[1], j / n)]); });
    const last = pts.length - 1; let was = -1;
    for (let i = 0; i <= last; i++) {
      if (i % 10 === 9) yield; const [x, z] = pts[i]!, a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(last, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, sx = (b[1] - a[1]) / l, sz = -(b[0] - a[0]) / l, hw = half * (0.88 + 0.16 * Math.sin(i * 0.9) + 0.1 * Math.sin(i * 0.37 + 1)), first = pos.length / 3; seat.global(x, ground(x, z), z, p).normalize(); T.surface(p.x, p.y, p.z, seat.h + ground(x, z), 0.97, o);
      for (let j = 0; j < 5; j++) { const t = (j / 2 - 1) * (hw + 0.8), gx = x + sx * t, gz = z + sz * t; seat.global(gx, ground(gx, gz) + (j === 0 || j === 4 ? 0.01 : 0.035), gz, p); N.set((ground(gx - 0.6, gz) - ground(gx + 0.6, gz)) / 1.2, 1, (ground(gx, gz - 0.6) - ground(gx, gz + 0.6)) / 1.2).normalize(); seat.dirGlobal(N, q); pos.push(p.x - seat.origin.x, p.y - seat.origin.y, p.z - seat.origin.z); tile.push(p.x - base.x, p.y - base.y, p.z - base.z); nor.push(q.x, q.y, q.z); col.push(Math.sqrt(clamp(o.r, 0, 1)), Math.sqrt(clamp(o.g, 0, 1)), Math.sqrt(clamp(o.b, 0, 1)), j === 0 || j === 4 ? 0 : 0.8); road.push(t, i * 0.03, hw, -1); }
      if (was >= 0) for (let j = 0; j < 4; j++) idx.push(was + j, was + j + 1, first + j + 1, was + j, first + j + 1, first + j); was = first;
    }
  }
  const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', pos, 3], ['normal', nor, 3], ['aCol', col, 4], ['aRoad', road, 4], ['aTile', tile, 3]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
