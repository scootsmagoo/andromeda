import type { Rgb } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import { properName } from '../universe/names';

/** The people of the city inside the death star: who they are, what they wear, and what they say to the one person nobody aboard interrupts. */

export type Barracks = 'citadel' | 'armada' | 'bridge' | 'engine' | 'hangar' | 'promenade' | 'street' | 'mess' | 'school' | 'quarters' | 'garden';
/** Numbers from here up are soldiers, not names on the ship's own roster. */
export const RANKS = 1e6;
const SPAN = 1e5;
export type Station = 'trooper' | 'officer' | 'tech' | 'pilot' | 'clerk';
/** Bodies past the crowd's own six: 6 is buttoned up to the neck, 7 is dressed to fly. Hats: 1 a peaked cap, 2 a flight helmet. */
interface Job { station: Station; titles: readonly string[]; cast: readonly number[]; cloth: Rgb; trim: Rgb; hat?: number; odds: Partial<Record<Barracks, number>>; /** Only ever found at a post of this name. */ post?: string }
const BLACK: Rgb = [0.017, 0.017, 0.021], CRIMSON: Rgb = [0.1, 0.006, 0.008], SLATE: Rgb = [0.03, 0.033, 0.042], ASH: Rgb = [0.06, 0.062, 0.07], BLOOD: Rgb = [0.24, 0.01, 0.012], BRASS: Rgb = [0.2, 0.13, 0.04], BONE: Rgb = [0.3, 0.29, 0.27];
const post = (name: string, titles: string, cloth: Rgb, trim: Rgb, hat: number | undefined = 1, cast: readonly number[] = [6], station: Station = 'officer'): Job => ({ station, titles: titles.split(', '), cast, cloth, trim, hat, odds: {}, post: name });
const JOBS: readonly Job[] = [
  { station: 'trooper', titles: ['Trooper', 'Trooper', 'Lance Corporal', 'Sergeant'], cast: [6], cloth: [0.02, 0.02, 0.024], trim: [0.05, 0.01, 0.01], odds: { citadel: 6, armada: 3, bridge: 0.6, engine: 1, hangar: 3, promenade: 3, street: 4, mess: 1, school: 1, quarters: 3, garden: 2 } },
  { station: 'officer', titles: ['Captain', 'Major', 'Colonel', 'Provost'], cast: [6, 6, 6, 4], cloth: CRIMSON, trim: BRASS, hat: 1, odds: { citadel: 2.4, armada: 1, bridge: 3, engine: 0.5, hangar: 1, promenade: 2, street: 2, mess: 1.5, school: 2, quarters: 0.8, garden: 2 } },
  { station: 'tech', titles: ['Engineer', 'Gun-layer', 'Stoker', 'Rigger'], cast: [2], cloth: ASH, trim: BLOOD, odds: { citadel: 1.6, armada: 4, bridge: 0.4, engine: 6, hangar: 2.4, promenade: 0.6, street: 1, mess: 1, school: 0.5, quarters: 0.8 } },
  { station: 'pilot', titles: ['Pilot', 'Flight Lieutenant', 'Wing Leader'], cast: [7], cloth: SLATE, trim: BLOOD, hat: 2, odds: { citadel: 0.6, armada: 3, hangar: 3, promenade: 1.6, street: 1.6, mess: 1.6, school: 1, quarters: 1 } },
  { station: 'clerk', titles: ['Clerk', 'Archivist', 'Quartermaster'], cast: [6, 2], cloth: BLACK, trim: BLOOD, odds: { citadel: 1, armada: 0.6, bridge: 0.6, engine: 0.3, hangar: 0.8, promenade: 1.6, street: 1.4, mess: 0.8, school: 1, quarters: 0.4, garden: 1.2 } },
  // One name each, and one place to be.
  post('guard', 'Bridge Guard, Sergeant of the Guard, Household Trooper', BLACK, BLOOD, 0, [6], 'trooper'),
  post('helm', 'Helmsman, Helm Lieutenant', BLACK, BLOOD), post('drives', 'Drive Lieutenant, Drive Commander', BLACK, BLOOD), post('navigation', 'Navigator', BLACK, BLOOD), post('sensors', 'Sensor Lieutenant, Watch Officer', BLACK, BLOOD),
  post('gunnery', 'Gunnery Lieutenant, Master Gunner', CRIMSON, BRASS, 2), post('greatgun', 'Master of the Great Gun, Keeper of the Great Gun', CRIMSON, BRASS), post('shields', 'Shield Lieutenant', BLACK, BLOOD),
  post('signals', 'Signals Lieutenant, Signals Officer', SLATE, BLOOD), post('flight', 'Fleet Controller, Flight Controller', SLATE, BLOOD), post('legions', 'Legion Marshal, Marshal of the Ranks', CRIMSON, BRASS), post('plot', 'Tactical Officer, Plotting Officer', BLACK, BLOOD),
  post('adjutant', 'Grand Admiral, Lord Adjutant', BONE, BLOOD, 1),
  post('gunlayer', 'Gun-layer, First Gun-layer', CRIMSON, BRASS, 2), post('stoker', 'Stoker, Acolyte of the Works', ASH, BLOOD, 0, [2], 'tech'),
  post('curator', 'Curator, Keeper of Relics', BLACK, BONE, 0, [2, 4], 'clerk'), post('cook', 'Cook, Quartermaster of the Pots', BONE, BLACK, 0, [6, 3], 'clerk'), post('surgeon', 'Surgeon, Surgeon Major', BONE, BLOOD, 0, [6], 'clerk'),
  post('instructor', 'Instructor, Professor of Conquest', CRIMSON, BRASS), post('cadet', 'Cadet, Senior Cadet', SLATE, BLOOD, 1), post('sergeant', 'Barrack Sergeant, Colour Sergeant', BLACK, BLOOD), post('offduty', 'Trooper, Lance Corporal', BLACK, BLOOD, 0),
  post('armourer', 'Armourer, Master Armourer', ASH, BLOOD, 0, [2, 3], 'tech'), post('provost', 'Provost, Provost Marshal', CRIMSON, BLACK), post('clerk', 'Clerk, Registrar', BLACK, BLOOD, 0, [6], 'clerk'),
];

