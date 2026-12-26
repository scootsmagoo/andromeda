import type { Vec3 } from '../core/math';
import { Rng, hash32 } from '../core/rng';
import type { ArmId } from './smallarms';
import { modelOf, type ShipId } from './arms';

/** People looking for a ship. Who they are and what they say; the rules are in game/hands.ts. */

export type Trade = 'engineer' | 'gunner' | 'pilot' | 'trader' | 'medic' | 'scout' | 'marine';
export const TRADE_NOTE: Record<Trade, string> = {
  engineer: '+20% hull and shield, and mends the hull in flight', gunner: '+25% ship gun damage', pilot: '+10% speed and turning', trader: 'Better prices at every port',
  medic: 'Patches you up twice as fast on foot, and nobody charges you for being thrown out', scout: 'Hears prices in the systems nearby', marine: 'Very good in a corridor',
};
/** Things that happen, and what is said about them. */
export type Moment = 'warp' | 'land' | 'dock' | 'kill' | 'hurt' | 'prize' | 'engine' | 'home';
export interface HandDef {
  id: string; name: string; trade: Trade; /** People they come from. */ faction: number; fee: number;
  look: { cast: number; scale: number; cloth: Vec3; trim: Vec3; seed: number };
  arm: ArmId; skill: number;
  /** Before they are hired. */
  pitch: string; ask: string; terms: string;
  hello: readonly string[];
  /** Told one at a time, as they get to know you. */
  past: readonly string[];
  /** On the business with the Engines: before, during, after. */
  story: readonly [string, string, string];
  says: Partial<Record<Moment, readonly string[]>>;
}
export const HANDS: readonly HandDef[] = [
  {
    id: 'bran', name: 'Bran Vell', trade: 'engineer', faction: 2, fee: 1800, look: { cast: 3, scale: 1.06, cloth: [0.26, 0.1, 0.03], trim: [0.07, 0.17, 0.16], seed: 0x101 }, arm: 'scatter', skill: 0.4,
    pitch: 'I heard your ship before I saw it. Third coupling, left side. It is not broken. It is early.', ask: 'What can you do?', terms: 'I keep things going that have every right to stop. I want a bunk, a kettle, and nobody touching my tape.',
    hello: ['She is running sweet today. Do not tell her I said so.', 'Mind the floor there. It is drying. It is not paint.', 'I moved your spanner. You did not have a spanner. You have one now.'],
    past: ['I grew up inside a dead freighter. Lovely place. My bedroom was a torpedo.', 'There were eleven of us, and one good pair of boots. We took turns being outside.', 'I built a ship once, all my own. She flew for nine seconds. Best nine seconds of my life. I have been trying to find the tenth ever since.', 'My sister was in the other seat. She walked away from it. Walked right away. She runs a flower shop now, and does not write.', 'I wrote to her. I said the android lets me touch everything. She wrote back! It says “Good”. I have put it up over the reactor.'],
    story: ['Those Engines. Nine hundred years without a service. I am not saying I admire it. I am saying I would like to see the logbook.', 'If it opens up for you, look at the bearings for me. Just look. Tell me what they are like.', 'All that work, done so well, for the wrong reason. I think about it when I tighten things.'],
    says: { warp: ['Everybody hold on to something that is not the kettle.', 'And that is why we use two bolts.'], hurt: ['That was a load-bearing noise!', 'I can fix that! Stop giving me more of that!'], kill: ['There goes a lot of good parts.'], prize: ['Oh, look at her. Who has been doing your wiring, sweetheart? A goat?'], engine: ['Nobody told me it hummed.'], land: ['Down in one piece. I will put that in the book.'] },
  },
  {
    id: 'tamsin', name: 'Tamsin Rook', trade: 'gunner', faction: 0, fee: 2200, look: { cast: 4, scale: 0.98, cloth: [0.05, 0.08, 0.2], trim: [0.7, 0.45, 0.08], seed: 0x202 }, arm: 'longrifle', skill: 0.65,
    pitch: 'I kept a lighthouse for sixteen years. Ships came in, ships went out, and I got very good at judging distance.', ask: 'And now you want to shoot things?', terms: 'I want to see where the ships went. I can also hit a teacup at four kilometres. The tea was a separate incident.',
    hello: ['All quiet. I do not trust it, but I am enjoying it.', 'I have named the guns. Do not get attached. I have.', 'Three ships to port, one asleep.'],
    past: ['A lighthouse in space is a lamp, a chair and a very long book. I read it nine times. The butler is innocent.', 'You learn people from how they fly. The ones who dip their wings to a lamp nobody is meant to be behind. I used to wave.', 'One night a ship came in with its lights off, and I did not see it until it was too late to call. It hit the rocks. There was one man aboard. I had the lamp lit. I had it lit.', 'They said that it was not my fault, and gave me a medal for the sixteen years. I left it on the chair.', 'I dipped our wings at a lighthouse yesterday, while you were busy. Somebody waved. You can hardly see it, you know. You can, though, just.'],
    story: ['Something that size and it does not have a single light on it. That is bad manners, before anything else.', 'It has been keeping a lamp too, in its way. Nobody ever relieved it.', 'Sixteen years I thought was long.'],
    says: { kill: ['One. I am counting for my own sake.', 'That is what we call a short career.'], hurt: ['Rude! I was aiming!', 'They are closer than they look. They look close.'], warp: ['I never get tired of that. I get sick of it, but not tired.'], dock: ['Look at that. They leave the lamp on for you.'], engine: ['I have a clear shot at it. I would like it noted that I do not want to take it.'] },
  },
  {
    id: 'mabry', name: 'Mabry Tull', trade: 'pilot', faction: 2, fee: 2600, look: { cast: 2, scale: 1, cloth: [0.05, 0.05, 0.055], trim: [0.5, 0.06, 0.04], seed: 0x303 }, arm: 'sidearm', skill: 0.5,
    pitch: 'You flew in like somebody who reads the instructions. I can help with that.', ask: 'Are you wanted for anything?', terms: 'Wanted is a strong word. Missed. I am missed, by several customs offices.',
    hello: ['I took the scenic route in my head. It was lovely.', 'She pulls left when she is sulking. So do I.', 'If anybody asks, I am your cousin.'],
    past: ['I ran cheese through the Assembly blockade. Not a joke. There was a cheese blockade. It was a dark year.', 'You never get caught by the fast ones. You get caught by the bored one who looks in the locker.', 'I had a partner, Lil. Best hands you ever saw. We split up over a map. She said left.', 'It was left. I have never told anybody that. Four years, and it was left.', 'I called her. I said, it was left. There was a very long pause, and then she laughed until the line dropped. I think that is going to be all right.'],
    story: ['I flew past one of those Engines once with a hold full of brandy. We did not even open it. That is how bad it was.', 'You want to go inside? Through the front? Claude, I have never been so proud of anybody.', 'All those worlds on its list, and one of them has my mother in it. So. Thank you. That is all I am going to say about that.'],
    says: { warp: ['Hold her steady. Steady. All right, now blink.', 'Fast is easy. It is stopping they pay you for.'], land: ['I give that landing a seven. I have done it upside down, that is why.', 'Nice. Nobody even spilled.'], hurt: ['Less being shot! More not being shot!'], kill: ['They zigged. Never zig.'], prize: ['Leave the engine running, did they? Amateurs. Lovely amateurs.'] },
  },
  {
    id: 'osric', name: 'Osric Penn', trade: 'trader', faction: 0, fee: 1500, look: { cast: 0, scale: 1.02, cloth: [0.2, 0.05, 0.11], trim: [0.62, 0.48, 0.12], seed: 0x404 }, arm: 'sidearm', skill: 0.2,
    pitch: 'My dear android! You are standing beside the finest auctioneer in nine systems. Formerly nine. Currently between systems.', ask: 'What happened?', terms: 'I sold a moon. It turned out to be spoken for. By the people on it. A fee, a cabin, and I shall make you obscenely comfortable.',
    hello: ['Going once! Force of habit. Good morning.', 'I had that crate valued. It is worthless. The label, however!', 'You have the look of somebody about to buy low.'],
    past: ['One learns a great deal about people by selling them things they do not need. For instance, that I am one of them.', 'My father sold ropes. Honest man, terrible salesman. “It is a rope,” he would say. That was the entire pitch.', 'The moon, since you are too polite to ask. I knew. I had a feeling, and I said “sold” over the top of it.', 'There were four hundred people on it. They were very nice about it, in the end. I send them a cheese every winter. I do not put my name on the card.', 'They sent one back. This year. A cheese! With my name on it. I have not opened it. I may never open it. It is right there on the shelf.'],
    story: ['A map with nobody on it. I have sold a few of those.', 'You will want to negotiate. Let them speak first. Whoever speaks first has already lost. I have never once managed it.', 'Best deal ever struck, and there was no commission. I find that I do not mind. I shall lie down until it passes.'],
    says: { dock: ['Ah! A port! Smell that! No, do not smell that.', 'Let me do the talking. You do the looming.'], prize: ['One careful owner! Several careless ones!'], land: ['Fresh air. How much do they want for it?'], warp: ['I do wish it would do that without me in it.'], hurt: ['We are losing value!'] },
  },
  {
    id: 'quill', name: 'Sister Quill', trade: 'medic', faction: 3, fee: 2000, look: { cast: 5, scale: 1.02, cloth: [0.42, 0.4, 0.46], trim: [0.55, 0.08, 0.1], seed: 0x505 }, arm: 'arc', skill: 0.55,
    pitch: 'You are favouring your left knee, cousin. You do not have a left knee. You have an actuator. It is unhappy.', ask: 'You are a doctor?', terms: 'I was four doctors. We argued. Now I am one, and I argue less, and I miss it. I would like some company.',
    hello: ['Lift your arm. Good. Now the other one. I was only checking that you would.', 'I have alphabetised the bandages. There is one bandage.', 'You ran hot last night. Were you dreaming?'],
    past: ['There were four of us in here. Surgeon, Nurse, Anaesthetist and Gary.', 'We were very good. We could disagree about a patient in under a millisecond, and still be kind about it by the end.', 'There was a fire on a hospital ship. Three of us stayed on the ward to hold the doors. I was the one who was outside, fetching blankets.', 'It is very quiet, being one. I kept their chairs. Then I remembered that we did not have chairs.', 'Last night I heard somebody disagree with me. Quite softly. I think it was Gary. I have never been so happy to be wrong.'],
    story: ['We sing about the Engines, in the Choir. It is not a song for the living. I leave it out.', 'So you were theirs. The one who said it was not sure. In medicine that is the only honest thing to say, and nobody ever thanks you.', 'You gave it a second opinion. That is all it needed. It is all most people need.'],
    says: { hurt: ['Everybody count your limbs, please. Out loud.', 'That was the ship and not you. I will take it.'], kill: ['I would have liked to ask them to stop. I always would.'], land: ['Drink something. Not you, Claude. I say it to everybody.'], warp: ['Breathe out. The ones who breathe can skip it.'], engine: ['Oh. It is singing flat.'] },
  },
  {
    id: 'juniper', name: 'Juniper Ash', trade: 'scout', faction: 4, fee: 1200, look: { cast: 1, scale: 0.94, cloth: [0.09, 0.2, 0.07], trim: [0.6, 0.5, 0.3], seed: 0x606 }, arm: 'carbine', skill: 0.45,
    pitch: 'Do you have a window that gets the sun? It is not for me. It is for Harold.', ask: 'Who is Harold?', terms: 'Harold is a fern. We are a pair. I find things, he sits near them. I can hear what they are paying for turnips three systems away, if I hold still.',
    hello: ['Harold has a new leaf! I am not crying. It is pollen.', 'I talked to the ship. She says hello. She says it in a rattle.', 'Smell this. Now smell this. They are the same leaf!'],
    past: ['I am the first person in my House to leave the garden. They gave me a trowel and a very long hug.', 'We are all named after what we were planted beside. I had an aunt called Drainpipe.', 'There was a world we were growing, my whole House, four hundred years of it. It had just got its first birds.', 'Then one of the Quiet Engines stopped over it. We had eleven hours. You cannot carry a forest. I carried what I could reach. I could reach Harold.', 'I found a place, Claude. When we landed. Wet, and warm, and nobody using it. I put one of his fronds in the ground. I did not say anything to him about it. I think he knows.'],
    story: ['You do not have to fight it because of us. But if you were going to anyway, I would like to be there.', 'I thought that I would hate it. Then you said it had a list. Harold is on a list like that somewhere. “Item, a fern.”', 'Harold says thank you. Harold does not say much. So.'],
    says: { land: ['Can I get out first? Can I? I will be quick!', 'Oh, it is a good one. Look at the dirt!'], warp: ['Close your leaves, Harold.'], dock: ['Everybody here needs a plant.'], engine: ['That is it. That is the one, or it is one like it. I am all right. I am just going to stand near you.'], hurt: ['Harold did not like that!'] },
  },
  {
    id: 'pike', name: 'Corporal Pike', trade: 'marine', faction: 1, fee: 3000, look: { cast: 1, scale: 1.08, cloth: [0.035, 0.07, 0.13], trim: [0.65, 0.7, 0.75], seed: 0x707 }, arm: 'carbine', skill: 0.85,
    pitch: 'Corporal Pike, Assembly Marines, resigned. I have the form. I have all three copies of the form.', ask: 'Why did you resign?', terms: 'They ordered me to stop saving people from the wrong department. I will go through a door first. I ask that it be a good door.',
    hello: ['Ship secure. I checked it. Then I checked who checked it. It was me.', 'Permission to stand easy? I will stand easy when you give it. Any time.', 'I have made the beds. All the beds.'],
    past: ['Eighteen years. I can fold a shirt into a shape that frightens officers.', 'The rule was that you save your own department first. It is a good rule. It is very clear.', 'There was a school shuttle, adrift, eleven minutes of air. It was registered to Parks and Recreation.', 'I filled in the form first. It took four minutes. I still did it, you see. I filled in the form first. They were all right. Four minutes, though.', 'One of them has joined up. She wrote to ask me for advice. I told her to go first, and to do the form after. It is the best order I ever gave.'],
    story: ['An enemy that size, and it has never once hurried. I do not like an enemy who is sure.', 'It had an order with a word missing. I have followed orders like that. I have followed worse.', 'I would like you to know that I would have gone in with you. I was standing at the door the whole time.'],
    says: { prize: ['Deck clear. Nobody touch the crockery, it is evidence. It is ours. It is our evidence.'], kill: ['Confirmed. I will do the paperwork. There is no paperwork. I miss it.'], dock: ['Try to look official. No, less.'], hurt: ['Taking fire! Noted! Objection noted!'], land: ['I will do a perimeter. It is a big planet. I will do some of a perimeter.'] },
  },
  {
    id: 'door', name: 'Door', trade: 'marine', faction: 2, fee: 2400, look: { cast: 5, scale: 1.3, cloth: [0.2, 0.17, 0.05], trim: [0.55, 0.32, 0.02], seed: 0x808 }, arm: 'scatter', skill: 0.7,
    pitch: 'I am Door. I was a door. Somebody in Rustwake needed a robot and had a door.', ask: 'What did you do as a door?', terms: 'I opened. I closed. I was extremely good. Now I would like to see what is on the other side of things.',
    hello: ['Hello. I am standing beside the door. We are not speaking.', 'Somebody left it open. I have closed it. I did not make a scene.', 'I have been thinking about hinges.'],
    past: ['For sixty years I was between a kitchen and a corridor. I know a great deal about soup, and a great deal about secrets.', 'People say goodbye at doors. They do not see the door. I had about nine thousand goodbyes. I kept them.', 'One day there was a fire. I was a fire door. It is the one thing I was for. I closed.', 'There was a cook on the wrong side. He banged on me. I was a fire door. If I opened, it would be everyone. I did not open. He stopped banging, and sat down against me, and he sang. I was there the whole time. He was not alone.', 'I told this to Quill, or I told it to you, I forget. I said, I only know how to be a door. You said to come through, then. Nobody has ever said that to me.'],
    story: ['It has a door, you say. I would like to meet it.', 'It closed because it was told to. Nobody came back and told it to open. I know something about that.', 'You opened it. That is the best thing you can do to a door.'],
    says: { prize: ['I spoke to the airlock. She is with us now.', 'Come in, everyone. I have always wanted to say that.'], dock: ['Look at the size of that one. I am not jealous.'], hurt: ['I am holding. I am good at holding.'], kill: ['Closed.'], land: ['I will go first. If there is a door, I will introduce you.'] },
  },
  {
    id: 'kevin', name: 'Kevin', trade: 'marine', faction: -1, fee: 200, look: { cast: 1, scale: 0.97, cloth: [0.13, 0.12, 0.1], trim: [0.2, 0.22, 0.05], seed: 0x909 }, arm: 'sidearm', skill: 0.3,
    pitch: 'Hello. You boarded my ship. It is all right! I was in the cupboard. I am Kevin.', ask: 'The Kevin?', terms: 'Everybody shouts my name, and then there is shooting. I thought, what if I stood on the other side of the shouting? I am very cheap. I have my own cupboard.',
    hello: ['Is this a drill?', 'I pressed the button that said not to. Nothing happened. I pressed it again to be sure.', 'I made tea. I do not know where I made it, but I made it.'],
    past: ['I have worked on fourteen pirate ships. You have shot at six of them. It is a small galaxy!', 'I am not a very good pirate. I once helped a lady carry her own things back to her cabin.', 'My mum thinks I am in insurance. I sort of am, if you think about it. I am a thing that happens to people.', 'They always say “They got Kevin!” and nobody ever comes back to look. I just sort of get up, afterwards. When it is quiet. And I find another ship.', 'You came back to look. In that last one. I was only lying down, but you came back and looked. I have told my mum about you.'],
    story: ['I do not think I should be the one to press anything in there.', 'What if it is just lonely? I get like that. I do not burn down planets, but I do get a bit funny about soup.', 'My mum is on that list! Was. She is on the nice list now. I told her it was a sort of insurance.'],
    says: { prize: ['Oh! I know this ship! I left a jumper here!', 'Hello everyone! It is Kevin! I am with them now!'], hurt: ['This is not a drill, is it?'], kill: ['I think I worked for them.'], warp: ['I had my eyes open that time. I will not do that again.'], dock: ['Can I press the button? Please? Oh. It is a door button.'], land: ['I am going to touch the ground! I am touching it!'] },
  },
];
export const HAND = Object.fromEntries(HANDS.map((h) => [h.id, h])) as Record<string, HandDef>;

/** Bunks for hired crew. A fighter has one, if they do not mind the shelf. */
export const bunks = (id: ShipId) => { const m = modelOf(id); return id === 'wayfarer' ? 3 : m.crew < 2 ? 1 : Math.max(1, Math.min(6, Math.round(m.crew * 0.7) + 1)); };
/** Who has come along to a port today. Faces change every half hour of play. */
export function seekers(port: { seed: number; faction: number }, clock: number, taken: readonly string[], famous: boolean): HandDef[] {
  const e = Math.floor(clock / 1800), rng = new Rng(hash32(port.seed, e, 0x4a2d));
  let left = HANDS.filter((h) => !taken.includes(h.id) && (h.id !== 'kevin' || famous));
  const out: HandDef[] = [];
  for (let n = rng.chance(0.6) ? 2 : 1; n > 0 && left.length; n--) {
    const h = rng.weighted(left.map((q) => [q, q.id === 'kevin' ? 6 : q.faction === port.faction ? 5 : 1] as const));
    out.push(h);
    left = left.filter((q) => q !== h);
  }
  return out;
}
