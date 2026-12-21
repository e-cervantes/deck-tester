import { rngNext, shuffleInPlace } from './rng';
import {
  COLORS,
  type Ability,
  type Action,
  type CardDef,
  type Color,
  type Cost,
  type Effect,
  type GameConfig,
  type GameObject,
  type GameState,
  type Keyword,
  type PendingTrigger,
  type Player,
  type StackItem,
  type Target,
  type TargetSpec,
  type Trigger,
  type TriggerOn,
} from './types';

const MAX_HAND = 7;
const COMMANDER_LETHAL = 21;

// ---------------------------------------------------------------------------
// Helpers. Everything below that takes a state mutates it; callers pass a clone.
// ---------------------------------------------------------------------------

function rand(s: GameState): number {
  const [v, n] = rngNext(s.rngState);
  s.rngState = n;
  return v;
}

function obj(s: GameState, id: number): GameObject {
  const o = s.objects[id];
  if (!o) throw new Error(`Unknown object ${id}`);
  return o;
}

function player(s: GameState, id: number): Player {
  return s.players[id] as Player;
}

function removeFrom(list: number[], id: number): void {
  const i = list.indexOf(id);
  if (i < 0) throw new Error(`Object ${id} not in expected zone`);
  list.splice(i, 1);
}

function log(s: GameState, msg: string): void {
  if (s.logging) s.log.push(`T${s.turn} P${s.active}: ${msg}`);
}

export function hasKeyword(o: GameObject, k: Keyword): boolean {
  return (o.def.keywords?.includes(k) ?? false) || o.tempKeywords.includes(k) || (o.grantKw?.includes(k) ?? false);
}

/** Current power and toughness including counters, until-end-of-turn effects and anthems. */
export function creatureStats(s: GameState, o: GameObject): [power: number, toughness: number] {
  let power = o.def.power + o.counters + o.modPower + (o.grantP ?? 0);
  let toughness = o.def.toughness + o.counters + o.modToughness + (o.grantT ?? 0);
  for (const id of player(s, o.owner).battlefield) {
    const a = obj(s, id).def.anthem;
    if (a && !(a.other && id === o.id)) {
      power += a.power;
      toughness += a.toughness;
    }
  }
  return [power, toughness];
}

/** Rough worth of a creature, shared by targeting heuristics and bots. */
export function creatureValue(s: GameState, o: GameObject): number {
  const [p, t] = creatureStats(s, o);
  let v = Math.max(0, p) * 2 + Math.max(0, t);
  if (hasKeyword(o, 'flying')) v += 3;
  if (hasKeyword(o, 'deathtouch')) v += 2;
  if (hasKeyword(o, 'lifelink')) v += 2;
  if (hasKeyword(o, 'firstStrike')) v += 2;
  if (hasKeyword(o, 'doubleStrike')) v += 4;
  if (hasKeyword(o, 'trample') || hasKeyword(o, 'haste')) v += 1;
  if (o.def.triggers?.length || o.def.activated?.length) v += 3;
  if (o.def.mana) v += 2;
  if (o.isCommander) v += 3;
  return v;
}

/**
 * Copy a state for the next step. Card definitions are immutable and shared,
 * so only mutable fields are copied. Much faster than structuredClone.
 */
export function cloneState(s: GameState): GameState {
  const objects: Record<number, GameObject> = {};
  for (const id in s.objects) {
    const o = s.objects[id] as GameObject;
    objects[id] = { ...o, tempKeywords: o.tempKeywords.length ? o.tempKeywords.slice() : o.tempKeywords };
  }
  return {
    ...s,
    players: s.players.map((p) => ({
      ...p,
      library: p.library.slice(),
      hand: p.hand.slice(),
      battlefield: p.battlefield.slice(),
      graveyard: p.graveyard.slice(),
      exile: p.exile.slice(),
      command: p.command.slice(),
      identity: p.identity,
      commanderDamage: { ...p.commanderDamage },
    })),
    objects,
    stack: s.stack.map((i) => ({ ...i, target: i.target && { ...i.target } })),
    pending: s.pending.slice(),
    combat: s.combat && {
      attackers: s.combat.attackers.map((a) => ({ ...a })),
      blocks: s.combat.blocks.map((b) => ({ ...b })),
      blocked: s.combat.blocked.slice(),
      pendingDefenders: s.combat.pendingDefenders.slice(),
    },
    log: s.logging ? s.log.slice() : s.log,
  };
}

function nextAlive(s: GameState, from: number): number {
  const n = s.players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (from + i) % n;
    if (!player(s, idx).eliminated) return idx;
  }
  return from;
}

function aliveCount(s: GameState): number {
  let n = 0;
  for (const p of s.players) if (!p.eliminated) n++;
  return n;
}

export function identityOf(def: CardDef): Color[] {
  if (def.identity) return def.identity;
  const out = new Set<Color>();
  for (const c of COLORS) if ((def.cost[c] ?? 0) > 0) out.add(c);
  for (const c of def.mana?.colors ?? []) out.add(c);
  return COLORS.filter((c) => out.has(c));
}

// ---------------------------------------------------------------------------
// Zones, tokens and triggers
// ---------------------------------------------------------------------------

type ZoneName = 'library' | 'hand' | 'battlefield' | 'graveyard' | 'exile' | 'command';

function queueTrigger(
  s: GameState,
  source: GameObject,
  controller: number,
  t: Trigger,
  preTarget?: Target,
): void {
  const pending: PendingTrigger = {
    source: source.id,
    sourceName: source.def.name,
    controller,
    ability: { target: t.target, effects: t.effects },
  };
  if (preTarget) pending.preTarget = preTarget;
  s.pending.push(pending);
}

/** Queue every trigger of type `on` among a player's battlefield permanents. */
function fireOn(
  s: GameState,
  controller: number,
  on: TriggerOn,
  exclude?: number,
  preTarget?: Target,
): void {
  for (const id of player(s, controller).battlefield) {
    if (id === exclude) continue;
    const o = obj(s, id);
    for (const t of o.def.triggers ?? []) if (t.on === on) queueTrigger(s, o, controller, t, preTarget);
  }
}

