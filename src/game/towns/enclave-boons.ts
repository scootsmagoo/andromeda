import * as THREE from 'three';
import { BOONS, boonCost, boonOff, clothBids, nameCost, type Boon } from '../../universe/enclave-boons';
import { BOOSTS, kinSave, minded, regardOf } from '../../universe/enclave-life';
import { PEOPLES, type PeopleId } from '../../universe/peoples';
import { placesAt } from '../../universe/townplaces';
import type { TalkOption } from '../../ui/talk';
import { cr } from '../dealings';
import type { Ctx } from '../field';
import type { Host } from './enclave-talk';

/** Says a line with things to pick under it, as whoever is being talked to. */
type View = (line: string, options: TalkOption[], bye?: string) => void;
const V = () => new THREE.Vector3();
const lastKey = (H: Host, b: Boon) => `boon:${b.id}:${H.key}`;

/** The one thing a people does that nobody else does, as something to ask for. `null` if this is not who sees to it. */
export function boonOption(c: Ctx, H: Host, role: string, view: View): TalkOption | null {
  const b = BOONS[H.P.id]; if (b.by !== role) return null;
  const P = c.deals.p, k = kinSave(P), mind = k.mind[H.P.id] ?? 0, extra = b.id === 'name' ? nameCost(c.law.fine) : 0, cost = boonCost(b, mind, extra), since = P.clock - (k.last[lastKey(H, b)] ?? -1e9);
  const off = boonOff(b, mind, since, P.credits, extra) ?? why(c, b);
  return { label: b.label, note: `${cost ? `${cr(cost)}. ` : b.cost ? 'For a friend, nothing. ' : ''}${b.does}`, off, pick: () => ask(c, H, b, cost, view) };
}
/** Reasons of its own. */
function why(c: Ctx, b: Boon): string | undefined {
  const L = c.law, after = L.level > 0;
  if (L.state === 'arrest') return 'Not now';
  if (b.id === 'dark') return after ? undefined : 'Nobody is looking for you';
  if (b.id === 'root') return L.state === 'chase' ? 'They saw you come in. Lose them first' : undefined;
  if (b.id === 'name') return L.state === 'chase' ? 'They saw you come in. Lose them first' : after || L.warrant ? undefined : 'Nothing is held against you here';
  if (b.id === 'cloth') return clothBids(c.pack.all).length ? undefined : 'You have nothing in your bag';
  return undefined;
}
function ask(c: Ctx, H: Host, b: Boon, cost: number, view: View) {
  const done = () => { const k = kinSave(c.deals.p); if (cost) { c.deals.earn(-cost); c.audio.coin(); } k.last[lastKey(H, b)] = c.deals.p.clock; minded(k, H.P.id, 0.5); c.deals.earn(0); }, shut = () => c.talk.close();
  if (b.id === 'ferry') return view(b.offer, stops(H).map((p) => ({ label: p.name, note: p.sub, pick: () => { done(); shut(); ferry(c, p); c.say(p.name, 'Nobody saw you come'); c.shout(H.names[b.by]!, b.done); } })), 'Not today');
  if (b.id === 'cloth') return view(b.offer, clothBids(c.pack.all).slice(0, 5).map((q) => ({ label: `All my ${q.name}`, note: cr(q.pay), pick: () => { let ok = true; for (const [id, n] of q.items) ok = c.pack.take(id, n) && ok; if (!ok) return shut(); done(); c.deals.earn(q.pay); c.audio.coin(); view(b.done, []); } })), 'Not today');
  view(b.offer, [{ label: b.id === 'sling' ? 'Ready' : 'Do it', note: cost ? cr(cost) : undefined, pick: () => {
    done(); const k = kinSave(c.deals.p), now = c.deals.p.clock, w = c.walker;
    switch (b.id) {
      case 'temper': k.boosts.honed = now + BOOSTS.honed.secs; c.audio.reload(); c.say('Weapons through the fire', BOOSTS.honed.does); return view(b.done, []);
      case 'hush': k.boosts.mum = now + BOOSTS.mum.secs; c.audio.confirm(); c.say('Counted in', BOOSTS.mum.does); return view(b.done, []);
      case 'dark': c.rest(1); c.law.hide(); c.audio.confirm(); return view(b.done, []);
      case 'name': c.law.clear(); c.audio.confirm(); c.say('A new name', `Nothing is held against you in ${H.town.name}`); return view(b.done, []);
      case 'root': c.rest(Math.max(60, c.world.nearest?.def.day ? c.world.nearest.def.day * 0.3 : 60)); c.law.hide(); k.boosts.plated = now + BOOSTS.plated.secs; c.armed.kit.heal(); c.audio.confirm(); c.say('Slept in the root', 'You are repaired, and your shield holds more for 5 minutes.'); return view(b.done, []);
      case 'sling': {
        shut(); if (!w) return; const up = w.on.up(w.pos, V()), over = V().copy(H.heart).sub(w.pos); over.addScaledVector(up, -over.dot(up)); if (over.length() < 8) over.set(0, 0, 0); over.normalize();
        // Fast enough for the height, whatever the world pulls at.
        k.boosts.glide = now + BOOSTS.glide.secs; w.fuel = 1; w.push(up.multiplyScalar(Math.sqrt(2 * Math.max(1, w.on.gravity) * SLING)).addScaledVector(over, 2.5)); c.audio.whoosh(1); c.shout(H.names[b.by]!, b.done); c.say('Over the roofs', BOOSTS.glide.does); return;
      }
    }
  } }], 'Not today');
}
/** Metres up. */
export const SLING = 34;

/** Everywhere the boat goes: anywhere on the list of the town but here. */
const stops = (H: Host) => placesAt(H.L, V().copy(H.heart).normalize()).filter((p) => V().set(...p.dir).distanceTo(V().copy(H.heart).normalize()) * H.heart.length() > 30).slice(0, 7);
function ferry(c: Ctx, p: ReturnType<typeof placesAt>[number]) {
  const w = c.walker, b = w?.on.body; if (!w || !b) return;
  c.law.hide(); c.rest(40);
  const at = V().set(...p.step), to = V().set(...p.dir).sub(at); at.multiplyScalar(b.def.radius + b.heightAt(at));
  w.enter(at.applyQuaternion(b.quat).add(b.pos), to.applyQuaternion(b.quat)); c.feet?.copy(w.pos); c.audio.splash(0.5);
}

/** What friends are told by whoever speaks for the quarter. */
export function boonAsk(H: Host, mind: number): readonly [string, string] {
  const b = BOONS[H.P.id], who = `{${b.by}}`;
  return ['What do you do for a friend?', `${b.by === 'elder' ? 'You have only to ask me' : `Ask ${who}`}. ${b.does} ${mind >= 35 ? 'You are a friend. It costs you nothing.' : mind >= 12 ? 'You are known here, so it can be had. A friend would not pay.' : 'But that is for people we know. Eat something. Help somebody.'}`];
}
/** Said once when somebody gets to be known somewhere, or a friend. */
export function risen(c: Ctx, id: PeopleId, was: number, now: number) {
  const a = regardOf(was), b = regardOf(now), B = BOONS[id]; if (a === b || now < was || (b !== 'known' && b !== 'friend')) return;
  c.say(b === 'known' ? `You are known to the ${PEOPLES[id].name}` : `You are a friend of the ${PEOPLES[id].name}`, `${b === 'known' ? 'You can now ask' : 'Now for nothing'}: ${B.label.toLowerCase().replace(/\bme\b/, 'you').replace(/\bmy\b/, 'your')}`);
}
