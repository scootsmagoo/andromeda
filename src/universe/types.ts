import type { Rgb, Vec3 } from '../core/math';
import type { CivDef } from './civ';

export type PlanetType =
  | 'terran' | 'ocean' | 'desert' | 'ice' | 'barren' | 'molten' | 'toxic' | 'exotic' | 'gas' | 'icegiant'
  /** One city from pole to pole. */
  | 'city';

export type StarKind = 'O' | 'B' | 'A' | 'F' | 'G' | 'K' | 'M' | 'giant' | 'whitedwarf' | 'neutron' | 'blackhole';

/** A star as the map sees it. Cheap: no planets are generated for these. */
export interface StarRef {
  /** Sector coordinates and index inside the sector: the permanent address. */
  sx: number; sy: number; sz: number; n: number;
  /** Galactic position in light years. The disc lies in the xz plane. */
  pos: Vec3;
  kind: StarKind;
  temp: number;
  /** Luminosity relative to the Sun. */
  lum: number;
  color: Rgb;
  seed: number;
  name: string;
}

export interface TerrainParams {
  contWave: number; contAmp: number; land: number; seaDepth: number;
  mtnWave: number; mtnAmp: number; mtnBias: number;
  hillWave: number; hillAmp: number;
  duneAmp: number; craterAmp: number;
  terraceStep: number; terraceMix: number;
  crackAmp: number;
}

export interface Palette {
  sand: Rgb; low: Rgb; lowAlt: Rgb; high: Rgb; rock: Rgb; rockAlt: Rgb; snow: Rgb; seabed: Rgb; grass: Rgb;
}

export interface AtmosphereDef {
  rayleigh: Vec3; mie: number; mieColor: Rgb; scaleHeight: number; mieHeight: number; top: number; g: number;
}
export interface OceanDef { color: Rgb; absorb: Vec3; wave: number }
export interface CloudDef { coverage: number; base: number; thickness: number; color: Rgb; density: number; seed: number }
export interface RingDef { inner: number; outer: number; color: Rgb; alt: Rgb; seed: number }
export interface FloraDef {
  /** 0 to 1. */
  trees: number; grass: number; style: number; leaf: Rgb; leafAlt: Rgb; bark: Rgb; glow: number; height: number; seed: number;
}

/** A city as planned. Terrain picks the actual ground for it: see `Terrain.cities`. */
export interface CityPlan { seed: number; name: string; /** Who built it, and so how it looks. */ faction: number; /** Who has it now, if the war has made that somebody else: see war.ts. */ owner?: number; /** Metres. */ radius: number; /** No breathable air outside. */ dome: boolean }

export interface PlanetDef {
  id: number;
  name: string;
  seed: number;
  type: PlanetType;
  /** Metres. Worlds are about a tenth of real size, so trips stay short. */
  radius: number;
  /** System-space position in metres, star at the origin. */
  pos: Vec3;
  /** Index of the parent planet for moons, or -1. */
  parent: number;
  orbitAu: number;
  /** Rotation axis and day length in seconds. */
  axis: Vec3; day: number; phase: number;
  gravity: number;
  tempK: number;
  terrain: TerrainParams;
  palette: Palette;
  atmosphere: AtmosphereDef | null;
  ocean: OceanDef | null;
  clouds: CloudDef | null;
  ring: RingDef | null;
  flora: FloraDef | null;
  /** Height above which snow settles, metres. */
  snowLine: number;
  creatures: number;
  /** Settlements. Empty on a `city` world, where the whole surface is one. */
  cities: CityPlan[]; /** Venar Prime, the Dominion's own city world: universe/capital. */ prime?: boolean;
  /** Whose space it is in, by faction, or null: who lives there when nobody has built a town. Not who has won it since. */
  folk?: number | null;
  weather: 'none' | 'snow' | 'dust' | 'spores' | 'ember' | 'pollen';
  /** Tones for banded giants. */
  bands: Rgb[];
  tagline: string;
  /** Set on what is left once a world has been destroyed: what it was, and what is floating about where it stood. */
  rubble?: { was: string; radius: number; rock: Rgb; crust: Rgb; giant: boolean };
}

export interface SystemDef {
  star: StarRef;
  /** Metres. */
  starRadius: number;
  planets: PlanetDef[];
  /** Anything unusual worth showing on the map. */
  notes: string[];
  civ: CivDef;
}
