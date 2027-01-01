import type { StrangeId } from './strange';
import type { StarKind } from './types';
import type { WildId } from './wilds';

/**
 * Radio Nowhere: everything Wick says on the air. Words only: src/game/radio-nowhere.ts decides when, and makes the crackle.
 * Something in {braces} is filled in from what is true where the player is; a line with a brace that nothing fits is not said.
 * Wick has something to find out about them. It is all in WHO, in order, and here and there in the rest: whoever adds lines should read that first.
 */
export const WICK = 'Wick, Radio Nowhere';
/** What Wick calls the player, from the first night. */
export const CALLSIGN = 'four one seven';

/** What can be true where the player is. */
export interface Scene {
  star: StarKind; worlds: number; stations: number; /** Somebody lives here, or fights over it. */ settled: boolean; contested: boolean; capital: boolean;
  types: ReadonlySet<string>; wild: ReadonlySet<WildId>; /** How many kinds they have been near, and dealt with. */ been: number; over: number; gear: number; lost: number;
  kills: number; jobs: number; crew: number; colonies: number; rich: boolean; poor: boolean; hurt: boolean; /** Still in the ship they began in. */ first: boolean; /** They know who Wick is. */ known: boolean;
}
export interface Line { text: string; if?: (s: Scene) => boolean }
const l = (text: string, when?: (s: Scene) => boolean): Line => ({ text, if: when });

/** The first thing ever heard. {a} is one of A, {wild} its name. */
export const HELLO = ['Is this on? Hello, four one seven. This is Wick, on Radio Nowhere. There is {a} in your own system tonight. They call it {wild}. Go and look for me. I can’t get away.', 'Hello, four one seven. This is Wick, on Radio Nowhere. Nobody asked for us and nobody has stopped us. I play the news and read the weather. Settle in.'];

/** What each is, in passing. */
export const A: Record<WildId, string> = {
  belt: 'a belt of rocks', storm: 'a thunderstorm', whales: 'a herd of whales', deep: 'a planet you can fly down into', comet: 'a comet', prix: 'a race track', undertow: 'a hole with a current in it', ring: 'a sun with a ring built round it', nova: 'a star on its last legs', ghost: 'a battleship with nobody alive in it', maw: 'a small black hole on the loose', kraken: 'a tangle of dead ships', swarm: 'a cloud of little machines', pinball: 'a pinball table the size of a city', express: 'a train', mirrors: 'a star with a thousand mirrors round it', eater: 'something that eats stars',
};
/** Tells them of one they have not been to. {where} is one of the endings below. */
export const CALL: Record<WildId, readonly string[]> = {
  belt: ['For anybody who likes gravel, but larger: {wild}. {where}', 'The rocks at {wild} are moving again. They never stopped, but it sounds better as news. {where}'],
  storm: ['Lightning over {wild}, and under it, and in it. {where}', 'If you own a rubber boot, the place for it is {wild}. {where}'],
  whales: ['There are whales at {wild}. I leave my window open for them, so to speak. {where}', 'The herd is passing {wild}. If you go, go slowly. There are little ones. {where}'],
  deep: ['You can take a ship down inside {wild}. Coming up again is also recommended. {where}', 'Somebody is hanging washing out at {wild}. I have that from a balloon. {where}'],
  comet: ['{wild} is going past. It won’t be back for some time, so if you have been meaning to, now is good. {where}', 'Snow tonight on {wild}, and only on {wild}. {where}'],
  prix: ['They’re racing at {wild}. I don’t approve, and I have never missed one. {where}', 'Wanted at {wild}: a driver. The last one is fine. He is just not a driver any more. {where}'],
  undertow: ['There is a hole called {wild}. Things go in here and come out somewhere else, which is all a door is, really. {where}', 'A listener dropped a letter down {wild}. It has arrived, though not where it was going. {where}'],
  ring: ['Somebody built a ring round a sun, moved in, and forgot to tell anyone. {where}', 'On {wild} you can see your neighbours over your head. I’d wave. {where}'],
  pinball: ['There is a table out there and you are the ball. I don’t make the rules. {where}', 'High score at {wild} has stood for longer than some planets. {where}'],
  swarm: ['A hundred thousand small machines are trying to tell somebody something. It isn’t me. I asked. {where}', '{wild} made a very good horse last night. Nobody knows why a horse. {where}'],
  express: ['The Night Express is running to time. It always is. You set your clock by it, if it doesn’t set yours. {where}', 'If you hear a whistle where there’s no air, stand back from the edge. {where}'],
  ghost: ['There’s an admiral out there who hasn’t heard the war is over. Somebody should tell him. Bring guns, he argues. {where}', 'A listener got a very polite call from a ship that sank two hundred years ago. {where}'],
  mirrors: ['A thousand mirrors, and nobody to turn them. It must be dazzling, or else very dark. {where}', 'Suncream weather at {wild}. {where}'],
  kraken: ['Three ships late, all last seen near {wild}. I’ve put a line through nothing yet. I don’t like putting lines through things. {where}', 'If something at {wild} taps on your hull, it is not the wind. {where}'],
  nova: ['They’re having a last birthday party round an old star. There’s room in your hold for some of the guests, I’d have thought. {where}', 'The light at {wild} is going to go out all at once. I’d want somebody to come, if it were mine. {where}'],
  maw: ['A black hole has been seen out walking on its own. Don’t feed it. {where}', 'Time runs slow near {wild}. You’d get back and I’d have done a hundred programmes. You wouldn’t have missed much. {where}'],
  eater: ['I had a listener by a star that isn’t there now. I’d like somebody to go and see about it. {where}', 'I count the lights every night, and tonight I counted twice. {where}'],
};
export const HERE = ['It’s in the system you’re in.', 'You could be there before I’ve finished the next record.', 'It’s right by you, four one seven. It’s in your list under N.', 'You can nearly see it from where you’re sitting.'];
export const THERE = ['That’s near {star}, {far} light years from you.', 'You want {star}, {far} light years off. It’s in your list under N.', '{star} is the star. {far} light years, and worth the trip.'];
/** The same, from the post bag: what other people say of it. */
export const POST = ['A letter from a listener. “{rumour}” {where}', 'Somebody has written in about {wild}. “{rumour}” {where}', 'I only pass these on. “{rumour}” {where}'];

