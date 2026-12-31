import * as THREE from 'three';

/** A hole in the dark with a ragged, burning edge. Solid, so that what comes out of it is cut off cleanly behind. */
export class Rift {
  readonly u; readonly mesh: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  constructor(vol: THREE.Texture) {
    this.u = { uVol: { value: vol }, uT: { value: 0 }, uOpen: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u,
      vertexShader: 'varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `varying vec2 vQ; uniform highp sampler3D uVol; uniform float uT, uOpen;
        void main() {
          float r = length(vQ); vec2 d = vQ / max(r, 1e-3); float n = texture(uVol, vec3(d * 0.42, uT * 0.05)).r * 0.6 + texture(uVol, vec3(d * 1.3, uT * 0.11 + 0.4)).g * 0.4, edge = uOpen * (0.62 + 0.62 * (n - 0.42)), k = (r - edge) / 0.2;
          if (k > 1.0 || uOpen < 0.01) discard;
          float rays = texture(uVol, vec3(d * 2.6, r * 0.7 - uT * 0.5)).r; if (k > 0.0 && k > 0.12 + smoothstep(0.42, 0.62, rays)) discard;
          // Dark all the way in, with something a long way down that is not quite.
          vec3 q = vec3(vQ * 0.9, uT * 0.04); float deep = smoothstep(0.52, 0.72, texture(uVol, q + r * 0.3).r) * smoothstep(edge, edge * 0.3, r);
          vec3 c = vec3(0.09, 0.012, 0.035) * deep; float rim = exp(-abs(k) * 7.0); c += mix(vec3(1.0, 0.1, 0.16), vec3(1.0, 0.72, 0.42), rim * rim) * rim * 5.5; gl_FragColor = vec4(c, 1.0);
        }` })); this.mesh.frustumCulled = false;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
