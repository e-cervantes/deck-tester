export type Color = 'W' | 'U' | 'B' | 'R' | 'G';

export interface Cost {
  generic: number;
  W?: number;
  U?: number;
  B?: number;
  R?: number;
  G?: number;
}

export type CardType = 'land' | 'creature';

/** Static card data. Phase 1 supports lands and vanilla creatures only. */
export interface CardDef {
  id: string;
  name: string;
  type: CardType;
  cost: Cost;
  power: number;
  toughness: number;
  /** Colour of mana a land taps for. */
  produces?: Color;
}

/** One physical card in a game. Zones hold object ids, never the objects themselves. */
export interface GameObject {
  id: number;
  def: CardDef;
  owner: number;
  tapped: boolean;
  damage: number;
  summoningSick: boolean;
}

export interface Player {
  id: number;
  life: number;
  /** Top of the library is the END of the array. */
  library: number[];
  hand: number[];
  battlefield: number[];
  graveyard: number[];
  exile: number[];
  eliminated: boolean;
  landsPlayed: number;
  /** Set when the player had to draw from an empty library; checked as a state-based action. */
  drewFromEmpty: boolean;
}

export type Step = 'main1' | 'attackers' | 'blockers' | 'main2';

export interface Combat {
  attackers: { id: number; target: number }[];
  blocks: { blocker: number; attacker: number }[];
  /** Defending players still to declare blockers, in turn order. */
  pendingDefenders: number[];
}

export type Status = 'playing' | 'won' | 'draw';

export interface GameState {
  seed: number;
  rngState: number;
  startingLife: number;
  turn: number;
  active: number;
  step: Step;
  /** The player who must choose the next action. */
  decider: number;
  players: Player[];
  objects: Record<number, GameObject>;
  combat: Combat | null;
  status: Status;
  winner: number | null;
  /** When false, no log lines are kept (faster batch simulation). */
  logging: boolean;
  log: string[];
}

export type Action =
  | { type: 'PlayLand'; id: number }
  | { type: 'Cast'; id: number }
  | { type: 'PassMain' }
  | { type: 'Attack'; id: number; target: number }
  | { type: 'DoneAttacking' }
  | { type: 'Block'; blocker: number; attacker: number }
  | { type: 'DoneBlocking' };

export interface GameConfig {
  seed: number;
  decks: CardDef[][];
  startingLife?: number;
  handSize?: number;
  /** Keep a human-readable game log. Off by default for speed. */
  log?: boolean;
}
