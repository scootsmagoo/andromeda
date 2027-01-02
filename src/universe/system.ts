import { clamp, hex, hsl, lerp, mixRgb, type Rgb, type Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { DOMINION, capitalOf, holdAt, settle } from './civ';
import { moonName, planetName } from './names';
import { after } from './lost';
import { occupied } from './war';
import type {
  AtmosphereDef, CloudDef, FloraDef, OceanDef, Palette, PlanetDef, PlanetType, RingDef, StarKind, StarRef, SystemDef, TerrainParams,
} from './types';

/** One AU at our one-tenth scale, in metres. */
export const AU = 1.496e10;

const STAR_RADIUS: Record<StarKind, number> = {
  O: 6.5e8, B: 3.6e8, A: 1.4e8, F: 1.0e8, G: 7.5e7, K: 5.8e7, M: 3.2e7,
  giant: 1.5e9, whitedwarf: 7e6, neutron: 2.5e6, blackhole: 2.4e7,
};

export function starDescription(k: StarKind): string {
  const d: Record<StarKind, string> = {
    O: 'Blue supergiant', B: 'Blue star', A: 'White star', F: 'Yellow-white star', G: 'Yellow star', K: 'Orange star', M: 'Red dwarf',
    giant: 'Red giant', whitedwarf: 'White dwarf', neutron: 'Neutron star', blackhole: 'Black hole',
  };
  return d[k];
}

export const TYPE_LABEL: Record<PlanetType, string> = {
  terran: 'Temperate world', ocean: 'Ocean world', desert: 'Desert world', ice: 'Frozen world', barren: 'Airless rock',
  molten: 'Molten world', toxic: 'Toxic world', exotic: 'Anomalous world', gas: 'Gas giant', icegiant: 'Ice giant', city: 'City world',
};

const TAGLINES: Record<PlanetType, string[]> = {
  terran: ['Breathable. Suspiciously nice.', 'Rain, forests, something singing far away.', 'You could retire here.'],
  ocean: ['Bring a towel.', 'More horizon than land.', 'Islands, storms, very deep water.'],
  desert: ['Dunes older than language.', 'Dry heat. The wet kind left long ago.', 'Mesas, dust and long shadows.'],
  ice: ['Cold enough to hear.', 'Glaciers creak under a pale sun.', 'Wear the thick socks.'],
  barren: ['Every crater is a story about bad luck.', 'No air. Excellent stargazing.', 'Footprints last a billion years.'],
  molten: ['The floor is, in fact, lava.', 'Do not lick the rocks.', 'Still under construction.'],
  toxic: ['Smells like a chemistry set lost a fight.', 'Keep the helmet on.', 'The lakes are not for swimming.'],
  exotic: ['Physics is taking the day off.', 'Nobody has a good explanation for this.', 'It hums when you are not listening.'],
  gas: ['No surface, all weather.', 'Storms wider than worlds.'],
  icegiant: ['A cold blue nobody has touched.', 'Diamond rain, probably.'],
  city: ['The last tree here has a street named after it.', 'Forty billion people. One of them knows a good noodle place.', 'They ran out of ground and kept going.'],
};

function terrainFor(t: PlanetType, rng: Rng, R: number): TerrainParams {
  const big = clamp(R / 600e3, 0.35, 1.3);
  const base: TerrainParams = {
    contWave: R * rng.range(0.9, 1.5), contAmp: 1500 * big, land: 0, seaDepth: 0,
    mtnWave: rng.range(18e3, 36e3) * big, mtnAmp: rng.range(2600, 5200) * big, mtnBias: 0.09,
    hillWave: rng.range(2200, 4200), hillAmp: rng.range(170, 420),
    duneAmp: 0, craterAmp: 0, terraceStep: 0, terraceMix: 0, crackAmp: 0,
  };
  switch (t) {
    case 'terran':
      return { ...base, land: rng.range(-0.02, 0.14), seaDepth: 1500, contAmp: 1100 * big };
    case 'ocean':
      return { ...base, land: rng.range(-0.4, -0.27), seaDepth: 2600, contAmp: 900, mtnAmp: base.mtnAmp * 0.6 };
    case 'desert':
      return { ...base, duneAmp: rng.range(25, 65), terraceStep: rng.range(160, 420), terraceMix: rng.range(0.5, 0.9), mtnBias: 0 };
    case 'ice':
      return { ...base, crackAmp: rng.range(60, 220), mtnAmp: base.mtnAmp * 1.15, hillAmp: 180 };
    case 'barren':
      return { ...base, craterAmp: 1, mtnAmp: base.mtnAmp * 0.55, contAmp: 1100 * big, hillAmp: 170, mtnBias: -0.08 };
    case 'molten':
      return { ...base, land: rng.range(0.0, 0.12), contAmp: 900, mtnAmp: base.mtnAmp * 1.1, craterAmp: 0.35, crackAmp: 120, hillAmp: 190 };
    case 'toxic':
      return { ...base, land: rng.range(0.02, 0.2), seaDepth: 500, terraceStep: rng.range(60, 160), terraceMix: 0.65, hillAmp: 220 };
    case 'exotic':
      return { ...base, land: 0.1, seaDepth: 600, terraceStep: rng.range(90, 300), terraceMix: rng.range(0.3, 0.95), hillAmp: 300, mtnAmp: base.mtnAmp * 1.35, crackAmp: rng.chance(0.4) ? 180 : 0 };
    case 'city':
      return { ...base, land: 0.3, contAmp: 260, mtnAmp: 0, hillAmp: 34, hillWave: 5200 };
    default:
      return base;
  }
}

function paletteFor(t: PlanetType, rng: Rng, hue: number): Palette {
  const jit = (c: Rgb, a = 0.12): Rgb => [c[0] * rng.range(1 - a, 1 + a), c[1] * rng.range(1 - a, 1 + a), c[2] * rng.range(1 - a, 1 + a)];
  const snow = hex('#e9eef4');
  switch (t) {
    case 'terran': {
      // Mostly green, sometimes autumn or teal.
      const lush = rng.weighted([[hex('#4d6a2c'), 5], [hex('#7a6a2a'), 1.6], [hex('#7a3f26'), 1.2], [hex('#2f6656'), 1.4]] as const);
      return { sand: jit(hex('#c2ad85')), low: jit(lush), lowAlt: jit(mixRgb(lush, hex('#94874c'), 0.45)), high: jit(hex('#6d6650')), rock: jit(hex('#6b645c')), rockAlt: jit(hex('#4b463f')), snow, seabed: hex('#6f6a4e'), grass: jit(mixRgb(lush, hex('#8fae4c'), 0.35)) };
    }
    case 'ocean':
      return { sand: jit(hex('#e3d3aa')), low: jit(hex('#4f7a3a')), lowAlt: jit(hex('#7f8f4b')), high: jit(hex('#5e6a4c')), rock: jit(hex('#5d5a57')), rockAlt: jit(hex('#3c3a3a')), snow, seabed: hex('#b8ab7d'), grass: jit(hex('#6c9a45')) };
    case 'desert': {
      const c = rng.pick([['#c8925a', '#a5562f', '#8a4a2e'], ['#d1b27b', '#a98252', '#7d5e42'], ['#b5653c', '#8c3f27', '#5f2f24'], ['#cbb9a0', '#9c8a78', '#6d6058']]);
      return { sand: jit(hex(c[0]!)), low: jit(hex(c[0]!)), lowAlt: jit(mixRgb(hex(c[0]!), hex(c[1]!), 0.5)), high: jit(hex(c[1]!)), rock: jit(hex(c[1]!)), rockAlt: jit(hex(c[2]!)), snow, seabed: hex(c[2]!), grass: jit(hex('#8a8048')) };
    }
    case 'ice':
      return { sand: jit(hex('#c4d2dc'), 0.05), low: jit(hex('#dbe5ec'), 0.04), lowAlt: jit(hex('#b4ccdb'), 0.06), high: jit(hex('#e6edf2'), 0.03), rock: jit(hex('#59636d')), rockAlt: jit(hex('#38414a')), snow: hex('#eef4f8'), seabed: hex('#6fa3bd'), grass: hex('#a8c0c8') };
    case 'barren': {
      const c = rng.pick([['#8c8780', '#5c5853'], ['#8a7664', '#5b4a3e'], ['#74747c', '#45454e'], ['#9a8f7c', '#665c4d']]);
      return { sand: jit(hex(c[0]!)), low: jit(hex(c[0]!)), lowAlt: jit(mixRgb(hex(c[0]!), hex(c[1]!), 0.6)), high: jit(mixRgb(hex(c[0]!), snow, 0.15)), rock: jit(hex(c[1]!)), rockAlt: jit(mixRgb(hex(c[1]!), [0, 0, 0], 0.3)), snow, seabed: hex(c[1]!), grass: hex(c[1]!) };
    }
    case 'molten':
      return { sand: hex('#2b2523'), low: jit(hex('#332c29')), lowAlt: jit(hex('#4b3a32')), high: jit(hex('#3d3634')), rock: jit(hex('#28231f')), rockAlt: jit(hex('#15110f')), snow: hex('#6d625b'), seabed: hex('#120c0a'), grass: hex('#3d3634') };
    case 'toxic':
      return { sand: jit(hex('#a89a4e')), low: jit(hex('#7c7f3a')), lowAlt: jit(hex('#a3743a')), high: jit(hex('#6e5b3e')), rock: jit(hex('#5b5042')), rockAlt: jit(hex('#3a3830')), snow: hex('#d6d08c'), seabed: hex('#5d6a24'), grass: jit(hex('#8f9a35')) };
    case 'city': {
      const c = rng.pick([['#6f6c68', '#4b4a4c'], ['#73706a', '#54483d'], ['#666c72', '#3f474f']]);
      return { sand: hex(c[0]!), low: hex(c[0]!), lowAlt: hex(c[1]!), high: hex(c[1]!), rock: hex(c[1]!), rockAlt: hex('#34343a'), snow, seabed: hex(c[1]!), grass: hex('#5d6b44') };
    }
    default: {
      const h2 = (hue + rng.range(0.3, 0.6)) % 1;
      return { sand: hsl((hue + 0.08) % 1, 0.45, 0.66), low: hsl(hue, 0.36, 0.42), lowAlt: hsl((hue + 0.07) % 1, 0.4, 0.33), high: hsl(h2, 0.32, 0.42), rock: hsl(h2, 0.22, 0.34), rockAlt: hsl((h2 + 0.05) % 1, 0.28, 0.2), snow: hsl((h2 + 0.5) % 1, 0.35, 0.84), seabed: hsl(hue, 0.4, 0.3), grass: hsl((hue + 0.03) % 1, 0.52, 0.52) };
    }
  }
}

function atmosphereFor(t: PlanetType, rng: Rng, R: number, hue: number): AtmosphereDef | null {
  if (t === 'barren') return null;
  // Scattering strength is written as optical depth over one scale height.
  const spec: Record<Exclude<PlanetType, 'barren'>, { ray: Vec3; mie: number; mc: Rgb; g: number }> = {
    terran: { ray: [0.046, 0.108, 0.265], mie: 0.03, mc: [1, 0.98, 0.95], g: 0.78 },
    ocean: { ray: [0.04, 0.115, 0.3], mie: 0.035, mc: [1, 1, 1], g: 0.78 },
    desert: rng.chance(0.55)
      ? { ray: [0.07, 0.085, 0.11], mie: 0.14, mc: [1, 0.78, 0.55], g: 0.7 }
      : { ray: [0.05, 0.1, 0.21], mie: 0.08, mc: [1, 0.88, 0.7], g: 0.72 },
    ice: { ray: [0.035, 0.085, 0.19], mie: 0.045, mc: [0.92, 0.97, 1], g: 0.75 },
    molten: { ray: [0.13, 0.07, 0.045], mie: 0.16, mc: [1, 0.55, 0.32], g: 0.62 },
    toxic: { ray: [0.12, 0.16, 0.05], mie: 0.18, mc: [0.86, 0.95, 0.45], g: 0.65 },
    exotic: { ray: hsl(hue, 0.85, 0.55).map((v) => 0.03 + v * 0.26) as Vec3, mie: 0.06, mc: hsl((hue + 0.1) % 1, 0.4, 0.85), g: 0.76 },
    gas: { ray: [0.09, 0.1, 0.12], mie: 0.06, mc: [1, 0.92, 0.8], g: 0.7 },
    city: { ray: [0.036, 0.058, 0.105], mie: 0.085, mc: [1, 0.88, 0.72], g: 0.74 },
    icegiant: { ray: [0.05, 0.13, 0.22], mie: 0.05, mc: [0.8, 0.95, 1], g: 0.7 },
  };
  const s = spec[t];
  const H = R * (t === 'gas' || t === 'icegiant' ? 0.006 : 0.0115) * rng.range(0.9, 1.1);
  const k = rng.range(0.8, 1.2);
  return {
    rayleigh: s.ray.map((v) => (v * k) / H) as Vec3, mie: (s.mie * k) / H, mieColor: s.mc,
    scaleHeight: H, mieHeight: H * 0.32, top: H * 8, g: s.g,
  };
}

function oceanFor(t: PlanetType, rng: Rng, hue: number): OceanDef | null {
  if (t === 'terran' || t === 'ocean') {
    const teal = rng.next();
    return { color: mixRgb(hex('#0b3a52'), hex('#0d5a58'), teal), absorb: [0.24, 0.062, 0.045], wave: rng.range(0.7, 1.2) };
  }
  if (t === 'toxic') return { color: hex('#6f8a14'), absorb: [0.1, 0.07, 0.4], wave: 0.35 };
  if (t === 'exotic' && rng.chance(0.65)) {
    const c = hsl((hue + 0.5) % 1, 0.8, 0.4);
    return { color: c, absorb: [0.05 + 0.3 * (1 - c[0]), 0.05 + 0.3 * (1 - c[1]), 0.05 + 0.3 * (1 - c[2])], wave: 0.6 };
  }
  return null;
}

function cloudsFor(t: PlanetType, rng: Rng, H: number): CloudDef | null {
  const cov: Partial<Record<PlanetType, [number, number]>> = { terran: [0.42, 0.58], ocean: [0.46, 0.64], desert: [0.18, 0.36], ice: [0.36, 0.56], toxic: [0.55, 0.72], exotic: [0.3, 0.6], molten: [0.35, 0.55], city: [0.22, 0.4] };
  const c = cov[t];
  if (!c) return null;
  const tint: Partial<Record<PlanetType, Rgb>> = { desert: [1, 0.86, 0.7], toxic: [0.92, 0.95, 0.55], molten: [0.42, 0.36, 0.34], exotic: [1, 0.93, 0.98] };
  return { coverage: rng.range(c[0], c[1]), base: H * rng.range(0.42, 0.6), thickness: H * rng.range(0.3, 0.5), color: tint[t] ?? [1, 1, 1], density: 1, seed: rng.range(0, 100) };
}

function floraFor(t: PlanetType, rng: Rng, p: Palette, hue: number): FloraDef | null {
  const seed = rng.seed();
  switch (t) {
    case 'terran':
      return { trees: rng.range(0.45, 0.95), grass: rng.range(0.7, 1), style: rng.int(0, 2), leaf: mixRgb(p.low, p.grass, 0.35), leafAlt: p.grass, bark: hex('#4c3a2b'), glow: 0, height: rng.range(9, 18), seed };
    case 'ocean':
      return { trees: rng.range(0.4, 0.8), grass: 0.7, style: 2, leaf: hex('#4c7f35'), leafAlt: hex('#83a744'), bark: hex('#7a6449'), glow: 0, height: rng.range(7, 12), seed };
    case 'desert':
      return rng.chance(0.6) ? { trees: 0.07, grass: 0.12, style: 3, leaf: hex('#6d7a45'), leafAlt: hex('#97935a'), bark: hex('#6e6a44'), glow: 0, height: rng.range(3, 6), seed } : null;
    case 'toxic':
      return { trees: rng.range(0.25, 0.6), grass: 0.35, style: 1, leaf: hex('#8b8f2f'), leafAlt: hex('#c0762c'), bark: hex('#5a4f38'), glow: 0.12, height: rng.range(6, 14), seed };
    case 'exotic':
      return { trees: rng.range(0.4, 0.9), grass: rng.range(0.6, 1), style: rng.int(0, 3), leaf: hsl((hue + 0.45) % 1, 0.7, 0.5), leafAlt: hsl((hue + 0.6) % 1, 0.75, 0.6), bark: hsl((hue + 0.5) % 1, 0.25, 0.25), glow: rng.range(0.3, 0.9), height: rng.range(10, 26), seed };
    default:
      return null;
  }
}

function ringFor(rng: Rng, R: number, cold: boolean): RingDef {
  const inner = R * rng.range(1.35, 1.6);
  return {
    inner, outer: inner * rng.range(1.35, 1.75),
    color: cold ? hex('#c9d3d9') : rng.pick([hex('#d8c4a0'), hex('#c7a98a'), hex('#b9b6b0')]),
    alt: rng.pick([hex('#8d7a66'), hex('#77706a'), hex('#a08c74')]), seed: rng.range(0, 1000),
  };
}

function gasBands(t: PlanetType, rng: Rng): Rgb[] {
  if (t === 'icegiant') {
    const h = rng.range(0.5, 0.62);
    return [hsl(h, 0.5, 0.62), hsl(h, 0.55, 0.5), hsl(h + 0.02, 0.45, 0.72), hsl(h - 0.02, 0.6, 0.42)];
  }
  const sets = [
    ['#d9c3a0', '#a9744b', '#efe2cc', '#8c5a3c'], ['#e2cf9f', '#c9a566', '#f0e6c6', '#a98350'],
    ['#c98d6b', '#7e4234', '#e6c0a0', '#59302b'], ['#a9b0bd', '#6c7488', '#d5d8dd', '#4b5267'], ['#b59ac0', '#6f5788', '#dccbe0', '#4a3a63'],
  ];
  return rng.pick(sets).map(hex);
}

interface MakeOpts { id: number; name: string; seed: number; type: PlanetType; radius: number; pos: Vec3; parent: number; au: number; tempK: number; ring?: boolean }

export function makePlanet(o: MakeOpts): PlanetDef {
  const rng = new Rng(o.seed);
  const R = o.radius;
  const hue = rng.next();
  const giant = o.type === 'gas' || o.type === 'icegiant';
  const palette = paletteFor(o.type, rng, hue);
  const terrain = terrainFor(o.type, rng, R);
  const atmosphere = atmosphereFor(o.type, rng, R, hue);
  const ocean = oceanFor(o.type, rng, hue);
  const clouds = atmosphere ? cloudsFor(o.type, rng, atmosphere.scaleHeight) : null;
  const flora = floraFor(o.type, rng, palette, hue);
  const tilt = rng.range(0, 0.45) * (o.parent >= 0 ? 0.3 : 1);
  const ta = rng.range(0, 6.28);
  const snowLine = o.type === 'ice' ? -1e9 : o.type === 'terran' ? rng.range(1500, 2600) : o.type === 'exotic' ? rng.range(1800, 3200) : o.type === 'ocean' ? 2400 : 1e9;
  const weather = ({ ice: 'snow', desert: 'dust', toxic: 'spores', molten: 'ember', exotic: 'pollen', terran: 'pollen' } as Partial<Record<PlanetType, PlanetDef['weather']>>)[o.type] ?? 'none';
  return {
    id: o.id, name: o.name, seed: o.seed, type: o.type, radius: R, pos: o.pos, parent: o.parent, orbitAu: o.au,
    axis: [Math.sin(tilt) * Math.cos(ta), Math.cos(tilt), Math.sin(tilt) * Math.sin(ta)],
    day: rng.range(1500, 3600) * (giant ? 0.6 : 1), phase: rng.range(0, 6.28),
    gravity: giant ? rng.range(12, 24) : clamp(9.2 * Math.pow(R / 620e3, 0.8) * rng.range(0.85, 1.15), 1.4, 13),
    tempK: o.tempK, terrain, palette, atmosphere, ocean, clouds,
    ring: o.ring ? ringFor(rng, R, o.tempK < 180) : null, flora, snowLine,
    creatures: o.type === 'terran' || o.type === 'ocean' ? rng.range(0.3, 0.9) : o.type === 'exotic' || o.type === 'toxic' ? rng.range(0.6, 1) : 0,
    cities: [], weather, bands: giant ? gasBands(o.type, rng) : [], tagline: rng.pick(TAGLINES[o.type]),
  };
}

function typeAt(rng: Rng, tempK: number): PlanetType {
  if (tempK > 620) return rng.weighted([['molten', 5], ['barren', 3], ['gas', 1.2]] as const);
  if (tempK > 330) return rng.weighted([['desert', 4], ['barren', 2.4], ['toxic', 2.6], ['molten', 0.6], ['exotic', 0.8], ['gas', 0.7]] as const);
  if (tempK > 215) return rng.weighted([['terran', 3.4], ['ocean', 2.2], ['desert', 1.8], ['exotic', 1.5], ['toxic', 1.1], ['gas', 0.8]] as const);
  if (tempK > 120) return rng.weighted([['ice', 3], ['gas', 4.5], ['barren', 1.4], ['exotic', 0.7], ['icegiant', 1.6]] as const);
  return rng.weighted([['ice', 3], ['gas', 2], ['icegiant', 4], ['barren', 1.4]] as const);
}

/** A system as it stands today, less whatever somebody has done to it, and under whoever has won it. */
export const generateSystem = (star: StarRef): SystemDef => occupied(after(pristine(star)));
/** A system as it was made. */
export function pristine(star: StarRef): SystemDef {
  const rng = new Rng(hash32(star.seed, 0x5e57));
  const planets: PlanetDef[] = [];
  const notes: string[] = [];
  const count = star.kind === 'blackhole' || star.kind === 'neutron' ? rng.int(1, 4) : star.kind === 'O' || star.kind === 'B' ? rng.int(1, 5) : rng.int(3, 8);
  const heat = Math.sqrt(star.lum);
  let au = Math.max(rng.range(0.28, 0.55) * Math.sqrt(heat), (STAR_RADIUS[star.kind] * 5) / AU);
  // Bright stars push the temperate zone far out. Compress so trips stay sensible.
  au = clamp(au, 0.06, 6);
  const effHeat = heat > 3 ? 3 + Math.log2(heat / 3) * 1.5 : heat;
  for (let i = 0; i < count; i++) {
    const tempK = (278 * Math.sqrt(effHeat)) / Math.sqrt(au);
    const type = typeAt(rng, tempK);
    const giant = type === 'gas' || type === 'icegiant';
    const radius = type === 'gas' ? rng.range(3.4e6, 6.5e6) : type === 'icegiant' ? rng.range(1.9e6, 3e6) : type === 'barren' ? rng.range(180e3, 420e3) : rng.range(380e3, 820e3);
    const a = rng.range(0, 6.283);
    const incl = rng.gauss() * 0.02;
    const pos: Vec3 = [Math.cos(a) * au * AU, Math.sin(a * 1.7) * incl * au * AU, Math.sin(a) * au * AU];
    const id = planets.length;
    const name = planetName(star.name, i);
    const p = makePlanet({ id, name, seed: rng.seed(), type, radius, pos, parent: -1, au, tempK, ring: giant ? rng.chance(0.6) : rng.chance(0.09) });
    planets.push(p);
    if (type === 'exotic') notes.push('Anomalous world');
    if (type === 'terran') notes.push('Temperate world');

    const moons = giant ? rng.int(1, 4) : rng.weighted([[0, 5], [1, 4], [2, 1.2]] as const);
    let d = p.ring ? p.ring.outer * 1.25 : radius * rng.range(3.2, 5);
    for (let m = 0; m < moons; m++) {
      const mt = tempK + rng.range(-20, 45);
      const mr = giant ? rng.range(140e3, 460e3) : rng.range(70e3, Math.min(240e3, radius * 0.42));
      let t: PlanetType = mr < 150e3 ? 'barren' : typeAt(rng, mt);
      if (t === 'gas' || t === 'icegiant') t = 'ice';
      if (mt < 170 && t === 'barren' && rng.chance(0.5)) t = 'ice';
      const ma = rng.range(0, 6.283);
      const mi = rng.gauss() * 0.12;
      planets.push(makePlanet({
        id: planets.length, name: moonName(name, m), seed: rng.seed(), type: t, radius: mr, parent: id, au, tempK: mt,
        pos: [pos[0] + Math.cos(ma) * d, pos[1] + mi * d, pos[2] + Math.sin(ma) * d],
      }));
      if (t === 'terran') notes.push('Habitable moon');
      d = d * rng.range(1.35, 1.8) + mr * 4;
    }
    au *= rng.range(1.45, 2.05);
  }
  crown(star, planets);
  if (star.kind === 'blackhole') notes.unshift(star.seed === hash32(0x4d3331, 0) ? 'Supermassive black hole' : 'Black hole');
  if (star.kind === 'neutron') notes.unshift('Pulsar');
  const starRadius = star.sx === 0 && star.sy === 0 && star.sz === 0 && star.n === 0 ? 1.6e8 : STAR_RADIUS[star.kind] * lerp(0.85, 1.2, rng.next());
  const civ = settle(star, planets, starRadius);
  for (const p of planets) p.folk = civ.faction?.id ?? null;
  if (planets.some((p) => p.type === 'city')) notes.unshift('City world');
  if (civ.capital) notes.unshift(`Capital of ${civ.faction!.name.replace(/^The /, 'the ')}`);
  return { star, starRadius, planets, notes: [...new Set(notes)], civ };
}

/** Capitals always have a city world. Very rarely, so does somewhere else. */
function crown(star: StarRef, planets: PlanetDef[]) {
  const capital = capitalOf(star);
  if (!capital && (hash32(star.seed, 0xc0c0) % 1000 > 14 || holdAt(star.pos).strength < 0.45)) return;
  const main = planets.filter((p) => p.parent < 0);
  const solid = main.filter((p) => !isGiant(p) && p.radius > 3e5);
  if (!capital && !solid.length) return;
  const p = (solid.length ? solid : main).sort((a, b) => Math.abs(a.tempK - 288) - Math.abs(b.tempK - 288))[0]!;
  const city = makePlanet({ id: p.id, name: p.name, seed: p.seed, type: 'city', radius: clamp(p.radius, 4.6e5, 7.6e5), pos: p.pos, parent: -1, au: p.orbitAu, tempK: clamp(p.tempK, 268, 306) });
  if (capital?.id === DOMINION) { city.prime = true; city.name = `${star.name} Prime`; }
  planets[p.id] = city;
}

/** What a world is called on a label. */
export const typeLabel = (p: Pick<PlanetDef, 'type' | 'rubble'>) => (p.rubble ? 'Debris field' : TYPE_LABEL[p.type]);
export const isGiant = (p: PlanetDef) => p.type === 'gas' || p.type === 'icegiant';
