import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Afloat, afloat } from '../src/game/afloat';
import { SLED, thrust } from '../src/game/sled';
import { SWIM, sea, stroke, surge, swell, type Stroke } from '../src/game/swimming';
import type { PlanetBody } from '../src/render/planet';
import { suitDepth } from '../src/universe/bench';
import { RATED, crush, plight, rated, strain } from '../src/universe/pressure';
import { SMALL_ARM } from '../src/universe/smallarms';
import { wetArm, wetted } from '../src/universe/wetarms';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), up = V(0, 1, 0);
/** Swims for some seconds; `y` is how deep the feet are, less than nothing being out. */
const swim = (o: Partial<Stroke>, secs: number, from = 5, v = V()) => { let deep = from; for (let t = 0; t < secs; t += 1 / 60) { stroke(v, { ahead: V(0, 0, -1), right: V(1), up, x: 0, z: 0, lift: 0, rush: false, deep, gravity: 9.8, ...o }, 1 / 60); deep -= v.y / 60; } return { v, deep }; };

describe('swimming', () => {
  it('goes at a pace, and faster with the jetpack', () => {
    const a = swim({ z: 1 }, 4).v.length(), b = swim({ z: 1, rush: true }, 4).v.length();
    expect(a).toBeGreaterThan(SWIM.pace * 0.9); expect(a).toBeLessThan(SWIM.pace * 1.05); expect(b).toBeGreaterThan(SWIM.rush * 0.9);
  });
  it('glides on after the last stroke, and then stops', () => {
    const v = V(0, 0, -3); swim({}, 0.5, 5, v); expect(v.length()).toBeGreaterThan(1.8); swim({}, 6, 5, v); expect(v.length()).toBeLessThan(0.1);
  });
  it('goes where it looks', () => { const { v } = swim({ z: 1, ahead: V(0, -0.8, -0.6) }, 3); expect(v.y).toBeLessThan(-2); });
  it('does not dive for a glance at the feet', () => { const { deep } = swim({ z: 1, ahead: V(0, -0.4, -0.92) }, 4, 0); expect(Math.abs(deep)).toBeLessThan(0.3); });
  it('comes up on Space and stays at the top', () => { const { deep } = swim({ lift: 1 }, 10, 8); expect(Math.abs(deep)).toBeLessThan(0.35); });
  it('stays down when left alone', () => { const { deep } = swim({}, 8, 6); expect(deep).toBeGreaterThan(5.5); });
  it('a big splash from high up is taken off gently', () => { const v = V(0, -30, 0); let worst = 0, was = 30; for (let t = 0; t < 2; t += 1 / 60) { stroke(v, { ahead: V(0, 0, -1), right: V(1), up, x: 0, z: 0, lift: 0, rush: false, deep: 4, gravity: 9.8 }, 1 / 60); worst = Math.max(worst, was - v.length()); was = v.length(); } expect(v.length()).toBeLessThan(6); expect(worst).toBeLessThan(8); });
  it('is moved about less, the deeper it is', () => { const a = V(), b = V(); surge(V(1, 2, 3), up, 0.5, 7, 1, a); surge(V(1, 2, 3), up, 30, 7, 1, b); expect(b.length()).toBeLessThan(a.length() * 0.1); expect(Math.abs(a.dot(up))).toBeLessThan(1e-9); });
  it('has a swell of a sensible size', () => { for (let t = 0; t < 40; t += 0.7) expect(Math.abs(swell(V(t * 9, 4, t), t, 1))).toBeLessThan(0.3); expect(swell(V(3, 4, 5), 9, 0)).toBeCloseTo(0); });
});

