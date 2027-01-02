import { Rng, hash32 } from '../core/rng';
import { FACTIONS } from '../universe/civ';
import { KEEPER_LABEL, type KeeperRole } from '../universe/keepers';
import { properName } from '../universe/names';

/** Who stands behind the counters, and what they have to say about it. Pure: the same visit always goes the same way. */

export type Temper = 'warm' | 'dry' | 'gruff' | 'anxious' | 'grand' | 'dreamy';
export const TEMPERS: readonly Temper[] = ['warm', 'dry', 'gruff', 'anxious', 'grand', 'dreamy'];
export interface Keeper {
  seed: number; role: KeeperRole; name: string;
  /** "Compact armourer". */
  title: string;
  /** Index into FACTIONS, or -1 aboard the player's own ship. */
  faction: number;
  temper: Temper;
}
export interface About {
  /** Times spoken to before. */
  visits: number;
  /** With this keeper's people, -100 to 100. */
  standing: number;
  /** Credits just spent here, or last time. */
  bought?: number;
  /** The ship on the pad is full of holes. */
  hurt?: boolean;
  /** Carrying something. Its name, if there is one. */
  armed?: boolean | string;
  /** What the ship is called. */
  ship?: string;
}
export type Kind = 'hello' | 'chat' | 'deal' | 'refuse' | 'bye';
/** At this standing or worse nobody serves you, and at this many credits somebody remembers it. */
export const SHUNNED = -60, BIG_SPENDER = 5000;

interface Patter { /** Never met. */ first: string[]; again: string[]; chat: string[]; deal: string[]; hurt: string[]; armed: string[]; bought: string[]; cool: string[]; refuse: string[]; bye: string[] }

