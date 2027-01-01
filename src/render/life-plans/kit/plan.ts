import type { Rgb } from '../../../core/math';
import type { Rng } from '../../../core/rng';
import type { Kind } from '../../../universe/temperament';
import type { PlanetType } from '../../../universe/types';
import type { Arche } from '../../life-body';
import type { Coat, Hours } from '../../life-core';
import type { Beastie, GroundSpec, Habitat, Herd } from '../../life-ground';
import type { Life } from '../../life';
import type { P3 } from '../../life-mesh';
import type { Clay } from './clay';
import type { Bone, Pose, Stance } from './pose';
import type { Hide } from './skin';

/**
 * HOW TO ADD A KIND OF BODY
 *
 * Put one file in `src/render/life-plans/`, default-exporting a `LifePlan`. It is found by itself (index.ts) and offered to every world
 * whose type is in `homes`. Each world deals itself a hand of the plans it could have, by its own seed, AFTER everybody who lived there
 * before, so that nobody known changes. A plan is:
 *
 *   genes    a page of numbers from a seed: proportions, colours, which of several shapes. The same seed has to give the same page for ever,
 *            as a tamed one is saved as its plan's name and its seed.
 *   form     how large and how many, where and when, and `bulk`: the block of meat it amounts to, which is what its weight, its life, its
 *            temper, the rover and whoever walks into it go by. Lengths in body units (`size` metres each).
 *   bones    the skeleton at rest; `build` the flesh round it, in the same pose, with `Clay` (flesh that melts together, tubes, leaves,
 *            sheets, eyes, any three.js geometry). `c.far` is true for the cheap version.
 *   pose     where the bones are now. Runs for every one in sight every frame: no `new`, use `t3`, `turn`, `S.spring`. `Feet` plants feet
 *            on the real ground; `Rope` hangs tails; `P.reach` bends legs.
 *   steer    (optional) its habit: called a few times a second after the ordinary herd sense (`Ground.steer`) has had its say in `w.dx, w.dz,
 *            w.want`; change what it should do differently. Not called while somebody else has hold of it (`w.rein`).
 *   march    (optional) moves them itself, every frame: rolling, trains.
 *   think    (optional) what the group as a whole is up to, a few times a second.
 *   hits     where a shot counts; `solid` what there is to walk into, if not the block; `saddle` where somebody could sit.
 *   voice    which of the calls in game/steads/layers/oddities/voice.ts is its own.
 *
 * Everything else comes free: fleeing, falling over, being shot, run over, scanned, fed, ridden, kept and photographed.
 */
export interface LifePlan<G = any> {
  id: string;
  /** What it does for a landscape: a world is dealt one of each before it gets two of any. */ role: 'big' | 'herd' | 'small' | 'air' | 'shore';
  /** Worlds it lives on and how commonly, 1 being ordinary. */ homes: Partial<Record<PlanetType, number>>; /** Only where there is a sea. */ sea?: boolean;
  /** Made for its `homes` and for nowhere else: every one of those worlds has it, besides whatever it was dealt (see `natives` in index.ts). */ native?: boolean;
  /** Field notes, one of which is picked: dry, true, short. */ notes: readonly string[];
  genes(r: Rng, w: Birthplace): G;
  form(g: G, r: Rng, w: Birthplace): Form;
  bones(g: G): Bone[];
  build(c: Clay, g: G): void;
  /** How fine the flesh is, body units. 0.04 unless it says otherwise. */ cell?: number;
  pose(P: Pose, S: Stance, g: G): void;
  steer?(a: Herding, g: G): void;
  think?(h: Herd, life: Life, dt: number, g: G): void;
  /** Every frame, before anybody takes a step: for those who go about in some other way than on their own feet (rolling, or holding on to somebody). Move `w.x, w.z, w.head` and keep `w.want` at nothing. */ march?(h: Herd, life: Life, dt: number, g: G, of: (w: Beastie) => Stance): void;
  /** Once, when it is first seen. */ begin?(S: Stance, g: G): void;
  hits(g: G): readonly (readonly [bone: number, at: P3, r: number, /** 1 is ordinary. */ soft?: number])[];
  /** Upright round things in the way, own axes, body units: none at all is allowed. */ solid?(S: Stance, g: G, put: (x: number, z: number, r: number) => void): void;
  /** Metres its `solid` parts stand up. Left out: as tall as its block. */ tall?(S: Stance, g: G): number;
  saddle?(g: G): Saddle;
  voice: string;
}
export interface Birthplace { type: PlanetType; coat: Coat; hide: Hide; /** The colour things light up in round here. */ glow: Rgb; flora: Rgb; rock: Rgb; sand: Rgb; gravity: number; size(a: number, b: number): number }
export interface Form {
  size: number; group: [number, number]; often: number; hours?: Hours; habitat?: Habitat; /** Metres of room it likes. */ shy?: number; fast?: number; voice?: number; curious?: boolean;
  /** Some of every group are young ones. */ young?: boolean; /** Keeps to ground this high over the sea, metres, as its `shore` habitat. */ wade?: [number, number];
  bulk: { arche: Arche; /** Length between the legs, height of the hips, half width and half height of the trunk. */ T: number; hip: number; wide: number; deep: number; shell?: boolean };
  /** What it is like, and how likely each is. Anything `bold` needs a world with a name for it. */ temper: readonly (readonly [Kind, number])[];
  /** Coat of its own. */ hide?: Partial<Hide>;
  /** How many can be drawn up close, and in all. */ most?: [number, number];
}
export interface Saddle { bone: number; /** Top of the seat, resting. */ at: P3; /** Half its width there, metres are worked out. */ half: number; /** Nose, how far ahead of the middle; and its height. */ nose: number; brow: number; /** Half as thick as it is under the seat, body units, if that is not about as much as it is wide: what the girth goes round. */ deep?: number; /** Times what its legs would give it. */ speed?: number }
/** What a plan's `steer` is given: one animal, its group, and the lie of the land. */
export interface Herding { w: Beastie; h: Herd; S: Stance; life: Life; dt: number; walk: number; spec: GroundSpec; /** To the player, map metres, and how far. */ px: number; pz: number; pd: number; /** Head for a map point at this speed, stopping `stop` metres short. Returns the distance. */ seek(x: number, z: number, stop: number, v: number): number }
/** What is written down about one, in `GroundSpec.odd`. */
export interface OddSpec { id: string; seed: number; hide: Hide; w: Omit<Birthplace, 'size' | 'coat' | 'hide'>; /** Where somebody could sit, if anywhere. */ ride: boolean }
