import { TIER_NAMES, type Graphics, type Tier } from '../render/tier';
import type { SaveData } from '../game/save';
import { el } from './dom';

const CONTROLS: [string, [string, string][]][] = [
  ['In the ship', [['Mouse, arrows', 'Steer'], ['W S', 'Faster, slower'], ['A D', 'Roll'], ['Space C', 'Rise, sink'], ['Shift', 'Boost'], ['Click', 'Fire. Z works too'], ['1 to 9, wheel', 'Change guns, once you own more than one'], ['T', 'Pick out the ship or place you are looking at. Again for the next'], ['R', 'Missile, or the right button. Keep a ship in front until it says locked, or it flies straight. Hold to mark several, let go to send them all'], ['Y', 'Flares, for a missile that is after you. The middle button too'], ['Fly near', 'Take aboard a canister from a wreck'], ['Q', 'Fly to the ship picked out, and stay beside it'], ['Tab', 'Next place'], ['J', 'Pulse drive: fly to the target'], ['L', 'Land or take off'], ['L', 'Dock, when near a station or a ship that has stopped'], ['L', 'Hold, beside a ship that has not stopped, to force its airlock'], ['N', 'Places: cities, stations, caves, ruins, fights, wild space and more, the nearest of any of them, and a ride there'], ['Backspace', 'Your ship’s gear and your powers. Numbers or the wheel choose, 0 turns the page'], ['Enter', 'Use the gear or the power in hand'], ['B', 'Your contracts and bounties'], ['X', 'Throw illegal cargo overboard'], ['G', 'Hail a ship or station. Numbers answer'], ['K', 'Get up and walk about your ship. The autopilot carries on'], ['O', 'Journal: the story, and your crew'], ['I', 'Map of the town below, when low over one'], ['V', 'Cockpit or chase view']]],
  ['At the helm', [['Mouse, arrows', 'Steer'], ['W S', 'Engines'], ['A D', 'Slide sideways'], ['Space Z', 'Rise, sink'], ['Shift', 'Boost'], ['Hold Q', 'Look around. The wheel zooms'], ['Tab', 'List of targets. Numbers pick'], ['T', 'Target what is in the middle'], ['Click', 'Lances. The batteries fire on their own'], ['R', 'Missiles'], ['G', 'Launch fighters'], ['X', 'Death star: fire the big gun'], ['Y', 'Death star: ion pulse'], ['C', 'Death star: give orders'], ['J', 'Jump to the target'], ['N', 'Set a course'], ['M', 'Go to another star'], ['V', 'Bridge or outside view'], ['E', 'Stand up']]],
  ['On foot', [['Mouse, arrows', 'Look round'], ['W A S D', 'Walk'], ['Shift', 'Run'], ['Space', 'Jump, then hold for the jetpack'], ['E', 'Board the ship, read, talk, trade, open crates, call a lift'], ['V', 'First or third person'], ['T', 'Talk to whoever came with you'], ['G', 'Wave'], ['R', 'Call the ship over'], ['F', 'Scan: names the places nearby and what lives here. Works in the ship too'], ['N', 'Places: what there is, and the nearest of any kind'], ['Strip at the top', 'Which way everything is. Coloured beads of light in the distance are places too'], ['H', 'Lamp'], ['Q', 'Draw or holster a weapon'], ['Click', 'Fire. Right button aims. Some want holding'], ['Crosshair', 'Red: a shot will land. Amber: it would hit somebody who is not in the fight'], ['R', 'Reload, with a weapon out'], ['1 0', 'Change weapon, or answer. So does the wheel'], ['C', 'Claim land, then build on it'], ['K', 'Into your ship by the airlock'], ['Hold click', 'Cut ore, with no weapon out. Follow the bright seam, and let go before it is too hot'], ['Tab', 'Your pack: use, make and improve things'], ['X', 'Pick up something loose, or put it down. Hold click to throw it'], ['J', 'Patch yourself up'], ['O', 'Journal'], ['L', 'Call the rover'], ['Y', 'Whistle for your beasts. Beside one, tell it to wait or to come along'], ['Y in a battle', 'Pick a side. Then radio for whatever help your rank allows'], ['B', 'Contracts, bounties and the war'], ['I', 'Map of the town. Click to be shown the way'], ['M', 'Galaxy map and warp, from the ship'], ['U', 'Hide the display'], ['~', 'Console, for cheats. Works anywhere'], ['Esc', 'This menu']]],
  ['In the rover', [['W S A D', 'Drive'], ['Shift', 'Rush'], ['Space', 'Jump, on its jets'], ['C', 'Handbrake'], ['Click', 'Roof tool. Q changes it'], ['X', 'Winch'], ['G', 'Horn'], ['R', 'Right way up'], ['H', 'Lights'], ['V', 'From behind or from the seat'], ['E', 'Get out']]],
  ['In the sea', [['Space C', 'Up, down'], ['Shift', 'Faster'], ['H', 'Lamp'], ['E', 'Under the ship\u2019s stern: let the sled down. Then take it'], ['Click', 'On the sled: harpoon'], ['X', 'On the sled: sonar']]],
  ['On a beast', [['Slowly', 'Walk up to anything big enough to sit on. Stand still when it looks at you, bring something to eat, and get on'], ['A D', 'Keep your balance until it accepts you'], ['Mouse', 'Turn. Right button looks round without turning'], ['W S', 'Go, stop'], ['Shift', 'Gallop, until it is tired'], ['Space', 'Jump. With wings: beat them, and climb'], ['C', 'With wings: fold them, and dive'], ['V', 'From behind or from the saddle'], ['E', 'Get off']]],
  ['In a city car', [['E', 'Take a parked one, flag one down, get out'], ['Mouse', 'Steer'], ['W S', 'Drive, brake'], ['Space C', 'Up, down'], ['Shift', 'Faster'], ['V', 'From inside or behind'], ['I', 'Map of the town']]],
];

