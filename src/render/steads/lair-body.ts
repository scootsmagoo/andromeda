import * as THREE from 'three';
import { clamp, type Rgb } from '../../core/math';
import type { P3 } from '../life-mesh';
import { Clay } from '../life-plans/kit/clay';
import { Pose, Stance, type Bone } from '../life-plans/kit/pose';
import { BONES, boneTexture } from '../life-plans/kit/skin';
import { patchLit, type LitUniforms } from '../lit';
import type { World } from '../world';

/**
 * How a giant is drawn: flesh and bones as the animals of life-plans/kit have them, but one of it only, and with a hide that has to look as
 * well from under its chin as from the next hill. What has settled on it over the years comes from the world it lives on.
 */
type V3 = THREE.Vector3;
/** Colours and manners of a hide. */
export interface GiantHide {
  a: Rgb; b: Rgb; belly: Rgb; glow: Rgb; flush: Rgb;
  /** 0 blotched, 1 banded, 2 spotted, 3 netted, 4 ringed; markings this many metres across; how strong. */ pattern: number; wide: number; strong: number;
  /** 0 to 1 each: fur, scales, cracked like stone, wet. */ fur?: number; scale?: number; stone?: number; wet?: number;
  /** What lies on its back, and how much. */ cover: Rgb; lies: number; pupil?: number; seed: number;
}
export interface GiantShape { /** Metres to a body unit. */ size: number; /** How fine the flesh is, body units. */ cell: number; bones: Bone[]; build(c: Clay): void; hide: GiantHide; /** Metres at which the cheap one will do. */ lod?: number }

const PARS = /* glsl */ `
  uniform sampler2D uDetail; uniform vec3 uCB, uCC, uFlush, uGlowC, uOnC; uniform vec4 uPat, uKind; uniform float uTime, uSize, uPupil, uLies, uWeak, uFade;
  varying vec3 vOP, vON; varying vec4 vTi, vSu, vEy, vPo; varying vec3 vPN;
  vec4 skD(vec3 p, vec3 w) { return texture2D(uDetail, p.yz) * w.x + texture2D(uDetail, p.xz) * w.y + texture2D(uDetail, p.xy) * w.z; }
  float skH, skRough, skGlow, skRim, skThin, skWeak;
  vec3 bumpBy(vec3 n, float h) {
    vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx); float d = dot(dx, r1);
    vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2), q = abs(d) * n - g; float l = length(q); return l > 1e-12 ? q / l : n;
  }`;
