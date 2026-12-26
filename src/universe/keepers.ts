/** Whoever stands behind a counter, and what they are there for. */
export type KeeperRole = 'market' | 'work' | 'hunt' | 'yard' | 'arms' | 'groups';
export const KEEPER_LABEL: Record<KeeperRole, { shop: string; job: string }> = {
  market: { shop: 'Market', job: 'Trader' },
  work: { shop: 'Freight office', job: 'Freight agent' },
  hunt: { shop: 'Bounty office', job: 'Bounty clerk' },
  yard: { shop: 'Shipyard', job: 'Shipwright' },
  arms: { shop: 'Armourer', job: 'Armourer' },
  groups: { shop: 'Guild hall', job: 'Recruiter' },
};
/** Where one stands, in the axes of whatever they stand on. */
export interface Post<V> { role: KeeperRole; /** Feet of the keeper. */ pos: V; /** The way they look: at the customer. */ face: V; /** Where a customer stands. */ front: V }
