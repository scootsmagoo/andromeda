import { Rng, hash32 } from '../core/rng';
import type { HouseKind } from './colony';
import { properName } from './names';

const PLACE = ['Lantern', 'Copper', 'Old Well', 'Saffron', 'Tallow', 'Slow Bell', 'Orchard', 'Tinker', 'Marrow', 'Blue Door', 'Three Cats', 'Paper'], KIND = ['Quarter', 'Yard', 'Market', 'Steps', 'Rows', 'Garden'];
export const quarterName = (seed: number) => `${PLACE[hash32(seed, 11) % PLACE.length]} ${KIND[hash32(seed, 12) % KIND.length]}`;

/** The old quarter beside every city port: what is in it, who keeps it, and where it stands. Nothing here is drawn. */

export type Trade = 'grocer' | 'clinic' | 'tailor' | 'plants' | 'books' | 'pets' | 'garage' | 'bar' | 'night' | 'den' | 'farm' | 'hall';
export const TRADES: Record<Trade, { label: string; job: string; signs: readonly string[]; k: HouseKind; /** Bodies as in the crowd, and what they wear. */ cast: readonly number[]; cloth: readonly [number, number, number] }> = {
  grocer: { label: 'Greengrocer', job: 'Greengrocer', signs: ['Fruit, Eventually', 'The Ripe Moment', 'Two Pears'], k: 'shop', cast: [0, 3, 4], cloth: [0.1, 0.2, 0.05] },
  clinic: { label: 'Frame doctor', job: 'Frame doctor', signs: ['Bodies Mended', 'Second Opinion', 'Say Ah'], k: 'shop', cast: [0, 5, 4], cloth: [0.42, 0.45, 0.46] },
  tailor: { label: 'Tailor', job: 'Tailor', signs: ['Sleeves', 'Good Thread', 'The Long Hem'], k: 'shop', cast: [0, 4, 2], cloth: [0.2, 0.05, 0.14] },
  plants: { label: 'Plant shop', job: 'Plantkeeper', signs: ['It Wants Water', 'Fern and Daughter', 'Mostly Alive'], k: 'shop', cast: [3, 0, 2], cloth: [0.06, 0.15, 0.09] },
  books: { label: 'Bookshop', job: 'Bookseller', signs: ['Paper', 'Slightly Read', 'The Last Chapter'], k: 'shop', cast: [4, 0, 5], cloth: [0.15, 0.09, 0.04] },
  pets: { label: 'Pet shop', job: 'Petkeeper', signs: ['Small Company', 'It Followed Me Home', 'Snails and Others'], k: 'shop', cast: [3, 1, 0], cloth: [0.24, 0.13, 0.03] },
  garage: { label: 'Motor pool', job: 'Mechanic', signs: ['Cars, Loosely', 'Up and Over', 'It Was Like That'], k: 'shop', cast: [1, 3, 5], cloth: [0.22, 0.11, 0.03] },
  bar: { label: 'Bar', job: 'Barkeeper', signs: ['The Second Kettle', 'The Lucky Bolt', 'Low Gravity', 'One for the Lane'], k: 'canteen', cast: [0, 1, 4], cloth: [0.16, 0.05, 0.03] },
  night: { label: 'Night house', job: 'Keeper of the house', signs: ['The Velvet Airlock', 'Madame Perigee', 'The Slow Orbit', 'Soft Landing'], k: 'club', cast: [4, 0, 2], cloth: [0.28, 0.02, 0.08] },
  den: { label: 'Black market', job: 'Nobody at all', signs: ['Laundry', 'Closed', 'Pipe Fittings'], k: 'den', cast: [2], cloth: [0.03, 0.03, 0.035] },
  farm: { label: 'City farm', job: 'Farmer', signs: ['Mind the Marrows'], k: 'farm', cast: [3, 1, 0], cloth: [0.2, 0.15, 0.05] },
  hall: { label: 'Quarter hall', job: 'Clerk of the quarter', signs: ['Quarter Hall'], k: 'post', cast: [0, 4, 5], cloth: [0.08, 0.1, 0.2] },
};
export interface Venue {
  trade: Trade; label: string; /** What it says over the door. */ sign: string;
  /** Where in the quarter, metres, and which way its door faces. */
  x: number; z: number; r: number;
  /** Place of whoever minds it and of a customer, in the building's own metres. */
  stand: readonly [number, number]; faces: readonly [number, number]; front: readonly [number, number];
  who: Person;
}
export interface Person { id: string; name: string; title: string; look: { cast: number; scale: number; cloth: readonly number[]; trim: readonly number[]; seed: number } }
export interface House { k: HouseKind; x: number; z: number; r: number; done: number; hurt?: boolean; /** What sort of shop, and its name. */ v?: Trade; sign?: string }
export interface QuarterPlan { venues: Venue[]; built: House[]; /** Spots in the open for people who are not behind anything: x, z, and which way they look. */ corners: [number, number, number, number][] }

