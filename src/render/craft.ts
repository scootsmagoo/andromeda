import * as THREE from 'three';
import { readPrize, type ModelId, type PrizeId, type ShipId } from '../universe/arms';
import { bulwark } from './craft-bulwark';
import { corsair } from './craft-corsair';
import { drayhorse } from './craft-drayhorse';
import { needle } from './craft-needle';
import { palatine } from './craft-palatine';
import { berthing, prizeCraft } from './craft-prize';
import { type Design, type PlayerCraft, Rig, type Stage } from './craft-rig';
import { farLight } from './farshade';
import { makeLit } from './lit';
import { FAR } from './pipeline';
import { Ship } from './ship';
import type { World } from './world';

export type { PlayerCraft } from './craft-rig';

/** Ships that are built here. The Sovereign is a place as much as a ship and has a file of its own. */
const DESIGNS: Partial<Record<ModelId, () => Design>> = { needle, corsair, drayhorse, bulwark, palatine };

export function buildCraft(world: World, id: ShipId, stage?: Stage): PlayerCraft {
  if (readPrize(id)) return prizeCraft(world, id as PrizeId, stage);
  if (id === 'wayfarer') return new Ship(world, stage);
  const d = DESIGNS[id as ModelId];
  if (!d) throw new Error(`No player craft for ${id}`);
  return new Rig(world, d(), stage);
}

/** The way into a docking hall, metres: door width, door height, and how far ahead of its pad a nose may reach. Ships come in seven metres up. */
const DOOR = { wide: 50, high: 25, deep: 60 };
/** Whether a ship can be brought inside a station. The rest have to lie outside. */
export function fitsHall(id: ShipId): boolean {
  if (!readPrize(id)) return id !== 'sovereign';
  const b = berthing(id as PrizeId);
  return b.wide <= DOOR.wide && b.high <= DOOR.high && b.ahead <= DOOR.deep;
}

const PORTRAITS = new WeakMap<World, Map<ShipId, Promise<HTMLCanvasElement>>>();
/** A small studio picture of a ship, 480 x 270 on a dark ground. Drawn once, on first request, and kept. */
export function craftPortrait(world: World, id: ShipId): Promise<HTMLCanvasElement> {
  let all = PORTRAITS.get(world);
  if (!all) PORTRAITS.set(world, (all = new Map()));
  let p = all.get(id);
  if (!p) all.set(id, (p = photograph(world, id)));
  return p;
}

const QUAD = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COPY = 'varying vec2 vUv; uniform sampler2D uT; void main() { gl_FragColor = texture2D(uT, vUv); }';
/** Studio backdrop behind, then the same sort of filmic curve the game uses. */
const PRINT = /* glsl */ `
varying vec2 vUv; uniform sampler2D uT, uMask;
void main() {
  vec2 q = vUv - vec2(0.5, 0.42);
  vec3 bg = mix(vec3(0.030, 0.036, 0.058), vec3(0.004, 0.005, 0.010), smoothstep(0.0, 0.75, length(q * vec2(1.0, 1.25))));
  vec3 c = texture2D(uT, vUv).rgb + bg * (1.0 - texture2D(uMask, vUv).a);
  c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
  gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
}`;

