import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Rng } from '../src/core/rng';
import { lift } from '../src/render/traffic';
import { Flight, berthing, type FlightInput } from '../src/game/flight';
import { DeckFooting } from '../src/game/footing';
import { Walker } from '../src/game/walker';
import { HomeDeck, hasCabin } from '../src/render/home';
import { PrizeDeck } from '../src/render/prize';
import { PIRATES, type ShipClass } from '../src/render/hulls';
import type { World } from '../src/render/world';
import { MODELS } from '../src/universe/arms';

const V = THREE.Vector3, UP = new V(0, 1, 0);
const world = () => ({ scene: new THREE.Scene(), fx: new THREE.Scene(), camPos: new V() }) as unknown as World;
const CLASSES: ShipClass[] = ['shuttle', 'courier', 'gunship', 'freighter', 'hauler', 'barge', 'capital'];

/** Somebody with no idea what they are doing and their thumb on the space bar. */
function rampage(deck: PrizeDeck, seed: number, secs: number) {
  const on = new DeckFooting(deck), w = new Walker(on), rng = new Rng(seed), p = new V();
  w.third = false;
  w.enter(deck.airlock.pos, deck.airlock.face);
  let turn = 0, jet = true, high = 0, moved = 0;
  for (let t = 0; t < secs; t += 1 / 30) {
    if (rng.next() < 0.03) turn = rng.range(-0.12, 0.12);
    if (rng.next() < 0.02) jet = !jet;
    const was = p.copy(w.pos).clone();
    deck.movers = [w.pos];
    deck.tick(1 / 30);
    w.update(1 / 30, { lookX: turn, lookY: 0, x: 0, z: 1, sprint: true, jump: w.grounded && rng.next() < 0.3, jet });
    moved += was.distanceTo(w.pos);
    const room = deck.whereIs(w.pos), roof = on.ceiling(w.pos);
    if (!room) return `outside at ${w.pos.toArray().map((x) => x.toFixed(2))} after ${t.toFixed(1)} s`;
    if (w.pos.y + 1.7 > roof) return `head through the ceiling of ${room}: ${w.pos.y.toFixed(2)} under ${roof.toFixed(2)}`;
    high = Math.max(high, w.pos.y);
  }
  return moved > secs ? '' : `stuck: ${moved.toFixed(1)} m`;
}

describe('ceilings', () => {
  it('keep a jetpack inside every ship that can be boarded', () => {
    for (const cls of CLASSES) for (const faction of [0, PIRATES]) for (const seed of [5, 81]) {
      const d = new PrizeDeck(world(), { id: 'x', name: 'Test', cls, faction, seed, hullRadius: 20, hullHalf: new V(6, 4, 17), guestRadius: 11, guestClearance: 2.4 });
      expect(rampage(d, seed + 1, 60), `${cls} ${faction} ${seed}`).toBe('');
      d.dispose();
    }
  });
  it('keep it inside your own ships too', () => {
    for (const { id } of MODELS.filter((m) => hasCabin(m.id))) {
      const h = new HomeDeck(world(), { model: id, name: 'Kettle', seed: 5, hullRadius: 12, hullHalf: new V(5, 3, 9) });
      expect(rampage(h, 3, 60), id).toBe('');
      h.dispose();
    }
  });
  it('bring back anybody who is somehow on the roof', () => {
    const d = new PrizeDeck(world(), { id: 'x', name: 'Test', cls: 'freighter', faction: 0, seed: 5, hullRadius: 20, hullHalf: new V(6, 4, 17), guestRadius: 11, guestClearance: 2.4 });
    const w = new Walker(new DeckFooting(d));
    w.enter(d.airlock.pos, d.airlock.face);
    w.pos.y += 25;
    for (let i = 0; i < 90; i++) w.update(1 / 30, { lookX: 0, lookY: 0, x: 0, z: 0, sprint: false, jump: false, jet: false });
    expect(d.whereIs(w.pos)).not.toBeNull();
    expect(w.grounded).toBe(true);
  });
});