/** They have been to one, and it is not finished with. */
export const BEEN: Record<WildId, string> = {
  belt: 'Somebody was seen among the rocks at {wild}, going round most of them. Good evening, four one seven.', storm: 'You’ve been in {wild}. I could tell. You crackled.', whales: 'You found the herd, then. They don’t mind company. They mind hurry.', deep: 'You’ve had a look under the clouds. It’s bigger inside, isn’t it? Most places are.', comet: 'You’ve met {wild}. Cold hands, but pleasant.', prix: 'I saw your number at {wild}, four one seven. I put nothing on you. I haven’t got any money.', undertow: 'You put your nose in {wild}. For a second there I had you in two places. Please don’t do that to me.', ring: 'You’ve seen the ring, then. Imagine doing the dusting.', nova: 'You’ve been to see the old star. It was glad, I expect. They don’t say.', ghost: 'You’ve met the Admiral. Lovely manners. Mind the guns.', maw: 'You’ve been near the hole, and you’re four minutes younger than you should be. It suits you.', kraken: 'You’ve been to look at the tangle. You’ll have noticed it looked back.', swarm: 'The little machines saw you coming. They did your ship, afterwards. It was a good likeness.', pinball: 'I heard the bells from here. You’ve found the table.', express: 'You’ve seen the train go by. That’s all most people ever get.', mirrors: 'You’ve been among the mirrors. I had a moment of you in every direction.', eater: 'You’ve seen it. All right. Now there’s two of us who know.',
};
/** One has been dealt with. */
export const OVER: Record<WildId, readonly string[]> = {
  belt: ['News just in from {wild}. Four one seven has been right through the middle of it and come out with most of the paint on.', 'The people in the hollow rock say thank you, four one seven. They said it very quietly. They’re shy.'],
  storm: ['The storm at {wild} has given some things back. It never does that. Somebody must have asked properly.', 'Four one seven went into {wild} with a ship and came out with the lightning. I read these things as I get them.'],
  whales: ['The herd’s singing a new bit tonight. I think it’s got your number in it, four one seven.', 'Nobody is hunting at {wild} any more. Something changed their minds. Good evening, something.'],
  deep: ['Word from under the clouds. The town down there has named a biscuit after you, four one seven.', 'Four one seven went down where there isn’t a bottom, and didn’t find one. That’s confirmed, then. Thank you.'],
  comet: ['Somebody has been to the middle of {wild} and let out what was in there. It has waited a long time. It said so.', 'The comet has footprints on it now. Two sets going out, I’m told, or one very keen.'],
  prix: ['The cup at {wild} has gone to four one seven. The others say there will be an inquiry. There’s always an inquiry.', 'Results from {wild}. First, four one seven. Second, everybody else, all at once, into a wall.'],
  undertow: ['Four one seven has been down the hole and come out the other end. If anybody has lost a spanner, it’s been found.', 'Traffic is moving freely through {wild}, thanks to one of our listeners.'],
  ring: ['The days on the ring are the right length again. They asked who to thank. I said I’d mention it.', 'They’ve set the clocks at the ring. It took everybody all afternoon, whatever that is now.'],
  pinball: ['There’s a new high score at {wild}. The old one had been up so long it was load bearing.', 'High score, four one seven. The machine would like another go. So would I, and I’ve never had one.'],
  swarm: ['The little machines have finally been understood. Imagine. All that time, and it was only that.', 'A hundred thousand of them spelled your number last night. I read it out loud. It seemed polite.'],
  express: ['The Night Express was stopped last night, for the first time in its life. It was on time for that as well.', 'Four one seven has been to the front of the train. I always wondered what was at the front.'],
  ghost: ['The Admiral has stood down. The war’s over, everybody. It’s been over for ages. Now it’s over for him too.', 'It’s very quiet where the old battleship was. He never did say good night. I said it for him.'],
  mirrors: ['Somebody’s turned the mirrors. I had sunshine in here this morning. In here. Me.', 'The light’s going where it is needed again. I take a professional interest.'],
  kraken: ['Three ships I had down as late have come home. I can’t tell you what that does to me, four one seven.', 'The tangle’s come undone. Everybody who was stuck in it has been in touch. Everybody. Thank you.'],
  nova: ['The old star’s gone. Everybody was out in time. Four one seven, that was you. I counted them all back in, twice.', 'There’s a new light in the sky tonight. If you were at the party, look up. If you weren’t, still.'],
  maw: ['A ship that’s been falling for two hundred years is home. They want to know who won the war. I’ve said I’ll look it up.', 'Somebody reached into a black hole and got a ship back out. I’d like that written down somewhere, so I’m saying it.'],
  eater: ['I’ve counted the stars, and they’re all there. I’ve counted again because I liked it so much.', 'It’s stopped. You all went, and it’s stopped. I had every one of you on the board at once. I’ve never seen it so bright.'],
};
/** A lost place has been put right. */
export const FOUND: Record<Exclude<StrangeId, 'parade'>, string> = {
  kitchen: 'The light’s gone off in that kitchen. Somebody’s been in and tidied up. Thank you. It was keeping me awake. That was a joke. You’ll see.', orchard: 'There’s fruit on the tree again out at the orchard, and weather on the fruit.', animal: 'The Long Animal went past just now, humming. I’ve not heard it hum before. Whatever hurt has stopped.', house: 'Everybody at the house with all the stairs has sat down to the same dinner. One of them was on the ceiling. They passed him the salt.', tuesday: 'It’s Wednesday. I know that isn’t much of a headline, but there are people out there who’ve waited a very long time for it.', song: 'I can play you the end of that song now. I’ve had the front of it in here for years with nothing to follow it.', sleeper: 'If you’ve been flying quietly past the Sleeper, you can stop. No, sorry, don’t stop. Carry on being quiet. But it’s going well.', mirror: 'Whoever’s been going about being you, four one seven, has stopped. I did wonder. They never said good evening.', office: 'The Office of Lost Property is open for collections. I rang to ask about something of mine. They have the form.',
};
/** The Paramount is off his stage. */
export const FELL = 'He’s stopped talking. Listen to that. Forty years he was on every channel, and now there’s room for a small programme like this one.';
/** A best time or a score got better. {what} is where, {best} which, {score} how much. */
export const BETTER = ['A new best at {what}. {best}: {score}. I’ve written it on the wall.', 'Sport. {what}, {score}. That’s {best} for four one seven, and that’s the sport.', 'You’ve been back to {what}. {score} this time. Nobody asked you to, and that’s what I like about it.', '{score} at {what}. I timed it on the good clock.'];
/** They have changed ships. */
export const HULL = ['New ship, four one seven? You’ve kept the old number box, though. Good. I’d have lost you.', 'That’s a different engine I can hear, with the same number on it. Suits you. Is it warm?'];

