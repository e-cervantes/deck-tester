import type { GameState } from '../engine';

export type PriorityWindow = NonNullable<GameState['window']>;
export const windows = {
  upkeep: { label: 'Upkeep', help: 'Before the turn’s draw.' },
  draw: { label: 'Draw step', help: 'After the draw, before the first main phase.' },
  main: { label: 'End of a main phase', help: 'Before the active player leaves their main phase.' },
  combat: { label: 'Beginning of combat', help: 'Before attackers are declared.' },
  attack: { label: 'Attackers declared', help: 'After attacks, before blocks.' },
  block: { label: 'Blockers declared', help: 'After blocks, before combat damage.' },
  firstStrike: { label: 'First-strike damage', help: 'Between first-strike and regular combat damage.' },
  damage: { label: 'Combat damage', help: 'After combat damage.' },
  endCombat: { label: 'End of combat', help: 'Before combat ends.' },
  end: { label: 'End step', help: 'Before cleanup and the next turn.' },
  cleanup: { label: 'Cleanup', help: 'Only when something happens in the cleanup step.' },
} satisfies Record<PriorityWindow, { label: string; help: string }>;

export const windowKeys = Object.keys(windows) as PriorityWindow[];
const key = 'deck-tester:priority-stops';

export function loadStops(): PriorityWindow[] {
  try {
    const saved = localStorage.getItem(key)?.split(',');
    return windowKeys.filter(w => saved?.includes(w));
  } catch {
    return [];
  }
}

export function saveStops(stops: PriorityWindow[]) {
  try {
    localStorage.setItem(key, stops.join(','));
    return true;
  } catch {
    return false;
  }
}