function queueDies(s: GameState, dying: GameObject): void {
  for (const t of dying.def.triggers ?? []) {
    if (t.on === 'dies' || t.on === 'anyDies') queueTrigger(s, dying, dying.owner, t);
  }
  for (const p of s.players) {
    if (p.eliminated) continue;
    fireOn(s, p.id, 'anyDies', dying.id);
  }
}

/**
 * Put an object into a zone of its owner, from wherever it was (the caller has
 * already removed it from the old zone). Handles tokens, the commander
 * replacement effect, and enter/leave triggers.
 */
function place(s: GameState, id: number, to: ZoneName, from: ZoneName | 'stack', quietDeath = false): void {
  const o = obj(s, id);
  const p = player(s, o.owner);

  if (from === 'battlefield') {
    if (to === 'graveyard' && o.def.type === 'creature' && !quietDeath) queueDies(s, o);
    o.tapped = false;
    o.damage = 0;
    o.summoningSick = false;
    o.counters = 0;
    o.modPower = 0;
    o.modToughness = 0;
    o.tempKeywords = [];
    o.deathtouched = false;
    o.attachedTo = undefined;
    o.loyalty = 0;
    o.grantP = o.grantT = 0;
    o.grantKw = undefined;
    o.noAttack = o.noBlock = false;
  }
  if (o.isToken && to !== 'battlefield') {
    delete s.objects[id];
    return;
  }
  if (o.isCommander && (to === 'graveyard' || to === 'exile' || to === 'hand' || to === 'library')) {
    to = 'command';
  }
  p[to].push(id);

  if (to === 'battlefield') {
    o.tapped = (o.def.entersTapped ?? false) || (!!o.def.entersTappedUnless && !tappedLandCondition(s, o));
    o.summoningSick = true;
    o.damage = 0;
    o.loyalty = o.def.loyalty ?? 0;
    o.loyaltyUsed = false;
    for (const t of o.def.triggers ?? []) if (t.on === 'etb') queueTrigger(s, o, o.owner, t);
    if (o.def.type === 'land') fireOn(s, o.owner, 'landfall', id);
    if (o.def.type === 'creature') fireOn(s, o.owner, 'creatureEtb', id);
  }
}

/** True when an 'enters tapped unless ...' land meets its condition (it enters untapped). */
function tappedLandCondition(s: GameState, o: GameObject): boolean {
  const c = o.def.entersTappedUnless as NonNullable<CardDef['entersTappedUnless']>;
  const others = player(s, o.owner).battlefield.filter((id) => id !== o.id).map((id) => obj(s, id));
  const lands = others.filter((x) => x.def.type === 'land');
  if (c.otherLands !== undefined && lands.length >= c.otherLands) return true;
  if (c.basics !== undefined && lands.filter((x) => x.def.basic).length >= c.basics) return true;
  if (c.opponents !== undefined && s.players.filter((p) => !p.eliminated && p.id !== o.owner).length >= c.opponents) return true;
  if (c.types && lands.some((x) => x.def.landTypes?.some((t) => c.types?.includes(t)))) return true;
  return false;
}

function move(s: GameState, id: number, from: ZoneName, to: ZoneName): void {
  const o = obj(s, id);
  removeFrom(player(s, o.owner)[from], id);
  place(s, id, to, from);
}

function newObject(s: GameState, def: CardDef, owner: number, token = false): GameObject {
  const id = s.nextObjectId++;
  const o: GameObject = {
    id,
    def,
    owner,
    tapped: false,
    damage: 0,
    summoningSick: false,
    counters: 0,
    modPower: 0,
    modToughness: 0,
    tempKeywords: [],
    deathtouched: false,
    isToken: token,
    isCommander: false,
    castCount: 0,
    loyalty: 0,
    loyaltyUsed: false,
  };
  s.objects[id] = o;
  return o;
}

function draw(s: GameState, p: Player): void {
  const id = p.library.pop();
  if (id === undefined) {
    p.drewFromEmpty = true;
    return;
  }
  p.hand.push(id);
  if (p.eliminated) return;
  fireOn(s, p.id, 'youDraw');
  for (const q of s.players) {
    if (q.id !== p.id && !q.eliminated) fireOn(s, q.id, 'oppDraw', undefined, { t: 'player', id: p.id });
  }
}

// ---------------------------------------------------------------------------
// Mana
// ---------------------------------------------------------------------------

interface Source {
  id: number;
  colors: readonly Color[];
  amount: number;
}

function manaSources(s: GameState, playerId: number, exclude?: number): Source[] {
  const p = player(s, playerId);
  const out: Source[] = [];
  for (const id of p.battlefield) {
    const o = obj(s, id);
    const m = o.def.mana;
    if (!m || o.tapped || id === exclude) continue;
    if (o.def.type === 'creature' && o.summoningSick) continue;
    out.push({ id, colors: m.any ? p.identity : m.colors, amount: m.amount });
  }
  // Most restrictive sources first, so flexible ones stay available.
  return out.sort((a, b) => a.colors.length - b.colors.length || a.id - b.id);
}

/**
 * Find untapped mana sources that pay `cost`, or null. Coloured requirements
 * are matched with the most restrictive sources first, generic from the rest.
 */
export function findPayment(
  s: GameState,
  playerId: number,
  cost: Cost,
  exclude?: number,
): number[] | null {
  const srcs = manaSources(s, playerId, exclude);
  const used = new Set<number>();
  for (const c of COLORS) {
    let need = cost[c] ?? 0;
    if (need <= 0) continue;
    for (const src of srcs) {
      if (need <= 0) break;
      if (!used.has(src.id) && src.colors.includes(c)) {
        used.add(src.id);
        need -= src.amount;
      }
    }
    if (need > 0) return null;
  }
  let generic = cost.generic;
  for (const src of srcs) {
    if (generic <= 0) break;
    if (!used.has(src.id)) {
      used.add(src.id);
      generic -= src.amount;
    }
  }
  return generic > 0 ? null : [...used];
}

function tapForMana(s: GameState, ids: number[]): void {
  for (const id of ids) {
    const o = obj(s, id);
    o.tapped = true;
    if (o.def.mana?.sacrifice) move(s, id, 'battlefield', 'graveyard');
  }
}

