import type { WardKit } from '../kit';
import { Archive, Bend, Canal, Crook, Tower } from './streets';

/** Old Crook Street: five blocks that were never straightened. */
const kit: WardKit = { plots: {
  crookstreet: (s, b, c) => new Crook(s, b, c, 'crookstreet').begin(), teahouse: (s, b, c) => new Canal(s, b, c, 'teahouse').begin(), archive: (s, b, c) => new Archive(s, b, c, 'archive').begin(), belltower: (s, b, c) => new Tower(s, b, c, 'belltower').begin(), bend: (s, b, c) => new Bend(s, b, c, 'bend').begin(),
} };
export default kit;
