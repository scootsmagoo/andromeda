import * as THREE from 'three';
import { TAU } from '../core/math';
import { Rng } from '../core/rng';
import { BRIDGE, DAY, GATE, HALL, LOCK, MAP, NAVE, SLAB, SLABS, SLITS, STAGE } from './archive-plan';

/** Stone, brass, drawers and still water. The rooms are regular, so every lamp is worked out where it falls instead of being stored. */

/** Surface kinds, packed where the building kit keeps its own. */
export const A = { stone: 0, cabinet: 1, brass: 2, lamp: 3, floor: 4, script: 5, plain: 6, dome: 7, day: 8, water: 9, slab: 10, desk: 11 } as const;

export interface Uniforms { [k: string]: THREE.IUniform }
export const FREE = 14;
/** Height of the lamp over each slab. */
export const LEAF_LAMP = 5.6;
/** What every material and effect of the place shares. */
export function archiveUniforms(detail: THREE.Texture, ember: THREE.Color): Uniforms {
  return {
    uDetail: { value: detail }, uScript: { value: null }, uTime: { value: 0 }, uEyeD: { value: new THREE.Vector3() },
    /** The light as it comes on along the way in, and as it goes out again, in metres walked. */
    uFront: { value: 0 }, uOut: { value: -50 }, uWarm: { value: 0 }, uDay: { value: 1 }, uGain: { value: 1 },
    uEmber: { value: ember }, uLampC: { value: new THREE.Color(1, 0.64, 0.33).lerp(ember, 0.22) },
    uMapC: { value: new THREE.Color() }, uLeaf: { value: SLABS.map(() => 0) }, uLeafP: { value: SLABS.map(([x, z]) => new THREE.Vector3(x, LEAF_LAMP, z + 1.5)) },
    /** Loose lamps: place and reach, colour. */
    uFree: { value: Array.from({ length: FREE }, () => new THREE.Vector4(0, -999, 0, 1)) }, uFreeC: { value: Array.from({ length: FREE }, () => new THREE.Vector3()) },
    /** Feet of whoever is here, for the dark under them. */
    uFeet: { value: new THREE.Vector4(0, -999, 0, 0) },
  };
}

const f1 = (v: number) => v.toFixed(3);
/** Lamps in the order they are met. `keyAt` in archive-plan.ts is the same sum. */
export const LAMP_GLSL = /* glsl */ `
  uniform float uFront, uOut, uTime, uGain;
  float keyAt(vec3 p) {
    float dz = p.z + ${f1(-HALL.z)};
    if (p.z > -39.0 || (abs(p.x) < 6.0 && abs(p.y) < 4.0 && dz > 30.0)) return 104.0 - p.z + max(p.y - 4.0, 0.0) * 0.5;
    return 142.0 + abs(atan(p.x, dz)) / 3.14159265 * 46.0 + abs(p.y - 2.0) * 0.25;
  }
  /** A wick catches, wavers and steadies. */
  float lampOn(float key) {
    float a = clamp((uFront - key) * 0.22, 0.0, 1.0), b = 1.0 - smoothstep(0.0, 1.2, uOut - key);
    float w = 1.0 + 0.9 * (1.0 - a) * sin(uTime * 23.0 + key * 7.0) * step(0.001, a);
    return a * a * (3.0 - 2.0 * a) * w * b * (0.96 + 0.04 * sin(uTime * 2.3 + key * 3.1));
  }
  /** How strongly polished stone gives back what stands on it. */
  float mirrorF(float c) { return 0.07 + 0.62 * pow(1.0 - clamp(c, 0.0, 1.0), 3.2); }
`;

