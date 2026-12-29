import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { Dealings, freshPurse } from '../src/game/dealings';
import type { SaveData } from '../src/game/save';
import { BattleMoon } from '../src/render/battlemoon';
import { DEATHSTAR, ESCORT, outrage, souls, warning } from '../src/universe/deathstar';
import { starsNear } from '../src/universe/galaxy';
import { losePlanet, loseStation, lossesAt, reckon, restoreAll, type Losses } from '../src/universe/lost';
import { generateSystem, isGiant, pristine } from '../src/universe/system';

const STARS = starsNear([200, 0, 200], 60, 60), settled = STARS.map((s) => pristine(s)).filter((s) => s.civ.stations.length);
let book: Losses = {};
const clean = () => { book = {}; reckon(book); };
afterEach(clean);

describe('worlds that are gone', () => {
  it('leave a small hot lump in the same place, with nobody on it', () => {
    clean();
    for (const star of STARS.slice(0, 20)) {
      const was = generateSystem(star);
      was.planets.forEach((p) => losePlanet(star, p.id, 1));
      const now = generateSystem(star);
      expect(now.planets.length).toBe(was.planets.length);
      now.planets.forEach((p, i) => {
        const w = was.planets[i]!;
        expect([p.id, p.pos, p.parent]).toEqual([w.id, w.pos, w.parent]);
        expect(p.radius).toBeLessThan(w.radius); expect(p.cities).toEqual([]); expect(souls(p)).toBe(0);
        expect(p.rubble!.was).toBe(w.name); expect(p.rubble!.giant).toBe(isGiant(w)); expect(p.atmosphere).toBeNull();
      });
      expect(now.civ.stations).toEqual([]);
    }
  });
  it('take the stations over them along, and no others', () => {
    clean();
    expect(settled.length).toBeGreaterThan(0);
    for (const s of settled) {
      const st = s.civ.stations[0]!;
      losePlanet(s.star, st.planet, 1);
      expect(generateSystem(s.star).civ.stations.map((q) => q.id)).toEqual(s.civ.stations.filter((q) => q.planet !== st.planet).map((q) => q.id));
    }
  });
  it('come back exactly as they were, and the list survives a save', () => {
    clean();
    const s = settled[0]!, before = JSON.stringify(generateSystem(s.star));
    losePlanet(s.star, 0, 5); losePlanet(s.star, 0, 9); loseStation(s.star, s.civ.stations.at(-1)!.id);
    expect(lossesAt(s.star)!.planets).toEqual([{ id: 0, at: 5 }]);
    const after = JSON.stringify(generateSystem(s.star)); expect(after).not.toBe(before);
    expect(JSON.stringify(pristine(s.star))).toBe(before);
    reckon(JSON.parse(JSON.stringify(book))); expect(JSON.stringify(generateSystem(s.star))).toBe(after);
    expect(restoreAll()).toEqual({ planets: 1, stations: 1 });
    expect(JSON.stringify(generateSystem(s.star))).toBe(before);
    expect(restoreAll()).toEqual({ planets: 0, stations: 0 });
  });
  it('are asked about first, and held against you after', () => {
    const lived = settled.flatMap((s) => s.planets.filter((p) => p.cities.length).map((p) => ({ p, holder: s.civ.faction!.id })))[0]!, empty = settled[0]!.planets.find((p) => !souls(p))!;
    expect(souls(lived.p)).toBeGreaterThan(1000); expect(warning(lived.p, null, 1)).toContain('People live there'); expect(warning(empty, null, 0)).toContain('Nobody lives there');
    expect(warning(lived.p, 'Port Murk', 0)).toContain('Port Murk');
    expect(Math.min(...outrage(lived.p, lived.holder))).toBe(outrage(lived.p, lived.holder)[lived.holder]);
    expect(Math.max(...outrage(lived.p, lived.holder))).toBeLessThan(Math.min(...outrage(empty)));
  });
});

describe('the death star', () => {
  const rig = () => { const p = freshPurse(), d = new Dealings({ purse: p } as SaveData, () => {}, () => {}); return { p, d }; };
  it('costs what it says, less for the owner of a Sovereign, and nothing to a cheat', () => {
    const { p, d } = rig(); d.port = {} as never;
    p.credits = DEATHSTAR.cost - 1; d.buyMoon(); expect(p.flag).toBeNull(); expect(p.credits).toBe(DEATHSTAR.cost - 1);
    p.credits = DEATHSTAR.cost + 5; d.buyMoon('  Oh No '); expect(p.flag).toMatchObject({ name: 'Oh No', moon: true }); expect(p.credits).toBe(5);
    p.credits = 1e9; d.buyMoon(); expect(p.credits).toBe(1e9);
    const q = rig(); q.p.flag = { name: 'Biscuit', hull: 0.4, shield: 0, morale: null }; expect(q.d.moonCost).toBeLessThan(DEATHSTAR.cost);
    q.d.giveMoon(); expect(q.p.flag).toMatchObject({ name: 'Biscuit', hull: 1, moon: true });
  });
  it('comes with an escort', () => { expect(ESCORT.length).toBeGreaterThan(9); });
  it('turns its dish on anything, from any way up, and stops there', () => {
    const v = (a: number, b: number) => new THREE.Vector3(Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)), dish = BattleMoon.heading, id = new THREE.Quaternion(), q = new THREE.Quaternion(), to = new THREE.Quaternion();
    // Which way the dish faces when nothing has been turned: whatever is left where it lies.
    const face = (r: THREE.Quaternion, d: THREE.Vector3) => dish(d, r, new THREE.Quaternion()).angleTo(r);
    for (let i = 0; i < 200; i++) {
      const d = v(i * 2.4, Math.asin(-1 + (2 * i + 1) / 200)); q.copy(id).setFromAxisAngle(v(i * 1.7, i * 0.9), i);
      let t = 0; for (; t < 600 && face(q, d) > 0.01; t++) q.rotateTowards(dish(d, q, to), (1 / 30) * 0.17);
      expect(t, `${i}`).toBeLessThan(570);
    }
  });
});
