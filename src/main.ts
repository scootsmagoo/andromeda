import * as THREE from 'three';
import { World } from './render/world';
import { starsNear } from './universe/galaxy';
import { generateSystem } from './universe/system';
(window as any).gen = generateSystem;
const q = new URLSearchParams(location.search);
document.body.style.margin = '0';
const w = new World(document.getElementById('view') as HTMLCanvasElement, (q.get('q') as any) ?? 'low');
(window as any).W = w; (window as any).T = THREE; (window as any).near = starsNear;
