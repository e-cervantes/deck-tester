export type Color = 'W' | 'U' | 'B' | 'R' | 'G';
export const COLORS: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];

export interface Cost {
  generic: number;
  W?: number;
  U?: number;
  B?: number;
  R?: number;
  G?: number;
}

export type CardType = 'land' | 'creature' | 'instant' | 'sorcery' | 'artifact' | 'enchantment' | 'planeswalker';

export type Keyword =
  | 'flying'
  | 'reach'
  | 'haste'
  | 'vigilance'
  | 'trample'
  | 'deathtouch'
  | 'lifelink'
  | 'firstStrike'
  | 'doubleStrike'
  | 'defender'
  | 'flash'
  | 'hexproof'
  | 'indestructible'
  | 'menace'
  /** Attacks each combat if able. */
  | 'mustAttack'
  /** Cannot be blocked by Walls. */
  | 'noWalls'
  /** Cannot be blocked (this turn, when it comes from a temporary effect). */
  | 'unblockable';

/** Picks cards by type, subtype, colour and size. Used by lords, cost reducers, triggers and sweepers. */
export interface CardFilter {
  type?: CardType;
  subtype?: string;
  notSubtype?: string;
  color?: Color;
  artifact?: boolean;
  artifactOrEnchantment?: boolean;
  nontoken?: boolean;
  token?: boolean;
  minPower?: number;
  minToughness?: number;
  maxMv?: number;
  /** Only creatures with this keyword (e.g. flying). */
  keyword?: Keyword;
  notKeyword?: Keyword;
  notType?: CardType;
  /** The creature type or colour chosen as the source entered (Herald's Horn, banners). */
  chosen?: 'type' | 'color';
  tapped?: boolean;
  /** Not an artifact. */
  nonartifact?: boolean;
  /** Has no colour. */
  colorless?: boolean;
  /** Has at least one colour. */
  colored?: boolean;
}

/** A number counted from the game: permanents, cards in hand, graveyard cards or devotion. */
export interface Count {
  of: 'permanents' | 'hand' | 'graveyard' | 'devotion' | 'greatestPower' | 'attackingYou';
  filter?: CardFilter;
  /** Whose cards: you (default), opponents, or everyone. */
  scope?: 'you' | 'opp' | 'all';
  color?: Color;
}

/** What an ability or spell must target. Chosen when it goes on the stack. */
export type TargetSpec =
  | 'creature'
  | 'opponentCreature'
  | 'ownCreature'
  | 'any'
  | 'player'
  | 'opponent'
  | 'spell'
  | 'graveyardCreature'
  | 'creatureSpell'
  | 'noncreatureSpell'
  | 'artifact'
  | 'enchantment'
  | 'artifactOrEnchantment'
  | 'creatureOrEnchantment'
  | 'nonartifactCreature'
  | 'bigCreature'
  | 'permanent'
  | 'opponentNonland'
  | 'opponentSpell'
  | 'creatureOrPlaneswalkerSpell'
  /** An artifact card in your graveyard; the Other form excludes the source itself. */
  | 'graveyardArtifact'
  | 'graveyardArtifactOther'
  /** Any card in any graveyard. */
  | 'graveyardCard'
  | 'nontokenCreature'
  | 'attackingCreature';

