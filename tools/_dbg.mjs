import { play } from './lib/play.mjs';
import { camp, use0 } from './strange-gifts.mjs';
export default async (page, shot, base) => { const kit = await play(page, shot, base), { go, look } = kit; await page.evaluate(use0); await camp(go);
 await go('x', async () => { const m = foe(); stand(m.clone().addScaledVector(level(G.walker.pos.clone().sub(m), m), 15), level(m.clone().sub(G.walker.pos), m)); face(foe()); await run(1); const W=G.walker,g=G.gifts,on=W.on, cam=on.toLocal(g.h.cam,new V()), dir=new V(0,0,-1).applyQuaternion(g.h.look).applyQuaternion(on.quat.clone().invert()); const to=foe().sub(cam).normalize(); const real=new V(0,0,-1).applyQuaternion(G.world.camera.quaternion).applyQuaternion(on.quat.clone().invert()); 
  const o=[F(to.dot(dir)), F(to.dot(real)), F(cam.distanceTo(W.pos)), g.h.look===G.camQuat, g.h.cam===G.camPos]; await use('orchard'); for(let k=0;k<20;k++){ await run(0.1); const p=[...g.props].filter(q=>q.solid.visible)[0]; if(p){ const l=on.toLocal(p.solid.position.clone().add(G.camPos),new V()); o.push([p.constructor.name, F(l.distanceTo(W.pos),1), F(l.clone().sub(cam).normalize().dot(dir)), F(on.height(l)-on.floor(l),1)]); } } return o; });
};
