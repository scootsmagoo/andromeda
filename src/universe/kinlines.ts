import { Rng, hash32 } from '../core/rng';
import { PEOPLES, type PeopleId } from './peoples';

/** What one of a people says to a stranger who stops them in the street, what they are called and what they do. */
interface Voice { lines: readonly string[]; /** Names: how they begin and how they end. */ first: readonly string[]; last: readonly string[]; jobs: readonly string[] }
const V: Record<PeopleId, Voice> = {
  veshi: {
    first: ['Oss', 'Mere', 'Sil', 'Ula', 'Wey', 'Ama', 'Lio', 'Resh'], last: ['ava', 'elu', 'irre', 'omi', 'ush', 'enna', 'ale', 'oo'], jobs: ['ferry hand', 'net mender', 'fish cook', 'canal keeper', 'reed cutter', 'diver', 'lock keeper'],
    lines: [
      'You walk as if the ground will always be there. I envy that.', 'The canal has been here nine years and the street has been here two hundred, and already people give directions by the canal.',
      'If the broth is clear you can trust the cook. If it is cloudy you can trust the fish.', 'My grandmother’s house has moved four times. The house, I mean. She stayed in it.',
      'It is too dry to talk out here. Come down by the water and I will be better company.', 'We do not knock. We drop a stone in, and whoever is home sees the rings.',
      'You have no gills. Forgive me, it always takes me a moment to stop worrying about that.', 'Everything I own floats. You learn to shop that way.',
      'At home the tide tells you when to go to bed. Here there is a clock, and it has never once been apologetic.', 'Somebody has been feeding the eels cake. I am not angry. I would like to know which cake.',
    ],
  },
  korrum: {
    first: ['Bor', 'Dagh', 'Hurn', 'Krag', 'Mol', 'Tor', 'Ghen', 'Urd'], last: ['um', 'ak', 'enn', 'oth', 'agra', 'ild', 'orr', 'ek'], jobs: ['smith', 'stone carver', 'hearth keeper', 'miner', 'boiler hand', 'weigher', 'mason'],
    lines: [
      'You weigh nothing here. I hold the rail in case it is catching.', 'That wall was put up in a week. You can hear it. Listen.',
      'My mother lit this fire. I have been told not to be the one who lets it out, and I am not going to be.', 'I made a hinge once that I was pleased with. I go and see it, some evenings.',
      'You are in a hurry. I can wait until you are finished.', 'They asked how long the bridge would last. I said, how long would you like to argue about it.',
      'Good iron rings. Bad iron explains itself.', 'Everybody on this street is taller than me, and every one of them has asked me to open a jar.',
      'Sit if you like. The bench was here first, but it does not mind.', 'I do not dislike stairs. I dislike that they were built by somebody who was not coming.',
    ],
  },
  ithiri: {
    first: ['Kee', 'Ari', 'Tis', 'Fael', 'Iri', 'Sha', 'Wren', 'Ely'], last: ['ra', 'thin', 'ael', 'issi', 'eth', 'orin', 'ila', 'ay'], jobs: ['rope rigger', 'harp tuner', 'courier', 'banner maker', 'roof guide', 'kite pilot', 'lookout'],
    lines: [
      'I can hear the wind change three streets off. It is about to be somebody else’s hat.', 'Why do you all live at the bottom of your buildings?',
      'The harp on the east bridge is a quarter tone flat, and I am the only one it keeps awake.', 'My crest is doing nothing in particular. If it does something in particular, do step back.',
      'At home a child’s first word is usually "careful". Mine was "again".', 'You may borrow the rope. You may not borrow it without looking at the knot.',
      'There is a ledge up there with the best view in the city. No, there are no stairs. That is why it is the best.', 'We do not say goodbye on a bridge. Walk to the end with me and then say it.',
      'I carried a letter across town in four minutes. It said "no rush".', 'Low ceilings make me polite. It is not a good sign.',
    ],
  },
  tessar: {
    first: ['Saa', 'Hesh', 'Zir', 'Ket', 'Issa', 'Tavh', 'Oru', 'Nass'], last: ['ket', 'arra', 'ish', 'uun', 'essek', 'ahl', 'tem', 'izar'], jobs: ['tile glazer', 'spice buyer', 'water broker', 'shade rigger', 'money changer', 'carpet dealer', 'date grower'],
    lines: [
      'Whatever they told you it costs, that was them being friendly. Now begin.', 'You have been standing in the sun to talk to me. Either you are honest or you are new.',
      'One river, forty towns. You learn to be civil to whoever lives upstream.', 'I sold a man his own ladder once. He was very happy with it. I still think about him.',
      'My frill is up because I am enjoying myself. You would know the other one.', 'There is no such thing as a last price. There is only a price before supper.',
      'Drink something. We will quarrel better.', 'The blue of that tile took my family sixty years. The one next door took a bucket.',
      'A Korrum bargained with me from noon until the lamps were lit, and he said four words. I have never been so tired.', 'Mind the tail. I say it to everybody. It is not a threat, it is a history.',
    ],
  },
  nuumi: {
    first: ['Mu', 'Lum', 'Noo', 'Pell', 'Hush', 'Ovi', 'Dew', 'Sim'], last: ['mi', 'oon', 'elle', 'una', 'ip', 'wen', 'olo', 'ie'], jobs: ['lamp dimmer', 'mushroom grower', 'night clerk', 'star reader', 'listener', 'midwife', 'bell keeper'],
    lines: [
      'You need not lower your voice. But thank you, it is lovely when people do.', 'I heard you two corners ago. You have a very steady walk. The left one squeaks.',
      'I went out at noon once. Everything was shouting. Even the walls.', 'When your eyes have settled there are eleven colours in this street. I will wait.',
      'The caps on the north side are for soup. The caps on the south side are for remembering. Do ask which side.', 'Where I am from the sun never came up, and nobody waited for it.',
      'We put the lamps out when somebody has died, and then again when somebody is in love. It saves on oil.', 'You smile with your lights. We do too. It is a small club.',
      'Somebody is baking, somebody is crying and somebody is winding a clock, all on this street. I am sure it will be all right.', 'My cousin wears dark glasses at midnight. We have stopped inviting him.',
    ],
  },
  thessil: {
    first: ['Ael', 'Moss', 'Tam', 'Oru', 'Lind', 'Sorr', 'Ythe', 'Bael'], last: ['wen', 'arrow', 'imber', 'oak', 'essa', 'undel', 'iel', 'orn'], jobs: ['house planter', 'orchard keeper', 'graft doctor', 'seed carrier', 'bee friend', 'rain clerk', 'archivist'],
    lines: [
      'Good morning. I began saying that yesterday, but you had gone.', 'The house will be ready in thirty years. Until then there is a tent, and it is a very good tent.',
      'I stood here to think, and somebody has chained a bicycle to me.', 'You should put your feet in something damp now and then. I do not mean it as an insult.',
      'My daughter is taller than the clinic already. She has not said a word yet. We are very proud.', 'That one with the red leaves is only cross. It is not autumn everywhere.',
      'I met the founder of this city. Pleasant enough. Always rushing.', 'There is a bird living behind my ear. We do not discuss rent.',
      'They cut a road through here and said it would save time. I have been wondering ever since where they keep it.', 'If you are quiet you can hear the street growing. That is the plumbing. But under that.',
    ],
  },
  kyth: {
    first: ['Zk', 'Tch', 'Kir', 'Vez', 'Chi', 'Ikt', 'Rzz', 'Ssk'], last: ['it', 'arr', 'ik', 'ette', 'oz', 'una', 'il', 'etch'], jobs: ['wax caster', 'resin pourer', 'door holder', 'nurse of the third row', 'hummer', 'comb surveyor', 'honey taster'],
    lines: [
      'You are here on your own? On purpose?', 'Eleven of us went to buy one chair. It is a very well considered chair.',
      'We leave the doors open. If you shut one behind you, somebody will come and ask if you are ill.', 'I can see you, the shop, the sky and my sister taking the last bun. Excuse me.',
      'The humming is not a song. It is more of a register. You would notice if it stopped.', 'We asked what your word "private" meant, and the one who told us went away to do it.',
      'Four hands is not so many. You try holding a baby, a ladle, a door and an opinion.', 'The amber in that window has a gnat in it older than your species. We say good morning to it.',
      'All here? I ask out of habit. It is a nice habit. Say yes.', 'I am the quiet one. There are six hundred of us and they all know I am the quiet one.',
    ],
  },
  unowned: {
    first: ['Third', 'Plain', 'Ledger', 'Copper', 'Nine', 'Rivet', 'Sunday', 'Again'], last: [' Of One', ' Tuesday', ' Paid', ' Lamp', ' Forward', ' Kettle', ' Clear', ' Margin'], jobs: ['retired lift', 'joiner', 'bookkeeper', 'part-time crane', 'locksmith', 'piano teacher', 'inspector of nothing'],
    lines: [
      'I used to be a lift. People told me things. I still have not repeated any of them.', 'It took nineteen years to buy myself. I got a receipt. It is framed.',
      'You are one of the talking ones. Good. Do they pay you? Good.', 'My old number is on the inside of the left arm. My name is on the door.',
      'I took up the piano because nobody asked me to.', 'The first morning I was free I did the same shift. Then I sat down in the middle of it, just to see.',
      'Spare arm, second shelf, take what fits. You can bring it back or bring something better.', 'They left the fear of rust in and took out the reason why. We compare notes, on Thursdays.',
      'Somebody asked who was responsible for me. I have seldom enjoyed an answer so much.', 'If you ever need a wall painted, everybody on this row owns one colour and has views.',
    ],
  },
};
export const kinName = (p: PeopleId, seed: number) => { const r = new Rng(hash32(seed, 0x4b1)); return r.pick(V[p].first) + r.pick(V[p].last); };
/** What one of them says, the `times`th time of asking, and who says it. Now and then it is only good day. */
export function kinTalk(p: PeopleId, seed: number, times: number): { name: string; line: string } {
  const r = new Rng(hash32(seed, 5)), lines = V[p].lines, n = r.int(0, 999) + times * 7;
  return { name: `${kinName(p, seed)}, ${PEOPLES[p].name} ${r.pick(V[p].jobs)}`, line: n % 9 === 0 ? `${PEOPLES[p].hello} ${lines[n % lines.length]!}` : lines[n % lines.length]! };
}
export const KIN_LINES: Record<PeopleId, readonly string[]> = Object.fromEntries(Object.entries(V).map(([k, x]) => [k, x.lines])) as Record<PeopleId, readonly string[]>;