/** Total cost to cast an object, including commander tax. */
export function castCost(s: GameState, o: GameObject, x = 0): Cost {
  const tax = o.isCommander && player(s, o.owner).command.includes(o.id) ? 2 * o.castCount : 0;
  const extra = tax + x;
  return extra ? { ...o.def.cost, generic: o.def.cost.generic + extra } : o.def.cost;
}

/** Largest X the player can pay for right now (0 when the base cost is not payable). */
export function maxX(s: GameState, playerId: number, o: GameObject): number {
  let x = -1;
  while (x < 25 && findPayment(s, playerId, castCost(s, o, x + 1))) x++;
  return Math.max(0, x);
}

// ---------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------

function battlefieldCreatures(s: GameState): GameObject[] {
  const out: GameObject[] = [];
  for (const p of s.players) {
    if (p.eliminated) continue;
    for (const id of p.battlefield) {
      const o = obj(s, id);
      if (o.def.type === 'creature') out.push(o);
    }
  }
  return out;
}

export function enumTargets(s: GameState, spec: TargetSpec, controller: number): Target[] {
  const out: Target[] = [];
  switch (spec) {
    case 'creature':
    case 'opponentCreature':
    case 'ownCreature':
      for (const o of battlefieldCreatures(s)) {
        if (o.owner !== controller && hasKeyword(o, 'hexproof')) continue;
        if (spec === 'opponentCreature' && o.owner === controller) continue;
        if (spec === 'ownCreature' && o.owner !== controller) continue;
        out.push({ t: 'object', id: o.id });
      }
      break;
    case 'any':
      for (const o of battlefieldCreatures(s)) {
        if (o.owner === controller || !hasKeyword(o, 'hexproof')) out.push({ t: 'object', id: o.id });
      }
      for (const p of s.players) {
        if (p.eliminated) continue;
        out.push({ t: 'player', id: p.id });
        for (const id of p.battlefield) {
          if (obj(s, id).def.type === 'planeswalker') out.push({ t: 'object', id });
        }
      }
      break;
    case 'player':
    case 'opponent':
      for (const p of s.players) {
        if (p.eliminated || (spec === 'opponent' && p.id === controller)) continue;
        out.push({ t: 'player', id: p.id });
      }
      break;
    case 'spell':
      for (const i of s.stack) if (i.kind === 'spell') out.push({ t: 'item', id: i.id });
      break;
    case 'graveyardCreature':
      for (const id of player(s, controller).graveyard) {
        if (obj(s, id).def.type === 'creature') out.push({ t: 'object', id });
      }
      break;
  }
  return out;
}

function sameTarget(a: Target, b: Target): boolean {
  return a.t === b.t && a.id === b.id;
}

