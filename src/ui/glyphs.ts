import type { Trade } from '../universe/quarter';
import type { KeeperRole } from '../universe/keepers';
import { GROUP, WORD } from '../universe/finder';
import type { SpotKind } from '../universe/finder';
import type { StrangeId } from '../universe/strange';

/** Every sort of thing a map of a town points at, and everything on the list of places. */
export type BlipKind = Trade | KeeperRole | SpotKind | 'works' | 'all' | 'city' | 'station' | 'battle' | 'world' | 'moon' | 'system' | 'mine' | 'ship' | 'car' | 'port' | 'quarter' | 'enclave' | 'civic' | 'landmark' | 'way' | 'favour' | 'story' | 'job' | 'target' | 'wish' | 'mate' | 'foe' | 'lost' | StrangeId;

/** Drawn in a box of 24. `f` is filled, `s` is stroked. */
const ART: Partial<Record<BlipKind, { f?: string; s?: string; w?: number }>> = {
  // Lost property: a luggage label, and what each of the nine gives.
  lost: { s: 'M4 4h8l8.5 8.5-8 8L4 12z', f: 'M8.4 6.5a1.7 1.7 0 1 0 .01 0z', w: 2 },
  kitchen: { s: 'M2.5 5c5.5 0 8 1.8 8.6 5M2.5 19c5.5 0 8-1.8 8.6-5M21.5 6.5c-3 .3-4.6 1.4-5.2 3.2', f: 'M14.6 10.3a1.9 1.9 0 1 0 .01 0z', w: 2.3 },
  orchard: { s: 'M12 10V5M12 6.5c0-2.6 2-4 5-4M12 8c0-2.2-1.8-3.4-4.4-3.4', f: 'M12 9.5a6.2 6.2 0 1 0 .01 0z', w: 2 },
  animal: { s: 'M13.5 5.5V3M17.5 6.5l1.8-2.2M20 10l2.4-.8', f: 'M2 9.5h12.5a5.7 5.7 0 1 1-5.6 7V13H2zM14.4 13.2a2 2 0 1 0 .01 0z', w: 2 },
  house: { s: 'M12 1.5V9', f: 'M8 9.2h8c1 3.2-1.2 7.6-4 13.3-2.800-5.700-5-10.100-4-13.300z', w: 1.800 },
  tuesday: { s: 'M12 6.8a7.3 7.3 0 1 0 .01 0zM12 10.300v4l-3 1.700M9.800 3h4.400M12 3v3.500', w: 2 },
  song: { s: 'M7.800 2.500v7.200a4.200 4.200 0 0 0 8.400 0V2.500M12 14v8', w: 2.500 },
  sleeper: { s: 'M3.500 4.500h7.500l-7.500 9h7.500M14 12h6l-6 7.500h6', w: 2.300 },
  mirror: { s: 'M17.200 4.500a2.200 2.200 0 1 0 .01 0zM14 11h6.500v5.200h-1.500V21h-3.500v-4.800H14z', f: 'M6.800 4a2.600 2.600 0 1 0 .01 0zM3 10.500h7.600v6H9.200V22H4.400v-5.500H3z', w: 1.400 },
  office: { s: 'M7.500 7.800a4.200 4.200 0 1 0 .01 0zM11.700 12h10.300M18 12v4M21.500 12v3', w: 2.500 },
  grocer: { f: 'M12 8c-2-2-7-1.5-7 4 0 5 3.5 8.5 5.5 8.5 .7 0 1-.5 1.5-.5s.8.5 1.5.5c2 0 5.5-3.5 5.5-8.5 0-5.5-5-6-7-4z', s: 'M12 8c0-2.5 1-4 3.5-5', w: 2 },
  clinic: { f: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z' },
  tailor: { f: 'M8.5 4 3 8l2.5 4L7 11v9h10v-9l1.5 1L21 8l-5.5-4a3.6 3.6 0 0 1-7 0z' },
  plants: { f: 'M12 13C4 13 3.5 7 4 4c5-.5 8.5 2 8 9zM12.5 15c0-5 3-7 7.5-6.5 .3 4.5-2.5 7-7.5 6.5z', s: 'M12.3 11v10', w: 2 },
  books: { f: 'M11 6.5C9 5 6 4.5 3 5v13c3-.5 6 0 8 1.5zM13 6.5C15 5 18 4.5 21 5v13c-3-.5-6 0-8 1.5z' },
  pets: { f: 'M12 12c-3 0-6 3.5-6 6 0 3 4 2 6 2s6 1 6-2c0-2.5-3-6-6-6zM5 8.5a2.1 2.6 0 1 0 .01 0zM9.3 4a2.1 2.7 0 1 0 .01 0zM14.7 4a2.1 2.7 0 1 0 .01 0zM19 8.5a2.1 2.6 0 1 0 .01 0z' },
  garage: { f: 'M20.5 7.5 17 11l-3.5-.7L13 7l3.5-3.5A6 6 0 0 0 9 11L3.5 16.5a2.8 2.8 0 0 0 4 4L13 15a6 6 0 0 0 7.5-7.5z' },
  bar: { f: 'M4 4h16l-6.7 8.5V18H17v2.5H7V18h3.7v-5.5z' },
  night: { f: 'M15 3a9 9 0 1 0 6 12.5A8 8 0 0 1 15 3z' },
  den: { f: 'M12 5C7 5 3.5 9 2 12c1.5 3 5 7 10 7s8.5-4 10-7c-1.5-3-5-7-10-7zm0 3.2a3.8 3.8 0 1 1 0 7.6 3.8 3.8 0 0 1 0-7.6z' },
  farm: { f: 'M12 21c-1.5-2-4-7-4-10 0-2 2-3 4-3s4 1 4 3c0 3-2.5 8-4 10z', s: 'M12 8V3M10.5 7.5 7 4M13.5 7.5 17 4', w: 2 },
  hall: { f: 'M12 3 3 8.5V10h18V8.5zM5 11.5h3V18H5zM10.5 11.5h3V18h-3zM16 11.5h3V18h-3zM3 19.3h18V22H3z' },
  market: { f: 'M3.5 11 5.5 4h13l2 7a2.8 2.8 0 0 1-5.6 0 2.8 2.8 0 0 1-5.7 0 2.8 2.8 0 0 1-5.7 0zM5 15h14v5.5H5z' },
  work: { f: 'M3.5 8 12 3.5 20.5 8 12 12.5zM3.5 10.2l7.5 4v7l-7.5-4zM20.5 10.2l-7.5 4v7l7.5-4z' },
  hunt: { s: 'M12 5.5a6.5 6.5 0 1 0 .01 0zM12 2v6M12 16v6M2 12h6M16 12h6', w: 2.2 },
  yard: { f: 'M4 5h9V2.5h3V5h4v3h-4v4.5l3 3-3.5 3.5-3.5-3.5 2-2V8H9v10h3v3H3v-3h2.5V8H4z' },
  arms: { f: 'M8 9c0-3 2-6 4-7 2 1 4 4 4 7zM8 10.5h8V18H8zM7 19.5h10V22H7z' },
  groups: { f: 'M5 3h2.5v19H5zM8.5 4H20l-3.5 4 3.5 4.5H8.5z' },
  ship: { f: 'M12 2l3.2 7.5L22 16v2.5l-7-1.5-1 4h-4l-1-4-7 1.5V16l6.8-6.5z' },
  car: { f: 'M6.5 6h11l2 5.5c1 .4 1.5 1.2 1.5 2.3V18h-2.5v2h-3v-2h-7v2h-3v-2H3v-4.2c0-1.1.5-1.9 1.5-2.3zM8 8l-1.2 3.3h10.4L16 8z' },
  port: { s: 'M12 3a9 9 0 1 0 .01 0zM9 8v8M15 8v8M9 12h6', w: 2.4 },
  quarter: { f: 'M12 3 2.5 11H5v9.5h5V15h4v5.5h5V11h2.5z' },
  enclave: { f: 'M12 2.5 21 9v3H3V9zM4.5 13.500h4V21h-4zM10 13.500h4V21h-4zM15.500 13.500h4V21h-4z', s: 'M12 3V.8', w: 2 },
  civic: { f: 'M12 2 21.500 7.500V10h-19V7.500zM4.500 11.500h2.600V18H4.500zM10.700 11.500h2.600V18h-2.600zM16.900 11.500h2.600V18h-2.600zM2.500 19.500h19V22h-19z' },
  landmark: { f: 'M12 1.5 13.6 8l2 13.5H21V23H3v-1.5h5.4L10.4 8z' },
  favour: { f: 'M12 2.5 21.5 12 12 21.5 2.5 12z' },
  story: { f: 'M12 2l2.9 6.7 7.1.7-5.4 4.8 1.6 7.1L12 17.5l-6.2 3.8 1.6-7.1L2 9.4l7.1-.7z' },
  job: { f: 'M3.5 8 12 3.5 20.5 8 12 12.5zM3.5 10.2l7.5 4v7l-7.5-4zM20.5 10.2l-7.5 4v7l7.5-4z' },
  target: { s: 'M12 4a8 8 0 1 0 .01 0z', f: 'M12 9a3 3 0 1 0 .01 0z', w: 2.6 },
  cave: { f: 'M2 21C2 11 6 4 12 4s10 7 10 17h-5.5c0-6-1.500-9-4.500-9s-4.500 3-4.500 9z' },
  ruin: { f: 'M3 20h18v2.500H3zM4.500 8.500h3.200V19H4.500zM10.400 12h3.200v7h-3.200zM16.300 8.500h3.200V19h-3.200zM3 4.500h9.500l-1.500 2.700H3zM15 4.500h6v2.700h-7.500z' },
  shrine: { f: 'M2.500 21 3.800 9.500 7 8.500 8 21zM9.800 21V5l4.400-1.500V21zM16 21l1-12.500 3.200 1L21.500 21z' },
  nest: { f: 'M12 7.500a4.200 5.200 0 1 0 .01 0z', s: 'M8.500 10 4 5.500M8 13H2.500M8.500 15.500 4.500 20M15.500 10 20 5.500M16 13h5.500M15.500 15.500l4 4.500', w: 2.2 },
  camp: { f: 'M12 3 22 21h-6.800L12 13.500 8.800 21H2z' },
  wreck: { f: 'M3 8.500 12 11l3.500 6.500H7zM14.500 3l5.500 2-2.500 9-4.500-4zM2 19.500h20V22H2z' },
  outpost: { f: 'M3.500 4.500C2.500 11 8.500 17 15.500 15.500z', s: 'M9.500 10l6-6M10.500 15v6M6 21h9M17 9a5 5 0 0 0-3.500-3.500', w: 2.2 },
  pod: { f: 'M12 9.500c3.700 0 5.800 2.800 5.800 6L16 21.500H8l-1.800-6c0-3.200 2.100-6 5.800-6z', s: 'M8.300 6.800a5.500 5.500 0 0 1 7.400 0M5.500 3.800a9.500 9.500 0 0 1 13 0', w: 2 },
  geyser: { f: 'M2.500 21.500c2-4 17-4 19 0z', s: 'M12 17V8.500M12 9c0-4-5.500-5-6.500-.500M12 9c0-4 5.500-5 6.500-.500M12 6V3', w: 2.4 },
  bones: { s: 'M4 20C3 9 8 4 20 4M7 8.500l5.500 6M10.500 6.500 16 13M15 5l4.500 5.500M4.500 12.500 9.500 18', w: 2.3 },
  grove: { f: 'M12 2c4 0 7 2.800 7 6.300 0 3.400-2.800 5.500-5.500 5.700V21.500h-3V14C7.800 13.800 5 11.700 5 8.300 5 4.800 8 2 12 2z' },
  reef: { s: 'M12 21.500V4M12 16.500C8 16.500 6 14 6 8.500M12 13.500c4 0 6-2 6-7M6 12.500 3 10.500M18 10l3-2.500', w: 2.5 },
  sunken: { f: 'M2.500 9.500 20 14l-4 4.500H7.500zM11 2l3.500 8.800-6-1.600z', s: 'M2 21.500c2-1.500 4.500-1.500 6.500 0s4.500 1.500 6.500 0 4.500-1.500 6.500 0', w: 1.8 },
  deep: { s: 'M2.500 5H7l5 15.500L17 5h4.500M9.800 11h4.400', w: 2.4 },
  dome: { f: 'M3 16.500a9 9.500 0 0 1 18 0zM2 18h20v3H2z' },
  hamlet: { f: 'M7 6 1.500 11v9.500h11V11zM16.500 3l-4.200 4.200 2.200 2.200v11.100H22.500V9zM5.500 14h3v6.500h-3z' },
  works: { f: 'M3 20.500V10l5 3.500V10l5 3.500V10l5 3.500V4h3v16.500z' },
  stop: { f: 'M3 20.500V11L12 5l9 6v9.500h-3.500V13h-11v7.500zM9.500 15h5v5.500h-5z' },
  icerig: { s: 'M6 21 11 4h2l5 17M7.700 15.500h8.600M9.300 10h5.400M12 4v17M12 1.500V4', w: 2.1 },
  tubes: { f: 'M1.500 20.500C1.500 10 6 5 12 5s10.500 5 10.500 15.500zM8 20.500h8c0-6-1.300-9-4-9s-4 3-4 9z' },
  harvester: { f: 'M4 5.500h9V9h6l2 5H4zM3 15.500h18a3 3 0 0 1 0 6H3a3 3 0 0 1 0-6zM5.500 17.300a1.300 1.300 0 1 0 .01 0zM12 17.300a1.300 1.300 0 1 0 .01 0zM18.500 17.300a1.300 1.300 0 1 0 .01 0z' },
  landing: { f: 'M8.500 3h7l2 4-2 6h-7l-2-6z', s: 'M8 13 4 21M16 13l4 8M12 13v4M2.500 21h4M17.500 21h4', w: 2.2 },
  driver: { s: 'M2 20.500h9c5 0 7.500-4 9-9.500M5.500 20.500V17M10.500 20.500V17M15.500 19v-4.500', f: 'M21.800 2.500 23 11l-6.500-2.200z', w: 2.3 },
  crystals: { f: 'M12 1.500 15.500 8 14 21.500h-4L8.500 8zM4.500 9 7.300 13l1 8.500H4L2.300 14zM19.500 9l2.200 5L20 21.500h-4.300l1-8.500z' },
  dunes: { f: 'M1.500 19c5-1 7-8.500 11-8.500 1.500 3 4.500 7.500 10 8.500zM15.500 7.500c1.500-1 2.500-2.500 4-2.500 .6 2 1.500 4.500 3 6.500-3 0-5.500-1.500-7-4z' },
  waves: { f: 'M2 20.500C3 11 8 5 14 5c4 0 7 2.500 7.500 6-2-2-6-2-7 1s2 7 7.500 8.500z' },
  leap: { s: 'M3 21V15M12 21V10M21 21V15M3 12C5 5 9.500 4.500 12 7M12 7c3-3.500 7.500-2.500 9 5', w: 2.3 },
  jets: { f: 'M4.500 21.500C6 18.500 18 18.500 19.500 21.500z', s: 'M12 18V3M12 7 8.500 3.500M12 7l3.500-3.500M9 18 6.500 9M15 18l2.500-9', w: 2.1 },
  strike: { f: 'M1.500 14.500c4-1 6 4 10.500 4s6.500-5 10.500-4c-.5 4-5 6.500-10.500 6.500S2 18.500 1.500 14.500zM12 11.500a2.700 2.700 0 1 0 .01 0z', s: 'M13.500 9 20 2.500M10.500 8.500 13.500 3', w: 2 },
  all: { f: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
  city: { f: 'M3 21V10.500h5V21zM9.300 21V3h5.500v18zM16.200 21V7.500H21V21z' },
  station: { s: 'M12 4a8 8 0 1 0 .01 0zM4 12h16', f: 'M12 8.800a3.200 3.200 0 1 0 .01 0z', w: 2.3 },
  battle: { s: 'M4 4l13.500 13.500M20 4 6.500 17.500M4 14.500l5.500 5.500M20 14.500 14.500 20', w: 2.4 },
  world: { f: 'M12 5.500a6.500 6.500 0 1 0 .01 0z', s: 'M5.500 15C0 20.500 8 19.500 14 15.500S23.500 4 17.500 7', w: 1.8 },
  moon: { f: 'M15 3a9 9 0 1 0 6 12.500A8 8 0 0 1 15 3z' },
  system: { f: 'M12 8a4 4 0 1 0 .01 0z', s: 'M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', w: 2 },
  mine: { f: 'M12 2a7 7 0 0 1 7 7c0 5-7 13-7 13S5 14 5 9a7 7 0 0 1 7-7zm0 4.300a2.700 2.700 0 1 0 .01 0z' },
  wish: { f: 'M10.2 3h3.6l-.6 11h-2.4zM12 16a2.3 2.3 0 1 0 .01 0z' },
};
interface Style { /** Behind the glyph, or none for a bare shape. */ disc: string | null; ink: string; size: number; bare?: boolean }
const VENUE = '#e8c79a', PORT = '#a9d2f0', GOLD = '#ffd07a';
const STYLE = (k: BlipKind): Style => {
  if (k in WORD) return { disc: '#15171d', ink: GROUP[WORD[k as SpotKind].group].css, size: 21 };
  switch (k) {
    case 'ship': return { disc: '#f3eee6', ink: '#1a1c22', size: 20 };
    case 'car': return { disc: '#2a4a6a', ink: '#f3eee6', size: 17 };
    case 'way': return { disc: null, ink: '#ff6fa3', size: 22 };
    case 'favour': case 'story': case 'job': return { disc: null, ink: GOLD, size: k === 'job' ? 19 : 18 };
    case 'target': return { disc: null, ink: '#ffffff', size: 18 };
    case 'wish': return { disc: GOLD, ink: '#1d160a', size: 17 };
    case 'mate': return { disc: null, ink: '#8fd0ff', size: 11 };
    case 'foe': return { disc: null, ink: '#ff6a50', size: 13 };
    case 'landmark': return { disc: '#5a4526', ink: '#ffe0a0', size: 18 };
    case 'quarter': return { disc: '#5a4028', ink: '#ffdca6', size: 18 };
    case 'enclave': return { disc: '#5a2438', ink: '#ffc9d6', size: 20 };
    case 'civic': return { disc: '#34405a', ink: '#dbe6ff', size: 18 };
    case 'port': return { disc: null, ink: PORT, size: 18 };
    case 'works': return { disc: '#2c2a24', ink: '#c9bd9c', size: 14 };
    case 'market': case 'work': case 'hunt': case 'yard': case 'arms': case 'groups': return { disc: '#1d3448', ink: PORT, size: 17 };
    default: return { disc: '#38291c', ink: VENUE, size: 17 };
  }
};
const made = new Map<string, HTMLCanvasElement>();
/** Size of one across, CSS pixels. */
export const glyphSize = (k: BlipKind) => STYLE(k).size;
/** A small picture ready to be stamped on a map, `scale` pixels to a CSS pixel. */
export function glyph(k: BlipKind, scale: number): HTMLCanvasElement {
  const key = `${k}${scale}`;
  let can = made.get(key);
  if (can) return can;
  const s = STYLE(k), px = Math.ceil((s.size + 4) * scale), c = (can = document.createElement('canvas')).getContext('2d')!;
  can.width = can.height = px;
  c.translate(px / 2, px / 2);
  c.scale(scale, scale);
  const r = s.size / 2, dark = 'rgba(8,9,12,0.9)', a = ART[k];
  if (k === 'way') {
    // A pin with its point on the spot itself.
    c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(-2, -4, -5.5, -5.5, -5.5, -8.2); c.arc(0, -7.2, 5.2, Math.PI, 0); c.bezierCurveTo(5.5, -5.5, 2, -4, 0, 0); c.closePath();
    c.lineWidth = 2; c.strokeStyle = dark; c.stroke(); c.fillStyle = s.ink; c.fill();
    c.beginPath(); c.arc(0, -7.2, 1.9, 0, 7); c.fillStyle = '#fff'; c.fill();
  } else if (k === 'mate' || k === 'foe') {
    c.beginPath(); c.arc(0, 0, r - 1.5, 0, 7); c.fillStyle = s.ink; c.fill(); c.lineWidth = 1.6; c.strokeStyle = dark; c.stroke();
  } else {
    if (s.disc) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = s.disc; c.fill(); c.lineWidth = 1.2; c.strokeStyle = 'rgba(10,11,14,0.85)'; c.stroke(); }
    const z = ((s.disc ? s.size * 0.66 : s.size) / 24), draw = (ink: string, more: number) => {
      c.save(); c.scale(z, z); c.translate(-12, -12);
      c.lineJoin = c.lineCap = 'round';
      if (a?.f) { const q = new Path2D(a.f); if (more) { c.strokeStyle = ink; c.lineWidth = more; c.stroke(q); } c.fillStyle = ink; c.fill(q, 'evenodd'); }
      if (a?.s) { c.strokeStyle = ink; c.lineWidth = (a.w ?? 2) + more; c.stroke(new Path2D(a.s)); }
      c.restore();
    };
    if (!s.disc) draw(dark, 4.5);
    draw(s.ink, 0);
  }
  made.set(key, can);
  return can;
}
/** The same picture as part of a page, in whatever colour the words round it are. */
export function pictogram(k: BlipKind, cls = 'pict'): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), a = ART[k] ?? ART.target!;
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', cls); svg.setAttribute('aria-hidden', 'true');
  const add = (d: string, on: Record<string, string>) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); for (const [q, v] of Object.entries(on)) p.setAttribute(q, v); svg.append(p); };
  if (a.f) add(a.f, { fill: 'currentColor', 'fill-rule': 'evenodd' });
  if (a.s) add(a.s, { fill: 'none', stroke: 'currentColor', 'stroke-width': String(a.w ?? 2), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  return svg;
}
