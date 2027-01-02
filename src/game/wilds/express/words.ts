/** Everything that is said about the train, by whoever is saying it. */
export const WHO = {
  guard: { name: 'Osric Penhallow', title: 'Guard, the Night Express', css: '#ffb347' },
  mother: { name: 'Mother Midnight', title: 'The Small Hours', css: '#ff6a3c' },
  tarr: { name: 'Mina Tarr', title: 'Berth nine', css: '#ffd9a0' },
  waiter: { name: 'Lucian', title: 'Head waiter', css: '#ff9a8a' },
  widow: { name: 'Mrs Ottoline Frayne', title: 'Table four', css: '#d9b0ff' },
  clerk: { name: 'Piotr Vell', title: 'Table six', css: '#9fd0ff' },
  robot: { name: 'Nines', title: 'Table seven', css: '#9ff0d0' },
  gardener: { name: 'Halloran', title: 'Garden car', css: '#a8e08a' },
  band: { name: 'Delphine Oake', title: 'The Sleeper Trio, all that is left of it', css: '#ffc0d8' },
  master: { name: 'Stationmaster Bellwether', title: 'Evermore', css: '#bfe8ff' },
} as const;
export type Who = keyof typeof WHO;

export const LINES = {
  hail: ['You there, in the small ship. This is Osric Penhallow, guard of the Night Express. I have never had to say this before. Could you catch us up, please?', 'We are due into Evermore at midnight, and that is the end of the line. We should be slowing down. We are doing the other thing.', 'I have rung the cab forty times. Nobody is in it. I looked through the keyhole and there was only a mug.'],
  freight: ['Now the goods wagons are alight, at the back there. That will be our own sparks. They were not built for this and neither was I.', 'Get under the train, behind my van, and shoot through the couplings. They are between the wheels. I would do it, but I have a rail to hold on to.'],
  cut: ['That is two gone. The pickled herring was in those. Nobody is to tell the kitchen.', 'Two more. Goodbye, pianos.', 'And that is the last of them! I can see stars out of the back window. I do not like it, but it is better than fire.'],
  gang: ['Oh, perfect. Rocket sledges. It is the Small Hours. They rob whatever is running late.', 'We are not late, and I told them so, and they said they had brought a clock.'],
  mother: ['Nobody at the wheel, dears! It is practically salvage. Help yourselves, and mind the china.', 'Wind me up and let me at them! Somebody hold the clock.', 'You have stopped my clock. Do you know what that clock is worth? It is right twice as often as you are.'],
  plates: 'The dining car is throwing plates at them. It is not helping, but morale is very high.',
  clear: 'They are going home. They always do, about dawn. Well flown.',
  points: ['There is something standing on the line ahead. Several somethings. People will leave things on a railway.', 'Each set of points has a great red lamp beside it. Shoot the lamp, and they go over, and we go round. Get in front of us, as fast as you can.'],
  over: ['Over she goes! Round the outside, and not a cup broken.', 'And again! The second sitting has gone back to its soup.', 'That is the lot. I may sit down.'],
  ram: ['We went through it. Through it! The buffet has become one dish.', 'Through that one as well. She does not even blink.', 'Every time we do that I lose a button. Please do shoot the lamp.'],
  dock: ['Nothing between us and Evermore now but the line. Come round to the back. There is a veranda, with two red lamps. Tie up there, and mind the step.', 'I will have your ticket ready.'],
  down: ['We got a rope on you. It was the one for the luggage. You were lighter than the luggage.', 'That was a near one. The first class passengers would like to see it again.', 'Your ship is patched with a tablecloth in one place. Do not look for it.'],
  faster: ['Seventy knots over what is painted on the dial. Then there is a picture of a skull, and then the dial stops.', 'She has never been late, you see. Forty-one years. I think she means to be early.'],
};
/** Said by the guard over the whole length of the train, when somebody flies along it for the pleasure of it. */
export const ANNOUNCE = ['Ladies and gentlemen, on your left, the same ship as before.', 'The dining car is now open. It was always open. It is a formality.', 'We are running to time. I only mention it because I enjoy it.', 'Will whoever is flying past the sleeping cars please do it more quietly.', 'Passengers for Evermore should be in any part of the train. We stop properly now.', 'There is a hat in the corridor. It has asked not to be moved.'];
export const PLATFORM = {
  tarr: 'Midnight. On the stroke. Did you see her put her feet down? I never taught her that.',
  master: 'The 00.00 into Evermore is on time. I have the next one chalked up, as agreed. The ink is real this time. Would you care to put your name against a seat?',
  yes: 'Seat one, carriage one, for life. Nobody has asked for it before. I think they thought somebody was driving.',
  later: 'I have written it down anyway. Seat one, carriage one, for life. You may change your mind about it on the way.',
};
