// The people by themselves, for a quick look at shapes, clothes and poses: /tools/dev/people.html, then window.look({...}).
import * as THREE from 'three';
import { Crowd } from '../../src/render/crowd';
import { makeLit } from '../../src/render/lit';
import { detailTexture } from '../../src/render/textures';
import type { People } from '../../src/render/figure-load';
import type { World } from '../../src/render/world';
import { kinBusy } from '../../src/render/kin';
import { kinBlood } from '../../src/render/kin';
import type { Limb } from '../../src/game/gore';

const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 500), lit = makeLit();
r.setSize(innerWidth, innerHeight); document.body.append(r.domElement); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.36; scene.background = new THREE.Color(0.5, 0.62, 0.8);
const sun = new THREE.DirectionalLight(0xfff2e0, 9); sun.position.set(3, 6, 6); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 6, bottom: -4 }); sun.shadow.mapSize.set(2048, 2048); scene.add(sun, new THREE.HemisphereLight(0xbcd4ff, 0x8a7a68, 3));
import { newFrame } from '../../src/core/spare';
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 0.95 })); floor.receiveShadow = true; scene.add(floor);
const world = { quality: 'medium', tex: { detail: detailTexture() }, pipe: { exposure: 0.36, depthUniforms: { uDepth: { value: null }, uLogFar: { value: 1 }, uRes: { value: new THREE.Vector2(1, 1) } } }, fx: new THREE.Scene() } as unknown as World;
type Who = [cast: number, seed: number, speed?: number, idle?: number, scale?: number, act?: number[], uniform?: number[], trim?: number[], tumble?: number[]];
interface Look { who: Who[]; gap?: number; far?: number; eye?: number; at?: number; x?: number; turn?: number | number[]; t?: number; fov?: number; /** Bodies and heads by name, instead of whoever the seed says. */ be?: [string, string][]; /** What has come off whom, and who has been shot in the chest. */ off?: [number, Limb][]; shot?: number[]; /** Sun behind them, or gone. */ night?: boolean }
let crowd: Crowd | null = null;
/** People in a row facing the camera, unless turned. */
async function look({ who, gap = 0.75, far = 5, eye = 1.5, at = 0.9, x = 0, turn = 0, t = 3, fov = 30, be, off, shot, night }: Look) {
  sun.intensity = night ? 0 : 9; r.toneMappingExposure = 0.36;
  const n = who.length, f3 = () => new Float32Array(n * 3), D = { count: n, pos: f3(), dir: f3(), up: f3(), speed: new Float32Array(n), seed: new Uint32Array(n), scale: new Float32Array(n), idle: new Uint8Array(n), cast: new Uint8Array(n), uniform: f3().fill(-1), trim: f3().fill(-1), act: new Float32Array(n * 12), tumble: new Float32Array(n * 5) };
  crowd?.dispose(); const c = (crowd = new Crowd(world, lit, scene, n));
  who.forEach(([cast, seed, speed = 0, idle = 0, scale = 1, act, uni, trim, tum], i) => {
    const a = Array.isArray(turn) ? turn[i]! : turn; D.pos.set([(i - (n - 1) / 2) * gap, 0, 0], i * 3); D.up[i * 3 + 1] = 1; D.dir.set([Math.sin(a), 0, Math.cos(a)], i * 3);
    D.cast[i] = cast; D.seed[i] = seed; D.speed[i] = speed; D.idle[i] = idle; D.scale[i] = scale; if (act) D.act.set(act, i * 12); if (uni) D.uniform.set(uni, i * 3); if (trim) D.trim.set(trim, i * 3); if (tum) D.tumble.set(tum, i * 5);
  });
  cam.fov = fov; cam.position.set(x, eye, far); cam.lookAt(x, at, 0); cam.updateProjectionMatrix();
  interface Inside { ready: boolean; P: People; meet(i: number, ...a: unknown[]): { body: number; head: number } }
  const F = c as unknown as { figures: Inside }, meet = F.figures.meet.bind(F.figures);
  if (be) F.figures.meet = (i, ...a) => { const w = meet(i, ...a), P = F.figures.P; return Object.assign(w, { body: P.bodies.findIndex((b) => b.name === be[i]![0]), head: P.heads.findIndex((h) => h.name === be[i]![1]) }); };
  for (let i = 0; i < 400 && !F.figures.ready; i++) { c.update(1 / 30, t, D, cam.position); await new Promise((q) => setTimeout(q, 20)); }
  const t9 = performance.now(); for (let i = 0; i < 9000 && (i < 3 || kinBusy()); i++) { newFrame(0.016); c.update(1 / 30, t, D, cam.position); if (i % 20 === 0) await new Promise((q) => setTimeout(q, 0)); } const sewn = Math.round(performance.now() - t9);
  for (let i = 0; i < 40; i++) c.update(1 / 30, t + i / 30, D, cam.position);
  c.ground = { up: new THREE.Vector3(0, 1, 0), gravity: 9.8, alt: (p) => p.y };
  for (const i of shot ?? []) { c.wound(i, new THREE.Vector3((i - (n - 1) / 2) * gap + 0.05, 1.2 * (scaleOf(c, i)), 0.3), 0.16, kinBlood(who[i]![0] - 16)); }
  for (const [i, l] of off ?? []) c.sever(i, l, new THREE.Vector3(1.2, 1, 1.5), kinBlood(who[i]![0] - 16));
  if (off || shot) for (let i = 0; i < 60; i++) c.update(1 / 30, t + 1.3 + i / 30, D, cam.position);
  const t0 = performance.now(); for (let i = 0; i < 30; i++) c.update(1 / 30, t + 1.3 + i / 30, D, cam.position); const cpu = (performance.now() - t0) / 30, t1 = performance.now();
  r.render(scene, cam); const g = r.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4));
  return { sewn, ready: F.figures.ready, cpu: +cpu.toFixed(3), draw: Math.round(performance.now() - t1), tris: r.info.render.triangles };
}
const scaleOf = (c: Crowd, i: number) => (c as unknown as { size: Float32Array }).size[i]!;
Object.assign(window, { look });
document.title = 'ready';