export type Effect = XScaled &
  (
  | { k: 'damage'; n: number }
  | { k: 'lose'; n: number; who: 'you' | 'target' | 'eachOpp' }
  | { k: 'gain'; n: number }
  | { k: 'drain'; n: number }
  | { k: 'draw'; n: number; who?: 'you' | 'target' }
  | { k: 'destroy' }
  | { k: 'exile'; lifeToController?: boolean }
  | { k: 'wrath' }
  /** Fetch lands from the library: `n` to the battlefield, `toHand` to hand. `types` limits to land subtypes, else basic lands. */
  | { k: 'ramp'; n: number; tapped: boolean; toHand?: number; types?: string[] }
  | { k: 'treasure'; n: number }
  | { k: 'regrow' }
  /** Look at the top n cards of your library; the engine keeps or bottoms each by a simple rule. */
  | { k: 'scry'; n: number }
  | {
      k: 'token';
      n: number;
      power: number;
      toughness: number;
      name: string;
      keywords?: Keyword[];
      colors?: Color[];
      /** Tokens enter tapped. */
      tapped?: boolean;
      artifact?: boolean;
    }
  | { k: 'pump'; power: number; toughness: number; keywords?: Keyword[] }
  | { k: 'counters'; n: number }
  | { k: 'counter' }
  | { k: 'bounce' }
  | { k: 'reanimate' }
  /** Attach the source (an Equipment) to the target creature. */
  | { k: 'attach' }
  /** Damage to every matching creature (and optionally each opponent). */
  | { k: 'sweep'; n: number; filter?: CardFilter; opponents?: boolean }
  /** Destroy every matching creature (a filterless wrath is `wrath`). */
  | { k: 'destroyAll'; filter: CardFilter }
  /** Target opponent, or each opponent, sacrifices their weakest creature. */
  | { k: 'sacrifice'; who: 'eachOpp' | 'each' }
  | { k: 'monarch' }
  | { k: 'investigate'; n: number }
  | { k: 'discard'; n: number }
  /** Each other player draws n cards. */
  | { k: 'oppDraw'; n: number }
  | { k: 'mill'; n: number }
  | { k: 'exileGraveyard' }
  /** Your creatures get +power/+toughness and keywords until end of turn. */
  | { k: 'pumpAll'; power: number; toughness: number; keywords?: Keyword[] }
  /** Your strongest creature deals damage equal to its power to the target. */
  | { k: 'bite' }
  /** Create a 0/0 Germ and attach the source (living weapon). */
  | { k: 'livingWeapon' }
  /** A Vehicle becomes a creature until end of turn. */
  | { k: 'crew' }
  /** Each player sacrifices every coloured permanent they control. */
  | { k: 'sacColored' }
  /** Return all attacking creatures to their owners' hands. */
  | { k: 'bounceAttackers' }
  /** Destroy every permanent of these types. */
  | { k: 'destroyAllTypes'; types: CardType[] }
  /** Exile the target card from a graveyard. */
  | { k: 'exileCard' }
  /** Exile each opponent's graveyard. */
  | { k: 'exileOppGraveyards' }
  /** Draw three cards, then discard two unless you discard an artifact. */
  | { k: 'thirst' }
  /** A +1/+1 counter on each of your creatures that match. */
  | { k: 'countersAll'; filter: CardFilter }
  /** Put the best artifact card from your hand onto the battlefield. */
  | { k: 'putArtifact' }
  /** Look at the top n cards, put one artifact into your hand and the rest on the bottom in random order. */
  | { k: 'digArtifact'; n: number }
  /** Tap your untapped Myr: this gets +X/+0 and deals X damage to the player it attacks. */
  | { k: 'tapMyr' }
  /** Destroy each nonland permanent with mana value X controlled by a player this source dealt combat damage to this turn. */
  | { k: 'destroyMvDamaged' }
  /** Exile the target creature; this becomes a copy of its power, toughness and creature types. */
  | { k: 'duplicate' }
  /** The target attacking creature attacks a different player. */
  | { k: 'redirect' }
  /** Tap the creature this Aura enchants. */
  | { k: 'tapAttached' });

/** Effects whose amounts can grow with X. Applied when the spell resolves: n (or pump power) += byX * X. */
export interface XScaled {
  byX?: number;
  /** Use a counted value as X instead of the chosen X. */
  xFrom?: Count;
}

export interface Ability {
  /** "You may pay {n}. If you do ...": the effects happen only if the controller can and does pay when it resolves. */
  pay?: Cost;
  target?: TargetSpec;
  effects: Effect[];
  /** "Choose one": the caster picks one of these when casting; the chosen mode becomes the spell's ability. */
  modes?: Ability[];
}

