import type { Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { properName } from '../universe/names';

/** The people of the city inside the death star: who they are, what they wear, and what they say to the one person nobody aboard interrupts. */

export type Barracks = 'citadel' | 'armada';
/** Numbers from here up are soldiers, not names on the ship's own roster. */
export const RANKS = 1e6;
const SPAN = 1e5;
export type Station = 'trooper' | 'officer' | 'tech' | 'pilot' | 'clerk';
interface Job { station: Station; titles: readonly string[]; cast: readonly number[]; cloth: Rgb; trim: Rgb; odds: Record<Barracks, number> }
const JOBS: readonly Job[] = [
  { station: 'trooper', titles: ['Trooper', 'Trooper', 'Lance Corporal', 'Sergeant'], cast: [1], cloth: [0.02, 0.02, 0.024], trim: [0.05, 0.01, 0.01], odds: { citadel: 6, armada: 3 } },
  { station: 'officer', titles: ['Captain', 'Major', 'Colonel', 'Provost'], cast: [0, 4], cloth: [0.075, 0.006, 0.008], trim: [0.12, 0.085, 0.03], odds: { citadel: 2.4, armada: 1 } },
  { station: 'tech', titles: ['Engineer', 'Gun-layer', 'Stoker', 'Rigger'], cast: [1, 3], cloth: [0.035, 0.036, 0.042], trim: [0.075, 0.076, 0.085], odds: { citadel: 1.6, armada: 4 } },
  { station: 'pilot', titles: ['Pilot', 'Flight Lieutenant', 'Wing Leader'], cast: [1, 0], cloth: [0.028, 0.03, 0.04], trim: [0.05, 0.055, 0.075], odds: { citadel: 0.6, armada: 3 } },
  { station: 'clerk', titles: ['Clerk', 'Archivist', 'Quartermaster'], cast: [0, 2], cloth: [0.04, 0.035, 0.05], trim: [0.09, 0.008, 0.008], odds: { citadel: 1, armada: 0.6 } },
];

/** Somebody who belongs in one of the halls. The same number is always the same person. */
export function enlist(place: Barracks, rng: Rng): number {
  const j = rng.weighted(JOBS.map((q, i) => [i, q.odds[place]] as const));
  return RANKS + j * SPAN + rng.int(0, SPAN - 1);
}
export const isSoldier = (id: number) => id >= RANKS;
const job = (id: number) => JOBS[Math.floor((id - RANKS) / SPAN)] ?? JOBS[0]!;
export const stationOf = (id: number): Station => job(id).station;
/** Nobody here is a child, and nobody is short. */
export function uniform(id: number): { seed: number; scale: number; cast: number; uniform: Rgb; trim: Rgb } {
  const j = job(id), h = hash32(id, 3);
  return { seed: hash32(id, 9), scale: 1 + (h % 7) * 0.01, cast: j.cast[h % j.cast.length]!, uniform: j.cloth, trim: j.trim };
}

type Lines = readonly string[];
const LINES: Record<Station, Lines> = {
  trooper: [
    'Dread Commander. Nothing to report. We made sure of it.', 'I have stood on this spot for nine hours. It is an honour, and I cannot feel my legs.', 'Point at something, Commander. We will do the rest.',
    'We practise turning left on Mondays. The whole legion. It takes until Tuesday.', 'My mother asked what I do for a living. I said catering.', 'You looked at our cohort yesterday. People are still talking about it. Quietly.',
    'The helmet has a slit this wide, Commander. We go by sound, mostly.', 'I joined to see the galaxy. I have now seen some of it twice, before and after.', 'Say the word. Any word. We have drilled for all of them.',
    'They tell us not to fear death, Commander. They did not say anything about you.', 'There are four thousand of us on parade and I am the one who has to sneeze.',
  ],
  officer: [
    'Dread Commander. The legion is ready. It has been ready since four this morning.', 'I have prepared a list of worlds in order of insolence.', 'Discipline is excellent. Two people smiled last week, and it was the same joke.',
    'Shall I have them march past again? They would not dare to mind.', 'We received a plea for mercy this morning. I have filed it with the others, under P.', 'I would never question an order, Commander. I only write down the time of it.',
    'The cells are three quarters full. I did not want to finish them without you.', 'My predecessor contradicted you once. I have a very nice office now.', 'The throne has been polished. Nobody sat in it. I asked everybody, twice.',
    'The enemy calls it an atrocity, Commander. We call it Thursday.',
  ],
  tech: [
    'Do not lean on the green shaft, Commander. Well. You may. Nobody else may.', 'She can be ready to fire again before the dust has settled. There is a lot of dust, so that is not hard.', 'Somebody asked for a railing by the shaft. We have never had a railing. Think of the view.',
    'I calibrate the great gun. If I am out by a hair, it is the wrong moon. They were very decent about it.', 'There is an exhaust port I keep writing to people about. It is only two metres wide. I am sure it is fine.', 'Eleven thousand metres of rock and steel, and the lift still sticks at the armoury.',
    'We take in the scrap from the last world and build with it. Waste not.', 'All the lamps are red, Commander, because somebody ordered four million of them. It has grown on us.',
  ],
  pilot: [
    'Take any ship you like, Commander. They are all fuelled, and nobody will ask when you are bringing it back.', 'My wing is on two minutes’ notice. We sleep in the seats.', 'I fly third from the left. It is the safest place. I have thought about it a good deal.',
    'We go out of those doors sixty at a time. It sounds like the end of the world, and quite often it is.', 'The needle is quickest. The palatine has a galley. It depends what sort of evening you had in mind.', 'Launch crews say good luck. I tell them to save it for the other side.',
    'I had a wingman who asked what we were fighting for. He flies a mop now.', 'Give us a target, Commander. The racks make people restless.',
  ],
  clerk: [
    'One world, inhabited. I need a signature here, and here for the moons.', 'I keep the register of planets, Commander. I use a pencil.', 'The black market pays its rent on time. It is the only shop here that does.', 'Complaints go in the box by the shaft. The box has no bottom. Nor has the shaft.',
    'I add up what is left afterwards. It is quick work.', 'We are short of black cloth again. Four million people, Commander, and only one colour.', 'Your correspondence is mostly begging. I have sorted it by handwriting.',
  ],
};
const PLACE: Record<Barracks, Lines> = {
  citadel: ['From the balcony you can see every one of us, Commander. We can see you as well. We sit up straighter.', 'When you stand up there and say nothing at all, that is when they march best.', 'It is a proper city, this. Streets, shops, crime. The crime is organised by us, so it runs to a timetable.'],
  armada: ['Two of every ship, Commander, in case you break one.', 'That is real space behind the red curtain. Do not worry, it only lets out what you tell it to.', 'Eighty-four fighters to a wall. I have counted them, because I have to dust them.'],
};
const HURT: Lines = ['We are taking hits, Commander. They seem to be very upset about something.', 'Shields are holding. I would tell you if they were not. I would send somebody else to tell you.'];

export function report(id: number, place: Barracks, visits: number, alert = false): { name: string; line: string } {
  const j = job(id), rng = new Rng(hash32(id, 17)), title = rng.pick(j.titles), name = properName(rng), all = [...LINES[j.station], ...PLACE[place]];
  if (alert && visits % 2 === 0) return { name: `${title} ${name}`, line: HURT[(hash32(id, visits) >>> 3) % HURT.length]! };
  return { name: `${title} ${name}`, line: all[((hash32(id, 91) >>> 4) + visits * 5) % all.length]! };
}
export const everyLine = (): string[] => [...Object.values(LINES).flat(), ...Object.values(PLACE).flat(), ...HURT];
