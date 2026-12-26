// Runs in the page. A bot for fights on foot, used by board.mjs and story.mjs.
export const marine = () => {
  // A passable shot: finds somebody standing, faces them, holds the trigger, and keeps moving up.
  window.marine = (g) => {
    const f = g.boarding.fight, i = g.input, w = g.walker;
    if (!f || g.mode !== 'foot') return;
    const D = g.boarding.deck, up = f.guards.filter((x) => x.state !== 'down' && x.state !== 'surrender'), eye = w.pos.clone().setY(w.pos.y + 1.6);
    const seen = up.filter((x) => D.sight(eye, x.pos.clone().setY(x.pos.y + 1.2))).sort((a, b) => a.pos.distanceTo(w.pos) - b.pos.distanceTo(w.pos))[0];
    const near = (p) => D.nodes.reduce((b, n, k) => (n.pos.distanceTo(p) < D.nodes[b].pos.distanceTo(p) ? k : b), 0);
    let to = seen?.pos ?? null, go = false;
    if (!seen && up.length) {
      const goal = near(up[0].pos), from = near(w.pos), back = new Map([[from, -1]]), q = [from];
      while (q.length && !back.has(goal)) { const n = q.shift(); for (const m of D.nodes[n].to) if (!back.has(m)) { back.set(m, n); q.push(m); } }
      const path = []; for (let n = goal; n !== undefined && n !== -1; n = back.get(n)) path.unshift(n);
      to = D.nodes[path[1] ?? path[0]].pos; go = true;
      if (w.pos.distanceTo(D.nodes[path[0]].pos) > 1 && path.length > 1 && !D.sight(eye, D.nodes[path[1]].pos.clone().setY(eye.y))) to = D.nodes[path[0]].pos;
    }
    i.fake('Mouse0', !!seen && (f.arm?.auto || g.time % 0.3 < 0.12)); i.fake('KeyW', go);
    if (to) { const d = to.clone().sub(w.pos).setY(0).normalize(); w.fwd.lerp(d, 0.35).setY(0).normalize(); w.pitch = seen ? Math.atan2(to.y + 1.15 - eye.y, to.distanceTo(w.pos)) : 0; }
  };
};
