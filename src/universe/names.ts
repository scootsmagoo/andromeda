import { Rng } from '../core/rng';

const START = ['Al', 'An', 'Ar', 'Bel', 'Ca', 'Cer', 'Da', 'Dra', 'El', 'Er', 'Fa', 'Gal', 'Hal', 'Il', 'Ish', 'Ka', 'Kor', 'La', 'Lu', 'Ma', 'Mir', 'Na', 'Nor', 'O', 'Or', 'Pra', 'Quo', 'Ra', 'Rhu', 'Sa', 'Sel', 'Shi', 'Ta', 'Tho', 'Ul', 'Va', 'Ve', 'Wy', 'Xe', 'Ya', 'Ze', 'Zor'];
const MID = ['ba', 'ce', 'da', 'dri', 'e', 'ga', 'i', 'ka', 'la', 'li', 'lo', 'ma', 'mi', 'na', 'ne', 'o', 'ra', 'ri', 'ro', 'sa', 'she', 'ta', 'the', 'ti', 'u', 'va', 've', 'vi', 'za'];
const END = ['b', 'dan', 'dor', 'gon', 'k', 'l', 'lar', 'lis', 'm', 'mar', 'n', 'nar', 'nis', 'on', 'phe', 'r', 'ra', 'rion', 'ris', 's', 'sh', 'th', 'thys', 'tis', 'tor', 'x', 'xis', 'zar'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

export function properName(rng: Rng): string {
  const mids = rng.weighted([[0, 3], [1, 5], [2, 1.5]] as const);
  let s = rng.pick(START);
  for (let i = 0; i < mids; i++) s += rng.pick(MID);
  return s + rng.pick(END);
}

export function starName(seed: number): string {
  const rng = new Rng(seed ^ 0x51ab);
  const base = properName(rng);
  const r = rng.next();
  if (r < 0.18) return `${base} ${rng.pick(['Prime', 'Major', 'Minor', 'Reach', 'Deep', 'Gate', 'Verge'])}`;
  if (r < 0.34) return `${base}-${rng.int(2, 99)}`;
  return base;
}

export const planetName = (star: string, i: number) => `${star} ${ROMAN[i] ?? i + 1}`;
export const moonName = (planet: string, i: number) => `${planet}${'abcdefgh'[i] ?? '?'}`;

export function speciesName(rng: Rng): string {
  const a = properName(rng);
  const g = a + rng.pick(['ia', 'us', 'ea', 'opsis', 'ella']);
  return `${g} ${rng.pick(['gigas', 'lumen', 'vagans', 'mirabilis', 'tacita', 'errans', 'spinosa', 'caerulea', 'nocturna', 'velata', 'cantans', 'fulgens'])}`;
}
