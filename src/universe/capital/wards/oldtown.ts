import type { WardDef } from '../kit';
import { fit, form } from '../oldtown/forms';

const ward: WardDef = {
  id: 'oldtown', name: 'Old Crook Street', about: 'What was here before the city was straightened. The last street on the planet with a bend in it, and it has nothing but.', grip: 45,
  look: { temper: 'old', lively: 0.7, lid: 40, hands: ['brass'], lift: 0.6, green: 0.6 },
  plots: [
    { id: 'crookstreet', name: 'The Crook', what: 'The street itself: a clockmaker, a bookshop, a maker of round things, an instrument maker, a map seller, and a shop that sold blinds.', todo: 'Walk it slowly. Every door with a lantern is open, and somebody behind it has time.', gain: 'Things nobody else makes', risk: 0, at: [3, 4], force: true, radius: 84, reach: 620, form: form('crookstreet'), fit: fit('crookstreet') },
    { id: 'teahouse', door: [13, -17, -11, -20], name: 'The Bent Spoon', what: 'A tea house on the canal, with a menu as long as your arm and two regulars who have been arguing for forty years.', todo: 'Have tea. Listen. Take a side, or a boat.', gain: 'Friends, and tea that does things', risk: 0, at: [3, 5], force: true, radius: 84, reach: 620, form: form('teahouse'), fit: fit('teahouse') },
    { id: 'archive', door: [44, -20, 24, -20], name: 'The Hall of Records', what: 'Everything the Dominion would rather nobody remembered, filed under the street by people who do.', todo: 'Go down, search the boxes, and find out what really happened on this street.', gain: 'What he was before he was Paramount', risk: 1, at: [4, 5], force: true, radius: 84, reach: 620, form: form('archive'), fit: fit('archive') },
    { id: 'belltower', door: [6, 32, 4, -2], name: 'The Leaning Bell', what: 'A bell tower that has been falling over for three hundred years and is in no hurry. The bell has not rung since he came.', todo: 'Go up over the roofs, and see what it takes to ring it.', gain: 'A night the whole street remembers', risk: 1, at: [4, 4], force: true, radius: 84, reach: 620, form: form('belltower'), fit: fit('belltower') },
    { id: 'bend', door: [44, 0, 4, 0], name: 'The Last Bend', what: 'Where the street stops. A bulldozer is parked at the end of it, and there are chalk marks on the doors.', todo: 'Talk to the surveyor, the driver, or the people behind the doors. The street can be saved in more than one way, or straightened.', gain: 'The street, or a medal', risk: 1, at: [5, 4], force: true, radius: 84, reach: 620, form: form('bend'), fit: fit('bend') },
  ],
  deeds: [
    { key: 'oldtown.save', side: 'rising', name: 'Save Old Crook Street', todo: 'The bulldozer goes through at The Last Bend. Move the surveyor’s pegs at night, prove the street has a right to be crooked, or talk to the driver.', plot: 'bend', sway: -18 },
    { key: 'oldtown.record', side: 'rising', name: 'Find out if they laughed', todo: 'He says this street laughed at him when he sold blinds. Ask the keeper in The Hall of Records for the boxes, and find out if it is so.', plot: 'archive', sway: -16 },
    { key: 'oldtown.bell', side: 'rising', name: 'Ring the bell that has not rung since he came', todo: 'The tower on The Leaning Bell has a bell with no clapper. Ask the sexton what it would take, and go up over the roofs.', plot: 'belltower', sway: -12 },
    { key: 'oldtown.straighten', side: 'regime', name: 'Straighten the last bend', todo: 'The surveyor at The Last Bend needs a steady hand to chalk the doors, and then somebody to drive.', plot: 'bend', sway: 14 },
  ],
};
export default ward;
