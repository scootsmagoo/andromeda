/** Ships for sale and what can be bolted to them. Numbers only: shared by the game, the shop and the renderers. */

export type ShotKind = 'pulse' | 'cannon' | 'beam' | 'flak' | 'missile' | 'lance' | 'gatling' | 'mortar' | 'arc' | 'swarm' | 'nova' | 'well' | 'mine';
export type ModelId = 'wayfarer' | 'needle' | 'corsair' | 'drayhorse' | 'bulwark' | 'palatine' | 'sovereign';
export interface Model {
  id: ModelId; name: string; role: string; note: string; cost: number;
  hold: number; hull: number; shield: number;
  /** Multipliers on the starting ship. */
  speed: number; turn: number;
  /** Fixed guns that fire together, and automatic turrets that look after themselves. */
  guns: number; turrets: number;
  /** Rough length, metres. */
  length: number;
  crew: number;
}
export const MODELS: readonly Model[] = [
  { id: 'wayfarer', name: 'Wayfarer', role: 'Explorer', note: 'Yours. Honest, roomy enough, knows the way home.', cost: 0, hold: 16, hull: 120, shield: 100, speed: 1, turn: 1, guns: 2, turrets: 0, length: 17, crew: 1 },
  { id: 'needle', name: 'Needle', role: 'Fighter', note: 'Four guns and a seat. The seat was an afterthought.', cost: 14_000, hold: 6, hull: 110, shield: 150, speed: 1.35, turn: 1.45, guns: 4, turrets: 0, length: 13, crew: 1 },
  { id: 'corsair', name: 'Corsair', role: 'Blockade runner', note: 'Built for people who would rather not stop.', cost: 38_000, hold: 34, hull: 170, shield: 190, speed: 1.5, turn: 1.15, guns: 3, turrets: 1, length: 27, crew: 2 },
  { id: 'drayhorse', name: 'Drayhorse', role: 'Heavy hauler', note: 'Carries a small town. Corners like one.', cost: 62_000, hold: 220, hull: 420, shield: 240, speed: 0.8, turn: 0.6, guns: 1, turrets: 2, length: 58, crew: 4 },
  { id: 'bulwark', name: 'Bulwark', role: 'Gunship', note: 'For when the other side has a point and you disagree.', cost: 140_000, hold: 40, hull: 700, shield: 620, speed: 0.95, turn: 0.8, guns: 6, turrets: 3, length: 38, crew: 5 },
  { id: 'palatine', name: 'Palatine', role: 'Corvette', note: 'A small warship with a proper galley.', cost: 360_000, hold: 130, hull: 1900, shield: 1700, speed: 0.85, turn: 0.45, guns: 6, turrets: 8, length: 88, crew: 24 },
  { id: 'sovereign', name: 'Sovereign', role: 'Command ship', note: 'A mile of ship. Eleven hundred crew, their families, two schools and a cat nobody admits to owning.', cost: 900_000, hold: 900, hull: 26_000, shield: 22_000, speed: 0.4, turn: 0.12, guns: 8, turrets: 40, length: 1650, crew: 1140 },
];
export const MODEL = Object.fromEntries(MODELS.map((m) => [m.id, m])) as Record<ModelId, Model>;

export interface Weapon {
  /** One word, for the dial. */ tag: string; id: ShotKind; name: string; note: string; cost: number; damage: number; /** Shots a second per gun. */ rate: number; speed: number; range: number; energy: number;
  /** Seconds of holding the trigger to get up to speed, or, if it is let go to fire, to a full charge. */
  wind?: number; held?: boolean;
  /** All the mounts together make one shot of it, worth more the more of them there are. */
  single?: boolean;
  /** How many leave at once. */
  salvo?: number;
  /** Radians of scatter, and metres it reaches from where it goes off. */
  loose?: number; splash?: number;
  /** For the shop: how it behaves. */
  how?: string }