const space = () => {
  const far = { pos: new V(1e9, 0, 0), quat: new THREE.Quaternion(), def: { radius: 6e6 }, giant: false, atmoTop: 1e5, groundHeight: () => 0, toLocal: (p: THREE.Vector3, o: THREE.Vector3) => o.copy(p) };
  return { nearest: far, planets: [far], findNearest: () => far, sys: { starRadius: 1, star: { kind: 'yellow' } } } as unknown as World;
};
const HANDS: FlightInput = { x: 0, y: 0, roll: 0, lift: 0, throttleUp: false, throttleDown: false, boost: false };
const setOff = (away: number, vel: [number, number, number]) => {
  const f = new Flight(space()), ship = { pos: new V(5e8, 0, -away), quat: new THREE.Quaternion(), half: new V(20, 15, 60), radius: 65 };
  f.pos.set(5e8, 0, 0);
  f.hulls = [ship];
  const fly = (secs: number, inp: FlightInput, each: () => void = () => {}) => { for (let t = 0; t < secs; t += 1 / 60) { ship.pos.addScaledVector(new V(...vel), 1 / 60); f.carry(); f.update(1 / 60, inp); each(); } };
  return { f, ship, fly };
};

describe('going over to another ship', () => {
  it('stops beside it, however fast it is going, and stays there', () => {
    for (const vel of [[0, 0, 0], [300, 0, 0], [-200, 90, 900], [0, 0, -1400]] as [number, number, number][]) for (const away of [900, 9000, 25000]) {
      const { f, ship, fly } = setOff(away, vel), tell = `${vel} from ${away}`;
      f.vel.set(0, 0, -9000);
      f.tail = ship;
      let least = Infinity;
      fly(45, HANDS, () => { least = Math.min(least, f.gapTo(ship)); });
      expect(f.beside, tell).toBe(true);
      expect(Math.abs(f.gapTo(ship) - berthing(ship)), tell).toBeLessThan(30);
      expect(f.vel.distanceTo(new V(...vel)), tell).toBeLessThan(5);
      if (away > 5000) expect(least, tell).toBeGreaterThan(20);
    }
  });
  it('gives the controls back to a firm hand, without a lurch', () => {
    const { f, ship, fly } = setOff(3000, [300, 0, 0]);
    f.tail = f.pace = ship;
    fly(40, HANDS);
    fly(0.1, { ...HANDS, roll: 1 });
    expect(f.tail).toBeNull();
    const gap = f.gapTo(ship);
    fly(5, HANDS);
    expect(Math.abs(f.gapTo(ship) - gap)).toBeLessThan(30);
  });
  it('slows down by hand for a ship that has been picked out, and never goes through it', () => {
    const { f, ship, fly } = setOff(12000, [0, 0, -250]);
    f.pace = ship;
    f.vel.set(0, 0, -5000);
    let at20 = 0, t = 0;
    fly(60, { ...HANDS, throttleUp: true }, () => { t += 1 / 60; if (t < 20) at20 = f.gapTo(ship); });
    expect(at20).toBeLessThan(400);
    expect(f.pos.z).toBeGreaterThan(ship.pos.z + 30);
    expect(f.vel.distanceTo(new V(0, 0, -250))).toBeLessThan(30);
  });
  it('leaves as fast as ever', () => {
    const { f, ship, fly } = setOff(300, [0, 0, 0]);
    f.pace = ship;
    f.quat.setFromAxisAngle(UP, Math.PI);
    fly(6, { ...HANDS, throttleUp: true });
    expect(f.gapTo(ship)).toBeGreaterThan(5000);
  });
});

describe('a number that is not one', () => {
  it('never comes out of how hard to climb, not even under the ground with no floor', () => {
    for (const floor of [0, 60, 420]) for (const over of [-500, -3, -1e-9, 0, 30, 1000]) { const v = lift(over, floor); expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(360); }
    expect(lift(0, 60)).toBe(90); expect(lift(210, 420)).toBe(45);
  });
  it('does not spread from another ship to this one', () => {
    const { f, ship, fly } = setOff(40, [0, 0, 0]);
    ship.pos.set(NaN, NaN, NaN);
    fly(1, HANDS);
    expect(Number.isFinite(f.pos.x + f.pos.y + f.pos.z + f.vel.length())).toBe(true);
  });
  it('is thrown away if it turns up all the same, and she flies on', () => {
    const { f, fly } = setOff(4000, [0, 0, 0]), warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fly(0.5, HANDS); f.vel.set(NaN, 0, 0); fly(0.1, HANDS);
    expect(Number.isFinite(f.pos.x + f.vel.length())).toBe(true);
    const was = f.pos.clone(); fly(2, { ...HANDS, throttleUp: true }); expect(f.pos.distanceTo(was)).toBeGreaterThan(20);
    warn.mockRestore();
  });
});
