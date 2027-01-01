import type { Rgb } from '../../../core/math';

/** Everybody aboard Level Best, and what they say. */
export type Who = 'stock' | 'tibb' | 'wick' | 'hob' | 'fenn' | 'marg' | 'dab' | 'pell' | 'level';
export const CREW: Record<Who, { name: string; title: string; css: string }> = {
  stock: { name: 'Comptroller Iphigenia Stock', title: 'Commander, Level Best', css: '#ffb45c' }, tibb: { name: 'Corporal Tibb', title: 'The door', css: '#c9ccd6' }, wick: { name: 'Private Wick', title: 'Walks round the edge', css: '#c9ccd6' },
  hob: { name: 'Gunner Hobday', title: 'Master of the big gun', css: '#ffd9a0' }, fenn: { name: 'Fenn', title: 'Loads it', css: '#ffd9a0' }, marg: { name: 'Little Marguerite', title: 'Aims it', css: '#ffd9a0' },
  dab: { name: 'Dab', title: 'Plumber', css: '#9fd8e8' }, pell: { name: 'Pell', title: 'Lift dock', css: '#e8d79f' }, level: { name: 'LEVEL', title: 'It decides what is straight', css: '#8fe0d0' },
};
export const GREY: Rgb = [0.2, 0.205, 0.22];
export const SAY = {
  hail: 'Level Best. Comptroller Stock. Speak in the order in which it happened.',
  aboard: 'Visitors may come aboard by the lift dock, on the level, between now and when I change my mind. Wipe your feet. Wipe them the same amount.',
  why: 'Everything in the Dominion is measured from here. Every wall, every road, every hat. We hang true, and the rest of the world is compared with us and told about it.',
  gun: 'It is pointed straight down. It has been pointed straight down for twenty six years. We have never fired it, because it would leave a mark, and the mark might be to one side.',
  yours: 'Good morning. I have measured you again. You are still not at all level. I find it a great help.',
  out: 'Nobody answers. There is a sound like a great deal of cutlery sliding slowly to one end.',
  tibb: 'Halt. Is that a grey coat? It is not a grey coat. Clerks in grey coats go through. Everybody else is you.',
  tibbCoat: 'Clerk. Go through. Mind the glass, it is a long way.',
  tibbPass: 'You are on the list. It is a short list. It is you. Go through.',
  tibbTalk: 'I am to ask anybody without a coat one question. Is this door level?',
  tibbYes: 'It is not. Everybody says that it is. You are not a serious person. There is a coat on the rack over there, for serious people.',
  tibbNo: 'No. It is not. It drops a hair on the left. I have told them for six years. Go through. Go through, my friend.',
  tibbPull: 'You have not looked at it. Nobody who has looked at it says that.',
  wick: 'Excuse me. That is not a grey coat. May I ask what you are doing here, in words I can repeat?',
  wickA: 'Oh, the ladder. It is not out yet. Come back when it is out. No, stay, it is all the same to the ladder.',
  wickB: 'I do like it. Nobody has ever said so. I walk round that thing four hundred times a day. Do not fall on the glass.',
  wickC: 'Then I have to walk you to the door. I do not enjoy this either. Left foot first. Everybody starts with the left.',
  wickCoat: 'Morning, clerk. It is swinging nicely.',
  hob: 'Twenty six years on this gun and never once a bang. You would think there would be a bang. You polish it, you oil it, you go to bed.',
  hobLeave: 'Leave? We have put in for it. Three slips, twenty six years. She has them in the tray by her elbow. She will not sign them, because we filled them in at a slant.',
  hobSlips: 'Is that … those are ours. Those are ours, and somebody has signed them. Fenn. FENN. Get your hat. Marguerite, leave the gun, love, it will not mind.',
  hobSign: 'They are not signed. I cannot go home on a slip that is not signed. Somebody would have to sign it. Anybody, really. It only says: signed.',
  hobGone: 'You keep the breech pin, friend. She will not go off without it, and I would like to think of her being quiet.',
  fenn: 'It takes nine of us to load it. There are three of us. We do not talk about that.', marg: 'I aim it. It aims at the floor. I do not like to boast.',
  level: 'I AM LEVEL. ALL THINGS ARE COMPARED. YOU ARE ELEVEN DEGREES OFF TRUE. IT IS MOSTLY THE SHOULDERS.',
  levelWhat: 'STRAIGHT IS WHATEVER IS IN LINE WITH THE PARAMOUNT. THIS WAS DECIDED. THE REST OF THE WORLD IS THEN MOVED.',
  levelAsk: 'HIS OWN ANGLE HAS NOT BEEN ASKED FOR. IT IS NOUGHT. IT IS NOUGHT BECAUSE HE SAID SO.',
  levelLean: 'HE LEANS? … MEASURING. HE IS ON A BALCONY. HE IS WAVING. TWO DEGREES AND SIX MINUTES TO THE LEFT. IT IS THE MEDALS.',
  levelThen: 'THEN THIS STATION IS TWO DEGREES AND SIX MINUTES OFF TRUE. IT HAS ALWAYS BEEN. CORRECTING. PLEASE HOLD ON TO SOMETHING THAT DOES NOT MIND.',
  levelNo: 'THAT IS AN OPINION. OPINIONS ARE MEASURED ON THURSDAYS.',
  dab: 'Three valves. Drain, Boiler, Bath. Do them in the wrong order and you get it in the face. I have had it in the face. Look at my face.',
  dabOrder: 'The order is on the board. It is written by somebody who hated whoever reads it. There is four thousand tonnes of water in this thing. It keeps her true. You would be surprised what is only held up by a bath.',
  board: 'VALVES. The Bath is never first and never straight after the Drain. The Boiler is opened before the Bath. The Drain is not last. If in doubt, stand to one side.',
  pell: 'You want the lift? It goes down at ten past. It does not come up again until somebody has wiped it.',
  pellCoat: 'That is Mister Ansel’s coat. He will not need it. He went down to look at a wall in the third year and the wall was straight, so he stayed.',
  portrait: 'The Paramount, nine metres high, on a balcony. You hold up a thumb. He leans. It is not the picture: the picture is straight. He leans to his left, about two degrees. It may be the medals.',
  tray: 'Three leave slips, filled in with great care, at a slant.',
  tilt: 'What is that? That is a noise. Nothing here makes a noise. Why is my tea at an angle?',
  stock1: 'It is moving. The bob is not where it was. In twenty six years it has never once not been where it was. What did you do?',
  stockGun: 'You let them go home. All three. And the gun is only a very long room without them.', stockLevel: 'You had it measure him. Two degrees and six minutes. I knew. I have always known. I rounded it down.', stockDab: 'The water. You moved the water. I have been keeping a moon straight with a bath.',
  stock2: 'I gave up a garden for this. I had a house with a door that stuck. I thought: somewhere there must be one thing that hangs true. And it was hanging from him, and he leans.',
  stock3: 'I do not know what to compare it with now. Tell me something. Quickly, before it swings back.',
  end1: 'Yes. I think that it has been on long enough. Everybody to the lifts, please. In any order. ANY order. Goodness. Listen to me.',
  end3: 'With you. You are not straight at all. But you came in by the door, and you asked. Very well. Twenty six years of leaning the other way will take a morning to put right. Do not stand on the glass.',
  job: 'You are from the Paramount. Good. At four o’clock yesterday somebody put a hand on the pendulum and leaned. It was out for nine seconds. There is a hand print. It is a left hand, and it was wet. Find out whose.',
  jobAgain: 'Well? Whose hand was it?',
  right: 'So it was. I shall move them to the laundry, where things are allowed to hang as they like. Your money. Count it, in order.',
  wrong: 'I held their hand against the print. It does not fit. You have been careless with a person. Here is half of a half.',
  nobody: 'Nobody. I see. Then it leaned by itself. I shall write that down, and I shall not sleep. Take this and go.',
};
/** The three who might have leaned on it. Whichever it was says the same as the others, and cannot have been where they say. */
export const SUSPECTS = ['fenn', 'dab', 'pell'] as const;
export type Suspect = (typeof SUSPECTS)[number];
export const ALIBI = 'At four? At four I was playing cards with Tibb, on the door. Ask Tibb.';
export const HANDS: Record<Suspect, [string, string]> = { fenn: ['Both hands. Black with oil, the two of them. I could not leave a wet print if I cried on it.', 'This one is clean because I washed it. Just the left. I do them on different days.'], dab: ['They are always wet. Both of them. I am a plumber. I have not been dry since the spring.', 'Wet, yes. I am a plumber. The left more than the right, now that you look. Do not look.'], pell: ['I wear gloves. It is the lift rail, it takes the skin off. They are sewn to my sleeves so that I do not lose them.', 'I had gloves. I have a glove. It is a right hand one. The other is drying.'] };
export const tibbSaw = (k: Suspect) => { const [a, b] = SUSPECTS.filter((s) => s !== k).map((s) => CREW[s].name); return `At four? ${a} and ${b} were here. They lost. ${CREW[k].name} said they would come, and did not. I dealt them a hand anyway. It won.`; };
export const OWNS = 'All right. It was me. I only wanted to see whether it would lean back. Nothing in this place ever leans on anybody. It did, you know. For nine seconds it was very nice. Are you going to tell her?';
