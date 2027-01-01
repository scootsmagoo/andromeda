import type { Who } from './words';

/** What people on the train say, before and after. `to` goes on to another beat, `does` is for the realm to see to. */
export interface Beat { line: string; say: { label: string; to?: string; does?: string }[] }
export type Scene = Record<string, Beat>;
const bye = (label: string, does?: string) => [{ label, does }];

export const ABOARD: Partial<Record<Who, Scene>> = {
  guard: {
    start: { line: 'Welcome aboard the Night Express. I am so very glad to see you, and I must ask to see your ticket.', say: [{ label: 'I have not got one', to: 'none' }, { label: 'Your train is running away', to: 'rules' }] },
    rules: { line: 'It is. And in forty-one years nobody has walked through it without a ticket. I can only cope with one of those things changing tonight.', say: [{ label: 'One to Evermore, then', to: 'sold' }] },
    none: { line: 'Then you will want one to Evermore. Single. I do not think we can honestly sell you a return.', say: [{ label: 'One to Evermore, then', to: 'sold' }] },
    sold: { line: 'There. Punched. Now: our driver is called Mina Tarr. Forty-one years in that cab, and signed off for good at tea time. I thought somebody else had signed on. So did somebody else.', say: [{ label: 'Who has the key to the cab?', to: 'key' }] },
    key: { line: 'Tarr never handed it in. I have asked in the dining car and got four answers. People tell you things, though. I have a hat on, and it puts them off.', say: bye('I will ask them', 'ticket') },
    again: { line: 'Forward, through the dining car. Do hold on to something at the bends. She leans.', say: bye('Thank you') },
    after: { line: 'To time, everywhere, all night. I check my watch against her now. Your seat is in the garden car, at the front. I have dusted it, and then sat in it, to be sure, and dusted it again.', say: bye('Thank you, Osric') },
  },
  waiter: {
    start: { line: 'Good evening. The fish is off. I mean that it has left. We took the last bend at eleven hundred metres a second and it went through the wall.', say: [{ label: 'I am looking for Mina Tarr', to: 'tarr' }, { label: 'Could you move that trolley?', to: 'trolley' }] },
    trolley: { line: 'The pudding trolley? Nobody moves the pudding trolley. One lets off its brake when the floor leans the right way, and one stands back.', say: [{ label: 'I am looking for Mina Tarr', to: 'tarr' }, { label: 'I see', does: 'trolley-told' }] },
    tarr: { line: 'The driver? I have never had that pleasure. But it is a curious thing. Berth nine is not booked tonight, and berth nine has ordered soup.', say: [{ label: 'I could take it along', to: 'soup' }] },
    soup: { line: 'Would you? Leek and potato. Walk, please, in the sleeping car. They throw slippers, and I have seen one of them hit a bishop.', say: bye('Take the soup', 'soup') },
    again: { line: 'Berth nine, in the sleeping car. The trolley is only waiting for a bend.', say: bye('On my way') },
    after: { line: 'We brake like a feather now. I poured a glass of water at a hundred kilometres out and it was still looking at the ceiling when we stopped. Soup?', say: [{ label: 'Yes, please', to: 'bowl' }, { label: 'Not just now' }] },
    bowl: { line: 'Leek and potato. There is always one for berth nine, whether or not it is booked.', say: bye('Thank you, Lucian', 'eat') },
  },
  widow: {
    start: { line: 'Mina Tarr? A giant of a man, with a beard you could lose a cat in. He waved to me once, in the fog at Lessing Halt. Very large hands.', say: [{ label: 'You are sure it was Tarr?', to: 'sure' }, { label: 'Thank you' }] },
    sure: { line: 'My dear, he was leaning out of an engine. Who else leans out of an engine?', say: bye('Somebody mending it, perhaps') },
    after: { line: 'So it was the boilerman I waved to, all those years. Well. He waved back, and that is what one wants.', say: bye('Good night, Mrs Frayne') },
  },
  clerk: {
    start: { line: 'Tarr? Young. Red scarf, sings at the signals. I have taken this train every night for nineteen years, and I have never seen them either, if that is what you are asking.', say: [{ label: 'Then how do you know about the scarf?', to: 'scarf' }, { label: 'Thank you' }] },
    scarf: { line: 'One has to picture somebody. You try sleeping in a thing this size without picturing somebody.', say: bye('I suppose so') },
    after: { line: 'Nineteen years I slept soundly because somebody was driving. Now I know nobody is, and I sleep better. She does not want to hit anything either.', say: bye('Good night, Piotr') },
  },
  robot: {
    start: { line: 'I can be exact. The cab door has a counter on it. In forty-one years it has been opened fourteen thousand nine hundred and sixty-five times, once each evening. Always by somebody carrying a book.', say: [{ label: 'A book?', to: 'book' }, { label: 'Thank you' }] },
    book: { line: 'A different one each time. I had assumed it was the manual. It is not a long manual. I have read it, and it says “See driver”.', say: bye('That is worth knowing') },
    after: { line: 'The counter on the cab door now goes up when you visit. I have started a second column for you.', say: bye('Thank you, Nines') },
  },
  band: {
    start: { line: 'I am the piano. The bass is in the luggage and the drums went out of the window at the last bend, with the drummer’s blessing. He is under table nine, and quite well.', say: [{ label: 'Play something', does: 'play' }, { label: 'Mind your fingers' }] },
    after: { line: 'We are a trio again. They will be back when they have eaten. Any requests?', say: [{ label: 'The one you were playing', does: 'play' }, { label: 'Not tonight' }] },
  },
  tarr: {
    early: { line: 'If that is not soup, I am asleep.', say: bye('I will come back') },
    start: { line: 'Leek and potato. You are a kind soul. Sit. No, you will not want to, will you, with the curtains swinging like that. She is well over the line, tonight.', say: [{ label: 'You are Mina Tarr', to: 'you' }] },
    you: { line: 'I was the driver of this train until tea time. Tonight I am a passenger. First one I have ever paid for. Everybody keeps asking who is driving it.', say: [{ label: 'Who is driving it?', to: 'who' }] },
    who: { line: 'The same as always. I would rather you saw for yourself. Here is the key to the cab. Mind the step, and put your hand on the warm pipe, and then ask me again.', say: [{ label: 'You could come with me', to: 'come' }, { label: 'Take the key', does: 'key' }] },
    come: { line: 'I am coming. I am seventy-three, so I am coming in my own time. I will have to go by the lamp-room, and that is a long ladder. You run on over the roof.', say: bye('Take the key', 'key') },
    again: { line: 'Forward, through the garden. I am only finding my other shoe.', say: bye('See you there') },
    after: { line: 'I am on page forty. I have never got past page forty before. She used to want company about now. She has you, and the whole platform at Evermore, so I get to find out who did it.', say: bye('Good night, Mina') },
    cab: { line: 'There. That is who. Nobody. I have sat in that seat for forty-one years and I have never touched a handle. I came in every night with a book, and I said good evening, and she drove.', say: [{ label: 'The train drives itself?', to: 'self' }, { label: 'Then why will it not stop?', to: 'why' }] },
    self: { line: 'She knows every signal on the line. I told her about my day. It is a good job, if you can get it.', say: [{ label: 'Then why will it not stop?', to: 'why' }] },
    why: { line: 'I left tomorrow’s timetable on the seat, like a fool. Look at it. There is nothing on it. This is the last run. She can read, you know. She has read forty-one years of them.', say: [{ label: 'It does not want to get there', to: 'late' }] },
    late: { line: 'They take a train off if it runs late. She has never been late. So she goes faster, and she thinks that if she is early enough there will be time left over. I ought to have sat down and explained it.', say: [{ label: 'Put another train on the timetable', to: 'another' }] },
    another: { line: 'I am retired. I cannot put on so much as a kettle. But Evermore can. That is Bellwether’s lamp on the tube there. Ask. You have a way with soup.', say: bye('Call Evermore', 'call') },
    tell: { line: 'You had better tell her, then. Not in words. She only ever listened to the whistle. Two long, and then one that goes up at the end. That means there is another train after this one.', say: bye('I will tell her', 'ready') },
    hurry: { line: 'The whistle. The brass handle on the chain. Two long, and one that goes up at the end.', say: bye('Yes') },
  },
  master: {
    start: { line: 'Evermore. Stationmaster. I can see your lamp from here, which I ought not to be able to do for another ten minutes. Is this about the buffers?', say: [{ label: 'We need another train after this one', to: 'why' }] },
    why: { line: 'There is no call for one. I put down the passengers, the company put down a line under it. Who would it be for?', say: [{ label: 'Me. Save me a seat', to: 'seat' }, { label: 'Everybody on it. Ask them', to: 'ask' }] },
    seat: { line: 'One passenger. Well. It is one more than the form requires. I have it in chalk: the 00.00, tomorrow, and daily after that. Now will you please stop the one you are on?', say: bye('Thank you', 'promise') },
    ask: { line: 'I have just held the tube out of the window and I can hear them from here. Very well. In chalk: the 00.00, tomorrow, and daily after that. Now will you please stop the one you are on?', say: bye('Thank you', 'promise') },
  },
  gardener: {
    start: { line: 'Mind the ferns. The forward door has grown shut. I did ask the wisteria nicely. If you are for the cab, the ladder goes up through the dome, and then it is over the roof.', say: [{ label: 'Over the roof?', to: 'roof' }] },
    roof: { line: 'There are boards along the top. Gantries come over low, with red lamps on. When you see one, get down off the boards into a dip and let it by. I would not argue with one. I had a longer hat.', say: bye('Down off the boards. Right', 'roof-told') },
    again: { line: 'Up the ladder. Red lamps, down in a dip, and off you go again.', say: bye('Thank you') },
    after: { line: 'I cut a way through to the front for you. The wisteria has forgiven me. Your seat is under the lemon tree, and there are lemons in it, sometimes.', say: bye('Thank you, Halloran') },
  },
};
export const SLEEPERS = ['Some of us are horizontal.', 'Walk!', 'Is it morning? Then no.', 'That was my good slipper.', 'I was winning that dream.'] as const;
export const CAB = {
  empty: 'The driver’s seat is empty. There is a mug on it, and tomorrow’s timetable. The timetable has nothing on it.',
  brakes: ['It slowed down, and then it took a run at it.', 'The whole engine shook its head. It is going faster than before.', 'The handle has come off in your hand.'],
};