export const WEAPONS: readonly Weapon[] = [
  { id: 'pulse', tag: 'Pulse', name: 'Pulse guns', note: 'Quick, tidy, never run dry for long.', cost: 0, damage: 7, rate: 5, speed: 1500, range: 2600, energy: 1.3 },
  { id: 'cannon', tag: 'Cannon', name: 'Rail cannons', note: 'Slow, loud, and very persuasive about hulls.', cost: 9000, damage: 34, rate: 1.3, speed: 2300, range: 3800, energy: 5 },
  { id: 'beam', tag: 'Beam', name: 'Cutting beams', note: 'Always hits what you point at. Drinks power.', cost: 21_000, damage: 5.2, rate: 10, speed: 0, range: 1900, energy: 1.25 },
  { id: 'flak', tag: 'Flak', name: 'Flak throwers', note: 'Close enough counts.', cost: 13_000, damage: 15, rate: 2.6, speed: 950, range: 1500, energy: 2.4 },
  { id: 'gatling', tag: 'Storm', name: 'Storm repeaters', note: 'They need a moment to get going. After that it is everybody else who needs a moment.', cost: 17_000, damage: 3.1, rate: 17, speed: 1700, range: 2300, energy: 0.72, wind: 0.8, loose: 0.011, how: 'Spins up while you hold the trigger' },
  { id: 'mortar', tag: 'Mortar', name: 'Plasma mortars', note: 'A slow green sun in a bottle. They can see it coming, which does not help them.', cost: 24_000, damage: 74, rate: 0.7, speed: 640, range: 3000, energy: 8.5, splash: 130, how: 'Bursts, and catches everybody near' },
  { id: 'arc', tag: 'Coils', name: 'Storm coils', note: 'Lightning with a wide circle of friends.', cost: 32_000, damage: 9.5, rate: 4.2, speed: 0, range: 1700, energy: 2.1, how: 'Finds its own mark and jumps to the next four' },
  { id: 'swarm', tag: 'Hornets', name: 'Hornet racks', note: 'Eight at a time, none of them listening.', cost: 38_000, damage: 15, rate: 0.5, speed: 700, range: 5200, energy: 17, single: true, salvo: 8, how: 'Shares itself out among whoever is hostile' },
  { id: 'mine', tag: 'Gifts', name: 'Parting gifts', note: 'For whoever is behind you. Wrapped, with a card.', cost: 15_000, damage: 95, rate: 1.1, speed: 0, range: 0, energy: 9, single: true, splash: 170, how: 'Dropped behind you. They wake up, and then they go looking' },
  { id: 'well', tag: 'Well', name: 'Singularity driver', note: 'Invites the whole wing to one very small place.', cost: 64_000, damage: 110, rate: 0.2, speed: 900, range: 2600, energy: 30, single: true, splash: 320, how: 'Opens where it stops, drags ships in, then goes off' },
  { id: 'nova', tag: 'Siege', name: 'Siege lance', note: 'Borrowed from a warship. The warship would like it back.', cost: 86_000, damage: 210, rate: 0.75, speed: 0, range: 5200, energy: 24, single: true, wind: 1.5, held: true, how: 'Hold to charge, let go to fire. Goes through everything in the way' },
];

export type FitId = 'shield' | 'armour' | 'engine' | 'reactor' | 'rack';
export interface Fit { id: FitId; name: string; note: string; per: string; costs: readonly number[] }
export const FITS: readonly Fit[] = [
  { id: 'shield', name: 'Shields', note: 'Come back by themselves after a few quiet seconds.', per: '+35% shield a level', costs: [2500, 9000, 26_000, 70_000] },
  { id: 'armour', name: 'Armour', note: 'More hull between you and the view.', per: '+30% hull a level', costs: [2000, 7500, 22_000, 60_000] },
  { id: 'engine', name: 'Engines', note: 'Faster everywhere, and quicker to turn.', per: '+12% speed and turning a level', costs: [3500, 12_000, 34_000] },
  { id: 'reactor', name: 'Reactor', note: 'Power for the guns.', per: '+30% energy a level', costs: [3000, 10_000, 28_000] },
  { id: 'rack', name: 'Missile rack', note: 'They find their own way, once told where. Refilled at any port.', per: '+4 missiles and a flare a level', costs: [4000, 11_000, 25_000] },
];
/** Bigger ships need bigger parts. */
export const fitScale = (m: Model) => Math.max(1, Math.pow(m.length / 17, 0.55));

