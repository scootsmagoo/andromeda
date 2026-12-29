import * as THREE from 'three';
import { Rng, hash32 } from '../../core/rng';
import { tangents } from '../../render/life-mesh';
import type { PlanetBody } from '../../render/planet';
import { seaPaint, type Look, type SeaU } from '../../render/seabed';
import { seaShape, type SeaKind } from '../../render/seaplants';
import { ITEM } from '../../universe/items';
import { Cells } from '../cells';
import { seaFx } from '../diving';
import type { Act, Ctx, Layer, Sight } from '../field';

/** What can be had off the bottom of the sea by somebody with a free hand. It grows back, as things on land do. */
type V3 = THREE.Vector3;
type Crop = 'clam' | 'sponge' | 'grapes';
interface Bit { id: number; crop: Crop; pos: V3; size: number; q: THREE.Quaternion; body: THREE.InstancedMesh | null; pearl: THREE.InstancedMesh | null; full: boolean; shut: number }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D = V(), M = new THREE.Matrix4(), UP = V(0, 1, 0), CELL = 36;
const SAY: Record<Crop, { name: string; act: string; id: string; lo: number; hi: number; hold: number }> = {
  clam: { name: 'Pearl', act: 'Reach in for the pearl', id: 'pearl', lo: 1, hi: 1, hold: 1.1 }, sponge: { name: 'Sponge', act: 'Cut the sponge loose', id: 'sponge', lo: 1, hi: 3, hold: 0.7 }, grapes: { name: 'Sea grapes', act: 'Pick the sea grapes', id: 'seagrape', lo: 2, hi: 5, hold: 0 },
};
export class Reef implements Layer {
  private cells: Cells<Bit> | null = null; private looks: Partial<Record<SeaKind, { mat: THREE.Material; geo: THREE.BufferGeometry | null; make: ReturnType<typeof seaShape> }>> = {}; private told = 0; private wait = 0;
  private u: SeaU = { uTime: { value: 0 }, uMe: { value: V(1e9) }, uMeR: { value: 1.2 }, uEye: { value: V(1e9) } };
  constructor(private body: PlanetBody, private c: Ctx) {
    if (!body.def.ocean) return;
    this.cells = new Cells(body.def.radius, CELL, hash32(body.def.seed, 0x9ea71), 74, (d, s) => this.make(d, s), (b) => { b.body?.removeFromParent(); b.pearl?.removeFromParent(); b.body?.dispose(); b.pearl?.dispose(); });
    const odd = body.def.type === 'exotic', look = (kind: SeaKind, l: Omit<Look, 'kind' | 'range'>) => { this.looks[kind] = { mat: seaPaint(c.world, body, { kind, range: 90, ...l }, this.u), geo: null, make: seaShape(kind) }; };
    look('clam', { loose: 0, a: [0.32, 0.27, 0.23], b: [0.62, 0.52, 0.46], rough: 0.6 }); look('pearl', { loose: 0, a: [0.8, 0.78, 0.76], b: [0.95, 0.93, 0.95], rough: 0.16, glow: 0.35 });
    look('tubes', { loose: 0, a: [0.45, 0.22, 0.02], b: [0.85, 0.52, 0.07], rough: 0.95 }); look('grapes', { loose: 0.12, soft: true, a: [0.05, 0.13, 0.03], b: odd ? [0.6, 0.3, 0.8] : [0.24, 0.62, 0.12], rough: 0.22, glow: 0.3 });
  }
  private make(mid: V3, seed: number): Bit | null {
    const { body } = this, r = new Rng(seed), [e, f] = tangents(mid), R = body.def.radius; if (!r.chance(0.7)) return null;
    const dir = mid.clone().multiplyScalar(R).addScaledVector(e, r.range(-0.42, 0.42) * CELL).addScaledVector(f, r.range(-0.42, 0.42) * CELL).normalize(), h = body.heightAt(dir), foul = body.def.type === 'toxic';
    if (h > -2.2 || h < -180) return null;
    // Pearls are worth going down for.
    const crop = r.weighted([['clam', h < -7 && !foul ? (h < -30 ? 4 : 1.6) : 0], ['sponge', h < -5 ? 2.4 : 0], ['grapes', h > -28 ? 3 : 0]] as const), size = r.range(0.85, 1.3) * (crop === 'sponge' ? 0.9 : crop === 'grapes' ? 1.5 : 1);
    return { id: seed >>> 0, crop, pos: dir.setLength(R + h - 0.02), size, q: new THREE.Quaternion().setFromUnitVectors(UP, D.copy(dir).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r.range(0, 6.28))), body: null, pearl: null, full: true, shut: 0 };
  }
  private mesh(kind: SeaKind, b: Bit) {
    const l = this.looks[kind]!; if (!l.geo) return null;
    const m = new THREE.InstancedMesh(l.geo, l.mat, 1); m.position.copy(b.pos); m.frustumCulled = false; m.receiveShadow = m.castShadow = true; m.setColorAt(0, new THREE.Color(1, 1, 1)); this.body.group.add(m); return m;
  }
  /** The seat of it says whether anything is left: a sponge to its stump, a string without its beads, a clam that has made up its mind. */
  private show(b: Bit) {
    const g = this.c.touch.touched.grown(b.id); b.full = g >= 1; const k = b.full ? 1 : 0.3 + 0.45 * g;
    if (b.body) { b.body.setMatrixAt(0, M.compose(V(), b.q, V(b.size, b.size, b.size).multiply(b.crop === 'clam' ? V(1, b.full ? 1 : 0.62, 1) : V(1, k, 1)))); b.body.instanceMatrix.needsUpdate = true; }
    if (b.pearl) { b.pearl.visible = b.full; b.pearl.setMatrixAt(0, M.compose(V(), b.q, V(b.size, b.size, b.size))); b.pearl.instanceMatrix.needsUpdate = true; }
  }
  update(dt: number, c: Ctx) {
    if (!this.cells) return;
    this.told -= dt; this.u.uTime!.value = c.time % 3600;
    const near = !!c.walker && !c.room && c.near.length() - this.body.def.radius < 25; this.cells.update(dt, near && this.body.heightAt(D.copy(c.near).normalize()) < 12 ? c.near : null);
    if (!near) return;
    for (const l of Object.values(this.looks)) if (!l.geo) { const s = l.make.next(); if (s.done) l.geo = s.value; break; }
    if ((this.wait -= dt) > 0) return; this.wait = 0.5;
    for (const b of this.cells) { b.body ??= this.mesh(b.crop === 'clam' ? 'clam' : b.crop === 'sponge' ? 'tubes' : 'grapes', b); if (b.crop === 'clam') b.pearl ??= this.mesh('pearl', b); this.show(b); }
  }
  private take(b: Bit) {
    const c = this.c, S = SAY[b.crop], n = new Rng(hash32(b.id, Math.round(c.time))).int(S.lo, S.hi), up = V().copy(b.pos).normalize();
    c.touch.touched.pick(b.id); this.show(b); c.pack.add(S.id, n); c.audio.rap(b.crop === 'clam' ? 'china' : 'soft', 0.6, 2); c.say(`${ITEM[S.id]!.name}${n > 1 ? ` x${n}` : ''}`, b.crop === 'clam' ? 'It shut as soon as your hand was out. Good manners' : ITEM[S.id]!.note);
    seaFx?.silt(V().copy(b.pos).addScaledVector(up, 0.2), 6, 0.2); seaFx?.bubble(V().copy(b.pos).addScaledVector(up, 0.35), 9, 0.2, 0.014);
  }
  acts(feet: V3): Act[] {
    const out: Act[] = []; if (this.cells) for (const b of this.cells) if (b.full && b.body && b.pos.distanceTo(feet) < 3) { const S = SAY[b.crop]; out.push({ key: `reef${b.id}`, pos: V().copy(b.pos).addScaledVector(D.copy(b.pos).normalize(), 0.35), reach: 2.3, label: S.act, ...(S.hold ? { hold: S.hold } : {}), do: () => this.take(b) }); }
    return out;
  }
  scan(feet: V3) {
    if (!this.cells || feet.length() - this.body.def.radius > 1) return null;
    const l = [...this.cells].filter((b) => b.full && b.pos.distanceTo(feet) < 90); if (!l.length) return null;
    this.told = 25; const n = (k: Crop) => l.filter((b) => b.crop === k).length, w = [n('clam') && (n('clam') > 1 ? `${n('clam')} clams with something in them` : 'a clam with something in it'), n('sponge') && 'sponge', n('grapes') && 'sea grapes'].filter(Boolean); return `On the bottom: ${w.join('; ')}`;
  }
  sights(feet: V3): Sight[] { return this.told > 0 && this.cells ? [...this.cells].filter((b) => b.full).map((b) => ({ b, d: b.pos.distanceTo(feet) })).sort((a, b) => a.d - b.d).slice(0, 5).map(({ b }) => ({ key: `reef${b.id}`, pos: b.pos, label: SAY[b.crop].name })) : []; }
  dispose() { this.cells?.clear(); for (const l of Object.values(this.looks)) l.mat.dispose(); }
}