export interface Pose { /** Where the camera stands, in ship axes. */ from?: readonly [number, number, number]; width?: number; height?: number; state?: Partial<Pick<PlayerCraft, 'gear' | 'throttle' | 'boost' | 'pulse' | 'heat' | 'damage'>> }
/** The same picture from any side and in any state. Not cached. Borrows the renderer for one frame; call it between frames. */
export async function photograph(world: World, id: ShipId, o: Pose = {}): Promise<HTMLCanvasElement> {
  const r = world.renderer, PW = o.width ?? 480, PH = o.height ?? 270, W = PW * 2, H = PH * 2;
  const stage: Stage = { scene: new THREE.Scene(), fx: new THREE.Scene(), lit: makeLit() };
  const craft = buildCraft(world, id, stage), R = craft.radius;
  Object.assign(craft, { gear: 0, throttle: 0.8 }, o.state);
  craft.update(1, 3.2);
  craft.update(1, 3.2);
  // The same lights as the real scene, so the ship arrives with its shaders already compiled.
  const sun = new THREE.DirectionalLight(0xffffff, 1), spot = new THREE.SpotLight(0xffffff, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.002 * R;
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -R;
  sc.right = sc.top = R;
  sc.near = 1;
  sc.far = R * 6;
  const wide = world.far ? [farLight()] : [];
  stage.scene.add(sun, sun.target, ...wide, spot, spot.target);
  const cam = new THREE.PerspectiveCamera(24, W / H, 0.1, FAR), at = new THREE.Vector3(...(o.from ?? [-0.72, 0.36, -0.8])).normalize();
  cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(at, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
  cam.updateMatrixWorld();
  // Fit the hull to the frame rather than its bounding sphere: long ships would come out tiny.
  const inv = cam.quaternion.clone().invert(), th = Math.tan((cam.fov * Math.PI) / 360) * 0.86, q = new THREE.Vector3();
  let far = 0, x0 = 0, x1 = 0, y0 = 0, y1 = 0;
  const solid = ['hull', 'mech'].map((n) => (craft.group.getObjectByName(n) as THREE.Mesh).geometry.getAttribute('position'));
  const over = (f: (x: number, y: number, z: number) => void) => { for (const pos of solid) for (let i = 0; i < pos.count; i += 3) { q.fromBufferAttribute(pos, i).applyQuaternion(inv); f(q.x, q.y, q.z); } };
  over((x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  over((x, y, z) => { far = Math.max(far, z + Math.max(Math.abs(x - cx) / (th * cam.aspect), Math.abs(y - cy) / th)); });
  craft.group.position.set(-cx, -cy, -far).applyQuaternion(cam.quaternion);
  craft.update(0, 3.2);
  // Key light over the camera's shoulder and well to one side.
  const dir = new THREE.Vector3(-0.95, 0.75, 0.35).normalize().applyQuaternion(cam.quaternion);
  sun.target.position.copy(craft.group.position);
  sun.position.copy(craft.group.position).addScaledVector(dir, R * 3);
  stage.lit.uSunV.value.copy(dir).applyQuaternion(inv);
  stage.lit.uSunE.value.setRGB(8.2, 7.6, 6.8);
  stage.lit.uStarAmb.value.setRGB(0.55, 0.66, 0.95);

  const half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const, depth = new THREE.DepthTexture(W, H, THREE.FloatType);
  const A = new THREE.WebGLRenderTarget(W, H, { ...half, samples: 4, depthTexture: depth }), B = new THREE.WebGLRenderTarget(W, H, { ...half, depthBuffer: false }), C = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false });
  const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), qs = new THREE.Scene(), qc = new THREE.Camera();
  const pass = (frag: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const copy = pass(COPY, { uT: { value: A.texture } }), print = pass(PRINT, { uT: { value: B.texture }, uMask: { value: A.texture } }), full = new THREE.Mesh(tri, copy);
  full.frustumCulled = false;
  qs.add(full);

  // Borrow the game's renderer and its soft-depth uniforms, and put both back as they were.
  const D = world.pipe.depthUniforms, was = { depth: D.uDepth.value, res: D.uRes.value.clone(), target: r.getRenderTarget(), alpha: r.getClearAlpha(), clear: r.autoClear }, gain = world.pipe.exposure;
  world.pipe.exposure = 0.36;
  craft.update(0, 3.2);
  world.pipe.exposure = gain;
  r.setClearAlpha(0);
  r.setRenderTarget(A);
  r.clear();
  r.render(stage.scene, cam);
  D.uDepth.value = depth;
  D.uRes.value.set(W, H);
  r.setRenderTarget(B);
  r.autoClear = false;
  r.render(qs, qc);
  r.render(stage.fx, cam);
  full.material = print;
  r.setRenderTarget(C);
  r.render(qs, qc);
  D.uDepth.value = was.depth;
  D.uRes.value.copy(was.res);
  r.setRenderTarget(was.target);
  r.setClearAlpha(was.alpha);
  r.autoClear = was.clear;

  const px = new Uint8Array(W * H * 4);
  await r.readRenderTargetPixelsAsync(C, 0, 0, W, H, px);
  const big = document.createElement('canvas'), out = document.createElement('canvas');
  big.width = W;
  big.height = H;
  out.width = PW;
  out.height = PH;
  const img = new ImageData(W, H);
  for (let y = 0; y < H; y++) img.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
  big.getContext('2d')!.putImageData(img, 0, 0);
  const c = out.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(big, 0, 0, PW, PH);
  for (const x of [A, B, C, depth, tri, copy, print, sun]) x.dispose();
  craft.dispose();
  return out;
}