const VERT = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 aCol, aL; varying vec2 vM; varying vec4 vCol, vLt; varying vec3 vP, vN;
  void main() {
    vM = uv; vCol = aCol; vLt = aL; vP = position; vN = normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const FRAG = /* glsl */ `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform sampler2D uDetail, uScript; uniform float uWarm, uDay; uniform vec3 uEmber, uLampC, uMapC, uEyeA; uniform float uLeaf[5]; uniform vec3 uLeafP[5]; uniform vec4 uFree[${FREE}]; uniform vec3 uFreeC[${FREE}]; uniform vec4 uFeet;
  varying vec2 vM; varying vec4 vCol, vLt; varying vec3 vP, vN;
  ${LAMP_GLSL}
  const vec3 DAY = vec3(${DAY.map(f1).join(', ')});
  float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float line(float d, float w, float px) { return (1.0 - smoothstep(w, w + px * 1.2, d)) * min(1.0, w * 2.6 / px); }

  vec3 alb, tilt, emit; float rough, metal, ao;

  /** Joint, brightness and lean of dressed blocks. */
  vec3 ashlar(vec2 p, vec2 size, float sd, float px) {
    float row = floor(p.y / size.y), x = p.x / size.x + h21(vec2(row, sd * 91.0)) * 5.0, c = floor(x);
    vec2 f = vec2(fract(x), fract(p.y / size.y)), d2 = min(f, 1.0 - f) * size; float d = min(d2.x, d2.y);
    return vec3(line(d, 0.006, px), h21(vec2(c, row + sd * 57.0)), h21(vec2(row + 9.0, c)) - 0.5);
  }
  void brass(float wear) { alb = vec3(0.62, 0.40, 0.17) * (0.62 + 0.5 * wear); metal = 1.0; rough = 0.34 + 0.22 * (1.0 - wear); }

  /** One panel of the archive. Which kind of case it is depends on its seed. */
  void cabinet(vec2 p, float sd, float px, vec4 g) {
    float kind = h21(vec2(sd * 371.0, 3.0)), n = g.r;
    vec2 size = kind < 0.56 ? vec2(0.8, 0.44) : kind < 0.86 ? vec2(1.6, 0.22) : vec2(0.32, 0.293);
    vec2 q = p / size, id = floor(q), f = (fract(q) - 0.5) * size; float a = h21(id + sd * 113.0), b = h21(id.yx * 1.7 + sd * 31.0);
    vec2 e = size * 0.5 - abs(f); float d = min(e.x, e.y), fine = 1.0 - smoothstep(0.02, 0.09, px);
    // Old wood, nearly black, rubbed brown where hands have been.
    vec3 wood = mix(vec3(0.030, 0.019, 0.012), vec3(0.078, 0.044, 0.022), 0.25 + 0.5 * a * n + 0.25 * b) ;
    alb = wood * (0.7 + 0.6 * texture2D(uDetail, vec2(p.x * 0.35 + a, p.y * 3.1)).r); rough = 0.5; metal = 0.0;
    if (kind < 0.86) {
      float gap = line(d, 0.009, px);
      vec2 bev = -sign(f) * step(e, vec2(0.036)) * step(vec2(0.009), e) * step(e, e.yx + 0.0);
      tilt.xy += -bev * 0.55 * fine;
      // One in forty was never pushed quite shut.
      float ajar = step(0.975, b); alb *= 1.0 + ajar * 0.9; ao *= 1.0 - 0.86 * gap;
      ao *= 1.0 - ajar * 0.7 * smoothstep(0.09, 0.0, f.y + size.y * 0.5);
      float two = step(1.0, size.x), px2 = max(px, 0.003);
      vec2 h = vec2(two > 0.5 ? abs(f.x) - 0.42 : f.x, f.y + (two > 0.5 ? 0.0 : 0.07)), l = vec2(f.x, f.y - (two > 0.5 ? 0.0 : 0.085));
      // A cup handle and a card in a brass frame.
      float R = length(h * vec2(1.0, h.y > 0.0 ? 1.6 : 1.0)), cup = 1.0 - smoothstep(0.044, 0.044 + px2, R);
      vec2 lh = vec2(0.085, two > 0.5 ? 0.03 : 0.036) - abs(l); float ld = min(lh.x, lh.y), frame = smoothstep(-px2, 0.0, ld), card = smoothstep(0.007, 0.007 + px2, ld);
      float cover = min(1.0, 0.045 / px);
      if (cup > 0.0 || frame > 0.0) { vec3 was = alb; float m = max(cup, frame * (1.0 - card)) * cover; brass(0.5 + 0.5 * a); alb = mix(was, alb, m); metal = m; rough = mix(0.5, rough, m); tilt.xy += cup * h * 14.0 * fine; }
      float ink = step(0.42, h21(floor(l * vec2(170.0, 60.0)) + id)) * step(abs(fract(l.y * 60.0) - 0.5), 0.3) * step(ld, 0.03) * step(0.012, ld) * (1.0 - smoothstep(0.002, 0.008, px));
      alb = mix(alb, vec3(0.42, 0.34, 0.22) * (0.6 + 0.5 * b) * (1.0 - 0.75 * ink), card * cover); metal *= 1.0 - card * cover;
      ao *= 1.0 - 0.5 * smoothstep(0.03, 0.0, abs(length(h + vec2(0.0, 0.02)) - 0.05)) * fine * (1.0 - cup);
    } else {
      // Pigeonholes, with the ends of rolled charts in most of them.
      vec2 c = f + vec2(a - 0.5, b - 0.5) * 0.05 + vec2(0.0, 0.035); float R = 0.075 + 0.045 * b, r = length(c), roll = (1.0 - smoothstep(R, R + max(px, 0.004), r)) * step(0.16, a);
      float board = line(d, 0.014, px); ao *= mix(mix(0.10 + 0.25 * smoothstep(0.0, 0.14, d), 1.0, board), 0.85, roll);
      float wind = 0.62 + 0.38 * sin(r * 520.0 + atan(c.y, c.x)); wind = mix(0.7, wind, 1.0 - smoothstep(0.002, 0.007, px));
      alb = mix(alb, mix(vec3(0.44, 0.34, 0.2), vec3(0.27, 0.2, 0.13), h21(id + 7.0)) * wind, roll * min(1.0, 0.2 / px)); rough = mix(rough, 0.9, roll);
      tilt.xy += roll * c * 2.5 * fine;
    }
    // Hum lamps: a few cases are still listening.
    float on = step(0.988, h21(id * 1.31 + sd * 17.0)), rr = max(0.011, px * 0.75), hd = length(f - vec2(size.x * 0.5 - 0.07, 0.0));
    emit += uEmber * on * (1.0 - smoothstep(rr * 0.6, rr * 1.2, hd)) * min(1.0, 0.0005 / (rr * rr) + 0.12) * 11.0 * lampOn(keyAt(vP) + 6.0 * h21(id));
  }

  /** Diffuse and shine from one small lamp. */
  vec3 glow(vec3 L, vec3 n, vec3 v, float soft) {
    float r2 = dot(L, L); vec3 l = L * inversesqrt(r2); float nl = max((dot(n, l) + 0.12) / 1.12, 0.0), at = 1.0 / (soft + r2);
    vec3 h = normalize(l + v); float a = rough * rough, a2 = a * a + 0.004, nh = max(dot(n, h), 0.0), D = a2 / (3.14159 * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
    vec3 F = mix(vec3(0.04), alb, metal); F += (1.0 - F) * pow(1.0 - max(dot(h, v), 0.0), 5.0) * (1.0 - rough);
    return (alb * (1.0 - metal) * 0.3183 + F * min(D, 40.0) * 0.25) * nl * at;
  }
  /** Lamps on the piers of the stacks. */
  vec3 stacks(vec3 p, vec3 n, vec3 v) {
    vec3 sum = vec3(0.0); float k0 = floor((${f1(NAVE.z1)} - p.z) / 8.0 + 0.5), t0 = clamp(floor((p.y - 2.4) / 10.0 + 0.5), 1.0, 5.0);
    for (int j = -1; j <= 1; j++) {
      float k = clamp(k0 + float(j), 1.0, 12.0); if (k != k0 + float(j)) continue;
      float z = ${f1(NAVE.z1)} - 8.0 * k;
      for (int s = 0; s < 4; s++) {
        float sx = (s & 1) == 0 ? 5.82 : -5.82; bool low = s < 2; vec3 q = vec3(sx, low ? 3.45 : t0 * 10.0 + 2.4, z);
        vec3 L = q - p; float on = lampOn(keyAt(q)); if (on < 0.002 || dot(L, L) > 420.0) continue;
        float sh = 1.0, side = p.x * sign(sx);
        // Its own pier keeps it off the drawers just behind.
        if (side > 6.45) { float t = 0.6 / max(side - 5.82, 0.61); sh = smoothstep(0.62, 1.05, abs(p.z - z) * t); }
        // Galleries: light goes up past their edge, not through.
        float g0 = floor(q.y / 10.0), g1 = floor(p.y / 10.0 + 0.004 * n.y);
        if (g0 != g1) { float yy = max(g0, g1) * 10.0, t = (yy - q.y) / (p.y - q.y), xc = abs(mix(q.x, p.x, clamp(t, 0.0, 1.0))); sh *= 1.0 - smoothstep(5.98, 6.18, xc); }
        sum += glow(L, n, v, 0.35) * on * sh * (low ? 74.0 : 46.0);
      }
    }
    return sum * uLampC;
  }
  /** Galleries round the hall: one lamp on each rib, far away, so only their pools are drawn. */
  vec3 rings(vec3 p, vec3 n) {
    float th = atan(p.x, p.z + ${f1(-HALL.z)}), w = 6.2831853 / 48.0, a = (floor(th / w) + 0.5) * w, t = clamp(floor((p.y + 37.6) / 8.0 + 0.5), 0.0, 7.0), y = -37.6 + 8.0 * t;
    float ds = (th - a) * ${f1(HALL.r)}, dy = p.y - y, on = lampOn(keyAt(vec3(sin(a) * 80.0, y, ${f1(HALL.z)} + cos(a) * 80.0)));
    return uLampC * alb * on * 5.0 / pow(1.2 + ds * ds + dy * dy, 1.1);
  }
  float slitAt(float z) { ${SLITS.map((b) => `if (abs(z - ${f1(NAVE.z1 - 8 * b - 4)}) < 2.0) return z - ${f1(NAVE.z1 - 8 * b - 4)};`).join(' ')} return 9.0; }

  void main() {
    #include <logdepthbuf_fragment>
    float kind = floor(vCol.a * 255.0 + 0.5), sd = floor(vLt.a * 255.0 + 0.5) / 255.0; vec3 p = vP, n = normalize(vN), v = uEyeA - p; float dist = length(v); v /= dist;
    vec2 m = vM, fw = fwidth(m); float px = max(max(fw.x, fw.y), 1e-4);
    vec3 base = vCol.rgb * vCol.rgb; alb = base; tilt = vec3(0.0); emit = vec3(0.0); rough = 0.62; metal = 0.0; ao = 1.0;
    vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
    #define TRI(s) (texture2D(uDetail, p.zy * s) * w.x + texture2D(uDetail, p.xz * s) * w.y + texture2D(uDetail, p.xy * s) * w.z)
    vec4 g1 = TRI(0.07), g2 = TRI(0.41), g3 = TRI(2.3); float grain = g1.r * 0.45 + g2.r * 0.35 + g3.r * 0.2, near = 1.0 - smoothstep(0.004, 0.03, px), midd = 1.0 - smoothstep(0.03, 0.2, px);
    float alpha = 1.0;
    if (kind == ${f1(A.lamp)}) { emit = vLt.rgb * vLt.rgb * 40.0 * (sd > 0.5 ? 1.0 : lampOn(keyAt(p))) * uLampC; alb = vec3(0.02); }
    else if (kind == ${f1(A.day)}) { emit = vec3(0.82, 0.92, 1.0) * 9.0 * uDay; alb = vec3(0.0); }
    else if (kind == ${f1(A.cabinet)}) cabinet(m, sd, px, g2);
    else if (kind == ${f1(A.brass)}) { brass(grain); tilt.xy += (g3.gb - 0.5) * 0.25 * near; }
    else if (kind == ${f1(A.plain)}) { alb = base * (0.8 + 0.4 * grain); rough = 0.75 - sd * 0.6; }
    else if (kind == ${f1(A.desk)}) { alb = base * (0.6 + 0.8 * texture2D(uDetail, vec2(m.x * 0.3, m.y * 2.7)).r); rough = 0.4; }
    else if (kind == ${f1(A.dome)}) {
      // The sky they started from, set in brass: meridians, and a stud for every star they were sure of.
      alb = vec3(0.012, 0.014, 0.02) * (0.6 + 0.8 * grain); vec3 q = vec3(p.x, p.y - ${f1(HALL.high)}, p.z - (${f1(HALL.z)})); float el = atan(q.y, length(q.xz)) * 57.29578, az = atan(q.x, q.z) * 57.29578;
      float r0 = length(q.xz), ca = max(r0 * 0.01745, 0.01), pa = fwidth(el) * 1.47, le = line(abs(fract(el / 15.0 + 0.5) - 0.5) * 15.0 * 1.47, 0.07, pa), la = line(abs(fract(az / 15.0 + 0.5) - 0.5) * 15.0 * ca, 0.07, pa) * step(el, 75.0);
      float tick = line(abs(fract(az + 0.5) - 0.5) * ca, 0.04, pa) * step(abs(fract(el / 15.0 + 0.5) - 0.5) * 15.0, 0.5);
      float mk = max(max(le, la), tick) * 0.8; 
      vec2 c = vec2(az * ca, el * 1.47); vec3 st = vec3(0.0);
      for (int i = 0; i < 2; i++) { float s = i == 0 ? 2.2 : 5.5; vec2 cc = vec2(az * cos(floor(el * 1.47 / s) * s / 1.47 * 0.01745) * 1.466, el * 1.47) / s, id = floor(cc); float a = h21(id + float(i) * 71.0), b = h21(id.yx + 3.0); vec2 o = (vec2(b, fract(b * 57.0)) - 0.5) * 0.7; float R = (0.05 + 0.10 * a * a) * (i == 0 ? 1.0 : 2.2), rr = max(R, pa * 0.7); st += step(a, 0.55) * (1.0 - smoothstep(rr * 0.5, rr, length(fract(cc) - 0.5 - o) * s)) * min(1.0, R * R / (rr * rr) + 0.15); }
      emit += dot(uMapC, vec3(0.33)) * (vec3(1.0, 0.62, 0.28) * 0.000022 * mk + vec3(1.0, 0.82, 0.55) * 0.00022 * st.x) ; alb = mix(alb, vec3(0.3, 0.2, 0.09), mk);
    }
    else if (kind == ${f1(A.script)} || kind == ${f1(A.slab)}) {
      vec4 s = texture2D(uScript, m); float on = kind == ${f1(A.slab)} ? uLeaf[int(sd * 5.0)] : lampOn(keyAt(p) + 5.0) * 0.35;
      alb = mix(vec3(0.026, 0.028, 0.032), vec3(0.055, 0.056, 0.058), grain) * (1.0 - 0.6 * s.r); rough = 0.34 + 0.3 * grain; tilt.xy += (texture2D(uScript, m + vec2(0.0015, 0.0)).g - texture2D(uScript, m - vec2(0.0015, 0.0)).g) * vec2(-1.6, 0.0) + vec2(0.0, -1.6) * (texture2D(uScript, m + vec2(0.0, 0.0015)).g - texture2D(uScript, m - vec2(0.0, 0.0015)).g);
      emit += uLampC * (s.r * 0.8 + s.g * 0.05) * on; tilt.xy += (g3.gb - 0.5) * 0.2 * near;
    }
    else if (kind == ${f1(A.floor)}) {
      vec3 a = ashlar(m + vec2(0.9, 0.0), vec2(1.8, 2.0), 0.3, px); float q = fract((${f1(NAVE.z1)} - p.z) / 8.0 + 0.5) * 8.0 - 4.0;
      alb = mix(vec3(0.020, 0.022, 0.026), vec3(0.046, 0.046, 0.050), grain) * (0.8 + 0.4 * a.y) * (1.0 - 0.6 * a.x); rough = 0.22 + 0.25 * g2.r; tilt.xy += (g2.gb - 0.5) * 0.02;
      // Brass let into the stone: a meridian to follow, and a mark at every pier.
      float ln = 0.0; if (p.z < ${f1(NAVE.z1 - 0.6)} && p.z > ${f1(NAVE.z0)}) { ln = max(line(abs(abs(p.x) - 1.3), 0.018, px), line(abs(q), 0.018, px) * step(1.3, abs(p.x))); float R = length(vec2(p.x, q)); ln = max(ln * step(0.9, R), max(line(abs(R - 0.9), 0.02, px), max(line(abs(R - 0.72), 0.01, px), line(abs(R - 0.2), 0.012, px)))); float th = atan(p.x, q); ln = max(ln, line(abs(fract(th * 1.2732 + 0.5) - 0.5) * R / 1.2732, 0.008, px) * step(R, 0.72) * step(0.2, R)); }
      else { float R = length(vec2(p.x, p.z - ${f1(STAGE.z)})); if (p.z < ${f1(STAGE.z + STAGE.r)}) { ln = max(line(abs(R - 3.9), 0.02, px), line(abs(R - 3.7), 0.01, px)); float th = atan(p.x, p.z - ${f1(STAGE.z)}); ln = max(ln, line(abs(fract(th * 11.459 + 0.5) - 0.5) * R / 11.459, 0.007, px) * step(3.7, R) * step(R, 3.9)); } ln = max(ln, line(abs(p.x), 0.02, px) * step(p.z, ${f1(LOCK.z0)})); }
      if (ln > 0.0) { vec3 was = alb; float r0 = rough; brass(0.7); alb = mix(was, alb * 0.75, ln); metal = ln; rough = mix(r0, 0.3, ln); }
      alpha = p.z > ${f1(GATE.z0 - 0.4)} && uEyeA.z > ${f1(GATE.z0)} ? 1.0 - mirrorF(dot(n, v)) * (0.75 + 0.35 * a.y) * (1.0 - 0.5 * a.x) : 1.0;
      // Dark under whoever is standing here.
      vec2 ft = p.xz - uFeet.xz; ao *= 1.0 - uFeet.w * 0.75 * exp(-dot(ft, ft) * 9.0) * step(abs(p.y - uFeet.y), 1.2) * clamp(1.0 - (uFeet.y - p.y) * 0.8, 0.0, 1.0);
      if (p.z < ${f1(NAVE.z1)} && p.z > ${f1(NAVE.z0)}) ao *= 0.45 + 0.55 * smoothstep(0.0, 0.9, 7.4 - abs(p.x));
    }
    else if (kind == ${f1(A.water)}) { alb = vec3(0.001); alpha = 1.0 - (0.34 + 0.5 * pow(1.0 - max(dot(n, v), 0.0), 3.0)); rough = 0.1; }
    else {
      vec3 a = ashlar(m, vec2(1.5, 0.76), sd, px); vec3 c = mix(vec3(0.030, 0.032, 0.036), vec3(0.092, 0.088, 0.084), grain) * (0.86 + 0.28 * a.y * midd);
      alb = c * (base.r > 0.0 ? base * 4.0 : vec3(1.0)) * (1.0 - 0.55 * a.x); tilt.x += a.z * 0.05 * midd; tilt.xy += (g2.gb - 0.5) * 0.35 * midd + (g3.gb - 0.5) * 0.5 * near; rough = 0.5 + 0.3 * g2.r;
    }
    vec3 T = abs(n.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), n)), B = cross(n, T); vec3 N = normalize(n + T * tilt.x + B * tilt.y); if (dot(N, v) < 0.02) N = normalize(N + v * (0.03 - dot(N, v)));

    vec3 c = vec3(0.0); bool nave = p.z > ${f1(GATE.z0 - 0.6)};
    if (kind != ${f1(A.lamp)} && kind != ${f1(A.day)} && kind != ${f1(A.water)}) {
      float deep = smoothstep(6.4, 7.4, abs(p.x)) * step(abs(n.x), 0.5);
      if (nave && p.z < ${f1(NAVE.z1 + 0.4)}) {
        ao *= 1.0 - 0.45 * deep; if (abs(p.x) > 6.6 && abs(n.x) > 0.5) { float zz = abs(fract((${f1(NAVE.z1)} - p.z) / 8.0 + 0.5) - 0.5) * 8.0 - 0.8; ao *= 0.5 + 0.5 * smoothstep(0.0, 0.7, zz); float yy = fract(p.y / 10.0) * 10.0; ao *= 0.35 + 0.65 * smoothstep(9.9, 8.6, yy); }
        ao *= 0.6 + 0.4 * smoothstep(0.0, 0.5, p.y + n.y);
        c += stacks(p, N, v);
        // Daylight from the slits: the shape of the window, thrown down the wall and across the floor.
        float t = (7.0 - p.x) / DAY.x; vec3 q = p + DAY * t; float sl = slitAt(q.z), s = 0.02 + 0.004 * t;
        float d = smoothstep(0.42 + s, 0.42 - s, abs(sl)) * smoothstep(43.8 - s, 43.8 + s, q.y) * smoothstep(48.8 + s, 48.8 - s, q.y) * step(p.x, 6.95);
        c += alb * vec3(0.8, 0.91, 1.0) * max(dot(N, DAY), 0.0) * d * 3.4 * uDay * (1.0 - metal);
      }
      if (nave) {
        // What comes in at the great door.
        vec3 L = vec3(clamp(p.x, -3.5, 3.5), clamp(p.y, 3.0, 14.0), -33.0) - p; float k = p.z > -33.0 ? max(1.0 - 0.4 * abs(L.x) / 12.0, 0.0) : 1.0; float cs = clamp(-L.z / length(L), 0.0, 1.0);
        if (p.z < -33.0) { L = vec3(0.0, ${f1(MAP.y)}, ${f1(MAP.z)}) - p; cs = 1.0; }
        c += glow(L, N, v, p.z < -33.0 ? 400.0 : 30.0) * uMapC * k * cs * (p.z < -33.0 ? 1.0 : 0.05) * (p.z > ${f1(NAVE.z1)} ? step(abs(p.x), 1.49) : 1.0) * 1.0;
      } else {
        // The Map lights the hall: a broad soft source, brightest face on.
        vec3 C = vec3(0.0, ${f1(MAP.y)}, ${f1(MAP.z)}), L = C - p, a = vec3(0.0, ${f1(Math.cos(MAP.lean))}, ${f1(Math.sin(MAP.lean))}); float r2 = dot(L, L), f = 0.35 + 0.65 * abs(dot(L, a)) / sqrt(r2);
        c += (alb * 0.3183 * (1.0 - metal) + alb * metal * 0.35) * max(dot(N, L) / sqrt(r2) + 0.35, 0.0) / 1.35 * uMapC * f / (500.0 + r2);
        // A gleam along polished edges and the bridge.
        vec3 R = reflect(-v, N), to = normalize(L); c += uMapC * mix(vec3(0.05), alb, metal) * pow(max(dot(R, to), 0.0), mix(26.0, 7.0, rough)) * (kind == 4.0 ? 0.00012 : 0.0008) * (0.3 + pow(1.0 - max(dot(N, v), 0.0), 2.0));
        if (length(p.xz - vec2(0.0, ${f1(HALL.z)})) > 70.0) c += rings(p, N) * step(p.y, 26.0);
        // Small lamps along both edges of the bridge.
        if (abs(p.x) < 3.0 && p.z > ${f1(BRIDGE.z0 + 3)}) for (int j = 0; j < 4; j++) { float z = -42.0 - 4.0 * clamp(floor((-42.0 - p.z) / 4.0) + float(j >> 1), 0.0, 7.0); vec3 q = vec3((j & 1) == 0 ? 1.86 : -1.86, 0.2, z); c += glow(q - p, N, v, 0.05) * uLampC * lampOn(keyAt(q)) * 0.9; }
      }
      for (int i = 0; i < 5; i++) {
        // Each slab has a lamp of its own.
        if (uLeaf[i] < 0.002 || !nave) continue;
        vec3 q = uLeafP[i];
        vec3 L = q - p; float r2 = dot(L, L); if (r2 > 90.0) continue; float cone = smoothstep(0.80, 0.93, L.y / sqrt(r2));
        float sh = p.z < q.z - 1.5 - ${f1(SLAB.d / 2)} ? 1.0 - smoothstep(${f1(SLAB.w / 2 + 0.12)}, ${f1(SLAB.w / 2 - 0.05)}, abs(p.x - q.x) * 0.72) : 1.0;
        c += glow(L, N, v, 0.5) * vec3(1.0, 0.78, 0.5) * uLeaf[i] * cone * sh * 62.0;
      }
      for (int i = 0; i < ${FREE}; i++) { vec3 L = uFree[i].xyz - p; if (dot(L, L) < uFree[i].w * uFree[i].w) { float r = length(L) / uFree[i].w; c += glow(L, N, v, 0.06) * uFreeC[i] * pow(1.0 - r * r, 2.0); } }
      // Light that has been round the room already.
      float lit = lampOn(keyAt(vec3(p.x, min(p.y, 4.0), p.z))); 
      c += alb * (0.6 + 0.4 * N.y) * (nave ? uLampC * lit * (0.075 + 0.07 * uWarm) * exp(-max(p.y, 0.0) * 0.022) + vec3(0.6, 0.75, 1.0) * (0.006 + 0.11 * max(uDay - 1.0, 0.0)) : (uMapC * 0.000012 + vec3(0.6, 0.75, 1.0) * 0.004) + uLampC * uWarm * 0.55 * exp(-abs(p.y - 4.0) * 0.012));
      c *= ao;
      c += alb * uLampC * uWarm * 0.10 * ao;
    }
    c += emit;
    // Old, still air.
    float h = 1.0 - exp(-dist * (nave ? 0.0075 : 0.0022)); vec3 air = nave ? uLampC * (0.016 + 0.02 * uWarm) * lampOn(keyAt(vec3(0.0, 4.0, clamp(p.z, -30.0, 70.0)))) * exp(-abs(p.y - 6.0) * 0.03) + uMapC * 0.0000022 : uMapC * 0.0000042 + uLampC * uWarm * 0.034 * exp(-abs(p.y) * 0.012);
    c = c * (1.0 - h) + air * h;
    #ifdef FLIP
    c *= exp(-abs(p.y - FLIP) * 0.02);
    #endif
    if (alpha < 1.0) gl_FragColor = vec4(c * uGain, alpha); else gl_FragColor = vec4(c * uGain, 1.0);
  }`;

/** `flip` is the height of the mirror for the copy that hangs below it. */
export function archiveMaterial(u: Uniforms, o: { flip?: number; clear?: boolean } = {}): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({ uniforms: { ...u, uEyeA: { value: new THREE.Vector3() } }, vertexShader: VERT, fragmentShader: FRAG });
  if (o.flip !== undefined) m.defines = { FLIP: o.flip.toFixed(1) };
  if (o.clear) {
    // Reflections are real copies below the floor, so it lets them through and leaves their depth alone.
    m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor;
  }
  return m;
}

