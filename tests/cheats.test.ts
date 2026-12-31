import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BEST, Cheats, FORTUNE, amount } from '../src/game/cheats';
import { BITE, Breach, FORCE, grip } from '../src/game/breach';
import { Dealings, freshPurse, type Purse } from '../src/game/dealings';
import { Firefight, Kit, type Arena } from '../src/game/firefight';
import { Hail } from '../src/game/hail';
import type { SaveData } from '../src/game/save';
import type { Contact, Traffic } from '../src/render/traffic';
import type { Talk, TalkView } from '../src/ui/talk';
import { FITS, MODELS, WEAPONS } from '../src/universe/arms';
import { HANDS } from '../src/universe/hands';
import { restoreAll } from '../src/universe/lost';
import { SMALL_ARMS } from '../src/universe/smallarms';

function rig(purse: Purse = freshPurse(), stuck: string | null = null) {
  const deals = new Dealings({ purse } as SaveData, () => {}, () => {}), kit = new Kit(), swaps: boolean[] = [], did: string[] = [], tame = new Set<string>();
  deals.onShip = (s) => swaps.push(s);
  const cheats = new Cheats(deals, { arm: (id) => kit.give(id), swap: () => stuck, crewed: () => did.push('crew'), flagged: () => did.push('flag'), mend: () => did.push('mend'), battle: () => null, smite: () => 3, calm: () => did.push('calm'), parade: () => true, strange: () => {}, done: () => false, wild: (id, on) => { if (on) tame.add(id); else tame.delete(id); }, tamed: (id) => tame.has(id), save: () => did.push('save'), bridge: () => (did.push('bridge'), true), aboard: () => did.includes('bridge'), rebuild: () => { did.push('rebuild'); return restoreAll(); } });
  return { deals, kit, swaps, did, tame, cheats, p: purse };
}

