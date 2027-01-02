import * as THREE from 'three';
import './map.css';
import { clamp, damp, lerp, smoothstep, type Vec3 } from '../core/math';
import { hash32 } from '../core/rng';
import { FULLSCREEN_VERT, NOISE_GLSL } from '../render/shaders/common';
import { GALAXY_GLSL, GALAXY_GAIN, SATELLITES_GLSL } from '../render/shaders/galaxy';
import type { World } from '../render/world';
import {
  CORE_STAR, REGIONS, SECTOR, comfortableRadius, decodeAddress, distLy, encodeAddress, getStar, regionName, sectorCount, starDensity, starsNear,
} from '../universe/galaxy';
import { atWar, warClock } from '../universe/war';
import { realms } from './realm';
import { FACTIONS, UNALIGNED_CSS, capitalStars } from '../universe/civ';
import { typeLabel, generateSystem, isGiant, starDescription } from '../universe/system';
import type { PlanetDef, StarRef, SystemDef } from '../universe/types';
import { WILD, WILD_BY, type WildId } from '../universe/wilds';

export interface MapCallbacks {
  warp(star: StarRef): void;
  close(): void;
  /** Battles for towns that can be joined, nearest first. */
  battles(): { star: StarRef; title: string; note: string; css: string }[];
  bookmarks(): { name: string; address: string; note: string }[];
  /** What there is in wild space at a star, or without one, every kind there is to look for. */
  wild(star?: StarRef, sys?: SystemDef): WildId[];
  hover?(): void;
  select?(): void;
}

const FOV = 45;
const D_MIN = 9;
const D_MAX = 215_000;
const FOCUS_MAX = 80_000;

/** The rungs between the whole galaxy and one star. One click on the galaxy goes down about one rung. */
const LEVELS = [
  { name: 'Whole galaxy', dist: 152_000 },
  { name: 'Region', dist: 15_000 },
  { name: 'Star field', dist: 1_100 },
  { name: 'Stars', dist: 75 },
] as const;

const BG_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uEye, uProj;
uniform mat3 uRot;
uniform int uSteps;
uniform float uGain, uGrade;
${NOISE_GLSL}
${GALAXY_GLSL}
${SATELLITES_GLSL}
void main() {
  vec2 n = vUv * 2.0 - 1.0;
  vec3 rd = normalize(uRot * vec3((n.x + uProj.z) / uProj.x, n.y / uProj.y, -1.0));
  vec4 g = galaxyMarch(uEye, rd, uSteps, 0.35 + 0.3 * hash12(gl_FragCoord.xy));
  vec3 c = g.rgb + satellites(uEye, rd) * g.a;
  gl_FragColor = vec4(galaxyGrade(c * uGain, uGrade), g.a);
}`;

const SHOW_FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uA, uB;
uniform float uMix, uDim;
void main() {
  vec3 c = mix(texture2D(uA, vUv).rgb, texture2D(uB, vUv).rgb, uMix);
  gl_FragColor = vec4(c * uDim + vec3(0.0011, 0.0012, 0.0019), 1.0);
}`;

const STAR_VERT = /* glsl */ `
attribute vec3 aCol;
attribute vec4 aS; // brightness, fade-in distance, load radius, match
uniform vec3 uFocus;
uniform float uD, uPx, uFilter;
varying vec3 vC; varying float vRing, vSize;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float at = clamp(uD / max(length(mv.xyz), 0.001), 0.28, 1.7);
  float fade = 1.0 - smoothstep(aS.y * 0.62, aS.y, uD);
  fade *= 1.0 - smoothstep(aS.z * 0.72, aS.z, distance(position, uFocus));
  float hit = uFilter * aS.w;
  float near = 1.0 - smoothstep(60.0, 5000.0, uD);
  float s = (5.0 + 10.0 * aS.x) * mix(0.55, 1.0, near) * (0.55 + 0.45 * at);
  float dim = mix(1.0, mix(0.13, 1.0, aS.w), uFilter);
  vRing = hit * fade;
  s = mix(s, max(s, 25.0), hit);
  vSize = s * uPx;
  gl_PointSize = fade * dim < 0.004 ? 0.0 : max(s * uPx, 1.5);
  vC = aCol * fade * dim * at * mix(0.5, 1.0, near) * (0.35 + 1.3 * aS.x);
}`;
const STAR_FRAG = /* glsl */ `
varying vec3 vC; varying float vRing, vSize;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = length(q);
  if (r > 1.0) discard;
  float core = exp(-r * r * 26.0), halo = exp(-r * r * 5.0) * (1.0 - r);
  vec3 c = mix(vC, vec3(dot(vC, vec3(0.333))), 0.45) * core * 3.2 + vC * vC * halo * 0.55;
  if (vRing > 0.0) {
    float w = 2.6 / vSize;
    c += vec3(1.0, 0.56, 0.2) * vRing * 0.7 * smoothstep(w, w * 0.35, abs(r - 0.86));
  }
  gl_FragColor = vec4(c, 1.0);
}`;

/** Rings of known size around the focus, lying in the plane of the disc. */
const RING_FRAG = /* glsl */ `
varying vec2 vP; uniform float uR, uA;
float line(float d, float w) { float px = fwidth(d) * w; return smoothstep(px, px * 0.3, abs(d)); }
void main() {
  float r = length(vP);
  float a = line(r - uR, 1.5) + 0.55 * line(r - uR * 0.5, 1.4) + 0.4 * line(r - uR * 2.0, 1.4);
  float ax = max(line(vP.x, 1.2), line(vP.y, 1.2)) * smoothstep(uR * 2.0, uR * 0.2, r) * 0.32;
  gl_FragColor = vec4(vec3(0.42, 0.58, 1.0) * (a + ax) * uA, 1.0);
}`;