export class Menus {
  readonly title = el('div', 'sheet title');
  readonly pause = el('div', 'sheet pause');
  private log = el('ul');
  private logHead = el('h3');

  constructor(parent: HTMLElement, save: SaveData, cb: { start(fresh: boolean): void; resume(): void; change(k: 'volume' | 'look' | 'invertY' | 'minimap' | 'gore' | 'motion' | 'radio', v: number | boolean): void; quality(q: Graphics): void }, now: Tier) {
    const go = el('button', 'primary', save.address ? 'Continue' : 'Launch');
    go.id = 'launch';
    go.onclick = () => cb.start(false);
    const again = el('button', '', 'Start somewhere new');
    again.onclick = () => cb.start(true);
    this.title.append(el('div', '', el('h1', '', 'Andromeda'), el('p', '', 'You are Claude, an android with a ship. Haul freight, hunt bounties, buy something larger, start a town. Or pick any star in the galaxy and land on one of its planets.'), el('div', 'row', go, save.address ? again : null), el('small', '', 'Mouse, keyboard and headphones recommended.')));

    const resume = el('button', 'primary', 'Resume');
    resume.onclick = () => cb.resume();
    const slider = (label: string, key: 'volume' | 'look', min: number, max: number) => {
      const i = el('input');
      i.type = 'range';
      i.min = String(min);
      i.max = String(max);
      i.step = '0.05';
      i.value = String(save[key]);
      i.oninput = () => cb.change(key, Number(i.value));
      return el('label', '', label, i);
    };
    const q = el('select');
    for (const [v, t] of Object.entries(TIER_NAMES)) {
      const o = el('option', '', v === 'auto' ? `${t} (${TIER_NAMES[now].toLowerCase()})` : t);
      o.value = v;
      q.append(o);
    }
    q.value = save.graphics;
    q.onchange = () => cb.quality(q.value as Graphics);
    const tick = (label: string, key: 'invertY' | 'minimap' | 'gore' | 'motion' | 'radio') => {
      const i = el('input');
      i.type = 'checkbox';
      i.checked = save[key];
      i.onchange = () => cb.change(key, i.checked);
      return el('label', '', el('span', '', i, ` ${label}`));
    };
    this.pause.append(el('div', '', el('h2', '', 'Paused'), el('div', 'row', resume),
      el('div', 'cols',
        ...CONTROLS.map(([h, rows]) => el('section', '', el('h3', '', h), el('dl', '', ...rows.flatMap(([k, t]) => [el('dt', '', ...k.split(' ').map((x) => el('kbd', '', x))), el('dd', '', t)])))),
        el('section', '', el('h3', '', 'Settings'), slider('Sound', 'volume', 0, 1), slider('Mouse speed', 'look', 0.3, 2.5), tick('Invert up and down', 'invertY'), tick('Small map in town', 'minimap'), tick('Blood and gore', 'gore'), tick('Motion blur', 'motion'), tick('Radio, while flying and driving', 'radio'), el('label', '', 'Graphics (reloads the game)', q), this.logHead, this.log))));
    this.pause.hidden = true;
    parent.append(this.title, this.pause);
  }

  showPause(on: boolean, save?: SaveData) {
    this.pause.hidden = !on;
    if (!on || !save) return;
    this.logHead.textContent = `Discoveries (${save.log.length})`;
    this.log.replaceChildren(...(save.log.length ? save.log.slice(-60).reverse().map((d) => el('li', '', d.name, el('span', '', `${d.kind[0]!.toUpperCase()}${d.kind.slice(1)}, ${d.where}`))) : [el('li', '', el('span', '', 'Nothing yet. Press F on a living world.'))]));
    this.pause.querySelector('button')!.focus();
  }
}
