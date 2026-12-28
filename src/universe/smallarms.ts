/** What fits in a hand. Numbers only: shared by the game, the shop and the renderers. */

export type ArmId = 'sidearm' | 'carbine' | 'scatter' | 'longrifle' | 'arc' | 'breacher'
  | 'gatling' | 'lobber' | 'flamer' | 'frost' | 'rail' | 'swarm' | 'disc' | 'well' | 'shove' | 'lift';
/** What becomes of a pull of the trigger: there at once, or something with a journey ahead of it. See `munitions.ts`. */
export type Way = 'shot' | 'shell' | 'grenade' | 'flame' | 'frost' | 'rail' | 'swarm' | 'disc' | 'well' | 'shove' | 'bubble';
export interface SmallArm {
  id: ArmId; name: string; maker: string; note: string; cost: number;
  /** Per pellet. */
  damage: number; pellets: number;
  /** Shots a second, and whether holding the trigger keeps it going. */
  rate: number; auto: boolean;
  mag: number; reload: number;
  /** Radians, from the hip and aimed. */
  spread: number; aimed: number;
  /** Metres to where it stops mattering. */
  range: number;
  /** How far aiming pulls the view in: field of view, degrees. */
  zoom: number;
  kick: number;
  /** One- or two-handed. */
  hands: 1 | 2;
  /** Shots are light, slugs or lightning. */
  look: 'bolt' | 'slug' | 'arc';
  /** Drops shields faster, or bodies. */
  versus: { shield: number; body: number };
  /** `shot` if left out. */
  way?: Way;
  /** Metres a second it gives whoever it lands on. */
  punch: number;
  /** Seconds of holding the trigger before it is worth letting go of, or before it is up to speed. */
  wind?: number;
}
export const SMALL_ARMS: readonly SmallArm[] = [
  { id: 'sidearm', name: 'Courtesy', maker: 'Compact Post', note: 'Standard issue for couriers. Says please.', cost: 0, damage: 15, pellets: 1, rate: 4, auto: false, mag: 14, reload: 1.1, spread: 0.02, aimed: 0.004, range: 60, zoom: 52, kick: 0.35, hands: 1, punch: 2.6, look: 'bolt', versus: { shield: 1, body: 1 } },
  { id: 'carbine', name: 'Quorum', maker: 'Assembly Arsenal', note: 'Many small votes, quickly counted.', cost: 3200, damage: 11, pellets: 1, rate: 9.5, auto: true, mag: 36, reload: 1.7, spread: 0.032, aimed: 0.009, range: 90, zoom: 46, kick: 0.22, hands: 2, punch: 2.2, look: 'bolt', versus: { shield: 1.1, body: 1 } },
  { id: 'scatter', name: 'Loud Uncle', maker: 'Rustwake', note: 'Made from a drainpipe by somebody who loved it.', cost: 2400, damage: 11, pellets: 9, rate: 1.4, auto: false, mag: 6, reload: 2.2, spread: 0.075, aimed: 0.05, range: 26, zoom: 56, kick: 1, hands: 2, punch: 1.5, look: 'slug', versus: { shield: 0.7, body: 1.25 } },
  { id: 'longrifle', name: 'Long Goodbye', maker: 'Verdant Wardens', note: 'For telling somebody no from very far away.', cost: 6800, damage: 85, pellets: 1, rate: 0.9, auto: false, mag: 5, reload: 2.4, spread: 0.045, aimed: 0.0008, range: 400, zoom: 18, kick: 1.2, hands: 2, punch: 8, look: 'slug', versus: { shield: 0.8, body: 1.2 } },
  { id: 'arc', name: 'Hymnal', maker: 'The Choir', note: 'Lightning that sings. Shields hate the tune.', cost: 9500, damage: 6, pellets: 1, rate: 14, auto: true, mag: 60, reload: 2.1, spread: 0.02, aimed: 0.02, range: 20, zoom: 54, kick: 0.08, hands: 2, punch: 0.5, look: 'arc', versus: { shield: 2.4, body: 0.9 } },
  { id: 'breacher', name: 'Door Policy', maker: 'Rustwake', note: 'Opens doors, walls and negotiations.', cost: 16_000, damage: 120, pellets: 1, rate: 0.7, auto: false, mag: 3, reload: 3, spread: 0.02, aimed: 0.008, range: 70, zoom: 50, kick: 1.5, hands: 2, punch: 9, way: 'shell', look: 'slug', versus: { shield: 1, body: 1 } },
  { id: 'gatling', name: 'Chatterbox', maker: 'Rustwake', note: 'Takes a moment to get going and then will not let anybody else speak.', cost: 11_500, damage: 9, pellets: 1, rate: 21, auto: true, mag: 160, reload: 3.4, spread: 0.05, aimed: 0.03, range: 80, zoom: 54, kick: 0.16, hands: 2, punch: 2.4, wind: 0.75, look: 'slug', versus: { shield: 1, body: 1 } },
  { id: 'lobber', name: 'House Guest', maker: 'Rustwake', note: 'Bounces in, looks round, brings the roof down. Two and a half seconds, or sooner if somebody opens the door.', cost: 8200, damage: 125, pellets: 1, rate: 1.7, auto: false, mag: 6, reload: 2.8, spread: 0.02, aimed: 0.01, range: 60, zoom: 52, kick: 0.8, hands: 2, punch: 10, way: 'grenade', look: 'slug', versus: { shield: 1, body: 1 } },
  { id: 'flamer', name: 'Warm Regards', maker: 'Hearth & Sons', note: 'A greenhouse heater with the polite part removed.', cost: 7400, damage: 4, pellets: 1, rate: 24, auto: true, mag: 140, reload: 2.6, spread: 0.07, aimed: 0.045, range: 11, zoom: 58, kick: 0.05, hands: 2, punch: 0.4, way: 'flame', look: 'bolt', versus: { shield: 0.6, body: 1.2 } },
  { id: 'frost', name: 'Cold Shoulder', maker: 'Assembly Catering', note: 'For keeping fish fresh. People stay fresh too, and then they shatter.', cost: 9800, damage: 1.6, pellets: 1, rate: 22, auto: true, mag: 130, reload: 2.4, spread: 0.05, aimed: 0.03, range: 13, zoom: 56, kick: 0.04, hands: 2, punch: 0, way: 'frost', look: 'bolt', versus: { shield: 1.4, body: 1 } },
  { id: 'rail', name: 'Point Taken', maker: 'Verdant Wardens', note: 'Hold it until it is sure. Goes through the argument, and whoever is standing behind it.', cost: 18_500, damage: 190, pellets: 1, rate: 1.1, auto: true, mag: 4, reload: 2.6, spread: 0.012, aimed: 0.0008, range: 300, zoom: 30, kick: 1.5, hands: 2, punch: 15, way: 'rail', wind: 0.95, look: 'slug', versus: { shield: 1, body: 1.1 } },
  { id: 'swarm', name: 'Group Chat', maker: 'Assembly Arsenal', note: 'Six small missiles, all with opinions, all replying to everybody.', cost: 21_000, damage: 36, pellets: 6, rate: 0.9, auto: false, mag: 4, reload: 3.2, spread: 0.2, aimed: 0.12, range: 120, zoom: 50, kick: 0.9, hands: 2, punch: 6, way: 'swarm', look: 'slug', versus: { shield: 1, body: 1 } },
  { id: 'disc', name: 'Second Opinion', maker: 'The Choir', note: 'Goes round everybody in the room and then comes back to you.', cost: 14_000, damage: 48, pellets: 1, rate: 2, auto: false, mag: 1, reload: 0.5, spread: 0.012, aimed: 0.004, range: 90, zoom: 52, kick: 0.4, hands: 1, punch: 4, way: 'disc', look: 'bolt', versus: { shield: 1, body: 1.1 } },
  { id: 'well', name: 'Event Planner', maker: 'The Choir', note: 'Gets everybody together in one place, whether or not they had plans.', cost: 26_000, damage: 70, pellets: 1, rate: 0.8, auto: false, mag: 2, reload: 3.4, spread: 0.015, aimed: 0.006, range: 60, zoom: 52, kick: 0.7, hands: 2, punch: 6, way: 'well', look: 'bolt', versus: { shield: 1.5, body: 1 } },
  { id: 'shove', name: 'Personal Space', maker: 'Compact Post', note: 'For crowded counters. Point it at the floor if it is you who would rather be elsewhere.', cost: 6200, damage: 18, pellets: 1, rate: 1.3, auto: false, mag: 5, reload: 1.8, spread: 0.02, aimed: 0.02, range: 10, zoom: 56, kick: 1.1, hands: 2, punch: 13, way: 'shove', look: 'bolt', versus: { shield: 1.6, body: 1 } },
  { id: 'lift', name: 'Lift Music', maker: 'Meridian Leisure', note: 'Everybody goes up, slowly, wondering what they came in for. Then they get out.', cost: 12_500, damage: 6, pellets: 1, rate: 1.5, auto: false, mag: 4, reload: 2.2, spread: 0.012, aimed: 0.005, range: 60, zoom: 52, kick: 0.3, hands: 1, punch: 1, way: 'bubble', look: 'bolt', versus: { shield: 1.5, body: 1 } },
];
export const SMALL_ARM = Object.fromEntries(SMALL_ARMS.map((a) => [a.id, a])) as Record<ArmId, SmallArm>;
/** Which key it is on, `n` from 0. There are only ten of those. */
export const slotHint = (n: number) => (n < 10 ? `Press ${(n + 1) % 10} to use it.` : 'Turn the wheel to it.');
/** The breacher's shells burst: metres. */
export const BREACH_BLAST = 3.2;

/** What Claude is made of. */
export const FRAME = { hull: 100, shield: 60, /** Quiet seconds before the shield comes back, and how fast. */ rest: 4, regain: 22, mend: 3 } as const;

/** People who will shoot back. */
export type GuardRank = 'hand' | 'guard' | 'heavy' | 'captain';
export interface GuardKind { name: string; hull: number; shield: number; arm: ArmId; /** 0 hopeless to 1 alarming. */ aim: number; /** Gives up below this share of hull. */ nerve: number }
export const GUARDS: Record<GuardRank, GuardKind> = {
  hand: { name: 'Deckhand', hull: 40, shield: 0, arm: 'sidearm', aim: 0.25, nerve: 0.6 },
  guard: { name: 'Marine', hull: 60, shield: 30, arm: 'carbine', aim: 0.45, nerve: 0.15 },
  heavy: { name: 'Breaker', hull: 130, shield: 70, arm: 'scatter', aim: 0.4, nerve: 0 },
  captain: { name: 'Captain', hull: 90, shield: 90, arm: 'sidearm', aim: 0.6, nerve: 0.3 },
};