const MINI_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
${NOISE_GLSL}
${GALAXY_GLSL}
void main() {
  vec2 p = (vUv - 0.5) * 172.0;
  vec3 c = galaxyMarch(vec3(p.x, 20.0, p.y), normalize(vec3(0.0001, -1.0, 0.0)), 24, 0.5).rgb * 2.2;
  c = 1.0 - exp(-c);
  gl_FragColor = vec4(pow(c, vec3(0.62)), 1.0);
}`;

interface Pt { s: StarRef; b: number; fade: number; rad: number }
interface Layer { key: number; center: Vec3; rad: number; pts: Pt[] }
interface Flight { from: Vec3; to: Vec3; w0: number; w1: number; r0: number; S: number; len: number; t: number; dur: number; pitch0: number; pitch1: number }
type Filter = 'any' | 'settled' | 'temperate' | 'strange' | 'rings' | 'wild';
/** Who holds what, as faint colour over the disc with a brighter line where one people meets another. */
const LAND_FRAG = /* glsl */ `
varying vec2 vP; uniform sampler2D uMap; uniform float uA;
void main() {
  vec2 uv = vP / ${(FOCUS_MAX * 2).toFixed(1)} + 0.5;
  vec4 c = texture2D(uMap, uv);
  float e = 1.6 / 256.0;
  vec3 d = abs(texture2D(uMap, uv + vec2(e, 0.0)).rgb - texture2D(uMap, uv - vec2(e, 0.0)).rgb) + abs(texture2D(uMap, uv + vec2(0.0, e)).rgb - texture2D(uMap, uv - vec2(0.0, e)).rgb);
  float line = smoothstep(0.12, 0.5, d.r + d.g + d.b);
  gl_FragColor = vec4(c.rgb * (0.05 + 0.07 * line) * uA, 1.0);
}`;
function landTexture(): THREE.DataTexture {
  const S = 256, data = new Uint8Array(S * S * 4);
  const cols = FACTIONS.map((f) => new THREE.Color(f.css));
  realms(S, FOCUS_MAX).forEach((r, n) => {
      if (!r) return;
      const o = n * 4, c = cols[r.faction]!, k = Math.min(1, r.strength * 2.2) * 255;
      data[o] = c.r * k;
      data[o + 1] = c.g * k;
      data[o + 2] = c.b * k;
  });
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'any', label: 'All' }, { id: 'settled', label: 'Cities' }, { id: 'temperate', label: 'Temperate world' }, { id: 'strange', label: 'Strange' }, { id: 'rings', label: 'Ringed world' }, { id: 'wild', label: 'Wild space' },
];
const FLAG: Record<Filter, number> = { any: 0, temperate: 1, strange: 2, rings: 4, settled: 8, /** By kind: see `wildBit`. */ wild: 0 };
const wildBit = (id: WildId) => 16 << WILD.findIndex((d) => d.id === id);

function flagsOf(s: StarRef, wild: MapCallbacks['wild']): number {
  const sys = generateSystem(s);
  let f = wild(s, sys).reduce((n, id) => n | wildBit(id), 0), odd = 0;
  for (const p of sys.planets) {
    if (p.type === 'terran') f |= 1;
    if (p.type === 'city' || p.cities.length) f |= 8;
    if (p.type === 'exotic') odd++;
    if (p.ring && !isGiant(p)) f |= 4;
  }
  return s.kind === 'neutron' || s.kind === 'blackhole' || odd > 2 ? f | 2 : f;
}

export function formatLy(d: number): string {
  const v = d < 100 ? d.toFixed(1) : Math.round(d >= 10_000 ? Math.round(d / 100) * 100 : d).toLocaleString('en-US');
  return `${v} ly`;
}

/** A tiny element builder. Text always goes through textContent. */
function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text?: string, ...kids: Node[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  e.append(...kids);
  return e;
}
function btn(cls: string, text: string, on: () => void): HTMLButtonElement {
  const b = h('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', (e) => {
    // After a mouse click, let go of the button so Enter goes back to meaning "warp".
    if (e.detail > 0) b.blur();
    on();
  });
  return b;
}

const brightness = (lum: number) => clamp(0.46 + 0.17 * Math.log10(lum), 0.24, 1.35);
const css = (c: readonly number[]) => `rgb(${c.map((v) => Math.round(255 * Math.pow(clamp(v, 0, 1), 1 / 2.2))).join(' ')})`;

/**
 * The galaxy as one continuous zoom. The galaxy itself is the same volume the night sky uses,
 * and every point drawn over it is a real star you can click, at any scale.
 */
export class GalaxyMap {
  private open_ = false;
  private el: HTMLElement;
  private stage: HTMLElement;
  private svgLine: SVGLineElement;
  private here = h('button', 'gm-here');
  private hereArrow = h('i', 'gm-arrow');
  private hereText = h('span');
  private sel = h('div', 'gm-sel');
  private selText = h('span');
  private aim = h('div', 'gm-aim');
  private tip = h('div', 'gm-tip');
  private tipA = h('b');
  private tipB = h('span');
  private regions: { b: HTMLButtonElement; pos: Vec3 }[] = [];
  private names: HTMLElement[] = [];
  private ringText = h('div', 'gm-scale');
  private title = h('h2');
  private sub = h('p');
  private hint = h('p', 'gm-hint');
  private rungs: HTMLButtonElement[] = [];
  private thumb = h('i', 'gm-thumb');
  private panel = h('aside', 'gm-panel gm-star');
  private marks = h('div', 'gm-marks');
  private markWrap = h('section'); private warWrap = h('section'); private wars = h('div', 'gm-marks'); private fronts: { b: HTMLElement; pos: Vec3 }[] = []; private landKey = '';
  private found = h('div', 'gm-found');
  private foundText = h('p', 'gm-note');
  private foundList = h('div', 'gm-marks');
  private chips: HTMLButtonElement[] = [];
  private addr = h('input', 'gm-addr');
  private addrErr = h('p', 'gm-err');
  private mini = h('canvas', 'gm-mini');
  private miniImg: HTMLCanvasElement | null = null;

  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 1e6);
  private bgScene = new THREE.Scene();
  private bgQuad: THREE.Mesh;
  private bgMat: THREE.ShaderMaterial;
  private showMat: THREE.ShaderMaterial;
  private starMat: THREE.ShaderMaterial;
  private stars: THREE.Points;
  private ringMat: THREE.ShaderMaterial;
  private ring: THREE.Mesh;
  private realms: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private field: THREE.Points;
  private fast: THREE.WebGLRenderTarget | null = null;
  private fine: THREE.WebGLRenderTarget | null = null;
  private tile = 0;
  private fineMix = 0;
  private lastKey = '';

  private current: StarRef = CORE_STAR;
  private selected: StarRef | null = null;
  private hovered: Pt | null = null;
  /** Eased state, then what it is easing toward. Light years. */
  private focus: Vec3 = [0, 0, 0];
  private dist = 60;
  private yaw = 0.6;
  private pitch = 0.5;
  private tFocus: Vec3 = [0, 0, 0];
  private tDist = 60;
  private tYaw = 0.6;
  private tPitch = 0.5;
  private shift = -0.14;
  private flight: Flight | null = null;
  /** Where the picture is centred: drifts to the core when fully zoomed out. */
  private view: Vec3 = [0, 0, 0];
  private eye: Vec3 = [0, 0, 0];
  private rot = new THREE.Matrix4();
  private invRot = new THREE.Matrix4();
  private W = 1;
  private H = 1;

  private layers: Layer[] = [];
  private job: { key: number; run: Generator<void, Layer> } | null = null;
  private pts: Pt[] = [];
  private origin: Vec3 = [0, 0, 0];
  private filter: Filter = 'any'; private kind: WildId = 'whales'; private kinds = h('select', 'gm-kinds');
  private flags = new Map<number, number>();
  private scanQueue: StarRef[] = [];
  private matchDirty = false;

  private keys = new Set<string>();
  private pointer = { x: -1, y: -1, over: false, moved: true };
  private drag: { id: number; button: number; x: number; y: number; far: number } | null = null;
  private lastPick = { t: -1e9, x: 0, y: 0, seed: 0 };
  private flightClickLock = 0;
  private time = 0;
  private labelT = 0;
  private wasExposure = 0.5;
  private wasFade = 1;
  private returnFocus: HTMLElement | null = null;

  constructor(private world: World, root: HTMLElement, private cb: MapCallbacks) {
    const quad = new THREE.PlaneGeometry(2, 2);
    const flat = { depthTest: false, depthWrite: false } as const;
    this.bgMat = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERT, fragmentShader: BG_FRAG, ...flat,
      uniforms: {
        uGal: { value: world.sky.gal }, uVol: { value: world.tex.volume }, uEye: { value: new THREE.Vector3() }, uProj: { value: new THREE.Vector3() },
        uRot: { value: new THREE.Matrix3() }, uSteps: { value: world.pipe.spec.mapSteps }, uGain: { value: 1 }, uGrade: { value: 0.38 },
      },
    });
    this.bgQuad = new THREE.Mesh(quad, this.bgMat);
    this.bgQuad.frustumCulled = false;
    this.bgScene.add(this.bgQuad);

    this.showMat = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: SHOW_FRAG, ...flat, uniforms: { uA: { value: null }, uB: { value: null }, uMix: { value: 0 }, uDim: { value: 1 } } });
    const show = new THREE.Mesh(quad, this.showMat);
    show.renderOrder = -10;

    // Far-off stars and galaxies behind Andromeda, so the wide view has depth.
    this.field = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      vertexShader: 'attribute vec4 aC; varying vec3 vC; uniform float uPx, uA; void main() { vec3 v = mat3(viewMatrix) * position; gl_Position = projectionMatrix * vec4(v, 1.0); gl_Position.z = 0.0; if (v.z > 0.0) gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = max(aC.w * uPx, 1.4); vC = aC.rgb * uA; }',
      fragmentShader: 'varying vec3 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; gl_FragColor = vec4(vC * exp(-dot(q, q) * 5.0), 1.0); }',
      transparent: true, blending: THREE.AdditiveBlending, ...flat, uniforms: { uPx: { value: 1 }, uA: { value: 1 } },
    }));
    const fp: number[] = [], fc: number[] = [];
    for (let i = 0; i < 2600; i++) {
      const u = (k: number) => hash32(91, i, k) / 4294967296;
      const y = u(0) * 2 - 1, a = u(1) * 6.2832, r = Math.sqrt(1 - y * y), b = 0.035 + 0.75 * Math.pow(u(2), 16), w = u(3);
      fp.push(Math.cos(a) * r * 100, y * 100, Math.sin(a) * r * 100);
      fc.push(b * (w < 0.5 ? 1 : 0.75), b * 0.85, b * (w < 0.5 ? 0.66 : 1.05), 2 + 3.4 * Math.sqrt(b));
    }
    this.field.geometry.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    this.field.geometry.setAttribute('aC', new THREE.Float32BufferAttribute(fc, 4));
    this.field.renderOrder = -9;

    this.ringMat = new THREE.ShaderMaterial({
      vertexShader: 'varying vec2 vP; uniform float uS; void main() { vP = position.xy * uS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uS, 0.0, position.y * uS, 1.0); }',
      fragmentShader: RING_FRAG, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...flat, uniforms: { uR: { value: 1 }, uS: { value: 1 }, uA: { value: 0 } },
    });
    this.realms = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      vertexShader: this.ringMat.vertexShader, fragmentShader: LAND_FRAG, transparent: true, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, ...flat,
      uniforms: { uS: { value: FOCUS_MAX }, uA: { value: 0 }, uMap: { value: null } },
    }));
    this.ring = new THREE.Mesh(quad, this.ringMat);
    this.ring.renderOrder = 1;

    this.starMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERT, fragmentShader: STAR_FRAG, transparent: true, blending: THREE.AdditiveBlending, ...flat,
      uniforms: { uFocus: { value: new THREE.Vector3() }, uD: { value: 1 }, uPx: { value: 1 }, uFilter: { value: 0 } },
    });
    this.stars = new THREE.Points(new THREE.BufferGeometry(), this.starMat);
    this.stars.renderOrder = 2;
    for (const o of [show, this.field, this.realms, this.ring, this.stars]) {
      o.frustumCulled = false;
      this.scene.add(o);
    }

    // ---- Page ----
    this.el = h('div', 'gmap');
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Galaxy map');
    this.el.hidden = true;
    this.stage = h('div', 'gm-stage');
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'gm-svg');
    this.svgLine = document.createElementNS(ns, 'line');
    svg.append(this.svgLine);
    this.here.type = 'button';
    this.here.append(this.hereArrow, this.hereText);
    this.here.addEventListener('click', () => this.flyTo(this.current.pos, Math.min(this.tDist, LEVELS[3].dist)));
    this.sel.append(this.selText);
    this.tip.append(this.tipA, this.tipB);
    for (const r of REGIONS) {
      const b = btn('gm-region', '', () => this.goRegion(r.pos));
      b.append(h('b', '', r.name), h('span', '', r.blurb));
      this.regions.push({ b, pos: r.pos });
    }
    for (const c of capitalStars()) {
      const b = btn('gm-region gm-seat', '', () => this.goAddress(encodeAddress(c.star)));
      b.style.color = c.faction.css;
      b.append(h('b', '', c.faction.name.replace(/^The /, '')), h('span', '', c.faction.blurb));
      this.regions.push({ b, pos: c.star.pos });
    }
    for (let i = 0; i < 9; i++) this.names.push(h('div', 'gm-name'));

    const head = h('header', 'gm-head', undefined, this.title, this.sub);

    // Left column: ways to get somewhere.
    this.mini.width = this.mini.height = 300;
    this.mini.setAttribute('role', 'img');
    this.mini.setAttribute('aria-label', 'Overview of the galaxy. Click to fly there.');
    this.mini.addEventListener('click', (e) => {
      const r = this.mini.getBoundingClientRect();
      const x = ((e.clientX - r.left) / r.width - 0.5) * 172_000, z = ((e.clientY - r.top) / r.height - 0.5) * 172_000;
      if (Math.hypot(x, z) < 84_000) this.flyTo([x, 0, z], Math.max(LEVELS[2].dist, Math.min(this.tDist, LEVELS[1].dist)));
    });
    const jumps = h('div', 'gm-row', undefined,
      btn('', 'Home', () => this.focusOn(this.current)),
      btn('', 'Galactic core', () => this.focusOn(CORE_STAR)));
    const chips = h('div', 'gm-chips');
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Highlight stars');
    for (const f of FILTERS) {
      const b = btn('gm-chip', f.label, () => this.setFilter(f.id));
      b.setAttribute('aria-pressed', String(f.id === 'any'));
      this.chips.push(b);
      chips.append(b);
    }
    this.kinds.setAttribute('aria-label', 'What to look for in wild space'); this.kinds.onchange = () => { this.kind = this.kinds.value as WildId; this.matchDirty = true; this.foundKey = ''; this.showFound(); };
    this.found.append(this.kinds, this.foundText, this.foundList);
    this.found.hidden = true;
    const form = h('form', 'gm-form');
    this.addr.type = 'text';
    this.addr.placeholder = 'Paste a star address';
    this.addr.setAttribute('aria-label', 'Star address');
    this.addr.spellcheck = false;
    this.addr.autocomplete = 'off';
    const go = h('button', '', 'Go');
    form.append(this.addr, go);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.goAddress(this.addr.value);
    });
    this.addr.addEventListener('input', () => (this.addrErr.textContent = ''));
    this.addrErr.setAttribute('role', 'status');
    this.warWrap.append(h('h3', '', 'Battles'), this.wars);
    this.markWrap.append(h('h3', '', 'Bookmarks'), this.marks);
    const side = h('aside', 'gm-panel gm-side', undefined, this.mini,
      h('section', '', undefined, jumps),
      h('section', '', undefined, h('h3', '', 'Highlight stars with'), chips, this.found),
      h('section', '', undefined, form, this.addrErr),
      this.warWrap, this.markWrap);

    // Bottom: the ladder from galaxy to star.
    const ladder = h('nav', 'gm-ladder');
    ladder.setAttribute('aria-label', 'Zoom level');
    ladder.append(this.thumb);
    LEVELS.forEach((l, i) => {
      const b = btn('gm-rung', l.name, () => this.flyTo(this.tFocus, l.dist, i === 0 ? 0.36 : undefined));
      this.rungs.push(b);
      ladder.append(b);
    });
    const foot = h('footer', 'gm-foot', undefined, this.hint, ladder);
    const close = btn('gm-close', 'Close map', () => this.cb.close());

    this.panel.hidden = true;
    this.stage.append(svg, this.ringText, this.aim, ...this.names, ...this.regions.map((r) => r.b), this.sel, this.here);
    this.el.append(this.stage, this.tip, head, side, this.panel, foot, close);
    root.append(this.el);
    this.el.addEventListener('focusin', (e) => {
      if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) this.keys.clear();
    });

    this.stage.addEventListener('pointerdown', this.onDown);
    this.stage.addEventListener('pointermove', this.onMove);
    this.stage.addEventListener('pointerup', this.onUp);
    this.stage.addEventListener('pointercancel', () => (this.drag = null));
    this.stage.addEventListener('pointerleave', () => (this.pointer.over = false));
    this.stage.addEventListener('contextmenu', (e) => e.preventDefault());
    this.stage.addEventListener('wheel', this.onWheel, { passive: false });
  }

  get isOpen() {
    return this.open_;
  }

  open(current: StarRef) {
    const p = this.world.pipe;
    if (!this.open_) {
      this.wasExposure = p.exposure;
      this.wasFade = p.fade;
      this.returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      window.addEventListener('keydown', this.onKey, true);
      window.addEventListener('keyup', this.onKeyUp, true);
      window.addEventListener('blur', this.onBlur);
    }
    this.open_ = true;
    this.current = current;
    this.el.hidden = false;
    this.select(null);
    this.focus = [...current.pos];
    this.tFocus = [...current.pos];
    this.dist = 16;
    this.tDist = clamp(comfortableRadius(current.pos, 150) * 1.9, 30, LEVELS[3].dist);
    this.pitch = 0.75;
    this.tPitch = 0.42;
    this.tYaw = this.yaw + 0.35;
    this.flight = null;
    this.lastKey = '';
    this.fillBookmarks(); this.refight(); this.redraw();
    this.addr.value = '';
    this.addrErr.textContent = '';
    this.makeMini();
    this.layout();
    p.exposure = 1;
    p.fade = 1;
    p.warp = 0;
    p.flash = 0;
  }

  close() {
    if (!this.open_) return;
    this.open_ = false;
    this.el.hidden = true;
    this.keys.clear();
    this.drag = null;
    this.world.pipe.exposure = this.wasExposure;
    this.world.pipe.fade = this.wasFade;
    window.removeEventListener('keydown', this.onKey, true);
    window.removeEventListener('keyup', this.onKeyUp, true);
    window.removeEventListener('blur', this.onBlur);
    this.returnFocus?.focus?.({ preventScroll: true });
  }

  /** Selects a star and flies to it. */
  focusOn(star: StarRef) {
    this.select(star);
    this.flyTo(star.pos, this.closeDist(star.pos));
  }

  private closeDist(p: Vec3) {
    return clamp(comfortableRadius(p, 90) * 1.7, 20, 62);
  }

  // ---- Input ----

  private onBlur = () => this.keys.clear();
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onKey = (e: KeyboardEvent) => {
    const t = e.target;
    const typing = t instanceof HTMLInputElement;
    // The game must not see keys meant for the map.
    e.stopPropagation();
    if (e.code === 'Escape') {
      e.preventDefault();
      if (typing) t.blur();
      else this.cb.close();
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'KeyM') {
      e.preventDefault();
      if (!e.repeat) this.cb.close();
    } else if (e.code === 'Enter') {
      if (t instanceof HTMLButtonElement && this.el.contains(t)) return;
      if (!e.repeat) this.warp();
    } else if (/^(Key[WASD]|Arrow\w+|Equal|Minus|NumpadAdd|NumpadSubtract)$/.test(e.code)) {
      e.preventDefault();
      this.keys.add(e.code);
    }
  };

  private onDown = (e: PointerEvent) => {
    if (e.target !== this.stage) return;
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    this.drag = { id: e.pointerId, button: e.button, x: e.clientX, y: e.clientY, far: 0 };
    this.stage.setPointerCapture(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY;
    this.pointer.over = e.target === this.stage || !!this.drag;
    this.pointer.moved = true;
    const d = this.drag;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX;
    d.y = e.clientY;
    d.far += Math.hypot(dx, dy);
    if (d.far < 5) return;
    this.land();
    if (d.button === 0) {
      this.tYaw -= dx * 0.0052;
      this.tPitch = clamp(this.tPitch + dy * 0.0046, -1.5, 1.5);
    } else {
      const k = (2 * Math.tan((FOV * Math.PI) / 360) * this.dist) / this.H;
      this.pan(-dx * k, (dy * k) / Math.max(0.35, Math.abs(Math.sin(this.pitch))));
    }
  };

  private onUp = (e: PointerEvent) => {
    const d = this.drag;
    this.drag = null;
    if (!d || d.far >= 5 || d.button !== 0) return;
    this.click(e.clientX, e.clientY);
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.land();
    const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    this.tDist = clamp(this.tDist * Math.exp(clamp(px, -240, 240) * 0.0032), D_MIN, D_MAX);
  };

  /** Moves the focus along the disc: right and away from the camera, in light years. */
  private pan(right: number, ahead: number) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const f = this.tFocus;
    f[0] += c * right - s * ahead;
    f[2] += -s * right - c * ahead;
    const r = Math.hypot(f[0], f[2]);
    if (r > FOCUS_MAX) {
      f[0] *= FOCUS_MAX / r;
      f[2] *= FOCUS_MAX / r;
    }
  }

  private click(x: number, y: number) {
    const now = performance.now();
    const lp = this.lastPick;
    // The star slides to the centre after the first click, so the second one counts by place, not by target.
    if (this.selected && now - lp.t < 420 && Math.hypot(x - lp.x, y - lp.y) < 8 && lp.seed === this.selected.seed) {
      this.warp();
      return;
    }
    const hit = this.pick(x, y);
    if (hit) {
      this.lastPick = { t: now, x, y, seed: hit.s.seed };
      this.select(hit.s);
      this.cb.select?.();
      // The view is about to slide under the pointer; say nothing until it moves again.
      this.pointer.over = false;
      this.flyTo(hit.s.pos, this.dist > 160 ? this.closeDist(hit.s.pos) : this.tDist);
      return;
    }
    if (this.dist < 150) {
      this.select(null);
      return;
    }
    if (now < this.flightClickLock) return;
    const g = this.discAt(x, y);
    if (!g) return;
    this.flightClickLock = now + 450;
    this.pointer.over = false;
    this.cb.select?.();
    const next = this.dist > 45_000 ? LEVELS[1].dist : this.dist > 3_200 ? LEVELS[2].dist : LEVELS[3].dist;
    this.flyTo(g, next);
  }

  private goRegion(p: Vec3) {
    this.cb.select?.();
    this.flyTo([p[0], 0, p[2]], LEVELS[1].dist);
  }

  private goAddress(text: string) {
    const s = decodeAddress(text);
    if (!s) {
      this.addrErr.textContent = text.trim() ? 'No star has that address. Check it and try again.' : 'Paste an address first.';
      return;
    }
    this.addrErr.textContent = '';
    this.addr.blur();
    this.cb.select?.();
    this.focusOn(s);
  }

  private warp() {
    if (this.selected && this.selected.seed !== this.current.seed) this.cb.warp(this.selected);
  }

  // ---- Motion ----

  /** Stop flying and hand control back from wherever the camera is. */
  private land() {
    if (!this.flight) return;
    this.flight = null;
    this.tFocus = [...this.focus];
    this.tDist = this.dist;
  }

  /** Zooms out, across and in along the path of least apparent motion (van Wijk and Nuij). */
  private flyTo(to: Vec3, dist: number, pitch?: number) {
    const from: Vec3 = [...this.focus];
    const w0 = this.dist, w1 = dist, len = distLy(from, to), rho = 1.15;
    let r0 = 0, S: number;
    if (len < Math.min(w0, w1) * 1e-3) S = Math.abs(Math.log(w1 / w0)) / rho;
    else {
      const b0 = (w1 * w1 - w0 * w0 + rho ** 4 * len * len) / (2 * w0 * rho * rho * len);
      const b1 = (w1 * w1 - w0 * w0 - rho ** 4 * len * len) / (2 * w1 * rho * rho * len);
      r0 = -Math.asinh(b0);
      S = (-Math.asinh(b1) - r0) / rho;
    }
    this.tFocus = [...to];
    this.tDist = dist;
    const pitch1 = pitch ?? (dist > 60_000 ? 0.36 : clamp(this.tPitch, 0.22, 1.1));
    this.tPitch = pitch1;
    this.flight = { from, to: [...to], w0, w1, r0, S, len, t: 0, dur: clamp(0.5 + S * 0.24, 0.55, 3.4), pitch0: this.pitch, pitch1 };
  }

  private stepFlight(dt: number) {
    const f = this.flight!;
    f.t = Math.min(1, f.t + dt / f.dur);
    if (f.t >= 1) {
      this.focus = [...f.to];
      this.dist = f.w1;
      this.pitch = f.pitch1;
      this.flight = null;
      return;
    }
    const e = f.t * f.t * f.t * (f.t * (f.t * 6 - 15) + 10), s = e * f.S, rho = 1.15;
    this.pitch = lerp(f.pitch0, f.pitch1, e);
    if (f.len < Math.min(f.w0, f.w1) * 1e-3) {
      this.dist = f.w0 * Math.pow(f.w1 / f.w0, e);
      this.focus = f.from.map((v, i) => lerp(v, f.to[i]!, e)) as Vec3;
      return;
    }
    const ch = Math.cosh(f.r0);
    const u = (f.w0 / (rho * rho)) * (ch * Math.tanh(rho * s + f.r0) - Math.sinh(f.r0));
    this.dist = Math.min(D_MAX, (f.w0 * ch) / Math.cosh(rho * s + f.r0));
    const k = clamp(u / f.len, 0, 1);
    this.focus = f.from.map((v, i) => v + (f.to[i]! - v) * k) as Vec3;
  }

  update(dt: number) {
    if (!this.open_) return;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    const k = this.keys;
    const on = (...c: string[]) => (c.some((x) => k.has(x)) ? 1 : 0);
    const mx = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft'), my = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown');
    const mz = on('Minus', 'NumpadSubtract') - on('Equal', 'NumpadAdd');
    if (mx || my || mz) {
      this.land();
      this.pan(mx * this.dist * 0.75 * dt, my * this.dist * 0.75 * dt);
      this.tDist = clamp(this.tDist * Math.exp(mz * dt * 2.2), D_MIN, D_MAX);
    }
    if (this.flight) this.stepFlight(dt);
    else {
      const a = damp(9, dt);
      this.dist *= Math.pow(this.tDist / this.dist, damp(7, dt));
      for (let i = 0; i < 3; i++) this.focus[i]! += (this.tFocus[i]! - this.focus[i]!) * a;
      this.pitch += (this.tPitch - this.pitch) * a;
    }
    this.yaw += (this.tYaw - this.yaw) * damp(9, dt);
    const want = this.panel.hidden ? -0.14 : 0.05;
    this.shift += (want - this.shift) * damp(5, dt);
    if (Math.abs(want - this.shift) < 0.001) this.shift = want;

    this.layout();
    this.stream();
    this.scan();
    if (this.matchDirty) this.fillBuffers();
    this.hover();
    this.labels(dt);
  }

  /** Camera and projection for this frame. */
  private layout() {
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    const D = this.dist;
    const out = smoothstep(Math.log(35_000), Math.log(140_000), Math.log(D));
    for (let i = 0; i < 3; i++) this.view[i] = this.focus[i]! * (1 - out);
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.eye = [this.view[0] + D * cp * sy, this.view[1] + D * sp, this.view[2] + D * cp * cy];
    const cam = this.cam;
    cam.aspect = this.W / this.H;
    cam.near = D * 1e-3;
    cam.far = D * 1e4;
    cam.position.set(0, 0, 0);
    // Seen whole, Andromeda leans across the frame the way it does in photographs.
    cam.rotation.set(-this.pitch, this.yaw, 0.3 * out, 'YXZ');
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] = this.shift;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld();
    this.rot.copy(cam.matrixWorld);
    this.invRot.copy(cam.matrixWorldInverse);
  }

  private v = new THREE.Vector3();
  /** Screen position in CSS pixels. z is the distance in front of the camera. */
  private project(p: Vec3, out = { x: 0, y: 0, z: 0 }) {
    const v = this.v.set(p[0] - this.eye[0], p[1] - this.eye[1], p[2] - this.eye[2]).applyMatrix4(this.invRot);
    const e = this.cam.projectionMatrix.elements, w = Math.max(-v.z, 1e-6);
    out.x = ((v.x * e[0]! + v.z * e[8]!) / w * 0.5 + 0.5) * this.W;
    out.y = (0.5 - (v.y * e[5]!) / w * 0.5) * this.H;
    out.z = -v.z;
    return out;
  }

  /** The point of the disc under the pointer, or null when it misses the galaxy. */
  private discAt(x: number, y: number): Vec3 | null {
    const e = this.cam.projectionMatrix.elements;
    const d = this.v.set(((x / this.W) * 2 - 1 + e[8]!) / e[0]!, (1 - (y / this.H) * 2) / e[5]!, -1).applyMatrix4(this.rot).normalize();
    const plane = this.dist > 8000 ? 0 : this.tFocus[1];
    const t = (plane - this.eye[1]) / d.y;
    if (!(t > 0) || t > this.dist * 12) return null;
    const p: Vec3 = [this.eye[0] + d.x * t, plane, this.eye[2] + d.z * t];
    return Math.hypot(p[0], p[2]) > FOCUS_MAX ? null : p;
  }

  // ---- Stars ----

  private static cells = (k: number) => (k >= 7 ? 24 : k >= 4 ? 12 : 8);
  /** How far out layer k is visible from. */
  private static reach = (k: number) => GalaxyMap.cells(k) * 1.3 * SECTOR * 2 ** k;

  /** Picks one bright real star from each cell of a grid whose cells are 2^k sectors wide. */
  private *beacons(k: number, c: Vec3): Generator<void, Layer> {
    const n = GalaxyMap.cells(k), S = 2 ** k, L = SECTOR * S, rad = n * L, fade = GalaxyMap.reach(k);
    const flat = k >= 7;
    const o = c.map((v) => Math.floor(v / L)) as Vec3;
    const yLim = Math.ceil(1100 / L);
    const pts: Pt[] = [];
    let work = 0;
    const y0 = flat ? 0 : Math.max(o[1] - n, -yLim), y1 = flat ? 0 : Math.min(o[1] + n, yLim);
    for (let x = o[0] - n; x <= o[0] + n; x++)
      for (let z = o[2] - n; z <= o[2] + n; z++)
        for (let y = y0; y <= y1; y++) {
          if ((x - o[0]) ** 2 + (z - o[2]) ** 2 + (flat ? 0 : (y - o[1]) ** 2) > n * n) continue;
          let best: StarRef | null = null;
          const push = (s: StarRef) => pts.push({ s, b: Math.max(0.3, brightness(s.lum)), fade, rad });
          for (let i = 0; i < (flat ? 6 : 3); i++) {
            const a = hash32(k, x, y, z, i), b = hash32(a, 1), d = hash32(a, 2);
            const sx = x * S + (a % S), sz = z * S + (b % S);
            const thin = ((d % 1000) / 1000 - 0.5) + ((hash32(d, 3) % 1000) / 1000 - 0.5);
            const sy = flat ? Math.round(thin * 45) : y * S + (d % S);
            const den = starDensity(sx * SECTOR, sy * SECTOR, sz * SECTOR) * 1000;
            // Arms and core keep most of their beacons; gaps keep few.
            if (((hash32(a, 4) % 1000) / 1000) * 5 > den) continue;
            if (sectorCount(sx, sy, sz) === 0) continue;
            const s = getStar(sx, sy, sz, 0);
            if (s && flat) push(s);
            else if (s && (!best || s.lum > best.lum)) best = s;
          }
          if (best) push(best);
          if (++work % 30 === 0) yield;
        }
    return { key: k, center: c, rad, pts };
  }

  private *everyStar(c: Vec3): Generator<void, Layer> {
    const rad = Math.max(14, Math.min(90, comfortableRadius(c, 1100)));
    const pts = starsNear(c, rad).map((s) => ({ s, b: brightness(s.lum), fade: rad * 4.2, rad }));
    return { key: 0, center: c, rad, pts };
  }

  /** Keeps the right layers loaded around the focus, a few milliseconds at a time. */
  private stream() {
    if (!this.job) {
      const D = Math.min(this.dist, this.flight ? this.dist : this.tDist * 1.4);
      const c: Vec3 = [...this.focus];
      const need: number[] = [];
      if (D < 480) need.push(0);
      let k = 1;
      while (k < 11 && GalaxyMap.reach(k) < D * 0.8) k++;
      for (let i = k; i < Math.min(k + 4, 11); i++) need.push(i);
      this.layers = this.layers.filter((l) => l.key === 0 ? D < 900 : l.key >= k - 1 && l.key < k + 4);
      for (const key of need) {
        const l = this.layers.find((q) => q.key === key);
        if (l && distLy(l.center, c) < l.rad * 0.2) continue;
        this.job = { key, run: key === 0 ? this.everyStar(c) : this.beacons(key, c) };
        break;
      }
    }
    if (!this.job) return;
    const t0 = performance.now();
    while (performance.now() - t0 < 4) {
      const r = this.job.run.next();
      if (!r.done) continue;
      const key = this.job.key;
      this.layers = this.layers.filter((l) => l.key !== key);
      this.layers.push(r.value);
      this.layers.sort((a, b) => a.key - b.key);
      this.job = null;
      this.merge();
      break;
    }
  }

  private merge() {
    const seen = new Map<number, Pt>();
    for (const l of this.layers)
      for (const p of l.pts) {
        const q = seen.get(p.s.seed);
        // A star found on several layers is drawn once, visible as far out as its furthest layer.
        if (!q) seen.set(p.s.seed, { ...p });
        else {
          q.fade = Math.max(q.fade, p.fade);
          q.rad = Math.max(q.rad, p.rad);
          q.b = Math.max(q.b, p.b);
        }
      }
    for (const s of [this.current, this.selected, CORE_STAR]) if (s) seen.set(s.seed, { s, b: Math.max(0.6, brightness(s.lum)), fade: s === CORE_STAR ? 9000 : 1e7, rad: 1e9 });
    this.pts = [...seen.values()];
    this.origin = [...this.focus];
    if (this.hovered && !seen.has(this.hovered.s.seed)) this.hovered = null;
    this.queueScan();
    this.fillBuffers();
  }

  private hits = new Set<number>();
  private fillBuffers() {
    this.matchDirty = false;
    // Only the nearest matches get a ring. Marking hundreds would mark nothing.
    this.hits = new Set(this.matches().slice(0, 40).map((s) => s.seed));
    const n = this.pts.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), dat = new Float32Array(n * 4);
    this.pts.forEach((p, i) => {
      const s = p.s;
      for (let j = 0; j < 3; j++) {
        pos[i * 3 + j] = s.pos[j]! - this.origin[j]!;
        col[i * 3 + j] = 0.12 + 0.88 * s.color[j]!;
      }
      dat.set([p.b, p.fade, p.rad, this.hits.has(s.seed) ? 1 : 0], i * 4);
    });
    // Replacing the geometry frees the old buffers, whose sizes differ.
    this.stars.geometry.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(dat, 4));
    this.stars.geometry = g;
  }

  private visibility(p: Pt): number {
    return (1 - smoothstep(p.fade * 0.62, p.fade, this.dist)) * (1 - smoothstep(p.rad * 0.72, p.rad, distLy(p.s.pos, this.focus)));
  }

  private pick(x: number, y: number): Pt | null {
    // Zoomed right out, a click means "take me there", not "this one star".
    const wide = this.dist > 24_000;
    let best: Pt | null = null, bd = 1e9;
    const q = { x: 0, y: 0, z: 0 };
    const reach = this.dist > 160 ? 9 : 17;
    for (const p of this.pts) {
      if (wide && p.s !== this.current && p.s !== this.selected) continue;
      this.project(p.s.pos, q);
      if (q.z <= 0) continue;
      const d = Math.hypot(q.x - x, q.y - y);
      if (d > reach || this.visibility(p) < 0.25) continue;
      const score = d - p.b * 3 + Math.min(8, (q.z / this.dist) * 1.5);
      if (score < bd) {
        bd = score;
        best = p;
      }
    }
    return best;
  }

  private hover() {
    if (!this.pointer.over || (this.drag && this.drag.far >= 5)) {
      this.hovered = null;
      this.tip.hidden = true;
      this.stage.style.cursor = this.drag ? 'grabbing' : '';
      return;
    }
    const { x, y } = this.pointer;
    if (this.pointer.moved || this.flight) {
      const was = this.hovered;
      this.hovered = this.pick(x, y);
      if (this.hovered && this.hovered.s !== was?.s) this.cb.hover?.();
      this.pointer.moved = false;
    }
    const s = this.hovered?.s;
    if (s) {
      this.tipA.textContent = s.name;
      this.tipB.textContent = s.seed === this.current.seed ? 'You are here' : `${starDescription(s.kind)}, ${formatLy(distLy(s.pos, this.current.pos))} away`;
      this.stage.style.cursor = 'pointer';
    } else {
      const g = this.dist > 150 ? this.discAt(x, y) : null;
      this.stage.style.cursor = g ? 'zoom-in' : 'grab';
      if (!g || this.dist < 3200) {
        this.tip.hidden = true;
        return;
      }
      this.tipA.textContent = regionName(g);
      this.tipB.textContent = 'Click to fly closer';
    }
    this.tip.hidden = false;
    const left = x > this.W - 260;
    this.tip.style.transform = `translate(${Math.round(left ? x - 18 : x + 18)}px, ${Math.round(clamp(y - 14, 8, this.H - 60))}px)${left ? ' translateX(-100%)' : ''}`;
  }

  // ---- Highlight filter ----

  private setFilter(f: Filter) {
    this.filter = f;
    this.chips.forEach((c, i) => c.setAttribute('aria-pressed', String(FILTERS[i]!.id === f)));
    this.found.hidden = f === 'any'; this.kinds.hidden = f !== 'wild';
    if (f === 'wild') { const l = this.cb.wild(); if (!l.includes(this.kind) && l[0]) this.kind = l[0]; this.kinds.replaceChildren(...l.map((id) => { const o = h('option', '', WILD_BY[id].name); o.value = id; return o; })); this.kinds.value = this.kind; }
    this.queueScan();
    this.matchDirty = true;
    this.foundKey = '';
    this.showFound();
  }

  private queueScan() {
    this.scanQueue = [];
    if (this.filter === 'any') return;
    const near = this.layers.find((l) => l.key === 0);
    if (!near) return;
    this.scanQueue = near.pts.map((p) => p.s).filter((s) => !this.flags.has(s.seed));
    // Nearest last, because the queue is popped from the end.
    const c: Vec3 = [...this.focus];
    this.scanQueue.sort((a, b) => distLy(b.pos, c) - distLy(a.pos, c));
  }

  private scan() {
    if (this.filter === 'any') return;
    if (this.scanQueue.length) {
      const t0 = performance.now();
      while (this.scanQueue.length && performance.now() - t0 < 3) {
        const s = this.scanQueue.pop()!;
        this.flags.set(s.seed, flagsOf(s, this.cb.wild));
      }
      if (this.flags.size > 40_000) this.flags.clear();
      this.matchDirty = true;
    }
    this.showFound();
  }

  /** Loaded stars that pass the filter, nearest to the focus first. */
  private matches(): StarRef[] {
    const bit = this.filter === 'wild' ? wildBit(this.kind) : FLAG[this.filter], near = this.layers.find((l) => l.key === 0);
    if (!bit || !near) return [];
    return near.pts
      .filter(({ s }) => (this.flags.get(s.seed) ?? 0) & bit && s.seed !== this.current.seed && s.seed !== this.selected?.seed)
      .map(({ s }) => ({ s, d: distLy(s.pos, near.center) }))
      .sort((a, b) => a.d - b.d)
      .map((e) => e.s);
  }

  private foundKey = '';
  private showFound() {
    if (this.filter === 'any') return;
    const near = this.layers.find((l) => l.key === 0);
    const usable = near && this.dist < near.rad * 4.2;
    const key = usable ? `${this.scanQueue.length ? Math.floor(this.time * 2) : 'done'}|${near.center.join()}|${this.flags.size}|${this.filter}${this.kind}|${this.selected?.seed}` : 'far';
    if (key === this.foundKey) return;
    this.foundKey = key;
    if (!usable) {
      this.foundText.textContent = 'Zoom in to the stars to search them.';
      this.foundList.replaceChildren(btn('gm-mark', 'Zoom in here', () => this.flyTo(this.tFocus, LEVELS[3].dist)));
      return;
    }
    const hits = this.matches();
    this.foundText.textContent = this.scanQueue.length ? `Searching nearby stars. ${hits.length} so far.` : hits.length ? `${hits.length} ${hits.length === 1 ? 'star' : 'stars'} around here. Closest:` : 'No matching stars here. Move the map or pick another filter.';
    this.foundList.replaceChildren(...hits.slice(0, 3).map((s) => this.placeRow(s.name, starDescription(s.kind), () => this.focusOn(s))));
  }

  // ---- Labels and panels ----

  private placeRow(name: string, note: string, on: () => void) {
    const b = btn('gm-mark', '', on);
    b.append(h('b', '', name), h('span', '', note));
    return b;
  }

  /** Battles that can be joined, on the map and in the list. Told again when more have been found. */
  refight() {
    for (const f of this.fronts) f.b.remove();
    const list = this.cb.battles(); this.warWrap.hidden = !list.length;
    this.wars.replaceChildren(...list.map((w) => this.placeRow(w.title, w.note, () => this.goAddress(encodeAddress(w.star)))));
    this.fronts = list.map((w) => { const b = btn('gm-region gm-war', '', () => this.goAddress(encodeAddress(w.star))); b.style.color = w.css; b.append(h('b', '', w.title), h('span', '', w.note)); this.sel.before(b); return { b, pos: w.star.pos }; });
  }
  /** Borders move. */
  private redraw() { const k = `${Math.round((atWar() ? warClock() : 0) / 900)}${JSON.stringify(atWar()?.push ?? '')}`, u = this.realms.material.uniforms.uMap!; if (k !== this.landKey && u.value) { (u.value as THREE.Texture).dispose(); u.value = null; } this.landKey = k; }

  private fillBookmarks() {
    const list = this.cb.bookmarks();
    this.markWrap.hidden = !list.length;
    this.marks.replaceChildren(...list.map((m) => this.placeRow(m.name, m.note, () => this.goAddress(m.address))));
  }

  private select(s: StarRef | null) {
    if (s && this.selected?.seed === s.seed) return;
    this.selected = s;
    this.merge();
    this.panel.hidden = !s;
    if (!s) return;
    const here = s.seed === this.current.seed;
    const sys = generateSystem(s);
    const dot = h('i', 'gm-dot');
    if (s.kind === 'blackhole') dot.classList.add('hole');
    else dot.style.background = dot.style.color = css(s.color);
    const facts = h('dl', 'gm-facts');
    const fact = (k: string, v: string) => facts.append(h('dt', '', k), h('dd', '', v));
    fact('Distance', here ? 'You are here' : formatLy(distLy(s.pos, this.current.pos)));
    fact('Region', regionName(s.pos));
    const civ = sys.civ;
    fact('Held by', civ.faction ? civ.faction.name + (civ.rival ? `, contested by ${civ.rival.name.replace(/^The /, 'the ')}` : '') : 'Nobody');
    const held = facts.lastElementChild as HTMLElement;
    held.style.color = civ.faction?.css ?? UNALIGNED_CSS;
    if (civ.stations.length) fact('Stations', civ.stations.map((q) => q.name).join(', '));
    const wild = this.cb.wild(s, sys); if (wild.length) fact('Wild space', wild.map((id) => WILD_BY[id].name).join(', '));
    const notes = h('ul', 'gm-notes');
    for (const n of sys.notes) notes.append(h('li', '', n));
    const worlds = h('ul', 'gm-worlds');
    const mains = sys.planets.filter((p) => p.parent < 0);
    for (const p of mains) worlds.append(this.worldRow(p, sys.planets.filter((q) => q.parent === p.id)));
    const code = encodeAddress(s);
    const copy = btn('gm-copy', 'Copy', () => {
      const done = (t: string) => {
        copy.textContent = t;
        setTimeout(() => (copy.textContent = 'Copy'), 1600);
      };
      navigator.clipboard?.writeText(code).then(() => done('Copied'), () => done('Copy failed')) ?? done('Copy failed');
    });
    copy.setAttribute('aria-label', 'Copy address');
    const go = btn('primary gm-warp', here ? 'You are here' : 'Warp', () => this.warp());
    go.disabled = here;
    const kids: HTMLElement[] = [h('div', 'gm-name-row', undefined, dot, h('div', '', undefined, h('h2', '', s.name), h('p', '', starDescription(s.kind)))), facts];
    if (sys.notes.length) kids.push(notes);
    kids.push(go, h('h3', '', `${mains.length} ${mains.length === 1 ? 'world' : 'worlds'}`), worlds, h('div', 'gm-address', undefined, h('span', '', 'Address'), h('b', '', code), copy));
    this.panel.replaceChildren(...kids);
    this.panel.scrollTop = 0;
    this.selText.textContent = here ? '' : s.name;
  }

  private worldRow(p: PlanetDef, moons: PlanetDef[]) {
    const dot = h('i', 'gm-dot');
    const c = isGiant(p) ? p.bands[0]! : p.ocean && p.type === 'ocean' ? p.ocean.color.map((v) => v * 2.2) : p.type === 'molten' ? [0.75, 0.16, 0.05] : p.palette.low;
    dot.style.background = css(c);
    if (p.ring) dot.classList.add('ringed');
    const extra: string[] = [];
    if (p.ring) extra.push('rings');
    const towns = p.cities.length + moons.reduce((n, m) => n + m.cities.length, 0);
    if (towns) extra.push(towns === 1 ? '1 city' : `${towns} cities`);
    if (moons.length) extra.push(moons.length === 1 ? '1 moon' : `${moons.length} moons`);
    const row = h('li', '', undefined, dot, h('div', '', undefined, h('b', '', p.name), h('span', '', typeLabel(p) + (extra.length ? `, ${extra.join(', ')}` : ''))));
    if (p.type === 'terran' || p.type === 'city' || moons.some((m) => m.type === 'terran')) row.classList.add('good');
    return row;
  }

  private put(e: HTMLElement, x: number, y: number, a: number) {
    e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    e.style.opacity = a.toFixed(2);
    e.style.visibility = a < 0.02 ? 'hidden' : 'visible';
  }

  private labels(dt: number) {
    const D = this.dist, W = this.W, H = this.H;
    // Where the panels leave room.
    const L = 292, R = W - (this.panel.hidden ? 24 : 336), T = 24, B = H - 118;
    const far = smoothstep(34_000, 80_000, D);
    const boxes: [number, number, number, number][] = [];
    const free = (x: number, y: number, w: number, hh: number) => {
      const b: [number, number, number, number] = [x, y, x + w, y + hh];
      if (boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return false;
      boxes.push(b);
      return true;
    };

    // You are here: always on screen, as an arrow at the edge when the place itself is not.
    const p = this.project(this.current.pos);
    const inView = p.z > 0 && p.x > L - 10 && p.x < R && p.y > T && p.y < B;
    const isSel = this.selected?.seed === this.current.seed;
    let hx = p.x, hy = p.y;
    if (!inView) {
      const cx = (L + R) / 2, cy = (T + B) / 2;
      let dx = p.x - cx, dy = p.y - cy;
      if (p.z <= 0) {
        dx = -dx;
        dy = -dy;
      }
      const m = Math.min((R - 20 - cx) / Math.max(Math.abs(dx), 1e-3), (B - 14 - cy) / Math.max(Math.abs(dy), 1e-3));
      hx = cx + dx * m;
      hy = cy + dy * m;
      this.hereArrow.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    }
    const text = inView ? 'You are here' : `You are here, ${formatLy(distLy(this.current.pos, this.focus))} away`;
    if (this.hereText.textContent !== text) this.hereText.textContent = text;
    this.here.classList.toggle('off', !inView);
    this.here.classList.toggle('flip', hx > W * 0.6);
    this.put(this.here, hx, hy, 1);
    if (hx > W * 0.6 && !inView) free(hx - 230, hy - 16, 250, 32);
    else free(hx - 16, hy - 16, inView ? 120 : 230, 32);

    // Selected star and the course to it.
    const s = this.selected && !isSel ? this.project(this.selected.pos) : null;
    this.put(this.sel, s?.x ?? 0, s?.y ?? 0, s && s.z > 0 ? 1 : 0);
    if (s) free(s.x - 18, s.y - 18, 150, 36);
    const line = this.svgLine;
    if (s) {
      // Clip the course to in front of the camera.
      const a = this.current.pos, b = this.selected!.pos, near = D * 0.02;
      let t0 = 0, t1 = 1;
      if (p.z < near && s.z > near) t0 = (near - p.z) / (s.z - p.z);
      if (s.z < near && p.z > near) t1 = (p.z - near) / (p.z - s.z);
      const at = (t: number) => this.project([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]);
      const p0 = at(t0), p1 = at(t1);
      const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const g = Math.min(16, len / 3) / Math.max(len, 1);
      line.setAttribute('x1', lerp(p0.x, p1.x, g).toFixed(1));
      line.setAttribute('y1', lerp(p0.y, p1.y, g).toFixed(1));
      line.setAttribute('x2', lerp(p1.x, p0.x, g).toFixed(1));
      line.setAttribute('y2', lerp(p1.y, p0.y, g).toFixed(1));
      line.style.strokeDashoffset = String(-(this.time * 14) % 12);
    }
    line.style.visibility = s && (p.z > 0 || s.z > 0) ? 'visible' : 'hidden';

    // Crosshair: where zooming in will take you.
    const f = this.project(this.focus);
    this.put(this.aim, f.x, f.y, f.z > 0 ? smoothstep(400, 3000, D) * 0.9 : 0);

    const said: { x: number; y: number }[] = [];
    for (const r of this.fronts) { const q = this.project(r.pos), ok = q.z > 0 && q.x > L - 40 && q.x < R && q.y > T && q.y < B + 20 && !said.some((o) => Math.abs(o.x - q.x) < 110 && Math.abs(o.y - q.y) < 22), a = ok ? smoothstep(60, 400, D) : 0; if (a) said.push(q); r.b.classList.toggle('flip', q.x > R - 200 || (Math.abs(q.y - hy) < 26 && Math.abs(q.x - hx) < 130)); this.put(r.b, q.x, q.y, a); r.b.tabIndex = a > 0.5 ? 0 : -1; }
    // Capitals first: a place name gives way when it would sit on one.
    for (const r of [...this.regions].sort((a, b) => +b.b.classList.contains('gm-seat') - +a.b.classList.contains('gm-seat'))) {
      const q = this.project(r.pos);
      const crowded = said.some((o) => Math.abs(o.x - q.x) < 130 && Math.abs(o.y - q.y) < 22);
      if (!crowded) said.push(q);
      const ok = !crowded && q.z > 0 && q.x > L - 40 && q.x < R && q.y > T && q.y < B + 20;
      // Mirror the label when it would run off the edge or sit on top of "You are here".
      const clash = Math.abs(q.y - hy) < 26 && hx > q.x - 60 && hx < q.x + 130;
      r.b.classList.toggle('flip', q.x > R - 200 || (clash && q.x > L + 120));
      this.put(r.b, q.x, q.y, ok ? far : 0);
      r.b.tabIndex = ok && far > 0.5 ? 0 : -1;
    }

    // Scale ring.
    const nice = this.ringSize();
    const ringA = (1 - smoothstep(5000, 16_000, D)) * 0.9;
    const cy = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    const e = this.project([this.focus[0] + sn * nice, this.focus[1], this.focus[2] + cy * nice]);
    const rt = `${nice.toLocaleString('en-US')} ly`;
    if (this.ringText.textContent !== rt) this.ringText.textContent = rt;
    this.put(this.ringText, e.x, e.y, e.z > 0 && e.y < B + 10 ? ringA * 0.8 : 0);
    if (ringA > 0.1 && e.z > 0) free(e.x, e.y, 60, 22);

    // A few names around the focus once single stars are readable.
    this.labelT -= dt;
    const near = 1 - smoothstep(110, 190, D);
    if (this.labelT <= 0 && near > 0) {
      this.labelT = 0.25;
      this.nameList = this.pts
        .map((q) => ({ q, d: distLy(q.s.pos, this.focus) }))
        .filter((e) => (this.filter === 'any' || this.hits.has(e.q.s.seed)) && e.d < D * 0.62 && e.q.s.seed !== this.current.seed && e.q.s.seed !== this.selected?.seed)
        .sort((a, b) => a.d - a.q.b * D * 0.42 - (b.d - b.q.b * D * 0.42))
        .slice(0, 22)
        .map((e) => e.q);
    }
    let used = 0;
    if (near > 0)
      for (const q of this.nameList) {
        if (used >= this.names.length) break;
        if (this.hovered?.s === q.s) continue;
        const c = this.project(q.s.pos);
        if (c.z < D * 0.25 || c.x < L || c.x > R - 90 || c.y < T || c.y > B) continue;
        if (!free(c.x - 6, c.y - 10, 26 + q.s.name.length * 7, 20)) continue;
        const e = this.names[used++]!;
        if (e.textContent !== q.s.name) e.textContent = q.s.name;
        this.put(e, c.x, c.y, near * 0.72);
      }
    for (let i = used; i < this.names.length; i++) this.put(this.names[i]!, 0, 0, 0);

    // Words.
    const lvl = D > 45_000 ? 0 : D > 4_000 ? 1 : D > 190 ? 2 : 3;
    const title = lvl === 0 ? 'Andromeda' : regionName(this.focus);
    if (this.title.textContent !== title) this.title.textContent = title;
    const across = D * 2 * Math.tan((FOV * Math.PI) / 360) * 1.25;
    const mag = 10 ** Math.max(0, Math.floor(Math.log10(across)) - 1);
    const sub = `View is about ${(Math.round(across / mag) * mag).toLocaleString('en-US')} ly across`;
    if (this.sub.textContent !== sub) this.sub.textContent = sub;
    const hint = this.selected && !isSel && D < 400
      ? `Press Enter to warp to ${this.selected.name}.`
      : ['Click anywhere in the galaxy to fly there.', 'Click where you want to go. Each click takes you closer.', 'Click a bright star to visit it, or empty space to go closer.', 'Click a star to see its worlds. Scroll out to see more.'][lvl]!;
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
    this.rungs.forEach((b, i) => {
      if (i === lvl) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    // The thumb runs between the centres of the rungs.
    const ld = Math.log(D);
    let i = 0;
    while (i < 2 && ld < Math.log(LEVELS[i + 1]!.dist)) i++;
    const a = Math.log(LEVELS[i]!.dist), b = Math.log(LEVELS[i + 1]!.dist);
    this.thumb.style.left = `${((i + clamp((a - ld) / (a - b), 0, 1) + 0.5) / LEVELS.length) * 100}%`;
    this.drawMini();
  }
  private nameList: Pt[] = [];

  private ringSize() {
    const want = this.dist * 0.27, m = 10 ** Math.floor(Math.log10(want)), v = want / m;
    return (v < 1.5 ? 1 : v < 3.5 ? 2 : v < 7.5 ? 5 : 10) * m;
  }

  private makeMini() {
    if (this.miniImg) return;
    const S = 300, r = this.world.renderer;
    const t = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false });
    const m = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERT, fragmentShader: MINI_FRAG, depthTest: false, uniforms: { uGal: this.bgMat.uniforms.uGal!, uVol: this.bgMat.uniforms.uVol! } });
    this.bgQuad.material = m;
    r.setRenderTarget(t);
    r.render(this.bgScene, this.cam);
    const px = new Uint8Array(S * S * 4);
    r.readRenderTargetPixels(t, 0, 0, S, S, px);
    r.setRenderTarget(null);
    this.bgQuad.material = this.bgMat;
    m.dispose();
    t.dispose();
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!, img = g.createImageData(S, S);
    // Row 0 is -z in both, so the picture needs no flip.
    img.data.set(px);
    g.putImageData(img, 0, 0);
    this.miniImg = c;
  }

  private miniKey = '';
  private drawMini() {
    const key = `${this.focus[0].toFixed(0)},${this.focus[2].toFixed(0)},${this.dist.toPrecision(3)},${this.yaw.toFixed(2)},${this.selected?.seed},${this.current.seed}`;
    if (key === this.miniKey || !this.miniImg) return;
    this.miniKey = key;
    const g = this.mini.getContext('2d')!, S = 300, k = S / 172_000;
    const at = (p: Vec3) => [S / 2 + p[0] * k, S / 2 + p[2] * k] as const;
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath();
    g.arc(S / 2, S / 2, S / 2, 0, 7);
    g.clip();
    g.drawImage(this.miniImg, 0, 0);
    g.restore();
    const [hx, hy] = at(this.current.pos), [fx, fy] = at(this.focus);
    if (this.selected) {
      const [sx, sy] = at(this.selected.pos);
      g.strokeStyle = 'rgb(242 196 133 / 0.8)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(hx, hy);
      g.lineTo(sx, sy);
      g.stroke();
    }
    // Field of view.
    const len = clamp(this.dist * k * 0.8, 13, 60), a = Math.atan2(-Math.cos(this.yaw), -Math.sin(this.yaw));
    g.fillStyle = 'rgb(169 194 255 / 0.32)';
    if (this.dist < 60_000) {
      g.beginPath();
      g.moveTo(fx, fy);
      g.arc(fx, fy, len, a - 0.55, a + 0.55);
      g.fill();
    }
    g.lineWidth = 3;
    g.strokeStyle = '#f3eee6';
    g.beginPath();
    g.arc(fx, fy, 7, 0, 7);
    g.stroke();
    g.fillStyle = '#f2c485';
    g.strokeStyle = '#000';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(hx, hy, 5, 0, 7);
    g.stroke();
    g.fill();
  }

  // ---- Drawing ----

  private targets() {
    const { x, y } = this.world.pipe.size;
    if (this.fine && this.fine.width === x && this.fine.height === y) return;
    this.fast?.dispose();
    this.fine?.dispose();
    const opt = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    const s = this.world.quality === 'low' ? 0.4 : 0.5;
    this.fast = new THREE.WebGLRenderTarget(Math.ceil(x * s), Math.ceil(y * s), opt);
    this.fine = new THREE.WebGLRenderTarget(x, y, opt);
    this.lastKey = '';
  }

  /** Marches the galaxy: quick and soft while the camera moves, then sharp in strips once it rests. */
  private background() {
    this.targets();
    const r = this.world.renderer, u = this.bgMat.uniforms, el = this.cam.projectionMatrix.elements;
    const steps = this.world.pipe.spec.mapSteps;
    const key = [...this.eye.map((v) => (v / this.dist).toFixed(4)), this.dist.toPrecision(5), this.yaw.toFixed(4), this.pitch.toFixed(4), this.shift.toFixed(3)].join();
    (u.uEye!.value as THREE.Vector3).set(this.eye[0] / 1000, this.eye[1] / 1000, this.eye[2] / 1000);
    (u.uProj!.value as THREE.Vector3).set(el[0]!, el[5]!, el[8]!);
    (u.uRot!.value as THREE.Matrix3).setFromMatrix4(this.rot);
    u.uGain!.value = this.gain();
    // Deep inside the disc, darken everything but the band, so stars stand out.
    u.uGrade!.value = lerp(0.95, 0.38, smoothstep(Math.log(300), Math.log(9000), Math.log(this.dist)));
    if (key !== this.lastKey) {
      this.lastKey = key;
      this.tile = 0;
      this.fineMix = 0;
      u.uSteps!.value = steps;
      r.setRenderTarget(this.fast);
      r.render(this.bgScene, this.cam);
    } else if (this.tile < 16) {
      const f = this.fine!, y0 = Math.floor((f.height * this.tile) / 16), y1 = Math.floor((f.height * (this.tile + 1)) / 16);
      u.uSteps!.value = Math.round(steps * 1.6);
      f.scissorTest = true;
      f.scissor.set(0, y0, f.width, y1 - y0);
      r.setRenderTarget(f);
      r.render(this.bgScene, this.cam);
      f.scissorTest = false;
      this.tile++;
    } else this.fineMix = Math.min(1, this.fineMix + 0.12);
    this.showMat.uniforms.uA!.value = this.fast!.texture;
    this.showMat.uniforms.uB!.value = this.fine!.texture;
    this.showMat.uniforms.uMix!.value = this.fineMix;
  }

  /** Exposure for the backdrop. Mirrors galaxyGlare, and stops down as the focus nears bright ground. */
  private gain() {
    const [x, y, z] = this.eye.map((v) => v / 1000) as Vec3;
    const w = Math.exp(-Math.abs(y) / 2.2), r = Math.hypot(x, z);
    const glare = 1 + w * 2.4 * Math.exp(-r / 16) + 7 * Math.exp(-Math.hypot(x, y / 0.62, z) / 2.4);
    const close = 1 - smoothstep(Math.log(9000), Math.log(150_000), Math.log(this.dist));
    const under = Math.hypot(this.focus[0], this.focus[2]) / 1000;
    return GALAXY_GAIN / glare / (1 + close * (0.25 + 3.4 * Math.exp(-under / 8)) * (1 - w * 0.6));
  }

  draw() {
    if (!this.open_) return;
    const p = this.world.pipe, D = this.dist, px = p.size.y / this.H;
    p.exposure = 1;
    this.world.renderer.info.reset();
    this.background();
    this.showMat.uniforms.uDim!.value = lerp(0.45, 1, smoothstep(60, 2500, D));
    const o = this.origin, e = this.eye;
    this.stars.position.set(o[0] - e[0], o[1] - e[1], o[2] - e[2]);
    const su = this.starMat.uniforms;
    (su.uFocus!.value as THREE.Vector3).set(this.focus[0] - o[0], this.focus[1] - o[1], this.focus[2] - o[2]);
    su.uD!.value = D;
    su.uPx!.value = px;
    su.uFilter!.value = this.filter === 'any' ? 0 : 1 - smoothstep(300, 900, D);
    const f = this.focus;
    const land = this.realms.material.uniforms;
    land.uA!.value = smoothstep(9_000, 40_000, this.dist);
    this.realms.visible = land.uA!.value > 0.01;
    if (this.realms.visible) land.uMap!.value ??= landTexture();
    this.realms.position.set(-e[0], -e[1], -e[2]);
    this.ring.position.set(f[0] - e[0], f[1] - e[1], f[2] - e[2]);
    const R = this.ringSize(), ru = this.ringMat.uniforms;
    ru.uR!.value = R;
    ru.uS!.value = R * 2.1;
    ru.uA!.value = 0.11 * (1 - smoothstep(5000, 16_000, D));
    this.ring.visible = ru.uA!.value > 0.001;
    const fu = (this.field.material as THREE.ShaderMaterial).uniforms;
    fu.uPx!.value = px;
    fu.uA!.value = smoothstep(9000, 60_000, D);
    this.field.visible = fu.uA!.value > 0.001;
    p.renderSimple(this.scene, this.cam, this.time);
  }
}