describe('depth', () => {
  it('every set of plates goes deeper than the last', () => { for (let i = 1; i < RATED.length; i++) expect(rated(i)).toBeGreaterThan(rated(i - 1)); expect(rated(-3)).toBe(RATED[0]); expect(rated(99)).toBe(RATED[RATED.length - 1]); expect(suitDepth({} as never)).toBe(RATED[0]); });
  it('says something before it does something', () => {
    expect(plight(strain(20, 60))).toBe(0); expect(plight(strain(55, 60))).toBe(1); expect(plight(strain(61, 60))).toBe(2);
    expect(crush(strain(60, 60))).toBe(0); expect(crush(strain(66, 60))).toBeGreaterThan(0); expect(crush(strain(66, 60))).toBeLessThan(4); expect(crush(strain(900, 60))).toBeLessThanOrEqual(14);
  });
  it('counts for more on a heavy world', () => { expect(strain(50, 60, 19)).toBeGreaterThan(strain(50, 60, 9.8)); expect(strain(-4, 60)).toBe(0); });
  it('a sled goes deeper than any suit', () => { expect(SLED.rated).toBeGreaterThan(rated(9)); });
});

describe('weapons in the water', () => {
  it('rails, discs and light work, fire does not', () => { for (const id of ['rail', 'disc', 'sidearm'] as const) expect(wetArm(id)).toBe(true); expect(wetArm(null)).toBe(false); const dry = Object.values(SMALL_ARM).filter((a) => !wetArm(a.id)); expect(dry.length).toBeGreaterThan(0); });
  it('nothing reaches further than in the air', () => { for (const a of Object.values(SMALL_ARM)) if (wetArm(a.id)) { expect(wetted(a).range).toBeLessThanOrEqual(a.range); expect(wetted(a)).toBe(wetted(a)); } });
});

describe('things that float', () => {
  const R = 1e6, body = { def: { radius: R, ocean: { wave: 1 } } } as unknown as PlanetBody, size = { radius: 11, clearance: 2.65 };
  it('a ship wants water under her', () => { expect(Afloat.fits(body, -2, 2.65)).toBe(false); expect(Afloat.fits(body, -9, 2.65)).toBe(true); expect(Afloat.fits(body, -9, 12)).toBe(false); });
  it('rides the swell without turning over or wandering off', () => {
    const at = V(0, R + 1, 0); afloat.settle(body, at, new THREE.Quaternion(), size);
    for (sea.t = 0; sea.t < 60; sea.t += 0.05) { afloat.bob(0.05); expect(afloat.pos.distanceTo(at)).toBeLessThan(0.4); expect(V(0, 1, 0).applyQuaternion(afloat.quat).y).toBeGreaterThan(0.98); }
  });
  it('keeps swimmers out of the hull, and lets them by', () => { const p = V(0.3, R + 0.5, 1); expect(afloat.push(p, 0.6)).toBe(true); expect(Math.hypot(p.x, p.y - R - 1)).toBeGreaterThan(1); const q = V(30, R, 1), was = q.clone(); expect(afloat.push(q, 0.6)).toBe(false); expect(q.distanceTo(was)).toBe(0); afloat.leave(); expect(afloat.push(V(0.3, R + 0.5, 1), 0.6)).toBe(false); });
  it('a sled gets up to speed, goes where it points, and falls when it leaves the water', () => {
    const v = V(), f = V(0, 0, -1), k = { go: 1, lift: 0, rush: false, wet: 1, gravity: 9.8 }; for (let i = 0; i < 300; i++) thrust(v, f, up, k, 1 / 60); expect(v.length()).toBeCloseTo(SLED.pace, 0);
    for (let i = 0; i < 400; i++) thrust(v, f, up, { ...k, rush: true }, 1 / 60); expect(v.length()).toBeGreaterThan(SLED.rush * 0.95); const g = V(-1, 0, 0); for (let i = 0; i < 120; i++) thrust(v, g, up, k, 1 / 60); expect(v.clone().normalize().dot(g)).toBeGreaterThan(0.97);
    const y = v.y; thrust(v, g, up, { ...k, wet: 0 }, 0.5); expect(v.y).toBeLessThan(y - 4);
  });
});
