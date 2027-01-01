/** Everything said, by him and by the lamps. He has been brought up to be polite, and has had a long time to practise. */
export const WHO = 'Admiral Quill', SHIP = 'The Long Patience', CSS = '#7dffb0';
export const HAIL = {
  line: 'Good evening, unknown vessel. Admiral Everard Quill, of the flagship Long Patience. Do forgive the hour. I am obliged to ask you for the password.',
  again: 'Good evening. It is you, is it not? I hoped it might be. I am afraid I still have to ask for the password.',
  say: [
    { label: 'I do not know the password.', back: 'No. Nobody does, these days. I had rather hoped you would be the exception.' },
    { label: 'Admiral, the war is over.', back: 'So people tell me, now and then, when they would like me to stop. I should need it in the proper form.' },
    { label: 'Is it “please”?', back: 'It was “please” on a Tuesday, once. We were all very young. I am sorry. It is not Tuesday.' },
  ],
  order: { label: 'I have an order for you, from the Linnet.', back: 'Then you must bring it to me by hand. That is the regulation. I am to fire on you until you do. I do apologise.' },
  none: 'No answer. Quite right. One should never give it over an open channel.',
  wake: 'Beat to quarters, if you please. Lamps on, all decks.',
};
export const LINES = {
  strafe: 'I shall begin with the flak. You may find it healthier close in.',
  gun: ['Oh, well shot. Damage party to that gun, please.', 'That was the best gun crew in the fleet. It is a long time since they had any practice.', 'Do mind the pieces. They were expensive.', 'Two hundred years, and somebody finally hits something.', 'I had that one repainted for the victory parade. There was going to be a parade.', 'I felt that. I had forgotten that one does.'],
  ghost: 'That gun was shot away the first winter. I do not think anyone has told it.',
  bay: 'The boys are all away, then. They never did wait to be told.',
  half: 'You fly very nicely. Were you taught, or do you simply not mind?',
  trench: 'You have silenced my guns. I still have the shield. I should be so grateful if you left the pylons alone.',
  pylon: ['That is one of the pylons.', 'And that is another. You are not a listener, are you.', 'Mind the pipes. We never did finish the pipes.', 'I can see the stars through the shield now. How nice.'],
  open: 'There is a hole in my side, a little forward of the middle. I would rather you did not. The decks are not safe.',
  inside: 'Please wipe your feet. I am sorry. It is what one says.',
  doors: 'The bulkheads shut by themselves. They think we are sinking. I have not the heart to tell them.',
  hall: 'This was the great hall. Eleven hundred sat down together. On the last night there was a cake.',
  hall2: 'They are all still at their places. I can hear them not talking.',
  heart: 'And that is the heart of her. I ought to stop you. I find I am curious to see whether I do.',
  clamp: ['One.', 'Two. She is running very warm.', 'Three. I should stand further back, in your place.', 'That is all of them. There is nothing holding her now but habit.'],
  dead: 'Ah. There. How quiet it is. You had better hurry. The big gun is the shortest way out, and she will not wait for either of us.',
  flee: ['Bow is straight ahead. Do not stop for anything.', 'She is going, deck by deck. Faster, please.', 'I can see your light. Keep on. Keep on.'],
  last: 'Captain? If anybody should ask. We held.',
  lastKind: 'All hands, stand down. Thank you. It was a very long watch. Goodnight.',
  down: ['I had you towed clear. One does not finish a duel with somebody who is unconscious.', 'You went to sleep in the middle. I have waited. I am good at it.', 'Shall we call that one practice? From the same place, when you are ready.'],
  bell: 'Is that the bell? Who has the watch?',
  late: 'It came, then. It did come. Thank you for reading it to me. I should have hated to miss it.',
};
/** What the signal lamps say, in the order they are found. Each ends by saying where the next one is. */
export const LAMPS = [
  { ship: 'The Kindly Light', line: 'TO ANY SHIP. HE WILL NOT STOP UNTIL HE IS RELIEVED. THOSE WERE HIS ORDERS. A COURIER CAME WITH NEW ONES. ASK THE ENEMY WHAT BECAME OF HER.', next: 'Find the enemy ship, the Small Mercy' },
  { ship: 'The Small Mercy', line: 'WE SHOT DOWN THE COURIER. WE THOUGHT SHE WAS A BOMB. SHE WAS ONLY FAST. SHE IS LYING ASTERN OF US. THE LETTER IS STILL IN HER. WE ARE SORRY.', next: 'Find the courier, the Linnet' },
  { ship: 'The Linnet', line: 'FLEET TO LONG PATIENCE. IT IS FINISHED. NOBODY WON. WHOEVER BRINGS YOU THIS HAS THE WATCH. SAY “I RELIEVE YOU, SIR” AND COME HOME.', next: 'You have his orders. Take them to him, at the heart of the ship' },
] as const;
export const RELIEF = {
  open: 'What is that you have there? That is the fleet’s own hand. Read it to me. My eyes are not what they were. I have not got eyes.',
  say: 'I relieve you, sir.', not: 'Not yet.',
  back: 'I stand relieved. Two hundred and six years, four months, and a day. I did think somebody might come on the Sunday.',
  go: 'She will not last long without anybody holding her. Go out by the big gun. We shall light it for you.',
};
export const LOG: readonly [string, string][] = [
  ['Day 1', 'Ordered to hold this place until relieved. Everyone in good spirits.'],
  ['Day 40', 'No word. The enemy has none either. They signalled to ask whether we had heard anything. I said I was not at liberty to say. We had not.'],
  ['Day 118', 'Sent the crew off in the boats. Told them it was an exercise. The cook knew. He left the cake.'],
  ['Day 119', 'Very quiet.'],
  ['Day 2,000', 'It turns out that one can stand a watch for a good deal longer than one can live.'],
  ['Day 31,400', 'A comet went by. I had the ship’s company turn out for it, such as they are. Nobody spoke. It was the nicest day we have had.'],
  ['Day 75,000, or so', 'Lights on the port bow. I do hope they know the password. I have forgotten it.'],
];
