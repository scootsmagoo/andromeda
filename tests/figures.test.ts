import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unpack } from '../src/render/figure-load';
import { Bone, Frame, gait, joints, pose, type Doing } from '../src/render/figure-pose';

const z = gunzipSync(readFileSync('src/assets/people.bin')), { meta, moves } = unpack(z.buffer.slice(z.byteOffset, z.byteOffset + z.byteLength) as ArrayBuffer), out = new Float32Array(23 * 12);
const doing = (o: Partial<Doing> = {}): Doing => ({ phase: 0, speed: 0, idle: 0, luck: 0.3, time: 5, act: null, o: 0, head: 1, ...o });
const at = (b: number) => [joints[b * 3]!, joints[b * 3 + 1]!, joints[b * 3 + 2]!] as const;
const bodies = meta.bodies.map((b) => [b.name, new Frame(b.joints)] as const);

describe('people of the towns', () => {
  it('come in enough shapes', () => {
    expect(meta.bodies.length).toBeGreaterThan(15); expect(meta.heads.length).toBeGreaterThan(12);
    for (const p of [...meta.bodies, ...meta.heads]) { expect(p.lods.length).toBe(3); expect(p.lods[2]!.t).toBeLessThan(p.lods[0]!.t / 5); }
    for (const cast of [0, 1, 2, 3, 4]) for (const sex of ['male', 'female']) expect(meta.bodies.some((b) => b.cast === cast && b.sex === sex), `${cast} ${sex}`).toBe(true);
  });
  it.each(bodies)('%s stands with both feet on the ground, arms down', (_, F) => {
    pose(F, moves, doing(), out, 0);
    for (const b of [Bone.footR, Bone.footL]) expect(Math.abs(at(b)[1] - F.ankle)).toBeLessThan(0.02);
    expect(at(Bone.handR)[1]).toBeLessThan(at(Bone.armR)[1] - 0.3); expect(at(Bone.handR)[0]).toBeGreaterThan(0); expect(at(Bone.handL)[0]).toBeLessThan(0);
    expect(out.every(Number.isFinite)).toBe(true);
  });
  it.each([[0.8], [1.3], [1.8], [3.4], [4.6]])('at %f m/s a planted foot stays about where it was put', (v) => {
    for (const luck of [0.2, 0.9]) for (const [, F] of [bodies[0]!, bodies[7]!, bodies.at(-1)!]) {
      const round = gait(moves, F.leg, v, luck).round, n = 80, dt = round / v / n; let slip = 0, count = 0, low = 9; const last: (number | null)[] = [null, null];
      for (let i = 0; i <= n; i++) {
        pose(F, moves, doing({ speed: v, luck, phase: i / n }), out, 0);
        [Bone.toeR, Bone.toeL].forEach((b, s) => { const [, y, zz] = at(b), over = y - F.at[b * 3 + 1]!; low = Math.min(low, over); if (over < 0.012) { if (last[s] !== null) { slip += Math.abs(zz - last[s]! - v * dt); count++; } last[s] = zz; } else last[s] = null; });
      }
      expect(low).toBeGreaterThan(-0.01); expect(count).toBeGreaterThan(8);
      // Metres a second of skating, against the speed they are going.
      expect(slip / count / dt / v).toBeLessThan(0.25);
    }
  });
  it('walks forwards', () => {
    const F = bodies[0]![1]; let fwd = 0;
    for (let i = 0; i < 60; i++) { pose(F, moves, doing({ speed: 1.3, phase: i / 60 }), out, 0); const a = [at(Bone.toeR), at(Bone.toeL)]; pose(F, moves, doing({ speed: 1.3, phase: (i + 0.5) / 60 }), out, 0); const b = [at(Bone.toeR), at(Bone.toeL)], s = a[0]![1] < a[1]![1] ? 0 : 1; fwd += b[s]![2] - a[s]![2]; }
    expect(fwd).toBeGreaterThan(0.3); // Facing -z, so the foot on the ground goes back, to +z.
  });
  it.each(bodies)('%s can put both hands where they are wanted', (_, F) => {
    const sh = F.at[Bone.armR * 3 + 1]!, act = Float32Array.from([0.18, sh - 0.2, -0.32, 1, -0.12, sh - 0.25, -0.36, 1, 0, 0, 0, 0]);
    pose(F, moves, doing({ act }), out, 0);
    // Targets are for the palm, a little past the wrist.
    for (const [b, k] of [[Bone.handR, 0], [Bone.handL, 4]] as const) { const p = at(b), d = Math.hypot(p[0] - act[k]!, p[1] - act[k + 1]!, p[2] - act[k + 2]!); expect(d).toBeLessThan(0.1); }
  });
  it.each([[3, 0.4, 0.75], [2, 0.05, 0.3], [1, 0.3, 0.75]])('crouch %f brings the hips down and leaves the feet', (c, lo, hi) => {
    const F = bodies[0]![1], act = new Float32Array(12); act[8] = c; pose(F, moves, doing({ act }), out, 0);
    expect(at(0)[1]).toBeGreaterThan(lo); expect(at(0)[1]).toBeLessThan(hi); expect(at(Bone.footL)[1]).toBeLessThan(0.22);
  });
});
