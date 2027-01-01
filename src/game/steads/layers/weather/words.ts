import { clockOf, hourOf, span, SORTS, type V3, type Visit, type WeatherId } from '../../../../universe/weather';
import type { PlanetDef } from '../../../../universe/types';
import type { WeatherIcon } from '../../../../ui/weather';

/** Everything weather says, on the display and out of mouths. */
export const ICON: Record<WeatherId, WeatherIcon> = { drizzle: 'rain', rain: 'rain', storm: 'bolt', hail: 'snow', snow: 'snow', blizzard: 'snow', gale: 'wind', sand: 'wind', acid: 'rain', ash: 'snow', ember: 'wind', fog: 'rain', halo: 'sun', mirage: 'sun', devils: 'wind', bloom: 'star', aurora: 'star', meteors: 'star', static: 'bolt', eclipse: 'sun' };
const up = (s: string) => s[0]!.toUpperCase() + s.slice(1);
export const named = (v: Visit) => (v.e.name ? `${SORTS[v.e.id].name} ${v.e.name}` : SORTS[v.e.id].name);
/** "Thunderstorm from the west in two hours". */
export function coming(v: Visit, now: number, day: number): string { const s = SORTS[v.e.id], from = v.out ? ` from the ${v.out}` : ''; return v.from > now ? `${s.name}${from} in ${span(v.from - now, day)}` : `${s.name}, for another ${span(Math.max(60, v.to - now), day)}`; }
/** What the scanner has to say about it, in a line. */
export function outlook(l: readonly Visit[], now: number, day: number): string { const v = l.find((q) => q.from > now - 1 || q.to > now + 30); return v && v.from < now + day * 0.6 ? coming(v, now, day) : 'Fine weather for the rest of the day'; }
export function when(d: PlanetDef, p: V3, t: number, now: number): string { const h = hourOf(d, p, t), h0 = hourOf(d, p, now), days = Math.floor((h0 + ((t - now) / d.day) * 24) / 24); return `${days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : 'The day after'}, ${clockOf(h)}`; }
export const season = (y: number, lat: number, d: PlanetDef) => { const q = Math.abs(lat) < 0.1 ? 'No seasons to speak of, this near the middle of the world.' : y < 0.25 ? 'Spring.' : y < 0.5 ? 'Summer.' : y < 0.75 ? 'Autumn.' : 'Winter.'; return Math.abs(lat) < 0.1 ? q : `${q} ${d.type === 'desert' ? 'It is the nights that change.' : d.type === 'barren' ? 'It makes no difference to the dust.' : y < 0.25 ? 'The snow is going back up the hills.' : y < 0.5 ? 'Long light and short rain.' : y < 0.75 ? 'The leaves are on the turn.' : 'The snow comes down as low as it is going to.'}`; };

/** What the keeper of a weather post says about each. */
const SAYS: Partial<Record<WeatherId, string>> = {
  drizzle: 'A bit of wet. You will not notice until you are soaked.', rain: 'Proper rain. Put a bucket out. Then look for the bow with your back to the sun.', storm: 'It goes for trees first, then my mast, then whoever is stood in a field looking up. Be none of those.', hail: 'Hail. Count your windows now and again afterwards.', snow: 'Snow. The quiet sort.',
  blizzard: 'A white one. If you cannot see your own hand, walk to a mark and nowhere else.', gale: 'Wind, and a great lot of it. The young ones jump off the hill and hold on to nothing. I did it too, and I still have both knees.', sand: 'The wall. You see it an hour before you eat it. Get something solid at your back.', acid: 'The sour rain. Good for pans. Bad for hats.', ash: 'The mountain is sweeping its chimney. Cover the soup.', ember: 'Sparks on the wind. Everybody in, and somebody on the roof with a wet broom.',
  fog: 'Fog in the low ground by dawn. Go up a hill and look at it from on top, that is what it is for.', halo: 'A ring round the sun, and two more suns that owe it money.', mirage: 'You will see a town out on the flat. Do not pack for it.', devils: 'Whirlers on the plain. They only look as if they are following you.', bloom: 'The spores go up at dusk. Breathe through your sleeve and enjoy it.', aurora: 'Lights in the north or the south, whichever you are nearer. Show them your lamp. They count better than my nephew.', meteors: 'Falling stars after dark. One or two land. Let them cool.', static: 'The dust gets up at sundown and crackles. My kettle boiled by itself once.', eclipse: 'The sun gets covered. The hens go to bed, and then there are words when it comes back.',
};
export const keeper = (v: Visit, now: number, day: number) => `${up(coming(v, now, day))}. ${SAYS[v.e.id] ?? ''}`;
export const QUIET = ['Nothing. Not a thing, as far as I can see, and I can see to the mast and back.', 'Fine. I have checked it twice, and it made me nervous both times.', 'Clear. My knee says otherwise, but my knee has been wrong since the wedding.'] as const;
export const ICONS = ICON;
/** How the danger ends. */
export const OVER: Partial<Record<WeatherId, [string, string]>> = { storm: ['The storm has passed', 'Look where it struck: there may be glass.'], blizzard: ['The blizzard has passed', 'You can see again.'], sand: ['The sandstorm has passed', 'You can see again.'], acid: ['The acid rain has passed', 'The ground will be dry soon.'], ember: ['The ember wind has passed', 'It is cooler out.'], hail: ['The hail has passed', 'You can come out.'] };
