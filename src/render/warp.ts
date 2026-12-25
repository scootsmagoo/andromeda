import * as THREE from 'three';
import { smoothstep } from '../core/math';
import { NOISE_GLSL } from './shaders/common';
import type { World } from './world';

const VERT = /* glsl */ `
varying vec2 vQ;
uniform vec2 uTan;
void main() { vQ = position.xy * uTan; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const FRAG = /* glsl */ `
precision highp float;
varying vec2 vQ;
uniform float uTime, uP, uFlow, uGain;
uniform vec3 uCol;
${NOISE_GLSL}
const vec3 GOLD = vec3(1.0, 0.47, 0.12);
const vec3 BLUE = vec3(0.10, 0.30, 1.0);

// Stars drawn out along the direction of travel. Angular cells, each with its own lane and rhythm.
vec3 streaks(float th, float z, float n, float speed, float seed, float px) {
  float a = (th / 6.2831853 + 0.5) * n;
  float id = mod(floor(a), n);
  float h = hash12(vec2(id, seed)), h2 = hash12(vec2(id + 7.3, seed + 3.1)), h3 = hash12(vec2(id + 1.7, seed + 9.4));
  float lane = 0.25 + 0.5 * h2;
  float w = 0.05 + 0.1 * h3;
  float aa = max(px * n / 6.2831853, 0.001);
  float across = smoothstep(w + aa, w * 0.2, abs(fract(a) - lane)) * min(1.0, w / aa + 0.25);
  float v = z * (0.18 + 0.22 * h3) + uFlow * speed * (0.7 + 0.6 * h) + h * 31.0;
  float f = fract(v);
  // Bright head, long tail.
  float along = smoothstep(0.0, 0.5, f) * smoothstep(1.0, 0.93, f);
  along *= along;
  float on = step(0.66, hash12(vec2(id + floor(v) * 13.0, seed + 5.0)));
  vec3 c = mix(mix(GOLD, vec3(1.0, 0.93, 0.84), 0.35), mix(BLUE, vec3(0.8, 0.9, 1.0), 0.42), smoothstep(0.35, 0.65, h2));
  c = mix(c, uCol, 0.25 * h3);
  return c * across * along * on * (0.15 + 3.4 * h3 * h3 * h3);
}

