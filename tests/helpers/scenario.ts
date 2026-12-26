import {
  applyAction,
  createGame,
  legalActions,
  checkInvariants,
  type Action,
  type CardDef,
  type GameState,
  type Keyword,
  type Cost,
  type Ability,
  type Trigger,
  type Activated,
  type Color,
  type Target,
} from '../../src/engine';

export const basic = (c: Color): CardDef => ({
  id: `basic-${c}`,
  name: `Basic ${c}`,
  type: 'land',
  cost: { generic: 0 },
  power: 0,
  toughness: 0,
  mana: { colors: [c], amount: 1 },
  basic: true,
});

export function creature(
  name: string,
  power: number,
  toughness: number,
  extra: Partial<CardDef> & { keywords?: Keyword[]; cost?: Cost } = {},
): CardDef {
  return { id: name, name, type: 'creature', cost: { generic: 1 }, power, toughness, ...extra };
}

export const spell = (name: string, type: 'instant' | 'sorcery', cost: Cost, ability: Ability): CardDef => ({
  id: name,
  name,
  type,
  cost,
  power: 0,
  toughness: 0,
  spell: ability,
});

export const withTriggers = (def: CardDef, triggers: Trigger[]): CardDef => ({ ...def, triggers });
export const withActivated = (def: CardDef, activated: Activated[]): CardDef => ({ ...def, activated });

/** A game where `active` is seat 0 and each seat has a big filler library. */
export interface Setup {
  seed?: number;
  seats?: number;
  commanders?: (CardDef | undefined)[];
}

export function blankGame(opts: Setup = {}): GameState {
  const seats = opts.seats ?? 4;
  const filler = Array.from({ length: 40 }, () => basic('G'));
  const s = createGame({
    seed: opts.seed ?? 1,
    decks: Array.from({ length: seats }, () => filler.slice()),
    commanders: opts.commanders,
    autoMulligan: false,
  });
  // Empty every hand and make seat 0 the active player in main phase 1.
  for (const p of s.players) {
    p.library.push(...p.hand);
    p.hand = [];
    p.drawsThisTurn = 0; // the first turn's draw
  }
  s.active = 0;
  s.decider = 0;
  s.step = 'main1';
  s.stack = [];
  s.pending = [];
  s.passes = 0;
  return s;
}

/** Create a card of the given def in a zone (test setup only; bypasses triggers). */
export function give(
  s: GameState,
  seat: number,
  def: CardDef,
  zone: 'hand' | 'battlefield' | 'graveyard' | 'library' | 'exile' = 'hand',
  opts: { ready?: boolean; token?: boolean } = {},
): number {
  const id = s.nextObjectId++;
  s.objects[id] = {
    id,
    def,
    owner: seat,
    tapped: false,
    damage: 0,
    summoningSick: zone === 'battlefield' ? !(opts.ready ?? true) : false,
    counters: 0,
    modPower: 0,
    modToughness: 0,
    tempKeywords: [],
    deathtouched: false,
    isToken: opts.token ?? false,
    isCommander: false,
    castCount: 0,
    loyalty: zone === 'battlefield' ? (def.loyalty ?? 0) : 0,
    loyaltyUsed: false,
    crewed: false,
    attachedTo: undefined,
    grantP: 0,
    grantT: 0,
    grantKw: undefined,
    noAttack: false,
    noBlock: false,
    foretold: undefined,
    phasedUntil: undefined,
    realOwner: undefined,
    ctrlHeldBy: undefined,
    cell: undefined,
    lore: undefined,
    lostKw: undefined,
    grantMinBlock: undefined,
    grantMana: undefined,
    chosen: undefined,
    baseDef: undefined,
    impulse: undefined,
    tmpTypes: undefined,
    enterTypes: undefined,
    tmpBase: undefined,
    exileEnd: false,
    mirror: false,
    kicked: false,
    gyCastable: false,
    heldBy: undefined,
    stun: 0,
    blank: false,
    hidden: undefined,
    grantTypes: undefined,
    damageSeen: 0,
    trigTurn: 0,
  };
  s.players[seat]![zone].push(id);
  return id;
}

/** Lands that are untapped and ready on the battlefield. */
export function giveLands(s: GameState, seat: number, colors: Color[]): void {
  for (const c of colors) give(s, seat, basic(c), 'battlefield', { ready: true });
}

const DECLARATIONS = new Set<Action['type']>(['PassMain', 'Attack', 'DoneAttacking', 'Block', 'DoneBlocking']);

export function act(s: GameState, a: Action): GameState {
  // Ending a main phase and declaring attackers or blockers come after the priority window before them: everyone passes in it first.
  while (DECLARATIONS.has(a.type) && s.window && !s.stack.length && !s.upToAsks.length) s = applyAction(s, { type: 'PassPriority' });
  const next = applyAction(s, a);
  checkInvariants(next);
  return next;
}

export function find(s: GameState, pred: (a: Action) => boolean): Action {
  const a = legalActions(s).find(pred);
  if (!a) throw new Error(`No matching legal action among ${JSON.stringify(legalActions(s))}`);
  return a;
}

/** Everyone passes priority until the stack is empty (modal triggers and trigger targets take the engine's pick). */
export function resolveAll(s: GameState): GameState {
  let n = 0;
  while ((s.stack.length > 0 || s.sacrifices.length > 0 || s.tapAsks.length > 0 || s.holdAsks.length > 0 || s.pickAsks.length > 0 || s.searchAsks.length > 0 || s.scryAsks.length > 0 || s.upToAsks.length > 0) && s.status === 'playing') {
    // A "choose one" trigger, a target or a sacrifice waiting for its mode: take the engine's own pick (listed first).
    s = act(s, s.upToAsks.length || s.scryAsks.length || s.searchAsks.length || s.pickAsks.length || s.holdAsks.length || s.tapAsks.length || s.sacrifices.length || s.modeAsks.length || s.targetAsks.length ? (legalActions(s)[0] as Action) : { type: 'PassPriority' });
    if (++n > 200) throw new Error('stack never emptied');
  }
  return s;
}

export function cast(s: GameState, id: number, target?: Target): GameState {
  const a = find(s, (x) => x.type === 'Cast' && x.id === id && (target === undefined || JSON.stringify(x.target) === JSON.stringify(target)));
  return resolveAll(act(s, a));
}

/** Divides combat damage among blockers the way the engine suggests. */
export function divide(s: GameState): GameState {
  while (s.upToAsks[0]?.goal === 'combatDamage') s = act(s, legalActions(s)[0] as Action);
  return s;
}

/** Passes through combat for the active player: attack with the given creatures at one target. */
export function attack(s: GameState, ids: number[], target: number, blocks: [number, number][] = []): GameState {
  s = act(s, { type: 'PassMain' });
  for (const id of ids) s = act(s, { type: 'Attack', id, target });
  s = act(s, { type: 'DoneAttacking' });
  s = resolveAll(s);
  if (s.step === 'blockers') {
    for (const [blocker, attacker] of blocks) s = act(s, { type: 'Block', blocker, attacker });
    while (s.step === 'blockers' && s.status === 'playing' && s.combat?.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
    s = divide(s);
  }
  return s;
}
