import type { Talk } from '../ui/talk';
import type { Scene } from '../universe/saga';

export interface Speaker { name: string; title: string; css?: string }
/** Plays a written conversation. `does` hears whatever the picked lines are marked with; `done` when it is over by a choice, not by walking off. */
export function play(talk: Talk, who: Speaker, scene: Scene, o: { radio?: boolean; fill?: (text: string) => string; does?: (what: string) => void; done?: () => void } = {}) {
  const fill = o.fill ?? ((t: string) => t);
  const at = (id: string) => {
    const b = scene[id]!;
    talk.open({
      ...who, radio: o.radio, line: fill(b.line),
      options: b.say.map((s) => ({
        label: s.label, note: s.note, pick: () => {
          if (s.to) at(s.to);
          else talk.close();
          if (s.does) o.does?.(s.does);
          if (!s.to) o.done?.();
        },
      })),
    });
  };
  at('start');
}