export type TriggerOn =
  | 'cast'
  | 'combatDamage'
  | 'endStep'
  | 'etb'
  | 'dies'
  | 'attacks'
  | 'landfall'
  | 'creatureEtb'
  | 'anyDies'
  | 'upkeep'
  | 'youDraw'
  | 'oppDraw'
  /** This permanent is put into a graveyard from the battlefield (any type). */
  | 'leavesToGy'
  /** Any permanent (matching the filter) enters under your control. */
  | 'permanentEtb'
  /** The creature this Equipment is attached to attacks. */
  | 'equippedAttacks';

export interface Trigger extends Ability {
  on: TriggerOn;
  /** Limits creatureEtb, anyDies, dies and cast triggers to matching cards. */
  filter?: CardFilter;
  /** Counts the source itself too ("whenever ~ or another..."). */
  includeSelf?: boolean;
  /** Intervening if: checked when the trigger would go on the stack. */
  cond?: { hasCreatureWithPower?: number; monarch?: boolean; hasArtifact?: boolean; secondDraw?: boolean; greatestArtifact?: boolean };
  /** cast and combatDamage triggers: whose spell or creature counts (default you). */
  who?: 'you' | 'opp' | 'any';
  /** combatDamage: only the source itself dealing damage counts. */
  self?: boolean;
  /** anyDies: only your own creatures count. */
  yours?: boolean;
  /** combatDamage: "one or more" matching creatures trigger it once per damage step. */
  once?: boolean;
}

export interface Activated extends Ability {
  tap: boolean;
  /** Only at sorcery speed (main phase, empty stack): Equip, planeswalker abilities. */
  sorcery?: boolean;
  /** Planeswalker ability: loyalty change (+1, -3...). Once per planeswalker per turn. */
  loyalty?: number;
  mana?: Cost;
  /** Sacrifice the source as a cost. */
  sacrifice?: boolean;
  /** Crew N: tap untapped creatures with total power N or more. */
  crew?: number;
  /** Cost: sacrifice this many artifacts you control. */
  sacArtifacts?: number;
  /** Cost: tap this many untapped artifacts you control (summoning sickness does not matter). */
  tapArtifacts?: number;
  /** Cost: pay life equal to the number of colours in your commander's identity. */
  payLifeIdentity?: boolean;
  /** Cost: put a counter on the source. */
  addCounter?: boolean;
  /** Cost: return an artifact you control to its owner's hand. */
  returnArtifact?: boolean;
  /** {X} in the cost: the activator chooses X. */
  xCost?: boolean;
  /** Only once each turn. */
  once?: boolean;
  /** The generic part of the cost is reduced by a count (excluding the source when `excludeSelf`). */
  reduce?: { count: Count; per: number; excludeSelf?: boolean };
  /** Only while this holds. */
  cond?: { artifactInHand?: boolean };
}

/** A permanent that taps for mana. `any` means any colour in the player's commander identity. */
export interface ManaSource {
  colors: Color[];
  any?: boolean;
  amount: number;
  /** Sacrificed when tapped for mana (Treasure). */
  sacrifice?: boolean;
}