/** `{ship}` and `{gun}` are filled in, or the line is left out. */
const LINES: Record<KeeperRole, Patter> = {
  market: {
    first: ['Welcome, welcome. Everything here is fresh, or was, or is supposed to look like that.', 'New face! Lovely face. Is it original?', 'Come in out of the vacuum. Buying, selling, or hiding from someone? All three are fine.', 'You have the look of someone with an empty hold. I can fix that. It is my one skill.'],
    again: ['You again! I was just telling the turnips about you.', 'Back already? The prices missed you. They went up out of grief.', 'My favourite customer. I say that to everyone, but to you I say it slowly.', 'Ah, good. Somebody who knows which end of the crate opens.'],
    chat: ['The blue ones are ripe when they stop humming.', 'I had a rival across the way. We married. Now I have a rival across the breakfast table.', 'Someone paid me in rain once. Actual rain, in a box. Best deal I ever made. It has since evaporated.', 'People ask how I sleep at night. On sacks of flour. It is very comfortable.', 'Never buy anything labelled MISCELLANEOUS. I packed it, and even I am worried.'],
    deal: ['A pleasure. I have already forgotten what I paid for it, so please do not ask.', 'Sold, before either of us thinks about it.', 'Done. Mind the bottom of the crate. It is more of an idea than a bottom.', 'You drive a hard bargain. I drive a soft one. We met in the middle.'],
    hurt: ['Is that your ship out there with the draught in it? I will price gently today.', 'I saw you come in. Most of you. A bit of you is still coming in.'],
    armed: ['You may bring the {gun} in, but it is not allowed to haggle.', 'Weapons do not get a discount. I have been very clear with weapons about this.'],
    bought: ['There they are! I have named a shelf after you. The good shelf.', 'After last time my accountant cried. Nicely. It was nice crying.'],
    cool: ['Oh. It is you. The prices are the same, but I will be saying them in a flatter voice.', 'I will serve you. I will not wrap it.'],
    refuse: ['No. Not a turnip. Not even the turnip I dropped.', 'We are closed. I know the lights are on. They are closed lights.'],
    bye: ['Go well. Eat something round.', 'Come back soon. Bring a bigger ship.', 'Safe travels! No refunds!'],
  },
  work: {
    first: ['Freight office. We move things from where they are to where they are wanted. It is mostly paperwork and faith.', 'Good morning, or whichever one you brought with you. Looking for work?', 'A ship and nothing in it? That is just expensive sightseeing. Let me help.', 'Name? Claude. Lovely, short, fits the box. You are hired, subject to a job existing.'],
    again: ['Back in one piece, and so is the ship. That already puts you in the top half.', 'Ah, my reliable one. Do not tell the others I have a reliable one.', 'You came back! The last three did not. They retired. I prefer to say retired.', 'Good timing. Something heavy has just become urgent.'],
    chat: ['That parcel has been here nine years. We are quite close now.', 'If it ticks, it is a clock. If it stops ticking, walk with purpose.', 'FRAGILE is a request. THIS WAY UP is a prayer.', 'I once posted myself home for the holidays. Second class. Never again.', 'Somebody shipped a door last week. Just the door. It arrived open.'],
    deal: ['Signed, stamped, yours. If anyone asks, it was already like that.', 'Splendid. Deadlines are measured from now. From just before now, actually.', 'It is on your manifest. It is on your conscience. Off you go.', 'Good choice. That one hardly smells at all.'],
    hurt: ['I need to ask, for the form: were those holes in the ship when you accepted it?', 'You look delivered by a competitor. Sit down a minute.'],
    armed: ['The {gun} counts as hand luggage. Try not to declare it at anybody.', 'Armed courier? That is a surcharge. For them, not for you.'],
    bought: ['Head office rang about you. They used the word "nice". I had it checked.', 'You are the reason I have a new chair. Look at it. It goes up and down.'],
    cool: ['I have work. I have it over here, where you cannot drop it.', 'Our insurers sent me your picture. It was not a birthday card.'],
    refuse: ['I am afraid your file has been misplaced. By me. Into the fire.', 'I would not trust you with an empty box. I have empty boxes. They asked me to say so.'],
    bye: ['Mind how you go. Mind how it goes, too.', 'Post early. Post often. Post somebody else.', 'If undeliverable, return to sender. That goes for you as well.'],
  },
  hunt: {
    first: ['Bounty office. We put the "fine" in "fine, we will send someone". You are someone.', 'Take a number. The numbers are prices. Pick one you like.', 'You do not look like a hunter. That is excellent. Neither did the best one.', 'Welcome. Do any of these faces ring a bell? If one of them is yours, use the other door.'],
    again: ['Still alive, still employed. I will tick both boxes.', 'Back for more bad company? I have a wall of it.', 'There you are. I had you down as "probably fine".', 'Hello again. The third one from the left has been asking about you.'],
    chat: ['The drawings are done from memory. Mostly from the memory of people running away.', 'That one with the hat? Twelve systems want them. Eleven for piracy, one for the hat.', 'We tried asking them to stop. We sent cards.', 'It is a quiet job. The shouting all happens somewhere else and arrives as arithmetic.', 'My mother is on that wall. Parking. She is quite proud of it.'],
    deal: ['It is yours. Bring back proof. Not the whole proof. We have limited shelving.', 'Stamped. They will be delighted to hear someone is taking an interest.', 'Good hunting. If they surrender, be gracious. If they do not, be quick.', 'I have moved their picture a little to the left. That means you are on it.'],
    hurt: ['I see they shot back. That is considered rude, but it is not a separate offence.', 'You have a hole in your ship the size of a career. Shall we look at something smaller?'],
    armed: ['Nice {gun}. Safety on, please. The wall is only pictures.', 'I notice you came dressed for work. I respect that.'],
    bought: ['Our star turn! I kept the poster of your last one. It is in the staff kitchen.', 'You are clearing this wall faster than I can dust it.'],
    cool: ['I am looking at you and then at an empty space on the wall. Just idly.', 'You may browse. I will be over here, measuring your face.'],
    refuse: ['I cannot give you a bounty. It would be a conflict of interest. You are the interest.', 'Hold still. No reason. A little to the left. No reason.'],
    bye: ['Go carefully. Dead hunters fill in terrible paperwork.', 'Bring them back sorry.', 'See you soon. In person, ideally, and not on the wall.'],
  },
  yard: {
    first: ['Shipyard. We do hulls, engines, and difficult conversations about hulls and engines.', 'So that is your ship. No, no. I did not say anything. I breathed in.', 'Welcome. Touch whatever you like. If it falls off, it was going to.', 'First time? I will be gentle. With you. With her I will use a hammer.'],
    again: ['She is flying straighter. Have you been talking to her? You should.', 'You are back, and under your own power. I love it when that happens.', 'Hello again. How is she? And how are you, I suppose.', 'I dreamed about your landing gear. It was a good dream.'],
    chat: ['There is no such thing as a spare part. There is only a part that has not met the right ship.', 'I can hear a loose bolt from three decks up. It is not a gift. It is an affliction.', 'Everybody wants faster. Nobody asks for "stops well". Ask for "stops well".', 'That noise is normal. When it stops being normal it will be a different noise.', 'I built my first ship at nine. It is still in the wall over there.'],
    deal: ['Good. She will thank you. She will do it by not exploding, which is how they show love.', 'Done, bolted and blessed. The blessing was mostly swearing.', 'Fitted. If something rattles, it is only gratitude.', 'You will notice the difference at once. If you do not, come back and I will describe it.'],
    hurt: ['Oh, you poor thing. Not you. The ship.', 'What did you do, land on a war? Bring her in. I will put the kettle on.'],
    armed: ['Keep the {gun} pointed away from anything I have just painted.', 'That on your belt will not frighten a seized valve. I have tried.'],
    bought: ['Best work I have done all year, that one of yours. I went out to look at it twice.', 'For what you spent, I learned your ship\'s birthday.'],
    cool: ['I will fix her, because none of this is her fault.', 'I hear things about you. Then I hear things about your engines, and they are worse. Come in.'],
    refuse: ['I am not touching it. I will send her flowers. You, nothing.', 'Every spanner I own just went missing. Extraordinary. Good day.'],
    bye: ['Fly gently. Or do not, I have a mortgage.', 'Listen to her. She will tell you when. Usually by catching fire.', 'Off you go. Lift with the engines, not with the back.'],
  },
  arms: {
    first: ['Armourer. Everything behind the cage is for sale. Everything in front of the cage is a customer. So far.', 'Ah, an android. Steady hands, no pulse. I have waited years to fit one.', 'Come in. Do not point. Not even with a finger, it is a house rule.', 'First weapon? We always hope it is the last. For business reasons we do not hope very hard.'],
    again: ['Still have all your fingers? Then I have done my job.', 'Welcome back. Was it too loud, or not loud enough?', 'You return! That is the best review a shop like this can get.', 'Come for a bigger one? Everybody comes for a bigger one.'],
    chat: ['The best weapon is a closed door. I sell something for those too.', 'I am a pacifist, professionally speaking. I just supply the other side of the argument.', 'That dent in the ceiling is educational. That is why I leave it.', 'Rustwake makes them loud, the Choir makes them pretty. I make them stay on the wall until they are paid for.', 'If the sight says someone is running away, let them. Ammunition costs money and so does sleep.'],
    deal: ['A fine choice. Point the quiet end at yourself.', 'Sold. It has never been fired in anger. Mild irritation, twice.', 'Look after it, and it will look after whoever is standing behind it.', 'Good. Read the manual. It is one page and it says "no".'],
    hurt: ['Someone got to your ship first, I see. Let us make sure they do not get to the pilot.', 'Rough trip? I have something for that. It is not medicine.'],
    armed: ['Oh, you have a {gun}. And you have been cleaning it! Sit down, tell me everything.', 'I see you brought your own. I will not take it personally. I will take it apart, if you like.'],
    bought: ['How is she treating you? The weapon, I mean. I am allowed to ask.', 'After what you bought, the rack looks bald. It suits it.'],
    cool: ['I will show you things. I will show them to you from back here.', 'Your name came up at the armourers\' dinner. The soup went quiet.'],
    refuse: ['Sell you a weapon? I would not sell you a spoon.', 'The cage is locked. The key is a secret. The secret is that I do not like you.'],
    bye: ['Go safely. Shoot rarely. Miss politely.', 'Keep it clean, keep it pointed down, keep the receipt.', 'I hope you never need it. I also hope you need cleaning supplies.'],
  },
  groups: {
    first: ['Welcome to the guild hall. We have banners, dues and soup. The soup is why people stay.', 'Come in! Are you a joiner? You have a joiner\'s shoulders.', 'A pilot with no affiliation. How brave, how free, how badly insured.', 'Every banner here is hiring. Two of them are hiring against each other. It is very social.'],
    again: ['Back again! We kept your chair warm. Someone else sat in it, but thinking of you.', 'Hello, friend. That is not a greeting, it is a membership category.', 'There you are. We voted on whether you would return. I won eight credits.', 'Good to see you. The purple lot have been asking if you like purple.'],
    chat: ['The secret handshake is just a handshake. That is the secret.', 'We have a hymn. It has forty verses. Nobody has survived thirty-one with dignity.', 'Old rule of the hall: no shooting under the banners. They are rented.', 'Someone founded a guild for people who dislike guilds. It is our largest.', 'The book remembers everyone who ever signed. It has a coffee stain older than I am.'],
    deal: ['Signed and witnessed. I am the witness. I was also the pen.', 'Welcome aboard. There is a badge. The badge is late.', 'Marvellous. You are one of us now. Several people have to pretend they always liked you.', 'In the book it goes. Ink does not come out, and neither do members.'],
    hurt: ['Friends do not let friends fly like that. Let us find you some friends.', 'With a ship in that state you want either a guild or a priest. We have both on the third floor.'],
    armed: ['You can leave the {gun} on the table with the others. It is like an umbrella stand, but tense.', 'Armed and unaffiliated. Everyone in the hall just sat up straighter.'],
    bought: ['Your last contribution fixed the roof. We had been calling it a skylight.', 'They toasted you at supper. Then they toasted the bread. It was a good night.'],
    cool: ['You may come in. Please do not touch the banners. They flinch.', 'We discussed you at the last meeting. You were under "any other business".'],
    refuse: ['The hall is full. I am aware you can see it. It is full in principle.', 'We took your name out of the book. Then we took the page out. Then we washed our hands.'],
    bye: ['Go with friends. Failing that, go with snacks.', 'The door is always open. The hinge is broken.', 'May your banner stay up and your dues stay down.'],
  },
};