/** Deterministic target choice for triggered abilities (the engine chooses for them). */
function autoTarget(s: GameState, ability: Ability, controller: number): Target | null {
  const spec = ability.target;
  if (!spec) return null;
  const options = enumTargets(s, spec, controller);
  if (options.length === 0) return null;
  const hurts = ability.effects.some((e) => ['damage', 'destroy', 'exile', 'bounce', 'lose'].includes(e.k));
  const dmg = ability.effects.find((e) => e.k === 'damage');
  let best: Target | null = null;
  let bestScore = -Infinity;
  for (const t of options) {
    let score: number;
    if (t.t === 'object') {
      const o = obj(s, t.id);
      const val = o.def.type === 'creature' ? creatureValue(s, o) : 1;
      const mine = o.owner === controller;
      if (hurts) {
        const kills = !dmg || dmg.k !== 'damage' || dmg.n >= creatureStats(s, o)[1] - o.damage;
        score = mine ? -1000 : kills ? val * 3 : -500;
      } else score = mine ? val : -1000;
    } else if (t.t === 'player') {
      const p = player(s, t.id);
      const mine = p.id === controller;
      score = hurts ? (mine ? -1000 : 45 - p.life) : mine ? 10 : -10;
    } else score = 0;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------

export function createGame(cfg: GameConfig): GameState {
  const startingLife = cfg.startingLife ?? 40;
  const handSize = cfg.handSize ?? 7;
  if (cfg.decks.length < 2) throw new Error('Need at least two players');

  const s: GameState = {
    seed: cfg.seed,
    rngState: cfg.seed | 0,
    startingLife,
    turn: 1,
    active: 0,
    step: 'main1',
    decider: 0,
    passes: 0,
    players: [],
    objects: {},
    nextObjectId: 1,
    nextItemId: 1,
    stack: [],
    pending: [],
    combat: null,
    status: 'playing',
    winner: null,
    logging: cfg.log ?? false,
    log: [],
  };

  cfg.decks.forEach((deck, owner) => {
    const commanderDef = cfg.commanders?.[owner];
    const p: Player = {
      id: owner,
      life: startingLife,
      library: [],
      hand: [],
      battlefield: [],
      graveyard: [],
      exile: [],
      command: [],
      eliminated: false,
      landsPlayed: 0,
      drewFromEmpty: false,
      identity: commanderDef ? identityOf(commanderDef) : [...COLORS],
      commanderDamage: {},
    };
    for (const def of deck) p.library.push(newObject(s, def, owner).id);
    if (commanderDef) {
      const c = newObject(s, commanderDef, owner);
      c.isCommander = true;
      p.command.push(c.id);
    }
    s.players.push(p);
  });

  const landCount = (p: Player) => p.hand.filter((id) => obj(s, id).def.type === 'land').length;
  for (const p of s.players) {
    shuffleInPlace(p.library, () => rand(s));
    for (let i = 0; i < handSize; i++) draw(s, p);
    if (cfg.autoMulligan !== false) {
      for (let m = 0; m < 2 && (landCount(p) < 2 || landCount(p) > 5); m++) {
        p.library.push(...p.hand);
        p.hand = [];
        shuffleInPlace(p.library, () => rand(s));
        for (let i = 0; i < handSize; i++) draw(s, p);
      }
    }
  }
  s.pending = []; // opening draws trigger nothing

  s.active = Math.floor(rand(s) * s.players.length);
  beginTurn(s, true);
  settle(s);
  return s;
}

function beginTurn(s: GameState, firstTurnOfGame: boolean): void {
  const p = player(s, s.active);
  s.step = 'main1';
  s.decider = s.active;
  s.passes = 0;
  s.combat = null;
  p.landsPlayed = 0;
  for (const id of p.battlefield) {
    const o = obj(s, id);
    o.tapped = false;
    o.summoningSick = false;
    o.loyaltyUsed = false;
  }
  if (!firstTurnOfGame) draw(s, p);
  log(s, 'begins turn');
  // Upkeep triggers are folded in after the draw (no priority windows in upkeep or draw).
  fireOn(s, s.active, 'upkeep');
}

function endTurn(s: GameState): void {
  const p = player(s, s.active);
  for (const key in s.objects) {
    const o = s.objects[key] as GameObject;
    o.damage = 0;
    o.modPower = 0;
    o.modToughness = 0;
    o.deathtouched = false;
    if (o.tempKeywords.length) o.tempKeywords = [];
  }
  while (p.hand.length > MAX_HAND) {
    // Discard the most expensive card when holding plenty of lands, otherwise the last land or card.
    const id = pickDiscard(s, p);
    move(s, id, 'hand', 'graveyard');
  }
  s.active = nextAlive(s, s.active);
  s.turn++;
  beginTurn(s, false);
}

function pickDiscard(s: GameState, p: Player): number {
  const lands = p.hand.filter((id) => obj(s, id).def.type === 'land');
  if (lands.length > 3) return lands[lands.length - 1] as number;
  let worst = p.hand[p.hand.length - 1] as number;
  let worstCost = -1;
  for (const id of p.hand) {
    const o = obj(s, id);
    if (o.def.type === 'land') continue;
    const c = o.def.cost.generic + COLORS.reduce((n, k) => n + (o.def.cost[k] ?? 0), 0);
    if (c > worstCost) {
      worstCost = c;
      worst = id;
    }
  }
  return worst;
}

// ---------------------------------------------------------------------------
// Legal actions
// ---------------------------------------------------------------------------

function normalDecider(s: GameState): number {
  if (s.step === 'blockers' && s.combat && s.combat.pendingDefenders.length > 0) {
    return s.combat.pendingDefenders[0] as number;
  }
  return s.active;
}

function addSpells(s: GameState, p: Player, out: Action[], sorceryOk: boolean): void {
  const ids = [...p.hand, ...p.command];
  for (const id of ids) {
    const o = obj(s, id);
    const def = o.def;
    if (def.type === 'land') continue;
    const instantSpeed = def.type === 'instant' || (def.keywords?.includes('flash') ?? false);
    if (!instantSpeed && !sorceryOk) continue;
    if (!findPayment(s, p.id, castCost(s, o))) continue;
    let x: number | undefined;
    if (def.xCost) {
      // Only the largest affordable X is offered.
      x = maxX(s, p.id, o);
      if (x < 1) continue;
    }
    const modes = def.spell?.modes;
    if (modes) {
      modes.forEach((m, mode) => {
        if (m.target) {
          for (const t of enumTargets(s, m.target, p.id)) out.push(castAction(id, t, x, mode));
        } else out.push(castAction(id, undefined, x, mode));
      });
      continue;
    }
    const spec = def.spell?.target ?? def.attach;
    if (spec) {
      for (const t of enumTargets(s, spec, p.id)) out.push(castAction(id, t, x));
    } else {
      out.push(castAction(id, undefined, x));
    }
  }
}

function castAction(id: number, target?: Target, x?: number, mode?: number): Action {
  const a: Extract<Action, { type: 'Cast' }> = { type: 'Cast', id };
  if (target) a.target = target;
  if (x !== undefined) a.x = x;
  if (mode !== undefined) a.mode = mode;
  return a;
}

function addActivations(s: GameState, p: Player, out: Action[], sorceryOk: boolean): void {
  for (const id of p.battlefield) {
    const o = obj(s, id);
    const abilities = o.def.activated;
    if (!abilities) continue;
    abilities.forEach((a, idx) => {
      if (a.tap && (o.tapped || (o.def.type === 'creature' && o.summoningSick))) return;
      if ((a.sorcery || a.loyalty !== undefined) && !sorceryOk) return;
      if (a.loyalty !== undefined && (o.loyaltyUsed || o.loyalty + a.loyalty < 0)) return;
      if (a.mana && !findPayment(s, p.id, a.mana, id)) return;
      if (a.target) {
        for (const t of enumTargets(s, a.target, p.id)) out.push({ type: 'Activate', id, ability: idx, target: t });
      } else {
        out.push({ type: 'Activate', id, ability: idx });
      }
    });
  }
}

export function legalActions(s: GameState): Action[] {
  if (s.status !== 'playing') return [];
  const p = player(s, s.decider);
  const out: Action[] = [];

  if (s.stack.length > 0) {
    out.push({ type: 'PassPriority' });
    addSpells(s, p, out, false);
    addActivations(s, p, out, false);
    return out;
  }

  switch (s.step) {
    case 'main1':
    case 'main2': {
      if (p.landsPlayed < 1) {
        for (const id of p.hand) {
          if (obj(s, id).def.type === 'land') out.push({ type: 'PlayLand', id });
        }
      }
      addSpells(s, p, out, true);
      addActivations(s, p, out, true);
      out.push({ type: 'PassMain' });
      break;
    }
    case 'attackers': {
      const already = new Set((s.combat?.attackers ?? []).map((a) => a.id));
      const targets = s.players.filter((q) => !q.eliminated && q.id !== p.id);
      for (const id of p.battlefield) {
        const o = obj(s, id);
        if (o.def.type !== 'creature' || o.tapped || already.has(id)) continue;
        if (o.summoningSick && !hasKeyword(o, 'haste')) continue;
        if (hasKeyword(o, 'defender') || o.noAttack) continue;
        for (const t of targets) out.push({ type: 'Attack', id, target: t.id });
      }
      out.push({ type: 'DoneAttacking' });
      break;
    }
    case 'blockers': {
      const combat = s.combat;
      if (!combat) break;
      const attackers = combat.attackers.filter((a) => a.target === p.id);
      const busy = new Set(combat.blocks.map((b) => b.blocker));
      for (const id of p.battlefield) {
        const o = obj(s, id);
        if (o.def.type !== 'creature' || o.tapped || busy.has(id) || o.noBlock) continue;
        for (const a of attackers) {
          const atk = obj(s, a.id);
          if (hasKeyword(atk, 'flying') && !hasKeyword(o, 'flying') && !hasKeyword(o, 'reach')) continue;
          out.push({ type: 'Block', blocker: id, attacker: a.id });
        }
      }
      out.push({ type: 'DoneBlocking' });
      break;
    }
  }
  return out;
}

export function sameAction(a: Action, b: Action): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// ---------------------------------------------------------------------------
// Applying actions
// ---------------------------------------------------------------------------

export function applyAction(
  state: GameState,
  action: Action,
  opts: { validate?: boolean } = {},
): GameState {
  if (state.status !== 'playing') throw new Error('Game is over');
  if (opts.validate !== false && !legalActions(state).some((a) => sameAction(a, action))) {
    throw new Error(`Illegal action: ${JSON.stringify(action)}`);
  }
  const s = cloneState(state);
  const p = player(s, s.decider);

  switch (action.type) {
    case 'PlayLand': {
      move(s, action.id, 'hand', 'battlefield');
      p.landsPlayed++;
      log(s, `plays ${obj(s, action.id).def.name}`);
      break;
    }
    case 'Cast': {
      const o = obj(s, action.id);
      const pay = findPayment(s, p.id, castCost(s, o, action.x ?? 0));
      if (!pay) throw new Error('Cannot pay');
      tapForMana(s, pay);
      const zone: ZoneName = p.command.includes(o.id) ? 'command' : 'hand';
      removeFrom(p[zone], o.id);
      if (zone === 'command') o.castCount++;
      s.stack.push({
        id: s.nextItemId++,
        kind: 'spell',
        source: o.id,
        sourceName: o.def.name,
        controller: p.id,
        objectId: o.id,
        ability:
          action.mode !== undefined
            ? ((o.def.spell as Ability).modes as Ability[])[action.mode]!
            : (o.def.spell ?? { effects: [], target: o.def.attach }),
        target: action.target ?? null,
        x: action.x,
      });
      s.passes = 0;
      s.decider = p.id;
      log(s, `casts ${o.def.name}${action.x !== undefined ? ` with X=${action.x}` : ''}`);
      break;
    }
    case 'Activate': {
      const o = obj(s, action.id);
      const a = (o.def.activated as NonNullable<typeof o.def.activated>)[action.ability] as NonNullable<
        typeof o.def.activated
      >[number];
      if (a.mana) {
        const pay = findPayment(s, p.id, a.mana, o.id);
        if (!pay) throw new Error('Cannot pay');
        tapForMana(s, pay);
      }
      if (a.tap) o.tapped = true;
      if (a.loyalty !== undefined) {
        o.loyalty += a.loyalty;
        o.loyaltyUsed = true;
      }
      if (a.sacrifice) move(s, o.id, 'battlefield', 'graveyard');
      s.stack.push({
        id: s.nextItemId++,
        kind: 'ability',
        source: o.id,
        sourceName: o.def.name,
        controller: p.id,
        ability: { target: a.target, effects: a.effects },
        target: action.target ?? null,
      });
      s.passes = 0;
      s.decider = p.id;
      log(s, `activates ${o.def.name}`);
      break;
    }
    case 'PassPriority': {
      s.passes++;
      if (s.passes >= aliveCount(s)) {
        resolveTop(s);
        s.passes = 0;
        s.decider = s.active;
      } else {
        s.decider = nextAlive(s, s.decider);
      }
      break;
    }
    case 'PassMain': {
      if (s.step === 'main1') {
        s.step = 'attackers';
        s.combat = { attackers: [], blocks: [], blocked: [], pendingDefenders: [] };
      } else {
        endTurn(s);
      }
      break;
    }
    case 'Attack': {
      const o = obj(s, action.id);
      if (!hasKeyword(o, 'vigilance')) o.tapped = true;
      (s.combat as NonNullable<typeof s.combat>).attackers.push({ id: action.id, target: action.target });
      break;
    }
    case 'DoneAttacking': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      const targets = new Set(combat.attackers.map((a) => a.target));
      const order: number[] = [];
      let idx = s.active;
      for (let i = 0; i < s.players.length; i++) {
        idx = (idx + 1) % s.players.length;
        if (targets.has(idx)) order.push(idx);
      }
      for (const a of combat.attackers) {
        const o = obj(s, a.id);
        for (const t of o.def.triggers ?? []) if (t.on === 'attacks') queueTrigger(s, o, o.owner, t);
      }
      if (order.length === 0) {
        s.combat = null;
        s.step = 'main2';
      } else {
        combat.pendingDefenders = order;
        s.step = 'blockers';
      }
      break;
    }
    case 'Block': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      combat.blocks.push({ blocker: action.blocker, attacker: action.attacker });
      if (!combat.blocked.includes(action.attacker)) combat.blocked.push(action.attacker);
      break;
    }
    case 'DoneBlocking': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      const defender = combat.pendingDefenders.shift();
      // Menace: a single blocker is not a legal block, so it is removed.
      for (const a of combat.attackers) {
        if (a.target !== defender || !hasKeyword(obj(s, a.id), 'menace')) continue;
        const blockers = combat.blocks.filter((b) => b.attacker === a.id);
        if (blockers.length === 1) {
          combat.blocks = combat.blocks.filter((b) => b.attacker !== a.id);
          combat.blocked = combat.blocked.filter((id) => id !== a.id);
        }
      }
      break;
    }
  }

  settle(s);
  return s;
}

