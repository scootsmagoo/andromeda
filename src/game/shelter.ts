import { Vector3 } from 'three';

/**
 * What the sky is doing to people who have nothing else to do with it: whether anybody with a roof goes home to it, and how badly anybody
 * sees anybody. Set by the weather (steads/layers/weather), which puts it back; read by folk, officers and guards.
 */
export const sky = { /** Run for it. */ cover: false, /** 0 clear to 1 as thick as it gets. */ hide: 0, /** 0 to 1 of rain or snow coming down in the open. */ rain: 0, /** Metres a second of wind over the usual, system space: on the ship in the air. */ gale: new Vector3(), /** And on sails, as a share of a squall's. */ blow: 0, /** The player asked for less movement: no flashes. */ calm: false };