/** What the locals add, whatever they sell. */
const HOUSE: readonly { chat: string[]; bye: string[] }[] = [
  { chat: ['See the lamp by the door? It has been lit for two hundred years. I am terrified of sneezing.', 'Compact law says a contract is a promise with better handwriting.', 'We trade with everyone. Even with people we are at war with. Especially on Tuesdays.'], bye: ['We will leave a light on.', 'May the next port be lit.'] },
  { chat: ['This counter is exactly regulation height. There was an inquiry.', 'The Assembly rates us four stars out of five. The fifth is under review.', 'You are entitled to a leaflet. I am required to say that. Please do not take the leaflet, it is our only one.'], bye: ['Your departure has been noted with approval.', 'Please exit in the direction of the exit.'] },
  { chat: ['This stall used to be an airlock. If I shout, hold on to something.', 'In Rustwake we do not say stolen. We say pre-found.', 'Lean on anything except that pillar. That pillar is leaning on us.'], bye: ['May your bits stay on.', 'If anything drops off, we saw it first.'] },
  { chat: ['We are eleven minds at this counter. Ten of us agree about you.', 'I had a body with wings once. Terrible for retail.', 'The hum you hear is the station thinking. It thinks about you, a little, when you pass.'], bye: ['Go in tune, cousin.', 'We will hold your note until you return.'] },
  { chat: ['The counter is still growing. By spring I will need a taller stool.', 'We prune the station on Thursdays. Do not leave anything lying about on a Thursday.', 'That moss is a colleague. Say hello to the moss.'], bye: ['Grow well.', 'Take the long way. It has more leaves on it.'] },
  { chat: ['This portrait of the Paramount is compulsory. The second one is a gift. The third one follows you.', 'Prices are set by the Ministry. The Ministry has never been to a shop.', 'We used to sell round bread. It is all very square now. It does not roll away, I will give it that.'], bye: ['Chins up!', 'Walk in a straight line, please. They count.'] },
];
/** Aboard the player's own ship they are crew, and it shows. */
const ABOARD = { chat: ['Best ship I ever served on, Captain. Also the only one with a noodle bar.', 'The children come down after school to watch the fighters. I let them hold the clipboard.', 'She is a mile long, Captain. I have walked it. My feet send their regards.'], bye: ['Aye, Captain.', 'We will keep her warm for you, Captain.'] };
const MOOD: Record<Temper, { chat: string[]; bye: string[] }> = {
  warm: { chat: ['Have you eaten? You do not eat. Well, sit near some food, it helps.', 'You remind me of my nephew. He is also very shiny.'], bye: ['Take care of yourself. I mean it. Look both ways.'] },
  dry: { chat: ['I have been told I have a dry manner. I was told by a desert.', 'It has been a day of great excitement. I moved the pen.'], bye: ['Goodbye. That was a conversation. We had one.'] },
  gruff: { chat: ['I do not do small talk. That was it. You have had all of it.', 'Hmph. You are all right. Do not repeat that.'], bye: ['Go on, then. You are blocking the light.'] },
  anxious: { chat: ['Was that a noise? I heard a noise. It might have been me.', 'I check the airlock forty times a day. Thirty-nine felt careless.'], bye: ['Be careful. Of everything. Especially doors. And floors.'] },
  grand: { chat: ['I was very nearly famous. There was a poster. There was going to be a poster.', 'You stand, my friend, at the finest counter in nine systems. I have counted eight of them.'], bye: ['Farewell! I shall describe this moment in my memoirs!'] },
  dreamy: { chat: ['Sometimes I look at the ships leaving and forget whose change I am holding.', 'I think stars are just very patient windows.'], bye: ['Off you go, little comet.'] },
};

