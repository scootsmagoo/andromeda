import { WARDS, WARD_IDS, type PlotDef, type WardId } from '..';

/**
 * Looking for something on Venar Prime in whatever words come to mind. People do not type 'The Upright': they type 'hotel', or 'the hitler guy'.
 * A line here is what somebody may type and the places it ought to bring up, best first: plots by id, wards as 'ward:id', moons as 'moon:0'.
 * Besides these, every word of a place's name and sentences counts, and its `tags`, so a place that is new is found without being listed.
 */
type To = string;
const LINES: readonly (readonly [string, readonly To[], /** Words in a place's own sentences that will do as well. */ RegExp?])[] = [
  ['venar prime|venar|metropole|capital|city world|home world|dominion|glorious dominion', ['world', 'throne', 'court']],
  ['paramount|cassius strutt|cassius|strutt|hitler guy|hitler|the hitler guy|dictator|tyrant|ruler|leader|boss|him|the man|villain|bad guy|fuhrer|führer|president|emperor|king', ['throne', 'court', 'world', 'gallery', 'vault']],
  ['palace|castle|plumb line|throne|government', ['throne', 'court', 'mile', 'ministry']],
  ['death star|death stars|deathstar|deathstars|moon|moons|superweapon|big gun', ['moon:0', 'moon:1', 'moon:2']],
  ['casino|casinos|gamble|gambling|betting|bet|roulette|poker|blackjack|cards|dice|slots|slot machine|slot machines|vegas|las vegas', ['grandcasino', 'arcadia', 'eventemper', 'upended', 'stillwaters', 'alley', 'ward:strip'], /casino|card table|roulette/],
  ['strip club|strip clubs|stripper|strippers|pole|pole dance|pole dancing|dancers|showgirls|burlesque', ['velvet', 'underhat', 'ward:lowlights'], /strip club|cabaret/],
  ['red light|red lights|red light district|redlight|seedy|sleazy|brothel|brothels|sex|adult|adults only|girls|naughty', ['ward:lowlights', 'velvet', 'hourglass', 'alley', 'underhat']],
  ['club|clubs|nightclub|nightclubs|nightlife|night life|dance|dancing|disco|party|night out', ['velvet', 'underhat', 'festival', 'lateshift', 'ward:lowlights'], /\bclub|cabaret|dance/],
  ['bar|bars|pub|pubs|drink|drinks|drinking|beer|cocktail|cocktails|booze', ['lateshift', 'lobby', 'underhat', 'velvet', 'hotel'], /\bbars?\b|drink/],
  ['music|band|concert|gig|song|sing|singing', ['underhat', 'combhall', 'longharp', 'songforge', 'organ', 'grandcasino'], /\bband\b|\bsing|music|organ\b|chord/],
  ['show|shows|theatre|theater|play|stage|cabaret|magician|performance', ['underhat', 'glasstheatre', 'velvet', 'studio'], /theatre|cabaret|show\b/],
  ['shop|shops|shopping|store|stores|mall|market|buy|buying|clothes|clothing|toys|presents|gifts|souvenirs|souvenir', ['galleria', 'bazaar', 'ward:arcades', 'tidestair', 'showroom', 'crookstreet'], /shops?\b|market\b|stalls/],
  ['weapon|weapons|gun|guns|arms|armour|armor|ammo', ['armoury', 'barracks', 'songforge', 'galleria'], /\barms\b|\bguns?\b|armour/],
  ['pawn|pawnshop|pawnbroker|disguise|disguises|costume|black market|smuggler|smugglers|crime|criminals|fence', ['alley', 'bazaar', 'lateshift', 'viaduct'], /pawn|disguise/],
  ['car|cars|vehicle|vehicles|garage|garages|hovercar|dealership|car dealer|bike|bikes|motorbike|truck|mechanic|tuning|driving|drive', ['showroom', 'viaduct', 'scrapyard', 'halftrack', 'circuit', 'ward:motor'], /vehicle|\bcars?\b/],
  ['race|races|racing|racetrack|race track|track|circuit|grand prix', ['circuit', 'arcadia', 'hive', 'fair'], /\brace/],
  ['taxi|taxis|cab', ['viaduct', 'showroom'], /taxi/],
  ['scrap|junk|junkyard|scrapyard|wreckers', ['scrapyard', 'undercity']],
  ['bank|banks|money|cash|loan|loans|savings|account|vault|heist|robbery|rob', ['vault', 'grandcasino', 'floor', 'stillwaters'], /\bbank\b/],
  ['stocks|stock|stock market|stock exchange|shares|trading|trade|traders|finance|financial|financial district|wall street|broker|brokers|invest', ['floor', 'vault', 'ward:exchange', 'lobby'], /shares\b|broker/],
  ['prison|jail|gaol|prisoners|cells|dungeon', ['prison', 'ward:garrison'], /prison/],
  ['police|army|soldiers|soldier|barracks|legion|legions|troops|guards|guard|military|uniform|drill', ['barracks', 'court', 'prison', 'ward:garrison'], /legions|\bguard\b|drill/],
  ['hotel|hotels|sleep|bed|beds|room|rooms|rest|inn|stay|stay the night', ['hotel', 'hourglass', 'hive', 'terraces'], /hotel|take a room/],
  ['home|house|flat|flats|apartment|apartments|buy a house|live|property', ['terraces', 'hive', 'ward:heights'], /live there|\bflats?\b/],
  ['food|eat|eating|restaurant|restaurants|hungry|dinner|lunch|breakfast|supper|kitchen|cafe|café|coffee|street food|cooking', ['commons', 'tidestair', 'festival', 'teahouse', 'galleria', 'viaduct', 'hotel'], /\bfood|\beat\b|supper|kitchen|cafe|\btea\b|\bsoup\b/],
  ['tea|tea house|teahouse|tea room', ['teahouse'], /\btea\b/],
  ['aliens|alien|cultures|culture|cultural|chinatown|ethnic|peoples|folk|quarters|immigrants', ['ward:folk1', 'ward:folk2', 'ward:folk3', 'commons', 'festival', 'slowmoot'], /peoples|veshi|korrum|ithiri|tessar|nuumi|kyth|thessil/],
  ['robot|robots|android|androids|machines', ['namingworks', 'ward:folk3'], /machines who/],
  ['festival|feast|fireworks|celebration|lanterns|carnival', ['festival', 'fair', 'lake'], /feast/],
  ['slum|slums|poor|overcrowded|crowded|overcrowding|undercity|underground|sewer|sewers|under', ['undercity', 'hive', 'ward:stacks', 'reserve'], /under it|buried/],
  ['funfair|fair|fairground|theme park|amusement park|rides|ride|rollercoaster|roller coaster|big wheel|fun', ['fair', 'ward:pleasure', 'circuit', 'backrow'], /\brides?\b|funfair/],
  ['zoo|animals|animal|aquarium|lake|island|park|parks|garden|gardens|beach|swim|swimming', ['menagerie', 'lake', 'glasshouse', 'ward:pleasure', 'nightgarden', 'terraces', 'mile', 'fair'], /\bzoo\b|\blake\b|garden/],
  ['sport|sports|arena|stadium|football|game|games|match', ['arena', 'hive', 'ward:pleasure'], /\bsport|stadium|arena|pitch\b/],
  ['rocket|rockets|launch|launches|spaceport|space port|settlers|colony ship|departures|launch pad', ['gantry', 'terminal', 'ward:launch', 'harbour', 'farewell'], /settler ship/],
  ['tv|television|studio|studios|broadcast|radio|news|newspaper|newspapers|propaganda|film|films|cinema|movie|movies', ['studio', 'press', 'lot', 'mast', 'ward:voice'], /broadcast|newspaper|printing|\bfilm/],
  ['onlyfans|strictlyfans|fans|fan page', ['fanshq', 'studio']],
  ['rebels|rebel|resistance|revolution|uprising|rising|overthrow|underground movement|freedom', ['teahouse', 'bazaar', 'archive', 'lateshift', 'bend'], /crooked lane/],
  ['history|records|archive|library|books|museum|secrets|truth', ['archive', 'gallery', 'bazaar', 'galleria', 'belltower', 'farewell'], /museum|records|library/],
  ['view|views|tower|towers|skyscraper|skyscrapers|tall|highest|lookout|sightseeing|sights|tourist|photo', ['lobby', 'longharp', 'throne', 'lean', 'stalks', 'hive', 'mile'], /\bview\b/],
  ['work|job|jobs|earn|earn money|paid|hire', ['viaduct', 'floor', 'galleria', 'velvet', 'halftrack', 'hive'], /\bwork a\b|\bwork,|wages|\bfee\b|\bpay\b/],
  ['quiet|calm|peace|relax|romantic|boat|boats|canal', ['stillwaters', 'slowmoot', 'mile', 'nightgarden', 'lake', 'crookstreet'], /quiet|canal/],
  ['hide|refuge|safe|safe house|shelter|sanctuary|refugees', ['sanctuary', 'hourglass', 'undercity'], /nowhere else/],
  ['papers|permit|permits|passport|stamp|office', ['ministry', 'songforge', 'weights', 'terminal', 'commons'], /permits|stamped/],
  ['luxury|rich|posh|expensive|fancy', ['hotel', 'terraces', 'reserve', 'lobby', 'ward:heights', 'stalks', 'harbour']],
  ['volcano', ['eventemper']], ['old town|oldtown|crooked|old street', ['ward:oldtown', 'crookstreet', 'teahouse', 'bend']], ['bell|bells|church', ['belltower']], ['ghost train|dodgems|mirrors', ['backrow', 'fair']], ['yacht|yachts|marina|harbour|harbor', ['harbour', 'stillwaters']], ['walker|walkers|mech|mechs|robot walker', ['walkers', 'ward:garrison']], ['orchestra|opera|classical', ['organ', 'glasstheatre']], ['lighthouse', ['lateshift']], ['school', ['hive', 'school'], /\bschool/], ['centre|center|middle|start|beginning', ['nought', 'court']],
];
const KEYS = new Map<string, readonly [readonly To[], RegExp | undefined]>(LINES.flatMap(([k, to, re]) => k.split('|').map((w) => [w, [to, re]] as const)));
const DULL = new Set(['the', 'a', 'an', 'to', 'of', 'in', 'on', 'at', 'for', 'and', 'place', 'places', 'where', 'is', 'find', 'go', 'type', 'nearest', 'near', 'me', 'district', 'some', 'with', 'my', 'i', 'want']);
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