const COLOR = /* glsl */ `
  {
    vec3 sN = vON / max(1e-4, length(vON)), sw = pow(abs(sN) + 1e-3, vec3(4.0)); sw /= sw.x + sw.y + sw.z;
    // Metres, on the body at rest, so that nothing swims about as it moves.
    float S = uPat.w * 37.0, up = sN.y; vec3 M = vOP * uSize + vec3(0.0, S, S * 1.7), P = M / uPat.y;
    vec4 a0 = skD(M / 37.0, sw), a1 = skD(M / 8.3, sw), a2 = skD(M / 1.9, sw), a3 = skD(M / 0.43, sw);
    float px = length(fwidth(M)), n1 = 1.0 - smoothstep(0.5, 2.5, px), n2 = 1.0 - smoothstep(0.12, 0.6, px), n3 = 1.0 - smoothstep(0.02, 0.12, px);
    float f = uPat.x, mark = 0.0; vec4 q1 = skD(P * 0.42 + 0.7, sw), q2 = skD(P * 1.7, sw);
    if (f < 0.5) mark = smoothstep(0.42, 0.66, q1.r * 0.7 + q2.r * 0.3) * 0.7;
    else if (f < 1.5) mark = smoothstep(-0.1, 0.22, sin((P.z + 0.3 * P.y + (q1.r - 0.5) * 0.3) * 6.5) + (q2.r - 0.5) * 0.7);
    else if (f < 2.5) mark = smoothstep(0.4, 0.3, skD(P * 0.36, sw).a + (q2.r - 0.5) * 0.2);
    else if (f < 3.5) mark = smoothstep(0.56, 0.47, skD(P * 0.21, sw).a + (q2.r - 0.5) * 0.16);
    else { float a = skD(P * 0.3, sw).a; mark = smoothstep(0.5, 0.42, a) * (1.0 - 0.75 * smoothstep(0.3, 0.2, a)); }
    float coat = clamp(vSu.x, 0.0, 1.0), stone = clamp(max(vEy.w, uKind.z * coat), 0.0, 1.0); mark *= uPat.z * coat;
    vec3 c = vTi.rgb; c = mix(c, mix(uCB, uFlush, vPo.z), mark); c = mix(c, uFlush, vPo.z * coat * 0.3);
    c = mix(c, uCC, (1.0 - smoothstep(-0.8, 0.05, up + (a1.r - 0.5) * 0.4)) * 0.75 * coat);
    // Folds, plates and grit at four sizes: what makes it large is that there is always something smaller on it.
    float plate = skD(M / 3.1, sw).a, plate2 = skD(M / 1.15 + 0.3, sw).a, crack = smoothstep(0.52, 0.3, plate), fine = smoothstep(0.55, 0.3, plate2);
    vec3 fp = vec3(M.x, M.y + M.z * 0.35, M.z * 0.12) * 0.9; float fur = skD(fp, sw).r, fur2 = skD(fp * 0.31 + 0.2, sw).r;
    float hide = 0.5 + 0.42 * a1.r + 0.3 * a2.r * n2 + 0.2 * a3.r * n3, scl = (0.56 + 0.42 * crack) * (0.7 + 0.35 * a2.r) + 0.14 * fine * n2, fu = 0.34 + 0.75 * fur2 + 0.6 * (fur - 0.5) * n2 + 0.2;
    float rock = (0.45 + 0.5 * a0.r + 0.3 * a1.r + 0.3 * a2.r * n2) * (0.72 + 0.34 * smoothstep(0.1, 0.45, abs(a1.g - 0.5) * 2.0 + a2.r * 0.3));
    c *= mix(mix(mix(hide, scl, uKind.y), fu, uKind.x), rock, stone);
    c *= mix(vec3(1.0), vec3(1.1, 0.99, 0.84), (a0.g - 0.35) * 0.9 * (1.0 - uKind.w * 0.5));
    skH = n1 * mix(mix(a1.r * 0.5 + a2.r * 0.11 * n2 + a3.r * 0.018 * n3, crack * 0.14 + a2.r * 0.07 * n2 + fine * 0.03 * n2, uKind.y), fur2 * 0.5 + fur * 0.16 * n2, uKind.x);
    skH = mix(skH, n1 * (a1.r * 1.1 + plate * 0.25 + a2.r * 0.22 * n2 + a3.r * 0.03 * n3), stone) * (1.0 - clamp(vSu.y, 0.0, 1.0) * 0.75);
    skRough = mix(mix(0.93, 0.16, clamp(vSu.y, 0.0, 1.0)), 0.34, uKind.w * coat); skRim = coat * uKind.x; skThin = vTi.a; c *= mix(0.34, 1.0, clamp(vSu.w, 0.0, 1.0));
    skGlow = max(vSu.z, 0.0); skWeak = smoothstep(0.1, 0.8, -vSu.z); // A glow below nothing is a soft place.
    if (skWeak > 0.0) { float v = 0.5 + 0.5 * sin(uTime * 3.0 + M.y * 0.6 + a1.r * 7.0); c = mix(c, uFlush * 0.6, 0.6 * uWeak); skWeak *= uWeak * (0.35 + 0.65 * v) * (0.4 + 0.9 * a2.r); }
    // Moss, snow, sand: whatever falls here and is not shaken off.
    float lie = smoothstep(0.98 - 0.55 * uLies, 1.25 - 0.5 * uLies, vPN.y * 0.8 + (a1.r - 0.5) * 0.9 + (a0.r - 0.5) * 0.6) * step(vEy.z, 0.5) * step(vSu.z, 0.1) * max(coat, stone) * smoothstep(0.2, 0.8, vSu.w);
    c = mix(c, uOnC * (0.62 + 0.5 * a2.r + 0.3 * a3.r * n3), lie * 0.94); skRough = mix(skRough, 0.96, lie); skH += lie * n1 * 0.25 * a2.r;
    if (vEy.z > 0.5) {
      vec2 e = vEy.xy; float r = length(e), t = uTime * 0.21 + uPat.w * 40.0, lid = max(smoothstep(0.975, 0.99, sin(t) * 0.5 + 0.5), vPo.x / 0.49), ang = r > 1e-3 ? atan(e.y, e.x) : 0.0, edge = lid * 1.16;
      vec3 iris = mix(vTi.rgb * 1.25, vTi.rgb * 0.22, smoothstep(0.36, 0.74, r)) * (0.6 + 0.4 * sin(ang * 43.0 + sin(ang * 7.0) * 3.0) * sin(r * 23.0 + ang * 3.0));
      float pu = uPupil < 0.5 ? r / 0.34 : uPupil < 1.5 ? max(abs(e.x) / 0.56, abs(e.y) / 0.17) : max(abs(e.x) / 0.13, abs(e.y) / 0.6);
      vec3 q = mix(iris, vec3(0.012, 0.009, 0.007), smoothstep(0.74, 0.84, r)); q = mix(q, vec3(0.002), smoothstep(1.06, 0.95, pu));
      float cover = max(smoothstep(0.56, 0.6, e.y + edge), smoothstep(-0.66, -0.7, e.y - edge * 0.5)); cover = max(cover, step(1.15, r));
      c = mix(q, uCB * 0.4 + vTi.rgb * 0.04 + 0.008 * a2.r, cover); skRough = mix(0.05, 0.8, cover); skH = cover * a2.r * 0.1; skGlow *= 1.0 - cover; skRim = 0.0;
    }
    diffuseColor.rgb = clamp(c, vec3(0.0025), vec3(0.95));
  }`;
