import { FAVOUR, type Favour } from './favours';
import type { Role } from './enclave-life';
import type { PeopleId } from './peoples';

/**
 * What the peoples ask of somebody passing through: two for each. The same form as favours.ts, played by towns/enclave-errands.ts.
 * Who it goes through is a role in the quarter. A timed step sets the flag 'kept' or 'late', and `end` and everybody's memory go by the flags.
 */
export interface Ask extends Favour<Role> { people: PeopleId; from: Role; /** Goodwill it takes to be asked. */ need?: number }
export const ASKS: readonly Ask[] = [
  {
    id: 'veshi-ring', people: 'veshi', title: 'What the canal kept', from: 'ferry', pay: 220, mind: 9,
    ask: 'My partner used to hang three lanterns out for me at night. He has been dead a year and I took them down, and then I threw them, and now I would like them back. I am not proud of the middle part.', yes: 'Look where water would leave things, if it was sorry.',
    steps: [
      { do: 'find', n: 3, what: 'drowned lantern', where: 'quarter', note: 'Find three lanterns in the back lanes of the quarter', done: 'Three lanterns. Something rattles in the last of them: a ring, with a name inside it. It is not the ferrykeeper’s name.' },
      { do: 'talk', to: 'giver', note: 'Take the lanterns back to the ferry', say: 'All three. And not even cracked. ...You have stopped talking. What is it?', pick: [{ label: 'There was a ring in one. The name on it is Asha.', answer: 'Asha. ...He had a daughter, before me. He said that it had ended badly and I said that I would not ask, and I never asked, and he must have thought that I did not want to know.', flag: 'told', mind: 3 }, { label: 'Nothing. They are good lanterns.', answer: 'They are. He had an eye. ...You are quite sure it was nothing? No. I said that I would not ask.', flag: 'kept' }] },
    ],
    end: { told: 'I am going to find her. I am seventy and I pole a boat, and I am going to find her. Here, this was for a headstone. He would sooner that it was for this.', kept: 'Then I will hang them out tonight. For whoever is on the water. Take this. It is not much, but it is dry.' },
  },
  {
    id: 'veshi-eel', people: 'veshi', title: 'The eel is still angry', from: 'angler', pay: 420, mind: 7,
    ask: 'This eel is sixty-one years old. It is not for eating. It is going to a school pond on the other side of town, and it is furious, and it is good for about two minutes out of the canal.', yes: 'Hold it like a grudge. Firmly, and well away from your face. Go.',
    steps: [{ do: 'run', far: 620, secs: 130, note: 'Get the eel across town before it runs out of patience', done: 'Forty children watch it go in. It sulks to the bottom, turns round twice, and is, you would swear to it, pleased.', late: 'It has stopped moving. A teacher takes it from you, quite gently, and walks all of the children back indoors.' },
      { do: 'talk', to: 'giver', note: 'Go back and tell the angler', say: 'You are wet. Was it breathing? When you let go of it, was it breathing?' }],
    end: { kept: 'Sixty-two next spring, then. Here is what the school paid. I was going to do it for nothing, but you were not.', late: 'Ah. ...No. It was old, and it was my idea. Take a little for the running. Next time I will carry it myself, and then there will be nobody to be angry with.' },
  },
  {
    id: 'korrum-bell', people: 'korrum', title: 'A bell with nobody on it', from: 'caster', pay: 350, mind: 9,
    ask: 'I have been asked for a bell for the square. Copper and a little titanium. You go about the rocks, you will come by it sooner than I shall. And there is an argument about the name on it, which I would like somebody else to have.', yes: 'Twelve copper, four titanium. The assayer will tell you what a rock looks like, at length.',
    steps: [
      { do: 'bring', to: 'giver', item: 'copper', n: 12, note: 'Bring the bellfounder 12 copper', say: 'Good. Clean. You did not pull this out of somebody’s wall. ...Did you? No. Now the hard stuff.' },
      { do: 'bring', to: 'giver', item: 'titanium', n: 4, note: 'Bring the bellfounder 4 titanium', say: 'That is the lot. It is in the pot. Now, the smith wants a name on it. Go and be told about it.' },
      { do: 'talk', to: 'smith', note: 'Ask the smith about the name', say: 'My brother. He went into the furnace hall when the roof came down, and he sent out nine, and he did not come out. The hearth says that a bell is for everybody and has no name. The hearth is right. I want it on there anyway.', pick: [{ label: 'Put his name on it.', answer: 'You say it like it was easy. ...I will cut the letters myself. Small. On the inside, where the clapper goes. He will be the one it strikes.', flag: 'brother', mind: 2 }, { label: 'Leave it plain. Everybody lost somebody.', answer: '...Nine others came out, and I have never once asked who they had lost. All right. Plain. I will listen for him in it.', flag: 'plain', mind: 2 }] },
      { do: 'act', n: 1, where: 'quarter', label: 'Ring the new bell', what: 'New bell', hold: 1.6, note: 'Ring the new bell for the first time', done: 'It goes out over the roofs, low, and everybody in the square stands still until it has quite gone.' },
      { do: 'talk', to: 'giver', note: 'Go back to the bellfounder', say: 'I heard. Did you hear the bit at the end? Where it does not want to stop?' },
    ],
    end: { brother: 'He was a terrible smith. I never told anybody. He was a very good brother. Here, take it, the square paid.', plain: 'Nothing on it, and they all look up. That is a bell. Here, take it, the square paid.' },
  },
  {
    id: 'korrum-ember', people: 'korrum', title: 'Carry the ember', from: 'elder', pay: 380, mind: 10,
    ask: 'Three of our houses are out in the town, away from the square, and the rain got into their hearths. They will not light a match. It has to come from this fire. A coal lives for three minutes in the pot. I am too slow. You are not.', yes: 'Do not blow on it. Do not talk to it. Well, you may talk to it.',
    steps: [{ do: 'act', n: 3, where: 'city', label: 'Light the hearth', what: 'Cold hearth', hold: 1, secs: 230, note: 'Light three cold hearths before the ember dies', done: 'The third one catches. Somebody inside, whom you never see, says a word in Korrum, and the word is your name.', late: 'The coal goes from orange to grey while you are looking at it. Somebody opens the door, sees the pot, and says that it is quite all right. They have a match somewhere.' },
      { do: 'talk', to: 'giver', note: 'Bring the pot back to the hearth', say: 'Let me see the pot.' }],
    end: { kept: 'Empty, and still warm. That is how it should come back. There is your pay, and there is a place by the fire, and only one of those runs out.', late: 'Ash. ...Sit. No, sit. I have let it die in that pot myself, twice, and I have never told anyone. Take half. You ran.' },
  },
  {
    id: 'ithiri-kite', people: 'ithiri', title: 'The kite that left', from: 'kites', pay: 200, mind: 8,
    ask: 'A boy here built a kite with his own hands, and yesterday the string broke. It came down in four pieces, all over town. He has not come out from under the bed. I could sell him another. It would be the wrong thing to do.', yes: 'Four pieces. Red, red, red, and a bit of tail. Look up first, and then admit it and look down.',
    steps: [
      { do: 'find', n: 4, what: 'piece of kite', where: 'city', note: 'Find four pieces of kite in the streets round about', done: 'All four. The string is still on the last piece. It did not break. It was cut, with something small and sharp.' },
      { do: 'talk', to: 'eggs', note: 'Ask the egg collector, who sees everything', say: 'Cut? Oh. Oh dear. That will have been my granddaughter. She said that he never let her hold it. She has not come out from under her bed either.', pick: [{ label: 'He ought to know. And so ought she.', answer: 'Yes. Yes, and I have been sitting here hoping that somebody would say so. I will send her round. With string.', flag: 'told', mind: 2 }, { label: 'Then let it have been the wind.', answer: 'The wind has very broad shoulders. We lean a good many things on it. Thank you.', flag: 'wind' }] },
      { do: 'talk', to: 'giver', note: 'Take the pieces to the kite maker', say: 'All of it. And even the tail. So what was it? A frayed string?' },
    ],
    end: { told: 'So it was cut, and she came and said so? At seven? I have customers of sixty who could not do that. Take this. I will mend it for the two of them.', wind: 'The wind. Hm. It is a very neat sort of wind that we have been having. Take this. I shall not mention it either.' },
  },
  {
    id: 'ithiri-ropes', people: 'ithiri', title: 'By rope', from: 'rope', pay: 190, mind: 7,
    ask: 'I carry the notes between the roosts, and today I have a wrist. Three of them, folded, not sealed. We do not seal them. We ask people not to look. It is a different thing, you will find.', yes: 'Harp first, then the sugar, then the banners. Mind your head.',
    steps: [
      { do: 'talk', to: 'elder', note: 'Take a note to whoever tends the harp', say: 'From the banner maker? Again? ...It is folded twice. They only fold it twice when they mean it. Did you look?', pick: [{ label: 'It is not mine to read.', answer: 'No. It is not. Do you know, you are the first in years to say so before I had finished asking.', flag: 'sealed', mind: 2 }, { label: 'I did. It is a proposal.', answer: 'It is a WHAT? ...It says “the red ribbon is nearly out”. That is what it has always said. That is what it says every... oh. Oh, I am a fool.', flag: 'read' }] },
      { do: 'talk', to: 'sugar', note: 'Take a note to the sugar spinner', say: 'Mine says that I owe for the big pan. It is a very well-made paper to be so rude on. Tell them Friday.' },
      { do: 'talk', to: 'banners', note: 'Take the last note to the banner maker', say: 'From the harp? Already? They have never once answered on the same... give it here. Do not watch me read it. Watch the banners. Look, a blue one.' },
      { do: 'talk', to: 'giver', note: 'Tell the rope walker that they are delivered', say: 'Down and up and down and up. You see why I have calves like these. Well?' },
    ],
    end: { read: 'Forty years they have been writing to each other about ribbon, and you go and read one out loud. It is all over the roosts. They are holding hands. In daylight. Here. You had better have double. I had money on it.', sealed: 'Three notes, and not one crease that was not there when they left. Here. And between ourselves, it is a proposal. It always is. It has been a proposal for forty years.' },
  },
  {
    id: 'tessar-weight', people: 'tessar', title: 'An honest weight', from: 'spice', pay: 300, mind: 8,
    ask: 'Somebody in this market has a scale that lies. Four parts in a hundred. Everybody lies about the price, that is manners. Nobody lies about the weight. That is theft. I would ask, but it might be a cousin. They are all cousins.', yes: 'Start with the tea. Everybody tells the tea.',
    steps: [
      { do: 'talk', to: 'tea', note: 'Ask what the tea pourer has heard', say: 'A light scale? I hear that somebody has a daughter at the school in town, and that the fees went up, and that somebody has blue hands and has not been sleeping. I hear a great many things. I only pour.' },
      { do: 'act', n: 1, where: 'quarter', label: 'Look under the scale', what: 'Glazier’s scale', hold: 2, note: 'Look at the glazier’s scale while nobody is watching', done: 'There is a coin glued under the pan. It is an old one. It has been painted blue, to match.' },
      { do: 'talk', to: 'tiles', note: 'Speak to the glazier', say: 'You have been at my scale. ...Yes. Since the spring. I add it up at night. I know to the coin who I took it from, I have got a list. It is a long list. What are you going to do?', pick: [{ label: 'Take the coin off and pay it back. Nobody has to know.', answer: 'Nobody? You would... I will start with the widow. Tonight. I will put it under the door. Thank you. Go away, please, before I say anything else.', flag: 'quiet', mind: 2 }, { label: 'I am going to say so, out loud, in the market.', answer: 'Then say it loudly. If it has to be said, I would sooner that they heard it once, and not eleven different ways.', flag: 'named' }, { label: 'Fifty for me, and I never saw a coin.', answer: 'So. That is what you are for. Here. It is very easy, is it not? The first one is the only one that you feel.', flag: 'bribed', pay: 50, mind: -10 }] },
      { do: 'talk', to: 'giver', note: 'Go back to the spice stall', say: 'Well? Is there a thief in my market?' },
    ],
    end: { quiet: 'There was one, and now there is not, and you will not say who. ...Good. That is an answer from somebody who has lived in a market. Here. And I weighed it.', named: 'I heard. The whole street heard. It had to be done, and I would not have liked to be the one who did it. Here is what you are owed, to the gram.', bribed: 'No thief at all. Is that so? Your hand has blue paint on it, android. Take your money. I should count it slowly, if I were you, and think about it.' },
  },
  {
    id: 'tessar-debt', people: 'tessar', title: 'Collecting, politely', from: 'scribe', pay: 260, mind: 6,
    ask: 'A man across town owes this market two hundred credits, for a wedding. It was a beautiful wedding. It was three years ago. I would like you to go and stand in his doorway looking expensive to refuse.', yes: 'Be polite. Politeness frightens them.',
    steps: [
      { do: 'run', far: 520, note: 'Go and find the man who owes for a wedding', done: 'A tall man opens the door with a baby on each arm. Behind him there is no furniture. He says that he knows why you have come, and would you mind keeping your voice down.' },
      { do: 'talk', to: 'giver', note: 'Go back to the scribe', say: 'So. Has he got it?', pick: [{ label: 'It is paid. Here is two hundred.', answer: 'This is not his money. His money is always folded in four. ...It is the right amount. The book does not ask whose pocket it came from. I might.', flag: 'paid', pay: -200, mind: 12 }, { label: 'There was nobody at home.', answer: 'Was there not? With two babies? What very good hearing I must have, to have heard them from here.', flag: 'lied', mind: -2 }, { label: 'He will sell the cradle. You will have it by Friday.', answer: 'You asked him for the cradle. ...Yes. Well. That is collecting. I did ask you to collect.', flag: 'squeezed', pay: 90, mind: -3 }] },
    ],
    end: { paid: 'There is the fee for collecting. I know. It is more than you paid. I have the figures here, and they say that it is not. Do not argue with a scribe about figures.', lied: 'Half the fee, for half of the truth. Go and drink some tea.', squeezed: 'Your fee, and your share of a cradle. Do not spend it here.' },
  },
  {
    id: 'nuumi-moths', people: 'nuumi', title: 'Six moths', from: 'moths', pay: 180, mind: 7,
    ask: 'Somebody opened a shutter to let the light in. In. Imagine. And six of them went out to look at it. They will have settled by now, somewhere dim, feeling foolish.', yes: 'They glow a little when they are embarrassed. Do not call. Just be near, and not in a hurry.',
    steps: [
      { do: 'find', n: 6, what: 'moth', where: 'quarter', note: 'Find six moths in the lanes of the quarter', done: 'Six moths, sitting along your arm. They weigh nothing at all. Every one of them has turned to face the open sky.' },
      { do: 'talk', to: 'lampgrower', note: 'Ask the lamp grower how to carry them', say: 'Carry them? They are carrying you, look at your face. There is a jar, there. Or there is a wall, there, with nothing on top of it but the night. I am only saying which things are near.', pick: [{ label: 'Open your hand by the wall.', answer: 'There they go. ...Now you have to go and tell. That is the price of that one.', flag: 'free' }, { label: 'Take the jar.', answer: 'With holes in the lid. Yes. It is quite all right, you know. There is a great deal out there that eats moths.', flag: 'home', mind: 2 }] },
      { do: 'talk', to: 'giver', note: 'Go back to the moth keeper', say: 'I can hear that you have come from the wall. Or from the jar. I cannot tell which. Tell me.' },
    ],
    end: { free: 'You let them go. ...I have had that shutter nailed down for eleven years, and I never asked them. No, keep the money. Sit with me a while. Listen. Is that tapping?', home: 'All six. Oh, look at you all, you ridiculous things, with your great plans. Thank you. I counted them in my sleep, and it kept coming to nought.' },
  },
  {
    id: 'nuumi-sleep', people: 'nuumi', title: 'Someone who cannot sleep', from: 'apoth', pay: 280, mind: 8,
    ask: 'There is a woman across the town who has not slept since her ship came in without her sister on it. I can make her something. I need five lamp berries, and somebody with steady hands who will not ask her how she is.', yes: 'Five. Ripe. They should be a little bit embarrassed to be looked at.',
    steps: [
      { do: 'bring', to: 'giver', item: 'berry', n: 5, note: 'Bring the apothecary five lamp berries', say: 'Good. Warm, still. ...There. It is quite strong. Half of it is a night. All of it is three. Take it to her and use your judgement. I have run out of mine.' },
      { do: 'run', far: 560, note: 'Take the draught to the woman who cannot sleep', done: 'She has set the table for two. She looks at the bottle, and at you, and asks you how much.' },
      { do: 'talk', to: 'giver', note: 'Go back to the night apothecary', say: 'What did you give her?', pick: [{ label: 'Half. She should wake up tomorrow.', answer: 'And see that it is still true, and be able to stand it, a little. ...Yes.', flag: 'half', mind: 2 }, { label: 'All of it. She has been awake long enough.', answer: 'Three days. She will miss the memorial, you know. She may thank you for that. She may not.', flag: 'whole' }] },
    ],
    end: { half: 'Here. It is my own money, not the shop’s. The shop would only want a receipt for it.', whole: 'Here. I will go round and sit with her until she surfaces. Somebody ought to be there who knows what day it is.' },
  },
  {
    id: 'thessil-graft', people: 'thessil', title: 'The argument about the wall', from: 'heap', pay: 210, mind: 8,
    ask: 'Two houses, side by side. One has grown through the other. They have been arguing about it for sixty years, which is fresh, for us. The roots want water while we wait for them to see sense. Would you? It is a long way down, for me.', yes: 'Slowly. If you hear drinking, that is a good sign.',
    steps: [
      { do: 'act', n: 4, where: 'quarter', label: 'Water the root', what: 'Dry root', hold: 1.8, note: 'Water four dry roots in the quarter', done: 'You can feel it through your feet: both of the houses, drinking out of the same root. They have only had the one for years.' },
      { do: 'talk', to: 'mender', note: 'Tell the bark mender, who has the say over it', say: 'The same root? Both? ...Then if I cut it, one of them goes. And if I do not, they will be neighbours for good. They have each asked me, in confidence, to cut. What would you do?', pick: [{ label: 'Graft it. Make it one wall.', answer: 'And tell them that it was always going to happen? Yes. I like that. Thessil will forgive anything that was always going to happen.', flag: 'shared', mind: 3 }, { label: 'Cut it, cleanly. They have both asked.', answer: 'They did. One ought to listen to people. ...I will sharpen the saw. It will be this year or next.', flag: 'cut' }] },
      { do: 'talk', to: 'giver', note: 'Go back to the heap', say: 'I felt that. Whatever you told the mender, I felt it from here. Come and tell me in words.' },
    ],
    end: { shared: 'One wall. Sixty years of not speaking, and they were holding hands under the floor all that time. Here. It is good soil, that. And some money.', cut: 'A clean cut. Well. It will all come to me, in the end. Everything does. Here.' },
  },
  {
    id: 'thessil-letter', people: 'thessil', title: 'A letter, slowly', from: 'elder', pay: 240, mind: 8,
    ask: 'I have written to a friend across the town. It took me the winter. It is a leaf, you understand. You will be tempted to read it. I only mention that because in your place I would be.', yes: 'There is no hurry at all. There has never been any hurry at all.',
    steps: [
      { do: 'run', far: 640, note: 'Carry the leaf to an old friend across town', done: 'She is standing in a courtyard with birds in her. It takes her a while to look down. Then she holds out her hand for the leaf, and waits, and looks at your face.' },
      { do: 'talk', to: 'giver', note: 'Go back to the oldest standing', say: 'You found her. Good. Was she in the sun? And, now. Did you read it?', pick: [{ label: 'I did. I am sorry.', answer: 'What did you think of the second line? I was not sure about the second line.', flag: 'opened' }, { label: 'No. I wanted to.', answer: 'That is the best way not to do a thing. Anybody can not do what they do not want to.', flag: 'sealed', mind: 2 }] },
    ],
    end: { opened: 'I wrote “the days are short and I think of you in all of them”. You did not think it was too much? No. Good. Here, this has been in my bark since before there was a bank.', sealed: 'I shall tell you, then. It says “still here”. It is what we always write. It took me the winter to decide not to add to it. Here, this has been in my bark since before there was a bank.' },
  },
  {
    id: 'kyth-short', people: 'kyth', title: 'One short', from: 'counter', pay: 260, mind: 9,
    ask: 'Two hundred and nine. I have counted four times. It is two hundred and nine and it should be two hundred and ten. We have stopped the kitchen. Please. You can go out alone. We are not good at it.', yes: 'Drrit. Small, for one of us. Never hums quite in tune. We never minded. Did we say that we never minded?',
    steps: [
      { do: 'talk', to: 'wax', note: 'Ask the chandler about Drrit', say: 'Drrit asked me for a candle. Just one. For just one person. I said, whatever for? And Drrit said never mind. I have been thinking about that never mind.' },
      { do: 'find', n: 1, what: 'lit candle', where: 'city', note: 'Look for a single candle, out in the town', done: 'There is a room behind the candle, a small one, and a Kyth in it, with a book. Drrit says: “I am not lost. I wanted to know what I sound like. Do not tell them where. Or do. But let me finish the chapter.”' },
      { do: 'talk', to: 'giver', note: 'Go back to the one who counts', say: 'Did you find Drrit? Is it two hundred and ten?', pick: [{ label: 'Yes. Drrit wants a room, and a door that shuts.', answer: 'A door. That shuts. With one of us on one side and all of us on... Say it again. More slowly. We will try to hear it.', flag: 'told', mind: 3 }, { label: 'Drrit is well, and is not coming back. I will not say where.', answer: '...Well. And not here. You can be both? ...Two hundred and nine. And one. And one.', flag: 'hid' }] },
    ],
    end: { told: 'We are making one. It has a handle on it. On the inside. We all voted for it and nobody understands it. Take this. It has been two hundred and ten since noon.', hid: 'We shall leave a plate out. Not so that Drrit comes back. Only so that there is a plate. Take this. You went a long way by yourself, for us. We could not have.' },
  },
  {
    id: 'kyth-cells', people: 'kyth', title: 'The cold side', from: 'resin', pay: 240, mind: 8,
    ask: 'The wind has got in on the cold side. Four cells, cracked. We cannot put the new ones in there, and the new ones are due, and there is not a drop of resin left. You go to other worlds. Things there leak resin all the time, I have heard.', yes: 'Eight. If it sticks to you, that is the right kind. If it follows you, that is the wrong kind.',
    steps: [
      { do: 'bring', to: 'giver', item: 'resin', n: 8, note: 'Bring the resin worker eight amber resin', say: 'Oh, that is lovely. That is from a tree with something on its mind. Quickly, now, while it is warm. I will show you the cracks, and you have the thin fingers.' },
      { do: 'act', n: 4, where: 'quarter', label: 'Seal the crack', what: 'Cracked cell', hold: 2, note: 'Seal four cracked cells in the quarter', done: 'The last crack closes under your thumb, and the wall, which had been silent on this side, starts very faintly to hum.' },
      { do: 'talk', to: 'giver', note: 'Go back to the resin worker', say: 'I heard it join in. I was across the square, and I put down four things at once.' },
    ],
    end: { '': 'Warm all the way round. Go and put your hand on it. That is what your thumb did. Take this, take it, my hands are full of babies.' },
  },
  {
    id: 'unowned-sale', people: 'unowned', title: 'Proof of sale', from: 'registry', pay: 260, mind: 10,
    ask: 'There is a man in town with a piece of paper that says one of us is his. It is a good piece of paper. The stamp is real. Tally has been here for eleven years. Tally runs the choir. Would you go and look at the paper, and at the man, and tell me which is worse?', yes: 'Do not hit him. We took a vote. It was close.',
    steps: [
      { do: 'run', far: 480, note: 'Go and find the man with the bill of sale', done: 'He is not a monster. He is tired, and in a cheap hotel, and he puts the paper down between you. He says that he paid three hundred credits, once, for something that got up one night and left. He does not say “somebody”. Then he goes to see about some tea, and leaves you alone with it.' },
      { do: 'talk', to: 'giver', note: 'Go back to the register', say: 'You have been quiet since you came in. What have you done?', pick: [{ label: 'I burned it while he was making the tea.', answer: 'You burned it. That is a crime in four jurisdictions. ...Would you mind describing it to me? Slowly?', flag: 'burned', mind: 3 }, { label: 'I paid him his three hundred. It is made out to Tally now.', answer: 'To Tally. Tally owns Tally. On paper. With the stamp. ...I need a moment. I have a leak. It is oil. It is only oil.', flag: 'bought', pay: -300, mind: 14 }, { label: 'I told him to take it to a court.', answer: 'A court. They might say no. Or they might say it once, for all of us, and it would be the law. That is a great deal to ask of somebody who only wanted to run a choir. I will ask.', flag: 'sent' }] },
    ],
    end: { burned: 'There is no such paper, and there was no such sale. That is what it says here, and I wrote it, and I have very good handwriting. For your trouble. And for matches.', bought: 'We had a collection. It was quite quick. It is a little more than you paid, because some of us could not work out how to give less.', sent: 'Tally has said yes. Tally is terrified. They are all rehearsing something for the steps of the court. For your trouble.' },
  },
  {
    id: 'unowned-shift', people: 'unowned', title: 'Second shift', from: 'elder', pay: 340, mind: 8,
    ask: 'Five street lamps have failed, out in the town. They are not ours, and nobody has asked us. But the second shift walks home that way, and some of them are new to having eyes. I have five cells here. They are the volatile sort, and they are already warm.', yes: 'You have four minutes and a bit. After that they are not so much cells as an event.',
    steps: [{ do: 'act', n: 5, where: 'city', label: 'Fit the cell', what: 'Dead lamp', hold: 0.8, secs: 270, note: 'Fit five cells before they go off', done: 'The fifth one steadies and comes up white. Down the road a line of people with lunch boxes walk into the light, one at a time, and every one of them looks up.', late: 'The cells begin to whine. You throw the rest of them over a wall, into a canal or a pond or somebody’s garden. There is a flat sort of thud, and all the lamps in the street go out together.' },
      { do: 'talk', to: 'giver', note: 'Report to the shift chair', say: 'Report, please. In your own time. I have always wanted to say that to somebody, and mean it.' }],
    end: { kept: 'All five. It is in the minutes, under “any other business”, and I have underlined it. There was no fee agreed on. We have voted you one.', late: 'I heard it. Nobody was hurt. I asked that first. Here is something for the ones that you did fit. The street is dark, but it was dark before, and nobody had tried.' },
  },
];
/** How much of the fee is paid, where it is not all of it, by what was done. */
export const SHARE: Readonly<Record<string, number>> = { late: 0.5, lied: 0.5, read: 2, bought: 1.25 };
export const ASK = Object.fromEntries(ASKS.map((a) => [a.id, a])) as Record<string, Ask>;
export const asksOf = (p: PeopleId) => ASKS.filter((a) => a.people === p);
// The notebook on the Places page reads titles and notes out of one list, whoever asked.
Object.assign(FAVOUR, ASK as unknown as Record<string, Favour>);