describe('cheats', () => {
  it('mark wild things done, all or one, and take it back', () => {
    const { cheats, tame } = rig();
    cheats.run('wild belt'); expect([...tame]).toEqual(['belt']); cheats.run('wild the shoals'); expect(tame.size).toBe(0);
    cheats.run('wild whale song'); expect([...tame]).toEqual(['whales']); expect(String(cheats.run('wild teapot'))).toContain('nothing by that name'); expect(tame.size).toBe(1);
    cheats.run('wild'); expect(tame.size).toBe(17);
  });
  it('turn on, off and over, however they are typed', () => {
    const { cheats, p } = rig();
    for (const s of ['god', '  GOD on ', 'god mode on', 'godmode on', 'iddqd on', '/god on']) { cheats.run(s); expect(p.cheats.god, s).toBe(true); }
    cheats.run('god'); expect(p.cheats.god).toBe(false);
    cheats.run('infinite ammo'); cheats.run('infinite ammo'); expect(p.cheats.ammo).toBe(true);
    cheats.run('ammo off'); expect(p.cheats.ammo).toBe(false);
    expect(cheats.run('god sideways')[0]).toContain('god off'); expect(p.cheats.god).toBe(false);
  });
  it('give a death star for nothing, mend it the second time, and put planets back', () => {
    const { cheats, p, did } = rig(), had = p.credits;
    expect(cheats.run('deathstar').join()).toContain('Appear there'); expect(did).not.toContain('bridge'); expect(cheats.run('deathstar bridge').join()).toContain('at the helm'); expect(p.flag?.moon).toBe(true); expect(p.credits).toBe(had); expect(did).toEqual(expect.arrayContaining(['flag', 'bridge']));
    p.flag!.hull = 0.2; p.flag!.name = 'Biscuit'; cheats.run('thatsnomoon'); expect(p.flag).toMatchObject({ name: 'Biscuit', hull: 1 });
    expect(cheats.run('restore')[0]).toContain('Nothing to restore');
  });
  it('never fail on nonsense, and never run nonsense', () => {
    const { cheats, p } = rig(), before = JSON.stringify(p);
    for (const s of ['', '   ', 'wepons', 'constructor', '__proto__', 'toString', '<b>x</b>', 'ship titanic', 'money -5', 'money NaN', '~', 'xyzzy']) for (const l of cheats.run(s)) expect(typeof l, s).toBe('string');
    expect(JSON.stringify(p)).toBe(before);
    expect(cheats.run('wepons')[0]).toContain('weapons');
  });
  it('read amounts', () => { expect([amount('50k'), amount('1.5m'), amount('20,000'), amount('+7')]).toEqual([50_000, 1_500_000, 20_000, 7]); expect(amount('lots')).toBeNaN(); expect(amount('-4')).toBeNaN(); });
  it('fill the purse, keep it full, and give the old one back', () => {
    const { cheats, p } = rig();
    cheats.run('money 50k'); expect(p.credits).toBe(50_600);
    cheats.run('infinite money'); expect(p.credits).toBe(FORTUNE);
    p.credits -= 900_000; cheats.tick(); expect(p.credits).toBe(FORTUNE);
    cheats.run('off'); cheats.tick(); expect(p.credits).toBe(50_600);
  });
  it('hand over every weapon', () => {
    const { cheats, kit, deals } = rig();
    cheats.run('all weapons');
    expect(kit.owned.length).toBe(SMALL_ARMS.length); expect(deals.fitout.weapons).toEqual(WEAPONS.map((w) => w.id));
  });
  it('give the best ship, fitted, and the command ship', () => {
    const { cheats, p, deals, swaps, did } = rig();
    cheats.run('best ship');
    expect(p.ship).toBe(BEST); expect(swaps).toContain(true); expect(p.flag?.hull).toBe(1); expect(did).toContain('flag');
    for (const f of FITS) expect(deals.fitout.fits[f.id]).toBe(f.costs.length);
    expect(deals.fitout.missiles).toBe(deals.stats.missiles);
    for (const m of MODELS) if (m.id !== 'sovereign') { cheats.run(`ship ${m.name}`); expect(p.ship).toBe(m.id); }
  });
  it('leave the ship at a port when it cannot be swapped here', () => {
    const { cheats, p } = rig(freshPurse(), 'you are standing inside your current ship');
    expect(cheats.run('ship palatine')[0]).toContain('any port'); expect(p.ship).toBe('wayfarer'); expect(p.ships.palatine).toBeTruthy();
  });
  it('hire everybody once, and put them all to work', () => {
    const { cheats, p, deals } = rig();
    cheats.run('crew'); cheats.run('crew');
    expect(new Set(p.hands.map((h) => h.id)).size).toBe(HANDS.length); expect(p.hands.length).toBe(HANDS.length);
    for (const h of HANDS) expect(deals.has(h.trade), h.trade).toBe(true);
    expect(p.hands.some((h) => h.party)).toBe(false);
  });
  it('do the lot at once, twice', () => {
    const { cheats, p } = rig();
    cheats.run('all'); cheats.run('all');
    expect([p.cheats.god, p.cheats.ammo, p.cheats.money, p.credits]).toEqual([true, true, true, FORTUNE]);
    expect(Math.min(...p.standing)).toBe(100);
  });
  it('work on a save from before there were any', () => {
    const old = freshPurse(); delete (old as Partial<Purse>).cheats;
    const { cheats, p } = rig(old); cheats.run('god'); expect(p.cheats.god).toBe(true);
  });
  it('finish words', () => { const { cheats } = rig(); expect(cheats.complete('we')).toEqual(['weapons']); expect(cheats.complete('ship n')).toEqual(['ship needle']); expect(cheats.complete('')).toEqual([]); });
  it('stop bullets, and stop magazines emptying', () => {
    const arena: Arena = { bounds: { min: [-20, -20], max: [20, 20] }, floor: () => 0, collide: () => {}, sight: () => true, ray: () => null, cover: [], nodes: [], doors: [], spawns: [] } as unknown as Arena;
    const kit = new Kit(), f = new Firefight(arena, { kit });
    kit.safe = true; f.hurt(500, new THREE.Vector3(0, 0, 5)); expect(f.lost).toBe(false); expect(kit.hull).toBe(new Kit().hull);
    kit.safe = false; kit.endless = true;
    const n = kit.rounds(), inp = { feet: new THREE.Vector3(), eye: new THREE.Vector3(0, 1.7, 0), look: new THREE.Vector3(0, 0, -1), trigger: true, pressed: true, aim: false, reload: false, sprint: false, moving: false, busy: false };
    for (let i = 0; i < 90; i++) f.update(1 / 30, { ...inp } as Parameters<Firefight['update']>[1]);
    expect(kit.rounds()).toBe(n);
    kit.endless = false;
    for (let i = 0; i < 30; i++) f.update(1 / 30, { ...inp } as Parameters<Firefight['update']>[1]);
    expect(kit.rounds()).toBeLessThan(n);
  });
});

