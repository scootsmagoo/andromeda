import * as THREE from 'three';
import { HUSH } from '../game/hush';
import { mapBox } from './minimap';
import './hud.css';
import { el, fmtDist, fmtSpeed } from './dom';
import { Gunsight } from './gunsight';
import { pictogram, type BlipKind } from './glyphs';

export interface Marker { key: string; /** Drawn in place of the usual square, for what has a picture of its own. */ icon?: BlipKind; pos: THREE.Vector3; label: string; sub?: string; kind: '' | 'target' | 'moon' | 'poi' | 'aim' | 'job' | 'person' | 'foe' | 'pick' | 'call' | 'ship' | 'lead' | 'doom' | 'can' | 'site'; /** Metres across the middle, for brackets that fit what is in them. */ size?: number; /** Its own colour, for places that belong to somebody. */ css?: string; edge?: boolean }

/** The state of the ship, for the bars. Each is 0 to 1. */
export interface Gauges { shield: number; hull: number; energy: number; missiles: number | null; /** Said under the bars, instead of the missiles. */ note?: string; /** What the third bar is. */ power: string; hot: boolean; /** What the rack holds, how far along the next one is, and the flares. */ rack?: { most: number; print: number; flares: number; flareMost: number } }
export interface Sights { name: string; kind: string; shield: number; hull: number; armoured: boolean; hostile: boolean; far: string; /** One word for how they feel about the player, and a colour for it. */ mood: string; css?: string; speed: string }

const setText = (e: HTMLElement, t: string) => {
  if (e.textContent !== t) e.textContent = t;
};

/** Everything drawn over the world during play. Plain DOM, updated only when values change. */
export class Hud {
  readonly root = el('div', 'hud');
  private speed = el('span');
  private unit = el('small');
  private alt = el('p', 'hud-alt');
  private bar = el('i');
  private barBox = el('div', 'hud-bar', this.bar);
  private flight = el('div', 'hud-flight', el('p', 'hud-speed', this.speed, this.unit), this.alt, this.barBox);
  private placeName = el('b');
  private placeSub = el('span');
  private prompt = el('div', 'hud-prompt');
  private promptKey = '';
  private hint = el('div', 'hud-hint');
  private forceN = el('b');
  private forceF = el('i');
  private force = el('div', 'hud-force', this.forceN, el('span', '', this.forceF));
  private toasts = el('div', 'hud-toasts');
  private bannerT = el('b');
  private bannerS = el('span');
  private banner = el('div', 'hud-banner', this.bannerT, this.bannerS);
  private purseT = el('b');
  private purseS = el('span');
  private goalT = el('b');
  private goalS = el('span');
  /** Where the words of the goal stand, so that nothing else is written over them. */
  private goalBox: { l: number; t: number; b: number } | null = null; private goalWas = '';
  private goal = el('div', 'hud-goal', this.goalT, this.goalS);
  private purse = el('div', 'hud-purse', this.purseT, this.purseS, this.goal);
  private stickDot = el('i');
  private stick = el('div', 'hud-stick', this.stickDot);
  private readT = el('b');
  private readP = el('p');
  private readBox = el('div', 'hud-read', this.readT, this.readP);
  private jetI = el('i');
  private jet = el('div', 'hud-jet', this.jetI);
  private bars = ['shield', 'hull', 'power'].map((k) => { const fill = el('i'), name = el('span'); return { row: el('div', `hud-gauge ${k}`, name, el('div', '', fill)), fill, name }; });
  private missiles = el('p');
  private pips = ['Missiles', 'Flares'].map((n) => { const box = el('div', 'pips'); return { row: el('div', 'hud-gauge rack', el('span', '', n), box), box, key: '' }; });
  private gauges = el('div', 'hud-gauges', ...this.bars.map((b) => b.row), ...this.pips.map((p) => p.row), this.missiles);
  /** Reticle, lock, lead and warnings. */
  readonly sight = new Gunsight();
  private foeN = el('b');
  private foeM = el('em');
  private foeS = el('span');
  private foeF = el('span');
  private foeBars = ['Shield', 'Hull'].map((n, i) => { const fill = el('i'), num = el('small'); return { row: el('div', i ? 'h' : 'a', el('small', '', n), el('div', '', fill), num), fill, num }; });
  private foe = el('div', 'hud-foe', el('p', '', this.foeN, this.foeM), this.foeS, ...this.foeBars.map((b) => b.row), this.foeF);
  private flash = el('div', 'hud-flash');
  private wet = el('div', 'hud-wet');
  private cross = el('div', 'hud-cross', el('i'), el('i'), el('i'), el('i'), el('s'), el('b'), el('u'));
  private blows = Array.from({ length: 4 }, () => el('div', 'hud-blow'));
  private barkN = el('b');
  private barkT = el('span');
  private bark = el('div', 'hud-bark', this.barkN, this.barkT);
  private barkTimer = 0;
  private menuT = el('b');
  private menuL = el('ol');
  private menuBox = el('div', 'hud-menu', this.menuT, this.menuL);
  private menuKey = '';
  private stripT = el('b');
  private stripP = el('p');
  private stripW = el('em');
  private stripL = el('ol');
  private strip = el('div', 'hud-strip', el('div', '', this.stripT, this.stripW), this.stripP, this.stripL);
  private stripKey = '';
  private sighting = false;
  private marks = new Map<string, { root: HTMLElement; name: HTMLElement; sub: HTMLElement; label: HTMLElement; icon?: BlipKind }>();
  private layer = el('div');
  private bannerTimer = 0;
  private readTimer = 0;

