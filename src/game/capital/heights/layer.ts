import type { PlanetBody } from '../../../render/planet';
import type { Ctx, Layer } from '../../field';
import { letFlats } from './homes';
export function layer(body: PlanetBody, c: Ctx): Layer { letFlats(c, body); return { update() { /* soon */ }, dispose() { /* soon */ } }; }