/** Static card data. Immutable and shared between all copies of a state. */
export interface CardDef {
  id: string;
  name: string;
  type: CardType;
  cost: Cost;
  power: number;
  toughness: number;
  keywords?: Keyword[];
  legendary?: boolean;
  basic?: boolean;
  /** Colour identity, used for commanders. */
  identity?: Color[];
  mana?: ManaSource;
  entersTapped?: boolean;
  /** Enters tapped unless this condition holds when it enters. */
  entersTappedUnless?: { otherLands?: number; basics?: number; opponents?: number; types?: string[] };
  spell?: Ability;
  triggers?: Trigger[];
  activated?: Activated[];
  anthem?: {
    power: number;
    toughness: number;
    other?: boolean;
    /** Which creatures: default every creature you control. */
    filter?: CardFilter;
    keywords?: Keyword[];
    /** Affects every player's matching creatures. */
    all?: boolean;
    /** Only while this condition holds. */
    cond?: { commander?: boolean; artifacts?: number };
    /** Base power and toughness become these values. */
    setPT?: [number, number];
    /** Affects only the source itself. */
    self?: boolean;
  };
  /** Extra static effects beyond `anthem` (a card with two lord lines). */
  anthems?: NonNullable<CardDef['anthem']>[];
  /** As it enters, the controller chooses a creature type or a colour. */
  chooseType?: 'type' | 'color';
  /** Cost reduction for spells you cast that match the filter (generic mana only). */
  reduce?: { filter: CardFilter; n: number };
  /** This spell costs {n} less for each thing counted. */
  selfReduce?: { count: Count; per: number };
  /** Power and toughness equal to a count (characteristic-defining ability). */
  dynamicPT?: Count;
  /** Card colours when they differ from the mana cost (tokens). */
  colors?: Color[];
  /** Aura: what it can enchant (chosen when cast). */
  attach?: TargetSpec;
  /** What an Aura or Equipment gives the creature it is attached to. */
  grants?: {
    power?: number;
    toughness?: number;
    keywords?: Keyword[];
    cantAttack?: boolean;
    cantBlock?: boolean;
    /** Does not untap during its controller's untap step unless that player is the monarch. */
    frozenUnlessMonarch?: boolean;
    /** +power/+toughness for each thing counted (the controller of the Aura or Equipment counts). */
    perCount?: { count: Count; power: number; toughness: number };
  };
  /** Vehicle: a creature only while crewed. */
  vehicle?: boolean;
  /** Additional cost to cast: discard this many other cards. */
  extraDiscard?: number;
  /** Cannot block. */
  cantBlock?: boolean;
  /** Creatures cannot attack the controller unless their controller pays this much generic mana for each. */
  attackTax?: number;
  /** Whenever you tap a permanent for {C}, add this many additional {C}. */
  colorlessBonus?: number;
  /** You have no maximum hand size. */
  noMaxHand?: boolean;
  /** You may cast spells that match as though they had flash. */
  flashFor?: CardFilter;
  /** Artifacts you control can help pay this spell's generic cost (Improvise). */
  improvise?: boolean;
  /** Ward {n}: opposing spells and abilities that target this need n extra generic mana. */
  ward?: number;
  /** Exiled (and its controller gains life) once it has this many counters. */
  counterExile?: { at: number; gain: number };
  /** Cannot be countered. */
  uncounterable?: boolean;
  /** The spell has {X} in its cost; the caster chooses X when casting. */
  xCost?: boolean;
  /** Permanent enters with X +1/+1 counters. */
  xCounters?: boolean;
  /** Starting loyalty of a planeswalker. */
  loyalty?: number;
  /** Land subtypes (Forest, Island, ...) for land-fetching effects. */
  landTypes?: string[];
  /** Set when some of the card's text is not implemented; the card then plays as its supported part only. */
  flagged?: string;
  /** Parts of the text that are ignored because they cannot change this engine's games (cycling, changeling...). */
  notes?: string[];
  typeLine?: string;
  text?: string;
  scryfallId?: string;
}

