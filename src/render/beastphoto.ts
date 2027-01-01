import * as THREE from 'three';
import type { BeastSave } from '../universe/beasts';
import { farLight } from './farshade';
import { makeLit } from './lit';
import { FAR } from './pipeline';
import { steedOf } from './odd-steed';
import type { World } from './world';

const QUAD = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** A backdrop the colour of a barn door with the light behind it, and the curve everything else is photographed with. */
const PRINT = /* glsl */ `
varying vec2 vUv; uniform sampler2D uT;
void main() {
  vec2 q = vUv - vec2(0.5, 0.42); vec4 t = texture2D(uT, vUv);
  vec3 bg = mix(vec3(0.075, 0.058, 0.040), vec3(0.010, 0.009, 0.010), smoothstep(0.0, 0.78, length(q * vec2(1.0, 1.25))));
  vec3 c = t.rgb + bg * (1.0 - t.a);
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
}`;
const KEPT = new Map<string, Promise<HTMLCanvasElement>>();
const label = (b: BeastSave) => `${b.id}:${b.seed}:${b.size}:${JSON.stringify(b.tack)}`;

/** One of the player's own, 480 x 270, wearing what it is wearing. Taken again whenever that changes. */
export function beastPortrait(world: World, b: BeastSave): Promise<HTMLCanvasElement> {
  const k = label(b);
  let p = KEPT.get(k);
  if (!p) { if (KEPT.size > 12) KEPT.delete(KEPT.keys().next().value!); KEPT.set(k, (p = photograph(world, b))); p.catch(() => KEPT.delete(k)); }
  return p;
}
async function photograph(world: World, b: BeastSave): Promise<HTMLCanvasElement> {
  const r = world.renderer, PW = 480, PH = 270, W = PW * 2, H = PH * 2, scene = new THREE.Scene(), lit = makeLit();
  const s = steedOf(world, lit, { value: 3 }, b.build, b.size, b.ph, b.shade);
  s.dress(b.tack);
  // Growing one takes a while. The page is there to be read in the meantime.
  let t = performance.now(); for (const _ of { [Symbol.iterator]: () => s.grow() }) if (performance.now() - t > 6) { await new Promise((q) => setTimeout(q, 4)); t = performance.now(); }
  Object.assign(s.bear, { yaw: 0.35, up: 0.15, shut: 0.82, amp: 0 }); s.update();
  const sun = new THREE.DirectionalLight(0xffffff, 1), spot = new THREE.SpotLight(0xffffff, 0), cam = new THREE.PerspectiveCamera(20, W / H, 0.05, FAR), turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.13, 0.98, 0, 'XYZ'));
  const g = s.group, q = new THREE.Vector3(), th = Math.tan((cam.fov * Math.PI) / 360) * 0.86, pos = s.flesh!.getAttribute('position'), wing = s.flesh!.getAttribute('aWing') ? 0.3 : 1; g.quaternion.copy(turn);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, far = -1e9;
  // Folded wings do not reach as far as the drawing says they do.
  const each = (f: () => void) => { for (let i = 0; i < pos.count; i += 3) { q.fromBufferAttribute(pos, i); if (wing < 1 && Math.abs(q.x) > wing) continue; q.multiplyScalar(b.size).applyQuaternion(turn); f(); } };
  each(() => { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); });
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.max(x1 - x0, y1 - y0);
  each(() => { far = Math.max(far, q.z + Math.max(Math.abs(q.x - cx) / (th * cam.aspect), Math.abs(q.y - cy) / th)); });
  g.position.set(-cx, -cy, -far);
  if (world.far) scene.add(farLight());
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012 * R;
  const sc = sun.shadow.camera, dir = new THREE.Vector3(-0.6, 0.8, 0.75).normalize(); sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 0.1; sc.far = R * 6;
  sun.target.position.copy(g.position); sun.position.copy(g.position).addScaledVector(dir, R * 3);
  lit.uSunV.value.copy(dir); lit.uSunE.value.setRGB(8.6, 7.6, 6.2); lit.uStarAmb.value.setRGB(0.85, 0.9, 1.05);
  scene.add(g, sun, sun.target, spot, spot.target);
  const A = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }), C = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const print = new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: PRINT, uniforms: { uT: { value: A.texture } }, depthTest: false, depthWrite: false }), full = new THREE.Mesh(tri, print), qs = new THREE.Scene();
  full.frustumCulled = false; qs.add(full);
  // Borrow the game's renderer and put it back as it was.
  const was = { target: r.getRenderTarget(), alpha: r.getClearAlpha(), clear: r.autoClear, exp: world.pipe.exposure };
  world.pipe.exposure = 0.36; r.setClearAlpha(0); r.autoClear = true;
  r.setRenderTarget(A); r.render(scene, cam); r.setRenderTarget(C); r.render(qs, new THREE.Camera());
  world.pipe.exposure = was.exp; r.setRenderTarget(was.target); r.setClearAlpha(was.alpha); r.autoClear = was.clear;
  const px = new Uint8Array(W * H * 4); await r.readRenderTargetPixelsAsync(C, 0, 0, W, H, px);
  const big = document.createElement('canvas'), out = document.createElement('canvas'); [big.width, big.height, out.width, out.height] = [W, H, PW, PH];
  const img = new ImageData(W, H); for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  big.getContext('2d')!.putImageData(img, 0, 0);
  const c = out.getContext('2d')!; c.imageSmoothingQuality = 'high'; c.drawImage(big, 0, 0, PW, PH);
  for (const x of [A, C, tri, print, sun]) x.dispose();
  s.dispose();
  return out;
}
