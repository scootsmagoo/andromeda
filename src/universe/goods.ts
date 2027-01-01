import type { ArmId } from './smallarms';
import type { BoostId } from './enclave-life';

/**
 * Things bought in shops: what each is, what it costs, how it looks, and what it does once it is yours. Plain data, and every one of them an
 * item in the pack like any other (items.ts takes them all in). `render/capital/shopgoods.ts` draws the shapes, `game/wares.ts` makes them work,
 * `game/capital/shop.ts` sells them. To add one: a line here with a shape that exists, and some `does`. Ids are for ever, they are in saves.
 */
type Tint = readonly [number, number, number];
/** Where on the android something is worn. One thing to a place. */
export type Slot = 'hat' | 'face' | 'neck' | 'coat' | 'back' | 'shoulder' | 'hand' | 'paint';
export const SLOT_NAME: Record<Slot, string> = { hat: 'Hat', face: 'Face', neck: 'Neck', coat: 'Coat', back: 'Back', shoulder: 'Shoulder', hand: 'Hand', paint: 'Paint' };
export const SLOTS = Object.keys(SLOT_NAME) as Slot[];
/** How cloth or paint is figured. */
export const PATTERN = { plain: 0, stripes: 1, checks: 2, stars: 3, waves: 4, flames: 5 } as const;
export type Pattern = keyof typeof PATTERN;
export type Does =
  /** Worn, and seen on the android from behind and by everybody. `paint` goes on the hull itself. */ | { wear: Slot; pattern?: Pattern; /** Of paint: how much like metal, and how polished, 0 to 1. */ metal?: number; gloss?: number }
  /** Eaten or drunk: shares of a full hull, shield and tank; seconds of floating; something that goes on for a while. */ | { eat: { hull?: number; shield?: number; fuel?: number; float?: number; boost?: BoostId }; say: string }
  /** A book, by number of its page in BOOKS. */ | { read: string }
  /** Something that works when it is used: game/wares.ts knows each word. `n` tells several of a sort apart. */ | { toy: 'beetle' | 'marcher' | 'bubbles' | 'rocket' | 'fountain' | 'tune' | 'glider' | 'top' | 'camera' | 'crackers'; n?: number }
  /** An animal of a sort, or something that believes it is one. Goes where you go. */ | { pet: 'cat' | 'hen' | 'dog' | 'moth' }
  /** Something out of items.ts, and so many of it. */ | { item: string; n: number }
  | { arm: ArmId }
  /** To be looked at. Stands on a shelf at home with the rest of what one has collected. */ | { keep: true };