// ---------------------------------------------------------------------------
// Stack resolution and effects
// ---------------------------------------------------------------------------

function resolveTop(s: GameState): void {
  const item = s.stack.pop() as StackItem;
  const spec = item.ability.target;
  const legal =
    !spec || (item.target !== null && enumTargets(s, spec, item.controller).some((t) => sameTarget(t, item.target as Target)));

  if (item.kind === 'spell') {
    const id = item.objectId as number;
    const o = obj(s, id);
    if (!legal) {
      log(s, `${item.sourceName} fizzles`);
      place(s, id, 'graveyard', 'stack');
    } else if (o.def.type === 'instant' || o.def.type === 'sorcery') {
      runAbility(s, item);
      place(s, id, 'graveyard', 'stack');
    } else {
      place(s, id, 'battlefield', 'stack');
      if (o.def.attach && item.target?.t === 'object') o.attachedTo = item.target.id;
      if (o.def.xCounters && item.x) o.counters += item.x;
    }
    return;
  }
  if (legal) runAbility(s, item);
}

/** Apply the chosen X to an effect (damage, draw, tokens, counters, pump...). */
function scaleX(e: Effect, x: number | undefined): Effect {
  if (!e.byX || !x) return e;
  const add = e.byX * x;
  if (e.k === 'pump') return { ...e, power: e.power + add, toughness: e.toughness + (e.toughness ? add : 0) };
  if ('n' in e) return { ...e, n: e.n + add };
  return e;
}

