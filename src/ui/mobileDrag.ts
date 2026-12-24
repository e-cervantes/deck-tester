import type { Action } from '../engine';

export interface Aim {
  id: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
}

export interface Gesture {
  canStart: (id: number) => boolean;
  move: (aim?: Aim) => void;
  drop: (aim: Aim) => void;
}

// Only translate existing actions into visible destinations. Never construct a play.
export function destination(a: Action): string | undefined {
  switch (a.type) {
    case 'Attack': return a.pw === undefined ? 'player-' + a.target : 'object-' + a.pw;
    case 'Block': return 'object-' + a.attacker;
    case 'PlayLand': return 'field';
    case 'Cast': return a.target ? a.target.t + '-' + a.target.id : 'field';
  }
}

export function hit(x: number, y: number, targets: Set<string>) {
  const element = document.elementFromPoint(x, y);
  const key = element?.closest<HTMLElement>('[data-drop]')?.dataset.drop;
  if (key && targets.has(key)) return key;
  if (targets.has('field') && element?.closest('.half') && !element.closest('.zones,.leftcol')) return 'field';
}