/** Which shops have it. */
export type Trade = 'hats' | 'tailor' | 'paint' | 'books' | 'toys' | 'music' | 'fireworks' | 'maps' | 'bakery' | 'cafe' | 'sweets' | 'tools' | 'optics' | 'pets' | 'gifts' | 'home' | 'curios' | 'arms' | 'chemist' | 'flowers' | 'lamps' | 'umbrellas' | 'jewels' | 'under';
export interface Good {
  id: string; name: string; at: readonly Trade[]; /** Credits, before anybody has argued. */ price: number; shape: string; tint: Tint; /** A second colour. */ two: Tint; glow?: number;
  /** What it is for, in one plain sentence. */ note: string; /** What somebody who sells it says about it. */ talk: string; does: Does;
  /** Whom it would please as a present: a word or two that turns up in what people do and say. */ likes?: string; /** Not on the Ministry's list: under the counter wherever his flags fly. */ off?: true;
}
const g = (id: string, name: string, at: Trade | readonly Trade[], price: number, shape: string, tint: Tint, two: Tint, does: Does, note: string, talk: string, o: Partial<Good> = {}): Good => ({ id, name, at: typeof at === 'string' ? [at] : at, price, shape, tint, two, does, note, talk, ...o });
const BRASS: Tint = [0.55, 0.36, 0.12], CREAM: Tint = [0.7, 0.64, 0.52], INK: Tint = [0.03, 0.032, 0.04], RED: Tint = [0.5, 0.05, 0.035], TEAL: Tint = [0.04, 0.3, 0.32], WOOD: Tint = [0.26, 0.14, 0.06], GREEN: Tint = [0.08, 0.24, 0.07], PLUM: Tint = [0.26, 0.05, 0.22], GOLD: Tint = [0.72, 0.45, 0.1], PINK: Tint = [0.72, 0.28, 0.36], BLUE: Tint = [0.06, 0.16, 0.45], GREY: Tint = [0.3, 0.3, 0.31], ORANGE: Tint = [0.7, 0.24, 0.03];
export const GOODS: readonly Good[] = [
  // ---- Hats. An android with a hat is a person with opinions.
  g('g_bowler', 'Bowler', 'hats', 60, 'bowler', INK, RED, { wear: 'hat' }, 'A hard round hat. Wear it from the Pack page.', 'It was made for a banker. The banker fell. The hat did not.'),
  g('g_topper', 'Top hat', 'hats', 140, 'topper', INK, PLUM, { wear: 'hat' }, 'A tall silk hat for people who are not afraid of doorways.', 'Adds twenty centimetres. Of hat, mind you. The rest you bring yourself.'),
  g('g_straw', 'Straw boater', 'hats', 35, 'boater', [0.66, 0.5, 0.22], BLUE, { wear: 'hat' }, 'A flat straw hat with a ribbon.', 'There has never been a sunny day on this street. People buy it all the same. I find that moving.'),
  g('g_bobble', 'Bobble hat', 'hats', 28, 'bobble', RED, CREAM, { wear: 'hat' }, 'Knitted, warm, with a bobble.', 'My sister knits them. She cannot count, so no two fit alike. Yours is that one. I can tell.'),
  g('g_wide', 'Wide felt hat', 'hats', 75, 'widehat', [0.2, 0.09, 0.05], GOLD, { wear: 'hat' }, 'A hat with enough brim to hide under.', 'The cameras look down. Think about it. I did not say anything.'),
  g('g_fez', 'Tasselled cap', 'hats', 48, 'fez', [0.42, 0.03, 0.04], GOLD, { wear: 'hat' }, 'A short round cap with a tassel.', 'The tassel goes on the left for weddings. On the right, people will ask you about carpets.'),
  g('g_crownlet', 'Paper crown', ['hats', 'toys'], 9, 'crown', GOLD, RED, { wear: 'hat' }, 'A paper crown. Nobody is fooled.', 'Strictly, only one person may wear a crown. So these are printed “party hat” inside. Look. Party hat.', { off: true }),
  g('g_flowerhat', 'Hat with a garden on it', 'hats', 160, 'flowerhat', GREEN, PINK, { wear: 'hat' }, 'A broad hat with real flowers growing round it.', 'You water it from above. Or go out in the rain and call it gardening.'),
  g('g_propeller', 'Propeller cap', ['hats', 'toys'], 42, 'propeller', BLUE, [0.75, 0.6, 0.05], { wear: 'hat' }, 'A cap with a propeller that turns when you run.', 'It does not fly. I have to say so, because of the boy in the picture over there.'),
  g('g_lamphat', 'Lamp hat', ['hats', 'lamps'], 88, 'lamphat', INK, [1, 0.7, 0.32], { wear: 'hat' }, 'A hat with a lit lamp on it.', 'For reading in the street. Or being seen from the next one.', { glow: 0.6 }),
  // ---- On the face
  g('g_monocle', 'Monocle', ['optics', 'jewels'], 54, 'monocle', GOLD, [0.6, 0.7, 0.75], { wear: 'face' }, 'One round glass on a chain.', 'People will assume you have inherited something.'),
  g('g_specs', 'Round spectacles', 'optics', 45, 'specs', BRASS, [0.6, 0.7, 0.75], { wear: 'face' }, 'Two round glasses. Your eyes are lenses already, so this makes four.', 'You do not need them. Nobody who looks good in glasses needs them.'),
  g('g_shades', 'Dark glasses', 'optics', 66, 'shades', INK, INK, { wear: 'face' }, 'Dark glasses for lights that stay on all night.', 'I sell most of these after dark. I stopped asking.'),
  g('g_moustache', 'Moustache', ['hats', 'toys', 'umbrellas'], 22, 'moustache', [0.12, 0.05, 0.02], INK, { wear: 'face' }, 'A large moustache, with a clip.', 'Horsehair. We told the horse it was for a good cause.'),
  g('g_halfmask', 'Evening mask', ['tailor', 'curios', 'hats'], 95, 'halfmask', [0.5, 0.04, 0.1], GOLD, { wear: 'face' }, 'Half a mask, for evenings when you would sooner not be you.', 'It hides everything except that you have something to hide.', { off: true }),
  // ---- Round the neck
  g('g_scarfred', 'Red wool scarf', 'tailor', 30, 'scarf', [0.5, 0.03, 0.025], CREAM, { wear: 'neck' }, 'A long scarf in red wool.', 'Good wool. Goes with everything you have not got on.'),
  g('g_scarfnight', 'Scarf of stars', 'tailor', 78, 'scarf', [0.03, 0.05, 0.2], GOLD, { wear: 'neck', pattern: 'stars' }, 'A midnight scarf with small gold stars in it.', 'The stars are in the right places. Somebody checked, and then somebody asked her to stop.'),
  g('g_scarfbee', 'Striped scarf', 'tailor', 44, 'scarf', [0.66, 0.42, 0.03], INK, { wear: 'neck', pattern: 'stripes' }, 'A scarf in broad stripes.', 'Wasps take you for a friend. Or a rival. It depends on the wasp.'),
  g('g_scarfgreen', 'Moss scarf', 'tailor', 38, 'scarf', [0.1, 0.2, 0.05], CREAM, { wear: 'neck', pattern: 'checks' }, 'A soft green scarf in a small check.', 'The closest thing to grass in nine kilometres.'),
  // ---- Coats
  g('g_coatred', 'Scarlet coat', 'tailor', 180, 'coat', [0.44, 0.025, 0.025], GOLD, { wear: 'coat' }, 'A scarlet coat. People will remember having seen you.', 'If you want to be overlooked I have a grey. If you want to be looked at, I have this, and only the one.'),
  g('g_coatpin', 'Pinstripe coat', 'tailor', 220, 'coat', [0.035, 0.045, 0.085], [0.45, 0.45, 0.42], { wear: 'coat', pattern: 'stripes' }, 'A dark coat with fine straight stripes.', 'Every stripe passed by the Ministry. They came with a ruler. Two of them. Two rulers.'),
  g('g_coatcheck', 'Check coat', 'tailor', 150, 'coat', [0.34, 0.19, 0.06], [0.1, 0.05, 0.03], { wear: 'coat', pattern: 'checks' }, 'A loud check coat.', 'You do not wear this. You and it arrive together.'),
  g('g_coatstar', 'Coat of evening', 'tailor', 340, 'coat', [0.06, 0.025, 0.14], [0.75, 0.66, 0.9], { wear: 'coat', pattern: 'stars' }, 'A violet coat with stars worked into the cloth.', 'My mother made the first, for a singer. The singer never paid. We have always called that advertising.'),
  g('g_coatsea', 'Sea coat', 'tailor', 190, 'coat', [0.02, 0.16, 0.2], [0.35, 0.6, 0.6], { wear: 'coat', pattern: 'waves' }, 'A green-blue coat with a pattern like water.', 'Nobody who buys it has been to sea. You have, have you? Then you may have it for what it cost.'),
  g('g_coatbend', 'Coat cut on the bend', 'tailor', 260, 'coat', [0.5, 0.2, 0.3], [0.05, 0.25, 0.24], { wear: 'coat', pattern: 'waves' }, 'Cut in curves throughout. There is not a straight seam in it.', 'Keep your voice down. There is not one straight line in it. Not one. I have gone over it and wept.', { off: true }),
  // ---- On the back and the shoulder
  g('g_cape', 'Short cape', 'tailor', 130, 'cape', [0.36, 0.02, 0.05], GOLD, { wear: 'back' }, 'A cape to the waist. It moves when you do.', 'Turn round quickly in it once, by yourself, at home. That is what it is for.'),
  g('g_wings', 'Paper wings', ['toys', 'umbrellas'], 85, 'wings', CREAM, [0.6, 0.25, 0.1], { wear: 'back' }, 'Painted paper wings on a harness.', 'From a school play. The play was stopped at the second act. The wings were very good.', { off: true }),
  g('g_rucksack', 'Canvas rucksack', ['maps', 'tools'], 64, 'rucksack', [0.24, 0.22, 0.1], [0.3, 0.14, 0.05], { wear: 'back' }, 'A canvas bag with a rolled blanket. Your pack never fills, so this is for looks.', 'You will not need the room. You will like the straps.'),
  g('g_keyback', 'Winding key', ['toys', 'curios'], 58, 'bigkey', GOLD, BRASS, { wear: 'back' }, 'A large brass key for the middle of the back. It turns as you walk.', 'It does nothing. It makes the children so happy, though, and some of the robots so thoughtful.'),
  g('g_parrot', 'Brass parrot', ['toys', 'pets', 'curios'], 210, 'parrot', [0.05, 0.3, 0.12], GOLD, { wear: 'shoulder' }, 'A clockwork parrot for the shoulder. It looks at whatever you look at.', 'It used to talk. It repeated things. We have had that seen to.'),
  g('g_epaulettes', 'One epaulette', ['tailor', 'curios'], 40, 'epaulette', GOLD, RED, { wear: 'shoulder' }, 'A single gold epaulette. The other one is being held as evidence.', 'With two you would be impersonating an officer. With one you are only untidy.'),
  // ---- In the hand
  g('g_umbrella', 'Black umbrella', 'umbrellas', 32, 'umbrella', INK, INK, { wear: 'hand' }, 'Held over your head. It keeps the rain off and the cameras guessing.', 'Opens every time. Shuts when it is ready.'),
  g('g_umbred', 'Poppy umbrella', 'umbrellas', 55, 'umbrella', [0.55, 0.04, 0.03], INK, { wear: 'hand' }, 'A scarlet umbrella with a black heart to it.', 'From above, a street of these is a field. That is why there was a letter about it.'),
  g('g_umsun', 'Sun umbrella', 'umbrellas', 70, 'umbrella', [0.74, 0.46, 0.05], CREAM, { wear: 'hand' }, 'Yellow above, and the sky painted underneath.', 'Look up when it rains. Inside it is always four in the afternoon.'),
  g('g_umlamp', 'Lantern umbrella', ['umbrellas', 'lamps'], 120, 'umbrella', TEAL, [1, 0.66, 0.3], { wear: 'hand' }, 'An umbrella with small lamps hung round its edge.', 'For two. One can see who one is talking to.', { glow: 0.5 }),
  g('g_balloon', 'Balloon', ['toys', 'sweets', 'umbrellas'], 6, 'balloon', [0.7, 0.05, 0.08], CREAM, { wear: 'hand' }, 'A balloon on a string. It follows along.', 'It lasts until something sharp. Same as the rest of us.'),
  g('g_balloonb', 'Blue balloon', ['toys', 'sweets'], 6, 'balloon', [0.05, 0.25, 0.65], CREAM, { wear: 'hand' }, 'A balloon on a string, in blue.', 'The blue ones are calmer.'),
  g('g_cane', 'Silver cane', ['umbrellas', 'jewels'], 90, 'cane', INK, [0.6, 0.6, 0.62], { wear: 'hand' }, 'A walking cane with a silver fox for a handle.', 'You do not lean on it. You point with it, at things you are not going to buy.'),
  g('g_lantern', 'Hand lantern', 'lamps', 46, 'lantern', BRASS, [1, 0.62, 0.25], { wear: 'hand' }, 'A brass lantern, carried lit.', 'The flame is a picture of a flame. The warmth I cannot account for.', { glow: 0.8 }),
  // ---- Paint for the hull
  g('p_gold', 'Gold leaf finish', 'paint', 900, 'pot', [0.85, 0.5, 0.12], INK, { wear: 'paint', metal: 1, gloss: 0.85 }, 'Covers your hull in gold leaf.', 'You will have to walk slower. Not because of the weight. Because of how it looks.'),
  g('p_chrome', 'Mirror chrome', 'paint', 620, 'pot', [0.72, 0.73, 0.75], INK, { wear: 'paint', metal: 1, gloss: 0.97 }, 'A mirror finish for your hull.', 'You become the street you are standing in. Some find it restful.'),
  g('p_cherry', 'Cherry enamel', 'paint', 240, 'pot', [0.5, 0.015, 0.02], INK, { wear: 'paint', gloss: 0.9 }, 'Deep red enamel for your hull, polished.', 'Four coats, two days. Or we do it now and I say four coats.'),
  g('p_teal', 'Peacock enamel', 'paint', 240, 'pot', [0.01, 0.2, 0.23], INK, { wear: 'paint', gloss: 0.9 }, 'Blue-green enamel for your hull, polished.', 'In the shade it is blue. In company it is green.'),
  g('p_black', 'Lamp black', 'paint', 200, 'pot', [0.012, 0.012, 0.014], GREY, { wear: 'paint', gloss: 0.35 }, 'A soft black that gives nothing back.', 'We sold forty litres to one gentleman last month. He did not say what for. Nobody has seen him since, and how would they.'),
  g('p_pink', 'Sugar pink', 'paint', 180, 'pot', [0.72, 0.26, 0.34], INK, { wear: 'paint', gloss: 0.7 }, 'Cheerful pink for your hull.', 'The bravest colour we make.'),
  g('p_moss', 'Moss and lichen', 'paint', 210, 'pot', [0.13, 0.2, 0.06], INK, { wear: 'paint', gloss: 0.15, pattern: 'waves' }, 'Your hull as it would be after two hundred years in a wood.', 'You will find birds become friendlier.'),
  g('p_night', 'Night sky', 'paint', 480, 'pot', [0.02, 0.03, 0.13], [0.85, 0.85, 1], { wear: 'paint', gloss: 0.8, pattern: 'stars' }, 'Dark blue with stars, all over.', 'I put in one that is not there. In four years nobody has found it.'),
  g('p_flame', 'Flames', 'paint', 320, 'pot', [0.045, 0.045, 0.05], [0.9, 0.24, 0.02], { wear: 'paint', gloss: 0.9, pattern: 'flames' }, 'Black, with flames up the legs.', 'It makes you go faster. I am obliged to say that it does not.'),
  g('p_harle', 'Harlequin', 'paint', 360, 'pot', [0.6, 0.46, 0.1], [0.08, 0.2, 0.42], { wear: 'paint', gloss: 0.75, pattern: 'checks' }, 'Diamonds in two colours from head to foot.', 'None of the diamonds is quite square. It took the boy who did the first one a week to do that on purpose.', { off: true }),
  g('p_china', 'Factory white', 'paint', 40, 'pot', [0.7, 0.68, 0.64], ORANGE, { wear: 'paint', gloss: 0.55, metal: -1 }, 'Takes everything off and puts back what you came with.', 'Nobody asks for this until they do.'),
  // ---- Books one can read
  g('b_trees', 'How to Look at a Tree', 'books', 18, 'book', GREEN, CREAM, { read: 'trees' }, 'A short guide, for people who have not seen one.', 'It sells to people who have moved to the ninetieth floor.', { likes: 'garden' }),
  g('b_soup', 'Soup for One Hundred Floors', 'books', 22, 'book', ORANGE, CREAM, { read: 'soup' }, 'Recipes by lift.', 'The recipe on page forty caused a wedding.', { likes: 'cook' }),
  g('b_curve', 'The Curve', 'books', 60, 'book', PLUM, GOLD, { read: 'curve' }, 'An essay on why rivers do not hurry. Not on the Ministry’s list.', 'I have never seen this book. It is forty pages and the last one made me sit down. I have never seen it.', { off: true }),
  g('b_blinds', 'A Straight Man', 'books', 12, 'book', INK, GOLD, { read: 'blinds' }, 'The life of the Paramount, in his own words, all of which are long.', 'We must stock forty. We have stocked the same forty for eleven years.'),
  g('b_lift', 'Murder Between Floors', 'books', 16, 'book', RED, CREAM, { read: 'lift' }, 'A detective story set in a lift.', 'Do not read the back. The fool who wrote the back wrote who did it.', { likes: 'clerk' }),
  g('b_manners', 'Manners for Machines', 'books', 20, 'book', TEAL, CREAM, { read: 'manners' }, 'Advice to androids, by an android.', 'You have probably no need of it. That is from chapter one.'),
  g('b_weather', 'Poems About Weather', 'books', 24, 'book', BLUE, CREAM, { read: 'weather' }, 'Twelve poems, one for each kind of rain.', 'She lived under the roof. She could hear which kind it was.'),
  g('b_stars', 'Places to Be Lost In', ['books', 'maps'], 26, 'book', [0.1, 0.05, 0.25], GOLD, { read: 'stars' }, 'A traveller on eleven worlds and how he got home from nine.', 'The chapter on gas giants is short.', { likes: 'pilot' }),
  // ---- Maps
  g('m_city', 'Map of the Metropole', ['maps', 'books'], 15, 'map', CREAM, RED, { read: 'metropole' }, 'The sixteen wards and what there is in each.', 'It is accurate to within one demolition.'),
  g('m_under', 'Map of what is left out', 'maps', 45, 'map', [0.1, 0.1, 0.12], GOLD, { read: 'leftout' }, 'What the ordinary map does not show.', 'Hold the other one up to the light and lay this on top. I did not say that and you did not buy this.', { off: true }),
  // ---- Toys that work
  g('t_beetle', 'Wind-up beetle', 'toys', 24, 'beetle', [0.03, 0.22, 0.13], GOLD, { toy: 'beetle' }, 'Wind it up and it goes for a walk.', 'Go on, wind that one. He always turns left. He has never said why.', { likes: 'child' }),
  g('t_marcher', 'Clockwork marcher', 'toys', 30, 'marcher', [0.2, 0.2, 0.22], RED, { toy: 'marcher' }, 'Marches in a perfectly straight line until it meets something.', 'It is the official toy. He falls over at the end of the table. I am not allowed to sell it with a table.', { likes: 'child' }),
  g('t_bubbles', 'Bubble pipe', 'toys', 12, 'pipe', [0.55, 0.2, 0.1], CREAM, { toy: 'bubbles' }, 'Blows bubbles. It never runs out.', 'A bubble is a perfect sphere. The Ministry has been asked whether that counts. We are waiting.', { likes: 'child' }),
  g('t_glider', 'Paper glider', ['toys', 'books'], 4, 'glider', CREAM, RED, { toy: 'glider' }, 'Throws further than you would think.', 'Folded from old forms. That one is a refusal. They fly best.', { likes: 'child' }),
  g('t_top', 'Humming top', 'toys', 14, 'top', BLUE, [0.75, 0.55, 0.05], { toy: 'top' }, 'Spins for a minute and hums one note.', 'It hums an A. The tuner from the opera buys his here.', { likes: 'child' }),
  // ---- Fireworks
  g('f_rocket', 'Rocket, red', ['fireworks', 'toys'], 10, 'rocket', [0.7, 0.06, 0.03], CREAM, { toy: 'rocket', n: 0 }, 'Stand back. Goes up, opens out in red.', 'Point it away from the Ministry. They took it personally, last time.'),
  g('f_rocketg', 'Rocket, gold rain', 'fireworks', 16, 'rocket', [0.8, 0.5, 0.06], CREAM, { toy: 'rocket', n: 1 }, 'Goes up and comes down slowly, in gold.', 'People stop talking. Three seconds. You cannot get that anywhere else for the money.'),
  g('f_rocketb', 'Rocket, peacock', 'fireworks', 22, 'rocket', [0.03, 0.4, 0.5], CREAM, { toy: 'rocket', n: 2 }, 'Two rings, one inside the other, blue and green.', 'This is the one you keep for the night it goes well.'),
  g('f_fountain', 'Silver fountain', 'fireworks', 18, 'candle', [0.6, 0.6, 0.65], BLUE, { toy: 'fountain' }, 'Stands on the ground and pours upwards for a quarter of a minute.', 'You could read by it. You would not, but you could.'),
  g('f_crackers', 'String of crackers', 'fireworks', 8, 'crackers', RED, GOLD, { toy: 'crackers' }, 'Forty small bangs in a row.', 'Not near soldiers. They always join in.'),
  // ---- Music
  g('u_box1', 'Music box, a lullaby', ['music', 'gifts'], 55, 'musicbox', WOOD, GOLD, { toy: 'tune', n: 0 }, 'Plays a lullaby.', 'Every box has its own temper. This one slows down at the sad part. I have tried to mend it. I have stopped.', { likes: 'mother' }),
  g('u_box2', 'Music box, a polka', 'music', 55, 'musicbox', RED, GOLD, { toy: 'tune', n: 1 }, 'Plays a polka, at a polka’s pace.', 'Good for washing up. Fatal for soup.'),
  g('u_box3', 'Music box, a march', 'music', 20, 'musicbox', INK, GOLD, { toy: 'tune', n: 2 }, 'Plays the Dominion’s march. It has one wrong note.', 'It is approved. The wrong note is where the pin broke, in every one, by chance. By chance, I say.'),
  g('u_box4', 'Music box, the river song', 'music', 95, 'musicbox', TEAL, GOLD, { toy: 'tune', n: 3 }, 'Plays an old song about a river. People used to sing it here.', 'Shut the door first. There. People of a certain age cry, and then they buy two.', { off: true }),
  // ---- To eat and drink
  g('e_bun', 'Cinnamon bun', ['bakery', 'cafe'], 5, 'bun', [0.45, 0.22, 0.07], CREAM, { eat: { hull: 0.2 }, say: 'Warm all the way through' }, 'Mends a fifth of your hull. Nobody knows why it works on androids.', 'The spiral goes the other way from the baker’s over the road. That is the whole quarrel.', { likes: 'cook' }),
  g('e_loaf', 'Long loaf', 'bakery', 4, 'loaf', [0.5, 0.28, 0.09], CREAM, { eat: { hull: 0.15, shield: 0.1 }, say: 'Crust everywhere' }, 'A little hull and a little shield.', 'Straight, as the law requires. It bends when it is hot. We sell it cold.'),
  g('e_pie', 'Hand pie', ['bakery', 'cafe'], 9, 'pie', [0.52, 0.3, 0.1], RED, { eat: { hull: 0.3 }, say: 'Hot in the middle, as promised' }, 'Mends a third of your hull.', 'What is in it? Pie is in it.'),
  g('e_cake', 'Slice of moon cake', ['bakery', 'cafe', 'sweets'], 12, 'cake', [0.7, 0.62, 0.66], PLUM, { eat: { shield: 0.5 }, say: 'Lighter than it looked' }, 'Fills half your shield.', 'It has eleven layers. Nine is traditional. I had had some news.', { likes: 'child' }),
  g('e_coffee', 'Black coffee', 'cafe', 4, 'cup', [0.06, 0.03, 0.015], CREAM, { eat: { boost: 'brisk' }, say: 'You can hear colours' }, 'You walk and run faster for 5 minutes.', 'The machine is older than the building. The building was put up round it.'),
  g('e_tea', 'Smoked tea', 'cafe', 4, 'cup', [0.3, 0.13, 0.03], CREAM, { eat: { boost: 'quick' }, say: 'Everything can wait a minute' }, 'Your shield refills faster for 5 minutes.', 'Sit down for it. It knows if you are standing.'),
  g('e_cloud', 'Cloud float', ['cafe', 'sweets'], 14, 'glass', [0.5, 0.65, 0.85], CREAM, { eat: { float: 45 }, say: 'Your feet would like a word' }, 'You float for most of a minute.', 'Hold on to the rail for the first sip. That is what the rail is for.'),
  g('e_fizz', 'Jet fizz', ['cafe', 'sweets', 'chemist'], 11, 'bottle', [0.15, 0.55, 0.3], CREAM, { eat: { fuel: 1, boost: 'float' }, say: 'It went up your nose, and you have none' }, 'Fills the jet tank, and it burns slower for 5 minutes.', 'Do not shake it. I do not say that for the bottle. I say it for the ceiling.'),
  g('e_glowdrop', 'Glow drops', 'sweets', 10, 'jar', [0.3, 0.8, 0.5], CREAM, { eat: { boost: 'glow' }, say: 'You could be read by' }, 'You light up the dark around you for 7 minutes.', 'Not before hide and seek.', { glow: 0.6, likes: 'child' }),
  g('e_humbug', 'Humbugs', 'sweets', 3, 'jar', [0.06, 0.05, 0.05], CREAM, { eat: { hull: 0.08 }, say: 'Minty. Loud' }, 'A bag of striped sweets. Mends you very slightly.', 'Straight stripes this side of the jar, twisted ones behind. Which would you like? I see. Me too.', { likes: 'child' }),
  g('e_choc', 'Box of chocolates', ['sweets', 'gifts'], 28, 'box', PLUM, GOLD, { eat: { hull: 0.25, shield: 0.25 }, say: 'You had the good one' }, 'Mends hull and shield a quarter each, or makes somebody’s day.', 'For yourself? No? It is all right either way. I have a small box for “no”.', { likes: 'everybody' }),
  g('e_hot', 'Pepper noodles', 'cafe', 8, 'bowl', [0.55, 0.1, 0.02], CREAM, { eat: { hull: 0.1, boost: 'honed' }, say: 'Something in you has been lit' }, 'Everything you fire hits harder for 10 minutes.', 'There are three strengths. This is the first. We do not speak to the third.'),
  // ---- Presents and things for the house
  g('h_vase', 'Crooked vase', ['gifts', 'home'], 48, 'vase', TEAL, GOLD, { keep: true }, 'Leans. Stands on your shelf at home.', 'It leans because he sneezed. He signed it, though. That is art.', { off: true, likes: 'old' }),
  g('h_clock', 'Cuckoo clock', ['gifts', 'home', 'curios'], 130, 'clock', WOOD, CREAM, { keep: true }, 'For the shelf at home. It is right about the hour and wrong about the bird.', 'The bird is a robin. We had a good price on robins.'),
  g('h_globe', 'Snow globe of the city', 'gifts', 20, 'globe', [0.5, 0.6, 0.7], INK, { keep: true }, 'The Metropole, with snow, which it does not get.', 'Shake it. There. That is the only weather he has not had a letter about.', { likes: 'child' }),
  g('h_bust', 'Bust of the Paramount', ['gifts', 'curios'], 15, 'bust', [0.5, 0.48, 0.44], GOLD, { keep: true }, 'Small, plaster, and looking to the left.', 'Every house must have one. Most people find it stops a door.'),
  g('h_teapot', 'Teapot', ['home', 'gifts'], 36, 'teapot', [0.5, 0.18, 0.08], CREAM, { keep: true }, 'A round teapot for your house.', 'It pours round corners. All teapots do. We do not point that out.', { likes: 'old' }),
  g('h_cushion', 'Good cushion', 'home', 25, 'cushion', PLUM, GOLD, { keep: true }, 'Soft, square when new.', 'Nobody has ever been sorry to own one more cushion.', { likes: 'old' }),
  g('h_lampshade', 'Paper moon lamp', ['home', 'lamps'], 70, 'moonlamp', [1, 0.8, 0.5], CREAM, { keep: true }, 'A lamp like a small moon.', 'In the dark you will forget that it is paper. So did the cat.', { glow: 0.7 }),
  g('h_ring', 'Copper ring', 'jewels', 65, 'ring', [0.7, 0.26, 0.1], TEAL, { keep: true }, 'A plain ring with one green stone. Better given than kept.', 'People come in for gold and ask. Then they come back alone for this.', { likes: 'everybody' }),
  g('h_locket', 'Silver locket', 'jewels', 110, 'locket', [0.62, 0.62, 0.65], BLUE, { keep: true }, 'Room inside for one small picture.', 'I never ask whose picture. I do cut it to fit, so I see them all.', { likes: 'mother' }),
  g('h_flowers', 'Bunch of flowers', ['flowers', 'gifts'], 12, 'bunch', PINK, GREEN, { keep: true }, 'Cut this morning on the roof. Give them to somebody.', 'Take them like this, heads down, as if you did not mind. Then hold them up at the last moment.', { likes: 'everybody' }),
  g('h_fern', 'Fern in a pot', ['flowers', 'home'], 18, 'fern', GREEN, [0.5, 0.2, 0.08], { keep: true }, 'Asks for water and nothing else.', 'They unroll. Once you have seen one unroll you will be back for another, and that is how I eat.', { likes: 'garden' }),
  g('h_seeds', 'Packet of seeds', 'flowers', 6, 'packet', [0.6, 0.5, 0.1], GREEN, { item: 'featherseed', n: 3 }, 'Three feather seeds, for your garden.', 'What will come up? That is rather the point of it.', { likes: 'garden' }),
  // ---- Animals, or near enough
  g('a_cat', 'Tin cat', 'pets', 260, 'cat', [0.3, 0.3, 0.33], ORANGE, { pet: 'cat' }, 'Follows you, when it cares to. Sits when you stop.', 'I should warn you that it has already decided.'),
  g('a_hen', 'Brass hen', 'pets', 180, 'hen', [0.6, 0.38, 0.1], RED, { pet: 'hen' }, 'Follows you everywhere, with remarks.', 'She lays a small power cell, now and then, if she has walked enough. She is very surprised each time.'),
  g('a_dog', 'Six-legged dog', 'pets', 340, 'dog', [0.34, 0.18, 0.07], CREAM, { pet: 'dog' }, 'Follows you at a run. Likes everybody.', 'He was a mistake at the works. Two kits in one box. Look at him. Best mistake they ever made.'),
  g('a_moth', 'Lamp moth', ['pets', 'lamps'], 220, 'moth', [0.6, 0.55, 0.8], [1, 0.8, 0.5], { pet: 'moth' }, 'A large soft moth that flies about your shoulder, and glows.', 'They choose a light and stay with it. She has been looking at your eyes since you came in.', { glow: 0.5 }),
  // ---- Useful things
  g('x_patch', 'Repair patches, three', ['chemist', 'tools'], 130, 'tin', [0.55, 0.5, 0.44], TEAL, { item: 'patch', n: 3 }, 'Three repair patches. Each mends half your hull.', 'Put one on before you need it and you will never need it. That is not true, but it sells them.'),
  g('x_charge', 'Shield charge', ['chemist', 'arms'], 65, 'canister', [0.12, 0.4, 0.75], INK, { item: 'charge', n: 1 }, 'One full shield in a tin.', 'Keep it out of the sun, and out of reach of anybody you have annoyed.', { glow: 0.5 }),
  g('x_fuel', 'Can of jet fuel', ['tools', 'chemist'], 34, 'jerry', [0.55, 0.2, 0.04], INK, { item: 'fuelcan', n: 1 }, 'Fills the jetpack once.', 'The last shop with a roof sold these next to the lamps. You will notice we have a roof.'),
  g('x_bomb', 'Blasting charge', ['tools', 'arms'], 95, 'canister', [0.6, 0.12, 0.04], INK, { item: 'bomb', n: 1 }, 'For rock.', 'What sort of rock? No. Do not tell me. Rock.'),
  g('x_cell', 'Power cell', 'tools', 95, 'canister', [0.12, 0.42, 0.6], GREY, { item: 'powercell', n: 1 }, 'A charged power cell, for making things.', 'The little light should be on. If it is off, shake it. If it is on, do not shake it.', { glow: 0.5 }),
  g('x_wire', 'Coil of wire', 'tools', 32, 'coil', [0.5, 0.2, 0.06], INK, { item: 'wiring', n: 1 }, 'Wiring, already untangled. That is what you pay for.', 'Eight metres, more or less. I cut generous.'),
  g('x_camera', 'Box camera', ['optics', 'gifts'], 150, 'camera', INK, BRASS, { toy: 'camera' }, 'Photographs what you are looking at. The pictures hang in your house.', 'It sees what you see and remembers it longer.'),
  g('w_scatter', 'Scatter gun', 'arms', 900, 'gun', INK, WOOD, { arm: 'scatter' }, 'Settles arguments in small rooms.', 'You did not hear it from me, but aiming is a habit for people with time.'),
  g('w_carbine', 'Carbine', 'arms', 1400, 'gun', [0.12, 0.13, 0.1], BRASS, { arm: 'carbine' }, 'Quick, accurate and light enough to carry all day.', 'The garrison has the same one. Theirs pulls to the right. They like that.'),
  g('w_arc', 'Arc thrower', 'arms', 3200, 'gun', [0.1, 0.16, 0.28], [0.4, 0.8, 1], { arm: 'arc' }, 'Lightning that jumps from one to the next.', 'Indoors, take your hat off first.', { off: true }),
  // ---- Left luggage, lost opinions
  g('c_idol', 'Small idol', 'curios', 310, 'idol', [0.36, 0.26, 0.12], GOLD, { item: 'idol', n: 1 }, 'Somebody kept this by the bed.', 'It came out of a demolition. It was wrapped in three shirts.'),
  g('c_shard', 'Old shard', 'curios', 115, 'shard', [0.12, 0.3, 0.3], GOLD, { item: 'shard', n: 1 }, 'Part of a sentence in a language nobody speaks.', 'I have four pieces. They are not from the same sentence. One of them is funny, though, you can tell.', { glow: 0.3 }),
  g('c_button', 'Uniform button', ['curios', 'under'], 7, 'button', GOLD, INK, { keep: true }, 'Off somebody’s uniform. He has not asked for it back.', 'There are six on a tunic. I have had nineteen in this week. I find that hopeful.', { likes: 'rising' }),
  g('c_ruler', 'Bent ruler', ['curios', 'under'], 30, 'ruler', [0.6, 0.45, 0.16], INK, { keep: true }, 'A Ministry ruler, bent. People who know will know.', 'Put it in your window and somebody will wave at you who never waved before.', { off: true, likes: 'rising' }),
  g('c_leaflet', 'Bundle of leaflets', 'under', 25, 'packet', CREAM, RED, { read: 'leaflet' }, 'Printed at night by somebody who cannot spell “tyranny”.', 'Under the cabbages, please. No, the other cabbages.', { off: true }),
  g('c_boot', 'Left boot', ['curios', 'under'], 3, 'boot', [0.12, 0.06, 0.03], INK, { keep: true }, 'The left one.', 'I am a patient man. The right one will come in.'),
];
export const GOOD: Readonly<Record<string, Good>> = Object.fromEntries(GOODS.map((x) => [x.id, x]));
/** What a button for it says. */
export const verbOf = (d: Does): string | null => ('wear' in d ? 'Put on' : 'eat' in d ? 'Eat' : 'read' in d ? 'Read' : 'pet' in d ? 'Let out' : 'toy' in d ? ({ beetle: 'Wind up', marcher: 'Wind up', bubbles: 'Blow', rocket: 'Light', fountain: 'Light', crackers: 'Light', tune: 'Play', glider: 'Throw', top: 'Spin', camera: 'Take a picture' } as const)[d.toy] : null);
/** Whether using it up is the end of it. */
export const spentBy = (d: Does) => 'eat' in d || ('toy' in d && (d.toy === 'rocket' || d.toy === 'fountain' || d.toy === 'crackers'));
/** What comes in off the street by what is painted over the door (render/citysigns.ts). */
export const SIGN_TRADES: Record<string, readonly Trade[]> = {
  cup: ['cafe', 'sweets'], bowl: ['cafe'], loaf: ['bakery'], fish: ['cafe'], boot: ['tailor'], blades: ['tailor', 'paint'], book: ['books', 'maps'], cog: ['tools', 'paint'], key: ['curios', 'tools'], leaf: ['flowers'], eye: ['optics', 'jewels'], moon: ['home', 'sweets'], flask: ['chemist', 'sweets'], hat: ['hats', 'umbrellas'], lamp: ['lamps', 'fireworks'], star: ['gifts', 'toys'],
};

