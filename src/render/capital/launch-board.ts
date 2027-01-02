import * as THREE from 'three';
import type { Tone } from '../../universe/capital/launch/tones';
import { LOG } from './exchange-tape';

/** A board of leaves that turn over, one letter to a leaf: all of it is one picture of letters and one small table of which goes where, and the card does the turning. */
const SET = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.,’-?!&/+()', G = 8, RATE = 19;
const code = (c: string) => { const i = SET.indexOf(c.toUpperCase()); return i < 0 ? 0 : i; };
let atlas: THREE.CanvasTexture | null = null, held = 0;
function letters() {
  held++; if (atlas) return atlas; const S = 96, c = document.createElement('canvas'); c.width = c.height = S * G; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${S * 0.8}px "Barlow Semi Condensed", "Arial Narrow", "Liberation Sans Narrow", sans-serif`;
  for (let i = 0; i < SET.length; i++) g.fillText(SET[i]!, ((i % G) + 0.5) * S, (Math.floor(i / G) + 0.54) * S, S * 0.8); atlas = new THREE.CanvasTexture(c); atlas.anisotropy = 8; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter; return atlas;
}
export class Flap {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private d: Uint8Array<ArrayBuffer>; private tex: THREE.DataTexture; private u; private last = ''; /** Seconds of clatter still to come. */ busy = 0;
  constructor(readonly cols: number, readonly rows: number, w: number, h: number, log = true) {
    this.d = new Uint8Array(cols * rows * 4); this.tex = new THREE.DataTexture(this.d, cols, rows, THREE.RGBAFormat); this.tex.needsUpdate = true; this.u = { uA: { value: letters() }, uD: { value: this.tex }, uS: { value: 99 }, uDim: { value: 1 }, uN: { value: new THREE.Vector2(cols, rows) } };
    const L = log ? LOG : { v: '', f: '', v1: '', f1: '' }; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: `${L.v}varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n${L.v1}\n}`,
      fragmentShader: `${L.f}uniform sampler2D uA, uD; uniform float uS, uDim; uniform vec2 uN; varying vec2 vU;
        float ink(float c, vec2 p, vec2 dx, vec2 dy) { c = floor(c + 0.5); vec2 q = vec2(mod(c, ${G}.0), ${G - 1}.0 - floor(c / ${G}.0)) + vec2(0.14 + 0.72 * p.x, 0.04 + 0.92 * p.y); return textureGrad(uA, q / ${G}.0, dx * 0.72 / ${G}.0, dy * 0.92 / ${G}.0).r; }
        void main() {\n${L.f1}\n vec2 g = vec2(vU.x, 1.0 - vU.y) * uN, c = floor(g), p = fract(g); p.y = 1.0 - p.y; vec2 dx = dFdx(vU * uN), dy = dFdy(vU * uN); vec4 D = floor(texture2D(uD, (c + 0.5) / uN) * 255.0 + 0.5); float n = ${SET.length}.0, h = fract(sin(dot(c, vec2(12.99, 78.2))) * 43758.5);
          vec2 q = (p - vec2(0.06, 0.05)) / vec2(0.88, 0.9); float in_ = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
          float go = max(0.0, uS - c.y * 0.16 - h * 0.25) * ${RATE}.0, all = mod(D.g - D.r + n, n), now = min(floor(go), all), f = go < all ? fract(go) : 0.0, a = mod(D.r + now, n), b = mod(a + 1.0, n), i, sh = 1.0;
          if (f <= 0.0) i = ink(a, q, dx, dy); else if (q.y > 0.5) { float k = max(0.02, 1.0 - f * 2.0), y = (q.y - 0.5) / k; if (f < 0.5 && y < 0.5) { i = ink(a, vec2(q.x, 0.5 + y), dx, dy); sh = 0.5 + 0.5 * k; } else i = ink(b, q, dx, dy); } else { float k = max(0.02, f * 2.0 - 1.0), y = (0.5 - q.y) / k; if (f > 0.5 && y < 0.5) { i = ink(b, vec2(q.x, 0.5 - y), dx, dy); sh = 0.6 + 0.4 * k; } else i = ink(a, q, dx, dy); }
          float fine = 1.0 - smoothstep(0.2, 0.7, max(length(dx), length(dy))); vec3 t = D.b < 0.5 ? vec3(1.0, 0.86, 0.62) : D.b < 1.5 ? vec3(1.0, 0.62, 0.2) : D.b < 2.5 ? vec3(1.0, 0.26, 0.12) : vec3(0.62, 0.95, 0.7);
          float seam = smoothstep(0.0, 0.035, abs(q.y - 0.5)); vec3 leaf = vec3(0.021, 0.02, 0.022) * (0.75 + 0.5 * q.y) * sh; vec3 o = mix(leaf, t * 0.95 * sh, i) * mix(1.0, seam, fine); o = mix(vec3(0.006), o, mix(0.86, in_, fine)); gl_FragColor = vec4(o * uDim, 1.0); }` }));
  }
  /** What it is to say, a line to a row, and what each row is painted in. Only what has changed turns over. */
  write(rows: readonly string[], tones: readonly Tone[] = []): boolean {
    const key = rows.join('|') + tones.join(''); if (key === this.last) return false; this.last = key; const s = this.u.uS.value; let most = 0; for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) { const o = (y * this.cols + x) * 4, to = code(rows[y]?.[x] ?? ' '); this.d[o] = s > 0.2 ? this.d[o + 1]! : this.d[o]!; this.d[o + 1] = to; this.d[o + 2] = tones[y] ?? 0; this.d[o + 3] = 255; most = Math.max(most, (to - this.d[o]! + SET.length) % SET.length); }
    this.tex.needsUpdate = true; this.u.uS.value = 0; this.busy = most / RATE + this.rows * 0.16 + 0.25; return true;
  }
  /** True while it is turning over. */
  tick(dt: number, dim: number) { this.u.uS.value += dt; this.u.uDim.value = dim; this.busy = Math.max(0, this.busy - dt); return this.busy > 0; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); this.mesh.removeFromParent(); if (--held <= 0) { atlas?.dispose(); atlas = null; held = 0; } }
}
/** Words put into columns of so many letters each. */
export const columns = (w: readonly number[], words: readonly string[]) => words.map((s, i) => s.slice(0, w[i]! - 1).padEnd(w[i]!)).join('');
