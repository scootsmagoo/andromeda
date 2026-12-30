import * as THREE from 'three';
import { TAU, type Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { Life } from './life';
import { Ground, type Herd } from './life-ground';
import type { PlanetBody } from './planet';
import { K, Kit } from './stationkit';
import { thingMat } from './things';
import type { World } from './world';

const BONE: Rgb = [0.52, 0.46, 0.35], STONE: Rgb = [0.13, 0.12, 0.11], RED: Rgb = [0.34, 0.05, 0.02], WOOD: Rgb = [0.16, 0.1, 0.06], POSTS = 9, MOST = 5;
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4(), S = new THREE.Vector3();

/** What the territorial leave about: a nest, and a ring of bones on sticks just where they stop being patient. Two meshes for the lot. */
export class Dens {
  private posts: THREE.InstancedMesh | null = null; private nests: THREE.InstancedMesh | null = null; private at = new THREE.Vector3(); private had = ''; private wait = 0;
  constructor(private body: PlanetBody, private world: World) {}
  private make() {
    const post = new Kit(), nest = new Kit(), r = new Rng(0xde4);
    post.mat(WOOD, K.box, 1).rod([0, -0.3, 0], [0.08, 1.25, 0.03], 0.055, 6, 0.035, true); post.mat(WOOD, K.box, 2).rod([-0.03, 0.72, 0], [0.42, 1.02, 0.1], 0.03, 5, 0.02, true);
    post.mat(BONE, K.box, 3).ball(0.09, 1.36, 0.02, 0.13, 10, 0.11); post.rod([0.09, 1.31, 0.08], [0.1, 1.25, 0.26], 0.075, 6, 0.045, true); for (const s of [-1, 1]) post.rod([0.09 + s * 0.09, 1.43, 0], [0.09 + s * 0.24, 1.62, -0.05], 0.03, 5, 0.008, true);
    post.mat(RED, K.box, 4).ball(0.03, 0.66, 0.02, 0.075, 8, 0.05); post.mat(BONE, K.box, 5); for (let i = 0; i < 4; i++) { const a = i * 1.7; post.rod([Math.cos(a) * 0.12, 0.03, Math.sin(a) * 0.12], [Math.cos(a + 0.6) * 0.5, 0.05, Math.sin(a + 0.6) * 0.5], 0.03, 5, 0.022, true); }
    post.mat(STONE, K.box, 6); for (let i = 0; i < 6; i++) post.ball(Math.cos(i * 1.05) * 0.19, 0.02, Math.sin(i * 1.05) * 0.19, 0.11 + 0.03 * (i % 3), 6, 0.09);
    // Whatever was lying about, pushed into a ring by something sitting down in it.
    for (let i = 0; i < 46; i++) { const a = r.range(0, TAU), q = r.range(1.15, 1.75), y = 0.32 * Math.max(0, 1 - Math.abs(q - 1.45) * 2.6), l = r.range(0.4, 0.85), t = a + Math.PI / 2 + r.range(-0.4, 0.4); nest.mat(i % 7 ? WOOD : BONE, K.box, i).rod([Math.cos(a) * q - Math.cos(t) * l, y * r.range(0.2, 1), Math.sin(a) * q - Math.sin(t) * l], [Math.cos(a) * q + Math.cos(t) * l, y * r.range(0.4, 1.3), Math.sin(a) * q + Math.sin(t) * l], 0.04, 5, 0.025, true); }
    nest.mat([0.4, 0.42, 0.36], K.box, 9); for (let i = 0; i < 3; i++) nest.ball(Math.cos(i * 2.1) * 0.27, 0.17, Math.sin(i * 2.1) * 0.27, 0.19, 12, 0.25);
    nest.mat(BONE, K.box, 8); for (let i = 0; i < 9; i++) { const a = r.range(0, TAU), q = r.range(2, 3.4), t = r.range(0, TAU); nest.rod([Math.cos(a) * q, 0.04, Math.sin(a) * q], [Math.cos(a) * q + Math.cos(t) * 0.5, 0.07, Math.sin(a) * q + Math.sin(t) * 0.5], 0.04, 5, 0.03, true); }
    const mat = thingMat(this.world, this.body.lit).mat, put = (g: THREE.BufferGeometry, n: number) => { const m = new THREE.InstancedMesh(g, mat, n); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.body.group.add(m); return m; };
    this.posts = put(post.build(), POSTS * MOST); this.nests = put(nest.build(), MOST);
  }
  private near: { h: Herd; g: Ground }[] = [];
  update(dt: number, p: THREE.Vector3, life: Life) {
    if (life.danger === 'calm' || (this.wait -= dt) > 0) return; this.wait = 1.1; const N = this.near; N.length = 0;
    for (const g of life.grazers) if (g.spec.nature?.bold && g.spec.nature.kind === 'territorial') for (const h of g.herds) if (h.o.distanceToSquared(p) < 320 * 320 && N.length < MOST) N.push({ h, g });
    const key = N.map((x) => x.h.key).join(); if (key === this.had) return; this.had = key;
    if (!N.length) { if (this.posts) this.posts.count = this.nests!.count = 0; return; }
    if (!this.posts) this.make(); this.at.copy(N[0]!.h.o); let i = 0;
    const set = (m: THREE.InstancedMesh, k: number, h: Herd, x: number, z: number, s: number, turn: number) => {
      h.dirAt(x, z, P); const H = this.body.heightAt(P); if (life.sea && H < 0.3) s = 0; Y.copy(P); P.multiplyScalar(life.R + H).sub(this.at); X.crossVectors(Y, h.n).normalize().applyAxisAngle(Y, turn); Z.crossVectors(X, Y); m.setMatrixAt(k, M.makeBasis(X, Y, Z).scale(S.setScalar(Math.max(1e-4, s))).setPosition(P));
    };
    N.forEach(({ h, g }, j) => {
      const r = new Rng(hash32(g.spec.seed, h.dir.x * 1e6)), w = g.spec.nature!.strike, big = Math.min(2, 0.7 + 0.35 * g.spec.size); set(this.nests!, j, h, 0, 0, big, r.range(0, TAU));
      for (let q = 0; q < POSTS; q++) { const a = ((q + r.range(-0.25, 0.25)) / POSTS) * TAU, d = w * r.range(0.94, 1.06); set(this.posts!, i++, h, Math.cos(a) * d, Math.sin(a) * d, r.range(0.8, 1.2), r.range(0, TAU)); }
    });
    for (const [m, n] of [[this.posts!, i], [this.nests!, N.length]] as const) { m.count = n; m.position.copy(this.at); m.instanceMatrix.needsUpdate = true; }
  }
  dispose() { for (const m of [this.posts, this.nests]) if (m) { this.body.group.remove(m); m.geometry.dispose(); m.dispose(); } }
}