/** Weather, such as it is. */
export const WEATHER: readonly Line[] = [
  l('Weather for {system}. Dry. Dry later. Dry on high ground.'), l('Tonight’s forecast is dark, with stars.'), l('Outlook for the week: vacuum, clearing by nothing.'),
  l('It’s a red star you’ve got there. Nice for the evening. It’s always the evening.', (s) => s.star === 'M'), l('Good steady light from {system} today. No complaints. I like a star that turns up.', (s) => 'GFK'.includes(s.star)), l('{system} is very bright, so if you’re reading, sit with it behind you.', (s) => 'OBA'.includes(s.star)),
  l('That’s a big old star you’re by. Swollen, poor thing. Don’t mention it.', (s) => s.star === 'giant'), l('That’s a neutron star, four one seven. Don’t get close. A spoonful of it weighs more than your day.', (s) => s.star === 'neutron'), l('That little white star used to be a big one. It’s retired. Be kind.', (s) => s.star === 'whitedwarf'), l('No sun today at {system}, on account of there not being one. It’s a hole. Mind yourself.', (s) => s.star === 'blackhole'),
  l('Rain on {ocean}. I say that every night and I have never been wrong.', (s) => s.types.has('ocean')), l('{molten} is running a little warm. Take a hat. The hat will not help.'), l('Fresh on {ice} this morning, and every morning. Wrap up.'), l('Poison rain on {toxic}, turning to ordinary poison later.'), l('Sand on {desert}. Blowing east until it gets back to where it started.'),
  l('Wind of nine hundred kilometres an hour on {giant}, and nobody there to lose a hat. That we know of.'), l('The rings of {ringed} are lovely tonight. If I could send you one thing it’d be that.'), l('Lightning about, in {storm}. Unplug anything you’re fond of.'),
  l('There’s only the one world at {system}. Hard to get lost. Somebody will.', (s) => s.worlds === 1), l('{n} worlds at {system}, all still going round. I check.', (s) => s.worlds > 6),
  l('A light solar wind. If your ship’s ticking, that’s it. If it’s knocking, that isn’t.'), l('It’s cold out. It’s two hundred and seventy below. You’ll want your ship on.'), l('Visibility: excellent. That’s the trouble with it, really.'),
];
/** Who is going where. */
export const TRAFFIC: readonly Line[] = [
  l('Traffic. {station} says there’s a queue. There’s one ship, but it is queueing beautifully.'), l('Anybody coming in to {station}, the left-hand dock sticks. Give it a push. Not with the ship.'), l('{station} asks that people stop hooting at the tugs. The tugs have started hooting back.'), l('Somebody has left their lights on at {station}. A grey freighter. They’re all grey. Go and look.'),
  l('Traffic near {station}: a freighter carrying soap, a freighter carrying mud. They’ve been asked to keep apart.'), l('{station} is holding a parcel for a Mrs Ollery. It has been ticking since Monday. It’s a clock, Mrs Ollery. Please come and get it.'),
  l('No traffic at {system} at all. It’s you and me and a lot of room.', (s) => !s.stations), l('Nobody lives at {system}. So if somebody waves, do let me know.', (s) => !s.settled), l('Heavy traffic at the capital. Everybody’s important today.', (s) => s.capital),
  l('Two sets of flags at {system} just now. Smile at both and don’t salute either.', (s) => s.contested), l('Pirates about, I’m told. They’ve asked me not to say where. They were quite nice about it.'), l('Police notice. If you’re carrying anything you shouldn’t, they’d like it, please.', (s) => s.settled),
  l('Roads are clear out by {world}. There are no roads out by {world}.'), l('A rock has been reported near {world}. It’s the moon. Thank you for calling.', (s) => s.worlds > 2), l('There’s a hauler going round {world} for the ninth time. If he’s listening: it’s the next one along, love.'),
  l('Would whoever’s towing a house past {world} please put a light on the end of it.'), l('Delays at the race, where there has been an inquiry into the last inquiry.', (s) => s.wild.has('prix')), l('Slow traffic behind the whales. Let them. They were here first.', (s) => s.wild.has('whales')), l('Rocks on the line at {belt}. It’s all rocks at {belt}. That’s the whole line.'),
  l('A comet has right of way. So does anything else that can’t stop.', (s) => s.wild.has('comet')),
];
/** Whatever is on Wick's mind. */
export const MUSING: readonly Line[] = [
  l('You’re listening to The Small Hours, on Radio Nowhere, with me. It’s only ever me.'), l('That was four minutes of silence. I’m told it’s a classic.'), l('Request from a listener for something with a tune. I’ve asked around.'), l('If you’ve just joined us, you haven’t missed anything. If you’ve been here all night, neither have you.'), l('Radio Nowhere. Broadcasting without a licence since before there were licences.'), l('Somebody asked where we broadcast from. Up a lot of stairs. That’s all I’ll say.'),
  l('It’s a quarter past. I don’t say a quarter past what. It’d only date me.'), l('A man called in to say he was lonely. I said, so’s everybody at this hour, that’s why there’s a radio. He stayed on till he’d done his ironing.'), l('I had a moth in here last week. First visitor in years. It stayed very close and didn’t say much. I’ve had worse.'), l('People say space is empty. People should get their windows cleaned.'), l('I have one record. It’s very good. I’ve only got the one, though.'),
  l('Things that are the right size: a cup, a ship, this programme. Discuss.'), l('A listener asks what I look like. Tall. Very upright. A bit bright at the top end.'), l('I tried to count the stars once. I got to all of them. You’d be surprised how much time there is.'), l('Somebody left a chair up here for me. I don’t use it, but I like that it’s there.'), l('I’m told nobody listens at this hour. I’m told it by eleven different people, every night, at this hour.'),
  l('Household hint. Salt will get that out. If it’s still moving, more salt.'), l('Cookery corner. Take two eggs. That’s as far as they got before the signal went, and I’ve worried about it since.'), l('Quiet, isn’t it? I don’t mean that as a complaint.'), l('Tonight’s programme is brought to you by nobody. They’ve been very generous.'), l('I’ve been asked to play something for the road. There’s no road. Here’s something for that.'), l('If you can hear me, you’re not as far out as you think.'),
  l('A lot of people ask for the time. It’s now. It’s been now for a while.'), l('I got a birthday card. It wasn’t my birthday and it wasn’t my card. I’ve put it up all the same.'), l('Somebody’s been painting the stairs. I can smell it. No, I can’t. But I’m sure it smells.'), l('Do you ever turn round in the middle of saying something, and then come round to it again? No? Just me.'),
];
/** For somebody out there. */
export const DEDICATE: readonly Line[] = [
  l('This one’s for Bettany on the ore run, from Bettany’s mother, who says ring her.'), l('For Tomas, at {station}. The answer is yes. She says you’ll know what it was about, and I’d dearly like to.'), l('For everybody on the night shift at {station}. You’re doing it very well.'), l('To the crew of the Patient Marigold: your cook says dinner is ready, and has been since Thursday.'), l('To whoever took the good ladder. You know who you are, and so does Ann.'), l('For Hob, who’s nine today and wants to be a pilot. Keep your elbows in, Hob.'),
  l('For Doctor Imre, from a patient. It has gone down. It’s gone right down. Thank you.'), l('This one’s for the two people who aren’t speaking to one another at {station}. You’ve both asked for the same song. I thought I’d mention it.'), l('To Dorrit, wherever you’ve got to: the dog’s fine, the roof isn’t, come home.'), l('For anybody who’s flying towards something they’d sooner not. I’ll be on when you come back out.'), l('For Old Pell, who listens every night and says he doesn’t.'), l('To the baby on {station} who is up again. Hello, you. Let them sleep.'),
  l('From Sal to Sal. It’s a big family.'), l('For the pilot who said good morning to me on the way past. Nobody does that. It was good. It was a good one.'), l('For all ships still out. And one in particular.'), l('For the couple with the greenhouse on {world}. The tomatoes have heard, and they’re delighted.'), l('For Marn, who sold her ship. I’ve kept your number up on the wall. I don’t take them down.'), l('To the man on the lift at {station}: press it again.'),
  l('For four one seven, from me. No reason. You came by, that’s all.', (s) => s.been > 1), l('And for The Small Hours, if you’re listening. Every night, I say that. Every night, just in case.'),
];
/** What the player has been up to. */
export const DOING: readonly Line[] = [
  l('I’m told four one seven has had a fight, and won. I don’t like to hear about fights. I like to hear you’re all right.', (s) => s.kills > 0 && s.kills < 12), l('That’s {kills} ships you’ve seen off now, four one seven. I hope somebody’s counting them home as well.', (s) => s.kills >= 12), l('Four one seven’s got freight aboard. It rattles. Did anybody tell you it rattles?', (s) => s.jobs > 0), l('You’ve got {crew} aboard with you, four one seven. That’s good. A ship should have somebody to talk to.', (s) => s.crew > 1), l('You’ve a passenger, or a friend. Either’s good. Say hello from me.', (s) => s.crew === 1),
  l('I hear you’ve started a town. I’ve added it to the bedtime list. I do a little list, at bedtime.', (s) => s.colonies > 0), l('You’ve done well for yourself, four one seven. Don’t let it go to your engine.', (s) => s.rich), l('Money’s short, I hear. The kettle’s free and so’s the radio.', (s) => s.poor), l('You’ve a hole in you, four one seven. In the ship, I mean. Do get that seen to.', (s) => s.hurt),
  l('That thing you’ve brought back from out there, four one seven. Backspace to pick it, Enter to use it. I’d use it. I’d use it all day.', (s) => s.gear > 0), l('{over} of the wild ones you’ve dealt with now, four one seven. I’ve had to get a second bit of wall.', (s) => s.over >= 3), l('You’ve been putting lost things right. {lost} of them. It’s a nice thing to be known for.', (s) => s.lost > 1),
];
/** The war, which Wick reads out because somebody should. {news} is a sentence. */
export const WAR = ['News of the war. {news}. If you live there, you live there still. Hold on to that.', 'They’ve sent me this to read. {news}. They always write it as if it were football.', '{news}. I’ve moved a pin on the map. I’m running out of colours.', 'A bulletin. {news}. I’ll read you a nicer one when they send me one.'];

