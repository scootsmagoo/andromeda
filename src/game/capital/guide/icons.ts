import { pictogram, type BlipKind } from '../../../ui/glyphs';
import { WARDS, type PlotDef, type WardId } from '../../../universe/capital';

/** Drawn in a box of 24, as ui/glyphs.ts: `f` filled, `s` stroked. What sort of place a plot is, at a glance. */
const ART = {
  crown: { f: 'M12 1.500 20.500 12 12 22.500 3.500 12zM12 5.500 6.700 12 12 18.500 17.300 12z', s: 'M9 11l3 2.500 3-2.500' },
  dice: { f: 'M4 7.500 12 3l8 4.500v9L12 21l-8-4.500zM12 6.100a1.400 1 0 1 0 .01 0zM7 11.200a1 1.400 0 1 0 .01 0zM9.300 15.200a1 1.400 0 1 0 .01 0zM15.900 12.800a1.100 1.600 0 1 0 .01 0z' },
  glass: { f: 'M4 4h16l-6.700 8.500V18H17v2.500H7V18h3.700v-5.500z' },
  curtain: { f: 'M2.500 3h19v3h-19zM3.500 7.500h6.500c0 5.500-2 9.500-6.500 12zM20.500 7.500H14c0 5.500 2 9.500 6.500 12zM10 20.500h4v1.500h-4z' },
  hat: { f: 'M7 4.500c2-1.200 8-1.200 10 0l.8 10.500H22c0 2.500-4.500 4-10 4S2 17.500 2 15h4.200zM6.700 12h10.600l-.2-2.200H6.900z' },
  mask: { f: 'M2.500 8c4-2.500 7-.5 9.500.5 2.500-1 5.500-3 9.500-.5 0 5-2 8.500-5.500 8.500-2 0-3-1.500-4-2.800-1 1.300-2 2.800-4 2.800C4.500 16.500 2.500 13 2.500 8zM6 11.500c1 1.500 3 1.800 4.200.7C9.500 10.600 7.500 10.300 6 11.500zM18 11.500c-1.500-1.200-3.500-.9-4.200.7 1.200 1.100 3.200.8 4.200-.7z' },
  bed: { f: 'M2 5h2.500v8H22v6.500h-2.500V17h-15v2.500H2zM6 8.500h5a2 2 0 0 1 2 2V12H6zM14 9h5.500a2.500 2.500 0 0 1 2.500 2.500V12h-8z' },
  bag: { f: 'M5 8h14l1.500 13.500h-17z', s: 'M8.500 10V6.500a3.500 3.500 0 0 1 7 0V10' },
  umbrella: { f: 'M12 3c5.500 0 9.500 4 9.500 9-2-1.500-4-1.500-5.500 0-1-1.500-2.500-2-4-2s-3 .5-4 2c-1.500-1.500-3.500-1.500-5.500 0C2.500 7 6.500 3 12 3z', s: 'M12 11v8.500a2 2 0 0 1-4 0M12 3V1.500' },
  coins: { f: 'M9 4c4 0 7 1.200 7 2.800S13 9.500 9 9.500 2 8.400 2 6.800 5 4 9 4zM2 9c1.500 1.300 4 1.900 7 1.900s5.500-.6 7-1.900v2.500c0 1.500-3 2.700-7 2.700s-7-1.200-7-2.700zM2 14c1.500 1.300 4 1.900 7 1.900 1 0 2 0 3-.2v3c-1 .2-2 .3-3 .3-4 0-7-1.200-7-2.700zM17.500 12.500a4.500 4.500 0 1 0 .01 0z' },
  graph: { s: 'M3 3v18h18M6.500 15.500l4-5 3.500 3 6-8M15.500 5.500H20V10' },
  scales: { s: 'M12 3v17.500M6.500 20.500h11M4 6.500h16', f: 'M4.500 7.500 8.500 15h-8zM19.500 7.500l4 7.500h-8z' },
  lean: { f: 'M9 2.500l6.500 1.200L13 21.500H5.500z', s: 'M3 21.500h18M19.500 4v14' },
  flag: { s: 'M4.500 2v20', f: 'M5.500 3h15.500v11H5.500zM9.400 3v3.700h3.900V3zM17.100 3v3.700H21V3zM5.500 6.700v3.700h3.900V6.700zM13.300 6.700v3.700h3.800V6.700zM9.400 10.400V14h3.900v-3.600zM17.100 10.400V14H21v-3.600z' },
  car: { f: 'M6.500 6h11l2 5.500c1 .4 1.500 1.200 1.500 2.300V18h-2.500v2h-3v-2h-7v2h-3v-2H3v-4.200c0-1.100.5-1.900 1.500-2.300zM8 8l-1.200 3.300h10.400L16 8z' },
  spanner: { f: 'M20.500 7.500 17 11l-3.500-.7L13 7l3.500-3.500A6 6 0 0 0 9 11L3.500 16.500a2.800 2.800 0 0 0 4 4L13 15a6 6 0 0 0 7.500-7.500z' },
  hook: { s: 'M4 21V3.500h14M4 8l4.500-4.500M16 3.500v7M16 10.500a3 3 0 1 1-3 3' },
  cog: { f: 'M10 1.500h4l.6 3 2.600 1.100 2.600-1.700 2.800 2.800-1.700 2.600 1.100 2.600 3 .6v0l-3 1.500-1.100 2.600 1.700 2.600-2.800 2.800-2.600-1.700-2.600 1.100-.6 3h-4l-.6-3-2.600-1.100-2.600 1.700-2.800-2.800 1.700-2.600L2 14l-1-2 3-.6 1.100-2.600L3.400 6.200l2.800-2.800 2.600 1.700 1.100-.6zM12 8a4 4 0 1 0 .01 0z' },
  pot: { f: 'M3 10h18l-1.500 8.500a3 3 0 0 1-3 2.500h-9a3 3 0 0 1-3-2.500z', s: 'M8.500 7.500c-1.500-1.500 1.500-2.500 0-5M12.500 7.500c-1.500-1.500 1.500-2.500 0-5M16.500 7.500c-1.500-1.500 1.500-2.500 0-5' },
  cup: { f: 'M3 8.500h14.500v6a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6z', s: 'M18 10h1.500a2.500 2.500 0 0 1 0 5H17.500M7.500 5.500V3M12 5.500V3' },
  fish: { f: 'M2 12c3-5 8-6.500 13-3l5.500-4c-.8 3-.8 11 0 14L15 15c-5 3.500-10 2-13-3zM7 10.300a1.200 1.200 0 1 0 .01 0z' },
  hammer: { f: 'M5 3h11l4.500 4-3.500 3.500H5zM9.500 11.500h4L13 22h-3z' },
  harp: { s: 'M5 21V4c2.500-2 5 2 8 1.500S18.500 4 19.500 6.500L8 21zM8.700 6v11.500M12 7v8.500M15.500 6.500V12' },
  lantern: { f: 'M8 6h8c4 3.500 4 9 0 12.500H8C4 15 4 9.500 8 6z', s: 'M12 1.500V5M8.500 21.500h7M12 7v11' },
  pane: { f: 'M12 1.500 20 8.500v13H4v-13zM11 6.700 6 11v4h5zM13 6.700V15h5v-4zM6 17v2.500h5V17zM13 17v2.500h5V17z' },
  mushroom: { f: 'M12 2.500c6 0 10 4 10 8.500H2c0-4.500 4-8.500 10-8.500zM9.500 12.500h5L16 21.500H8z' },
  comb: { f: 'M12 1.500l4.500 2.600v5.200L12 11.900 7.500 9.300V4.100zM6.700 11l4.500 2.600v5.200l-4.500 2.600-4.500-2.600v-5.200zM17.300 11l4.500 2.600v5.200l-4.500 2.600-4.500-2.600v-5.200z' },
  hands: { f: 'M12 21C5 16 2 12.500 2 8.500 2 5.500 4.300 3.500 7 3.500c2 0 3.800 1 5 3 1.200-2 3-3 5-3 2.700 0 5 2 5 5 0 4-3 7.500-10 12.500z' },
  tree: { f: 'M12 2c4 0 7 2.800 7 6.300 0 3.400-2.800 5.500-5.500 5.700V21.500h-3V14C7.800 13.800 5 11.700 5 8.300 5 4.800 8 2 12 2z' },
  tag: { s: 'M4 4h8l8.500 8.500-8 8L4 12z', f: 'M8.400 6.500a1.700 1.700 0 1 0 .01 0z' },
  hive: { f: 'M10 2h4v4h3v5h3v11H4V11h3V6h3zM9.500 8v2.500h5V8zM6.500 13v2.500h11V13zM6.500 17.500V20h11v-2.500z' },
  gate: { f: 'M2.500 21.500V7L12 2l9.500 5v14.500H18V9.500h-2.200v12h-2V9.500h-3.600v12h-2V9.500H6v12z' },
  stair: { s: 'M3 4h5v5h5v5h5v5h4M18 2.500v6M15.500 6l2.500 3 2.500-3' },
  lighthouse: { f: 'M9 7h6l2 14.500H7zM9.500 2.500h5V6h-5z', s: 'M6.500 4.500 2 3M17.500 4.500 22 3M6.500 6 2 8M17.500 6 22 8' },
  hour: { f: 'M5 2h14v2.500c0 4-4 5.500-5 7.500 1 2 5 3.500 5 7.500V22H5v-2.500C5 15.500 9 14 10 12 9 10 5 8.500 5 4.500z' },
  gondola: { f: 'M1.500 12.500c4 2.500 17 2.500 21-1-1 5-4 7.500-10.500 7.500S3 17 1.500 12.500z', s: 'M14.500 12.500 18.500 3M10 11V6.500M2.500 22h19' },
  volcano: { f: 'M9 9h6l7.500 12.500h-21z', s: 'M12 7.500V2M8.500 6.500 6.500 3M15.500 6.500 17.500 3' },
  bars: { f: 'M3 2.500h18V6H3zM3 18h18v3.500H3zM5 7h2.500v10H5zM10.700 7h2.600v10h-2.600zM16.500 7H19v10h-2.500z' },
  book: { f: 'M11 6.500C9 5 6 4.500 3 5v13c3-.5 6 0 8 1.500zM13 6.500C15 5 18 4.500 21 5v13c-3-.5-6 0-8 1.500z' },
  rocket: { f: 'M12 1.500c3.500 3 4.500 7 4.500 11l3 4v4l-4.500-2h-6l-4.500 2v-4l3-4c0-4 1-8 4.500-11zM12 7.500a2 2 0 1 0 .01 0zM10.500 20h3L12 23z' },
  camera: { f: 'M2 7h12.500v11H2zM16 11l6-3.500v10L16 14zM5 2.500a2 2 0 1 0 .01 0zM11 2.500a2 2 0 1 0 .01 0z' },
  wheel: { s: 'M12 3a8 8 0 1 0 .01 0zM12 3v16M4 11h16M6.300 5.300l11.400 11.400M17.700 5.300 6.300 16.700M12 11 7.500 22M12 11l4.500 11' },
  ball: { s: 'M12 3a9 9 0 1 0 .01 0zM3.500 9.500c5 3 12 3 17 0M3.500 14.500c5-3 12-3 17 0' },
  stamp: { f: 'M9 2.500h6a3 3 0 0 1 1 5L14.500 12H19a2 2 0 0 1 2 2v3H3v-3a2 2 0 0 1 2-2h4.500L8 7.500a3 3 0 0 1 1-5zM4 19h16v2.500H4z' },
  mark: { f: 'M12 1.500 13.600 8l2 13.500H21V23H3v-1.500h5.400L10.400 8z' },
} as const;
type Art = keyof typeof ART;
const OWN: Record<string, Art> = { throne: 'crown', court: 'flag', mile: 'mark', ministry: 'stamp', gallery: 'pane', nought: 'mark', galleria: 'bag', bazaar: 'umbrella', grandcasino: 'dice', arcadia: 'dice', upended: 'dice', eventemper: 'volcano', stillwaters: 'gondola', showroom: 'car', circuit: 'flag', viaduct: 'spanner', scrapyard: 'hook', halftrack: 'cog', commons: 'pot', tidestair: 'fish', songforge: 'hammer', longharp: 'harp', festival: 'lantern', glasstheatre: 'pane', nightgarden: 'mushroom', combhall: 'comb', velvet: 'curtain', alley: 'mask', underhat: 'hat', lateshift: 'lighthouse', hourglass: 'hour', hive: 'hive', reserve: 'gate', undercity: 'stair', sanctuary: 'hands', slowmoot: 'tree', namingworks: 'tag', studio: 'camera', fanshq: 'hands', lot: 'camera', press: 'book', mast: 'mark', fair: 'wheel', arena: 'ball', floor: 'graph', vault: 'coins', lobby: 'glass', weights: 'scales', lean: 'lean', hotel: 'bed', terraces: 'tree', stalks: 'mark', organ: 'harp', prison: 'bars', barracks: 'flag', armoury: 'hammer', school: 'book', walkers: 'cog', teahouse: 'cup', archive: 'book', terminal: 'bag', gantry: 'rocket' };
/** For a plot nobody has drawn one for: by what it says of itself. */
const GUESS: readonly (readonly [RegExp, Art])[] = [[/casino|cards|roulette/i, 'dice'], [/\bzoo|garden|tree|park\b/i, 'tree'], [/hotel|sleep/i, 'bed'], [/\btea\b|cafe/i, 'cup'], [/\bbar\b|drink/i, 'glass'], [/theatre|show|cabaret/i, 'curtain'], [/shop|market|sell/i, 'bag'], [/ship|launch/i, 'rocket'], [/prison|cell/i, 'bars'], [/film|broadcast|studio/i, 'camera'], [/ride|wheel|fair/i, 'wheel'], [/food|eat|soup/i, 'pot'], [/music|organ|sing/i, 'harp'], [/boat|lake|island/i, 'gondola'], [/works|machine|factory/i, 'cog'], [/book|record|paper/i, 'book'], [/race|track|legion|drill/i, 'flag'], [/bank|money/i, 'coins']];
const svg = (a: { f?: string; s?: string }, cls: string) => { const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), add = (d: string, on: Record<string, string>) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); for (const [k, v] of Object.entries(on)) p.setAttribute(k, v); s.append(p); }; s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); if (a.f) add(a.f, { fill: 'currentColor', 'fill-rule': 'evenodd' }); if (a.s) add(a.s, { fill: 'none', stroke: 'currentColor', 'stroke-width': '2.1', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); return s; };
export function plotIcon(p: Pick<PlotDef, 'id' | 'name' | 'what'>, cls = 'pict'): SVGSVGElement { const a = OWN[p.id] ?? GUESS.find(([r]) => r.test(`${p.name} ${p.what}`))?.[1] ?? 'mark'; return svg(ART[a], cls); }
/** A ward's own: that of the thing it is best known for. */
export const wardIcon = (w: WardId, cls = 'pict'): SVGSVGElement => { const p = WARDS[w].plots[0]; return p ? plotIcon(p, cls) : pictogram('ward' as BlipKind, cls); };
/** The planet's: three chevrons in a diamond, which is his, and can be had off the wall. */
export const primeIcon = (cls = 'pict'): SVGSVGElement => svg({ s: 'M12 2 22 12 12 22 2 12zM8 8.500l4 2.700 4-2.700M8 12l4 2.700 4-2.700M9 15.500l3 2 3-2' }, cls);