const STAND: Partial<Record<HouseKind, [[number, number], [number, number], [number, number]]>> = {
  shop: [[0, -2.5], [0, 1], [0, 0.1]], club: [[-7.4, -0.6], [1, 0], [-4.6, -0.6]], den: [[0, -2.1], [0, 1], [0, 0.4]], canteen: [[-0.7, -3.5], [0, 1], [-0.7, -1.3]], farm: [[0, 5.6], [0, 1], [0, 7.6]], post: [[2.4, -1.9], [0, 1], [2.2, 0.2]],
};
const TRIM: readonly (readonly number[])[] = [[0.5, 0.32, 0.08], [0.3, 0.3, 0.32], [0.45, 0.1, 0.05], [0.08, 0.25, 0.28]];
export const person = (id: string, seed: number, title: string, cast: readonly number[], cloth: readonly number[], name?: string): Person => ({
  id, name: name ?? properName(new Rng(seed)), title, look: { cast: cast[hash32(seed, 3) % cast.length]!, scale: 0.94 + (hash32(seed, 4) % 100) / 900, cloth, trim: TRIM[hash32(seed, 5) % TRIM.length]!, seed },
});

/** Half the ground a quarter takes, long side first. */
export const QUARTER = [66, 55] as const;
/** Lays out the quarter of one port. The same seed gives the same streets and the same people. */
export function planQuarter(seed: number): QuarterPlan {
  const rng = new Rng(hash32(seed, 0x9a47)), venues: Venue[] = [], built: House[] = [];
  const put = (trade: Trade, x: number, z: number, r: number) => {
    const T = TRADES[trade], [stand, faces, front] = STAND[T.k]!, sign = T.signs.length ? rng.pick(T.signs) : '';
    built.push({ k: T.k, x, z, r, done: 0, v: trade, sign });
    venues.push({ trade, label: T.label, sign, x, z, r, stand, faces, front, who: person(`q:${trade}`, hash32(seed, trade.length, trade.charCodeAt(0), trade.charCodeAt(1)), T.job, T.cast, T.cloth) });
  };
  const PI = Math.PI, row = rng.pick([['grocer', 'tailor', 'books', 'clinic'], ['books', 'grocer', 'clinic', 'tailor'], ['tailor', 'clinic', 'grocer', 'books']] as Trade[][]);
  // Four shops along the north of the square, the evening trade along the south, and work at either end.
  row.forEach((t, i) => put(t, -27 + i * 18, -31, 0));
  put('bar', -25, 32, PI); put('night', 2, 34, PI); put('plants', 27, 32, PI);
  put('garage', 49, -9, -PI / 2); put('pets', 49, 11, -PI / 2);
  put('hall', -49, 0, PI / 2);
  put('farm', -56, -37, PI / 2); built.push({ k: 'farm', x: -56, z: -49, r: PI / 2, done: 0 });
  // Round the back, facing nothing in particular.
  put('den', 45, -47, PI / 2 * rng.pick([1, 2]));
  for (const [x, z] of [[-14, -8], [14, -8], [-14, 10], [14, 10]] as const) built.push({ k: 'garden', x, z, r: z > 0 ? PI : 0, done: 0 });
  built.push({ k: 'statue', x: 0, z: 1, r: 0, done: 0 }, { k: 'garden', x: -52, z: 24, r: PI / 2, done: 0 }, { k: 'garden', x: -52, z: 38, r: PI / 2, done: 0 });
  built.push({ k: 'home', x: -12, z: -49, r: 0, done: 0 }, { k: 'home', x: 8, z: -49, r: 0, done: 0 }, { k: 'home', x: -28, z: 50, r: PI, done: 0 }, { k: 'home', x: 27, z: 50, r: PI, done: 0 }, { k: 'store', x: 54, z: 34, r: -PI / 2, done: 0 });
  for (const x of [-36, -18, 0, 18, 36]) for (const z of [-22, 23]) built.push({ k: 'lamp', x, z, r: z < 0 ? 0 : PI, done: 0 });
  for (const [x, z] of [[-38, -44], [28, -44], [-42, 49], [40, 47], [38, 0], [-39, 10]] as const) built.push({ k: 'lamp', x, z, r: rng.range(0, 6), done: 0 });
  // Two rows down the square, and shade behind the houses.
  for (const x of [-27, -9, 9, 27]) for (const z of [-20, 21]) built.push({ k: 'tree', x, z, r: rng.range(0, 6), done: 0 });
  for (const [x, z] of [[-34, -5], [-34, 7], [33, -12], [33, 12], [-41, 28], [39, 26], [-2, -46], [18, -46], [-40, -20], [38, -22], [-14, 49], [12, 49], [-60, 12], [58, -30]] as const) built.push({ k: 'tree', x: x + rng.range(-0.6, 0.6), z: z + rng.range(-0.6, 0.6), r: rng.range(0, 6), done: 0 });
  return { venues, built, corners: [[6, -2, -0.6, 0.8], [-6, 5, 0.8, -0.4], [-24, 8, 0.9, 0.2], [24, -4, -0.9, 0.3], [-34, -14, 0.7, 0.7], [36, 24, -0.8, -0.5], [2, 20, 0, -1]] };
}