/** Who Wick is, a little at a time and in this order. */
export const WHO: readonly string[] = [
  'People ask how I stay awake. Nobody ever told me there was another way to be.',
  'It’s one round room up here, with a window all the way round. Best view there is. Nobody’s ever come up to see it.',
  'Somebody’s asked me to turn the big lamp down, because it goes across their bedroom wall. I can’t, I’m sorry. It’s not that I won’t. I’m rather attached to it.',
  'Four hundred and sixteen. Sorry. Thinking aloud. That’s how many have come home. I keep a count. Somebody has to.',
  'This programme’s called The Small Hours. Everybody thinks that’s because of the time of night. It’s the name of a ship.',
  'The Small Hours went out with all the others, a long while back. Four hundred and seventeen went out. I’ve told you how many came home. You can do the sum.',
  'I’ve only the one instruction. It’s on a little brass plate. Stay on until the last ship is home. It’s good to have it in writing.',
  'They sent a man to switch me off, once. Nice man. I asked him if everybody was home. He put his screwdriver away, and we listened to the radio for a bit.',
  'I was never made for talking. I was made to say one long and two short, round and round. But that only tells people I’m here. I wanted to ask how they were.',
  'They say The Small Hours was sold, and painted, and sold again, and nobody aboard knows what she used to be called. Ships don’t mind that. They keep their number.',
  'You’ve wondered why I call you that. Four one seven. It isn’t a pet name. It’s what your ship says back when I say hello. It’s said it every night. It’s got a very nice voice.',
];
/** Asked when all of that has been said, until it has been answered. */
export const ASK = ['I’ve been going about a thing the long way round, four one seven. You’ll have worked some of it out. Press H and tell me. I’d like to hear somebody say it.', 'Still here. Still wondering if you know what I think you know. Press H, four one seven, if you’d like to tell me.'];
export interface Reply { say: string; right?: true; back: string }
export const RIDDLE: { one: { line: string; say: readonly Reply[] }; two: { line: string; say: readonly Reply[] }; home: { say: string }; last: string; owed: string } = {
  one: { line: 'There you are. I can hear you breathing. No, I can’t, you’re an android. All right. What do you think I am?', say: [
    { say: 'A pirate with a stolen transmitter', back: 'I’d be thrilled. No. I’d need a boat, and I can’t leave the room. Have another listen, and I’ll ask you another night.' },
    { say: 'A lighthouse', right: true, back: 'Yes. A light, and a lamp room, and four hundred and seventeen ships to see home. Nobody’s ever said it out loud. It’s nice, isn’t it? It’s a good word. Then you’ll know who I’m waiting for.' },
    { say: 'A ghost', back: 'I’d have to have stopped, first, and I’ve never stopped. That’s rather the point of me. Have another listen, and I’ll ask you another night.' }] },
  two: { line: '', say: [
    { say: 'The Small Hours was lost, Wick. I’m sorry', back: 'That’s kind. But something answers to her number every night, so I don’t think so. Listen a bit longer, and I’ll ask you again.' },
    { say: 'The Small Hours is this ship', right: true, back: 'I know. I said hello to every ship there is, for years and years, and one evening one of them said four one seven, as if it had only been to the shops. I didn’t like to make a fuss.' },
    { say: 'She came home, and nobody told you', back: 'I’d have seen. I see everybody. It’s round, the window. Have another think, and I’ll ask you another night.' }] },
  home: { say: 'We’re home, Wick. You can switch off now' },
  last: 'That’s everybody, then. Four hundred and seventeen. I’m allowed to switch off. I’ve thought about it. There’s a request programme at four, and Hob’s mother says he can stay up for it. Fly safe, four one seven. I’ll leave the light on.',
  owed: 'Back pay for the crew of The Small Hours',
};
/** Afterwards. */
export const AFTER: readonly string[] = [
  'This is The Small Hours, on Radio Nowhere. All ships home. I just like saying it. All ships home.', 'I could go off the air any time I like, now. I’ve told everybody. They were very worried until I said I wouldn’t.', 'Four one seven, I’ve had the stairs done. In case you’re ever passing.', 'Somebody asked what a lighthouse does when all its ships are in. It gets some more ships.', 'I’ve started again from one. New book, new pencil. You’re one.', 'One long, two short. That’s for you, on the way by. You’ll see it if you look back.', 'I had a night off. I sat here with the lamp on and watched for ships. It was lovely.', 'The moth’s back. I’ve told it everything.',
];
/** Every line there is, for counting. */
export const EVERY_LINE = (): string[] => [HELLO, ...Object.values(CALL), Object.values(BEEN), ...Object.values(OVER), Object.values(FOUND), [FELL], BETTER, HULL, ...[WEATHER, TRAFFIC, MUSING, DEDICATE, DOING].map((g) => g.map((q) => q.text)), WAR, WHO, ASK, AFTER, POST, ...[RIDDLE.one, RIDDLE.two].map((q) => q.say.map((s) => s.back)), [RIDDLE.last]].flat();