/** Their writing: a sheet of signs in columns, and the star charts between. Red is the cut, green its soft shoulder. */
export function* scriptTexture(seed: number): Generator<void, THREE.CanvasTexture> {
  const S = 1024, rng = new Rng(seed), make = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };
  const cut = make(), g = cut.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round';
  const signs = Array.from({ length: 26 }, () => {
    const a0 = rng.range(0, TAU), arc = rng.range(1.6, 5), r = rng.range(0.24, 0.42), stem = rng.int(0, 3), dots = rng.int(1, 4), bar = rng.chance(0.6), da = rng.range(0, TAU), in0 = rng.range(0, TAU), ring = rng.chance(0.65);
    return (x: number, y: number, s: number) => {
      g.beginPath(); g.arc(x, y, r * s, a0, a0 + arc); g.stroke();
      if (ring) { g.beginPath(); g.arc(x, y, r * s * 0.5, in0, in0 + 4); g.stroke(); }
      if (stem) { const a = (stem * Math.PI) / 4, k = bar ? 0.48 : 0; g.beginPath(); g.moveTo(x - Math.cos(a) * s * 0.48, y - Math.sin(a) * s * 0.48); g.lineTo(x + Math.cos(a) * s * k, y + Math.sin(a) * s * k); g.stroke(); }
      for (let i = 0; i < dots; i++) { g.beginPath(); g.arc(x + Math.cos(da + i * 1.3) * s * 0.5, y + Math.sin(da + i * 1.3) * s * 0.5, s * 0.055, 0, TAU); g.fill(); }
    };
  });
  // Five pages across the top, one for each slab; a long frieze across the bottom for the passage.
  const W = S / 5, H = S * 0.6;
  for (let p = 0; p < 5; p++) {
    const x0 = p * W, cx = x0 + W / 2, cy = 92, R = 58;
    g.lineWidth = 2;
    for (const k of [1, 0.7, 0.36]) { const a = rng.range(0, TAU); g.beginPath(); g.arc(cx, cy, R * k, a, a + rng.range(4.2, 6)); g.stroke(); }
    for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU, k = i % 6 ? 1.07 : 1.15; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 1.03, cy + Math.sin(a) * R * 1.03); g.lineTo(cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k); g.stroke(); }
    for (let i = 0; i < 9; i++) { const a = rng.range(0, TAU), r = Math.sqrt(rng.next()) * R * 0.9; g.beginPath(); g.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, rng.range(1.6, 4), 0, TAU); g.fill(); }
    for (let row = 0; row < 15; row++) for (let col = 0; col < 7; col++) {
      if ((row === 14 && col > 3) || rng.chance(0.12)) continue;
      g.lineWidth = 1.5; rng.pick(signs)(x0 + 27 + col * 25, 186 + row * 28, 17);
    }
  }
  let y = H + 26;
  yield;
  for (let row = 0; row < 11; row++) { const s = row === 5 ? 46 : 19; y += s * 0.75; for (let x = 24; x < S - 14; x += s * 1.25) if (rng.chance(row === 5 ? 1 : 0.88)) { g.lineWidth = row === 5 ? 2.6 : 1.5; rng.pick(signs)(x, y, s); } y += s * 0.75; }
  yield;
  const soft = make(), h = soft.getContext('2d', { willReadFrequently: true })!;
  h.filter = 'blur(3px)'; h.drawImage(cut, 0, 0);
  // A strip at a time, so that nobody sees the clock stop.
  for (let y = 0; y < S; y += 256) {
    yield;
    const a = g.getImageData(0, y, S, 256), b = h.getImageData(0, y, S, 256);
    for (let i = 0; i < a.data.length; i += 4) { a.data[i + 1] = b.data[i]!; a.data[i + 2] = 0; }
    g.putImageData(a, 0, y);
  }
  const t = new THREE.CanvasTexture(cut);
  t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping;
  return t;
}
/** Where a slab's page is on the sheet, and the passage's frieze. */
export const page = (i: number): [number, number, number, number] => [i / 5, 0.41, (i + 1) / 5, 1];
export const FRIEZE = { v0: 0.0, v1: 0.4 };
