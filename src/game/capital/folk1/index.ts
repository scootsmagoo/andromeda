import type { WardKit } from '../kit';
import commons from './commons';
import longharp from './longharp';
import songforge from './songforge';
import tidestair from './tidestair';

export default { plots: { commons, tidestair, songforge, longharp } } satisfies WardKit;