/** Somebody who belongs in one of the halls. The same number is always the same person. */
export function enlist(place: Barracks, rng: Rng, post?: string): number {
  const own = post ? JOBS.findIndex((q) => q.post === post) : -1, j = own >= 0 ? own : rng.weighted(JOBS.map((q, i) => [i, q.odds[place] ?? 0] as const));
  return RANKS + j * SPAN + rng.int(0, SPAN - 1);
}
export const isSoldier = (id: number) => id >= RANKS;
const job = (id: number) => JOBS[Math.floor((id - RANKS) / SPAN)] ?? JOBS[0]!;
export const stationOf = (id: number): Station => job(id).station;
/** The post they were made for, if they were made for one. */
export const postOf = (id: number): string | undefined => job(id).post;
export const POSTS: readonly string[] = JOBS.flatMap((q) => (q.post ? [q.post] : []));
/** What those behind the counters wear aboard. */
export const KEEPING = { cloth: BLACK, trim: BLOOD, cast: 6 } as const;
/** Nobody here is a child, and nobody is short. */
export function uniform(id: number): { seed: number; scale: number; cast: number; hat: number; uniform: Rgb; trim: Rgb } {
  const j = job(id), h = hash32(id, 3);
  return { seed: hash32(id, 9), scale: 1 + (h % 7) * 0.01, cast: j.cast[h % j.cast.length]!, hat: j.hat ?? 0, uniform: j.cloth, trim: j.trim };
}