/** One physical card (or token) in a game. Zones hold object ids, never the objects themselves. */
export interface GameObject {
  id: number;
  def: CardDef;
  owner: number;
  tapped: boolean;
  damage: number;
  summoningSick: boolean;
  /** +1/+1 counters. */
  counters: number;
  /** Until-end-of-turn modifiers. */
  modPower: number;
  modToughness: number;
  tempKeywords: Keyword[];
  deathtouched: boolean;
  isToken: boolean;
  isCommander: boolean;
  /** Times this card was cast from the command zone (commander tax). */
  castCount: number;
  /** The creature type or colour chosen as it entered. */
  chosen?: string;
  /** Aura or Equipment: the creature it is attached to. */
  attachedTo?: number;
  /** Planeswalker loyalty counters. */
  loyalty: number;
  /** Vehicle crewed this turn. */
  crewed: boolean;
  /** A loyalty ability was already used this turn. */
  loyaltyUsed: boolean;
  /** The card's own definition while a copy effect has replaced `def` (Duplicant). */
  baseDef?: CardDef;
  /** Bonuses from attached Auras and Equipment; recomputed after every action. */
  grantP?: number;
  grantT?: number;
  grantKw?: Keyword[];
  noAttack?: boolean;
  noBlock?: boolean;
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
  command: number[];
  eliminated: boolean;
  landsPlayed: number;
  /** Set when the player had to draw from an empty library; checked as a state-based action. */
  drewFromEmpty: boolean;
  monarch: boolean;
  /** Cards drawn this turn. */
  drawsThisTurn: number;
  /** Objects that dealt combat damage to this player this turn. */
  damagedBy: number[];
  /** Commander colour identity (all five when the player has no commander). */
  identity: Color[];
  /** Combat damage received, keyed by the commander's object id. */
  commanderDamage: Record<number, number>;
}

export type Step = 'main1' | 'attackers' | 'blockers' | 'main2';

export interface Combat {
  attackers: { id: number; target: number }[];
  blocks: { blocker: number; attacker: number }[];
  /** Attackers that were declared blocked (stay blocked if the blocker dies). */
  blocked: number[];
  /** Defending players still to declare blockers, in turn order. */
  pendingDefenders: number[];
}

export type Target = { t: 'player'; id: number } | { t: 'object'; id: number } | { t: 'item'; id: number };

export interface StackItem {
  id: number;
  kind: 'spell' | 'trigger' | 'ability';
  /** Object that created the item (the card itself for spells). */
  source: number;
  sourceName: string;
  controller: number;
  /** For spells: the card on the stack. */
  objectId?: number;
  ability: Ability;
  target: Target | null;
  /** The value chosen for X when the spell was cast. */
  x?: number;
  /** Ward was not paid: the spell or ability does nothing. */
  fizzle?: boolean;
}

export interface PendingTrigger {
  source: number;
  sourceName: string;
  controller: number;
  ability: Ability;
  preTarget?: Target;
}

export type Status = 'playing' | 'won' | 'draw';

export interface GameState {
  seed: number;
  rngState: number;
  startingLife: number;
  turn: number;
  active: number;
  step: Step;
  /** The player who must choose the next action (priority holder while the stack is non-empty). */
  decider: number;
  /** Consecutive passes while the stack is non-empty. */
  passes: number;
  players: Player[];
  objects: Record<number, GameObject>;
  nextObjectId: number;
  nextItemId: number;
  stack: StackItem[];
  pending: PendingTrigger[];
  combat: Combat | null;
  status: Status;
  winner: number | null;
  /** When false, no log lines are kept (faster batch simulation). */
  logging: boolean;
  log: string[];
}

export type Action =
  | { type: 'PlayLand'; id: number }
  | { type: 'Cast'; id: number; target?: Target; x?: number; mode?: number }
  | { type: 'Activate'; id: number; ability: number; target?: Target; x?: number }
  | { type: 'PassPriority' }
  | { type: 'PassMain' }
  | { type: 'Attack'; id: number; target: number }
  | { type: 'DoneAttacking' }
  | { type: 'Block'; blocker: number; attacker: number }
  | { type: 'DoneBlocking' };

export interface GameConfig {
  seed: number;
  /** Library for each seat (without the commander). */
  decks: CardDef[][];
  /** Optional commander per seat. */
  commanders?: (CardDef | undefined)[];
  startingLife?: number;
  handSize?: number;
  /** Redraw up to twice (free) when the opening hand has fewer than 2 or more than 5 lands. Default true. */
  autoMulligan?: boolean;
  /** Keep a human-readable game log. Off by default for speed. */
  log?: boolean;
}