// ------------------------------------------------------------ what people sell and say

export interface Ware { id: string; name: string; cost: number; note: string; line: string; /** Goes in the hold, by the unit. */ cargo?: [string, number]; heal?: boolean; scarf?: readonly [number, number, number]; coat?: readonly [number, number, number]; tip?: 'price' | 'den' | 'lore'; cheer?: number }
export interface Script { hello: readonly string[]; asks: readonly (readonly [string, string])[]; wares: readonly Ware[] }
export const SCRIPT: Record<Trade, Script> = {
  grocer: {
    hello: ['Everything is ripe today. Tomorrow I make no promises.', 'You do not eat, do you? Never mind. You can look at it. People underrate looking at it.', 'Touch the plums if you must. Gently. They have had a long trip.'],
    asks: [['Where does it all come from?', 'Two farms at the back of the square and a freighter that is always late. The late ones are sweeter. I have no science for that.'], ['Do people really buy the blue ones?', 'Once. Then they come back with a friend and watch the friend.']],
    wares: [{ id: 'fruit', name: 'A crate of house fruit', cost: 118, note: 'One unit for the hold', cargo: ['fruit', 1], line: 'Stowed on your ship by tonight. Do not stack anything on it. Do not let anyone sit on it, either. It happens.' }, { id: 'pear', name: 'One pear', cost: 2, note: 'For holding', cheer: 0.2, line: 'A good choice. It suits you. Carry it on the left.' }],
  },
  clinic: {
    hello: ['Shut the door, you are letting the dust in. Now. What have you done to that shoulder?', 'An android! Good. You people hold still.', 'Sit down. Or stand. You do not get tired, but I do, and I like company at my own height.'],
    asks: [['Do you see many androids?', 'A few. Most of you come in for a joint and stay for the conversation. I keep a second chair for it.'], ['Is anything wrong with me?', 'Your left knee is two degrees more optimistic than your right. I would leave it.']],
    wares: [{ id: 'mend', name: 'Be put right', cost: 45, note: 'Mends your frame', heal: true, line: 'There. All your dents out, except one behind the ear. That one had character.' }, { id: 'polish', name: 'Polish and a sit down', cost: 10, note: 'It is nice', cheer: 0.3, line: 'You came in looking like a long week. Now you look like the evening after it.' }],
  },
  tailor: {
    hello: ['Turn round. Mm. Who sold you that scarf? No, do not tell me, I would have to do something about it.', 'I can do you something in another colour. I can do anybody something in another colour. It is most of the trade.', 'Mind the pins.'],
    asks: [['What is in fashion?', 'Sleeves. Last year it was no sleeves. I have a cupboard of sleeves I was very patient about.'], ['Have you dressed anyone famous?', 'An admiral. He asked for something to run away in. Beautiful lines, and he got quite far.']],
    wares: [
      { id: 's-blue', name: 'Scarf in harbour blue', cost: 60, note: 'Worn at once', scarf: [0.045, 0.13, 0.3], line: 'Blue. Now you look like somebody who would return a borrowed book.' }, { id: 's-green', name: 'Scarf in moss', cost: 60, note: 'Worn at once', scarf: [0.1, 0.2, 0.05], line: 'Moss. It will not show the moss.' },
      { id: 's-gold', name: 'Scarf in Compact gold', cost: 140, note: 'Worn at once', scarf: [0.5, 0.29, 0.04], line: 'Gold. Stand near a lantern and somebody will offer you a loan.' }, { id: 's-clay', name: 'The clay one, as before', cost: 20, note: 'Worn at once', scarf: [0.34, 0.105, 0.05], line: 'Back to the old one. I kept it. I always keep it. People come back.' },
      { id: 'c-night', name: 'Coat in midnight', cost: 180, note: 'Worn at once', coat: [0.022, 0.028, 0.05], line: 'You will be invisible at parties. In a good way.' }, { id: 'c-red', name: 'Coat in oxblood', cost: 180, note: 'Worn at once', coat: [0.16, 0.022, 0.02], line: 'That coat has walked out of better rooms than this one. Keep up with it.' }, { id: 'c-field', name: 'Your old field coat', cost: 20, note: 'Worn at once', coat: [0.15, 0.135, 0.088], line: 'Mended at the elbow. You are welcome.' },
    ],
  },
  plants: {
    hello: ['Quietly, please. The big one by the wall has only just settled.', 'They like you. See? That one has turned round.', 'Everything here is alive, or is about to be, or was very well loved.'],
    asks: [['What would survive on a ship?', 'Something that does not mind being forgotten. I have a cactus that was raised by a bureau.'], ['Do they talk back?', 'Not in words. You learn to hear a fern being let down.']],
    wares: [{ id: 'cactus', name: 'A cactus with no illusions', cost: 18, note: 'For the ship', cheer: 0.4, line: 'Water it when you remember. It has seen worse than you.' }, { id: 'spice', name: 'A crate of tea seedlings', cost: 104, note: 'One unit of tea for the hold', cargo: ['tea', 1], line: 'Strictly speaking it is a crop. Strictly speaking it is delicious.' }],
  },
  books: {
    hello: ['Take your time. Nobody has ever bought the right book quickly.', 'We are sorted by how sad they are. Funny ones in the window, the rest go back a long way.', 'You have read everything already, I expect. But you have not read it here.'],
    asks: [['What are you reading?', 'A romance between two lighthouses. They have never met. I am on page nine hundred and I am in pieces.'], ['Do you sell anything about the makers?', 'Everybody asks. I sell what people thought about them, which is a longer shelf and a lonelier one.']],
    wares: [{ id: 'book', name: 'Whatever you recommend', cost: 12, note: 'Read on the spot', tip: 'lore', line: '' }, { id: 'chart', name: 'A folio of old charts', cost: 255, note: 'One unit of star charts for the hold', cargo: ['charts', 1], line: 'Three of these places are real. The fourth is somebody’s wife.' }],
  },
  pets: {
    hello: ['Careful where you step. We had nine snails this morning and I am a confident counter up to eight.', 'If it looks at you for more than three seconds, you own it. That is the law in here.', 'They are all friendly. Some of them are friendly at a distance.'],
    asks: [['What is in the covered cage?', 'Nothing. It is where I put the noise when it has been bad.'], ['Which one is the cleverest?', 'The one that is not in its cage.']],
    wares: [{ id: 'snail', name: 'A snail of your own', cost: 25, note: 'It is called Admiral', cheer: 0.5, line: 'Admiral will ride in your coat pocket. You will not feel it. In time you will feel it when it is not there.' }],
  },
  garage: {
    hello: ['If it floats, I can make it float worse. If you want it to float better, that is Thursday.', 'City cars are everybody’s. I just apologise to them.', 'You drive? You have the hands for it. I would know, I made some like that.'],
    asks: [['How high do they go?', 'Seven hundred metres, give or take a prayer. Hold Space. After that the air gets thin and so do the excuses.'], ['Can I leave one anywhere?', 'You can and you will. I go round on Sundays with a lamp and collect them. It is the best part of my week.']],
    wares: [{ id: 'car', name: 'Have a car brought round', cost: 0, note: 'It waits outside', line: 'Out front. It pulls a little toward the sea. We are nowhere near the sea.' }],
  },
  bar: {
    hello: ['What can I pour you that you will not drink?', 'Sit anywhere. That stool is taken, but he has been dead a while and he does not mind.', 'Evening. It is always evening in here. I painted the windows.'],
    asks: [['Heard anything?', 'I hear everything. I repeat about a third. Buy something and we can discuss which third.'], ['Is it always this quiet?', 'This is not quiet. This is people listening to each other pretend not to listen.']],
    wares: [{ id: 'drink', name: 'Something warm, and a tip', cost: 8, note: 'What sells where', tip: 'price', line: '' }, { id: 'round', name: 'A round for the house', cost: 90, note: 'They will remember it', cheer: 3, line: 'The android is buying! No, really. No, put it down first, then cheer.' }],
  },
  night: {
    hello: ['Good evening, stranger. Coats on the left, sorrows on the right, and nobody is asked twice about either.', 'Welcome in. Everybody here is here because they like it, or they would not get past me on the way to work.', 'You look like somebody who has been alone with the stars. It is the most common complaint we see.'],
    asks: [['What sort of house is this?', 'The oldest sort. People come to be held, or heard, or beaten at cards. What happens upstairs has a door on it, and the door has a very good lock. Down here there is music.'], ['Are they treated well?', 'They own the building, dear. All eleven of them. I am the one who is hired.']],
    wares: [{ id: 'song', name: 'Ask for a song', cost: 15, note: 'The band knows four', cheer: 0.5, line: 'The room goes quiet for it. It is about a ship that came back empty and was loved anyway. Somebody at the bar has something in both eyes.' }],
  },
  den: {
    hello: ['We are closed. We are always closed. What do you want?', 'You did not see a sign, so you did not come in, so I am not talking to you. Go on.', 'Laundry is Tuesdays.'],
    asks: [['Is any of this legal?', 'All of it is legal somewhere. It is a big galaxy. We are only a little out of place.'], ['Who are you?', 'Pipe fittings.']],
    wares: [
      { id: 'cores', name: 'An unlicensed AI core', cost: 640, note: 'One unit. Hide it well', cargo: ['cores', 1], line: 'It hums when it is happy. If it starts asking about you, tell it the truth. They can always tell.' },
      { id: 'spores', name: 'A tin of dream spores', cost: 290, note: 'One unit. Hide it well', cargo: ['spores', 1], line: 'Do not open it in a lift.' },
      { id: 'relics', name: 'A piece of monolith', cost: 455, note: 'One unit. Hide it well', cargo: ['relics', 1], line: 'It fell off. That is what we say about all of them. It fell off.' },
    ],
  },
  farm: {
    hello: ['Mind the marrows. They are at a difficult age.', 'Smell that? That is what a planet smells like when it is trying.', 'Forty storeys of people up there and not one of them knows what a turnip wants.'],
    asks: [['Why farm in a city?', 'Because they all said the ground here was finished. I do not like being told that about anybody.'], ['Can I help?', 'You can stand next to the beans. They come up faster if they think somebody is waiting.']],
    wares: [{ id: 'grain', name: 'A sack of grain, at the gate', cost: 41, note: 'One unit for the hold', cargo: ['grain', 1], line: 'Cheaper than the exchange and it has met the person who grew it.' }],
  },
  hall: {
    hello: ['Name? No, sorry, that is habit. Welcome to the quarter.', 'Forms are on the left. You do not need one. They are just nice forms.', 'If you are lost, I can help. If you are looking, that takes longer.'],
    asks: [['Who runs the quarter?', 'I do, in the sense that I have the key. Everybody else runs it in every other sense.'], ['Who is the statue?', 'We had a vote and could not agree, so it is whoever you like. Most people say it looks like their aunt.']],
    wares: [],
  },
};
export const LORE = [
  'You read: “The first people to cross the dark between arms of the galaxy took a cat. The cat is mentioned on every page of the log and the crew on none.”',
  'You read: “A city is a way of being alone that has excellent lighting.”',
  'You read: “When the makers left, they swept. Every floor we have found was swept. It is either very kind or very frightening.”',
  'You read: “To land well, imagine the ground would like to see you. It does not have to be true.”',
  'You read a recipe for soup that serves four thousand. Somebody has written in the margin: more salt.',
  'You read: “I asked the machine if it was sure. It said no. I have trusted it ever since.”',
  'You read the memoirs of a lighthouse keeper on a world with no sea. He is not sorry. He liked the stairs.',
  'You read: “Love is two people agreeing about which planet is home, and then moving.”',
];
/** People upstairs who have come down for a while. They talk. That is all that is on the page. */
export const COMPANY = [
  { name: 'Isaura', title: 'Eleven years in the house', line: 'Most of them only want somebody to say their name as if it mattered. So I do. It does, you know. That is the trick of it, there is no trick.', ask: 'And who says yours?', answer: 'Nobody has asked me that since the winter before last. Isaura, with the weight on the middle. Go on. ...Yes. Like that.' },
  { name: 'Corvin', title: 'Plays the low piano', line: 'An android! Sit by me. Everybody will think we are having a terribly interesting affair. We can talk about bridges, if you like bridges.', ask: 'I like bridges.', answer: 'I knew it. Nobody ever crosses to the other side of a person, either. They stand in the middle and admire the view. ...Suspension or arch? Think carefully. A great deal rides on this.' },
  { name: 'Petal-of-Nine', title: 'Dances, and does the accounts', line: 'I have forty minutes before I am needed and I would like to spend them on somebody who will not ask me what a person like me is doing in a place like this.', ask: 'What are the accounts like?', answer: 'Oh, now you are flirting. We cleared our roof in the spring. Next year, a garden on top of it. Come back and I will show you a tomato.' },
] as const;
