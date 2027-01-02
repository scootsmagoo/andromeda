import type { Rgb } from '../../../core/math';
import { chair, coat, pendant, rug } from '../../../render/inside-two-parts';
import { emblem } from '../../../render/capital/palace-kit';
import { K } from '../../../render/stationkit';
import type { Ctx } from '../../field';
import { ding, rustle } from '../../strange/office/sound';
import { raise, type Host } from '../../towns/inside/two-host';
import type { PlotPlace } from '../kit';
import { Cast } from '../palace/cast';
import { STRUTT } from '../palace/him';
import { finish, knows, note, regimeOf, resign, slip, turn } from './office';

const WALL: Rgb = [0.22, 0.06, 0.05], DARK: Rgb = [0.08, 0.06, 0.055], GILT: Rgb = [0.55, 0.37, 0.12], LINEN: Rgb = [0.62, 0.59, 0.52], INK: Rgb = [0.03, 0.029, 0.032], LAMP: Rgb = [1, 0.72, 0.42];
/** Nobody may eat while he looks: one eats when he does not. A mouthful, a question, another mouthful. It is the best food on the planet. */
export function dinner(c: Ctx, P: PlotPlace): Host {
  const S = regimeOf(c);
  return raise(c, { what: 'great', purpose: 'capital' as never, name: 'Dinner for two', town: 'The Paramount’s small dining room', style: 'iron', seed: 0xd1e, scheme: { key: 'regimedine' } as never, block: null as never }, function* (d, h) {
    const C = coat(h.T, { wall: WALL, dado: DARK, dh: 1.2, trim: GILT, floor: [0.08, 0.05, 0.04], fk: K.leaf, roof: [0.3, 0.25, 0.18] }), k = d.k; d.area({ x: 0, z: 0, hx: 4.4, hz: 9, h: 5, coat: C, amb: [0.14, 0.11, 0.08] }); d.door = { pos: d.door.pos.set(0, 0, 7.6), face: d.door.face.set(0, 0, -1) }; yield;
    // A table for thirty. There are two chairs.
    k.mat(DARK, K.leaf); for (const z of [-4, 0, 4]) for (const e of [-1, 1]) k.box(e * 0.5, 0, z, 0.14, 0.7, 0.14, 0.02); k.mat(LINEN, K.leaf).box(0, 0.7, 0, 1.7, 0.07, 10.6, 0.02); for (const e of [-1, 1]) k.box(e * 0.84, 0.42, 0, 0.02, 0.3, 10.6); d.solid({ x: 0, z: 0, hx: 0.86, hz: 5.3, b: 0, t: 0.78 }); rug(d, 0, 0, 0, 3.6, 15, [0.16, 0.02, 0.02], GILT); emblem(k, 0, 3.6, -8.9, 0.8); chair(d, 0, -6.1, 0, GILT, [0.3, 0.02, 0.02]); chair(d, 0, 6, Math.PI, GILT, [0.3, 0.02, 0.02]);
    for (const z of [-3.4, 0, 3.4]) { pendant(d, 0, 2.9, z, 5, LAMP, GILT, 0.3, 5, 4); k.mat(GILT, K.metal).at(0.3, 0.77, z + 0.8, () => k.lathe([[0.09, 0], [0.02, 0.03], [0.018, 0.3], [0.05, 0.32]], 10)); k.glow([1, 0.7, 0.35], 9).ball(0.3, 1.16, z + 0.8, 0.03, 6, 0.06); } for (const z of [-4.9, 4.9]) { k.mat(GILT, K.metal).at(0, 0.77, z, () => k.lathe([[0.19, 0], [0.2, 0.012], [0.14, 0.01]], 20)); k.mat([0.5, 0.22, 0.05], K.leaf).box(0, 0.785, z, 0.13, 0.05, 0.13, 0.004); k.mat([0.1, 0.2, 0.04], K.leaf).box(0.1, 0.785, z + 0.06, 0.05, 0.03, 0.05); k.mat(INK, K.metal).box(0.27, 0.775, z, 0.02, 0.01, 0.22); k.box(-0.27, 0.775, z, 0.02, 0.01, 0.22); } yield;
    for (const q of [-1, 1]) for (const z of [-6, -2, 2, 6]) { k.mat(GILT, K.metal).box(q * 4.36, 1.7, z, 0.05, 1.5, 1.2, 0.02); k.mat(INK, K.leaf).box(q * 4.33, 1.78, z, 0.03, 1.34, 1.04); k.mat([0.5, 0.48, 0.42], K.leaf).box(q * 4.31, 1.95, z, 0.02, 0.5, 0.36); k.mat([0.45, 0.28, 0.2], K.leaf).ball(q * 4.31, 2.62, z, 0.14, 10, 0.17); } const bowl = k; bowl.mat(LINEN, K.leaf).at(-0.55, 0.77, -4.7, () => k.lathe([[0.05, 0], [0.13, 0.07], [0.125, 0.075]], 14));
    const cast = new Cast(c.world, c.world.self, d.group, true), him = cast.add(0, 0, -6.05, 0, 1.06); him.bearing = 'sit'; Object.assign(h, { him }); h.after(() => cast.dispose()); yield;

    // ---- He looks, and he looks away. One can hear when: he sighs.
    let t = 0, bites = 0, asked = 0, caught = 0, over = false, looks = true, next = 5, turned = 0; const say = (line: string, o: Parameters<Host['ask']>[3]) => { him.talking = 3; c.audio.blip(); h.ask(STRUTT.name, 'At the other end', line, o); }, go = () => c.talk.close();
    const end = (how: 'signed' | 'soup' | 'kept' | 'left') => {
      over = true; note(c, `dinner-${how}`); const spoilt = how !== 'signed'; finish(c, 'dinner', 0, { spoilt, say: 'You have dined with the Paramount' }); if (how === 'kept') { turn(c, 2); P.reign.sway('oldtown', -10, 'People in Old Crook Street were told in time.'); } if (how === 'signed') { S.merit += 15; P.reign.sway('oldtown', 10, 'Notices have gone up in Old Crook Street. People are packing.'); } c.keep();
      say(how === 'signed' ? 'Thank you. You have nice handwriting. ...You did not read it. I noticed that. Nobody reads it. I had put MY name on it, in the middle, to see. It is all right. I shall take it off again.' : how === 'soup' ? 'It is in the SOUP. You have put it in the... It is quite soft. One cannot read any of it. We shall have to eat it. We shall have to eat the evidence, the two of us, with SPOONS. Good heavens. This is the best evening that I have had since I was nine.' : how === 'kept' ? 'You are taking it with you. To do it properly. How conscientious. I always leave mine lying about.' : 'You are going over to THEM. You sat here. I gave you my end of the soup. ...Go out by the kitchen. It is nearer. I shall say that you were taken ill.', [{ label: 'Good night, Paramount', pick: () => { go(); if (how === 'left') resign(c, 'rising'); c.leave(); } }]);
    };
    const ask = () => {
      asked++; if (asked === 1) return say('Is it straight, your dinner? Mine has a pea on it. I had them all squared, and there is ONE. It looks at me. ...Do you know, people used to talk at this table. I had them taken out. It was very loud, and some of it was about me.', [{ label: 'It is delicious', pick: () => { go(); S.merit += 2; } }, { label: 'What did they say?', pick: () => say('That I ought to have a hobby. I have a galaxy. Is that not a hobby?', [{ label: 'Go on eating', pick: go }]) }]);
      if (asked === 2) return say('Ssh. Come here. Not so loud. Under the napkin. It is SOUP. She makes it for me, downstairs, and it comes up in a hat box. It is forbidden, because it is round, and because one has to bend. Have some. If you tell anybody I shall have you measured.', [{ label: 'Share his soup', pick: () => { note(c, 'soup'); ding(c.audio.desk); say('It is the same as hers. My mother’s. It has a potato in it that somebody did not cut up. ...Why do I not allow this?', [{ label: 'You could', pick: () => say('No. No, if one begins with soup.', [{ label: 'Go on eating', pick: go }]) }, { label: 'Say nothing', pick: go }]); } }, { label: 'Say that it is forbidden', pick: () => { go(); S.merit += 4; c.say('He puts the lid on again', 'He does not look at you for some time'); } }]);
      say('Oh, and there is this. It wants two signatures. I have not got my glasses. It is only Old Crook Street. All of it, both sides. It is in the way of a straight road. It says here where the people are to go. It says: along.', [{ label: 'Sign it', note: '15 merit', pick: () => { rustle(c.audio.desk); end('signed'); } }, { label: 'Let it slide into the soup', note: 'Nobody can read it afterwards', pick: () => { rustle(c.audio.desk); end('soup'); } }, { label: 'Say that you will take it with you', note: 'And warn the people who live there', pick: () => end('kept') }, { label: 'Put down your fork and leave him', note: 'Go over to the Rising', pick: () => end('left') }]);
    };
    h.spot('eat', [0, 0.9, 5.2], () => (over ? 'There is nothing left' : bites >= 3 ? 'Wait for him to speak' : 'Take a mouthful'), () => {
      if (over || bites >= 3 || bites > asked) return; if (looks) { caught++; c.audio.deny(); him.talking = 2; c.shout(STRUTT.name, ['You may eat when I do not. It is off-putting. I chew on the left, and people copy it.', 'I SAW that. That was a pea.', 'Do you know what became of the last person who ate while I looked? He had indigestion. All night.'][Math.min(2, caught - 1)]!); if (S.inside) slip(c, 3); next = Math.max(next, t + 2.5); return; }
      bites++; c.audio.click(0.5); c.say(['Duck, cut into cubes', 'A potato that has been planed', 'Jelly. It is trying not to wobble'][bites - 1]!, bites < 3 ? 'It is the best thing that you have ever eaten' : 'So is that'); wait = 2.2;
    }, { reach: 2.1, off: () => (over || bites > asked ? 'Your mouth is full' : null) });
    h.mark('him', [0, 2.5, -6], STRUTT.name, 'Eat when he looks away'); let wait = -1; if (!knows(c, 'dined')) { note(c, 'dined'); }
    h.each((dt, _c, T) => {
      if (!c.talk.isOpen) t += dt; cast.update(dt, T); if (!over && t > next && !c.talk.isOpen) { looks = !looks; next = t + (looks ? 2.6 + ((asked * 7 + caught) % 3) : 2.1); if (!looks) rustle(c.audio.desk); } const H = him.head.rotation; turned += ((looks ? 0 : 1.25) - turned) * Math.min(1, dt * 6); H.y = turned; if (looks) H.x = -0.05; if (wait > 0 && (wait -= dt) <= 0) ask();
    }); h.folks = { max: 0, kin: [0], lines: [''], cloth: [[0.2, 0.2, 0.2]], trades: [''] }; yield;
  });
}