function selfOnField(s: GameState, item: StackItem): GameObject | null {
  const o = s.objects[item.source];
  if (o && player(s, o.owner).battlefield.includes(o.id)) return o;
  return null;
}

function loseLife(s: GameState, id: number, n: number): void {
  const p = player(s, id);
  if (!p.eliminated) p.life -= n;
}

function runAbility(s: GameState, item: StackItem): void {
  const me = player(s, item.controller);
  const tgt = item.target;
  const tObj = tgt && tgt.t === 'object' ? (s.objects[tgt.id] ?? null) : null;
  const tPlayer = tgt && tgt.t === 'player' ? player(s, tgt.id) : null;
  log(s, `${item.sourceName} resolves`);

  for (const raw of item.ability.effects as Effect[]) {
    const e = scaleX(raw, item.x);
    switch (e.k) {
      case 'damage': {
        if (tPlayer) loseLife(s, tPlayer.id, e.n);
        else if (tObj && tObj.def.type === 'planeswalker') tObj.loyalty -= e.n;
        else if (tObj) tObj.damage += e.n;
        break;
      }
      case 'attach': {
        const src = selfOnField(s, item);
        if (src && tObj && tObj.def.type === 'creature' && player(s, tObj.owner).battlefield.includes(tObj.id)) {
          src.attachedTo = tObj.id;
        }
        break;
      }
      case 'lose': {
        if (e.who === 'you') loseLife(s, me.id, e.n);
        else if (e.who === 'target' && tPlayer) loseLife(s, tPlayer.id, e.n);
        else if (e.who === 'eachOpp') {
          for (const q of s.players) if (q.id !== me.id) loseLife(s, q.id, e.n);
        }
        break;
      }
      case 'gain':
        if (!me.eliminated) me.life += e.n;
        break;
      case 'drain': {
        for (const q of s.players) {
          if (q.id !== me.id && !q.eliminated) {
            loseLife(s, q.id, e.n);
            me.life += e.n;
          }
        }
        break;
      }
      case 'draw': {
        const who = e.who === 'target' && tPlayer ? tPlayer : me;
        for (let i = 0; i < e.n; i++) draw(s, who);
        break;
      }
      case 'destroy': {
        if (tObj && tObj.def.type === 'creature' && !hasKeyword(tObj, 'indestructible')) {
          move(s, tObj.id, 'battlefield', 'graveyard');
        }
        break;
      }
      case 'exile': {
        if (tObj && tObj.def.type === 'creature') {
          if (e.lifeToController) {
            loseLife(s, tObj.owner, -Math.max(0, creatureStats(s, tObj)[0]));
          }
          move(s, tObj.id, 'battlefield', 'exile');
        }
        break;
      }
      case 'wrath': {
        // Simultaneous: every dying creature (and every other permanent) sees every death.
        const dying = battlefieldCreatures(s).filter((c) => !hasKeyword(c, 'indestructible'));
        for (const d of dying) {
          for (const t of d.def.triggers ?? []) {
            if (t.on === 'dies') queueTrigger(s, d, d.owner, t);
          }
          for (const p of s.players) {
            if (p.eliminated) continue;
            for (const id of p.battlefield) {
              const q = obj(s, id);
              for (const t of q.def.triggers ?? []) if (t.on === 'anyDies') queueTrigger(s, q, p.id, t);
            }
          }
        }
        for (const d of dying) {
          removeFrom(player(s, d.owner).battlefield, d.id);
          place(s, d.id, 'graveyard', 'battlefield', true);
        }
        break;
      }
      case 'ramp': {
        rampLands(s, me, e);
        break;
      }
      case 'treasure': {
        for (let i = 0; i < e.n; i++) {
          const def: CardDef = {
            id: 'token:Treasure',
            name: 'Treasure',
            type: 'artifact',
            cost: { generic: 0 },
            power: 0,
            toughness: 0,
            mana: { colors: [], any: true, amount: 1, sacrifice: true },
          };
          place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
        }
        break;
      }
      case 'scry': {
        scry(s, me, e.n);
        break;
      }
      case 'regrow': {
        if (tObj && player(s, tObj.owner).graveyard.includes(tObj.id)) move(s, tObj.id, 'graveyard', 'hand');
        break;
      }
      case 'token': {
        for (let i = 0; i < e.n; i++) {
          const def: CardDef = {
            id: `token:${e.name}`,
            name: e.name,
            type: 'creature',
            cost: { generic: 0 },
            power: e.power,
            toughness: e.toughness,
            keywords: e.keywords,
          };
          const t = newObject(s, def, me.id, true);
          place(s, t.id, 'battlefield', 'stack');
        }
        break;
      }
      case 'pump': {
        const o = tObj ?? selfOnField(s, item);
        if (o) {
          o.modPower += e.power;
          o.modToughness += e.toughness;
          if (e.keywords) o.tempKeywords = [...o.tempKeywords, ...e.keywords];
        }
        break;
      }
      case 'counters': {
        const o = tObj ?? selfOnField(s, item);
        if (o) o.counters += e.n;
        break;
      }
      case 'counter': {
        if (tgt && tgt.t === 'item') {
          const i = s.stack.findIndex((x) => x.id === tgt.id);
          if (i >= 0) {
            const [removed] = s.stack.splice(i, 1) as [StackItem];
            if (removed.kind === 'spell') place(s, removed.objectId as number, 'graveyard', 'stack');
          }
        }
        break;
      }
      case 'bounce': {
        if (tObj && tObj.def.type === 'creature') move(s, tObj.id, 'battlefield', 'hand');
        break;
      }
      case 'reanimate': {
        if (tObj && player(s, tObj.owner).graveyard.includes(tObj.id)) {
          move(s, tObj.id, 'graveyard', 'battlefield');
        }
        break;
      }
    }
  }
}

