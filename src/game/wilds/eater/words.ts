import type { WildId } from '../../../universe/wilds';

/** What everybody says out there. Each of them speaks as they do at home. `come`: as they arrive. `hit`: when it has worked. `last`: inside, at the heart of it, when heads are being counted. */
export interface Friend { id: WildId; /** What the list calls them. */ name: string; who: string; css: string; come: string; hit: string; last: string }
export const FRIENDS: readonly Friend[] = [
  { id: 'whales', name: 'The herd', who: 'Ship’s ear', css: '#7fe0d8', come: 'That is singing. That is a lot of singing, and it is coming up from underneath.', hit: 'They went straight over the top of it, calf and all. She was showing off.', last: 'The herd is humming. I make it all of them, and the small one twice.' },
  { id: 'express', name: 'The Night Express', who: 'Osric Penhallow', css: '#ffb347', come: 'This is the Night Express. We are not scheduled to stop here. We are not going to.', hit: 'We have gone through something. The soup did not move. I am extremely proud of the soup.', last: 'Night Express, all aboard and accounted for. I have a list. I have always had a list.' },
  { id: 'ghost', name: 'The dead fleet', who: 'Admiral Quill', css: '#7dffb0', come: 'Good evening. I am relieved, as you know, and so at liberty. The fleet would rather like to come too.', hit: 'Well shot, all ships. I am told that it was “please”.', last: 'All hands present. In a manner of speaking.' },
  { id: 'mirrors', name: 'The thousand mirrors', who: 'Tansy Pell', css: '#ffe08a', come: 'Good morning! It is always morning if you turn them right. Mind your eyes, my dear, and stand a little to the left.', hit: 'Look at it shine. I have not done that since the sea.', last: 'One keeper, one kettle, a thousand mirrors. I have counted them often enough.' },
  { id: 'swarm', name: 'The Murmuration', who: 'Pennyweight junior', css: '#ffd76a', come: 'It’s me, from the scrap. They let me ride along now. Dad is filling in a form. They’re being the dragon!', hit: 'It BIT it! Did you see? It had teeth and everything!', last: 'There’s a hundred thousand of them, and they all said “here”. In shapes.' },
  { id: 'kraken', name: 'The arms from the Tangle', who: 'Doctor Veil', css: '#ff7a9c', come: 'You will want to move your ship about a street to one side. It is only reaching. It has a good memory for who was kind.', hit: 'It does hold on, does it not. Gently, for it. That was gently.', last: 'Eight arms and one egg. The egg is warm. I was asked to say so.' },
  { id: 'pinball', name: 'The owner of the table', who: 'Nan Tucker', css: '#ff6f6f', come: 'Hold on, dear. I’ve told them there’s a machine out here that nobody’s beaten. They’re just getting their hands warm.', hit: 'Tilt! Ha! Sixty years I’ve waited to see that done to something else.', last: 'One owner. One Nan. Three balls still in the lane, and I’ve told them to stop it.' },
  { id: 'nova', name: 'Dot’s little towns', who: 'Dot Marrable', css: '#ffb27a', come: 'Harbour to everybody: full ahead, and mind each other. No, Toast. Toast! The OTHER full ahead!', hit: 'We have rammed it with a library. I do not think that has been done before.', last: 'Five towns, and all the boats. I counted twice. Tobias is under a table, but he is here.' },
  { id: 'undertow', name: 'The Undertow', who: 'Tamsin Weir', css: '#5fc8ff', come: 'I’ve opened a door just there, love, and another one further off. What goes in will come out. It won’t be pleased.', hit: 'There. Down the plughole. Dobbin says toot.', last: 'Me, and Dobbin, and Mrs Pym. She’s a fish. She counts.' },
  { id: 'storm', name: 'The storm', who: 'Tolly Underhay', css: '#9d8cff', come: 'Second-Best Intentions to all ships. I have brought the weather. It wanted to come. I did not feel that I could say no.', hit: 'Forty years I spent hiding from that. It is a good deal nicer from this side.', last: 'Thirty-one passengers, all awake. They would like it known that the book was about drains.' },
  { id: 'prix', name: 'The whole grid', who: 'Nan Teasdale', css: '#ff5fa2', come: 'The whole grid’s here, pet. First one round that thing ten times buys the teas. I said last one. They misheard.', hit: 'That’s ten laps! It’s come loose! Who do I send the bill to?', last: 'Seven on the grid, and one of those is two people. Eight, then. They want it noted that they’re not speaking.' },
  { id: 'comet', name: 'The comet riders', who: 'Quill', css: '#cdeeff', come: 'We found a hill. A really big one. Moth has started an avalanche on it. Look up, and then do not be there.', hit: 'And that is the whole of the snow. Dob gives it nine. Gran gives it six.', last: 'Three riders, one gran. She says to put down one tree as well.' },
  { id: 'ring', name: 'The Hoop’s folk', who: 'Hesper Quayle', css: '#8fe08a', come: 'We’ve done this before, with a sun. Everybody’s brought their own rope. When I shout heave, HEAVE!', hit: 'That’s shifted it! Everybody saw that! Everybody always does!', last: 'All of the Hoop, by name. We did a rota. There’s a bit left over, and that’s Mr Loom’s bench.' },
  { id: 'belt', name: 'The rock people', who: 'Nan Tuffet', css: '#d9b58c', come: 'I have brought you a rock. It is a good one. It has been in the family. Duck.', hit: 'My late husband used a hammer. He would have been sick with envy.', last: 'All of us, and the cat. You always count the cat.' },
  { id: 'maw', name: 'The Maw’s own marble', who: 'The Lamp', css: '#ff9f5a', come: 'This is the Lamp. We have sent you a small one. Do not touch it. Captain Tull touched it.', hit: 'Good throw. It is on the wall.', last: 'The Lamp is lit, and the captain is home for supper. Forks on the wrong side. That is everyone.' },
  { id: 'deep', name: 'The Deep Sky’s weather', who: 'The harbour', css: '#ffb574', come: 'The Floor came up this morning and breathed out, and we thought of you. Hold your hats. That is most of a storm front.', hit: 'Fifty fathoms of weather, and it folded like a deckchair.', last: 'The town is all here, and so is the Floor. We put it down as one. It is quite a big one.' },
];
export const FRIEND = Object.fromEntries(FRIENDS.map((f) => [f.id, f])) as Record<WildId, Friend>;