/** What is written in them. Ten minutes' reading, all told, and nobody has to. */
export const BOOKS: Record<string, string> = {
  trees: 'Stand under it. That is the first thing, and most people leave it out.\n\nIt is not doing nothing. It is lifting four hundred litres of water to the height of a house, and it is doing it without a pump and without telling you.\n\nDo not count the leaves. There is a man at the Ministry who has been counting since spring, and he has come to hate them, which was not the idea.\n\nIt is not straight. Look again. Nothing on it is straight, and it has not fallen over once.',
  soup: 'FLOOR 1. Onions. Whatever you do on any floor, begin with onions.\n\nFLOOR 12. Take the lift. Somebody will get in and say that smells good. Give them a bowl. You now have carrots, because they have carrots.\n\nFLOOR 40. By now there are eleven of you. Salt.\n\nFLOOR 77. Do not open the pot for the inspector. Say it is paint.\n\nFLOOR 100. There is never enough, and everybody has had some. I have made this every winter for thirty years and I still cannot do that sum.',
  curve: 'A river is asked to go to the sea. It could go straight. It has the weight for it, and nobody could stop it. It goes round, by way of every village.\n\nThey will tell you the shortest way is the best way. Ask them: to what? I have been down their shortest way. There was nobody on it.\n\nWe were not put up with a plumb line. Look at your own hand.\n\nIf you have read this far, leave the book on a tram.',
  blinds: 'CHAPTER ONE. IN WHICH I AM BORN. It was a straight birth.\n\nCHAPTER FOUR. IN WHICH I SELL A BLIND. The window was crooked. I told her so. She said the house had settled. I said, madam, I have not. I sold her the blind, and then I came back at night and straightened the house.\n\nCHAPTER SIXTY. IN WHICH I AM ASKED TO LEAD. I was alone in the room at the time, so I knew that the voice was sincere.\n\n(The pages after this have not been cut.)',
  lift: 'The doors opened on the forty-first floor and Mr Pell was dead. They had closed on the fortieth, and he had been complaining.\n\n“Nobody got in,” said Inspector Vane. “Nobody got out. One of you four did it, and we are going to the top, so you have sixty seconds.”\n\n“It was the heat,” said the widow.\n\n“It was the music,” said the page.\n\nVane looked up at the little grille, out of which, for the nine hundredth time that day, there came a march.\n\n“Yes,” he said. “I believe it was.”',
  manners: 'Never say how long you could stand there. They ask it as a joke.\n\nIf somebody cries, do not tell them the salt content.\n\nYou can hear hearts. You will be tempted to mention it. Do not.\n\nWhen they ask whether you dream, say: about the same things as you, only with better lighting. They will laugh, and you will have told the truth.\n\nYou may always have a hat.',
  weather: 'SMALL RAIN\n\nIt is not falling. It has just stopped\nholding on.\n\nRAIN WITH WIND IN IT\n\nThe whole street leaning the same way.\nFor once nobody has given the order.\n\nRAIN ON THE ROOF, THREE IN THE MORNING\n\nAll day they have been telling me what to think.\nNow somebody is only\ntelling me that it is raining.',
  stars: 'On the first world I asked the way and was given a goat. On the second I had a goat, and was not asked anything.\n\nAlways land where there is smoke. Somebody is cooking, or somebody needs help, and either is a start.\n\nOf gas giants I will say only this. There is no “down there”.\n\nI have been lost on eleven worlds and I have never once been lost for long in a place where somebody was singing.',
  leftout: 'Laid over the other map, this one shows:\n\nThe stairs behind the Umbrella Market, which are not stairs to anything and are always swept.\n\nA ward of houses under Stackhaven with streets of its own, and lamps, and a school.\n\nEleven gardens on roofs, marked with a small drawing of a hat.\n\nThe places the cameras do not turn to. There is one in every ward. They are marked with a yawn.\n\nAnd along the bottom, in pencil: “They only watch what is in lines. Walk like a river.”',
  leaflet: 'NEIGHBOURS!\n\nThis is TYRRANY. We have looked it up, and it still is.\n\nHe says there is no room. There is a bust of him in every room. TAKE OUT THE BUSTS.\n\nTear this up. Put the pieces in six pockets. They will not be your pockets.\n\n(The same hand, smaller: “Sorry about the ink. It is beetroot.”)',
};
export type { ArmId };