/** Keep or bottom each of the top n cards: keep lands while short on them, keep affordable spells. */
function scry(s: GameState, p: Player, n: number): void {
  const lands = [...p.hand, ...p.battlefield].filter((id) => obj(s, id).def.type === 'land').length;
  const looked = p.library.splice(Math.max(0, p.library.length - n), n); // top is the end
  const keep: number[] = [];
  const bottom: number[] = [];
  let landsSeen = lands;
  for (const id of looked.reverse()) {
    const d = obj(s, id).def;
    if (d.type === 'land') {
      if (landsSeen < 5) {
        keep.push(id);
        landsSeen++;
      } else bottom.push(id);
    } else {
      const mv = d.cost.generic + COLORS.reduce((k, c) => k + (d.cost[c] ?? 0), 0);
      if (mv <= landsSeen + 2) keep.push(id);
      else bottom.push(id);
    }
  }
  p.library.unshift(...bottom);
  p.library.push(...keep.reverse());
}

function rampLands(s: GameState, p: Player, e: Extract<Effect, { k: 'ramp' }>): void {
  const wanted = e.n + (e.toHand ?? 0);
  const fits = (o: GameObject) =>
    e.types ? o.def.type === 'land' && (o.def.landTypes?.some((t) => e.types?.includes(t)) ?? false) : !!o.def.basic;
  for (let i = 0; i < wanted; i++) {
    // Take the land of the colour the player has least of.
    const have: Record<string, number> = {};
    for (const id of p.battlefield) {
      const m = obj(s, id).def.mana;
      if (m) for (const c of m.colors) have[c] = (have[c] ?? 0) + 1;
    }
    let best = -1;
    let bestScore = Infinity;
    for (let k = p.library.length - 1; k >= 0; k--) {
      const o = obj(s, p.library[k] as number);
      if (!fits(o)) continue;
      const score = (have[o.def.mana?.colors[0] ?? 'C'] ?? 0) + (o.def.mana?.colors.length ? 0 : 5);
      if (score < bestScore) {
        bestScore = score;
        best = k;
      }
    }
    if (best < 0) break;
    const [id] = p.library.splice(best, 1) as [number];
    if (i < e.n) {
      p.battlefield.push(id);
      const o = obj(s, id);
      o.tapped = e.tapped || (o.def.entersTapped ?? false);
      o.summoningSick = true;
      fireOn(s, p.id, 'landfall', id);
    } else {
      p.hand.push(id);
    }
  }
  shuffleInPlace(p.library, () => rand(s));
}

// ---------------------------------------------------------------------------
// Combat damage
// ---------------------------------------------------------------------------

function resolveCombat(s: GameState): void {
  const combat = s.combat as NonNullable<typeof s.combat>;

  const dealsIn = (o: GameObject, first: boolean): boolean => {
    const fs = hasKeyword(o, 'firstStrike');
    const ds = hasKeyword(o, 'doubleStrike');
    return first ? fs || ds : !fs || ds;
  };

  const strike = (first: boolean): void => {
    const onField = (id: number) => player(s, obj(s, id).owner).battlefield.includes(id);
    const hits: { target: number; n: number; dt: boolean; source: GameObject }[] = [];
    const faces: { player: number; n: number; source: GameObject }[] = [];

    for (const atk of combat.attackers) {
      if (!onField(atk.id)) continue;
      const a = obj(s, atk.id);
      if (!dealsIn(a, first)) continue;
      const power = creatureStats(s, a)[0];
      if (power <= 0) continue;
      const dt = hasKeyword(a, 'deathtouch');
      const blockers = combat.blocks
        .filter((b) => b.attacker === atk.id && onField(b.blocker))
        .map((b) => obj(s, b.blocker));
      if (!combat.blocked.includes(atk.id)) {
        faces.push({ player: atk.target, n: power, source: a });
        continue;
      }
      const trample = hasKeyword(a, 'trample');
      let remaining = power;
      blockers.forEach((b, i) => {
        const lethal = dt ? 1 : Math.max(0, creatureStats(s, b)[1] - b.damage);
        const last = i === blockers.length - 1;
        const assign = last && !trample ? remaining : Math.min(remaining, lethal);
        if (assign > 0) hits.push({ target: b.id, n: assign, dt, source: a });
        remaining -= assign;
      });
      if (trample && remaining > 0) faces.push({ player: atk.target, n: remaining, source: a });
    }

    for (const b of combat.blocks) {
      if (!onField(b.blocker) || !onField(b.attacker)) continue;
      const blocker = obj(s, b.blocker);
      if (!dealsIn(blocker, first)) continue;
      const power = creatureStats(s, blocker)[0];
      if (power > 0) hits.push({ target: b.attacker, n: power, dt: hasKeyword(blocker, 'deathtouch'), source: blocker });
    }

    for (const h of hits) {
      const t = obj(s, h.target);
      t.damage += h.n;
      if (h.dt) t.deathtouched = true;
      if (hasKeyword(h.source, 'lifelink')) player(s, h.source.owner).life += h.n;
    }
    for (const f of faces) {
      const pl = player(s, f.player);
      pl.life -= f.n;
      if (f.source.isCommander) {
        pl.commanderDamage[f.source.id] = (pl.commanderDamage[f.source.id] ?? 0) + f.n;
      }
      if (hasKeyword(f.source, 'lifelink')) player(s, f.source.owner).life += f.n;
      log(s, `P${pl.id} takes ${f.n} (life ${pl.life})`);
    }
  };

  const anyFirst = [...combat.attackers.map((a) => a.id), ...combat.blocks.map((b) => b.blocker)].some(
    (id) => s.objects[id] && dealsIn(obj(s, id), true),
  );
  if (anyFirst) {
    strike(true);
    sba(s);
  }
  strike(false);
}

// ---------------------------------------------------------------------------
// State-based actions, elimination, and settling
// ---------------------------------------------------------------------------

