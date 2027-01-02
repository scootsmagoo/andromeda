/** What people say in there, and about it. */
export interface Crew { ship: string; who: string; call: string; free: string }
export const CREWS: readonly Crew[] = [
  { ship: 'Patient Margaret', who: 'Captain Osk', call: 'Any ship, any ship. Something has us by the hull. It is not a cable. Shoot what is round us, not us.', free: 'Off! We are off! It never touched the galley, you know. It only wants the engine. It keeps feeling round the engine.' },
  { ship: 'Second Opinion', who: 'Doctor Veil', call: 'Hello? We have been here nine days and nobody is hurt, only bored. Could you cut us out? Mind the paint.', free: 'Thank you. Here is a strange thing: it lets go of the ones that go cold. We were still warm, so we were still wanted.' },
  { ship: 'Gravy Boat', who: 'Pilot Dunmore', call: 'It is holding us quite gently. I would like it to hold somebody else quite gently.', free: 'Free! Look at the lights on those arms. They all run the same way. In. What is it feeding in there?' },
];
export const NEAR = { who: 'Doctor Veil', line: 'One thing more. There is an arm behind you. It has been there for a while. I think it is only looking.' };
export const TOW = 'It has stopped fighting. It is watching the reactor.';
export const AFTER = {
  first: { who: 'Pilot Dunmore', line: 'It put its arms down! It was the heat it wanted. Not us. There is something in the middle, and it is cold.' },
  force: { who: 'Captain Osk', line: 'It has gone. We are all loose. It took something with it, did you see? It was carrying it very carefully.' },
  kind: { who: 'Doctor Veil', line: 'All that, to keep one egg warm. Nobody tell the insurance people.' },
  many: { who: 'Captain Osk', line: 'Forty engines have just started, on ships I would have called scrap. Everybody wants to know the way to a bar.' },
  back: { who: 'Pilot Dunmore', line: 'It has come back, you know. With the egg. It has nothing left to keep it warm with. It will not fight you. I looked.' },
};