export const WHO = 'The Star-Eater', CSS = '#ff6f93', EAR = 'Ship’s ear';
/** Numbers said as somebody would say them who has had to say a great many. */
const SMALL = ['nought', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
export function spell(n: number): string {
  n = Math.max(0, Math.floor(n)); if (n < 20) return SMALL[n]!; if (n < 100) return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${SMALL[n % 10]}` : ''); if (n < 1000) return `${SMALL[Math.floor(n / 100)]} hundred${n % 100 ? ` and ${spell(n % 100)}` : ''}`;
  for (const [k, w] of [[1e9, 'thousand million'], [1e6, 'million'], [1e3, 'thousand']] as const) if (n >= k) { const r = n % k; return `${spell(n / k)} ${w}${r ? (r < 100 ? ` and ${spell(r)}` : `, ${spell(r)}`) : ''}`; } return '';
}
export const said = (n: number) => { const s = spell(n); return `${s[0]!.toUpperCase()}${s.slice(1)}.`; };
export const LINES = {
  ear: ['Something out there is talking. It is a very long way down, and it is only saying numbers.', 'The stars are going out behind it. That is how I can see its shape.', 'It has put a whole sun on a string, and it is winding it in.'],
  lost: ['…Was it nine? It was nine. …One. Two.', '…No. No, I have dropped one. …One.', '…Where was I? …One. Two. Three.', '…That is not right. There was one more. There is always one more.', '…One.', '…One. One. One.'],
  hands: 'It has its hands round the fire. Shoot the knots of light in its fingers, and it will have to let go.',
  slip: ['It let go! The sun gave a jump. I saw it from here.', 'That is two. It is pulling harder on the last.', 'And that is its supper gone cold. It has stopped. It is looking round. What does it look with?'],
  noticed: 'Oh. You are a small one. Stay still. …One thousand and one.',
  seen: ['That light on you is how it counts. Get out of it, before it gets to you.', 'It had you, and put you down again. I do not think that it knows what you are.'],
  alone: 'Nobody else is coming just yet. It can be done with guns. It will take a good many.',
  open: ['There is light in there. There is ever so much light in there.', 'They are stars. It has not eaten them. It has hung them up.', 'Every one of them is still burning. It has them on strings, in rows. Somebody very tidy did that.', 'There are marks all over it. Little strokes, in fives. That is somebody keeping count.', 'It is not fighting you. Have you noticed that? It only ever tries to pick you up.', 'That is the last of them. It is wide open. Whatever is at the bottom of it is not shining.'],
  held: 'We have hold of it. All of us, every side. Go on in. We can keep it open as long as you like. Nearly as long.',
  heart: 'There it is. It is a star. It is the only one in here that is not lit.',
};
/** The end of it. Whoever has the heart to listen hears the same thing, and there is more than one way to answer. */
export const HEART_SAYS = {
  first: 'One short. Every time. Every time I come to the end of them there is one short.',
  ask: [
    { q: 'Who asked you to count the stars?', a: 'The first one did. It said: there are so many of us now, and it is so dark between. Somebody ought to see that nobody is missing. So I do that. Every night, since there were nights.' },
    { q: 'Why did you take them?', a: 'One is lost. It is out there on its own in the dark, and it must be frightened. So I pick the others up as I go along, and then no more of them get lost while I look. They are quite all right. I keep them in order.' },
    { q: 'What will you do when you find it?', a: 'I will put them all back where they live. And then I think that I will sit down.' },
  ],
  knows: 'I know which one is missing',
  ways: [
    { id: 'self', q: 'You never counted yourself.', a: ['…', 'I am not one of them. I am only the one who counts them.', '…Am I?'] },
    { id: 'me', q: 'Count me instead.', a: ['You are very small. …But it comes out right. It comes out right!', 'No. Wait. I have counted you, and now there is one left over. Who is that? Who is that, holding the string?', '…Oh.'] },
    { id: 'all', q: 'Let us help. We will each count a few.', a: ['', 'That is all of them. That is every single one, and nobody is missing. Then who was it that I missed?', '…Who is counting?'] },
  ],
  end: 'One.',
  after: 'And everybody is here.',
  roll: 'Right. Everybody sound off.',
};
export const ENDS: Record<string, string> = { self: 'It has counted itself', me: 'It has counted itself, and you', all: 'It has counted itself, and everybody' };
/** Afterwards, now and then, to whoever comes by. */
export const LATER = ['Hello, small one. Nobody is missing. I looked.', 'I am sitting down. It is very nice. I should have tried it before.', 'They are all out there. I can see them from here. I could not see them, when I had them.', 'Somebody has lit a new one. I was not going to count it. I have counted it.', 'Your friends came by. All of them, and the cat.', 'I lost my place a little while ago. I just started again. It does not matter in the least.'];
