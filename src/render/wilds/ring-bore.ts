import * as THREE from 'three';
import { riverSlope, riverWide, riverY } from '../../game/wilds/ring/plan';
import type { RingLight } from './ring-light';
import type { Skins } from './ring-skin';

const SHAPE = /* glsl */ `
uniform vec4 uBore; // across, how much it slants, half as wide as it is, how high
float lumpy(float s) { return 0.9 + 0.1 * sin(s * 11.0 + uTurn.z * 0.8) + 0.07 * sin(s * 31.0 - uTurn.z * 1.7) + 0.04 * sin(s * 51.0 + uTurn.z * 2.9); }
// Up the hollow of it, out along the lip, back over the top and down behind. x is forward.
vec2 prof(float v, float s) {
  float a = s * s * s; float H = uBore.w * lumpy(s) * (1.0 - 0.62 * a * a), t; vec2 p;
  if (v < 0.5) { t = v / 0.5; p = vec2(0.55 * (1.0 - t) * (1.0 - t), 0.84 * t); } else if (v < 0.7) { t = (v - 0.5) / 0.2; p = vec2(0.34 * t * (0.5 + 0.5 * t), 0.84 + 0.13 * sin(t * 1.7)); } else if (v < 0.85) { t = (v - 0.7) / 0.15; p = vec2(0.34 - 0.52 * t, 0.969 + 0.09 * sin(t * 2.4)); } else { t = (v - 0.85) / 0.15; p = vec2(-0.18 - 3.6 * t, mix(1.03, 0.2, t * t * (3.0 - 2.0 * t))); }
  return p * H;
}
vec3 boreAt(float s, vec2 p) { float x = s * uBore.z, al = -p.x - 380.0 - x * uBore.y; return placeAt(uSurge.x - uTurn.y + al / RR, p.y - 14.0, uBore.x + x); }
`;
/** The water that comes down the river when the ring shakes: a wall of it, hollow in front and white along the top. */
export class Bore {
  readonly wall: THREE.Mesh; readonly spray: THREE.Mesh; private at = { value: new THREE.Vector4(0, 0, 1, 0) };
  constructor(S: Skins, private L: RingLight, lean: number) {
    const grid = (w: number, h: number, lays: number) => { const p: number[] = [], ix: number[] = []; for (let l = 0; l < lays; l++) { const o = p.length / 3; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) p.push((i / w) * 2 - 1, j / h, l); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = o + j * (w + 1) + i; ix.push(q, q + 1, q + w + 1, q + w + 1, q + 1, q + w + 2); } } const g = new THREE.BufferGeometry(), n = p.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aCol', new THREE.Float32BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(ix); return g; };
    this.wall = new THREE.Mesh(grid(lean < 1 ? 48 : 90, 40, 1), S.make({ both: true, uniforms: { uBore: this.at }, vpars: SHAPE,
      place: 'vP = boreAt(p.x, prof(p.y, p.x)); vec3 q1 = boreAt(p.x + 0.01, prof(p.y, p.x + 0.01)) - vP, q2 = boreAt(p.x, prof(min(p.y + 0.012, 1.0), p.x)) - boreAt(p.x, prof(max(p.y - 0.012, 0.0), p.x)); vN = cross(q1, q2); vC = vec4(0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.0);',
      paint: /* glsl */ `if (dot(n, e) < 0.0) n = -n; { float v = vM.y, s = vM.x, t = uTurn.z; float a = texture2D(uDet, vec2(s * 5.0, v * 0.55 - t * 0.16)).r, b = texture2D(uDet, vec2(s * 17.0 + a * 0.3, v * 1.6 - t * 0.42)).r, k = texture2D(uDet, vec2(s * 31.0, v * 5.0 - t * 0.7)).r;
        float face = smoothstep(0.02, 0.5, v), crest = smoothstep(0.43, 0.62, v + 0.16 * (b - 0.5)) * (1.0 - smoothstep(0.86, 1.0, v)), foot = 1.0 - smoothstep(0.03, 0.14, v + 0.1 * (b - 0.5)); float foam = clamp(crest * (0.55 + 0.7 * k) + foot * (0.6 + 0.5 * k) + smoothstep(0.52, 0.72, b * 0.62 + a * 0.5) * (0.3 + 0.45 * face), 0.0, 1.0);
        col = mix(mix(vec3(0.025, 0.07, 0.075), vec3(0.06, 0.24, 0.22), face), vec3(0.78, 0.85, 0.87), foam); gloss = 0.5 * (1.0 - foam); own = vec3(0.1, 0.42, 0.38) * (0.16 + 0.5 * day) * smoothstep(0.12, 0.5, v) * (1.0 - smoothstep(0.5, 0.66, v)) * (1.0 - foam) + vec3(0.5, 0.58, 0.62) * foam * 0.12; }` }));
    this.spray = new THREE.Mesh(grid(lean < 1 ? 30 : 60, 4, 2), S.glow('float s = position.x, v = position.y, l = position.z; vec2 top = prof(0.66, s); vec2 q = l < 0.5 ? top + uBore.w * vec2(0.05 - 0.9 * v, -0.06 + 0.75 * v) : uBore.w * vec2(0.5 + 0.35 * v, 0.02 + 0.42 * v); vec3 w = boreAt(s, q); vQ = position; vDay = dayAt(w); gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);',
      'float t = uTurn.z, a = vnoise(vec3(vQ.x * 14.0, vQ.y * 2.2 - t * 1.6, t * 0.5 + vQ.z * 7.0)), b = vnoise(vec3(vQ.x * 41.0, vQ.y * 5.0 - t * 3.0, t * 0.9)); float k = smoothstep(0.28, 0.85, a * 0.65 + b * 0.5 - 0.35 * vQ.y) * smoothstep(0.0, 0.12, vQ.y) * (1.0 - vQ.y) * (1.0 - smoothstep(0.8, 1.0, abs(vQ.x))); c = vec3(0.8, 0.9, 1.0) * k * (0.12 + 0.95 * vDay);', { uBore: this.at }, 'varying vec3 vQ; varying float vDay;', SHAPE));
    for (const m of [this.wall, this.spray]) { m.frustumCulled = false; m.visible = false; }
  }
  /** Goes where the surge has got to. */
  update() { const s = this.L.u.uSurge!.value as THREE.Vector4, on = s.y > 0.5; this.wall.visible = this.spray.visible = on; if (on) this.at.value.set(-riverY(s.x), -riverSlope(s.x), riverWide(s.x) + 1250, (s.y / 125) * 270); }
  dispose() { this.wall.geometry.dispose(); this.spray.geometry.dispose(); }
}