type Lines = readonly string[];
/** What each of them has to say about the one thing they do. */
const DUTY: Record<string, Lines> = {
  guard: ['Nobody comes through this door without a reason, Commander. You are the reason.', 'I am allowed to blink at the hour and the half hour.', 'Two people have tried to rush the bridge. One of them was the cleaner.'],
  helm: ['She answers the wheel in her own time, Commander. A hundred and sixty kilometres of her has to hear about it first.', 'Holding course. Holding everything, actually. I have not let go since yesterday.', 'Say where, and I will point the whole thing at it.', 'Parking is the hard part. We do not so much park as arrive.'],
  drives: ['Drives are warm, Commander. So is the floor. So is everybody on the deck below.', 'Full ahead whenever you like. I would warn the planet, but where would be the fun.', 'She drinks a small sea every hour. We bring our own seas.'],
  navigation: ['Course laid, Commander. Around the star this time.', 'I plot three ways to everywhere: the quick one, the quiet one, and the one that frightens people. You always want the third.', 'I have crossed eleven systems off the chart. In ink.'],
  sensors: ['Every ship for a light minute is on this screen, and every one of them is moving away.', 'They are scanning us, Commander. I let them. It saves explaining.', 'Small contact, bearing nobody cares. It has turned round.'],
  gunnery: ['Batteries loaded and manned. There is some competition over who gets the first one.', 'Two hundred barrels, Commander, and I know which one sticks.', 'The guns are asking after you.', 'I do not aim at people. I aim at the bit of ship they are in.'],
  greatgun: ['The great gun is yours, Commander. I only keep it hungry.', 'One key, one lever, one world. My mother thinks I work in demolition, and she is right.', 'After each shot I send a card. There is nobody to send it to, so I keep them.', 'It hums before it fires. The crew hum along. I have stopped trying to prevent it.'],
  shields: ['Shields are up. They are always up. I have not been down since they were fitted.', 'A freighter flew into us this morning. We noticed on the evening report.', 'I have closed the exhaust port with a plank, Commander. Until the grate comes.'],
  signals: ['Open channel from the surface. They are using the word "please" a great deal.', 'I have your terms ready to send. It is a short message. It is one word.', 'Somebody wishes to surrender, Commander. I have put them on hold. There is music.'],
  flight: ['Escort in formation, fighters on the rails. Say the word and the sky is full.', 'I have nine hundred pilots who want to be first out of the door. I am using a raffle.', 'All wings answer to you, Commander. I only shout at them.'],
  legions: ['Four legions sworn, fed and bored. I beg you to invade something.', 'The ranks await your orders. C on this deck is as good as a trumpet.', 'The Third wish to know whether there will be a beach this time.'],
  plot: ['Red is ours, Commander. White is theirs. It gets redder.', 'I move the little ships about, and then the big ones do it as well. It is a very satisfying table.', 'By this projection the sector is yours in nine weeks. Eight, if nobody has breakfast.'],
  adjutant: ['The bridge is yours, Dread Commander. It was yours before you came in. It merely sat up.', 'I have had the last man who said it could not be done reassigned to doing it.', 'All stations manned, all backs straight. I checked them with a ruler.', 'A small rebellion, Commander, some way off. I thought you might like one for the afternoon.'],
  gunlayer: ['I line up the beam by hand. A machine could do it, but a machine would not enjoy it.', 'If I am out by a hair it is the wrong moon. They were very decent about it.', 'Do not stand on the yellow line when she fires, Commander. Nor the white one. Nor in this room, really.'],
  stoker: ['We feed it, and it sings. Best not to learn the words.', 'It has been fed today. It is still looking at us.', 'The robes are for the heat. And for the look of it. Mostly the look of it.'],
  curator: ['Please do not touch the exhibits, Commander. What am I saying. They are all yours.', 'Each piece comes with its name, which is more than its people managed to take with them.', 'I leave the empty stands lit. It gives visitors something to think about.', 'Admission is free. Leaving is by appointment.'],
  cook: ['Black pudding, black bread, black coffee. The ship has a theme, Commander, and I am loyal to it.', 'An army marches on its stomach. This one marches on dumplings.', 'The officers want napkins now. This is how empires fall.'],
  surgeon: ['Mostly blisters, Commander. It is all the marching.', 'I saw forty this morning. Thirty-nine had locked their knees on parade.', 'I am told to have them back on their feet by evening. It does not say whose feet.'],
  instructor: ['Today is orbital bombardment. Tomorrow is table manners. They struggle with the second.', 'Question one: name a world that said no. Question two: find it on the chart. It is a trick question.', 'They will be officers in a year, Commander, or a warning in a week.'],
  cadet: ['I came top in Menace, Dread Commander. I came ninth in Geography.', 'We had to write an essay about you. I ran out of dark words and used "very".', 'I have practised the laugh. The instructor says it is coming along.'],
  sergeant: ['Beds you could bounce a moon off, Commander.', 'Lights out at ten. They cheer, and I put them out again.', 'I found a teddy bear in the third rack. It has been issued a rank.'],
  offduty: ['Off duty, Commander. I can be on duty by the time you finish the sentence.', 'Nobody told me you walked about down here. I would have shined the other boot.', 'I am writing home. I have got as far as "Dear".'],
  armourer: ['Every plate on this deck is mine, Commander. I can tell you who dented which.', 'One size of helmet, four million sizes of head. I have a mallet.', 'Black does not come off, by the way. We found that out in the baths.'],
  provost: ['Crime is down again. I arrested both of them.', 'There is no curfew, Commander. People simply prefer to be indoors when I am out.', 'Papers are in order. I ordered them.'],
  clerk: ['One planet, inhabited. Sign here, and here for the moons.', 'I do the forms for what happens afterwards. There is a box for "remarks". Nobody ever has any.', 'Your signature is on nine hundred things this week, Commander. You write beautifully when I do it.'],
};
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
  bridge: ['Quiet on the bridge, Commander. That is respect, mostly.'], engine: ['The great gun begins down here and ends somewhere else, all at once.'], hangar: ['All hands on this deck can have you off the ground in four minutes, Commander. We have a stopwatch, and a man who lost.'],
  promenade: ['Officers walk on the left. Everybody else walks quicker.'], street: ['They call it the Black Mile. It is two hundred metres. Nobody has raised it.'], mess: ['Meals are in three sittings, and all of them are in silence. It is quite restful.'],
  school: ['Nobody has ever failed the College, Commander. They are simply no longer enrolled.'], quarters: ['Two hundred to a room. You get used to the breathing.'], garden: ['There was a garden here once. It did not salute.'],
  citadel: ['From the balcony you can see every one of us, Commander. We can see you as well. We sit up straighter.', 'When you stand up there and say nothing at all, that is when they march best.', 'It is a proper city, this. Streets, shops, crime. The crime is organised by us, so it runs to a timetable.'],
  armada: ['Two of every ship, Commander, in case you break one.', 'That is real space behind the red curtain. Do not worry, it only lets out what you tell it to.', 'Eighty-four fighters to a wall. I have counted them, because I have to dust them.'],
};
const HURT: Lines = ['We are taking hits, Commander. They seem to be very upset about something.', 'Shields are holding. I would tell you if they were not. I would send somebody else to tell you.'];

export function report(id: number, place: Barracks, visits: number, alert = false): { name: string; line: string } {
  const j = job(id), rng = new Rng(hash32(id, 17)), title = rng.pick(j.titles), name = properName(rng), all = [...LINES[j.station], ...PLACE[place]], own = j.post && DUTY[j.post];
  if (own && !(alert && visits % 2)) return { name: `${title} ${name}`, line: own[((hash32(id, 91) >>> 4) + visits) % own.length]! };
  if (alert && visits % 2 === 0) return { name: `${title} ${name}`, line: HURT[(hash32(id, visits) >>> 3) % HURT.length]! };
  return { name: `${title} ${name}`, line: all[((hash32(id, 91) >>> 4) + visits * 5) % all.length]! };
}
export const everyLine = (): string[] => [...Object.values(LINES).flat(), ...Object.values(PLACE).flat(), ...Object.values(DUTY).flat(), ...HURT];
