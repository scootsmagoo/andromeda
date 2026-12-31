import type { Rgb } from '../../../core/math';
import type { Manner, Trim } from './sim';

/** The seven people the player has to beat, and what they have to say about it. */
export type RivalId = 'cressida' | 'gus' | 'abernathy' | 'notice' | 'hush' | 'vesper' | 'nan';
/** Moments somebody might open their mouth at. `old` ones know what the player did to them, and where: {at}. */
export type Cue = 'grid' | 'old' | 'rams' | 'rammed' | 'passes' | 'passed' | 'hits' | 'hit' | 'wins' | 'loses' | 'last' | 'swap' | 'done';
export interface Rival {
  id: RivalId; name: string; short: string; ship: string; css: string; paint: { a: Rgb; b: Rgb; c: Rgb; glow: Rgb };
  /** One line about them, for whoever asks at the desk. */ about: string;
  trim: Trim; man: Manner; /** Notes of the voice: how high, how rough, how quick. */ voice: { hz: number; type: OscillatorType; pace: number; sway: number };
  says: Record<Cue, readonly string[]>;
}
const css = (c: Rgb) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, v) ** 0.4545)).join(' ')})`;
const rival = (r: Omit<Rival, 'css'>): Rival => ({ ...r, css: css(r.paint.glow) });

export const RIVALS: readonly Rival[] = [
  rival({ id: 'cressida', name: 'Dame Cressida Thrale', short: 'Thrale', ship: 'The Long Goodbye', paint: { a: [0.72, 0.7, 0.64], b: [0.6, 0.38, 0.1], c: [0.08, 0.07, 0.09], glow: [1, 0.78, 0.36] },
    about: 'Champion for thirty-one years. She has never hit anyone. She says it would be like hitting the furniture.',
    trim: { top: 1.02, pull: 1.1, grip: 1.1, mass: 1, half: 9, len: 30 }, man: { skill: 1.02, temper: 0, wander: 0.02, flair: 0.9, block: 0.1, slips: 0.2, want: 2.2 }, voice: { hz: 300, type: 'triangle', pace: 0.13, sway: 0.18 },
    says: {
      grid: ['Good evening. I don’t believe we’ve met. I don’t believe we shall again.', 'Do try to keep to the left, dear. That is where I put people.', 'What a brave little ship. Is it finished?'],
      old: ['Ah. The one from {at}. I had your name written down, and then I had the paper thrown away.', 'I have thought about {at} every morning since. At breakfast. Over a very small egg.', 'You passed me at {at}. I have had the corner removed.'],
      rams: ['Did we touch? How awful for you.'], rammed: ['I felt that. I shall be writing to your mother.', 'Thirty-one years, and nobody has ever scratched the gold.', 'That was my good side. They are both my good side.'],
      passes: ['Excuse me, dear.', 'Don’t get up.', 'Lovely line. I’ll take it from here.'], passed: ['Oh. Oh, I see. It’s to be that sort of evening.', 'Enjoy it. I mean that. It’s very brief.', 'Well, now. Somebody has been practising.'],
      hits: ['I am so sorry. No, I’m not.', 'It’s only paper, dear. It’s only a great deal of paper.'], hit: ['How inventive. How common.', 'In my day we lost with our gloves on.'],
      wins: ['Thank you. You were all very nearly there.'], loses: ['Hm. I had forgotten what the back of a ship looks like.'], last: ['One more time round, then I dress for dinner.'], swap: ['I was in front. I remember it distinctly.'],
      done: ['Thirty-one years. Do you know, I thought it would feel worse. Take the cup. Mind the handle, it sticks.'],
    } }),
  rival({ id: 'gus', name: 'Gus Molloy', short: 'Molloy', ship: 'Nobody’s Cargo', paint: { a: [0.5, 0.09, 0.04], b: [0.12, 0.24, 0.3], c: [0.55, 0.42, 0.12], glow: [1, 0.36, 0.12] },
    about: 'Long-distance haulier. He is still on the clock. The containers behind him are due somewhere on Thursday.',
    trim: { top: 1.02, pull: 0.84, grip: 0.9, mass: 3.2, half: 14, len: 46 }, man: { skill: 0.97, temper: 0.45, wander: 0.06, flair: 0.2, block: 0.75, slips: 0.8, want: -0.4 }, voice: { hz: 92, type: 'sawtooth', pace: 0.12, sway: 0.1 },
    says: {
      grid: ['Evening all. If anyone asks, I’m stuck in traffic.', 'I’ve got eleven tonnes of trifle in the back, so nobody bump me.', 'I’m on my lunch. I get twenty minutes. Let’s make it four.'],
      old: ['You’re the one who had me into the barrier at {at}. I had to explain that to a trifle.', 'After {at} they took it out of my wages. The barrier. The whole barrier.', 'No hard feelings about {at}. Come and drive next to me. Come right up close.'],
      rams: ['Beep beep.', 'Wide load! Wide load coming through. That’s me, I’m the load.', 'Sorry, blind spot. It’s all blind spot, this thing.'], rammed: ['That’s going on the form.', 'Oi! That’s the trifle!', 'You felt that more than I did, sunshine.'],
      passes: ['This vehicle is reversing. No it isn’t.', 'Mirror, signal, cheerio.'], passed: ['Go on then, you’ve got somewhere to be.', 'How’s my driving? Ring the number on the back.'],
      hits: ['Sign here, here, and at the bottom.', 'Delivery!'], hit: ['Who’s spilled that? I’ve only just mopped.', 'I’ve been billed! I’m freelance!'],
      wins: ['Is that it? Right. Can someone validate my parking?'], loses: ['I’ve come second to worse. I’ve come second to a bridge.'], last: ['Last lap, and then I’ve got to be in the next galaxy by nine.'], swap: ['Hang on, that’s not where I left me.'],
      done: ['Fair play. If you ever want a job, it’s awful, but there’s trifle.'],
    } }),
  rival({ id: 'abernathy', name: 'The Abernathys', short: 'Abernathy', ship: 'Joint Custody', paint: { a: [0.06, 0.12, 0.5], b: [0.5, 0.07, 0.1], c: [0.4, 0.4, 0.42], glow: [0.75, 0.4, 1] },
    about: 'Joan and Harold. Divorced, and could not agree on who got the ship, so each of them has half. They steer separately.',
    trim: { top: 1.01, pull: 1.04, grip: 0.98, mass: 1.5, half: 13, len: 28 }, man: { skill: 0.98, temper: 0.2, wander: 0.55, flair: 0.6, block: 0.2, slips: 2.6, want: 0.2 }, voice: { hz: 205, type: 'square', pace: 0.09, sway: 0.5 },
    says: {
      grid: ['Joan: Tell Harold his half is dirty. Harold: Tell Joan her half is on fire.', 'Harold: Left at the first bend. Joan: Whose left?', 'Joan: We are perfectly civil. Harold: Through solicitors.'],
      old: ['Harold: That’s the one who hit us at {at}. Joan: They hit your half.', 'Joan: Remember {at}? Harold: I remember who was steering. Joan: So does the judge.'],
      rams: ['Joan: Was that you? Harold: It was us, technically.', 'Harold: Say sorry. Joan: You say sorry. You never say sorry.'], rammed: ['Harold: They’ve scratched my side! Joan: Good.', 'Joan: That was my door. Harold: That was OUR door.'],
      passes: ['Joan: See, when you listen to me we go forwards.', 'Harold: We’re winning! Joan: Don’t say we.'], passed: ['Joan: They passed on your side. Harold: They always pass on my side.', 'Harold: I’m braking. Joan: I’m not. Harold: That explains the wedding.'],
      hits: ['Joan: I’ve sent it. Harold: Did you put my name on it?'], hit: ['Harold: It’s addressed to you, Joan. Joan: It’s addressed to both of us, Harold.', 'Joan: Who ordered soup?'],
      wins: ['Harold: We did it, love. Joan: Don’t call me love. Joan: We did, though.'], loses: ['Joan: I want it noted that my half was ahead.'], last: ['Harold: Last lap. Joan: You said that about the marriage.'], swap: ['Harold: We’ve moved. Joan: Finally.'],
      done: ['Joan: That was well flown. Harold: We agree on that. Joan: Write down the date.'],
    } }),
  rival({ id: 'notice', name: 'Final Notice', short: 'Final Notice', ship: 'Asset Recovery 9', paint: { a: [0.045, 0.045, 0.05], b: [0.62, 0.44, 0.02], c: [0.3, 0.3, 0.31], glow: [1, 0.86, 0.1] },
    about: 'A debt collector. It came to repossess the track in the third year, was told it would have to win it, and took that literally.',
    trim: { top: 1.0, pull: 1.0, grip: 1.0, mass: 2.4, half: 13, len: 30 }, man: { skill: 0.985, temper: 0.95, wander: 0.05, flair: 0.4, block: 0.4, slips: 0.6, want: 0.5 }, voice: { hz: 128, type: 'square', pace: 0.1, sway: 0 },
    says: {
      grid: ['THIS RACE MAY BE RECORDED FOR TRAINING PURPOSES.', 'YOU HAVE BEEN PRE-SELECTED FOR A COLLISION.', 'PLEASE HAVE YOUR SHIP READY FOR INSPECTION. OR IMPACT.'],
      old: ['OUR RECORDS SHOW AN INCIDENT AT {at}. INTEREST HAS ACCRUED.', 'RE: {at}. THIS IS A REMINDER. THE NEXT ONE WILL NOT BE A LETTER.', 'YOU ARE NOW THREE INCIDENTS IN ARREARS. ONE WAS AT {at}.'],
      rams: ['A SMALL ADMINISTRATIVE NUDGE.', 'THIS IS A COURTESY COLLISION.', 'DO NOT BE ALARMED. YOU ARE BEING RECOVERED.'], rammed: ['THAT HAS BEEN ADDED TO YOUR ACCOUNT.', 'NOTED. NOTED. NOTED.', 'DAMAGE ASSESSED. BLAME ASSESSED. IT IS YOU.'],
      passes: ['YOUR POSITION HAS BEEN REPOSSESSED.', 'THANK YOU FOR HOLDING.'], passed: ['YOU MAY NOT LEAVE THE PREMISES.', 'WE WILL ATTEMPT TO CONTACT YOU AGAIN SHORTLY.'],
      hits: ['PLEASE FIND ENCLOSED.', 'PAYMENT RECEIVED. THANK YOU FOR YOUR SPEED.'], hit: ['I DISPUTE THIS CHARGE.', 'A LIQUID HAS BEEN SERVED ON ME. I SERVE THINGS. THIS IS IRREGULAR.'],
      wins: ['CLOSED. PAID IN FULL.'], loses: ['I WISH TO SPEAK TO MY SUPERVISOR. I AM MY SUPERVISOR.'], last: ['THIS IS YOUR FINAL LAP. THERE WILL BE NO FURTHER LAPS.'], swap: ['THERE HAS BEEN AN ERROR. ERRORS ARE MY JOB.'],
      done: ['YOUR DEBT HAS BEEN WRITTEN OFF. I DO NOT KNOW HOW TO FEEL. I HAVE FILED IT UNDER WEATHER.'],
    } }),
  rival({ id: 'hush', name: 'Brother Hush', short: 'Hush', ship: 'Contemplation', paint: { a: [0.26, 0.15, 0.06], b: [0.5, 0.33, 0.13], c: [0.03, 0.03, 0.035], glow: [0.4, 0.95, 0.85] },
    about: 'Took a vow of silence forty years ago and has kept it. The radio stays on. You learn a lot from how a man breathes.',
    trim: { top: 1.0, pull: 1.05, grip: 1.05, mass: 1.3, half: 10, len: 24 }, man: { skill: 1.0, temper: 0, wander: 0.01, flair: 0.7, block: 0, slips: 0.3, patient: true, want: -0.8 }, voice: { hz: 150, type: 'sine', pace: 0.3, sway: 0.05 },
    says: {
      grid: ['(breathes in)', '(a small bell)', '(the creak of a man kneeling in a cockpit)'], old: ['(breathes in, remembering {at})', '(the sound of a page being turned back to {at})'],
      rams: ['(a gasp. Then a very long, sorry sort of silence)'], rammed: ['(forgives you, audibly)', '(turns the other wing)', '(a bell, struck slightly harder than it needed to be)'],
      passes: ['(hums one note)', '(passes in silence. It is worse)'], passed: ['(a sigh with forty years in it)', '(nods. You can hear the hood)'],
      hits: ['(a small, terrible giggle)'], hit: ['(slurps, politely)', '(blesses himself, or possibly you)'], wins: ['(weeps)'], loses: ['(laughs until the tape runs out)'], last: ['(stands up. Sits down again)'], swap: ['(is not surprised. Nothing surprises him)'],
      done: ['Well flown.', ],
    } }),
  rival({ id: 'vesper', name: 'Vesper Kite', short: 'Kite', ship: 'Worse Idea', paint: { a: [0.62, 0.05, 0.3], b: [0.06, 0.4, 0.45], c: [0.32, 0.31, 0.3], glow: [1, 0.16, 0.6] },
    about: 'Nineteen, three engines, one seat, no brakes. The brakes were heavy, so she sold them to pay for the third engine.',
    trim: { top: 1.04, pull: 1.2, grip: 0.98, mass: 0.6, half: 9, len: 24 }, man: { skill: 1.005, temper: 0.35, wander: 0.22, flair: 1, block: 0.05, slips: 3.4, want: 1 }, voice: { hz: 390, type: 'triangle', pace: 0.065, sway: 0.35 },
    says: {
      grid: ['Hi! I’ve bet everything on me. Everything! I live in here now!', 'What’s the slowest anyone’s ever died on this track? Asking for a friend. It’s you.', 'If I explode, that’s not a tactic. Unless I win. Then it was a tactic.'],
      old: ['YOU! From {at}! I’ve got your face on my dashboard! I throw things at it!', 'Remember {at}? I do, I’ve still got a bit of it in my knee!'],
      rams: ['Boop!', 'That’s how we say hello where I’m from! I’m from here!', 'I don’t have brakes, so legally that was weather!'], rammed: ['Oh, it is ON. It was already on. It’s more on!', 'Hey! I need that engine! I need, like, two of them!'],
      passes: ['Byeee!', 'You’re doing great! Down there! Behind me!', 'Wheeeee!'], passed: ['No no no no no come back I wasn’t ready!', 'Fine! I’ll get you in the bend! I’ll get everyone in the bend!'],
      hits: ['Ha! I didn’t even read what it was!'], hit: ['WHY is there SOUP', 'I can’t pay that! I don’t even have a floor!'],
      wins: ['I WON? I won! I can buy a floor!'], loses: ['Best race of my LIFE. What did I come?'], last: ['Last lap! Everything’s red! I think that’s good!'], swap: ['Whoa! Do it again!'],
      done: ['You are my favourite person and I’m going to destroy you next time. Hug? No? Next time!'],
    } }),
  rival({ id: 'nan', name: 'Nan Teasdale', short: 'Nan', ship: 'Kettle’s On', paint: { a: [0.32, 0.5, 0.42], b: [0.7, 0.66, 0.56], c: [0.55, 0.2, 0.22], glow: [0.55, 1, 0.6] },
    about: 'Ninety-one. Knits on the straights. Has put more people in the wall than the wall has.',
    trim: { top: 1.0, pull: 1.0, grip: 1.03, mass: 1.7, half: 13, len: 24 }, man: { skill: 0.99, temper: 0.3, wander: 0.1, flair: 0.45, block: 0.5, slips: 0.7, want: 0 }, voice: { hz: 262, type: 'triangle', pace: 0.11, sway: 0.3 },
    says: {
      grid: ['Hello, my love. Have you eaten?', 'I’ve done you a scarf. I’ll give it to you after, if there’s an after.', 'Ooh, isn’t it bright. Is that the crowd, or is something on fire?'],
      old: ['I haven’t forgotten {at}, petal. I forget the milk, I forget my teeth. Not that.', 'You were ever so rough at {at}. I’ve knitted it. It’s a long scarf.'],
      rams: ['Mind out, sweetheart.', 'Oops-a-daisy. Did Nan do that?', 'Shift up, there’s a love.'], rammed: ['Well! I’ve dropped a stitch!', 'I knew your sort in the war. I won that, too.'],
      passes: ['Coo-ee!', 'Don’t mind me, I’m only going to the front.'], passed: ['Off you go, then. Wrap up warm.', 'That’s right, dear, tire yourself out.'],
      hits: ['There’s soup on the road, my love. Sorry. It’s leek.', 'I’ve popped a bill in the post for you, dear.'], hit: ['Needs salt.', 'I’m a pensioner!'],
      wins: ['Oh, that’s nice. Put it with the others.'], loses: ['It’s only a bit of fun, dear. I’ll have you next week.'], last: ['One more, and then I’ve a pie to see to.'], swap: ['Ooh. That took me back. About two hundred yards.'],
      done: ['Come here, let me look at you. Champion. And so thin.'],
    } }),
];
export const RIVAL = Object.fromEntries(RIVALS.map((r) => [r.id, r])) as Record<RivalId, Rival>;

/** The two people in the box above the start. Plume gets excited. Miss Ledger has the figures. {a} did it, {b} had it done to them, {n} is a number in words. */
export type Beat = 'hello' | 'back' | 'grid' | 'final' | 'go' | 'pass' | 'passLed' | 'lost' | 'ramBy' | 'ramOn' | 'ramThem' | 'wall' | 'hazard' | 'soup' | 'invoice' | 'swap' | 'anvil' | 'umbrella' | 'wind' | 'drift' | 'hoops' | 'near' | 'jump' | 'loop' | 'tunnel' | 'lead' | 'tail' | 'lastlap' | 'close' | 'clear' | 'photo' | 'win' | 'podium' | 'lose' | 'dead' | 'champion' | 'aft' | 'guns' | 'record' | 'theirpass' | 'nitro' | 'idle' | 'quit' | 'grudge' | 'fumble';
type Line = readonly ['P' | 'L', string];
export const BOX: Record<Beat, readonly Line[]> = {
  hello: [['P', 'And there’s a stranger on the approach! Come in, come in, we have a spare number and no questions!'], ['L', 'We have one question. It is about next of kin. It’s on the back of the form.']],
  back: [['P', 'They’re back! Ladies, gentlemen and others, they are back!'], ['L', 'They are. I had them down for more sense.']],
  grid: [['P', 'Eight ships, one road, and no two of them agree what it’s for!'], ['L', 'The road is a hundred and thirty paces wide. The first corner is not.'], ['P', 'Look at them. Shoulder to shoulder. You can smell the varnish.'], ['L', 'Weather today: none. It’s space.'], ['P', 'I’ve got goosebumps, Ledger. I’ve got goosebumps on the goosebumps.']],
  final: [['P', 'The cup final! Thirty-one years I’ve been saying "Thrale wins" and I have not once had to look up!'], ['L', 'This track was voted against. By everyone. Including the track.']],
  go: [['P', 'AND THEY’RE AWAY! Well, most of them! No, all of them!'], ['P', 'GO GO GO! I’m not supposed to say that! I’m impartial! GO!'], ['L', 'That is the start. I have a little button for it. I enjoy the button.']],
  pass: [['P', 'Past {b}! Did you see that? I didn’t, I was looking at the sandwiches!'], ['P', 'Up the inside of {b}, and {b} is NOT pleased!'], ['L', '{n} place. {b} has been informed.'], ['P', 'Round {b} like they were a roundabout!'], ['L', 'That is a clean pass. We don’t get many. I had to look up the form.'], ['P', 'Bye bye, {b}! Lovely having you!']],
  passLed: [['P', 'THEY LEAD! The new number LEADS! Somebody wake up the engraver!'], ['L', 'First place. I’ve sharpened the other pencil.'], ['P', 'In FRONT! With nobody ahead but the scenery!']],
  lost: [['P', 'Oh, and {b} goes by! With a wave! That was a wave, wasn’t it?'], ['L', '{b} takes the place. I believe that was a gesture and not a wave.'], ['P', '{b} says thank you very much, I’ll have that!'], ['L', 'Down to {n}. It’s warmer at the back. More company.']],
  ramBy: [['P', 'OOF! Straight into {b}! The stewards are looking the other way! They’ve been told to!'], ['L', 'Contact with {b}. The rule book says nothing about it. I have checked, it’s one page.'], ['P', 'They’ve put {b} in the barrier! I had lunch with {b}!'], ['L', '{b} has moved four metres left. It was not {b}’s idea.']],
  ramOn: [['P', '{a} has just hit them! In front of everyone! In front of their MOTHER, for all we know!'], ['L', '{a} there, practising {a}’s signature.'], ['P', 'Oh, {a}, you brute! Do it again! No, don’t! Ledger, what do I want?'], ['L', 'That noise was {a}. The smaller noise was the paint.']],
  ramThem: [['P', '{a} and {b} are having a disagreement at twelve hundred metres a second!'], ['L', '{a} has touched {b}. {b} has touched the wall. It’s a sort of dance.'], ['P', 'Handbags! {a} and {b}! Handbags!']],
  wall: [['P', 'Into the wall! The wall’s fine, everybody! The wall is FINE!'], ['L', 'The wall is undefeated.'], ['P', 'That’s one way round the corner!'], ['L', 'They’ve found the edge of the track. It’s clearly marked. It glows.'], ['P', 'Sparks! Lovely! The front row pays extra for that!']],
  hazard: [['P', 'Right into it! It SWINGS! It’s been swinging all DAY!'], ['L', 'For anyone new: that thing goes left, and then it goes right. That’s everything it does.'], ['P', 'Ohhh, that’ll have rattled the cutlery!']],
  soup: [['P', '{a} is in the soup! I’ve waited eleven years to say that!'], ['L', 'It’s leek, I’m told. It comes out at sixty degrees.'], ['P', 'Soup on the track! Croutons at turn four!']],
  invoice: [['P', '{a} has been SERVED! Mid-corner! Itemised!'], ['L', 'I’ve seen the invoice. They were charged for the envelope.'], ['P', 'And there go {a}’s savings, and with them, {a}’s speed!']],
  swap: [['P', 'What? WHAT? They were there and now they’re THERE! Ledger!'], ['L', 'A clerical error. Mine, possibly. I’ve initialled it.'], ['P', 'They’ve swapped places with {b}! {b} is looking at their own hands!']],
  anvil: [['P', 'They’ve picked up the ANVIL! Get out of the way! Get your nan out of the way!'], ['L', 'That ship now weighs as much as a small cathedral. Please don’t applaud, it encourages it.']],
  umbrella: [['P', 'Turned it away! With an UMBRELLA! That’s breeding!'], ['L', 'Returned to sender. Correctly stamped, too.']],
  wind: [['P', 'That’s the tinned wind! Hold on to your hats! That’s MY hat!'], ['L', 'The label says to open it away from the face.']],
  drift: [['P', 'SIDEWAYS! Completely sideways! They’re looking at the corner out of the passenger window!'], ['L', 'I make that a three-point slide. I’d have given it four, but I’m not like that.'], ['P', 'Oh, that’s silk! That’s butter! That’s silk with butter on it!']],
  hoops: [['P', 'Through the hoops! All of them! Like a very fast seal!'], ['L', 'Hoops are optional. So is style, I’m told.']],
  near: [['P', 'Missed it by a coat of paint!'], ['L', 'I measured that. I’d rather not say.']],
  jump: [['P', 'And there’s no road there! There has NEVER been a road there!'], ['L', 'We ran out of road in the first year. People seemed to like it.'], ['P', 'They’re flying! They were already flying! They’re flying MORE!']],
  loop: [['P', 'Up and over! Keep your lunch where it was!'], ['L', 'At the top of that they’re upside down. In space that’s an opinion.']],
  tunnel: [['P', 'In they go! I can’t see them! I’ll do the noises! NEEEOWWW!'], ['L', 'We have cameras in there, Hector. We’ve always had cameras in there.']],
  lead: [['P', 'Still in front! I’ve bitten through my pencil!'], ['L', 'The lead is holding. Hector has eaten a pencil. Both are being timed.']],
  tail: [['P', 'Last at the moment! But oh, what a VIEW they’ve got of everybody!'], ['L', 'Eighth. It’s mathematically still a position.']],
  lastlap: [['P', 'LAST LAP! If you’ve been saving anything, spend it! Spend it NOW!'], ['L', 'One lap left. This is the one we write down.'], ['P', 'The bell! The last lap! I can’t feel my feet, and I’m sitting on them!']],
  close: [['P', 'There’s NOTHING between them! You couldn’t get a postcard in there!'], ['L', 'Less than half a second. I’ve started holding my breath. It’s unprofessional.'], ['P', '{b} is so close they can read the dials!']],
  clear: [['L', 'Nobody within three seconds. They could stop for a stamp.'], ['P', 'Where IS everybody? Have we lost them? Should we ring someone?']],
  photo: [['P', 'PHOTO! It’s a PHOTO! Nobody move! Nobody BREATHE!'], ['L', 'I have the photograph. Let me find my glasses. They’re on my face.']],
  win: [['P', 'THEY’VE WON IT! They’ve WON! I’m kissing Ledger! I’m NOT kissing Ledger! They’ve WON!'], ['L', 'First. I’ve underlined it. Twice. I don’t underline.'], ['P', 'WINNER! Get the band! Get the OTHER band!']],
  podium: [['P', 'On the podium! There’s a step for that! It’s a nice step!'], ['L', 'A respectable result. I’ll put a small tick.']],
  lose: [['P', 'Oh, hard luck! Give them a hand, everyone! Not that sort of hand!'], ['L', 'I’ve written it in pencil. We could always do it again.'], ['P', 'They’ll be back! They’ve got that look! It might be wind!']],
  dead: [['L', 'And they’re home. We were about to turn the lights off.']],
  champion: [['P', 'THE CUP! THRALE IS BEATEN! THIRTY-ONE YEARS! I DON’T HAVE ANY MORE WORDS! THAT WAS ALL OF THEM!'], ['L', 'Hector is crying. I am not crying. I am updating the figures with some water in my eyes.']],
  aft: [['P', 'They’ve… they’ve got up. They’ve left the seat. Is that allowed?'], ['L', 'Nobody has ever asked before. The ship seems to be managing.']],
  guns: [['L', 'Somebody is shooting. I’d remind drivers that the scenery is hired.']],
  record: [['P', 'That’s a RECORD! That’s the fastest lap they’ve ever done! I’ve got it framed already!'], ['L', 'A new best. I’ve crossed the old one out very gently.']],
  theirpass: [['P', '{a} goes past {b}! I had money on {b}!'], ['L', '{a} takes {b} at the bend. There’ll be a letter.']],
  nitro: [['L', 'That is not a legal amount of fire. The stewards are looking at their shoes.']],
  idle: [['L', 'For those waiting: the pies are in the blue boat.'], ['P', 'Practice laps, everybody! It counts for nothing and they’re STILL trying to kill each other!'], ['L', 'Would the owner of a small red shuttle please come to the start line. It’s on it.'], ['P', 'If you’d like to race, just ask at the desk! If you’d like to live, there’s a gift shop!']],
  quit: [['P', 'Oh! They’ve gone! They’ve just left! Was it something I said?'], ['L', 'Retired. I’ve put "other engagements".']],
  grudge: [['P', 'There’s history between those two, Ledger!'], ['L', '{a} has not forgotten. I keep a list. {a} keeps a longer one.']],
  fumble: [['P', '{a} has gone wide! {a} has gone very wide! {a} is in the car park!'], ['L', '{a} has made a mistake. I’ve written down the time, for {a}’s birthday card.']],
};
export const ORDINAL = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'];
