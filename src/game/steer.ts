import * as THREE from 'three';

/**
 * Who is standing or walking where, near the player, so that people can go round each other instead of through. Worked out flat, on
 * the ground around one point, again every frame, with nothing thrown away. Anything further off than that may do as it likes: nobody
 * is there to see.
 */
const MOST = 340, CELL = 2, SIDE = 64, HALF = (SIDE * CELL) / 2;
/** Metres round the player in which people have elbows. */
export const HERE = 58;
const V = () => new THREE.Vector3(), t = V();

export class Press {
  private n = 0;
  private x = new Float32Array(MOST); private z = new Float32Array(MOST); private vx = new Float32Array(MOST); private vz = new Float32Array(MOST); private r = new Float32Array(MOST); private team = new Int32Array(MOST);
  private head = new Int16Array(SIDE * SIDE); private next = new Int16Array(MOST); private at = new Map<number, number>();
  private o = V(); private e = V(); private f = V();
  begin(o: THREE.Vector3, up: THREE.Vector3) {
    this.n = 0; this.head.fill(-1); this.at.clear(); this.o.copy(o);
    this.e.set(Math.abs(up.y) < 0.9 ? 0 : 1, Math.abs(up.y) < 0.9 ? 1 : 0, 0).cross(up).normalize(); this.f.copy(up).cross(this.e);
  }
  /** `id` is theirs alone, `team` whoever they are with; less than 0 for things that are only in the way. */
  add(id: number, team: number, p: THREE.Vector3, face: THREE.Vector3, speed: number, r: number) {
    t.copy(p).sub(this.o);
    const x = t.dot(this.e), z = t.dot(this.f);
    if (Math.abs(x) >= HERE || Math.abs(z) >= HERE || this.n >= MOST) return;
    const i = this.n++, c = this.cell(x, z);
    this.x[i] = x; this.z[i] = z; this.vx[i] = face.dot(this.e) * speed; this.vz[i] = face.dot(this.f) * speed; this.r[i] = r; this.team[i] = team;
    this.next[i] = this.head[c]!; this.head[c] = i; this.at.set(id, i);
  }
  private cell(x: number, z: number) { return Math.floor((x + HALF) / CELL) * SIDE + Math.floor((z + HALF) / CELL); }
  has(id: number) { return this.at.has(id); }
  /** How far to lean to the right of the way they are going, metres or thereabouts, to miss whoever is coming or standing there. */
  dodge(id: number, dir: THREE.Vector3, right: THREE.Vector3, speed: number): number {
    const i = this.at.get(id);
    if (i === undefined || speed < 0.1) return 0;
    const x = this.x[i]!, z = this.z[i]!, dx = dir.dot(this.e), dz = dir.dot(this.f), rx = right.dot(this.e), rz = right.dot(this.f), far = 1.2 + speed * 1.7, cx = x + dx * far * 0.5, cz = z + dz * far * 0.5, k = Math.ceil((far * 0.5 + 0.8) / CELL);
    let best = 0;
    for (let a = -k; a <= k; a++) for (let b = -k; b <= k; b++) {
      const u = cx + a * CELL, v = cz + b * CELL;
      if (Math.abs(u) >= HALF || Math.abs(v) >= HALF) continue;
      for (let j = this.head[this.cell(u, v)]!; j >= 0; j = this.next[j]!) {
        if (j === i || this.team[j] === this.team[i]) continue;
        const ex = this.x[j]! - x, ez = this.z[j]! - z, on = ex * dx + ez * dz, shut = speed - (this.vx[j]! * dx + this.vz[j]! * dz);
        if (on < 0.05 || on > far || shut < 0.08) continue;
        const need = this.r[i]! + this.r[j]! + 0.14, lat = ex * rx + ez * rz + (this.vx[j]! * rx + this.vz[j]! * rz) * Math.min(1.5, on / shut);
        if (Math.abs(lat) >= need) continue;
        // Two people making straight for each other both keep to the right. Everywhere, it seems.
        const w = (lat > 0.1 ? -1 : 1) * (need - Math.abs(lat) + 0.15) * (1.25 - on / far);
        if (Math.abs(w) > Math.abs(best)) best = w;
      }
    }
    return Math.max(-1.2, Math.min(1.2, best * 1.6));
  }
  /** The way out of whoever they are standing in, added to `p`. True if there was somebody. */
  part(id: number, p: THREE.Vector3, most: number): boolean {
    const i = this.at.get(id);
    if (i === undefined) return false;
    const x = this.x[i]!, z = this.z[i]!; let ox = 0, oz = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const u = x + a * CELL, v = z + b * CELL;
      if (Math.abs(u) >= HALF || Math.abs(v) >= HALF) continue;
      for (let j = this.head[this.cell(u, v)]!; j >= 0; j = this.next[j]!) {
        if (j === i) continue;
        const dx = x - this.x[j]!, dz = z - this.z[j]!, r = (this.r[i]! + this.r[j]!) * (this.team[j] === this.team[i] ? 0.85 : 1), d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        const d = Math.sqrt(d2) || 1e-3, k = (r - d) * (this.vx[j]! || this.vz[j]! ? 0.55 : 1);
        ox += (d > 0.01 ? dx / d : i > j ? 1 : -1) * k; oz += (dz / d) * k;
      }
    }
    const l = Math.hypot(ox, oz);
    if (l < 1e-4) return false;
    const k = Math.min(1, most / l); this.x[i] = x + ox * k; this.z[i] = z + oz * k;
    p.addScaledVector(this.e, ox * k).addScaledVector(this.f, oz * k);
    return true;
  }
}
