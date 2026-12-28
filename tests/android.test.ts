/// <reference types="node" />
import { readFileSync, statSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { B, buildSkeleton } from '../src/render/android';
import { onlyOn, unpackBody } from '../src/render/android-body';
import { DIG, digits, LID } from '../src/render/android-skin';

const file = (n: string) => new URL(`../src/assets/${n}`, import.meta.url);
const raw = gunzipSync(readFileSync(file('android.bin'))), g = unpackBody(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);

describe('the modelled android', () => {
  it('stands as tall as it should, feet on the ground, within its budget', () => {
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.min.y).toBeGreaterThan(-0.01);
    expect(b.min.y).toBeLessThan(0.01);
    expect(b.max.y).toBeGreaterThan(1.72);
    expect(b.max.y).toBeLessThan(1.8);
    expect(b.max.x).toBeCloseTo(-b.min.x, 1);
    expect(g.index!.count / 3).toBeLessThan(42000);
    expect(['android.bin', 'android-shape.avif', 'android-paint.avif', 'android-stuff.avif'].reduce((s, n) => s + statSync(file(n)).size, 0)).toBeLessThan(2.5e6);
  });
  it('hangs every vertex on bones that exist, whole', () => {
    const s = g.getAttribute('skinIndex'), w = g.getAttribute('skinWeight'), n = buildSkeleton().length, uses = new Set<number>();
    for (let i = 0; i < s.count; i++) {
      let t = 0;
      for (let c = 0; c < 4; c++) { t += w.getComponent(i, c); if (w.getComponent(i, c) > 0) uses.add(s.getComponent(i, c)); }
      expect(Math.abs(t - 1)).toBeLessThan(0.01);
    }
    expect(Math.max(...uses)).toBeLessThan(n);
    for (const b of [B.head, B.handR, B.handL, B.toeL, B.tail, LID, LID + 3, DIG[0], DIG[1] + 14]) expect(uses.has(b)).toBe(true);
    let far = 0;
    const p = g.getAttribute('position').array, ix = g.index!.array;
    for (let i = 0; i < ix.length; i += 3) far = Math.max(far, Math.hypot(p[ix[i]! * 3]! - p[ix[i + 1]! * 3]!, p[ix[i]! * 3 + 1]! - p[ix[i + 1]! * 3 + 1]!, p[ix[i]! * 3 + 2]! - p[ix[i + 1]! * 3 + 2]!));
    expect(far).toBeLessThan(0.35);
  });
  it('gives the first-person view arms and nothing else', () => {
    const arms = onlyOn(g, (b) => b >= DIG[0]);
    expect(arms.index!.count).toBeGreaterThan(3000);
    expect(arms.index!.count).toBeLessThan(g.index!.count / 3);
  });
  it('closes both hands alike', () => {
    const b = buildSkeleton();
    for (const [f, s] of [[B.fingR, 1], [B.fingL, -1]] as const) for (const k of [0, 1]) b[f + k]!.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s * 1.1);
    digits(b, [B.fingR, B.fingL]);
    b[0]!.updateMatrixWorld(true);
    const tip = (i: number) => b[i]!.getWorldPosition(new THREE.Vector3());
    for (let j = 0; j < 15; j++) { const r = tip(DIG[0] + j), l = tip(DIG[1] + j); expect(r.x).toBeCloseTo(-l.x, 4); expect(r.y).toBeCloseTo(l.y, 4); expect(r.z).toBeCloseTo(l.z, 4); }
  });
});
