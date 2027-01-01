/** What is said on the Hoop, and by whom. Everybody there can see everybody else’s house. */
export const WHO = {
  wren: { name: 'Wren Applegarth', title: 'Postmistress, Overlook', css: '#f2b96b' },
  osric: { name: 'Osric Thimble', title: 'Keeps the day book', css: '#9fc7e8' },
  hesper: { name: 'Hesper Quayle', title: 'Engineer, lapsed', css: '#9fe08a' },
  loom: { name: 'Old Barnaby Loom', title: 'Has a bench', css: '#d8a0b4' },
} as const;
export type Who = keyof typeof WHO;
export type Line = readonly [name: string, line: string, secs: number];
const H = WHO.hesper.name, W = WHO.wren.name;

export const ARRIVE: readonly Line[] = [[W, 'There’s a ship. Hello, ship. Everybody can see you, so you may as well come in.', 5], [W, 'Overlook Green. It’s the one with the green. Mind Mr Loom’s bench.', 5]];
export const TOLD: readonly Line[] = [[H, 'Four engines, on the edges. Start with Old Wheezer. He’s blocked with ice, right down the middle. Shoot it out.', 6.5]];
export const START: Record<'cork' | 'fans' | 'plug' | 'pilot', readonly Line[]> = {
  cork: [],
  fans: [[H, 'The Three Sisters next, other edge, further round. Three fans, stuck. Fly through the gaps and your wash will set them turning.', 7]],
  plug: [[H, 'Now Big Loud. Somebody took the igniter out years ago. It’s the bandstand at Bellwether.', 6], [H, 'I did not say so. Everybody knows, nobody has said. Hook it and bring it here.', 5.5]],
  pilot: [[H, 'Last one. The Cold One wants a light, and there’s only one fire hot enough.', 5.5], [H, 'Fly up to the sun, through one of those big arches of flame, and bring some back before it goes out.', 6]],
};
export const LIT: Record<'cork' | 'fans' | 'plug' | 'pilot', readonly Line[]> = {
  cork: [[H, 'That’s him! Forty years, and he still clears his throat first!', 5], ['Nether Wick', 'Who lit that? It’s rattled my plates. I’m not complaining. I’m saying it rattled my plates.', 6]],
  fans: [[H, 'Listen to them. My gran used to say they sang in thirds. They sing in the same note, Gran was tone deaf.', 6.5]],
  plug: [[H, 'And that is why they call him Big Loud.', 4], ['Bellwether', 'We can hear our bandstand from here. It was never that good when the band had it.', 6]],
  pilot: [[H, 'Four! That’s all four! Hang on. That’s all four. Why is everything leaning?', 5.5]],
};
export const FLOOD: readonly Line[] = [[H, 'The ground moved. Did everybody feel the ground move?', 4], ['Saltmarrow', 'The sea’s got up! It’s coming down the river, all of it, at once!', 5], [H, 'It’ll go through Overlook. Get to the Long Gate ahead of it. Shoot the four catches and the gate will drop!', 6.5]];
export const GATE_DOWN: readonly Line[] = [[H, 'It’s down! It’s holding! Over the edge with it, and good riddance!', 5], [W, 'I’ve wet feet and no complaints. First time I’ve said either.', 5]];
export const FLOOD_LOST: Line = [W, 'Everybody’s upstairs, and everybody’s fine. The carpets are not. Could you have another go?', 6];
export const HOOK: readonly Line[] = [['Bellwether', 'That’s the bandstand. They’re taking the bandstand. Are we letting them take the bandstand?', 6], ['Bellwether', 'We were never told it was an engine part. We were told not to ask. Go on, then.', 6]];
export const FLAME_OUT: Line = [H, 'It’s gone out. Never mind, there’s plenty more where that came from.', 4.5];
export const TIP: readonly Line[] = [[H, 'We’ve been holding it wrong so long that it’s let go! The sun’s coming down! On Overlook!', 6], [H, 'There’s a collar round it, with rings on. That’s what it’s FOR. Somebody has to tow it back!', 6], [W, 'Everybody with anything that flies, get up there with a rope. Yes, you. I can see you. I can see all of you.', 7]];
export const PULL: readonly Line[] = [[H, 'We’re on! We’re all on! When I shout heave, hold Shift and pull!', 5]];
export const HALFWAY: Line = [WHO.loom.name, 'I should like to say that I noticed this some years ago. I ought to have mentioned it.', 6];
export const NEARLY: Line = [H, 'Nearly there! Keep it straight! The engines will catch it if you bring it to the middle!', 5];
export const DONE: readonly Line[] = [[H, 'It’s in. It’s in the middle. Look at the shadows! Nobody move anything!', 5], [W, 'Well. Everybody saw that.', 5]];
export const QUAKE = ['That was a big one.', 'Hold on to something. Hold on to somebody.', 'There goes the dresser.'] as const;

