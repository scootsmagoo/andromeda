import { FLOORS } from './plan';

/**
 * Who wants what, and what they say about it. Words in the save: `met0` to `met5`; `c0` to `c5` for each length of carpet let out; `wardrobe`, `clock`, `piano`, `gong` for
 * things got where they belong; `bun`, `parcel`, `lkey`, `cloth`, `wkey`, `wound`, `cord`, `cordfit`, `lamp` for what is given and what is done with it; `bolt0`, `bolt1` for doors.
 */
export type Has = (w: string) => boolean;
/** How many lengths of carpet are out: the same as how many floors on from the first there is a way to. */
export const reach = (has: Has) => { let n = 0; while (n < 6 && has(`c${n}`)) n++; return n; };
export const table = (has: Has) => ['parcel', 'cloth', 'lamp'].filter((w) => !has(w));

/** What to do next, in plain words, and where: a floor, and which thing on it. */
export interface Step { step: string; floor: number; at: 'who' | 'roll' | 'cord' | 'board' | 'stand' | 'door' | 'thing' | 'winder' | 'seat' | 'ball' }
export function next(has: Has, over = has('over')): Step {
  const n = reach(has), F = (k: number) => FLOORS[k]!, meet = (k: number): Step => ({ step: k ? `Walk along the carpet to the ${F(k).name} and talk to ${F(k).who}` : `Talk to ${F(0).who}, by the fire on the ${F(0).name}`, floor: k, at: 'who' });
  if (over) return { step: 'Everybody is at the table. There is a chair for you on the Green floor', floor: 0, at: 'seat' };
  if (n < 6 && !has(`met${n}`)) return meet(n);
  if (n === 0) return { step: 'Push the rolled-up carpet at the foot of the curved corner. You can walk up any corner that has carpet on it', floor: 0, at: 'roll' };
  if (n === 1) return has('wardrobe') ? { step: 'The wardrobe is out of the way. Push the carpet on from the Rose floor', floor: 1, at: 'roll' } : { step: 'A wardrobe is stuck on the next corner. Go back to the Green floor and pull the green cord, and it will fall that way', floor: 0, at: 'cord' };
  if (n === 2) return { step: 'The wheel lets the carpet out, and it needs water. Pull the yellow cord, and the water will fall this way', floor: 2, at: 'cord' };
  if (n === 3) return { step: 'Get the clock into the brass ring on the Blue floor. It falls towards the last cord you pulled, and a bridge will catch it. The dots show where it would go', floor: 3, at: 'cord' };
  if (n === 4) { if (!has('piano')) return { step: 'Get the piano on to the round stage on the Amber floor. All the cords can be pulled from the bell board', floor: 4, at: 'board' }; if (!has('wound')) return { step: 'Wind up the piano with Anselm’s key', floor: 4, at: 'thing' }; return { step: 'The cat has got off the carpet. Push it on to the Violet floor', floor: 4, at: 'roll' }; }
  if (n === 5) { if (!has('cord')) return { step: 'The violet cord has come off. Ask Tobias on the Amber floor for a new one', floor: 4, at: 'who' }; if (!has('cordfit')) return { step: 'Tie the new cord on to the brass stand on the Violet floor', floor: 5, at: 'stand' }; return { step: 'Get the striped ball to the gong on the Violet floor. Use the bell board', floor: 5, at: 'board' }; }
  if (!has('lamp')) return { step: 'Talk to Pim about the lamp', floor: 5, at: 'who' };
  if (!has('parcel')) return has('bun') ? { step: 'The crank for the table is in a parcel. Look for the man who has it: go up the stairs and over the bridge on the Yellow floor, and through the door', floor: 2, at: 'door' } : { step: 'The man with the parcel will want something to eat. Ask Odile on the Rose floor', floor: 1, at: 'who' };
  if (!has('cloth')) return has('lkey') ? { step: 'Fetch the tablecloth from the linen cupboard: up the stairs and over the bridge on the Amber floor', floor: 4, at: 'door' } : { step: 'Ask Hespera on the Yellow floor for the key to the linen cupboard', floor: 2, at: 'who' };
  return { step: 'Take the crank, the cloth and the lamp to Perpetua on the Green floor, and wind out the table', floor: 0, at: 'winder' };
}

