/** What fits in a hand. Numbers only: shared by the game, the shop and the renderers. */

export type ArmId = 'sidearm' | 'carbine' | 'scatter' | 'longrifle' | 'arc' | 'breacher';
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
}
export const SMALL_ARMS: readonly SmallArm[] = [
  { id: 'sidearm', name: 'Courtesy', maker: 'Compact Post', note: 'Standard issue for couriers. Says please.', cost: 0, damage: 15, pellets: 1, rate: 4, auto: false, mag: 14, reload: 1.1, spread: 0.02, aimed: 0.004, range: 60, zoom: 52, kick: 0.35, hands: 1, look: 'bolt', versus: { shield: 1, body: 1 } },
  { id: 'carbine', name: 'Quorum', maker: 'Assembly Arsenal', note: 'Many small votes, quickly counted.', cost: 3200, damage: 11, pellets: 1, rate: 9.5, auto: true, mag: 36, reload: 1.7, spread: 0.032, aimed: 0.009, range: 90, zoom: 46, kick: 0.22, hands: 2, look: 'bolt', versus: { shield: 1.1, body: 1 } },
  { id: 'scatter', name: 'Loud Uncle', maker: 'Rustwake', note: 'Made from a drainpipe by somebody who loved it.', cost: 2400, damage: 11, pellets: 9, rate: 1.4, auto: false, mag: 6, reload: 2.2, spread: 0.075, aimed: 0.05, range: 26, zoom: 56, kick: 1, hands: 2, look: 'slug', versus: { shield: 0.7, body: 1.25 } },
  { id: 'longrifle', name: 'Long Goodbye', maker: 'Verdant Wardens', note: 'For telling somebody no from very far away.', cost: 6800, damage: 85, pellets: 1, rate: 0.9, auto: false, mag: 5, reload: 2.4, spread: 0.045, aimed: 0.0008, range: 400, zoom: 18, kick: 1.2, hands: 2, look: 'slug', versus: { shield: 0.8, body: 1.2 } },
  { id: 'arc', name: 'Hymnal', maker: 'The Choir', note: 'Lightning that sings. Shields hate the tune.', cost: 9500, damage: 6, pellets: 1, rate: 14, auto: true, mag: 60, reload: 2.1, spread: 0.02, aimed: 0.02, range: 20, zoom: 54, kick: 0.08, hands: 2, look: 'arc', versus: { shield: 2.4, body: 0.9 } },
  { id: 'breacher', name: 'Door Policy', maker: 'Rustwake', note: 'Opens doors, walls and negotiations.', cost: 16_000, damage: 120, pellets: 1, rate: 0.7, auto: false, mag: 3, reload: 3, spread: 0.02, aimed: 0.008, range: 70, zoom: 50, kick: 1.5, hands: 2, look: 'slug', versus: { shield: 1, body: 1 } },
];
export const SMALL_ARM = Object.fromEntries(SMALL_ARMS.map((a) => [a.id, a])) as Record<ArmId, SmallArm>;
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
