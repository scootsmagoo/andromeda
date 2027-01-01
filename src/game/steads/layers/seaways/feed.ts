import { seaKm, setPortFeed } from '../../harbour/office';
import { hourAt } from '../../kit';
import { boats, buyBoat, buyPassage, hireBoat, sailings } from './api';

/** What sails, told the way a harbour office chalks it up. A passage bought there is a ticket for the next time that ship goes. */
export const openOffices = () => setPortFeed({
  ships: (c, s, b) => { const seen = new Set<string>(); return sailings(c, b, s, 12).filter((p) => !seen.has(p.ship) && !!seen.add(p.ship)).slice(0, 6).map((p) => ({ name: p.ship, sort: p.one.toLowerCase(), here: p.here, note: p.here ? `at the pier, leaves in ${soon(p.leaves)}` : `expected, leaves in ${soon(p.leaves)}` })); },
  passages: (c, s, b) => {
    const now = hourAt(b, s.dir), ports = c.steads(), day = Math.abs(b.def.day) || 1;
    return sailings(c, b, s, 8).flatMap((p) => { const to = ports.find((q) => q.id === p.toId); if (!to) return []; return [{ to, ship: p.ship, hour: (now + (p.leaves / day) * 24) % 24, km: seaKm(s, to, b.def.radius), fare: p.fare, when: `in ${soon(p.leaves)}`, off: p.paid ? 'You have that ticket already' : c.deals.p.credits < p.fare ? `The fare is ${p.fare} cr and you have ${Math.floor(c.deals.p.credits)}` : null, book: () => { const no = buyPassage(c, b, s, p.id); if (no) c.say('No ticket sold', no, true); } }]; });
  },
  boats: (c, s, b) => boats(c, b).flatMap((o) => {
    const P = c.deals.p.credits, go = (f: typeof hireBoat) => () => { const no = f(c, b, s, o.kind); if (no) c.say('No boat', no, true); };
    return o.owned ? [] : [...(o.hired ? [] : [{ label: `Hire the ${o.one.toLowerCase()}`, note: `${o.hire} cr for the day. ${o.what}`, off: P < o.hire ? `It costs ${o.hire} cr` : undefined, take: go(hireBoat) }]), { label: `Buy the ${o.one.toLowerCase()}`, note: `${o.price.toLocaleString('en')} cr`, off: P < o.price ? `It costs ${o.price.toLocaleString('en')} cr` : undefined, take: go(buyBoat) }];
  }),
});
const soon = (s: number) => s < 90 ? 'about a minute' : s < 5400 ? `${Math.round(s / 60)} minutes` : `${Math.round(s / 3600)} hours`;