void main() {
  float r = length(vQ), th = atan(vQ.y, vQ.x);
  float z = 1.0 / max(r, 0.012);
  float px = fwidth(vQ.x) / max(r, 0.01);
  vec2 dir = vQ / max(r, 1e-4);

  // Walls of the tunnel: slow, wide filaments that twist as they pass.
  float tw = z * 0.11 + uFlow * 0.05;
  vec2 d1 = mat2(cos(tw), -sin(tw), sin(tw), cos(tw)) * dir;
  vec3 q = vec3(d1 * 1.7, z * 0.32 + uFlow * 0.62);
  float w = vfbm(q * 1.3 + 4.0, 3);
  float n1 = vfbm(vec3(d1 * 3.1, z * 0.22 + uFlow * 0.8) + w * 1.9, 4);
  float n2 = vfbm(vec3(d1 * 5.5, z * 0.16 + uFlow * 1.15) - w * 1.4 + 11.0, 4);
  float fil = pow(1.0 - abs(2.0 * n1 - 0.94), 7.0);
  float fine = pow(1.0 - abs(2.0 * n2 - 0.94), 12.0);
  float side = smoothstep(0.30, 0.62, vfbm(vec3(d1 * 1.1, z * 0.12 + uFlow * 0.22) + 21.0, 3));
  vec3 tint = mix(GOLD, BLUE, side);
  vec3 col = tint * (0.006 + 0.07 * w * w + 1.15 * fil * (0.2 + w)) + mix(tint, vec3(1.0, 0.95, 0.9), 0.22) * fine * 0.6;
  // Darker lanes keep the glow from washing out.
  col *= 0.06 + 1.5 * smoothstep(0.36, 0.6, n2 * 0.5 + w * 0.5);
  col *= 0.35 + 0.65 * smoothstep(0.02, 0.75, r);

  float s = smoothstep(0.03, 0.22, r);
  col += streaks(th, z, 90.0, 0.85, 1.0, px) * s * 2.4;
  col += streaks(th, z * 1.4, 190.0, 1.25, 2.0, px) * s * 1.5;
  col += streaks(th, z * 0.7, 330.0, 1.7, 3.0, px) * smoothstep(0.12, 0.5, r) * 1.0;

  // The way out: a point at first, then a door.
  float grow = smoothstep(0.1, 0.92, uP);
  float R = 0.016 + 0.085 * grow * grow + 0.34 * smoothstep(0.8, 1.0, uP);
  float pulse = 0.94 + 0.06 * sin(uTime * 2.1);
  vec3 hot = mix(vec3(1.0, 0.86, 0.66), mix(vec3(1.0), uCol, 0.55), grow);
  float rays = 0.65 + 0.7 * vnoise(vec3(dir * 6.0, uTime * 0.35));
  float g = R / (r + R * 0.35);
  vec3 halo = mix(GOLD * 0.8, hot, smoothstep(R * 2.6, R * 0.7, r));
  col += halo * pulse * (g * g * 1.35 * (0.6 + 0.4 * rays) + 0.05 * R / (r * r + R * 0.6) * rays);
  col += hot * 5.0 * smoothstep(R * 0.75, 0.0, r);

  // Spool up from the edges in, then open from the centre out.
  float close = smoothstep(0.0, 0.085, uP);
  float a = smoothstep(1.0 - close * 1.35, 1.35 - close * 1.35, clamp(r / 1.15, 0.0, 1.0) + 0.0001);
  a = mix(a, 1.0, smoothstep(0.075, 0.095, uP));
  float open = clamp((uP - 0.905) / 0.09, 0.0, 1.0);
  float edge = pow(open, 1.4) * 1.9;
  float wob = (vnoise(vec3(dir * 3.0, uTime * 0.6)) - 0.5) * 0.16 * open;
  float hole = open > 0.0 ? 1.0 - smoothstep(edge - 0.42, edge + 0.02, r + wob) : 0.0;
  a *= 1.0 - hole;
  a *= 1.0 - smoothstep(0.975, 1.0, uP);
  // Light clings to the rim and trails off with the last streaks.
  vec3 rim = mix(GOLD, hot, 0.35) * exp(-pow((r + wob - edge) / 0.16, 2.0)) * open * (1.0 - open) * 2.4;
  float k = smoothstep(0.0, 0.1, uP);
  gl_FragColor = vec4((col * (0.35 + 0.65 * k) * a + rim * (1.0 - smoothstep(0.95, 1.0, uP))) * uGain, a);
}
`;

/** The tunnel between stars. Screen-locked, so turning your head never slides it past you. */
export class WarpFx {
  private mesh: THREE.Mesh;
  private u: Record<string, THREE.IUniform>;
  private on = false;
  private wasFlash = new THREE.Color();

  constructor(private world: World) {
    this.u = {
      uTan: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uFlow: { value: 0 }, uP: { value: 0 }, uGain: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) },
    };
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 900;
    this.mesh.visible = false;
    world.fx.add(this.mesh);
  }

  get active() {
    return this.on;
  }

  /** `color` is the light of the star you are heading for. */
  start(color: THREE.Color) {
    if (!this.on) this.wasFlash.copy(this.world.pipe.flashCol);
    this.world.pipe.flashCol.setRGB(1, 0.66, 0.36);
    this.on = true;
    (this.u.uCol!.value as THREE.Color).copy(color);
    this.u.uTime!.value = 0;
    this.u.uFlow!.value = 0;
    this.u.uP!.value = 0;
    this.mesh.visible = true;
  }

  stop() {
    if (this.on) this.world.pipe.flashCol.copy(this.wasFlash);
    this.on = false;
    this.mesh.visible = false;
    this.world.pipe.warp = 0;
    this.world.pipe.flash = 0;
  }

  update(dt: number, progress: number) {
    if (!this.on) return;
    const p = Math.min(1, Math.max(0, progress));
    const cam = this.world.camera, t = Math.tan((cam.fov * Math.PI) / 360);
    (this.u.uTan!.value as THREE.Vector2).set(t * cam.aspect, t);
    this.u.uTime!.value += dt;
    this.u.uFlow!.value += dt * (0.25 + 1.0 * smoothstep(0, 0.22, p) - 0.35 * smoothstep(0.8, 1, p));
    this.u.uP!.value = p;
    // The same tunnel whether you leave from a dark sky or a bright one.
    this.u.uGain!.value = 0.42 / Math.max(this.world.pipe.exposure, 0.05);
    this.world.pipe.warp = smoothstep(0, 0.09, p) * (1 - 0.6 * smoothstep(0.1, 0.25, p)) * (1 - smoothstep(0.88, 1, p));
    this.world.pipe.flash = 0.1 * Math.exp(-(((p - 0.075) / 0.022) ** 2)) + 0.12 * Math.exp(-(((p - 0.915) / 0.022) ** 2));
  }
}