function eliminate(s: GameState, p: Player): void {
  for (const zone of ['library', 'hand', 'battlefield', 'graveyard', 'command'] as const) {
    for (const id of p[zone]) {
      const o = obj(s, id);
      if (o.isToken) delete s.objects[id];
      else {
        o.tapped = false;
        o.damage = 0;
        o.summoningSick = false;
        o.counters = 0;
        o.loyalty = 0;
        o.attachedTo = undefined;
        p.exile.push(id);
      }
    }
    p[zone] = [];
  }
  // Spells and abilities the player controlled leave the stack.
  s.stack = s.stack.filter((i) => {
    if (i.controller !== p.id) return true;
    if (i.kind === 'spell') p.exile.push(i.objectId as number);
    return false;
  });
  s.pending = s.pending.filter((t) => t.controller !== p.id);
  p.eliminated = true;
  log(s, `P${p.id} is eliminated`);
}

/** Re-derive what attached Auras and Equipment give to their creatures. */
function recomputeGrants(s: GameState): void {
  for (const p of s.players) {
    for (const id of p.battlefield) {
      const o = obj(s, id);
      if (o.grantP || o.grantT || o.grantKw || o.noAttack || o.noBlock) {
        o.grantP = o.grantT = 0;
        o.grantKw = undefined;
        o.noAttack = o.noBlock = false;
      }
    }
  }
  for (const p of s.players) {
    for (const id of p.battlefield) {
      const a = obj(s, id);
      const g = a.def.grants;
      if (a.attachedTo === undefined || !g) continue;
      const host = s.objects[a.attachedTo];
      if (!host) continue;
      host.grantP = (host.grantP ?? 0) + (g.power ?? 0);
      host.grantT = (host.grantT ?? 0) + (g.toughness ?? 0);
      if (g.keywords) host.grantKw = [...(host.grantKw ?? []), ...g.keywords];
      if (g.cantAttack) host.noAttack = true;
      if (g.cantBlock) host.noBlock = true;
    }
  }
}

function sba(s: GameState): void {
  for (let guard = 0; guard < 50; guard++) {
    let changed = false;
    // Auras fall off (and die) or Equipment unattaches when its creature is gone; planeswalkers at 0 loyalty die.
    for (const p of s.players) {
      for (const id of [...p.battlefield]) {
        const o = obj(s, id);
        if (o.attachedTo !== undefined) {
          const host = s.objects[o.attachedTo];
          const ok = !!host && host.def.type === 'creature' && player(s, host.owner).battlefield.includes(host.id);
          if (!ok) {
            if (o.def.attach) {
              move(s, id, 'battlefield', 'graveyard');
              changed = true;
              continue;
            }
            o.attachedTo = undefined;
          }
        }
        if (o.def.type === 'planeswalker' && o.loyalty <= 0) {
          move(s, id, 'battlefield', 'graveyard');
          changed = true;
        }
      }
    }
    recomputeGrants(s);
    for (const p of s.players) {
      for (const id of [...p.battlefield]) {
        const o = obj(s, id);
        if (o.def.type !== 'creature') continue;
        const t = creatureStats(s, o)[1];
        if (t <= 0 || (!hasKeyword(o, 'indestructible') && (o.damage >= t || (o.deathtouched && o.damage > 0)))) {
          move(s, id, 'battlefield', 'graveyard');
          changed = true;
        }
      }
    }
    for (const p of s.players) {
      if (p.eliminated) continue;
      const cmdLethal = Object.values(p.commanderDamage).some((d) => d >= COMMANDER_LETHAL);
      if (p.life <= 0 || p.drewFromEmpty || cmdLethal) {
        eliminate(s, p);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const alive = (id: number) => !player(s, id).eliminated;
  const onField = (id: number) => {
    const o = s.objects[id];
    return !!o && player(s, o.owner).battlefield.includes(id);
  };
  if (s.combat) {
    s.combat.attackers = s.combat.attackers.filter((a) => onField(a.id) && alive(a.target));
    const attackerIds = new Set(s.combat.attackers.map((a) => a.id));
    s.combat.blocks = s.combat.blocks.filter((b) => onField(b.blocker) && attackerIds.has(b.attacker));
    s.combat.blocked = s.combat.blocked.filter((id) => attackerIds.has(id));
    s.combat.pendingDefenders = s.combat.pendingDefenders.filter(alive);
  }

  const living = s.players.filter((p) => !p.eliminated);
  if (living.length <= 1 && s.status === 'playing') {
    s.status = living.length === 1 ? 'won' : 'draw';
    s.winner = living.length === 1 ? (living[0] as Player).id : null;
  }
}

function flushPending(s: GameState): void {
  const n = s.players.length;
  const order = (t: PendingTrigger) => (t.controller - s.active + n) % n;
  // Active player's triggers go on the stack first, so they resolve last (APNAP).
  const sorted = s.pending.map((t, i) => ({ t, i })).sort((a, b) => order(a.t) - order(b.t) || a.i - b.i);
  s.pending = [];
  let pushed = false;
  for (const { t } of sorted) {
    if (player(s, t.controller).eliminated) continue;
    let target: Target | null = t.preTarget ?? null;
    if (t.ability.target && !target) {
      target = autoTarget(s, t.ability, t.controller);
      if (!target) continue; // no legal target: the trigger is removed
    }
    s.stack.push({
      id: s.nextItemId++,
      kind: 'trigger',
      source: t.source,
      sourceName: t.sourceName,
      controller: t.controller,
      ability: t.ability,
      target,
    });
    pushed = true;
  }
  if (pushed) {
    s.passes = 0;
    s.decider = s.active;
  }
}

/** Apply state-based actions, put triggers on the stack and advance automatic steps until stable. */
function settle(s: GameState): void {
  for (let i = 0; i < 200; i++) {
    sba(s);
    if (s.status !== 'playing') return;
    if (s.pending.length > 0) {
      flushPending(s);
      continue;
    }
    if (s.stack.length === 0) {
      const combat = s.combat;
      if (s.step === 'blockers' && combat && combat.pendingDefenders.length === 0) {
        resolveCombat(s);
        sba(s);
        s.combat = null;
        s.step = 'main2';
        continue;
      }
      if (player(s, s.active).eliminated) {
        endTurn(s);
        continue;
      }
    }
    break;
  }
  if (s.stack.length === 0) s.decider = normalDecider(s);
  else if (player(s, s.decider).eliminated) s.decider = nextAlive(s, s.decider);
  if (s.stack.length === 0 && s.status === 'playing' && player(s, s.decider).eliminated) {
    s.decider = nextAlive(s, s.decider);
  }
}