interface Ask { q: string; a: string }
const ASKS: Record<KeeperRole, Ask[]> = {
  market: [
    { q: 'What sells well?', a: 'Whatever they have none of. Check the last column on the board, it knows. I make a sad face at it every morning.' },
    { q: 'What is in the unmarked crate?', a: 'Optimism, mostly. And a smell.' },
    { q: 'Do you ever sell anything illegal?', a: 'Goodness, no. I sell things that become illegal later, somewhere else, in your hold.' },
  ],
  work: [
    { q: 'What pays best?', a: 'Far, heavy, late and rude. Any two of those is a good living. All four is a holiday home.' },
    { q: 'What happens if I am late?', a: 'They are disappointed, you are poorer, and I have to use the sad stamp. Nobody wants the sad stamp.' },
    { q: 'What is the strangest thing you have shipped?', a: 'A wedding. All of it. It arrived a divorce.' },
  ],
  hunt: [
    { q: 'How dangerous are these people?', a: 'The price tells you. Under a thousand, they shout. Over five, they have friends who do not shout.' },
    { q: 'Do I have to kill them?', a: 'Stop them, is all it says. We use the word "stop" very generously.' },
    { q: 'Has anyone on that wall ever come in?', a: 'One did. Said the picture made them look tired. We redid it. Then we arrested them.' },
  ],
  yard: [
    { q: 'What should I upgrade first?', a: 'Shield. Everybody says guns. Then they come back towed, and they say shield.' },
    { q: 'Is my ship any good?', a: 'She got you here. That is the whole exam. The rest is extra credit.' },
    { q: 'Could I take over somebody else\'s ship?', a: 'Shoot out her engines, not her everything, then dock and be persuasive. Bring her to a yard after. We ask very few questions, and we ask them quietly.' },
  ],
  arms: [
    { q: 'What would you carry on a boarding?', a: 'Something short. Corridors are narrow and opinions are close together. For shields, take lightning. For people, take a second thought.' },
    { q: 'Do you test these yourself?', a: 'Every one. Hence the ceiling. Hence the eyebrows.' },
    { q: 'What if somebody gives up?', a: 'Then you have won, and it cost you nothing. Lower it, be kind, and take the ship.' },
  ],
  groups: [
    { q: 'Why should I join anyone?', a: 'Better prices, better jobs, and somebody to notice if you do not come back. The last one is the good one.' },
    { q: 'Can I belong to more than one?', a: 'Ask them. Some share. Some say they share and then go very quiet at breakfast.' },
    { q: 'Who is the most trouble?', a: 'Officially, nobody. Unofficially, I hang those two banners at opposite ends for a reason.' },
  ],
};
const PLACES: readonly Ask[][] = [
  [{ q: 'What is it like working for the Compact?', a: 'Fair pay, good tea, and everyone\'s aunt is your auditor.' }, { q: 'Why the lantern?', a: 'So that whoever comes next can see where we tripped.' }],
  [{ q: 'What is the Assembly like?', a: 'Kind, thorough and four minutes long. That was the short answer. The long answer has an index.' }, { q: 'Do you like it here?', a: 'I have applied to. I expect to hear back in the spring.' }],
  [{ q: 'Is this station safe?', a: 'It has never fallen apart twice in the same place. That is called learning.' }, { q: 'Where did you get all this?', a: 'Around. "Around" is a big place, and most of it was not nailed down.' }],
  [{ q: 'What is it like, being the Choir?', a: 'Like being a person in a warm room full of people who all know the words. You would like it. There is no rush.' }, { q: 'Do machines dream here?', a: 'In rounds. I come in on the second verse.' }],
  [{ q: 'Is the station really alive?', a: 'She prefers "in season". Compliment the ceiling. Go on. See? It got brighter.' }, { q: 'What do you grow here?', a: 'Tomatoes, corridors and old. In that order.' }],
  [{ q: 'What is it like living here?', a: 'Perfect. Ask me again when that camera has turned round.' }, { q: 'What did the Paramount do before all this?', a: 'He sold blinds. Vertical ones. He was very persuasive about the horizontal ones.' }],
];
const CREW: readonly Ask[] = [{ q: 'How is the crew?', a: 'Fed, rested and arguing about football. That is as good as it gets, Captain.' }, { q: 'Anything I should know?', a: 'Somebody has been feeding the cats in the hangar. It is me, Captain. I am telling you before Accounts does.' }];

