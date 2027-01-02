import * as THREE from 'three';
import { smoothstep } from '../core/math';
import { DEPTH_GLSL } from './shaders/common';
import type { World } from './world';

const MAX = 48;
export interface Beacon { /** System space. */ pos: THREE.Vector3; centre: THREE.Vector3; radius: number; css: string; /** The one being headed for. */ on: boolean; /** Metres across the town, from its middle. */ size: number; /** Out in the open, with nobody to keep the light on: lower, thinner and broken into beads. */ wild?: boolean }

/** A column of light over every city, so that it can be found from orbit and from the next valley. */
export class Beacons {
  private mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private b = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private c = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  private time = { value: 0 };

  constructor(world: World) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aA', this.a); g.setAttribute('aB', this.b); g.setAttribute('aC', this.c);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...world.pipe.depthUniforms, uTime: this.time },
      side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aA, aB; attribute vec4 aC; varying vec3 vC; varying vec3 vQ; uniform vec2 uRes;
        void main() {
          vec3 a = (modelViewMatrix * vec4(aA.xyz, 1.0)).xyz, b = (modelViewMatrix * vec4(aB.xyz, 1.0)).xyz;
          // Held in front of the lens when it runs past the camera.
          float near = -1.0; if (a.z > near && b.z < near) a = mix(b, a, (b.z - near) / (b.z - a.z)); if (b.z > near && a.z < near) b = mix(a, b, (a.z - near) / (a.z - b.z));
          vec3 p = mix(a, b, position.y), side = normalize(cross(b - a, p));
          float d = length(p), w = max(aA.w, d * 3.2 / (projectionMatrix[1][1] * uRes.y) * 2.0);
          vC = aC.rgb * smoothstep(400.0, 2500.0, d) * aB.w * min(1.0, 0.35 + aA.w / w); vQ = vec3(position.x, position.y, aC.w);
          gl_Position = projectionMatrix * vec4(p + side * position.x * w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying vec3 vQ; uniform vec2 uRes; uniform float uTime;
        ${DEPTH_GLSL}
        void main() {
          if (viewDepth(gl_FragCoord.xy / uRes) < 1.0 / gl_FragCoord.w * 0.999) discard;
          float f = vQ.y, k = exp(-vQ.x * vQ.x * 4.0) * pow(1.0 - f, 1.6) * (0.75 + 0.5 * pow(0.5 + 0.5 * sin((f * 9.0 - uTime * 0.9) * 6.2832 / 3.0), 8.0));
          if (vQ.z > 0.5) k *= 0.12 + 1.5 * smoothstep(0.35, 0.5, abs(fract(f * 7.0 - uTime * 0.12) - 0.5) + 0.14);
          gl_FragColor = vec4(vC * k, 0.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    world.fx.add(this.mesh);
  }

  /** `low` is how near the ground the viewer is, `town` how far into a town, both 0 to 1. */
  update(time: number, cam: THREE.Vector3, list: readonly Beacon[], low = 0, town = 0) {
    this.time.value = time % 600;
    const n = Math.min(list.length, MAX);
    for (let i = 0; i < n; i++) {
      const q = list[i]!, up = U.copy(q.pos).sub(q.centre).normalize(), far = q.pos.distanceTo(cam), k = q.on ? 1 : 0.7;
      // Signposts are for finding a town, not for looking at from inside one.
      const seen = smoothstep(q.size * 1.6 + 1500 * low, q.size * 3 + 7000 * low, far) * (1 - town * (q.on ? 0.55 : 1));
      P.copy(q.pos).sub(cam);
      this.a.setXYZW(i, P.x, P.y, P.z, q.wild ? 9 : 16);
      P.addScaledVector(up, q.radius * (q.wild ? 0.06 : 0.08));
      this.b.setXYZW(i, P.x, P.y, P.z, seen * k * Math.min(1, (q.radius * 60) / Math.max(far, 1)));
      C.setStyle(q.css);
      // Thin ones need more light to be seen at all from far up.
      if (q.wild) C.multiplyScalar(1 + 1.2 * smoothstep(5e4, 4e5, far));
      this.c.setXYZW(i, C.r * 5 + 0.5, C.g * 5 + 0.5, C.b * 5 + 0.5, q.wild ? 1 : 0);
    }
    this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
    this.mesh.geometry.instanceCount = n;
    this.mesh.visible = n > 0;
  }
}
const U = new THREE.Vector3(), P = new THREE.Vector3(), C = new THREE.Color();
