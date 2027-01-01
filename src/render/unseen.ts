import { Object3D } from 'three';

/**
 * What is hidden is not worked out. Three goes through every last part of everything there is, drawn or not, and works out where it stands,
 * and a world has thousands of parts put away for later. A hidden branch is passed over here and marked, so that it is done afresh, all of it, in
 * the frame it is shown again. Whoever wants to know where a hidden part is may still call `updateWorldMatrix`, as `getWorldPosition` does.
 */
Object3D.prototype.updateMatrixWorld = function (this: Object3D, force?: boolean) {
  if (this.matrixAutoUpdate) this.updateMatrix();
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate) { if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix); }
    this.matrixWorldNeedsUpdate = false; force = true;
  }
  const l = this.children; for (let i = 0; i < l.length; i++) { const c = l[i]!; if (c.visible) c.updateMatrixWorld(force); else c.matrixWorldNeedsUpdate = true; }
};
