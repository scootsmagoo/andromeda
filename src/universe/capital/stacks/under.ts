/** The city under the city, in metres of its own: +Z is the way one came in, the old street is y 0, the line and the river are twelve metres under that. Pure. */
export const LOW = -12, SLAB = 15, TOWERWELL = { x: 0, z: 50, r: 6.6, in: 3.6, top: 18, steps: 60, a0: Math.PI / 2 + 0.35, a1: 12.79 };
export const SQUARE = { x: 0, z: 24, hx: 22, hz: 15 }, STREET = { half: 8, z0: -70, z1: 9.5 }, WALLZ = -70.5, SINK = { x: 33, z: 24, hx: 11.5, hz: 9 }, PIPE = { x: 34, z: -25, hx: 6, hz: 41, bed: -14, water: -12.75 }, HALL = { x: -4, z: -50, hx: 25.5, hz: 8, bed: -13.1 }, SHAFT = { x: -33, z: -33, hx: 4, hz: 16.5, top: -21, foot: -41 }, ALLEY = { x: -22, z: -13.5, hx: 14.5, hz: 3.5 }, BATHS = { x: -50, z: -13, r: 15, pool: 8, bed: -1.4 }, BEYOND = { x: 0, z: -91, hx: 16, hz: 20 }, INN = { x: -31, z: 25, hx: 8, hz: 6.5 }, CAR = { x: -4, z: -50, hx: 7, hz: 1.35 };
/** A step of the clock tower: how high, and the piece of ring it is. */
export const well = (i: number) => { const W = TOWERWELL, w = (W.a1 - W.a0) / W.steps; return { a0: W.a0 + i * w, a1: W.a0 + (i + 1) * w + 0.01, t: W.top * (1 - (i + 1) / (W.steps + 1)) }; };
/** New columns, which were put where the drawings said, whatever was there. */
export const PIERS: readonly (readonly [number, number, number])[] = [[-13, 15, 1.9], [12, 34, 1.9], [6.2, -18, 1.5], [-6.4, -40, 1.5], [6.4, -58, 1.5]];
/** The old street lamps, which can be lit again. */ export const LANTERNS: readonly (readonly [number, number])[] = [[-4.6, 0], [4.6, -12], [-4.6, -26], [4.6, -38], [-4.6, -54]];