const EMIT = /* glsl */ `
  {
    vec3 q = -vViewPosition - uPC, up = normalize(q); float mu = dot(up, uSunV), day = mix(1.0, 0.16, smoothstep(-0.05, 0.25, mu));
    totalEmissiveRadiance += diffuseColor.rgb * sunAt(-vViewPosition) * max(mu, 0.0) * 0.06 * (0.5 - 0.5 * dot(normal, up));
    totalEmissiveRadiance += mix(uGlowC, vTi.rgb, 0.55) * skGlow * vPo.y * day * 1.5 + uFlush * skWeak * mix(2.6, 1.3, step(0.5, day));
    float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
    totalEmissiveRadiance += skRim * rim * diffuseColor.rgb * (sunAt(-vViewPosition) * max(0.0, 0.35 + 0.65 * dot(normal, uSunV)) * 0.16 + skyAt(-vViewPosition, normal) * 0.4);
  }`;

function hideOf(h: GiantHide, size: number, lit: LitUniforms, detail: THREE.Texture, own: Record<string, THREE.IUniform>) {
  const c = (v: Rgb) => ({ value: new THREE.Color(...v) });
  return patchLit(new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), lit, {
    key: 'giant', uniforms: { ...own, uDetail: { value: detail }, uCB: c(h.b), uCC: c(h.belly), uFlush: c(h.flush), uGlowC: c(h.glow), uOnC: c(h.cover), uLies: { value: h.lies }, uSize: { value: size }, uPupil: { value: h.pupil ?? 0 }, uPat: { value: new THREE.Vector4(h.pattern, h.wide, h.strong, h.seed % 1) }, uKind: { value: new THREE.Vector4(h.fur ?? 0, h.scale ?? 0, h.stone ?? 0, h.wet ?? 0) } },
    vertPars: `${BONES}\nvarying vec3 vPN;`, vertNormal: 'vec3 rp = position; rig(rp, objectNormal); vPN = objectNormal;', vertBegin: 'transformed = rp;',
    fragPars: PARS, color: COLOR, normal: 'normal = bumpBy(normal, skH);', rough: 'roughnessFactor = skRough;', emissive: EMIT, thin: 'vec3(skThin)',
  });
}
/** Its shadow has to be in the same position as it is. */
function shadowOf(own: Record<string, THREE.IUniform>): THREE.Material {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, own); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${BONES}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 dn = normal; rig(transformed, dn);'); };
  m.customProgramCacheKey = () => 'giant-depth'; return m;
}

/** Part of it that can be hit, walked into, or both: a rod between two points of the body at rest. */
export interface Part { bone: number; a: P3; b: P3; /** Body units. */ r: number; /** What a shot there is worth: 0 glances off. */ soft: number; id?: string; /** Nothing to walk into. */ thin?: boolean }