interface Entry { id: To; name: string; near: string; all: string; raw: string }
let entries: Entry[] | null = null;
const book = (): Entry[] => (entries ??= [
  ...WARD_IDS.flatMap((w) => WARDS[w].plots.map((p: PlotDef): Entry => { const raw = `${p.name}. ${p.what} ${p.todo} ${p.gain} ${p.tags ?? ''}`; return { id: p.id, name: plain(p.name), near: plain(`${p.tags ?? ''} ${p.what}`), all: plain(`${raw} ${WARDS[w].name}`), raw: raw.toLowerCase() }; })),
  ...WARD_IDS.map((w): Entry => ({ id: `ward:${w}`, name: plain(WARDS[w].name), near: plain(WARDS[w].about), all: plain(`${WARDS[w].name} ${WARDS[w].about} ${(WARDS[w].folk ?? []).map((f) => `${f.name} ${f.people}`).join(' ')} ward`), raw: '' })),
]);
/** One off in a long enough word is still the word. */
function slip(a: string, b: string) { if (a.length < 5 || Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, off = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++off > 1) return false; if (a[i + 1] === b[j] && a[i] === b[j + 1]) { i += 2; j += 2; } else if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; } } return off + (a.length - i) + (b.length - j) <= 1; }
/** What somebody means by what they have typed: ids, best first. None if it means nothing here. */
export function findPrime(typed: string): { id: To; score: number }[] {
  const q = plain(typed); if (q.length < 2) return []; const score = new Map<To, number>(), up = (id: To, n: number) => { if (n > (score.get(id) ?? 0)) score.set(id, n); };
  const said = (k: string, full: number) => { const hit = KEYS.get(k); if (!hit) return false; hit[0].forEach((id, i) => up(id, full - i)); if (hit[1]) for (const e of book()) if (e.raw && hit[1].test(e.raw)) up(e.id, full - 20); return true; };
  const words = q.split(' ').filter((w) => !DULL.has(w));
  // A whole phrase, then any run of words in it, then the beginning of one.
  let known = said(q, 90); if (!known) for (let n = Math.min(3, words.length); n > 0 && !known; n--) for (let i = 0; i + n <= words.length; i++) known = said(words.slice(i, i + n).join(' '), 78) || known;
  if (!known && q.length > 2) { const k = [...KEYS.keys()].filter((w) => w.startsWith(q) || (words[0]!?.length > 4 && slip(w, q))).sort((a, b) => a.length - b.length)[0]; if (k) said(k, 70); }
  for (const e of book()) {
    if (e.name === q) up(e.id, 120); else if (e.name.startsWith(q) || e.name.replace(/^the /, '').startsWith(q)) up(e.id, 105); else if (words.length && words.every((w) => ` ${e.name}`.includes(` ${w}`))) up(e.id, 96);
    else if (words.length && words.every((w) => w.length > 2 && ` ${e.near}`.includes(` ${w}`))) up(e.id, 52); else if (words.length && words.every((w) => w.length > 2 && ` ${e.all}`.includes(` ${w}`))) up(e.id, 44);
    else if (words.length && words.every((w) => e.name.split(' ').some((n) => slip(w, n)))) up(e.id, 88);
  }
  const real = new Set([...book().map((e) => e.id), 'world', 'moon:0', 'moon:1', 'moon:2']); return [...score].filter(([id]) => real.has(id)).map(([id, n]) => ({ id, score: n })).sort((a, b) => b.score - a.score);
}
export type { WardId };