const ship = (o: Partial<Contact> = {}) => ({ id: 'x', name: 'Patient Lantern', kind: 'freighter', title: '', radius: 80, side: 1, faction: 1, boardable: true, hove: false, adrift: false, hostile: false, cls: 'freighter', hull: 400, hullMax: 400, shield: 200, shieldMax: 200, pos: new THREE.Vector3(), ...o }) as unknown as Contact;

describe('forcing an airlock', () => {
  const go = (b: Breach, secs: number, held: boolean, c: Contact | null, gap = 80) => { const out: string[] = []; for (let t = 0; t < secs; t += 1 / 60) { const w = b.update(1 / 60, held, b.contact ? null : c, () => gap); if (w) { out.push(w); if (w === 'in' || w === 'slip') { b.clear(); break; } } } return out; };
  it('throws, bites and gets in, if held', () => { const b = new Breach(); expect(go(b, FORCE + 0.5, true, ship())).toEqual(['throw', 'bite', 'in']); });
  it('lets go when the key does', () => { const b = new Breach(); go(b, FORCE * (BITE + 0.1), true, ship()); expect(b.bitten).toBe(true); expect(go(b, FORCE, false, null)).toEqual(['slip']); expect(b.contact).toBeNull(); });
  it('snaps when the other ship gets away, or docks', () => {
    const b = new Breach(), c = ship(); go(b, 1, true, c); expect(go(b, 1, true, null, grip(c) * 3)).toEqual(['slip']);
    // One in dock has to come out of it before the lock gives.
    const k = ship({ snug: true }); go(b, 1, true, k); expect(go(b, 6, true, null)).not.toContain('in'); (k as { snug: boolean }).snug = false; expect(go(b, 0.2, true, null)).toContain('in'); b.clear();
    const d = ship(); go(b, 1, true, d); (d as { boardable: boolean }).boardable = false; expect(go(b, 1, true, null)).toEqual(['slip']);
  });
  it('reaches as far off as the ship keeps by itself', () => { for (const r of [8, 40, 160, 445]) expect(grip({ radius: r })).toBeGreaterThan(Math.min(420, Math.max(70, r * 0.5)) + 25 + r * 0.1); });
  it('is offered by everybody who says no', () => {
    const { deals } = rig(), went: string[] = [], c = ship({ cls: 'capital', hullMax: 9e4, hull: 9e4, shieldMax: 9e4, shield: 9e4 });
    let v!: TalkView;
    const talk = { open: (t: TalkView) => { v = t; }, close: () => {} } as unknown as Talk;
    const hail = new Hail(deals, talk, { traffic: () => ({ heave: () => false, heard: () => false }) as unknown as Traffic, line: () => 'Hello.', stopped: () => {}, approach: () => went.push('there'), dared: (_, l) => went.push(l), release: () => {}, end: () => {} });
    const pick = (s: string) => v.options.find((o) => o.label.startsWith(s));
    hail.open(c); expect(pick('Then I am')).toBeUndefined();
    pick('May I')!.pick(); expect(pick('Then I am')).toBeTruthy();
    hail.open(c); pick('Cut your')!.pick(); pick('Then I am')!.pick();
    expect(went[0]).toBe('there'); expect(went.length).toBe(2); expect(hail.isOpen).toBe(false);
  });
});