// ---- Ships that used to be somebody else's

export type PrizeClass = 'shuttle' | 'courier' | 'freighter' | 'hauler' | 'barge' | 'interceptor' | 'gunship' | 'capital';
export type PrizeId = `prize:${PrizeClass}:${number}:${number}:${string}`;
export type ShipId = ModelId | PrizeId;
/** Everything needed to draw a prize again is in its id: class, side, variant, and a tag to tell two alike apart. */
export const prizeId = (cls: PrizeClass, faction: number, variant: number, tag: string): PrizeId => `prize:${cls}:${faction}:${variant}:${tag}`;
export const readPrize = (id: ShipId): { cls: PrizeClass; faction: number; variant: number; tag: string } | null => {
  const [k, cls, faction, variant, tag] = id.split(':');
  return k === 'prize' ? { cls: cls as PrizeClass, faction: Number(faction), variant: Number(variant), tag: tag ?? '' } : null;
};
type Taken = Omit<Model, 'id' | 'note'>;
/** Worth is what a yard pays, which is never what it was worth. */
const PRIZES: Record<PrizeClass, Taken> = {
  shuttle: { name: 'Shuttle', role: 'Taken shuttle', cost: 3500, hold: 14, hull: 90, shield: 60, speed: 0.95, turn: 1.1, guns: 1, turrets: 0, length: 16, crew: 2 },
  courier: { name: 'Courier', role: 'Taken courier', cost: 9000, hold: 24, hull: 130, shield: 120, speed: 1.4, turn: 1.15, guns: 2, turrets: 0, length: 39, crew: 3 },
  interceptor: { name: 'Interceptor', role: 'Taken fighter', cost: 7000, hold: 4, hull: 120, shield: 110, speed: 1.35, turn: 1.4, guns: 2, turrets: 0, length: 26, crew: 1 },
  gunship: { name: 'Gunship', role: 'Taken gunship', cost: 46_000, hold: 30, hull: 560, shield: 420, speed: 0.95, turn: 0.75, guns: 4, turrets: 2, length: 46, crew: 6 },
  freighter: { name: 'Freighter', role: 'Taken freighter', cost: 30_000, hold: 180, hull: 520, shield: 260, speed: 0.75, turn: 0.5, guns: 1, turrets: 1, length: 160, crew: 6 },
  hauler: { name: 'Long hauler', role: 'Taken hauler', cost: 52_000, hold: 340, hull: 760, shield: 320, speed: 0.65, turn: 0.35, guns: 1, turrets: 2, length: 300, crew: 9 },
  barge: { name: 'Barge', role: 'Taken barge', cost: 24_000, hold: 260, hull: 640, shield: 120, speed: 0.6, turn: 0.35, guns: 1, turrets: 1, length: 240, crew: 5 },
  capital: { name: 'Warship', role: 'Taken warship', cost: 240_000, hold: 220, hull: 2600, shield: 2100, speed: 0.7, turn: 0.3, guns: 6, turrets: 8, length: 890, crew: 40 },
};
/** Too large for a station hall or a landing pad. They wait outside and send a shuttle. */
export const tooBig = (id: ShipId) => ['freighter', 'hauler', 'barge', 'capital', 'sovereign'].includes(readPrize(id)?.cls ?? id);
/** What a yard pays for a ship: nearly nothing for new ones, the going rate for ones with no papers. */
export const resale = (id: ShipId) => Math.round(modelOf(id).cost * (readPrize(id) ? 1 : 0.55));
/** The numbers for any ship at all. */
export function modelOf(id: ShipId): Model {
  const p = readPrize(id);
  return p ? { ...PRIZES[p.cls], id: id as ModelId, note: 'Paperwork pending.' } : MODEL[id as ModelId];
}