const M = new THREE.Matrix4(), t = new THREE.Vector3();
export class GiantBody {
  readonly pose: Pose; readonly S = new Stance(); readonly root = new THREE.Group(); private tex: THREE.DataTexture; private near: THREE.InstancedMesh | null = null; private wide: THREE.InstancedMesh | null = null; private bin: { dispose(): void }[] = []; private mat: THREE.Material; private deep: THREE.Material;
  /** Where it stands and which way it faces: patch metres, y over the patch's middle, 0 along +z and a quarter turn along +x. */ readonly at = new THREE.Vector3(); yaw = 0;
  /** 0 to 1: how far shut its eyes are, how brightly it is lit, how flushed, and how its soft places show. */ lids = 0; glow = 1; flush = 0; readonly weak = { value: 0 };
  constructor(world: World, lit: LitUniforms, group: THREE.Object3D, readonly shape: GiantShape, time: THREE.IUniform) {
    this.pose = new Pose(shape.bones); this.S.s = shape.size; this.S.ph = shape.hide.seed % 1; this.tex = boneTexture(shape.bones.length, 1); const own = { uTime: time, uBones: { value: this.tex }, uWeak: this.weak };
    this.mat = hideOf(shape.hide, shape.size, lit, world.tex.detail, own); this.deep = shadowOf(own); group.add(this.root); this.bin.push(this.tex, this.mat, this.deep);
  }
  get size() { return this.shape.size; }
  /** Grows the cheap one, then the good one. `lean` machines do with a coarser one. */
  *grow(lean: boolean): Generator<void, void> {
    for (const far of [true, false]) {
      const c = new Clay(far, this.shape.hide.a); this.shape.build(c); yield; const g = yield* c.fire(this.shape.cell * (far ? 1.15 : lean ? 1.5 : 1)); g.setAttribute('aPose', new THREE.InstancedBufferAttribute(new Float32Array(4), 4).setUsage(THREE.DynamicDrawUsage));
      const m = new THREE.InstancedMesh(g, this.mat, 1); m.setMatrixAt(0, M.identity()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.deep; this.root.add(m); this.bin.push(g, m); if (far) this.wide = m; else this.near = m; yield;
    }
  }
  get there() { return !!this.wide; } get done() { return !!this.near; }
  get triangles() { return (this.near ?? this.wide)?.geometry.index?.count ?? 0; }
  /** Before posing: tells the stance where it is. The stance counts the other way round (see life-plans/kit/pose.ts), which stays in here. */
  stand(dt: number, time: number, ground: (x: number, z: number) => number, me: V3 | null) {
    const S = this.S, head = -this.yaw; S.dt = dt; S.t = time; S.spin = dt > 0 ? S.spin + (clamp((((head - S.head + Math.PI * 3) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) / dt, -3, 3) - S.spin) * Math.min(1, dt * 6) : S.spin;
    S.x = -this.at.x; S.z = this.at.z; S.y = this.at.y; S.head = head; if (!this.ground) { this.ground = ground; S.high = (x, z) => this.ground!(-x, z); } if (me) { S.px = -me.x - S.x; S.pz = me.z - S.z; S.pd = Math.hypot(S.px, S.pz); } S.tick++;
  }
  private ground: ((x: number, z: number) => number) | null = null;
  /** After posing: to the screen. */
  show(far: number) {
    (this.tex.image.data as Float32Array).set(this.pose.m); this.tex.needsUpdate = true; this.root.position.copy(this.at); this.root.rotation.set(0, this.yaw, 0); this.root.scale.setScalar(this.size); const close = !!this.near && far < (this.shape.lod ?? this.size * 26);
    if (this.near) this.near.visible = close; if (this.wide) this.wide.visible = !close; const m = close ? this.near : this.wide; if (m) { const a = m.geometry.getAttribute('aPose') as THREE.InstancedBufferAttribute; a.setXYZW(0, clamp(this.lids, 0, 1) * 0.49, /* `rig` rounds it to a row of the bones */ this.glow, this.flush, this.S.ph); a.needsUpdate = true; }
  }
  /** Where a point of the resting body is now, patch metres. */
  /** How high its skin stands over a place on its resting back, body units, or -1e9. Goes through all of it: once in a while only. */
  top(x: number, z: number, r: number, under: number): number { const g = (this.near ?? this.wide)?.geometry.getAttribute('position'); let y = -1e9; if (g) for (let i = 0; i < g.count; i++) { const q = g.getY(i); if (q > y && q < under && Math.abs(g.getX(i) - x) < r && Math.abs(g.getZ(i) - z) < r) y = q; } return y; }
  where(bone: number, p: P3, out: V3): V3 { this.pose.where(bone, p, out); return this.out(out); }
  /** From body axes to the patch's, in place, and back. */
  out(v: V3): V3 { const s = this.size, c = Math.cos(this.yaw), n = Math.sin(this.yaw), x = v.x * s, z = v.z * s; return v.set(this.at.x + x * c + z * n, this.at.y + v.y * s, this.at.z + z * c - x * n); }
  into(v: V3): V3 { const s = this.size, c = Math.cos(this.yaw), n = Math.sin(this.yaw), x = v.x - this.at.x, z = v.z - this.at.z; return v.set((x * c - z * n) / s, (v.y - this.at.y) / s, (x * n + z * c) / s); }
  /** A bone's own frame, patch metres: what was at `o` of the resting body is the middle of it. For ruins on its back, and for feet. */
  frame(bone: number, o: P3, out: THREE.Matrix4): THREE.Matrix4 {
    const m = this.pose.m, i = bone * 12, c = Math.cos(this.yaw), s = Math.sin(this.yaw), e = out.elements; this.where(bone, o, t);
    for (let k = 0; k < 3; k++) { const x = m[i + k]!, y = m[i + 4 + k]!, z = m[i + 8 + k]!; e[k * 4] = x * c + z * s; e[k * 4 + 1] = y; e[k * 4 + 2] = z * c - x * s; e[k * 4 + 3] = 0; } e[12] = t.x; e[13] = t.y; e[14] = t.z; e[15] = 1; return out;
  }
  dispose() { this.root.removeFromParent(); for (const b of this.bin) b.dispose(); }
}
