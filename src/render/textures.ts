import * as THREE from 'three';
import { GRAIN, VOLUME, detailPixels, volumePixels } from './pixels';

/** Ground and water detail: R height, GB slope, A pebbles. Tiles seamlessly. */
export function detailTexture(data = detailPixels()): THREE.DataTexture {
  const t = new THREE.DataTexture(data, GRAIN, GRAIN, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Volume noise for clouds and galactic dust: R billowy shape, G fine erosion, B and A smooth fields. */
export function volumeTexture(data = volumePixels()): THREE.Data3DTexture {
  const t = new THREE.Data3DTexture(data, VOLUME, VOLUME, VOLUME);
  t.format = THREE.RGBAFormat;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

export interface SharedTextures { detail: THREE.DataTexture; volume: THREE.Data3DTexture }