const at = <T>(list: readonly T[], n: number): T => list[((n % list.length) + list.length) % list.length]!;
const TITLES: Partial<Record<KeeperRole, string>> = { yard: 'Deck chief', arms: 'Master at arms' };

export function keeperAt(seed: number, role: KeeperRole, faction: number): Keeper {
  const rng = new Rng(hash32(seed, 0x6ee9)), f = FACTIONS[faction], job = KEEPER_LABEL[role].job, first = properName(rng);
  return { seed, role, faction, name: f?.style === 'crystal' || rng.chance(0.4) ? first : `${first} ${properName(rng)}`, title: f ? `${f.short} ${job.toLowerCase()}` : (faction < 0 && TITLES[role]) || job, temper: rng.pick(TEMPERS) };
}

export function speak(k: Keeper, about: About, kind: Kind): string {
  const L = LINES[k.role], home = FACTIONS[k.faction] ? HOUSE[k.faction]! : k.faction < 0 ? ABOARD : { chat: [], bye: [] }, mood = MOOD[k.temper];
  const fill = (list: readonly string[]) => {
    const gun = typeof about.armed === 'string' ? about.armed : '';
    // Whole rounds of the list before anything is said twice.
    return at(list.filter((s) => (gun || !s.includes('{gun}')) && (about.ship || !s.includes('{ship}'))), (hash32(k.seed, list.length) % 97) + about.visits).replace('{gun}', gun).replace('{ship}', about.ship ?? '');
  };
  if (kind === 'refuse' || (kind === 'hello' && about.standing <= SHUNNED)) return fill(L.refuse);
  if (kind === 'chat') return fill([...L.chat.slice(0, 3), ...home.chat, ...L.chat.slice(3), ...mood.chat]);
  if (kind === 'deal') return fill(L.deal);
  if (kind === 'bye') return fill([...L.bye, ...home.bye, ...mood.bye]);
  if (about.hurt) return fill(L.hurt);
  if ((about.bought ?? 0) >= BIG_SPENDER) return fill(L.bought);
  if (about.standing <= -20) return fill(L.cool);
  // Most pilots go armed. It is worth remarking on now and then.
  if (about.armed && about.visits % 3 === 1) return fill(L.armed);
  return fill(about.visits ? L.again : L.first);
}

/** Things one might ask, and what they say: two about the trade and one about the place. */
export function asks(k: Keeper): Ask[] {
  const n = hash32(k.seed, 0xa5c), own = ASKS[k.role], place = PLACES[k.faction] ?? (k.faction < 0 ? CREW : null);
  return [at(own, n), at(own, n + 1), ...(place ? [at(place, n >>> 4)] : [])];
}