export interface Reply { say: string; to?: string; /** Words it leaves in the save, or takes. */ does?: string }
export interface Line { line: string; replies: Reply[] }
const bye: Reply = { say: 'I should get on' };
/** What somebody says. `page` is where the talk has got to; an empty one is hello. */
export function speak(k: number, page: string, has: Has): Line {
  const n = reach(has), L = (line: string, ...replies: Reply[]): Line => ({ line, replies: [...replies, bye] }), over = has('over');
  if (k === 0) {
    if (over) return page === 'how' ? L('We ate for nine hours. Then Odile brought in the pudding. Some of it was still going round when Tobias sent it back for more cream.') : L('Sit, sit. There is a chair next to mine with nobody on it, and I have been keeping it by glaring at people.', { say: 'How was dinner?', to: 'how' });
    if (page === 'house') return L('It was an ordinary house. Six of us, six floors, one on top of the other. Then it was mislaid, and when it stopped rolling everybody had come down on a different side. That is my daughter on the wall. She has not been late for dinner once in nine years. She cannot get in.', { say: 'What can I do?', to: 'carpet' });
    if (page === 'carpet') return L('There is a carpet. It used to run all the way round. It took fright and rolled itself up at the corner there. Your feet believe in a carpet, you see. Give it a push, and wherever it goes you can walk.', { say: 'And then dinner?', to: 'dinner' });
    if (page === 'dinner') return L(`Then dinner. I have the table, but no crank to wind it out, because that was sent away for. I shall want a cloth and a lamp as well. ${n < 2 ? 'Go round and see them all. Tell them to wash their hands.' : 'The others have all that, or they know who has.'}`);
    if (n >= 2 && n < 3) return L('Since you pulled that cord it has been raining on my knitting. Water is a loose thing, dear, like any other. Whoever pulls a cord gets it. Somebody else’s turn, I think.', { say: 'What is the table waiting for?', to: 'dinner' });
    if (n === 6) { const w = table(has); return L(w.length ? `The carpet has come all the way home. Look at it! Now I need ${[...w].map((q) => ({ parcel: 'the crank', cloth: 'the cloth', lamp: 'the lamp' })[q]).join(w.length > 2 ? ', and ' : ' and ')}.` : 'You have everything. Take hold of that handle and wind, and do not stop until you see the end of the table coming back round behind you.', { say: 'Tell me about the house', to: 'house' }); }
    return L(n ? 'I can see you, you know. Walking about up there like a fly. You are doing very well.' : 'You are the right way up! Oh, that is nice. I have not had a visitor the right way up since the house was mislaid. I am Perpetua. Everybody else you can see lives here too. They just do not live down here.', { say: 'What happened to the house?', to: 'house' }, { say: 'How do I get to the others?', to: 'carpet' });
  }
  if (k === 1) {
    if (over) return L('Somebody asked me to pass the butter and I passed it across the ceiling. It was the proudest moment of my life.');
    if (page === 'bun') return L(n < 6 && !has('parcel') ? 'Take one. Take it for somebody who needs it. There is a man on the stairs with a parcel of Mother’s. You can hear him going by behind Hespera’s wall. He never sounds as if he has eaten.' : 'Take one. You have earned it.', { say: 'Thank you', does: 'bun' });
    if (page === 'cords') return L('Every floor has a cord. It used to ring for tea. Now, when you pull it, whatever is loose in the house falls to that floor. Things that are not loose stay where they are, mostly out of habit. People are the same.', ...(has('wardrobe') ? [] : [{ say: 'So if I pull the green one?', to: 'green' }]));
    if (page === 'green') return L('Then it all falls to the Green floor, wardrobe and all, and off my corner. Mother will not mind. She has been saying she has nothing to wear.');
    if (page === 'piano') return L(has('piano') ? 'It is gone! I can get to the big oven again. I will miss it a little. I was using it as a shelf.' : 'That is Tobias’s. He lives over on the Amber floor and it lives in my kitchen. He plays it by shouting the notes across, and I press them. I have not told him I have only been pressing the one.');
    const more: Reply[] = [{ say: 'What are the cords for?', to: 'cords' }, { say: 'Whose piano is that?', to: 'piano' }, ...(has('bun') ? [] : [{ say: 'Something smells good', to: 'bun' }])];
    if (n === 1 && !has('wardrobe')) return L('Mind the wardrobe. It fell on my corner this morning, and the carpet cannot get by. It is always this morning here. I am Odile. I do breakfast. It is the only meal I have ever been in time for.', ...more);
    return L('It has been dawn for nine years. I have never once overslept. On the other hand I have never once finished.', ...more);
  }
  if (k === 2) {
    if (over) return L('I washed all six ends of the cloth afterwards. It took one peg.');
    if (page === 'wheel') return L('It is a winch. The wheel turns the winch and the winch lets out the carpet. The water comes from that spout up on Pim’s bridge. It lands on whoever asked last. Pull my cord and it will be me.');
    if (page === 'key') return L('The linen cupboard? You will want the key, and good shoes. I put a cloth away in there once and it was two days before I got back. It is through Tobias’s door, at the end of his bridge. The big cloth is in the chest. You will have to look up.', { say: 'Thank you', does: 'lkey' });
    if (page === 'man') return L(has('parcel') ? 'It has gone quiet behind my wall. I shall have to get a clock.' : 'He came to deliver a parcel. He took the stairs. It is the door at the end of my bridge. There is nothing wrong with those stairs, except that they go down and do not stop. Take him something to eat.');
    const more: Reply[] = [...(has('lkey') ? [] : [{ say: 'Have you got a tablecloth?', to: 'key' }]), { say: 'Who is that behind the wall?', to: 'man' }];
    if (n === 2) return L('Noon! Best drying light in the house, and it never moves. I am Hespera. I would shake hands but I am mostly soap. You want the corner opened, and I want my wheel to turn. I think that is the same thing.', { say: 'How does the wheel work?', to: 'wheel' }, ...more);
    return L('You would not believe what falls in my washing. Yesterday it was a wardrobe.', ...more);
  }
  if (k === 3) {
    if (over) return L('Midnight struck in the middle of the soup. Nobody got up. I have never been so happy.');
    if (page === 'clock') return L('It should stand in that brass ring. When it stopped, it stopped entirely, even falling. That is it, hanging there over Mother’s floor. If I set it going it will fall like anything else, so it is all in who pulls what, and in what order.', { say: 'What will catch it?', to: 'catch' });
    if (page === 'catch') return L('The bridges. Each one is a floor to somebody. A thing falling to the Rose floor will stop on the Rose bridge, if the bridge is in the way. When you are by a cord, watch for the dots. They go where it would go. If it gets in a muddle, any cord will put it back where it began.');
    if (page === 'key') return L('For winding. Not my clock, it is the wrong shape. It is for a piano, I think. Who winds a piano? Take it. Somebody will know.', { say: 'I know just the person', does: 'wkey' });
    if (page === 'bolt') return L('Through my door, over the bridge. It is a perfectly straight corridor and it comes out on Mother’s floor, which is on the ceiling. I bolted it. It made me feel peculiar.');
    const more: Reply[] = [...(has('wkey') ? [] : [{ say: 'What is that key for?', to: 'key' }]), { say: 'Is there a quicker way back?', to: 'bolt' }];
    if (n === 3) return L('Shh. It is midnight. It has been midnight for nine years, and I would like it to strike, please, so that we can all get on. I am Anselm. The carpet on that corner only goes on the stroke. It is a very old-fashioned carpet.', { say: 'Where is your clock?', to: 'clock' }, ...more);
    return L('Listen to it. Tick, tock. Two whole sounds. I had forgotten the second one.', ...more);
  }
  if (k === 4) {
    if (over) return L('I played all through dinner. Nobody listened. It was just like old times.');
    if (page === 'piano') return L('It landed in my sister’s kitchen. I had a man take a piece out of every bridge rail to get it over here, and then he saw which way it would have to go, and he sat down. Try the bell board. It works every cord in the house from one place. I have let the brake off.', { say: 'What about the cat?', to: 'cat' });
    if (page === 'cat') return L(has('wound') ? 'She is on the piano. She was only ever waiting for something better to sit on.' : 'She has been on that carpet since it rolled up. You may push it as hard as you like. She does not belong to anybody. She is the only one of us who can walk on every floor, and she will not tell us how. But she comes for music.');
    if (page === 'cord') return L('Pim’s cord? Again? Here. It is off a curtain. We do not need curtains here. The sun has been going down for nine years and I am not tired of it yet.', { say: 'Thank you', does: 'cord' });
    const more: Reply[] = [{ say: 'What is the cat doing there?', to: 'cat' }, ...(has('cord') ? [] : [{ say: n >= 5 ? 'The violet cord has come off' : 'Is that a spare bell cord?', to: 'cord' }])];
    if (n === 4 && !has('piano')) return L('Sunset. It does get the light in one’s good side. Tobias. I am a pianist. You will have noticed there is something missing.', { say: 'Your piano is in the kitchen', to: 'piano' }, ...more);
    if (n === 4 && !has('wound')) return L('Look at it! On its feet, on my floor. It is the kind that plays by itself. It has to be, with my left hand. All it wants is winding, and I gave the key to Anselm for his clock.', ...more);
    return L('Do you know, it plays better since it was dropped.', ...more);
  }
  if (over) return page === 'grow' ? L('A sideways one. With a bigger ball.') : L('I ate a jelly that was on the WALL. Gran saw me and she did not even say anything.', { say: 'What will you be when you grow up?', to: 'grow' });
  if (page === 'cord') return L('It was like that. I was swinging on it and it was like that. Uncle Tobias has got loads.');
  if (page === 'ball') return L('It is on Gran’s floor in the garden. I told it to stay. It is very good. If you tie my cord on I will tell it to come, and then you do the board thing. When it hits the gong it is dinner. It has to be dinner if it is the gong. That is the law.', { say: 'Leave it to me' });
  if (page === 'lamp') return L('I have been looking after the big lamp. It has six arms, so nobody wanted it, because there is always one arm in the way. Uncle Anselm says if it falls to all six of us at once it will not go anywhere. You take it. I have cleaned it. I licked it.', { say: 'Thank you, Pim', does: 'lamp' });
  const more: Reply[] = [...(has('cordfit') ? [] : [{ say: 'What happened to your cord?', to: 'cord' }]), ...(has('gong') ? [] : [{ say: 'Where is the ball?', to: 'ball' }]), ...(has('lamp') ? [] : [{ say: 'What is that light in your tent?', to: 'lamp' }])];
  return L(n === 5 ? 'Are you the one who has been walking on everybody? I saw you! I am Pim. I am nine. It always rains here so I am always allowed inside. The carpet will only come if it is dinner.' : 'Listen! Everybody heard the gong. EVERYBODY. Even Gran, and she is upside down.', ...more);
}
/** The man on the stairs. There is one of him on every turn. */
export function courier(page: string, has: Has): Line {
  if (has('over')) return { line: 'I found the door. It was behind me. I was so sure it would be further down.', replies: [bye] };
  if (has('parcel')) return { line: 'I will be along when I have finished this. Which door was it? No, do not tell me. There is only the one, is there not? Oh dear. There is only the one.', replies: [bye] };
  if (page === 'long') return { line: 'I was told second floor. I have been past the second floor a great many times. There are others on the stair, above and below. We wave. They seem nice. They always wave at the same time as me.', replies: [{ say: 'I have come for the parcel', to: 'parcel' }, bye] };
  if (page === 'parcel') return { line: has('bun') ? 'Is that a bun? It is warm. Nobody has ever met me on a stair with a bun. Sign here. No, never mind, I lost the pencil round about the ten thousandth landing.' : 'I am not supposed to stop until it is delivered. I am not supposed to eat it either, but I have thought about it. You have not got anything to eat, have you?', replies: has('bun') ? [{ say: 'Swap you', does: 'parcel' }, bye] : [bye] };
  return { line: 'Parcel for Lintel. You are not Lintel, are you? You are going the wrong way. Or I am. It is a very well-made stair, I will say that for it.', replies: [{ say: 'How long have you been down here?', to: 'long' }, { say: 'I have come for the parcel', to: 'parcel' }, bye] };
}
/** Shouted from floor to floor while nobody is looking after them. Who says it, and after how many corners. */
export const SHOUTS: readonly (readonly [who: number, line: string, from: number, to: number])[] = [
  [1, 'Mother! Is it still morning down there?', 0, 5], [0, 'It is always morning down here. Is it still morning up there?', 0, 5], [4, 'Whoever is under me, stop hammering!', 0, 5], [2, 'I am not under you. I am next to you.', 1, 5], [3, 'Some of us are trying to have a midnight.', 0, 5], [5, 'Gran! Gran! I can see the top of your head!', 0, 5], [0, 'Has anybody seen my other needle? It rolled off. I mean up.', 0, 4], [2, 'Who has dropped a sock in my noon?', 1, 6], [4, 'Middle C, Odile! Middle C!', 1, 4], [1, 'That was middle C!', 1, 4],
  [0, 'Everybody wash your hands!', 5, 6], [5, 'I washed them in the rain!', 5, 6], [3, 'Is anybody else hungry? It cannot only be me.', 4, 6], [4, 'What are we having?', 5, 6], [1, 'Breakfast!', 5, 6],
];
export const SHOTS: readonly string[] = ['Do you mind? That fell past me and broke a cup on the ceiling.', 'It will not work, dear. Bullets fall your way, not ours.', 'You will have somebody’s eye out, and it will not be mine.', 'Everything you throw goes home to your floor. Put it away and come and talk.'];
/** Round the table, afterwards. */
export const DINNER: readonly (readonly [who: number, line: string])[] = [[0, 'There. Is everybody sitting down?'], [3, 'I am sitting up, from where you are.'], [5, 'Can somebody pass the salt? Not that way. THAT way.'], [2, 'It has gone past me twice. Let it go round, it will come back.'], [4, 'I have not seen the top of your head for nine years, Mother. You have gone grey.'], [0, 'I have not. That is the light.'], [1, 'Eat, eat. There is breakfast after.'], [0, 'Thank you, dear. We were never lost, you know. We were only facing the wrong way.']];