  constructor(parent: HTMLElement) {
    this.root.append(this.flash, this.wet, this.layer, this.sight.root, ...this.blows, this.cross, this.bark, this.gauges, this.foe, this.menuBox, this.strip, this.flight, el('div', 'hud-place', this.placeName, this.placeSub), this.purse, this.prompt, this.toasts, this.banner, this.stick, this.jet, this.readBox, this.hint, this.force);
    this.root.append(this.waitBox); parent.append(this.root);
  }

  show(on: boolean) {
    this.root.classList.toggle('off', !on);
  }

  setFlight(v: number, altitude: number | null, bar: number, hot: boolean) {
    const [n, u] = fmtSpeed(v);
    setText(this.speed, n);
    setText(this.unit, u);
    setText(this.alt, altitude === null ? '' : `${fmtDist(Math.max(altitude, 0))} up`);
    this.bar.style.transform = `scaleX(${bar.toFixed(3)})`;
    this.barBox.classList.toggle('hot', hot);
  }
  setPlace(name: string, sub: string) {
    setText(this.placeName, name);
    setText(this.placeSub, sub);
  }
  setPurse(money: string, sub: string, alarm: boolean) {
    setText(this.purseT, money);
    setText(this.purseS, sub);
    this.purse.classList.toggle('alarm', alarm);
  }
  /** The next step of the story, or null when there is none. */
  setGoal(g: { title: string; step: string } | null, boxed = false) {
    this.goal.style.display = g ? '' : 'none'; this.goal.classList.toggle('boxed', boxed);
    setText(this.goalT, g?.title ?? '');
    setText(this.goalS, g?.step ?? '');
    const said = `${g?.title}${g?.step}${boxed}${innerWidth}`; if (said !== this.goalWas) { this.goalWas = said; const r = this.goal.getBoundingClientRect(); this.goalBox = g ? { l: r.left, t: r.top, b: r.bottom } : null; }
  }
  private walking = false;
  setStick(x: number, y: number, mode: 'ship' | 'foot' | 'none') {
    this.walking = mode === 'foot';
    this.stick.style.display = mode === 'none' ? 'none' : '';
    this.stick.classList.toggle('foot', mode === 'foot');
    const r = Math.min(innerWidth, innerHeight) * 0.13;
    // Near the middle it has nothing to say, and it would be saying it in front of the target.
    this.stickDot.style.opacity = mode === 'ship' ? Math.min(1, Math.max(0, (Math.hypot(x, y) - 0.08) * 7)).toFixed(2) : '';
    this.stickDot.style.transform = `translate(${(x * r).toFixed(1)}px, ${(y * r).toFixed(1)}px)`;
  }
  setJet(f: number | null) {
    this.jet.style.opacity = f === null || f > 0.995 ? '0' : '1';
    if (f !== null) this.jetI.style.transform = `scaleX(${f.toFixed(3)})`;
  }
  setGauges(g: Gauges | null) {
    this.gauges.style.display = g ? '' : 'none';
    if (!g) return;
    [g.shield, g.hull, g.energy].forEach((v, i) => {
      const b = this.bars[i]!;
      b.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})`;
      setText(b.name, ['Shield', 'Hull', g.power][i]!);
    });
    this.bars[1]!.row.classList.toggle('low', g.hull < 0.35);
    this.gauges.classList.toggle('idle', !g.hot);
    const R = g.note === undefined && g.missiles !== null ? g.rack : undefined;
    this.pip(0, R ? g.missiles! : 0, R?.most ?? 0, R?.print ?? 0);
    this.pip(1, R?.flares ?? 0, R?.flareMost ?? 0, 0);
    if (R) return setText(this.missiles, '');
    setText(this.missiles, g.note ?? (g.missiles === null ? '' : `${g.missiles} ${g.missiles === 1 ? 'missile' : 'missiles'}`));
  }
  private pip(i: number, n: number, most: number, part: number) {
    const p = this.pips[i]!, k = `${n}/${most}/${Math.floor(part * 12)}`;
    if (k === p.key) return;
    p.key = k;
    p.row.style.display = most ? '' : 'none';
    while (p.box.childElementCount < most) p.box.append(el('i'));
    while (p.box.childElementCount > most) p.box.lastChild!.remove();
    [...p.box.children].forEach((e, j) => { e.classList.toggle('on', j < n); (e as HTMLElement).style.setProperty('--p', j === n ? part.toFixed(2) : '0'); });
  }
  setFoe(f: Sights | null) {
    this.foe.classList.toggle('on', !!f);
    if (!f) return;
    this.foe.classList.toggle('friend', !f.hostile);
    setText(this.foeN, f.name);
    setText(this.foeM, f.mood);
    this.foeM.style.color = f.css ?? '';
    setText(this.foeS, f.kind);
    setText(this.foeF, `${f.far}, going ${f.speed}`);
    [f.shield, f.hull].forEach((v, i) => { const b = this.foeBars[i]!; b.fill.style.transform = `scaleX(${v.toFixed(3)})`; setText(b.num, v > 0 ? String(Math.max(1, Math.round(v * 100))) : i ? '0' : 'Down'); });
    this.foeBars[0]!.row.style.display = f.armoured ? '' : 'none';
  }
  /** Somebody's blood on the visor, `k` 0 to 1 of it, in whatever colour theirs is. It runs down and dries off in a few seconds. */
  splash(k: number, rgb: readonly [number, number, number]) {
    while (this.wet.childElementCount > 4) this.wet.firstElementChild!.remove();
    const c = document.createElement('canvas'), W = (c.width = 640), H = (c.height = 360), x = c.getContext('2d');
    if (!x) return;
    const css = (dim: number) => `rgb(${rgb.map((v) => Math.round(255 * Math.min(1, v * dim) ** 0.4545)).join(' ')})`, r = (a: number, b: number) => a + (b - a) * Math.random();
    const blob = (px: number, py: number, s: number) => {
      x.beginPath();
      for (let i = 0, n = 26, w = r(0, 9), o = r(0.75, 1), t = r(0, 3); i <= n; i++) { const a = (i / n) * Math.PI * 2, q = s * (1 + 0.07 * Math.sin(a * 4 + w) + 0.06 * Math.sin(a * 7 + w * 2) + 0.05 * Math.sin(a * 11 + w * 3)), X = Math.cos(a) * q, Y = Math.sin(a) * q * o; x.lineTo(px + X * Math.cos(t) - Y * Math.sin(t), py + X * Math.sin(t) + Y * Math.cos(t)); }
      x.fill();
    };
    // It comes from one side and leaves the middle clear enough to see who is next.
    const a0 = r(0, Math.PI * 2);
    for (let i = 0; i < 3 + 9 * k; i++) {
      const a = a0 + r(-1.1, 1.1), d = r(0.62, 1.05), px = W * (0.5 + 0.5 * d * Math.cos(a)), py = H * (0.5 + 0.5 * d * Math.sin(a)), s = r(4, 9 + 24 * k) * r(0.4, 1);
      x.fillStyle = css(r(0.45, 0.8)); blob(px, py, s);
      for (let j = 0; j < 16; j++) { const b = a + r(-0.6, 0.6), e = s * r(1.2, 6); blob(px + Math.cos(b) * e, py + Math.sin(b) * e, s * r(0.04, 0.2)); }
      if (s > 9 && r(0, 1) < 0.6) { const w = s * r(0.1, 0.2), l = s * r(1.5, 5); x.fillRect(px - w / 2, py, w, l); blob(px, py + l, w * 0.9); }
      x.fillStyle = 'rgb(255 255 255 / 0.10)'; blob(px - s * 0.3, py - s * 0.35, s * 0.22);
    }
    c.style.setProperty('--k', String(Math.min(0.88, 0.45 + 0.5 * k)));
    c.onanimationend = () => c.remove();
    this.wet.append(c);
  }
  /** Red round the edges for hull hits, blue for the shield. */
  setFlash(hurt: number, ping: number) {
    this.flash.style.opacity = String(Math.min(1, hurt + ping * 0.35).toFixed(2));
    this.flash.classList.toggle('shield', hurt < ping * 0.35);
  }
  /**
   * Four ticks round the middle, `px` out from it, or null without a gun up. Red over somebody a shot would go to, amber
   * over anybody else who would mind. `hit` fades from 1 when a shot lands; what the cross looks like says on what.
   */
  setCross(c: { px: number; scoped: boolean; over: 'foe' | 'other' | null; hit: number; kind: 'shield' | 'body' | 'head' | 'wall'; down: boolean; foe: { shield: number; hull: number } | null } | null) {
    const X = this.cross, S = X.style;
    S.display = c ? '' : 'none';
    this.sighting = !!c;
    if (!c) return;
    S.setProperty('--r', `${Math.max(3, Math.min(120, c.px)).toFixed(1)}px`);
    S.setProperty('--hit', c.hit.toFixed(2));
    S.setProperty('--s', c.foe ? c.foe.shield.toFixed(3) : '0'); S.setProperty('--h', c.foe ? c.foe.hull.toFixed(3) : '0');
    X.className = `hud-cross${c.over === 'foe' ? ' on' : c.over ? ' mind' : ''}${c.scoped ? ' scoped' : ''}${c.down ? ' down' : ` ${c.kind}`}${c.foe ? ' foe' : ''}`;
  }
  /** Arcs round the middle on the side that the last few blows came from. */
  setBlows(list: readonly { deg: number; k: number; shield: boolean }[]) {
    this.blows.forEach((e, i) => {
      const b = list[i];
      if (!b) { if (e.style.opacity !== '0') e.style.opacity = '0'; return; }
      e.style.opacity = Math.min(1, b.k * 1.5).toFixed(2); e.style.transform = `rotate(${b.deg.toFixed(1)}deg)`; e.classList.toggle('shield', b.shield);
    });
  }
  /** Seconds left in which whoever has just arrived is let look about: what nobody asked for waits its turn, and comes one at a time. */
  private still = 0; private turn = 0; private waits: { bark: boolean; what: () => void }[] = [];
  /** The name of where one is, and nothing else for a while. */
  calm(secs: number, title = '', sub = '') { this.toasts.replaceChildren(); this.quiet(); this.waits.length = 0; if (title) { this.still = 0; this.announce(title, sub, secs); } this.still = secs; this.turn = 1.2; }
  /** The player has pressed something: whatever comes of that is said at once. */
  stir() { this.still = 0; this.struck = 0; }
  /** Seconds since then. While something is on that is to be left alone, only it speaks, and whatever a key has just been pressed for; notices are kept until afterwards, the last two of them, and the rest goes unsaid. */
  private struck = 9; private get hushed() { return !this.now && HUSH.on() && !HUSH.mine && this.struck > 0.3; }
  /** Somebody’s words, a notice or the name of a place is up. */
  get speaking() { return this.bark.classList.contains('on') || this.banner.classList.contains('on') || this.toasts.childElementCount > 0; }
  get calming() { return this.still > 0 || this.waits.length > 0; }
  /** Every frame, in the game's own seconds. */
  pace(dt: number) { this.struck += dt; if (HUSH.on()) { this.turn = 4; return; } if (this.still > 0) { this.still -= dt; return; } if (!this.waits.length || (this.turn -= dt) > 0) return; this.now = true; this.waits.shift()!.what(); this.now = false; this.turn = 5.5; }
  private now = false;
  /** Whether it has to wait. No more than two things of a kind do: older news is no news. */
  private later(bark: boolean, what: () => void) { if (this.now || !this.calming || (this.still <= 0 && !bark)) return false; const same = this.waits.filter((w) => w.bark === bark); if (same.length > (bark ? 0 : 1)) this.waits.splice(this.waits.indexOf(same[0]!), 1); this.waits.push({ bark, what }); return true; }
  /** Shouted by somebody nearby. */
  shout(name: string, text: string) {
    if (this.hushed) return;
    if (this.later(true, () => this.shout(name, text))) return;
    setText(this.barkN, name);
    setText(this.barkT, text);
    this.bark.classList.add('on');
    clearTimeout(this.barkTimer);
    this.barkTimer = window.setTimeout(() => this.bark.classList.remove('on'), 1600 + text.length * 45);
  }
  /** A short list to pick from by number, or null to put it away. */
  setMenu(title: string, items: string[] | null, aside = false) {
    if (items) this.menuBox.classList.toggle('aside', aside);
    const k = items ? `${title}|${items.join('|')}` : '';
    if (k === this.menuKey) return;
    this.menuKey = k;
    this.menuBox.classList.toggle('on', !!items);
    setText(this.menuT, title);
    this.menuL.replaceChildren(...(items ?? []).map((t, i) => el('li', '', el('kbd', '', String(i + 1)), t)));
  }
  /** What can be built, along the bottom, with the one in hand lit. Null puts it away. */
  setStrip(s: { items: { name: string; cost: string; on: boolean; off: boolean }[]; title: string; note: string; why: string } | null) {
    this.root.classList.toggle('building', !!s);
    if (!s) return;
    setText(this.stripT, s.title);
    setText(this.stripP, s.note);
    setText(this.stripW, s.why);
    const k = s.items.map((i) => `${i.name}${+i.on}${+i.off}`).join();
    if (k === this.stripKey) return;
    this.stripKey = k;
    this.stripL.replaceChildren(...s.items.map((i) => el('li', `${i.on ? 'on' : ''}${i.off ? ' no' : ''}`, el('span', '', i.name), el('small', '', i.cost))));
    this.stripL.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  setPrompts(list: [string, string][]) {
    const k = list.map((p) => p.join(':')).join('|');
    if (k === this.promptKey) return;
    this.promptKey = k;
    this.prompt.replaceChildren(...list.map(([key, text]) => el('span', '', el('kbd', '', key), text)));
  }
  /** How far through somebody's airlock, 0 to 1, or null. */
  setForce(k: number | null, what = '') {
    this.force.classList.toggle('on', k !== null);
    if (k === null) return;
    setText(this.forceN, what);
    this.forceF.style.transform = `scaleX(${k.toFixed(3)})`;
  }
  setHint(t: string) {
    setText(this.hint, t);
  }
  /** Indoors, what the street had to say no longer matters. */
  settle() { this.toasts.replaceChildren(); }
  /** Whoever was speaking is not here any more. */
  quiet() { clearTimeout(this.barkTimer); this.bark.classList.remove('on'); }
  toast(title: string, sub = '') {
    if (this.hushed) { this.waits = this.waits.filter((w) => !w.bark).slice(-1); this.waits.push({ bark: false, what: () => this.toast(title, sub) }); return; }
    if (this.later(false, () => this.toast(title, sub))) return;
    for (const old of [...this.toasts.children]) if (old.firstChild?.textContent === title) old.remove();
    const t = el('div', 'hud-toast', el('b', '', title), sub && el('span', '', sub));
    this.toasts.append(t);
    // As many as there is room for over the round map.
    const room = innerHeight - 440;
    while (this.toasts.children.length > 4 || (this.toasts.children.length > 2 && innerWidth > 1000 && this.root.querySelector('.mini.on') && this.toasts.offsetHeight > room)) this.toasts.firstChild!.remove();
    setTimeout(() => t.remove(), 6100);
  }
  /** Says what is being waited for, in place of everything about a view that isn't there yet. */
  waiting(what: string) { if (this.waitBox.textContent !== what) { this.waitBox.textContent = what; this.root.classList.toggle('dark', !!what); } }
  private waitBox = el('div', 'hud-wait');
  announce(title: string, sub: string, secs = 5) {
    if (this.hushed) return;
    if (this.still > 0) return;
    setText(this.bannerT, title);
    setText(this.bannerS, sub);
    this.banner.classList.add('on');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => this.banner.classList.remove('on'), secs * 1000);
  }
  /** With nothing to read, whatever is being read is put down. */
  read(title: string, text: string) {
    if (!text) { this.readBox.classList.remove('on'); return; }
    setText(this.readT, title);
    setText(this.readP, text); this.readBox.classList.toggle('long', text.length > 420); const P = this.readP.style; P.fontSize = '';
    /* A whole page has to fit under the top of a small window. */ for (let s = parseFloat(getComputedStyle(this.readP).fontSize); s > 11 && this.readBox.offsetTop < 14; ) P.fontSize = `${--s}px`;
    this.readBox.classList.add('on'); this.bark.classList.remove('on');
    clearTimeout(this.readTimer);
    this.readTimer = window.setTimeout(() => this.readBox.classList.remove('on'), 5000 + text.length * 75);
  }

  setMarkers(list: Marker[], cam: THREE.PerspectiveCamera, camPos: THREE.Vector3) {
    const seen = new Set<string>();
    const inv = cam.quaternion.clone().invert();
    const ty = Math.tan((cam.fov * Math.PI) / 360), tx = ty * cam.aspect;
    const v = new THREE.Vector3();
    // The next step of the story has the corner to itself.
    const map = this.root.querySelector('.mini.on') ? mapBox() : null, bars = this.gauges.style.display !== 'none' ? innerHeight - 186 : innerHeight - 146, told = this.hint.textContent ? innerWidth / 2 : -1e4;
    // Nor over what somebody is saying, the name of the place, or the name of the street under the round map.
    const words: DOMRect[] = []; if (this.walking) { if (this.bark.classList.contains('on')) words.push(this.bark.getBoundingClientRect()); if (this.banner.classList.contains('on')) words.push(this.bannerT.getBoundingClientRect(), this.bannerS.getBoundingClientRect()); if (map) words.push(new DOMRect(0, map.b - 10, map.r, 62)); }
    const used: [x: number, y: number, wide: number][] = this.goalT.textContent ? [[innerWidth - 210, 118, 130], [innerWidth - 90, 118, 130]] : [];
    for (const m of list) {
      v.copy(m.pos).sub(camPos);
      const d = v.length();
      v.applyQuaternion(inv);
      let x = v.x / (-v.z * tx), y = v.y / (-v.z * ty);
      const deep = Math.max(-v.z, 1);
      let off = v.z > 0 || Math.abs(x) > 0.96 || Math.abs(y) > 0.93;
      if (off && !m.edge) continue;
      if (off) {
        const l = Math.hypot(v.x / tx, v.y / ty) || 1;
        x = v.x / tx / l;
        y = v.y / ty / l;
        const k = Math.min(0.9 / Math.max(Math.abs(x), 1e-3), 0.8 / Math.max(Math.abs(y), 1e-3));
        x *= Math.min(k, 1);
        y *= Math.min(k, 1);
      }
      let px = (x * 0.5 + 0.5) * innerWidth;
      let py = (0.5 - y * 0.5) * innerHeight;
      // Nothing is written behind the map of the town. It has a mark of its own for most of them.
      if (map && px < map.r && py > map.t && py < map.b) { if (off) px = map.r; else if (px < map.r - 40) continue; }
      // Nor over the bars and the keys along the bottom.
      // Along the rim they stand one under another, mark and words and all.
      if (off) { for (let i = 0; i < used.length; i++) if (Math.abs(used[i]![0] - px) < 130 && Math.abs(used[i]![1] - py) < 56) { py = used[i]![1] + 57; i = -1; if (py > bars) break; } if (py > bars) py = bars; if (map && px < map.r && py > map.t && py < map.b) px = map.r; }
      // Two people down the same street who both want something: one over the other, so that both can be read.
      if (!off && m.kind === 'job' && this.walking) for (const [a, b] of used) if (Math.abs(a - px) < 190 && Math.abs(b - py) < 34) py = b - 36;
      // Earlier markers win; later ones that would overlap lose their text, and a bare mark that nobody can read is no mark at all.
      const wide = 22 + 8 * Math.max(m.label.length, (m.sub ?? '').length, 5), over = words.length > 0 && m.kind !== 'foe' && words.some((r) => px - (off ? wide / 2 : 8) < r.right + 6 && px + wide > r.left - 6 && py - 16 < r.bottom && py + 30 > r.top);
      if (over && (m.kind === 'poi' || m.kind === 'job' || m.kind === 'person')) continue;
      const clash = m.kind !== 'target' && m.kind !== 'job' && m.kind !== 'foe' && m.kind !== 'pick' && m.kind !== 'call' && m.kind !== 'ship' && m.kind !== 'doom' && ((py < 108 && Math.abs(px - told) < 330) || used.some(([a, b, w]) => Math.abs(a - px) < Math.max(130, a < px ? w : wide) && Math.abs(b - py) < 36));
      if (clash && m.kind === 'poi' && this.walking) continue;
      const g = this.goalBox, under = !!g && py > g.t - 26 && py < g.b + 14 && px > g.l - 14 - 8 * Math.max(m.label.length, (m.sub ?? '').length, 5);
      seen.add(m.key);
      let e = this.marks.get(m.key);
      if (!e) {
        const name = document.createTextNode('') as unknown as HTMLElement;
        const sub = el('small');
        const label = el('span', '', name, sub);
        e = { root: el('div', '', label), name, sub, label };
        this.marks.set(m.key, e);
        this.layer.append(e.root);
      }
      e.root.className = `mark ${m.kind}${off ? ` edge${px < 110 || px === map?.r ? ' l' : px > innerWidth - 110 ? ' r' : ''}` : ''}`;
      e.root.style.color = m.css && (m.kind !== 'target' || m.key === 'quiet') ? m.css : '';
      if (e.icon !== m.icon) { e.root.querySelector('.pict')?.remove(); if (m.icon) e.root.prepend(pictogram(m.icon)); e.icon = m.icon; }
      e.root.classList.toggle('iconed', !!m.icon);
      e.root.classList.toggle('sized', !!m.size);
      if (m.size) {
        e.root.style.setProperty('--r', `${Math.max(17, Math.min(innerHeight * 0.36, ((m.size * 0.8) / deep / ty) * innerHeight * 0.5)).toFixed(1)}px`);
        // Which way to turn, for those out of view.
        if (off) e.root.style.setProperty('--a', `${Math.atan2(v.x, v.y).toFixed(3)}rad`);
      }
      e.root.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
      e.label.style.display = clash || under ? 'none' : '';
      // With a weapon up, nothing written stands in the way of the crosshair.
      e.root.classList.toggle('aside', this.sighting && m.kind !== 'foe' && Math.abs(py - innerHeight / 2) < 48 && px > innerWidth / 2 - 190 && px < innerWidth / 2 + 60);
      if (!clash) used.push([px, py, wide]);
      setText(e.name, m.label);
      setText(e.sub, m.sub ?? fmtDist(d));
    }
    for (const [k, e] of this.marks)
      if (!seen.has(k)) {
        e.root.remove();
        this.marks.delete(k);
      }
  }
}