/** What happened, as told next door, and as told by the time it has been right round. */
export const GOSSIP: Record<string, readonly [Line, Line]> = {
  told: [['Tuppenny', 'The one in the ship is going to see about the engines.', 5], ['Wether Down', 'I hear there are nine ships, and they’re going to see about the onions.', 5.5]],
  cork: [['Long Acre', 'They’ve lit Old Wheezer. Shot the ice right out of him.', 5], ['Gable End', 'Somebody’s shot old Mr Wheeler. In the ice house. He’s taking it very well.', 5.5]],
  fans: [['Windle', 'The Three Sisters are turning!', 4], ['Tansy', 'Three sisters have turned up. Whose are they? Has anybody made beds up?', 5.5]],
  flood: [['Hob’s Landing', 'They dropped the Long Gate just ahead of the water.', 5], ['Last Orders', 'They dropped the long cake. In the water. Ahead of everybody.', 5]],
  plug: [['Oxter', 'The bandstand’s gone into Big Loud.', 4], ['Mostly', 'The band stood in something, and it was loud.', 5]],
  pilot: [['Quince', 'They fetched a light from the sun. From the actual sun.', 5], ['Underby', 'They’ve asked the sun for a light. Cheek. What did it say?', 5]],
  over: [['Peck', 'They towed the sun back. I had hold of a rope. Everybody had hold of a rope.', 5.5], ['Eaves', 'They told the son to come back, and everybody had some soap. I’m pleased for the family.', 6]],
  lap: [['Marl', 'Right round the river, under every bridge. I timed it.', 5], ['Sallow', 'Round the river on a fridge. Under a tarpaulin. I saw it myself.', 5]],
};

// ------------------------------------------------------------------ on the green
export interface Said { line: string; ask?: readonly { label: string; to: string }[] }
/** What each has to say, by how far things have got: before anybody has asked, while it is being put right, and after. */
export const GREEN: Record<Who, { first: Record<string, Said>; busy: Record<string, Said>; after: Record<string, Said> }> = {
  wren: {
    first: {
      hello: { line: 'You came in over the edge, you went wide of the bridge, and you have a scratch on your left wing. I’m not being nosy. I was facing that way.', ask: [{ label: 'You can see everything from here', to: 'see' }, { label: 'Is anything wrong?', to: 'wrong' }] },
      see: { line: 'Everybody can. That’s my sister’s house, up there, past the sun. She has the same curtains as last week. There are no secrets on the Hoop. There are things we are too polite to mention.', ask: [{ label: 'Such as what?', to: 'wrong' }] },
      wrong: { line: 'Ask Osric about his day book. I’m not saying anything. I’m only saying ask him, loudly, where people can hear.' },
    },
    busy: { hello: { line: 'They’re all talking about you. I send the news both ways round, and by the time it meets itself it isn’t the same news. You’re a dentist, in Underby.' } },
    after: {
      hello: { line: 'There’s a parcel for you from everybody. It’s a rope. We thought you’d like the rope.', ask: [{ label: 'What are they saying now?', to: 'now' }] },
      now: { line: 'This way round, you towed the sun home with two hundred people helping. The other way round, you married it. I’ve let both stand.' },
    },
  },
  osric: {
    first: {
      hello: { line: 'I write down how long each day is. Somebody has to. This spring they were eleven minutes. Today was fourteen.', ask: [{ label: 'Why are they getting longer?', to: 'why' }, { label: 'Have you told anybody?', to: 'told' }] },
      told: { line: 'I read it out every evening from that step. People clap. I don’t think they’re listening. I think they think it’s a poem.', ask: [{ label: 'Why are the days getting longer?', to: 'why' }] },
      why: { line: 'The sun isn’t in the middle. It’s coming down toward us, a little each day. The nearer it is, the slower the shades go over. Hesper knows why. She’s the one pretending to mend a pump.' },
    },
    busy: { hello: { line: 'Fourteen minutes, then sixteen, then a page where I just wrote “oh dear”. Do hurry.' } },
    after: { hello: { line: 'Eleven minutes. And eleven. And eleven. It’s the best thing I ever wrote.' } },
  },
  hesper: {
    first: {
      hello: { line: 'If it’s about the pump, it’s mended. It was mended in March. I just like to look busy when Osric’s reading.', ask: [{ label: 'Why is the sun out of place?', to: 'sun' }] },
      sun: { line: 'There are four engines on the edges that keep us round it. They stopped, one by one. My gran kept them. Everybody could see they’d stopped, so everybody thought that somebody must be seeing to it.', ask: [{ label: 'Can they be started?', to: 'start' }] },
      start: { line: 'With a ship, yes. I’ve the keys, a radio, and a list. I’ve had the list for nine years. Will you take me round? On the radio, I mean. I get airsick.', ask: [{ label: 'I’ll start them', to: '!go' }] },
    },
    busy: { hello: { line: 'I can see you from here, whichever one you’re at. Go on. I’ll shout.' } },
    after: {
      hello: { line: 'I’ve put up a rota. Everybody’s name is on it, where everybody can see it. I go round them every week. I take a bucket.', ask: [{ label: 'What is there to do here now?', to: 'race' }] },
      race: { line: 'The river goes all the way round and comes in where it started. Under every bridge, flat out, back to this one. They’ve chalked your time on the pier, if you’ve got one.' },
    },
  },
  loom: {
    first: { hello: { line: 'Lovely day. Long, though. I don’t like to mention it.' } },
    busy: { hello: { line: 'I’m told there’s been some bother. I had my back to it. That takes some doing, here.' } },
    after: { hello: { line: 'I said so. Not aloud. But I was thinking it very clearly, and I believe some people saw.' } },
  },
};
/** What can be seen in the telescope, each time somebody looks. */
export const SEEN = ['A woman in Mostly is hanging out washing. She has seen you looking. She has waved a sock.', 'Two men in Far Quince are arguing about a hedge. Everybody on the Hoop knows which of them is right.', 'Somebody in Underby is looking at you through a telescope.', 'A dog in Candlewick has got hold of a whole ham. Nobody there has noticed. Eleven villages have.', 'A boy in Little Peck is holding up a sign for a girl in Tansy. It takes her a while to find her spectacles.'] as const;
