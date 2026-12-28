// Turns the recorded walks that come with ara3d (MIT; motion from mocap.cs.cmu.edu, made with NSF grant EIA-0196217) into the
// game's axes and bones: node tools/models/people-moves.mjs <ara3d/package/dist/index.js> <work folder>. Reads the file as text only.
import { readFileSync, writeFileSync } from 'node:fs';
const s = readFileSync(process.argv[2], 'utf8'), a = s.indexOf('={walk:{duration') + 1; let d = 0, i = a;
for (; ; i++) { if (s[i] === '`') { i = s.indexOf('`', i + 1); continue; } if (s[i] === '{') d++; if (s[i] === '}' && --d === 0) break; }
const M = JSON.parse(s.slice(a, i + 1).replace(/!0/g, 'true').replace(/!1/g, 'false').replace(/`([^`]*)`/g, (_, x) => JSON.stringify(x)).replace(/([{,])([A-Za-z_]\w*):/g, '$1"$2":').replace(/([:,[])(-?)\.(\d)/g, '$1$20.$3'));
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
// Hips, spine, chest, neck, head, then collar, arm, forearm, hand (right, left), then thigh, shin, foot (right, left).
const FROM = ['Hips', 'Spine', 'Spine2', 'Neck', 'Head', ...['Right', 'Left'].flatMap((x) => ['Shoulder', 'Arm', 'ForeArm', 'Hand'].map((b) => x + b)), ...['Right', 'Left'].flatMap((x) => ['UpLeg', 'Leg', 'Foot'].map((b) => x + b))];
const out = {};
for (const [name, src] of [['walk', 'walk'], ['stroll', 'walk_slouch'], ['run', 'run']]) {
  const m = M[src], q = new Int16Array(Uint8Array.from(Buffer.from(m.rot, 'base64')).buffer), h = new Int16Array(Uint8Array.from(Buffer.from(m.hips, 'base64')).buffer), nb = m.bones.length, skip = 1, rot = [], hips = []; let n = 0;
  for (let f = 0; f < m.frames - 1; f += skip, n++) {
    for (const b of FROM) { const k = (f * nb + m.bones.indexOf(b)) * 4; let r = [q[k] / 32767, q[k + 1] / 32767, q[k + 2] / 32767, q[k + 3] / 32767]; if (m.bias[b]) r = mul(r, m.bias[b]); r = [-r[0], r[1], -r[2], r[3]]; const l = Math.hypot(...r); for (const v of r) rot.push(Math.round((v / l) * 16383)); }
    hips.push(-h[f * 3], h[f * 3 + 1], -h[f * 3 + 2]);
  }
  // Neighbouring frames on the same side, so that blending goes the short way.
  for (let f = 1; f < n; f++) for (let b = 0; b < 19; b++) { const k = (f * 19 + b) * 4, p = k - 76; if (rot[k] * rot[p] + rot[k + 1] * rot[p + 1] + rot[k + 2] * rot[p + 2] + rot[k + 3] * rot[p + 3] < 0) for (let c = 0; c < 4; c++) rot[k + c] *= -1; }
  out[name] = { n, secs: m.duration, pace: m.travel?.[2] ?? 0, rot, hips }; console.log(name, n, m.travel, m.dir.RightArm, hips.slice(0, 3), Object.keys(m.bias).join());
}
writeFileSync(`${process.argv[3]}/moves.json`, JSON.stringify(out));
