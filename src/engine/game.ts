import { CREATURE_TYPES } from './creatureTypes';
import { rngNext, shuffleInPlace } from './rng';
import {
  type LastKnown,
  COLORS,
  type Ability,
  type Action,
  type Combat,
  type Activated,
  type CardDef,
  type CardFilter,
  type PoolTag,
  type CopyMods,
  type CounterKind,
  type Color,
  type Cost,
  type Count,
  type Effect,
  type FreeCast,
  type GameConfig,
  type GameObject,
  type GameState,
  type Keyword,
  type ManaSource,
  type PendingDiscard,
  type PendingSacrifice,
  type PendingTap,
  type PendingPick,
  type PendingSearch,
  type PendingScry,
  type PendingUpTo,
  type UpToGoal,
  type PickKind,
  type PendingTrigger,
  type RuleTrigger,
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
  // Phased out: treated as though it doesn't exist, so nothing can touch it.
  if (o.phasedUntil !== undefined && (k === 'indestructible' || k === 'shroud')) return true;
  if (o.lostKw?.includes(k)) return false;
  if (o.monstrous && !o.blank && o.def.monstrousKeywords?.includes(k)) return true;
  return (!o.blank && (o.def.keywords?.includes(k) ?? false)) || o.tempKeywords.includes(k) || (o.grantKw?.includes(k) ?? false) || (o.gained?.includes(k) ?? false) || (o.counterKeywords?.includes(k) ?? false);
}

const subtypeCache = new WeakMap<CardDef, string[]>();
const changelingCache = new WeakMap<CardDef, string[]>();

/** The subtypes printed in the type line: the words after the dash. */
export function printedSubtypes(def: CardDef): string[] {
  let r = subtypeCache.get(def);
  if (!r) {
    const tl = def.typeLine ?? '';
    const i = tl.indexOf('—');
    r = i >= 0 ? tl.slice(i + 1).trim().split(/\s+/) : [];
    subtypeCache.set(def, r);
  }
  return r;
}

/** Creature types, land types and the like. Changeling: every creature type as well. */
export function subtypesOf(def: CardDef): string[] {
  const printed = printedSubtypes(def);
  if (!def.keywords?.includes('changeling')) return printed;
  let r = changelingCache.get(def);
  if (!r) {
    r = [...new Set([...printed, ...CREATURE_TYPES])];
    changelingCache.set(def, r);
  }
  return r;
}

/** A creature right now: Vehicles only count while crewed. */
export function isCreature(o: GameObject): boolean {
  if (o.animated) return true;
  if (o.dormant) return false;
  if (o.def.station) return o.def.type === 'creature' && ((o.charge ?? 0) >= o.def.station.at || o.crewed);
  return o.def.type === 'creature' && (!o.def.vehicle || o.crewed);
}

export function isArtifact(def: CardDef): boolean {
  return def.type === 'artifact' || /\bArtifact\b/.test(def.typeLine ?? '');
}

export function colorsOf(def: CardDef): Color[] {
  if (def.colors) return def.colors;
  if (def.type === 'land') return [];
  return COLORS.filter((c) => (def.cost[c] ?? 0) > 0 || !!def.cost.hybrid?.some((h) => h.includes(c)));
}

/** Creature types and other subtypes, including ones an Aura grants. */
const countLands = (s: GameState, p: Player): number => p.battlefield.filter((id) => obj(s, id).def.type === 'land').length;

const isIsland = (d: CardDef): boolean => d.type === 'land' && (d.landTypes?.includes('Island') ?? false);

function subs(o: GameObject): string[] {
  let base = subtypesOf(o.def);
  // Metallic Mimic, Titan of Littjara: the chosen creature type in addition to its own.
  if (o.def.chosenIsType && o.chosen && !base.includes(o.chosen)) base = base.concat(o.chosen);
  // Every creature type until end of turn (Mutavault), when it isn't printed.
  if (!o.def.keywords?.includes('changeling') && o.tempKeywords.includes('changeling')) base = [...new Set([...base, ...CREATURE_TYPES])];
  if (o.grantTypes) base = base.concat(o.grantTypes);
  if (o.tmpTypes) base = base.concat(o.tmpTypes);
  if (o.enterTypes) base = base.concat(o.enterTypes);
  return base;
}

/** An activated mana ability (605.1a): no target, no loyalty, and mana is all it makes. */
export const isManaAbility = (a: Activated): boolean =>
  !a.target && a.loyalty === undefined && a.effects.length > 0 && a.effects.every((e) => e.k === 'addPool' || e.k === 'poolAny' || e.k === 'addPoolAny');

/** Its colours now: a land that became a creature "of a colour" until end of turn has that one instead (613.1e). */
export function colorsNow(o: GameObject): Color[] {
  return o.animated && o.animColors ? o.animColors : colorsOf(o.def);
}

/** Does this object match the filter? (Power and toughness use current values.) */
/** A mana cost with {X} in it (not "pay X life", nor an X that counts kicks, squad or replicate). */
export const hasX = (d: CardDef): boolean => !!d.xCost && !d.xLife && !d.paidTimes && !d.kickX;

/** Base power: printed, or set by an effect or by the card's own count (613.4b), before counters and "gets +N/+N". */
const basePower = (o: GameObject): number => o.baseP ?? (o.tmpBase ? o.tmpBase[0] : o.def.power);

/** Engine keywords that stand for a rule about an object ("can't be blocked this turn"), not for an ability it has. */
const NOT_ABILITIES = new Set<Keyword>(['unblockable', 'cantAttack', 'cantBlock', 'mustAttack']);

/** No rules text at all and nothing that gives it an ability: vanilla creatures, plain tokens, face-down creatures (Ruxa). */
export function noAbilities(o: GameObject): boolean {
  const given = [...o.tempKeywords, ...(o.grantKw ?? []), ...(o.gained ?? []), ...(o.counterKeywords ?? [])].some((k) => !NOT_ABILITIES.has(k));
  if (given || o.tempTriggers?.length || o.grantMana) return false;
  const d = o.def;
  if (o.blank || o.faceDown || d.id === 'manifest' || d.id === 'face-down-copy') return true;
  return !(d.text ?? '').trim() && !d.keywords?.length && !d.triggers?.length && !d.activated?.length && !d.mana && !d.ward && !d.protection?.length && !d.toxic && !d.cantBlock && !d.dynamicPT && !d.anthem;
}

export function matches(s: GameState, o: GameObject, f?: CardFilter, src?: GameObject): boolean {
  if (!f) return true;
  const d = o.def;
  if (f.hasX && !hasX(d)) return false;
  if (f.devoid && !d.devoid) return false;
  if (f.maxBaseEither !== undefined && Math.min(basePower(o), o.tmpBase?.[1] ?? o.fixedT ?? d.toughness) > f.maxBaseEither) return false;
  if (f.maxToughness !== undefined && creatureStats(s, o)[1] > f.maxToughness) return false;
  if (f.creatureNow !== undefined && isCreature(o) !== f.creatureNow) return false;
  if (f.noAbilities && !noAbilities(o)) return false;
  if (f.basePower !== undefined && basePower(o) !== f.basePower) return false;
  if (f.toxic && !(d.toxic && !o.blank)) return false;
  if (f.chosen) {
    const c = src?.chosen;
    if (!c) return false;
    if (f.chosen === 'type' ? !subs(o).includes(c) : !colorsNow(o).includes(c as Color)) return false;
  }
  if (f.notChosen && src?.chosen && subs(o).includes(src.chosen)) return false;
  if (f.controller !== undefined && o.owner !== f.controller) return false;
  if (f.notYours && src && o.owner === src.owner) return false;
  if (f.yours && src && o.owner !== src.owner) return false;
  if (f.notSelf && src && o.id === src.id) return false;
  if (f.notColor && colorsNow(o).includes(f.notColor)) return false;
  if (f.maxPower !== undefined && (player(s, o.owner).battlefield.includes(o.id) ? creatureStats(s, o)[0] : o.def.power) > f.maxPower) return false;
  if (f.or && !f.or.some((g) => matches(s, o, g, src))) return false;
  if (f.type && d.type !== f.type) return false;
  if (f.typeAny && !f.typeAny.includes(d.type)) return false;
  if (f.notType && d.type === f.notType) return false;
  if (f.subtype && !subs(o).includes(f.subtype)) return false;
  if (f.notSubtype && subs(o).includes(f.notSubtype)) return false;
  if (f.color && !colorsNow(o).includes(f.color)) return false;
  if (f.artifact && !isArtifact(d)) return false;
  if (f.artifactOrEnchantment && !(isArtifact(d) || d.type === 'enchantment' || /\bEnchantment\b/.test(d.typeLine ?? ''))) return false;
  if (f.nonartifact && isArtifact(d)) return false;
  if (f.colorless && colorsNow(o).length > 0) return false;
  if (f.colored && colorsNow(o).length === 0) return false;
  if (f.nonbasic && (d.type !== 'land' || d.basic)) return false;
  if (f.subtypeAny && !f.subtypeAny.some((t) => subs(o).includes(t))) return false;
  if (f.commander && !o.isCommander) return false;
  if (f.minMv !== undefined && manaValue(d.cost) < f.minMv) return false;
  if (f.nontoken && o.isToken) return false;
  if (f.legendary && !d.legendary) return false;
  if (f.nonlegendary && d.legendary) return false;
  if (f.historic && !(d.legendary || isArtifact(d) || subtypesOf(d).includes('Saga'))) return false;
  if (f.attacking && !s.combat?.attackers.some((a) => a.id === o.id)) return false;
  if (f.equipped && !attachmentsOf(s, o).some((a) => isEquipment(a.def))) return false;
  // Modified (700.9): any counter, any Equipment, or an Aura its controller controls.
  if (f.modified && !(hasAnyCounter(o) || attachmentsOf(s, o).some((a) => a.owner === o.owner || isEquipment(a.def)))) return false;
  if (f.token && !o.isToken) return false;
  if (f.counters === 'plus' && !(o.counters > 0)) return false;
  if (f.counters === 'minus' && !((o.minus ?? 0) > 0)) return false;
  if (f.notId === o.id) return false;
  if (f.counters === 'any' && !hasAnyCounter(o)) return false;
  if (f.counters === 'none' && hasAnyCounter(o)) return false;
  if (f.inCombat && !s.combat?.attackers.some((a) => a.id === o.id) && !s.combat?.blocks.some((b) => b.blocker === o.id)) return false;
  if (f.enteredThisTurn && o.enteredTurn !== s.turn) return false;
  if (f.keyword && !hasKeyword(o, f.keyword)) return false;
  if (f.notKeyword && hasKeyword(o, f.notKeyword)) return false;
  if (f.tapped !== undefined && o.tapped !== f.tapped) return false;
  if (f.maxMv !== undefined && manaValue(d.cost) > f.maxMv) return false;
  if (f.diedThisTurn && !((q) => q.diedIds?.turn === s.turn && q.diedIds.ids.includes(o.id))(player(s, o.realOwner ?? o.owner))) return false;
  if (f.mvToCounters !== undefined && manaValue(d.cost) > countersAmong(s, f.mvToCounters)) return false;
  if (f.minPower !== undefined || f.minToughness !== undefined) {
    const [p, t] = creatureStats(s, o);
    if (f.minPower !== undefined && p < f.minPower) return false;
    if (f.minToughness !== undefined && t < f.minToughness) return false;
  }
  return true;
}

/** Whether a permanent has any kind of counter on it. */
export function hasAnyCounter(o: GameObject): boolean {
  return o.counters > 0 || (o.minus ?? 0) > 0 || o.stun > 0 || o.loyalty > 0 || (o.cell ?? 0) > 0 || (o.lore ?? 0) > 0 || (o.shield ?? 0) > 0 || (o.charge ?? 0) > 0 || !!o.counterKeywords?.length;
}

/** A destroy effect fails: indestructible, or a shield counter is removed instead. */
function savedFromDestroy(o: GameObject): boolean {
  if (hasKeyword(o, 'indestructible')) return true;
  if ((o.shield ?? 0) > 0) {
    o.shield = (o.shield as number) - 1;
    return true;
  }
  return false;
}

/** Remove one counter of any kind from a permanent, as a cost: stun first, then +1/+1 and the like, shield, loyalty, lore. */
function removeOneCounter(o: GameObject): CounterKind | undefined {
  return takeCounter(o, 'cost');
}

/** How many counters of a kind a permanent has. */
/** Every counter on it, of all kinds. */
function totalCounters(o: GameObject): number {
  return o.counters + (o.minus ?? 0) + o.stun + o.loyalty + (o.cell ?? 0) + (o.lore ?? 0) + (o.shield ?? 0) + (o.charge ?? 0) + (o.counterKeywords?.length ?? 0);
}

/** Counters of every kind among the permanents a player controls. */
const countersAmong = (s: GameState, seat: number): number => player(s, seat).battlefield.reduce((n, id) => n + totalCounters(obj(s, id)), 0);


function countKind(o: GameObject, k: CounterKind): number {
  return k === 'plus' ? o.counters : k === 'minus' ? (o.minus ?? 0) : k === 'stun' ? o.stun : k === 'cell' ? (o.cell ?? 0) : k === 'shield' ? (o.shield ?? 0) : k === 'loyalty' ? o.loyalty : k === 'charge' ? (o.charge ?? 0) : (o.lore ?? 0);
}

/**
 * Remove one counter and say which kind. 'cost': stun first (cheapest to lose); 'good': a counter worth moving to
 * your own permanent (+1/+1 first); 'bad': a counter worth moving to an opponent's (stun first, then as 'good').
 */
function takeCounter(o: GameObject, prefer: 'cost' | 'good' | 'bad'): CounterKind | undefined {
  const order: CounterKind[] = prefer === 'cost' ? ['minus', 'stun', 'plus', 'charge', 'cell', 'shield', 'loyalty', 'lore'] : prefer === 'good' ? ['plus', 'charge', 'shield', 'loyalty', 'cell', 'lore', 'stun', 'minus'] : ['minus', 'stun', 'plus', 'charge', 'shield', 'loyalty', 'cell', 'lore'];
  const k = order.find((x) => countKind(o, x) > 0);
  if (!k) return undefined;
  dropCounter(o, k);
  return k;
}

/** Take one counter of this kind off a permanent. */
function dropCounter(o: GameObject, k: CounterKind): void {
  if (k === 'plus') o.counters--;
  else if (k === 'minus') o.minus = (o.minus as number) - 1 || undefined;
  else if (k === 'stun') o.stun--;
  else if (k === 'cell') o.cell = (o.cell as number) - 1;
  else if (k === 'shield') o.shield = (o.shield as number) - 1;
  else if (k === 'loyalty') o.loyalty--;
  else if (k === 'charge') o.charge = (o.charge as number) - 1;
  else o.lore = (o.lore as number) - 1;
}

/** Put one counter of this kind on a permanent. */
function giveCounter(s: GameState, o: GameObject, k: CounterKind, by: number): void {
  if (k === 'plus') addCounters(s, o, 1, by);
  else if (k === 'minus') addMinus(s, o, 1, by);
  else if (k === 'stun') o.stun++;
  else if (k === 'cell') o.cell = (o.cell ?? 0) + 1;
  else if (k === 'shield') o.shield = (o.shield ?? 0) + 1;
  else if (k === 'loyalty') o.loyalty++;
  else if (k === 'charge') addCharge(s, o, 1);
  else o.lore = (o.lore ?? 0) + 1;
}

const COUNTER_KINDS: CounterKind[] = ['plus', 'minus', 'charge', 'loyalty', 'shield', 'cell', 'lore', 'stun'];

/** Converge: the cost with as much of its generic part as possible paid by further colours, and the number of colours that makes. */
function convergeCost(s: GameState, p: Player, o: GameObject, cost: Cost): { cost: Cost; n: number } {
  const own = COLORS.filter((c) => (cost[c] ?? 0) > 0);
  const more = COLORS.filter((c) => !own.includes(c));
  let best = { cost, n: own.length };
  // Mana already tapped by hand that covers the spell is what gets spent: that is how a player pays with fewer colours.
  const pool = poolSources(s, p, o);
  const byHand = !!payFrom(pool, cost);
  for (let mask = 1; mask < 1 << more.length; mask++) {
    const add = more.filter((_, i) => mask & (1 << i));
    if (add.length > cost.generic || own.length + add.length <= best.n) continue;
    const c: Cost = { ...cost, generic: cost.generic - add.length };
    for (const x of add) c[x] = 1;
    if (byHand ? payFrom(pool, c) : findPayment(s, p.id, c, undefined, o.def.improvise, o)) best = { cost: c, n: own.length + add.length };
  }
  return best;
}

/** The kinds of counter on a permanent. */
function kindsOn(o: GameObject): CounterKind[] {
  return COUNTER_KINDS.filter((k) => countKind(o, k) > 0);
}

function kindName(o: GameObject, k: CounterKind): string {
  return `${k === 'plus' ? (o.def.saga && o.def.type !== 'creature' ? 'lore' : '+1/+1') : k === 'minus' ? '-1/-1' : k === 'charge' ? (counterKind(o.baseDef ?? o.def) ?? 'charge') : k} counter`;
}

/** One more of a kind of counter for a permanent that already has it; a Saga's new chapter happens. */
function anotherCounter(s: GameState, o: GameObject, k: CounterKind, by: number, n = 1): void {
  if (o.def.saga && (k === 'lore' || (k === 'plus' && o.def.type !== 'creature'))) {
    for (let j = 0; j < n; j++) {
      setLore(o, loreOf(o) + 1);
      queueChapter(s, o);
    }
  } else if (k === 'plus') addCounters(s, o, n, by);
  else if (k === 'minus') addMinus(s, o, n, by);
  else if (k === 'charge') addCharge(s, o, n);
  else for (let j = 0; j < n; j++) giveCounter(s, o, k, by);
}

/** Proliferate `times`: each time, its player chooses any number of permanents with counters (the engine: every one it helps). */
function askProliferate(s: GameState, me: Player, sourceName: string, times: number, resume: PendingUpTo['resume']): boolean {
  const all = s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield.map((id) => obj(s, id))).filter((o) => hasAnyCounter(o));
  // Players with poison counters too: the engine adds to its opponents'.
  const sick = s.players.filter((q) => !q.eliminated && ((q.poison ?? 0) > 0 || (q.experience ?? 0) > 0));
  const seats = sick.map((q) => -(q.id + 1));
  if (!(all.length || seats.length) || times < 1) return false;
  const good = (o: GameObject) => (o.owner === me.id ? o.counters > 0 || o.loyalty > 0 || (o.charge ?? 0) > 0 || (o.shield ?? 0) > 0 || (o.cell ?? 0) > 0 : (o.stun > 0 || (o.minus ?? 0) > 0) && o.counters === 0 && o.loyalty === 0);
  const order = [...all.filter((o) => o.owner === me.id), ...all.filter((o) => o.owner !== me.id)];
  const best = [...order.filter(good).map((o) => o.id), ...sick.filter((q) => (q.id === me.id ? !q.poison : !!q.poison)).map((q) => -(q.id + 1))];
  for (let k = 0; k < times; k++) askCards(s, me.id, sourceName, 'proliferate', [...order.map((o) => o.id), ...seats], best, order.length + seats.length, k === times - 1 && resume ? { resume } : {});
  return true;
}

/** Remove `n` +1/+1 counters from among your creatures, one at a time, as a cost (Harry Kim). */
function askPlusCost(s: GameState, p: Player, sourceName: string, n: number): void {
  const with1 = p.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c) && c.counters > 0).sort((x, y) => y.counters - x.counters || x.id - y.id);
  if (!with1.length || n < 1) return;
  if (with1.length === 1) (with1[0] as GameObject).counters -= Math.min(n, (with1[0] as GameObject).counters);
  else askCards(s, p.id, sourceName, 'plusCost', with1.map((c) => c.id), [(with1[0] as GameObject).id], 1, { exact: true, n });
}

/**
 * The creatures (convoke) or artifacts (improvise) tapped to pay for a spell, when its caster has others that could be
 * tapped instead: `pips` is the coloured mana they pay. Call it before the payment is tapped.
 */
function helpersOf(s: GameState, p: Player, o: GameObject, cost: Cost, pay: Payment): { goal: 'convoke' | 'improvise'; pool: number[]; used: number[]; pips: Color[] } | null {
  const mine = p.battlefield.map((id) => obj(s, id)).filter((c) => !c.tapped && !c.def.mana && c.id !== o.id);
  const paid = new Set(pay);
  if (hasConvoke(s, p, o)) {
    const pool = mine.filter((c) => isCreature(c));
    const used = pool.filter((c) => paid.has(c.id));
    if (!used.length || pool.length <= used.length) return null;
    // What the other sources can't pay of the coloured mana falls to the creatures.
    const srcs = [...poolSources(s, p, o), ...manaSources(s, p.id, undefined, o)].filter((x) => paid.has(x.id) && !x.filter);
    const deal = (k: number, left: Cost, pips: Color[]): Color[] | null => {
      if (k === used.length) return payFrom(srcs, left) ? pips : null;
      if (left.generic > 0) {
        const r = deal(k + 1, { ...left, generic: left.generic - 1 }, pips);
        if (r) return r;
      }
      for (const c of colorsNow(used[k] as GameObject)) {
        if (!left[c]) continue;
        const r = deal(k + 1, { ...left, [c]: (left[c] as number) - 1 }, [...pips, c]);
        if (r) return r;
      }
      return null;
    };
    const pips = deal(0, cost, []);
    return pips && { goal: 'convoke', pool: pool.map((c) => c.id), used: used.map((c) => c.id), pips };
  }
  const improvise = o.def.improvise || (!isArtifact(o.def) && p.battlefield.some((x) => obj(s, x).def.improviseOthers));
  if (!improvise) return null;
  const pool = mine.filter((c) => isArtifact(c.def));
  const used = pool.filter((c) => paid.has(c.id));
  return !used.length || pool.length <= used.length ? null : { goal: 'improvise', pool: pool.map((c) => c.id), used: used.map((c) => c.id), pips: [] };
}

/** Can these creatures pay the coloured pips, one each, with `free` more still to choose from `pool`? */
/** Do these cards stay within the ask's total mana value (Ao, the Dawn Sky)? */
export function budgetFits(s: GameState, a: PendingUpTo, ids: number[]): boolean {
  return a.budget === undefined || ids.reduce((n, id) => n + (s.objects[id] ? manaValue(obj(s, id).def.cost) : 0), 0) <= a.budget;
}

export function convokeFits(s: GameState, a: PendingUpTo, ids: number[]): boolean {
  const pips = a.pips ?? [];
  const spare = a.candidates.filter((id) => !ids.includes(id));
  const go = (k: number, taken: Set<number>, more: number): boolean => {
    if (k === pips.length) return true;
    const can = (id: number) => !taken.has(id) && colorsNow(obj(s, id)).includes(pips[k] as Color);
    return ids.some((id) => can(id) && go(k + 1, new Set([...taken, id]), more)) || (more > 0 && spare.some((id) => can(id) && go(k + 1, new Set([...taken, id]), more - 1)));
  };
  return go(0, new Set(), a.max - ids.length);
}

/** Delve: can the player stop after exiling this many cards, paying mana for the others? With `upTo`, any number between the two. */
export function delveFits(s: GameState, a: Pick<PendingUpTo, 'player' | 'max' | 'costFor'>, exiled: number, upTo = exiled): boolean {
  for (let k = upTo; k >= exiled; k--) {
    if (k >= a.max || findPayment(s, a.player, { generic: a.max - k }, undefined, undefined, a.costFor === undefined ? undefined : s.objects[a.costFor])) return true;
  }
  return false;
}

/** Permanents of yours a counter can be removed from, for a cost (fewest-needed first: stun counters, then the least valuable). */
function counterSources(s: GameState, p: Player, kind: 'nonland' | 'any' | 'oppCreature' | 'ownAll'): GameObject[] {
  if (kind === 'ownAll') {
    return p.battlefield.map((id) => obj(s, id)).filter((o) => hasAnyCounter(o)).sort((a, b) => b.counters - a.counters || a.id - b.id);
  }
  if (kind === 'oppCreature') {
    // Rikku's Steal: a creature an opponent controls, most +1/+1 counters first.
    return battlefieldCreatures(s)
      .filter((o) => o.owner !== p.id && hasAnyCounter(o) && !shielded(o, p.id))
      .sort((a, b) => b.counters - a.counters || a.id - b.id);
  }
  return p.battlefield
    .map((id) => obj(s, id))
    .filter((o) => hasAnyCounter(o) && (kind === 'any' || o.def.type !== 'land'))
    .sort((a, b) => b.stun - a.stun || Number(a.def.type === 'creature') - Number(b.def.type === 'creature') || a.counters - b.counters || a.id - b.id);
}

export function manaValue(c: Cost): number {
  return c.generic + (c.C ?? 0) + COLORS.reduce((n, k) => n + (c[k] ?? 0), 0) + (c.hybrid ?? []).reduce((n, h) => n + (h.includes('2') ? 2 : 1), 0);
}

function controlsCommander(s: GameState, playerId: number): boolean {
  return player(s, playerId).battlefield.some((id) => obj(s, id).isCommander);
}

/** Evaluate a counted value for `controller`. */
export function countOf(s: GameState, controller: number, c: Count): number {
  let n = countBase(s, controller, c);
  if (c.plus) n += countOf(s, controller, c.plus);
  return c.half ? Math.floor(n / 2) : n;
}

function countBase(s: GameState, controller: number, c: Count): number {
  const scope = c.scope ?? 'you';
  const seats = s.players.filter((p) => !p.eliminated && (scope === 'all' || (scope === 'you' ? p.id === controller : p.id !== controller)));
  switch (c.of) {
    case 'experience':
      return player(s, controller).experience ?? 0;
    case 'greatestMv':
      return Math.max(0, ...seats.flatMap((p) => p.battlefield.map((id) => manaValue(obj(s, id).def.cost))));
    case 'diedNontoken': {
      const d = player(s, controller).deaths;
      return d?.turn === s.turn ? d.n : 0;
    }
    case 'greatestArtifactMv': {
      let best = 0;
      for (const p of seats) for (const id of p.battlefield) if (isArtifact(obj(s, id).def)) best = Math.max(best, manaValue(obj(s, id).def.cost));
      return best;
    }
    case 'permanents': {
      let n = 0;
      for (const p of seats) for (const id of p.battlefield) if (matches(s, obj(s, id), c.filter)) n++;
      return n;
    }
    case 'hand':
      return seats.reduce((n, p) => n + p.hand.length, 0);
    case 'graveyard': {
      let n = 0;
      for (const p of seats) for (const id of p.graveyard) if (matches(s, obj(s, id), c.filter)) n++;
      return n;
    }
    case 'exile':
      return seats.reduce((n, p) => n + p.exile.filter((id) => !obj(s, id).faceDown && matches(s, obj(s, id), c.filter)).length, 0);
    case 'graveyardMv':
      return seats.reduce((n, p) => n + p.graveyard.filter((id) => matches(s, obj(s, id), c.filter)).reduce((v, id) => v + manaValue(obj(s, id).def.cost), 0), 0);
    case 'devotion': {
      let n = 0;
      for (const p of seats) for (const id of p.battlefield) n += obj(s, id).def.cost[c.color as Color] ?? 0;
      return n;
    }
    case 'greatestPower': {
      let best = 0;
      for (const p of seats) {
        for (const id of p.battlefield) {
          const o = obj(s, id);
          if (isCreature(o) && matches(s, o, c.filter)) best = Math.max(best, creatureStats(s, o)[0]);
        }
      }
      return best;
    }
    case 'differentPowers': {
      const powers = new Set<number>();
      for (const p of seats) for (const id of p.battlefield) if (isCreature(obj(s, id))) powers.add(creatureStats(s, obj(s, id))[0]);
      return powers.size;
    }
    case 'attackingYou':
      return s.combat ? s.combat.attackers.filter((a) => a.target === controller).length : 0;
    case 'oppMoreCards': {
      const mine = player(s, controller).hand.length;
      return s.players.filter((p) => !p.eliminated && p.id !== controller && p.hand.length > mine).length;
    }
    case 'opponents':
      return s.players.filter((p) => !p.eliminated && p.id !== controller).length;
    case 'totalPower': {
      let n = 0;
      for (const p of seats) for (const id of p.battlefield) if (isCreature(obj(s, id))) n += Math.max(0, creatureStats(s, obj(s, id))[0]);
      return n;
    }
    case 'colorsAmong': {
      const cs = new Set<Color>();
      for (const p of seats) for (const id of p.battlefield) for (const c of colorsNow(obj(s, id))) cs.add(c);
      return cs.size;
    }
    case 'spellsCast': {
      const p = player(s, controller);
      return p.spellsTurn?.turn === s.turn ? p.spellsTurn.n : 0;
    }
    case 'instantsCast':
    case 'greatestInstantMv': {
      const i = player(s, controller).instants;
      return i?.turn !== s.turn ? 0 : c.of === 'instantsCast' ? i.n : i.mv;
    }
    case 'namedLands':
      return new Set(player(s, controller).battlefield.map((id) => obj(s, id)).filter((o) => o.def.type === 'land').map((o) => o.def.name)).size;
    case 'greatestNoncreatureMv': {
      let best = 0;
      const me = player(s, controller);
      for (const id of me.battlefield) if (obj(s, id).def.type !== 'creature' && !isCreature(obj(s, id))) best = Math.max(best, manaValue(obj(s, id).def.cost));
      for (const id of me.graveyard) if (obj(s, id).def.type !== 'creature') best = Math.max(best, manaValue(obj(s, id).def.cost));
      return best;
    }
    case 'oppMoreCreatures': {
      const n = (q: Player) => q.battlefield.filter((id) => isCreature(obj(s, id))).length;
      const mine = n(player(s, controller));
      return s.players.filter((q) => !q.eliminated && q.id !== controller && n(q) > mine).length;
    }
    case 'opponentsAttacked': {
      const pc = player(s, controller);
      const seen = new Set(pc.attacked?.turn === s.turn ? (pc.attacked.opps ?? []) : []);
      for (const a of s.combat?.attackers ?? []) if (obj(s, a.id).owner === controller) seen.add(a.target);
      return seen.size;
    }
    case 'poolMana': {
      const p = player(s, controller);
      return Object.values(poolOf(s, p)).reduce((n, k) => n + (k ?? 0), 0) + poolTagged(s, p).length;
    }
    case 'life':
      return Math.max(0, player(s, controller).life);
    case 'lifeGained':
      return player(s, controller).lifeGainedThisTurn;
    case 'identity':
      return player(s, controller).identity.length;
    case 'attackers':
      return s.combat?.attackers.length ?? 0;
    case 'commanderMvHere':
      return Math.max(0, ...player(s, controller).battlefield.map((id) => obj(s, id)).filter((o) => o.isCommander).map((o) => manaValue(o.def.cost)));
    case 'commanderMv': {
      let best = 0;
      for (const key in s.objects) {
        const o = s.objects[key] as GameObject;
        if (o.isCommander && o.owner === controller) best = Math.max(best, manaValue(o.def.cost));
      }
      return best;
    }
  }
}

const isPrime = (n: number): boolean => n > 1 && !Array.from({ length: Math.floor(Math.sqrt(n)) - 1 }, (_, k) => k + 2).some((d) => n % d === 0);

function condOk(s: GameState, controller: number, c: NonNullable<Trigger['cond']>, src?: GameObject): boolean {
  const p = player(s, controller);
  if (c.totalPower !== undefined && countOf(s, controller, { of: 'totalPower' }) < c.totalPower) return false;
  if (c.kickedWith && !((src?.kicks ?? 0) & c.kickedWith)) return false;
  if (c.instantCast && p.instants?.turn !== s.turn) return false;
  if (c.landIn && p.landInTurn !== s.turn) return false;
  if (c.primeLands && !isPrime(p.battlefield.filter((id) => obj(s, id).def.type === 'land').length)) return false;
  if (c.noCharge && (src?.charge ?? 0) > 0) return false;
  if (c.plusOn && !((src?.counters ?? 0) > 0)) return false;
  if (c.attacked && p.attacked?.turn !== s.turn) return false;
  if (c.putCounter && p.counterTurn !== s.turn) return false;
  if (c.gyLeft && p.gyLeftTurn !== s.turn) return false;
  if (c.level !== undefined && (src?.level ?? 1) < c.level) return false;
  if (c.gyArtCreatures !== undefined && p.graveyard.filter((id) => obj(s, id).def.type === 'creature' || isArtifact(obj(s, id).def)).length < c.gyArtCreatures) return false;
  if (c.anyHandAtMost !== undefined && !s.players.some((q) => !q.eliminated && q.hand.length <= (c.anyHandAtMost as number))) return false;
  if (c.plains !== undefined && p.battlefield.filter((id) => obj(s, id).def.type === 'land' && subs(obj(s, id)).includes('Plains')).length < c.plains) return false;
  if (c.playerLost !== undefined && !s.players.some((q) => q.lostTurn?.turn === s.turn && q.lostTurn.n >= (c.playerLost as number))) return false;
  if (c.secondSpell && !(p.spellsTurn?.turn === s.turn && p.spellsTurn.n === 2)) return false;
  if (c.attackers !== undefined && (s.combat?.attackers.length ?? 0) < c.attackers) return false;
  if (c.attackerSubtype && !s.combat?.attackers.some((a) => subs(obj(s, a.id)).includes(c.attackerSubtype as string))) return false;
  if (c.attackerMatch && !s.combat?.attackers.some((a) => obj(s, a.id).owner === p.id && matches(s, obj(s, a.id), c.attackerMatch))) return false;
  if (c.attackersStep && (s.step !== 'attackers' || !s.combat || s.window === 'combat')) return false;
  if (c.thirdDraw && p.drawsThisTurn !== 3) return false;
  if (c.legendaryAttacker && !s.combat?.attackers.some((a) => obj(s, a.id).def.legendary)) return false;
  if (c.oppMoreLands) {
    const lands = (q: Player) => q.battlefield.filter((id) => obj(s, id).def.type === 'land').length;
    if (!s.players.some((q) => q.id !== p.id && !q.eliminated && lands(q) > lands(p))) return false;
  }
  if (c.noMonarch && s.players.some((q) => q.monarch && !q.eliminated)) return false;
  if (c.noncreatureCast && p.noncreatureCast?.turn !== s.turn) return false;
  if (c.charge !== undefined && (src?.charge ?? 0) < c.charge) return false;
  if (c.portalFour && (src?.portalIds ?? []).filter((id) => s.objects[id]?.def.type === 'creature' && player(s, obj(s, id).owner).exile.includes(id)).length < 4) return false;
  if (c.exactAttackers !== undefined && s.combat?.attackers.filter((a) => obj(s, a.id).owner === p.id).length !== c.exactAttackers) return false;
  if (c.artifactMv !== undefined && !p.battlefield.some((id) => isArtifact(obj(s, id).def) && manaValue(obj(s, id).def.cost) >= (c.artifactMv as number))) return false;
  if (c.commanderAttacks && !s.combat?.attackers.some((a) => obj(s, a.id).isCommander && obj(s, a.id).owner === p.id)) return false;
  if (c.attackersAtYou !== undefined && (s.combat?.attackers.filter((a) => a.target === p.id).length ?? 0) < c.attackersAtYou) return false;
  if (c.selfCountered && src?.counteredTurn !== s.turn) return false;
  if (c.noOtherSubtype && p.battlefield.some((id) => id !== src?.id && subs(obj(s, id)).includes(c.noOtherSubtype as string))) return false;
  if (c.greatestPower) {
    const power = (id: number) => creatureStats(s, obj(s, id))[0];
    const mine = Math.max(-Infinity, ...p.battlefield.filter((id) => isCreature(obj(s, id))).map(power));
    const all = Math.max(-Infinity, ...s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield.filter((id) => isCreature(obj(s, id))).map(power)));
    if (mine < all) return false;
  }
  if (c.commander && !p.battlefield.some((id) => obj(s, id).isCommander)) return false;
  if (c.gainedLife && p.lifeGainedThisTurn <= 0) return false;
  if (c.gainedAtLeast !== undefined && p.lifeGainedThisTurn < c.gainedAtLeast) return false;
  if (c.notToken && src?.isToken) return false;
  if (c.yourTurn && s.active !== controller) return false;
  if (c.artifactsAtLeast !== undefined && p.battlefield.filter((id) => isArtifact(obj(s, id).def)).length < c.artifactsAtLeast) return false;
  if (c.subtypeCount && p.battlefield.filter((id) => isCreature(obj(s, id)) && subs(obj(s, id)).includes((c.subtypeCount as { name: string }).name)).length < c.subtypeCount.n) return false;
  if (c.combatPower !== undefined) {
    const total = (s.combat?.attackers ?? []).reduce((n, a) => n + Math.max(0, creatureStats(s, obj(s, a.id))[0]), 0);
    if (total < c.combatPower) return false;
  }
  if (c.attackMostLife) {
    const atk = s.combat?.attackers.find((a) => a.id === src?.id);
    const defender = atk ? s.players[atk.target] : undefined;
    if (!defender || s.players.some((q) => !q.eliminated && q.life > defender.life)) return false;
  }
  if (c.chosen !== undefined && src?.chosen !== c.chosen) return false;
  if (c.monarch !== undefined && p.monarch !== c.monarch) return false;
  if (c.hasCreatureWithPower !== undefined) {
    const n = c.hasCreatureWithPower;
    if (!p.battlefield.some((id) => obj(s, id).def.type === 'creature' && creatureStats(s, obj(s, id))[0] >= n)) return false;
  }
  if (c.hasArtifact && !p.battlefield.some((id) => isArtifact(obj(s, id).def))) return false;
  if (c.secondDraw && p.drawsThisTurn !== 2) return false;
  if (c.firstGain && p.gainsThisTurn !== 1) return false;
  if (c.oppMoreLife && !s.players.some((q) => !q.eliminated && q.id !== controller && q.life > p.life)) return false;
  if (c.oppMoreCreatures) {
    const mine = p.battlefield.filter((id) => isCreature(obj(s, id))).length;
    if (!s.players.some((q) => !q.eliminated && q.id !== controller && q.battlefield.filter((id) => isCreature(obj(s, id))).length > mine)) return false;
  }
  if (c.lands !== undefined && p.battlefield.filter((id) => obj(s, id).def.type === 'land').length < c.lands) return false;
  if (c.gyCreatures !== undefined && p.graveyard.filter((id) => obj(s, id).def.type === 'creature').length < c.gyCreatures) return false;
  if (c.greatestArtifact) {
    let best = -1;
    let mine = -1;
    for (const q of s.players) {
      if (q.eliminated) continue;
      for (const id of q.battlefield) {
        const o = obj(s, id);
        if (!isArtifact(o.def)) continue;
        const v = manaValue(o.def.cost);
        best = Math.max(best, v);
        if (q.id === controller) mine = Math.max(mine, v);
      }
    }
    if (mine < 0 || mine < best) return false;
  }
  return true;
}

/** Current power and toughness including counters, until-end-of-turn effects, anthems and attachments. */
export function creatureStats(s: GameState, o: GameObject): [power: number, toughness: number] {
  let power = (o.tmpBase ? o.tmpBase[0] : o.def.power) + o.counters - (o.minus ?? 0) + o.modPower + (o.grantP ?? 0);
  let toughness = (o.tmpBase ? o.tmpBase[1] : (o.fixedT ?? o.def.toughness)) + o.counters - (o.minus ?? 0) + o.modToughness + (o.grantT ?? 0);
  if (o.def.lieutenant && !o.blank && player(s, o.owner).battlefield.some((id) => obj(s, id).isCommander)) {
    power += o.def.lieutenant.power;
    toughness += o.def.lieutenant.toughness;
  }
  // Switched after everything else has applied (613.4d).
  return o.switched ? [toughness, power] : [power, toughness];
}

/** Until end of turn, its base power and toughness are these; the timestamp orders it against Auras and Equipment (613.7). */
function setTmpBase(s: GameState, o: GameObject, pt: [number, number]): void {
  o.tmpBase = pt;
  o.tmpBaseAt = s.nextItemId++;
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
    objects[id] = { ...o, tempKeywords: o.tempKeywords.slice() };
  }
  // Copy empty lists too: a shared one would let an action on the copy change the original.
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
      damagedBy: p.damagedBy.slice(),
    })),
    objects,
    stack: s.stack.map((i) => ({ ...i, target: i.target && { ...i.target } })),
    pending: s.pending.map((t) => ({ ...t })),
    discards: s.discards.map((d) => ({ ...d })),
    modeAsks: s.modeAsks.slice(),
    sacrifices: s.sacrifices.map((d) => ({ ...d })),
    tapAsks: s.tapAsks.map((d) => ({ ...d })),
    pickAsks: s.pickAsks.map((d) => ({ ...d })),
    searchAsks: s.searchAsks.map((d) => ({ ...d, ...(d.found ? { found: d.found.slice() } : {}) })),
    scryAsks: s.scryAsks.map((d) => ({ ...d, top: d.top.slice(), bottom: d.bottom.slice() })),
    upToAsks: s.upToAsks.map((d) => ({ ...d, chosen: d.chosen.slice() })),
    mulligan: s.mulligan && { ...s.mulligan, seats: s.mulligan.seats.slice(), going: s.mulligan.going.slice() },
    targetAsks: s.targetAsks.slice(),
    combat: s.combat && {
      ...s.combat,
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
  for (const c of COLORS) if ((def.cost[c] ?? 0) > 0 || def.cost.hybrid?.some((h) => h.includes(c))) out.add(c);
  for (const c of def.mana?.colors ?? []) out.add(c);
  return COLORS.filter((c) => out.has(c));
}

// ---------------------------------------------------------------------------
// Zones, tokens and triggers
// ---------------------------------------------------------------------------

/** This player can't gain life: Archfiend of Despair, or Everlasting Torment (every player). */
const cantGain = (s: GameState, id: number): boolean => s.players.some((q) => !q.eliminated && q.battlefield.some((oid) => ((q.id !== id && obj(s, oid).def.oppsNoGain) || obj(s, oid).def.noGain) && !obj(s, oid).blank));

/** A permanent with this static ability is on the battlefield, whoever controls it. */
const inForce = (s: GameState, k: 'allWither' | 'noPrevent'): boolean => s.players.some((q) => !q.eliminated && q.battlefield.some((id) => obj(s, id).def[k] && !obj(s, id).blank));

/** -1/-1 counters can be put on this creature (Melira's kind of effect stops them, even as a cost). */
const canMinus = (s: GameState, o: GameObject): boolean => !(isCreature(o) && player(s, o.owner).battlefield.some((id) => obj(s, id).def.noMinusCounters && !obj(s, id).blank));

/** Put n -1/-1 counters on a permanent (122.1a). `by` is the player putting them: whoever controls it when the effect names nobody (122.6a). */
function addMinus(s: GameState, o: GameObject, n: number, by: number = o.owner, entering = false): void {
  if (n <= 0 || !canMinus(s, o)) return;
  if (!entering) for (const m of tokenMates) if (m.model === o.id && s.objects[m.twin]) addMinus(s, obj(s, m.twin), n, by);
  o.minus = (o.minus ?? 0) + n;
  if (!isCreature(o) || !player(s, o.owner).battlefield.includes(o.id)) return;
  player(s, by).counterTurn = s.turn;
  for (const q of s.players) {
    if (q.eliminated) continue;
    for (const id of q.battlefield) {
      const src = obj(s, id);
      for (const t of src.def.triggers ?? []) {
        if (t.on !== 'minusPut' || (t.byYou && by !== q.id)) continue;
        for (let k = 0; k < (t.perCounter ? n : 1); k++) queueTrigger(s, src, q.id, t, undefined, o.id);
      }
    }
  }
  // "One or more counters", of any kind.
  if (player(s, by).eliminated) return;
  fireOn(s, by, 'youCounterCreature', undefined, undefined, o, n, undefined, true);
  if (by !== o.owner) fireOn(s, by, 'youCounterOpp');
}

/** What N -1/-1 counters cost a creature's controller, roughly. */
function minusLoss(s: GameState, c: GameObject, n: number): number {
  const t = creatureStats(s, c)[1] - c.damage;
  if (t > n) return n * 3 - (c.def.activated?.some((a) => a.removeMinus) || c.def.mana?.unminus ? 6 : 0) + (creatureStats(s, c)[0] > 0 ? 1 : 0);
  // Always worse than a creature that lives: with Hapatra and Blowfly Infestation a dying token would only make the next one.
  return n * 3 + 2 + creatureValue(s, c) + (c.isToken ? 0 : 3) + (c.isCommander ? 10 : 0);
}

/** Creatures this player could put N -1/-1 counters on (701.68b), the engine's pick first: one that has little to lose. */
function blightable(s: GameState, p: Player, n: number): number[] {
  const loss = (c: GameObject) => minusLoss(s, c, n);
  return p.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c) && canMinus(s, c)).sort((a, b) => loss(a) - loss(b) || a.id - b.id).map((c) => c.id);
}

/** Blight N: the player chooses the creature. True when that is asked. */
function askBlight(s: GameState, p: Player, sourceName: string, n: number, extra: Partial<PendingUpTo> = {}): boolean {
  const pool = blightable(s, p, n);
  if (pool.length > 1) {
    askCards(s, p.id, sourceName, 'blight', pool, pool.slice(0, 1), 1, { exact: true, n, ...extra });
    return true;
  }
  if (pool.length) doBlight(s, p, obj(s, pool[0] as number), n, sourceName);
  return false;
}

function doBlight(s: GameState, p: Player, c: GameObject, n: number, sourceName: string): void {
  if (!onBattlefield(s, c)) return;
  log(s, `blights ${c.def.name} with ${n} -1/-1 counter${n === 1 ? '' : 's'} (${sourceName})`);
  addMinus(s, c, n, p.id);
}

/** Gain life: replacement bonuses apply and "whenever you gain life" triggers fire. */
function gainLife(s: GameState, id: number, n: number): void {
  const p = player(s, id);
  if (p.eliminated || n <= 0 || p.sealed || cantGain(s, id)) return;
  let bonus = 0;
  for (const oid of p.battlefield) bonus += obj(s, oid).def.lifeBonus ?? 0;
  for (const oid of p.battlefield) if (obj(s, oid).def.lifeDouble && !obj(s, oid).blank) bonus += n + bonus;
  p.life += n + bonus;
  p.gainsThisTurn++;
  p.lifeGainedThisTurn += n + bonus;
  fireOn(s, id, 'youGainLife', undefined, undefined, undefined, n + bonus);
}

/** Put n +1/+1 counters on a permanent. `by` is the player putting them (the permanent's controller by default). */
function addCounters(s: GameState, o: GameObject, n: number, by: number = o.owner, entering = false): void {
  if (n <= 0) return;
  // A token made in addition by Adrix and Nev gets the counters the effect puts on the first one.
  if (!entering) for (const m of tokenMates) if (m.model === o.id && s.objects[m.twin]) addCounters(s, obj(s, m.twin), n, by);
  const field = player(s, o.owner).battlefield;
  const before = o.counters;
  // Hardened Scales: one more for each such permanent the creature's controller has. Ozolith and Kami of Whispered Hopes count
  // for their own counters too, but not for those they enter with (614.12).
  for (const id of field) {
    const src = obj(s, id);
    const kind = src.def.extraCounter;
    if (!kind || src.blank) continue;
    if (kind === true ? isCreature(o) && id !== o.id : !(entering && id === o.id) && (kind === 'permanent' || isArtifact(o.def) || isCreature(o))) n++;
  }
  // Corpsejack Menace: twice as many, after those (its controller orders the replacements, 616.1). It doubles its own, but not those it enters with (614.12).
  if (isCreature(o)) for (const id of field) if (!(entering && id === o.id) && obj(s, id).def.counterDouble && !obj(s, id).blank) n *= 2;
  o.counters += n;
  o.counteredTurn = s.turn;
  if (isCreature(o)) player(s, by).counterTurn = s.turn;
  if (isCreature(o) && field.includes(o.id) && !player(s, by).eliminated) fireOn(s, by, 'youCounterCreature', undefined, undefined, o, n);
  if (field.includes(o.id)) {
    for (const t of o.def.triggers ?? []) {
      if (t.on !== 'countersAdded') continue;
      if (t.tenth && !(before < 10 && o.counters >= 10)) continue;
      for (let k = 0; k < (t.perCounter ? n : 1); k++) queueTrigger(s, o, o.owner, t);
    }
  }
  // Captain Marvel: the same number on her when you put counters on another non-Kree creature.
  if (isCreature(o) && field.includes(o.id) && !subs(o).includes('Kree') && !player(s, by).eliminated) {
    for (const id of player(s, by).battlefield) {
      const cm = obj(s, id);
      if (id === o.id || !cm.def.copyCounters) continue;
      for (const t of cm.def.triggers ?? []) if (t.on === 'youCounterCreature' && t.effects.some((e) => e.k === 'countersSelfX')) queueTrigger(s, cm, by, t, undefined, o.id, n);
    }
  }
  if (isCreature(o) && by !== o.owner && !player(s, by).eliminated) fireOn(s, by, 'youCounterOpp');
}

/** This player can't be targeted by `controller` (their opponent's hexproof, or anyone while they have protection from everything). */
const playerShielded = (s: GameState, id: number, controller: number): boolean => !!player(s, id).sealed || (id !== controller && hasPlayerHexproof(s, id));

function hasPlayerHexproof(s: GameState, id: number): boolean {
  return player(s, id).battlefield.some((oid) => obj(s, oid).def.playerHexproof);
}

/** Triggers that a creature attacking causes. */
/** "If" conditions about how things are now: they must still be true as the ability resolves (603.4). What already happened can't change. */
const RECHECK = [
  'anyHandAtMost', 'artifactMv', 'artifactsAtLeast', 'attackMostLife', 'greatestArtifact', 'greatestPower', 'gyArtCreatures', 'gyCreatures', 'hasArtifact', 'hasCreatureWithPower',
  'lands', 'monarch', 'noCharge', 'noMonarch', 'plusOn', 'primeLands', 'oppMoreCreatures', 'oppMoreLands', 'oppMoreLife', 'plains', 'portalFour', 'subtypeCount', 'totalPower',
] as const satisfies readonly (keyof NonNullable<Trigger['cond']>)[];

function recheckOf(t: Trigger): NonNullable<Trigger['cond']> | undefined {
  if (!t.cond) return undefined;
  const out: Record<string, unknown> = {};
  for (const k of RECHECK) if (t.cond[k] !== undefined) out[k] = t.cond[k];
  // Lieutenant ("At the beginning of combat, if you control your commander"); "as long as you control your commander, has ..." is not a condition.
  if (t.on === 'combatStart' && t.cond.commander) out.commander = true;
  return Object.keys(out).length ? (out as NonNullable<Trigger['cond']>) : undefined;
}

/** Whether a trigger's "if" condition still holds as it resolves. */
function stillTrue(s: GameState, item: StackItem): boolean {
  const c = item.ability.recheck;
  if (!c) return true;
  const src = s.objects[item.source];
  // The attacker left combat: what it attacked is remembered as it was.
  if (c.attackMostLife && !s.combat?.attackers.some((a) => a.id === item.source)) return true;
  return condOk(s, item.controller, c, src);
}

const KLINGON: CardDef = { id: 'token:Klingon Warrior', name: 'Klingon Warrior', type: 'creature', typeLine: 'Token Creature — Klingon Warrior', cost: { generic: 0 }, power: 2, toughness: 1, colors: ['R'], keywords: ['haste'] };

const ATTACK_TRIGGERS = new Set<TriggerOn>(['attacks', 'attackedYou', 'equippedAttacks', 'creatureAttacks', 'youAttack2', 'otherAttack2', 'youAttack', 'oppAttacksYou', 'goadedAttacks', 'goadedAttackOnce', 'anyAttack', 'attackEnchanted']);

type ZoneName = 'library' | 'hand' | 'battlefield' | 'graveyard' | 'exile' | 'command';

function queueTrigger(
  s: GameState,
  source: GameObject,
  controller: number,
  t: Trigger,
  preTarget?: Target,
  subject?: number,
  x?: number,
  spell?: number,
  cards?: number[],
  /** Cast triggers: who cast or copied the spell. */
  caster?: number,
): void {
  if (source.blank) return;
  if (t.perOpp) {
    // "For each opponent, up to one target ... that player controls": one optional trigger per opponent.
    for (const q of s.players) {
      if (q.eliminated || q.id === controller) continue;
      queueTrigger(s, source, controller, { ...t, perOpp: undefined, mayTarget: true, targetFilter: { ...t.targetFilter, controller: q.id } }, preTarget, subject, x, spell, cards, caster);
    }
    return;
  }
  if (t.oncePerTurn) {
    if (source.trigTurn === s.turn) return;
    source.trigTurn = s.turn;
  }
  if (t.batch && s.pending.some((pt) => pt.source === source.id && pt.ability.effects === t.effects)) return;
  const recheck = recheckOf(t);
  const pending: PendingTrigger = {
    source: source.id,
    sourceName: source.def.name,
    controller,
    ability: { target: t.target, effects: t.effects, ...(t.pay ? { pay: t.pay } : {}), ...(t.optional ? { optional: true } : {}), ...(t.mayTarget ? { mayTarget: true } : {}), ...(t.restOnDecline !== undefined ? { restOnDecline: t.restOnDecline } : {}), ...(t.targetFilter ? { targetFilter: t.targetFilter } : {}), ...(t.extraTargets ? { extraTargets: t.extraTargets } : {}), ...(t.xSpell === 'x' ? { liveX: true } : {}), ...(recheck ? { recheck } : {}) },
  };
  if (preTarget) pending.preTarget = preTarget;
  if (subject !== undefined) pending.subject = subject;
  if (x !== undefined) pending.x = x;
  if (spell !== undefined) pending.spell = spell;
  if (cards) pending.cards = cards;
  s.pending.push(pending);
  if (source.owner !== controller || !onBattlefield(s, source)) return;
  const magic = t.on === 'cast' && caster === controller && spell !== undefined && isInstantOrSorcery(s.objects[spell]?.def);
  for (const id of player(s, controller).battlefield) {
    const by = obj(s, id);
    if (by.blank) continue;
    // Annie Joins Up: a legendary creature's triggered ability triggers an additional time.
    // Windcrag Siege (Mardu): triggers caused by a creature attacking.
    if (by.def.attackDouble !== undefined && by.chosen === by.def.attackDouble && ATTACK_TRIGGERS.has(t.on)) s.pending.push({ ...pending });
    if (by.def.annieDouble && source.def.legendary && isCreature(source)) s.pending.push({ ...pending });
    // Harmonic Prodigy: of a Shaman, or of another Wizard.
    if (by.def.prodigyDouble && (subs(source).includes('Shaman') || (id !== source.id && subs(source).includes('Wizard')))) s.pending.push({ ...pending });
    // Veyran: when you casting or copying an instant or sorcery spell caused it.
    if (by.def.veyranDouble && magic) s.pending.push({ ...pending });
    // Krang: a player drawing a card caused it.
    if (by.def.drawDouble && (t.on === 'youDraw' || t.on === 'oppDraw')) s.pending.push({ ...pending });
  }
}
/**
 * Queue a triggered ability of the rules or of an earlier effect (`runRule`): it uses the stack like any other trigger.
 * `src` is the card it comes from, if it is still known.
 */
function queueRule(s: GameState, controller: number, src: GameObject | undefined, name: string, act: RuleTrigger, text: string, extra: { ids?: number[]; n?: number; seat?: number; kw?: Keyword[] } = {}): void {
  if (player(s, controller).eliminated) return;
  const e: Effect = { k: 'rule', do: act, text, ...extra, ...(extra.ids ? { at: extra.ids.map((id) => s.objects[id]?.moves ?? 0) } : {}) };
  s.pending.push({ source: src?.id ?? -1, sourceName: name, controller, ability: { effects: [e] } });
}

/** A spell on the stack: a card, or a copy of one (a copy of a spell is a spell too, 707.10). */
const isSpellItem = (i: StackItem): boolean => i.kind === 'spell' || i.copy?.of === 'spell';
/** The card face a spell on the stack shows. */
const spellFace = (s: GameState, i: StackItem): CardDef | undefined => i.face ?? s.objects[i.objectId ?? i.source]?.def;

/** A spell leaves the stack without resolving: its "when you cast this, copy it" triggers still copy it as it last was. */
function keepForCopies(s: GameState, gone: StackItem): void {
  for (const it of s.stack) {
    if (it.spell !== undefined && it.spell === gone.objectId && it.ability.effects.some((e) => e.k === 'copySpell' || e.k === 'demonstrate')) {
      it.copied = { ...gone, kicked: s.objects[it.spell]?.kicked || undefined, face: spellFace(s, gone) };
    }
  }
}


const isInstantOrSorcery = (d: CardDef | undefined): boolean => d?.type === 'instant' || d?.type === 'sorcery';

/** A copy of an instant or sorcery on the stack: it resolves like the original (same targets, X and mode). The engine keeps the original's targets. */
function copyStackSpell(s: GameState, it: StackItem, controller: number, aim?: Partial<Pick<StackItem, 'target' | 'picks' | 'aimed'>>): void {
  const orig = it.objectId !== undefined ? s.objects[it.objectId] : undefined;
  if (!orig) return;
  const face = it.face ?? orig.def;
  // Kicked or not is copied with the other choices (707.10).
  const cast = { face, ...(it.kicked || (it.kind === 'spell' && orig.kicked) ? { kicked: true } : {}) };
  if (face.type !== 'instant' && face.type !== 'sorcery') {
    // A copy of a permanent spell becomes a token as it resolves (707.10f), with the same X and, for an Aura, the same target or a new one.
    const token: StackItem = { id: s.nextItemId++, kind: 'trigger', copy: { of: 'spell', from: it.id }, source: orig.id, sourceName: face.name, controller, ability: { ...it.ability, effects: [{ k: 'tokenOf', def: face }] }, target: it.target, ...(it.x !== undefined ? { x: it.x } : {}), ...cast };
    s.stack.push(token);
    if (!askCopyTarget(s, token)) wardTargets(s, token);
    log(s, `copies ${face.name}`);
    return;
  }
  // The copy is not a card: it goes on the stack as an ability with the spell's effects.
  const copy: StackItem = { id: s.nextItemId++, kind: 'trigger', copy: { of: 'spell', from: it.id }, source: orig.id, sourceName: face.name, controller, ability: it.ability, target: it.target, ...cast, ...(it.x !== undefined ? { x: it.x } : {}), ...(it.with !== undefined ? { with: it.with } : {}), ...(it.picks ? { picks: it.picks } : {}), ...(it.aimed ? { aimed: it.aimed } : {}), ...(aim ?? {}) };
  s.stack.push(copy);
  // A copy aimed by the effect that makes it (Mirrorwing Dragon) keeps that target.
  if (aim || !askCopyTarget(s, copy)) wardTargets(s, copy);
  log(s, `copies ${orig.def.name}`);
  // Magecraft: "whenever you cast or copy an instant or sorcery spell".
  for (const id of player(s, controller).battlefield) {
    const src = obj(s, id);
    for (const t of src.def.triggers ?? []) if (t.on === 'cast' && t.magecraft && matches(s, orig, t.filter, src)) queueTrigger(s, src, controller, t, undefined, undefined, t.xSpell === 'mv' ? manaValue(orig.def.cost) + (orig.def.xCost && !orig.def.paidTimes ? (it.x ?? 0) : 0) : undefined, orig.id, undefined, controller);
  }
}

/** A copy with a single target may get a new one: its controller keeps the original's (offered first) or picks another. */
function askCopyTarget(s: GameState, copy: StackItem): boolean {
  const spec = copy.ability.target;
  if (copy.ability.extraTargets?.length || aimedIds(copy).length) {
    // Several targets, or ones chosen with `askAims`: keep them all, or choose them again.
    askMay(s, copy.controller, `${copy.sourceName} (copy)`, 'newTargets', false, { carry: [copy.id] });
    return true;
  }
  if (!spec || !copy.target) return false;
  // It may keep a target that is no longer legal; it is asked only when there is another one to choose (707.10c).
  const now = copy.target;
  if (!enumTargets(s, spec, copy.controller, copy.source, true, copy.ability.targetFilter).some((x) => !sameTarget(x, now))) return false;
  s.targetAsks.push(copy.id);
  return true;
}

/** Every target of a spell or ability is final: ward, "becomes the target of a spell". */
function wardTargets(s: GameState, item: StackItem): void {
  wardTrigger(s, item);
  for (const id of [...(item.picks ?? []), ...(item.copy ? aimedIds(item) : [])]) if (id >= 0 && s.objects[id]) wardTrigger(s, { ...item, target: { t: 'object', id } });
}

/** A cast instant or sorcery whose only target is a permanent (Mirrorwing Dragon): checked once its targets are final. */
function onlyTargeted(s: GameState, item: StackItem): void {
  if (!isInstantOrSorcery(s.objects[item.source]?.def)) return;
  if (!item.aimed && aimEffects(item).length) return; // its targets are still being chosen
  const all = [...(item.target ? [item.target] : []), ...[...(item.picks ?? []), ...aimedIds(item)].map(toTarget)];
  const first = all[0];
  if (first?.t !== 'object' || !all.every((t) => sameTarget(t, first))) return;
  const o = s.objects[first.id];
  if (!o || !onBattlefield(s, o)) return;
  for (const t of o.def.triggers ?? []) if (t.on === 'onlyTargeted') queueTrigger(s, o, o.owner, t, undefined, undefined, item.id);
}

/** The one permanent or player a spell or ability targets, however many times it does ("targets only a single permanent or player"). */
function onlyTarget(s: GameState, it: StackItem): Target | undefined {
  const all = [...(it.target ? [it.target] : []), ...[...(it.picks ?? []), ...aimedIds(it)].filter((x) => x !== undefined).map(toTarget)];
  const first = all[0];
  if (!first || first.t === 'item' || !all.every((t) => sameTarget(t, first))) return undefined;
  return first.t === 'player' || (!!s.objects[first.id] && onBattlefield(s, obj(s, first.id))) ? first : undefined;
}

/** What else it could target: legal for each instance of the word "target" (707.10d). */
function otherTargets(s: GameState, it: StackItem): Target[] {
  const now = onlyTarget(s, it);
  if (!now) return [];
  const specs = [...(it.target && it.ability.target ? [{ target: it.ability.target, targetFilter: it.ability.targetFilter }] : []), ...(it.picks ?? []).flatMap((_, k) => it.ability.extraTargets?.[k] ?? [])];
  const lists = specs.map((x) => enumTargets(s, x.target, it.controller, it.source, false, x.targetFilter));
  // Targets chosen with `askAims`: what their effects would offer now.
  if (aimedIds(it).length) {
    const from = s.upToAsks.length;
    for (const e of aimEffects(it)) {
      const probe: StackItem = { ...it, aiming: true, ok: 0, ability: { effects: [e] } };
      runEffects(s, probe, 0);
      lists.push(...s.upToAsks.splice(from).filter((a) => it.aimed?.[aimKey(e, { ...a, resume: undefined })]?.length).map((a) => a.candidates.map(toTarget)));
    }
    if (!lists.length) return [];
  }
  return (lists[0] ?? []).filter((t) => (t.t === 'player' || (t.t === 'object' && onBattlefield(s, obj(s, t.id)))) && !sameTarget(t, now) && lists.every((l) => l.some((x) => sameTarget(x, t))));
}

/** What the k-th pick may have been picked for: with targets that can be left out one by one ("for each opponent, up to one"), any of them. */
const modesFor = (extra: NonNullable<Ability['extraTargets']>, k: number): NonNullable<Ability['extraTargets']> => (extra.some((x) => x.alone) ? extra : extra.slice(k, k + 1));

/** The permanents picked after casting that are still legal targets, in the order they were picked. */
function livePicks(s: GameState, item: StackItem): GameObject[] {
  const extra = item.ability.extraTargets ?? [];
  return (item.picks ?? []).flatMap((id, k) => {
    const o = id >= 0 ? s.objects[id] : undefined;
    return o && sameObject(s, item, id) && modesFor(extra, k).some((m) => enumTargets(s, m.target, item.controller, item.source, false, m.targetFilter).some((t) => t.t === 'object' && t.id === id)) ? [o] : [];
  });
}

/** The players still in the game, the active one first. */
const apnap = (s: GameState): Player[] => s.players.map((_, k) => player(s, (s.active + k) % s.players.length)).filter((q) => !q.eliminated);

/** A picked target: a permanent's id, or -(seat + 1) for a player. */
const toTarget = (id: number): Target => (id < 0 ? { t: 'player', id: -id - 1 } : { t: 'object', id });

/** The targets after the first are chosen now (`PickTarget`). */
function askPicks(s: GameState, item: StackItem): boolean {
  const extra = item.ability.extraTargets;
  if (!extra?.length) return false;
  item.picks = [];
  s.pickAsks.push({ player: item.controller, item: item.id, kinds: extra.map((x) => x.kind) });
  return true;
}

/** Your Spacecraft closest to its station threshold, else your artifact with the most charge counters. */
function bestChargeTarget(s: GameState, me: Player): GameObject | null {
  const mine = me.battlefield.map((id) => obj(s, id));
  const ships = mine.filter((o) => o.def.station && !isCreature(o)).sort((a, b) => ((a.def.station?.at ?? 0) - (a.charge ?? 0)) - ((b.def.station?.at ?? 0) - (b.charge ?? 0)) || a.id - b.id);
  if (ships[0]) return ships[0];
  return mine.filter((o) => o.def.station || (isArtifact(o.def) && o.charge !== undefined)).sort((a, b) => (b.charge ?? 0) - (a.charge ?? 0) || a.id - b.id)[0] ?? null;
}

/** Black Bolt: an opponent's spell or ability targeting it triggers "destroy target nonland permanent that player controls". */
function lethalVoice(s: GameState, caster: number, target: Target | null | undefined): void {
  if (target?.t !== 'object') return;
  const o = s.objects[target.id];
  if (!o || !o.def.lethalVoice || o.owner === caster || !onBattlefield(s, o)) return;
  for (const t of o.def.triggers ?? []) if (t.on === 'ownCreatureTargeted' && t.byOpp) queueTrigger(s, o, o.owner, { ...t, targetFilter: { ...t.targetFilter, controller: caster } });
}

/** Cards of this player were put into exile from their library or graveyard: one trigger however many (Laelia). */
function exiledCards(s: GameState, p: Player): void {
  for (const id of p.battlefield) {
    const o = obj(s, id);
    for (const t of o.def.triggers ?? []) if (t.on === 'youExiled') queueTrigger(s, o, p.id, { ...t, batch: true });
  }
}

/**
 * These cards leave a player's graveyard, wherever they go (cast from there too): remembered for this turn, and one "whenever one or
 * more cards leave your graveyard" trigger for each permanent that watches, with every card that left before it went on the stack.
 */
function leftGraveyard(s: GameState, p: Player, ids: number[]): void {
  if (!ids.length) return;
  p.gyLeftTurn = s.turn;
  for (const sid of p.battlefield) {
    const src = obj(s, sid);
    for (const t of src.def.triggers ?? []) {
      if (t.on !== 'gyLeave') continue;
      const hit = ids.filter((id) => matches(s, obj(s, id), t.filter, src));
      if (!hit.length || (t.cond && !condOk(s, p.id, t.cond, src))) continue;
      const waiting = s.pending.findIndex((pt) => pt.source === sid && pt.ability.effects === t.effects);
      const pt = s.pending[waiting];
      if (pt) s.pending[waiting] = { ...pt, cards: [...(pt.cards ?? []), ...hit] };
      else queueTrigger(s, src, p.id, t, undefined, undefined, undefined, undefined, hit);
    }
  }
}

/** A permanent becomes prepared: a copy of its prepare spell waits in exile, castable while the permanent stays prepared. */
function prepare(s: GameState, o: GameObject): void {
  if (!o.def.prepare || o.prepared !== undefined || !onBattlefield(s, o)) return;
  const c = newObject(s, o.def.prepare, o.owner, true);
  c.preparedBy = o.id;
  c.impulse = { until: Number.MAX_SAFE_INTEGER, by: o.owner };
  player(s, o.owner).exile.push(c.id);
  o.prepared = c.id;
  log(s, `${o.def.name} becomes prepared`);
}

/** It is no longer prepared: the copy waiting in exile is gone. */
function unprepare(s: GameState, o: GameObject): void {
  const c = o.prepared !== undefined ? s.objects[o.prepared] : undefined;
  o.prepared = undefined;
  if (c && removeIfIn(player(s, c.owner).exile, c.id)) delete s.objects[c.id];
}

/** Triggered abilities of a permanent: its own and the ones it gained until end of turn. */
const trigsOf = (o: GameObject): Trigger[] => (o.tempTriggers ? [...(o.def.triggers ?? []), ...o.tempTriggers] : (o.def.triggers ?? []));

/** Times a player has cast their commanders from the command zone this game. */
const commanderCasts = (s: GameState, p: Player): number => Object.values(s.objects).reduce((n, c) => n + (c.isCommander && (c.realOwner ?? c.owner) === p.id ? c.castCount : 0), 0);

/** Every annihilator a creature has: its own, those gained this turn and the ones its Auras give. */
export function annihilators(s: GameState, o: GameObject): number[] {
  return [...(o.def.annihilator && !o.blank ? [o.def.annihilator] : []), ...(o.tmpAnni ?? []), ...attachmentsOf(s, o).flatMap((a) => (a.def.grants?.annihilator && !a.blank ? [a.def.grants.annihilator] : []))];
}

/** A player sacrifices these permanents at the same time (creatures see each other die). */
function sacTogether(s: GameState, p: Player, ids: number[]): void {
  const gone = ids.map((id) => obj(s, id));
  if (!gone.length) return;
  log(s, `P${p.id} sacrifices ${gone.map((o) => o.def.name).join(', ')}`);
  for (const o of gone) fireOn(s, p.id, 'youSacrifice', undefined, undefined, o);
  destroyCreatures(s, gone.filter((o) => o.def.type === 'creature' && !o.dormant));
  for (const o of gone) if (s.objects[o.id] && p.battlefield.includes(o.id)) move(s, o.id, 'battlefield', 'graveyard');
}

/** Cards put from exile into their owners' graveyards (Ulamog's Nullifier). */
function processCards(s: GameState, ids: number[]): void {
  log(s, `puts ${ids.map((id) => obj(s, id).def.name).join(' and ')} from exile into the graveyard`);
  for (const id of ids) if (player(s, obj(s, id).owner).exile.includes(id)) move(s, id, 'exile', 'graveyard');
}

/** Benthic Anomaly: a token copy of `model`, as big as all the chosen creatures together, a colorless Eldrazi creature. */
function benthicToken(s: GameState, me: Player, model: GameObject, all: GameObject[]): void {
  const [power, toughness] = all.reduce<[number, number]>(([p1, t1], c) => { const [x, y] = creatureStats(s, c); return [p1 + x, t1 + y]; }, [0, 0]);
  const def = copiable(model);
  const tok = newObject(s, { ...def, id: `token:${def.name}`, type: 'creature', power, toughness, dynamicPT: undefined, colors: [], typeLine: `Token ${def.legendary ? 'Legendary ' : ''}Creature — Eldrazi` }, me.id, true);
  place(s, tok.id, 'battlefield', 'stack');
  log(s, `creates a ${power}/${toughness} copy of ${def.name}`);
}

/** Queue every trigger of type `on` among a player's battlefield permanents. */
/** The triggered abilities Equipment and Auras give to what they are attached to ("equipped creature has ..."), by that permanent (702.6a, 303.4). */
function givenTriggers(s: GameState): Map<number, Trigger[]> | undefined {
  let out: Map<number, Trigger[]> | undefined;
  for (const q of s.players) {
    if (q.eliminated) continue;
    for (const id of q.battlefield) {
      const g = obj(s, id);
      const ts = g.def.grants?.triggers;
      if (!ts || g.attachedTo === undefined) continue;
      out ??= new Map();
      out.set(g.attachedTo, [...(out.get(g.attachedTo) ?? []), ...ts]);
    }
  }
  return out;
}

function fireOn(
  s: GameState,
  controller: number,
  on: TriggerOn,
  exclude?: number,
  preTarget?: Target,
  subject?: GameObject,
  /** The amount the event is about (life gained). */
  amount?: number,
  /** Only this permanent's triggers (it entered at the same time as the subject). */
  only?: number,
  /** The counters put on the subject are -1/-1 counters. */
  minus?: boolean,
): void {
  const given = givenTriggers(s);
  for (const id of player(s, controller).battlefield) {
    if (only !== undefined && id !== only) continue;
    const o = obj(s, id);
    for (const t of [...(o.def.triggers ?? []), ...(given?.get(id) ?? [])]) {
      if (t.on !== on) continue;
      // "That much", "+1/+1 counters": not for -1/-1 counters.
      if (minus && t.xGained) continue;
      if (on === 'endStep' && t.who === 'opp') continue;
      if (t.fromGraveyard) continue;
      if (on === 'youCounterCreature' && o.def.copyCounters) continue;
      if (on === 'ownCreatureTargeted' && t.byOpp) continue;
      if (on === 'oppDraw' && t.cond?.notTheirTurn && preTarget?.t === 'player' && preTarget.id === s.active) continue;
      if (on === 'oppDraw' && t.cond?.theirSecondDraw && !(preTarget?.t === 'player' && player(s, preTarget.id).drawsThisTurn === 2)) continue;
      // Emet-Selch: "once each turn" is spent only when there is a card to cast.
      if (on === 'oppLoseLife' && t.target && (o.trigTurn === s.turn || enumTargets(s, t.target, controller, id, true, t.targetFilter).length === 0)) continue;
      if (id === exclude && !t.includeSelf) continue;
      if (t.self && subject && subject.id !== id) continue;
      if (t.filter && !(subject && matches(s, subject, t.filter, o))) continue;
      if (t.cond && !condOk(s, controller, t.cond, o)) continue;
      if (t.evolve) {
        if (!subject || !isCreature(o)) continue;
        const [sp, st] = creatureStats(s, subject);
        const [op, ot] = creatureStats(s, o);
        if (sp <= op && st <= ot) continue;
      }
      queueTrigger(s, o, controller, t, preTarget ?? (t.subjectPlayer && subject ? { t: 'player', id: subject.owner } : undefined), subject?.id, t.xLifeGained ? player(s, controller).lifeGainedThisTurn : t.xGained ? amount : t.xAttackers ? s.combat?.attackers.filter((a) => obj(s, a.id).owner === controller && matches(s, obj(s, a.id), t.xAttackers)).length : undefined);
    }
  }
}

/** "Target ... with lesser mana value": the trigger's graveyard targets are capped by the card that set it off. */
const artifactDiesFor = (t: Trigger, o: GameObject): Trigger => (t.mvBelowSubject ? { ...t, targetFilter: { ...t.targetFilter, maxMv: manaValue(o.def.cost) - 1 } } : t);

/** Kalitas: the opponent whose permanent exiles this dying nontoken creature, if any. */
function deathReplacer(s: GameState, dying: GameObject): Player | null {
  if (dying.isToken || dying.def.type !== 'creature') return null;
  for (const q of s.players) {
    if (q.eliminated || q.id === dying.owner) continue;
    if (q.battlefield.some((id) => obj(s, id).def.exileOppDying)) return q;
  }
  return null;
}

function zombieToken(s: GameState, owner: number, tapped = false): void {
  const def: CardDef = {
    id: 'token:Zombie',
    name: 'Zombie',
    type: 'creature',
    typeLine: 'Token Creature — Zombie',
    cost: { generic: 0 },
    power: 2,
    toughness: 2,
    colors: ['B'],
  };
  const t = newObject(s, def, owner, true);
  place(s, t.id, 'battlefield', 'stack');
  if (tapped) t.tapped = true;
}

function queueDies(s: GameState, dying: GameObject): void {
  if (s.logging && isCreature(dying)) log(s, `${dying.def.name} ${creatureStats(s, dying).join('/')} (P${dying.owner}) dies`);
  for (const q of s.players) if (!q.eliminated && q.tpring?.turn === s.turn && q.tpring.ids.includes(dying.id)) queueTrigger(s, dying, q.id, { on: 'dies', effects: [{ k: 'draw', n: 1 }] });
  const hs = player(s, dying.owner).redirect;
  if (hs && hs.turn === s.turn && hs.id === dying.id) queueTrigger(s, s.objects[hs.by ?? dying.id] ?? dying, dying.owner, { on: 'dies', target: 'ownCreature', mayTarget: true, restOnDecline: 1, effects: [{ k: 'countersX' }, { k: 'draw', n: 1 }] }, undefined, undefined, dying.counters);
  if (!dying.isToken && dying.def.type === 'creature') {
    const dp = player(s, dying.owner);
    dp.deaths = { turn: s.turn, n: dp.deaths?.turn === s.turn ? dp.deaths.n + 1 : 1 };
  }
  if (deathReplacer(s, dying)) return;
  // Electric Seaweed, until end of turn (even after it has left).
  for (const q of s.players) for (const id of q.seaweeds?.turn === s.turn ? q.seaweeds.ids : []) if (id !== dying.id) queueRule(s, q.id, s.objects[id], 'Electric Seaweed', 'seaweed', '1 damage to each non-Wall creature');
  for (const t of dying.def.triggers ?? []) {
    // "~ or another X dies" triggers see their own death, as do plain "~ dies" triggers.
    if (t.on === 'dies' || (t.on === 'anyDies' && !t.notSelf && t.who !== 'opp' && (!t.filter || matches(s, dying, t.filter)))) {
      if (t.on === 'dies' && t.cond?.hadMinus && !dying.minus) continue;
      const x = t.lastKnown === 'minus' ? (dying.minus ?? 0) : t.lastKnown === 'counters' ? dying.counters : t.lastKnown === 'power' ? Math.max(0, creatureStats(s, dying)[0]) : undefined;
      queueTrigger(s, dying, dying.owner, t, undefined, t.effects.some((e) => e.k === 'comeback' || e.k === 'handAtEnd') ? dying.id : undefined, x);
    }
  }
  for (const gear of attachmentsOf(s, dying)) for (const t of gear.def.triggers ?? []) if (t.on === 'equippedDies') queueTrigger(s, gear, gear.owner, t, undefined, dying.id);
  for (const p of s.players) {
    if (p.eliminated) continue;
    for (const id of p.battlefield) {
      // Its own death is handled above (creatures dying together are all still here).
      if (id === dying.id) continue;
      const o = obj(s, id);
      for (const t of o.def.triggers ?? []) {
        if (t.on !== 'anyDies') continue;
        if (t.yours && dying.owner !== p.id) continue;
        if (t.who === 'opp' && dying.owner === p.id) continue;
        if (t.cond?.hitBySelf && !(dying.hitBy?.turn === s.turn && dying.hitBy.ids.includes(o.id))) continue;
        if (t.filter && !matches(s, dying, t.filter, o)) continue;
        if (t.cond && !condOk(s, p.id, t.cond)) continue;
        // "Do this only once each turn": it doesn't trigger again once that was done (603.2h).
        if (t.effects[0]?.once && o.trigTurn === s.turn) continue;
        if (t.mvUpToCounters) {
          queueTrigger(s, o, p.id, { ...t, targetFilter: { ...t.targetFilter, maxMv: totalCounters(dying), notId: dying.id } });
          continue;
        }
        queueTrigger(s, o, p.id, t, undefined, t.effects.some((e) => e.k === 'claimDead' || e.k === 'broodmoth' || e.k === 'ghostforge' || e.k === 'comeback') ? dying.id : undefined);
      }
    }
  }
}

/** Effects that use what their trigger's subject was on the battlefield, even after it left. */
const USES_LAST_KNOWN = new Set<Effect['k']>(['copySubject', 'gainToughness', 'witsDraw', 'auntie']);

/** An object leaves the battlefield: triggers about it that need it keep what it was (608.2h). */
function keepLastKnown(s: GameState, o: GameObject): void {
  const about = (t: { source: number; subject?: number; lki?: LastKnown; ability: Ability }) => (t.subject === o.id || (t.source === o.id && t.ability.effects.some((e) => e.k === 'witsDraw'))) && !t.lki && t.ability.effects.some((e) => USES_LAST_KNOWN.has(e.k));
  for (const t of [...s.stack, ...s.pending]) if (about(t)) t.lki = { def: copiable(o), toughness: Math.max(0, creatureStats(s, o)[1]), power: Math.max(0, creatureStats(s, o)[0]), owner: o.owner };
}

/**
 * Put an object into a zone of its owner, from wherever it was (the caller has
 * already removed it from the old zone). Handles tokens, the commander
 * replacement effect, and enter/leave triggers.
 */
function place(s: GameState, id: number, to: ZoneName, from: ZoneName | 'stack', quietDeath = false): void {
  const o = obj(s, id);
  // A copy of a permanent spell becomes a token, but it isn't "created" (608.3f).
  const created = to === 'battlefield' && from === 'stack' && o.isToken && !o.spellCopy;
  // Crafty Cutpurse first: it changes who controls the token (616.1b), and that player is then the one who creates it.
  if (created && !twinning) stealToken(s, o);
  /** What the token is before anything changes it: the additional tokens of Adrix and Nev are the same. */
  const pattern = created && !twinning ? { ...o } : null;
  o.moves = (o.moves ?? 0) + 1;
  const asCopies = created && esixAsks(s, o);
  if (created) player(s, o.owner).tokenTurn = s.turn;
  if (from === 'battlefield') keepLastKnown(s, o);
  // Cast through Quintorius, Loremaster: the bottom of the library instead of the graveyard.
  if (o.tuckDue && to !== 'graveyard') o.tuckDue = undefined;
  const toBottom = !!o.bottomAfter && from === 'stack' && to === 'graveyard';
  if (toBottom) to = 'library';
  if (o.bottomAfter && from === 'stack') o.bottomAfter = undefined;
  if (from === 'stack' && to !== 'battlefield' && o.paragon) o.paragon = undefined;
  if (from === 'battlefield' && o.unearthed && to !== 'exile') to = 'exile';
  if (from === 'battlefield' && o.finality && to === 'graveyard') to = 'exile';
  // Divine Visitation: creature tokens are created as 4/4 Angels.
  if (to === 'battlefield' && from === 'stack' && o.isToken && o.def.type === 'creature' && o.def.name !== 'Angel' && player(s, o.owner).battlefield.some((x) => obj(s, x).def.divineVisitation)) {
    o.def = { id: 'token:Angel', name: 'Angel', type: 'creature', typeLine: 'Token Creature — Angel', cost: { generic: 0 }, power: 4, toughness: 4, colors: ['W'], keywords: ['flying', 'vigilance'] };
  }
  if (to === 'battlefield' && o.isToken && o.def.copyFront) {
    o.frontDef = o.def.copyFront;
    o.def = { ...o.def, copyFront: undefined };
  }
  // A modal double-faced spell that doesn't become a permanent: the card has its front face again.
  if (from === 'stack' && to !== 'battlefield' && o.frontDef) frontUp(o);
  const rightHalf = from === 'stack' && !!o.def.split;
  if (from === 'stack' && o.baseDef && (o.def.omenFace || (o.def.id === 'manifest' && to !== 'battlefield'))) {
    o.def = o.baseDef;
    o.baseDef = undefined;
  }
  let p = player(s, o.owner);
  let zombieFor: Player | null = null;
  // Together Forever: it returns to its owner's hand if it dies this turn.
  const backToHand = from === 'battlefield' && to === 'graveyard' && o.returnTurn === s.turn && !o.isToken && o.def.type === 'creature';
  if (from === 'battlefield' && to === 'graveyard') {
    zombieFor = deathReplacer(s, o);
    if (zombieFor) to = 'exile';
  }
  if (from === 'exile' && o.rebound) o.rebound = undefined;
  if (from === 'graveyard' && o.advGyUntil !== undefined) o.advGyUntil = undefined;
  // The graveyard it leaves is its owner's, whoever controls it now.
  if (from === 'graveyard') leftGraveyard(s, player(s, o.realOwner ?? o.owner), [id]);
  if (to === 'graveyard' && from === 'battlefield' && o.def.type === 'creature' && !o.isToken) {
    const dq = player(s, o.realOwner ?? o.owner);
    dq.diedIds = { turn: s.turn, ids: [...(dq.diedIds?.turn === s.turn ? dq.diedIds.ids : []), id] };
  }
  if (to === 'graveyard' && from !== 'battlefield' && !o.isToken) {
    const gq = player(s, o.owner);
    gq.gyNew = { turn: s.turn, ids: [...(gq.gyNew?.turn === s.turn ? gq.gyNew.ids : []), id] };
  }
  if (to !== 'battlefield') {
    o.kicked = false;
    if (o.kicks !== undefined) o.kicks = undefined;
  }
  if (to !== 'exile') {
    o.impulse = undefined;
    o.foretold = undefined;
    o.faceDown = undefined;
    o.imprintedOn = undefined;
  }
  o.gyCastable = false;
  if (to === 'exile' && (from === 'library' || from === 'graveyard')) exiledCards(s, p);

  if (from === 'battlefield') {
    const had = o.counters > 0 || (o.minus ?? 0) > 0 || o.loyalty > 0;
    // Its own "whenever ~ or another ... leaves", and permanents that left at the same time, look back too (603.10a).
    const last: GameObject = { ...o };
    for (const src of [...p.battlefield.map((sid) => obj(s, sid)), ...goneNow.filter((g) => g.owner === p.id), ...(o.def.triggers?.some((t) => t.on === 'permLeaves' && t.includeSelf) ? [last] : [])]) {
      for (const t of src.def.triggers ?? []) {
        if (src === last && !t.includeSelf) continue;
        if (t.on !== 'permLeaves' || (t.cond?.hadCounters && !had)) continue;
        if (t.filter && !matches(s, o, t.filter, src)) continue;
        if (t.cond?.chosen !== undefined && src.chosen !== t.cond.chosen) continue;
        if (t.cond?.toGraveyard && to !== 'graveyard') continue;
        queueTrigger(s, src, p.id, t, undefined, id, t.effects.some((e) => e.k === 'countersX') ? totalCounters(o) : undefined);
      }
    }
    if (o.def.triggers?.some((t) => t.on === 'permLeaves')) goneNow.push(last);
    for (const t of o.def.triggers ?? []) if (t.on === 'leavesField') queueTrigger(s, o, o.owner, t);
    if (o.releases) {
      const { id: card, at, by } = o.releases;
      o.releases = undefined;
      if (!player(s, by).eliminated) s.pending.push({ source: id, sourceName: 'Ugin, the Ineffable', controller: by, ability: { effects: [{ k: 'release', id: card, at }] } });
    }
    if (o.tmpAnni) o.tmpAnni = undefined;
    if (o.sacEndCombat) o.sacEndCombat = undefined;
    if (o.enterTypes) o.enterTypes = undefined;
    o.lastCounters = totalCounters(o);
    if (o.minus !== undefined || o.lastMinus !== undefined) o.lastMinus = o.minus;
    if (o.charge !== undefined || o.lastCharge !== undefined) o.lastCharge = o.charge;
    if (o.def.triggers?.some((t) => t.effects.some((e) => e.k === 'tanazir'))) o.lastPT = creatureStats(s, o);
    if (to === 'graveyard' && o.def.type === 'creature' && !o.isToken && o.def.undying && o.counters <= 0) queueTrigger(s, o, o.owner, { on: 'dies', effects: [{ k: 'returnSelf', counters: 1 }] });
    // Persist (702.79a): what it was on the battlefield, creature or not.
    if (to === 'graveyard' && !o.isToken && o.def.persist && !o.blank && !o.minus) queueTrigger(s, o, o.owner, { on: 'dies', effects: [{ k: 'returnSelf', counters: 0, minus: 1 }] });
    if (to === 'graveyard' && o.blitzDraw) queueTrigger(s, o, o.owner, { on: 'dies', effects: [{ k: 'draw', n: 1 }] });
    for (const t of o.def.triggers ?? []) if (t.on === 'leaves' && o.linked?.length) queueTrigger(s, o, o.owner, t, undefined, undefined, undefined, undefined, o.linked);
    if (to === 'graveyard' && o.paragon) queueTrigger(s, o, o.owner, { on: 'leavesToGy', effects: [{ k: 'paragonExile' }] });
    if (o.paragon) o.paragon = undefined;
    if (o.prepared !== undefined) unprepare(s, o);
    if (o.level !== undefined) o.level = undefined;
    if (o.echoDue) o.echoDue = undefined;
    if (o.tempTriggers) o.tempTriggers = undefined;
    if (o.sacEnd) o.sacEnd = undefined;
    if (o.exileStep) o.exileStep = undefined;
    if (o.blitzDraw) o.blitzDraw = undefined;
    const asleep = !!o.dormant;
    if (o.dormant) o.dormant = undefined;
    if (o.resolvedTurn !== undefined) o.resolvedTurn = undefined;
    if (o.guarding !== undefined) o.guarding = undefined;
    if (to === 'graveyard' && o.def.type === 'creature' && !quietDeath && !asleep) {
      queueDies(s, o);
    }
    if (to === 'graveyard' && isArtifact(o.def)) {
      for (const sid of p.battlefield) {
        const src = obj(s, sid);
        for (const t of src.def.triggers ?? []) if (t.on === 'artifactDies') queueTrigger(s, src, p.id, artifactDiesFor(t, o), undefined, id);
      }
      for (const t of o.def.triggers ?? []) if (t.on === 'artifactDies') queueTrigger(s, o, p.id, artifactDiesFor(t, o), undefined, id);
      const og = player(s, o.realOwner ?? o.owner);
      // Daretti's emblem: the card comes back at the beginning of the next end step.
      if (!o.isToken) for (const em of og.emblems ?? []) if (em === 'daretti') s.returns = [...(s.returns ?? []), id];
    }
    if (o.mutated) o.mutated = undefined;
    if (to === 'graveyard') for (const t of o.def.triggers ?? []) if (t.on === 'leavesToGy') queueTrigger(s, o, o.owner, t);
    if (to === 'exile') for (const t of o.def.triggers ?? []) if (t.on === 'leavesToExile') queueTrigger(s, o, o.owner, t);
    if (o.baseDef) {
      o.def = o.baseDef;
      o.baseDef = undefined;
    }
    if (o.frontDef) frontUp(o);
    if (o.turnOver) o.turnOver = undefined;
    if (o.doors) o.doors = undefined;
    o.tapped = false;
    o.damage = 0;
    o.summoningSick = false;
    o.counters = 0;
    if (o.minus !== undefined) o.minus = undefined;
    if (o.withered) o.withered = undefined;
    if (o.gained) o.gained = undefined;
    if (o.fixedT !== undefined) o.fixedT = o.fixedAt = undefined;
    if (o.exileOwn !== undefined) o.exileOwn = undefined;
    o.modPower = 0;
    o.modToughness = 0;
    if (o.switched) o.switched = undefined;
    o.tempKeywords = [];
    o.deathtouched = false;
    o.attachedTo = undefined;
    o.loyalty = 0;
    o.shield = undefined;
    o.counteredTurn = undefined;
    o.monstrous = undefined;
    if (o.wasCast !== undefined) o.wasCast = undefined;
    if (o.handCast !== undefined) o.handCast = undefined;
    if (o.slipUntil !== undefined) o.slipUntil = undefined;
    if (o.okoyeTurn !== undefined) o.okoyeTurn = undefined;
    if (o.finality !== undefined) o.finality = undefined;
    if (o.modesUsed !== undefined) o.modesUsed = undefined;
    if (o.charge !== undefined) o.charge = undefined;
    if (o.linked !== undefined) {
      // Goads that last while this permanent stays (Kang, Koloth) end.
      for (const lid of o.linked) {
        const l = s.objects[lid];
        if (l?.goaded && l.goaded.until >= LASTING) l.goaded = undefined;
      }
      o.linked = undefined;
    }
    o.counterKeywords = undefined;
    o.returnTurn = undefined;
    o.dmgToCounters = undefined;
    o.xPaid = undefined;
    if (o.animated) o.animated = undefined;
    if (o.endCounters) o.endCounters = undefined;
    if (o.drawDmgTurn !== undefined) o.drawDmgTurn = undefined;
    if (o.goaded) o.goaded = undefined;
    if (o.exerted) o.exerted = undefined;
    if (o.manaUntil !== undefined) o.manaUntil = undefined;
    if (o.heldMute) o.heldMute = undefined;
    if (o.unearthed) o.unearthed = undefined;
    if (o.enchantedPlayer !== undefined) o.enchantedPlayer = undefined;
    if (o.returnTurn2 !== undefined) o.returnTurn2 = undefined;
    if (o.commandEnd) o.commandEnd = undefined;
    if (o.mustAttackP) o.mustAttackP = undefined;
    o.goalTurn = undefined;
    o.vowFor = undefined;
    o.grantP = o.grantT = 0;
    o.grantKw = undefined;
    o.noAttack = o.noBlock = false;
    o.chosen = undefined;
    o.tmpTypes = undefined;
    o.tmpBase = undefined;
    o.exileEnd = false;
    o.tmpProtection = undefined;
    o.mirror = false;
    if (o.copyUnder) o.copyUnder = undefined;
    o.crewed = false;
    o.grantTypes = undefined;
    o.blank = false;
    o.stun = 0;
    o.hidden = undefined;
    o.phasedUntil = undefined;
    o.cell = undefined;
    o.lore = undefined;
    // Control taken "for as long as you control" this object ends.
    for (const key in s.objects) {
      const h = s.objects[key] as GameObject;
      if (h.ctrlHeldBy === id) returnControl(s, h);
    }
    if (o.realOwner !== undefined) {
      o.owner = o.realOwner;
      o.realOwner = undefined;
      o.ctrlHeldBy = undefined;
      p = player(s, o.owner);
    }
    // Imprinted cards stay in exile, no longer shown under this permanent.
    for (const key in s.objects) {
      const h = s.objects[key] as GameObject;
      if (h.imprintedOn === id) h.imprintedOn = undefined;
    }
    if (o.def.holdsExile) {
      for (const key in s.objects) {
        const h = s.objects[key] as GameObject;
        if (h.heldBy !== id) continue;
        h.heldBy = undefined;
        if (removeIfIn(player(s, h.owner).exile, h.id)) place(s, h.id, 'battlefield', 'exile');
      }
    }
  }
  if (from === 'battlefield' && o.melded !== undefined) {
    const other = o.melded;
    o.melded = undefined;
    const q = s.objects[other] && player(s, obj(s, other).owner);
    if (q && to !== 'battlefield' && removeIfIn(q.exile, other)) place(s, other, to, 'exile');
  }
  if (o.isToken && to !== 'battlefield') {
    delete s.objects[id];
    return;
  }
  // A commander put into a graveyard, exile, hand or library: its owner may put it into the command zone instead (903.9). Asked in sba.
  if (o.isCommander && from !== 'command' && (to === 'graveyard' || to === 'exile' || to === 'hand' || to === 'library')) s.cmdMoved = [...(s.cmdMoved ?? []).filter((x) => x.id !== id), { id, zone: to }];
  if (toBottom && to === 'library') p.library.unshift(id);
  else p[to].push(id);
  if (to !== 'battlefield') o.bonusCounters = o.artMana = undefined;
  if (backToHand && to === 'graveyard' && removeIfIn(p.graveyard, id)) {
    p.hand.push(id);
    log(s, `${o.def.name} returns to its owner's hand`);
  }

  if (to === 'battlefield') {
    // "Enter as a copy": it becomes the copy first and then enters, so everything below sees the copy (707.5).
    if (asCopies || askEnterCopy(s, o, o.owner, from)) {
      o.summoningSick = true;
      if (asCopies) o.copyPending = true;
    }
    else {
      if (o.def.room) setDoors(s, o, [from === 'stack' && !!o.wasCast && !rightHalf, from === 'stack' && !!o.wasCast && rightHalf]);
      if (o.def.daybound && s.dayNight === 'night' && o.def.back && !o.frontDef) backUp(o);
      entered(s, o, from);
    }
    if (from !== 'stack' && (o.def.attach || o.def.enchantOpponent) && o.attachedTo === undefined && o.enchantedPlayer === undefined && onBattlefield(s, o)) auraHost(s, o);
  }
  if (zombieFor) zombieToken(s, zombieFor.id);
  if (pattern) doubleToken(s, o, pattern);
  // Donatello, the Brains: a Mutagen token comes with the tokens created together, once for each Donatello already there.
  if (to === 'battlefield' && from === 'stack' && o.isToken && !mutagenNow.has(p.id)) {
    const more = p.battlefield.filter((x) => x !== id && obj(s, x).def.mutagenWithTokens && !obj(s, x).blank).length;
    if (more) {
      mutagenNow.add(p.id);
      for (let k = 0; k < more; k++) mutagenMates.push([createMutagen(s, p.id).id, id]);
    }
  }
}

/** Crafty Cutpurse: a token an opponent of its controller would create this turn is created by that controller instead, each effect once. */
function stealToken(s: GameState, o: GameObject): void {
  const by = o.owner;
  const left = new Map(apnap(s).map((q) => [q.id, q.cutpurse?.turn === s.turn ? q.cutpurse.n : 0]));
  for (;;) {
    const thief = [...left].find(([id, n]) => n > 0 && id !== o.owner)?.[0];
    if (thief === undefined) break;
    left.set(thief, (left.get(thief) as number) - 1);
    o.owner = thief;
  }
  if (o.owner === by) return;
  stolenTokens.push(o.id);
  log(s, `P${o.owner} gets the ${o.def.name} token instead of P${by} (Crafty Cutpurse)`);
}

/** Esix: the first tokens you create on each of your turns may be copies of a creature. True when this token waits for that choice. */
function esixAsks(s: GameState, o: GameObject): boolean {
  const p = player(s, o.owner);
  const open = s.upToAsks.find((a) => a.goal === 'esix' && a.player === p.id);
  // Tokens created together share one choice.
  if (open) {
    open.carry = [...(open.carry ?? []), o.id];
    return true;
  }
  if (s.active !== p.id || p.tokenTurn === s.turn) return false;
  const esix = p.battlefield.map((x) => obj(s, x)).find((x) => x.def.tokensAsCopies && !x.blank);
  if (!esix) return false;
  const pool = battlefieldCreatures(s).filter((c) => c.id !== esix.id && !c.copyPending);
  if (!pool.length) return false;
  // Copies of a legendary creature you control (or of Esix) only trade with it; a copy must be worth more than the token.
  const dup = (c: GameObject) => Number(!!c.def.legendary && p.battlefield.some((x) => obj(s, x).def.name === c.def.name));
  const order = pool.sort((a, b) => dup(a) - dup(b) || cardWorth(b) - cardWorth(a) || a.id - b.id);
  const first = order[0] as GameObject;
  const good = !dup(first) && first.def.power + first.def.toughness > Math.max(3, o.def.power + o.def.toughness);
  askCards(s, p.id, esix.def.name, 'esix', order.map((c) => c.id), good ? [first.id] : [], 1, { source: esix.id, carry: [o.id], names: [o.def.name] });
  return true;
}

/** Adrix and Nev: twice that many tokens are created instead. What entered in the same event was not there yet to double anything. */
function doubleToken(s: GameState, o: GameObject, pattern: GameObject): void {
  const p = player(s, o.owner);
  const n = p.battlefield.filter((x) => x !== o.id && obj(s, x).def.tokenDouble && !obj(s, x).blank && !obj(s, x).copyPending && !enteredNow.includes(x)).length;
  if (!n) return;
  twinning = true;
  try {
    for (let k = 1; k < 2 ** Math.min(n, 6); k++) {
      const twin = newObject(s, pattern.def, o.owner, true);
      const { id } = twin;
      Object.assign(twin, pattern, { id, owner: o.owner, tempKeywords: [...pattern.tempKeywords] });
      place(s, id, 'battlefield', 'stack');
      if (stolenTokens.includes(o.id)) stolenTokens.push(id);
      if (s.objects[id]) tokenMates.push({ twin: id, model: o.id, was: { ...o } });
    }
  } finally {
    twinning = false;
  }
}

/** What stays each token's own when the rest of the effect is copied to the additional token. */
const OWN_FIELDS = new Set<string>(['id', 'counters', 'minus', 'counteredTurn', 'stamp', 'moves']);

/** Everything the effect did to a token since it was created (tapped, attacking, haste, sacrificed later) is true of the additional ones too. */
function syncTokens(s: GameState): void {
  for (const { twin, model, was } of tokenMates) {
    const a = s.objects[twin];
    const b = s.objects[model];
    if (!a || !b) continue;
    const from = b as unknown as Record<string, unknown>;
    const old = was as unknown as Record<string, unknown>;
    const to = a as unknown as Record<string, unknown>;
    for (const key of new Set([...Object.keys(from), ...Object.keys(old)])) {
      if (OWN_FIELDS.has(key) || from[key] === old[key]) continue;
      to[key] = Array.isArray(from[key]) ? [...(from[key] as unknown[])] : from[key];
    }
    const at = s.combat?.attackers.find((x) => x.id === model);
    if (s.combat && at && !s.combat.attackers.some((x) => x.id === twin)) s.combat.attackers = [...s.combat.attackers, { ...at, id: twin }];
  }
  if (tokenMates.length) tokenMates = [];
  // A stolen token isn't attacking when its controller isn't the attacking player, and who would have sacrificed it can't (Crafty Cutpurse).
  for (const id of stolenTokens) {
    const o = s.objects[id];
    if (!o) continue;
    o.sacEnd = o.sacEndCombat = undefined;
    if (s.combat && o.owner !== s.active) s.combat.attackers = s.combat.attackers.filter((x) => x.id !== id);
  }
  if (stolenTokens.length) stolenTokens = [];
}

/** A Mutagen token (111.10v): "{1}, {T}, Sacrifice this token: Put a +1/+1 counter on target creature. Activate only as a sorcery." */
function createMutagen(s: GameState, owner: number): GameObject {
  const def: CardDef = {
    id: 'token:Mutagen', name: 'Mutagen', type: 'artifact', typeLine: 'Token Artifact — Mutagen', cost: { generic: 0 }, power: 0, toughness: 0,
    text: '{1}, {T}, Sacrifice this token: Put a +1/+1 counter on target creature. Activate only as a sorcery.',
    activated: [{ mana: { generic: 1 }, tap: true, sacrifice: true, sorcery: true, target: 'creature', effects: [{ k: 'counters', n: 1 }] }],
  };
  const tok = newObject(s, def, owner, true);
  place(s, tok.id, 'battlefield', 'stack');
  return tok;
}

/** What the effect says about the tokens it creates (tapped, gone at a later time) is true of Donatello's Mutagen too. */
function syncMutagens(s: GameState): void {
  for (const [mine, model] of mutagenMates) {
    const a = s.objects[mine];
    const b = s.objects[model];
    if (!a || !b) continue;
    if (b.tapped && !b.def.entersTapped) a.tapped = true;
    if (b.sacEnd) a.sacEnd = true;
    if (b.exileStep) a.exileStep = true;
    if (b.exileEnd) a.exileEnd = true;
    if (b.sacEndCombat) a.sacEndCombat = true;
  }
  if (mutagenMates.length) mutagenMates = [];
}

/** An Aura put onto the battlefield without being cast enters attached to what its controller chooses (303.4f); the engine's pick is on it at once. */
/** What Imprisoned in the Moon can enchant. */
const landOrWalker = (o: GameObject): boolean => isCreature(o) || o.def.type === 'land' || o.def.type === 'planeswalker';

function auraHost(s: GameState, o: GameObject): void {
  const mine = o.owner;
  const good = !o.def.grants?.cantAttack && !o.def.grants?.cantBlock && !o.def.grants?.loseAll && !o.def.grants?.blank && !o.def.grants?.imprison && !o.def.grants?.frozenUnlessMonarch;
  if (o.def.enchantOpponent) {
    const foes = s.players.filter((q) => !q.eliminated && q.id !== mine).sort((a, b) => a.life - b.life || a.id - b.id).map((q) => -(q.id + 1));
    if (!foes.length) return;
    o.enchantedPlayer = -(foes[0] as number) - 1;
    if (foes.length > 1) askCards(s, mine, o.def.name, 'auraHost', foes, foes.slice(0, 1), 1, { source: o.id, exact: true });
    return;
  }
  const wide = o.def.attach === 'creatureLandWalker';
  const pool = wide ? s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield.map((x) => obj(s, x))).filter((c) => landOrWalker(c)) : battlefieldCreatures(s);
  const hosts = pool.filter((c) => c.id !== o.id && !protectedFrom(c, o, s) && (wide || o.def.attach === 'creature' || (o.def.attach === 'ownCreature') === (c.owner === mine)));
  const order = hosts.sort((a, b) => Number(b.owner === mine) * (good ? 1 : -1) - Number(a.owner === mine) * (good ? 1 : -1) || creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
  if (!order.length) return;
  o.attachedTo = (order[0] as GameObject).id;
  if (order.length > 1) askCards(s, mine, o.def.name, 'auraHost', order.map((c) => c.id), [o.attachedTo], 1, { source: o.id, exact: true });
}

/** A permanent enters the battlefield: what it enters with, and every ability that sees it enter. */
function entered(s: GameState, o: GameObject, from: ZoneName | 'stack'): void {
  const id = o.id;
  const p = player(s, o.owner);
  o.tapped = (o.def.entersTapped ?? false) || (!!o.def.entersTappedUnless && !tappedLandCondition(s, o));
  // A land that enters untapped for a card revealed from the hand: its controller may keep the card secret.
  if (o.tapped && !o.def.entersTapped && o.def.entersTappedUnless && canReveal(s, o)) askMay(s, o.owner, o.def.name, 'revealLand', true, { source: o.id });
  if (typeof o.def.entersCharge === 'number') addCharge(s, o, o.def.entersCharge);
  if (o.def.entersTappedOver !== undefined && p.battlefield.filter((x) => x !== o.id && obj(s, x).def.type === 'land').length > o.def.entersTappedOver) o.tapped = true;
  o.summoningSick = true;
  if (o.def.echo) o.echoDue = true;
  o.enteredTurn = s.turn;
  o.stamp = s.nextItemId++;
  o.damage = 0;
  o.loyalty = o.def.loyalty ?? 0;
  o.loyaltyUsed = false;
  if (o.def.chooseType && o.chosen === undefined) {
    // Chosen as it enters (a land, or a permanent put onto the battlefield): the engine's pick now, which its controller can change.
    o.chosen = chooseFor(s, o);
    const names = o.def.chooseType === 'color' ? COLORS.filter((c) => c !== o.def.chooseNot) : typeChoices(s, p);
    if (o.chosen !== undefined && !names.includes(o.chosen)) names.unshift(o.chosen);
    if (names.length > 1) askName(s, o.owner, o.def.name, 'chosen', names, Math.max(0, names.indexOf(o.chosen ?? '')), { source: o.id });
  }
  if (o.def.chooseMode && o.chosen === undefined) {
    o.chosen = modeFor(s, p, o);
    askName(s, o.owner, o.def.name, 'chosen', o.def.chooseMode, Math.max(0, o.def.chooseMode.indexOf(o.chosen)), { source: o.id });
  }
  if (o.def.type === 'land') p.landInTurn = s.turn;
  if (o.def.entersExile) {
    const cards = p.graveyard.filter((x) => matches(s, obj(s, x), o.def.entersExile)).sort((a, b) => manaValue(obj(s, b).def.cost) - manaValue(obj(s, a).def.cost) || a - b);
    if (cards.length > 1) {
      // It has no size until the card is chosen.
      o.copyPending = true;
      askCards(s, o.owner, o.def.name, 'loreExile', cards, cards.slice(0, 1), 1, { exact: true, source: id });
    } else if (cards.length) loreExile(s, o, cards[0] as number);
  }
  if (o.def.riot) {
    // A choice made as it enters, not a trigger (702.136a). Haste is worth more when it can attack now.
    const now = s.active === p.id && s.step === 'main1';
    askName(s, o.owner, o.def.name, 'riot', ['A +1/+1 counter', 'Haste'], now ? 1 : 0, { source: id });
  }
  if (o.def.entersDrain) runAbility(s, { id: -1, kind: 'trigger', source: id, sourceName: o.def.name, controller: o.owner, target: null, ability: { effects: [{ k: 'sinDrain' }] } });
  if (o.def.entersPayLife && p.life > 0 && !p.sealed) {
    // Any amount of life, 0 too (614.12a, 119.4): the engine's pick keeps 15 life.
    const best = Math.min(10, p.life - 15);
    s.upToAsks.push({ player: o.owner, sourceName: o.def.name, what: 'payX', goal: 'payLife', source: id, ...(best > 0 ? { xBest: best } : {}), candidates: [], max: p.life, n: 0, chosen: [] });
  }
  if (o.def.type !== 'land') {
    p.etbThisTurn++;
    celebrate(s, p);
  }
  // Everything it enters with is put on it at once, so Hardened Scales adds to the total only once.
  let enters = (o.def.entersCounters ? countOf(s, o.owner, o.def.entersCounters) : 0) + (o.def.entersWith ?? 0) + (o.bonusCounters ?? 0);
  o.bonusCounters = undefined;
  for (const sid of p.battlefield) {
    if (sid === id) continue;
    const src = obj(s, sid);
    const eb = src.def.enterBonus;
    if (!eb || src.blank || !matches(s, o, eb.filter, src)) continue;
    let n = eb.power ? Math.max(0, creatureStats(s, src)[0]) : eb.n;
    if (eb.addType && isCreature(o)) o.enterTypes = [...(o.enterTypes ?? []), eb.addType];
    if (eb.perMatching) {
      n = 0;
      for (const xid of p.battlefield) if (xid !== id && matches(s, obj(s, xid), eb.filter, src)) n++;
      n *= eb.n;
    }
    enters += n;
  }
  // Bloodthirst (702.54): counters if an opponent was dealt damage this turn, for each instance (702.54c).
  if (isCreature(o) && s.players.some((q) => q.id !== o.owner && q.dmgTaken > 0)) {
    for (const sid of p.battlefield) {
      const b = obj(s, sid).def.bloodthirst;
      if (sid !== id && b && !obj(s, sid).blank && matches(s, o, b.filter, obj(s, sid))) enters += b.n;
    }
  }
  // Coin of Mastery: a counter for each mana from an artifact spent to cast this creature.
  if (o.artMana && isCreature(o)) for (const sid of p.battlefield) if (sid !== id && obj(s, sid).def.artifactManaCounters && !obj(s, sid).blank) enters += o.artMana;
  o.artMana = undefined;
  addCounters(s, o, enters, o.owner, true);
  addMinus(s, o, (o.def.entersMinus ?? 0) + (o.bonusMinus ?? 0), o.owner, true);
  if (o.bonusMinus !== undefined) o.bonusMinus = undefined;
  for (const t of o.def.triggers ?? []) {
    if (t.on !== 'etb') continue;
    // Squad triggers only if its cost was paid as it was cast (702.157a): `squadTriggers`.
    if (t.effects[0]?.k === 'squad') continue;
    if (t.cond?.kicked && !o.kicked) continue;
    if (t.cond?.wasCast && !o.wasCast) continue;
    if (t.cond?.handCast && !o.handCast) continue;
    if (t.cond?.untapped && o.tapped) continue;
    if (t.cond && !condOk(s, o.owner, t.cond, o)) continue;
    // "Mana value X or less", "half X": the X the permanent was cast with (107.3m), 0 when it wasn't cast.
    if (t.xPaid) queueTrigger(s, o, o.owner, t.targetFilter?.maxMvX ? { ...t, targetFilter: { ...t.targetFilter, maxMvX: undefined, maxMv: o.xPaid ?? 0 } } : t, undefined, undefined, o.xPaid ?? 0);
    else queueTrigger(s, o, o.owner, t);
  }
  if (o.def.saga && o.def.plainSaga) {
    setLore(o, 1);
    queueChapter(s, o);
  } else if (o.def.saga) {
    // Read ahead: its controller chooses the chapter; the engine's pick is the one that helps most right now.
    const foes = s.players.filter((q) => !q.eliminated && q.id !== o.owner).reduce((n, q) => n + q.battlefield.filter((x) => isCreature(obj(s, x))).length, 0);
    const mine = p.battlefield.filter((x) => isCreature(obj(s, x))).length;
    const best = foes >= 2 && foes >= mine * 2 ? 0 : o.def.saga.length - 1;
    // No lore counter until its controller has chosen (the ask comes before anything else happens).
    askName(s, o.owner, o.def.name, 'readAhead', o.def.saga.map((_, k) => `Chapter ${ROMAN[k] ?? k + 1}`), best, { source: o.id });
  }
  // Impending: it enters without being a creature.
  const awake = o.def.type === 'creature' && !o.dormant;
  if (awake && s.players.some((q) => q.id !== o.owner && q.battlefield.some((x) => obj(s, x).def.oppCreaturesEnterTapped))) o.tapped = true;
  if (awake) {
    for (const gid of p.graveyard) {
      const g = obj(s, gid);
      for (const t of g.def.triggers ?? []) {
        if (t.on !== 'creatureEtb' || !t.fromGraveyard) continue;
        if (t.filter && !matches(s, o, t.filter, g)) continue;
        queueTrigger(s, g, p.id, t, undefined, id);
      }
    }
  }
  tellEntered(s, o, from);
  // Theoretical Duplication: a nontoken creature an opponent controls entered this turn.
  if (awake && !o.isToken) for (const q of s.players) if (q.id !== o.owner && !q.eliminated && q.duplications?.turn === s.turn) for (const sid of q.duplications.ids) if (s.objects[sid]) s.pending.push({ source: sid, sourceName: obj(s, sid).def.name, controller: q.id, ability: { effects: [{ k: 'copySubject', mine: true }] }, subject: id });
  // What entered at the same time sees this one enter too (603.6a).
  for (const x of enteredNow) if (x !== id && s.objects[x] && onBattlefield(s, obj(s, x))) tellEntered(s, o, from, x);
  enteredNow.push(id);
}

/** Squad: a permanent spell cast with its squad cost paid x times has entered. */
function squadTriggers(s: GameState, o: GameObject, x: number): void {
  if (o.def.paidTimes?.kind === 'squad' && x > 0) for (const t of o.def.triggers ?? []) if (t.on === 'etb' && t.effects[0]?.k === 'squad') queueTrigger(s, o, o.owner, t, undefined, undefined, x);
}

/** Every permanent's (or only one's) "whenever a ... enters" triggers see `o` enter. */
function tellEntered(s: GameState, o: GameObject, from: ZoneName | 'stack', only?: number): void {
  const id = o.id;
  const awake = o.def.type === 'creature' && !o.dormant;
  if (awake) {
    // "Whenever ~ or another Zombie enters": every player's permanents see every creature enter.
    for (const q of s.players) {
      if (q.eliminated) continue;
      for (const pid of q.battlefield) {
        if (only !== undefined && pid !== only) continue;
        const src = obj(s, pid);
        for (const t of src.def.triggers ?? []) {
          if (t.on !== 'anyEtb') continue;
          if (pid === id && !t.includeSelf) continue;
          if (t.filter && !matches(s, o, t.filter, src)) continue;
          if (t.cond && !condOk(s, q.id, t.cond, src)) continue;
          queueTrigger(s, src, q.id, t, t.subjectPlayer ? { t: 'player', id: o.owner } : undefined, t.effects.some((e) => e.k === 'copySubject' || e.k === 'graft') ? id : undefined);
        }
      }
    }
  }
  const fire = (who: number, on: TriggerOn, exclude?: number) => fireOn(s, who, on, exclude, undefined, o, undefined, only);
  if (o.def.type === 'land') {
    fire(o.owner, 'landfall', id);
    const extra = only !== undefined ? 0 : player(s, o.owner).battlefield.filter((x) => obj(s, x).def.greenwarden).length;
    for (let k = 0; k < extra; k++) fire(o.owner, 'landfall', id);
  }
  if (awake) fire(o.owner, 'creatureEtb', id);
  if (o.isToken && from === 'stack' && o.def.type === 'creature') fire(o.owner, 'youCreateToken');
  fire(o.owner, 'permanentEtb', id);
  if (from === 'graveyard' && o.def.type === 'creature') fire(o.owner, 'gyEnter', id);
  if (o.def.type === 'land') for (const q of s.players) if (q.id !== o.owner && !q.eliminated) fire(q.id, 'oppLandEtb');
}

/** The engine's choice of a permanent's mode as it enters (the Siege enchantments, Serra's Emissary's card type). */
function modeFor(s: GameState, p: Player, o: GameObject): string {
  const names = o.def.chooseMode as string[];
  if (names.includes('Khans')) return p.battlefield.filter((x) => isCreature(obj(s, x))).length >= 3 ? 'Dragons' : 'Khans';
  if (names.includes('Mardu')) return p.battlefield.some((x) => obj(s, x).def.triggers?.some((t) => ATTACK_TRIGGERS.has(t.on))) ? 'Mardu' : 'Jeskai';
  return names[0] as string;
}

/** The engine's choice for "choose a creature type / colour": whatever the controller's cards have most of. */
function chooseFor(s: GameState, o: GameObject): string | undefined {
  const p = player(s, o.owner);
  const tally = new Map<string, number>();
  const bump = (k: string) => tally.set(k, (tally.get(k) ?? 0) + 1);
  for (const id of [...p.library, ...p.hand, ...p.battlefield, ...p.graveyard, ...p.command]) {
    const d = obj(s, id).def;
    if (o.def.chooseType === 'color') colorsOf(d).forEach(bump);
    else if (d.type === 'creature') printedSubtypes(d).forEach(bump);
  }
  let best: string | undefined;
  let n = 0;
  for (const [k, v] of [...tally].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (v > n && k !== o.def.chooseNot) {
      best = k;
      n = v;
    }
  }
  return best;
}

/** Raise the Palisade: creature types on the battlefield, the engine's pick (most of the caster's own creatures) first. */
function palisadeTypes(s: GameState, p: Player): string[] {
  const mine = new Map<string, number>();
  const all = new Set<string>();
  for (const c of battlefieldCreatures(s)) {
    for (const t of subs(c)) {
      all.add(t);
      if (c.owner === p.id) mine.set(t, (mine.get(t) ?? 0) + 1);
    }
  }
  return [...all].sort((a, b) => (mine.get(b) ?? 0) - (mine.get(a) ?? 0) || a.localeCompare(b)).slice(0, 12);
}

/** Creature types a player may name, the engine's own pick first, then the most common ones. */
export function typeChoices(s: GameState, p: Player): string[] {
  const tally = new Map<string, number>();
  for (const id of [...p.library, ...p.hand, ...p.battlefield, ...p.graveyard, ...p.command]) {
    const d = obj(s, id).def;
    if (d.type === 'creature') for (const t of printedSubtypes(d)) tally.set(t, (tally.get(t) ?? 0) + 1);
  }
  return [...tally].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 8).map(([k]) => k);
}

/** True when an 'enters tapped unless ...' land meets its condition (it enters untapped). */
function tappedLandCondition(s: GameState, o: GameObject): boolean {
  const c = o.def.entersTappedUnless as NonNullable<CardDef['entersTappedUnless']>;
  const others = player(s, o.owner).battlefield.filter((id) => id !== o.id).map((id) => obj(s, id));
  const lands = others.filter((x) => x.def.type === 'land');
  if (c.otherLands !== undefined && lands.length >= c.otherLands) return true;
  if (c.basics !== undefined && lands.filter((x) => x.def.basic).length >= c.basics) return true;
  if (c.opponents !== undefined && s.players.filter((p) => !p.eliminated && p.id !== o.owner).length >= c.opponents) return true;
  if (c.oppLands !== undefined && s.players.reduce((n, q) => n + (q.eliminated || q.id === o.owner ? 0 : q.battlefield.filter((id) => obj(s, id).def.type === 'land').length), 0) >= c.oppLands) return true;
  if (c.otherSubtype && others.filter((x) => subtypesOf(x.def).includes(c.otherSubtype!.name)).length >= c.otherSubtype.n) return true;
  if (c.types && lands.some((x) => x.def.landTypes?.some((t) => c.types?.includes(t)))) return true;
  return false;
}

/** True when the hand holds a card that an "as this land enters, you may reveal ..." land asks for. */
function canReveal(s: GameState, o: GameObject): boolean {
  const c = o.def.entersTappedUnless as NonNullable<CardDef['entersTappedUnless']>;
  return player(s, o.owner).hand.some(
    (id) => id !== o.id && (!!obj(s, id).def.landTypes?.some((t) => c.revealTypes?.includes(t)) || (c.revealSubtype !== undefined && subtypesOf(obj(s, id).def).includes(c.revealSubtype))),
  );
}

function move(s: GameState, id: number, from: ZoneName, to: ZoneName): void {
  const o = obj(s, id);
  removeFrom(player(s, o.owner)[from], id);
  place(s, id, to, from);
}

const isCreatureCard = (d: CardDef): boolean => d.type === 'creature' && /\bCreature\b/.test(d.typeLine ?? 'Creature');

/** Reveal from the top until `n` creature cards: they are returned (out of the library); the others go back on top. */
function revealCreatureCards(s: GameState, p: Player, n: number): number[] {
  const found: number[] = [];
  const seen: number[] = [];
  while (p.library.length && found.length < n) {
    const id = p.library.pop() as number;
    (isCreatureCard(obj(s, id).def) ? found : seen).push(id);
  }
  p.library.push(...seen.reverse());
  return found;
}

/** Mass Polymorph: that many creature cards from the library onto the battlefield, the rest shuffled in. */
function revealCreatures(s: GameState, p: Player, n: number, sourceName: string): void {
  const found = revealCreatureCards(s, p, n);
  for (const id of found) place(s, id, 'battlefield', 'library');
  shuffleInPlace(p.library, () => rand(s));
  log(s, `puts ${found.map((id) => obj(s, id).def.name).join(', ') || 'nothing'} onto the battlefield (${sourceName})`);
}

/** A 1/1 colorless Phyrexian Mite artifact creature token with toxic 1 that can't block. */
function mite(s: GameState, owner: number): void {
  const def: CardDef = { id: 'token:Phyrexian Mite', name: 'Phyrexian Mite', type: 'creature', typeLine: 'Token Artifact Creature — Phyrexian Mite', cost: { generic: 0 }, power: 1, toughness: 1, colors: [], toxic: 1, cantBlock: true };
  place(s, newObject(s, def, owner, true).id, 'battlefield', 'stack');
}

/** Amass on this Army: counters, and it is this creature type too. */
function amassOn(s: GameState, me: Player, army: GameObject, n: number, subtype: string): void {
  addCounters(s, army, n, me.id);
  log(s, `amasses ${subtype}s ${n}: ${army.def.name} is ${creatureStats(s, army).join('/')} (P${me.id})`);
  if (!subs(army).includes(subtype)) {
    // Not part of what a copy copies (707.2).
    army.baseDef ??= army.def;
    army.def = { ...army.def, typeLine: `${army.def.typeLine ?? 'Creature —'} ${subtype}` };
  }
}

/** Occult Epiphany: discard these cards, then a Spirit for each card type among them. */
function epiphany(s: GameState, me: Player, ids: number[], sourceName: string): void {
  const kinds = new Set(ids.flatMap((id) => typesOf(obj(s, id))));
  for (const id of ids) move(s, id, 'hand', 'graveyard');
  discarded(s, me, ids);
  for (let k = 0; k < kinds.size; k++) creatureToken(s, me.id, 'Spirit', 1, 1, ['W'], ['flying']);
  log(s, `discards ${ids.length} and creates ${kinds.size} Spirit${kinds.size === 1 ? '' : 's'} (${sourceName})`);
}

/** Dack Fayden: each creature in turn goes to a different opponent; false when there is nothing (left) to ask. */
function askDackTo(s: GameState, me: Player, sourceName: string, cards: number[], seats: number[], resume?: PendingUpTo['resume']): boolean {
  const left = cards.filter((id) => s.objects[id] && me.battlefield.includes(id));
  const open = seats.filter((q) => !player(s, q).eliminated);
  const id = left[0];
  if (id === undefined || !open.length) return false;
  if (open.length === 1) {
    gainControl(s, obj(s, id), open[0] as number);
    return false;
  }
  const best = open.reduce((a, b) => (player(s, b).life < player(s, a).life ? b : a));
  askName(s, me.id, sourceName, 'dackTo', open.map((q) => `player ${q + 1}`), open.indexOf(best), { seats: open, source: id, carry: left, ...(resume ? { resume } : {}) });
  return true;
}

/** Put a card from any player's zone onto the battlefield under `to`'s control. */
function putUnder(s: GameState, id: number, from: ZoneName, to: number): GameObject {
  const o = obj(s, id);
  removeFrom(player(s, o.owner)[from], id);
  if (o.owner !== to) {
    o.realOwner = o.owner;
    o.owner = to;
  }
  place(s, id, 'battlefield', from);
  return o;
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
    crewed: false,
    // Every field exists from the start so all objects share one hidden class (fast cloning).
    attachedTo: undefined,
    grantP: 0,
    grantT: 0,
    grantKw: undefined,
    noAttack: false,
    noBlock: false,
    foretold: undefined,
    faceDown: undefined,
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
    // Declared up front so every object keeps one shape (cloneState stays fast).
    wasCast: undefined,
    hitBy: undefined,
    charge: undefined,
  };
  s.objects[id] = o;
  return o;
}

/** A goad's `until` for goads that last while their source stays on the battlefield. */
const LASTING = 1_000_000;

/** Scute Swarm stops copying itself at this many (its copies double on every land). */
const SCUTE_CAP = 100;

/**
 * Pavel Chekov: instead of drawing, reveal until a land or nonland card (the engine picks the kind it needs) and take it; the
 * others go to the bottom in a random order. Returns false when the engine keeps the plain draw.
 */
function chekovDraw(s: GameState, p: Player): boolean {
  if (p.chekovMode === 'draw') return false;
  const lands = p.battlefield.filter((x) => obj(s, x).def.type === 'land').length + p.hand.filter((x) => obj(s, x).def.type === 'land').length;
  const wantLand = p.chekovMode ? p.chekovMode === 'land' : lands < 5;
  const top = p.library[p.library.length - 1];
  if (top === undefined || (obj(s, top).def.type === 'land') === wantLand) return false;
  const at = p.library.findLastIndex((x) => (obj(s, x).def.type === 'land') === wantLand);
  if (at < 0) return false;
  const found = p.library[at] as number;
  const revealed = p.library.slice(at + 1);
  p.library = p.library.slice(0, at);
  p.hand.push(found);
  shuffleInPlace(revealed, () => rand(s));
  p.library = [...revealed, ...p.library];
  log(s, `reveals until a ${wantLand ? 'land' : 'nonland card'} and takes ${obj(s, found).def.name} instead of drawing`);
  return true;
}

/** Set while a player draws the first card of their draw step (Alhammarret's Archive doesn't double it). */
let drawStepFirst = false;
let archiveDrawing = false;

function draw(s: GameState, p: Player): void {
  if (!drawStepFirst && !archiveDrawing && p.battlefield.some((id) => obj(s, id).def.archive)) {
    archiveDrawing = true;
    try {
      draw(s, p);
    } finally {
      archiveDrawing = false;
    }
  }
  if (!p.eliminated && p.battlefield.some((x) => obj(s, x).def.chekov) && chekovDraw(s, p)) return;
  const id = p.library.pop();
  if (id === undefined) {
    p.drewFromEmpty = true;
    return;
  }
  p.hand.push(id);
  p.drawsThisTurn++;
  if (p.eliminated) return;
  // Molecule Man: the first card drawn each turn, if nonland, can be cast for its miracle cost {0}.
  if (p.drawsThisTurn === 1 && obj(s, id).def.type !== 'land') {
    const mm = p.battlefield.map((x) => obj(s, x)).find((x) => x.def.miracleZero && !x.blank);
    if (mm) queueTrigger(s, mm, p.id, { on: 'youDraw', effects: [{ k: 'miracle' }] }, undefined, id);
  }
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
  pain?: boolean;
  colors: readonly Color[];
  amount: number;
  /** It can make {C}: how much of `amount` (107.4c). Convoke, improvise and lands without colours to offer can't. */
  grey?: number;
  /** Colours it can make to pay a filter land's cost, when they differ from `colors`; null: it can't pay for one. */
  feed?: readonly Color[] | null;
  /** A filter land, and the colours it makes for the mana paid into it. */
  filter?: { kind: 'hybrid' | 'generic' | 'prism'; outs: readonly Color[]; /** Two mana in any combination of `outs` (Orb of Dragonkind). */ any?: boolean };
  /** Made during this payment: mana from a filter land, or what is left of the source that paid for one. */
  made?: 'filter' | 'rest';
  /** Makes one mana of each of its two colours (bounce lands). */
  pair?: boolean;
  /** An artifact tapped for Galazeth Prismari's mana: its own mana ability (a Treasure's sacrifice) isn't used. */
  lent?: boolean;
  /** Extra mana of a type the land produced (Mirari's Wake), already counted in `amount` except for filter lands. */
  bonus?: number;
}

/** Colours among a player's legendary permanents (Plaza of Heroes). */
function legendColors(s: GameState, p: Player): Color[] {
  return [...new Set(p.battlefield.flatMap((x) => (obj(s, x).def.legendary ? colorsNow(obj(s, x)) : [])))];
}

/** Can this source pay for a filter land's ability? */
function canFeed(src: Source, filter: NonNullable<Source['filter']>): boolean {
  if (src.feed === null || src.filter?.kind === 'generic') return false;
  return filter.kind !== 'hybrid' || (src.feed ?? src.colors).some((c) => filter.outs.includes(c));
}

/** A creature that can't use {T} abilities yet (it came under its controller's control this turn). */
function tooNew(s: GameState, o: GameObject): boolean {
  return isCreature(o) && o.summoningSick && !hasKeyword(o, 'haste') && !player(s, o.owner).battlefield.some((id) => obj(s, id).def.abilityHaste);
}

/** A cost with {X} is being paid: Elementalist's Palette taps for its charge counters. */
let chargeForX = false;

/** How much more mana this player's lands make when tapped for mana (Mirari's Wake, Vorinclex). */
export const landBonus = (s: GameState, p: Player): number => p.battlefield.reduce((n, id) => n + (obj(s, id).blank ? 0 : (obj(s, id).def.landManaBonus ?? 0)), 0);

/** Convoke, printed on the spell or given to creature spells (Dazzling Theater). */
const hasConvoke = (s: GameState, p: Player, o: GameObject): boolean => !!o.def.convoke || (o.def.type === 'creature' && p.battlefield.some((id) => obj(s, id).def.creaturesConvoke && !obj(s, id).blank));

function manaSources(s: GameState, playerId: number, exclude?: number, forObj?: GameObject, abilityOf?: GameObject): Source[] {
  const p = player(s, playerId);
  const out: Source[] = [];
  let bonus = 0;
  let lands = 0;
  let counterMana = false;
  let artMana = false;
  let lantern = false;
  let elixir = false;
  let made: boolean | undefined;
  let rich = false;
  let foods = false;
  // Galazeth Prismari: artifacts tap for any colour for instants and sorceries.
  const lends = isInstantOrSorcery(forObj?.def) && p.battlefield.some((id) => obj(s, id).def.artifactSpellMana && !obj(s, id).blank);
  for (const id of p.battlefield) {
    const d = obj(s, id).def;
    if (d.abilityHaste) elixir = true;
    if (d.richTreasures && !obj(s, id).blank) rich = true;
    if (d.lanternLands) lantern = true;
    if (d.foodMana && !obj(s, id).blank) foods = true;
    bonus += d.colorlessBonus ?? 0;
    if (d.type === 'land') lands++;
    if (d.counterMana) counterMana = true;
    if (d.artifactCreatureMana) artMana = true;
  }
  const landExtra = landBonus(s, p);
  for (const id of p.battlefield) {
    const o = obj(s, id);
    let m = o.def.mana;
    // Song of Freyalise: "{T}: Add one mana of any color."
    if (o.manaUntil !== undefined && isCreature(o) && (!m || (m.amount === 1 && !m.any))) m = { colors: [], amount: 1, any: true };
    if (rich && m && isTreasure(o.def)) m = { ...m, amount: 2 * m.amount };
    if (lends && lentSource(o, id === exclude, elixir) && (!m || m.sacrifice || m.amount === 1)) {
      out.push({ id, colors: p.identity, amount: 1, lent: true });
      continue;
    }
    // Ninja Pizza: a Food can be sacrificed for mana.
    if (!m && foods && isFood(o)) m = FOOD_MANA;
    if (!m && o.grantMana && isCreature(o)) m = { colors: [o.grantMana], amount: 1 };
    if (!m && counterMana && o.counters > 0 && isCreature(o)) m = { colors: ['G'], amount: 1 };
    if (!m && artMana && isCreature(o) && isArtifact(o.def)) m = { colors: [], amount: 1, onlySpells: { artifact: true } };
    if (!m || (o.tapped && !m.noTap && !m.sacOnly) || id === exclude || o.blank || (m.sacrifice && !canSac(s, o))) continue;
    // Mana Bloom: a charge counter instead of tapping, once each turn.
    if (m.noTap && (o.loyaltyUsed || !o.charge)) continue;
    if (m.unminus && !o.minus) continue;
    if (o.def.type === 'creature' && o.summoningSick && !m.noSick && !m.sacOnly && !elixir && !hasKeyword(o, 'haste')) continue;
    // Elementalist's Palette, paying a cost with {X}: {C} for each charge counter.
    if (m.xCharge && chargeForX && (o.charge ?? 0) > 1) {
      out.push({ id, colors: [], amount: o.charge as number, grey: o.charge as number, feed: null });
      continue;
    }
    const bi = m.bonusIf;
    if (bi && p.battlefield.some((x) => isCreature(obj(s, x)) && creatureStats(s, obj(s, x))[0] >= bi.power)) m = { ...m, amount: bi.amount };
    if (m.perCounter) {
      const n = o.counters + (o.charge ?? 0);
      if (n <= 0) continue;
      m = { ...m, amount: n };
    }
    if (m.perPower) {
      const n = creatureStats(s, o)[0];
      if (n <= 0) continue;
      m = { ...m, amount: n };
    }
    // Orb of Dragonkind's mana, tapped by hand or for a matching spell or ability.
    if (m.only && !(forObj && matches(s, forObj, m.only, o)) && !(m.anyForAbilities && ((!!abilityOf && matches(s, abilityOf, m.only, o)) || (!forObj && !abilityOf)))) continue;
    if (m.onlySpells && forObj && !matches(s, forObj, m.onlySpells, o)) continue;
    if (m.minLands !== undefined && lands < m.minLands) continue;
    if (m.needsLand && !(made ??= p.battlefield.some((x) => { const w = obj(s, x).def; return w.type === 'land' && !!w.mana && !w.mana.needsLand; }))) continue;
    if (m.chosen && !o.chosen) continue;
    if (m.colorIfType && !p.battlefield.some((x) => obj(s, x).def.landTypes?.some((t) => m?.colorIfType?.includes(t)))) m = { ...m, colors: [], any: false };
    const anyHere = m.any || (!!m.anyFor && !!forObj && matches(s, forObj, m.anyFor, o)) || (!!m.anyFor && !!m.anyForAbilities && !!abilityOf && matches(s, abilityOf, m.anyFor, o)) || (o.def.type === 'land' && lantern);
    let colors: readonly Color[] = m.chosen ? [o.chosen as Color] : m.orChosen ? COLORS.filter((c) => m?.colors.includes(c) || c === o.chosen) : anyHere ? p.identity : m.colors;
    if (m.oppColors) colors = oppLandColors(s, playerId);
    if (m.ownLandColors) colors = ownLandColors(s, p);
    if (m.legendColors && !anyHere) colors = legendColors(s, p);
    if (m.uncharge && !o.charge) colors = [];
    if (m.tripleIfCounter && o.counters > 0) m = { ...m, amount: 3 };
    // Eldrazi Temple, Shrine of the Forsaken Gods: {C}{C}, only for some spells and abilities.
    const boosted = !!m.boost && lands >= (m.boost.minLands ?? 0) && ((!!forObj && matches(s, forObj, m.boost.only, o)) || (!!m.boost.abilities && !!abilityOf && matches(s, abilityOf, m.boost.only, o)));
    if (boosted) m = { ...m, amount: (m.boost as NonNullable<ManaSource['boost']>).amount };
    if (m.colorIfArtifact && !p.battlefield.some((x) => isArtifact(obj(s, x).def))) colors = [];
    // Filter lands (a land that taps for any colour anyway, Chromatic Lantern, needs no filtering).
    const filter = m.filter && (!anyHere || m.any) ? { kind: m.filter, outs: colors, ...(m.any && m.filter === 'generic' ? { any: true } : {}) } : undefined;
    if (filter) colors = [];
    // Mana with a spending limit can't pay for a filter land: such a source gives its unlimited mana.
    const feed = m.only || boosted ? null : m.anyFor && anyHere && !(o.def.type === 'land' && lantern) ? (m.legendColors ? legendColors(s, p) : m.colors) : undefined;
    const extra = o.def.type === 'land' ? landExtra : 0;
    // Mana of any colour with no colour to make isn't {C}; pain lands, filter lands and lands with limited colours tap for {C} too.
    const grey = (m.colors.length === 0 && !m.any && !m.chosen && !m.oppColors && !m.ownLandColors && !m.legendColors) || m.pain || m.uncharge || m.colorIfArtifact || m.colorIfType || (!!filter && filter.kind !== 'generic') || (!!m.anyFor && m.colors.length === 0);
    out.push({ id, colors, amount: m.amount + extra + (!m.any && colors.length === 0 && !m.chosen && !m.sacOnly ? bonus : 0), ...(grey ? { grey: m.amount + extra + (m.sacOnly ? 0 : bonus) } : {}), ...(extra ? { bonus: extra } : {}), ...(m.pain ? { pain: true } : {}), ...(filter ? { filter } : {}), ...(m.pair && !anyHere ? { pair: true } : {}), ...(feed !== undefined ? { feed } : {}) });
  }
  // Most restrictive sources first, so flexible ones stay available.
  // Foods last of all: their life is worth more than one mana.
  // Mana Bloom's counters don't come back either.
  const food = (x: Source) => Number((foods && !x.lent && !obj(s, x.id).def.mana && isFood(obj(s, x.id))) || !!obj(s, x.id).def.mana?.noTap);
  // Pyromancer's Goggles pay first for a red instant or sorcery, and later than the rest for anything else.
  const red = isInstantOrSorcery(forObj?.def) && colorsOf(forObj!.def).includes('R');
  // Eldrazi Spawn and Scions are creatures: sacrificed only when nothing else pays.
  const spawn = (x: Source) => Number(!x.lent && isCreature(obj(s, x.id)) && !!obj(s, x.id).def.mana?.sacrifice);
  const gog = (x: Source) => (obj(s, x.id).def.mana?.goggles ? (red ? -1 : 1) : 0);
  return out.sort((a, b) => spawn(a) - spawn(b) || food(a) - food(b) || gog(a) - gog(b) || a.colors.length - b.colors.length || a.id - b.id);
}

const FOOD_MANA: ManaSource = { colors: [], any: true, amount: 1, sacrifice: true };
const isFood = (o: GameObject): boolean => /\bFood\b/.test(o.def.typeLine ?? '');

/** The mana ability a permanent uses: its own, or the one Ninja Pizza gives a Food. */
const manaOf = (s: GameState, o: GameObject): ManaSource | undefined => o.def.mana ?? (isFood(o) && player(s, o.owner).battlefield.some((id) => obj(s, id).def.foodMana && !obj(s, id).blank) ? FOOD_MANA : undefined);

const isTreasure = (d: CardDef): boolean => /\bTreasure\b/.test(d.typeLine ?? '');

/** An artifact that can tap for the mana Galazeth Prismari lends it. */
function lentSource(o: GameObject, excluded: boolean, haste: boolean): boolean {
  return isArtifact(o.def) && !o.tapped && !excluded && !o.blank && (!isCreature(o) || !o.summoningSick || haste || hasKeyword(o, 'haste'));
}

/**
 * Untapped mana a player can make right now (lands, rocks, creatures, Treasures): the total, how much of it
 * could be each colour ('C' for sources that make only colourless), and the amount per source.
 */
export function manaAvailable(s: GameState, playerId: number): { total: number; colors: Partial<Record<Color | 'C', number>>; byId: Record<number, number> } {
  const colors: Partial<Record<Color | 'C', number>> = {};
  const byId: Record<number, number> = {};
  let total = 0;
  const srcs = manaSources(s, playerId);
  const feeders = [...srcs, ...poolSources(s, player(s, playerId))];
  for (const src of srcs) {
    // A filter land makes one mana more than it costs, in its colours, when something else can pay for it.
    const fed = !!src.filter && feeders.some((x) => x !== src && canFeed(x, src.filter as NonNullable<Source['filter']>));
    if (src.filter?.kind === 'generic' && !fed) continue;
    const made = fed ? (src.filter as NonNullable<Source['filter']>).outs : src.colors;
    total += src.amount;
    byId[src.id] = src.amount;
    if (made.length === 0) colors.C = (colors.C ?? 0) + src.amount;
    for (const c of made) colors[c] = (colors[c] ?? 0) + (src.pair ? 1 : src.amount);
  }
  return { total, colors, byId };
}

/** The creature the engine would rather grow: one that is hard to block, then the most valuable. */
function bestGrower(s: GameState, all: GameObject[]): GameObject {
  const evades = (o: GameObject) => Number(hasKeyword(o, 'unblockable')) * 3 + Number(hasKeyword(o, 'flying')) * 2 + Number(hasKeyword(o, 'trample') || hasKeyword(o, 'notByLesser') || hasKeyword(o, 'menace'));
  return [...all].sort((a, b) => evades(b) - evades(a) || creatureValue(s, b) - creatureValue(s, a) || a.id - b.id)[0] as GameObject;
}

/** The engine's pick for the next share of divided damage: kill the most valuable creature it can, else hit the weakest opponent, else pile it on. */
function divideBest(s: GameState, a: PendingUpTo, left: number[], rest: number): Extract<Action, { type: 'UpToChoice' }> {
  const assigned = (id: number) => a.chosen.filter((x) => x === id).length;
  // Never the chooser's own creatures or the chooser, unless nothing else is left.
  if (a.goal === 'combatDamage') {
    // Lethal damage to as many blockers as it reaches, the best first; the rest tramples over or goes on the best blocker.
    const src = obj(s, a.source as number);
    const all = left.filter((id) => id !== a.trampleTo).map((id) => obj(s, id)).sort((x, y) => creatureValue(s, y) - creatureValue(s, x) || x.id - y.id);
    const due = all.map((o) => ({ o, n: lethalTo(s, o, src) - assigned(o.id) })).filter((x) => x.n > 0);
    const hit = due.find((x) => x.n <= rest);
    if (hit) return { type: 'UpToChoice', id: hit.o.id, x: hit.n };
    if (due[0]) return { type: 'UpToChoice', id: due[0].o.id, x: rest };
    return { type: 'UpToChoice', id: a.trampleTo ?? (all[0] as GameObject).id, x: rest };
  }
  // Counters: all on the creature most likely to connect.
  if (a.goal === 'divideCounters') return { type: 'UpToChoice', id: bestGrower(s, left.map((id) => obj(s, id))).id, x: rest };
  if (a.goal === 'distribute') {
    const order = left.map((id) => obj(s, id)).sort((x, y) => Number(y.owner === a.player) - Number(x.owner === a.player) || creatureValue(s, y) - creatureValue(s, x) || x.id - y.id);
    return { type: 'UpToChoice', id: (order[0] as GameObject).id, x: rest };
  }
  // Creatures with ward only when there is nothing else to hit: the ward would have to be paid.
  const foes = left.filter((id) => id >= 0).map((id) => obj(s, id)).filter((o) => o.owner !== a.player);
  const easy = foes.filter((o) => !warded(s, o));
  const objs = easy.length ? easy : foes;
  const need = (o: GameObject) => (o.def.type === 'planeswalker' && !o.animated ? o.loyalty : creatureStats(s, o)[1] - o.damage) - assigned(o.id);
  // Those with lethal damage already assigned need no more.
  const kills = objs.filter((o) => need(o) > 0 && need(o) <= rest).sort((x, y) => creatureValue(s, y) - creatureValue(s, x) || x.id - y.id);
  if (kills[0]) return { type: 'UpToChoice', id: kills[0].id, x: need(kills[0]) };
  const players = left.filter((id) => id < 0 && -id - 1 !== a.player).sort((x, y) => player(s, -x - 1).life - player(s, -y - 1).life || y - x);
  if (players[0] !== undefined) return { type: 'UpToChoice', id: players[0], x: rest };
  const top = objs.sort((x, y) => creatureValue(s, y) - creatureValue(s, x) || x.id - y.id)[0];
  return { type: 'UpToChoice', id: top ? top.id : (left[0] as number), x: rest };
}

/** The engine's whole division for a 'divide' ask, target by target: what the sheet starts from. */
export function suggestDivision(s: GameState, ask: PendingUpTo): Record<number, number> {
  const out: Record<number, number> = {};
  const a = { ...ask, chosen: [...ask.chosen] };
  for (let left = a.n - a.chosen.length; left > 0; ) {
    const pick = divideBest(s, a, upToLeft(s, a), left);
    const n = Math.min(left, pick.x ?? 1);
    out[pick.id as number] = (out[pick.id as number] ?? 0) + n;
    a.chosen.push(...Array.from({ length: n }, () => pick.id as number));
    left -= n;
  }
  return out;
}

/** Damage that is still lethal to this creature from that source, for the combat damage sheet. */
export function lethalDamage(s: GameState, target: number, src: number): number {
  return lethalTo(s, obj(s, target), obj(s, src));
}

/** Lands this player may play each turn. */
function landDrops(s: GameState, p: Player): number {
  return p.battlefield.reduce((n, id) => n + (obj(s, id).def.extraLand ?? 0), 1 + (p.moreLands ?? 0));
}

/** The highest power among this player's creatures (0 without any). */
function greatestPower(s: GameState, pid: number): number {
  return Math.max(0, ...battlefieldCreatures(s).filter((c) => c.owner === pid).map((c) => creatureStats(s, c)[0]));
}

/** Playing a card as an ability resolves (hideaway): each way to cast it or the land drop, whatever the timing; then not playing it. */
function playNowActions(s: GameState, a: PendingUpTo): Action[] {
  const p = player(s, a.player);
  const id = a.candidates[0] as number;
  const card = s.objects[id];
  const none: Action = { type: 'UpToChoice' };
  if (!card || !player(s, card.owner).exile.includes(id)) return [none];
  // A land still needs your turn and an unused land drop.
  if (card.def.type === 'land') return s.active === p.id && p.landsPlayed < landDrops(s, p) ? [{ type: 'PlayLand', id }, none] : [none];
  const out: Action[] = [];
  addSpells(s, p, out, true, id);
  if (!out.length) return [none];
  // The engine's own pick first. It plays nothing without a good target, or when X would be 0.
  const mode = card.def.spell?.modes ? modeOptions(card.def.spell)[0] : undefined;
  const ab: Ability = mode ?? card.def.spell ?? { effects: [], target: card.def.attach };
  const aim = ab.target ? autoTarget(s, ab, p.id, id) : null;
  const best = card.def.xCost || (ab.target && !aim) ? undefined
    : out.find((x) => x.type === 'Cast' && (x.mode ?? 0) === 0 && (!aim || JSON.stringify(x.target) === JSON.stringify(aim)));
  return best ? [best, ...out.filter((x) => x !== best), none] : [none, ...out];
}

/** The card of a 'play' ask is being played (or not): the ask is over. */
function endPlayAsk(s: GameState): PendingUpTo | undefined {
  return s.upToAsks[0]?.what === 'play' ? s.upToAsks.shift() : undefined;
}

/** Cards go to the bottom of a library in a random order. */
function bottomRandom(s: GameState, p: Player, ids: number[]): void {
  const rest = ids.filter((id) => removeIfIn(p.library, id));
  shuffleInPlace(rest, () => rand(s));
  p.library.unshift(...rest);
}

/** The engine's vote in a council's dilemma (wild: creatures from the library, free: permanents from hand). */
function stampedeVote(s: GameState, voter: number, caster: number): 0 | 1 {
  const hand = player(s, caster).hand.map((id) => obj(s, id).def).filter((d) => d.type !== 'instant' && d.type !== 'sorcery' && d.type !== 'land');
  const big = hand.some((d) => manaValue(d.cost) >= 5);
  // The caster puts out its big permanents; opponents send it to the library instead.
  if (voter === caster) return big ? 1 : 0;
  return big || hand.length ? 0 : 1;
}

/** Did this creature attack this turn (boast)? */
export function attackedThisTurn(s: GameState, o: GameObject): boolean {
  const a = player(s, o.owner).attacked;
  return !!a && a.turn === s.turn && a.ids.includes(o.id);
}

/** Two creatures fight: each deals damage equal to its power to the other. Foe-Razer Regent's controller's fighters get counters at the next end step. */
function fight(s: GameState, a: GameObject, b: GameObject): void {
  const ap = Math.max(0, creatureStats(s, a)[0]);
  const bp = Math.max(0, creatureStats(s, b)[0]);
  hurtObject(s, b, ap, a.id, a.owner);
  hurtObject(s, a, bp, b.id, b.owner);
  for (const c of [a, b]) {
    const bonus = player(s, c.owner).battlefield.filter((id) => obj(s, id).def.fightBonus).length;
    if (bonus) c.endCounters = (c.endCounters ?? 0) + 2 * bonus;
  }
  log(s, `${a.def.name} fights ${b.def.name}`);
}

/** A card definition with a copy's changes applied (new name, legendary, extra types and keywords, set size, a creature). */
function applyCopyMods(def: CardDef, m: CopyMods | undefined): CardDef {
  if (!m) return def;
  let typeLine = def.typeLine ?? '';
  if (m.creature && def.type !== 'creature') {
    const i = typeLine.indexOf('—');
    typeLine = i >= 0 ? `${typeLine.slice(0, i).trim()} Creature ${typeLine.slice(i)}` : `${typeLine} Creature`;
  }
  if (m.artifact && !/\bArtifact\b/.test(typeLine)) typeLine = typeLine.replace(/(Creature|Enchantment|Land|Planeswalker|$)/, (w) => (w ? `Artifact ${w}` : 'Artifact'));
  const extra = (m.addTypes ?? []).filter((t) => !subtypesOf(def).includes(t));
  if (extra.length) typeLine = typeLine.includes('—') ? `${typeLine} ${extra.join(' ')}` : `${typeLine} — ${extra.join(' ')}`;
  return {
    ...def,
    typeLine,
    ...(m.name ? { name: m.name } : {}),
    ...(m.legendary ? { legendary: true, typeLine: /\bLegendary\b/.test(typeLine) ? typeLine : `Legendary ${typeLine}`.trim() } : {}),
    ...(m.nonLegendary ? { legendary: false, typeLine: typeLine.replace(/^Legendary /, '') } : {}),
    ...(m.addKeywords ? { keywords: [...new Set([...(def.keywords ?? []), ...m.addKeywords])] } : {}),
    ...(m.pt ? { power: m.pt[0], toughness: m.pt[1], dynamicPT: undefined, dynamicPower: undefined } : {}),
    ...(m.creature ? { type: 'creature' as const } : {}),
    ...(m.dynamicPT ? { dynamicPT: m.dynamicPT } : {}),
  };
}

/**
 * What a copy of this permanent copies: what it has become a copy of (a Cursed Mirror that is an Angel is copied as the Angel),
 * without effects that only change it (a Borg, an Insect under Darksteel Mutation).
 * A face-down creature is copied as what everyone sees: a 2/2 with no name or abilities (rule 707.2).
 */
function copiable(o: GameObject): CardDef {
  if (o.mutated) return o.mutated.def;
  // A Room is copied with both halves; a double-faced card with both faces, the same one up (707.8a).
  if (o.doors) return o.baseDef ?? o.def;
  if (o.frontDef && !o.baseDef) return { ...o.def, copyFront: o.frontDef };
  if (o.def.id === 'manifest') return { ...o.def, id: 'face-down-copy', activated: undefined };
  return o.baseDef && o.def.id !== o.baseDef.id ? o.def : (o.baseDef ?? o.def);
}

/** Someone the player controls (Council of Reeds) lets this permanent ignore the legend rule. */
function legendExempt(s: GameState, p: Player, o: GameObject): boolean {
  return p.battlefield.some((id) => {
    const x = obj(s, id).def.noLegendRule;
    return !!x && (!x.creature || isCreature(o)) && (!x.token || o.isToken) && (!x.subtype || subs(o).includes(x.subtype));
  });
}

/**
 * Copying this card with this ask would leave the player with two legendary permanents of one name, so only one could stay.
 * The name and "legendary" are copied unless the copying card says otherwise.
 */
export function copyClash(s: GameState, ask: Pick<PendingUpTo, 'player' | 'source' | 'copyMods' | 'keepName'>, id: number): boolean {
  const model = s.objects[id];
  if (!model || ask.keepName) return false;
  const def = applyCopyMods(copiable(model), ask.copyMods);
  const p = player(s, ask.player);
  return !!def.legendary && p.battlefield.some((x) => {
    const o = obj(s, x);
    return x !== ask.source && !!o.def.legendary && o.def.name === def.name && !legendExempt(s, p, o);
  });
}

/** It becomes a copy until end of turn: then it is again what it is now, which may be a copy too (707.4). */
function copyUntilEnd(o: GameObject): void {
  if (!o.mirror && o.baseDef) o.copyUnder = o.def;
  o.mirror = true;
}

/** "Except its name is Gogo": the name it has apart from a copy until end of turn. */
const nameOf = (o: GameObject): string => (o.copyUnder ?? (o.mirror && o.baseDef ? o.baseDef : o.def)).name;

/** It becomes a copy of the model (its printed card); Kimahri keeps its name, vigilance and its own copy ability. */
function becomeCopy(s: GameState, self: GameObject, model: GameObject, keepName: boolean, mods?: CopyMods, untilEnd = false): void {
  const own = self.baseDef ?? self.def;
  if (untilEnd) copyUntilEnd(self);
  // Its own name and ability: those of what it was so far (a Spark Double that is a Kimahri stays Kimahri).
  const was = self.def;
  const printed = copiable(model);
  let def: CardDef = applyCopyMods({ ...printed }, mods);
  const irma = keepName ? (was.triggers ?? []).filter((t) => t.effects.some((e) => e.k === 'irma')) : [];
  if (irma.length) def = { ...def, name: was.name, triggers: [...(printed.triggers ?? []).filter((t) => !t.effects.some((e) => e.k === 'irma')), ...irma] };
  else if (keepName) {
    const mine = (was.triggers ?? []).filter((t) => t.effects.some((e) => e.k === 'kimahri'));
    def = {
      ...def,
      name: was.name,
      keywords: [...new Set([...(printed.keywords ?? []), 'vigilance' as Keyword])],
      triggers: [...(printed.triggers ?? []).filter((t) => !t.effects.some((e) => e.k === 'kimahri')), ...mine],
    };
  }
  self.baseDef = own;
  self.def = def;
}

/** A 1/1 colourless Borg artifact creature token. */
function borgToken(s: GameState, owner: number): GameObject {
  const def: CardDef = { id: 'token:Borg', name: 'Borg', type: 'creature', typeLine: 'Token Artifact Creature — Borg', cost: { generic: 0 }, power: 1, toughness: 1, colors: [] };
  const t = newObject(s, def, owner, true);
  place(s, t.id, 'battlefield', 'stack');
  return t;
}

/** A creature token for a player, on the battlefield. */
function creatureToken(s: GameState, owner: number, name: string, power: number, toughness: number, colors: Color[], keywords: Keyword[]): GameObject {
  const def: CardDef = { id: `token:${name}`, name, type: 'creature', typeLine: `Token Creature — ${name}`, cost: { generic: 0 }, power, toughness, keywords, colors };
  const t = newObject(s, def, owner, true);
  place(s, t.id, 'battlefield', 'stack');
  return t;
}

/** Colours a player's own lands could produce (Incubation Druid); none means only colourless. */
function ownLandColors(s: GameState, p: Player): Color[] {
  const cs = new Set<Color>();
  for (const id of p.battlefield) {
    const m = obj(s, id).def.mana;
    if (obj(s, id).def.type !== 'land' || !m || m.oppColors) continue;
    for (const c of m.any ? p.identity : m.colors) cs.add(c);
  }
  return COLORS.filter((c) => cs.has(c));
}

/** Colours the lands of a player's opponents could produce (Exotic Orchard). */
function oppLandColors(s: GameState, playerId: number): Color[] {
  const cs = new Set<Color>();
  for (const q of s.players) {
    if (q.eliminated || q.id === playerId) continue;
    for (const id of q.battlefield) {
      const m = obj(s, id).def.mana;
      if (obj(s, id).def.type !== 'land' || !m || m.oppColors) continue;
      for (const c of m.any ? q.identity : m.colors) cs.add(c);
    }
  }
  return COLORS.filter((c) => cs.has(c));
}

const POOL_KEYS = [...COLORS, 'C'] as const;
const poolId = (playerId: number, key: number, k: number): number => -(1 + playerId * 100000 + key * 10000 + k);
/** The pool id "colour" of mana that remembers its source; its number is the index in poolTagged. */
const TAGGED = POOL_KEYS.length;
const fromPoolId = (id: number): { player: number; key: Color | 'C' | undefined; k: number } => {
  const n = -id - 1;
  return { player: Math.floor(n / 100000), key: POOL_KEYS[Math.floor((n % 100000) / 10000)], k: n % 10000 };
};

/** The mana in a player's pool right now (it empties when the step changes). */
export function poolOf(s: GameState, p: Player): Partial<Record<Color | 'C', number>> {
  if (!p.pool) return {};
  if (p.pool.turn === s.turn && (p.pool.step === s.step || p.pool.allTurn)) return p.pool.mana;
  // Leyline Tyrant: red mana stays in the pool as steps, phases and turns end. Omnath, Locus of the Void: what would be lost becomes colorless.
  const red = p.battlefield.some((id) => s.objects[id]?.def.keepRedMana) ? (p.pool.mana.R ?? 0) : 0;
  const grey = p.battlefield.some((id) => s.objects[id]?.def.voidMana && !s.objects[id]?.blank) ? POOL_KEYS.reduce((n, c) => n + (p.pool?.mana[c] ?? 0), 0) - red : 0;
  return { ...(red ? { R: red } : {}), ...(grey ? { C: grey } : {}) };
}

/** The mana in a player's pool that remembers its source (spending limits, Path of Ancestry); not counted by poolOf. */
export function poolTagged(s: GameState, p: Player): PoolTag[] {
  const tags = p.pool?.tagged;
  if (!p.pool || !tags?.length) return [];
  if (p.pool.turn === s.turn && (p.pool.step === s.step || p.pool.allTurn)) return tags;
  const red = p.battlefield.some((id) => s.objects[id]?.def.keepRedMana);
  if (p.battlefield.some((id) => s.objects[id]?.def.voidMana && !s.objects[id]?.blank)) return tags.map((t) => (red && t.color === 'R' ? t : { ...t, color: 'C' as const }));
  return red ? tags.filter((t) => t.color === 'R') : [];
}

/** Replace a player's pool; mana that remembers its source stays unless `tagged` gives a new list. */
function setPool(s: GameState, p: Player, mana: Partial<Record<Color | 'C', number>>, allTurn: boolean, tagged = poolTagged(s, p)): void {
  p.pool = { mana, turn: s.turn, step: s.step, ...(allTurn ? { allTurn: true } : {}), ...(tagged.length ? { tagged } : {}) };
}

/** The pool's mana stays until end of turn (Savage Ventmaw). */
const poolAllTurn = (s: GameState, p: Player): boolean => !!p.pool?.allTurn && p.pool.turn === s.turn;

/** The mana in a pool as sources, one per mana, with negative ids: only what may pay for this spell or ability. */
function poolSources(s: GameState, p: Player, forObj?: GameObject, abilityOf?: GameObject): Source[] {
  const out: Source[] = [];
  const pool = poolOf(s, p);
  const tags = poolTagged(s, p).map((t, k) => ({ t, src: { id: poolId(p.id, TAGGED, k), colors: t.color === 'C' ? [] : [t.color], amount: 1, ...(t.color === 'C' ? { grey: 1 } : {}), ...(t.only ? { feed: null } : {}) } as Source }));
  const usable = (t: PoolTag) => !t.only || (!!forObj && matches(s, forObj, t.only)) || (!!t.abilities && !!abilityOf && matches(s, abilityOf, t.only));
  // Limited mana first, and Path of Ancestry's mana first when it would scry, else last.
  const scries = !!forObj && sharesCommanderType(s, p, forObj);
  const early = (t: PoolTag) => !!t.only || (!!t.ancestry && scries) || (!!t.commanderCast && !!forObj?.isCommander);
  for (const { t, src } of tags) if (usable(t) && early(t)) out.push(src);
  for (const [i, c] of POOL_KEYS.entries()) {
    for (let k = 0; k < (pool[c] ?? 0); k++) out.push({ id: poolId(p.id, i, k), colors: c === 'C' ? [] : [c], amount: 1, ...(c === 'C' ? { grey: 1 } : {}) });
  }
  for (const { t, src } of tags) if (usable(t) && !early(t)) out.push(src);
  return out;
}

/** A creature spell that shares a creature type with its player's commander (Path of Ancestry). */
function sharesCommanderType(s: GameState, p: Player, o: GameObject): boolean {
  if (o.def.type !== 'creature') return false;
  const mine = subs(o);
  return Object.values(s.objects).some((c) => c.isCommander && c.owner === p.id && subs(c).some((t) => mine.includes(t)));
}

/**
 * Mana sources the deciding player can tap by hand, one action per colour each could make. Kept out of
 * legalActions so bots and their simulations never tap mana they do not spend.
 */
/**
 * Attacks and blocks the player can still take back (kept out of legalActions so bots never undo): while
 * declaring, with nothing on the stack, and only when no tax was paid and (for blocks) no block trigger fired.
 */
export function undoActions(s: GameState, playerId: number): Action[] {
  const c = s.combat;
  if (!c || s.status !== 'playing' || s.decider !== playerId || s.stack.length || s.pending.length) return [];
  if (s.step === 'attackers' && !s.window && s.active === playerId) return c.attackers.filter((a) => !a.taxed).map((a): Action => ({ type: 'Unattack', id: a.id }));
  if (s.step === 'blockers' && s.active !== playerId && c.pendingDefenders[0] === playerId) {
    return c.blocks
      .filter((b) => !b.taxed && player(s, playerId).battlefield.includes(b.blocker))
      .map((b): Action => ({ type: 'Unblock', blocker: b.blocker }));
  }
  return [];
}

/**
 * Smaller values of X for the deciding player's X spells: legalActions offers only the largest affordable X
 * (what bots cast), and the player may choose any X from 0 up to it (107.3a, 601.2b). A spell whose {X} can only be 0
 * now, or that can only be cast without its multikicker (702.33c), is listed here alone.
 */
export function xActions(s: GameState, playerId: number): Action[] {
  if (s.status !== 'playing' || s.decider !== playerId) return [];
  const out: Action[] = [];
  const legal = legalActions(s);
  const known = new Set(legal.filter((a) => a.type === 'Cast' && a.x !== undefined).map((a) => JSON.stringify(a)));
  const add = (a: Action) => {
    const key = JSON.stringify(a);
    if (!known.has(key)) out.push(a);
    known.add(key);
  };
  for (const a of legal) {
    if (a.type !== 'Cast' || a.x === undefined) continue;
    // Entrancing Melody: X is its target's mana value.
    if (s.objects[a.id]?.def.spell?.mvX) continue;
    // Strive counts targets: at least one. Every other X can be 0.
    for (let x = s.objects[a.id]?.def.strive ? 1 : 0; x < a.x; x++) add({ ...a, x });
    // X paid in life: any amount up to one less than your life.
    if (s.objects[a.id]?.def.xLife) for (let x = a.x + 1; x < Math.min(player(s, playerId).life, 30); x++) out.push({ ...a, x });
  }
  for (const a of zeroCasts(s, player(s, playerId), legal.some((a) => a.type === 'PassMain'), legal)) add(a);
  return out;
}

/** While addSpells lists the casts with X = 0 only. */
let onlyZero = false;

/** The X spells castable with X = 0, when the player may cast spells at all. */
function zeroCasts(s: GameState, p: Player, sorceryOk: boolean, legal?: Action[]): Action[] {
  if (legal && !legal.some((a) => a.type === 'PassPriority' || a.type === 'PassMain')) return [];
  const out: Action[] = [];
  onlyZero = true;
  try {
    addSpells(s, p, out, sorceryOk);
  } finally {
    onlyZero = false;
  }
  return out.filter((a) => a.type === 'Cast' && a.x === 0);
}

/** Does this X spell do something useful with X = 0: a kicker left unpaid, a body that survives, or an effect besides X? */
export function worthAtZero(d: CardDef): boolean {
  if (d.kickX) return true;
  if (!d.xCost || d.paidTimes) return false;
  if (d.type === 'creature') return !!d.enterAsCopy || d.toughness > 0;
  return !!d.spell?.effects.some((e) => e.k === 'pumpAll' || e.k === 'drawCasts' || e.k === 'hexproofModified' || e.k === 'fightUpTo' || (e.k === 'pump' && !!e.keywords?.length));
}

/** The useful casts with X = 0 a player has now: the app stops for them and marks the card as playable. */
export function usefulZeroCasts(s: GameState, playerId: number): Action[] {
  if (s.status !== 'playing' || s.decider !== playerId) return [];
  const p = player(s, playerId);
  // Nothing to work out for most hands.
  if (![...p.hand, ...p.command, ...p.exile, ...p.graveyard].some((id) => worthAtZero(obj(s, id).def))) return [];
  const legal = legalActions(s);
  return zeroCasts(s, p, legal.some((a) => a.type === 'PassMain'), legal).filter((a) => a.type === 'Cast' && worthAtZero(obj(s, a.id).def));
}

/** Channel: how much life can be paid for mana at once, 1 or 5 (as often as you like), and the engine's own amount. */
function channelAmounts(s: GameState, p: Player): number[] {
  if (p.channelTurn !== s.turn || p.sealed) return [];
  const best = channelBest(s, p);
  return [...new Set([1, 5, ...(best ? [best] : [])])].filter((n) => p.life >= n);
}

/** The engine pays down to 15 life when it holds a spell with {X} to pour the mana into. */
function channelBest(s: GameState, p: Player): number | undefined {
  if (p.channelTurn !== s.turn || p.sealed || p.life <= 15) return undefined;
  const sinks = [...p.hand, ...p.command].some((id) => { const o = obj(s, id); return hasX(o.def) && !!findPayment(s, p.id, castCost(s, o, 0), undefined, o.def.improvise, o); });
  return sinks ? p.life - 15 : undefined;
}

export function manaActions(s: GameState, playerId: number): Action[] {
  if (s.status !== 'playing' || s.mulligan || s.decider !== playerId) return [];
  if (s.discards.length || s.sacrifices.length || s.tapAsks.length || s.pickAsks.length || s.searchAsks.length || s.scryAsks.length || s.upToAsks.length || s.modeAsks.length || s.targetAsks.length) return [];
  const out: Action[] = [];
  const p = player(s, playerId);
  // Pool mana that may pay for a filter land.
  const free = POOL_KEYS.filter((c) => (poolOf(s, p)[c] ?? 0) > 0 || poolTagged(s, p).some((t) => !t.only && t.color === c));
  for (const n of channelAmounts(s, p)) out.push({ type: 'ChannelMana', n });
  const lands = p.battlefield.filter((id) => obj(s, id).def.type === 'land').length;
  for (const src of manaSources(s, playerId)) {
    const f = src.filter;
    const m = obj(s, src.id).def.mana;
    if (src.pair) {
      out.push({ type: 'TapMana', id: src.id, color: src.colors[0] as Color, color2: src.colors[1] as Color });
      if (src.bonus) out.push({ type: 'TapMana', id: src.id, color: src.colors[1] as Color, color2: src.colors[0] as Color });
      continue;
    }
    // Pain lands also tap for {C} without damage, and lands with limited mana without the limit.
    if (f?.kind !== 'generic' && (src.colors.length === 0 || src.pain || m?.anyFor)) out.push({ type: 'TapMana', id: src.id, color: 'C' });
    if (src.grey && src.colors.length > 0 && !src.pain && !m?.anyFor && !f) out.push({ type: 'TapMana', id: src.id, color: 'C' });
    for (const c of src.colors) out.push({ type: 'TapMana', id: src.id, color: c });
    if (m?.boost && lands >= (m.boost.minLands ?? 0)) out.push({ type: 'TapMana', id: src.id, color: 'C', limited: true });
    if (m?.anyFor && tagFilter(obj(s, src.id))) for (const c of p.identity) if (!src.colors.includes(c)) out.push({ type: 'TapMana', id: src.id, color: c, limited: true });
    if (!f) continue;
    const [a, b] = f.outs as [Color, Color];
    for (const pay of free) {
      if (f.kind === 'prism') {
        for (const c of f.outs) out.push({ type: 'TapMana', id: src.id, color: c, pay });
        continue;
      }
      if (m?.any) for (const [i, x] of f.outs.entries()) for (const y of f.outs.slice(i)) out.push({ type: 'TapMana', id: src.id, color: x, color2: y, pay, limited: true });
      else if (f.kind === 'generic') {
        out.push({ type: 'TapMana', id: src.id, color: a, color2: b, pay });
        if (src.bonus) out.push({ type: 'TapMana', id: src.id, color: b, color2: a, pay });
      }
      else if (pay === a || pay === b) for (const [x, y] of [[a, a], [a, b], [b, b]] as const) out.push({ type: 'TapMana', id: src.id, color: x, color2: y, pay });
    }
  }
  // Galazeth Prismari: mana for instants and sorceries from any artifact.
  for (const id of lentArtifacts(s, p)) for (const c of p.identity) out.push({ type: 'TapMana', id, color: c, limited: true });
  return out;
}

/** Tap a mana source by hand: its mana goes to the pool. */
function tapByHand(s: GameState, p: Player, action: Extract<Action, { type: 'TapMana' }>): void {
  if (action.limited && !obj(s, action.id).def.mana?.anyFor && lentArtifacts(s, p).includes(action.id)) {
    // Galazeth Prismari's mana: it pays only for instants and sorceries.
    const from = obj(s, action.id);
    tapForMana(s, Object.assign([action.id], { lent: [action.id] }));
    setPool(s, p, { ...poolOf(s, p) }, poolAllTurn(s, p), [...poolTagged(s, p), { color: action.color, from: action.id, only: { typeAny: ['instant', 'sorcery'] } }]);
    log(s, `taps ${from.def.name} for {${action.color}} (instants and sorceries only)`);
    return;
  }
  const pay: Payment = [action.id];
  const src = manaSources(s, p.id).find((x) => x.id === action.id) as Source;
  if (src.pain && action.color !== 'C') pay.pain = [action.id];
  const o = obj(s, action.id);
  const { name, mana: m } = o.def;
  if (action.limited && m?.boost) {
    // Eldrazi Temple: its second ability, whose mana remembers what it may be spent on.
    const { amount, only, abilities } = m.boost;
    tapForMana(s, pay);
    const tag: PoolTag = { color: 'C', from: action.id, only, ...(abilities ? { abilities: true } : {}) };
    const extra = src.amount - m.amount;
    const mana = { ...poolOf(s, p) };
    if (extra > 0) mana.C = (mana.C ?? 0) + extra;
    setPool(s, p, mana, poolAllTurn(s, p), [...poolTagged(s, p), ...Array.from({ length: amount }, () => tag)]);
    log(s, `taps ${name} for ${'{C}'.repeat(amount)} (limited)`);
    return;
  }
  const only = action.limited ? tagFilter(o) : undefined;
  tapForMana(s, pay);
  const mana = { ...poolOf(s, p) };
  let tagged = poolTagged(s, p);
  if (action.pay !== undefined) {
    // A filter land: one mana from the pool pays for the two it makes.
    const c = action.pay;
    if (mana[c]) mana[c] = (mana[c] as number) - 1;
    else {
      const at = tagged.findIndex((t) => !t.only && t.color === c);
      tagged = tagged.filter((_, k) => k !== at);
    }
    const made = action.color2 ? [action.color, action.color2] : [action.color];
    if (m?.commanderCast) tagged = [...tagged, { color: action.color, from: action.id, commanderCast: m.commanderCast }];
    else if (m?.only) tagged = [...tagged, ...made.map((color): PoolTag => ({ color, from: action.id, only: m.only as CardFilter, ...(m.anyForAbilities ? { abilities: true } : {}) }))];
    else for (const x of made) mana[x] = (mana[x] ?? 0) + 1;
    if (src.bonus) mana[action.color] = (mana[action.color] ?? 0) + src.bonus;
  } else if (src.pair && action.color2) {
    for (const c of [action.color, action.color2]) mana[c] = (mana[c] ?? 0) + 1;
    // The first colour named is the one there is more of.
    if (src.bonus) mana[action.color] = (mana[action.color] ?? 0) + src.bonus;
  } else if (m?.goggles) {
    tagged = [...tagged, ...Array.from({ length: src.amount }, (): PoolTag => ({ color: action.color, from: action.id, goggles: true, ...(p.battlefield.some((id) => obj(s, id).def.artifactManaCounters) ? { artifact: true } : {}) }))];
  } else if (only || m?.ancestry) {
    const tag: PoolTag = { color: action.color, from: action.id, ...(only ? { only } : {}), ...(only && m?.anyForAbilities ? { abilities: true } : {}), ...(m?.ancestry ? { ancestry: true } : {}) };
    // The land's rider doesn't apply to the mana Mirari's Wake adds.
    tagged = [...tagged, ...Array.from({ length: src.amount - (src.bonus ?? 0) }, () => tag)];
    if (src.bonus) mana[action.color] = (mana[action.color] ?? 0) + src.bonus;
  } else if (isArtifact(o.def) && p.battlefield.some((id) => obj(s, id).def.artifactManaCounters)) {
    // Coin of Mastery counts the mana that came from artifacts.
    tagged = [...tagged, ...Array.from({ length: src.amount }, (): PoolTag => ({ color: action.color, from: action.id, artifact: true }))];
  } else mana[action.color] = (mana[action.color] ?? 0) + src.amount;
  setPool(s, p, mana, false, tagged);
  log(s, `taps ${name} for ${action.color2 ? `{${action.color}}{${action.color2}}` : action.color === 'C' ? 'colourless mana' : `{${action.color}}`}`);
}

/** The artifacts a player can tap for Galazeth Prismari's mana. */
function lentArtifacts(s: GameState, p: Player): number[] {
  if (!p.battlefield.some((id) => obj(s, id).def.artifactSpellMana && !obj(s, id).blank)) return [];
  const haste = p.battlefield.some((id) => obj(s, id).def.abilityHaste);
  return p.battlefield.filter((id) => lentSource(obj(s, id), false, haste) && !obj(s, id).def.mana?.anyFor);
}

/** What a land's limited mana may be spent on, with its chosen creature type filled in; undefined while nothing is chosen. */
function tagFilter(o: GameObject): CardFilter | undefined {
  const f = o.def.mana?.anyFor;
  if (!f?.chosen) return f;
  if (!o.chosen) return undefined;
  const { chosen: _, ...rest } = f;
  return { ...rest, subtype: o.chosen };
}

/** Mana sources chosen to pay a cost; `pain` lists painlands that paid for coloured mana. */
/** The sources to tap; `excess`: mana they make beyond the cost (Sol Ring paying {1}), which goes to the pool. */
type Payment = number[] & { pain?: number[]; excess?: Partial<Record<Color | 'C', number>>; /** Sources whose mana paid for a filter land, not for the cost itself. */ fed?: number[]; /** Filter lands that made coloured mana. */ filtered?: number[]; /** Artifacts tapped for Galazeth Prismari's mana, not their own. */ lent?: number[] };

type Paid = { used: Set<Source>; pain: number[]; over: [Color | 'C', number][] };

/** Pay `cost` from these sources: coloured mana from the most restrictive sources first, then generic. */
function payFrom(srcs: Source[], cost: Cost): Paid | null {
  const paid = payInOrder(srcs, cost);
  // Pain lands and the like pay {C} or a colour: another of them may have to make the {C}.
  if (paid || !cost.C) return paid;
  const both = srcs.filter((x) => x.grey && x.colors.length > 0);
  for (let k = 1; k < both.length; k++) {
    const other = payInOrder(srcs, cost, [...both.slice(k), ...both.slice(0, k)]);
    if (other) return other;
  }
  return null;
}

function payInOrder(srcs: Source[], cost: Cost, flexible?: Source[]): Paid | null {
  const used = new Set<Source>();
  const pain: number[] = [];
  /** Mana made beyond the cost. */
  const over: [Color | 'C', number][] = [];
  /** The rest of the mana a source made when it paid for one colour (a bounce land's other colour): already made, so spent first. */
  let halves: Source[] = [];
  // {C} first, from what makes nothing else if possible (107.4c).
  let grey = cost.C ?? 0;
  if (grey > 0) {
    let k = 0;
    for (const src of srcs.filter((x) => x.grey).map((x) => (flexible && x.colors.length ? (flexible[k++] as Source) : x))) {
      if (grey <= 0) break;
      used.add(src);
      grey -= src.grey as number;
      for (let k = 0; k > grey; k--) halves.push({ id: src.id, colors: [], amount: 1, ...(src.feed === null ? { feed: null } : {}) });
    }
    if (grey > 0) return null;
  }
  for (const c of COLORS) {
    let need = cost[c] ?? 0;
    if (need <= 0) continue;
    const spend = () => {
      while (need > 0) {
        const at = halves.findIndex((h) => h.colors.includes(c));
        if (at < 0) break;
        halves = halves.filter((_, k) => k !== at);
        need--;
      }
    };
    spend();
    for (const src of srcs) {
      if (need <= 0) break;
      if (!used.has(src) && src.colors.includes(c)) {
        used.add(src);
        if (src.pair) {
          halves.push({ id: src.id, colors: [src.colors[src.colors[0] === c ? 1 : 0] as Color], amount: 1, ...(src.feed === null ? { feed: null } : {}) });
          for (let k = 0; k < (src.bonus ?? 0); k++) halves.push({ id: src.id, colors: src.colors, amount: 1 });
          need--;
          spend();
          continue;
        }
        if (src.pain) pain.push(src.id);
        need -= src.amount;
        // More than this colour needed: already made, so it helps pay the generic part.
        for (let k = 0; k > need; k--) halves.push({ id: src.id, colors: [c], amount: 1 });
      }
    }
    if (need > 0) return null;
  }
  let generic = cost.generic;
  while (generic > 0 && halves.length) {
    halves.pop();
    generic--;
  }
  for (const h of halves) if (h.feed !== null) over.push([h.colors[0] ?? 'C', 1]);
  // Mana from a filter land is already made: spend it before tapping more.
  const rest = srcs.some((x) => x.made) ? [...srcs.filter((x) => x.id < 0 || x.made), ...srcs.filter((x) => x.id >= 0 && !x.made)] : srcs;
  for (const src of rest) {
    if (generic <= 0) break;
    if (used.has(src)) continue;
    used.add(src);
    generic -= src.amount;
    // A source making more than is left to pay: the rest is spare mana of its (first) colour.
    // Mana restricted to some spells (Dragons, Heroes) is not kept.
    if (generic < 0 && src.feed !== null) over.push([(src.colors[0] ?? 'C') as Color | 'C', -generic]);
  }
  return generic > 0 ? null : { used, pain, over };
}

/** One filter land activation: the land, the source that pays for it, and whether that costs its coloured mana (pain lands). */
interface Filtering {
  land: number;
  from: Source;
  colored: boolean;
}

/**
 * Pay `cost` by activating exactly `depth` filter lands first: each takes one mana from another source (or from an
 * earlier filter land) and makes two. `budget` caps the search, so boards with many filter lands stay fast.
 */
function payFiltering(srcs: Source[], cost: Cost, depth: number, budget: { left: number }, steps: Filtering[] = []): { srcs: Source[]; steps: Filtering[]; paid: NonNullable<ReturnType<typeof payFrom>> } | null {
  if (depth === 0) {
    if (budget.left-- <= 0) return null;
    const paid = payFrom(srcs.filter((x) => x.filter?.kind !== 'generic'), cost);
    return paid && { srcs, steps, paid };
  }
  const tried = new Set<string>();
  for (const land of srcs) {
    const f = land.filter;
    if (!f) continue;
    for (const from of srcs) {
      if (budget.left <= 0) return null;
      if (from === land || !canFeed(from, f)) continue;
      const colors = from.feed ?? from.colors;
      // Lands and sources that are alike give the same result.
      const key = [f.kind, f.outs.join(''), from.id < 0, colors.join(''), from.colors.join(''), from.amount, !!from.pain, from.filter?.outs.join('') ?? '', from.made ?? ''].join('|');
      if (tried.has(key)) continue;
      tried.add(key);
      const colored = f.kind === 'hybrid';
      // A bounce land pays with either colour (one that fits); its other mana is left over.
      for (const paysWith of from.pair ? [0, 1].filter((k) => !colored || f.outs.includes(from.colors[k] as Color)) : [0]) {
        const made: Source[] = f.kind === 'prism' ? [{ id: land.id, colors: f.outs, amount: 1, made: 'filter' as const }] : f.kind === 'hybrid' ? [0, 1].map(() => ({ id: land.id, colors: f.outs, amount: 1, made: 'filter' as const })) : f.any ? [0, 1].map(() => ({ id: land.id, colors: f.outs, amount: 1, made: 'filter' as const })) : f.outs.map((c) => ({ id: land.id, colors: [c], amount: 1, made: 'filter' as const }));
        // Mirari's Wake: one more mana of a colour the filter land made.
        for (let k = 0; k < (land.bonus ?? 0); k++) made.push({ id: land.id, colors: f.outs, amount: 1, made: 'filter' });
        if (from.pair) made.push({ id: from.id, colors: [from.colors[1 - paysWith] as Color], amount: 1, made: 'rest' });
        else if (from.amount > 1) made.push({ id: from.id, colors: colored ? colors.filter((c) => f.outs.includes(c)).slice(0, 1) : colors, amount: from.amount - 1, made: 'rest', ...(!colored && !colors.length && from.grey ? { grey: from.amount - 1 } : {}) });
        const next = srcs.filter((x) => x !== land && x !== from);
        const pool = next.filter((x) => x.id < 0);
        const rest = [...next.filter((x) => x.id >= 0), ...made].sort((a, b) => a.colors.length - b.colors.length);
        const r = payFiltering([...pool, ...rest], cost, depth - 1, budget, [...steps, { land: land.id, from, colored }]);
        if (r) return r;
      }
    }
  }
  return null;
}

/** Could filter lands help pay this at all (enough mana in total, and enough that can be each colour)? */
function filteringMayPay(srcs: Source[], cost: Cost): boolean {
  let total = 0;
  const can: Partial<Record<Color, number>> = {};
  for (const x of srcs) {
    total += x.amount;
    for (const c of x.colors) can[c] = (can[c] ?? 0) + x.amount;
    for (const c of x.filter?.outs ?? []) can[c] = (can[c] ?? 0) + (x.filter?.kind === 'hybrid' || x.filter?.any ? 2 : 1);
  }
  return total >= manaValue(cost) && COLORS.every((c) => (can[c] ?? 0) >= (cost[c] ?? 0));
}

/** Every way to pay the hybrid symbols of a cost, without repeats (the first colours first). */
function hybridWays(cost: Cost): Cost[] {
  const { hybrid, ...plain } = cost;
  let ways: Cost[] = [plain];
  for (const group of hybrid ?? []) {
    const next = new Map<string, Cost>();
    for (const w of ways) {
      for (const k of group) {
        const c: Cost = k === '2' ? { ...w, generic: w.generic + 2 } : { ...w, [k]: (w[k] ?? 0) + 1 };
        next.set([c.generic, c.C ?? 0, ...COLORS.map((x) => c[x] ?? 0)].join(), c);
      }
    }
    ways = [...next.values()];
  }
  return ways;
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
  improvise = false,
  forObj?: GameObject,
  abilityOf?: GameObject,
  /** A permanent given up as part of the same cost: it can't also be sacrificed for mana. */
  keep?: number,
): Payment | null {
  // Elementalist's Palette: its {C} for each charge counter when the cost contains {X}, else (or when that doesn't pay) one mana of any color.
  if (!chargeForX && (cost.hasX || (!!forObj && hasX(forObj.def))) && player(s, playerId).battlefield.some((id) => { const o = obj(s, id); return !!o.def.mana?.xCharge && !o.tapped && (o.charge ?? 0) > 1; })) {
    chargeForX = true;
    const paid = findPayment(s, playerId, cost, exclude, improvise, forObj, abilityOf, keep);
    chargeForX = false;
    if (paid) return paid;
  }
  if (cost.hybrid) {
    for (const way of hybridWays(cost)) {
      const paid = findPayment(s, playerId, way, exclude, improvise, forObj, abilityOf, keep);
      if (paid) return paid;
    }
    return null;
  }
  const srcs = manaSources(s, playerId, exclude, forObj, abilityOf).filter((x) => x.id !== keep || !manaOf(s, obj(s, x.id))?.sacrifice);
  // Inspiring Statuary: nonartifact spells have improvise.
  if (!improvise && forObj && !isArtifact(forObj.def) && forObj.def.type !== 'land') {
    improvise = player(s, playerId).battlefield.some((x) => obj(s, x).def.improviseOthers);
  }
  if (forObj && hasConvoke(s, player(s, playerId), forObj)) {
    // Convoke: each untapped creature pays for {1} or one mana of its colour.
    const have = new Set(srcs.map((x) => x.id));
    for (const id of player(s, playerId).battlefield) {
      const o = obj(s, id);
      if (o.tapped || have.has(id) || !isCreature(o)) continue;
      srcs.push({ id, colors: colorsNow(o), amount: 1 });
    }
  }
  if (improvise) {
    // Improvise: each untapped artifact (summoning sick or not) can pay for {1} of generic mana.
    for (const id of player(s, playerId).battlefield) {
      const o = obj(s, id);
      if (o.tapped || id === exclude || o.def.mana || !isArtifact(o.def) || srcs.some((x) => x.id === id)) continue;
      srcs.unshift({ id, colors: [], amount: 1 });
    }
  }
  // Mana already in the pool (tapped by hand) is spent first: one pseudo-source per mana, with a negative id.
  srcs.unshift(...poolSources(s, player(s, playerId), forObj, abilityOf));
  const lands = srcs.filter((x) => x.filter);
  let paid = payFrom(lands.length ? srcs.filter((x) => x.filter?.kind !== 'generic') : srcs, cost);
  let final = srcs;
  let steps: Filtering[] = [];
  if (!paid && lands.length && filteringMayPay(srcs, cost)) {
    // As few filter lands as possible.
    const budget = { left: 300 };
    for (let n = 1; n <= lands.length && !paid; n++) {
      const r = payFiltering(srcs, cost, n, budget);
      if (r) ({ srcs: final, steps, paid } = r);
    }
  }
  if (!paid) {
    // Galazeth Prismari and Goldspan Dragon: sacrificing Treasures for two mana each pays for more than tapping them.
    const rich = srcs.filter((x) => x.lent && obj(s, x.id).def.mana?.sacrifice && x.id !== keep);
    const own = rich.length ? manaSources(s, playerId, exclude, undefined, abilityOf) : [];
    for (let n = 1; n <= rich.length && !paid; n++) {
      const swap = new Set(rich.slice(0, n).map((x) => x.id));
      final = [...srcs.filter((x) => !swap.has(x.id)), ...own.filter((x) => swap.has(x.id))].filter((x) => x.filter?.kind !== 'generic');
      paid = payFrom(final, cost);
    }
  }
  if (!paid) return null;
  const { used, pain, over } = paid;
  const excess: Partial<Record<Color | 'C', number>> = {};
  const spare = (key: Color | 'C', n: number) => {
    excess[key] = (excess[key] ?? 0) + n;
  };
  for (const [c, n] of over) spare(c, n);
  // Mana made on the way to a filter land and not needed.
  for (const x of final) if (x.made && !used.has(x)) spare((x.colors[0] ?? 'C') as Color | 'C', x.amount);
  const ids = new Set<number>([...used].map((x) => x.id));
  const fed: number[] = [];
  for (const { land, from, colored } of steps) {
    if (!from.made && !ids.has(from.id)) fed.push(from.id);
    ids.add(land).add(from.id);
    if (colored && from.pain) pain.push(from.id);
  }
  const out: Payment = [...ids];
  if (pain.length) out.pain = pain;
  if (Object.keys(excess).length) out.excess = excess;
  if (fed.length) out.fed = fed;
  if (steps.length) out.filtered = steps.map((x) => x.land);
  const lent = [...used].filter((x) => x.lent).map((x) => x.id);
  if (lent.length) out.lent = lent;
  return out;
}

/** An artifact's ability was activated: opponents' "whenever an opponent activates" triggers (Avalanche of Sector 7). */
function artifactActivated(s: GameState, o: GameObject): void {
  for (const q of s.players) {
    if (q.eliminated || q.id === o.owner) continue;
    for (const id of q.battlefield) {
      const src = obj(s, id);
      for (const t of src.def.triggers ?? []) if (t.on === 'oppActivatesArtifact') queueTrigger(s, src, q.id, t, { t: 'player', id: o.owner });
    }
  }
}

/** Vorinclex, Voice of Hunger: lands an opponent tapped for mana won't untap in their controller's next untap step. */
function lockLands(s: GameState, ids: number[]): void {
  const lands = ids.map((id) => obj(s, id)).filter((o) => o.def.type === 'land' && onBattlefield(s, o));
  if (!lands.length) return;
  for (const q of s.players) {
    if (q.eliminated || q.id === (lands[0] as GameObject).owner) continue;
    for (const id of q.battlefield) if (obj(s, id).def.landLock && !obj(s, id).blank) queueRule(s, q.id, obj(s, id), obj(s, id).def.name, 'landLock', `${lands.map((o) => o.def.name).join(', ')} won't untap during the next untap step`, { ids: lands.map((o) => o.id) });
  }
}

function tapForMana(s: GameState, ids: Payment): void {
  for (const id of ids.pain ?? []) {
    const m = obj(s, id).def.mana;
    if (m?.uncharge) obj(s, id).charge = Math.max(0, (obj(s, id).charge ?? 0) - 1);
    else if (m?.payLife) loseLife(s, obj(s, id).owner, 1);
    else damagePlayer(s, obj(s, id).owner, 1);
  }
  lockLands(s, ids.filter((id) => id >= 0));
  // Mana made beyond the cost stays in the pool for this step.
  const first = ids.find((id) => id >= 0);
  if (ids.excess && first !== undefined) {
    const q = player(s, obj(s, first).owner);
    const mana = { ...poolOf(s, q) };
    for (const [c, n] of Object.entries(ids.excess)) mana[c as Color | 'C'] = (mana[c as Color | 'C'] ?? 0) + (n as number);
    setPool(s, q, mana, poolAllTurn(s, q));
  }
  // Mana from the pool: all at once, as the numbers of tagged mana are places in its list.
  const spent = ids.filter((id) => id < 0).map(fromPoolId);
  if (spent.length) {
    const q = player(s, (spent[0] as { player: number }).player);
    const mana = { ...poolOf(s, q) };
    for (const { key } of spent) if (key) mana[key] = (mana[key] ?? 1) - 1;
    const gone = new Set(spent.filter((x) => !x.key).map((x) => x.k));
    setPool(s, q, mana, false, poolTagged(s, q).filter((_, k) => !gone.has(k)));
  }
  for (const id of ids) {
    if (id < 0) continue;
    const o = obj(s, id);
    if (ids.lent?.includes(id)) {
      artifactActivated(s, o);
      o.tapped = true;
      continue;
    }
    if (o.def.mana?.noTap) {
      o.charge = (o.charge ?? 0) - 1;
      o.loyaltyUsed = true;
      continue;
    }
    if (o.def.mana?.nextX) {
      const q = player(s, o.owner);
      q.nextX = { turn: s.turn, n: q.nextX?.turn === s.turn ? q.nextX.n + 1 : 1 };
    }
    if (o.def.mana?.unminus && o.minus) dropCounter(o, 'minus');
    if (o.def.mana?.millOnTap) millCards(s, player(s, o.owner), o.def.mana.millOnTap);
    const made = manaOf(s, o);
    if (made && isArtifact(o.def)) artifactActivated(s, o);
    o.tapped = true;
    becameTapped(s, o);
    if (o.def.mana?.chargeOnTap) addCharge(s, o, 1);
    if (o.def.mana?.grandSummon) {
      const q = player(s, o.owner);
      q.grandSummon = { turn: s.turn, n: q.grandSummon?.turn === s.turn ? q.grandSummon.n + 1 : 1 };
    }
    if (made?.sacrifice) {
      fireOn(s, o.owner, 'youSacrifice', undefined, undefined, o);
      move(s, id, 'battlefield', 'graveyard');
    }
  }
}

/** How much of the mana in this payment for a spell comes from artifacts (Coin of Mastery). */
function artifactManaIn(s: GameState, p: Player, pay: Payment, spell: GameObject): number {
  const srcs = new Map(manaSources(s, p.id, undefined, spell).map((x) => [x.id, x.amount]));
  let n = 0;
  let spare = 0;
  for (const id of pay) {
    if (pay.fed?.includes(id)) continue;
    if (id < 0) {
      const { key, k } = fromPoolId(id);
      if (!key && poolTagged(s, p)[k]?.artifact) n++;
      continue;
    }
    // Convoke and improvise tap permanents without making mana.
    const made = srcs.get(id);
    if (made === undefined || !isArtifact(obj(s, id).def)) continue;
    n += made;
    spare += made - 1;
  }
  // Mana made beyond the cost isn't spent on it.
  const over = Object.values(pay.excess ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  return n - Math.min(spare, over);
}

/** Ninjutsu: each card in hand with ninjutsu, for each unblocked attacker, when the cost is payable. */
function ninjutsuOptions(s: GameState, p: Player): Action[] {
  const combat = s.combat;
  if (!combat || s.active !== p.id) return [];
  const out: Action[] = [];
  const unblocked = combat.attackers.filter((a) => !combat.blocked.includes(a.id) && player(s, p.id).battlefield.includes(a.id));
  for (const id of p.hand) {
    const c = obj(s, id).def.ninjutsu;
    if (!c || !unblocked.length || !findPayment(s, p.id, c)) continue;
    for (const a of unblocked) out.push({ type: 'Ninjutsu', id, attacker: a.id });
  }
  return out;
}

/** Phyrexian mana symbols being paid with 2 life each (107.4f), while costs of one action are worked out. */
let lifePips = 0;

const phyrexianPips = (c: Cost | undefined): number => (c?.phyrexian ? COLORS.reduce((n, x) => n + (c.phyrexian?.[x] ?? 0), 0) : 0);

/** The cost without the Phyrexian symbols paid with life. */
function lessPhyrexian(cost: Cost): Cost {
  if (!lifePips || !cost.phyrexian) return cost;
  const out: Cost = { ...cost };
  let left = lifePips;
  for (const c of COLORS) {
    const n = Math.min(left, cost.phyrexian[c] ?? 0);
    if (!n) continue;
    out[c] = (out[c] ?? 0) - n;
    left -= n;
  }
  return out;
}

/** The same casts or activations with one, two ... Phyrexian symbols paid with life, for the cards that have them. */
function withLife(s: GameState, p: Player, out: Action[], pips: (a: Action) => number, most: number, list: (to: Action[]) => void): void {
  for (let k = 1; k <= most && p.life >= 2 * k && !p.sealed; k++) {
    const more: Action[] = [];
    lifePips = k;
    list(more);
    lifePips = 0;
    for (const a of more) if ((a.type === 'Cast' || a.type === 'Activate') && pips(a) >= k) out.push({ ...a, phy: k });
  }
}

/** Total cost to cast an object, including commander tax. */
/** `base`: an alternative cost paid instead of the mana cost; `extra`: additional costs. Reductions and tax apply to the total (601.2f). */
export function castCost(s: GameState, o: GameObject, x = 0, base?: Cost, extra?: Cost): Cost {
  const tax = o.isCommander && player(s, o.owner).command.includes(o.id) ? 2 * o.castCount : 0;
  let reduce = 0;
  for (const id of player(s, o.owner).battlefield) {
    const r = obj(s, id).def.reduce;
    if (r && matches(s, o, r.filter, obj(s, id))) reduce += r.perCounter ? r.n * obj(s, id).counters : r.n;
  }
  const cutNow = player(s, o.owner).nextSpellCut;
  if (cutNow?.turn === s.turn) reduce += cutNow.n;
  // Zimone, Infinite Analyst: the first spell with {X} each turn, {1} less for each +1/+1 counter on her.
  if (hasX(o.def) && player(s, o.owner).xSpells?.turn !== s.turn) {
    for (const id of player(s, o.owner).battlefield) if (obj(s, id).def.firstXReduce && !obj(s, id).blank) reduce += Math.max(0, obj(s, id).counters);
  }
  // Eminence: from the command zone too.
  const boss = player(s, o.owner);
  for (const id of [...boss.command, ...boss.battlefield]) {
    const em = id !== o.id ? obj(s, id).def.eminence : undefined;
    if (em && matches(s, o, em.filter)) reduce += em.n;
  }
  const sr = o.def.selfReduce;
  if (sr) reduce += sr.per * countOf(s, o.owner, sr.count);
  if (o.def.reduceByArtifactMv) for (const id of player(s, o.owner).battlefield) { const d = obj(s, id).def; if (isArtifact(d) && d.type !== 'creature') reduce += manaValue(d.cost); }
  const ra = o.def.reduceAttacked;
  if (ra && (ra.now ? !!s.combat?.attackers.some((a) => a.target === o.owner) : !!player(s, o.owner).attackedSince)) reduce += ra.n;
  const sri = o.def.selfReduceIf;
  if (sri && s.players.some((q) => q.id !== o.owner && !q.eliminated && !!sri.oppGy && q.graveyard.length >= sri.oppGy)) reduce += sri.n;
  if (sri?.ownGy && player(s, o.owner).graveyard.filter((id) => id !== o.id && matches(s, obj(s, id), sri.ownGy?.filter)).length >= sri.ownGy.n) reduce += sri.n;
  if (sri?.halfLife && s.players.some((q) => !q.eliminated && q.life <= s.startingLife / 2)) reduce += sri.n;
  const me = player(s, o.owner);
  if (me.spellsTurn?.turn === s.turn && me.spellsTurn.n === 1) for (const id of me.battlefield) reduce += obj(s, id).def.secondSpellReduce ?? 0;
  if (o.def.delve && !base) reduce += me.graveyard.filter((id) => id !== o.id).length;
  const rs = o.def.reduceIfSubtype;
  if (rs && player(s, o.owner).battlefield.some((id) => subs(obj(s, id)).includes(rs.subtype))) reduce += rs.n;
  if (me.vox?.turn === s.turn && ((me.vox.creature && o.def.type === 'creature' && isArtifact(o.def)) || (me.vox.craft && subtypesOf(o.def).includes('Spacecraft')))) reduce += s.players.filter((q) => !q.eliminated && q.id !== me.id).length;
  const main = base ?? lessPhyrexian(o.def.cost);
  const printed = extra ? addCosts(main, extra) : main;
  // Squad and replicate: their cost as many times as it is paid.
  const times = o.def.paidTimes;
  const generic = Math.max(0, printed.generic + tax + (o.def.xLife || o.def.strive ? 0 : x * (times ? times.cost.generic : (o.def.xTimes ?? 1))) - reduce);
  const pips = times && x > 0 ? ([...COLORS, 'C'] as const).filter((c) => times.cost[c]) : [];
  if (pips.length) return { ...printed, generic, ...Object.fromEntries(pips.map((c) => [c, (printed[c] ?? 0) + x * (times?.cost[c] ?? 0)])) };
  return generic === printed.generic ? printed : { ...printed, generic };
}

/** Largest X the player can pay for right now (0 when the base cost is not payable). */
export function maxX(s: GameState, playerId: number, o: GameObject): number {
  // X paid in life: enough to kill the toughest opposing creature, never all your life.
  if (o.def.xLife) {
    const life = player(s, playerId).life;
    const sizes = (mine: boolean) => battlefieldCreatures(s).filter((c) => (c.owner === playerId) === mine).map((c) => creatureStats(s, c)[1]);
    const tough = Math.max(0, ...sizes(false)) || Math.max(0, ...sizes(true));
    return findPayment(s, playerId, castCost(s, o, 0), undefined, o.def.improvise, o) ? Math.max(0, Math.min(life - 1, tough)) : 0;
  }
  let x = -1;
  while (x < 25 && findPayment(s, playerId, castCost(s, o, x + 1), undefined, o.def.improvise, o)) x++;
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
      if (isCreature(o)) out.push(o);
    }
  }
  return out;
}

/** Hexproof against opponents, shroud against everyone. */
function shielded(o: GameObject, controller: number): boolean {
  return hasKeyword(o, 'shroud') || (o.owner !== controller && hasKeyword(o, 'hexproof'));
}

/** The card types of an object right now. */
function typesOf(o: GameObject): string[] {
  const line = (o.def.typeLine ?? '').split('—')[0] as string;
  const out = CARD_TYPES.filter((t) => line.includes(t) || o.def.type === t.toLowerCase());
  return isCreature(o) ? [...new Set([...out, 'Creature'])] : out.filter((t) => t !== 'Creature' || !o.dormant);
}
const CARD_TYPES = ['Creature', 'Artifact', 'Enchantment', 'Instant', 'Land', 'Planeswalker', 'Sorcery'];

/** Serra's Emissary: this player (and their creatures) have protection from a card type the source has. */
const typeWarded = (p: Player, src: GameObject | undefined): boolean => !!p.typeWards && !!src && typesOf(src).some((t) => p.typeWards?.includes(t));

/** Protection from a colour the source has. */
function protectedFrom(o: GameObject, src: GameObject | undefined, s?: GameState): boolean {
  if (!src) return false;
  const pr = [...(o.def.protection ?? []), ...(o.tmpProtection ?? [])];
  if (pr.length && colorsNow(src).some((c) => pr.includes(c))) return true;
  if (o.def.protectMulti && !o.blank && colorsNow(src).length > 1) return true;
  if (!s || !isCreature(o)) return false;
  if (typeWarded(player(s, o.owner), src)) return true;
  for (const a of attachmentsOf(s, o)) {
    const g = a.def.grants?.protection;
    if (g && colorsNow(src).some((c) => g.includes(c))) return true;
  }
  return false;
}

/** Every colour this permanent has protection from: printed, until end of turn, and from its Auras and Equipment. */
function protectionColors(s: GameState, o: GameObject): Color[] {
  const out = [...(o.def.protection ?? []), ...(o.tmpProtection ?? [])];
  for (const a of attachmentsOf(s, o)) out.push(...(a.def.grants?.protection ?? []));
  return [...new Set(out)];
}

/** Auras and Equipment attached to this object. */
function attachmentsOf(s: GameState, o: GameObject): GameObject[] {
  const out: GameObject[] = [];
  for (const p of s.players) for (const id of p.battlefield) if (obj(s, id).attachedTo === o.id) out.push(obj(s, id));
  return out;
}

const isEquipment = (d: CardDef): boolean => /\bEquipment\b/.test(d.typeLine ?? '');

/** Ward: an opposing spell or ability that targets this needs the extra mana to be payable. */
/** Ward {n} of a permanent: its own, or given by another permanent (Bronze Guardian). */
function wardOf(s: GameState, o: GameObject): number {
  let w = o.def.ward ?? 0;
  if (isArtifact(o.def)) {
    for (const id of player(s, o.owner).battlefield) {
      const g = obj(s, id).def.wardOthers;
      if (g && id !== o.id) w = Math.max(w, g);
      const c = obj(s, id).def.wardArtifactCreatures;
      if (c && isCreature(o)) w = Math.max(w, c);
    }
  }
  return w;
}

/** What this player could sacrifice for "Ward—Sacrifice a permanent ...", the least useful first. */
const wardFood = (s: GameState, p: Player, f: CardFilter): number[] => p.battlefield.map((id) => obj(s, id)).filter((o) => canSac(s, o) && matches(s, o, f)).sort((a, b) => sacWorth(s, a) - sacWorth(s, b) || a.id - b.id).map((o) => o.id);

/** The ward ask's cost can be paid: the mana, and life only while the payer has at least that much. */
function wardCanPay(s: GameState, a: PendingUpTo): boolean {
  if (a.wardLife && (player(s, a.player).sealed || player(s, a.player).life < a.wardLife)) return false;
  if (a.wardSac && !wardFood(s, player(s, a.player), a.wardSac).length) return false;
  if (a.wardBlight && !blightable(s, player(s, a.player), a.wardBlight).length) return false;
  return !a.xCost || findPayment(s, a.player, a.xCost) !== null;
}

/** Whether `controller` could pay this permanent's ward right now (bots avoid targets they can't pay for). */
export function wardPayable(s: GameState, o: GameObject, controller: number): boolean {
  return wardOk(s, o, controller);
}

function wardOk(s: GameState, o: GameObject, controller: number): boolean {
  if (o.owner === controller) return true;
  if (o.def.wardLife && (player(s, controller).sealed || player(s, controller).life <= o.def.wardLife)) return false;
  if (o.def.wardSac && !wardFood(s, player(s, controller), o.def.wardSac).length) return false;
  if (o.def.wardBlight && !blightable(s, player(s, controller), o.def.wardBlight).length) return false;
  const w = wardOf(s, o);
  return !w || findPayment(s, controller, { generic: w }) !== null;
}

export function enumTargets(s: GameState, spec: TargetSpec, controller: number, source?: number, checkWard = true, filter?: CardFilter): Target[] {
  // Warded permanents are legal targets (ward is a trigger); with `checkWard`, the ones the controller can't pay for come last.
  let out = rawTargets(s, spec, controller, source, false);
  const src = source !== undefined ? s.objects[source] : undefined;
  if ((src && colorsNow(src).length) || (src && s.players.some((p) => p.typeWards))) out = out.filter((t) => (t.t === 'object' ? !protectedFrom(obj(s, t.id), src, s) : t.t !== 'player' || !typeWarded(player(s, t.id), src)));
  if (filter) out = out.filter((t) => t.t !== 'object' || matches(s, obj(s, t.id), filter, src));
  if (!checkWard) return out;
  const payable = (t: Target) => t.t !== 'object' || wardOk(s, obj(s, t.id), controller);
  return [...out.filter(payable), ...out.filter((t) => !payable(t))];
}

function rawTargets(s: GameState, spec: TargetSpec, controller: number, source: number | undefined, checkWard: boolean): Target[] {
  const out: Target[] = [];
  switch (spec) {
    case 'creature':
    case 'opponentCreature':
    case 'ownCreature':
      for (const o of battlefieldCreatures(s)) {
        if (shielded(o, controller)) continue;
        if (checkWard && !wardOk(s, o, controller)) continue;
        if (spec === 'opponentCreature' && o.owner === controller) continue;
        if (spec === 'ownCreature' && o.owner !== controller) continue;
        out.push({ t: 'object', id: o.id });
      }
      break;
    case 'any':
      for (const o of battlefieldCreatures(s)) {
        if (!shielded(o, controller) && (o.owner === controller || !checkWard || wardOk(s, o, controller))) out.push({ t: 'object', id: o.id });
      }
      for (const p of s.players) {
        if (p.eliminated) continue;
        if (!playerShielded(s, p.id, controller)) out.push({ t: 'player', id: p.id });
        for (const id of p.battlefield) {
          if (obj(s, id).def.type === 'planeswalker' && !shielded(obj(s, id), controller)) out.push({ t: 'object', id });
        }
      }
      break;
    case 'player':
    case 'opponent':
      for (const p of s.players) {
        if (p.eliminated || (spec === 'opponent' && p.id === controller)) continue;
        if (playerShielded(s, p.id, controller)) continue;
        out.push({ t: 'player', id: p.id });
      }
      break;
    case 'otherCreature':
      for (const o of battlefieldCreatures(s)) {
        if (o.id === source || shielded(o, controller) || (checkWard && !wardOk(s, o, controller))) continue;
        out.push({ t: 'object', id: o.id });
      }
      break;
    case 'creatureAttackingYou':
      for (const a of s.combat?.attackers ?? []) {
        if (a.target !== controller || !s.objects[a.id]) continue;
        const o = obj(s, a.id);
        if (shielded(o, controller) || (checkWard && !wardOk(s, o, controller))) continue;
        out.push({ t: 'object', id: o.id });
      }
      break;
    case 'defenderCreatureWeaker': {
      const atk = s.combat?.attackers.find((a) => a.id === source);
      const src = source !== undefined ? s.objects[source] : undefined;
      if (!atk || !src) break;
      const limit = creatureStats(s, src)[0] + 1;
      for (const o of battlefieldCreatures(s)) {
        if (o.owner !== atk.target || shielded(o, controller) || (checkWard && !wardOk(s, o, controller))) continue;
        if (creatureStats(s, o)[0] < limit) out.push({ t: 'object', id: o.id });
      }
      break;
    }
    case 'oppHumanOrArtifact':
      for (const q of s.players) {
        if (q.eliminated || q.id === controller) continue;
        for (const id of q.battlefield) {
          const o = obj(s, id);
          if (!(isArtifact(o.def) || (isCreature(o) && subs(o).includes('Human')))) continue;
          if (shielded(o, controller) || (checkWard && !wardOk(s, o, controller))) continue;
          out.push({ t: 'object', id });
        }
      }
      break;
    case 'flyingCreature':
    case 'nonflyingCreature':
      for (const c of battlefieldCreatures(s)) {
        if (hasKeyword(c, 'flying') !== (spec === 'flyingCreature')) continue;
        if (shielded(c, controller) || (c.owner !== controller && checkWard && !wardOk(s, c, controller))) continue;
        out.push({ t: 'object', id: c.id });
      }
      break;
    case 'detour':
      for (const i of s.stack) if (isSpellItem(i)) out.push({ t: 'item', id: i.id });
      for (const q of s.players) {
        if (q.eliminated) continue;
        for (const id of q.battlefield) {
          const o = obj(s, id);
          if (o.def.type === 'land' || shielded(o, controller) || (q.id !== controller && checkWard && !wardOk(s, o, controller))) continue;
          out.push({ t: 'object', id });
        }
        for (const id of q.graveyard) out.push({ t: 'object', id });
      }
      break;
    case 'otherOwnCreature':
      for (const o of battlefieldCreatures(s)) if (o.owner === controller && o.id !== source && !shielded(o, controller)) out.push({ t: 'object', id: o.id });
      break;
    case 'commanderCreature':
      for (const q of s.players) for (const o of q.battlefield.map((id) => obj(s, id))) if (o.isCommander && !shielded(o, controller)) out.push({ t: 'object', id: o.id });
      break;
    case 'commander':
      for (const q of s.players) for (const o of q.battlefield.map((id) => obj(s, id))) if (o.isCommander && !shielded(o, controller)) out.push({ t: 'object', id: o.id });
      break;
    case 'graveyardPermanent':
      for (const id of player(s, controller).graveyard) {
        const t = obj(s, id).def.type;
        if (t !== 'land' && t !== 'instant' && t !== 'sorcery') out.push({ t: 'object', id });
      }
      break;
    case 'permanentOrOpponent':
      out.push(...rawTargets(s, 'permanent', controller, source, checkWard), ...rawTargets(s, 'opponent', controller, source, checkWard));
      break;
    case 'sorcerySpell':
      for (const i of s.stack) if (isSpellItem(i) && spellFace(s, i)?.type === 'sorcery') out.push({ t: 'item', id: i.id });
      break;
    case 'spell':
      for (const i of s.stack) if (isSpellItem(i)) out.push({ t: 'item', id: i.id });
      break;
    case 'opponentInstantSpell':
      for (const i of s.stack) if (isSpellItem(i) && i.controller !== controller && isInstantOrSorcery(spellFace(s, i))) out.push({ t: 'item', id: i.id });
      break;
    case 'spellOrCreature':
      for (const i of s.stack) if (isSpellItem(i)) out.push({ t: 'item', id: i.id });
      for (const o of battlefieldCreatures(s)) if (!shielded(o, controller)) out.push({ t: 'object', id: o.id });
      break;
    case 'ownInstantSpell':
      for (const i of s.stack) {
        if (isSpellItem(i) && i.controller === controller && isInstantOrSorcery(spellFace(s, i))) out.push({ t: 'item', id: i.id });
      }
      break;
    case 'instantSpell':
      for (const i of s.stack) if (isSpellItem(i) && isInstantOrSorcery(spellFace(s, i))) out.push({ t: 'item', id: i.id });
      break;
    case 'singleTargetItem':
      for (const i of s.stack) if (onlyTarget(s, i)) out.push({ t: 'item', id: i.id });
      break;
    case 'stackItem':
      for (const i of s.stack) out.push({ t: 'item', id: i.id });
      break;
    case 'defenderCreature': {
      const atk = s.combat?.attackers.find((a) => a.id === source);
      if (atk) for (const o of battlefieldCreatures(s)) if (o.owner === atk.target && !shielded(o, controller)) out.push({ t: 'object', id: o.id });
      break;
    }
    case 'graveyardCreature':
      for (const id of player(s, controller).graveyard) {
        if (obj(s, id).def.type === 'creature') out.push({ t: 'object', id });
      }
      break;
    case 'graveyardArtifact':
    case 'graveyardArtifactOther':
      for (const id of player(s, controller).graveyard) {
        if (id !== source || spec === 'graveyardArtifact') if (isArtifact(obj(s, id).def)) out.push({ t: 'object', id });
      }
      break;
    case 'graveyardCreatureAny':
      for (const q of s.players) for (const id of q.graveyard) if (obj(s, id).def.type === 'creature') out.push({ t: 'object', id });
      break;
    case 'graveyardCreatureOther':
    case 'graveyardDragon':
    case 'graveyardZombie':
      for (const id of player(s, controller).graveyard) {
        const d = obj(s, id).def;
        if (id === source || (d.type !== 'creature' && !(spec === 'graveyardDragon' && d.type === 'planeswalker' && subtypesOf(d).includes('Ugin')))) continue;
        if (spec === 'graveyardZombie' && !subtypesOf(d).includes('Zombie')) continue;
        if (spec === 'graveyardDragon' && d.type === 'creature' && !subtypesOf(d).includes('Dragon')) continue;
        out.push({ t: 'object', id });
      }
      break;
    case 'graveyardCard':
      for (const q of s.players) for (const id of q.graveyard) out.push({ t: 'object', id });
      break;
    case 'linkedCard': {
      const src = source !== undefined ? s.objects[source] : undefined;
      for (const id of src?.linked ?? []) if (s.objects[id] && player(s, obj(s, id).owner).exile.includes(id)) out.push({ t: 'object', id });
      break;
    }
    case 'playerOrWalker':
      for (const p of s.players) {
        if (p.eliminated) continue;
        if (!playerShielded(s, p.id, controller)) out.push({ t: 'player', id: p.id });
        for (const id of p.battlefield) if (obj(s, id).def.type === 'planeswalker' && !shielded(obj(s, id), controller)) out.push({ t: 'object', id });
      }
      break;
    case 'ownGraveyardCard':
      for (const id of player(s, controller).graveyard) if (id !== source) out.push({ t: 'object', id });
      break;
    case 'tappedCreature':
      for (const o of battlefieldCreatures(s)) {
        if (!o.tapped || shielded(o, controller) || (checkWard && !wardOk(s, o, controller))) continue;
        out.push({ t: 'object', id: o.id });
      }
      break;
    case 'attackingCreature':
      for (const a of s.combat?.attackers ?? []) {
        const o = obj(s, a.id);
        if (shielded(o, controller) || (checkWard && !wardOk(s, o, controller))) continue;
        out.push({ t: 'object', id: a.id });
      }
      break;
    case 'nontokenCreature':
      for (const o of battlefieldCreatures(s)) {
        if (o.isToken || shielded(o, controller) || (checkWard && !wardOk(s, o, controller))) continue;
        out.push({ t: 'object', id: o.id });
      }
      break;
    case 'artifactOrEnchantmentSpell':
      for (const i of s.stack) {
        const d = isSpellItem(i) ? spellFace(s, i) : undefined;
        if (d && (isArtifact(d) || d.type === 'enchantment' || /\bEnchantment\b/.test(d.typeLine ?? ''))) out.push({ t: 'item', id: i.id });
      }
      break;
    case 'creatureOrPlaneswalkerSpell':
      for (const i of s.stack) {
        if (!isSpellItem(i)) continue;
        const t = spellFace(s, i)?.type;
        if (t === 'creature' || t === 'planeswalker') out.push({ t: 'item', id: i.id });
      }
      break;
    case 'creatureSpell':
    case 'noncreatureSpell':
      for (const i of s.stack) {
        if (!isSpellItem(i)) continue;
        const creature = spellFace(s, i)?.type === 'creature';
        if (creature === (spec === 'creatureSpell')) out.push({ t: 'item', id: i.id });
      }
      break;
    case 'opponentCreatureOrWalker':
      for (const q of s.players) {
        if (q.eliminated || q.id === controller) continue;
        for (const id of q.battlefield) {
          const o = obj(s, id);
          if (o.def.type !== 'planeswalker' || isCreature(o) || shielded(o, controller) || (checkWard && !wardOk(s, o, controller))) continue;
          out.push({ t: 'object', id });
        }
      }
      out.push(...rawTargets(s, 'opponentCreature', controller, source, checkWard));
      break;
    case 'opponentSpell':
      for (const i of s.stack) if (isSpellItem(i) && i.controller !== controller) out.push({ t: 'item', id: i.id });
      break;
    default: {
      // Permanent targets on the battlefield, by kind.
      for (const p of s.players) {
        if (p.eliminated) continue;
        for (const id of p.battlefield) {
          const o = obj(s, id);
          if (shielded(o, controller) || (p.id !== controller && checkWard && !wardOk(s, o, controller))) continue;
          const d = o.def;
          const art = isArtifact(d);
          const ench = d.type === 'enchantment' || /\bEnchantment\b/.test(d.typeLine ?? '');
          const ok =
            spec === 'artifact' ? art
            : spec === 'enchantment' ? ench
            : spec === 'artifactOrEnchantment' ? art || ench
            : spec === 'creatureOrEnchantment' ? d.type === 'creature' || ench
            : spec === 'nonartifactCreature' ? d.type === 'creature' && !art
            : spec === 'bigCreature' ? d.type === 'creature' && creatureStats(s, o)[1] >= 4
            : spec === 'artEnchBig' ? art || ench || (d.type === 'creature' && creatureStats(s, o)[0] >= 4)
            : spec === 'permanent' ? true
            : spec === 'artifactCreatureOrWalker' ? art || isCreature(o) || d.type === 'planeswalker'
            : spec === 'creatureOrWalker' ? isCreature(o) || d.type === 'planeswalker'
            : spec === 'creatureLandWalker' ? landOrWalker(o)
            : spec === 'ownPermanent' ? p.id === controller
            : spec === 'opponentNonland' ? p.id !== controller && d.type !== 'land'
            : spec === 'opponentArtifact' ? p.id !== controller && art
            : spec === 'oppArtEnchTapped' ? p.id !== controller && (art || ench || (isCreature(o) && o.tapped))
            : spec === 'powerCreature' ? isCreature(o) && creatureStats(s, o)[0] >= 4
            : spec === 'opponentArtifactOrEnchantment' ? p.id !== controller && (art || ench)
            : false;
          if (ok) out.push({ t: 'object', id });
        }
      }
    }
  }
  return out;
}

function sameTarget(a: Target, b: Target): boolean {
  return a.t === b.t && a.id === b.id;
}

/** Deterministic target choice for triggered abilities (the engine chooses for them). */
function autoTarget(s: GameState, ability: Ability, controller: number, source?: number): Target | null {
  const spec = ability.target;
  if (!spec) return null;
  const options = enumTargets(s, spec, controller, source, true, ability.targetFilter);
  if (options.length === 0) return null;
  const hurts = ability.effects.some((e) => e.k === 'minus' || e.k === 'becomeTreasure' || e.k === 'poisonTo' || e.k === 'swapLife' || (e.k === 'exileLinked' && spec === 'permanent') || ['damage', 'destroy', 'detour', 'exile', 'bounce', 'lose', 'duplicate', 'exileCard', 'chaosWarp', 'dieBurn', 'stunTarget', 'exileHeldWeaker', 'detour', 'landfallDamage', 'punish', 'payXDamage', 'smelt', 'fightTarget', 'copyToken', 'stealMuted', 'stealHeld', 'manifest'].includes(e.k));
  // Venser, Fervent Forger: the best permanent to have twice. Legendary copies only see each other off, and another Venser would never stop.
  const twice = ability.effects.some((e) => e.k === 'copyToken' && e.copies);
  // A token copy of your own legendary permanent only trades with it.
  const doubles = ability.effects.some((e) => e.k === 'copyToken' && !e.mods.nonLegendary);
  const own = source !== undefined ? s.objects[source]?.def.name : undefined;
  const dmg = ability.effects.find((e) => e.k === 'damage');
  const rot = ability.effects.find((e) => e.k === 'minus');
  const bog = ability.effects.some((e) => e.k === 'exileGraveyard');
  const redirect = ability.effects.some((e) => e.k === 'redirect');
  let best: Target | null = null;
  let bestScore = -Infinity;
  for (const t of options) {
    let score: number;
    if (redirect && t.t === 'object') {
      // The biggest attacker coming at you, then your own, then the rest.
      const o = obj(s, t.id);
      const atMe = s.combat?.attackers.some((a) => a.id === t.id && a.target === controller);
      score = creatureValue(s, o) + (atMe ? 2000 : o.owner === controller ? 1000 : 0);
    } else if (t.t === 'object') {
      const o = obj(s, t.id);
      const val = o.def.type === 'creature' ? creatureValue(s, o) : spec === 'ownGraveyardCard' || spec === 'linkedCard' || twice || ability.effects.some((e) => e.k === 'detour') ? 1 + manaValue(o.def.cost) : 1;
      const mine = o.owner === controller;
      if (twice) score = o.def.name === own || o.def.copyOf?.temp ? -2000 : val * (o.def.legendary ? 0.2 : 1);
      // Octavia: a small creature of yours, one that can attack first.
      else if (ability.effects.some((e) => e.k === 'basePT')) score = mine ? 16 - creatureStats(s, o)[0] - creatureStats(s, o)[1] + (o.tapped || o.summoningSick ? 0 : 6) : -1000;
      // Diluvian Primordial: the spell worth the most mana, whoever owns it.
      else if (ability.effects.some((e) => e.k === 'castFreeExile')) score = 1 + manaValue(o.def.cost);
      else if (hurts) {
        const kills = !dmg || dmg.k !== 'damage' || dmg.n >= creatureStats(s, o)[1] - o.damage;
        if (rot?.k === 'minus') score = mine ? -1000 - minusLoss(s, o, rot.n) : (rot.n >= creatureStats(s, o)[1] - o.damage ? (s.stack.length < 15 ? val * 3 : 0) : val) + 1;
        else score = mine ? -1000 : kills ? val * 3 : -500;
      } else score = mine ? val * (doubles && copyClash(s, { player: controller }, t.id) ? 0.1 : 1) : -1000;
    } else if (t.t === 'player') {
      const p = player(s, t.id);
      const mine = p.id === controller;
      // Bojuka Bog: the opponent with the largest graveyard.
      score = bog ? (mine ? -1000 : p.graveyard.length) : hurts ? (mine ? -1000 : 45 - p.life) : mine ? 10 : -10;
    } else if (ability.effects.some((e) => e.k === 'copyTargetSpell' || e.k === 'copyForEach')) {
      // The biggest spell, your own before another player's.
      const it = s.stack.find((x) => x.id === t.id);
      const d = it && isSpellItem(it) ? spellFace(s, it) : undefined;
      score = (d ? manaValue(d.cost) : 0) + (it?.controller === controller ? 20 : 0);
    } else score = 0;
    if (score > bestScore) {
      bestScore = score;
      best = t;
    }
  }
  if (ability.optional && bestScore < 0) return null;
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
    fogSubtype: null,
    extraCombats: 0,
    combatsThisTurn: 0,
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
    discards: [],
    modeAsks: [],
    sacrifices: [],
    tapAsks: [],
    pickAsks: [],
    searchAsks: [],
    scryAsks: [],
    upToAsks: [],
    mulligan: null,
    targetAsks: [],
    combat: null,
    status: 'playing',
    winner: null,
    logging: cfg.log ?? false,
    log: [],
  };

  cfg.decks.forEach((deck, owner) => {
    const given = cfg.commanders?.[owner];
    const leaders = given ? (Array.isArray(given) ? given : [given]) : [];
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
      monarch: false,
      drawsThisTurn: 0,
      gainsThisTurn: 0,
      ownTargetTurn: -1,
      lifeGainedThisTurn: 0,
      preventDamageTurn: -1,
      turns: 0,
      damagedBy: [],
      identity: leaders.length ? COLORS.filter((c) => leaders.some((d) => identityOf(d).includes(c))) : [...COLORS],
      commanderDamage: {},
      etbThisTurn: 0,
      dmgTaken: 0,
    };
    for (const def of deck) p.library.push(newObject(s, def, owner).id);
    for (const def of leaders) {
      const c = newObject(s, def, owner);
      c.isCommander = true;
      p.command.push(c.id);
    }
    s.players.push(p);
  });

  const landCount = (p: Player) => p.hand.filter((id) => obj(s, id).def.type === 'land').length;
  for (const p of s.players) {
    shuffleInPlace(p.library, () => rand(s));
    for (let i = 0; i < handSize; i++) draw(s, p);
    if (cfg.autoMulligan !== false && !cfg.chooseMulligan?.includes(p.id)) {
      let redraws = 0;
      for (let m = 0; m < 2 && (landCount(p) < 2 || landCount(p) > 5); m++) {
        p.library.push(...p.hand);
        p.hand = [];
        shuffleInPlace(p.library, () => rand(s));
        for (let i = 0; i < handSize; i++) draw(s, p);
        redraws++;
      }
      // In a two-player game no redraw is free (103.5c), so the automatic one costs what a chosen one does.
      if (s.players.length === 2) for (let n = 0; n < redraws; n++) p.library.unshift(removeWorst(s, p));
    }
  }
  s.pending = []; // opening draws trigger nothing

  s.active = Math.floor(rand(s) * s.players.length);
  const choosers = s.players.map((p) => p.id).filter((id) => cfg.chooseMulligan?.includes(id));
  if (choosers.length) {
    // The first turn starts once every choosing seat has kept a hand.
    choosers.sort((a, b) => ((a - s.active + s.players.length) % s.players.length) - ((b - s.active + s.players.length) % s.players.length));
    s.mulligan = { seats: choosers, going: [], taken: 0, putBack: 0 };
    s.decider = choosers[0] as number;
    return s;
  }
  beginTurn(s);
  settle(s);
  return s;
}

/** Takes the least useful card out of an opening hand: a land when there are more than four, else the card that costs most. */
function removeWorst(s: GameState, p: Player): number {
  const lands = p.hand.filter((id) => obj(s, id).def.type === 'land');
  const spells = p.hand.filter((id) => !lands.includes(id)).sort((a, b) => manaValue(obj(s, b).def.cost) - manaValue(obj(s, a).def.cost) || a - b);
  const id = (lands.length > 4 ? lands[0] : (spells[0] ?? lands[0])) as number;
  removeFrom(p.hand, id);
  return id;
}

/** Cards to put on the bottom after `taken` mulligans. The first one is free only with more than two players (103.5c). */
export const mulliganCost = (s: GameState, taken: number): number => Math.max(0, taken - (s.players.length > 2 ? 1 : 0));

/** Opening hand choices: Keep (then put cards back after a second or later mulligan), or Mulligan. */
function mulliganActions(s: GameState): Action[] {
  const m = s.mulligan as NonNullable<GameState['mulligan']>;
  const p = player(s, m.seats[0] as number);
  if (m.putBack > 0) return p.hand.map((id) => ({ type: 'PutBack', id }));
  const out: Action[] = [{ type: 'Keep' }];
  if (m.taken < 6) out.push({ type: 'Mulligan' });
  return out;
}

function applyMulligan(s: GameState, action: Action): void {
  const m = s.mulligan as NonNullable<GameState['mulligan']>;
  const p = player(s, m.seats[0] as number);
  // Everyone decides in turn order; then all who take a mulligan take it together, and decide again (103.5).
  const next = () => {
    m.seats.shift();
    if (!m.seats.length && m.going.length) {
      m.taken++;
      for (const id of m.going) {
        const q = player(s, id);
        q.library.push(...q.hand);
        q.hand = [];
        shuffleInPlace(q.library, () => rand(s));
        for (let i = 0; i < 7; i++) draw(s, q);
      }
      s.pending = [];
      m.seats = m.going;
      m.going = [];
    }
    if (m.seats.length) {
      s.decider = m.seats[0] as number;
      return;
    }
    s.mulligan = null;
    beginTurn(s);
    settle(s);
  };
  if (action.type === 'Mulligan') {
    m.going = [...m.going, p.id];
    log(s, `P${p.id} mulligans (${m.taken + 1})`);
    next();
  } else if (action.type === 'Keep') {
    // One card goes back for each mulligan that wasn't free (103.5).
    m.putBack = mulliganCost(s, m.taken);
    log(s, `P${p.id} keeps${m.putBack ? `, putting ${m.putBack} on the bottom` : ''}`);
    if (m.putBack === 0) next();
  } else if (action.type === 'PutBack') {
    // To the bottom of the library, in the order they are put there.
    removeFrom(p.hand, action.id);
    p.library.unshift(action.id);
    m.putBack--;
    if (m.putBack === 0) next();
  }
}

function beginTurn(s: GameState): void {
  const p = player(s, s.active);
  s.step = 'main1';
  s.decider = s.active;
  s.passes = 0;
  s.combat = null;
  p.landsPlayed = 0;
  for (const q of s.players) q.moreLands = undefined;
  phaseIn(s, p);
  // Day and night check what the last turn's player cast (731.2a), before the untap step's untapping.
  if (s.dayNight === 'day' && s.castLastTurn === 0) setDayNight(s, 'night');
  else if (s.dayNight === 'night' && (s.castLastTurn ?? 0) >= 2) setDayNight(s, 'day');
  if (p.sealed) p.sealed = undefined;
  // Unwinding Clock: other players' artifacts untap during this untap step too.
  for (const q of s.players) {
    if (q.eliminated || q.id === p.id || !q.battlefield.some((id) => obj(s, id).def.unwinding)) continue;
    for (const id of q.battlefield) if (isArtifact(obj(s, id).def)) untap(s, obj(s, id));
  }
  // Drumbellower: your creatures untap during each other player's untap step.
  for (const q of s.players) {
    if (q.eliminated || q.id === p.id || !q.battlefield.some((id) => obj(s, id).def.untapsOwnCreatures && !obj(s, id).blank)) continue;
    for (const id of q.battlefield) if (isCreature(obj(s, id))) untap(s, obj(s, id));
  }
  // Endbringer: itself, during each other player's untap step.
  for (const q of s.players) if (!q.eliminated && q.id !== p.id) for (const id of q.battlefield) if (obj(s, id).def.untapsAlways && !obj(s, id).blank && obj(s, id).tapped) untap(s, obj(s, id));
  if (p.attackedSince !== undefined) p.attackedSince = undefined;
  if (p.lumpkin?.turn !== undefined && p.lumpkin.turn < s.turn) p.lumpkin = undefined;
  if (p.lumpkin && p.lumpkin.turn === undefined) p.lumpkin = { ...p.lumpkin, turn: s.turn };
  for (const q of s.players) {
    q.drawsThisTurn = 0;
    q.gainsThisTurn = 0;
    q.lifeGainedThisTurn = 0;
    q.etbThisTurn = 0;
    q.dmgTaken = 0;
  }
  s.extraCombats = 0;
  s.combatsThisTurn = 0;
  p.turns++;
  // Auras like Fall from Favor keep their host tapped unless its controller is the monarch.
  const frozen = new Set<number>();
  if (!p.monarch) {
    for (const q of s.players) {
      for (const id of q.battlefield) {
        const a = obj(s, id);
        if (a.def.grants?.frozenUnlessMonarch && a.attachedTo !== undefined) frozen.add(a.attachedTo);
      }
    }
  }
  // "Until your next turn" (Song of Freyalise).
  for (const q of s.players) for (const id of q.battlefield) if (obj(s, id).manaUntil === p.id) obj(s, id).manaUntil = undefined;
  for (const id of p.battlefield) {
    const o = obj(s, id);
    if (o.exerted) o.exerted = undefined;
    else if (!frozen.has(id)) untap(s, o);
    o.summoningSick = false;
    o.loyaltyUsed = false;
  }
  log(s, 'begins turn');
  // Upkeep: suspend, rebound and "at the beginning of your upkeep" triggers, then a priority window.
  // Suspend: a time counter comes off each suspended card; with the last one, it is cast free.
  p.suspended = p.suspended?.filter((x) => p.exile.includes(x.id));
  if (!p.suspended?.length) p.suspended = undefined;
  for (const x of p.suspended ?? []) queueRule(s, p.id, obj(s, x.id), obj(s, x.id).def.name, 'suspendTick', 'suspend: remove a time counter', { ids: [x.id] });
  // Rebound: cast again from exile, free.
  for (const id of p.exile) {
    const c = obj(s, id);
    if (!c.rebound) continue;
    c.rebound = undefined;
    queueRule(s, p.id, c, c.def.name, 'rebound', 'rebound: you may cast it without paying its mana cost', { ids: [id] });
  }
  // Arcane Denial: the cards promised at this upkeep.
  for (const q of s.players) {
    if (q.eliminated || !q.upkeepDraws || q.upkeepDraws.turn > s.turn) continue;
    const { n, may } = q.upkeepDraws;
    q.upkeepDraws = undefined;
    if (n) queueRule(s, q.id, undefined, 'Arcane Denial', 'draw', `draw ${n === 1 ? 'a card' : `${n} cards`}`, { n });
    if (may) queueRule(s, q.id, undefined, 'Arcane Denial', 'upkeepDraws', `draw up to ${may} cards`, { n: may });
  }
  for (const q of s.players) for (const id of q.battlefield) {
    const o = obj(s, id);
    if (!o.turnOver) continue;
    o.turnOver = undefined;
    queueRule(s, q.id, o, o.def.name, 'turnOver', 'transform it', { ids: [id] });
  }
  // Echo, once, at the first upkeep after it came under your control.
  for (const id of p.battlefield) {
    const o = obj(s, id);
    if (!o.echoDue) continue;
    o.echoDue = undefined;
    if (o.def.echo) queueTrigger(s, o, p.id, { on: 'upkeep', effects: [{ k: 'echo' }] });
  }
  fireOn(s, s.active, 'upkeep');
  // "At the beginning of each upkeep": the other players' permanents.
  for (const q of s.players) {
    if (q.eliminated || q.id === s.active) continue;
    for (const id of q.battlefield) for (const t of obj(s, id).def.triggers ?? []) if (t.on === 'upkeep' && t.who === 'any' && (!t.cond || condOk(s, q.id, t.cond, obj(s, id)))) queueTrigger(s, obj(s, id), q.id, t);
  }
  // Squee, Goblin Nabob: from the graveyard.
  for (const id of p.graveyard) for (const t of obj(s, id).def.triggers ?? []) if (t.on === 'upkeep' && t.fromGraveyard) queueTrigger(s, obj(s, id), p.id, t);
  openWindow(s, 'upkeep');
}

/**
 * What a creature may be reselected to attack: any other player than its controller, or a planeswalker they control.
 * Requirements, restrictions and costs of attacking do not matter. What it attacks now is left out.
 */
function reselectOptions(s: GameState, atk: { id: number; target: number; pw?: number }): { target: number; pw?: number }[] {
  const ctl = obj(s, atk.id).owner;
  return s.players
    .filter((q) => !q.eliminated && q.id !== ctl)
    .flatMap((q) => [{ target: q.id }, ...attackablePlaneswalkers(s, q).map((pw) => ({ target: q.id, pw }))])
    .filter((o: { target: number; pw?: number }) => o.target !== atk.target || o.pw !== atk.pw);
}

/** Ask `me` what the attacking creature attacks instead; the first option leaves the attack as it is. */
function askReselect(s: GameState, me: Player, atk: { id: number; target: number; pw?: number }, sourceName: string, resume: PendingUpTo['resume']): void {
  const to = [{ target: atk.target, ...(atk.pw !== undefined ? { pw: atk.pw } : {}) }, ...reselectOptions(s, atk)];
  // The engine's pick: your own attacker, and one coming at you, goes to the opponent with the lowest life.
  let best = 0;
  if (obj(s, atk.id).owner === me.id || atk.target === me.id) {
    const low = to
      .filter((o) => o.target !== me.id && o.pw === undefined)
      .sort((a, b) => player(s, a.target).life - player(s, b.target).life || a.target - b.target)[0];
    if (low) best = to.indexOf(low);
  }
  const names = to.map((o) => (o.pw !== undefined ? `${obj(s, o.pw).def.name} (P${o.target})` : `P${o.target}`));
  askName(s, me.id, sourceName, 'redirect', names, best, { attack: { id: atk.id, to }, ...(resume ? { resume } : {}) });
}

/** Open a priority window with an empty stack (see `GameState.window`). */
function openWindow(s: GameState, w: NonNullable<GameState['window']>): void {
  s.window = w;
  s.passes = 0;
  s.decider = s.active;
}

/**
 * The draw step: the turn's draw, then a priority window. In a two-player game the player who goes first skips the
 * whole step on their first turn (103.8a); with more players nobody does (103.8c).
 */
function drawStep(s: GameState): void {
  if (s.turn === 1 && s.players.length === 2) return firstMainStep(s);
  const p = player(s, s.active);
  if (!p.eliminated) {
    drawStepFirst = true;
    draw(s, p);
    drawStepFirst = false;
    // Howling Mine: one more card for each untapped one.
    for (const q of s.players) for (const id of q.battlefield) if (obj(s, id).def.howling && !obj(s, id).tapped) queueRule(s, q.id, obj(s, id), obj(s, id).def.name, 'seatDraws', 'if it is untapped, that player draws a card', { ids: [id], n: 1, seat: p.id });
    for (const id of p.battlefield) if (obj(s, id).def.immortalSun) queueRule(s, p.id, obj(s, id), obj(s, id).def.name, 'draw', 'draw a card', { n: 1 });
    // Sarkhan's emblem: two more cards each draw step.
    for (const em of p.emblems ?? []) if (em === 'sarkhan') queueRule(s, p.id, undefined, "Sarkhan's emblem", 'draw', 'draw two cards', { n: 2 });
  }
  openWindow(s, 'draw');
}

/** The first main phase begins: Sagas get a lore counter, and "beginning of your main phase" triggers. */
function firstMainStep(s: GameState): void {
  const p = player(s, s.active);
  for (const id of [...p.battlefield]) {
    const o = obj(s, id);
    if (!o.def.saga) continue;
    setLore(o, loreOf(o) + 1);
    queueChapter(s, o);
  }
  fireOn(s, s.active, 'mainStart');
  fireOn(s, s.active, 'firstMain');
}

/** Every player passed in a main phase with an empty stack: combat, or the end step. */
function leaveMain(s: GameState): void {
  if (s.step === 'main1') {
    beginCombat(s);
  } else if (s.combatAfterMain === s.turn) {
    s.combatAfterMain = undefined;
    if (s.warUntap === s.turn) {
      s.warUntap = undefined;
      const ap = player(s, s.active);
      if (ap.attacked?.turn === s.turn) for (const id of ap.attacked.ids) if (s.objects[id] && onBattlefield(s, obj(s, id))) untap(s, obj(s, id));
    }
    beginCombat(s);
  } else {
    endTurn(s);
  }
}

/** All players passed in a row in an open window: the game moves on to what comes next. */
function closeWindow(s: GameState): void {
  const w = s.window;
  s.window = undefined;
  s.passes = 0;
  s.decider = s.active;
  if (w === 'upkeep') drawStep(s);
  else if (w === 'draw') firstMainStep(s);
  else if (w === 'attack') toBlockers(s);
  else if (w === 'end' || w === 'cleanup') cleanupStep(s);
  else if (w === 'main') leaveMain(s);
  else if (w === 'endCombat') endCombatPhase(s);
  // 'combat': attackers are declared; 'block', 'firstStrike' and 'damage': combat goes on in settle.
}

/** Ninjutsu can be used once blockers are declared, while an unblocked creature attacks. */
const ninjutsuNow = (s: GameState, p: Player): boolean => p.id === s.active && s.step === 'blockers' && !!s.combat?.blocksDone && ninjutsuOptions(s, p).length > 0;

/** Whether a player could do anything in an open window (cast an instant, use an ability). */
function canActInWindow(s: GameState, p: Player): boolean {
  const out: Action[] = [];
  addSpells(s, p, out, false);
  if (out.length) return true;
  if (p.hand.some((id) => worthAtZero(obj(s, id).def)) && zeroCasts(s, p, false).some((a) => a.type === 'Cast' && worthAtZero(obj(s, a.id).def))) return true;
  addActivations(s, p, out, false);
  if (ninjutsuNow(s, p)) return true;
  // Giving another player mana (The Warring Triad) is no reason to stop every step for: the mana would be gone at once.
  // Its milled card still counts toward the eight that make it a creature, so the end step before your own turn is a stop for it.
  const lastChance = s.window === 'end' && nthAlive(s, 1) === p.id && p.graveyard.length < 8;
  return out.some((a) => a.type !== 'Activate' || lastChance || !obj(s, a.id).def.activated?.[a.ability]?.effects.some((e) => e.k === 'triadMana'));
}

/** The k-th living player in turn order, counting from the active player (k = 0). */
function nthAlive(s: GameState, k: number): number {
  let id = player(s, s.active).eliminated ? nextAlive(s, s.active) : s.active;
  for (let i = 0; i < k; i++) id = nextAlive(s, id);
  return id;
}

/** No attacking creatures: the declare blockers and combat damage steps are skipped (508.8). */
function skipToCombatEnd(s: GameState): void {
  const c = s.combat;
  if (!c) return;
  s.step = 'blockers';
  c.pendingDefenders = [];
  c.blocksDone = c.blockWindow = c.damageDone = true;
  c.struck = [];
}

/** Attackers are declared and their window is over: the defending players block, in turn order. */
function toBlockers(s: GameState): void {
  const combat = s.combat;
  if (!combat) return;
  const targets = new Set(combat.attackers.filter((a) => player(s, s.active).battlefield.includes(a.id)).map((a) => a.target));
  const order: number[] = [];
  let idx = s.active;
  for (let i = 0; i < s.players.length; i++) {
    idx = (idx + 1) % s.players.length;
    if (targets.has(idx) && !player(s, idx).eliminated) order.push(idx);
  }
  if (order.length === 0) skipToCombatEnd(s);
  else {
    combat.pendingDefenders = order;
    s.step = 'blockers';
  }
}

/** Celebration: two or more nonland permanents entered under your control this turn. */
function celebrate(s: GameState, p: Player): void {
  if (p.etbThisTurn < 2) return;
  for (const id of p.battlefield) {
    const o = obj(s, id);
    const c = o.def.celebration;
    if (!c || o.blank || o.tmpBase) continue;
    setTmpBase(s, o, [c.power, c.toughness]);
    o.tmpTypes = [c.subtype];
    o.tempKeywords = [...o.tempKeywords, ...c.keywords];
  }
}

/** Put the Saga's current chapter on the stack (its counters say which one). */
/** Lore counters: a creature Saga keeps them apart from its +1/+1 counters. */
const loreOf = (o: GameObject): number => (o.def.type === 'creature' ? (o.lore ?? 0) : o.counters);
function setLore(o: GameObject, n: number): void {
  if (o.def.type === 'creature') o.lore = n;
  else o.counters = n;
}

/** Gain control of a permanent (it moves to the new controller's battlefield; `owner` follows control). */
function gainControl(s: GameState, o: GameObject, to: number, heldBy?: number): void {
  if (o.owner === to || !player(s, o.owner).battlefield.includes(o.id)) return;
  removeFrom(player(s, o.owner).battlefield, o.id);
  if (s.combat) {
    s.combat.attackers = s.combat.attackers.filter((a) => a.id !== o.id);
    s.combat.blocks = s.combat.blocks.filter((b) => b.blocker !== o.id && b.attacker !== o.id);
  }
  const real = o.realOwner ?? o.owner;
  o.realOwner = real === to ? undefined : real;
  o.ctrlHeldBy = o.realOwner === undefined ? undefined : heldBy;
  o.owner = to;
  o.summoningSick = true;
  player(s, to).battlefield.push(o.id);
  if (o.def.echo) o.echoDue = true;
  // A prepared creature's spell is its new controller's to cast.
  if (o.prepared !== undefined) {
    unprepare(s, o);
    prepare(s, o);
  }
  log(s, `gains control of ${o.def.name}`);
}

/** A temporary control change ends: the permanent goes back to its owner. */
function returnControl(s: GameState, o: GameObject): void {
  if (o.heldMute) o.heldMute = undefined;
  const real = o.realOwner;
  if (real === undefined || !player(s, o.owner).battlefield.includes(o.id)) return;
  if (player(s, real).eliminated) return;
  gainControl(s, o, real);
}

function queueChapter(s: GameState, o: GameObject): void {
  const chapter = o.def.saga?.[loreOf(o) - 1];
  if (!chapter) return;
  queueTrigger(s, o, o.owner, { on: 'etb', ...chapter });
}

/** Permanents phase out: they leave the battlefield without leaving play, with what is attached to them, until their controller's next untap step. */
function phaseOut(s: GameState, ids: number[]): void {
  for (const id of ids) {
    const o = s.objects[id];
    if (!o || !onBattlefield(s, o)) continue;
    const gone = [o];
    for (const x of gone) gone.push(...attachmentsOf(s, x).filter((a) => !gone.includes(a)));
    const home = player(s, o.owner);
    for (const x of gone) {
      removeFrom(player(s, x.owner).battlefield, x.id);
      x.phasedUntil = s.turn;
    }
    home.phased = [...(home.phased ?? []), ...gone.map((x) => x.id)];
  }
}

/** Phased-out permanents come back exactly as they were (nothing "enters"), as their controller's untap step begins. */
function phaseIn(s: GameState, p: Player): void {
  const back = p.phased;
  if (!back) return;
  p.phased = undefined;
  for (const id of back) {
    const o = s.objects[id];
    if (!o) continue;
    o.phasedUntil = undefined;
    player(s, o.owner).battlefield.push(id);
  }
}

/** The turn number of this player's next turn. */
function nextOwnTurn(s: GameState, pid: number): number {
  let t = s.turn;
  let a = s.active;
  for (let i = 0; i < s.players.length; i++) {
    a = nextAlive(s, a);
    t++;
    if (a === pid) return t;
  }
  return t;
}

/** Exile cards from the top of the library; they can be played until the given turn. */
function impulseExile(s: GameState, p: Player, n: number, until: 'turn' | 'next', burn?: number, spellsOnly?: boolean): void {
  const at = until === 'next' ? nextOwnTurn(s, p.id) : s.turn;
  for (let i = 0; i < n; i++) {
    const id = p.library.pop();
    if (id === undefined) break;
    p.exile.push(id);
    exiledCards(s, p);
    obj(s, id).impulse = { until: at, ...(burn ? { burn } : {}), ...(spellsOnly ? { spellsOnly: true } : {}) };
  }
}

/** The start of a combat phase: combat starts triggers fire. */
function beginCombat(s: GameState): void {
  s.step = 'attackers';
  s.combatsThisTurn++;
  s.combat = { attackers: [], blocks: [], blocked: [], pendingDefenders: [] };
  {
    const ap = player(s, s.active);
    const opps = s.players.filter((q) => !q.eliminated && q.id !== ap.id);
    const surfer = ap.battlefield.some((id) => obj(s, id).def.name === "Silver Surfer, Galactus's Herald" && isCreature(obj(s, id)));
    for (const id of ap.battlefield) {
      const o = obj(s, id);
      // Galactus: an opponent with the most life (the engine picks among ties), unless you control Silver Surfer.
      if (o.def.mustAttackMostLife && !surfer && opps.length) {
        const top = Math.max(...opps.map((q) => q.life));
        const tied = opps.filter((q) => q.life === top);
        // Any opponent tied for the most life will do: the controller picks among them when attacking.
        o.mustAttackP = { turn: s.turn, player: (tied[0] as Player).id, ...(tied.length > 1 ? { or: tied.slice(1).map((q) => q.id) } : {}) };
        o.tempKeywords = [...o.tempKeywords, 'mustAttack'];
      }
      // Silver Surfer's target attacks the damaged player each combat if able.
      if (o.forcedAt && o.forcedAt.until >= s.turn && !player(s, o.forcedAt.player).eliminated) {
        o.mustAttackP = { turn: s.turn, player: o.forcedAt.player };
        o.tempKeywords = [...o.tempKeywords, 'mustAttack'];
      }
    }
  }
  for (const q of s.players) {
    if (q.eliminated) continue;
    for (const id of q.battlefield) {
      const src = obj(s, id);
      for (const t of src.def.triggers ?? []) {
        if (t.on !== 'combatStart' || (q.id === s.active ? t.who === 'opp' : t.who !== 'any' && t.who !== 'opp')) continue;
        if (t.cond && !condOk(s, q.id, t.cond, src)) continue;
        queueTrigger(s, src, q.id, t);
      }
    }
  }
  openWindow(s, 'combat');
}

/** Combat is over: an additional combat phase or the second main phase. */
function endCombatPhase(s: GameState): void {
  s.combat = null;
  if (s.extraCombats > 0 && !player(s, s.active).eliminated) {
    s.extraCombats--;
    beginCombat(s);
  } else {
    s.step = 'main2';
    fireOn(s, s.active, 'mainStart');
    fireOn(s, s.active, 'secondMain');
  }
}

function endTurn(s: GameState): void {
  const p = player(s, s.active);
  if (p.monarch) queueRule(s, p.id, undefined, 'The monarch', 'draw', 'draw a card', { n: 1 });
  // Foe-Razer Regent: counters promised "at the beginning of the next end step".
  for (const q of s.players) {
    for (const id of q.battlefield) {
      const o = obj(s, id);
      if (!o.endCounters) continue;
      const n = o.endCounters;
      o.endCounters = undefined;
      queueRule(s, q.id, o, o.def.name, 'counters', `put ${n} +1/+1 counters on it`, { ids: [id], n });
    }
  }
  // "Sacrifice it at the beginning of the next end step" (blitz, Feldon of the Third Path) and "exile it ..." (Reg Barclay);
  // Hellkite Courser: the commander goes back to the command zone.
  for (const q of s.players) {
    for (const id of q.battlefield) {
      const o = obj(s, id);
      if (o.sacEnd) queueRule(s, q.id, o, o.def.name, 'sacrifice', 'sacrifice it', { ids: [id] });
      else if (o.exileStep) queueRule(s, q.id, o, o.def.name, 'exile', 'exile it', { ids: [id] });
      if (o.exileOwn === p.id) {
        o.exileOwn = undefined;
        queueRule(s, p.id, o, o.def.name, 'exile', 'exile it', { ids: [id] });
      }
      if (o.commandEnd) queueRule(s, q.id, o, o.def.name, 'toCommand', 'return it to the command zone', { ids: [id] });
      o.sacEnd = o.exileStep = o.commandEnd = undefined;
    }
  }
  // Sarkhan's emblem: discard your hand at your end step.
  if (p.emblems?.includes('sarkhan')) queueRule(s, p.id, undefined, "Sarkhan's emblem", 'discardHand', 'discard your hand');
  fireOn(s, p.id, 'endStep');
  // U.S.S. Farragut: the creature goes to the bottom of its owner's library, and its controller draws.
  for (const id of s.bottoms ?? []) {
    const o = s.objects[id];
    if (o && onBattlefield(s, o)) queueRule(s, o.owner, o, o.def.name, 'toBottom', "put it on the bottom of its owner's library; its controller draws a card", { ids: [id] });
  }
  s.bottoms = undefined;
  // Synthetic Destiny: "at the beginning of the next end step, reveal cards ...".
  for (const q of s.players) {
    if (!q.polymorphs) continue;
    for (const { source, name, n } of q.polymorphs) {
      const src = s.objects[source];
      if (src) queueTrigger(s, src, q.id, { on: 'endStep', effects: [{ k: 'revealCreatures', n }] });
      else s.pending.push({ source, sourceName: name, controller: q.id, ability: { effects: [{ k: 'revealCreatures', n }] } });
    }
    q.polymorphs = undefined;
  }
  // Avacyn, Angel of Horror: her player's dead creatures come back under their control.
  for (const { id, to } of s.comebacks ?? []) if (s.objects[id]) queueRule(s, to, obj(s, id), obj(s, id).def.name, 'returnTo', 'return it to the battlefield under your control', { ids: [id] });
  s.comebacks = undefined;
  // The Scorpion God: back to its owner's hand.
  for (const { id, to, at } of s.handBacks ?? []) if (s.objects[id] && (s.objects[id]?.moves ?? 0) === at) queueRule(s, to, obj(s, id), obj(s, id).def.name, 'gyToHand', "return it to its owner's hand", { ids: [id] });
  s.handBacks = undefined;
  // Flickered cards come back (Temporal Tribulation, Chief Kyle, Balance of Terror, The Guardian of Forever), all at once.
  {
    const back = (s.returns ?? []).filter((id) => s.objects[id]);
    s.returns = undefined;
    const names = [...new Set(back.map((id) => obj(s, id).def.name))];
    if (back.length) queueRule(s, p.eliminated ? nthAlive(s, 0) : p.id, obj(s, back[0] as number), names.length === 1 ? (names[0] as string) : `${names.length} cards`, 'returns', 'return to the battlefield', { ids: back });
  }
  // Gift of Immortality: the Aura comes back attached to the creature it returned.
  for (const q of s.players) {
    for (const id of q.graveyard) {
      const g = obj(s, id);
      if (g.giftFor === undefined) continue;
      if (s.objects[g.giftFor]) queueRule(s, q.id, g, g.def.name, 'giftBack', 'return it to the battlefield attached to that creature', { ids: [id, g.giftFor] });
      g.giftFor = undefined;
    }
  }
  // Gadrak: count this turn's deaths now (end step triggers resolve after the turn number moves on).
  if (s.pending.some((pt) => pt.ability.effects.some((e) => e.k === 'treasurePerDeath'))) {
    let n = 0;
    for (const q of s.players) if (q.deaths?.turn === s.turn) n += q.deaths.n;
    for (const pt of s.pending) if (pt.x === undefined && pt.ability.effects.some((e) => e.k === 'treasurePerDeath')) pt.x = n;
  }
  // Reaper's Scythe: count the players who lost life this turn now, for the same reason.
  for (const pt of s.pending) if (pt.x === undefined && pt.ability.effects.some((e) => e.k === 'soulCounters')) pt.x = s.players.filter((q) => q.lostTurn?.turn === s.turn).length;
  for (const q of s.players) {
    if (q.eliminated || q.id === p.id) continue;
    for (const id of q.battlefield) {
      const src = obj(s, id);
      for (const t of src.def.triggers ?? []) {
        if (t.on !== 'endStep' || (t.who !== 'any' && t.who !== 'opp')) continue;
        if (t.cond && !condOk(s, q.id, t.cond, src)) continue;
        queueTrigger(s, src, q.id, t, t.who === 'opp' ? { t: 'player', id: p.id } : undefined, undefined, t.xLifeGained ? q.lifeGainedThisTurn : undefined);
      }
    }
  }
  const burning = p.exile.filter((id) => { const x = obj(s, id).impulse; return !!x?.burn && x.until === s.turn; });
  if (burning.length) queueRule(s, p.id, obj(s, burning[0] as number), 'Cards still exiled', 'burnExiled', 'damage to each opponent for each card still exiled', { ids: burning });
  for (const q of s.players) {
    const back = q.exile.filter((id) => { const x = obj(s, id).impulse; return !!x?.handAfter && x.until <= s.turn; });
    if (back.length) queueRule(s, q.id, obj(s, back[0] as number), obj(s, back[0] as number).def.name, 'toHand', 'put the exiled cards into your hand', { ids: back });
  }
  // The end step's triggers resolve and players get priority before the cleanup step.
  openWindow(s, 'end');
}

/** The cleanup step: the active player discards to hand size (514.1), then damage wears off and "until end of turn" effects end. */
function cleanupStep(s: GameState): void {
  const p = player(s, s.active);
  const noMaxHand = p.battlefield.some((id) => obj(s, id).def.noMaxHand);
  // The player chooses what to discard; the step goes on once they have.
  if (!p.eliminated && !noMaxHand && p.hand.length > MAX_HAND) askDiscard(s, p, p.hand.length - MAX_HAND, { endTurn: true });
  else wearOff(s);
}

/** The second part of the cleanup step (514.2); players get priority only if something happens in it, and then it is done again (514.3a). */
function wearOff(s: GameState): void {
  for (const key in s.objects) {
    const o = s.objects[key] as GameObject;
    if (o.returnTurn2 !== undefined && o.returnTurn2 <= s.turn) {
      o.returnTurn2 = undefined;
      returnControl(s, o);
    }
    if (o.zemoFrom !== undefined) o.zemoFrom = undefined;
    if (o.tempTriggers) o.tempTriggers = undefined;
    if (o.bottomAfter) o.bottomAfter = undefined;
    if (o.tmpAnni) o.tmpAnni = undefined;
    if (o.switched) o.switched = undefined;
  }
  for (const key in s.objects) {
    const o = s.objects[key] as GameObject;
    o.damage = 0;
    o.modPower = 0;
    o.modToughness = 0;
    o.deathtouched = false;
    o.crewed = false;
    o.loyaltyUsed = false;
    o.gyCastable = false;
    if (o.tempKeywords.length) o.tempKeywords = [];
    o.tmpTypes = undefined;
    o.tmpBase = undefined;
    if (o.animated) o.animated = undefined;
    if (o.tmpProtection) o.tmpProtection = undefined;
    if (o.mirror) {
      o.mirror = false;
      if (o.copyUnder) o.def = o.copyUnder;
      else if (o.baseDef) {
        o.def = o.baseDef;
        o.baseDef = undefined;
      }
      o.copyUnder = undefined;
    }
  }
  for (const q of s.players) q.damagedBy = [];
  s.fogSubtype = null;
  if (sba(s) || s.pending.length || s.stack.length) {
    if (s.status === 'playing') openWindow(s, 'cleanup');
    return;
  }
  finishTurn(s);
}

function finishTurn(s: GameState): void {
  {
    const p = player(s, s.active);
    s.castLastTurn = p.spellsTurn?.turn === s.turn ? p.spellsTurn.n : 0;
  }
  s.active = nextAlive(s, s.active);
  s.turn++;
  beginTurn(s);
}

/**
 * Player `p` discards `n` cards of their choice. With no real choice (hand no
 * bigger than n) it happens at once; otherwise the player picks with Discard
 * actions before anything else happens.
 */
function burnEachOpp(s: GameState, me: number, n: number): void {
  if (n <= 0) return;
  for (const q of s.players) if (!q.eliminated && q.id !== me) damagePlayer(s, q.id, n, me);
}

/** A player's creatures, least valuable first (tokens first): the engine's own sacrifice order. */
function sacrificeOrder(s: GameState, p: Player, nontoken?: boolean, greatest?: boolean): GameObject[] {
  const all = p.battlefield.map((id) => obj(s, id)).filter((c) => c.def.type === 'creature' && canSac(s, c) && !(nontoken && c.isToken));
  const top = greatest ? Math.max(...all.map((c) => creatureStats(s, c)[0])) : 0;
  return all
    .filter((c) => !greatest || creatureStats(s, c)[0] === top)
    .sort((a, b) => creatureValue(s, a) - creatureValue(s, b));
}

/** Nonland permanents of a player that a Grasp of Fate can exile, most valuable first. */
function holdCandidates(s: GameState, q: Player): GameObject[] {
  const worth = (o: GameObject) => (isCreature(o) ? creatureValue(s, o) : manaValue(o.def.cost) * 2);
  return q.battlefield
    .map((id) => obj(s, id))
    .filter((o) => o.def.type !== 'land' && !hasKeyword(o, 'hexproof'))
    .sort((a, b) => worth(b) - worth(a) || a.id - b.id);
}

/** Cards in any exile zone this player may play now (impulse draws; Klaw and Extract Power reach other players' exile). */
function playableExile(s: GameState, p: Player): number[] {
  const out: number[] = [];
  for (const q of s.players) {
    for (const id of q.exile) {
      const x = obj(s, id);
      if (x.impulse && s.turn <= x.impulse.until && (x.impulse.by ?? x.owner) === p.id) out.push(id);
    }
  }
  return out;
}

/**
 * A card may be cast without paying its mana cost, now (miracle, suspend, rebound, discover, Lady Loki): its player
 * chooses the mode and target, or doesn't cast it ('play' ask with goal 'freeCast'). True when there is a question to
 * wait for; a card that can't be cast goes where `free.no` says at once.
 */
function askFreeCast(s: GameState, p: Player, id: number, sourceName: string, free: FreeCast, resume?: PendingUpTo['resume']): boolean {
  const c = obj(s, id);
  const q = player(s, c.owner);
  if (!free.from && (q.library.includes(id) || q.graveyard.includes(id))) exiledCards(s, q);
  if (q.graveyard.includes(id) && free.from !== 'graveyard') leftGraveyard(s, q, [id]);
  for (const z of ['hand', 'library', 'graveyard', 'exile'] as const) removeIfIn(q[z], id);
  q.exile.push(id);
  c.impulse = { until: s.turn, free: true, by: p.id };
  const ask: PendingUpTo = { player: p.id, sourceName, what: 'play', goal: 'freeCast', free, candidates: [id], max: 1, n: 0, chosen: [], ...(resume ? { resume } : {}) };
  if (c.def.type === 'land' || (free.life && (p.sealed || p.life < free.life)) || (free.pay && !findPayment(s, p.id, free.pay)) || playNowActions(s, ask).length < 2) {
    notCastFree(s, ask);
    return false;
  }
  s.upToAsks.push(ask);
  return true;
}

/** The card of a free cast isn't cast: it goes where the effect says. */
function notCastFree(s: GameState, a: PendingUpTo): void {
  const free = a.free as FreeCast;
  const c = s.objects[a.candidates[0] as number];
  if (c) {
    c.impulse = undefined;
    const q = player(s, c.owner);
    if (free.no !== 'exile' && removeIfIn(q.exile, c.id)) {
      if (free.no === 'hand') q.hand.push(c.id);
      else if (free.no === 'graveyard') q.graveyard.push(c.id);
      else if (free.no === 'bottom') q.library.unshift(c.id);
      else {
        q.library.push(c.id);
        draw(s, q);
      }
    }
    log(s, `doesn't cast ${free.no === 'hand' && free.from === 'hand' ? 'the card' : c.def.name} (${a.sourceName})`);
  }
  if (free.copier !== undefined && !player(s, free.copier).eliminated) draw(s, player(s, free.copier));
}

/** Exile cards from the top of a library until a nonland card: it is returned; the others stay in exile. */
function exileUntilNonland(s: GameState, p: Player): GameObject | undefined {
  while (p.library.length) {
    const id = p.library.pop() as number;
    p.exile.push(id);
    exiledCards(s, p);
    const c = obj(s, id);
    if (c.def.type !== 'land') return c;
  }
  return undefined;
}

/** Suspend: two time counters; at its owner's upkeep one comes off; with the last, it is cast free (a creature has haste). */
function suspendCard(s: GameState, c: GameObject): void {
  const q = player(s, c.owner);
  if (!q.exile.includes(c.id)) {
    if (!q.hand.includes(c.id)) exiledCards(s, q);
    if (q.graveyard.includes(c.id)) leftGraveyard(s, q, [c.id]);
    for (const z of ['hand', 'library', 'graveyard'] as const) removeIfIn(q[z], c.id);
    q.exile.push(c.id);
  }
  q.suspended = [...(q.suspended ?? []).filter((x) => x.id !== c.id), { id: c.id, time: 2 }];
  log(s, `suspends ${c.def.name}`);
}

/**
 * Cards a player has just discarded (already in the graveyard): remembered for this turn (mayhem), a conniving
 * creature gets its counter, and "whenever you discard" triggers fire once for the whole discard.
 */
function discarded(s: GameState, p: Player, ids: number[], conniver?: number): void {
  if (!ids.length && conniver === undefined) return;
  if (ids.length) {
    if (p.discarded?.turn === s.turn) p.discarded = { turn: s.turn, ids: [...p.discarded.ids, ...ids] };
    else p.discarded = { turn: s.turn, ids: [...ids] };
  }
  if (conniver !== undefined) {
    const c = s.objects[conniver];
    if (c && ids.some((id) => obj(s, id).def.type !== 'land') && onBattlefield(s, c)) addCounters(s, c, 1, p.id);
    if (c) {
      for (const sid of p.battlefield) {
        const src = obj(s, sid);
        for (const t of src.def.triggers ?? []) if (t.on === 'connives') queueTrigger(s, src, p.id, t, undefined, conniver);
      }
    }
  }
  if (!ids.length) return;
  const land = ids.some((id) => obj(s, id).def.type === 'land');
  for (const sid of p.battlefield) {
    const src = obj(s, sid);
    for (const t of src.def.triggers ?? []) {
      if (t.on !== 'youDiscard' || (t.landOnly && !land)) continue;
      const hit = ids.filter((id) => matches(s, obj(s, id), t.filter, src));
      if (!hit.length) continue;
      if (t.eachCard) for (const id of ids) queueTrigger(s, src, p.id, t, undefined, id);
      else queueTrigger(s, src, p.id, t, undefined, hit[hit.length - 1], undefined, undefined, hit);
    }
  }
}

/** Connive: draw a card, then discard a card (chosen); a nonland discard puts a +1/+1 counter on the conniver. */
function connive(s: GameState, p: Player, conniver: number): void {
  draw(s, p);
  log(s, `${obj(s, conniver).def.name} connives`);
  if (p.hand.length) askDiscard(s, p, 1, { connive: conniver });
  else discarded(s, p, [], conniver);
}

function askDiscard(s: GameState, p: Player, n: number, extra: { draw?: number; mill?: number; endTurn?: boolean; optional?: boolean; burnMv?: boolean; artifactEnds?: boolean; connive?: number; mog?: number; charge?: number; encore?: number } = {}): void {
  if (n > 0 && (p.hand.length > n || (extra.optional && p.hand.length > 0) || (extra.artifactEnds && p.hand.length >= 2))) {
    s.discards.push({ player: p.id, n, ...extra });
    return;
  }
  const gone: number[] = [];
  for (let i = 0; i < n && p.hand.length; i++) {
    const id = p.hand[0] as number;
    move(s, id, 'hand', 'graveyard');
    gone.push(id);
    if (extra.burnMv) burnEachOpp(s, p.id, manaValue(obj(s, id).def.cost));
    if (extra.encore !== undefined) encoreBurn(s, p, obj(s, id), extra.encore);
    if (extra.charge) chargeOnNonland(s, p, obj(s, id), extra.charge);
  }
  discarded(s, p, gone, extra.connive);
  for (let i = 0; i < (extra.draw ?? 0); i++) draw(s, p);
  if (extra.mill) millCards(s, p, extra.mill);
  if (extra.endTurn) wearOff(s);
}

/** Seven of Nine: a discarded nonland card puts `n` charge counters on your best Spacecraft or artifact. */
/** Fiery Encore: "when you discard a nonland card this way" is a triggered ability of its own, with its target chosen then (603.12). */
function encoreBurn(s: GameState, p: Player, card: GameObject, source: number): void {
  if (card.def.type === 'land') return;
  s.pending.push({ source, sourceName: obj(s, source).def.name, controller: p.id, ability: { target: 'creatureOrWalker', effects: [{ k: 'damage', n: manaValue(card.def.cost) }] } });
}

function chargeOnNonland(s: GameState, p: Player, card: GameObject, n: number): void {
  if (card.def.type === 'land') return;
  // "Up to one target artifact": the player chooses (the engine's pick is the Spacecraft closest to its threshold).
  const arts = s.players.flatMap((q) => q.battlefield.map((id) => obj(s, id))).filter((o) => isArtifact(o.def) && !shielded(o, p.id));
  const art = bestChargeTarget(s, p) ?? arts.find((o) => o.owner === p.id) ?? null;
  if (!arts.length) return;
  askCards(s, p.id, 'Seven of Nine', 'sevenCharge', arts.map((o) => o.id), art ? [art.id] : [], 1, { n });
}

/** Brainstorm: these hand cards go on top of the library in order (the last one ends on top). */
function putBackOnTop(s: GameState, p: Player, ids: number[]): void {
  const back = ids.filter((id) => p.hand.includes(id));
  for (const id of back) {
    removeFrom(p.hand, id);
    p.library.push(id);
  }
  if (back.length) log(s, `puts ${back.length} card${back.length === 1 ? '' : 's'} back on top`);
}

/** Options of a "choose one" trigger, best first by the engine's own estimate (bots take the first). */
export function pickOneOrder(s: GameState, me: Player, options: Effect[][]): number[] {
  const worth = (fx: Effect[]): number => {
    let v = 0;
    for (const x of fx) {
      if (x.k === 'copyTargetSpell') v += 9;
      else if (x.k === 'copyToken') v += 6;
      else if (x.k === 'token') v += 3;
      else if (x.k === 'draw') v += me.hand.length < 4 ? 4 : 2;
      else if (x.k === 'gain') v += me.life < 20 ? 5 : 1;
      else if (x.k === 'impulse') v += 4;
      else if (x.k === 'treasure') v += 3;
      else if (x.k === 'digField') v += 5;
      else if (x.k === 'countersEach') v += 2 * me.battlefield.filter((id) => matches(s, obj(s, id), x.filter)).length;
      // Parapet Thrasher: offered only when that opponent has an artifact.
      else if (x.k === 'destroy' && options.length > 1) v += 5;
      else if (x.k === 'destroyOppArtifact') v += s.players.some((q) => q.id !== me.id && q.battlefield.some((id) => isArtifact(obj(s, id).def))) ? 5 : 0;
      else if (x.k === 'burnOthers') v += 4;
      else if (x.k === 'ghalta') {
        const n = (s.combat?.attackers ?? []).filter((a) => !obj(s, a.id).def.triggers?.some((t) => t.effects.some((f) => f.k === 'pickOne')));
        v += x.mode === 1 ? 2 * n.length : Math.max(0, ...n.map((a) => creatureStats(s, obj(s, a.id))[0]));
      }
      else if (x.k === 'countersSelf' || x.k === 'doublePlus') v += 3;
      else if (x.k === 'food') v += 2;
      else if (x.k === 'fightTarget') v += 2;
      else if (x.k === 'scry') v += 1;
    }
    return v;
  };
  // Ties keep the earlier option, as the old reduce did.
  return options.map((o, i) => ({ i, v: worth(o) })).sort((a, b) => b.v - a.v || a.i - b.i).map((x) => x.i);
}

/** Options of "choose one that hasn't been chosen" already chosen: this turn (Lita), or since it entered. */
function usedModes(s: GameState, item: StackItem, po: Extract<Effect, { k: 'pickOne' }>): number[] {
  const src = po.unused ? s.objects[item.source] : undefined;
  return !src || (po.eachTurn && src.modesTurn !== s.turn) ? [] : (src.modesUsed ?? []);
}

/** This option is chosen now, as the trigger goes on the stack (603.3c). */
function useMode(s: GameState, item: StackItem, po: Extract<Effect, { k: 'pickOne' }>, mode: number): void {
  const src = s.objects[item.source];
  if (!src) return;
  src.modesUsed = [...usedModes(s, item, po), mode];
  src.modesTurn = s.turn;
}

/** What an option targets; "that player controls" is the player this trigger is about. */
function targetOfMode(item: StackItem, po: Extract<Effect, { k: 'pickOne' }>, mode: number): { target: TargetSpec; targetFilter?: CardFilter } | null | undefined {
  const t = po.targets?.[mode];
  return t?.ofDamaged && item.target?.t === 'player' ? { target: t.target, targetFilter: { ...t.targetFilter, controller: item.target.id } } : t;
}

/** Modes that can be chosen now: those with a legal target, when each mode has its own. */
function openModes(s: GameState, item: StackItem, po: Extract<Effect, { k: 'pickOne' }>): number[] {
  return po.options.map((_, k) => k).filter((k) => {
    const t = targetOfMode(item, po, k);
    return !t || enumTargets(s, t.target, item.controller, item.source, true, t.targetFilter).length > 0;
  });
}

/** A mode of a trigger is chosen, and then its target when the mode has one. */
function setMode(s: GameState, item: StackItem, po: Extract<Effect, { k: 'pickOne' }> | undefined, mode: number): void {
  item.mode = mode;
  const t = po ? targetOfMode(item, po, mode) : undefined;
  if (!po || !t) return;
  item.ability = { ...item.ability, target: t.target, ...(t.targetFilter ? { targetFilter: t.targetFilter } : {}) };
  const options = enumTargets(s, t.target, item.controller, item.source, true, t.targetFilter);
  item.target = autoTarget(s, { ...item.ability, effects: po.options[mode] ?? [] }, item.controller, item.source);
  if (options.length > 1) {
    item.wardDue = true;
    s.targetAsks.push(item.id);
  } else wardTrigger(s, item);
}

/** The "choose one" effect of a trigger, when it has a real choice. */
export function pickOneOf(ability: Ability): Extract<Effect, { k: 'pickOne' }> | undefined {
  const e = ability.effects.find((x): x is Extract<Effect, { k: 'pickOne' }> => x.k === 'pickOne');
  return e && e.options.length > 1 ? e : undefined;
}

/** The engine's own pick (bots and the first Discard option): the least useful card. */
function pickDiscard(s: GameState, p: Player): number {
  const lands = p.hand.filter((id) => obj(s, id).def.type === 'land');
  if (lands.length > 3) return lands[lands.length - 1] as number;
  let worst = p.hand[p.hand.length - 1] as number;
  let worstCost = -1;
  for (const id of p.hand) {
    const o = obj(s, id);
    if (o.def.type === 'land') continue;
    const c = manaValue(o.def.cost);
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
  if (s.window) return nthAlive(s, s.passes);
  if (s.step === 'blockers' && s.combat && s.combat.pendingDefenders.length > 0) {
    return s.combat.pendingDefenders[0] as number;
  }
  return s.active;
}

/** May this card in the graveyard be cast (Gravecrawler's static ability, or Zul Ashur's permission)? */
function castableFromGy(s: GameState, p: Player, o: GameObject): boolean {
  if (o.gyCastable || jayaCast(s, p, o)) return true;
  if (o.conduitTurn === s.turn && o.owner === p.id) return true;
  if (o.def.gyDiscard && o.owner === p.id && p.hand.length > 0) return true;
  if (o.def.retrace && o.owner === p.id && p.hand.some((id) => obj(s, id).def.type === 'land')) return true;
  const c = o.def.castFromGy;
  if (!!c && p.battlefield.some((id) => matches(s, obj(s, id), c.controls, o))) return true;
  return lockeOk(s, p, o) || prayFor(s, p, o) !== undefined;
}

/** An alternative cost can be paid: creatures to tap, or life with the needed permanent. */
function altCostOk(s: GameState, p: Player, a: NonNullable<CardDef['altCost']>): boolean {
  if (a.tap && tapCandidates(s, p, a.tap.filter).length < a.tap.n) return false;
  if (a.commander && !controlsCommander(s, p.id)) return false;
  if (a.life !== undefined && (p.sealed || p.life <= a.life || (a.ifSubtype && !p.battlefield.some((id) => subs(obj(s, id)).includes(a.ifSubtype as string))))) return false;
  return true;
}

/** Jaya Ballard's emblem: instant and sorcery spells can be cast from your graveyard (exiled afterwards), when nothing else allows it. */
function jayaCast(s: GameState, p: Player, o: GameObject): boolean {
  return !!p.emblems?.includes('jaya') && isInstantOrSorcery(o.def) && p.graveyard.includes(o.id) && !o.gyCastable && !lockeOk(s, p, o) && !prayFor(s, p, o);
}

/** Locke: a card it lets this player cast from a graveyard this turn. */
function lockeOk(s: GameState, p: Player, o: GameObject): boolean {
  return o.gyCastBy?.player === p.id && o.gyCastBy.turn === s.turn;
}

/** Banon, Edgar: the permanent whose once-per-turn graveyard cast allows this spell now, if any. */
function prayFor(s: GameState, p: Player, o: GameObject): GameObject | undefined {
  if (s.active !== p.id || !p.graveyard.includes(o.id)) return undefined;
  for (const id of p.battlefield) {
    const src = obj(s, id);
    const pr = src.def.pray;
    if (!pr || (p.prayed?.turn === s.turn && p.prayed.ids.includes(id))) continue;
    if (!matches(s, o, pr.filter, src)) continue;
    if (pr.thisTurn && !(p.gyNew?.turn === s.turn && p.gyNew.ids.includes(o.id))) continue;
    return src;
  }
  return undefined;
}

/** Mana for a spell, as cast: from the graveyard with flashback, or with kicker. */
function addCosts(a: Cost, b: Cost): Cost {
  const out: Cost = { generic: a.generic + b.generic };
  for (const c of [...COLORS, 'C'] as const) if ((a[c] ?? 0) + (b[c] ?? 0) > 0) out[c] = (a[c] ?? 0) + (b[c] ?? 0);
  if (a.hybrid || b.hybrid) out.hybrid = [...(a.hybrid ?? []), ...(b.hybrid ?? [])];
  return out;
}

function spellCost(s: GameState, o: GameObject, a: { x?: number; gy?: 'flashback' | 'static' | 'exile' | 'top' | 'foretell' | 'mayhem' | 'blitz' | 'blitzGy'; flash?: true; kicked?: true; alt?: true; morph?: true; mode?: number; harmonize?: number; kicks?: number; emerge?: true; sac?: number }): Cost {
  return lessPips(s, o, spellCostCutDown(s, o, a));
}

/** Morophon: up to one mana of each colour less, coloured mana only, for each effect that says so. */
function lessPips(s: GameState, o: GameObject, c: Cost): Cost {
  let out = c;
  for (const id of player(s, o.owner).battlefield) {
    const src = obj(s, id);
    const r = src.def.reducePips;
    if (!r || src.blank || !matches(s, o, r.filter, src)) continue;
    out = { ...out };
    const free = new Set<Color>(COLORS);
    for (const k of COLORS) {
      if (!out[k]) continue;
      out[k] = (out[k] as number) - 1;
      if (!out[k]) delete out[k];
      free.delete(k);
    }
    // A hybrid symbol is one of its colours, chosen before the cost is worked out (601.2b).
    if (out.hybrid) {
      const left = out.hybrid.filter((h) => {
        const hit = (h as string[]).find((k) => free.has(k as Color)) as Color | undefined;
        if (hit) free.delete(hit);
        return !hit;
      });
      if (left.length) out.hybrid = left;
      else delete out.hybrid;
    }
  }
  return out;
}

function spellCostCutDown(s: GameState, o: GameObject, a: Parameters<typeof spellCost>[2]): Cost {
  if (a.morph && o.def.morph) {
    // Cast face down it is a colorless creature spell with no name (702.37b), so what makes such spells cheaper applies.
    const plain: CardDef = { id: 'face-down', name: '', type: 'creature', typeLine: 'Creature', cost: { generic: 0 }, power: 2, toughness: 2, colors: [] };
    return castCost(s, { ...o, def: plain }, 0, { generic: 3 });
  }
  const cut = (a.emerge && a.sac !== undefined ? manaValue(obj(s, a.sac).def.cost) : 0) + spellCostCut(s, o, a.gy) + notHandCut(s, o, a.gy);
  if (cut > 0) {
    const base = spellCostBase(s, o, a);
    return { ...base, generic: Math.max(0, base.generic - cut) };
  }
  return spellCostBase(s, o, a);
}

/** Advanced Reconstruction at level 3: spells cast from anywhere but the hand cost less (the command zone counts). */
function notHandCut(s: GameState, o: GameObject, gy: string | undefined): number {
  const caster = player(s, o.impulse?.by ?? (o.gyCastBy?.turn === s.turn ? o.gyCastBy.player : o.owner));
  if (gy === 'blitz' || (!gy && !caster.command.includes(o.id))) return 0;
  return caster.battlefield.reduce((n, id) => {
    const r = obj(s, id).def.notHandReduce;
    return n + (r && (obj(s, id).level ?? 1) >= r.level ? r.n : 0);
  }, 0);
}

/** Generic mana taken off a spell by where it is cast from: Emet-Selch (graveyard), Urianger (exile). */
function spellCostCut(s: GameState, o: GameObject, gy: string | undefined): number {
  if (!gy) return 0;
  let cut = 0;
  if (gy === 'flashback' || gy === 'static' || gy === 'mayhem' || gy === 'blitzGy') for (const id of player(s, o.owner).battlefield) cut += obj(s, id).def.gyReduce ?? 0;
  if (gy === 'exile' && o.impulse?.reduce) cut += o.impulse.reduce;
  return cut;
}

function spellCostBase(s: GameState, o: GameObject, a: { x?: number; gy?: 'flashback' | 'static' | 'exile' | 'top' | 'foretell' | 'mayhem' | 'blitz' | 'blitzGy'; flash?: true; kicked?: true; alt?: true; morph?: true; mode?: number; harmonize?: number; kicks?: number; emerge?: true }): Cost {
  // An alternative cost instead of the mana cost.
  let alt = a.alt && o.def.altCost ? o.def.altCost.mana
    : a.emerge && o.def.emerge ? o.def.emerge
    : (a.gy === 'blitz' || a.gy === 'blitzGy') && o.def.blitz ? o.def.blitz.cost
    : a.gy === 'flashback' ? (o.def.flashback as Cost)
    : a.gy === 'foretell' ? (o.def.foretell as Cost)
    : a.gy === 'mayhem' ? (o.def.mayhem as Cost)
    : undefined;
  if (a.gy === 'flashback' && o.def.harmonize) {
    // Harmonize {X}...: X is paid too, less the power of the creature tapped.
    const cut = a.harmonize !== undefined && s.objects[a.harmonize] ? Math.max(0, creatureStats(s, s.objects[a.harmonize] as GameObject)[0]) : 0;
    const base = alt as Cost;
    alt = { ...base, generic: Math.max(0, base.generic + (o.def.xCost ? (a.x ?? 0) : 0) - cut) };
  }
  let extras = striveCost(o.def, a.x);
  if (a.kicked && o.def.kicker) extras = addCosts(extras, o.def.kicker);
  if (a.kicked && o.def.kickers) o.def.kickers.forEach((k, i) => { if ((a.kicks ?? 0) & (1 << i)) extras = addCosts(extras, k); });
  if (a.flash && o.def.flashExtra) extras = addCosts(extras, o.def.flashExtra);
  // Tiered and overload: the chosen mode can cost more.
  const extra = a.mode !== undefined ? modeOptions(o.def.spell)[a.mode]?.extraCost : undefined;
  if (extra) extras = addCosts(extras, extra);
  if (a.gy === 'exile' && o.impulse?.free) return castCost(s, o, 0, { generic: 0 }, extras);
  if (a.gy === 'exile' && o.impulse?.anyMana) return { generic: manaValue(castCost(s, o, a.x ?? 0, undefined, extras)) };
  return castCost(s, o, alt ? 0 : (a.x ?? 0), alt, extras);
}

/** Strive: the extra mana for `x` targets. */
function striveCost(d: CardDef, x: number | undefined): Cost {
  let out: Cost = { generic: 0 };
  for (let k = 1; d.strive && k < (x ?? 1); k++) out = addCosts(out, d.strive);
  return out;
}

/** Strive: the most targets this player can pay for (0 without a legal one). */
function maxStrive(s: GameState, p: Player, o: GameObject, gy: Parameters<typeof spellCost>[2]['gy']): number {
  const most = enumTargets(s, o.def.spell?.target as TargetSpec, p.id, o.id, true, o.def.spell?.targetFilter).length;
  let x = 0;
  while (x < most && findPayment(s, p.id, spellCost(s, o, { x: x + 1, gy }), undefined, false, o)) x++;
  return x;
}

/** What a spell does as this Cast chose it: its mode, and one more target for each paid by strive. */
function castAbility(s: GameState, me: number, d: CardDef, action: { mode?: number; x?: number; alt?: true; target?: Target }): Ability {
  if (action.alt && d.altCost?.overload) return d.altCost.overload;
  if (action.mode !== undefined) return modeOptions(d.spell)[action.mode] as Ability;
  const upToX = d.xTargets;
  if (upToX && d.spell && action.x) {
    // Up to X targets, each with its own effect (Pest Infestation).
    const { effect, ...of } = upToX;
    const each = Array.from({ length: action.x }, (_, pick): Effect[] => [{ k: 'modeTarget', pick, n: 1 }, effect]).flat();
    return { ...d.spell, effects: [...each, ...d.spell.effects], extraTargets: Array.from({ length: action.x }, () => ({ ...of, friendly: false, distinct: true, upTo: true })) };
  }
  let ab = d.spell ?? { effects: [], target: d.attach };
  // "X target creatures", "up to X target creatures": one pick for each, never more than there are targets.
  const xt = ab.xTargets;
  if (xt) {
    const { up, ...one } = xt;
    const n = Math.min(action.x ?? 0, xt.gyOf !== undefined ? (action.target?.t === 'player' ? player(s, action.target.id).graveyard.length : 0) : modeTargetChoices(s, me, one).length);
    ab = { ...ab, extraTargets: Array.from({ length: n }, () => ({ ...one, distinct: true, ...(up ? { upTo: true } : {}) })) };
  }
  // "Target creature with mana value X" (Entrancing Melody).
  if (ab.mvX) ab = { ...ab, targetFilter: { ...ab.targetFilter, minMv: action.x ?? 0, maxMv: action.x ?? 0 } };
  // "Mana value X or less": X is known once it is cast (Here Comes a New Hero!).
  if (ab.extraTargets?.some((e) => e.targetFilter?.maxMvX)) ab = { ...ab, extraTargets: ab.extraTargets.map((e) => (e.targetFilter?.maxMvX ? { ...e, targetFilter: { ...e.targetFilter, maxMvX: undefined, maxMv: action.x ?? 0 } } : e)) };
  if (!d.strive || !d.spell?.target || (action.x ?? 1) < 2) return ab;
  const one = { target: d.spell.target, ...(d.spell.targetFilter ? { targetFilter: d.spell.targetFilter } : {}), kind: 'target creature you control' as PickKind, friendly: true, distinct: true };
  return { ...ab, extraTargets: Array.from({ length: (action.x as number) - 1 }, () => one) };
}

const modeCache = new WeakMap<Ability, Ability[]>();

/** Effects that hurt their target: an extra mode target with one of these is offered opponents' permanents first. */
const PLAYER_SPECS = new Set<TargetSpec>(['any', 'player', 'opponent']);
const HARMFUL = new Set<Effect['k']>(['destroy', 'damage', 'exile', 'bounce', 'tapTarget', 'counter', 'steal', 'mill']);

/** A target kind in words, for the prompt of a mode's own target. */
function targetWords(spec: TargetSpec): string {
  if (spec === 'powerCreature') return 'creature with power 4 or greater';
  return spec.replace(/([A-Z])/g, ' $1').toLowerCase();
}

/** Several modes chosen together (with their numbers), as one ability. */
/** `no`: the printed number of the mode, when `i` only tells apart a mode chosen twice. */
function combineModes(chosen: { m: Ability; i: number; no?: number }[]): Ability {
  const aimed = chosen.filter(({ m }) => m.target);
  if (aimed.length < 2) {
    // One target at most: the set keeps the target of its targeted mode (Will of the Temur).
    const one = aimed[0]?.m;
    return { effects: chosen.flatMap(({ m }) => m.effects), ...(one?.target ? { target: one.target } : {}), ...(one?.targetFilter ? { targetFilter: one.targetFilter } : {}), ...(one?.extraTargets ? { extraTargets: one.extraTargets } : {}) };
  }
  // Several targets: the first targeted mode's is chosen with the Cast, the others right after (`extraTargets`).
  // Each mode's effects run on its own target, behind a `modeTarget` marker.
  // A mode that can target a player takes the Cast's target before the ones that only target permanents.
  // A spell on the stack can only be the Cast's target (Quandrix Command).
  const first = aimed.find(({ m }) => /Spell$|^spell$/.test(m.target as string)) ?? aimed.find(({ m }) => PLAYER_SPECS.has(m.target as TargetSpec)) ?? (aimed[0] as { m: Ability; i: number; no?: number });
  const rest = aimed.filter((x) => x !== first);
  const placeOf = (i: number) => (i === first.i ? -1 : rest.findIndex((x) => x.i === i));
  // Targets a mode has beyond its first come after those (Special Move's Foot Toss).
  const own: NonNullable<Ability['extraTargets']> = [];
  const startOf = new Map<number, number>();
  for (const { m, i } of aimed) {
    startOf.set(i, rest.length + own.length);
    for (const x of m.extraTargets ?? []) own.push({ ...x, ...(x.other !== undefined ? { other: x.other < 0 ? placeOf(i) : x.other + (startOf.get(i) as number) } : {}), ...(x.gyOf !== undefined ? { gyOf: x.gyOf < 0 ? placeOf(i) : x.gyOf + (startOf.get(i) as number) } : {}) });
  }
  const shift = (e: Effect, i: number): Effect => (e.k === 'toss' || e.k === 'nexusMove' || e.k === 'gyShuffle' || e.k === 'fightPick' ? { ...e, pick: e.pick + (startOf.get(i) as number) } : e);
  return {
    effects: chosen.flatMap(({ m, i }) => (m.target ? [{ k: 'modeTarget' as const, pick: placeOf(i), n: m.effects.length }, ...m.effects.map((e) => shift(e, i))] : m.effects)),
    target: first.m.target as TargetSpec,
    ...(first.m.targetFilter ? { targetFilter: first.m.targetFilter } : {}),
    extraTargets: rest.map(({ m, i, no }) => ({ target: m.target as TargetSpec, ...(m.targetFilter ? { targetFilter: m.targetFilter } : {}), kind: `${targetWords(m.target as TargetSpec)} (mode ${(no ?? i) + 1}${no !== undefined && chosen.filter((x) => x.no === no).length > 1 ? `, choice ${chosen.filter((x) => x.no === no && x.i <= i).length}` : ''})` as PickKind, friendly: !m.effects.some((e) => HARMFUL.has(e.k)) })).concat(own as never),
  };
}

/** The choices a modal spell offers: each mode, or each pair of modes for "choose two". */
/** The ways to choose three of `n` modes when a mode may be chosen more than once: the mode numbers of each option. */
export function modeTriples(n: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) for (let k = j; k < n; k++) out.push([i, j, k]);
  return out;
}

export function modeOptions(spell: Ability | undefined): Ability[] {
  if (!spell?.modes) return [];
  if (spell.pick !== 2 && spell.pick !== 3 && spell.pick !== 'any') return spell.modes;
  let r = modeCache.get(spell);
  if (!r && spell.pick === 'any') {
    // "Choose one or more": every non-empty set of modes; option k is the set whose bits are k + 1 (mode i is bit i).
    r = [];
    const ms = spell.modes;
    for (let mask = 1; mask < 1 << ms.length; mask++) {
      const chosen = ms.map((m, i) => ({ m, i })).filter(({ i }) => mask & (1 << i));
      const extra = chosen.length - 1;
      const cost: Partial<Ability> = {};
      if (extra > 0 && spell.escalate?.mana) cost.extraCost = Array.from({ length: extra }).reduce<Cost>((c) => addCosts(c, spell.escalate?.mana as Cost), { generic: 0 });
      if (extra > 0 && spell.escalate?.tap) cost.tapCost = spell.escalate.tap * extra;
      r.push({ ...combineModes(chosen), ...cost });
    }
    modeCache.set(spell, r);
  }
  if (!r && spell.pick === 3) {
    // Three modes, the same one as often as you like (700.2d), carried out in the printed order (`modeTriples`).
    r = modeTriples(spell.modes.length).map((t) => combineModes(t.map((k, i) => ({ m: (spell.modes as Ability[])[k] as Ability, i, no: k }))));
    modeCache.set(spell, r);
  }
  if (!r) {
    r = [];
    for (let i = 0; i < spell.modes.length; i++) {
      for (let j = i + 1; j < spell.modes.length; j++) {
        r.push(combineModes([i, j].map((k) => ({ m: (spell.modes as Ability[])[k] as Ability, i: k }))));
      }
    }
    modeCache.set(spell, r);
  }
  return r;
}

/** `only`: just this exiled card, being played as an ability resolves (hideaway). */
/** A spell with split second is on the stack: no other spells, and only mana abilities (702.61a). Its triggers and special actions go on. */
export const splitSecond = (s: GameState): boolean => s.stack.some((i) => (i.kind === 'spell' || !!i.copy) && !!s.objects[i.objectId ?? i.source]?.def.splitSecond);

function addSpells(s: GameState, p: Player, out: Action[], sorceryOk: boolean, only?: number): void {
  const from = out.length;
  addSpellCasts(s, p, out, sorceryOk, only);
  if (s.stack.length && splitSecond(s)) {
    out.splice(from, out.length - from, ...out.slice(from).filter((a) => a.type !== 'Cast'));
    return;
  }
  {
    // Phyrexian mana: each symbol can be paid with 2 life instead.
    const pips = (id: number) => phyrexianPips(obj(s, id).def.cost);
    const most = Math.max(0, ...(only !== undefined ? [only] : [...p.hand, ...p.command, ...p.graveyard, ...p.exile, ...p.library.slice(-1)]).map(pips));
    if (most) withLife(s, p, out, (a) => (a.type === 'Cast' && !a.alt && !a.morph && !a.omen && !a.back && !a.fuse && a.gy !== 'flashback' && a.gy !== 'foretell' && a.gy !== 'mayhem' && a.gy !== 'blitz' && a.gy !== 'blitzGy' && !(a.gy === 'exile' && (obj(s, a.id).impulse?.free || obj(s, a.id).impulse?.anyMana)) ? pips(a.id) : 0), most, (to) => addSpellCasts(s, p, to, sorceryOk, only));
  }
  // "Discard a card or pay N life" (Bitter Triumph): each cast comes as a discard and as a life payment, the engine's pick first.
  for (let k = out.length - 1; k >= from; k--) {
    const a = out[k] as Action;
    if (a.type !== 'Cast') continue;
    const cost = obj(s, a.id).def.discardOrLife;
    if (!cost) continue;
    const discard = p.hand.some((h) => h !== a.id) ? [a] : [];
    const life = p.life >= cost && !p.sealed ? [{ ...a, payLife: true as const }] : [];
    const spare = p.hand.filter((h) => h !== a.id && obj(s, h).def.type === 'land').length;
    const both = spare >= 2 || p.life <= cost + 5 ? [...discard, ...life] : [...life, ...discard];
    out.splice(k, 1, ...both);
  }
  // "As an additional cost, sacrifice a creature" (Ultimate Nullification): one cast per creature, the engine's pick first.
  for (let k = out.length - 1; k >= from; k--) {
    const a = out[k] as Action;
    if (a.type !== 'Cast' || a.sac !== undefined) continue;
    const stc = obj(s, a.id).def.sacToCast;
    if (!stc) continue;
    const victims = sacToCastOrder(s, p, stc);
    out.splice(k, 1, ...victims.map((v) => ({ ...a, sac: v.id })));
  }
}

/** Creatures that can be sacrificed to cast a spell with `sacToCast`, the least valuable (the engine's pick) first. */
function sacToCastOrder(s: GameState, p: Player, stc: NonNullable<CardDef['sacToCast']>): GameObject[] {
  return p.battlefield.map((b) => obj(s, b)).filter((c) => canSac(s, c) && (isCreature(c) || stc.notType === 'land') && matches(s, c, stc)).sort((a, b) => cardWorth(a) - cardWorth(b) || a.id - b.id);
}

function addSpellCasts(s: GameState, p: Player, out: Action[], sorceryOk: boolean, only?: number): void {
  if (p.noSpellsTurn === s.turn) return;
  // Conqueror's Flail: while attached, its controller's opponents can't cast spells during that player's turn.
  if (s.active !== p.id && player(s, s.active).battlefield.some((id) => obj(s, id).def.silenceOpps && obj(s, id).attachedTo !== undefined)) return;
  // Brisela: her opponents can't cast cheap spells.
  const cheap = s.players.flatMap((q) => (q.id === p.id ? [] : q.battlefield.map((id) => obj(s, id)).filter((o) => !o.blank).map((o) => o.def.oppsNoCheap))).reduce((a, b) => (b === undefined ? a : Math.max(a ?? 0, b)), undefined);
  const entries: { id: number; gy?: 'flashback' | 'static' | 'exile' | 'top' | 'foretell' | 'mayhem' | 'blitz' | 'blitzGy'; omen?: true; back?: true; fuse?: true }[] = [...p.hand, ...p.command].map((id) => ({ id }));
  for (const id of p.hand) if (obj(s, id).def.omen && !obj(s, id).def.omen?.aftermath) entries.push({ id, omen: true });
  for (const id of p.hand) if (obj(s, id).def.fuse) entries.push({ id, fuse: true });
  // Modal double-faced cards: the back face, from the hand or (a commander) the command zone.
  for (const id of [...p.hand, ...p.command]) if (obj(s, id).def.mdfc && obj(s, id).def.back?.type !== 'land') entries.push({ id, back: true });
  // Aftermath: the second half, only from the graveyard.
  for (const id of p.graveyard) if (obj(s, id).def.omen?.aftermath) entries.push({ id, gy: 'static', omen: true });
  // Mayhem: cards you discarded this turn, from your graveyard.
  if (p.discarded?.turn === s.turn) for (const id of p.discarded.ids) if (obj(s, id).def.mayhem && p.graveyard.includes(id)) entries.push({ id, gy: 'mayhem' });
  for (const id of playableExile(s, p)) if (obj(s, id).def.type !== 'land') entries.push({ id, gy: 'exile' });
  for (const id of p.exile) {
    const x = obj(s, id);
    if (x.foretold !== undefined && x.foretold < s.turn && x.def.foretell) entries.push({ id, gy: 'foretell' });
  }
  // Helmut Zemo: a card it lets you cast from your graveyard this turn.
  for (const id of p.graveyard) if (obj(s, id).zemoFrom !== undefined && !entries.some((e) => e.id === id && e.gy === 'static')) entries.push({ id, gy: 'static' });
  // Foretell is a special action any time you have priority during your turn.
  if (s.active === p.id) {
    for (const id of p.hand) {
      if (obj(s, id).def.foretell && findPayment(s, p.id, { generic: 2 })) out.push({ type: 'Foretell', id });
    }
  }
  const top = p.library[p.library.length - 1];
  if (top !== undefined) {
    const t = obj(s, top);
    for (const pid of p.battlefield) {
      const src = obj(s, pid);
      const f = src.def.topCast;
      if (src.def.topCastAttached && (src.attachedTo === undefined || !s.objects[src.attachedTo])) continue;
      if (src.def.topCastPowers && new Set(p.battlefield.map((x) => obj(s, x)).filter((c) => isCreature(c)).map((c) => creatureStats(s, c)[0])).size < src.def.topCastPowers) continue;
      if (f && matches(s, t, f, src)) {
        entries.push({ id: top, gy: 'top' });
        break;
      }
    }
  }
  for (const id of p.graveyard) {
    const o = obj(s, id);
    if (o.def.flashback) entries.push({ id, gy: 'flashback' });
    if (castableFromGy(s, p, o)) entries.push({ id, gy: 'static' });
    if (o.def.blitz?.fromGraveyard && p.hand.length >= (o.def.blitz.discard ?? 0)) entries.push({ id, gy: 'blitzGy' });
  }
  for (const id of p.hand) {
    const b = obj(s, id).def.blitz;
    if (b && p.hand.length - 1 >= (b.discard ?? 0)) entries.push({ id, gy: 'blitz' });
  }
  // Hildibrand: its Adventure from the graveyard until the end of your next turn.
  for (const id of p.graveyard) {
    const o = obj(s, id);
    if (o.advGyUntil !== undefined && s.turn <= o.advGyUntil && o.def.omen) entries.push({ id, gy: 'static', omen: true });
  }
  // Locke: cards in other players' graveyards it lets you cast this turn.
  for (const q of s.players) if (q.id !== p.id) for (const id of q.graveyard) if (lockeOk(s, p, obj(s, id))) entries.push({ id, gy: 'static' });
  for (const { id, gy, omen, back, fuse } of only !== undefined ? [{ id: only, gy: 'exile' as const, omen: undefined, back: undefined, fuse: undefined }] : entries) {
    // The omen half is offered as its own sorcery (a look-alike object, not stored).
    const o0 = obj(s, id);
    const o = omen || back || fuse ? { ...o0, def: (omen ? o0.def.omen : fuse ? o0.def.fuse : o0.def.back) as CardDef } : o0;
    const def = o.def;
    if (def.type === 'land') continue;
    if (onlyZero && (!def.xCost || def.paidTimes || def.strive || def.spell?.mvX)) continue;
    const instantSpeed =
      def.type === 'instant' ||
      (def.keywords?.includes('flash') ?? false) ||
      p.battlefield.some((pid) => {
        const d = obj(s, pid).def;
        return (!!d.flashFor && matches(s, o, d.flashFor, obj(s, pid))) || (!!d.flashForAny && d.flashForAny.some((f) => matches(s, o, f, obj(s, pid))));
      }) ||
      p.flashTurn === s.turn ||
      (p.flashType?.turn === s.turn && subs(o).includes(p.flashType.type)) ||
      p.battlefield.some((pid) => obj(s, pid).def.flashWhileTapped && obj(s, pid).tapped) ||
      (p.battlefield.some((pid) => obj(s, pid).def.flashIfOppCast) && s.players.some((q) => q.id !== p.id && q.spellsTurn?.turn === s.turn));
    const flashOnly = !instantSpeed && !sorceryOk && !!def.flashExtra && !gy;
    if (!instantSpeed && !sorceryOk && !flashOnly) continue;
    if (def.extraDiscard && p.hand.filter((h) => h !== id).length < def.extraDiscard) continue;
    const stc = def.sacToCast;
    if (stc && !p.battlefield.some((b) => (isCreature(obj(s, b)) || stc.notType === 'land') && matches(s, obj(s, b), stc))) continue;
    if (gy === 'flashback' && def.flashbackLife && (p.sealed || p.life <= def.flashbackLife)) continue;
    if (def.noCastBefore && p.turns < def.noCastBefore) continue;
    if (cheap !== undefined && manaValue(def.cost) <= cheap && !def.xCost) continue;
    if (def.spell?.effects.some((e) => e.k === 'decimate') && !decimateOk(s)) continue;
    let x0: number | undefined;
    // Only the largest affordable X is offered.
    // Without paying the mana cost X is 0: worth offering only when the card must be played now or not at all.
    if (def.xCost) x0 = gy === 'exile' && o.impulse?.free ? 0 : maxX(s, p.id, o);
    // Strive: X is the number of targets, the most it can pay for.
    if (def.strive) x0 = maxStrive(s, p, o, gy);
    if (def.strive && !x0) continue;
    if (def.maxXPlayers && x0 !== undefined) x0 = Math.min(x0, s.players.filter((q) => !q.eliminated).length);
    // "X target creatures": no more than there are; the engine's pick is one for each opposing creature, when it can pay for more.
    const xt = def.spell?.xTargets;
    let fewerX: number | undefined;
    if (xt && !xt.up && x0 !== undefined) {
      const ids = modeTargetChoices(s, p.id, xt);
      x0 = Math.min(x0, ids.length);
      const foes = xt.friendly ? 0 : ids.filter((t) => t >= 0 && obj(s, t).owner !== p.id).length;
      if (foes > 0 && foes < x0) fewerX = foes;
    }
    // Black Sun's Zenith: also the X that takes the most from opponents for the least of your own.
    if (def.spell?.effects[0]?.k === 'minusEach' && def.spell.effects[0].byX && x0 !== undefined) {
      const worth = (x: number) => battlefieldCreatures(s).filter((c) => creatureStats(s, c)[1] - c.damage <= x).reduce((n, c) => n + creatureValue(s, c) * (c.owner === p.id ? -1.2 : 1), 0) - x * 0.1;
      let best = x0;
      for (let x = x0 - 1; x > 0; x--) if (worth(x) >= worth(best)) best = x;
      if (best < x0) fewerX = best;
    }
    if (onlyZero) [x0, fewerX] = [0, undefined];
    const noX = !onlyZero && x0 !== undefined && x0 < 1 && only === undefined && !def.paidTimes && !def.spell?.mvX;
    let variants: { flash?: true; kicked?: true; gift?: true; alt?: true; morph?: true; choose?: string; omen?: true; back?: true; fuse?: true; harmonize?: number; kicks?: number; emerge?: true; sac?: number }[] = noX ? [] : [omen ? { omen: true } : back ? { back: true } : fuse ? { fuse: true } : {}];
    if (gy === 'flashback' && def.harmonize) {
      // Harmonize: tap an untapped creature of your choice to pay less (your most powerful first; one of each name and power).
      const tappers = p.battlefield.map((x) => obj(s, x)).filter((c) => isCreature(c) && !c.tapped && creatureStats(s, c)[0] > 0).sort((a, b) => creatureStats(s, b)[0] - creatureStats(s, a)[0] || a.id - b.id);
      const seen = new Set<string>();
      for (const c of tappers) {
        const key = `${c.def.id}:${creatureStats(s, c)[0]}:${c.isToken}`;
        if (!seen.has(key)) variants.push({ harmonize: c.id });
        seen.add(key);
      }
    }
    const own = !gy || gy === 'top';
    if (def.kicker && own && (!def.kickBlight || blightable(s, p, def.kickBlight).length)) variants.push({ kicked: true });
    if (def.kickers && own) for (const kicks of [1, 2, 3]) variants.push({ kicked: true, kicks });
    if (def.emerge && own) {
      // Emerge: one of each creature that could be sacrificed, the least useful first.
      const seen = new Set<string>();
      for (const c of p.battlefield.map((x) => obj(s, x)).filter((c) => isCreature(c) && canSac(s, c)).sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id)) {
        const key = `${c.def.id}:${c.counters}:${c.isToken}:${c.tapped}`;
        if (!seen.has(key)) variants.push({ emerge: true, sac: c.id });
        seen.add(key);
      }
    }
    if (def.gift) variants.push({ gift: true });
    if (def.altCost && own && altCostOk(s, p, def.altCost)) variants.push({ alt: true });
    if (def.morph && !gy && sorceryOk) variants.push({ morph: true });
    if (def.chooseType === 'type' && !gy) {
      // The player names a creature type as the permanent is cast; the engine's own pick comes first.
      const types = typeChoices(s, p);
      if (types.length > 1) variants = variants.flatMap((v) => types.map((t) => ({ ...v, choose: t })));
    }
    if (def.chooseType === 'color' && !gy) {
      // The player names a color as the permanent is cast; the engine's own pick comes first.
      const pick = chooseFor(s, { def, owner: p.id } as GameObject);
      const colors = [...COLORS].sort((a, b) => Number(b === pick) - Number(a === pick));
      variants = variants.flatMap((v) => colors.map((c) => ({ ...v, choose: c })));
    }
    if (def.spell?.effects.some((e) => e.k === 'palisade')) {
      // Raise the Palisade: name a creature type on the battlefield; the engine's pick (its own most common type) first.
      const types = palisadeTypes(s, p);
      if (types.length) variants = variants.flatMap((v) => types.map((t) => ({ ...v, choose: t })));
    }
    if (flashOnly) variants = variants.map((v) => ({ ...v, flash: true as const }));
    // With no X affordable the plain way, only harmonize (which can pay more) is left.
    if (noX) variants = variants.filter((v) => v.harmonize !== undefined);
    for (const v0 of variants) {
      const v = v0;
      let x = x0;
      if (v.harmonize !== undefined && def.xCost && !onlyZero) {
        // The tapped creature's power pays for X too: offer the largest X.
        const power = Math.max(0, creatureStats(s, obj(s, v.harmonize))[0]);
        let best = -1;
        for (let k = 0; k <= 30; k++) {
          if (!findPayment(s, p.id, spellCost(s, o, { x: k, gy, harmonize: v.harmonize }), v.harmonize, def.improvise, o)) break;
          best = k;
        }
        if (best < 1 || best <= power - 1) continue;
        x = best;
      }
      const pays = (mode?: number) =>
        !!findPayment(s, p.id, spellCost(s, o, { x, gy, mode, ...(v.flash ? { flash: true as const } : {}), ...(v.kicked ? { kicked: true as const } : {}), ...(v.alt ? { alt: true as const } : {}), ...(v.morph ? { morph: true as const } : {}), ...(v.harmonize !== undefined ? { harmonize: v.harmonize } : {}), ...(v.kicks ? { kicks: v.kicks } : {}), ...(v.emerge ? { emerge: true as const, sac: v.sac } : {}) }), v.harmonize ?? (v.emerge ? v.sac : undefined), def.improvise, o);
      const modes = modeOptions(def.spell);
      if (modes.length) {
        const commander = p.battlefield.some((cid) => obj(s, cid).isCommander);
        modes.forEach((m, mode) => {
          // Will of the Temur: both modes only while you control a commander.
          if (def.spell?.bothIfCommander && mode === 2 && !commander) return;
          // Escalate by tapping creatures; every other mode's own target must exist.
          if (m.tapCost && tapCandidates(s, p, {}).length < m.tapCost) return;
          if (m.extraTargets?.some((x) => !x.upTo && !modeTargetChoices(s, p.id, x).length)) return;
          if (!pays(mode)) return;
          if (m.target) {
            for (const t of enumTargets(s, m.target, p.id, id, true, m.targetFilter)) out.push(castAction(id, t, x, mode, gy, v));
          } else out.push(castAction(id, undefined, x, mode, gy, v));
        });
        continue;
      }
      if (!pays()) continue;
      const spec = v.alt && def.altCost?.overload ? undefined : def.spell?.target ?? def.attach;
      if (spec) {
        const biters = def.spell?.effects.some((e) => e.k === 'bite' || e.k === 'throneFight') || def.spell?.modes?.some((m) => m.effects.some((e) => e.k === 'bite')) ? biterOptions(s, p) : [undefined];
        if (!biters.length) continue;
        for (const t of enumTargets(s, spec, p.id, id, true, def.spell?.targetFilter)) {
          if (def.spell?.mvX) {
            // The target's mana value is X.
            const mv = t.t === 'object' ? manaValue(obj(s, t.id).def.cost) : 0;
            if (mv <= (x ?? 0)) out.push(castAction(id, t, mv, undefined, gy, v));
            continue;
          }
          if (xt?.gyOf !== undefined) {
            // X cards of that player's graveyard: no more than it holds (Suffer the Past).
            const n = t.t === 'player' ? Math.min(x ?? 0, player(s, t.id).graveyard.length) : 0;
            if (n > 0) out.push(castAction(id, t, n, undefined, gy, v));
            continue;
          }
          // Temporal Tribulation: two targets (601.2c).
          if (def.spell?.effects.some((e) => e.k === 'flicker' && e.second) && p.battlefield.length < 2) break;
          if (def.spell?.extraTargets && !canFillKinds(s, p.id, def.spell.extraTargets.map((e) => e.kind), new Set(), { ability: def.spell, target: t })) break;
          for (const w of biters) {
            const a = castAction(id, t, x, undefined, gy, v) as Extract<Action, { type: 'Cast' }>;
            if (w !== undefined) a.with = w;
            out.push(a);
          }
        }
      } else {
        // Targets that are all chosen after casting (Magma Opus): there must be enough of them.
        if (def.spell?.extraTargets && !canFillKinds(s, p.id, def.spell.extraTargets.map((e) => e.kind), new Set(), { ability: def.spell })) continue;
        if (fewerX !== undefined) out.push(castAction(id, undefined, fewerX, undefined, gy, v));
        out.push(castAction(id, undefined, x, undefined, gy, v));
      }
    }
  }
}

function castAction(id: number, target?: Target, x?: number, mode?: number, gy?: 'flashback' | 'static' | 'exile' | 'top' | 'foretell' | 'mayhem' | 'blitz' | 'blitzGy', v: { flash?: true; kicked?: true; gift?: true; alt?: true; morph?: true; choose?: string; omen?: true; back?: true; fuse?: true; harmonize?: number; kicks?: number; emerge?: true; sac?: number } = {}): Action {
  const a: Extract<Action, { type: 'Cast' }> = { type: 'Cast', id };
  if (target) a.target = target;
  if (x !== undefined) a.x = x;
  if (mode !== undefined) a.mode = mode;
  if (gy) a.gy = gy;
  if (v.flash) a.flash = true;
  if (v.kicked) a.kicked = true;
  if (v.gift) a.gift = true;
  if (v.alt) a.alt = true;
  if (v.morph) a.morph = true;
  if (v.choose) a.choose = v.choose;
  if (v.omen) a.omen = true;
  if (v.back) a.back = true;
  if (v.fuse) a.fuse = true;
  if (v.harmonize !== undefined) a.harmonize = v.harmonize;
  if (v.kicks) a.kicks = v.kicks;
  if (v.emerge) a.emerge = true;
  if (v.sac !== undefined) a.sac = v.sac;
  return a;
}

/** Creatures of yours that can deal bite damage: strongest first, one per distinct power and damage keywords. */
function biterOptions(s: GameState, p: Player): number[] {
  const seen = new Set<string>();
  const out: number[] = [];
  const mine = p.battlefield
    .map((id) => obj(s, id))
    .filter((o) => isCreature(o) && !hasKeyword(o, 'shroud'))
    .sort((a, b) => creatureStats(s, b)[0] - creatureStats(s, a)[0] || a.id - b.id);
  for (const o of mine) {
    const key = [creatureStats(s, o)[0], ...(['deathtouch', 'lifelink', 'trample'] as const).filter((k) => hasKeyword(o, k))].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(o.id);
    if (out.length >= 6) break;
  }
  return out;
}

/** Ways to crew: the engine's pick first, then other sets where every creature is needed (at most 20). */
export function crewOptions(s: GameState, playerId: number, vehicle: number, n: number): number[][] {
  const pick = crewers(s, playerId, vehicle, n);
  if (!pick) return [];
  const cands = player(s, playerId)
    .battlefield.map((id) => obj(s, id))
    .filter((o) => o.id !== vehicle && isCreature(o) && !o.tapped && creatureStats(s, o)[0] > 0)
    .sort((a, b) => creatureStats(s, b)[0] - creatureStats(s, a)[0] || a.id - b.id)
    .slice(0, 10);
  const power = cands.map((o) => creatureStats(s, o)[0]);
  const key = (ids: number[]) => [...ids].sort((a, b) => a - b).join(',');
  const out: number[][] = [pick];
  const seen = new Set([key(pick)]);
  const sets: number[][] = [];
  for (let mask = 1; mask < 1 << cands.length; mask++) {
    let sum = 0;
    let min = Infinity;
    const ids: number[] = [];
    for (let i = 0; i < cands.length; i++) {
      if (!(mask & (1 << i))) continue;
      sum += power[i] as number;
      min = Math.min(min, power[i] as number);
      ids.push((cands[i] as GameObject).id);
    }
    if (sum >= n && sum - min < n && !seen.has(key(ids))) {
      seen.add(key(ids));
      sets.push(ids);
    }
  }
  sets.sort((a, b) => a.length - b.length || key(a).localeCompare(key(b)));
  return [...out, ...sets].slice(0, 20);
}

/** Station: other untapped creatures you control with power above 0, strongest first. */
function stationers(s: GameState, p: Player, ship: GameObject): GameObject[] {
  return p.battlefield
    .map((id) => obj(s, id))
    .filter((c) => c.id !== ship.id && isCreature(c) && !c.tapped && creatureStats(s, c)[0] > 0)
    .sort((a, b) => creatureStats(s, b)[0] - creatureStats(s, a)[0] || a.id - b.id);
}

/** Put charge counters on a permanent (Optimization Annex adds one more on your artifacts). */
function addCharge(s: GameState, o: GameObject, n: number): void {
  if (n <= 0) return;
  const extra = isArtifact(o.def) ? player(s, o.owner).battlefield.filter((id) => obj(s, id).def.chargeBonus).length : 0;
  o.charge = (o.charge ?? 0) + n + extra;
}

/**
 * Assimilate: a creature card (from any zone) or a permanent comes under `me`'s control with a +1/+1 counter. It is a
 * Borg artifact creature and loses its other creature types (`baseDef` restores the card when it leaves).
 */
function assimilate(s: GameState, me: Player, id: number, from: ZoneName): GameObject {
  const o = obj(s, id);
  const printed = o.baseDef ?? o.def;
  const borg: CardDef = { ...printed, type: 'creature', typeLine: `${printed.legendary ? 'Legendary ' : ''}Artifact Creature — Borg` };
  if (from === 'battlefield') {
    gainControl(s, o, me.id);
  } else {
    removeFrom(player(s, o.owner)[from], id);
    if (o.owner !== me.id) {
      o.realOwner = o.owner;
      o.owner = me.id;
    }
    place(s, id, 'battlefield', from);
  }
  if (!me.battlefield.includes(id)) return o;
  o.baseDef ??= printed;
  o.def = borg;
  addCounters(s, o, 1, me.id);
  log(s, `assimilates ${printed.name}`);
  return o;
}

/** Untapped creatures that can crew (summoning-sick ones too), weakest first, enough for `n` power; null if none. */
function crewers(s: GameState, playerId: number, vehicle: number, n: number): number[] | null {
  const mine = player(s, playerId)
    .battlefield.map((id) => obj(s, id))
    .filter((o) => o.id !== vehicle && isCreature(o) && !o.tapped)
    .map((o) => ({ id: o.id, power: Math.max(0, creatureStats(s, o)[0]) }))
    .sort((a, b) => a.power - b.power || a.id - b.id);
  const total = mine.reduce((t, c) => t + c.power, 0);
  if (total < n) return null;
  // Prefer the smallest set: take the strongest creatures first until the requirement is met, then drop extras.
  const chosen: { id: number; power: number }[] = [];
  let sum = 0;
  for (const c of [...mine].reverse()) {
    if (sum >= n) break;
    chosen.push(c);
    sum += c.power;
  }
  for (const c of [...chosen].sort((a, b) => a.power - b.power)) {
    if (sum - c.power >= n) {
      chosen.splice(chosen.indexOf(c), 1);
      sum -= c.power;
    }
  }
  return chosen.map((c) => c.id);
}

/** Untapped-or-not artifacts the player could pay a cost with, cheapest first (tokens first, the source last). */
function artifactsFor(s: GameState, p: Player, source: number, untappedOnly: boolean): number[] {
  return p.battlefield
    .map((id) => obj(s, id))
    .filter((o) => isArtifact(o.def) && (!untappedOnly || !o.tapped))
    .sort((a, b) => Number(a.id === source) - Number(b.id === source) || Number(b.isToken) - Number(a.isToken) || manaValue(a.def.cost) - manaValue(b.def.cost) || a.id - b.id)
    .map((o) => o.id);
}

/** "It can't be sacrificed" (Stilt-Man). */
const canSac = (s: GameState, o: GameObject): boolean => o.noSacUntil === undefined || o.noSacUntil < s.turn;

/** Creatures that can be sacrificed to an ability, least valuable first. */
function sacrificeCandidates(s: GameState, p: Player, source: GameObject, c: NonNullable<NonNullable<CardDef['activated']>[number]['sacCreature']>): GameObject[] {
  return p.battlefield
    .map((id) => obj(s, id))
    .filter((o) => canSac(s, o) && (c.permanent || isCreature(o)) && (!c.other || o.id !== source.id) && matches(s, o, c.filter))
    .sort((a, b) => (c.permanent ? Number(a.id === source.id) - Number(b.id === source.id) || sacWorth(s, a) - sacWorth(s, b) : creatureValue(s, a) - creatureValue(s, b)) || a.id - b.id);
}

/** What giving up a permanent costs: tokens and mana rocks little, creatures by their worth. */
function sacWorth(s: GameState, o: GameObject): number {
  return (o.isToken ? 0 : manaValue(o.def.cost) + 1) + (isCreature(o) ? creatureValue(s, o) : 0);
}

/** Untapped creatures that match, least valuable first (tapping for a cost ignores summoning sickness). */
function tapCandidates(s: GameState, p: Player, f: CardFilter): GameObject[] {
  return p.battlefield
    .map((id) => obj(s, id))
    .filter((o) => isCreature(o) && !o.tapped && matches(s, o, f))
    .sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id);
}

/** A player's tapped creatures, the most valuable first (Halo Fountain untaps them as a cost). */
function tappedCreatures(s: GameState, p: Player): GameObject[] {
  return p.battlefield.map((id) => obj(s, id)).filter((o) => isCreature(o) && o.tapped).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
}

/** Untapped creatures whose mana ability can help pay for an ability, and so be untapped for its cost (601.2g: mana comes first). */
function manaCreatures(s: GameState, p: Player, a: Activated, exclude: number): { id: number; color: Color | 'C' }[] {
  return manaSources(s, p.id, exclude)
    .filter((x) => isCreature(obj(s, x.id)) && !x.filter && !x.pair && !x.lent && !manaOf(s, obj(s, x.id))?.sacrifice && !obj(s, x.id).def.mana?.anyFor)
    .map((x) => ({ id: x.id, color: x.colors.find((c) => a.mana?.[c]) ?? x.colors[0] ?? 'C' }))
    .sort((x, y) => Number(!!a.mana?.[y.color as Color]) - Number(!!a.mana?.[x.color as Color]) || x.id - y.id);
}

const isEquip = (a: Activated): boolean => !!a.sorcery && a.effects.some((e) => e.k === 'attach');

/** The mana an activated ability costs right now (X and cost reductions applied). */
function activationCost(s: GameState, p: Player, o: GameObject, a: NonNullable<CardDef['activated']>[number], x: number, target?: Target | null): Cost {
  const base: Cost = { ...lessPhyrexian(a.mana ?? { generic: 0 }), ...(a.xCost ? { hasX: true } : {}) };
  let generic = base.generic + (a.xCost ? x * (a.xTimes ?? 1) : 0);
  const tObj = target && target.t === 'object' ? s.objects[target.id] : undefined;
  if (isEquip(a)) {
    const artifacts = p.battlefield.filter((id) => isArtifact(obj(s, id).def)).length;
    if (p.battlefield.some((id) => { const f = obj(s, id).def.equipFree; return !!f && artifacts >= f.artifacts; })) return { generic: 0 };
    if (tObj?.def.equipDiscount) generic = Math.max(0, generic - tObj.def.equipDiscount);
  }
  // Professor Hojo: the first ability you activate on your turn that targets your creature costs {2} less.
  if (tObj && tObj.owner === p.id && isCreature(tObj) && s.active === p.id && p.ownTargetTurn !== s.turn && p.battlefield.some((id) => obj(s, id).def.hojo)) {
    generic = Math.max(0, generic - 2);
  }
  if (a.reduce) {
    let n = countOf(s, p.id, a.reduce.count);
    if (a.reduce.excludeSelf && matches(s, o, a.reduce.count.filter, o)) n--;
    generic = Math.max(0, generic - a.reduce.per * Math.max(0, n));
  }
  if (a.reduceCharge) generic = Math.max(0, generic - (o.charge ?? 0));
  if (a.reduceFlat && countOf(s, p.id, a.reduceFlat.count) >= a.reduceFlat.atLeast) generic = Math.max(0, generic - a.reduceFlat.n);
  if (a.boast) {
    // Dragonkin Berserker: {1} less for each Dragon you control, per Berserker.
    for (const id of p.battlefield) {
      const sub = obj(s, id).def.boastDiscount;
      if (sub) generic = Math.max(0, generic - p.battlefield.filter((x) => subs(obj(s, x)).includes(sub)).length);
    }
  }
  return generic === base.generic ? base : { ...base, generic };
}

/**
 * What a legal Activate action would cost right now: the mana after every reduction (equip discounts, Puresteel
 * Paladin, Professor Hojo, counted reductions, boast discounts) with its target and X, and any life it costs.
 * Pure: the state is not changed. Null for other actions or a missing ability.
 */
export function activationQuote(s: GameState, action: Action): { mana: Cost; life?: number } | null {
  if (action.type !== 'Activate') return null;
  const o = s.objects[action.id];
  const a = o?.def.activated?.[action.ability];
  if (!o || !a) return null;
  const p = player(s, s.decider);
  const mana = a.mana || a.reduce || a.xCost ? activationCost(s, p, o, a, action.x ?? 0, action.target) : { generic: 0 };
  return a.life ? { mana, life: a.life } : { mana };
}

/** Counters with their own fields; every other named counter on a permanent is kept in `GameObject.charge`. */
const OWN_COUNTERS = new Set(['loyalty', 'stun', 'shield', 'lore', 'finality', 'vow', 'cell', 'a', 'an', 'the', 'more', 'those', 'its', 'of', 'with', 'had', 'that', 'each', 'any', 'no', 'one', 'two', 'three', 'six', 'nine', 'four', 'five', 'x', 's', 'counter', 'many', 'additional', 'different', 'same', 'kind',
  // Filler words, keyword counters and counters players get, which never go in `charge`.
  'another', 'and', 'all', 'instead', 'everything', 'energy', 'poison', 'rad', 'experience', 'ticket',
  'flying', 'first', 'double', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance', 'strike', 'decayed', 'shadow']);

/**
 * The kind of counter a card keeps in `GameObject.charge` ("charge", "time", "quest", "soul", "page", ...), read from its
 * rules text; Spacecraft use charge counters. Undefined when the card names no such counter.
 */
export function counterKind(def: CardDef): string | undefined {
  for (const m of (def.text ?? '').matchAll(/(?:^|[^+\-\/\w])([a-z]+) counters?\b/gi)) {
    const w = (m[1] as string).toLowerCase();
    if (!OWN_COUNTERS.has(w)) return w;
  }
  return def.station ? 'charge' : undefined;
}

/**
 * The named counters on a permanent ("gold", "page", "quest", "charge", ...) with their kind, or undefined when it has
 * none. +1/+1, stun, shield, lore, loyalty and cell counters are separate pools and never appear here.
 */
export function namedCounters(o: GameObject): { kind: string; count: number } | undefined {
  if (!o.charge) return undefined;
  // A copy or an assimilated card keeps the counters it already had, so its own text names them.
  return { kind: counterKind(o.baseDef ?? o.def) ?? counterKind(o.def) ?? 'charge', count: o.charge };
}

/** Can the non-mana costs of this ability be paid right now? */
function extrasPayable(s: GameState, p: Player, o: GameObject, a: NonNullable<CardDef['activated']>[number]): boolean {
  return extrasProblem(s, p, o, a) === null;
}

/** Your creatures except `not`, the least valuable first. */
function sacFodder(s: GameState, p: Player, not: number): GameObject[] {
  return p.battlefield.filter((id) => id !== not).map((id) => obj(s, id)).filter((c) => isCreature(c)).sort((a, b) => cardWorth(a) - cardWorth(b) || a.id - b.id);
}

/** Why an activated ability's extra costs or conditions can't be met right now, or null when they can. */
function extrasProblem(s: GameState, p: Player, o: GameObject, a: NonNullable<CardDef['activated']>[number]): string | null {
  if (a.once && o.loyaltyUsed) return 'Already used this turn';
  if (a.loyalty !== undefined && s.players.some((q) => q.battlefield.some((id) => obj(s, id).def.immortalSun))) return 'The Immortal Sun stops loyalty abilities';
  if (a.boast && !attackedThisTurn(s, o)) return 'Boast: only if it attacked this turn';
  if (a.sacrifice && !canSac(s, o)) return "It can't be sacrificed";
  if (a.cond?.selfCounter && o.counters <= 0) return 'Only while it has a +1/+1 counter on it';
  if (p.sealed && (a.life || a.payLifeIdentity)) return "Your life total can't change";
  if (a.life && p.life < a.life) return `Needs ${a.life} life to pay`;
  if (a.cond?.commander && !p.battlefield.some((id) => obj(s, id).isCommander)) return 'Only while you control your commander';
  if (a.cond?.charge !== undefined && (o.charge ?? 0) < a.cond.charge) return `Needs ${a.cond.charge} ${counterKind(o.def) ?? 'charge'} counters`;
  if (a.cond?.chargeMax !== undefined && (o.charge ?? 0) > a.cond.chargeMax) return `Only up to ${a.cond.chargeMax} ${counterKind(o.def) ?? 'charge'} counters`;
  if (a.levelTo !== undefined && (o.level ?? 1) !== a.levelTo - 1) return (o.level ?? 1) >= a.levelTo ? `Already level ${o.level}` : `Needs level ${a.levelTo - 1} first`;
  if (a.cond?.instantCast && p.instants?.turn !== s.turn) return "Only if you've cast an instant or sorcery this turn";
  if (a.cond?.whitePermanents && p.battlefield.filter((id) => colorsNow(obj(s, id)).includes('W')).length < a.cond.whitePermanents) return `Needs ${a.cond.whitePermanents} white permanents`;
  if (a.cond?.yourTurn && s.active !== p.id) return 'Only during your turn';
  if (a.cond?.upkeep && (s.active !== p.id || s.window !== 'upkeep')) return 'Only during your upkeep';
  if (a.cond?.beforeAttack && (s.active !== p.id || s.step !== 'main1' || (s.window !== undefined && !['upkeep', 'draw', 'main', 'combat'].includes(s.window)))) return 'Only during your turn, before attackers are declared';
  if (a.cond?.artifacts && p.battlefield.filter((id) => isArtifact(obj(s, id).def)).length < a.cond.artifacts) return `Needs ${a.cond.artifacts} artifacts`;
  if (a.cond?.oppLands && !s.players.some((q) => !q.eliminated && q.id !== p.id && q.battlefield.filter((id) => obj(s, id).def.type === 'land').length >= (a.cond?.oppLands as number))) return `Only while an opponent controls ${a.cond.oppLands} or more lands`;
  if (a.cond?.oppTurn && s.active === p.id) return "Only during an opponent's turn";
  if (a.removePlus !== undefined && p.battlefield.reduce((n, id) => n + (isCreature(obj(s, id)) ? obj(s, id).counters : 0), 0) < a.removePlus) return `Needs ${a.removePlus} +1/+1 counters on your creatures`;
  if (a.cond?.triggerOnStack && !s.stack.some((it) => it.kind === 'trigger' && it.controller === p.id)) return 'Needs a triggered ability of yours on the stack';
  if (a.cond?.toughness !== undefined && !p.battlefield.some((id) => isCreature(obj(s, id)) && creatureStats(s, obj(s, id))[1] >= (a.cond?.toughness as number))) return `Needs a creature with toughness ${a.cond.toughness} or greater`;
  if (a.cond?.firstMain && (s.active !== p.id || s.step !== 'main1' || s.window)) return 'Only in your first main phase';
  if (a.cond?.gyCreatures && p.graveyard.filter((id) => obj(s, id).def.type === 'creature').length < a.cond.gyCreatures) return `Needs ${a.cond.gyCreatures} creature cards in your graveyard`;
  if (a.cond?.subtypes && p.battlefield.filter((id) => isCreature(obj(s, id)) && subs(obj(s, id)).includes(a.cond?.subtypes?.name as string)).length < a.cond.subtypes.n) return `Needs ${a.cond.subtypes.n} ${a.cond.subtypes.name}s`;
  if (a.sacCreatures && sacFodder(s, p, o.id).length < a.sacCreatures) return `Needs ${a.sacCreatures} other creatures to sacrifice`;
  if (a.sacArtifacts && artifactsFor(s, p, o.id, false).length < a.sacArtifacts) return `Needs ${a.sacArtifacts} other artifact${a.sacArtifacts > 1 ? 's' : ''} to sacrifice`;
  if (a.tapArtifacts && artifactsFor(s, p, o.id, true).length < a.tapArtifacts) return `Needs ${a.tapArtifacts} untapped artifact${a.tapArtifacts > 1 ? 's' : ''} to tap`;
  if (a.payLifeIdentity && p.life <= p.identity.length) return 'Not enough life to pay';
  if (a.returnArtifact && artifactsFor(s, p, o.id, false).length === 0) return 'Needs an artifact to return to your hand';
  if (a.cond?.artifactInHand && !p.hand.some((id) => isArtifact(obj(s, id).def))) return 'Needs an artifact card in your hand';
  if (a.cond?.dragonNow && !subs(o).includes('Dragon')) return 'Only while it is a Dragon';
  if (a.cond?.oppDamaged !== undefined && !s.players.some((q) => !q.eliminated && q.id !== p.id && q.dmgTaken >= (a.cond?.oppDamaged as number))) return `Only after an opponent was dealt ${a.cond.oppDamaged} or more damage this turn`;
  if (a.removeCounter && o.counters <= 0) return 'Needs a +1/+1 counter on it';
  if (a.removeMinus && !o.minus) return 'Needs a -1/-1 counter on it';
  if (a.putMinus && !canMinus(s, o)) return "-1/-1 counters can't be put on it";
  if (a.removeChargeX && !o.charge) return `Needs a ${counterKind(o.def) ?? 'charge'} counter on it`;
  if (a.removeCharge && (o.charge ?? 0) < a.removeCharge) return `Needs ${a.removeCharge} ${counterKind(o.def) ?? 'charge'} counter${a.removeCharge === 1 ? '' : 's'} on it`;
  if (a.removeCounterFrom && !counterSources(s, p, a.removeCounterFrom).length) return a.removeCounterFrom === 'oppCreature' ? 'Needs a creature an opponent controls with a counter on it' : `Needs a counter on a ${a.removeCounterFrom === 'nonland' ? 'nonland ' : ''}permanent you control`;
  if (a.sacPermanent && !p.battlefield.some((id) => matches(s, obj(s, id), a.sacPermanent))) return `Needs a ${a.sacPermanent.subtype ?? 'permanent'} to sacrifice`;
  if (a.cond?.madeToken && p.tokenTurn !== s.turn) return "Only if you've created a token this turn";
  if (a.cond?.greenPermanents && p.battlefield.filter((id) => colorsNow(obj(s, id)).includes('G')).length < a.cond.greenPermanents) return `Needs ${a.cond.greenPermanents} green permanents`;
  if (a.untapCreatures && tappedCreatures(s, p).length + manaCreatures(s, p, a, o.id).length < a.untapCreatures) return `Needs ${a.untapCreatures} tapped creature${a.untapCreatures > 1 ? 's' : ''} to untap`;
  const c = a.cond;
  if (c?.sameNameLands !== undefined) {
    const names = new Map<string, number>();
    for (const id of p.battlefield) {
      const d = obj(s, id).def;
      if (d.type === 'land') names.set(d.name, (names.get(d.name) ?? 0) + 1);
    }
    if (Math.max(0, ...names.values()) < c.sameNameLands) return `Needs ${c.sameNameLands} lands with the same name`;
  }
  if (c?.creaturePower !== undefined && !p.battlefield.some((id) => isCreature(obj(s, id)) && creatureStats(s, obj(s, id))[0] >= (c.creaturePower as number))) return `Needs a creature with power ${c.creaturePower} or greater`;
  if (c?.lifeOver !== undefined && p.life < s.startingLife + c.lifeOver) return `Needs at least ${s.startingLife + c.lifeOver} life`;
  if (c?.totalPower !== undefined && countOf(s, p.id, { of: 'totalPower' }) < c.totalPower) return `Needs creatures with total power ${c.totalPower} or greater`;
  if (a.exileGyX && !p.graveyard.some((id) => matches(s, obj(s, id), a.exileGyX, o))) return 'Needs an artifact card in your graveyard';
  if (a.sacCreature && sacrificeCandidates(s, p, o, a.sacCreature).length === 0) return a.sacCreature.permanent ? `Needs ${a.sacCreature.other ? 'another' : 'an'} artifact to sacrifice` : 'Needs another creature to sacrifice';
  if (a.discard && p.hand.length < a.discard) return `Needs ${a.discard} card${a.discard > 1 ? 's' : ''} in hand to discard`;
  if (a.tapFilter && tapCandidates(s, p, a.tapFilter.filter).length < a.tapFilter.n) return `Needs ${a.tapFilter.n} untapped ${a.tapFilter.filter.subtype ?? 'creature'}s to tap`;
  return null;
}

/** X values worth offering for an {X} ability. */
function activationXs(s: GameState, p: Player, o: GameObject, a: NonNullable<CardDef['activated']>[number]): number[] {
  const xs: number[] = [];
  const hellkite = a.effects.some((e) => e.k === 'destroyMvDamaged');
  const wanted = new Set<number>();
  if (hellkite) {
    for (const q of s.players) {
      if (q.eliminated || !q.damagedBy.includes(o.id)) continue;
      for (const id of q.battlefield) {
        const t = obj(s, id);
        if (t.def.type !== 'land') wanted.add(manaValue(t.def.cost));
      }
    }
  }
  for (let x = 0; x <= 20; x++) {
    if (!findPayment(s, p.id, activationCost(s, p, o, a, x), o.id, false, undefined, o)) break;
    if (!hellkite || wanted.has(x)) xs.push(x);
  }
  return xs;
}

function addActivations(s: GameState, p: Player, out: Action[], sorceryOk: boolean): void {
  const from = out.length;
  addActivationsPaid(s, p, out, sorceryOk);
  if (s.stack.length && splitSecond(s)) {
    // Turning a face-down creature face up is a special action (702.61b).
    out.splice(from, out.length - from, ...out.slice(from).filter((a) => {
      const ab = a.type === 'Activate' ? obj(s, a.id).def.activated?.[a.ability] : undefined;
      return !!ab && (isManaAbility(ab) || ab.effects[0]?.k === 'faceUp');
    }));
    return;
  }
  const pips = (id: number, k?: number) => Math.max(0, ...(obj(s, id).def.activated ?? []).filter((_, i) => k === undefined || i === k).map((a) => phyrexianPips(a.mana)));
  const most = Math.max(0, ...[...p.battlefield, ...p.graveyard, ...p.hand].map((id) => (obj(s, id).def.activated ? pips(id) : 0)));
  if (most) withLife(s, p, out, (a) => (a.type === 'Activate' ? pips(a.id, a.ability) : 0), most, (to) => addActivationsPaid(s, p, to, sorceryOk));
}

function addActivationsPaid(s: GameState, p: Player, out: Action[], sorceryOk: boolean): void {
  // Oft-Nabbed Goat: an ability only its controller's opponents may activate.
  const theirs = s.players.filter((q) => q.id !== p.id && !q.eliminated).flatMap((q) => q.battlefield.filter((id) => obj(s, id).def.activated?.some((a) => a.byOpp)));
  for (const id of [...p.battlefield, ...p.graveyard, ...p.hand, ...theirs]) {
    const o = obj(s, id);
    const abilities = o.def.activated;
    if (!abilities || o.blank) continue;
    const inGy = p.graveyard.includes(id);
    const inHand = p.hand.includes(id);
    if (inHand && !abilities.some((a) => a.fromHand)) continue;
    abilities.forEach((a, idx) => {
      if (!!a.fromGraveyard !== inGy || !!a.fromHand !== inHand || !!a.byOpp !== theirs.includes(id)) return;
      if (a.tap && (o.tapped || (o.def.type === 'creature' && o.summoningSick && tooNew(s, o)))) return;
      if (a.crew !== undefined && (o.crewed || !crewers(s, p.id, o.id, a.crew))) return;
      if (a.station && !stationers(s, p, o).length) return;
      if ((a.sorcery || a.loyalty !== undefined) && !sorceryOk) return;
      if (a.loyalty !== undefined && (o.loyaltyUsed || o.loyalty + a.loyalty < 0)) return;
      if (!extrasPayable(s, p, o, a)) return;
      const xs = a.removeChargeX ? Array.from({ length: o.charge ?? 0 }, (_, k) => (o.charge ?? 0) - k) : a.exileGyX ? [undefined] : a.xCost ? activationXs(s, p, o, a) : [undefined];
      const needsPay = !!(a.mana || a.reduce || a.xCost);
      // "Two other target creatures" (Christopher Pike): there must be two (601.2c, 602.2b).
      const pair = a.effects.find((e): e is Extract<Effect, { k: 'tapUpTo' | 'untapUpTo' }> => e.k === 'tapUpTo' || e.k === 'untapUpTo');
      if (pair && battlefieldCreatures(s).filter((c) => c.id !== id && (c.owner === p.id || !shielded(c, p.id))).length < pair.n) return;
      const picksOk = !a.extraTargets || canFillKinds(s, p.id, a.extraTargets.map((e) => e.kind), new Set(), { ability: { effects: a.effects, extraTargets: a.extraTargets } });
      for (const x of xs) {
        const payable = (t?: Target, keep?: number) => !needsPay || !!findPayment(s, p.id, activationCost(s, p, o, a, x ?? 0, t), id, false, undefined, o, keep);
        const victims = a.sacCreature ? sacrificeCandidates(s, p, o, a.sacCreature).filter((v, k, all) => !a.sacCreature?.permanent || !v.isToken || isCreature(v) || all.findIndex((w) => w.isToken && w.def.name === v.def.name && w.tapped === v.tapped) === k).slice(0, 12) : a.removeCounterFrom ? counterSources(s, p, a.removeCounterFrom).slice(0, 12) : a.exileGyX ? p.graveyard.map((g) => obj(s, g)).filter((c) => matches(s, c, a.exileGyX, o) && !!findPayment(s, p.id, activationCost(s, p, o, a, manaValue(c.def.cost)), id, false, undefined, o)).sort((c, d) => cardWorth(d) - cardWorth(c) || c.id - d.id) : [undefined];
        const crews: (number[] | undefined)[] = a.crew !== undefined ? crewOptions(s, p.id, o.id, a.crew) : a.station ? stationers(s, p, o).map((c) => [c.id]) : [undefined];
        for (const v of victims) {
          for (const crew of crews) {
            const act = (t?: Target): Action => {
              const r: Extract<Action, { type: 'Activate' }> = { type: 'Activate', id, ability: idx };
              if (t) r.target = t;
              if (x !== undefined) r.x = x;
              if (v && a.exileGyX) {
                r.from = v.id;
                r.x = manaValue(v.def.cost);
              } else if (v && a.removeCounterFrom) r.from = v.id;
              else if (v) r.sac = v.id;
              if (crew) r.crew = crew;
              return r;
            };
            if (a.target) {
              for (const t of enumTargets(s, a.target, p.id, id, true, a.targetFilter)) if (picksOk && (!a.xTargetMv || (t.t === 'object' && manaValue(obj(s, t.id).def.cost) === x)) && payable(t, a.sacCreature ? v?.id : undefined)) out.push(act(t));
            }
            if ((!a.target || a.upToOne) && (a.exileGyX || payable(undefined, a.sacCreature ? v?.id : undefined))) {
              out.push(act());
              // "Add mana of any one color": the engine's pick (no color) first, then each color by name.
              if (a.effects.some((e) => e.k === 'poolAny' || e.k === 'diamond' || e.k === 'addPoolAny')) for (const c of COLORS) out.push({ ...act(), color: c } as Action);
            }
          }
        }
      }
    });
  }
}

/** One thing a card could do that is not possible right now, and why. */
export interface Unavailable {
  kind: 'cast' | 'land' | 'activate';
  /** Index into `def.activated` for abilities. */
  ability?: number;
  reason: string;
}

const costLabel = (c: Cost): string =>
  [c.generic ? `${c.generic}` : '', ...([...COLORS, 'C'] as const).flatMap((k) => Array<string>(c[k] ?? 0).fill(k)), ...(c.hybrid ?? []).map((h) => h.join('/'))].filter(Boolean).join(' ') || '0';

/** Untapped permanents of yours that can make mana now. */
function manaSourcesUp(s: GameState, p: Player): number {
  return p.battlefield.filter((id) => {
    const o = obj(s, id);
    return !!o.def.mana && !o.tapped && !tooNew(s, o);
  }).length;
}

/**
 * Why player `pid` can't play this card or use its abilities right now (only the
 * things that have no legal action). The card sheet shows these instead of a
 * bare "nothing to do".
 */
export function explainUnavailable(s: GameState, pid: number, id: number): Unavailable[] {
  const p = player(s, pid);
  const o = s.objects[id];
  if (!o || s.status !== 'playing') return [];
  const legal = s.decider === pid ? legalActions(s) : [];
  const out: Unavailable[] = [];
  const myPriority = s.decider === pid && !s.discards.length && !s.sacrifices.length && !s.tapAsks.length && !s.pickAsks.length && !s.searchAsks.length && !s.scryAsks.length && !s.upToAsks.length && !s.modeAsks.length && !s.targetAsks.length;
  const sorceryOk = myPriority && s.active === pid && s.stack.length === 0 && !s.window && (s.step === 'main1' || s.step === 'main2');
  const mana = (c: Cost) => `Not enough mana: needs ${costLabel(c)}, you have ${manaSourcesUp(s, p)} untapped mana source${manaSourcesUp(s, p) === 1 ? '' : 's'}`;

  const inHand = p.hand.includes(id) || p.command.includes(id);
  if (inHand && o.def.type === 'land') {
    if (legal.some((a) => a.type === 'PlayLand' && a.id === id)) return [];
    const drops = landDrops(s, p);
    out.push({ kind: 'land', reason: !sorceryOk ? 'Lands are played in your own main phase with an empty stack' : p.landsPlayed >= drops ? 'You already played a land this turn' : 'Not now' });
    return out;
  }
  if (inHand) {
    if (legal.some((a) => a.type === 'Cast' && a.id === id)) return [];
    const d = o.def;
    // Castable with X = 0 only: the sheet offers that, and says why no more.
    if (myPriority && d.xCost && zeroCasts(s, p, sorceryOk).some((a) => a.type === 'Cast' && a.id === id)) {
      return worthAtZero(d) ? [] : [{ kind: 'cast', reason: 'You can pay only for X = 0 now' }];
    }
    const instant = d.type === 'instant' || (d.keywords?.includes('flash') ?? false);
    let reason: string;
    if (!myPriority) reason = s.active === pid ? 'Waiting for the other players' : 'Not your turn or priority';
    else if (splitSecond(s)) reason = 'Split second: no spells can be cast now';
    else if (!instant && !sorceryOk) reason = 'Only in your main phase with an empty stack';
    else if (d.extraDiscard && p.hand.filter((h) => h !== id).length < d.extraDiscard) reason = `Needs ${d.extraDiscard} other card${d.extraDiscard > 1 ? 's' : ''} in hand to discard`;
    else if (d.noCastBefore && p.turns < d.noCastBefore) reason = `Can't be cast before your turn ${d.noCastBefore}`;
    else if (!findPayment(s, p.id, spellCost(s, o, { x: d.xCost && !d.paidTimes ? 1 : undefined }), undefined, d.improvise, o)) reason = mana(spellCost(s, o, { x: d.xCost && !d.paidTimes ? 1 : undefined }));
    else if (d.spell?.effects.some((e) => e.k === 'decimate') && !decimateOk(s)) reason = 'Needs a different target artifact, creature, enchantment and land on the battlefield';
    else reason = 'No legal target';
    out.push({ kind: 'cast', reason });
    return out;
  }
  if (!p.battlefield.includes(id) && !p.graveyard.includes(id)) return [];
  const inGy = p.graveyard.includes(id);
  (o.def.activated ?? []).forEach((a, idx) => {
    if (!!a.fromGraveyard !== inGy) return;
    if (legal.some((x) => x.type === 'Activate' && x.id === id && x.ability === idx)) return;
    let reason: string | null = null;
    if (o.blank) reason = 'It has lost all abilities';
    else if (!myPriority) reason = s.active === pid ? 'Waiting for the other players' : 'Not your turn or priority';
    else if (splitSecond(s) && !isManaAbility(a)) reason = 'Split second: only mana abilities can be activated now';
    else if (a.tap && o.tapped) reason = 'It is tapped';
    else if (a.tap && o.def.type === 'creature' && tooNew(s, o)) reason = 'Summoning sick: it came under your control this turn';
    else if (a.crew !== undefined && o.crewed) reason = 'Already crewed this turn';
    else if (a.crew !== undefined && !crewers(s, p.id, o.id, a.crew)) reason = `Needs untapped creatures with total power ${a.crew} to crew`;
    else if ((a.sorcery || a.loyalty !== undefined) && !sorceryOk) reason = 'Only in your main phase with an empty stack';
    else if (a.loyalty !== undefined && o.loyaltyUsed) reason = 'A loyalty ability was already used this turn';
    else if (a.loyalty !== undefined && o.loyalty + a.loyalty < 0) reason = 'Not enough loyalty';
    else if (a.station && !stationers(s, p, o).length) reason = 'Station: needs another untapped creature you control with power 1 or more to tap';
    else reason = extrasProblem(s, p, o, a);
    if (!reason && (a.mana || a.reduce || a.xCost)) {
      const c = activationCost(s, p, o, a, a.xCost ? 1 : 0);
      if (!findPayment(s, p.id, c, id)) reason = mana(c);
    }
    out.push({ kind: 'activate', ability: idx, reason: reason ?? 'No legal target' });
  });
  return out;
}

/**
 * A spell or ability targeted a permanent: Dragon-targeted damage happens now, and ward triggers.
 * Ward (an opponent's spell or ability targeting it): a trigger of the warded permanent's controller goes on the stack
 * above the item; when it resolves, the item's controller pays the ward cost or the item is countered.
 */
const warded = (s: GameState, o: GameObject): boolean => wardOf(s, o) > 0 || !!o.def.wardLife || !!o.def.wardSac || !!o.def.wardBlight;

function wardTrigger(s: GameState, item: StackItem): void {
  const target = item.target;
  if (!target || target.t !== 'object') return;
  const controller = item.controller;
  const o = s.objects[target.id];
  // Goldspan Dragon: it becomes the target of a spell (a copy too), whoever controls it.
  if (o && (item.kind === 'spell' || item.copy?.of === 'spell') && onBattlefield(s, o)) for (const t of o.def.triggers ?? []) if (t.on === 'spellTargeted') queueTrigger(s, o, o.owner, t);
  if (o && o.owner !== controller && subs(o).includes('Dragon') && isCreature(o)) {
    for (const sid of player(s, o.owner).battlefield) {
      const n = obj(s, sid).def.onDragonTargeted;
      if (n) damagePlayer(s, controller, n, o.owner, sid);
    }
  }
  if (!o || o.owner === controller || !onBattlefield(s, o)) return;
  if (!warded(s, o)) return;
  queueTrigger(s, o, o.owner, { on: 'etb', effects: [{ k: 'ward' }] }, undefined, undefined, item.id);
}

/** Total tax a defending player's permanents put on each creature attacking them. */
function attackTaxOn(s: GameState, defender: number): number {
  let n = 0;
  for (const id of player(s, defender).battlefield) {
    const o = obj(s, id);
    if (o.def.attackTax && !(o.def.taxUntapped && o.tapped)) n += o.def.attackTax;
  }
  const d = player(s, defender);
  if (d.yojimboUntil !== undefined && s.turn < d.yojimboUntil) n += 2;
  return n;
}

/** The planeswalkers of this player a creature can attack (not animated ones, which are creatures, nor phased out). */
function attackablePlaneswalkers(s: GameState, q: Player): number[] {
  return q.battlefield.filter((id) => {
    const o = obj(s, id);
    return o.def.type === 'planeswalker' && !o.animated && o.phasedUntil === undefined && o.loyalty > 0;
  });
}

/** Rhonas: can't attack or block unless you control another creature with power 4 or greater. */
function bigAllyOk(s: GameState, p: Player, o: GameObject): boolean {
  if (!o.def.needsBigAlly) return true;
  return p.battlefield.some((id) => id !== o.id && isCreature(obj(s, id)) && creatureStats(s, obj(s, id))[0] >= 4);
}

/** Challenger Troll: creatures with power 4 or greater can't be blocked by more than one creature. */
function singleBlocked(s: GameState, atk: GameObject): boolean {
  return creatureStats(s, atk)[0] >= 4 && player(s, atk.owner).battlefield.some((id) => obj(s, id).def.singleBlockBig);
}

/** Mana each blocking creature costs while attackers like Archangel of Tithes are in combat. */
function blockTaxOf(s: GameState, combat: NonNullable<GameState['combat']>): number {
  let n = 0;
  for (const a of combat.attackers) n += s.objects[a.id]?.def.blockTax ?? 0;
  return n;
}

/** This creature attacks this combat if it can: "attacks each combat", goaded, or told whom to attack this turn. */
export function mustAttackNow(s: GameState, o: GameObject): boolean {
  if (hasKeyword(o, 'mustAttack') || (o.goaded && s.turn < o.goaded.until)) return true;
  return o.mustAttackP?.turn === s.turn && [o.mustAttackP.player, ...(o.mustAttackP.or ?? [])].some((id) => id !== o.owner && !player(s, id).eliminated);
}

export function legalActions(s: GameState): Action[] {
  if (s.status !== 'playing') return [];
  if (s.mulligan) return mulliganActions(s);
  const p = player(s, s.decider);
  const out: Action[] = [];

  if (s.upToAsks.length) {
    // The engine's next pick first, the other creatures, then stopping.
    const a = s.upToAsks[0] as PendingUpTo;
    if (a.what === 'vote') {
      const pick = stampedeVote(s, a.player, a.caster ?? a.player);
      return [{ type: 'UpToChoice', x: pick }, { type: 'UpToChoice', x: 1 - pick }];
    }
    if (a.what === 'endCombat') {
      // End the combat phase (x: 1) or not, the engine's pick first.
      return a.best?.length ? [{ type: 'UpToChoice', x: 1 }, { type: 'UpToChoice' }] : [{ type: 'UpToChoice' }, { type: 'UpToChoice', x: 1 }];
    }
    if (a.what === 'ward') {
      // Pay the ward cost (the engine's pick when it can), or let the spell or ability be countered.
      return wardCanPay(s, a) ? [{ type: 'UpToChoice', x: 1 }, { type: 'UpToChoice' }] : [{ type: 'UpToChoice' }];
    }
    if (a.what === 'payX') {
      // Each X that can be paid, the engine's pick first; then paying nothing.
      const xs: Action[] = [];
      for (let x = a.max; x >= 1; x--) xs.push({ type: 'UpToChoice', x });
      const best = xs.filter((x) => x.type === 'UpToChoice' && x.x === a.xBest);
      return a.xBest ? [...best, ...xs.filter((x) => !best.includes(x)), { type: 'UpToChoice' }] : [{ type: 'UpToChoice' }, ...xs];
    }
    if (a.what === 'divide') {
      const left = upToLeft(s, a);
      if (!left.length) return [{ type: 'UpToChoice' }];
      const rest = a.n - a.chosen.length;
      const best = divideBest(s, a, left, rest);
      const out: Action[] = [best];
      // "Up to that many", "any number of": it may stop here (the engine does when no creature is its own).
      if (a.goal === 'distribute') out.splice(obj(s, best.id as number).owner === a.player ? 1 : 0, 0, { type: 'UpToChoice' });
      for (const id of left) for (let x = 1; x <= rest; x++) if (!(id === best.id && x === best.x)) out.push({ type: 'UpToChoice', id, x });
      return out;
    }
    if (a.what === 'play') return playNowActions(s, a);
    if (a.what === 'may') return a.best?.length ? [{ type: 'UpToChoice', x: 1 }, { type: 'UpToChoice' }] : [{ type: 'UpToChoice' }, { type: 'UpToChoice', x: 1 }];
    if (a.what === 'name') {
      const first = a.best?.[0] ?? 0;
      return [first, ...(a.names ?? []).map((_, k) => k).filter((k) => k !== first)].map((x): Action => ({ type: 'UpToChoice', x }));
    }
    const left = upToLeft(s, a);
    const all = left.map((id): Action => ({ type: 'UpToChoice', id }));
    // The legend rule: one of them must be kept (no stopping), the engine's pick first.
    // The legend rule keeps one, and Brainstorm puts back exactly two: no stopping, the engine's picks first.
    // Promise of Loyalty (a keep with a caster) keeps one creature too.
    if (a.what === 'legend' || a.what === 'putBack' || (a.what === 'keep' && a.caster !== undefined) || (a.exact && (a.what === 'cards' || a.what === 'tap' || a.what === 'untap'))) return [...all.filter((x) => x.type === 'UpToChoice' && a.best!.includes(x.id!)), ...all.filter((x) => x.type === 'UpToChoice' && !a.best!.includes(x.id!))];
    // The engine's pick first; once those are taken, stopping comes before the rest.
    if (!a.best) return [...all, { type: 'UpToChoice' }];
    const good = all.filter((x) => x.type === 'UpToChoice' && a.best!.includes(x.id!));
    if (a.goal === 'delve' && !delveFits(s, a, a.chosen.length)) return [...good, ...all.filter((x) => !good.includes(x))];
    return [...good, { type: 'UpToChoice' }, ...all.filter((x) => !good.includes(x))];
  }
  if (s.scryAsks.length) {
    // Every card left can go on top or to the bottom; the engine's choice for the top-most one comes first.
    const a = s.scryAsks[0] as PendingScry;
    const left = a.cards.filter((id) => !a.top.includes(id) && !a.bottom.includes(id));
    const keep = scryKeeps(s, p, a.cards);
    return left.flatMap((id): Action[] => {
      const k = keep.has(id);
      return [{ type: 'ScryChoice', id, top: k }, { type: 'ScryChoice', id, top: !k }];
    });
  }
  if (s.searchAsks.length) {
    const a = s.searchAsks[0] as PendingSearch;
    // Placing found lands: which one goes onto the battlefield (the engine's pick first).
    if (a.placing) return [...new Set(foundOrder(s, p, a).map((o) => o.def.name))].map((name): Action => ({ type: 'SearchChoice', name }));
    // One option per land name, the engine's pick first; finding nothing (or no more) is offered last.
    const names = searchOrder(s, p, a).map((o) => o.def.name);
    return [...[...new Set(names)].map((name): Action => ({ type: 'SearchChoice', name })), { type: 'SearchChoice' }];
  }
  if (s.pickAsks.length) {
    // The engine's own pick comes first (an opponent's best, else your least valuable).
    const a = s.pickAsks[0] as PendingPick;
    const item = s.stack.find((i) => i.id === a.item) as StackItem;
    const taken = new Set(item.picks ?? []);
    // Only choices that still leave a legal target for every remaining kind.
    const kind = a.kinds[0] as PickKind;
    const picks = pickIds(s, p.id, kind, taken, item)
      .filter((id) => canFillKinds(s, p.id, a.kinds.slice(1), new Set([...taken, id]), item))
      .map((id): Action => ({ type: 'PickTarget', id }));
    const own = modeOf(item.ability, kind);
    if (own?.upTo) {
      // "Up to" and "one or two": the engine stops rather than hurt its own side or help an opponent.
      const first = (picks[0] as { id: number } | undefined)?.id;
      const mine = first !== undefined && (first < 0 ? -first - 1 : obj(s, first).owner) === p.id;
      return first === undefined || mine !== own.friendly ? [{ type: 'PickTarget' }, ...picks] : [...picks, { type: 'PickTarget' }];
    }
    if (!optionalKind(kind)) return picks;
    // Optional (Blade Beam): the engine takes an opponent's best creature, but none of its own.
    return tappedSeat(kind) === p.id ? [{ type: 'PickTarget' }, ...picks] : [...picks, { type: 'PickTarget' }];
  }
  if (s.tapAsks.length) {
    // The engine's own pick (least valuable creatures) comes first.
    return tapCandidates(s, p, (s.tapAsks[0] as PendingTap).filter).map((c) => ({ type: 'TapChoice', id: c.id }));
  }
  if (s.sacrifices.length) {
    // The engine's own pick (least valuable creature) comes first, so bots keep their old behaviour.
    return sacrificeOrder(s, p, (s.sacrifices[0] as PendingSacrifice).nontoken, (s.sacrifices[0] as PendingSacrifice).greatest).map((c) => ({ type: 'SacrificeChoice', id: c.id }));
  }
  if (s.discards.length) {
    // The engine's own pick comes first, so bots that take the first option keep their old behaviour.
    const d = s.discards[0] as PendingDiscard;
    // Thirst for Knowledge: the engine discards a cheap artifact alone rather than two cards.
    const art = d.artifactEnds && d.n === 2 ? p.hand.filter((id) => isArtifact(obj(s, id).def)).sort((x, y) => manaValue(obj(s, x).def.cost) - manaValue(obj(s, y).def.cost))[0] : undefined;
    const first = art !== undefined && manaValue(obj(s, art).def.cost) <= 3 ? art : pickDiscard(s, p);
    const out: Action[] = [first, ...p.hand.filter((id) => id !== first)].map((id) => ({ type: 'Discard', id }));
    // "You may discard": declining is offered last, so bots keep taking the engine's pick.
    if ((s.discards[0] as PendingDiscard).optional) out.push({ type: 'DeclineDiscard' });
    return out;
  }
  if (s.targetAsks.length && !s.modeAsks.length) {
    const item = s.stack.find((i) => i.id === s.targetAsks[0]) as StackItem;
    const spec = item.ability.target as TargetSpec;
    const all = enumTargets(s, spec, item.controller, item.source, true, item.ability.targetFilter);
    const first = item.target;
    const ordered = first ? [first, ...all.filter((t) => JSON.stringify(t) !== JSON.stringify(first))] : all;
    const out: Action[] = ordered.map((target) => ({ type: 'ChooseTarget', item: item.id, target }));
    if (item.ability.mayTarget) {
      // The engine declines rather than lose one of its own permanents.
      const own = first?.t === 'object' && player(s, item.controller).battlefield.includes(first.id) && item.ability.effects.some((e) => LOSES_TARGET.has(e.k) || e.k === 'moveOwnCounter');
      if (own) out.unshift({ type: 'DeclineTarget', item: item.id });
      else out.push({ type: 'DeclineTarget', item: item.id });
    }
    return out;
  }
  if (s.modeAsks.length) {
    const item = s.stack.find((i) => i.id === s.modeAsks[0]) as StackItem;
    const e = pickOneOf(item.ability) as Extract<Effect, { k: 'pickOne' }>;
    const used = usedModes(s, item, e);
    return pickOneOrder(s, p, e.options).filter((mode) => !used.includes(mode) && openModes(s, item, e).includes(mode)).map((mode) => ({ type: 'ChooseMode', item: item.id, mode }));
  }

  if (s.stack.length > 0 || s.window) {
    out.push({ type: 'PassPriority' });
    addSpells(s, p, out, false);
    addActivations(s, p, out, false);
    if (ninjutsuNow(s, p) && !splitSecond(s)) out.push(...ninjutsuOptions(s, p));
    return out;
  }

  switch (s.step) {
    case 'main1':
    case 'main2': {
      if (p.landsPlayed < landDrops(s, p)) {
        for (const id of p.hand) {
          if (obj(s, id).def.type === 'land') out.push({ type: 'PlayLand', id });
          if (obj(s, id).def.mdfc && obj(s, id).def.back?.type === 'land') out.push({ type: 'PlayLand', id, back: true });
        }
        // Conduit of Worlds: lands from your graveyard.
        if (p.battlefield.some((x) => obj(s, x).def.landsFromGy)) for (const id of p.graveyard) if (obj(s, id).def.type === 'land') out.push({ type: 'PlayLand', id });
        // Serra Paragon: one card from your graveyard each turn, a land or a spell.
        if (!p.battlefield.some((x) => obj(s, x).def.landsFromGy)) for (const id of p.graveyard) if (obj(s, id).def.type === 'land' && prayFor(s, p, obj(s, id))?.def.pray?.lands) out.push({ type: 'PlayLand', id });
        // Augur of Autumn: a land on top of your library.
        const topL = p.library[p.library.length - 1];
        if (topL !== undefined && obj(s, topL).def.type === 'land' && p.battlefield.some((x) => obj(s, x).def.landsFromTop)) out.push({ type: 'PlayLand', id: topL });
        for (const id of playableExile(s, p)) {
          const x = obj(s, id);
          if (x.def.type === 'land' && !x.impulse?.spellsOnly) out.push({ type: 'PlayLand', id });
        }
      }
      addSpells(s, p, out, true);
      addActivations(s, p, out, true);
      {
        const n = channelBest(s, p);
        if (n) out.push({ type: 'ChannelMana', n });
      }
      out.push({ type: 'PassMain' });
      break;
    }
    case 'attackers': {
      const already = new Set((s.combat?.attackers ?? []).map((a) => a.id));
      const targets = s.players.filter((q) => !q.eliminated && q.id !== p.id);
      let forced = false;
      for (const id of p.battlefield) {
        const o = obj(s, id);
        if (!isCreature(o) || o.tapped || already.has(id)) continue;
        if (o.summoningSick && !hasKeyword(o, 'haste')) continue;
        if (o.phasedUntil !== undefined) continue;
        if (hasKeyword(o, 'defender') || hasKeyword(o, 'cantAttack') || o.noAttack || !bigAllyOk(s, p, o)) continue;
        if (o.def.attackNeeds11 && !p.battlefield.some((x) => isCreature(obj(s, x)) && creatureStats(s, obj(s, x)).join() === '1,1')) continue;
        if (o.def.attackNeedsArtifacts !== undefined && p.battlefield.filter((x) => isArtifact(obj(s, x).def)).length < o.def.attackNeedsArtifacts) continue;
        if (o.def.attackNeedsCreatures !== undefined && p.battlefield.filter((x) => isCreature(obj(s, x))).length < o.def.attackNeedsCreatures) continue;
        const goad = o.goaded && s.turn < o.goaded.until ? o.goaded : undefined;
        // A goaded creature attacks a player other than its goader if it can.
        const goadSkip = goad && targets.some((t) => t.id !== goad.by && o.vowFor !== t.id) ? goad.by : -1;
        // Territorial Hellkite: it attacks the player chosen this combat if able.
        const mustSet = o.mustAttackP?.turn === s.turn ? [o.mustAttackP.player, ...(o.mustAttackP.or ?? [])].filter((id) => targets.some((t) => t.id === id)) : [];
        for (const t of targets) {
          if (o.vowFor === t.id || t.id === goadSkip || (mustSet.length && !mustSet.includes(t.id))) continue;
          if (p.lumpkin?.turn === s.turn && p.lumpkin.who === t.id) continue;
          if (t.noAttackUntil !== undefined && s.turn < t.noAttackUntil) continue;
          // Queen Mother Ramonda: small creatures can't attack the monarch who controls her.
          if (t.monarch && t.battlefield.some((x) => { const g = obj(s, x).def.monarchGuard; return g !== undefined && creatureStats(s, o)[0] <= g; })) continue;
          const tax = attackTaxOn(s, t.id);
          if (tax > 0 && !findPayment(s, p.id, { generic: tax })) continue;
          out.push({ type: 'Attack', id, target: t.id });
          // Or one of that player's planeswalkers (after the player, so "attack this player" stays the first match).
          // Jace, Multiverse Architect: his controller's Jaces can't be attacked by a player who didn't pay.
          for (const pw of attackablePlaneswalkers(s, t)) if (t.jaceTurn !== s.turn || !subs(obj(s, pw)).includes('Jace')) out.push({ type: 'Attack', id, target: t.id, pw });
          if (mustAttackNow(s, o)) forced = true;
        }
      }
      if (!forced) out.push({ type: 'DoneAttacking' });
      break;
    }
    case 'blockers': {
      const combat = s.combat;
      if (!combat) break;
      const attackers = combat.attackers.filter((a) => a.target === p.id);
      const busy = new Set(combat.blocks.map((b) => b.blocker));
      const blockTax = blockTaxOf(s, combat);
      const canPayTax = blockTax === 0 || findPayment(s, p.id, { generic: blockTax }) !== null;
      for (const id of p.battlefield) {
        const o = obj(s, id);
        if (!isCreature(o) || o.tapped || busy.has(id) || o.phasedUntil !== undefined || o.noBlock || hasKeyword(o, 'cantBlock') || o.def.cantBlock || s.noBlockMv?.some((x) => x.turn === s.turn && x.odd === (manaValue(o.def.cost) % 2 === 1)) || !canPayTax || !bigAllyOk(s, p, o)) continue;
          if (o.def.attackNeedsCreatures !== undefined && p.battlefield.filter((x) => isCreature(obj(s, x))).length < o.def.attackNeedsCreatures) continue;
        for (const a of attackers) {
          const atk = obj(s, a.id);
          if (atk.def.minBlockerPower !== undefined && creatureStats(s, o)[0] < atk.def.minBlockerPower) continue;
          if (combat.blocks.some((b) => b.attacker === a.id) && singleBlocked(s, atk)) continue;
          if (o.def.blocksOnlyFlying && !hasKeyword(atk, 'flying')) continue;
          if (hasKeyword(atk, 'flying') && !hasKeyword(o, 'flying') && !hasKeyword(o, 'reach')) continue;
          if (hasKeyword(atk, 'unblockable') || (atk.slipUntil !== undefined && s.turn < atk.slipUntil)) continue;
          if (s.unblockNamed?.turn === s.turn && s.unblockNamed.names.includes(atk.def.name)) continue;
          if (atk.def.unblockableIf && player(s, atk.owner).battlefield.some((id) => matches(s, obj(s, id), atk.def.unblockableIf))) continue;
          if (hasKeyword(atk, 'intimidate') && !isArtifact(o.def) && !colorsNow(o).some((c) => colorsNow(atk).includes(c))) continue;
          if (hasKeyword(atk, 'notByLesser') && creatureStats(s, o)[0] < creatureStats(s, atk)[0]) continue;
          if (hasKeyword(atk, 'notByGreater') && creatureStats(s, o)[0] > creatureStats(s, atk)[0]) continue;
          if (atk.hasteOnlyTurn === s.turn && !hasKeyword(o, 'haste')) continue;
          if (o.tauntUntil !== undefined && s.turn < o.tauntUntil) continue;
          if (atk.grantMinBlock !== undefined && creatureStats(s, o)[0] < atk.grantMinBlock) continue;
          if (hasKeyword(atk, 'nonbasicLandwalk') && p.battlefield.some((x) => obj(s, x).def.type === 'land' && !obj(s, x).def.basic)) continue;
          if (hasKeyword(atk, 'islandwalk') && p.battlefield.some((x) => isIsland(obj(s, x).def))) continue;
          if (hasKeyword(atk, 'noWalls') && subtypesOf(o.def).includes('Wall')) continue;
          if (protectedFrom(atk, o, s)) continue;
          out.push({ type: 'Block', blocker: id, attacker: a.id });
        }
      }
      // Menace: blocking with one creature is not a legal block (702.111b). It is offered when a second one can join,
      // and the blocks can't be finished until one has, or until the lone blocker is taken back.
      const menacing = attackers.filter((a) => hasKeyword(obj(s, a.id), 'menace')).map((a) => a.id);
      const on = (id: number) => combat.blocks.filter((b) => b.attacker === id).length;
      const could = (id: number) => new Set(out.flatMap((x) => (x.type === 'Block' && x.attacker === id ? [x.blocker] : []))).size;
      const few = new Set(menacing.filter((id) => on(id) === 0 && could(id) < 2));
      if (few.size) out.splice(0, out.length, ...out.filter((x) => x.type !== 'Block' || !few.has(x.attacker)));
      const lone = menacing.filter((id) => on(id) === 1);
      const takeBack = lone.length ? undoActions(s, p.id).filter((x) => x.type === 'Unblock' && lone.includes(combat.blocks.find((b) => b.blocker === x.blocker)?.attacker ?? -1)) : [];
      if (takeBack.length) out.push(...takeBack);
      else out.push({ type: 'DoneBlocking' });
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
  const ok = (): boolean =>
    action.type === 'TapMana' || action.type === 'ChannelMana' ? manaActions(state, state.decider).some((a) => sameAction(a, action))
    : action.type === 'Unattack' || action.type === 'Unblock' ? undoActions(state, state.decider).some((a) => sameAction(a, action))
    : action.type === 'Cast' && action.x !== undefined && !legalActions(state).some((a) => sameAction(a, action)) ? xActions(state, state.decider).some((a) => sameAction(a, action))
    : legalActions(state).some((a) => sameAction(a, action));
  if (opts.validate !== false && !ok()) {
    throw new Error(`Illegal action: ${JSON.stringify(action)}`);
  }
  lifePips = 0;
  goneNow = [];
  mutagenNow = new Set();
  mutagenMates = [];
  tokenMates = [];
  stolenTokens = [];
  twinning = false;
  const s = cloneState(state);
  const p = player(s, s.decider);
  if (s.mulligan) {
    applyMulligan(s, action);
    return s;
  }

  if (s.window === 'main' && action.type !== 'PassPriority' && action.type !== 'TapMana' && action.type !== 'ChannelMana') s.window = undefined;
  const searching = action.type === 'SearchChoice' ? s.searchAsks[0] : undefined;
  // Phyrexian mana symbols paid with life: the costs below leave them out.
  lifePips = action.type === 'Cast' || action.type === 'Activate' ? (action.phy ?? 0) : 0;
  if (lifePips) loseLife(s, p.id, 2 * lifePips);
  switch (action.type) {
    case 'PlayLand': {
      endPlayAsk(s);
      const lo = obj(s, action.id);
      if (action.back) backUp(lo);
      const fromExile = player(s, lo.owner).exile.includes(action.id);
      const fromGy = player(s, lo.owner).graveyard.includes(action.id);
      const fromTop = player(s, lo.owner).library.includes(action.id);
      const via = fromGy && !p.battlefield.some((x) => obj(s, x).def.landsFromGy) ? prayFor(s, p, lo) : undefined;
      if (via) {
        p.prayed = { turn: s.turn, ids: [...(p.prayed?.turn === s.turn ? p.prayed.ids : []), via.id] };
        if (via.def.pray?.paragon) lo.paragon = true;
      }
      // A land from another player's exile (Klaw, Extract Power) enters under your control (110.2a).
      putUnder(s, action.id, fromExile ? 'exile' : fromGy ? 'graveyard' : fromTop ? 'library' : 'hand', p.id);
      p.landsPlayed++;
      log(s, `plays ${obj(s, action.id).def.name}`);
      if (fromExile) fireOn(s, p.id, 'playFromExile');
      break;
    }
    case 'Cast': {
      const playAsk = endPlayAsk(s);
      const free = playAsk?.free;
      const o = obj(s, action.id);
      if (playAsk && free?.copy) {
        // Blue Mage's Cane: a copy of the exiled card is cast; the card itself stays in exile.
        const spends = addCosts(free.pay ?? { generic: 0 }, striveCost(o.def, action.x));
        tapForMana(s, findPayment(s, p.id, spends, undefined, false, o) as Payment);
        o.impulse = undefined;
        p.spellsTurn = { turn: s.turn, n: (p.spellsTurn?.turn === s.turn ? p.spellsTurn.n : 0) + 1 };
        const ability = castAbility(s, p.id, o.def, action);
        const copy: StackItem = { id: s.nextItemId++, kind: 'trigger', copy: { of: 'spell', from: -1 }, source: o.id, sourceName: `${o.def.name} (copy)`, controller: p.id, ability, target: action.target ?? null, ...(action.x !== undefined ? { x: action.x } : {}) };
        s.stack.push(copy);
        wardTrigger(s, copy);
        if (!askPicks(s, copy)) onlyTargeted(s, copy);
        castEvents(s, p, o, action.x, { spent: manaValue(spends) });
        s.passes = 0;
        s.decider = p.id;
        log(s, `casts a copy of ${o.def.name}`);
        resumeAsk(s, playAsk);
        break;
      }
      // Conduit of Worlds: casting the chosen card ends your spells for the turn.
      if (o.conduitTurn === s.turn && p.graveyard.includes(o.id)) {
        p.noSpellsTurn = s.turn;
        o.conduitTurn = undefined;
      }
      // An omen half: the card is cast as that sorcery, then goes back to its own face.
      if (action.omen && o.def.omen) {
        o.baseDef = o.def;
        o.def = o.def.omen;
      }
      if (action.fuse && o.def.fuse) {
        o.baseDef = o.def;
        o.def = o.def.fuse;
      }
      if (action.back) backUp(o);
      let cost = spellCost(s, o, action);
      if (action.morph) faceDown(o, o.def.morph as Cost);
      // Delve: the generic mana the graveyard pays for (none when the spell is free).
      const delved = o.def.delve ? Math.max(0, spellCost(s, { ...o, def: { ...o.def, delve: false } }, action).generic - cost.generic) : 0;
      const converge = o.def.converge && !free ? convergeCost(s, p, o, cost) : undefined;
      if (converge) cost = converge.cost;
      const pay = findPayment(s, p.id, cost, action.harmonize ?? (action.emerge ? action.sac : undefined), o.def.improvise, o);
      if (!pay) throw new Error('Cannot pay');
      const helpers = helpersOf(s, p, o, cost, pay);
      // Mana spent (Manaform Hellkite): not what convoke and improvise tapped.
      const makers = new Set(manaSources(s, p.id, undefined, o).map((x) => x.id));
      const spent = manaValue(cost) - pay.filter((sid) => sid >= 0 && !makers.has(sid)).length;
      if (o.def.xLife && action.x) {
        log(s, `pays ${action.x} life`);
        loseLife(s, p.id, action.x);
      }
      if (action.harmonize !== undefined) {
        const h = obj(s, action.harmonize);
        h.tapped = true;
        log(s, `taps ${h.def.name} to harmonize`);
      }
      const hasteMana = o.def.type === 'creature' && subs(o).includes('Dragon') && pay.some((sid) => sid >= 0 && !pay.fed?.includes(sid) && obj(s, sid).def.mana?.hasteDragon);
      // Path of Ancestry: each one whose mana (tapped now or from the pool) is spent on this spell.
      const paths = sharesCommanderType(s, p, o)
        ? pay.filter((sid) => !pay.fed?.includes(sid)).flatMap((sid) => {
            if (sid >= 0) return obj(s, sid).def.mana?.ancestry ? [sid] : [];
            const { key, k } = fromPoolId(sid);
            const tag = key ? undefined : poolTagged(s, p)[k];
            return tag?.ancestry ? [tag.from] : [];
          })
        : [];
      // Study Hall, Opal Palace: their coloured mana spent to cast your commander.
      const halls = o.isCommander && o.owner === p.id
        ? pay.filter((sid) => !pay.fed?.includes(sid)).flatMap((sid): { id: number; k: 'scry' | 'counters' }[] => {
            if (sid >= 0) return pay.filtered?.includes(sid) && obj(s, sid).def.mana?.commanderCast ? [{ id: sid, k: obj(s, sid).def.mana?.commanderCast as 'scry' }] : [];
            const { key, k } = fromPoolId(sid);
            const tag = key ? undefined : poolTagged(s, p)[k];
            return tag?.commanderCast ? [{ id: tag.from, k: tag.commanderCast }] : [];
          })
        : [];
      // Pyromancer's Goggles: each one whose mana is spent on a red instant or sorcery copies it.
      const goggles = isInstantOrSorcery(o.def) && colorsOf(o.def).includes('R')
        ? pay.filter((sid) => !pay.fed?.includes(sid)).flatMap((sid) => {
            if (sid >= 0) return obj(s, sid).def.mana?.goggles && !pay.lent?.includes(sid) ? [sid] : [];
            const { key, k } = fromPoolId(sid);
            const tag = key ? undefined : poolTagged(s, p)[k];
            return tag?.goggles ? [tag.from] : [];
          })
        : [];
      const artMana = o.def.type === 'creature' && p.battlefield.some((id) => obj(s, id).def.artifactManaCounters) ? artifactManaIn(s, p, pay, o) : 0;
      tapForMana(s, pay);
      o.artMana = artMana || undefined;
      if (o.bonusCounters !== undefined) o.bonusCounters = undefined;
      if (o.def.type === 'creature' && p.grandSummon?.turn === s.turn) {
        o.bonusCounters = 2 * p.grandSummon.n;
        p.grandSummon = undefined;
      }
      if (action.alt && o.def.altCost?.tap) {
        // The caster chooses which creatures to tap when there is a real choice.
        const { n, filter } = o.def.altCost.tap;
        const can = tapCandidates(s, p, filter);
        if (can.length > n) s.tapAsks.push({ player: p.id, n, filter });
        else for (const c of can.slice(0, n)) c.tapped = true;
      }
      if (action.alt && o.def.altCost?.life) {
        log(s, `pays ${o.def.altCost.life} life`);
        loseLife(s, p.id, o.def.altCost.life);
      }
      const zone: ZoneName = action.gy === 'exile' || action.gy === 'foretell' ? 'exile' : action.gy === 'top' ? 'library' : action.gy === 'blitz' ? 'hand' : action.gy ? 'graveyard' : p.command.includes(o.id) ? 'command' : 'hand';
      // Which permission a static graveyard cast uses: Locke's (one spell of the group), else a once-per-turn one (Banon, Edgar).
      let enterTapped = false;
      const jaya = action.gy === 'static' && o.zemoFrom === undefined && jayaCast(s, p, o);
      if (action.gy === 'static' && !jaya && !o.gyCastable && o.zemoFrom === undefined && !(o.def.castFromGy && p.battlefield.some((id) => matches(s, obj(s, id), (o.def.castFromGy as { controls: CardFilter }).controls, o)))) {
        if (lockeOk(s, p, o)) {
          const group = (o.gyCastBy as { group: number }).group;
          for (const key in s.objects) {
            const x = s.objects[key] as GameObject;
            if (x.gyCastBy?.group === group) x.gyCastBy = undefined;
          }
        } else {
          const src = prayFor(s, p, o);
          if (src) {
            p.prayed = { turn: s.turn, ids: [...(p.prayed?.turn === s.turn ? p.prayed.ids : []), src.id] };
            enterTapped = !!src.def.pray?.tapped;
            if (src.def.pray?.paragon) o.paragon = true;
          }
        }
      }
      if (zone === 'graveyard') leftGraveyard(s, player(s, o.owner), [o.id]);
      removeFrom(player(s, zone === 'exile' || zone === 'graveyard' ? o.owner : p.id)[zone], o.id);
      // Casting the copy of its prepare spell unprepares the creature.
      if (o.preparedBy !== undefined && s.objects[o.preparedBy]?.prepared === o.id) (s.objects[o.preparedBy] as GameObject).prepared = undefined;
      const zemo = action.gy === 'static' && o.zemoFrom !== undefined ? o.zemoFrom : undefined;
      if (o.zemoFrom !== undefined) o.zemoFrom = undefined;
      const convokers = hasConvoke(s, p, o) ? pay.filter((sid) => { const c = s.objects[sid]; return !!c && isCreature(c) && !c.def.mana && p.battlefield.includes(sid); }) : [];
      if (p.flashType?.turn === s.turn && subs(o).includes(p.flashType.type)) p.flashType = undefined;
      o.impulse = undefined;
      o.foretold = undefined;
      o.faceDown = undefined;
      if (action.choose) o.chosen = action.choose;
      if (action.gy === 'top' && p.battlefield.some((pid) => { const d = obj(s, pid).def; return !!d.topCast && !d.topCastAttached && !d.topCastPlain && matches(s, o, d.topCast, obj(s, pid)); })) o.tempKeywords = [...o.tempKeywords, 'haste'];
      if (hasteMana) o.tempKeywords = [...o.tempKeywords, 'haste'];
      if (zone === 'command') o.castCount++;
      for (const h of halls) if (h.k === 'counters' && o.castCount) o.bonusCounters = (o.bonusCounters ?? 0) + o.castCount;
      o.kicked = !!action.kicked || (!!action.gift && o.def.type !== 'instant' && o.def.type !== 'sorcery');
      if (action.kicks) o.kicks = action.kicks;
      if (action.emerge && action.sac !== undefined) {
        const victim = obj(s, action.sac);
        log(s, `sacrifices ${victim.def.name} (emerge)`);
        fireOn(s, p.id, 'youSacrifice', undefined, undefined, victim);
        move(s, victim.id, 'battlefield', 'graveyard');
      }
      if (o.def.extraDiscard) askDiscard(s, p, o.def.extraDiscard);
      if (action.gy === 'flashback' && o.def.flashbackLife) loseLife(s, p.id, o.def.flashbackLife);
      if (!jaya && action.gy === 'static' && zone === 'graveyard' && o.def.gyDiscard) askDiscard(s, p, 1);
      if (!jaya && action.gy === 'static' && zone === 'graveyard' && o.def.retrace) payCost(s, p, o.def.name, 'costDiscard', p.hand.filter((id) => obj(s, id).def.type === 'land'), 1);
      const stc = o.def.sacToCast;
      if (stc) {
        // The caster's pick (`Cast.sac`), else the least valuable creature that matches.
        const order = sacToCastOrder(s, p, stc);
        const victim = order.find((c) => c.id === action.sac) ?? order[0];
        if (victim) {
          fireOn(s, p.id, 'youSacrifice', undefined, undefined, victim);
          move(s, victim.id, 'battlefield', 'graveyard');
        }
      }
      lethalVoice(s, p.id, action.target);
      if (o.def.delve) {
        // Delve: exile graveyard cards for the generic mana it saved (least useful first: lands, then cheapest).
        const n = delved;
        const pile = [...p.graveyard].sort((x, y) => Number(obj(s, y).def.type === 'land') - Number(obj(s, x).def.type === 'land') || manaValue(obj(s, x).def.cost) - manaValue(obj(s, y).def.cost) || x - y);
        // Fewer cards may be exiled when other mana can pay for the rest.
        const ask: Partial<PendingUpTo> = { costFor: o.id };
        if (n > 0 && delveFits(s, { player: p.id, max: n, ...ask }, 0, n - 1)) askCards(s, p.id, o.def.name, 'delve', pile, pile.slice(0, n), n, ask);
        else if (n > 0 && pile.length > n) askCards(s, p.id, o.def.name, 'delve', pile, pile.slice(0, n), n, { ...ask, exact: true });
        else for (const id of pile.slice(0, n)) move(s, id, 'graveyard', 'exile');
      }
      p.spellsTurn = { turn: s.turn, n: (p.spellsTurn?.turn === s.turn ? p.spellsTurn.n : 0) + 1 };
      if (p.vox?.turn === s.turn) {
        if (p.vox.creature && o.def.type === 'creature' && isArtifact(o.def)) p.vox = { ...p.vox, creature: false };
        else if (p.vox.craft && subtypesOf(o.def).includes('Spacecraft')) p.vox = { ...p.vox, craft: false };
      }
      if (o.def.discardOrLife) {
        if (action.payLife) loseLife(s, p.id, o.def.discardOrLife);
        else askDiscard(s, p, 1);
      }
      const blitz = action.gy === 'blitz' || action.gy === 'blitzGy';
      if (blitz && o.def.blitz?.discard) askDiscard(s, p, o.def.blitz.discard);
      s.stack.push({
        id: s.nextItemId++,
        kind: 'spell',
        source: o.id,
        sourceName: o.def.name,
        controller: p.id,
        objectId: o.id,
        ability: castAbility(s, p.id, o.def, action),
        target: action.target ?? null,
        x: o.def.xAtCast ? countOf(s, p.id, o.def.xAtCast) : action.x,
        ...(action.with !== undefined ? { with: action.with } : {}),
        ...(action.gy === 'flashback' ? { flashback: true } : {}),
        ...((action.gy === 'exile' && !free?.from) || action.gy === 'foretell' ? { fromExile: true } : {}),
        ...(o.def.converge ? { x: converge?.n ?? 0 } : {}),
        ...(free?.flashback ? { flashback: true } : {}),
        ...(free?.haste ? { haste: true } : {}),
        ...(free?.sacEnd ? { sacEnd: true } : {}),
        ...(action.gift ? { gift: true } : {}),
        ...(zemo !== undefined || jaya ? { flashback: true } : {}),
        ...(convokers.length ? { convokers } : {}),
        ...(zone === 'graveyard' || free?.from === 'graveyard' ? { fromGy: true } : {}),
        ...(zone === 'hand' || free?.from === 'hand' ? { fromHand: true } : {}),
        ...(blitz ? { blitz: true } : {}),
        ...(action.alt && o.def.altCost?.evoke ? { evoked: true } : {}),
        ...(action.alt && o.def.altCost?.impending ? { impending: o.def.altCost.impending } : {}),
        ...(enterTapped ? { enterTapped: true } : {}),
      });
      if (zone === 'exile' && !free?.from) fireOn(s, p.id, 'playFromExile');
      if (free?.from === 'graveyard') leftGraveyard(s, player(s, o.owner), [o.id]);
      // Gift: the caster chooses the opponent.
      if (action.gift) {
        const top = s.stack[s.stack.length - 1] as StackItem;
        const opps = s.players.filter((q) => !q.eliminated && q.id !== p.id);
        const best = [...opps].sort((x, y) => x.hand.length - y.hand.length || x.id - y.id)[0];
        top.giftTo = best?.id;
        if (best && opps.length > 1) askName(s, p.id, o.def.name, 'giftTo', opps.map((q) => `player ${q.id + 1}`), opps.indexOf(best), { seats: opps.map((q) => q.id), carry: [top.id] });
      }
      // "You may blight N" as an additional cost.
      if (o.kicked && o.def.kickBlight) askBlight(s, p, o.def.name, o.def.kickBlight);
      // Convoke and improvise: the caster chooses what to tap when there is more than the payment needs.
      if (helpers) askCards(s, p.id, o.def.name, helpers.goal, helpers.pool, helpers.used, helpers.used.length, { exact: true, carry: [(s.stack[s.stack.length - 1] as StackItem).id, ...helpers.used], pips: helpers.pips });
      if (zemo !== undefined && s.objects[zemo] && onBattlefield(s, s.objects[zemo] as GameObject) && (s.objects[zemo] as GameObject).def.triggers?.some((t) => t.mvCapPower)) addCounters(s, s.objects[zemo] as GameObject, 1, p.id);
      if (action.phy) (s.stack[s.stack.length - 1] as StackItem).phy = action.phy;
      wardTrigger(s, s.stack[s.stack.length - 1] as StackItem);
      // "One or more" modes: escalate by tapping creatures, and the other modes' targets, chosen now.
      {
        const top = s.stack[s.stack.length - 1] as StackItem;
        const tapN = top.kind === 'spell' ? top.ability.tapCost : undefined;
        if (tapN) {
          const can = tapCandidates(s, p, {});
          if (can.length > tapN) s.tapAsks.push({ player: p.id, n: tapN, filter: {} });
          else for (const c of can.slice(0, tapN)) c.tapped = true;
        }
        // "For each opponent, up to one target ... that player controls" (Shellshock).
        const per = top.ability.perOppTargets;
        if (per) top.ability = { ...top.ability, extraTargets: s.players.filter((q) => !q.eliminated && q.id !== p.id).map((q) => ({ target: per.target, targetFilter: { controller: q.id }, kind: `target ${per.what} of P${q.id}` as PickKind, friendly: false, upTo: true, alone: true })).filter((x) => modeTargetChoices(s, p.id, x).length) };
        if (!askPicks(s, top)) onlyTargeted(s, top);
      }
      // Monstrous Onslaught: X is locked in as it is cast.
      {
        const top = s.stack[s.stack.length - 1] as StackItem;
        if (top.ability.effects.some((e) => e.k === 'divideDamage')) top.x = greatestPower(s, p.id);
      }
      // Decimate: its caster chooses one target of each kind now.
      if (o.def.spell?.effects.some((e) => e.k === 'decimate')) s.pickAsks.push({ player: p.id, item: (s.stack[s.stack.length - 1] as StackItem).id, kinds: ['artifact', 'creature', 'enchantment', 'land'] });
      // Blade Beam: up to one tapped creature per controller, opponents first, chosen now.
      {
        const top = s.stack[s.stack.length - 1] as StackItem;
        if (top.ability.effects.some((e) => e.k === 'destroyTappedPerOpp')) {
          top.picks = [];
          const order = [...s.players.filter((q) => q.id !== p.id), p].filter((q) => !q.eliminated);
          const kinds = order.map((q): PickKind => `tapped:${q.id}`).filter((k) => decimateChoices(s, p.id, k, new Set()).length > 0);
          if (kinds.length) s.pickAsks.push({ player: p.id, item: top.id, kinds });
        }
      }
      // Path of Ancestry's trigger goes on the stack above the spell.
      for (const h of halls) if (h.k === 'scry' && s.objects[h.id] && o.castCount) queueTrigger(s, obj(s, h.id), p.id, { on: 'cast', effects: [{ k: 'scry', n: o.castCount }] });
      for (const id of paths) if (s.objects[id]) queueTrigger(s, obj(s, id), p.id, { on: 'cast', effects: [{ k: 'scry', n: 1 }] });
      for (const id of goggles) if (s.objects[id]) queueTrigger(s, obj(s, id), p.id, { on: 'cast', effects: [{ k: 'copySpell' }] }, undefined, undefined, undefined, o.id);
      castEvents(s, p, o, action.x, { spent, hand: (s.stack[s.stack.length - 1] as StackItem).fromHand });
      s.passes = 0;
      s.decider = p.id;
      log(s, `casts ${o.def.name}${action.x === undefined ? '' : o.def.paidTimes ? (action.x ? ` with ${o.def.paidTimes.kind} paid ${action.x} time${action.x === 1 ? '' : 's'}` : '') : o.def.strive ? ` with ${action.x} target${action.x === 1 ? '' : 's'}` : o.def.kickX ? (action.x ? ` kicked ${action.x === 1 ? 'once' : `${action.x} times`}` : ' without kicking') : ` with X=${action.x}`}`);
      if (free?.loseMv) loseLife(s, o.owner, manaValue(o.def.cost));
      if (free?.life) {
        log(s, `pays ${free.life} life`);
        loseLife(s, p.id, free.life);
      }
      if (free?.copier !== undefined && !player(s, free.copier).eliminated) copyStackSpell(s, s.stack[s.stack.length - 1] as StackItem, free.copier);
      // Scarlet Witch: a card cast from her exile is no longer hers.
      if (free) for (const id of p.battlefield) if (obj(s, id).witchIds?.includes(o.id)) obj(s, id).witchIds = obj(s, id).witchIds?.filter((x) => x !== o.id);
      if (playAsk) resumeAsk(s, playAsk);
      break;
    }
    case 'Foretell': {
      const o = obj(s, action.id);
      tapForMana(s, findPayment(s, p.id, { generic: 2 }) as Payment);
      move(s, o.id, 'hand', 'exile');
      o.foretold = s.turn;
      log(s, 'foretells a card');
      break;
    }
    case 'Activate': {
      const o = obj(s, action.id);
      const a = (o.def.activated as NonNullable<typeof o.def.activated>)[action.ability] as NonNullable<
        typeof o.def.activated
      >[number];
      // Too few creatures are tapped: tap some for mana first, then untap them as the cost (Halo Fountain).
      if (a.untapCreatures) {
        const more = a.untapCreatures - tappedCreatures(s, p).length;
        if (more > 0) for (const x of manaCreatures(s, p, a, o.id).slice(0, more)) tapByHand(s, p, { type: 'TapMana', id: x.id, color: x.color });
      }
      if (a.mana || a.reduce || a.xCost) {
        const pay = findPayment(s, p.id, activationCost(s, p, o, a, action.x ?? 0, action.target), o.id, false, undefined, o, action.sac);
        if (!pay) throw new Error('Cannot pay');
        tapForMana(s, pay);
      }
      if (isArtifact(o.def) && p.battlefield.includes(o.id)) artifactActivated(s, o);
      lethalVoice(s, p.id, action.target);
      const tCreature = action.target?.t === 'object' ? s.objects[action.target.id] : undefined;
      if (tCreature && tCreature.owner === p.id && isCreature(tCreature)) {
        if (s.active === p.id) p.ownTargetTurn = s.turn;
        fireOn(s, p.id, 'ownCreatureTargeted');
      }
      if (a.mill) millCards(s, p, a.mill);
      if (a.crew !== undefined) for (const id of action.crew ?? crewers(s, p.id, o.id, a.crew) ?? []) {
        obj(s, id).tapped = true;
        becameTapped(s, obj(s, id));
      }
      let stationPower: number | undefined;
      if (a.removePlus) {
        askPlusCost(s, p, o.def.name, a.removePlus);
      }
      if (a.station) {
        const c = (action.crew?.[0] !== undefined ? s.objects[action.crew[0]] : undefined) ?? (stationers(s, p, o)[0] as GameObject);
        c.tapped = true;
        becameTapped(s, c);
        stationPower = Math.max(0, creatureStats(s, c)[0]);
      }
      if (a.tap) {
        o.tapped = true;
        becameTapped(s, o);
      }
      if (a.sacPermanent) {
        payCost(s, p, o.def.name, 'costSac', p.battlefield.map((id) => obj(s, id)).filter((x) => matches(s, x, a.sacPermanent)).sort((x, y) => Number(y.tapped) - Number(x.tapped) || x.id - y.id).map((x) => x.id), 1);
      }
      if (a.tapArtifacts) payCost(s, p, o.def.name, 'costTap', artifactsFor(s, p, o.id, true), a.tapArtifacts);
      if (a.payLifeIdentity) p.life -= p.identity.length;
      if (a.life) p.life -= a.life;
      let sacPower: number | undefined;
      let sacId: number | undefined;
      if (a.sacCreature) {
        const options = sacrificeCandidates(s, p, o, a.sacCreature);
        const victim = (action.sac !== undefined ? options.find((c) => c.id === action.sac) : undefined) ?? (options[0] as GameObject);
        sacPower = a.sacCreature.mv ? manaValue(victim.def.cost) : isCreature(victim) ? Math.max(0, creatureStats(s, victim)[0]) : 0;
        sacId = victim.id;
        fireOn(s, p.id, 'youSacrifice', undefined, undefined, victim);
        move(s, victim.id, 'battlefield', 'graveyard');
      }
      if (a.exileGyX && action.from !== undefined) {
        move(s, action.from, 'graveyard', 'exile');
        sacId = action.from;
      }
      if (a.discard) askDiscard(s, p, a.discard);
      if (a.tapFilter) payCost(s, p, o.def.name, 'costTap', tapCandidates(s, p, a.tapFilter.filter).map((c) => c.id), a.tapFilter.n);
      if (a.untapCreatures) payCost(s, p, o.def.name, 'costUntap', tappedCreatures(s, p).map((c) => c.id), a.untapCreatures);
      if (a.addCharge) addCharge(s, o, a.addCharge);
      if (a.removeCounter) o.counters--;
      if (a.removeMinus) dropCounter(o, 'minus');
      if (a.putMinus) addMinus(s, o, a.putMinus, p.id);
      if (a.removeCharge) o.charge = (o.charge ?? 0) - a.removeCharge;
      const allCharge = a.removeChargeAll ? (o.charge ?? 0) : undefined;
      if (a.removeChargeAll) o.charge = undefined;
      if (a.removeChargeX) o.charge = (o.charge ?? 0) - (action.x ?? 0);
      let moved: CounterKind | undefined;
      let movedFrom: number | undefined;
      let kindFrom: number | undefined;
      if (a.removeCounterFrom) {
        const from = (action.from !== undefined ? s.objects[action.from] : undefined) ?? counterSources(s, p, a.removeCounterFrom)[0];
        const moves = a.effects.some((e) => e.k === 'addMovedCounter');
        // It moves when the ability resolves: the permanent it comes from is a target, not a cost.
        if (from && (moves || a.removeCounterFrom === 'ownAll')) movedFrom = from.id;
        else if (from && kindsOn(from).length > 1) kindFrom = from.id;
        else if (from) moved = removeOneCounter(from);
      }
      if (a.once) o.loyaltyUsed = true;
      if (a.fromHand && a.suspend && removeIfIn(p.hand, o.id)) {
        place(s, o.id, 'exile', 'hand');
        p.suspended = [...(p.suspended ?? []), { id: o.id, time: a.suspend }];
        log(s, `suspends ${o.def.name}`);
        break;
      }
      if (a.fromHand && removeIfIn(p.hand, o.id)) {
        place(s, o.id, 'graveyard', 'hand');
        discarded(s, p, [o.id]);
      }
      if (a.exileSelf && removeIfIn(p.graveyard, o.id)) place(s, o.id, 'exile', 'graveyard');
      else if (a.exileSelf && p.battlefield.includes(o.id)) move(s, o.id, 'battlefield', 'exile');
      // A token returned to hand stops existing, so the engine's pick returns a card when there is one.
      if (a.returnArtifact) payCost(s, p, o.def.name, 'costReturn', artifactsFor(s, p, o.id, false).sort((x, y) => Number(obj(s, x).isToken) - Number(obj(s, y).isToken)), 1);
      if (a.returnSelf && p.battlefield.includes(o.id)) move(s, o.id, 'battlefield', 'hand');
      if (a.sacCreatures) payCost(s, p, o.def.name, 'costSac', sacFodder(s, p, o.id).map((c) => c.id), a.sacCreatures);
      if (a.sacArtifacts) payCost(s, p, o.def.name, 'costSac', artifactsFor(s, p, o.id, false), a.sacArtifacts);
      if (a.loyalty !== undefined) {
        o.loyalty += a.loyalty;
        o.loyaltyUsed = true;
      }
      const passCounters = o.counters;
      const passGear = attachmentsOf(s, o).find((g) => isEquipment(g.def) && g.owner === p.id)?.id;
      if (a.sacrifice) {
        fireOn(s, p.id, 'youSacrifice', undefined, undefined, o);
        move(s, o.id, 'battlefield', 'graveyard');
      }
      // Unlocking a door and turning a face-down creature face up are special actions: they don't use the stack (116.2b, 116.2m, 702.37e).
      if (a.effects[0]?.k === 'unlock' && o.doors) {
        const door = a.effects[0].door;
        setDoors(s, o, [o.doors[0] || door === 0, o.doors[1] || door === 1]);
        log(s, `unlocks ${a.effects[0].name}`);
        break;
      }
      if (a.effects[0]?.k === 'faceUp') {
        if (o.baseDef) {
          o.def = o.baseDef;
          o.baseDef = undefined;
        }
        log(s, `turns ${o.def.name} face up`);
        break;
      }
      const item: StackItem = {
        id: s.nextItemId++,
        kind: 'ability',
        source: o.id,
        sourceName: o.def.name,
        controller: p.id,
        ability: { target: a.target, effects: a.effects, ...(a.upToOne && !action.target ? { target: undefined, effects: [] } : {}), ...(a.targetFilter ? { targetFilter: a.targetFilter } : {}), ...(a.extraTargets ? { extraTargets: a.extraTargets } : {}) },
        target: action.target ?? null,
      };
      if (action.x !== undefined) item.x = action.x;
      if (a.xPaid) item.x = o.xPaid ?? 0;
      if (allCharge !== undefined) item.x = allCharge;
      // A land tapped for mana with an ability like this one: Mirari's Wake adds to it, and Vorinclex keeps it tapped.
      const makes = a.effects[0];
      if (a.tap && o.def.type === 'land' && a.effects.length === 1 && (makes?.k === 'poolAny' || makes?.k === 'addPool')) {
        const more = landBonus(s, p);
        if (more && makes.k === 'poolAny') item.ability.effects = [{ ...makes, n: makes.n + more }];
        else if (more && makes.k === 'addPool') {
          const c = Object.keys(makes.mana)[0] as Color | undefined;
          if (c) item.ability.effects = [{ ...makes, mana: { ...makes.mana, [c]: (makes.mana[c] ?? 0) + more } }];
        }
        lockLands(s, [o.id]);
      }
      if (moved) item.moved = moved;
      if (movedFrom !== undefined) {
        item.subject = movedFrom;
        item.aimed = { from: [movedFrom] };
      }
      if (kindFrom !== undefined) {
        // Which kind of counter comes off: the player chooses.
        const from = obj(s, kindFrom);
        const kinds = kindsOn(from);
        const likes: CounterKind[] = ['stun', 'plus', 'charge', 'cell', 'shield', 'loyalty', 'lore'];
        askName(s, p.id, o.def.name, 'counterKind', kinds.map((k) => kindName(from, k)), kinds.indexOf(likes.find((k) => kinds.includes(k)) as CounterKind), { source: from.id, carry: [item.id] });
      }
      if (sacPower !== undefined) item.x = sacPower;
      if (sacId !== undefined && item.subject === undefined) item.subject = sacId;
      if (stationPower !== undefined) item.x = stationPower;
      if (action.color) item.color = action.color;
      if (a.effects.some((e) => e.k === 'zackPass')) {
        item.x = passCounters;
        if (passGear !== undefined) item.subject = passGear;
      }
      s.stack.push(item);
      wardTrigger(s, item);
      askPicks(s, item);
      // Battlemage's Bracers: "whenever an ability of equipped creature is activated, if it isn't a mana ability".
      if (isManaAbility(a)) item.mana = true;
      else {
        for (const q of s.players) for (const gid of q.battlefield) if (obj(s, gid).attachedTo === o.id) for (const t of obj(s, gid).def.triggers ?? []) if (t.on === 'equippedActivates') queueTrigger(s, obj(s, gid), q.id, t, undefined, undefined, item.id);
        // Unbound Flourishing: "whenever you activate an ability, if its activation cost contains {X}".
        if (a.xCost) for (const gid of p.battlefield) for (const t of obj(s, gid).def.triggers ?? []) if (t.on === 'youActivateX') queueTrigger(s, obj(s, gid), p.id, t, undefined, undefined, item.id);
      }
      s.passes = 0;
      s.decider = p.id;
      log(s, `activates ${o.def.name}`);
      break;
    }
    case 'Discard': {
      const d = s.discards[0] as PendingDiscard;
      move(s, action.id, 'hand', 'graveyard');
      log(s, `discards ${obj(s, action.id).def.name}`);
      if (d.burnMv) burnEachOpp(s, p.id, manaValue(obj(s, action.id).def.cost));
      if (d.encore !== undefined) encoreBurn(s, p, obj(s, action.id), d.encore);
      discarded(s, p, [action.id], d.connive);
      if (d.mog !== undefined) mogDiscard(s, d.mog, obj(s, action.id));
      if (d.charge) chargeOnNonland(s, p, obj(s, action.id), d.charge);
      d.n--;
      if (d.artifactEnds && d.n === 1 && isArtifact(obj(s, action.id).def)) d.n = 0;
      if (d.n <= 0 || p.hand.length === 0) {
        s.discards.shift();
        for (let i = 0; i < (d.draw ?? 0); i++) draw(s, p);
        if (d.mill) millCards(s, p, d.mill);
        if (d.endTurn) wearOff(s);
      }
      break;
    }
    case 'SearchChoice': {
      const a = s.searchAsks[0] as PendingSearch;
      if (a.placing) {
        const found = foundOrder(s, p, a);
        const first = found.find((o) => o.def.name === action.name) as GameObject;
        for (const o of [first, ...found.filter((x) => x.id !== first.id)]) putFoundLand(s, p, a, o.id);
        s.searchAsks.shift();
        shuffleInPlace(p.library, () => rand(s));
        break;
      }
      if (a.found) {
        // Cultivate: choose the lands first, then which go where.
        if (action.name !== undefined) {
          const pick = searchOrder(s, p, a).find((o) => o.def.name === action.name) as GameObject;
          a.found = [...a.found, pick.id];
          log(s, `finds ${pick.def.name}`);
        }
        if (action.name === undefined || a.found.length >= a.field + a.hand || searchOrder(s, p, a).length === 0) {
          if (!a.found.length) log(s, 'finds nothing');
          const names = new Set(a.found.map((id) => obj(s, id).def.name));
          if (a.found.length > a.field && names.size > 1) a.placing = true;
          else {
            for (const o of foundOrder(s, p, a)) putFoundLand(s, p, a, o.id);
            s.searchAsks.shift();
            shuffleInPlace(p.library, () => rand(s));
          }
        }
        break;
      }
      if (action.name === undefined) {
        log(s, 'finds nothing');
        s.searchAsks.shift();
        shuffleInPlace(p.library, () => rand(s));
        break;
      }
      const id = searchOrder(s, p, a).find((o) => o.def.name === action.name)!.id;
      putFoundLand(s, p, a, id);
      if (a.field + a.hand === 0 || searchOrder(s, p, a).length === 0) {
        s.searchAsks.shift();
        shuffleInPlace(p.library, () => rand(s));
      }
      break;
    }
    case 'UpToChoice':
      answerUpTo(s, action);
      break;
    case 'ScryChoice': {
      const a = s.scryAsks[0] as PendingScry;
      (action.top ? a.top : a.bottom).push(action.id);
      if (a.top.length + a.bottom.length < a.cards.length) break;
      s.scryAsks.shift();
      finishScry(s, p, a);
      if (a.resume) runAbility(s, a.resume.item, a.resume.next);
      break;
    }
    case 'PickTarget': {
      const a = s.pickAsks[0] as PendingPick;
      const item = s.stack.find((i) => i.id === a.item) as StackItem;
      if (action.id === undefined) log(s, `chooses no target for ${item.sourceName}`);
      else {
        item.picks = [...(item.picks ?? []), action.id];
        log(s, `targets ${action.id < 0 ? `P${-action.id - 1}` : obj(s, action.id).def.name} with ${item.sourceName}`);
        if (action.id >= 0) wardTrigger(s, { ...item, target: { t: 'object', id: action.id } });
      }
      // No target for an "up to" leaves out the ones after it too.
      a.kinds = action.id === undefined && ((m) => m?.upTo && !m.alone)(modeOf(item.ability, a.kinds[0] as PickKind)) ? [] : a.kinds.slice(1);
      if (!a.kinds.length) {
        s.pickAsks.shift();
        if (!item.copy || item.copy.from < 0) onlyTargeted(s, item);
      }
      break;
    }
    case 'TapChoice': {
      const d = s.tapAsks[0] as PendingTap;
      obj(s, action.id).tapped = true;
      d.n--;
      if (d.n <= 0 || tapCandidates(s, p, d.filter).length === 0) s.tapAsks.shift();
      break;
    }
    case 'TapMana':
      tapByHand(s, p, action);
      break;
    case 'ChannelMana': {
      loseLife(s, p.id, action.n);
      const mana = { ...poolOf(s, p) };
      mana.C = (mana.C ?? 0) + action.n;
      setPool(s, p, mana, false, poolTagged(s, p));
      log(s, `pays ${action.n} life for ${action.n} colourless mana (Channel)`);
      break;
    }
    case 'SacrificeChoice': {
      const d = s.sacrifices[0] as PendingSacrifice;
      // Log first: a sacrificed token stops existing.
      log(s, `sacrifices ${obj(s, action.id).def.name}`);
      move(s, action.id, 'battlefield', 'graveyard');
      if (d.zombiesFor !== undefined && !player(s, d.zombiesFor).eliminated) zombieToken(s, d.zombiesFor);
      d.n--;
      if (d.n <= 0 || sacrificeOrder(s, p, d.nontoken, d.greatest).length === 0) s.sacrifices.shift();
      break;
    }
    case 'DeclineDiscard': {
      s.discards.shift();
      log(s, 'chooses not to discard');
      break;
    }
    case 'ChooseTarget': {
      const item = s.stack.find((i) => i.id === action.item) as StackItem;
      item.target = action.target;
      item.wardDue = undefined;
      wardTrigger(s, item);
      s.targetAsks.shift();
      if (item.repick) {
        item.repick = undefined;
        askPicks(s, item);
      }
      s.decider = s.active;
      log(s, `chooses a target for ${item.sourceName}`);
      break;
    }
    case 'DeclineTarget': {
      const item = s.stack.find((i) => i.id === action.item) as StackItem;
      if (item.ability.restOnDecline !== undefined) {
        item.ability = { effects: item.ability.effects.slice(item.ability.restOnDecline) };
        item.target = null;
      } else item.fizzle = true;
      item.wardDue = undefined;
      s.targetAsks.shift();
      s.decider = s.active;
      log(s, `chooses no target for ${item.sourceName}`);
      break;
    }
    case 'ChooseMode': {
      const item = s.stack.find((i) => i.id === action.item) as StackItem;
      const po = pickOneOf(item.ability);
      if (po?.eachTurn) useMode(s, item, po, action.mode);
      setMode(s, item, po, action.mode);
      s.modeAsks.shift();
      s.decider = s.active; // priority goes back to the active player, as after any trigger
      log(s, `chooses mode ${action.mode + 1} for ${item.sourceName}`);
      break;
    }
    case 'PassPriority': {
      s.passes++;
      // In an open window with an empty stack, settle moves to the next player or closes the window.
      if (!s.stack.length && s.window) break;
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
      // The other players get priority before the phase ends (500.2); if one of them acts, the main phase goes on.
      openWindow(s, 'main');
      s.passes = 1;
      break;
    }
    case 'Attack': {
      const o = obj(s, action.id);
      if (o.def.triggers?.some((t) => t.effects.some((e) => e.k === 'territorial'))) o.lastAttack = { turns: p.turns, target: action.target };
      {
        const ap = player(s, o.owner);
        const same = ap.attacked?.turn === s.turn;
        const opps = same ? (ap.attacked?.opps ?? []) : [];
        ap.attacked = { turn: s.turn, ids: same ? [...(ap.attacked?.ids ?? []), o.id] : [o.id], opps: opps.includes(action.target) ? opps : [...opps, action.target] };
      }
      const tax = attackTaxOn(s, action.target);
      if (tax > 0) tapForMana(s, findPayment(s, p.id, { generic: tax }) as number[]);
      const tapped = !hasKeyword(o, 'vigilance') && !o.tapped;
      // Abilities trigger once every attacker is declared (508.1m), in DoneAttacking.
      if (tapped) o.tapped = true;
      (s.combat as NonNullable<typeof s.combat>).attackers.push({ id: action.id, target: action.target, ...(action.pw !== undefined ? { pw: action.pw } : {}), ...(tapped ? { tapped: true } : {}), ...(tax > 0 ? { taxed: true } : {}) });
      break;
    }
    case 'Unattack': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      const a = combat.attackers.find((x) => x.id === action.id) as Combat['attackers'][number];
      combat.attackers = combat.attackers.filter((x) => x.id !== action.id);
      if (a.tapped) obj(s, a.id).tapped = false;
      log(s, `${obj(s, a.id).def.name} no longer attacks`);
      break;
    }
    case 'Unblock': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      const b = combat.blocks.find((x) => x.blocker === action.blocker) as Combat['blocks'][number];
      combat.blocks = combat.blocks.filter((x) => x.blocker !== action.blocker);
      if (!combat.blocks.some((x) => x.attacker === b.attacker)) combat.blocked = combat.blocked.filter((id) => id !== b.attacker);
      log(s, `${obj(s, b.blocker).def.name} no longer blocks`);
      break;
    }
    case 'DoneAttacking': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      for (const a of combat.attackers) {
        player(s, a.target).attackedSince = true;
        if (!a.tapped) continue;
        becameTapped(s, obj(s, a.id));
        firstTapUntap(s, obj(s, a.id));
      }
      if (combat.attackers.length === 1) {
        // Exalted (702.83a): each instance triggers on its own.
        const alone = obj(s, (combat.attackers[0] as { id: number }).id);
        for (const id of player(s, alone.owner).battlefield) {
          const x = obj(s, id);
          for (let k = 0; !x.blank && k < (x.def.exalted ?? 0); k++) queueRule(s, x.owner, x, x.def.name, 'pump', `exalted: ${alone.def.name} gets +1/+1 until end of turn`, { ids: [alone.id], n: 1 });
        }
        // Exalted: each Clue gives the lone attacker +1/+1 for each source that gives Clues exalted.
        const lone = obj(s, (combat.attackers[0] as { id: number }).id);
        const mine = player(s, lone.owner).battlefield.map((id) => obj(s, id));
        const sources = mine.filter((x) => x.def.cluesExalted).length;
        if (sources > 0) {
          const clues = mine.filter((x) => /\bClue\b/.test(x.def.typeLine ?? '')).length;
          if (clues) queueRule(s, lone.owner, lone, lone.def.name, 'pump', `exalted: it gets +${clues * sources}/+${clues * sources} until end of turn`, { ids: [lone.id], n: clues * sources });
        }
      }
      if (combat.attackers.length >= 1) fireOn(s, s.active, 'youAttack');
      if (combat.attackers.some((a) => { const g = obj(s, a.id).goaded; return !!g && s.turn < g.until; })) {
        for (const q of s.players) if (!q.eliminated) fireOn(s, q.id, 'goadedAttackOnce');
      }
      if (combat.attackers.length >= 1) for (const q of s.players) if (!q.eliminated) fireOn(s, q.id, 'anyAttack');
      if (combat.attackers.length >= 1) {
        const ap = player(s, s.active);
        for (const gid of [...ap.graveyard]) {
          const g = obj(s, gid);
          for (const t of g.def.triggers ?? []) if (t.on === 'youAttack' && t.fromGraveyard && (!t.cond || condOk(s, ap.id, t.cond, g))) queueTrigger(s, g, ap.id, t);
        }
      }
      for (const q of s.players) {
        if (q.eliminated || q.id === s.active || !combat.attackers.some((a) => a.target === q.id)) continue;
        fireOn(s, q.id, 'oppAttacksYou');
      }
      if (combat.attackers.length >= 2) {
        const attacker = s.active;
        fireOn(s, attacker, 'youAttack2');
        for (const q of s.players) {
          if (q.eliminated || q.id === attacker) continue;
          if (combat.attackers.some((a) => a.target === q.id)) continue;
          for (const id of q.battlefield) {
            const src = obj(s, id);
            for (const t of src.def.triggers ?? []) if (t.on === 'otherAttack2') queueTrigger(s, src, q.id, t, { t: 'player', id: attacker });
          }
        }
      }
      for (const a of combat.attackers) {
        const o = obj(s, a.id);
        // Annihilator: the defending player, once for each instance (702.86b).
        for (const n of annihilators(s, o)) queueTrigger(s, o, o.owner, { on: 'attacks', effects: [{ k: 'annihilator', n }] }, { t: 'player', id: a.target });
        const atMonarch = !!s.players[a.target]?.monarch;
        for (const t of trigsOf(o)) {
          if (t.on !== 'attacks' || !(t.defenderTarget || t.mvUpToPower)) continue;
          const tf = t.defenderTarget ? { ...t.targetFilter, controller: a.target } : { ...t.targetFilter, maxMv: Math.max(0, creatureStats(s, o)[0]) };
          queueTrigger(s, o, o.owner, { ...t, targetFilter: tf });
        }
        // M'Baku: creatures attacking a monarch who is an opponent of M'Baku's controller.
        if (atMonarch) {
          for (const q of s.players) {
            if (q.eliminated || q.id === a.target) continue;
            for (const id of q.battlefield) {
              if (!obj(s, id).def.monarchPump) continue;
              queueRule(s, q.id, obj(s, id), obj(s, id).def.name, 'pump', `${o.def.name} gets +1/+1 and gains trample until end of turn`, { ids: [o.id], n: 1, kw: ['trample'] });
            }
          }
          if (o.okoyeTurn === s.turn) queueRule(s, o.owner, o, o.def.name, 'pump', 'it gains double strike and trample until end of turn', { ids: [o.id], n: 0, kw: ['doubleStrike', 'trample'] });
        }
        if (o.def.dethrone) {
          const target = s.players[a.target];
          if (target && !s.players.some((q) => !q.eliminated && q.life > target.life)) queueRule(s, o.owner, o, o.def.name, 'counters', 'dethrone: put a +1/+1 counter on it', { ids: [o.id], n: 1 });
        }
        for (const t of o.def.triggers ?? []) {
          if (t.on !== 'attacks' || t.defenderTarget || t.mvUpToPower || (t.cond && !condOk(s, o.owner, t.cond, o))) continue;
          if (t.cond?.attacksPlayer) {
            if (a.pw === undefined) queueTrigger(s, o, o.owner, { ...t, effects: t.effects.map((e) => (e.k === 'shredderCopies' ? { ...e, def: copiable(o) } : e)) }, undefined, undefined, a.target);
            continue;
          }
          queueTrigger(s, o, o.owner, t.mvCapPower ? { ...t, targetFilter: { ...t.targetFilter, maxMv: Math.max(0, creatureStats(s, o)[0]) } } : t);
        }
        // Vengeful Ancestor (anyone's): a goaded creature that attacks deals 1 damage to its controller.
        if (o.goaded && s.turn < o.goaded.until) {
          for (const q of s.players) {
            if (q.eliminated) continue;
            for (const sid of q.battlefield) {
              const src = obj(s, sid);
              for (const t of src.def.triggers ?? []) if (t.on === 'goadedAttacks') queueTrigger(s, src, q.id, t, { t: 'player', id: o.owner }, o.id);
            }
          }
        }
        for (const sid of player(s, o.owner).battlefield) {
          const src = obj(s, sid);
          for (const t of src.def.triggers ?? []) {
            if (t.on === 'creatureAttacks' && !(t.notSelf && sid === o.id) && matches(s, o, t.filter, src)) queueTrigger(s, src, o.owner, t, undefined, o.id);
          }
        }
        // Endless Ranks of HYDRA: from the graveyard, when your commander attacks.
        for (const gid of player(s, o.owner).graveyard) {
          const g = obj(s, gid);
          for (const t of g.def.triggers ?? []) if (t.on === 'creatureAttacks' && t.fromGraveyard && matches(s, o, t.filter, g)) queueTrigger(s, g, o.owner, t, undefined, o.id);
        }
        // Archnemesis: you attack the player it enchants.
        for (const sid of player(s, o.owner).battlefield) {
          const src = obj(s, sid);
          if (src.enchantedPlayer === undefined || src.enchantedPlayer !== a.target) continue;
          if (s.combat?.attackers.findIndex((x) => x.target === a.target) !== s.combat?.attackers.findIndex((x) => x.id === o.id)) continue;
          for (const t of src.def.triggers ?? []) if (t.on === 'attackEnchanted') queueTrigger(s, src, o.owner, t, { t: 'player', id: a.target });
        }
        const defender = s.players[a.target];
        if (defender) {
          for (const id of defender.battlefield) {
            const src = obj(s, id);
            for (const t of src.def.triggers ?? []) if (t.on === 'attackedYou' && (!t.filter || matches(s, o, t.filter, src))) queueTrigger(s, src, defender.id, t, { t: 'player', id: o.owner }, t.filter ? o.id : undefined);
          }
        }
        for (const q of s.players) {
          for (const id of q.battlefield) {
            const eq = obj(s, id);
            if (eq.attachedTo !== a.id) continue;
            for (const t of eq.def.triggers ?? []) {
              if (t.on !== 'equippedAttacks') continue;
              if (t.cond?.attacksMonarch) {
                if (!atMonarch) continue;
                queueTrigger(s, eq, eq.owner, { ...t, targetFilter: { ...t.targetFilter, controller: a.target } });
              } else queueTrigger(s, eq, eq.owner, t);
            }
          }
        }
      }
      // Attackers are declared: everyone gets priority (attack triggers first), then the defenders block.
      if (combat.attackers.length) openWindow(s, 'attack');
      else skipToCombatEnd(s);
      break;
    }
    case 'Block': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      const bt = blockTaxOf(s, combat);
      if (bt > 0) tapForMana(s, findPayment(s, p.id, { generic: bt }) as number[]);
      combat.blocks.push({ blocker: action.blocker, attacker: action.attacker, ...(bt > 0 ? { taxed: true } : {}) });
      if (!combat.blocked.includes(action.attacker)) combat.blocked.push(action.attacker);
      break;
    }
    case 'Ninjutsu': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      const ninja = obj(s, action.id);
      const att = combat.attackers.find((a) => a.id === action.attacker) as (typeof combat.attackers)[number];
      tapForMana(s, findPayment(s, p.id, ninja.def.ninjutsu as Cost) as Payment);
      combat.attackers = combat.attackers.filter((a) => a.id !== att.id);
      move(s, att.id, 'battlefield', 'hand');
      // The ability uses the stack; the Ninja will attack what the returned creature attacked, a planeswalker included (702.49c).
      s.stack.push({ id: s.nextItemId++, kind: 'ability', source: ninja.id, sourceName: ninja.def.name, controller: p.id, target: null, ability: { effects: [{ k: 'rule', do: 'ninjutsu', text: 'ninjutsu: put it onto the battlefield tapped and attacking', ids: [ninja.id], at: [ninja.moves ?? 0], seat: att.target, ...(att.pw !== undefined ? { n: att.pw } : {}) }] } });
      s.passes = 0;
      break;
    }
    case 'DoneBlocking': {
      const combat = s.combat as NonNullable<typeof s.combat>;
      const defender = combat.pendingDefenders.shift();
      // Menace: a lone blocker that can't be taken back (its block tax was paid) is not a legal block, so it is removed.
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

  // Claim Jumper: the ability goes on once its search is over.
  if (searching?.then && !s.searchAsks.includes(searching)) runAbility(s, searching.then.item, searching.then.next);
  // A mana ability doesn't use the stack (605.3b): it resolves as soon as its costs are paid.
  for (let k: number; !s.upToAsks.length && !s.discards.length && (k = s.stack.findIndex((i) => i.mana)) >= 0; ) runAbility(s, s.stack.splice(k, 1)[0] as StackItem);
  lifePips = 0;
  settle(s);
  return s;
}

// ---------------------------------------------------------------------------
// Stack resolution and effects
// ---------------------------------------------------------------------------

/** The card has its front face up again. */
/** Face down (manifest, morph): a 2/2 with no name, colours or abilities, except to be turned face up for `cost`. */
function faceDown(o: GameObject, cost?: Cost, name = 'Face-down creature'): void {
  o.baseDef = o.def;
  o.def = { id: 'manifest', name, type: 'creature', typeLine: 'Creature', cost: { generic: 0 }, power: 2, toughness: 2, colors: [], ...(cost ? { activated: [{ tap: false, mana: cost, effects: [{ k: 'faceUp' }] }] } : {}) };
}

function frontUp(o: GameObject): void {
  o.def = o.frontDef as CardDef;
  o.frontDef = undefined;
}

/** The back face goes up (before a modal double-faced card is played, or as it transforms). */
function backUp(o: GameObject): void {
  o.frontDef = o.def;
  o.def = o.def.back as CardDef;
}

/** A Room with these doors unlocked: only those halves have their name and abilities, and a locked door can be unlocked for its cost (709.5). */
function setDoors(s: GameState, o: GameObject, doors: [boolean, boolean]): void {
  const base = o.baseDef ?? o.def;
  const halves = base.room as [CardDef, CardDef];
  const was = o.doors ?? [false, false];
  const open = halves.filter((_, i) => doors[i]);
  o.baseDef = base;
  o.doors = doors;
  o.def = {
    ...(Object.assign({}, ...open) as Partial<CardDef>),
    id: `room:${base.id}:${doors.map(Number).join('')}`,
    name: open.length ? open.map((h) => h.name).join(' // ') : base.name,
    type: 'enchantment',
    typeLine: base.typeLine,
    cost: base.cost,
    power: 0,
    toughness: 0,
    text: base.text,
    scryfallId: base.scryfallId,
    identity: base.identity,
    room: base.room,
    triggers: open.flatMap((h) => h.triggers ?? []),
    activated: [
      ...open.flatMap((h) => h.activated ?? []),
      ...halves.flatMap((h, i) => (doors[i] ? [] : [{ tap: false, sorcery: true, mana: h.cost, effects: [{ k: 'unlock' as const, door: i as 0 | 1, name: h.name }] }])),
    ],
  };
  halves.forEach((h, i) => {
    if (doors[i] && !was[i]) for (const t of h.triggers ?? []) if (t.on === 'unlock') queueTrigger(s, o, o.owner, t);
  });
}

/** It becomes day or night: daybound and nightbound permanents turn over (702.145). */
function setDayNight(s: GameState, to: 'day' | 'night'): void {
  if (s.dayNight === to) return;
  s.dayNight = to;
  log(s, `it becomes ${to}`);
  for (const q of s.players) for (const id of q.battlefield) {
    const o = obj(s, id);
    if (o.baseDef) continue;
    if (to === 'night' ? o.def.daybound && !o.frontDef : o.frontDef?.daybound) turnOver(s, o, true);
  }
}

/** Transform a permanent: its other face goes up. A copy of a double-faced card has no other face here. */
function turnOver(s: GameState, o: GameObject, byDay = false): boolean {
  o.turnOver = undefined;
  // Daybound and nightbound permanents turn over only with day and night.
  if (!byDay && (o.def.daybound || o.frontDef?.daybound)) return false;
  if (!onBattlefield(s, o) || o.baseDef || o.def.mdfc || (!o.frontDef && !o.def.back)) return false;
  const was = o.def.name;
  if (o.frontDef) frontUp(o);
  else backUp(o);
  if (!o.def.attach && o.attachedTo !== undefined) o.attachedTo = undefined;
  log(s, `${was} transforms into ${o.def.name}`);
  for (const t of o.def.triggers ?? []) if (t.on === 'transforms') queueTrigger(s, o, o.owner, t);
  return true;
}

/** Exile a permanent, then return it to the battlefield under its owner's control with its back face up. */
function returnTransformed(s: GameState, o: GameObject): void {
  if (!onBattlefield(s, o) || o.isToken || o.baseDef || !o.def.back) return;
  move(s, o.id, 'battlefield', 'exile');
  if (!player(s, o.owner).exile.includes(o.id)) return;
  backUp(o);
  move(s, o.id, 'exile', 'battlefield');
}

/** A resolved or fizzled instant or sorcery leaves the stack: exiled after flashback, shuffled into the library after an omen, else to the graveyard. */
function spellAway(s: GameState, item: StackItem, o: GameObject, resolved = false): void {
  if (o.def.adventure) {
    // An Adventure goes on an adventure: exiled, and the creature can be cast from there later. Countered, it goes to the graveyard.
    if (resolved && !item.flashback) {
      place(s, o.id, 'exile', 'stack');
      o.impulse = { until: Number.MAX_SAFE_INTEGER, by: o.owner };
    } else place(s, o.id, 'graveyard', 'stack');
    return;
  }
  if (o.def.rebound && resolved && item.fromHand && !item.flashback) {
    place(s, o.id, 'exile', 'stack');
    o.rebound = true;
    return;
  }
  if (o.def.split) {
    const to = o.def.aftermath || item.flashback || o.exileAfterCast ? 'exile' : 'graveyard';
    o.exileAfterCast = undefined;
    place(s, o.id, to, 'stack');
    return;
  }
  if (o.def.omenFace) {
    const q = player(s, o.owner);
    place(s, o.id, 'library', 'stack');
    shuffleInPlace(q.library, () => rand(s));
    log(s, `shuffles ${o.def.name} into the library`);
    return;
  }
  if (resolved && o.def.resolveTo === 'bottom') {
    place(s, o.id, 'library', 'stack');
    const q = player(s, o.owner);
    removeFrom(q.library, o.id);
    q.library.unshift(o.id);
    return;
  }
  if (resolved && o.def.resolveTo === 'library' && !item.flashback && !o.exileAfterCast) {
    place(s, o.id, 'library', 'stack');
    shuffleInPlace(player(s, o.owner).library, () => rand(s));
    log(s, `shuffles ${o.def.name} into the library`);
    return;
  }
  const exileIt = !!o.exileAfterCast;
  if (exileIt) o.exileAfterCast = undefined;
  place(s, o.id, item.flashback || (resolved && o.def.resolveTo === 'exile') || exileIt ? 'exile' : 'graveyard', 'stack');
}

/** A permanent that may enter as a copy (Altered Ego, Sculpting Steel): its controller chooses what it copies, or nothing. */
function askEnterCopy(s: GameState, o: GameObject, controller: number, from: ZoneName | 'stack'): boolean {
  o.copyPending = undefined;
  if (!o.def.enterAsCopy) return false;
  const lim = o.def.copyOf;
  // A copy with the name of a legendary permanent you control would only trade with it.
  const dup = (c: GameObject) => Number(copyClash(s, { player: controller, source: o.id, copyMods: lim?.mods }, c.id));
  const me0 = player(s, controller);
  const pool = lim?.diedThisTurn
    ? me0.graveyard.filter((id) => me0.diedIds?.turn === s.turn && me0.diedIds.ids.includes(id)).map((id) => obj(s, id))
    : lim?.anyGraveyard
      ? s.players.flatMap((q) => q.graveyard.map((id) => obj(s, id)).filter((c) => c.def.type === 'creature'))
      : lim?.artifact ? s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield.map((id) => obj(s, id)).filter((c) => isArtifact(c.def)))
      : lim?.walkers ? me0.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c) || c.def.type === 'planeswalker')
      : battlefieldCreatures(s);
  const cs = pool
    .filter((c) => c.id !== o.id && (!lim?.own || c.owner === controller) && (lim?.ownPower === undefined || (c.owner === controller && creatureStats(s, c)[0] >= lim.ownPower)))
    .sort((a, b) => dup(a) - dup(b) || cardWorth(b) - cardWorth(a) || a.id - b.id);
  if (!cs.length) return false;
  {
    o.copyPending = true;
    // Until end of turn (Cursed Mirror): the engine copies something with real power that it wouldn't have to give up.
    const best = lim?.temp ? cs.filter((c) => creatureStats(s, c)[0] >= 3 && !dup(c)).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id)[0] : cs[0];
    s.upToAsks.push({ player: controller, sourceName: o.def.name, what: 'copy', source: o.id, best: best ? [best.id] : [], candidates: cs.map((c) => c.id), max: 1, n: 0, chosen: [], entering: from, ...(lim?.temp ? { copyTemp: true } : {}), ...(lim?.mods ? { copyMods: lim.mods } : {}) });
  }
  return true;
}

function resolveTop(s: GameState): void {
  const item = s.stack.pop() as StackItem;
  // "X" of the spell that set this off is what it is now (Unbound Flourishing may have doubled it since).
  if (item.ability.liveX && item.spell !== undefined) item.x = s.stack.find((it) => it.kind === 'spell' && it.objectId === item.spell)?.x ?? item.x;
  const at = item.target;
  item.theirs = at?.t === 'object' ? s.objects[at.id]?.owner : at?.t === 'item' ? s.stack.find((i) => i.id === at.id)?.controller : undefined;
  const spec = item.ability.target;
  const legalTarget = (sp: TargetSpec, t: Target | null | undefined, f?: CardFilter) => !!t && (t.t !== 'object' || sameObject(s, item, t.id)) && enumTargets(s, sp, item.controller, item.source, false, f).some((x) => sameTarget(x, t));
  // Several modes with their own targets: it fizzles only when none of them is legal any more.
  const extra = item.ability.extraTargets;
  // A target left out in the middle (Shellshock) leaves a shorter list: each one is then checked against every kind.
  const aligned = item.picks?.length === extra?.length;
  // With no targets chosen at all it resolves; with every chosen one illegal it doesn't (608.2b).
  const aims = Object.values(item.aimed ?? {}).flat();
  const aimLegal = aims.some((id) => aimLives(s, item, id));
  const legal =
    !item.fizzle &&
    // Targets that were all chosen after casting (Curse of the Swine, Pest Infestation): it does nothing once none of them is legal (608.2b).
    ((!spec && !(extra && item.picks?.length) && !aims.length) ||
      aimLegal ||
      (!!spec && legalTarget(spec, item.target, item.ability.targetFilter)) ||
      (!!extra && !!item.picks?.some((id, k) => id !== undefined && (aligned ? modesFor(extra, k) : extra).some((x) => x.gyOf !== undefined || legalTarget(x.target, toTarget(id), x.targetFilter)))));

  if (item.kind === 'spell') {
    const id = item.objectId as number;
    const o = obj(s, id);
    if (!legal) {
      log(s, `${item.sourceName} fizzles`);
      spellAway(s, item, o);
    } else if (o.def.type === 'instant' || o.def.type === 'sorcery') {
      runAbility(s, item);
      spellAway(s, item, o, true);
    } else {
      o.wasCast = true;
      o.handCast = item.fromHand || undefined;
      const extra = (o.bonusCounters ?? 0) + Number(o.def.xCounters ?? 0) * (item.x ?? 0);
      o.bonusCounters = extra;
      if (item.impending) o.dormant = true;
      // It enters under the control of whoever cast it (608.3a), so its enters triggers and choices are theirs (603.3a).
      if (o.owner !== item.controller) {
        o.realOwner = o.realOwner ?? o.owner;
        if (o.realOwner === item.controller) o.realOwner = undefined;
        o.owner = item.controller;
      }
      if (item.x) o.xPaid = item.x;
      place(s, id, 'battlefield', 'stack');
      if (item.impending && onBattlefield(s, o)) o.charge = item.impending;
      if (item.enterTapped) o.tapped = true;
      if (onBattlefield(s, o)) {
        if (item.haste) o.tempKeywords = [...o.tempKeywords, 'haste'];
        if (item.sacEnd && isCreature(o)) o.sacEnd = true;
      }
      // Gift a permanent: the opponent draws as it enters.
      if (item.gift && item.giftTo !== undefined && !player(s, item.giftTo).eliminated) draw(s, player(s, item.giftTo));
      if (item.evoked && onBattlefield(s, o)) queueTrigger(s, o, o.owner, { on: 'etb', effects: [{ k: 'sacSelf' }] });
      if (item.blitz && onBattlefield(s, o)) {
        o.tempKeywords = [...o.tempKeywords, 'haste'];
        o.sacEnd = true;
        o.blitzDraw = true;
      }
      if (item.fromGy && o.def.type === 'creature') fireOn(s, item.controller, 'gyEnter', id, undefined, o);
      if (o.def.enchantOpponent && item.target?.t === 'player') o.enchantedPlayer = item.target.id;
      if (o.def.attach && item.target?.t === 'object') o.attachedTo = item.target.id;
      if (o.def.entersCharge === 'x' && item.x) addCharge(s, o, item.x);
      if (item.x) squadTriggers(s, o, item.x);
      if (item.phy && o.def.compleated) o.loyalty -= 2 * item.phy;
    }
    return;
  }
  if (legal && !stillTrue(s, item)) {
    log(s, `${item.sourceName}: the condition is no longer true`);
    return;
  }
  if (legal) runAbility(s, item);
}

/** The card definition behind a spell on the stack (for can't-be-countered). */
/** The spell can't be countered: its own text, or its controller's Chimil. */
const cantCounter = (s: GameState, i: number): boolean => {
  const item = s.stack[i] as StackItem;
  return !!removed0(s, i).uncounterable || (isSpellItem(item) && player(s, item.controller).battlefield.some((id) => obj(s, id).def.spellsUncounterable && !obj(s, id).blank));
};

function removed0(s: GameState, i: number): CardDef {
  const item = s.stack[i] as StackItem;
  return (isSpellItem(item) ? spellFace(s, item) : undefined) ?? ({ uncounterable: false } as CardDef);
}

function onBattlefield(s: GameState, o: GameObject): boolean {
  return player(s, o.owner).battlefield.includes(o.id);
}

/** Simultaneous deaths: every dying creature (and every other permanent) sees every death. */
function destroyCreatures(s: GameState, dying: GameObject[]): void {
  for (const d of dying) queueDies(s, d);
  goneNow = [];
  // A permanent that replaces the others' deaths (Kalitas) still does so while it dies with them: it goes last.
  for (const d of [...dying].sort((a, b) => Number(!!a.def.exileOppDying) - Number(!!b.def.exileOppDying))) {
    removeFrom(player(s, d.owner).battlefield, d.id);
    place(s, d.id, 'graveyard', 'battlefield', true);
  }
}

/** A spell cast free can be cast now: not an Aura or Equipment-style attachment, not X, and a target if it needs one. */
function freeCastable(s: GameState, p: Player, c: GameObject): boolean {
  const legal = (ab: Ability) => !ab.target || enumTargets(s, ab.target, p.id, c.id, false, ab.targetFilter).length > 0;
  if (c.def.type === 'land' || splitSecond(s)) return false;
  if (c.def.type !== 'instant' && c.def.type !== 'sorcery') return !c.def.attach || legal({ effects: [], target: c.def.attach });
  return !!c.def.spell && (c.def.spell.modes ? modeOptions(c.def.spell) : [c.def.spell]).some(legal);
}

/** Rough worth of a card in a graveyard (Coin of Fate, Rejoin the Fight, Espers to Magicite). */
function cardWorth(c: GameObject): number {
  return manaValue(c.def.cost) * 2 + c.def.power + c.def.toughness + (c.def.legendary ? 2 : 0);
}

/** Rough worth of a permanent (Shadow, Tragic Arrogance). */
function permWorth(s: GameState, c: GameObject): number {
  return (isCreature(c) ? creatureValue(s, c) : 0) + (c.isToken ? 0 : manaValue(c.def.cost) * 2) + (c.isCommander ? 20 : 0);
}

function isKind(s: GameState, c: GameObject, kind: 'artifact' | 'creature' | 'enchantment' | 'planeswalker'): boolean {
  if (kind === 'artifact') return isArtifact(c.def);
  if (kind === 'creature') return isCreature(c);
  if (kind === 'planeswalker') return c.def.type === 'planeswalker';
  return c.def.type === 'enchantment' || /\bEnchantment\b/.test(c.def.typeLine ?? '');
}

/** Mill n cards (they count as put into the graveyard from anywhere but the battlefield). */
function millCards(s: GameState, p: Player, n: number): number[] {
  const ids: number[] = [];
  for (let i = 0; i < n; i++) {
    const id = p.library.pop();
    if (id === undefined) break;
    p.graveyard.push(id);
    ids.push(id);
  }
  if (ids.length) p.gyNew = { turn: s.turn, ids: [...(p.gyNew?.turn === s.turn ? p.gyNew.ids : []), ...ids] };
  return ids;
}

/** A player becomes the monarch; Palace Jailer's exiles return when an opponent of the jailer does. */
function setMonarch(s: GameState, to: number): void {
  for (const q of s.players) q.monarch = q.id === to;
  for (const q of s.players) {
    for (const id of [...q.exile]) {
      const c = obj(s, id);
      if (c.jailedBy === undefined || c.jailedBy === to) continue;
      c.jailedBy = undefined;
      move(s, id, 'exile', 'battlefield');
      log(s, `${c.def.name} returns from exile`);
    }
  }
}

/** A spell was cast: count it and queue every "whenever ... casts" trigger. */
function castEvents(s: GameState, p: Player, o: GameObject, x: number | undefined, how: { spent?: number; hand?: boolean } = {}): void {
  const mv = manaValue(o.def.cost) + (o.def.xCost && !o.def.paidTimes ? (x ?? 0) : 0);
  if (p.nextSpellCut) p.nextSpellCut = undefined;
  p.castIds = { turn: s.turn, ids: [...(p.castIds?.turn === s.turn ? p.castIds.ids : []), o.id] };
  if (hasX(o.def)) {
    p.xSpells = { turn: s.turn, n: p.xSpells?.turn === s.turn ? p.xSpells.n + 1 : 1 };
    // Brass Infiniscope: "when you next cast a spell with {X} this turn", once for each time it was tapped.
    const wait = p.nextX;
    p.nextX = undefined;
    if (wait?.turn === s.turn) for (let k = 0; k < wait.n; k++) s.pending.push({ source: o.id, sourceName: 'Brass Infiniscope', controller: p.id, ability: { effects: [{ k: 'draw', n: 1 }, { k: 'gain', n: 0, byX: 1, half: 'down' }], liveX: true }, x: x ?? 0, spell: o.id });
  }
  if (isInstantOrSorcery(o.def)) {
    const was = p.instants?.turn === s.turn ? p.instants : { n: 0, mv: 0 };
    p.instants = { turn: s.turn, n: was.n + 1, mv: Math.max(was.mv, mv) };
    // Thunderclap Drake: copied once for each cast of the commander from the command zone.
    if (p.copyNext) {
      const { turn, n } = p.copyNext;
      p.copyNext = undefined;
      if (turn === s.turn) for (let k = 0; k < n; k++) queueTrigger(s, o, p.id, { on: 'cast', effects: [{ k: 'copySpell', perCommanderCast: true }] }, undefined, undefined, undefined, o.id);
    }
  }
  const cs = colorsOf(o.def);
  if (cs.length) p.castColors = { turn: s.turn, colors: [...new Set([...(p.castColors?.turn === s.turn ? p.castColors.colors : []), ...cs])] };
  // Galvanic Iteration: the next instant or sorcery this turn is copied.
  if (p.galvanicTurn === s.turn && (o.def.type === 'instant' || o.def.type === 'sorcery')) {
    p.galvanicTurn = undefined;
    queueTrigger(s, o, p.id, { on: 'cast', effects: [{ k: 'copySpell' }] }, undefined, undefined, undefined, o.id);
  }
  if (o.def.type !== 'creature') p.noncreatureCast = { turn: s.turn, n: p.noncreatureCast?.turn === s.turn ? p.noncreatureCast.n + 1 : 1 };
  if (o.def.type !== 'creature' && p.mogCopyTurn === s.turn) copyBestToken(s, p);
  const given = givenTriggers(s);
  for (const q of s.players) {
    if (q.eliminated) continue;
    for (const id of q.battlefield) {
      const src = obj(s, id);
      for (const t of [...(src.def.triggers ?? []), ...(given?.get(id) ?? [])]) {
        if (t.on !== 'cast' || t.castSelf || t.fromGraveyard) continue;
        if (t.offTurn && s.active === p.id) continue;
        if (t.casterSpellN !== undefined && p.spellsTurn?.n !== t.casterSpellN) continue;
        if (t.fourthNoncreature && (o.def.type === 'creature' || p.noncreatureCast?.n !== 4)) continue;
        if (t.sharesCommanderType && !q.battlefield.some((cid) => { const c = obj(s, cid); return c.isCommander && isCreature(c) && subs(c).some((x) => subs(o).includes(x)); })) continue;
        if (t.firstMatch && p.castIds?.ids.slice(0, -1).some((id) => s.objects[id] && matches(s, obj(s, id), t.filter))) continue;
        if (t.firstNoncreature && (o.def.type === 'creature' || p.noncreatureCast?.n !== 1)) continue;
        if (t.firstX && (!hasX(o.def) || p.xSpells?.n !== 1)) continue;
        if (t.minSpellMv !== undefined && mv < t.minSpellMv) continue;
        if (t.castFromHand && !how.hand) continue;
        const who = t.who ?? 'you';
        if (who === 'you' ? q.id !== p.id : who === 'opp' ? q.id === p.id : false) continue;
        if (t.filter && !matches(s, o, t.filter, src)) continue;
        if (t.cond && !condOk(s, q.id, t.cond)) continue;
        queueTrigger(s, src, q.id, t.spellMvCap ? { ...t, targetFilter: { ...t.targetFilter, maxMv: mv } } : t, t.casterSpellN !== undefined ? { t: 'player', id: p.id } : undefined, undefined, t.xSpell ? (t.xSpell === 'spent' ? (how.spent ?? 0) : t.xSpell === 'x' ? (x ?? 0) : mv) : undefined, o.id, undefined, p.id);
      }
    }
  }
  // From the graveyard (Kozilek's Return).
  for (const id of p.graveyard) {
    const src = obj(s, id);
    for (const t of src.def.triggers ?? []) if (t.on === 'cast' && t.fromGraveyard && (t.minSpellMv === undefined || mv >= t.minSpellMv) && matches(s, o, t.filter, src)) queueTrigger(s, src, p.id, t, undefined, undefined, undefined, o.id, undefined, p.id);
  }
  // "When you cast this spell" (Hatut Zeraze Strike Force).
  for (const t of o.def.triggers ?? []) if (t.on === 'cast' && t.castSelf && (!t.cond || condOk(s, p.id, t.cond, o))) {
    // Replicate: only when its cost was paid, with a copy for each time (702.56a).
    const times = t.effects.some((e) => e.k === 'copySpell' && e.nX);
    if (t.storm) {
      // Every other spell cast before it this turn, by any player (702.40a).
      const before = s.players.reduce((n, q) => n + (q.spellsTurn?.turn === s.turn ? q.spellsTurn.n : 0), 0) - 1;
      if (before > 0) queueTrigger(s, o, p.id, t, undefined, undefined, before, o.id);
      continue;
    }
    if (!times || x) queueTrigger(s, o, p.id, t, undefined, undefined, times ? x : t.xSpell === 'x' ? (x ?? 0) : undefined, o.id);
  }
}

/** A tapped Vibranium token: an indestructible artifact with "{T}: Add {C}" that can't pay for nonartifact spells. */
function vibraniumToken(s: GameState, p: Player): void {
  const def: CardDef = { id: 'token:Vibranium', name: 'Vibranium', type: 'artifact', typeLine: 'Token Artifact — Vibranium', cost: { generic: 0 }, power: 0, toughness: 0, keywords: ['indestructible'], mana: { colors: [], amount: 1, onlySpells: { artifact: true } } };
  const t = newObject(s, def, p.id, true);
  place(s, t.id, 'battlefield', 'stack');
  t.tapped = true;
}

/** Good King Mog XII: a token copy of the best non-Saga token you control. */
function copyBestToken(s: GameState, p: Player): void {
  const toks = p.battlefield.map((id) => obj(s, id)).filter((c) => c.isToken && !c.def.saga);
  toks.sort((a, b) => (isCreature(b) ? creatureValue(s, b) : 1) - (isCreature(a) ? creatureValue(s, a) : 1) || a.id - b.id);
  if (toks.length) askCards(s, p.id, 'Good King Mog XII', 'tokenCopy', toks.map((c) => c.id), [(toks[0] as GameObject).id], 1, { exact: true });
}

/** The colour of mana a player needs most: the commonest coloured pip in hand, else their identity's first colour. */
function neededColor(s: GameState, p: Player): Color {
  const tally: Partial<Record<Color, number>> = {};
  for (const id of p.hand) for (const c of COLORS) tally[c] = (tally[c] ?? 0) + (obj(s, id).def.cost[c] ?? 0);
  const best = COLORS.filter((c) => (tally[c] ?? 0) > 0).sort((a, b) => (tally[b] ?? 0) - (tally[a] ?? 0))[0];
  return best ?? (p.identity[0] as Color | undefined) ?? 'W';
}

/** Mog: a discarded creature card makes a Moogle; a noncreature card puts +1/+1 counters on Moogles. */
function mogDiscard(s: GameState, mog: number, card: GameObject): void {
  const me = player(s, mog);
  if (me.eliminated) return;
  if (card.def.type === 'creature') {
    const def: CardDef = { id: 'token:Moogle', name: 'Moogle', type: 'creature', typeLine: 'Token Creature — Moogle', cost: { generic: 0 }, power: 1, toughness: 2, keywords: ['lifelink'], colors: ['W'] };
    place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
  } else {
    for (const id of me.battlefield) if (subs(obj(s, id)).includes('Moogle')) addCounters(s, obj(s, id), 1, me.id);
  }
}

/** Apply the chosen X to an effect (damage, draw, tokens, counters, pump...). */
function scaleX(s: GameState, controller: number, e: Effect, chosen: number | undefined): Effect {
  const full = e.xFrom ? countOf(s, controller, e.xFrom) : chosen;
  const x = full && e.half ? Math[e.half === 'up' ? 'ceil' : 'floor'](full / 2) : full;
  if (!x) return e;
  const add = (e.byX ?? 1) * x;
  if (!e.byX && !e.xFrom) return e;
  if (e.k === 'pump' && e.powerOnly) return { ...e, power: e.power + add };
  if (e.k === 'pump' || e.k === 'pumpAll') return { ...e, power: e.power + add, toughness: e.toughness + add };
  if (e.k === 'supportUpTo') return { ...e, count: e.count + add };
  if ('n' in e && typeof e.n === 'number') return { ...e, n: e.n + add };
  return e;
}

const DECIMATE_KINDS = (s: GameState, o: GameObject, kind: 'artifact' | 'creature' | 'enchantment' | 'land'): boolean =>
  kind === 'artifact' ? isArtifact(o.def) : kind === 'creature' ? isCreature(o) : kind === 'land' ? o.def.type === 'land' : o.def.type === 'enchantment' || /\bEnchantment\b/.test(o.def.typeLine ?? '');

/** Decimate's choice of one permanent of a kind: an opponent's best, else your least valuable. */
function decimatePick(s: GameState, me: number, kind: PickKind, taken: Set<number>): GameObject | undefined {
  return decimateChoices(s, me, kind, taken)[0];
}

/** Every legal Decimate target of a kind, the engine's pick first: opponents' best, then your own least valuable. */
function decimateChoices(s: GameState, me: number, kind: PickKind, taken: Set<number>): GameObject[] {
  if (optionalKind(kind)) {
    const seat = player(s, tappedSeat(kind));
    return seat.battlefield.map((id) => obj(s, id)).filter((o) => !taken.has(o.id) && isCreature(o) && o.tapped && !shielded(o, me))
      .sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
  }
  const all = s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield.map((id) => obj(s, id))).filter((o) => !taken.has(o.id) && DECIMATE_KINDS(s, o, kind as 'artifact' | 'creature' | 'enchantment' | 'land') && !shielded(o, me));
  const value = (o: GameObject) => (isCreature(o) ? creatureValue(s, o) : manaValue(o.def.cost));
  const theirs = all.filter((o) => o.owner !== me).sort((a, b) => value(b) - value(a) || a.id - b.id);
  const mine = all.filter((o) => o.owner === me).sort((a, b) => value(a) - value(b) || a.id - b.id);
  return [...theirs, ...mine];
}

/** A spell's own description of a target chosen after casting. */
const modeOf = (ab: Ability | undefined, kind: PickKind): NonNullable<Ability['extraTargets']>[number] | undefined => ab?.extraTargets?.find((x) => x.kind === kind);

/** Whose targets are being chosen: the spell's ability and its first target. */
interface PickFor {
  ability: Ability;
  target?: Target | null;
  picks?: number[];
  source?: number;
}

/** Every legal choice for one target after casting, the engine's pick first: permanents by id, players as -(seat + 1). */
function pickIds(s: GameState, me: number, kind: PickKind, taken: Set<number>, on?: PickFor): number[] {
  const mode = modeOf(on?.ability, kind);
  if (!mode) return decimateChoices(s, me, kind, taken).map((o) => o.id);
  const first = on?.target ? (on.target.t === 'player' ? -(on.target.id + 1) : on.target.id) : undefined;
  // "Up to three target cards from their graveyard": that player's cards only.
  if (mode.gyOf !== undefined) {
    const seat = mode.gyOf < 0 ? first : on?.picks?.[mode.gyOf];
    if (seat === undefined || seat >= 0) return [];
    const worth = (id: number) => cardWorth(obj(s, id));
    // The engine gives itself its best cards back, and takes an opponent's best away.
    return player(s, -seat - 1).graveyard.filter((id) => !taken.has(id)).sort((a, b) => worth(b) - worth(a) || a - b);
  }
  const ids = modeTargetChoices(s, me, mode, on?.source);
  // "Any other target": not the one chosen for the same mode.
  if (mode.other !== undefined) {
    const not = mode.other < 0 ? first : on?.picks?.[mode.other];
    return ids.filter((id) => id !== not);
  }
  return mode.distinct ? ids.filter((id) => id !== first && !taken.has(id)) : ids;
}

/** The legal targets of a mode's own target (whatever the spec allows; the same one may be the target of another mode), the engine's pick first. */
function modeTargetChoices(s: GameState, me: number, mode: NonNullable<Ability['extraTargets']>[number], source?: number): number[] {
  const legal = enumTargets(s, mode.target, me, source, true, mode.targetFilter);
  const all = legal.flatMap((t) => (t.t === 'object' && s.objects[t.id] ? [s.objects[t.id] as GameObject] : []));
  const value = (o: GameObject) => (isCreature(o) ? creatureValue(s, o) : manaValue(o.def.cost));
  // Helping modes: your most valuable first; hurting modes: opponents' best first, then your least valuable.
  const theirs = all.filter((o) => o.owner !== me).sort((a, b) => value(b) - value(a) || a.id - b.id);
  const mine = all.filter((o) => o.owner === me).sort((a, b) => (mode.friendly ? value(b) - value(a) : value(a) - value(b)) || a.id - b.id);
  const self = legal.some((t) => t.t === 'player' && t.id === me) ? [-(me + 1)] : [];
  const foes = legal.filter((t) => t.t === 'player' && t.id !== me).sort((a, b) => player(s, a.id).life - player(s, b.id).life || a.id - b.id).map((t) => -(t.id + 1));
  const ids = (os: GameObject[]) => os.map((o) => o.id);
  return mode.friendly ? [...ids(mine), ...self, ...ids(theirs), ...foes] : [...ids(theirs), ...foes, ...ids(mine), ...self];
}

/** The next answer to an up-to question (`s.upToAsks[0]`). */
function answerUpTo(s: GameState, action: Extract<Action, { type: 'UpToChoice' }>): void {
  switch (action.type) {
    case 'UpToChoice': {
      const a = s.upToAsks[0] as PendingUpTo;
      if (a.what === 'may' || a.what === 'name') {
        s.upToAsks.shift();
        if (a.aim) {
          keepAim(s, a, [a.carry?.[action.x ?? 0] as number]);
          break;
        }
        finishChoice(s, a, action.x);
        break;
      }
      if (a.what === 'play') {
        endPlayAsk(s);
        if (a.free) {
          notCastFree(s, a);
          resumeAsk(s, a);
          break;
        }
        // Not played: it stays exiled face down, and can be played another time.
        const card = s.objects[a.candidates[0] as number];
        if (card) card.impulse = undefined;
        log(s, `doesn't play the hidden card (${a.sourceName})`);
        break;
      }
      if (a.what === 'vote') {
        s.upToAsks.shift();
        const votes = { ...(a.votes ?? { wild: 0, free: 0 }) };
        if (action.x === 1) votes.free++;
        else votes.wild++;
        log(s, `P${a.player} votes ${action.x === 1 ? 'free' : 'wild'}`);
        const next = (a.voters ?? []).filter((v) => !player(s, v).eliminated);
        if (next.length) {
          s.upToAsks.unshift({ ...a, player: next[0] as number, voters: next.slice(1), votes });
          break;
        }
        // Wild: reveal until that many creature cards; they go onto the battlefield, the rest are shuffled in.
        const caster = player(s, a.caster ?? a.player);
        const found: number[] = [];
        const revealed: number[] = [];
        while (found.length < votes.wild && caster.library.length) {
          const id = caster.library.pop() as number;
          if (obj(s, id).def.type === 'creature') found.push(id);
          else revealed.push(id);
        }
        for (const id of found) place(s, id, 'battlefield', 'library');
        caster.library.push(...revealed);
        if (revealed.length || found.length) shuffleInPlace(caster.library, () => rand(s));
        log(s, `${votes.wild} wild, ${votes.free} free: ${found.length} creature${found.length === 1 ? '' : 's'} onto the battlefield`);
        // Free: a permanent card from hand onto the battlefield for each free vote, chosen.
        const perms = caster.hand.filter((id) => { const d = obj(s, id).def; return d.type !== 'instant' && d.type !== 'sorcery'; }).sort((x, y) => manaValue(obj(s, y).def.cost) - manaValue(obj(s, x).def.cost) || x - y);
        if (votes.free > 0 && perms.length) {
          s.upToAsks.unshift({ player: caster.id, sourceName: a.sourceName, what: 'toBattlefield', zone: 'hand', best: perms.slice(0, votes.free), candidates: perms, max: votes.free, n: 1, chosen: [], ...(a.resume ? { resume: a.resume } : {}) });
          break;
        }
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'payX') {
        s.upToAsks.shift();
        const x = action.x ?? 0;
        if (a.goal === 'payLife') {
          const src = a.source !== undefined ? s.objects[a.source] : undefined;
          if (x > 0) loseLife(s, a.player, x);
          if (src && x > 0) src.xPaid = x;
          log(s, `pays ${x} life for ${a.sourceName}`);
          break;
        }
        const pay = x > 0 ? findPayment(s, a.player, a.xColor ? { generic: 0, [a.xColor]: x } : { ...(a.xCost ?? { generic: 0 }), generic: (a.xCost?.generic ?? 0) + x }) : null;
        if (pay && a.resume) {
          tapForMana(s, pay);
          log(s, `pays X=${x} for ${a.sourceName}`);
          const it = a.resume.item;
          const tgt = it.target;
          if (tgt?.t === 'player') damagePlayer(s, tgt.id, x, it.controller, it.source);
          else if (tgt?.t === 'object') {
            const o = s.objects[tgt.id];
            if (o && onBattlefield(s, o)) hurtObject(s, o, x, it.source, it.controller);
          }
        } else log(s, `pays nothing for ${a.sourceName}`);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'endCombat') {
        s.upToAsks.shift();
        if (action.x === 1 && s.combat) {
          // Every spell and ability on the stack is exiled, and this spell too (it already left the stack).
          for (const it of s.stack) if (it.kind === 'spell' && it.objectId !== undefined) place(s, it.objectId, 'exile', 'stack');
          s.stack = [];
          const me0 = a.source !== undefined ? s.objects[a.source] : undefined;
          if (me0 && player(s, me0.owner).graveyard.includes(me0.id)) move(s, me0.id, 'graveyard', 'exile');
          s.combat.attackers = [];
          s.combat.blocks = [];
          s.combat.blocked = [];
          s.combat.pendingDefenders = [];
          s.window = undefined;
          s.passes = 0;
          log(s, `ends the combat phase (${a.sourceName})`);
          endCombatPhase(s);
          break;
        }
        log(s, `doesn't end the combat phase (${a.sourceName})`);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'ward') {
        s.upToAsks.shift();
        const payer = player(s, a.player);
        const i = s.stack.findIndex((x) => x.id === a.wardItem);
        if (i < 0) break;
        const name = (s.stack[i] as StackItem).sourceName;
        if (action.x === 1) {
          if (a.wardLife) loseLife(s, payer.id, a.wardLife);
          if (a.wardSac) payCost(s, payer, a.sourceName, 'costSac', wardFood(s, payer, a.wardSac), 1);
          if (a.wardBlight) askBlight(s, payer, a.sourceName, a.wardBlight);
          if (a.xCost) tapForMana(s, findPayment(s, payer.id, a.xCost) as number[]);
          log(s, a.unless ? `pays for ${name} (${a.sourceName})` : `pays the ward cost of ${a.sourceName} for ${name}`);
          break;
        }
        if (cantCounter(s, i)) break;
        const [removed] = s.stack.splice(i, 1) as [StackItem];
        keepForCopies(s, removed);
        if (removed.kind === 'spell') place(s, removed.objectId as number, removed.flashback ? 'exile' : 'graveyard', 'stack');
        log(s, a.unless ? `${name} is countered (${a.sourceName})` : `${name} is countered by ward (${a.sourceName})`);
        break;
      }
      if (a.what === 'divide') {
        if (action.id !== undefined) a.chosen = [...a.chosen, ...Array.from({ length: Math.max(1, action.x ?? 1) }, () => action.id as number)];
        if (action.id !== undefined && upToLeft(s, a).length > 0) break;
        s.upToAsks.shift();
        const per = new Map<number, number>();
        for (const id of a.chosen) per.set(id, (per.get(id) ?? 0) + 1);
        if (a.goal === 'combatDamage') {
          if (s.combat) s.combat.split = { ...s.combat.split, [a.source as number]: [...per] };
          break;
        }
        // Divided as it goes on the stack (601.2d); the damage is dealt when it resolves.
        const it = s.stack.find((x) => x.id === a.carry?.[0]);
        if (it) {
          it.divided = [...per].map(([id, n]) => [id, n, id >= 0 ? (s.objects[id]?.moves ?? 0) : 0]);
          // Each of them is a target (601.2c): ward triggers (702.21a).
          for (const id of per.keys()) if (id >= 0 && s.objects[id]) wardTrigger(s, { ...it, target: { t: 'object', id } });
        }
        log(s, a.goal === 'divideCounters' ? `distributes ${a.chosen.length} counters (${a.sourceName})` : a.goal === 'distribute' ? `distributes ${a.chosen.length} +1/+1 counter${a.chosen.length === 1 ? '' : 's'} (${a.sourceName})` : `divides ${a.chosen.length} damage (${a.sourceName})`);
        break;
      }
      if (action.id !== undefined) a.chosen = [...a.chosen, action.id];
      if (action.id !== undefined && a.chosen.length < a.max && upToLeft(s, a).length > 0) break;
      s.upToAsks.shift();
      if (a.aim) {
        keepAim(s, a, a.chosen);
        break;
      }
      const asker = player(s, a.player);
      if (a.what === 'cards') {
        finishCards(s, a, asker);
        break;
      }
      if (a.what === 'fromTop') {
        // Ureni: the chosen card onto the battlefield; the rest to the bottom in a random order.
        const pick = a.chosen[0];
        if (pick !== undefined && removeIfIn(asker.library, pick)) {
          place(s, pick, 'battlefield', 'library');
          log(s, `puts ${obj(s, pick).def.name} onto the battlefield (${a.sourceName})`);
        }
        bottomRandom(s, asker, (a.looked ?? []).filter((id) => id !== pick));
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'courser') {
        const pick = a.chosen[0];
        if (pick !== undefined && removeIfIn(asker.command, pick)) {
          const c = obj(s, pick);
          place(s, pick, 'battlefield', 'command');
          c.tempKeywords = [...c.tempKeywords, 'haste'];
          c.commandEnd = true;
          log(s, `puts ${c.def.name} onto the battlefield from the command zone (${a.sourceName})`);
        }
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'search') {
        const pick = a.chosen[0];
        if (a.goal === 'finale') {
          if (pick !== undefined) {
            const zone = asker.library.includes(pick) ? 'library' : 'graveyard';
            log(s, `puts ${obj(s, pick).def.name} onto the battlefield from the ${zone}`);
            move(s, pick, zone, 'battlefield');
          } else log(s, 'finds nothing');
          // "If you search your library this way, shuffle."
          if (a.n) shuffleInPlace(asker.library, () => rand(s));
          resumeAsk(s, a);
          break;
        }
        if (pick !== undefined) {
          const fromLib = asker.library.includes(pick);
          if (fromLib || asker.graveyard.includes(pick)) {
            move(s, pick, fromLib ? 'library' : 'graveyard', 'hand');
            log(s, `puts ${obj(s, pick).def.name} into their hand`);
          }
          if (fromLib) shuffleInPlace(asker.library, () => rand(s));
        }
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'putBack') {
        putBackOnTop(s, asker, a.chosen);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'shuffleIn') {
        // Loaming Shaman: the chosen cards go from that player's graveyard into their library, shuffled.
        const q = player(s, a.zoneOf ?? a.player);
        let n = 0;
        for (const id of a.chosen) {
          if (!removeIfIn(q.graveyard, id)) continue;
          place(s, id, 'library', 'graveyard');
          n++;
        }
        if (n) shuffleInPlace(q.library, () => rand(s));
        log(s, `shuffles ${n} card${n === 1 ? '' : 's'} from a graveyard into its library (${a.sourceName})`);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'punish') {
        // Demanding Dragon: sacrifice the chosen creature, or take the damage.
        const victim = a.chosen[0] !== undefined ? s.objects[a.chosen[0]] : undefined;
        if (victim && onBattlefield(s, victim)) {
          fireOn(s, asker.id, 'youSacrifice', undefined, undefined, victim);
          move(s, victim.id, 'battlefield', 'graveyard');
          log(s, `sacrifices ${victim.def.name} (${a.sourceName})`);
        } else if (a.loseOnly) {
          loseLife(s, asker.id, a.n);
          log(s, `loses ${a.n} life (${a.sourceName})`);
        } else if (a.loseDrawFor !== undefined) {
          loseLife(s, asker.id, a.n);
          log(s, `loses ${a.n} life (${a.sourceName})`);
          const drawer = player(s, a.loseDrawFor);
          if (!drawer.eliminated) for (let k = 0; k < 2; k++) draw(s, drawer);
        } else {
          damagePlayer(s, asker.id, a.n, a.resume?.item.controller, a.resume?.item.source);
          log(s, `takes ${a.n} damage (${a.sourceName})`);
        }
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.zone) {
        // Cards from the hand onto the battlefield, or from the graveyard into the hand.
        for (const id of a.chosen) {
          if (!removeIfIn(asker[a.zone], id)) continue;
          const put = obj(s, id);
          if (a.what === 'toBattlefield' && a.bonus && isCreature(put)) put.bonusCounters = a.bonus;
          place(s, id, a.what === 'toBattlefield' ? 'battlefield' : 'hand', a.zone);
          if (a.what === 'toBattlefield' && onBattlefield(s, put)) {
            if (a.tapped) put.tapped = true;
            if (a.bonus && !isCreature(put) && subs(put).includes('Spacecraft')) addCharge(s, put, a.bonus);
            if (a.farragut) {
              put.tempKeywords = [...put.tempKeywords, 'haste'];
              s.bottoms = [...(s.bottoms ?? []), id];
            }
          }
          log(s, `${a.what === 'toBattlefield' ? 'puts' : 'returns'} ${obj(s, id).def.name} (${a.sourceName})`);
        }
        if (!a.chosen.length) log(s, `chooses no card for ${a.sourceName}`);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'copy') {
        const self = a.source !== undefined ? s.objects[a.source] : undefined;
        const model = a.chosen[0] !== undefined ? s.objects[a.chosen[0]] : undefined;
        if (self) self.copyPending = undefined;
        if (self && model && onBattlefield(s, self)) {
          becomeCopy(s, self, model, !!a.keepName, a.copyMods, a.copyTemp);
          log(s, `${a.sourceName} becomes a copy of ${model.def.name}${a.copyTemp ? ' until end of turn' : ''}`);
          if (a.entering) {
            // X is 0 for the copied card, whatever was paid for this one.
            self.xPaid = undefined;
            if (a.copyMods?.plusCounter && isCreature(self)) self.bonusCounters = (self.bonusCounters ?? 0) + 1;
          }
        } else log(s, `${a.sourceName} copies nothing`);
        if (a.entering && self && onBattlefield(s, self)) {
          const { tapped } = self;
          entered(s, self, a.entering);
          if (tapped) self.tapped = true;
          if (model && a.copyMods?.plusCounter && self.def.type === 'planeswalker') self.loyalty++;
        }
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'drain') {
        // Sin: all counters come off the chosen permanents; twice as many +1/+1 counters go on Sin.
        let n = 0;
        for (const id of a.chosen) {
          const c = s.objects[id];
          if (!c || !onBattlefield(s, c)) continue;
          n += totalCounters(c);
          c.counters = 0;
          c.stun = 0;
          c.loyalty = 0;
          c.cell = undefined;
          c.lore = undefined;
          c.shield = undefined;
          c.charge = undefined;
        }
        const self = a.source !== undefined ? s.objects[a.source] : undefined;
        if (self && onBattlefield(s, self) && n > 0) addCounters(s, self, 2 * n, a.player);
        log(s, `${a.sourceName} removes ${n} counter${n === 1 ? '' : 's'}`);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'legend') {
        const keep = a.chosen[0];
        for (const id of a.candidates) {
          if (id === keep || !asker.battlefield.includes(id)) continue;
          move(s, id, 'battlefield', 'graveyard');
        }
        if (keep !== undefined) log(s, `keeps ${obj(s, keep).def.name} (legend rule)`);
        break;
      }
      if (a.what === 'keep') {
        // Promise of Loyalty: the chosen creature gets a vow counter; the rest are sacrificed.
        // Archfiend of Depravity (no caster): up to `max` creatures stay, no vow.
        const keeps = a.caster === undefined ? a.chosen : [a.chosen[0] ?? a.best?.[0]].filter((x): x is number => x !== undefined);
        const keep = keeps[0];
        for (const id of [...asker.battlefield]) {
          const c = obj(s, id);
          if (!isCreature(c)) continue;
          if (keeps.includes(id)) {
            if (a.caster !== undefined) c.vowFor = a.caster;
            continue;
          }
          fireOn(s, asker.id, 'youSacrifice', undefined, undefined, c);
          move(s, id, 'battlefield', 'graveyard');
        }
        log(s, keep !== undefined ? `keeps ${keeps.map((k) => obj(s, k).def.name).join(' and ')} (${a.sourceName})` : `keeps no creature (${a.sourceName})`);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'sacrifice') {
        // Yuna's Decision: sacrifice a creature; if you do, draw, then put a creature and/or a land from your hand onto the battlefield.
        const victim = a.chosen[0] !== undefined ? s.objects[a.chosen[0]] : undefined;
        if (victim && onBattlefield(s, victim)) {
          fireOn(s, asker.id, 'youSacrifice', undefined, undefined, victim);
          move(s, victim.id, 'battlefield', 'graveyard');
          log(s, `sacrifices ${victim.def.name} (${a.sourceName})`);
          draw(s, asker);
          for (const kind of ['creature', 'land'] as const) {
            const cards = asker.hand.filter((id) => obj(s, id).def.type === kind).sort((x, y) => manaValue(obj(s, y).def.cost) - manaValue(obj(s, x).def.cost) || x - y);
            if (cards.length) s.upToAsks.push({ player: asker.id, sourceName: a.sourceName, what: 'toBattlefield', zone: 'hand', best: [cards[0] as number], candidates: cards, max: 1, n: 1, chosen: [] });
          }
        } else log(s, `sacrifices nothing (${a.sourceName})`);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'sacThen') {
        // Kor, The Promise of Kahless: the rest of the ability happens only if a creature was sacrificed.
        const victim = a.chosen[0] !== undefined ? s.objects[a.chosen[0]] : undefined;
        if (victim && onBattlefield(s, victim)) {
          log(s, `sacrifices ${victim.def.name} (${a.sourceName})`);
          fireOn(s, asker.id, 'youSacrifice', undefined, undefined, victim);
          move(s, victim.id, 'battlefield', 'graveyard');
          // "All other" cards: not the one sacrificed.
          if (a.resume) runAbility(s, { ...a.resume.item, subject: a.resume.item.subject ?? victim.id }, a.resume.next);
        } else log(s, `sacrifices nothing (${a.sourceName})`);
        break;
      }
      if (a.what === 'assimilate') {
        for (const id of a.chosen) {
          const c = s.objects[id];
          if (!c) continue;
          const zone = (['graveyard', 'exile'] as ZoneName[]).find((z) => player(s, c.owner)[z].includes(id));
          if (!zone) continue;
          assimilate(s, asker, id, zone);
          const src = a.source !== undefined ? s.objects[a.source] : undefined;
          if (src?.linked) src.linked = src.linked.filter((x) => x !== id);
        }
        if (!a.chosen.length) log(s, `assimilates nothing (${a.sourceName})`);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'reselect') {
        const atks = a.chosen.map((id) => s.combat?.attackers.find((x) => x.id === id)).filter((x) => x !== undefined);
        if (!a.chosen.length) log(s, `reselects nothing (${a.sourceName})`);
        // One question for each creature; the ability goes on after the last.
        atks.forEach((atk, k) => askReselect(s, asker, atk, a.sourceName, k === atks.length - 1 ? a.resume : undefined));
        if (!atks.length && a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      if (a.what === 'goad' || a.what === 'exile') {
        const names = a.chosen.map((id) => s.objects[id]?.def.name ?? 'a token').join(', ');
        for (const id of a.chosen) {
          const c = s.objects[id];
          if (!c || !onBattlefield(s, c)) continue;
          if (a.what === 'exile') {
            // Until the source leaves: nothing happens if it already has (610.3c).
            if (a.holdBy !== undefined && !(s.objects[a.holdBy] && onBattlefield(s, obj(s, a.holdBy)))) continue;
            move(s, c.id, 'battlefield', 'exile');
            if (a.holdBy !== undefined && player(s, c.owner).exile.includes(c.id)) c.heldBy = a.holdBy;
          }
          else if (isCreature(c)) c.goaded = { by: asker.id, until: nextOwnTurn(s, asker.id) };
        }
        log(s, !a.chosen.length ? `chooses nothing for ${a.sourceName}` : `${a.what === 'goad' ? 'goads' : 'exiles'} ${names} (${a.sourceName})`);
        if (a.resume) runAbility(s, a.resume.item, a.resume.next);
        break;
      }
      // Named now: a destroyed or fought token is gone afterwards (Wakka destroying a Treasure).
      const names = a.chosen.map((id) => s.objects[id]?.def.name ?? 'a token').join(', ');
      for (const id of a.chosen) {
        const c = s.objects[id];
        if (!c || !onBattlefield(s, c)) continue;
        if (a.what === 'destroy') {
          if (!savedFromDestroy(c)) move(s, c.id, 'battlefield', 'graveyard');
          continue;
        }
        if (a.what === 'tap') {
          c.tapped = true;
          continue;
        }
        if (!isCreature(c)) continue;
        if (a.what === 'move') {
          const src = a.source !== undefined ? s.objects[a.source] : undefined;
          if (!src || !onBattlefield(s, src) || !hasAnyCounter(src)) continue;
          const k = takeCounter(src, 'good');
          if (k === 'plus') addCounters(s, c, 1, a.player);
          else if (k) giveCounter(s, c, k, a.player);
          continue;
        }
        if (a.what === 'fight') {
          const src = a.source !== undefined ? s.objects[a.source] : undefined;
          if (!src || !onBattlefield(s, src) || !isCreature(src)) continue;
          if (a.tpring) asker.tpring = { turn: s.turn, ids: [src.id, c.id] };
          fight(s, src, c);
          continue;
        }
        if (a.what === 'untap') {
          untap(s, c);
          continue;
        }
        if (a.what === 'damage') hurtObject(s, c, a.n, a.source ?? a.resume?.item.source, a.player);
        else if (a.what === 'noBlock') c.tempKeywords = [...c.tempKeywords, 'cantBlock'];
        else if (a.what === 'shield') c.shield = (c.shield ?? 0) + 1;
        else addCounters(s, c, a.n, a.player);
      }
      log(s, !a.chosen.length ? `chooses no creature for ${a.sourceName}`
        : a.what === 'damage' ? `${a.sourceName} deals ${a.n} damage to ${names}`
        : a.what === 'noBlock' ? `${names} can't block this turn (${a.sourceName})`
        : a.what === 'shield' ? `puts a shield counter on ${names}`
        : a.what === 'move' ? `moves counters onto ${names}`
        : a.what === 'destroy' ? `destroys ${names}`
        : a.what === 'fight' ? `${a.sourceName} fights ${names}`
        : a.what === 'untap' ? `untaps ${names} (${a.sourceName})`
        : a.what === 'tap' ? `taps ${names} (${a.sourceName})`
        : `puts counters on ${names}`);
      if (a.gain) gainLife(s, a.player, a.gain);
      if (a.resume) runAbility(s, a.resume.item, a.resume.next);
      break;
    }
  }
}

function legalPickCount(s: GameState, a: PendingPick): number {
  const item = s.stack.find((i) => i.id === a.item) as StackItem;
  const taken = new Set(item.picks ?? []);
  const n = pickIds(s, a.player, a.kinds[0] as PickKind, taken, item).filter((id) => canFillKinds(s, a.player, a.kinds.slice(1), new Set([...taken, id]), item)).length;
  return n > 0 && skippable(s, a) ? n + 1 : n;
}

/** The next target may be left out. */
function skippable(s: GameState, a: PendingPick): boolean {
  const kind = a.kinds[0] as PickKind;
  return optionalKind(kind) || !!modeOf(s.stack.find((i) => i.id === a.item)?.ability, kind)?.upTo;
}

const optionalKind = (k: PickKind): k is `tapped:${number}` => k.startsWith('tapped:');
const tappedSeat = (k: `tapped:${number}`): number => Number(k.slice('tapped:'.length));

/** Foot Chopper: the engine gives up a token (or a cheap creature with much power) for its cards. */
function worthTrading(s: GameState, item: StackItem, who: Player): boolean {
  const c = obj(s, item.subject as number);
  const n = Math.max(0, creatureStats(s, c)[0]);
  return !c.isCommander && who.library.length > n + 5 && (c.isToken ? n >= 2 : n >= manaValue(c.def.cost) + 2);
}

/** Whether each of `kinds` can still get its own target, none of them in `taken`. */
function canFillKinds(s: GameState, me: number, kinds: PickKind[], taken: Set<number>, on?: PickFor): boolean {
  if (!kinds.length) return true;
  if (optionalKind(kinds[0] as PickKind) || modeOf(on?.ability, kinds[0] as PickKind)?.upTo) return canFillKinds(s, me, kinds.slice(1), taken, on);
  return pickIds(s, me, kinds[0] as PickKind, taken, on).some((id) => canFillKinds(s, me, kinds.slice(1), new Set([...taken, id]), on));
}

/** Decimate can be cast only when there is a legal target of every kind. */
function decimateOk(s: GameState): boolean {
  const kinds: PickKind[] = ['artifact', 'creature', 'enchantment', 'land'];
  // Quick check first: every kind needs at least one candidate.
  if (kinds.some((k) => !decimatePick(s, -1, k, new Set()))) return false;
  return canFillKinds(s, -1, kinds, new Set());
}

/** Equipment a player could move onto `to`: unattached first, then by how much it gives. */
function equipmentFor(s: GameState, p: Player, to: GameObject): GameObject[] {
  const worth = (g: GameObject) => (g.def.grants?.power ?? 0) + (g.def.grants?.toughness ?? 0) + 2 * (g.def.grants?.keywords?.length ?? 0) + (g.def.grants?.basePT ? 6 : 0) + (g.def.triggers?.length ?? 0);
  return p.battlefield
    .map((id) => obj(s, id))
    .filter((g) => isEquipment(g.def) && g.attachedTo !== to.id)
    .sort((a, b) => Number(a.attachedTo !== undefined) - Number(b.attachedTo !== undefined) || worth(b) - worth(a) || a.id - b.id)
    .filter((g) => g.attachedTo === undefined);
}

function selfOnField(s: GameState, item: StackItem): GameObject | null {
  const o = s.objects[item.source];
  if (o && player(s, o.owner).battlefield.includes(o.id)) return o;
  return null;
}

/** Damage to a player (prevented while Ultimate Magic: Holy protects them). */
function damagePlayer(s: GameState, id: number, n: number, from?: number, srcId?: number): void {
  if (player(s, id).sealed || ((player(s, id).preventDamageTurn === s.turn || (srcId !== undefined && typeWarded(player(s, id), s.objects[srcId]))) && !inForce(s, 'noPrevent'))) return;
  if (from !== undefined && n > 0) n = damageAfter(s, player(s, id), n, from, srcId);
  const r = redirectOf(s, id);
  if (r) {
    markDamage(s, r, n, srcId);
    return;
  }
  if (player(s, id).eliminated) return;
  if (n > 0) player(s, id).dmgTaken += n;
  loseLife(s, id, n);
  lifelinked(s, srcId, n);
}

/** Lifelink works on all damage its source deals, not only combat damage (120.3f). */
function lifelinked(s: GameState, srcId: number | undefined, n: number): void {
  const src = srcId !== undefined ? s.objects[srcId] : undefined;
  if (src && n > 0 && hasKeyword(src, 'lifelink')) gainLife(s, src.owner, n);
}

/** Permanents whose shield counter already stopped damage in the event under way: one counter prevents all of it (122.1c). */
let shieldedNow = new Set<number>();
/** Objects that entered in the event under way: they all see each other enter (603.6a). */
let enteredNow: number[] = [];
/** Adrix and Nev: tokens created in addition, the token each belongs to, and what that one was as it entered. */
let tokenMates: { twin: number; model: number; was: GameObject }[] = [];
/** Tokens Crafty Cutpurse took, until the effect that created them is done. */
let stolenTokens: number[] = [];
/** An additional token is being created: nothing replaces it again. */
let twinning = false;
/** Permanents with "whenever ... leaves the battlefield" that left in the event under way, as they last were: they see the others leave (603.10a). */
let goneNow: GameObject[] = [];
/** Players whose tokens of the event under way already came with Donatello's Mutagen. */
let mutagenNow = new Set<number>();
/** Donatello's Mutagen tokens and a token each was created with. */
let mutagenMates: [number, number][] = [];

/** A new event begins: what happened before it was not simultaneous with what comes next. */
function newEvent(s: GameState): void {
  if (tokenMates.length || stolenTokens.length) syncTokens(s);
  if (shieldedNow.size) shieldedNow = new Set();
  if (enteredNow.length) enteredNow = [];
  if (goneNow.length) goneNow = [];
  if (mutagenNow.size) mutagenNow = new Set();
}

/**
 * Damage is dealt to a permanent (120.3): a shield counter prevents it, a creature is marked with it, a planeswalker loses
 * that much loyalty (both, if it is both), and the source's deathtouch and lifelink apply. Returns the damage dealt.
 */
function markDamage(s: GameState, t: GameObject, n: number, srcId?: number): number {
  if (n <= 0) return 0;
  const src = srcId !== undefined ? s.objects[srcId] : undefined;
  if (inForce(s, 'noPrevent')) {
    // Prevention still applies, and does nothing but its other effects: the shield counter is spent (615.12, 122.1c).
    if ((t.shield ?? 0) > 0) t.shield = (t.shield as number) - 1;
    return takeDamage(s, t, n, src, srcId);
  }
  if (shieldedNow.has(t.id)) return 0;
  // Several effects could prevent it: the permanent's controller chooses which applies first (616.1), so the shield counter is kept when another one does it.
  // Gatta and Luzzu: prevented, and that many +1/+1 counters instead.
  if (t.dmgToCounters === s.turn && isCreature(t)) {
    addCounters(s, t, n);
    return 0;
  }
  if (habitOn(s, t)) {
    addCounters(s, t, n, t.owner);
    return 0;
  }
  // Vigor: damage to its controller's other creatures is prevented, and becomes +1/+1 counters.
  if (isCreature(t) && onBattlefield(s, t) && player(s, t.owner).battlefield.some((id) => id !== t.id && obj(s, id).def.vigor && !obj(s, id).blank)) {
    addCounters(s, t, n, t.owner);
    return 0;
  }
  if ((t.shield ?? 0) > 0) {
    t.shield = (t.shield as number) - 1;
    shieldedNow.add(t.id);
    return 0;
  }
  return takeDamage(s, t, n, src, srcId);
}

/** The damage is dealt: loyalty, marked damage or, from a source with wither, -1/-1 counters its controller puts there (120.3d). */
function takeDamage(s: GameState, t: GameObject, n: number, src: GameObject | undefined, srcId: number | undefined): number {
  if (t.def.type === 'planeswalker') t.loyalty -= n;
  if (isCreature(t)) {
    if ((src && hasKeyword(src, 'wither')) || inForce(s, 'allWither')) {
      addMinus(s, t, n, src?.owner ?? t.owner);
      // "Whenever it is dealt damage" sees it, though nothing is marked.
      t.damageSeen -= n;
      if (src && hasKeyword(src, 'deathtouch')) t.withered = true;
    } else t.damage += n;
    t.damagedTurn = s.turn;
    if (src && hasKeyword(src, 'deathtouch')) t.deathtouched = true;
  }
  lifelinked(s, srcId, n);
  return n;
}

/** Thor: +1 damage for each Thor the source's controller has (not counting the Thor dealing it). */
/** Raphael, the Muscle: a creature with counters on it deals double damage for its controller, doubled again for each more Raphael (616.1). */
function doubledDamage(s: GameState, srcId: number | undefined): number {
  const src = srcId !== undefined ? s.objects[srcId] : undefined;
  if (!src || !isCreature(src) || !hasAnyCounter(src) || !onBattlefield(s, src)) return 1;
  return player(s, src.owner).battlefield.reduce((k, id) => (obj(s, id).def.counterDamageDouble && !obj(s, id).blank ? 2 * k : k), 1);
}

/** Damage to a player from a source, after what adds to it, doubles it and prevents part of it (the player orders those). */
function damageAfter(s: GameState, to: Player, n: number, from: number, srcId?: number): number {
  const times = doubledDamage(s, srcId);
  const foe = from !== to.id;
  const herb = inForce(s, 'noPrevent') ? 0 : herbOf(s, to);
  if (times === 1) return foe ? Math.max(0, n + thorOf(s, from, srcId) - herb) : n;
  const left = foe ? Math.max(0, n - herb) : n;
  return left ? left * times + (foe ? thorOf(s, from, srcId) : 0) : 0;
}

function thorOf(s: GameState, from: number, srcId?: number): number {
  let n = 0;
  for (const id of player(s, from).battlefield) if (id !== srcId && obj(s, id).def.thorBonus) n++;
  return n;
}

/** Heroic Sacrifice: the creature that takes this player's damage this turn, if it is still there. */
function redirectOf(s: GameState, id: number): GameObject | undefined {
  const r = player(s, id).redirect;
  if (!r || r.turn !== s.turn) return undefined;
  const c = s.objects[r.id];
  return c && onBattlefield(s, c) && isCreature(c) ? c : undefined;
}

/** Non-combat damage to a permanent from a source, returning what was dealt: Thor, Raphael, Heroic Sacrifice, Panther Habit and Hawkeye's memory. */
function hurtObject(s: GameState, t: GameObject, n: number, srcId: number | undefined, from: number): number {
  // Protection: damage from a source of the protected colour is prevented.
  if (srcId !== undefined && protectedFrom(t, s.objects[srcId], s) && !inForce(s, 'noPrevent')) return 0;
  n *= doubledDamage(s, srcId);
  if (from !== t.owner) n += thorOf(s, from, srcId);
  const r = redirectOf(s, t.owner);
  if (r && r.id !== t.id && isCreature(t)) t = r;
  if (srcId !== undefined && n > 0) t.hitBy = { turn: s.turn, ids: [...(t.hitBy?.turn === s.turn ? t.hitBy.ids : []), srcId] };
  return markDamage(s, t, n, srcId);
}

/** Photon's colour: the coloured mana your hand's spells need most, else your first identity colour. */
function bestPoolColor(s: GameState, p: Player): Color {
  const need: Partial<Record<Color, number>> = {};
  for (const id of p.hand) for (const c of ['W', 'U', 'B', 'R', 'G'] as Color[]) need[c] = (need[c] ?? 0) + (obj(s, id).def.cost[c] ?? 0);
  const best = (['W', 'U', 'B', 'R', 'G'] as Color[]).filter((c) => (need[c] ?? 0) > 0).sort((a, b) => (need[b] ?? 0) - (need[a] ?? 0))[0];
  return best ?? p.identity[0] ?? 'R';
}

/** Captain America, Living Legend: during your turn a creature you control untaps the first time it becomes tapped. */
/** "Whenever ~ becomes tapped" (Lieutenant Sulu). */
/** Untap a permanent (122.1d): a stun counter comes off instead, and "becomes untapped" triggers see it. Returns whether it untapped. */
function untap(s: GameState, o: GameObject): boolean {
  if (!o.tapped) return false;
  if (o.stun > 0) {
    o.stun--;
    return false;
  }
  o.tapped = false;
  if (onBattlefield(s, o)) for (const t of o.def.triggers ?? []) if (t.on === 'untaps') queueTrigger(s, o, o.owner, t);
  return true;
}

function becameTapped(s: GameState, o: GameObject): void {
  for (const t of o.def.triggers ?? []) if (t.on === 'selfTapped') queueTrigger(s, o, o.owner, t);
}

function firstTapUntap(s: GameState, o: GameObject): void {
  if (s.active !== o.owner || o.firstTapTurn === s.turn || !isCreature(o)) return;
  if (!player(s, o.owner).battlefield.some((id) => obj(s, id).def.untapFirst)) return;
  o.firstTapTurn = s.turn;
  untap(s, o);
}

/** Heart-Shaped Herb: damage prevented from each source an opponent controls. */
function herbOf(s: GameState, p: Player): number {
  let n = 0;
  for (const id of p.battlefield) n += obj(s, id).def.preventFromOpp ?? 0;
  return n;
}

/** Panther Habit: damage to the creature it is attached to becomes +1/+1 counters. */
function habitOn(s: GameState, c: GameObject): boolean {
  if (!onBattlefield(s, c)) return false;
  return player(s, c.owner).battlefield.some((id) => obj(s, id).attachedTo === c.id && !!obj(s, id).def.grants?.damageToCounters);
}

function loseLife(s: GameState, id: number, n: number): void {
  const p = player(s, id);
  if (!p.eliminated && !p.sealed) {
    p.life -= n;
    lifeLost(s, p, n);
  }
}

/** Record life lost this turn; each opponent of the loser sees "an opponent loses life" (Emet-Selch). */
function lifeLost(s: GameState, p: Player, n: number): void {
  if (n <= 0) return;
  p.lostTurn = { turn: s.turn, n: (p.lostTurn?.turn === s.turn ? p.lostTurn.n : 0) + n };
  for (const q of s.players) if (q.id !== p.id && !q.eliminated) fireOn(s, q.id, 'oppLoseLife');
}

function makeTreasure(s: GameState, p: Player, tapped: boolean): void {
  const def: CardDef = { id: 'token:Treasure', name: 'Treasure', type: 'artifact', typeLine: 'Token Artifact — Treasure', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: [], any: true, amount: 1, sacrifice: true } };
  const t = newObject(s, def, p.id, true);
  place(s, t.id, 'battlefield', 'stack');
  t.tapped = tapped;
}

/** Resolve an ability's effects, from effect `start` on (later starts resume after a scry choice). */
/** Is a "you may" worth asking: false when it could do nothing. */
/** The engine grafts onto its own creatures: from a land always, from a creature only when that creature keeps a counter. */
function graftGood(s: GameState, item: StackItem, who: Player): boolean {
  const src = selfOnField(s, item);
  const onto = item.subject !== undefined ? s.objects[item.subject] : undefined;
  return !!src && !!onto && onto.owner === who.id && (!isCreature(src) || (src.counters > 1 && creatureValue(s, onto) > creatureValue(s, src)));
}

function mayMatters(s: GameState, item: StackItem, e: Effect, who: Player): boolean {
  const src = s.objects[item.source];
  switch (e.k) {
    case 'topLandIn': {
      const top = who.library[who.library.length - 1];
      return top !== undefined && obj(s, top).def.type === 'land';
    }
    case 'topToHand': {
      const top = who.library[who.library.length - 1];
      return top !== undefined && matches(s, obj(s, top), e.filter, selfOnField(s, item) ?? undefined);
    }
    case 'enchantPlayer': return !!selfOnField(s, item) && s.active !== who.id && !player(s, s.active).eliminated && selfOnField(s, item)?.enchantedPlayer !== s.active;
    case 'demonstrate':
    case 'copySpell': return item.spell !== undefined && (!!item.copied || s.stack.some((it) => it.kind === 'spell' && it.objectId === item.spell));
    case 'loreCast': return !!selfOnField(s, item);
    case 'countersAllX': return !!item.x && battlefieldCreatures(s).some((c) => c.owner === who.id && (e.named === undefined || c.def.name === e.named));
    case 'uriangerLook': return !!selfOnField(s, item) && who.library.length > 0;
    case 'sacOneThen': return who.battlefield.some((id) => matches(s, obj(s, id), e.filter));
    case 'counterForCard': return (selfOnField(s, item)?.counters ?? 0) > 0;
    case 'tanazir': return who.battlefield.some((id) => id !== item.source && isCreature(obj(s, id)));
    case 'payLifeDraw': return !!item.x && !who.sealed && who.life >= item.x;
    case 'process': return s.players.filter((q) => q.id !== who.id).reduce((n, q) => n + q.exile.filter((id) => obj(s, id).faceDown === undefined).length, 0) >= e.n;
    case 'returnBlast': return !!src && who.graveyard.includes(src.id);
    case 'furiousRise': return who.library.length > 0;
    case 'catchUpPlains': return condOk(s, who.id, { oppMoreLands: true });
    case 'copyIfGy': return !!item.fromGy && !item.copy && !!item.ability.target && enumTargets(s, item.ability.target, who.id, item.source, true, item.ability.targetFilter).length > 0;
    case 'toHandSelf': return !!src && who.graveyard.includes(src.id);
    case 'exileDiscarded': return item.subject !== undefined && who.graveyard.includes(item.subject);
    case 'redrawHand': return who.hand.length > 0;
    case 'drawPerCounter': return !!src && (onBattlefield(s, src) ? totalCounters(src) : (src.lastCounters ?? 0)) > 0;
    case 'sacHostDraw': return item.subject !== undefined && !!s.objects[item.subject] && onBattlefield(s, obj(s, item.subject)) && obj(s, item.subject).owner === who.id;
    case 'graft': {
      const onto = item.subject !== undefined ? s.objects[item.subject] : undefined;
      return (selfOnField(s, item)?.counters ?? 0) > 0 && !!onto && onBattlefield(s, onto) && isCreature(onto);
    }
    case 'terastodon': return livePicks(s, item).length > 0;
    case 'claimDead': return item.subject !== undefined && !!s.objects[item.subject] && player(s, obj(s, item.subject).owner).graveyard.includes(item.subject);
    case 'fantasticar':
    case 'animateSelf':
    case 'counters':
    case 'countersSelfX': return !!selfOnField(s, item) && !(e.k === 'animateSelf' && src?.crewed);
    case 'attachToSubject': return !!selfOnField(s, item) && item.subject !== undefined && !!s.objects[item.subject] && onBattlefield(s, obj(s, item.subject));
    case 'returnAttacking': return !!src && who.graveyard.includes(src.id) && !!s.combat;
    case 'connive': return item.subject !== undefined && !!s.objects[item.subject] && onBattlefield(s, obj(s, item.subject));
    case 'partnerWith': return who.library.some((id) => obj(s, id).def.name === e.name);
    case 'beholdTreasure': return [...who.battlefield, ...who.hand].some((id) => obj(s, id).def.type === 'creature' && subs(obj(s, id)).includes('Dragon'));
    case 'libraryThird': return !!src && !src.isToken && (player(s, src.owner).graveyard.includes(src.id) || player(s, src.owner).exile.includes(src.id));
    default: return true;
  }
}

/** The cards a "you may" question shows: what it is about. */
export function mayCards(s: GameState, a: PendingUpTo): number[] {
  const e = a.resume ? (a.resume.item.ability.effects[a.resume.next] as Effect | undefined) : undefined;
  const lib = player(s, a.player).library;
  const top = lib[lib.length - 1];
  if ((a.goal === 'mayDo' && (e?.k === 'topLandIn' || e?.k === 'topToHand' || e?.k === 'uriangerLook')) || (a.goal === 'toField' && a.zone === undefined)) return top !== undefined ? [top] : [];
  if (a.goal === 'calamity') return a.looked ?? [];
  if (a.goal === 'mayDo' && e?.k === 'claimDead' && a.resume?.item.subject !== undefined) return [a.resume.item.subject];
  if (a.goal === 'mayDo' && e?.k === 'regrow' && a.resume?.item.target?.t === 'object') return [a.resume.item.target.id];
  if (a.goal === 'clashBottom') return a.looked ?? [];
  if (a.goal === 'mayDo' && e?.k === 'exileDiscarded' && a.resume?.item.subject !== undefined) return [a.resume.item.subject];
  if (a.goal === 'mayDo' && e?.k === 'graft' && a.resume?.item.subject !== undefined && s.objects[a.resume.item.subject]) return [a.resume.item.subject];
  if (a.goal === 'mayDo' && e?.k === 'terastodon' && a.resume) return livePicks(s, a.resume.item).map((o) => o.id);
  // The attacker, then its blockers.
  if (a.goal === 'throughDamage' && a.source !== undefined) return [a.source, ...(s.combat?.blocks ?? []).filter((b) => b.attacker === a.source && s.objects[b.blocker]).map((b) => b.blocker)];
  return [];
}

/** What a triggered ability without card text does (`queueRule`). */
function runRule(s: GameState, me: Player, item: StackItem, e: Extract<Effect, { k: 'rule' }>): void {
  // A card that changed zones since the ability triggered is a new object (400.7).
  const same = (e.ids ?? []).filter((id, k) => s.objects[id] && (s.objects[id]?.moves ?? 0) === (e.at?.[k] ?? 0));
  const field = same.map((id) => obj(s, id)).filter((o) => onBattlefield(s, o));
  const first = same.length ? obj(s, same[0] as number) : undefined;
  const n = e.n ?? 0;
  switch (e.do) {
    case 'draw':
      for (let k = 0; k < n; k++) draw(s, me);
      break;
    case 'landLock':
      for (const o of field) o.exerted = true;
      break;
    case 'seatDraws': {
      // Howling Mine: only while it is still untapped.
      const src = first && field.includes(first) ? first : undefined;
      if (src?.tapped) break;
      const q = player(s, e.seat as number);
      if (!q.eliminated) for (let k = 0; k < n; k++) draw(s, q);
      break;
    }
    case 'crown':
      if (!player(s, e.seat as number).eliminated) {
        setMonarch(s, e.seat as number);
        log(s, `P${e.seat} becomes the monarch`);
      }
      break;
    case 'suspendTick': {
      const x = me.suspended?.find((y) => y.id === first?.id);
      if (!x || !first || !me.exile.includes(first.id)) break;
      if (x.time > 1) {
        me.suspended = me.suspended?.map((y) => (y === x ? { ...y, time: y.time - 1 } : y));
        break;
      }
      me.suspended = me.suspended?.filter((y) => y !== x);
      if (!me.suspended?.length) me.suspended = undefined;
      queueRule(s, me.id, first, first.def.name, 'suspendCast', 'the last time counter was removed: cast it without paying its mana cost', { ids: [first.id] });
      break;
    }
    case 'suspendCast':
      if (first && me.exile.includes(first.id)) askFreeCast(s, me, first.id, 'Last time counter removed', { no: 'exile', haste: true });
      break;
    case 'rebound':
      if (first && me.exile.includes(first.id)) askFreeCast(s, me, first.id, 'Rebound', { no: 'exile' });
      break;
    case 'upkeepDraws':
      askName(s, me.id, item.sourceName, 'drawUpTo', Array.from({ length: n + 1 }, (_, k) => (k ? `draw ${k} card${k === 1 ? '' : 's'}` : 'draw nothing')), n);
      break;
    case 'turnOver':
      for (const o of field) turnOver(s, o);
      break;
    case 'counters':
      for (const o of field) addCounters(s, o, n, me.id);
      break;
    case 'pump':
      for (const o of field) {
        o.modPower += n;
        o.modToughness += n;
        if (e.kw) o.tempKeywords = [...o.tempKeywords, ...e.kw];
      }
      break;
    case 'untap':
      for (const o of field) untap(s, o);
      break;
    case 'sacrifice':
      for (const o of field) {
        if (o.owner !== me.id) continue; // you can't sacrifice what you no longer control
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, o);
        log(s, `sacrifices ${o.def.name}`);
        move(s, o.id, 'battlefield', 'graveyard');
      }
      break;
    case 'seaweed':
      for (const c of battlefieldCreatures(s)) if (!subs(c).includes('Wall')) hurtObject(s, c, 1, item.source >= 0 ? item.source : undefined, me.id);
      break;
    case 'exile':
      for (const o of field) move(s, o.id, 'battlefield', 'exile');
      break;
    case 'toCommand':
      for (const o of field) {
        move(s, o.id, 'battlefield', 'command');
        log(s, `${o.def.name} returns to the command zone`);
      }
      break;
    case 'discardHand': {
      const tossed = [...me.hand];
      if (!tossed.length) break;
      for (const id of tossed) {
        removeFrom(me.hand, id);
        place(s, id, 'graveyard', 'hand');
      }
      log(s, `discards ${tossed.length} card${tossed.length === 1 ? '' : 's'} (${item.sourceName})`);
      discarded(s, me, tossed);
      break;
    }
    case 'toBottom':
      // U.S.S. Farragut: the creature goes to the bottom of its owner's library, and its controller draws.
      for (const o of field) {
        const ctl = player(s, o.owner);
        const tok = o.isToken;
        move(s, o.id, 'battlefield', 'library');
        if (!tok && s.objects[o.id]) {
          const q = player(s, obj(s, o.id).owner);
          if (q.library[q.library.length - 1] === o.id) {
            q.library.pop();
            q.library.unshift(o.id);
          }
        }
        draw(s, ctl);
      }
      break;
    case 'returnTo':
      // Avacyn, Angel of Horror: her player's dead creatures come back under their control.
      for (const id of same) if (player(s, obj(s, id).owner).graveyard.includes(id)) putUnder(s, id, 'graveyard', me.id);
      break;
    case 'returns':
      for (const id of same) {
        const o = obj(s, id);
        const q = player(s, o.realOwner ?? o.owner);
        if (o.owner !== q.id && player(s, o.owner).exile.includes(id)) {
          removeFrom(player(s, o.owner).exile, id);
          o.owner = q.id;
          o.realOwner = undefined;
          q.exile.push(id);
        }
        if (q.eliminated) continue;
        for (const z of ['exile', 'graveyard'] as ZoneName[]) if (q[z].includes(id)) { move(s, id, z, 'battlefield'); break; }
      }
      break;
    case 'giftBack': {
      const [aura, hostId] = e.ids as [number, number];
      if (same.length < 2 || !me.graveyard.includes(aura) || !onBattlefield(s, obj(s, hostId))) break;
      const g = obj(s, aura);
      g.attachedTo = hostId;
      move(s, aura, 'graveyard', 'battlefield');
      if (onBattlefield(s, g)) g.attachedTo = hostId;
      break;
    }
    case 'burnExiled': {
      const burn = same.filter((id) => me.exile.includes(id)).reduce((sum, id) => sum + (obj(s, id).impulse?.burn ?? 0), 0);
      if (burn) for (const q of s.players) if (q.id !== me.id && !q.eliminated) damagePlayer(s, q.id, burn, me.id);
      break;
    }
    case 'gyToHand':
      for (const id of same) if (player(s, obj(s, id).owner).graveyard.includes(id)) move(s, id, 'graveyard', 'hand');
      break;
    case 'toHand':
      for (const id of same) if (me.exile.includes(id)) {
        obj(s, id).impulse = undefined;
        move(s, id, 'exile', 'hand');
      }
      break;
    case 'treasures':
      for (let k = 0; k < n; k++) makeTreasure(s, me, true);
      break;
    case 'vengeance': {
      // Right of Vengeance: destroy the creature that dealt the damage and create a 2/1 Klingon Warrior.
      for (const o of field) if (!savedFromDestroy(o)) {
        destroyCreatures(s, [o]);
        log(s, `${o.def.name} is destroyed (${item.sourceName})`);
      }
      place(s, newObject(s, KLINGON, me.id, true).id, 'battlefield', 'stack');
      break;
    }
    case 'burnOthers':
      for (const q of s.players) if (!q.eliminated && q.id !== e.seat && q.id !== me.id) damagePlayer(s, q.id, n, me.id, item.source);
      break;
    case 'ninjutsu':
      if (!first || !me.hand.includes(first.id)) break;
      move(s, first.id, 'hand', 'battlefield');
      if (!s.combat || !onBattlefield(s, first)) break;
      first.tapped = true;
      s.combat.attackers.push({ id: first.id, target: e.seat as number, ...(e.n !== undefined && s.objects[e.n] && onBattlefield(s, obj(s, e.n)) ? { pw: e.n } : {}) });
      log(s, `ninjutsu: ${first.def.name} attacks P${e.seat}`);
      break;
    case 'jewel': {
      const ap = player(s, e.seat as number);
      if (ap.eliminated) break;
      for (let k = 0; k < 3; k++) draw(s, ap);
      for (const j of field) {
        gainControl(s, j, ap.id);
        untap(s, j);
        log(s, `P${ap.id} takes ${j.def.name}`);
      }
      break;
    }
  }
}

/** Whether a picked permanent is still a legal target (it may have gone, or have gained hexproof or protection). */
const stillLegal = (s: GameState, item: StackItem, id: number): boolean => sameObject(s, item, id) && onBattlefield(s, obj(s, id)) && enumTargets(s, 'permanent', item.controller, item.source, false).some((x) => x.t === 'object' && x.id === id);

/** The targets an effect asks for as its spell or ability goes on the stack; the ability of a chosen mode is looked through. */
const AIMS = new Set<Effect['k']>(['minusUpTo', 'supportUpTo', 'shieldUpTo', 'phaseOutAll', 'upToIndestructible', 'exileUpTo', 'regrowUpTo', 'regrowBest', 'fightUpTo', 'reattachGear', 'regrowPermUpTo', 'pumpAlso', 'exileExtra', 'grabEquipment', 'goadUpTo', 'loamSelf', 'loam', 'damageUpToX', 'spread', 'burnBest', 'noBlockBest', 'krile', 'untapUpTo', 'tapUpTo', 'damageUpToKicked', 'destroyUpToArtifact', 'blueMage', 'damageBestAny', 'regrowFiltered', 'destroyOppArtifact', 'reselect', 'copyTrigger', 'counterAbility', 'doubleCountersAll', 'assimilateWounded', 'perOppDestroy', 'holdExile', 'magusRandom', 'espersPick', 'oozeDouble', 'switchUpTo']);
const aims = (e: Effect | undefined): boolean => !!e && (AIMS.has(e.k) || (e.k === 'flicker' && !!e.second) || (e.k === 'exileOppGraveyards' && !!e.target) || (e.k === 'pumpAll' && e.upTo !== undefined));
const aimKey = (e: Effect, a?: PendingUpTo): string => `${JSON.stringify(e)}${a?.zoneOf !== undefined && !a.resume ? `:${a.zoneOf}` : ''}`;

/** The effects of an item that choose targets, with the mode of a "choose one" trigger already chosen. */
function aimEffects(item: StackItem): Effect[] {
  const flat = (es: Effect[]): Effect[] => es.flatMap((e) => (e.k === 'pickOne' ? (e.options.length === 1 ? flat(e.options[0] as Effect[]) : item.mode !== undefined ? flat(e.options[item.mode] ?? []) : []) : e.k === 'ifX' ? ((item.x ?? 0) >= e.min ? flat(e.then) : flat(e.otherwise)) : aims(e) ? [e] : []));
  return flat(item.ability.effects as Effect[]);
}

/** A target chosen with `askAims` is still a legal one (608.2b). */
function aimLives(s: GameState, item: StackItem, id: number): boolean {
  if (id < 0) return !player(s, -id - 1).eliminated;
  const o = s.objects[id];
  if (!o) return s.stack.some((it) => it.id === id);
  return sameObject(s, item, id) && (!onBattlefield(s, o) || (!shielded(o, item.controller) && !protectedFrom(o, s.objects[item.source], s)));
}

/**
 * "Up to N target ...", second targets and the like are chosen as the spell or ability goes on the stack (601.2c, 603.3d):
 * the effect's own question is asked now, and its answer is kept in `StackItem.aimed` until it resolves.
 */
function askAims(s: GameState): void {
  for (const it of [...s.stack]) {
    if (it.aimed || it.mana || s.upToAsks.length) continue;
    if (s.modeAsks.includes(it.id) || s.targetAsks.includes(it.id) || s.pickAsks.some((a) => a.item === it.id)) continue;
    const late = aimEffects(it);
    if (!late.length) continue;
    it.aimed = {};
    if (player(s, it.controller).eliminated || it.fizzle) continue;
    for (const e of late) {
      const from = s.upToAsks.length;
      const probe: StackItem = { ...it, aiming: true, ok: 0, ability: { effects: [e] } };
      runEffects(s, probe, 0);
      if (probe.mode !== it.mode) it.mode = probe.mode;
      for (const a of s.upToAsks.slice(from)) {
        a.aim = { item: it.id, key: aimKey(e, a) };
        a.resume = undefined;
      }
      if (probe.aimed !== it.aimed) it.aimed = probe.aimed;
    }
    if (!s.upToAsks.length) aimsDone(s, it);
  }
}

/** Every target is chosen: ward has seen them already, now "targets only this". */
function aimsDone(s: GameState, it: StackItem): void {
  if (it.kind === 'spell') onlyTargeted(s, it);
}

/** The answer to a target question: kept on the item, and the chosen permanents become targets. */
function keepAim(s: GameState, a: PendingUpTo, ids: number[]): void {
  const it = s.stack.find((x) => x.id === a.aim?.item);
  if (!it || !a.aim) return;
  it.aimed = { ...it.aimed, [a.aim.key]: ids };
  const name = (id: number) => (id < 0 ? `P${-id - 1}` : s.objects[id]?.def.name ?? `${s.stack.find((x) => x.id === id)?.sourceName ?? 'an'} ability`);
  log(s, ids.length ? `targets ${ids.map(name).join(', ')} with ${it.sourceName}` : `chooses no target for ${it.sourceName}`);
  for (const id of ids) if (id >= 0 && s.objects[id]) wardTrigger(s, { ...it, target: { t: 'object', id } });
  if (!s.upToAsks.some((x) => x.aim?.item === it.id)) aimsDone(s, it);
}

/** An Aura or Equipment is attached to something it may be attached to (704.5m, 704.5n). */
function attachedRight(s: GameState, o: GameObject): boolean {
  const host = o.attachedTo !== undefined ? s.objects[o.attachedTo] : undefined;
  return !!host && (o.def.attach === 'creatureLandWalker' ? landOrWalker(host) : isCreature(host)) && onBattlefield(s, host) && !protectedFrom(host, o, s);
}

/** Every permanent, card or player chosen with `askAims`. */
const aimedIds = (item: StackItem): number[] => Object.values(item.aimed ?? {}).flat();

function runAbility(s: GameState, item: StackItem, start = 0): void {
  const from = s.upToAsks.length;
  runEffects(s, item, start);
  if (!item.aimed || item.aiming) return;
  // The targets were chosen as it went on the stack: its questions answer themselves with the ones that are still legal.
  for (const a of s.upToAsks.slice(from)) {
    if (a.auto || a.aim) continue;
    const e = a.resume ? (a.resume.item.ability.effects[a.resume.next - 1] as Effect | undefined) : (item.ability.effects as Effect[]).find((x) => aims(x) && item.aimed?.[aimKey(x, a)]);
    if (!e || !aims(e) || a.what === 'name' || a.what === 'may') {
      // One question for each opponent, of a player who had nothing to choose from.
      if (!a.resume && a.zoneOf !== undefined && (item.ability.effects as Effect[]).some((x) => aims(x))) a.auto = true;
      continue;
    }
    a.auto = true;
    a.chosen = (item.aimed[aimKey(e, a)] ?? []).filter((id) => a.candidates.includes(id) && aimLives(s, item, id));
  }
}

/** The engine's answer to "you may create a token": yes, but not for ever (Flourishing Defenses with Blowfly Infestation has no end of its own). */
function tokenAgain(s: GameState, item: StackItem): boolean {
  const src = s.objects[item.source];
  if (!src) return true;
  const n = src.mayRuns?.turn === s.turn ? src.mayRuns.n + 1 : 1;
  src.mayRuns = { turn: s.turn, n };
  return n <= 25;
}

function runEffects(s: GameState, item: StackItem, start = 0): void {
  const me = player(s, item.controller);
  const tgt = item.target;
  const tObj = tgt && tgt.t === 'object' ? (s.objects[tgt.id] ?? null) : null;
  const tPlayer = tgt && tgt.t === 'player' ? player(s, tgt.id) : null;
  if (start === 0 && item.ok === undefined) {
    if (item.ability.pay) {
      // "You may pay {1} and discard a card": not with an empty hand.
      if (item.ability.effects[0]?.k === 'rummage' && !me.hand.length) return;
      // "You may pay": the controller decides (the engine pays when it can).
      if (!findPayment(s, me.id, item.ability.pay)) return;
      askMay(s, me.id, item.sourceName, 'payTrigger', true, { xCost: item.ability.pay, resume: { item: { ...item, ability: { ...item.ability, pay: undefined } }, next: 0 } });
      return;
    }
    log(s, `${item.sourceName} resolves`);
    if (item.gift && item.giftTo !== undefined && !player(s, item.giftTo).eliminated) draw(s, player(s, item.giftTo));
  }

  const effects = item.ability.effects as Effect[];
  for (let i = start; i < effects.length; i++) {
    const raw = effects[i] as Effect;
    newEvent(s);
    // Esix: what the tokens are is chosen before the rest of the effect happens.
    const waits = s.upToAsks.find((a) => a.goal === 'esix' && !a.resume);
    if (waits) {
      waits.resume = { item, next: i };
      return;
    }
    if (raw.onlyFromExile && !item.fromExile) continue;
    if (raw.onlyFromHand && !item.fromHand) continue;
    if (raw.may && item.ok !== i) {
      if (raw.once && s.objects[item.source]?.trigTurn === s.turn) return;
      const who = raw.may === 'target' ? tPlayer : me;
      if (raw.k === 'countersSelfX' && !item.x) continue;
      if (who && !who.eliminated && mayMatters(s, item, raw, who)) {
        askMay(s, who.id, item.sourceName, 'mayDo', raw.k === 'token' && item.ability.effects[0] === raw ? tokenAgain(s, item) : raw.k === 'sacHostDraw' ? worthTrading(s, item, who) : raw.k === 'drawPerCounter' ? ((n) => who.life - n >= 10 && who.library.length > n + 5)(totalCounters(obj(s, item.source))) : raw.k === 'graft' ? graftGood(s, item, who) : raw.k === 'witsDraw' ? (item.lki?.power ?? (selfOnField(s, item) ? creatureStats(s, obj(s, item.source))[0] : 0)) > 0 : raw.k !== 'payLifeDraw' || (who.life - (item.x ?? 0) >= 10 && who.library.length > (item.x ?? 0) + 5), { ...(raw.may === 'all' ? { skipAll: true } : {}), resume: { item, next: i } });
        return;
      }
      if (raw.may === 'all') return;
      continue;
    }
    const rest = { resume: { item, next: i + 1 } };
    const e = scaleX(s, item.controller, raw, item.x);
    switch (e.k) {
      case 'rule':
        runRule(s, me, item, e);
        break;
      case 'modeTarget': {
        // The next mode runs on its own target; with that target gone, its effects are skipped.
        if (item.castTarget === undefined) item.castTarget = item.target ?? null;
        const ex = e.pick >= 0 ? item.ability.extraTargets?.[e.pick] : undefined;
        const id = e.pick >= 0 ? item.picks?.[e.pick] : undefined;
        const t: Target | null = e.pick < 0 ? item.castTarget : id !== undefined ? toTarget(id) : null;
        const sp = e.pick < 0 ? item.ability.target : ex?.target;
        const ok = !!t && !!sp && (t.t !== 'object' || sameObject(s, item, t.id)) && enumTargets(s, sp, me.id, item.source, false, e.pick < 0 ? item.ability.targetFilter : ex?.targetFilter).some((x) => sameTarget(x, t));
        item.target = ok ? t : null;
        runAbility(s, item, i + 1 + (ok ? 0 : e.n));
        return;
      }
      case 'damage': {
        let dn = e.n;
        if (e.subjectPower) {
          const sj = item.subject !== undefined ? s.objects[item.subject] : undefined;
          dn = sj ? Math.max(0, creatureStats(s, sj)[0]) : 0;
        }
        if (tPlayer) damagePlayer(s, tPlayer.id, dn, me.id, item.source);
        else if (tObj && hurtObject(s, tObj, dn, item.source, me.id)) item.hurt = true;
        break;
      }
      case 'rummage': {
        if (me.hand.length) askDiscard(s, me, 1, { draw: e.n, optional: !e.must, ...(e.mill ? { mill: e.mill } : {}) });
        break;
      }
      case 'attach': {
        const src = selfOnField(s, item);
        if (src && tObj && isCreature(tObj) && player(s, tObj.owner).battlefield.includes(tObj.id)) {
          src.attachedTo = tObj.id;
        }
        break;
      }
      case 'grabEquipment': {
        const src = selfOnField(s, item);
        if (!src || !isCreature(src)) break;
        const best = equipmentFor(s, me, src).map((g) => g.id);
        const gear = s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield).filter((id) => isEquipment(obj(s, id).def) && obj(s, id).attachedTo !== src.id && (obj(s, id).owner === me.id || !shielded(obj(s, id), me.id)));
        const order = [...best, ...gear.filter((id) => !best.includes(id))];
        if (!order.length) break;
        askCards(s, me.id, item.sourceName, 'grab', order, best.slice(0, e.all ? best.length : 1), e.all ? order.length : 1, { source: src.id, ...rest });
        return;
      }
      case 'attachTargetToSelf': {
        const src = selfOnField(s, item);
        if (!src || !isCreature(src) || !tObj || !me.battlefield.includes(tObj.id) || !isEquipment(tObj.def)) break;
        tObj.attachedTo = src.id;
        log(s, `attaches ${tObj.def.name} to ${src.def.name}`);
        break;
      }
      case 'attachBestTo': {
        const host = e.self ? selfOnField(s, item) : tObj;
        if (!host || !onBattlefield(s, host) || !isCreature(host)) break;
        const best = equipmentFor(s, me, host).map((g) => g.id);
        const gear = [...best, ...me.battlefield.filter((id) => isEquipment(obj(s, id).def) && obj(s, id).attachedTo !== host.id && !best.includes(id))];
        if (!gear.length) break;
        askCards(s, me.id, item.sourceName, 'attachTo', gear, best.slice(0, 1), 1, { source: host.id, ...rest });
        return;
      }
      case 'attachToSubject': {
        const src = selfOnField(s, item);
        const subj = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (src && subj && onBattlefield(s, subj) && isCreature(subj) && subj.owner === me.id) src.attachedTo = subj.id;
        break;
      }
      case 'shuriken': {
        const src = selfOnField(s, item);
        const host = src?.attachedTo !== undefined ? s.objects[src.attachedTo] : undefined;
        const atk = host && s.combat?.attackers.find((a) => a.id === host.id);
        if (!host || !atk) break;
        const victims = player(s, atk.target)
          .battlefield.map((id) => obj(s, id))
          .filter((c) => isCreature(c) && !shielded(c, me.id))
          .sort((a, b) => Number(!wardOk(s, a, me.id)) - Number(!wardOk(s, b, me.id)) || Number(a.tapped) - Number(b.tapped) || creatureStats(s, b)[0] - creatureStats(s, a)[0] || a.id - b.id).map((c) => c.id);
        if (!victims.length) break;
        askCards(s, me.id, item.sourceName, 'shuriken', victims, victims.slice(0, 1), 1, { exact: true, source: host.id, ...rest });
        return;
      }
      case 'topLandIn': {
        const top = me.library[me.library.length - 1];
        if (top !== undefined && obj(s, top).def.type === 'land') {
          move(s, top, 'library', 'battlefield');
          obj(s, top).tapped = true;
        }
        break;
      }
      case 'damageDefender': {
        const atk = s.combat?.attackers.find((a) => a.id === item.source);
        if (atk) damagePlayer(s, atk.target, e.n, me.id, item.source);
        break;
      }
      case 'zackPass': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        if (item.x) addCounters(s, tObj, item.x);
        const gear = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (gear && me.battlefield.includes(gear.id)) gear.attachedTo = tObj.id;
        break;
      }
      case 'destroyTappedPerOpp': {
        if (item.picks) {
          // The targets chosen on casting (still tapped creatures).
          const doomed = item.picks.map((id) => obj(s, id)).filter((c) => onBattlefield(s, c) && isCreature(c) && c.tapped && !savedFromDestroy(c));
          destroyCreatures(s, doomed);
          break;
        }
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id) continue;
          const best = q.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c) && c.tapped && !shielded(c, me.id) && !hasKeyword(c, 'indestructible'))
            .sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id)[0];
          if (best) destroyCreatures(s, [best]);
        }
        break;
      }
      case 'destroyOppArtifacts': {
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id) continue;
          for (const id of q.battlefield.slice()) if (isArtifact(obj(s, id).def) && !hasKeyword(obj(s, id), 'indestructible')) move(s, id, 'battlefield', 'graveyard');
        }
        break;
      }
      case 'indestructibleAll': {
        for (const id of me.battlefield) if (!e.filter || matches(s, obj(s, id), e.filter)) obj(s, id).tempKeywords = [...obj(s, id).tempKeywords, ...(e.keywords ?? ['indestructible' as const])];
        break;
      }
      case 'preventDamageToYou':
        me.preventDamageTurn = s.turn;
        break;
      case 'meteorDestroy': {
        const foes = s.players.filter((q) => !q.eliminated && q.id !== me.id);
        let last: PendingUpTo | undefined;
        for (const q of foes) {
          const perms = q.battlefield.map((id) => obj(s, id)).filter((c) => isArtifact(c.def) || c.def.type === 'land');
          if (!perms.length) continue;
          const worth = (c: GameObject) => (hasKeyword(c, 'indestructible') ? -100 : 0) + (isArtifact(c.def) ? 10 + manaValue(c.def.cost) : c.def.basic ? 0 : 1);
          const order = [...perms].sort((a, b) => worth(b) - worth(a) || a.id - b.id).map((c) => c.id);
          askCards(s, me.id, item.sourceName, 'meteor', order, order.slice(0, 1), 1, { exact: true });
          last = s.upToAsks[s.upToAsks.length - 1];
        }
        if (!last) break;
        last.resume = rest.resume;
        return;
      }
      case 'decimate': {
        // The targets chosen on casting; without them (an old replay), the engine's picks.
        const chosen = new Set<number>(item.picks ?? []);
        if (!item.picks) {
          for (const kind of ['artifact', 'creature', 'enchantment', 'land'] as const) {
            const pick = decimatePick(s, me.id, kind, chosen);
            if (pick) chosen.add(pick.id);
          }
        }
        for (const id of chosen) {
          const o = obj(s, id);
          if (onBattlefield(s, o) && !savedFromDestroy(o)) move(s, id, 'battlefield', 'graveyard');
        }
        break;
      }
      case 'tapTarget':
        if (tObj && onBattlefield(s, tObj)) tObj.tapped = true;
        break;
      case 'reattachGear': {
        // Asked while the creature card is still in the graveyard.
        if (!tObj || (!item.aiming && (!onBattlefield(s, tObj) || !isCreature(tObj)))) break;
        const gear = me.graveyard
          .map((id) => obj(s, id))
          .filter((c) => isEquipment(c.def) || (c.def.attach === 'creature' || c.def.attach === 'ownCreature'))
          .sort((a, b) => (b.def.grants?.power ?? 0) + (b.def.grants?.toughness ?? 0) - (a.def.grants?.power ?? 0) - (a.def.grants?.toughness ?? 0) || a.id - b.id)
          .map((c) => c.id);
        if (!gear.length) break;
        askCards(s, me.id, item.sourceName, 'reattach', gear, gear.slice(0, e.n), e.n, { source: tObj.id, ...rest });
        return;
      }
      case 'pumpAlso': {
        const more = battlefieldCreatures(s).filter((c) => c.id !== tObj?.id && (!e.own || c.owner === me.id) && !shielded(c, me.id) && (!e.filter || matches(s, c, e.filter))).sort((a, b) => Number(b.owner === me.id) - Number(a.owner === me.id) || creatureValue(s, b) - creatureValue(s, a) || a.id - b.id).map((c) => c.id);
        if (!more.length) break;
        askCards(s, me.id, item.sourceName, 'pumpPick', more, more.filter((id) => obj(s, id).owner === me.id).slice(0, 1), 1, { pump: { power: e.power, toughness: e.toughness, ...(e.keywords ? { keywords: e.keywords } : {}) }, ...rest });
        return;
      }
      case 'triadMana': {
        if (!tPlayer || tPlayer.eliminated) break;
        askName(s, tPlayer.id, item.sourceName, 'triadColor', COLORS.map((c) => COLOR_NAMES[c]), COLORS.indexOf(neededColor(s, tPlayer)), rest);
        return;
      }
      case 'tokenOf': {
        const printed = { ...e.def, id: `token:${e.def.name}` };
        const tok = newObject(s, printed, me.id, true);
        tok.spellCopy = true;
        if (item.kicked) tok.kicked = true;
        if (printed.xCounters && item.x) tok.bonusCounters = Number(printed.xCounters) * item.x;
        if (item.x) tok.xPaid = item.x;
        place(s, tok.id, 'battlefield', 'stack');
        if (onBattlefield(s, tok) && item.x) squadTriggers(s, tok, item.x);
        if (onBattlefield(s, tok)) {
          if (printed.attach && tgt?.t === 'object') tok.attachedTo = tgt.id;
          if (printed.enchantOpponent && tgt?.t === 'player') tok.enchantedPlayer = tgt.id;
          if (printed.entersCharge === 'x' && item.x) addCharge(s, tok, item.x);
        }
        log(s, `creates a copy of ${printed.name}`);
        break;
      }
      case 'troi': {
        const q = player(s, s.active);
        if (q.id === me.id || q.eliminated) break;
        const cards = q.hand.map((id) => obj(s, id)).filter((c) => freeCastable(s, q, c)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id);
        if (!cards.length) {
          draw(s, me);
          break;
        }
        // The engine casts a spell worth more than the copy and the card it gives away.
        const best = cards.filter((c) => manaValue(c.def.cost) >= 5).slice(0, 1).map((c) => c.id);
        s.upToAsks.push({ player: q.id, sourceName: item.sourceName, what: 'cards', goal: 'freePick', caster: me.id, candidates: cards.map((c) => c.id), best, max: 1, n: 0, chosen: [], ...rest });
        return;
      }
      case 'phaseOutAll': {
        const mine = me.battlefield.filter((id) => (e.creatures ? isCreature(obj(s, id)) && id !== item.source && !shielded(obj(s, id), me.id) : obj(s, id).def.type !== 'land'));
        if (!mine.length) break;
        // Guardian of Faith saves creatures from an opponent's spell; without one they are better off staying.
        askCards(s, me.id, item.sourceName, 'phaseOut', mine, e.creatures && !s.stack.some((it) => it.controller !== me.id) ? [] : mine, mine.length, rest);
        return;
      }
      case 'untapAll': {
        for (const id of me.battlefield) if (isCreature(obj(s, id))) untap(s, obj(s, id));
        break;
      }
      case 'extraCombatIfFirst':
        if (s.active === me.id && s.combatsThisTurn === 1) s.extraCombats += 1;
        break;
      case 'countersUpTo': {
        const all = me.battlefield
          .map((id) => obj(s, id))
          .filter((c) => isCreature(c) && subs(c).includes(e.subtype))
          .sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        if (askUpTo(s, me, all, e.count, e.n, item.sourceName, { item, next: i + 1 })) return;
        for (const c of all) addCounters(s, c, e.n);
        break;
      }
      case 'caitSith': {
        const id = me.library.pop();
        if (id === undefined) break;
        me.exile.push(id);
        exiledCards(s, me);
        obj(s, id).impulse = { until: s.turn };
        if (tObj && me.battlefield.includes(tObj.id)) tObj.modPower += manaValue(obj(s, id).def.cost);
        break;
      }
      case 'burnBest':
      case 'noBlockBest': {
        // "Up to N target creatures": the controller chooses any targetable creatures; the engine's pick is the best opposing ones.
        const targetable = battlefieldCreatures(s).filter((c) => !shielded(c, me.id));
        const foes = targetable.filter((c) => c.owner !== me.id && (e.k === 'burnBest' || !c.tapped));
        if (e.k === 'burnBest') {
          const kills = (c: GameObject) => creatureStats(s, c)[1] - c.damage <= e.n && !hasKeyword(c, 'indestructible');
          foes.sort((a, b) => Number(kills(b)) - Number(kills(a)) || creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        } else foes.sort((a, b) => creatureStats(s, b)[0] - creatureStats(s, a)[0] || a.id - b.id);
        const best = foes.slice(0, e.count);
        if (!targetable.length) break;
        const rest = targetable.filter((c) => !foes.includes(c)).sort((a, b) => a.owner - b.owner || a.id - b.id);
        s.upToAsks.push({
          player: me.id, sourceName: item.sourceName, what: e.k === 'burnBest' ? 'damage' : 'noBlock', best: best.map((c) => c.id),
          candidates: [...foes, ...rest].map((c) => c.id), max: e.count, n: e.k === 'burnBest' ? e.n : 0, chosen: [], resume: { item, next: i + 1 },
        });
        return;
      }
      case 'kujataFire':
        if (me.hand.length) askDiscard(s, me, 1, { draw: 2, burnMv: true });
        else for (let i = 0; i < 2; i++) draw(s, me);
        break;
      case 'damageOtherOpps': {
        const src = s.objects[item.subject ?? item.source];
        if (!src || !player(s, src.owner).battlefield.includes(src.id) || creatureStats(s, src)[0] < e.ifSourcePower) break;
        for (const q of s.players) if (!q.eliminated && q.id !== me.id && q.id !== tPlayer?.id) damagePlayer(s, q.id, item.x ?? 0, me.id, src.id);
        break;
      }
      case 'stealHeld': {
        const src = selfOnField(s, item);
        if (src && tObj && tObj.owner !== me.id) gainControl(s, tObj, me.id, src.id);
        break;
      }
      case 'stealArtifacts': {
        if (!tPlayer) break;
        for (const id of [...tPlayer.battlefield]) if (isArtifact(obj(s, id).def)) gainControl(s, obj(s, id), me.id);
        break;
      }
      case 'winGame': {
        if (e.ifArtifacts !== undefined && me.battlefield.filter((id) => isArtifact(obj(s, id).def)).length < e.ifArtifacts) break;
        log(s, `P${me.id} wins with ${item.sourceName}`);
        for (const q of s.players) if (!q.eliminated && q.id !== me.id) eliminate(s, q);
        break;
      }
      case 'aerith': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        move(s, tObj.id, 'graveyard', (item.x ?? me.lifeGainedThisTurn) >= 7 ? 'battlefield' : 'hand');
        break;
      }
      case 'sephiroth': {
        if (tObj && player(s, tObj.owner).battlefield.includes(tObj.id) && isCreature(tObj)) tObj.cell = (tObj.cell ?? 0) + 1;
        recomputeGrants(s);
        for (const id of me.battlefield) {
          const c = obj(s, id);
          if (isCreature(c) && matches(s, c, { modified: true })) setTmpBase(s, c, [7, 5]);
        }
        break;
      }
      case 'furiousRise': {
        for (const id of me.exile) {
          const c = obj(s, id);
          if (c.impulse?.from === item.source) c.impulse = undefined;
        }
        const id = me.library.pop();
        if (id === undefined) break;
        me.exile.push(id);
        exiledCards(s, me);
        obj(s, id).impulse = { until: Number.MAX_SAFE_INTEGER, from: item.source };
        break;
      }
      case 'countersSelf': {
        const src = selfOnField(s, item);
        if (src) addCounters(s, src, e.n);
        break;
      }
      case 'lose': {
        const drop = (id: number) => (e.dealt ? damagePlayer(s, id, e.n, me.id, item.source) : loseLife(s, id, e.n));
        if (e.who === 'you') drop(me.id);
        else if (e.who === 'target' && tPlayer) drop(tPlayer.id);
        else if (e.who === 'eachOpp') {
          for (const q of s.players) if (q.id !== me.id) drop(q.id);
        }
        break;
      }
      case 'gain':
        if (e.who !== 'target') gainLife(s, me.id, e.n);
        else if (tPlayer) gainLife(s, tPlayer.id, e.n);
        break;
      case 'gainStat': {
        if (!tObj) break;
        if (e.of === 'toughness') recomputeGrants(s);
        gainLife(s, me.id, e.of === 'mv' ? manaValue(tObj.def.cost) : Math.max(0, creatureStats(s, tObj)[1]));
        break;
      }
      case 'gainColors': {
        const sp = item.spell !== undefined ? s.objects[item.spell] : undefined;
        if (sp) gainLife(s, me.id, colorsOf(sp.def).length);
        break;
      }
      case 'lifeFromLibrary': {
        // The life total becomes that number by gaining or losing the difference (119.5).
        const d = me.library.length - me.life;
        if (d > 0) gainLife(s, me.id, d);
        else if (d < 0) loseLife(s, me.id, -d);
        break;
      }
      case 'countersAllX':
        for (const c of battlefieldCreatures(s)) if (c.owner === me.id && (e.named === undefined || c.def.name === e.named)) addCounters(s, c, item.x ?? 0, me.id);
        break;
      case 'distribute': {
        for (const [id, n, moves] of item.divided ?? []) {
          const c = s.objects[id];
          if (c && (c.moves ?? 0) === moves && onBattlefield(s, c) && !shielded(c, me.id) && !protectedFrom(c, s.objects[item.source], s)) addCounters(s, c, n, me.id);
        }
        break;
      }
      case 'junk': {
        const def: CardDef = { id: 'token:Junk', name: 'Junk', type: 'artifact', typeLine: 'Token Artifact — Junk', cost: { generic: 0 }, power: 0, toughness: 0, activated: [{ tap: true, sacrifice: true, sorcery: true, effects: [{ k: 'impulse', n: 1, until: 'turn' }] }] };
        place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
        log(s, 'creates a Junk token');
        break;
      }
      case 'cutpurse':
        me.cutpurse = { turn: s.turn, n: (me.cutpurse?.turn === s.turn ? me.cutpurse.n : 0) + 1 };
        break;
      case 'duplication':
        me.duplications = { turn: s.turn, ids: [...(me.duplications?.turn === s.turn ? me.duplications.ids : []), item.source] };
        break;
      case 'witsDraw': {
        const src = item.lki ? null : selfOnField(s, item);
        const n = item.lki?.power ?? (src ? Math.max(0, creatureStats(s, src)[0]) : 0);
        for (let k = 0; k < n; k++) draw(s, me);
        askDiscard(s, me, Math.min(2, me.hand.length));
        break;
      }
      case 'coilingOracle': {
        const top = me.library[me.library.length - 1];
        if (top === undefined) break;
        const land = obj(s, top).def.type === 'land';
        log(s, `reveals ${obj(s, top).def.name}`);
        move(s, top, 'library', land ? 'battlefield' : 'hand');
        break;
      }
      case 'slither':
        if (!tObj || !onBattlefield(s, tObj)) break;
        tObj.tempKeywords = [...tObj.tempKeywords, 'unblockable'];
        if (subs(tObj).includes(e.subtype)) {
          tObj.modPower += e.n;
          tObj.modToughness += e.n;
        }
        break;
      case 'graft': {
        const src = selfOnField(s, item);
        const onto = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!src || src.counters <= 0 || !onto || !sameObject(s, item, onto.id) || !onBattlefield(s, onto) || !isCreature(onto)) break;
        src.counters--;
        addCounters(s, onto, 1, me.id);
        log(s, `moves a +1/+1 counter from ${src.def.name} onto ${onto.def.name}`);
        break;
      }
      case 'primalEmpathy': {
        const all = battlefieldCreatures(s);
        const mine = all.filter((c) => c.owner === me.id);
        if (!mine.length) break;
        const power = (c: GameObject) => creatureStats(s, c)[0];
        const top = Math.max(...all.map(power));
        if (mine.some((c) => power(c) === top)) {
          draw(s, me);
          break;
        }
        const order = mine.sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id).map((c) => c.id);
        askCards(s, me.id, item.sourceName, 'empathy', order, order.slice(0, 1), 1, { exact: true, ...rest });
        return;
      }
      case 'terastodon': {
        const hit = livePicks(s, item);
        const makers: number[] = [];
        for (const o of hit) {
          const { owner } = o;
          if (!onBattlefield(s, o) || savedFromDestroy(o)) continue;
          const { isToken, id } = o;
          const home = o.realOwner ?? owner;
          move(s, id, 'battlefield', 'graveyard');
          // Put into another zone instead: no Elephant for it.
          if (isToken || player(s, home).graveyard.includes(id)) makers.push(owner);
        }
        for (const q of makers) if (!player(s, q).eliminated) place(s, newObject(s, { id: 'token:Elephant', name: 'Elephant', type: 'creature', typeLine: 'Token Creature — Elephant', cost: { generic: 0 }, power: 3, toughness: 3, colors: ['G'] }, q, true).id, 'battlefield', 'stack');
        log(s, `destroys ${makers.length} permanent${makers.length === 1 ? '' : 's'} (${item.sourceName})`);
        break;
      }
      case 'copySubject': {
        const now = item.subject !== undefined ? s.objects[item.subject] : undefined;
        const was = item.lki ?? (now && onBattlefield(s, now) ? { def: copiable(now), owner: now.owner } : undefined);
        const maker = e.mine ? me.id : was?.owner;
        if (!was || maker === undefined || player(s, maker).eliminated) break;
        place(s, newObject(s, { ...was.def, id: `token:${was.def.name}` }, maker, true).id, 'battlefield', 'stack');
        log(s, `P${maker} creates a token copy of ${was.def.name}`);
        break;
      }
      case 'copyEachToken': {
        const models = battlefieldCreatures(s).filter((c) => c.owner === me.id && c.isToken).map(copiable);
        for (const d of models) place(s, newObject(s, { ...d, id: d.id.startsWith('token:') ? d.id : `token:${d.name}` }, me.id, true).id, 'battlefield', 'stack');
        log(s, `copies ${models.length} creature token${models.length === 1 ? '' : 's'}`);
        break;
      }
      case 'zombieCopy': {
        let from: GameObject | undefined;
        if (e.of === 'self') from = s.objects[item.source];
        else if (tObj && me.graveyard.includes(tObj.id)) {
          from = tObj;
          move(s, tObj.id, 'graveyard', 'exile');
        }
        if (!from) break;
        const d = from.def;
        // Eternalize (702.129a): a Zombie too, without a mana cost. Lazotep Quarry: a Zombie instead of its other creature types.
        const types = e.of === 'self' ? [...new Set([...subtypesOf(d), 'Zombie'])] : ['Zombie'];
        const def: CardDef = { ...applyCopyMods(d, { pt: [4, 4] }), id: `token:${d.name}`, colors: ['B'], typeLine: `${(d.typeLine ?? 'Creature').split('—')[0]?.trim()} — ${types.join(' ')}`, ...(e.of === 'self' ? { cost: { generic: 0 } } : {}) };
        place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
        log(s, `creates a 4/4 black Zombie copy of ${d.name}`);
        break;
      }
      case 'ghalta': {
        const others = (s.combat?.attackers ?? []).filter((a) => a.id !== item.source && onBattlefield(s, obj(s, a.id)));
        if (e.mode === 1) {
          const def: CardDef = { id: 'token:Vampire', name: 'Vampire', type: 'creature', typeLine: 'Token Creature — Vampire', cost: { generic: 0 }, power: 1, toughness: 1, colors: ['W'], keywords: ['lifelink'] };
          for (const _ of others) place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
          log(s, `creates ${others.length} Vampire token${others.length === 1 ? '' : 's'}`);
          break;
        }
        const x = Math.max(0, ...others.map((a) => creatureStats(s, obj(s, a.id))[0]));
        const to = s.players.filter((q) => !q.eliminated && q.id !== me.id).flatMap((q): { target: number; pw?: number }[] => [{ target: q.id }, ...attackablePlaneswalkers(s, q).map((pw) => ({ target: q.id, pw }))]);
        if (!to.length) break;
        const weakest = to.reduce((b, y, k) => (y.pw === undefined && player(s, y.target).life < player(s, (to[b] as { target: number }).target).life ? k : b), 0);
        if (to.length === 1 || !s.combat) {
          attackingDinosaur(s, me, x, to[0] as { target: number });
          break;
        }
        askName(s, me.id, item.sourceName, 'dinoAttack', to.map((y) => (y.pw !== undefined ? obj(s, y.pw).def.name : `player ${y.target + 1}`)), weakest, { n: x, attack: { id: item.source, to }, ...rest });
        return;
      }
      case 'lendMana':
        for (const c of battlefieldCreatures(s)) if (c.owner === me.id) c.manaUntil = me.id;
        break;
      case 'hideout': {
        const src = selfOnField(s, item);
        if (!src || src.owner !== me.id) break;
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, src);
        move(s, src.id, 'battlefield', 'graveyard');
        log(s, `sacrifices ${src.def.name}`);
        // "When you do" is a triggered ability of its own (603.12).
        s.pending.push({ source: src.id, sourceName: item.sourceName, controller: me.id, ability: { effects: [{ k: 'ramp', n: 1, tapped: true, basic: true, types: e.types }, { k: 'gain', n: 1 }] } });
        break;
      }
      case 'finale': {
        // "Library and/or graveyard": say where you search before you see the library.
        if (me.library.length) {
          const worth = (ids: number[]) => Math.max(0, ...finaleCards(s, ids, item.x ?? 0).map((c) => cardWorth(c) + creatureValue(s, c)));
          const gy = worth(me.graveyard);
          askName(s, me.id, item.sourceName, 'finaleZone', ['Library and graveyard', 'Graveyard only'], gy > 0 && gy >= worth(me.library) ? 1 : 0, { ...rest });
          return;
        }
        if (askFinale(s, me, item, i + 1, false)) return;
        break;
      }
      case 'finalePump': {
        const x = item.x ?? 0;
        if (x < e.min) break;
        for (const c of battlefieldCreatures(s)) {
          if (c.owner !== me.id) continue;
          c.modPower += x;
          c.modToughness += x;
          c.tempKeywords = [...c.tempKeywords, 'haste'];
        }
        break;
      }
      case 'drain': {
        // "You gain N life" is gained once; "life equal to the life lost this way" (`lost`) is the total.
        let lost = 0;
        for (const q of s.players) if (q.id !== me.id && !q.eliminated && !q.sealed) {
          loseLife(s, q.id, e.n);
          lost += e.n;
        }
        gainLife(s, me.id, e.lost ? lost : e.n);
        break;
      }
      case 'draw': {
        const who = e.who === 'target' && tPlayer ? tPlayer : e.who === 'targetOwner' ? (tObj ? player(s, tObj.owner) : null) : me;
        if (!who) break;
        for (let i = 0; i < e.n; i++) draw(s, who);
        break;
      }
      case 'destroy': {
        if (tObj && onBattlefield(s, tObj) && !savedFromDestroy(tObj)) {
          move(s, tObj.id, 'battlefield', 'graveyard');
        }
        break;
      }
      case 'exile': {
        if (e.ifArtifacts !== undefined && me.battlefield.filter((id) => isArtifact(obj(s, id).def)).length < e.ifArtifacts) break;
        if (tObj && onBattlefield(s, tObj)) {
          if (e.lifeToController && tObj.def.type === 'creature') {
            gainLife(s, tObj.owner, Math.max(0, creatureStats(s, tObj)[0]));
          }
          move(s, tObj.id, 'battlefield', 'exile');
        }
        break;
      }
      case 'pumpAll': {
        if (e.upTo !== undefined) {
          const cs = battlefieldCreatures(s).filter((c) => (!e.filter || matches(s, c, e.filter)) && !shielded(c, me.id)).map((c) => c.id);
          if (!cs.length) break;
          askCards(s, me.id, item.sourceName, 'pumpPick', cs, cs.filter((id) => obj(s, id).owner === me.id).slice(0, e.upTo), e.upTo, { pump: { power: e.power, toughness: e.toughness, ...(e.keywords ? { keywords: e.keywords } : {}) }, ...rest });
          return;
        }
        for (const c of battlefieldCreatures(s)) {
          if ((c.owner !== me.id && !e.all) || (e.filter && !matches(s, c, e.filter)) || (e.others && c.id === item.source)) continue;
          c.modPower += e.power;
          c.modToughness += e.toughness;
          if (e.keywords) c.tempKeywords = [...c.tempKeywords, ...e.keywords];
        }
        break;
      }
      case 'bite': {
        let mine = battlefieldCreatures(s).filter((c) => c.owner === me.id);
        // The creature chosen as it was cast, if it is still yours; otherwise your strongest.
        const chosen = mine.find((c) => c.id === item.with);
        if (chosen) mine = [chosen];
        else if (item.with !== undefined) break;
        if (!mine.length || !tObj || !onBattlefield(s, tObj)) break;
        const power = Math.max(...mine.map((c) => creatureStats(s, c)[0]));
        const striker = mine.find((c) => creatureStats(s, c)[0] === power) as GameObject;
        if (power <= 0) break;
        // Ram Through: any damage from a deathtouch source is lethal, so the rest is excess (702.2c).
        const room = hasKeyword(striker, 'deathtouch') ? 1 : Math.max(0, creatureStats(s, tObj)[1] - tObj.damage);
        const excess = e.trampleExcess && isCreature(tObj) && hasKeyword(striker, 'trample') && power > room ? power - room : 0;
        const victim = tObj.owner;
        hurtObject(s, tObj, power - excess, striker.id, me.id);
        if (excess) damagePlayer(s, victim, excess, me.id, striker.id);
        break;
      }
      case 'livingWeapon': {
        const src = selfOnField(s, item);
        const def: CardDef = {
          id: 'token:Phyrexian Germ',
          name: 'Phyrexian Germ',
          type: 'creature',
          typeLine: 'Token Creature — Phyrexian Germ',
          cost: { generic: 0 },
          power: 0,
          toughness: 0,
          colors: ['B'],
        };
        const germ = newObject(s, def, me.id, true);
        place(s, germ.id, 'battlefield', 'stack');
        if (src) src.attachedTo = germ.id;
        break;
      }
      case 'crew': {
        const src = selfOnField(s, item);
        if (src) src.crewed = true;
        break;
      }
      case 'sweep': {
        for (const c of battlefieldCreatures(s)) {
          if (!matches(s, c, e.filter) || (e.other && c.id === item.source) || ((e.oppTap || e.opp) && c.owner === me.id)) continue;
          hurtObject(s, c, e.n, item.source, me.id);
          if (e.oppTap) c.tapped = true;
        }
        if (e.opponents) for (const q of s.players) if (q.id !== me.id) damagePlayer(s, q.id, e.n, me.id, item.source);
        if (e.walkers) for (const q of s.players) for (const id of q.battlefield) if (obj(s, id).def.type === 'planeswalker' && !isCreature(obj(s, id))) hurtObject(s, obj(s, id), e.n, item.source, me.id);
        break;
      }
      case 'destroyAll': {
        const doomed = battlefieldCreatures(s).filter((c) => matches(s, c, e.filter, s.objects[item.source]) && !savedFromDestroy(c));
        destroyCreatures(s, doomed);
        if (e.countersSelf) {
          const src = selfOnField(s, item);
          if (src) addCounters(s, src, doomed.length);
        }
        if (e.gainEach) gainLife(s, me.id, e.gainEach * doomed.length);
        break;
      }
      case 'sacrifice': {
        let sacrificed = 0;
        for (const q of s.players) {
          if (q.eliminated || (e.who === 'eachOpp' && q.id === me.id) || (e.who === 'target' && q.id !== tPlayer?.id)) continue;
          if (e.lostLife && q.lostTurn?.turn !== s.turn) continue;
          // A real choice (more creatures than must go, "of their choice"): the player picks.
          const n = e.n ?? 1;
          // "With the greatest power": only among the creatures tied for it.
          if (sacrificeOrder(s, q, e.nontoken, e.greatest).length > n) {
            s.sacrifices.push({ player: q.id, n, ...(e.greatest ? { greatest: true } : {}), ...(e.zombies ? { zombiesFor: me.id } : {}), ...(e.nontoken ? { nontoken: true } : {}) });
            continue;
          }
          for (let i = 0; i < n; i++) {
            const mine = q.battlefield.map((id) => obj(s, id)).filter((c) => c.def.type === 'creature' && !(e.nontoken && c.isToken));
            if (!mine.length) break;
            // Sacrifice the creature the player values least (tokens first), or the strongest when "greatest power".
            if (e.greatest) mine.sort((a, b) => creatureStats(s, b)[0] - creatureStats(s, a)[0] || a.id - b.id);
            else mine.sort((a, b) => creatureValue(s, a) - creatureValue(s, b));
            move(s, (mine[0] as GameObject).id, 'battlefield', 'graveyard');
            sacrificed++;
          }
        }
        if (e.zombies) for (let i = 0; i < sacrificed; i++) zombieToken(s, me.id);
        break;
      }
      case 'monarch': {
        setMonarch(s, me.id);
        break;
      }
      case 'investigate': {
        const who = e.who === 'targetOwner' && tObj ? tObj.owner : me.id;
        for (let i = 0; i < e.n; i++) {
          const def: CardDef = {
            id: 'token:Clue',
            name: 'Clue',
            type: 'artifact',
            typeLine: 'Token Artifact — Clue',
            cost: { generic: 0 },
            power: 0,
            toughness: 0,
            activated: [{ tap: false, mana: { generic: 2 }, sacrifice: true, effects: [{ k: 'draw', n: 1 }] }],
          };
          place(s, newObject(s, def, who, true).id, 'battlefield', 'stack');
        }
        break;
      }
      case 'discard': {
        if (e.who === 'eachOpp') {
          for (const q of s.players) if (q.id !== me.id && !q.eliminated) askDiscard(s, q, Math.min(e.n, q.hand.length));
          break;
        }
        const who = e.who === 'target' && tPlayer ? tPlayer : me;
        askDiscard(s, who, Math.min(e.n, who.hand.length));
        break;
      }
      case 'oppDraw': {
        for (const q of s.players) if (q.id !== me.id && !q.eliminated) for (let i = 0; i < e.n; i++) draw(s, q);
        break;
      }
      case 'mill': {
        millCards(s, me, e.n);
        break;
      }
      case 'exileGraveyard': {
        if (tPlayer) exileGraveyardOf(s, tPlayer);
        break;
      }
      case 'exileOppGraveyards': {
        if (!e.target) {
          for (const q of s.players) if (q.id !== me.id && !q.eliminated) for (const id of [...q.graveyard]) move(s, id, 'graveyard', 'exile');
          log(s, "exiles each opponent's graveyard");
          break;
        }
        const open = enumTargets(s, 'player', me.id, item.source, false).flatMap((t) => (t.t === 'player' ? [t.id] : []));
        const seats = [...s.players.filter((q) => q.id !== me.id), me].filter((q) => open.includes(q.id)).map((q) => -(q.id + 1));
        if (!seats.length) break;
        askCards(s, me.id, item.sourceName, 'gyExile', seats, seats.filter((x) => x !== -(me.id + 1) && player(s, -x - 1).graveyard.length > 0), seats.length, rest);
        return;
      }
      case 'exileCard': {
        if (tObj && player(s, tObj.owner).graveyard.includes(tObj.id)) move(s, tObj.id, 'graveyard', 'exile');
        break;
      }
      case 'sacColored': {
        const dying: GameObject[] = [];
        for (const q of s.players) {
          if (q.eliminated) continue;
          for (const id of [...q.battlefield]) {
            const o = obj(s, id);
            if (colorsNow(o).length === 0) continue;
            if (o.def.type === 'creature') dying.push(o);
            else move(s, id, 'battlefield', 'graveyard');
          }
        }
        destroyCreatures(s, dying);
        break;
      }
      case 'bounceAttackers': {
        for (const a of [...(s.combat?.attackers ?? [])]) {
          const o = s.objects[a.id];
          if (o && onBattlefield(s, o)) move(s, o.id, 'battlefield', 'hand');
        }
        break;
      }
      case 'exileAllTypes': {
        for (const q of s.players) {
          if (q.eliminated) continue;
          for (const id of [...q.battlefield]) {
            const o = obj(s, id);
            const d = o.def;
            const hit =
              (e.types.includes('artifact') && isArtifact(d)) ||
              (e.types.includes('enchantment') && (d.type === 'enchantment' || /\bEnchantment\b/.test(d.typeLine ?? ''))) ||
              (e.types.includes('creature') && isCreature(o));
            if (hit) move(s, id, 'battlefield', 'exile');
          }
        }
        break;
      }
      case 'destroyAllTypes': {
        const creatures: GameObject[] = [];
        let destroyed = 0;
        for (const q of s.players) {
          if (q.eliminated) continue;
          for (const id of [...q.battlefield]) {
            const o = obj(s, id);
            const d = o.def;
            const hit =
              (e.nonland && d.type !== 'land') ||
              (e.types.includes('artifact') && isArtifact(d)) ||
              (e.types.includes('enchantment') && (d.type === 'enchantment' || /\bEnchantment\b/.test(d.typeLine ?? ''))) ||
              (e.types.includes('creature') && d.type === 'creature' && isCreature(o));
            if (!hit || savedFromDestroy(o)) continue;
            destroyed++;
            if (d.type === 'creature') creatures.push(o);
            else move(s, id, 'battlefield', 'graveyard');
          }
        }
        destroyCreatures(s, creatures);
        const src = e.selfCounters ? selfOnField(s, item) : undefined;
        if (src && destroyed) addCounters(s, src, destroyed);
        break;
      }
      case 'thirst': {
        for (let i = 0; i < 3; i++) draw(s, me);
        // The player chooses: one artifact card, or any two cards.
        askDiscard(s, me, Math.min(2, me.hand.length), { artifactEnds: true });
        break;
      }
      case 'countersAll': {
        for (const c of battlefieldCreatures(s)) if (c.owner === me.id && matches(s, c, e.filter)) addCounters(s, c, 1);
        break;
      }
      case 'putArtifact': {
        const arts = me.hand.filter((id) => isArtifact(obj(s, id).def)).sort((x, y) => manaValue(obj(s, y).def.cost) - manaValue(obj(s, x).def.cost) || x - y);
        if (!arts.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'toBattlefield', zone: 'hand', best: arts.slice(0, 1), candidates: arts, max: 1, n: 1, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'digArtifact': {
        const looked = me.library.slice(-e.n).reverse();
        const cards = looked.map((id) => obj(s, id)).filter((c) => isArtifact(c.def)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id).map((c) => c.id);
        if (!cards.length) {
          bottomRandom(s, me, looked);
          break;
        }
        askCards(s, me.id, item.sourceName, 'take', cards, cards.slice(0, 1), 1, { looked, ...rest });
        return;
      }
      case 'tapMyr': {
        const src = selfOnField(s, item);
        if (!src) break;
        const myr = me.battlefield.map((id) => obj(s, id)).filter((o) => o.id !== src.id && !o.tapped && subtypesOf(o.def).includes('Myr'));
        if (!myr.length) break;
        const ids = myr.map((o) => o.id);
        askCards(s, me.id, item.sourceName, 'myr', ids, ids, ids.length, { source: src.id, resume: { item, next: i + 1 } });
        return;
      }
      case 'destroyMvDamaged': {
        const creatures: GameObject[] = [];
        for (const q of s.players) {
          if (q.eliminated || !q.damagedBy.includes(item.source)) continue;
          for (const id of [...q.battlefield]) {
            const o = obj(s, id);
            if (o.def.type === 'land' || manaValue(o.def.cost) !== (item.x ?? 0) || savedFromDestroy(o)) continue;
            if (o.def.type === 'creature') creatures.push(o);
            else move(s, id, 'battlefield', 'graveyard');
          }
        }
        destroyCreatures(s, creatures);
        break;
      }
      case 'duplicate': {
        const src = selfOnField(s, item);
        if (!tObj || tObj.isToken || !onBattlefield(s, tObj) || tObj.def.type !== 'creature') break;
        const printed = tObj.baseDef ?? tObj.def;
        const owner = player(s, tObj.owner);
        removeFrom(owner.battlefield, tObj.id);
        place(s, tObj.id, 'exile', 'battlefield');
        if (src && owner.exile.includes(tObj.id)) {
          tObj.imprintedOn = src.id;
          const base = src.baseDef ?? src.def;
          src.baseDef = base;
          // Power and toughness defined by rules text (Soulless One) keep that rule; printed */* would be 0/0.
          const { dynamicPT: _old, ...rest } = base;
          src.def = { ...rest, power: printed.power, toughness: printed.toughness, ...(printed.dynamicPT ? { dynamicPT: printed.dynamicPT } : {}), typeLine: `Artifact Creature — Shapeshifter ${subtypesOf(printed).join(' ')}`.trim() };
        }
        break;
      }
      case 'mayEndCombat': {
        if (!s.combat) break;
        // The engine's pick: end it when creatures are attacking you.
        const atMe = s.active !== me.id && s.combat.attackers.some((x) => x.target === me.id);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'endCombat', source: item.objectId, best: atMe ? [1] : [], candidates: [], max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'reselect': {
        // Only while attackers are being declared (Tuvok flashed in during the declare attackers window).
        const combat = s.combat;
        if (s.step !== 'attackers' || !combat) break;
        const atks = combat.attackers.filter((x) => s.objects[x.id] && onBattlefield(s, obj(s, x.id)) && reselectOptions(s, x).length > 0);
        if (!atks.length) break;
        // The engine's pick: the biggest attackers coming at you.
        const best = atks.filter((x) => x.target === me.id).map((x) => obj(s, x.id)).sort((a, b) => creatureStats(s, b)[0] - creatureStats(s, a)[0] || a.id - b.id).slice(0, e.n).map((c) => c.id);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'reselect', best, candidates: atks.map((x) => x.id), max: e.n, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'redirect': {
        const atk = tObj && s.combat?.attackers.find((a) => a.id === tObj.id);
        if (!atk || s.step !== 'attackers' || !reselectOptions(s, atk).length) break;
        askReselect(s, me, atk, item.sourceName, { item, next: i + 1 });
        return;
      }
      case 'exileSelfFromGy': {
        const src = s.objects[item.source];
        if (!src || !player(s, src.owner).graveyard.includes(src.id)) return;
        move(s, src.id, 'graveyard', 'exile');
        break;
      }
      case 'allowCast': {
        if (tObj && me.graveyard.includes(tObj.id)) tObj.gyCastable = true;
        break;
      }
      case 'topdeck': {
        if (tObj && me.graveyard.includes(tObj.id)) move(s, tObj.id, 'graveyard', 'library');
        break;
      }
      case 'libraryThird': {
        const src = s.objects[item.source];
        if (!src || src.isToken) break;
        const q = player(s, src.owner);
        if (!removeIfIn(q.graveyard, src.id) && !removeIfIn(q.exile, src.id)) break;
        q.library.splice(Math.max(0, q.library.length - 2), 0, src.id);
        break;
      }
      case 'eachLoot': {
        for (const q of s.players) {
          if (q.eliminated) continue;
          draw(s, q);
          if (q.hand.length) askDiscard(s, q, 1);
        }
        break;
      }
      case 'returnSelf': {
        const src = s.objects[item.source];
        if (!src || !player(s, src.owner).graveyard.includes(src.id)) break;
        src.bonusCounters = e.counters;
        if (e.minus) src.bonusMinus = e.minus;
        move(s, src.id, 'graveyard', 'battlefield');
        if (e.tapped) src.tapped = true;
        if (e.attacking && s.combat?.attackers.length) {
          src.tapped = true;
          s.combat.attackers.push({ id: src.id, target: (s.combat.attackers[0] as { target: number }).target });
        }
        break;
      }
      case 'regrowBest': {
        if (!item.gift) break;
        const dead = me.graveyard
          .map((id) => obj(s, id))
          .filter((c) => c.def.type === 'creature')
          .sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id)
          .map((c) => c.id);
        if (!dead.length) break;
        askCards(s, me.id, item.sourceName, 'regrow', dead, dead.slice(0, 1), 1, { exact: true, resume: { item, next: i + 1 } });
        return;
      }
      case 'bontu': {
        const own = me.battlefield.filter((id) => id !== item.source);
        if (!own.length) break;
        const lands = own.map((id) => obj(s, id)).filter((c) => c.def.type === 'land').sort((a, b) => Number(b.tapped) - Number(a.tapped) || a.id - b.id).map((c) => c.id);
        const extra = lands.slice(0, Math.max(0, lands.length - 6));
        askCards(s, me.id, item.sourceName, 'bontu', [...extra, ...own.filter((id) => !extra.includes(id))], extra, own.length, rest);
        return;
      }
      case 'tapAttached': {
        const src = selfOnField(s, item);
        const host = src?.attachedTo !== undefined ? s.objects[src.attachedTo] : undefined;
        if (host) host.tapped = true;
        break;
      }
      case 'wrath': {
        destroyCreatures(s, battlefieldCreatures(s).filter((c) => !savedFromDestroy(c)));
        break;
      }
      case 'ramp': {
        if (e.forTarget && !tObj) break;
        rampLands(s, e.forTarget && tObj ? player(s, item.theirs ?? tObj.owner) : me, e, item.sourceName);
        break;
      }
      case 'treasure': {
        if (e.ifSourcePower !== undefined) {
          const src = s.objects[item.source];
          if (!src || !onBattlefield(s, src) || creatureStats(s, src)[0] < e.ifSourcePower) break;
        }
        for (let i = 0; i < e.n; i++) {
          const def: CardDef = {
            id: 'token:Treasure',
            name: 'Treasure',
            type: 'artifact',
            typeLine: 'Token Artifact — Treasure',
            cost: { generic: 0 },
            power: 0,
            toughness: 0,
            mana: { colors: [], any: true, amount: 1, sacrifice: true },
          };
          place(s, newObject(s, def, e.who === 'targetOwner' ? (item.theirs ?? tPlayer?.id ?? me.id) : me.id, true).id, 'battlefield', 'stack');
        }
        break;
      }
      case 'scry': {
        if (askScry(s, me, e.n, item.sourceName, false, { item, next: i + 1 })) return;
        break;
      }
      case 'regrow': {
        if (tObj && player(s, tObj.owner).graveyard.includes(tObj.id)) {
          if (e.fieldIfGy !== undefined && player(s, tObj.owner).graveyard.length >= e.fieldIfGy) {
            move(s, tObj.id, 'graveyard', 'battlefield');
            break;
          }
          move(s, tObj.id, 'graveyard', 'hand');
          if (e.drawIf && subtypesOf(tObj.def).includes(e.drawIf)) draw(s, me);
        }
        break;
      }
      case 'token': {
        if (e.ifMonarch !== undefined && !!me.monarch !== e.ifMonarch) break;
        const many = e.nX ? (item.x ?? 0) : e.n;
        for (let i = 0; i < many; i++) {
          const def: CardDef = {
            id: `token:${e.name}`,
            name: e.name,
            type: 'creature',
            typeLine: `Token ${e.artifact ? 'Artifact ' : ''}Creature — ${e.name}`,
            cost: { generic: 0 },
            power: e.ptFrom ? countOf(s, me.id, e.ptFrom) : e.ptX ? (item.x ?? 0) : e.power,
            toughness: e.ptFrom ? countOf(s, me.id, e.ptFrom) : e.ptX ? (item.x ?? 0) : e.toughness,
            keywords: e.keywords,
            colors: e.colors ?? [],
            ...(e.legendary ? { legendary: true } : {}),
            ...(e.subtypes ? { typeLine: `Token ${e.artifact ? 'Artifact ' : ''}Creature — ${e.subtypes.join(' ')}` } : {}),
            ...(e.triggers ? { triggers: e.triggers } : {}),
            ...(e.activated ? { activated: e.activated } : {}),
            ...(e.mana ? { mana: e.mana } : {}),
            ...(e.dynamicPT ? { dynamicPT: e.dynamicPT } : {}),
            ...(e.toxic ? { toxic: e.toxic } : {}),
            ...(e.cantBlock ? { cantBlock: true } : {}),
          };
          const t = newObject(s, def, e.forTarget ? (item.theirs ?? tPlayer?.id ?? me.id) : me.id, true);
          place(s, t.id, 'battlefield', 'stack');
          if (e.tapped) t.tapped = true;
          if (e.exileStep && onBattlefield(s, t)) t.exileStep = true;
          if (e.tempKeywords && onBattlefield(s, t)) t.tempKeywords = [...t.tempKeywords, ...e.tempKeywords];
        }
        break;
      }
      case 'pump': {
        if (e.ifHurt && !item.hurt) break;
        const o = e.subject ? (item.subject !== undefined && s.objects[item.subject] && onBattlefield(s, s.objects[item.subject] as GameObject) ? s.objects[item.subject] : undefined) : tObj ?? selfOnField(s, item);
        if (o) {
          o.modPower += e.power;
          o.modToughness += e.toughness;
          if (e.keywords) o.tempKeywords = [...o.tempKeywords, ...e.keywords];
        }
        break;
      }
      case 'counters': {
        const o = tObj ?? selfOnField(s, item);
        if (o) addCounters(s, o, e.n);
        break;
      }
      case 'ward': {
        // The targeting item is still on the stack: its controller chooses to pay or have it countered.
        const it = s.stack.find((x) => x.id === item.x);
        const src = s.objects[item.source];
        if (!it || !src) break;
        const mana = onBattlefield(s, src) ? wardOf(s, src) : (src.def.ward ?? 0);
        const life = src.def.wardLife;
        const food = src.def.wardSac;
        const rot = src.def.wardBlight;
        if (!mana && !life && !food && !rot) break;
        s.upToAsks.push({ player: it.controller, sourceName: item.sourceName, what: 'ward', wardItem: it.id, ...(mana ? { xCost: { generic: mana } } : {}), ...(life ? { wardLife: life } : {}), ...(food ? { wardSac: food } : {}), ...(rot ? { wardBlight: rot } : {}), best: [], candidates: [], max: 1, n: 0, chosen: [] });
        break;
      }
      case 'counter':
        if (tgt?.t === 'item') counterItem(s, tgt.id);
        break;
      case 'reinterpret': {
        const it = tgt?.t === 'item' ? s.stack.find((x) => x.id === tgt.id) : undefined;
        if (!it) break;
        // Its mana value on the stack, with X as chosen; a spell that can't be countered still lets you cast one.
        const face = spellFace(s, it);
        const cap = face ? manaValue(face.cost) + (face.xCost && !face.paidTimes ? (it.x ?? 0) : 0) : 0;
        counterItem(s, it.id);
        const pool = me.hand.map((id) => obj(s, id)).filter((c) => manaValue(c.def.cost) <= cap && freeCastable(s, me, c)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id).map((c) => c.id);
        if (!pool.length) break;
        askCards(s, me.id, item.sourceName, 'freePick', pool, pool.slice(0, 1), 1, rest);
        return;
      }
      case 'spouts': {
        const here = (s.combat?.attackers ?? []).map((a) => s.objects[a.id]).filter((c): c is GameObject => !!c && onBattlefield(s, c) && isCreature(c));
        const ownerOf = (c: GameObject) => c.realOwner ?? c.owner;
        const seats = e.seats ?? s.players.map((_, k) => (s.active + k) % s.players.length).filter((seat) => here.some((c) => ownerOf(c) === seat));
        const top = e.top ?? [];
        const bottom = e.bottom ?? [];
        const seat = seats[0];
        if (seat !== undefined) {
          const mine = here.filter((c) => ownerOf(c) === seat);
          const cards = mine.filter((c) => !c.isToken).sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id).map((c) => c.id);
          // A token stops existing wherever it goes.
          const again: Effect = { k: 'spouts', seats: seats.slice(1), top: [...top, ...mine.filter((c) => c.isToken).map((c) => c.id)], bottom };
          if (!cards.length) {
            runAbility(s, withEffect(item, i, again), i);
            return;
          }
          askCards(s, seat, item.sourceName, 'spoutsTop', cards, cards, cards.length, { looked: cards, resume: { item: withEffect(item, i, again), next: i } });
          return;
        }
        // All at once, after everyone has chosen. The first card chosen for the top ends highest.
        for (const id of [...top].reverse()) if (s.objects[id] && onBattlefield(s, obj(s, id))) move(s, id, 'battlefield', 'library');
        const low = new Map<number, number[]>();
        for (const id of bottom) {
          const c = s.objects[id];
          if (!c || !onBattlefield(s, c)) continue;
          move(s, id, 'battlefield', 'library');
          const q = player(s, c.owner);
          if (!removeIfIn(q.library, id)) continue;
          q.library.unshift(id);
          low.set(q.id, [...(low.get(q.id) ?? []), id]);
        }
        log(s, `${top.length} attacking creature${top.length === 1 ? '' : 's'} on top of a library, ${bottom.length} on the bottom`);
        // Their owner arranges the cards at the bottom (401.4).
        for (const [q, ids] of low) if (ids.length > 1) askCards(s, q, item.sourceName, 'bottomOrder', ids, [], ids.length);
        break;
      }
      case 'poolOne':
        askName(s, me.id, item.sourceName, 'poolColor', COLORS.map((c) => COLOR_NAMES[c]), COLORS.indexOf(bestPoolColor(s, me)), { n: e.n, carry: [1], source: item.source, ...rest });
        return;
      case 'regrowRandom': {
        const pool = me.graveyard.filter((id) => matches(s, obj(s, id), e.filter));
        const id = pool[Math.floor(rand(s) * pool.length)];
        if (id === undefined) break;
        log(s, `returns ${obj(s, id).def.name} to hand at random (${item.sourceName})`);
        move(s, id, 'graveyard', 'hand');
        break;
      }
      case 'sphinxDig': {
        if (!tPlayer || tPlayer.eliminated) break;
        const seen: number[] = [];
        let hit: number | undefined;
        while (tPlayer.library.length && hit === undefined) {
          const id = tPlayer.library.pop() as number;
          place(s, id, 'exile', 'library');
          if (isInstantOrSorcery(obj(s, id).def)) hit = id;
          else seen.push(id);
        }
        if (seen.length || hit !== undefined) exiledCards(s, tPlayer);
        log(s, hit === undefined ? `P${tPlayer.id} exiles their library and finds no instant or sorcery card` : `P${tPlayer.id} exiles cards until ${obj(s, hit).def.name}`);
        shuffleInPlace(seen, () => rand(s));
        for (const id of seen) if (removeIfIn(tPlayer.exile, id)) tPlayer.library.unshift(id);
        if (hit !== undefined && askFreeCast(s, me, hit, item.sourceName, { no: 'bottom' }, rest.resume)) return;
        break;
      }
      case 'castTop': {
        const x = Math.min(item.x ?? 0, me.library.length);
        if (x <= 0) break;
        const fits = (id: number) => obj(s, id).def.type !== 'land' && manaValue(obj(s, id).def.cost) <= (item.x ?? 0) && matches(s, obj(s, id), e.filter);
        if (e.reveal) {
          const seen = me.library.slice(-x).reverse();
          log(s, `reveals ${seen.map((id) => obj(s, id).def.name).join(', ')}`);
          const pool = seen.filter((id) => fits(id) && freeCastable(s, me, obj(s, id))).sort((a, b) => manaValue(obj(s, b).def.cost) - manaValue(obj(s, a).def.cost) || a - b);
          if (!pool.length) {
            bottomRandom(s, me, seen);
            break;
          }
          askCards(s, me.id, item.sourceName, 'invocation', pool, pool.slice(0, 1), 1, { looked: seen, ...rest });
          return;
        }
        const out: number[] = [];
        for (let k = 0; k < x; k++) {
          const id = me.library.pop() as number;
          place(s, id, 'exile', 'library');
          out.push(id);
        }
        exiledCards(s, me);
        log(s, `exiles ${out.map((id) => obj(s, id).def.name).join(', ')}`);
        const ids = out.filter(fits);
        runAbility(s, withEffect(item, i, { k: 'castAmong', ids, n: e.one ? 1 : ids.length, ...(e.rest ? { rest: e.rest } : {}), all: out }), i);
        return;
      }
      case 'etaliExile': {
        const out: number[] = [];
        for (const q of s.players) {
          const id = q.eliminated ? undefined : q.library.pop();
          if (id === undefined) continue;
          place(s, id, 'exile', 'library');
          exiledCards(s, q);
          out.push(id);
        }
        if (!out.length) break;
        log(s, `exiles ${out.map((id) => obj(s, id).def.name).join(', ')}`);
        runAbility(s, withEffect(item, i, { k: 'castAmong', ids: out, n: out.length }), i);
        return;
      }
      case 'encoreDiscard':
        if (me.hand.length) askDiscard(s, me, 1, { draw: 1, encore: item.source });
        else draw(s, me);
        break;
      case 'giveSelf': {
        const src = s.objects[item.source];
        if (!src || !tPlayer || tPlayer.eliminated || !selfOnField(s, item)) break;
        if (src.owner !== tPlayer.id) gainControl(s, src, tPlayer.id);
        log(s, `P${tPlayer.id} gains control of ${src.def.name}`);
        break;
      }
      case 'loreCast': {
        const src = selfOnField(s, item);
        const card = src?.linked?.[0];
        if (!src) break;
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, src);
        log(s, `sacrifices ${src.def.name}`);
        move(s, src.id, 'battlefield', 'graveyard');
        if (card !== undefined && s.objects[card] && player(s, obj(s, card).owner).exile.includes(card) && askFreeCast(s, me, card, item.sourceName, { no: 'exile' }, rest.resume)) return;
        break;
      }
      case 'desire': {
        shuffleInPlace(me.library, () => rand(s));
        const id = me.library[me.library.length - 1];
        impulseExile(s, me, 1, 'turn');
        if (id === undefined) break;
        obj(s, id).impulse = { until: s.turn, free: true, by: me.id };
        log(s, `exiles ${obj(s, id).def.name} and may play it free this turn`);
        break;
      }
      case 'copyForEach': {
        const it = tgt?.t === 'item' ? s.stack.find((x) => x.id === tgt.id) : undefined;
        if (!it) break;
        const ids = otherTargets(s, it).map((t) => (t.t === 'player' ? -(t.id + 1) : (t as { id: number }).id));
        if (ids.length > 1) {
          askCards(s, me.id, item.sourceName, 'radiantOrder', ids, [], ids.length, { carry: [it.id], ...rest });
          return;
        }
        copyAtEach(s, me, it, ids);
        break;
      }
      case 'goadSlip': {
        if (!tObj || !onBattlefield(s, tObj) || !isCreature(tObj)) break;
        const until = nextOwnTurn(s, me.id);
        tObj.slipUntil = until;
        tObj.goaded = { by: me.id, until };
        log(s, `goads ${tObj.def.name}; it can't be blocked until P${me.id}'s next turn`);
        break;
      }
      case 'regrowBlast': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        const n = manaValue(tObj.def.cost);
        move(s, tObj.id, 'graveyard', 'hand');
        log(s, `returns ${tObj.def.name} to hand; ${n} damage to each creature the opponents control`);
        if (n > 0) for (const c of battlefieldCreatures(s)) if (c.owner !== me.id) hurtObject(s, c, n, item.source, me.id);
        break;
      }
      case 'devils': {
        const alive = s.players.filter((q) => !q.eliminated);
        const q = alive[Math.floor(rand(s) * alive.length)];
        if (!q) break;
        const cards = q.graveyard.filter((id) => isInstantOrSorcery(obj(s, id).def)).sort((a, b) => (q.id === me.id ? -1 : 1) * (manaValue(obj(s, a).def.cost) - manaValue(obj(s, b).def.cost)) || a - b);
        log(s, `${item.sourceName} picks P${q.id} at random${cards.length ? '' : ', who has no instant or sorcery card in the graveyard'}`);
        if (cards.length > 1) {
          askCards(s, q.id, item.sourceName, 'devilsPick', cards, cards.slice(0, 1), 1, { exact: true, caster: me.id, ...rest });
          return;
        }
        if (cards.length && devilsCast(s, me, cards[0] as number, item.sourceName, rest.resume)) return;
        break;
      }
      case 'hitRandomOpp': {
        const foes = s.players.filter((q) => !q.eliminated && q.id !== me.id);
        const q = foes[Math.floor(rand(s) * foes.length)];
        if (q) damagePlayer(s, q.id, e.n, me.id, item.source);
        break;
      }
      case 'bounce': {
        // Any permanent, not only creatures (Sublime Epiphany, Hammerhead Tyrant).
        if (tObj && onBattlefield(s, tObj)) move(s, tObj.id, 'battlefield', 'hand');
        // Fatehold Charm: or a spell.
        if (tgt?.t === 'item') {
          const k = s.stack.findIndex((x) => x.id === tgt.id && isSpellItem(x));
          const sp = s.stack[k];
          if (sp) {
            s.stack.splice(k, 1);
            keepForCopies(s, sp);
            log(s, `returns ${sp.sourceName} to its owner's hand`);
            // A copy that leaves the stack ceases to exist (707.10a).
            if (sp.kind === 'spell') place(s, sp.objectId as number, 'hand', 'stack');
          }
        }
        break;
      }
      case 'reanimate': {
        if (tObj && player(s, tObj.owner).graveyard.includes(tObj.id)) {
          if (e.minus) tObj.bonusMinus = e.minus;
          putUnder(s, tObj.id, 'graveyard', e.mine ? me.id : tObj.owner);
          if (e.tapped && onBattlefield(s, tObj)) tObj.tapped = true;
          if (e.loseMv) loseLife(s, me.id, manaValue(tObj.def.cost));
          if (e.counterIf && onBattlefield(s, tObj) && subs(tObj).includes(e.counterIf.subtype)) addCounters(s, tObj, e.counterIf.n);
        }
        break;
      }
      case 'exileExtra': {
        // "Up to two target artifacts and/or enchantments": the first is the ability's target, the others are chosen now.
        const src = s.objects[item.source];
        const more = s.players
          .filter((q) => !q.eliminated)
          .flatMap((q) => q.battlefield.map((id) => obj(s, id)))
          .filter((o) => o.id !== tObj?.id && (isArtifact(o.def) || o.def.type === 'enchantment' || /\bEnchantment\b/.test(o.def.typeLine ?? '')) && !shielded(o, me.id) && !protectedFrom(o, src, s))
          .sort((a, b) => Number(a.owner === me.id) - Number(b.owner === me.id) || manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id);
        if (!more.length) break;
        const best = more.filter((o) => o.owner !== me.id).slice(0, e.n).map((o) => o.id);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'exile', best, candidates: more.map((o) => o.id), max: e.n, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'holdExile': {
        const src = selfOnField(s, item);
        if (!src) break;
        // Its controller picks one permanent of each opponent (or none), as the ability goes on the stack.
        for (const q of s.players) {
          if (q.id === me.id || q.eliminated) continue;
          const cs = holdCandidates(s, q).filter((o) => !shielded(o, me.id) && !protectedFrom(o, src, s)).map((o) => o.id);
          if (cs.length) s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'exile', zoneOf: q.id, holdBy: src.id, best: cs.slice(0, 1), candidates: cs, max: 1, n: 1, chosen: [] });
        }
        break;
      }
      case 'exileHeld': {
        const src = s.objects[item.source];
        if (!tObj || !onBattlefield(s, tObj) || !src || !onBattlefield(s, src)) break;
        const owner = player(s, tObj.owner);
        removeFrom(owner.battlefield, tObj.id);
        place(s, tObj.id, 'exile', 'battlefield');
        if (owner.exile.includes(tObj.id)) tObj.heldBy = src.id;
        break;
      }
      case 'supportUpTo':
      case 'shieldUpTo': {
        // "Up to N target creatures": the controller chooses; the engine's pick is its own best creatures.
        const srcId = item.source;
        const all = battlefieldCreatures(s).filter(
          (c) => (e.k === 'shieldUpTo' || !e.own || c.owner === me.id) && !(e.k === 'supportUpTo' && e.other && c.id === srcId) && !shielded(c, me.id) && !protectedFrom(c, s.objects[srcId], s),
        );
        const mine = all.filter((c) => c.owner === me.id).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        const others = all.filter((c) => c.owner !== me.id).sort((a, b) => a.owner - b.owner || a.id - b.id);
        // Support X (Blitzball Stadium): the X paid for the source.
        const count = e.k === 'supportUpTo' && e.countX ? (s.objects[item.source]?.xPaid ?? item.x ?? 0) : e.count;
        if (!all.length || count <= 0) break;
        s.upToAsks.push({
          player: me.id, sourceName: item.sourceName, what: e.k === 'shieldUpTo' ? 'shield' : 'counters', best: mine.slice(0, count).map((c) => c.id),
          candidates: [...mine, ...others].map((c) => c.id), max: count, n: 1, chosen: [], resume: { item, next: i + 1 },
        });
        return;
      }
      case 'scholarPlains': {
        if (s.players.some((q) => !q.eliminated && q.id !== me.id && countLands(s, q) > countLands(s, me))) {
          askMay(s, me.id, item.sourceName, 'scholar', true, rest);
          return;
        }
        rampLands(s, me, { k: 'ramp', n: 0, toHand: 1, tapped: true, types: ['Plains'] }, item.sourceName);
        break;
      }
      case 'regrowPerm': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        const subject = item.subject !== undefined ? s.objects[item.subject] : undefined;
        // An Aura put onto the battlefield this way would need something to enchant: it goes to the hand.
        if (e.plainsToField && !!subject && subs(subject).includes('Plains') && !tObj.def.attach) {
          askMay(s, me.id, item.sourceName, 'toField', true, { zone: 'graveyard', source: tObj.id, ...rest });
          return;
        }
        move(s, tObj.id, 'graveyard', 'hand');
        break;
      }
      case 'proliferate': {
        if (askProliferate(s, me, item.sourceName, 1, rest.resume)) return;
        break;
      }
      case 'proliferateX':
        if (askProliferate(s, me, item.sourceName, item.x ?? 0, rest.resume)) return;
        break;
      case 'fractal': {
        const src = selfOnField(s, item);
        const n = e.charge ? (src ? (src.charge ?? 0) : (s.objects[item.source]?.lastCharge ?? 0)) : e.lands ? me.battlefield.filter((id) => obj(s, id).def.type === 'land').length : e.n;
        const name = e.name ?? 'Fractal';
        const t = newObject(s, { id: `token:${name}`, name, type: 'creature', typeLine: `Token ${e.name ? 'Legendary ' : ''}Creature — Fractal`, cost: { generic: 0 }, power: 0, toughness: 0, colors: ['G', 'U'], ...(e.name ? { legendary: true } : {}) }, me.id, true);
        place(s, t.id, 'battlefield', 'stack');
        log(s, `creates ${name} with ${n} +1/+1 counter${n === 1 ? '' : 's'}`);
        if (!onBattlefield(s, t)) break;
        addCounters(s, t, n, me.id);
        if (e.attach && src) src.attachedTo = t.id;
        break;
      }
      case 'nexusMove': {
        const to = livePicks(s, item)[e.pick];
        // Nothing moves unless both are still there (122.5).
        if (!tObj || !to || !onBattlefield(s, tObj) || to.id === tObj.id) break;
        // A Saga that is no creature keeps its lore counters where creatures keep +1/+1 counters.
        const lore = (o: GameObject) => !!o.def.saga && !isCreature(o);
        for (const k of kindsOn(tObj)) {
          const n = countKind(tObj, k);
          for (let j = 0; j < n; j++) dropCounter(tObj, k);
          const kind = k === 'plus' && lore(tObj) ? 'lore' : k;
          if (!(kind === 'plus' && lore(to))) anotherCounter(s, to, kind, me.id, n);
        }
        if (tObj.counterKeywords?.length) {
          to.counterKeywords = [...(to.counterKeywords ?? []), ...tObj.counterKeywords];
          tObj.counterKeywords = undefined;
        }
        log(s, `moves every counter from ${tObj.def.name} onto ${to.def.name}`);
        break;
      }
      case 'nexusDraw': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const n = totalCounters(tObj);
        for (const k of kindsOn(tObj)) for (let j = countKind(tObj, k); j > 0; j--) dropCounter(tObj, k);
        tObj.counterKeywords = undefined;
        for (let k = 0; k < n; k++) draw(s, me);
        break;
      }
      case 'oozeDouble': {
        const with1 = battlefieldCreatures(s).filter((c) => c.id !== item.source && c.counters > 0 && !shielded(c, me.id) && !protectedFrom(c, s.objects[item.source], s)).sort((a, b) => Number(b.owner === me.id) - Number(a.owner === me.id) || b.counters - a.counters || a.id - b.id);
        if (!with1.length) break;
        askCards(s, me.id, item.sourceName, 'doublePlus', with1.map((c) => c.id), with1.filter((c) => c.owner === me.id).map((c) => c.id), with1.length, rest);
        return;
      }
      case 'channel':
        me.channelTurn = s.turn;
        break;
      case 'flashTurn':
        me.flashTurn = s.turn;
        break;
      case 'prepareIf': {
        const src = selfOnField(s, item);
        if (src && tObj && onBattlefield(s, tObj) && creatureStats(s, tObj)[0] >= e.power) prepare(s, src);
        break;
      }
      case 'countersPicks':
        for (const c of livePicks(s, item)) {
          addCounters(s, c, e.n, me.id);
          if (e.keywords) c.tempKeywords = [...c.tempKeywords, ...e.keywords];
        }
        break;
      case 'swine': {
        const gone = livePicks(s, item).map((c) => ({ id: c.id, owner: c.owner }));
        for (const g of gone) move(s, g.id, 'battlefield', 'exile');
        for (const q of apnap(s)) for (const g of gone) if (g.owner === q.id) creatureToken(s, q.id, 'Boar', 2, 2, ['G'], []);
        log(s, `turns ${gone.length} creature${gone.length === 1 ? '' : 's'} into Boars`);
        break;
      }
      case 'drawCasts':
        if (tPlayer) for (let k = commanderCasts(s, tPlayer); k > 0; k--) draw(s, tPlayer);
        break;
      case 'drawLands':
        for (let k = me.battlefield.filter((id) => obj(s, id).def.type === 'land').length >= e.at ? 2 : 1; k > 0; k--) draw(s, me);
        break;
      case 'counterForCard': {
        const src = selfOnField(s, item);
        if (!src || src.counters <= 0) break;
        src.counters--;
        draw(s, me);
        break;
      }
      case 'doubleX': {
        const it = s.stack.find((x) => x.kind === 'spell' && x.objectId === item.spell);
        if (it?.x) {
          it.x *= 2;
          log(s, `X becomes ${it.x} for ${it.sourceName}`);
        }
        break;
      }
      case 'bounceEach':
        for (const c of battlefieldCreatures(s).filter((c) => matches(s, c, e.filter))) if (s.objects[c.id] && onBattlefield(s, c)) move(s, c.id, 'battlefield', 'hand');
        break;
      case 'hypothesis': {
        const all = battlefieldCreatures(s);
        if (!all.length) break;
        const odd = (c: GameObject) => Math.abs(creatureStats(s, c)[0]) % 2 === 1;
        const worth = (c: GameObject) => (c.owner === me.id ? -1 : 1) * (creatureValue(s, c) + (c.isToken ? 2 : 0));
        const sum = (want: boolean) => all.filter((c) => odd(c) === want).reduce((n, c) => n + worth(c), 0);
        const [odds, evens] = [sum(true), sum(false)];
        if (e.step === 'parity') {
          askName(s, me.id, item.sourceName, 'parity', ['Odd', 'Even'], odds >= evens ? 0 : 1, rest);
          return;
        }
        // The engine's pick: the creature whose changed power makes the better sweep, when there is one.
        const gain = (c: GameObject) => Math.max(odds + (odd(c) ? -1 : 1) * worth(c), evens + (odd(c) ? 1 : -1) * worth(c)) - Math.max(odds, evens);
        const top = [...all].sort((a, b) => gain(b) - gain(a) || a.id - b.id);
        const best = gain(top[0] as GameObject) > 0 ? [(top[0] as GameObject).id] : [];
        askCards(s, me.id, item.sourceName, 'hypothesis', top.map((c) => c.id), best, 1, { resume: { item: withEffect(item, i, { k: 'hypothesis', step: 'parity' }), next: i } });
        return;
      }
      case 'revealLands': {
        const x = item.x ?? 0;
        const isLand = (id: number) => obj(s, id).def.type === 'land';
        const seen: number[] = [];
        for (let at = me.library.length - 1, lands = 0; at >= 0 && (e.until ? lands < x : seen.length < x); at--) {
          const id = me.library[at] as number;
          seen.push(id);
          if (isLand(id)) lands++;
        }
        const lands = seen.filter(isLand);
        log(s, `reveals ${seen.map((id) => obj(s, id).def.name).join(', ') || 'nothing'}`);
        for (const id of lands) {
          removeFrom(me.library, id);
          place(s, id, 'battlefield', 'library');
          obj(s, id).tapped = true;
        }
        bottomRandom(s, me, seen.filter((id) => !isLand(id)));
        if (e.mastery && me.graveyard.filter((id) => isInstantOrSorcery(obj(s, id).def)).length >= 2) for (const id of lands) if (onBattlefield(s, obj(s, id))) untap(s, obj(s, id));
        break;
      }
      case 'treasuresTapped':
        for (let k = 0; k < e.n; k++) makeTreasure(s, me, true);
        break;
      case 'counterUnless': {
        const it = tgt?.t === 'item' ? s.stack.find((x) => x.id === tgt.id) : undefined;
        if (!it) break;
        s.upToAsks.push({ player: it.controller, sourceName: item.sourceName, what: 'ward', unless: true, wardItem: it.id, xCost: { generic: e.n }, best: [], candidates: [], max: 1, n: 0, chosen: [] });
        break;
      }
      case 'gyShuffle': {
        if (!tPlayer) break;
        const ids = (item.picks ?? []).slice(e.pick, e.pick + e.count).filter((id) => id >= 0 && sameObject(s, item, id) && tPlayer.graveyard.includes(id));
        for (const id of ids) move(s, id, 'graveyard', 'library');
        shuffleInPlace(tPlayer.library, () => rand(s));
        log(s, `shuffles ${ids.length} card${ids.length === 1 ? '' : 's'} into P${tPlayer.id + 1}'s library`);
        break;
      }
      case 'tanazir': {
        const src = s.objects[item.source];
        const pt = src && onBattlefield(s, src) ? creatureStats(s, src) : src?.lastPT;
        if (pt) for (const id of me.battlefield) if (id !== item.source && isCreature(obj(s, id))) setTmpBase(s, obj(s, id), [pt[0], pt[1]]);
        break;
      }
      case 'biomass':
        for (const id of me.battlefield) if (isCreature(obj(s, id))) setTmpBase(s, obj(s, id), [item.x ?? 0, item.x ?? 0]);
        break;
      case 'basePT':
        if (tObj && onBattlefield(s, tObj)) setTmpBase(s, tObj, [e.power, e.toughness]);
        break;
      case 'oversimplify': {
        const all = battlefieldCreatures(s);
        const lost = new Map<number, number>();
        // Power as each last was on the battlefield; a negative one lowers the total (107.1b).
        for (const c of all) lost.set(c.owner, (lost.get(c.owner) ?? 0) + creatureStats(s, c)[0]);
        for (const c of all) if (s.objects[c.id] && onBattlefield(s, c)) move(s, c.id, 'battlefield', 'exile');
        log(s, `exiles ${all.length} creature${all.length === 1 ? '' : 's'}`);
        for (const q of apnap(s)) {
          const t = creatureToken(s, q.id, 'Fractal', 0, 0, ['G', 'U'], []);
          if (onBattlefield(s, t)) addCounters(s, t, lost.get(q.id) ?? 0, q.id);
        }
        break;
      }
      case 'hexproofModified':
        for (const id of me.battlefield) {
          const c = obj(s, id);
          if (isEquipment(c.def) || subtypesOf(c.def).includes('Aura') || (isCreature(c) && matches(s, c, { modified: true }))) c.tempKeywords = [...c.tempKeywords, 'hexproof'];
        }
        break;
      case 'fightPick': {
        const foe = livePicks(s, item)[e.pick];
        if (tObj && foe && onBattlefield(s, tObj) && isCreature(tObj)) fight(s, tObj, foe);
        break;
      }
      case 'divideCounters':
        for (const [id, n, moves] of item.divided ?? []) {
          const c = s.objects[id];
          if (c && (c.moves ?? 0) === moves && onBattlefield(s, c) && isCreature(c) && c.owner === me.id && !shielded(c, me.id)) addCounters(s, c, n, me.id);
        }
        break;
      case 'proliferateEntered': {
        const n = me.battlefield.filter((id) => {
          const o = obj(s, id);
          return isCreature(o) && !o.isToken && o.enteredTurn === s.turn;
        }).length;
        if (askProliferate(s, me, item.sourceName, n, rest.resume)) return;
        break;
      }
      case 'stunTarget': {
        if (tObj && onBattlefield(s, tObj)) tObj.stun++;
        break;
      }
      case 'shelinda': {
        const src = selfOnField(s, item);
        const subject = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!src) break;
        if (subject && onBattlefield(s, subject) && creatureStats(s, subject)[0] < creatureStats(s, src)[0]) addCounters(s, subject, 1, me.id);
        else addCounters(s, src, 1, me.id);
        break;
      }
      case 'countersOthers': {
        for (const c of battlefieldCreatures(s)) if (c.owner === me.id && c.id !== item.source) addCounters(s, c, 1, me.id);
        break;
      }
      case 'countersByPower': {
        const src = selfOnField(s, item);
        if (src && tObj && onBattlefield(s, tObj)) addCounters(s, tObj, Math.max(0, creatureStats(s, src)[0]), me.id);
        break;
      }
      case 'monstrosityCounters': {
        const src = selfOnField(s, item);
        if (!src || src.monstrous) break;
        const n = battlefieldCreatures(s).filter((c) => c.owner === me.id).reduce((t, c) => t + c.counters + c.stun + (c.shield ?? 0), 0);
        src.monstrous = true;
        addCounters(s, src, n, me.id);
        break;
      }
      case 'explore': {
        const c = item.subject !== undefined ? s.objects[item.subject] : selfOnField(s, item);
        const top = me.library[me.library.length - 1];
        if (top === undefined) {
          if (c && onBattlefield(s, c)) addCounters(s, c, 1, me.id);
          break;
        }
        const card = obj(s, top);
        log(s, `reveals ${card.def.name} (${item.sourceName})`);
        if (card.def.type === 'land') {
          move(s, top, 'library', 'hand');
          break;
        }
        if (c && onBattlefield(s, c)) addCounters(s, c, 1, me.id);
        // Then the card stays on top or goes to the graveyard: the player's choice.
        if (askScry(s, me, 1, item.sourceName, true, { item, next: i + 1 })) return;
        break;
      }
      case 'moveCountersOut': {
        const src = selfOnField(s, item);
        if (!src || src.counters <= 0) break;
        const cands = battlefieldCreatures(s).filter((c) => c.id !== src.id && (c.owner === me.id || !shielded(c, me.id)));
        if (!cands.length) break;
        const mine = cands.filter((c) => c.owner === me.id).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        const others = cands.filter((c) => c.owner !== me.id).sort((a, b) => a.owner - b.owner || a.id - b.id);
        // The engine keeps the counters (best: none); the player may spread them, one per creature.
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'move', source: src.id, best: [], candidates: [...mine, ...others].map((c) => c.id), max: src.counters, n: 1, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'adapt': {
        const src = selfOnField(s, item);
        if (src && src.counters === 0) addCounters(s, src, e.n, me.id);
        break;
      }
      case 'commanderCounter': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        if (tObj.def.type === 'planeswalker') tObj.loyalty++;
        else addCounters(s, tObj, 1, me.id);
        break;
      }
      case 'addMovedCounter': {
        // Nothing moves unless both are still there (122.5).
        const from = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (from && tObj && onBattlefield(s, tObj) && from.id !== tObj.id && aimLives(s, item, from.id) && moveCounter(s, me, item.sourceName, from, tObj, rest)) return;
        break;
      }
      case 'unblockableSubject': {
        const subject = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (subject && onBattlefield(s, subject)) subject.tempKeywords = [...subject.tempKeywords, 'unblockable'];
        break;
      }
      case 'markReturn': {
        if (tObj && onBattlefield(s, tObj)) tObj.returnTurn = s.turn;
        break;
      }
      case 'broodmoth': {
        const dead = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!dead) break;
        const owner = player(s, dead.owner);
        if (!removeIfIn(owner.graveyard, dead.id)) break;
        place(s, dead.id, 'battlefield', 'graveyard');
        if (owner.battlefield.includes(dead.id)) dead.counterKeywords = ['flying'];
        break;
      }
      case 'damageToCounters': {
        if (tObj && onBattlefield(s, tObj)) tObj.dmgToCounters = s.turn;
        break;
      }
      case 'destroyUpToArtifact': {
        const foe = tPlayer && tPlayer.id !== me.id ? tPlayer : undefined;
        if (!foe) break;
        const arts = foe.battlefield.map((id) => obj(s, id)).filter((o) => isArtifact(o.def) && !shielded(o, me.id)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id);
        if (!arts.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'destroy', best: [arts[0]!.id], candidates: arts.map((o) => o.id), max: 1, n: 1, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'exileHeldWeaker': {
        const src = selfOnField(s, item);
        if (!src || !tObj || !onBattlefield(s, tObj) || creatureStats(s, tObj)[0] >= creatureStats(s, src)[0]) break;
        const owner = player(s, tObj.owner);
        removeFrom(owner.battlefield, tObj.id);
        place(s, tObj.id, 'exile', 'battlefield');
        if (owner.exile.includes(tObj.id)) tObj.heldBy = src.id;
        break;
      }
      case 'sending': {
        if (!tObj || !removeIfIn(player(s, tObj.owner).graveyard, tObj.id)) break;
        place(s, tObj.id, 'exile', 'graveyard');
        const t = creatureToken(s, me.id, 'Spirit', 1, 1, ['W'], ['flying']);
        if (manaValue(tObj.def.cost) >= 4) addCounters(s, t, 1, me.id);
        break;
      }
      case 'goForGoal': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        tObj.tempKeywords = [...tObj.tempKeywords, 'unblockable'];
        tObj.goalTurn = s.turn;
        break;
      }
      case 'yojimboTax':
        me.yojimboUntil = nextOwnTurn(s, me.id);
        break;
      case 'yojimboTreasure': {
        const n = s.players.filter((q) => !q.eliminated && q.id !== me.id && q.battlefield.some((id) => isCreature(obj(s, id)) && creatureStats(s, obj(s, id))[0] >= 4)).length;
        if (n > 0) runAbility(s, { ...item, ability: { effects: [{ k: 'treasure', n }] } });
        break;
      }
      case 'bounceGreatestMv': {
        let last: PendingUpTo | undefined;
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id) continue;
          const cs = q.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c));
          if (!cs.length) continue;
          const top = Math.max(...cs.map((c) => manaValue(c.def.cost)));
          // Each opponent chooses among their tied creatures.
          const ties = cs.filter((c) => manaValue(c.def.cost) === top).sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id).map((c) => c.id);
          askCards(s, q.id, item.sourceName, 'bounceOwn', ties, ties.slice(0, 1), 1, { exact: true });
          last = s.upToAsks[s.upToAsks.length - 1];
        }
        if (!last) break;
        last.resume = rest.resume;
        return;
      }
      case 'magusRandom': {
        const src = selfOnField(s, item);
        // The mode is random as the chapter goes on the stack, then its target is chosen (700.2b).
        const mode = item.mode ?? Math.floor(rand(s) * 3);
        item.mode = mode;
        if (item.aiming) log(s, `${item.sourceName}: ${['Combine Powers!', 'Defense!', 'Fight!'][mode]}`);
        const targetable = (c: GameObject) => !shielded(c, me.id);
        const mine = battlefieldCreatures(s).filter((c) => c.owner === me.id).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        const others = battlefieldCreatures(s).filter((c) => c.owner !== me.id && targetable(c)).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        if (mode < 2) {
          if (!mine.length && !others.length) break;
          s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: mode === 0 ? 'counters' : 'shield', ...(mode === 1 ? { gain: 3 } : {}), best: mine.slice(0, 1).map((c) => c.id), candidates: [...mine, ...others].map((c) => c.id), max: 1, n: mode === 0 ? 3 : 1, chosen: [], resume: { item, next: i + 1 } });
          return;
        }
        if (!src || !others.length) break;
        const sp = creatureStats(s, src)[0];
        const good = others.filter((c) => creatureStats(s, c)[1] - c.damage <= sp && creatureStats(s, c)[0] < creatureStats(s, src)[1] - src.damage);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'fight', source: src.id, best: good.slice(0, 1).map((c) => c.id), candidates: others.map((c) => c.id), max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'pilgrimage': {
        const mine = battlefieldCreatures(s).filter((c) => c.owner === me.id).sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id);
        if (!mine.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'sacrifice', best: [mine[0]!.id], candidates: mine.map((c) => c.id), max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'regrowPermUpTo': {
        const cards = me.graveyard.filter((id) => id !== tObj?.id && !['instant', 'sorcery'].includes(obj(s, id).def.type)).sort((x, y) => manaValue(obj(s, y).def.cost) - manaValue(obj(s, x).def.cost) || x - y);
        if (!cards.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'toHand', zone: 'graveyard', best: cards.slice(0, e.n), candidates: cards, max: e.n, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'whistle': {
        const missed: number[] = [];
        let hit: GameObject | undefined;
        while (me.library.length) {
          const id = me.library.pop() as number;
          const c = obj(s, id);
          if (c.def.type === 'creature') {
            hit = c;
            break;
          }
          missed.push(id);
        }
        shuffleInPlace(missed, () => rand(s));
        me.library.unshift(...missed);
        if (!hit) break;
        place(s, hit.id, 'hand', 'library');
        log(s, `reveals ${hit.def.name} and puts it into hand (${item.sourceName})`);
        const n = manaValue(hit.def.cost);
        // "When you reveal a creature card this way": the target is chosen as that ability goes on the stack (603.12).
        const src = s.objects[item.source];
        if (n > 0 && src) queueTrigger(s, src, me.id, { on: 'cast', target: 'ownCreature', effects: [{ k: 'counters', n }] });
        break;
      }
      case 'countersPlayer': {
        if (tPlayer) for (const c of battlefieldCreatures(s)) if (c.owner === tPlayer.id) addCounters(s, c, 1, me.id);
        break;
      }
      case 'detour': {
        let card: GameObject | undefined;
        if (tgt?.t === 'item') {
          const k = s.stack.findIndex((x) => x.id === tgt.id);
          const it = s.stack[k];
          if (!it || !isSpellItem(it)) break;
          s.stack.splice(k, 1);
          keepForCopies(s, it);
          if (it.kind !== 'spell') break;
          card = obj(s, it.objectId as number);
          place(s, card.id, 'library', 'stack');
        } else if (tObj) {
          const q = player(s, tObj.owner);
          const from: ZoneName | undefined = q.battlefield.includes(tObj.id) ? 'battlefield' : q.graveyard.includes(tObj.id) ? 'graveyard' : undefined;
          if (!from) break;
          card = tObj;
          move(s, tObj.id, from, 'library');
        }
        if (!card || !s.objects[card.id]) break;
        const owner = player(s, card.owner);
        log(s, `${card.def.name} goes on top of its owner's library (${item.sourceName})`);
        // Its owner chooses the top or the bottom.
        if (owner.library[owner.library.length - 1] === card.id && askScry(s, owner, 1, item.sourceName, false, { item, next: i + 1 })) return;
        break;
      }
      case 'playHiddenIfPower': {
        if (!me.battlefield.some((id) => isCreature(obj(s, id)) && creatureStats(s, obj(s, id))[0] >= e.n)) break;
        runAbility(s, { ...item, ability: { effects: [{ k: 'playHidden' }] } });
        break;
      }
      case 'vow': {
        // Each player, starting with the caster, chooses the creature that keeps a vow counter.
        for (let k = 0; k < s.players.length; k++) {
          const q = s.players[(me.id + k) % s.players.length] as Player;
          if (q.eliminated) continue;
          const cs = q.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c)).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
          if (!cs.length) continue;
          s.upToAsks.push({ player: q.id, sourceName: item.sourceName, what: 'keep', caster: me.id, best: [cs[0]!.id], candidates: cs.map((c) => c.id), max: 1, n: 0, chosen: [] });
        }
        break;
      }
      case 'countersX': {
        if (tObj && onBattlefield(s, tObj)) addCounters(s, tObj, item.x ?? 0, me.id);
        break;
      }
      case 'extractPower': {
        for (const q of s.players) {
          if (q.eliminated) continue;
          const id = q.library.pop();
          if (id === undefined) continue;
          q.exile.push(id);
          exiledCards(s, q);
          obj(s, id).impulse = { until: Number.MAX_SAFE_INTEGER, free: true, by: me.id };
        }
        log(s, 'exiles the top card of each library to play free');
        break;
      }
      case 'klaw': {
        if (!tPlayer) break;
        const id = tPlayer.library.pop();
        if (id === undefined) break;
        tPlayer.exile.push(id);
        exiledCards(s, tPlayer);
        obj(s, id).impulse = { until: Number.MAX_SAFE_INTEGER, by: me.id, anyMana: true };
        log(s, `exiles the top card of P${tPlayer.id}'s library to play (${item.sourceName})`);
        break;
      }
      case 'exileDiscarded': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!c || !me.graveyard.includes(c.id)) break;
        move(s, c.id, 'graveyard', 'exile');
        if (e.until === 'stash') {
          const src = selfOnField(s, item);
          if (src) src.stash = [...(src.stash ?? []), c.id];
        } else c.impulse = { until: e.until === 'turn' ? s.turn : nextOwnTurn(s, me.id) };
        log(s, `exiles ${c.def.name} from the graveyard (${item.sourceName})`);
        break;
      }
      case 'unstash': {
        const src = selfOnField(s, item);
        const held = (src?.stash ?? []).filter((id) => player(s, obj(s, id).owner).exile.includes(id));
        if (!src || !held.length) break;
        const pick = held.find((id) => obj(s, id).def.type !== 'land') ?? (held[0] as number);
        askCards(s, me.id, item.sourceName, 'unstash', held, [pick], 1, { exact: true, source: src.id, ...rest });
        return;
      }
      case 'plan': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (c && onBattlefield(s, c)) addCounters(s, c, 1, me.id);
        const src = selfOnField(s, item);
        if (!src) break;
        addCharge(s, src, 1);
        if ((src.charge ?? 0) < 6) break;
        // The sixth plan counter: sacrifice it, then exile four cards: each may be cast free, and the rest go to your hand.
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, src);
        move(s, src.id, 'battlefield', 'graveyard');
        log(s, `${item.sourceName}: the plan comes together`);
        for (const id of me.library.slice(-4).reverse()) askFreeCast(s, me, id, item.sourceName, { no: 'hand' });
        break;
      }
      case 'ladyLoki': {
        const sp = item.spell !== undefined ? s.objects[item.spell] : undefined;
        if (!sp || !s.stack.some((it) => it.kind === 'spell' && it.objectId === sp.id)) break;
        s.stack = s.stack.filter((it) => !(it.kind === 'spell' && it.objectId === sp.id));
        place(s, sp.id, 'exile', 'stack');
        const hit = exileUntilNonland(s, me);
        if (!hit) break;
        const diff = Math.abs(manaValue(sp.def.cost) - manaValue(hit.def.cost));
        if (diff) for (const q of s.players) if (!q.eliminated && q.id !== me.id) damagePlayer(s, q.id, diff, me.id, item.source);
        log(s, `${item.sourceName} exiles ${sp.def.name}, then ${hit.def.name}: ${diff} damage to each opponent`);
        if (askFreeCast(s, me, hit.id, item.sourceName, { no: 'exile' }, rest.resume)) return;
        break;
      }
      case 'miracle': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (c && me.hand.includes(c.id) && c.def.type !== 'land' && askFreeCast(s, me, c.id, item.sourceName, { from: 'hand', no: 'hand' }, rest.resume)) return;
        break;
      }
      case 'suspend': {
        const c = e.target ? (tObj && me.graveyard.includes(tObj.id) ? tObj : undefined) : exileUntilNonland(s, me);
        if (c) suspendCard(s, c);
        break;
      }
      case 'unearth': {
        const c = s.objects[item.source];
        if (!c || !removeIfIn(me.graveyard, c.id)) break;
        place(s, c.id, 'battlefield', 'graveyard');
        c.tempKeywords = [...c.tempKeywords, 'haste'];
        c.unearthed = true;
        c.exileStep = true;
        log(s, `unearths ${c.def.name}`);
        break;
      }
      case 'pumpPerDefenderArtifact': {
        const src = selfOnField(s, item);
        const att = s.combat?.attackers.find((a) => a.id === item.source);
        if (!src || !att) break;
        src.modPower += player(s, att.target).battlefield.filter((id) => isArtifact(obj(s, id).def)).length;
        break;
      }
      case 'sacArtifact': {
        if (tPlayer && !tPlayer.eliminated) {
          const arts = tPlayer.battlefield.map((id) => obj(s, id)).filter((c) => isArtifact(c.def)).sort((a, b) => manaValue(a.def.cost) - manaValue(b.def.cost) || a.id - b.id).map((c) => c.id);
          if (arts.length) {
            askCards(s, tPlayer.id, item.sourceName, 'sacOne', arts, arts.slice(0, 1), 1, { exact: true, caster: me.id, ...rest });
            return;
          }
        }
        makeTreasure(s, me, false);
        break;
      }
      case 'dynasty': {
        if (!tObj || !onBattlefield(s, tObj) || !isCreature(tObj)) break;
        const until = nextOwnTurn(s, me.id);
        tObj.tapped = true;
        tObj.goaded = { by: me.id, until };
        me.dynasty = { until, ids: [...(me.dynasty && me.dynasty.until >= s.turn ? me.dynasty.ids : []), tObj.id] };
        log(s, `taps and goads ${tObj.def.name}`);
        break;
      }
      case 'villainous': {
        if (!tPlayer || tPlayer.eliminated) break;
        const cs = battlefieldCreatures(s).filter((c) => c.owner === tPlayer.id && !c.isToken).sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id);
        if (!cs.length) {
          loseLife(s, tPlayer.id, 2);
          for (let k = 0; k < 2; k++) draw(s, me);
          break;
        }
        // The player chooses: a nontoken creature to sacrifice, or none (lose 2 life and the attacker draws two).
        const cheap = creatureValue(s, cs[0]!) <= 4 && tPlayer.life > 6;
        s.upToAsks.push({ player: tPlayer.id, sourceName: item.sourceName, what: 'punish', best: cheap ? [cs[0]!.id] : [], candidates: cs.map((c) => c.id), max: 1, n: 2, loseDrawFor: me.id, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'titanDraw': {
        const src = selfOnField(s, item);
        if (!src) break;
        const mine = [...subs(src), ...(src.chosen ? [src.chosen] : [])];
        const n = me.battlefield.filter((id) => id !== src.id && isCreature(obj(s, id)) && subs(obj(s, id)).some((t) => mine.includes(t))).length;
        if (!n) break;
        for (let k = 0; k < n; k++) draw(s, me);
        askDiscard(s, me, 1);
        break;
      }
      case 'flashNext': {
        const src = s.objects[item.source];
        if (src?.chosen) me.flashType = { turn: s.turn, type: src.chosen };
        break;
      }
      case 'conniveConvokers': {
        for (const id of item.convokers ?? []) {
          const c = s.objects[id];
          if (c && onBattlefield(s, c)) connive(s, me, id);
        }
        break;
      }
      case 'enchantPlayer': {
        const src = selfOnField(s, item);
        if (src && s.active !== me.id && !player(s, s.active).eliminated) {
          src.enchantedPlayer = s.active;
          log(s, `${src.def.name} now enchants P${s.active}`);
        }
        break;
      }
      case 'minus': {
        const o = e.self ? selfOnField(s, item) : tObj;
        if (!o || !onBattlefield(s, o) || e.n <= 0) break;
        log(s, `puts ${e.n} -1/-1 counter${e.n === 1 ? '' : 's'} on ${o.def.name}`);
        addMinus(s, o, e.n, me.id);
        break;
      }
      case 'minusEach': {
        const src = s.objects[item.source];
        const hit = battlefieldCreatures(s).filter((c) => (!e.other || c.id !== item.source) && (!e.opp || c.owner !== me.id) && matches(s, c, e.filter, src));
        if (!hit.length || e.n <= 0) break;
        log(s, `puts ${e.n} -1/-1 counter${e.n === 1 ? '' : 's'} on each of ${hit.length} creature${hit.length === 1 ? '' : 's'}`);
        for (const c of hit) addMinus(s, c, e.n, me.id);
        break;
      }
      case 'minusUpTo': {
        const cs = battlefieldCreatures(s).filter((c) => !shielded(c, me.id) && !protectedFrom(c, s.objects[item.source], s));
        if (!cs.length) break;
        const rank = (c: GameObject) => creatureValue(s, c) * (creatureStats(s, c)[1] - c.damage <= e.n ? 3 : 1);
        const foes = cs.filter((c) => c.owner !== me.id && canMinus(s, c)).sort((a, b) => rank(b) - rank(a) || a.id - b.id);
        askCards(s, me.id, item.sourceName, 'minusUpTo', [...foes, ...cs.filter((c) => !foes.includes(c))].map((c) => c.id), foes.slice(0, e.count).map((c) => c.id), e.count, { n: e.n, ...rest });
        return;
      }
      case 'blight':
        if (askBlight(s, me, item.sourceName, e.n, rest)) return;
        break;
      case 'auntie': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        const whose = c && onBattlefield(s, c) && !item.lki ? c.owner : item.lki?.owner;
        if (whose === me.id) draw(s, me);
        else if (whose !== undefined && !player(s, whose).eliminated) loseLife(s, whose, 1);
        break;
      }
      case 'claimDead': {
        const dead = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!dead || !player(s, dead.owner).graveyard.includes(dead.id)) break;
        putUnder(s, dead.id, 'graveyard', me.id);
        log(s, `puts ${dead.def.name} onto the battlefield under their control`);
        break;
      }
      case 'tillLand': {
        const lands = [...me.graveyard, ...me.hand].filter((id) => obj(s, id).def.type === 'land');
        if (!lands.length) break;
        const gives = (id: number) => (obj(s, id).def.basic ? 0 : 1) + (me.graveyard.includes(id) ? 2 : 0);
        askCards(s, me.id, item.sourceName, 'tillLand', lands, [...lands].sort((a, b) => gives(b) - gives(a) || a - b).slice(0, 1), 1, rest);
        return;
      }
      case 'stripAny': {
        const all = s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield.map((id) => obj(s, id))).filter((o) => kindsOn(o).length > 0);
        if (!all.length) break;
        // The engine's pick: good counters of opponents and bad ones of its own, for as many cards as it can afford.
        let left = Math.max(0, Math.min(12, me.life - 12, me.library.length - 10));
        const best: number[] = [];
        for (const o of [...all].sort((a, b) => stripWorth(s, me, b) - stripWorth(s, me, a) || a.id - b.id)) {
          const n = kindsOn(o).reduce((sum, k) => sum + stripCount(me, o, k), 0);
          if (n <= 0 || left <= 0) continue;
          best.push(o.id);
          left -= n;
        }
        askCards(s, me.id, item.sourceName, 'stripAny', [...best, ...all.map((o) => o.id).filter((id) => !best.includes(id))], best, all.length, rest);
        return;
      }
      case 'stripUpTo':
        if (!tObj || !onBattlefield(s, tObj)) break;
        if (askStrip(s, me, item.sourceName, kindsOn(tObj).map((k) => [tObj.id, k] as const), e.n, 0, false, rest.resume)) return;
        break;
      case 'ferrafor': {
        if (!tPlayer) break;
        const n = battlefieldCreatures(s).filter((c) => c.owner === tPlayer.id).reduce((sum, c) => sum + totalCounters(c), 0);
        for (let k = 0; k < n; k++) creatureToken(s, me.id, 'Saproling', 1, 1, ['G'], []);
        log(s, `creates ${n} Saproling${n === 1 ? '' : 's'}`);
        break;
      }
      case 'doubleKinds': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const had = kindsOn(tObj).map((k) => [k, countKind(tObj, k)] as const);
        for (const [k, n] of had) anotherCounter(s, tObj, k, me.id, n);
        log(s, `doubles the counters on ${tObj.def.name}`);
        break;
      }
      case 'greed': {
        if (e.foe === undefined) {
          loseLife(s, me.id, 2);
          draw(s, me);
          draw(s, me);
          const opps = s.players.filter((q) => !q.eliminated && q.id !== me.id);
          if (!opps.length) break;
          if (opps.length > 1) {
            askName(s, me.id, item.sourceName, 'clashWith', opps.map((q) => `player ${q.id + 1}`), 0, { seats: opps.map((q) => q.id), resume: { item, next: i } });
            return;
          }
          runAbility(s, withEffect(item, i, { ...e, foe: opps[0]?.id }), i);
          return;
        }
        // Clash (701.30): both reveal the top card, then each decides, the active player first, whether it goes to the bottom.
        const foe = player(s, e.foe);
        const top = (q: Player): number | undefined => q.library[q.library.length - 1];
        const mine = top(me);
        const theirs = foe.eliminated ? undefined : top(foe);
        const mv = (id: number | undefined) => (id === undefined ? -1 : manaValue(obj(s, id).def.cost));
        const won = mine !== undefined && mv(mine) > mv(theirs);
        for (const [q, id] of [[me, mine], [foe, theirs]] as const) if (id !== undefined) log(s, `P${q.id} reveals ${obj(s, id).def.name} (clash)`);
        log(s, won ? 'wins the clash' : "doesn't win the clash");
        const then: PendingUpTo['resume'] = won ? { item: withEffect(item, i, { k: 'greed' }), next: i } : { item, next: i + 1 };
        const asks = apnap(s).flatMap((q) => (q.id === me.id && mine !== undefined ? [[q, mine] as const] : q.id === foe.id && theirs !== undefined ? [[q, theirs] as const] : []));
        if (!asks.length) break;
        asks.forEach(([q, id], k) => {
          const lands = q.battlefield.filter((x) => obj(s, x).def.type === 'land').length;
          const d = obj(s, id).def;
          const bad = d.type === 'land' ? lands >= 6 : manaValue(d.cost) > lands + 2;
          askMay(s, q.id, item.sourceName, 'clashBottom', bad, { looked: [id], ...(k === asks.length - 1 ? { resume: then } : {}) });
        });
        return;
      }
      case 'swapLife': {
        const src = selfOnField(s, item);
        if (!src || !isCreature(src) || !tPlayer || tPlayer.eliminated) break;
        const t = creatureStats(s, src)[1];
        const l = tPlayer.life;
        // The whole exchange or nothing (701.12a, 119.7).
        if (t === l || tPlayer.sealed || (t > l && cantGain(s, tPlayer.id))) break;
        if (t > l) gainLife(s, tPlayer.id, t - l);
        else loseLife(s, tPlayer.id, l - t);
        src.fixedT = l;
        src.fixedAt = s.nextItemId++;
        log(s, `exchanges ${src.def.name}'s toughness ${t} with P${tPlayer.id}'s ${l} life`);
        break;
      }
      case 'becomeTreasure': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const was = tObj.def;
        const kept = /^((?:(?:Legendary|Basic|Snow|World) )*)/.exec(was.typeLine ?? '')?.[1] ?? '';
        // Name, colours, mana cost and supertypes stay; card types, subtypes and abilities go (Vraska, Betrayal's Sting).
        tObj.mutated = tObj.mutated ? { ...tObj.mutated, aura: -1 } : { aura: -1, def: was, ...(tObj.baseDef ? { base: tObj.baseDef } : {}) };
        tObj.baseDef = tObj.mutated.base ?? tObj.mutated.def;
        tObj.def = {
          id: was.id, name: was.name, type: 'artifact', typeLine: `${kept}Artifact — Treasure`, cost: was.cost, power: 0, toughness: 0, colors: was.colors, identity: was.identity,
          ...(was.legendary ? { legendary: true } : {}), text: '{T}, Sacrifice this artifact: Add one mana of any color.', mana: { colors: [], any: true, amount: 1, sacrifice: true },
        };
        tObj.animated = undefined;
        if (s.combat) {
          s.combat.attackers = s.combat.attackers.filter((a) => a.id !== tObj.id);
          s.combat.blocks = s.combat.blocks.filter((b) => b.blocker !== tObj.id && b.attacker !== tObj.id);
        }
        log(s, `${was.name} becomes a Treasure`);
        break;
      }
      case 'poisonTo':
        if (!tPlayer || tPlayer.eliminated || (tPlayer.poison ?? 0) >= e.n) break;
        log(s, `P${tPlayer.id} gets ${e.n - (tPlayer.poison ?? 0)} poison counters`);
        tPlayer.poison = e.n;
        break;
      case 'scarecrows': {
        const src = s.objects[item.source];
        const n = src ? (onBattlefield(s, src) ? src.charge : src.lastCharge) ?? 0 : 0;
        for (let k = 0; k < n; k++) {
          const tok = newObject(s, { id: 'token:Scarecrow', name: 'Scarecrow', type: 'creature', typeLine: 'Token Artifact Creature — Scarecrow', cost: { generic: 0 }, power: 2, toughness: 2, colors: [] }, me.id, true);
          place(s, tok.id, 'battlefield', 'stack');
          tok.tapped = true;
        }
        log(s, `creates ${n} Scarecrow${n === 1 ? '' : 's'}`);
        break;
      }
      case 'goat': {
        draw(s, me);
        const src = selfOnField(s, item);
        if (!src) break;
        gainControl(s, src, me.id);
        addMinus(s, src, 1, me.id);
        break;
      }
      case 'goatDies': {
        const n = item.x ?? 0;
        const whose = s.objects[item.source]?.owner ?? me.id;
        if (n <= 0) break;
        for (let k = 0; k < n && !player(s, whose).eliminated; k++) draw(s, player(s, whose));
        for (const q of apnap(s)) if (q.id !== whose) loseLife(s, q.id, n);
        break;
      }
      case 'puppet': {
        if (!tObj || !player(s, tObj.owner).graveyard.includes(tObj.id)) break;
        putUnder(s, tObj.id, 'graveyard', me.id);
        if (!onBattlefield(s, tObj)) break;
        tObj.gained = ['haste'];
        tObj.exileOwn = me.id;
        log(s, `puts ${tObj.def.name} onto the battlefield with haste`);
        break;
      }
      case 'handAtEnd': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (c && !c.isToken && player(s, c.owner).graveyard.includes(c.id)) s.handBacks = [...(s.handBacks ?? []), { id: c.id, to: me.id, at: c.moves ?? 0 }];
        break;
      }
      case 'raisePicks': {
        const cards = [...(tObj ? [tObj] : []), ...livePicks(s, item)].filter((c) => player(s, c.owner).graveyard.includes(c.id));
        for (const c of cards) {
          c.bonusMinus = e.minus;
          putUnder(s, c.id, 'graveyard', me.id);
        }
        if (cards.length) log(s, `puts ${cards.map((c) => c.def.name).join(', ')} onto the battlefield`);
        break;
      }
      case 'untapSelf': {
        const src = selfOnField(s, item);
        if (src) untap(s, src);
        break;
      }
      case 'chargeSelf': {
        const src = selfOnField(s, item);
        if (src) addCharge(s, src, e.n);
        break;
      }
      case 'annihilator': {
        const q = tPlayer;
        if (!q || q.eliminated) break;
        // The least useful first: spare tokens, then lands and small permanents.
        const pool = q.battlefield.map((id) => obj(s, id)).filter((o) => canSac(s, o)).sort((a, b) => sacWorth(s, a) - sacWorth(s, b) || a.id - b.id).map((o) => o.id);
        if (pool.length <= e.n) sacTogether(s, q, pool);
        else {
          askCards(s, q.id, item.sourceName, 'annihilate', pool, pool.slice(0, e.n), e.n, { exact: true, ...rest });
          return;
        }
        break;
      }
      case 'giveAnnihilator':
        for (const id of me.battlefield) {
          const c = obj(s, id);
          if (!isCreature(c) || !matches(s, c, e.filter)) continue;
          c.tmpAnni = [...(c.tmpAnni ?? []), e.n];
          if (e.keywords) c.tempKeywords = [...c.tempKeywords, ...e.keywords];
        }
        break;
      case 'experience':
        me.experience = (me.experience ?? 0) + e.n;
        log(s, `P${me.id} gets ${e.n === 1 ? 'an experience counter' : `${e.n} experience counters`} (${me.experience})`);
        break;
      case 'copyAllMine': {
        const mine = s.stack.filter((it) => it.controller === me.id && it !== item && !it.mana);
        for (const it of mine) if ((isSpellItem(it) || it.copy?.of === 'spell') && s.stack.includes(it)) copyStackSpell(s, it.objectId === undefined ? { ...it, objectId: it.source } : it, me.id);
        for (const it of mine) if (!isSpellItem(it) && it.copy?.of !== 'spell' && s.stack.includes(it)) copyTriggerItem(s, it, 1);
        break;
      }
      case 'protectColors':
        for (const c of e.each ? me.battlefield.map((id) => obj(s, id)).filter((o) => isCreature(o)) : tObj && onBattlefield(s, tObj) ? [tObj] : []) c.tmpProtection = [...new Set([...(c.tmpProtection ?? []), ...COLORS])];
        break;
      case 'obliterate': {
        const chosen = e.chosen ?? [];
        // In turn order, starting with the active player (101.4).
        const next = apnap(s).map((q) => q.id).find((q) => !chosen.some(([seat]) => seat === q));
        if (next !== undefined) {
          const worth = (c: Color) => player(s, next).battlefield.map((id) => obj(s, id)).filter((o) => { const cs = colorsNow(o); return cs.length === 1 && cs[0] === c; }).reduce((n, o) => n + 1 + cardWorth(o), 0);
          const best = [...COLORS].sort((a, b) => worth(b) - worth(a) || COLORS.indexOf(a) - COLORS.indexOf(b))[0] as Color;
          askName(s, next, item.sourceName, 'obliterate', COLORS.map((c) => COLOR_NAMES[c]), COLORS.indexOf(best), { resume: { item: withEffect(item, i, { k: 'obliterate', chosen }), next: i } });
          return;
        }
        const gone = s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield.map((id) => obj(s, id)).filter((o) => {
          const cs = colorsNow(o);
          return cs.length > 0 && !(cs.length === 1 && cs[0] === chosen.find(([seat]) => seat === q.id)?.[1]);
        }));
        for (const o of gone) if (onBattlefield(s, o)) move(s, o.id, 'battlefield', 'exile');
        log(s, `exiles ${gone.length} permanent${gone.length === 1 ? '' : 's'} (${item.sourceName})`);
        break;
      }
      case 'benthic': {
        const seats = e.seats ?? apnap(s).map((q) => q.id).filter((q) => q !== me.id);
        const chosen = e.chosen ?? [];
        const seat = seats.find((q) => !player(s, q).eliminated && player(s, q).battlefield.some((id) => isCreature(obj(s, id))));
        if (seat !== undefined) {
          const left = seats.slice(seats.indexOf(seat) + 1);
          const cs = player(s, seat).battlefield.map((id) => obj(s, id)).filter((o) => isCreature(o)).sort((a, b) => creatureStats(s, b)[0] + creatureStats(s, b)[1] - creatureStats(s, a)[0] - creatureStats(s, a)[1] || a.id - b.id);
          if (cs.length > 1) {
            askCards(s, me.id, item.sourceName, 'benthic', cs.map((c) => c.id), [(cs[0] as GameObject).id], 1, { exact: true, resume: { item: withEffect(item, i, { k: 'benthic', chosen, seats: left }), next: i } });
            return;
          }
          runEffects(s, withEffect(item, i, { k: 'benthic', chosen: [...chosen, (cs[0] as GameObject).id], seats: left }), i);
          return;
        }
        const models = chosen.map((id) => obj(s, id)).filter((o) => onBattlefield(s, o));
        if (models.length > 1) {
          const best = [...models].sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id)[0] as GameObject;
          askCards(s, me.id, item.sourceName, 'benthicModel', models.map((o) => o.id), [best.id], 1, { exact: true, carry: chosen, ...rest });
          return;
        }
        if (models[0]) benthicToken(s, me, models[0], models);
        break;
      }
      case 'aberration': {
        const weak = me.battlefield.map((id) => obj(s, id)).filter((o) => isCreature(o) && canSac(s, o) && matches(s, o, { maxBaseEither: 1 })).sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id);
        if (!weak.length) break;
        const best = weak.filter((o) => { const [p1, t1] = creatureStats(s, o); return p1 + t1 < 8 && !o.isCommander && cardWorth(o) < 5; }).map((o) => o.id);
        askCards(s, me.id, item.sourceName, 'aberration', weak.map((o) => o.id), best, weak.length, rest);
        return;
      }
      case 'mindrender': {
        const q = tPlayer;
        if (!q || q.eliminated) break;
        let found: number | undefined;
        while (q.library.length && found === undefined) {
          const top = q.library[q.library.length - 1] as number;
          move(s, top, 'library', 'exile');
          if (obj(s, top).def.type !== 'land') found = top;
        }
        if (found === undefined) break;
        log(s, `P${q.id} exiles ${obj(s, found).def.name} (${item.sourceName})`);
        const life = manaValue(obj(s, found).def.cost);
        if (askFreeCast(s, me, found, item.sourceName, { no: 'exile', ...(life ? { life } : {}) }, rest.resume)) return;
        break;
      }
      case 'discord': {
        const foes = battlefieldCreatures(s).filter((c) => c.owner !== me.id && !c.tapped);
        const odd = foes.filter((c) => manaValue(c.def.cost) % 2 === 1).length;
        askName(s, me.id, item.sourceName, 'discord', ['Odd', 'Even'], odd > foes.length - odd ? 0 : 1, rest);
        return;
      }
      case 'stripCounters': {
        let n = 0;
        if (tPlayer) {
          n = (tPlayer.poison ?? 0) + (tPlayer.experience ?? 0);
          if (tPlayer.poison) tPlayer.poison = 0;
          if (tPlayer.experience) tPlayer.experience = 0;
        } else if (tObj && onBattlefield(s, tObj)) {
          for (const k of kindsOn(tObj)) for (let left = countKind(tObj, k); left > 0; left--) {
            dropCounter(tObj, k);
            n++;
          }
        }
        if (n) {
          log(s, `removes ${n} counter${n === 1 ? '' : 's'}: the next spell this turn costs {${n}} less`);
          me.nextSpellCut = { turn: s.turn, n: (me.nextSpellCut?.turn === s.turn ? me.nextSpellCut.n : 0) + n };
        }
        break;
      }
      case 'blinkTarget': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const home = tObj.realOwner ?? tObj.owner;
        move(s, tObj.id, 'battlefield', 'exile');
        if (!player(s, home).exile.includes(tObj.id)) break;
        move(s, tObj.id, 'exile', 'battlefield');
        if (e.tapped && onBattlefield(s, tObj)) tObj.tapped = true;
        break;
      }
      case 'switchUpTo': {
        const cs = battlefieldCreatures(s).filter((c) => c.owner === me.id || !shielded(c, me.id));
        if (!cs.length) break;
        const gain = (c: GameObject) => { const [p1, t1] = creatureStats(s, c); return c.owner === me.id ? (t1 > p1 && p1 > 0 ? t1 - p1 : 0) : p1 <= 0 ? 20 + t1 : 0; };
        const order = [...cs].sort((a, b) => gain(b) - gain(a) || Number(b.owner === me.id) - Number(a.owner === me.id) || a.id - b.id);
        askCards(s, me.id, item.sourceName, 'switchPT', order.map((c) => c.id), order.filter((c) => gain(c) > 0).map((c) => c.id), order.length, rest);
        return;
      }
      case 'uginExile': {
        const top = me.library[me.library.length - 1];
        if (top !== undefined) {
          move(s, top, 'library', 'exile');
          if (me.exile.includes(top)) obj(s, top).faceDown = me.id;
        }
        const spirit = newObject(s, { id: 'token:Spirit', name: 'Spirit', type: 'creature', typeLine: 'Token Creature — Spirit', cost: { generic: 0 }, power: 2, toughness: 2, colors: [] }, me.id, true);
        place(s, spirit.id, 'battlefield', 'stack');
        if (top !== undefined && me.exile.includes(top)) for (const t of me.battlefield.map((id) => obj(s, id)).filter((o) => o.id >= spirit.id && o.def.id === 'token:Spirit')) t.releases = { id: top, at: obj(s, top).moves ?? 0, by: me.id };
        break;
      }
      case 'release': {
        const c = s.objects[e.id];
        const q = c ? player(s, c.owner) : undefined;
        if (!c || !q || (c.moves ?? 0) !== e.at || !q.exile.includes(c.id)) break;
        c.faceDown = undefined;
        move(s, c.id, 'exile', 'hand');
        break;
      }
      case 'monument': {
        const cs = me.battlefield.map((id) => obj(s, id)).filter((o) => isCreature(o) && canSac(s, o)).sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id);
        if (cs.length > 1) {
          askCards(s, me.id, item.sourceName, 'monument', cs.map((c) => c.id), [(cs[0] as GameObject).id], 1, { exact: true, ...rest });
          return;
        }
        if (cs.length) sacTogether(s, me, [(cs[0] as GameObject).id]);
        else {
          const src = selfOnField(s, item);
          if (src && canSac(s, src)) sacTogether(s, me, [src.id]);
        }
        break;
      }
      case 'sower': {
        const q = tPlayer;
        if (!q || q.eliminated) break;
        const n = Math.min(4, q.library.length);
        for (let k = 0; k < n; k++) move(s, q.library[q.library.length - 1] as number, 'library', 'exile');
        const lands = q.exile.filter((id) => obj(s, id).def.type === 'land' && obj(s, id).faceDown === undefined);
        if (!lands.length) break;
        askCards(s, me.id, item.sourceName, 'sower', lands, lands, lands.length, rest);
        return;
      }
      case 'returnBlast': {
        const card = s.objects[item.source];
        if (!card || !player(s, card.owner).graveyard.includes(card.id)) break;
        move(s, card.id, 'graveyard', 'exile');
        if (player(s, card.owner).graveyard.includes(card.id)) break;
        runEffects(s, { ...item, ability: { effects: [{ k: 'sweep', filter: { creatureNow: true }, n: e.n } as Effect] } }, 0);
        break;
      }
      case 'process': {
        const cards = s.players.filter((q) => q.id !== me.id).flatMap((q) => q.exile).filter((id) => obj(s, id).owner !== me.id && obj(s, id).faceDown === undefined);
        // "If you do": with fewer than that many cards nothing is countered.
        if (cards.length < e.n) return;
        if (cards.length > e.n) {
          const dull = [...cards].sort((a, b) => cardWorth(obj(s, a)) - cardWorth(obj(s, b)) || a - b);
          askCards(s, me.id, item.sourceName, 'process', dull, dull.slice(0, e.n), e.n, { exact: true, ...rest });
          return;
        }
        processCards(s, cards);
        break;
      }
      case 'exileTopCard': {
        const q = e.target ? tPlayer : me;
        if (!q || q.eliminated) break;
        for (let k = 0; k < e.n && q.library.length; k++) {
          const top = q.library[q.library.length - 1] as number;
          log(s, `exiles ${obj(s, top).def.name} from the top of P${q.id}'s library`);
          move(s, top, 'library', 'exile');
        }
        break;
      }
      case 'sufferPast': {
        const cards = (item.picks ?? []).filter((id) => id >= 0 && s.objects[id] && player(s, obj(s, id).owner).graveyard.includes(id));
        for (const id of cards) move(s, id, 'graveyard', 'exile');
        if (!cards.length) break;
        if (tPlayer && !tPlayer.eliminated) loseLife(s, tPlayer.id, cards.length);
        gainLife(s, me.id, cards.length);
        break;
      }
      case 'borrow': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        if (tObj.owner !== me.id) gainControl(s, tObj, me.id);
        if (e.untap) untap(s, tObj);
        if (e.haste) tObj.tempKeywords = [...tObj.tempKeywords, 'haste'];
        if (e.keywords) tObj.tempKeywords = [...tObj.tempKeywords, ...e.keywords];
        if (e.annihilator) tObj.tmpAnni = [...(tObj.tmpAnni ?? []), e.annihilator];
        if (e.addType) tObj.tmpTypes = [...(tObj.tmpTypes ?? []), e.addType];
        if (tObj.realOwner !== undefined) tObj.returnTurn2 = e.untilNext ? nextOwnTurn(s, me.id) : s.turn;
        if (e.noSac) tObj.noSacUntil = e.untilNext ? nextOwnTurn(s, me.id) : s.turn;
        break;
      }
      case 'goadNoBlock': {
        if (!tObj || !onBattlefield(s, tObj) || !isCreature(tObj)) break;
        tObj.goaded = { by: me.id, until: nextOwnTurn(s, me.id) };
        tObj.tempKeywords = [...tObj.tempKeywords, 'cantBlock'];
        log(s, `goads ${tObj.def.name}`);
        break;
      }
      case 'laserCopies':
      case 'lokiCopy': {
        const combat = s.combat;
        const att = combat?.attackers.find((a) => a.id === item.source);
        const model = e.k === 'lokiCopy' ? tObj : s.objects[item.source];
        if (!combat || !att || !model || !onBattlefield(s, model)) break;
        const n = e.k === 'lokiCopy' ? 1 : me.discarded?.turn === s.turn ? me.discarded.ids.length : 0;
        const def = applyCopyMods({ ...copiable(model) }, { nonLegendary: true, ...(e.k === 'lokiCopy' ? { addTypes: ['Illusion'] } : {}) });
        for (let k = 0; k < n; k++) {
          const copy = newObject(s, def, me.id, true);
          place(s, copy.id, 'battlefield', 'stack');
          copy.tapped = true;
          copy.exileEnd = true;
          combat.attackers.push({ id: copy.id, target: att.target });
        }
        if (n) log(s, `creates ${n} attacking token cop${n === 1 ? 'y' : 'ies'} of ${def.name}`);
        break;
      }
      case 'damageUpToKicked': {
        const src = selfOnField(s, item);
        const x = src?.xPaid ?? 0;
        if (!src || !x) break;
        const power = Math.max(0, creatureStats(s, src)[0]);
        const all = enumTargets(s, 'any', me.id, src.id, false).flatMap((t) => (t.t === 'player' ? [-(t.id + 1)] : t.t === 'object' ? [t.id] : []));
        const kills = battlefieldCreatures(s).filter((c) => all.includes(c.id) && c.owner !== me.id && wardOk(s, c, me.id) && creatureStats(s, c)[1] - c.damage <= power).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id).map((c) => c.id);
        const foes = s.players.filter((q) => q.id !== me.id && all.includes(-(q.id + 1))).sort((a, b) => a.life - b.life || a.id - b.id).map((q) => -(q.id + 1));
        const order = [...new Set([...kills, ...foes, ...all])];
        if (!order.length) break;
        askCards(s, me.id, item.sourceName, 'spread', order, [...kills, ...foes].slice(0, x), x, { source: src.id, n: power, ...rest });
        return;
      }
      case 'coinOfFate': {
        // Exile two creature cards from your graveyard (your choice); an opponent then chooses which goes to the bottom.
        const cards = me.graveyard.map((id) => obj(s, id)).filter((c) => c.def.type === 'creature').sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id);
        if (!cards.length) {
          setMonarch(s, me.id);
          break;
        }
        askCards(s, me.id, item.sourceName, 'coinExile', cards.map((c) => c.id), cards.slice(0, 2).map((c) => c.id), 2, { exact: true, resume: { item, next: i + 1 } });
        return;
      }
      case 'espers': {
        const gone: GameObject[] = [];
        for (const q of s.players) {
          if (q.id === me.id || q.eliminated) continue;
          for (const id of [...q.graveyard]) {
            gone.push(obj(s, id));
            move(s, id, 'graveyard', 'exile');
          }
        }
        // "When you do": the target is chosen as that ability goes on the stack (603.12).
        const creatures = gone.filter((c) => c.def.type === 'creature' && player(s, c.owner).exile.includes(c.id)).map((c) => c.id);
        const src = s.objects[item.source];
        if (creatures.length && src) queueTrigger(s, src, me.id, { on: 'cast', effects: [{ k: 'espersPick' }] }, undefined, undefined, undefined, undefined, creatures);
        break;
      }
      case 'espersPick': {
        const creatures = (item.cards ?? []).flatMap((id) => (s.objects[id] && player(s, obj(s, id).owner).exile.includes(id) ? [obj(s, id)] : [])).sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id);
        if (!creatures.length) break;
        askCards(s, me.id, item.sourceName, 'espers', creatures.map((c) => c.id), [(creatures[0] as GameObject).id], 1, rest);
        return;
      }
      case 'sacSelf': {
        const src = selfOnField(s, item);
        if (src) {
          fireOn(s, me.id, 'youSacrifice', undefined, undefined, src);
          move(s, src.id, 'battlefield', 'graveyard');
        }
        break;
      }
      case 'rejoin': {
        millCards(s, me, 3);
        // Starting with the next opponent, each opponent chooses a creature card in your graveyard not chosen yet.
        const creatures = me.graveyard.filter((id) => obj(s, id).def.type === 'creature').sort((a, b) => cardWorth(obj(s, a)) - cardWorth(obj(s, b)) || a - b);
        const opps = s.players.map((_, k) => s.players[(me.id + 1 + k) % s.players.length] as Player).filter((q) => q.id !== me.id && !q.eliminated).slice(0, creatures.length);
        if (!opps.length) break;
        opps.forEach((q, k) => askCards(s, q.id, item.sourceName, 'rejoin', creatures, creatures.slice(0, 1), 1, { exact: true, source: item.id, caster: me.id, ...(k === opps.length - 1 ? { resume: { item, next: i + 1 } } : {}) }));
        return;
      }
      case 'throw': {
        // You may sacrifice another nonland permanent: the engine's pick is the least valuable one (a token first).
        const others = me.battlefield.map((id) => obj(s, id)).filter((c) => c.id !== item.source && c.def.type !== 'land');
        if (!others.length) break;
        const best = others.filter((c) => !c.isCommander).sort((a, b) => Number(b.isToken) - Number(a.isToken) || permWorth(s, a) - permWorth(s, b) || a.id - b.id).slice(0, 1).map((c) => c.id);
        askCards(s, me.id, item.sourceName, 'throw', others.map((c) => c.id), best, 1, { resume: { item, next: i + 1 } });
        return;
      }
      case 'gogo': {
        const src = selfOnField(s, item);
        if (!src || !tObj || !onBattlefield(s, tObj) || tObj.id === src.id) break;
        // Only the name is its own: a copy of a nonlegendary creature isn't legendary.
        becomeCopy(s, src, tObj, false, { name: nameOf(src) }, true);
        for (const c of [src, tObj]) {
          c.modPower += 2;
          c.tempKeywords = [...c.tempKeywords, 'haste', 'mustAttack'];
        }
        log(s, `${(src.baseDef as CardDef).name} becomes a copy of ${tObj.def.name} until end of turn`);
        break;
      }
      case 'wheelMay': {
        // Each player, in turn order, may discard their hand and draw (the engine says yes with three cards or fewer).
        const order = s.players.map((_, k) => s.players[(me.id + k) % s.players.length] as Player).filter((q) => !q.eliminated);
        order.forEach((q, k) => askMay(s, q.id, item.sourceName, 'wheel', q.hand.length <= 3, { n: e.n, caster: me.id, ...(e.damage ? { damage: e.damage } : {}), ...(k === order.length - 1 ? { resume: { item, next: i + 1 } } : {}) }));
        return;
      }
      case 'strago': {
        const q = tPlayer;
        if (!q) break;
        let found: number | undefined;
        while (q.library.length) {
          const id = q.library.pop() as number;
          place(s, id, 'exile', 'library');
          const t = obj(s, id).def.type;
          if (t === 'instant' || t === 'sorcery' || t === 'creature') {
            found = id;
            break;
          }
        }
        if (found === undefined) break;
        const c = obj(s, found);
        if (askFreeCast(s, me, found, item.sourceName, { no: 'exile', ...(c.def.type === 'creature' ? { haste: true, sacEnd: true } : {}) }, rest.resume)) return;
        break;
      }
      case 'valigarmandaExile': {
        let last: PendingUpTo | undefined;
        for (const q of s.players) {
          if (q.eliminated) continue;
          const cards = q.graveyard.map((id) => obj(s, id)).filter((c) => c.def.type === 'instant' || c.def.type === 'sorcery').sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id).map((c) => c.id);
          if (!cards.length) continue;
          askCards(s, me.id, item.sourceName, 'valigarmanda', cards, cards.slice(0, 1), 1, { exact: true, source: item.source });
          last = s.upToAsks[s.upToAsks.length - 1];
        }
        if (!last) break;
        last.resume = rest.resume;
        return;
      }
      case 'valigarmandaCast': {
        const src = s.objects[item.source];
        const lore = src ? loreOf(src) : 0;
        if (lore > 0) runAbility(s, { ...item, ability: { effects: [{ k: 'addPool', mana: { R: lore } }] } });
        for (const id of src?.stash ?? []) {
          const c = s.objects[id];
          if (c && player(s, c.owner).exile.includes(id)) c.impulse = { until: s.turn, by: me.id, anyMana: true };
        }
        break;
      }
      case 'kefka': {
        const cast: GameObject[] = [];
        for (const q of s.players) {
          if (q.id === me.id || q.eliminated || !q.graveyard.length) continue;
          const id = q.graveyard[Math.floor(rand(s) * q.graveyard.length)] as number;
          move(s, id, 'graveyard', 'exile');
          log(s, `exiles ${obj(s, id).def.name} at random (${item.sourceName})`);
          if (obj(s, id).def.type !== 'land') cast.push(obj(s, id));
        }
        // Any number of them may be cast: each is its own question.
        let asked = false;
        for (const c of cast) asked = askFreeCast(s, me, c.id, item.sourceName, { no: 'exile', loseMv: true }) || asked;
        // The rest of the ability goes on after the last question.
        if (asked) (s.upToAsks[s.upToAsks.length - 1] as PendingUpTo).resume = rest.resume;
        if (asked) return;
        break;
      }
      case 'mug': {
        const group = s.nextItemId;
        let land = false;
        for (const q of s.players) {
          if (q.eliminated) continue;
          const id = q.library[q.library.length - 1];
          millCards(s, q, 1);
          if (id === undefined || !q.graveyard.includes(id)) continue;
          const c = obj(s, id);
          if (c.def.type === 'land') land = true;
          else c.gyCastBy = { player: me.id, turn: s.turn, group };
        }
        if (land) makeTreasure(s, me, false);
        break;
      }
      case 'mogDance': {
        for (let k = 0; k < s.players.length; k++) {
          const q = s.players[(me.id + k) % s.players.length] as Player;
          if (q.eliminated || !q.hand.length) continue;
          askDiscard(s, q, 1, { draw: 1, optional: true, mog: me.id });
        }
        break;
      }
      case 'coinTreasure': {
        const win = rand(s) < 0.5;
        log(s, `flips a coin and ${win ? 'wins' : 'loses'}`);
        if (win) for (let k = 0; k < 2; k++) makeTreasure(s, me, true);
        break;
      }
      case 'blackjack': {
        const def: CardDef = { id: 'token:The Blackjack', name: 'The Blackjack', type: 'creature', typeLine: 'Legendary Artifact — Vehicle', cost: { generic: 0 }, power: 3, toughness: 3, keywords: ['flying'], colors: [], legendary: true, vehicle: true, activated: [{ tap: false, crew: 2, effects: [{ k: 'crew' }] }] };
        place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
        break;
      }
      case 'tragic': {
        // For each player, the caster chooses an artifact, a creature, an enchantment and a planeswalker they keep.
        const kinds = ['artifact', 'creature', 'enchantment', 'planeswalker'] as const;
        const asks: [number, number[], number][] = [];
        for (const q of s.players) {
          if (q.eliminated) continue;
          for (const kind of kinds) {
            const of = q.battlefield.map((id) => obj(s, id)).filter((c) => c.def.type !== 'land' && isKind(s, c, kind));
            if (!of.length) continue;
            of.sort((a, b) => (q.id === me.id ? permWorth(s, b) - permWorth(s, a) : permWorth(s, a) - permWorth(s, b)) || a.id - b.id);
            asks.push([q.id, of.map((c) => c.id), (of[0] as GameObject).id]);
          }
        }
        if (!asks.length) break;
        asks.forEach(([, ids, best], k) => askCards(s, me.id, item.sourceName, 'tragic', ids, [best], 1, { exact: true, source: item.id, ...(k === asks.length - 1 ? { resume: { item, next: i + 1 } } : {}) }));
        return;
      }
      case 'keepTwo': {
        const q = tPlayer;
        if (!q) break;
        const cs = q.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c)).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        if (cs.length <= 2) break;
        s.upToAsks.push({ player: q.id, sourceName: item.sourceName, what: 'keep', best: cs.slice(0, 2).map((c) => c.id), candidates: cs.map((c) => c.id), max: 2, n: 0, chosen: [] });
        break;
      }
      case 'riseAll': {
        for (const q of s.players) {
          for (const id of [...q.graveyard]) {
            const c = obj(s, id);
            if (c.def.type !== 'creature') continue;
            putUnder(s, id, 'graveyard', me.id);
          }
        }
        break;
      }
      case 'gearhulk': {
        const q = tPlayer;
        if (!q || q.eliminated) break;
        // The opponent decides (the engine lets you draw when they are at 12 life or less).
        askMay(s, q.id, item.sourceName, 'gearhulk', q.life <= 12, { caster: me.id, source: item.source, resume: { item, next: i + 1 } });
        return;
      }
      case 'exileSameName': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const q = player(s, tObj.owner);
        const name = tObj.def.name;
        move(s, tObj.id, 'battlefield', 'exile');
        for (const id of [...q.battlefield]) {
          const c = obj(s, id);
          if (c.isToken && c.def.name === name) move(s, id, 'battlefield', 'exile');
        }
        break;
      }
      case 'jail': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const id = tObj.id;
        move(s, id, 'battlefield', 'exile');
        const c = s.objects[id];
        if (c && player(s, c.owner).exile.includes(id)) c.jailedBy = me.id;
        break;
      }
      case 'demolish': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const q = player(s, tObj.owner);
        move(s, tObj.id, 'battlefield', 'graveyard');
        rampLands(s, q, { k: 'ramp', n: 1, tapped: false }, item.sourceName);
        rampLands(s, me, { k: 'ramp', n: 1, tapped: false }, item.sourceName);
        break;
      }
      case 'phoenixDown': {
        if (!tObj) break;
        if (me.graveyard.includes(tObj.id)) {
          move(s, tObj.id, 'graveyard', 'battlefield');
          if (onBattlefield(s, tObj)) tObj.tapped = true;
        } else if (onBattlefield(s, tObj)) move(s, tObj.id, 'battlefield', 'exile');
        break;
      }
      case 'destroyOppNonland': {
        const doomed: GameObject[] = [];
        for (const q of s.players) if (q.id !== me.id) for (const id of q.battlefield) if (obj(s, id).def.type !== 'land' && !savedFromDestroy(obj(s, id))) doomed.push(obj(s, id));
        const creatures = doomed.filter((c) => isCreature(c));
        destroyCreatures(s, creatures);
        for (const c of doomed) if (!creatures.includes(c) && onBattlefield(s, c)) move(s, c.id, 'battlefield', 'graveyard');
        break;
      }
      case 'discardHandDraw': {
        const tossed = [...me.hand];
        for (const id of tossed) move(s, id, 'hand', 'graveyard');
        discarded(s, me, tossed);
        for (let k = 0; k < e.n; k++) draw(s, me);
        break;
      }
      case 'damageBestAny': {
        const all = enumTargets(s, 'any', me.id, item.source, true).flatMap((x) => (x.t === 'player' ? [-(x.id + 1)] : x.t === 'object' ? [x.id] : []));
        if (!all.length) break;
        const kills = battlefieldCreatures(s).filter((c) => c.owner !== me.id && all.includes(c.id) && wardOf(s, c) === 0 && !hasKeyword(c, 'indestructible') && creatureStats(s, c)[1] - c.damage <= e.n).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id).map((c) => c.id);
        const foes = s.players.filter((q) => all.includes(-(q.id + 1)) && q.id !== me.id).sort((a, b) => a.life - b.life || a.id - b.id).map((q) => -(q.id + 1));
        const order = [...new Set([...kills, ...foes, ...all])];
        askCards(s, me.id, item.sourceName, 'spread', order, order.slice(0, 1), 1, { exact: true, source: item.source, n: e.n, ...rest });
        return;
      }
      case 'powerToEachOpp': {
        const src = selfOnField(s, item);
        const n = src ? Math.max(0, creatureStats(s, src)[0]) : 0;
        if (n > 0) for (const q of s.players) if (q.id !== me.id && !q.eliminated) damagePlayer(s, q.id, n, me.id, item.source);
        break;
      }
      case 'monarchTarget': {
        if (tPlayer && !tPlayer.eliminated) setMonarch(s, tPlayer.id);
        break;
      }
      case 'damageSubjectByPower': {
        const src = selfOnField(s, item);
        const sj = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!src || !sj || !onBattlefield(s, sj)) break;
        const n = Math.max(0, creatureStats(s, src)[0]);
        hurtObject(s, sj, n, src.id, src.owner);
        break;
      }
      case 'destroyAllExcept': {
        for (const q of s.players) for (const id of [...q.battlefield]) {
          const c = obj(s, id);
          if (e.types.some((ty) => (ty === 'artifact' ? isArtifact(c.def) : c.def.type === ty)) || savedFromDestroy(c)) continue;
          move(s, id, 'battlefield', 'graveyard');
        }
        break;
      }
      case 'soldiersPerCounters': {
        const src = selfOnField(s, item);
        const n = src ? src.counters : 0;
        if (n > 0) runAbility(s, { ...item, ability: { effects: [{ k: 'token', n, power: 1, toughness: 1, name: 'Soldier', colors: ['W'] }] } });
        break;
      }
      case 'pumpBySourcePower': {
        const src = s.objects[item.source];
        if (!src || !tObj || !onBattlefield(s, tObj)) break;
        tObj.modPower += Math.max(0, creatureStats(s, src)[0]);
        if (e.keywords) tObj.tempKeywords = [...tObj.tempKeywords, ...e.keywords];
        break;
      }
      case 'wrathGain': {
        const all = battlefieldCreatures(s);
        const before = all.filter((c) => onBattlefield(s, c)).length;
        destroyCreatures(s, all);
        const gone = before - all.filter((c) => onBattlefield(s, c)).length;
        if (gone > 0) gainLife(s, me.id, gone);
        break;
      }
      case 'grantAttackers': {
        const src = s.objects[item.source];
        const bonus = e.sourcePower && src ? Math.max(0, creatureStats(s, src)[0]) : 0;
        for (const a of s.combat?.attackers ?? []) {
          const c = s.objects[a.id];
          if (!c || !onBattlefield(s, c) || c.owner !== me.id || (e.others && c.id === item.source)) continue;
          if (e.modified && !matches(s, c, { modified: true })) continue;
          if (e.keywords) c.tempKeywords = [...c.tempKeywords, ...e.keywords];
          c.modPower += bonus;
        }
        break;
      }
      case 'countersSubject': {
        const sj = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (sj && onBattlefield(s, sj)) addCounters(s, sj, e.n, me.id);
        break;
      }
      case 'countersSelfX': {
        const src = selfOnField(s, item);
        if (src) addCounters(s, src, item.x ?? 0, me.id);
        break;
      }
      case 'westCoast': {
        const x = item.x ?? 0;
        for (let k = 0; k < x; k++) draw(s, me);
        if (x < 5) break;
        const heroes = me.hand.map((id) => obj(s, id)).filter((c) => subs(c).includes('Hero') && c.def.type !== 'land' && freeCastable(s, me, c)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id);
        if (!heroes.length) break;
        askCards(s, me.id, item.sourceName, 'westCoast', heroes.map((c) => c.id), [(heroes[0] as GameObject).id], 1, { zone: 'hand', resume: { item, next: i + 1 } });
        return;
      }
      case 'poolX': {
        const n = item.x ?? 0;
        if (n <= 0) break;
        // Photon: the player names the colour; the engine's pick is the one their hand needs most.
        const color = bestPoolColor(s, me);
        askName(s, me.id, item.sourceName, 'poolColor', COLORS.map((c) => COLOR_NAMES[c]), COLORS.indexOf(color), { n, source: item.source, resume: { item, next: i + 1 } });
        return;
      }
      case 'loveBattle': {
        for (const a of s.combat?.attackers ?? []) {
          const c = s.objects[a.id];
          if (!c || c.owner !== me.id || !onBattlefield(s, c)) continue;
          c.tempKeywords = [...c.tempKeywords, 'firstStrike'];
          c.loveTurn = s.turn;
        }
        draw(s, me);
        break;
      }
      case 'witch': {
        const src = s.objects[item.source];
        const top = me.library.splice(Math.max(0, me.library.length - 2), 2);
        for (const id of top) place(s, id, 'exile', 'library');
        if (src) src.witchIds = [...(src.witchIds ?? []), ...top];
        const pool = (src?.witchIds ?? top).filter((id) => me.exile.includes(id)).map((id) => obj(s, id));
        const cards = pool.filter((c) => c.def.type !== 'land' && (subs(c).includes('Hero') || c.def.type !== 'creature') && freeCastable(s, me, c)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id);
        if (!cards.length) break;
        askCards(s, me.id, item.sourceName, 'witch', cards.map((c) => c.id), [(cards[0] as GameObject).id], 1, { source: item.source, resume: { item, next: i + 1 } });
        return;
      }
      case 'fromHandToField': {
        const cards = me.hand.map((id) => obj(s, id)).filter((c) => matches(s, c, e.filter)).sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id);
        if (!cards.length) break;
        askCards(s, me.id, item.sourceName, 'heroToField', cards.map((c) => c.id), [(cards[0] as GameObject).id], 1, { zone: 'hand', resume: { item, next: i + 1 } });
        return;
      }
      case 'regrowFiltered': {
        const cards = me.graveyard.map((id) => obj(s, id)).filter((c) => matches(s, c, e.filter)).sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id).map((c) => c.id);
        if (!cards.length) break;
        askCards(s, me.id, item.sourceName, 'regrow', cards, cards.slice(0, 1), 1, { exact: true, ...rest });
        return;
      }
      case 'returnAttacking': {
        const src = s.objects[item.source];
        if (!src || !me.graveyard.includes(src.id) || !s.combat) break;
        move(s, src.id, 'graveyard', 'battlefield');
        if (!onBattlefield(s, src)) break;
        src.tapped = true;
        const cmd = s.combat.attackers.find((a) => obj(s, a.id).isCommander && obj(s, a.id).owner === me.id);
        const target = cmd?.target ?? s.combat.attackers[0]?.target;
        if (target !== undefined) s.combat.attackers = [...s.combat.attackers, { id: src.id, target }];
        break;
      }
      case 'phaseOutSelf': {
        const src = selfOnField(s, item);
        if (src) phaseOut(s, [src.id]);
        break;
      }
      case 'perOppDestroy': {
        for (const q of s.players) {
          if (q.id === me.id || q.eliminated) continue;
          const cs = q.battlefield.map((id) => obj(s, id)).filter((o) => (!e.filter || matches(s, o, e.filter)) && !shielded(o, me.id) && !protectedFrom(o, s.objects[item.source], s)).sort((a, b) => Number(wardOk(s, b, me.id)) - Number(wardOk(s, a, me.id)) || cardWorth(b) - cardWorth(a) || a.id - b.id).map((o) => o.id);
          if (cs.length) s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'destroy', zoneOf: q.id, best: cs.slice(0, 1), candidates: cs, max: 1, n: 1, chosen: [] });
        }
        break;
      }
      case 'destroyArtEnch': {
        for (const q of s.players) for (const id of [...q.battlefield]) {
          const c = obj(s, id);
          if ((isArtifact(c.def) || c.def.type === 'enchantment' || /\bEnchantment\b/.test(c.def.typeLine ?? '')) && !savedFromDestroy(c)) move(s, id, 'battlefield', 'graveyard');
        }
        break;
      }
      case 'transform': {
        const src = selfOnField(s, item);
        if (!src) break;
        const need = e.if;
        if (need?.lands !== undefined && me.battlefield.filter((id) => obj(s, id).def.type === 'land').length < need.lands) break;
        if (need?.gyCards !== undefined && me.graveyard.length < need.gyCards) break;
        if (need?.targetCounters !== undefined && (!tObj || !onBattlefield(s, tObj) || tObj.counters < need.targetCounters)) break;
        if (e.next) src.turnOver = true;
        else if (e.exile) returnTransformed(s, src);
        else if (turnOver(s, src) && e.untap) untap(s, src);
        break;
      }
      case 'landThisTurn':
        me.moreLands = (me.moreLands ?? 0) + e.n;
        break;
      case 'loseTargetMv':
        if (tObj) loseLife(s, me.id, manaValue(tObj.def.cost));
        break;
      case 'exileMatching':
        for (const q of s.players) for (const id of [...q.battlefield]) if (s.objects[id] && matches(s, obj(s, id), e.filter)) move(s, id, 'battlefield', 'exile');
        break;
      case 'treasureMap': {
        const src = selfOnField(s, item);
        if (!src || (src.charge ?? 0) < 3) break;
        src.charge = undefined;
        turnOver(s, src);
        for (let k = 0; k < 3; k++) makeTreasure(s, me, false);
        break;
      }
      case 'journey': {
        const dead = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (dead && player(s, dead.owner).graveyard.includes(dead.id)) {
          putUnder(s, dead.id, 'graveyard', me.id);
        }
        const src = s.objects[item.source];
        if (src?.def.back && player(s, src.owner).graveyard.includes(src.id)) {
          backUp(src);
          move(s, src.id, 'graveyard', 'battlefield');
        }
        break;
      }
      case 'untapFromCombat':
        if (tObj && onBattlefield(s, tObj)) {
          untap(s, tObj);
          if (s.combat) {
            s.combat.attackers = s.combat.attackers.filter((a) => a.id !== tObj.id);
            s.combat.blocks = s.combat.blocks.filter((b) => b.attacker !== tObj.id);
          }
        }
        break;
      case 'millTake': {
        const milled = me.library.slice(-e.n).reverse();
        for (const id of milled) move(s, id, 'library', 'graveyard');
        const fits = milled.map((id) => s.objects[id]).filter((c): c is GameObject => !!c && me.graveyard.includes(c.id) && matches(s, c, e.filter)).sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id);
        if (!fits.length) break;
        if (e.field) {
          // Mole Module: onto the battlefield, or nothing.
          s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'toBattlefield', zone: 'graveyard', best: [(fits[0] as GameObject).id], candidates: fits.map((c) => c.id), max: 1, n: 1, chosen: [], ...rest });
          return;
        }
        askCards(s, me.id, item.sourceName, 'regrow', fits.map((c) => c.id), [(fits[0] as GameObject).id], 1, { exact: true, ...rest });
        return;
      }
      case 'regrowAll':
        for (const id of [...me.graveyard]) if (matches(s, obj(s, id), e.filter)) move(s, id, 'graveyard', 'hand');
        break;
      case 'shuffleGraveyards':
        for (const q of s.players) {
          if (q.eliminated) continue;
          for (const id of [...q.graveyard]) move(s, id, 'graveyard', 'library');
          shuffleInPlace(q.library, () => rand(s));
        }
        break;
      case 'giftReturn': {
        const src = s.objects[item.source];
        const dead = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!dead) break;
        const owner = player(s, dead.realOwner ?? dead.owner);
        if (!owner.graveyard.includes(dead.id)) break;
        move(s, dead.id, 'graveyard', 'battlefield');
        if (src && onBattlefield(s, dead)) src.giftFor = dead.id;
        break;
      }
      case 'palisade': {
        const counts = new Map<string, number>();
        for (const id of me.battlefield) if (isCreature(obj(s, id))) for (const t of subs(obj(s, id))) counts.set(t, (counts.get(t) ?? 0) + 1);
        const named = item.objectId !== undefined ? s.objects[item.objectId]?.chosen : undefined;
        const type = named ?? [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
        for (const c of battlefieldCreatures(s)) if (!type || !subs(c).includes(type)) move(s, c.id, 'battlefield', 'hand');
        log(s, `chooses ${type ?? 'no type'} (${item.sourceName})`);
        break;
      }
      case 'hasteOnlyBlock': {
        if (tObj && onBattlefield(s, tObj)) tObj.hasteOnlyTurn = s.turn;
        break;
      }
      case 'heroicSacrifice': {
        if (tObj && onBattlefield(s, tObj) && tObj.owner === me.id) me.redirect = { turn: s.turn, id: tObj.id, by: item.source };
        break;
      }
      case 'arcaneDenial': {
        if (!tgt || tgt.t !== 'item') break;
        const spellItem = s.stack.find((i) => i.id === tgt.id);
        const victim = spellItem ? player(s, spellItem.controller) : undefined;
        runAbility(s, { ...item, ability: { target: 'spell', effects: [{ k: 'counter' }] } });
        if (victim && !victim.eliminated) victim.upkeepDraws = { turn: s.turn + 1, n: victim.upkeepDraws?.n ?? 0, may: (victim.upkeepDraws?.may ?? 0) + 2 };
        me.upkeepDraws = { ...me.upkeepDraws, turn: s.turn + 1, n: (me.upkeepDraws?.n ?? 0) + 1 };
        break;
      }
      case 'rescue': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const art = isArtifact(tObj.def);
        move(s, tObj.id, 'battlefield', 'hand');
        const src = selfOnField(s, item);
        if (art && src) addCounters(s, src, 1, me.id);
        break;
      }
      case 'upToIndestructible': {
        const mine = me.battlefield.map((id) => obj(s, id));
        if (!mine.length) break;
        const ranked = mine.filter((c) => c.def.type !== 'land').sort((a, b) => Number(isCreature(b)) - Number(isCreature(a)) || (isCreature(b) ? creatureValue(s, b) : manaValue(b.def.cost)) - (isCreature(a) ? creatureValue(s, a) : manaValue(a.def.cost)) || a.id - b.id);
        askCards(s, me.id, item.sourceName, 'indestructible', mine.map((c) => c.id), ranked.slice(0, e.n).map((c) => c.id), e.n, { resume: { item, next: i + 1 } });
        return;
      }
      case 'poolAny': {
        if (item.kind === 'trigger' && !item.color && !e.decided && e.n > 1) {
          // "Any combination of colors": the engine's mix, or all of one colour.
          askName(s, me.id, item.sourceName, 'poolMix', ['a mix chosen for you', ...COLORS.map((c) => `all ${COLOR_NAMES[c]}`)], 0, { n: e.n, resume: { item, next: i + 1 } });
          return;
        }
        const need: Partial<Record<Color, number>> = {};
        for (const id of me.hand) for (const c of ['W', 'U', 'B', 'R', 'G'] as Color[]) need[c] = (need[c] ?? 0) + (obj(s, id).def.cost[c] ?? 0);
        const order = (['W', 'U', 'B', 'R', 'G'] as Color[]).filter((c) => me.identity.includes(c)).sort((a, b) => (need[b] ?? 0) - (need[a] ?? 0));
        const mana: Partial<Record<Color, number>> = {};
        for (let k = 0; k < e.n; k++) {
          const c = item.color ?? order.find((x) => (mana[x] ?? 0) < (need[x] ?? 0)) ?? order[0] ?? 'R';
          mana[c] = (mana[c] ?? 0) + 1;
        }
        runAbility(s, { ...item, ability: { effects: [{ k: 'addPool', mana, ...(e.allTurn ? { allTurn: true } : {}) }] } });
        break;
      }
      case 'copyTrigger': {
        // The triggered abilities you control on the stack, the nearest to the top first.
        const trigs = [...s.stack].reverse().filter((it) => it.kind === 'trigger' && it.controller === me.id && it.id !== item.id && it.copy?.of !== 'spell');
        if (!item.aiming && item.aimed) {
          const it = trigs.find((x) => x.id === item.aimed?.[aimKey(raw)]?.[0]);
          if (it) copyTriggerItem(s, it, e.n);
          break;
        }
        if (!trigs.length) break;
        if (item.aiming && trigs.length === 1) {
          item.aimed = { ...item.aimed, [aimKey(raw)]: [(trigs[0] as StackItem).id] };
          break;
        }
        if (trigs.length > 1) {
          askName(s, me.id, item.sourceName, 'copyTrigger', trigs.map((it) => it.sourceName), 0, { carry: trigs.map((it) => it.id), n: e.n, ...rest });
          return;
        }
        copyTriggerItem(s, trigs[0] as StackItem, e.n);
        break;
      }
      case 'torch': {
        const src = selfOnField(s, item);
        if (src) src.torchTurn = s.turn;
        break;
      }
      case 'doubleCountersAll': {
        const mine = me.battlefield.map((id) => obj(s, id)).filter((c) => hasAnyCounter(c));
        if (!mine.length) break;
        const good = mine.filter((c) => c.stun === 0 && (isCreature(c) || !c.def.saga));
        askCards(s, me.id, item.sourceName, 'double', mine.map((c) => c.id), good.map((c) => c.id), mine.length, rest);
        return;
      }
      case 'tutorName': {
        const id = me.library.find((x) => obj(s, x).def.name === e.name);
        if (id !== undefined) {
          removeFrom(me.library, id);
          me.hand.push(id);
          log(s, `finds ${e.name}`);
        }
        shuffleInPlace(me.library, () => rand(s));
        break;
      }
      case 'surferForce': {
        const hit = s.combat?.attackers.find((a) => a.id === item.source)?.target;
        if (tObj && onBattlefield(s, tObj) && hit !== undefined) tObj.forcedAt = { player: hit, until: nextOwnTurn(s, me.id) };
        break;
      }
      case 'nullify': {
        for (const c of battlefieldCreatures(s)) move(s, c.id, 'battlefield', 'exile');
        for (const q of s.players) for (const id of [...q.graveyard]) move(s, id, 'graveyard', 'exile');
        break;
      }
      case 'copySelfToken': {
        // If it left the battlefield, as it last was there.
        const src = selfOnField(s, item) ?? s.objects[item.source];
        if (!src) break;
        const printed = copiable(src);
        for (let k = 0; k < (e.n ?? 1); k++) place(s, newObject(s, { ...printed, id: `token:${printed.name}` }, me.id, true).id, 'battlefield', 'stack');
        log(s, `creates ${(e.n ?? 1) > 1 ? `${e.n} token copies` : 'a token copy'} of ${printed.name}`);
        break;
      }
      case 'lockjaw': {
        const src = selfOnField(s, item);
        if (src) {
          addCounters(s, src, 1, me.id);
          src.tempKeywords = [...src.tempKeywords, 'unblockable'];
        }
        if (tObj && onBattlefield(s, tObj) && tObj.owner === me.id) tObj.tempKeywords = [...tObj.tempKeywords, 'unblockable'];
        break;
      }
      case 'returnControl': {
        for (const q of s.players) for (const id of [...q.battlefield]) {
          const c = obj(s, id);
          if (isCreature(c) && c.realOwner !== undefined && c.realOwner !== c.owner && !player(s, c.realOwner).eliminated) gainControl(s, c, c.realOwner);
        }
        break;
      }
      case 'novaFlame': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const n = Math.max(0, creatureStats(s, tObj)[0]);
        for (const c of battlefieldCreatures(s)) if (c.id !== tObj.id) hurtObject(s, c, n, tObj.id, me.id);
        break;
      }
      case 'crystal': {
        const sp = item.spell !== undefined ? s.objects[item.spell] : undefined;
        const n = sp ? colorsOf(sp.def).length : 0;
        if (n > 0) for (const q of s.players) if (!q.eliminated && q.id !== me.id) damagePlayer(s, q.id, n, me.id, item.source);
        break;
      }
      case 'firstFamily': {
        const cs = new Set<Color>(me.castColors?.turn === s.turn ? me.castColors.colors : []);
        for (const id of me.battlefield) for (const c of colorsNow(obj(s, id))) cs.add(c);
        const x = cs.size;
        for (let k = 0; k < x; k++) draw(s, me);
        if (x > 0) gainLife(s, me.id, x);
        break;
      }
      case 'namor': {
        const at = s.combat?.attackers.find((a) => a.id === item.source);
        if (!at || player(s, at.target).life <= me.life) break;
        for (const a of s.combat?.attackers ?? []) {
          const c = s.objects[a.id];
          if (c && a.id !== item.source && a.target === at.target && c.owner === me.id && onBattlefield(s, c)) c.modPower += 2;
        }
        break;
      }
      case 'powerPack': {
        const pool = me.graveyard.filter((id) => ['instant', 'sorcery'].includes(obj(s, id).def.type));
        if (!pool.length) break;
        const id = pool[Math.floor(rand(s) * pool.length)] as number;
        move(s, id, 'graveyard', 'exile');
        obj(s, id).exileAfterCast = true;
        me.suspended = [...(me.suspended ?? []).filter((x) => x.id !== id), { id, time: 1 }];
        log(s, `exiles ${obj(s, id).def.name} (${item.sourceName})`);
        break;
      }
      case 'lumpkin': {
        draw(s, me);
        const q = tPlayer;
        // That player may draw; if they do, they can't attack you next turn (the engine says yes).
        if (q && !q.eliminated && q.id !== me.id) {
          askMay(s, q.id, item.sourceName, 'lumpkin', true, { caster: me.id, resume: { item, next: i + 1 } });
          return;
        }
        break;
      }
      case 'animateSelf': {
        const src = selfOnField(s, item);
        if (src && src.def.vehicle) src.crewed = true;
        break;
      }
      case 'fantasticar': {
        const src = selfOnField(s, item);
        if (!src) break;
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, src);
        move(s, src.id, 'battlefield', 'graveyard');
        runAbility(s, { ...item, ability: { effects: [{ k: 'token', n: 4, power: 4, toughness: 4, name: 'Construct', colors: [], keywords: ['flying', 'haste'], artifact: true }] } });
        break;
      }
      case 'portalExile': {
        if (!tObj) break;
        const q = player(s, tObj.owner);
        if (!q.graveyard.includes(tObj.id) || q.id === me.id) break;
        move(s, tObj.id, 'graveyard', 'exile');
        const src = s.objects[item.source];
        if (src) src.portalIds = [...(src.portalIds ?? []), tObj.id];
        if (tObj.def.type === 'creature') draw(s, me);
        break;
      }
      case 'portalFlip': {
        const src = selfOnField(s, item);
        if (!src) break;
        const won = rand(s) < 0.5;
        log(s, `flips a coin and ${won ? 'wins' : 'loses'}`);
        if (won) break;
        const held = (src.portalIds ?? []).filter((id) => player(s, obj(s, id).owner).exile.includes(id));
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, src);
        move(s, src.id, 'battlefield', 'graveyard');
        if (held.length) {
          const back = held[Math.floor(rand(s) * held.length)] as number;
          move(s, back, 'exile', 'hand');
        }
        break;
      }
      case 'drawTargetHand': {
        const n = tPlayer ? tPlayer.hand.length : 0;
        for (let k = 0; k < n; k++) draw(s, me);
        break;
      }
      case 'cascade': {
        const seen: number[] = [];
        let hit: number | undefined;
        while (me.library.length) {
          const id = me.library.pop() as number;
          place(s, id, 'exile', 'library');
          const c = obj(s, id);
          if (c.def.type !== 'land' && manaValue(c.def.cost) < e.mv) {
            hit = id;
            break;
          }
          seen.push(id);
        }
        // The rest go to the bottom in a random order, and so does the card when it isn't cast.
        const under = seen.filter((id) => me.exile.includes(id));
        shuffleInPlace(under, () => rand(s));
        for (const id of under) {
          removeFrom(me.exile, id);
          me.library.unshift(id);
        }
        if (hit !== undefined && askFreeCast(s, me, hit, item.sourceName, { no: 'bottom' }, rest.resume)) return;
        break;
      }
      case 'seizeDay': {
        if (tObj && onBattlefield(s, tObj)) untap(s, tObj);
        if (s.active === me.id) {
          if (s.step === 'main1') s.extraCombats += 1;
          else if (s.step === 'main2') s.combatAfterMain = s.turn;
        }
        break;
      }
      case 'galvanic': {
        me.galvanicTurn = s.turn;
        break;
      }
      case 'copyNextSpell': {
        me.copyNext = { turn: s.turn, n: (me.copyNext?.turn === s.turn ? me.copyNext.n : 0) + 1 };
        break;
      }
      case 'copyTargetSpell': {
        const it = tgt?.t === 'item' ? s.stack.find((x) => x.id === tgt.id) : undefined;
        if (it) for (let k = 0; k < (e.n ?? 1); k++) copyStackSpell(s, it.kind === 'spell' ? it : { ...it, objectId: it.source }, me.id);
        break;
      }
      case 'mirrorwing': {
        const it = s.stack.find((x) => x.id === item.x);
        const spec = it?.ability.target ?? it?.ability.extraTargets?.[0]?.target;
        const filter = it?.ability.target ? it.ability.targetFilter : it?.ability.extraTargets?.[0]?.targetFilter;
        if (!it || !spec || player(s, it.controller).eliminated) break;
        const others = enumTargets(s, spec, it.controller, it.source, false, filter).filter((t) => t.t === 'object' && t.id !== item.source && isCreature(obj(s, t.id)) && onBattlefield(s, obj(s, t.id)) && obj(s, t.id).owner === it.controller);
        for (const t of others) copyStackSpell(s, { ...it, objectId: it.source }, it.controller, it.ability.target ? { target: t, ...(it.picks ? { picks: [] } : {}) } : { picks: [t.id] });
        break;
      }
      case 'ifX': {
        runAbility(s, { ...item, ability: { effects: (item.x ?? 0) >= e.min ? e.then : e.otherwise } });
        break;
      }
      case 'mirrorMyriad': {
        const src = selfOnField(s, item);
        if (!src || !tObj || !onBattlefield(s, tObj)) break;
        const model = copiable(tObj);
        copyUntilEnd(src);
        src.baseDef ??= src.def;
        src.def = { ...model, triggers: [...(model.triggers ?? []), { on: 'attacks', effects: [{ k: 'myriad' }] }] };
        src.mirror = true;
        log(s, `${src.baseDef.name} becomes a copy of ${model.name} with myriad`);
        break;
      }
      case 'flocking': {
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id) continue;
          for (let k = 0; k < 2; k++) {
            const tok = creatureToken(s, me.id, 'Elemental', 3, 3, ['U', 'R'], ['flying']);
            if (!onBattlefield(s, tok)) continue;
            tok.tempKeywords = [...tok.tempKeywords, 'haste'];
            tok.mustAttackP = { turn: s.turn, player: q.id };
          }
        }
        log(s, 'creates two 3/3 Elementals for each opponent');
        break;
      }
      case 'exileCopyCast':
      case 'castCopy': {
        const card = e.k === 'exileCopyCast' ? tObj : item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!card) break;
        const q = player(s, card.owner);
        if (e.k === 'exileCopyCast') {
          if (!q.graveyard.includes(card.id)) break;
          log(s, `exiles ${card.def.name} (${item.sourceName})`);
          move(s, card.id, 'graveyard', 'exile');
        }
        // The card stays in exile; a copy of it may be cast.
        if (q.exile.includes(card.id) && askFreeCast(s, me, card.id, item.sourceName, { no: 'exile', copy: true }, rest.resume)) return;
        break;
      }
      case 'surge': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        const mv = manaValue(tObj.def.cost);
        move(s, tObj.id, 'graveyard', 'exile');
        for (const c of battlefieldCreatures(s)) if (c.owner === me.id) c.modPower += mv;
        me.surges = { turn: s.turn, ids: [...(me.surges?.turn === s.turn ? me.surges.ids : []), tObj.id] };
        log(s, `exiles ${tObj.def.name}: creatures get +${mv}/+0`);
        break;
      }
      case 'populate': {
        const tokens = battlefieldCreatures(s).filter((c) => c.owner === me.id && c.isToken).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id).map((c) => c.id);
        if (!tokens.length) break;
        askCards(s, me.id, item.sourceName, 'populate', tokens, tokens.slice(0, 1), 1, { exact: true, n: e.temp ? 1 : 0, ...rest });
        return;
      }
      case 'creativeTechnique': {
        shuffleInPlace(me.library, () => rand(s));
        const seen: number[] = [];
        let hit: number | undefined;
        while (me.library.length && hit === undefined) {
          const id = me.library[me.library.length - 1 - seen.length];
          if (id === undefined) break;
          if (obj(s, id).def.type === 'land') seen.push(id);
          else hit = id;
        }
        if (hit !== undefined) move(s, hit, 'library', 'exile');
        bottomRandom(s, me, seen);
        if (hit !== undefined) log(s, `reveals ${obj(s, hit).def.name} (${item.sourceName})`);
        if (hit !== undefined && askFreeCast(s, me, hit, item.sourceName, { no: 'exile' }, rest.resume)) return;
        break;
      }
      case 'calamity':
        shuffleInPlace(me.library, () => rand(s));
        runAbility(s, withEffect(item, i, { k: 'calamityMore', ids: [] }), i);
        return;
      case 'calamityMore': {
        const total = e.ids.reduce((n, id) => n + manaValue(obj(s, id).def.cost), 0);
        // The engine stops when the next card would more likely than not take the total past 13.
        if (me.library.length) {
          askMay(s, me.id, item.sourceName, 'calamity', total <= 9, { n: total, looked: e.ids, resume: { item, next: i } });
          return;
        }
        runAbility(s, withEffect(item, i, { k: 'castAmong', ids: total <= 13 ? e.ids : [], n: e.ids.length }), i);
        return;
      }
      case 'castAmong': {
        const left = e.ids.map((id) => s.objects[id]).filter((c): c is GameObject => !!c && player(s, c.owner).exile.includes(c.id));
        const pool = e.n > 0 ? left.filter((c) => freeCastable(s, me, c)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id).map((c) => c.id) : [];
        if (!pool.length) {
          // Done casting: the rest of the cards exiled this way.
          const under: number[] = [];
          if (e.rest) for (const id of e.all ?? []) {
            if (!me.exile.includes(id)) continue;
            if (e.rest === 'graveyard') move(s, id, 'exile', 'graveyard');
            else if (isInstantOrSorcery(obj(s, id).def)) move(s, id, 'exile', 'hand');
            else under.push(id);
          }
          shuffleInPlace(under, () => rand(s));
          for (const id of under) if (removeIfIn(me.exile, id)) place(s, id, 'library', 'exile');
          for (const id of under) if (removeIfIn(me.library, id)) me.library.unshift(id);
          break;
        }
        askCards(s, me.id, item.sourceName, 'castAmong', pool, pool.slice(0, 1), 1, { n: e.n, looked: left.map((c) => c.id), resume: { item, next: i } });
        return;
      }
      case 'plarggExile': {
        const cards = s.players.filter((q) => !q.eliminated).flatMap((q) => exileUntilNonland(s, q)?.id ?? []);
        log(s, `exiles ${cards.map((id) => obj(s, id).def.name).join(', ') || 'no nonland card'} (${item.sourceName})`);
        if (!cards.length) break;
        askWhichOpp(s, me, { ...item, cards }, i + 1);
        return;
      }
      case 'plarggPick': {
        const cards = (item.cards ?? []).filter((id) => s.objects[id] && player(s, obj(s, id).owner).exile.includes(id)).sort((a, b) => manaValue(obj(s, b).def.cost) - manaValue(obj(s, a).def.cost) || a - b);
        if (!cards.length || item.oppPick === undefined) break;
        askCards(s, item.oppPick, item.sourceName, 'plarggPick', cards, cards.slice(0, 1), 1, { exact: true, caster: me.id, looked: cards, ...rest });
        return;
      }
      case 'piles': {
        const take = () => {
          const ids = me.library.slice(-4).reverse();
          for (const id of ids) move(s, id, 'library', 'exile');
          return ids;
        };
        const down = take();
        // Nobody may look at the face-down pile.
        for (const id of down) obj(s, id).faceDown = -1;
        const up = take();
        if (!down.length) break;
        log(s, `exiles ${down.length} cards face down, and ${up.map((id) => obj(s, id).def.name).join(', ') || 'none'} face up`);
        askWhichOpp(s, me, { ...item, piles: [down, up] }, i + 1);
        return;
      }
      case 'pilePick': {
        const [down, up] = item.piles ?? [[], []];
        if (item.oppPick === undefined) break;
        const shown = up.map((id) => obj(s, id));
        // The opponent's own guess: a face-up pile with three or more spells is better than an unknown one.
        const best = shown.filter((c) => c.def.type !== 'land').length >= 3 ? 1 : 0;
        askName(s, item.oppPick, item.sourceName, 'pilePick', [`the face-down pile (${down.length} cards)`, `the face-up pile (${shown.map((c) => c.def.name).join(', ') || 'no cards'})`], best, { caster: me.id, looked: up, resume: { item, next: i + 1 } });
        return;
      }
      case 'stormsinger': {
        const tokens = battlefieldCreatures(s).filter((c) => c.owner === me.id && c.isToken && c.enteredTurn === s.turn).sort((a, b) => a.id - b.id);
        const att = s.combat?.attackers.find((a) => a.id === item.source);
        if (!s.combat || !tokens.length) break;
        const to = s.players.filter((q) => !q.eliminated && q.id !== me.id).flatMap((q): { target: number; pw?: number }[] => [{ target: q.id }, ...attackablePlaneswalkers(s, q).map((pw) => ({ target: q.id, pw }))]);
        if (!to.length) break;
        const same = Math.max(0, to.findIndex((x) => x.target === att?.target && x.pw === att?.pw));
        // Each copy may attack a different player or planeswalker.
        if (to.length === 1) for (const t of tokens) attackingCopy(s, me, t, to[0] as { target: number });
        else {
          tokens.forEach((t, k) => askName(s, me.id, item.sourceName, 'stormsinger', to.map((x) => (x.pw !== undefined ? obj(s, x.pw).def.name : `player ${x.target + 1}`)), same, { source: t.id, attack: { id: t.id, to }, ...(k === tokens.length - 1 ? rest : {}) }));
          return;
        }
        break;
      }
      case 'brudiclad': {
        const tokens = me.battlefield.map((id) => obj(s, id)).filter((c) => c.isToken);
        if (tokens.length < 2) break;
        const worth = (c: GameObject) => (isCreature(c) ? creatureValue(s, c) : 1);
        const order = [...tokens].sort((a, b) => worth(b) - worth(a) || a.id - b.id);
        const top = order[0] as GameObject;
        askCards(s, me.id, item.sourceName, 'tokenModel', order.map((c) => c.id), order.some((c) => worth(c) < worth(top)) ? [top.id] : [], 1, rest);
        return;
      }
      case 'refrain': {
        if (!tPlayer) break;
        const mana = { ...poolOf(s, me) };
        mana.R = (mana.R ?? 0) + tPlayer.hand.length;
        setPool(s, me, mana, true);
        log(s, `adds ${tPlayer.hand.length} {R}`);
        break;
      }
      case 'twinflame': {
        const spec = item.ability.target as TargetSpec;
        const legal = enumTargets(s, spec, me.id, item.source, false, item.ability.targetFilter);
        for (const t of [...(item.target ? [item.target] : []), ...(item.picks ?? []).map(toTarget)]) {
          if (t.t !== 'object' || !legal.some((x) => sameTarget(x, t))) continue;
          runAbility(s, { ...item, target: t, picks: undefined, ability: { effects: [{ k: 'copyToken', mods: { addKeywords: ['haste'], exileEnd: true } }] } });
        }
        break;
      }
      case 'unblockNamed':
        s.unblockNamed = { turn: s.turn, names: [...(s.unblockNamed?.turn === s.turn ? s.unblockNamed.names : []), e.name] };
        break;
      case 'torrent': {
        const n = countOf(s, me.id, { of: 'spellsCast' });
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id) continue;
          for (const id of [...q.battlefield]) if (isCreature(obj(s, id)) || obj(s, id).def.type === 'planeswalker') hurtObject(s, obj(s, id), n, item.source, me.id);
        }
        log(s, `deals ${n} damage to each opposing creature and planeswalker`);
        break;
      }
      case 'taunt': {
        const until = nextOwnTurn(s, me.id);
        for (const c of battlefieldCreatures(s)) {
          if (c.owner === me.id) continue;
          c.goaded = { by: me.id, until };
          c.tauntUntil = until;
        }
        break;
      }
      case 'mirrorTarget': {
        const src = selfOnField(s, item);
        if (!src || !tObj || !onBattlefield(s, tObj) || tObj.id === src.id) break;
        copyUntilEnd(src);
        src.baseDef ??= src.def;
        src.def = copiable(tObj);
        log(s, `${src.baseDef.name} becomes a copy of ${src.def.name}`);
        break;
      }
      case 'dilation': {
        const q = tPlayer;
        if (!q || q.eliminated) break;
        const id = q.library.pop();
        if (id === undefined) break;
        place(s, id, 'exile', 'library');
        const c = obj(s, id);
        if (c.def.type !== 'land' && askFreeCast(s, me, id, item.sourceName, { no: 'exile' }, rest.resume)) return;
        break;
      }
      case 'genesis': {
        const looked = me.library.slice(-5).reverse();
        const perms = looked.filter((id) => !['instant', 'sorcery'].includes(obj(s, id).def.type));
        if (!perms.length) {
          for (const id of looked) if (removeIfIn(me.library, id)) place(s, id, 'hand', 'library');
          break;
        }
        askCards(s, me.id, item.sourceName, 'genesis', perms, perms, perms.length, { looked, ...rest });
        return;
      }
      case 'oxForTarget': {
        if (!tObj) break;
        const q = player(s, item.theirs ?? tObj.owner);
        if (q.eliminated) break;
        place(s, newObject(s, { id: 'token:Ox', name: 'Ox', type: 'creature', typeLine: 'Token Creature — Ox', cost: { generic: 0 }, power: 2, toughness: 2, colors: ['W'] }, q.id, true).id, 'battlefield', 'stack');
        break;
      }
      case 'expressive': {
        const looked = me.library.slice(-3).reverse();
        if (!looked.length) break;
        const ranked = [...looked].sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b);
        askCards(s, me.id, item.sourceName, 'expressiveHand', looked, ranked.slice(0, 1), 1, { exact: true, looked, ...rest });
        return;
      }
      case 'destroyBestEnchantment': {
        const pick = s.players.filter((q) => q.id !== me.id && !q.eliminated).flatMap((q) => q.battlefield.map((id) => obj(s, id))).filter((c) => (c.def.type === 'enchantment' || /\bEnchantment\b/.test(c.def.typeLine ?? '')) && !savedFromDestroy(c) && !shielded(c, me.id)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id)[0];
        if (pick) move(s, pick.id, 'battlefield', 'graveyard');
        break;
      }
      case 'belanna': {
        const top = me.library[me.library.length - 1];
        if (top !== undefined && isArtifact(obj(s, top).def)) draw(s, me);
        else {
          const src = selfOnField(s, item);
          if (src) addCounters(s, src, 2, me.id);
        }
        break;
      }
      case 'resuspend': {
        if (item.objectId !== undefined) me.suspended = [...(me.suspended ?? []).filter((x) => x.id !== item.objectId), { id: item.objectId, time: e.time }];
        break;
      }
      case 'kimGrow': {
        const src = selfOnField(s, item);
        const sub = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (src && sub && onBattlefield(s, sub) && creatureStats(s, sub)[0] > creatureStats(s, src)[0]) addCounters(s, src, 1, me.id);
        break;
      }
      case 'food': {
        for (let k = 0; k < e.n; k++) {
          const def: CardDef = { id: 'token:Food', name: 'Food', type: 'artifact', typeLine: 'Token Artifact — Food', cost: { generic: 0 }, power: 0, toughness: 0, activated: [{ mana: { generic: 2 }, tap: true, sacrifice: true, effects: [{ k: 'gain', n: 3 }] }] };
          place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
        }
        log(s, `creates ${e.n === 1 ? 'a Food token' : `${e.n} Food tokens`}`);
        break;
      }
      case 'parley': {
        let nonland = 0;
        for (const q of s.players) {
          if (q.eliminated) continue;
          const top = q.library[q.library.length - 1];
          if (top !== undefined && obj(s, top).def.type !== 'land') nonland++;
          draw(s, q);
        }
        const src = selfOnField(s, item);
        if (src && nonland) addCounters(s, src, nonland, me.id);
        break;
      }
      case 'doubleOn': {
        if (tObj && onBattlefield(s, tObj)) {
          for (const k of kindsOn(tObj)) anotherCounter(s, tObj, k, me.id, countKind(tObj, k));
          if (tObj.counterKeywords?.length) tObj.counterKeywords = [...tObj.counterKeywords, ...tObj.counterKeywords];
        }
        break;
      }
      case 'guinan': {
        const fresh = me.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c) && c.enteredTurn === s.turn);
        for (const c of fresh) addCounters(s, c, 1, me.id);
        if (fresh.length >= 2) draw(s, me);
        break;
      }
      case 'kes': {
        const src = selfOnField(s, item);
        if (!src) break;
        src.charge = (src.charge ?? 0) + 1;
        for (let k = 0; k < src.charge; k++) draw(s, me);
        if (src.charge >= 9 && onBattlefield(s, src)) {
          fireOn(s, me.id, 'youSacrifice', undefined, undefined, src);
          move(s, src.id, 'battlefield', 'graveyard');
        }
        break;
      }
      case 'lootCharge': {
        // Seven of Nine: draw, then the player discards a card; a nonland card charges your best artifact.
        draw(s, me);
        askDiscard(s, me, 1, { charge: 2 });
        break;
      }
      case 'flicker': {
        const away = (o: GameObject) => {
          const tok = o.isToken;
          move(s, o.id, 'battlefield', 'exile');
          if (!tok && s.objects[o.id]) s.returns = [...(s.returns ?? []), o.id];
        };
        // While the second target is being chosen nothing has happened yet (601.2c).
        if (tObj && onBattlefield(s, tObj) && !item.aiming) away(tObj);
        if (!e.second) break;
        const others = me.battlefield.map((id) => obj(s, id)).filter((o) => o.id !== tObj?.id && o.id !== item.source).sort((a, b) => Number(a.isToken || a.def.type === 'land') - Number(b.isToken || b.def.type === 'land') || cardWorth(b) - cardWorth(a) || a.id - b.id).map((o) => o.id);
        if (!others.length) break;
        askCards(s, me.id, item.sourceName, 'flicker', others, others.slice(0, 1), 1, { exact: true, ...rest });
        return;
      }
      case 'tuckDraw': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const q = player(s, tObj.realOwner ?? tObj.owner);
        for (let k = 0; k < 2; k++) draw(s, q);
        const tok = tObj.isToken;
        move(s, tObj.id, 'battlefield', 'library');
        if (!tok) shuffleInPlace(q.library, () => rand(s));
        break;
      }
      case 'putSpacecraft': {
        const ships = [...me.hand, ...me.graveyard].map((id) => obj(s, id)).filter((c) => subs(c).includes('Spacecraft') && c.def.type !== 'instant' && c.def.type !== 'sorcery');
        ships.sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id);
        if (!ships.length) break;
        askCards(s, me.id, item.sourceName, 'spacecraft', ships.map((c) => c.id), [(ships[0] as GameObject).id], 1, rest);
        return;
      }
      case 'redrawHand': {
        const n = me.hand.length;
        if (!n) break;
        const tossed = [...me.hand];
        for (const id of tossed) move(s, id, 'hand', 'graveyard');
        discarded(s, me, tossed);
        for (let k = 0; k < n; k++) draw(s, me);
        break;
      }
      case 'attackingToken': {
        const at = s.combat?.attackers.find((a) => a.id === item.source);
        if (!s.combat || !at) break;
        const def: CardDef = { id: `token:${e.name}`, name: e.name, type: 'creature', typeLine: `Token Artifact Creature — ${(e.subtypes ?? [e.name]).join(' ')}`, cost: { generic: 0 }, power: e.power, toughness: e.toughness, colors: [], ...(e.keywords ? { keywords: e.keywords } : {}) };
        const tok = newObject(s, def, me.id, true);
        place(s, tok.id, 'battlefield', 'stack');
        if (!onBattlefield(s, tok)) break;
        tok.tapped = true;
        tok.exileEnd = true;
        s.combat.attackers = [...s.combat.attackers, { ...at, id: tok.id }];
        break;
      }
      case 'tapOppCreatures': {
        for (const q of s.players) if (q.id !== me.id) for (const id of q.battlefield) if (isCreature(obj(s, id))) obj(s, id).tapped = true;
        break;
      }
      case 'feveredBurn': {
        const q = tPlayer;
        if (!q || q.eliminated) break;
        draw(s, q);
        if (q.id !== me.id && q.hand.length >= 4) damagePlayer(s, q.id, 2, me.id, item.source);
        break;
      }
      case 'fracture': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const printed = copiable(tObj);
        const ctrl = tObj.owner;
        move(s, tObj.id, 'battlefield', 'exile');
        for (const q of s.players) if (!q.eliminated && q.id !== ctrl) place(s, newObject(s, { ...printed, id: `token:${printed.name}` }, q.id, true).id, 'battlefield', 'stack');
        break;
      }
      case 'beacon': {
        const cmds = me.command.filter((id) => obj(s, id).isCommander);
        if (cmds.length > 1) {
          askCards(s, me.id, item.sourceName, 'commander', cmds, cmds.slice(0, 1), 1, { exact: true, ...rest });
          return;
        }
        if (cmds[0] !== undefined) move(s, cmds[0], 'command', 'hand');
        break;
      }
      case 'noAttackYou': {
        me.noAttackUntil = nextOwnTurn(s, me.id);
        break;
      }
      case 'untapLands': {
        const lands = [me, ...s.players.filter((q) => q.id !== me.id && !q.eliminated)].flatMap((q) => q.battlefield.filter((id) => obj(s, id).def.type === 'land' && obj(s, id).tapped));
        if (!lands.length) break;
        askCards(s, me.id, item.sourceName, 'untapLands', lands, lands.filter((id) => obj(s, id).owner === me.id).slice(0, e.n), e.n, rest);
        return;
      }
      case 'tokenForTarget': {
        if (!tObj) break;
        const q = player(s, item.theirs ?? tObj.owner);
        if (q.eliminated) break;
        place(s, newObject(s, { id: `token:${e.name}`, name: e.name, type: 'creature', typeLine: `Token Creature — ${e.name}`, cost: { generic: 0 }, power: e.power, toughness: e.toughness, colors: e.colors }, q.id, true).id, 'battlefield', 'stack');
        break;
      }
      case 'destroyPermanents': {
        const doomed = s.players.flatMap((q) => q.battlefield.map((id) => obj(s, id))).filter((c) => matches(s, c, e.filter) && !savedFromDestroy(c));
        for (const c of doomed) if (onBattlefield(s, c)) move(s, c.id, 'battlefield', 'graveyard');
        if (doomed.length) log(s, `destroys ${doomed.length} permanent${doomed.length === 1 ? '' : 's'}`);
        break;
      }
      case 'mutagen':
        for (let k = 0; k < e.n; k++) createMutagen(s, me.id);
        if (e.n) log(s, `creates ${e.n === 1 ? 'a Mutagen token' : `${e.n} Mutagen tokens`}`);
        break;
      case 'doublePlus': {
        const src = selfOnField(s, item);
        const c = e.target ? tObj : e.host ? (src?.attachedTo !== undefined ? s.objects[src.attachedTo] : undefined) : src;
        if (!c || !onBattlefield(s, c)) break;
        addCounters(s, c, c.counters, me.id);
        if (e.drawAt !== undefined && creatureStats(s, c)[0] >= e.drawAt) draw(s, player(s, c.owner));
        break;
      }
      case 'countersCards':
        for (const id of item.cards ?? []) if (s.objects[id] && sameObject(s, item, id) && onBattlefield(s, obj(s, id))) addCounters(s, obj(s, id), e.n, me.id);
        break;
      case 'ninjaEach': {
        for (const q of s.players) {
          if (q.id === me.id || q.eliminated) continue;
          const tok = creatureToken(s, me.id, 'Ninja', 1, 1, ['B'], []);
          if (onBattlefield(s, tok)) joinAttack(s, tok, q.id);
        }
        log(s, 'creates attacking Ninja tokens');
        break;
      }
      case 'shredderCopies': {
        const now = selfOnField(s, item);
        const model = now ? copiable(now) : e.def;
        if (!model) break;
        const def = applyCopyMods({ ...model, id: `token:${model.name}` }, { nonLegendary: true });
        for (const q of s.players) {
          if (q.id === me.id || q.eliminated || q.id === item.x) continue;
          const tok = newObject(s, def, me.id, true);
          place(s, tok.id, 'battlefield', 'stack');
          if (!onBattlefield(s, tok)) continue;
          tok.sacEndCombat = true;
          joinAttack(s, tok, q.id);
        }
        log(s, `creates attacking copies of ${model.name}`);
        break;
      }
      case 'loseHalf':
        if (tPlayer) loseLife(s, tPlayer.id, Math.ceil(tPlayer.life / 2));
        break;
      case 'drawPerCounter': {
        // X is worked out once, as it resolves; it was last on the battlefield with `lastCounters` if it is gone (608.2h).
        const src = s.objects[item.source];
        const n = !src ? 0 : onBattlefield(s, src) ? totalCounters(src) : (src.lastCounters ?? 0);
        for (let k = 0; k < n; k++) draw(s, me);
        if (n) loseLife(s, me.id, n);
        break;
      }
      case 'pizzasaur':
        // "When you do": a second trigger, whose target is chosen as it goes on the stack (603.12).
        if (tObj && onBattlefield(s, tObj)) s.pending.push({ source: item.source, sourceName: item.sourceName, controller: me.id, ability: { target: 'creature', targetFilter: { mvToCounters: me.id }, mayTarget: true, effects: [{ k: 'destroy' }] } });
        break;
      case 'sacHostDraw': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!c || !onBattlefield(s, c) || c.owner !== me.id) break;
        const n = Math.max(0, creatureStats(s, c)[0]);
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, c);
        log(s, `sacrifices ${c.def.name}`);
        move(s, c.id, 'battlefield', 'graveyard');
        for (let k = 0; k < n; k++) draw(s, me);
        break;
      }
      case 'destroyDamaged':
        destroyCreatures(s, battlefieldCreatures(s).filter((c) => c.owner !== me.id && c.damagedTurn === s.turn && !savedFromDestroy(c)));
        break;
      case 'seaweed':
        me.seaweeds = { turn: s.turn, ids: [...(me.seaweeds?.turn === s.turn ? me.seaweeds.ids : []), item.source] };
        break;
      case 'irma': {
        const src = selfOnField(s, item);
        if (src && tObj && onBattlefield(s, tObj)) {
          becomeCopy(s, src, tObj, true);
          log(s, `${src.def.name} becomes a copy of ${tObj.def.name}`);
        }
        break;
      }
      case 'shellshock': {
        const hit = (item.picks ?? []).map((id) => s.objects[id]).filter((c): c is GameObject => !!c && isCreature(c) && c.owner !== me.id && stillLegal(s, item, c.id));
        const dealt = hit.filter((c) => hurtObject(s, c, e.n, item.source, me.id) > 0).length;
        for (let k = 0; k < dealt; k++) createMutagen(s, me.id);
        if (dealt) log(s, `creates ${dealt === 1 ? 'a Mutagen token' : `${dealt} Mutagen tokens`}`);
        break;
      }
      case 'toss': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const n = Math.max(0, creatureStats(s, tObj)[0]);
        const to = item.picks?.[e.pick];
        const at = to === undefined || !enumTargets(s, 'any', me.id, item.source, false).some((x) => sameTarget(x, toTarget(to))) || (to >= 0 && !sameObject(s, item, to)) ? undefined : toTarget(to);
        if (at?.t === 'player') damagePlayer(s, at.id, n, me.id, tObj.id);
        else if (at) hurtObject(s, obj(s, at.id), n, tObj.id, me.id);
        if (tObj.owner !== me.id) break;
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, tObj);
        log(s, `sacrifices ${tObj.def.name}`);
        move(s, tObj.id, 'battlefield', 'graveyard');
        break;
      }
      case 'highScore': {
        const best = Math.max(-Infinity, ...battlefieldCreatures(s).map((c) => creatureStats(s, c)[0]));
        if (battlefieldCreatures(s).some((c) => c.owner === me.id && creatureStats(s, c)[0] === best)) draw(s, me);
        break;
      }
      case 'returnPicks': {
        const ids = (item.picks ?? []).filter((id) => id >= 0 && !!s.objects[id] && sameObject(s, item, id) && me.graveyard.includes(id) && matches(s, obj(s, id), { diedThisTurn: true }));
        for (const id of ids) move(s, id, 'graveyard', 'battlefield');
        if (ids.length) log(s, `returns ${ids.length} creature${ids.length === 1 ? '' : 's'} to the battlefield`);
        break;
      }
      case 'bounceNoPlus':
        for (const c of battlefieldCreatures(s).filter((x) => x.counters <= 0)) if (s.objects[c.id] && onBattlefield(s, c)) move(s, c.id, 'battlefield', 'hand');
        break;
      case 'doubleJump':
        if (tObj && onBattlefield(s, tObj)) {
          tObj.counterKeywords = [...(tObj.counterKeywords ?? []), 'flying'];
          setTmpBase(s, tObj, [5, 5]);
        }
        break;
      case 'damageYou':
        damagePlayer(s, me.id, e.n, me.id, item.source);
        break;
      case 'gainTarget':
        if (tPlayer) gainLife(s, tPlayer.id, e.n);
        break;
      case 'squad': {
        // The tokens are created even if it has left the battlefield.
        const src = s.objects[item.source];
        const n = item.x ?? 0;
        if (!src || !n) break;
        const printed = copiable(src);
        for (let k = 0; k < n; k++) place(s, newObject(s, { ...printed, id: `token:${printed.name}` }, me.id, true).id, 'battlefield', 'stack');
        log(s, `creates ${n} token cop${n === 1 ? 'y' : 'ies'} of ${printed.name} (squad)`);
        break;
      }
      case 'sacThen': {
        const cs = me.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c) && c.id !== item.source && (!e.filter || matches(s, c, e.filter))).sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id);
        if (!cs.length) return;
        // The engine's pick: its least valuable token, else nothing.
        const best = cs.filter((c) => c.isToken).slice(0, 1).map((c) => c.id);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'sacThen', best, candidates: cs.map((c) => c.id), max: 1, n: 1, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'reanimateAll': {
        const back = me.graveyard.filter((id) => obj(s, id).def.type === 'creature' && matches(s, obj(s, id), e.filter) && id !== item.objectId && id !== item.subject);
        for (const id of back) move(s, id, 'graveyard', 'battlefield');
        if (back.length) log(s, `returns ${back.length} creature card${back.length === 1 ? '' : 's'} to the battlefield`);
        break;
      }
      case 'vengeance':
        me.vengeanceTurn = s.turn;
        break;
      case 'goadUpTo': {
        if (e.n <= 0) break;
        const cs = battlefieldCreatures(s).filter((c) => c.owner !== me.id && !shielded(c, me.id)).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        if (!cs.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'goad', best: cs.slice(0, e.n).map((c) => c.id), candidates: cs.map((c) => c.id), max: e.n, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'exileUpTo': {
        if (e.mainOnly && !(item.aimed && !item.aiming) && !(s.active === me.id && !s.window && (s.step === 'main1' || s.step === 'main2'))) break;
        const cs = s.players.flatMap((q) => q.battlefield.map((id) => obj(s, id))).filter((c) => matches(s, c, e.filter) && !shielded(c, me.id) && !(e.notTarget && c.id === tObj?.id) && !(c.id === item.source));
        const best = cs.filter((c) => c.owner !== me.id).sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id).slice(0, e.n).map((c) => c.id);
        if (!cs.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'exile', best, candidates: cs.map((c) => c.id), max: e.n, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'goadAll': {
        for (const c of battlefieldCreatures(s)) if (c.owner !== me.id) c.goaded = { by: me.id, until: nextOwnTurn(s, me.id) };
        log(s, 'goads every creature it does not control');
        break;
      }
      case 'tribbles': {
        const def: CardDef = { id: 'token:Tribble', name: 'Tribble', type: 'creature', typeLine: 'Token Creature — Tribble', cost: { generic: 0 }, power: 1, toughness: 1, colors: ['W'], cantBlock: true };
        for (const q of s.players) if (!q.eliminated) for (let k = 0; k < 2; k++) place(s, newObject(s, def, q.id, true).id, 'battlefield', 'stack');
        const src = selfOnField(s, item);
        if (src) {
          const tribbles = battlefieldCreatures(s).filter((c) => subs(c).includes('Tribble'));
          for (const c of tribbles) c.goaded = { by: me.id, until: LASTING };
          src.linked = [...new Set([...(src.linked ?? []), ...tribbles.map((c) => c.id)])];
        }
        break;
      }
      case 'alexander': {
        let mv = 0;
        for (const q of s.players) {
          if (q.eliminated) continue;
          const top = q.library[q.library.length - 1];
          if (top !== undefined) mv = Math.max(mv, manaValue(obj(s, top).def.cost));
          draw(s, q);
        }
        const opps = s.players.filter((q) => !q.eliminated && q.id !== me.id);
        if (mv > 0 && opps.length) {
          const q = opps[Math.floor(rand(s) * opps.length)] as Player;
          damagePlayer(s, q.id, mv, me.id, item.source);
          log(s, `${item.sourceName} deals ${mv} damage to P${q.id}`);
        }
        break;
      }
      case 'riteTokens': {
        if (!s.combat) break;
        // Every opponent attacked this turn, an earlier combat included.
        const now = s.combat.attackers.filter((a) => obj(s, a.id).owner === me.id).map((a) => a.target);
        const opps = [...new Set([...now, ...(me.attacked?.turn === s.turn ? (me.attacked.opps ?? []) : [])])].filter((q) => !player(s, q).eliminated);
        const def: CardDef = { id: 'token:Klingon Warrior', name: 'Klingon Warrior', type: 'creature', typeLine: 'Token Creature — Klingon Warrior', cost: { generic: 0 }, power: 2, toughness: 1, colors: ['R'], keywords: ['haste'] };
        for (const target of opps) {
          const tok = newObject(s, def, me.id, true);
          place(s, tok.id, 'battlefield', 'stack');
          if (!onBattlefield(s, tok)) continue;
          tok.tapped = true;
          const atk = { id: tok.id, target, tapped: true as const };
          s.combat.attackers = [...s.combat.attackers, atk];
          // Its controller chooses what it attacks.
          const to = [{ target }, ...reselectOptions(s, atk)];
          if (to.length > 1) askName(s, me.id, item.sourceName, 'redirect', to.map((x) => (x.pw !== undefined ? `${obj(s, x.pw).def.name} (P${x.target})` : `P${x.target}`)), 0, { attack: { id: tok.id, to } });
        }
        break;
      }
      case 'sinsExile': {
        const q = tPlayer;
        if (!q) break;
        const cards = [...q.graveyard];
        const creatures = cards.filter((id) => obj(s, id).def.type === 'creature').length;
        for (const id of cards) move(s, id, 'graveyard', 'exile');
        log(s, `exiles P${q.id}'s graveyard`);
        if (creatures) for (const o of s.players) if (!o.eliminated && o.id !== me.id) loseLife(s, o.id, creatures);
        break;
      }
      case 'concerted': {
        const mine = me.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c));
        const share: Keyword[] = ['flying', 'firstStrike', 'doubleStrike', 'trample', 'vigilance', 'islandwalk', 'nonbasicLandwalk'];
        const have = share.filter((k) => mine.some((c) => hasKeyword(c, k)));
        for (const c of mine) c.tempKeywords = [...c.tempKeywords, ...have.filter((k) => !hasKeyword(c, k))];
        // Protection is shared too.
        const prot = [...new Set(mine.flatMap((c) => protectionColors(s, c)))];
        if (prot.length) for (const c of mine) c.tmpProtection = [...new Set([...(c.tmpProtection ?? []), ...prot])];
        break;
      }
      case 'chooseNow': {
        const src = s.objects[item.source];
        if (!src) break;
        const names = e.what === 'color' ? [...COLORS] : typeChoices(s, me);
        if (!names.length) break;
        // The engine's pick: the colour opponents have most of, or its own most common creature type.
        const seen = (c: Color) => s.players.filter((q) => q.id !== me.id && !q.eliminated).flatMap((q) => q.battlefield).filter((id) => colorsNow(obj(s, id)).includes(c)).length;
        const pick = e.what === 'color' ? ([...COLORS].sort((a, b) => seen(b) - seen(a))[0] as string) : names[0];
        askName(s, me.id, item.sourceName, 'chosen', names, Math.max(0, names.indexOf(pick as string)), { source: src.id, ...rest });
        return;
      }
      case 'protectAll': {
        const color = e.color ?? (s.objects[item.source]?.chosen as Color | undefined);
        if (!color) break;
        for (const id of me.battlefield) {
          const c = obj(s, id);
          if (!isCreature(c) || (e.filter && !matches(s, c, e.filter))) continue;
          c.tmpProtection = [...new Set([...(c.tmpProtection ?? []), color])];
        }
        log(s, `creatures gain protection from ${COLOR_NAMES[color]} until end of turn`);
        break;
      }
      case 'animosity': {
        const o = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!o || !s.combat || !onBattlefield(s, o)) break;
        const mine = subs(o);
        const n = s.combat.attackers.filter((a) => a.id !== o.id && subs(obj(s, a.id)).some((t) => mine.includes(t))).length;
        if (n) o.modPower += n;
        break;
      }
      case 'worldAtWar':
        if (s.active === me.id) {
          s.combatAfterMain = s.turn;
          s.warUntap = s.turn;
        }
        break;
      case 'celebrant': {
        const src = selfOnField(s, item);
        if (!src || src.exerted) break;
        src.exerted = true;
        for (const id of me.battlefield) if (id !== src.id && isCreature(obj(s, id))) untap(s, obj(s, id));
        if (s.active === me.id) s.extraCombats += 1;
        log(s, `exerts ${src.def.name}`);
        break;
      }
      case 'pass':
        break;
      case 'untapAttackedTurn':
        if (me.attacked?.turn === s.turn) for (const id of me.attacked.ids) if (s.objects[id] && onBattlefield(s, obj(s, id))) untap(s, obj(s, id));
        break;
      case 'grilkaHit':
        if (tObj && onBattlefield(s, tObj)) me.grilka = { turn: s.turn, id: tObj.id };
        break;
      case 'goadLinked': {
        const src = selfOnField(s, item);
        if (!src) break;
        const both = [src, ...(tObj && onBattlefield(s, tObj) && isCreature(tObj) ? [tObj] : [])];
        for (const c of both) c.goaded = { by: me.id, until: LASTING };
        src.linked = [...(src.linked ?? []), ...both.map((c) => c.id)];
        log(s, `goads ${both.map((c) => c.def.name).join(' and ')}`);
        break;
      }
      case 'regrowUpTo': {
        const cards = me.graveyard.filter((id) => matches(s, obj(s, id), e.filter)).sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b);
        if (!cards.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'toHand', zone: 'graveyard', best: cards.slice(0, 1), candidates: cards, max: 1, n: 1, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'putHandUpTo': {
        const cards = me.hand.filter((id) => matches(s, obj(s, id), e.filter)).sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b);
        if (!cards.length) break;
        const max = e.n ?? 1;
        const bonus = e.namedBonus ? countBase(s, me.id, { of: 'namedLands' }) : 0;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'toBattlefield', zone: 'hand', best: cards.slice(0, max), candidates: cards, max, n: 1, chosen: [], ...(e.tapped ? { tapped: true } : {}), ...(bonus ? { bonus } : {}), ...(e.farragut ? { farragut: true } : {}), resume: { item, next: i + 1 } });
        return;
      }
      case 'spockReveal': {
        const top = me.library[me.library.length - 1];
        if (top === undefined) break;
        const c = obj(s, top);
        log(s, `reveals ${c.def.name}`);
        if (c.def.type === 'land') {
          askMay(s, me.id, item.sourceName, 'spockLand', true, { candidates: [top], resume: { item, next: i + 1 } });
          return;
        }
        if (manaValue(c.def.cost) <= countBase(s, me.id, { of: 'namedLands' }) && freeCastable(s, me, c)) {
          if (askFreeCast(s, me, top, item.sourceName, { from: 'library', no: 'draw' }, rest.resume)) return;
          break;
        }
        draw(s, me);
        break;
      }
      case 'kirkSearch': {
        // A basic land card or Starship Enterprise from the library or the graveyard: one of each name and zone to choose from.
        const ent = (id: number) => obj(s, id).def.name === 'Starship Enterprise';
        const basic = (id: number) => obj(s, id).def.type === 'land' && /\bBasic\b/.test(obj(s, id).def.typeLine ?? '');
        const seen = new Set<string>();
        const options = [...me.graveyard, ...me.library].filter((id) => {
          if (!ent(id) && !basic(id)) return false;
          const key = `${me.graveyard.includes(id) ? 'g' : 'l'}:${obj(s, id).def.name}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        if (!options.length) break;
        const hasEnt = [...me.battlefield, ...me.hand].some(ent);
        const pick = (hasEnt ? undefined : options.find((id) => ent(id) && me.library.includes(id)) ?? options.find(ent)) ?? options.find((id) => basic(id) && me.graveyard.includes(id)) ?? options.find(basic);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'search', best: pick !== undefined ? [pick] : [], candidates: options, max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'copySelf': {
        // Last-known information: it may have left the battlefield since.
        const src = s.objects[item.source];
        if (!src) break;
        const printed = copiable(src);
        place(s, newObject(s, { ...printed, id: `token:${printed.name}` }, me.id, true).id, 'battlefield', 'stack');
        log(s, `creates a token copy of ${printed.name}`);
        break;
      }
      case 'untapUpTo': {
        // After the picks: what changes nothing, then your own.
        const cs = battlefieldCreatures(s).filter((c) => c.id !== item.source && (c.owner === me.id || !shielded(c, me.id))).sort((a, b) => Number(a.tapped) - Number(b.tapped) || Number(b.owner === me.id) - Number(a.owner === me.id) || a.id - b.id);
        const best = cs.filter((c) => c.owner === me.id && c.tapped).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id).slice(0, e.n).map((c) => c.id);
        if (!cs.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'untap', best, exact: true, candidates: cs.map((c) => c.id), max: e.n, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'tapUpTo': {
        // After the picks: what changes nothing, then opponents'.
        const all = e.any ? s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield.map((id) => obj(s, id))) : battlefieldCreatures(s);
        const cs = all.filter((c) => c.id !== item.source && (c.owner === me.id || !shielded(c, me.id))).sort((a, b) => Number(b.tapped) - Number(a.tapped) || Number(a.owner === me.id) - Number(b.owner === me.id) || a.id - b.id);
        const worth = (c: GameObject) => (isCreature(c) ? 50 + creatureValue(s, c) : c.def.type === 'land' ? 40 : 0);
        const best = cs.filter((c) => !c.tapped && c.owner !== me.id).sort((a, b) => worth(b) - worth(a) || a.id - b.id).slice(0, e.n).map((c) => c.id);
        if (!cs.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'tap', best, ...(e.any ? {} : { exact: true }), candidates: cs.map((c) => c.id), max: e.n, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'uhura': {
        const q = tPlayer;
        if (!q || q.eliminated) break;
        const n = countBase(s, me.id, { of: 'namedLands' });
        const cards = q.library.slice(-n).reverse();
        q.library = q.library.slice(0, Math.max(0, q.library.length - n));
        for (const id of cards) place(s, id, 'exile', 'library');
        q.exile.push(...cards.filter((id) => !q.exile.includes(id)));
        // You may cast an instant or sorcery from among them: the player chooses.
        const spells = cards.map((id) => obj(s, id)).filter((c) => (c.def.type === 'instant' || c.def.type === 'sorcery') && freeCastable(s, me, c)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id);
        const ask: PendingUpTo = { player: me.id, sourceName: item.sourceName, what: 'cards', goal: 'uhura', candidates: spells.map((c) => c.id), best: spells.slice(0, 1).map((c) => c.id), max: 1, n: 0, chosen: [], zoneOf: q.id, looked: cards };
        if (!spells.length) {
          finishCards(s, ask, me);
          break;
        }
        s.upToAsks.push({ ...ask, resume: { item, next: i + 1 } });
        return;
      }
      case 'janice': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (c && onBattlefield(s, c) && isCreature(c)) addCounters(s, c, 1, me.id);
        const at = me.library.findLastIndex((x) => obj(s, x).def.type === 'land');
        if (at < 0) break;
        const land = me.library[at] as number;
        const rest = me.library.slice(at + 1);
        me.library = me.library.slice(0, at + 1);
        move(s, land, 'library', 'battlefield');
        if (onBattlefield(s, obj(s, land))) obj(s, land).tapped = true;
        shuffleInPlace(rest, () => rand(s));
        me.library = [...rest, ...me.library];
        break;
      }
      case 'tpring': {
        if (!tObj || !onBattlefield(s, tObj) || !isCreature(tObj)) break;
        const mine = livePicks(s, item)[0];
        if (!mine) break;
        const good = creatureStats(s, mine)[0] >= creatureStats(s, tObj)[1] - tObj.damage;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'fight', source: mine.id, tpring: true, best: good ? [tObj.id] : [], candidates: [tObj.id], max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'returnSubjectEnd': {
        const id = item.subject;
        if (id !== undefined && s.objects[id] && !s.objects[id]?.isToken) s.returns = [...(s.returns ?? []), id];
        break;
      }
      case 'planetKiller': {
        const src = selfOnField(s, item);
        const n = tPlayer ? tPlayer.battlefield.filter((id) => obj(s, id).def.type === 'land').length : 0;
        if (src && n) addCounters(s, src, n, me.id);
        break;
      }
      case 'botanyExile': {
        // Each opponent exiles a card of their choice from their graveyard; you may exile one from yours.
        const before = s.upToAsks.length;
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id || !q.graveyard.length) continue;
          const best = [...q.graveyard].sort((a, b) => cardWorth(obj(s, a)) - cardWorth(obj(s, b)) || a - b).slice(0, 1);
          askCards(s, q.id, item.sourceName, 'botany', [...q.graveyard], best, 1, { exact: true });
        }
        if (me.graveyard.length) {
          const best = me.graveyard.filter((id) => obj(s, id).def.type === 'creature').sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b).slice(0, 1);
          askCards(s, me.id, item.sourceName, 'botanyOwn', [...me.graveyard], best, 1, { source: item.source });
        }
        if (s.upToAsks.length === before) break;
        (s.upToAsks[s.upToAsks.length - 1] as PendingUpTo).resume = { item, next: i + 1 };
        return;
      }
      case 'botanyReturn': {
        const src = selfOnField(s, item);
        if (!src?.linked) break;
        const back = src.linked.filter((id) => me.exile.includes(id) && obj(s, id).def.type === 'creature');
        src.linked = src.linked.filter((id) => !back.includes(id));
        for (const id of back) move(s, id, 'exile', 'battlefield');
        break;
      }
      case 'communicator': {
        const src = s.objects[item.source];
        const host = src?.attachedTo;
        const n = me.battlefield.map((id) => obj(s, id)).filter((c) => c.id !== host && isCreature(c) && attachmentsOf(s, c).some((a) => subs(a).includes('Communicator'))).length;
        if (!n) break;
        for (let k = 0; k < n; k++) draw(s, me);
        runAbility(s, { ...item, ability: { effects: [{ k: 'putHandUpTo', filter: { type: 'land' }, n, tapped: true }] } });
        break;
      }
      case 'jaceTax': {
        const ap = player(s, s.active);
        if (ap.eliminated || ap.id === me.id) break;
        const team = ap.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c));
        const tax: Cost = { generic: 2 };
        if (team.length && findPayment(s, ap.id, tax)) {
          // The engine pays when its attackers could finish one of the Jaces.
          const force = team.filter((c) => !c.tapped && (!c.summoningSick || hasKeyword(c, 'haste'))).reduce((n, c) => n + Math.max(0, creatureStats(s, c)[0]), 0);
          const jaces = attackablePlaneswalkers(s, me).map((id) => obj(s, id)).filter((c) => subs(c).includes('Jace'));
          askMay(s, ap.id, item.sourceName, 'jacePay', jaces.some((j) => j.loyalty <= force), { xCost: tax, caster: me.id, ...rest });
          return;
        }
        me.jaceTurn = s.turn;
        break;
      }
      case 'handToBottom': {
        if (!me.hand.length) break;
        const worst = pickDiscard(s, me);
        askCards(s, me.id, item.sourceName, 'handBottom', [worst, ...me.hand.filter((id) => id !== worst)], [worst], 1, { exact: true, zone: 'hand', ...rest });
        return;
      }
      case 'firstResolution': {
        const src = s.objects[item.source];
        if (!src) break;
        if (src.resolvedTurn === s.turn) return;
        src.resolvedTurn = s.turn;
        break;
      }
      case 'dackGift': {
        const opps = s.players.filter((q) => !q.eliminated && q.id !== me.id);
        const found = revealCreatureCards(s, me, opps.length);
        log(s, `reveals ${found.map((id) => obj(s, id).def.name).join(', ') || 'no creature cards'} (${item.sourceName})`);
        for (const id of found) place(s, id, 'battlefield', 'library');
        shuffleInPlace(me.library, () => rand(s));
        const here = found.filter((id) => s.objects[id] && me.battlefield.includes(id));
        for (const id of here) obj(s, id).goaded = { by: me.id, until: LASTING };
        // The best one for the opponent with the least life: goaded, it fights the others.
        here.sort((a, b) => creatureValue(s, obj(s, b)) - creatureValue(s, obj(s, a)) || a - b);
        if (askDackTo(s, me, item.sourceName, here, opps.map((q) => q.id), rest.resume)) return;
        break;
      }
      case 'reproach': {
        if (!tPlayer) break;
        tPlayer.sealed = true;
        phaseOut(s, tPlayer.battlefield.filter((id) => obj(s, id).def.type !== 'land'));
        log(s, `P${tPlayer.id} has protection from everything until their next turn, and their nonland permanents phase out`);
        break;
      }
      case 'comeback': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (c && !c.isToken && player(s, c.owner).graveyard.includes(c.id)) s.comebacks = [...(s.comebacks ?? []), { id: c.id, to: me.id }];
        break;
      }
      case 'jhoira': {
        if (!tPlayer) break;
        const seen: number[] = [];
        let hit: number | undefined;
        while (tPlayer.library.length && hit === undefined) {
          const id = tPlayer.library[tPlayer.library.length - 1] as number;
          if (matches(s, obj(s, id), { historic: true, typeAny: ['artifact', 'creature', 'enchantment', 'land', 'planeswalker'] })) hit = id;
          else seen.push(tPlayer.library.pop() as number);
        }
        if (hit !== undefined) {
          const c = putUnder(s, hit, 'library', me.id);
          log(s, `puts ${c.def.name} from P${tPlayer.id}'s library onto the battlefield`);
          loseLife(s, me.id, manaValue(c.def.cost));
        }
        shuffleInPlace(seen, () => rand(s));
        tPlayer.library.unshift(...seen);
        break;
      }
      case 'payLifeDraw': {
        const x = item.x ?? 0;
        if (x < 1 || me.sealed || me.life < x) break;
        log(s, `pays ${x} life (${item.sourceName})`);
        loseLife(s, me.id, x);
        for (let k = 0; k < x; k++) draw(s, me);
        break;
      }
      case 'tapStunCards':
        for (const id of item.cards ?? []) {
          const c = s.objects[id];
          if (!c || !onBattlefield(s, c)) continue;
          if (!c.tapped) {
            c.tapped = true;
            becameTapped(s, c);
          }
          c.stun++;
        }
        break;
      case 'urMill': {
        const left: { seat: number; cards: number[] }[] = [];
        for (let k = 0; k < s.players.length; k++) {
          const q = player(s, (me.id + k) % s.players.length);
          if (!q.eliminated) left.push({ seat: q.id, cards: millCards(s, q, item.x ?? 0) });
        }
        log(s, `each player mills ${item.x ?? 0} (${item.sourceName})`);
        runAbility(s, withEffect(item, i, { k: 'urCast', left }), i);
        return;
      }
      case 'urCast': {
        // One free cast for each player, among the cards that player milled.
        const [now, ...later] = e.left;
        if (!now) break;
        const again = withEffect(item, i, { k: 'urCast', left: later });
        const q = player(s, now.seat);
        const pool = now.cards.filter((id) => q.graveyard.includes(id) && freeCastable(s, me, obj(s, id))).sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b);
        if (pool.length) askCards(s, me.id, item.sourceName, 'urPick', pool, pool.slice(0, 1), 1, { zoneOf: q.id, looked: now.cards, resume: { item: again, next: i } });
        else runAbility(s, again, i);
        return;
      }
      case 'gingerbrute': {
        const def: CardDef = { id: 'token:Gingerbrute', name: 'Gingerbrute', type: 'creature', typeLine: 'Token Artifact Creature — Food Golem', cost: { generic: 1 }, power: 1, toughness: 1, colors: [], keywords: ['haste'], activated: [{ tap: false, mana: { generic: 1 }, effects: [{ k: 'hasteOnlySelf' }] }, { tap: true, mana: { generic: 2 }, sacrifice: true, effects: [{ k: 'gain', n: 3 }] }] };
        place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
        break;
      }
      case 'hasteOnlySelf': {
        const src = selfOnField(s, item);
        if (src) src.hasteOnlyTurn = s.turn;
        break;
      }
      case 'map': {
        const def: CardDef = { id: 'token:Map', name: 'Map', type: 'artifact', typeLine: 'Token Artifact — Map', cost: { generic: 0 }, power: 0, toughness: 0, activated: [{ tap: true, mana: { generic: 1 }, sacrifice: true, sorcery: true, target: 'ownCreature', effects: [{ k: 'exploreTarget' }] }] };
        place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
        break;
      }
      case 'exploreTarget':
        if (!tObj) break;
        runAbility(s, { ...withEffect(item, i, { k: 'explore' }), subject: tObj.id, ok: -1 }, i);
        return;
      case 'impendingTick': {
        const src = selfOnField(s, item);
        if (!src || !src.charge) break;
        src.charge--;
        log(s, src.charge ? `${src.def.name}: ${src.charge} time counter${src.charge === 1 ? '' : 's'} left` : `${src.def.name} becomes a creature`);
        break;
      }
      case 'sunfall': {
        const all = battlefieldCreatures(s);
        for (const c of all) move(s, c.id, 'battlefield', 'exile');
        const body: CardDef = { id: 'token:Phyrexian', name: 'Phyrexian', type: 'creature', typeLine: 'Token Artifact Creature — Phyrexian', cost: { generic: 0 }, power: 0, toughness: 0, colors: [] };
        const def: CardDef = { id: 'token:Incubator', name: 'Incubator', type: 'artifact', typeLine: 'Token Artifact — Incubator', cost: { generic: 0 }, power: 0, toughness: 0, back: body, activated: [{ tap: false, mana: { generic: 2 }, effects: [{ k: 'transform' }] }] };
        const egg = newObject(s, def, me.id, true);
        place(s, egg.id, 'battlefield', 'stack');
        if (onBattlefield(s, egg)) addCounters(s, egg, all.length, me.id);
        log(s, `exiles ${all.length} creature${all.length === 1 ? '' : 's'} and incubates ${all.length}`);
        break;
      }
      case 'twilight': {
        const x = item.x ?? 0;
        gainLife(s, me.id, x);
        const others = battlefieldCreatures(s);
        for (let k = 0; k < x; k++) mite(s, me.id);
        if (x >= 5) destroyCreatures(s, others.filter((c) => onBattlefield(s, c) && !savedFromDestroy(c)));
        break;
      }
      case 'massPolymorph': {
        const mine = me.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c));
        for (const c of mine) move(s, c.id, 'battlefield', 'exile');
        log(s, `exiles ${mine.length} creature${mine.length === 1 ? '' : 's'} (${item.sourceName})`);
        if (!mine.length) break;
        if (e.later) {
          const src = s.objects[item.source];
          me.polymorphs = [...(me.polymorphs ?? []), { source: src?.id ?? item.source, name: item.sourceName, n: mine.length }];
          break;
        }
        revealCreatures(s, me, mine.length, item.sourceName);
        break;
      }
      case 'revealCreatures':
        revealCreatures(s, me, e.n, item.sourceName);
        break;
      case 'occultEpiphany': {
        const x = item.x ?? 0;
        for (let k = 0; k < x; k++) draw(s, me);
        if (!x || !me.hand.length) break;
        if (me.hand.length <= x) {
          epiphany(s, me, [...me.hand], item.sourceName);
          break;
        }
        // The engine keeps its dearest cards, but gives up one of each type first (a Spirit each).
        const cheap = [...me.hand].sort((a, b) => cardWorth(obj(s, a)) - cardWorth(obj(s, b)) || a - b);
        const types = new Set<string>();
        const fresh = cheap.filter((id) => typesOf(obj(s, id)).some((k) => !types.has(k)) && (typesOf(obj(s, id)).forEach((k) => types.add(k)), true));
        askCards(s, me.id, item.sourceName, 'epiphany', cheap, [...fresh, ...cheap.filter((id) => !fresh.includes(id))].slice(0, x), x, { exact: true, zone: 'hand', ...rest });
        return;
      }
      case 'lossAgain':
        for (const q of s.players) if (!q.eliminated && q.id !== me.id && q.lostTurn?.turn === s.turn) loseLife(s, q.id, q.lostTurn.n);
        break;
      case 'targetSacrifices': {
        if (!tPlayer) break;
        const pool = tPlayer.battlefield.map((id) => obj(s, id)).filter((c) => (e.types.includes('creature') && isCreature(c)) || (e.types.includes('planeswalker') && c.def.type === 'planeswalker')).sort((a, b) => permWorth(s, a) - permWorth(s, b) || a.id - b.id);
        if (pool.length > 1) {
          // The rest waits: what is discarded and lost comes after the sacrifice.
          askCards(s, tPlayer.id, item.sourceName, 'costSac', pool.map((c) => c.id), [(pool[0] as GameObject).id], 1, { exact: true, ...rest });
          return;
        }
        payCostWith(s, tPlayer, 'costSac', pool.map((c) => c.id));
        break;
      }
      case 'amass': {
        let armies = me.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c) && subs(c).includes('Army'));
        if (!armies.length) {
          const def: CardDef = { id: `token:${e.subtype} Army`, name: `${e.subtype} Army`, type: 'creature', typeLine: `Token Creature — ${e.subtype} Army`, cost: { generic: 0 }, power: 0, toughness: 0, colors: ['B'] };
          const army = newObject(s, def, me.id, true);
          place(s, army.id, 'battlefield', 'stack');
          armies = me.battlefield.includes(army.id) ? [army] : [];
        }
        if (armies.length > 1) {
          armies.sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
          askCards(s, me.id, item.sourceName, 'amassPick', armies.map((c) => c.id), [(armies[0] as GameObject).id], 1, { exact: true, n: e.n, names: [e.subtype], ...rest });
          return;
        }
        if (armies[0]) amassOn(s, me, armies[0], e.n, e.subtype);
        break;
      }
      case 'subjectKeywords': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (c && onBattlefield(s, c)) c.tempKeywords = [...c.tempKeywords, ...e.keywords];
        break;
      }
      case 'proteus': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const q = player(s, tObj.owner);
        const id = tObj.id;
        const card = !tObj.isToken;
        move(s, id, 'battlefield', 'library');
        if (card && s.objects[id]) {
          const home = player(s, obj(s, id).owner);
          if (removeIfIn(home.library, id)) home.library.unshift(id);
        }
        if (q.eliminated) break;
        const seen: number[] = [];
        let hit: number | undefined;
        while (q.library.length && hit === undefined) {
          const c = q.library.pop() as number;
          if (isCreatureCard(obj(s, c).def)) hit = c;
          else seen.push(c);
        }
        q.library.unshift(...seen);
        if (hit !== undefined) {
          log(s, `P${q.id} reveals ${obj(s, hit).def.name} and puts it onto the battlefield`);
          place(s, hit, 'battlefield', 'library');
        }
        if (seen.length > 1) {
          // Its controller puts the rest on the bottom in any order.
          askCards(s, q.id, item.sourceName, 'bottomOrder', seen, [], seen.length, rest);
          return;
        }
        break;
      }
      case 'empowerJace': {
        let jaces = me.battlefield.map((id) => obj(s, id)).filter((c) => c.isToken && c.def.type === 'planeswalker' && subs(c).includes('Jace'));
        if (!jaces.length) {
          const def: CardDef = { id: 'token:Jace', name: 'Jace', type: 'planeswalker', typeLine: 'Token Planeswalker — Jace', cost: { generic: 0 }, power: 0, toughness: 0, colors: ['U'], loyalty: 0, activated: [{ tap: false, loyalty: -1, effects: [{ k: 'surveil', n: 1 }] }, { tap: false, loyalty: -3, effects: [{ k: 'draw', n: 1 }] }] };
          const jace = newObject(s, def, me.id, true);
          place(s, jace.id, 'battlefield', 'stack');
          jaces = [jace];
          log(s, 'creates a Jace token');
        }
        if (jaces.length > 1) {
          jaces.sort((a, b) => b.loyalty - a.loyalty || a.id - b.id);
          askCards(s, me.id, item.sourceName, 'empowerPick', jaces.map((c) => c.id), [(jaces[0] as GameObject).id], 1, { exact: true, n: e.n, ...rest });
          return;
        }
        (jaces[0] as GameObject).loyalty += e.n;
        break;
      }
      case 'factOrFiction': {
        const top = me.library.slice(-5).reverse();
        if (!top.length) break;
        if (item.oppPick === undefined) {
          log(s, `reveals ${top.map((id) => obj(s, id).def.name).join(', ')} (${item.sourceName})`);
          askWhichOpp(s, me, item, i);
          return;
        }
        // The engine splits the best card from the rest.
        const order = [...top].sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b);
        askCards(s, item.oppPick, item.sourceName, 'fofSplit', top, order.slice(0, 1), top.length, { looked: top, caster: me.id, ...rest });
        return;
      }
      case 'phaseOutTarget':
        if (tObj) phaseOut(s, [tObj.id]);
        break;
      case 'shoreLeave': {
        const src = selfOnField(s, item);
        if (!src || !tObj || !onBattlefield(s, tObj) || !isCreature(tObj)) break;
        becomeCopy(s, src, tObj, false, { nonLegendary: true, addTypes: ['Robot'] }, true);
        src.def = { ...src.def, typeLine: /\bArtifact\b/.test(src.def.typeLine ?? '') ? src.def.typeLine : (src.def.typeLine ?? '').replace(/Creature/, 'Artifact Creature') };
        log(s, `${item.sourceName} becomes a copy of ${tObj.def.name} until end of turn`);
        break;
      }
      case 'echoOfEons': {
        for (const q of s.players) {
          if (q.eliminated) continue;
          for (const z of ['hand', 'graveyard'] as ZoneName[]) for (const id of [...q[z]]) if (id !== item.objectId) move(s, id, z, 'library');
          shuffleInPlace(q.library, () => rand(s));
        }
        for (const q of s.players) if (!q.eliminated) for (let k = 0; k < 7; k++) draw(s, q);
        break;
      }
      case 'scute': {
        const src = selfOnField(s, item);
        const lands = me.battlefield.filter((id) => obj(s, id).def.type === 'land').length;
        if (src && lands >= 6) {
          // Safety cap: copies double on every land, so stop at 32 of them (docs/PLAN.md).
          if (me.battlefield.filter((id) => obj(s, id).def.name === src.def.name).length >= SCUTE_CAP) break;
          const printed = copiable(src);
          place(s, newObject(s, { ...printed, id: `token:${printed.name}` }, me.id, true).id, 'battlefield', 'stack');
        } else creatureToken(s, me.id, 'Insect', 1, 1, ['G'], []);
        break;
      }
      case 'guardianProject': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!c) break;
        const others = [...me.battlefield.filter((id) => id !== c.id && isCreature(obj(s, id))), ...me.graveyard.filter((id) => obj(s, id).def.type === 'creature')];
        if (!others.some((id) => obj(s, id).def.name === c.def.name)) draw(s, me);
        break;
      }
      case 'brainstorm': {
        // Draw three, then the player puts two cards from their hand back on top (the second one chosen ends on top).
        for (let k = 0; k < (e.n ?? 3); k++) draw(s, me);
        const order = [...me.hand].sort((a, b) => cardWorth(obj(s, a)) - cardWorth(obj(s, b)) || a - b);
        if (me.hand.length > 2) {
          s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'putBack', zone: 'hand', best: order.slice(0, 2), candidates: order, max: 2, n: 0, chosen: [], resume: { item, next: i + 1 } });
          return;
        }
        putBackOnTop(s, me, order);
        break;
      }
      case 'ponder': {
        // You may shuffle; otherwise put the three cards back in the order you choose.
        const top = me.library.slice(-3);
        if (!top.length) break;
        const lands = me.battlefield.filter((id) => obj(s, id).def.type === 'land').length;
        const useful = top.filter((id) => (obj(s, id).def.type === 'land') === lands < 5).length;
        askMay(s, me.id, item.sourceName, 'ponderShuffle', useful === 0, { looked: top, resume: { item, next: i + 1 } });
        return;
      }
      case 'satyr': {
        const top = me.library.slice(-4).reverse();
        const lands = top.filter((id) => obj(s, id).def.type === 'land');
        if (!lands.length) {
          for (const id of top) move(s, id, 'library', 'graveyard');
          break;
        }
        askCards(s, me.id, item.sourceName, 'satyr', lands, lands.slice(0, 1), 1, { looked: top, resume: { item, next: i + 1 } });
        return;
      }
      case 'borgReveal': {
        const q = tPlayer;
        if (!q || q.eliminated) break;
        const at = q.library.findLastIndex((x) => obj(s, x).def.type === 'creature');
        const from = at < 0 ? 0 : at;
        const revealed = q.library.slice(from).reverse();
        q.library = q.library.slice(0, from);
        const hit = at < 0 ? undefined : revealed[0];
        const rest = revealed.filter((x) => x !== hit);
        if (hit !== undefined) {
          q.library.push(hit);
          assimilate(s, me, hit, 'library');
          selfOnField(s, item)?.linked?.push(hit);
        }
        shuffleInPlace(rest, () => rand(s));
        q.library = [...rest, ...q.library];
        break;
      }
      case 'giftPerfection': {
        const hits: number[] = [];
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id) continue;
          const at = q.library.findLastIndex((x) => obj(s, x).def.type === 'creature');
          const from = at < 0 ? 0 : at;
          const revealed = q.library.slice(from);
          q.library = q.library.slice(0, from);
          if (at >= 0) {
            hits.push(revealed[0] as number);
            q.library.push(revealed[0] as number);
          }
          const rest = revealed.slice(at >= 0 ? 1 : 0);
          shuffleInPlace(rest, () => rand(s));
          q.library = [...rest, ...q.library];
        }
        if (!hits.length) break;
        // Assimilate one of the revealed creature cards: the player chooses.
        const best = [...hits].sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b).slice(0, 1);
        askCards(s, me.id, item.sourceName, 'gift', hits, best, 1, { exact: true, resume: { item, next: i + 1 } });
        return;
      }
      case 'joinCollective': {
        const all = battlefieldCreatures(s).filter((c) => !savedFromDestroy(c));
        const n = all.filter((c) => !isArtifact(c.def)).length;
        destroyCreatures(s, all);
        for (let k = 0; k < n; k++) borgToken(s, me.id);
        break;
      }
      case 'chamberTokens': {
        const src = selfOnField(s, item);
        const n = src?.charge ?? 0;
        for (let k = 0; k < n; k++) borgToken(s, me.id);
        break;
      }
      case 'transwarp': {
        const milled = me.library.slice(-5);
        millCards(s, me, 5);
        const arts = milled.filter((id) => me.graveyard.includes(id) && isArtifact(obj(s, id).def)).sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b);
        if (!arts.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'toHand', zone: 'graveyard', best: arts.slice(0, 2), candidates: arts, max: 2, n: 1, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'vox':
        me.vox = { turn: s.turn, creature: true, craft: true };
        break;
      case 'assimilateWounded': {
        // One ask per opponent: up to one of their creature cards that died this turn.
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id || q.diedIds?.turn !== s.turn) continue;
          const cs = q.diedIds.ids.filter((id) => q.graveyard.includes(id)).sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b);
          if (cs.length) s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'assimilate', zoneOf: q.id, best: cs.slice(0, 1), candidates: cs, max: 1, n: 1, chosen: [] });
        }
        break;
      }
      case 'assessorExile': {
        const q = tPlayer;
        const src = selfOnField(s, item);
        if (!q) break;
        const cards = [...q.graveyard];
        for (const id of cards) move(s, id, 'graveyard', 'exile');
        if (src) src.linked = [...(src.linked ?? []), ...cards];
        if (cards.length) log(s, `exiles P${q.id}'s graveyard`);
        break;
      }
      case 'assessorAssimilate': {
        const src = selfOnField(s, item);
        if (!src?.linked) break;
        const cs = src.linked.filter((id) => s.objects[id] && obj(s, id).def.type === 'creature' && player(s, obj(s, id).owner).exile.includes(id)).sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b);
        if (!cs.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'assimilate', ...(new Set(cs.map((id) => obj(s, id).owner)).size === 1 ? { zoneOf: obj(s, cs[0] as number).owner } : {}), best: cs.slice(0, 1), candidates: cs, max: 1, n: 1, chosen: [], source: src.id });
        break;
      }
      case 'releaseLinked': {
        const src = selfOnField(s, item);
        if (!src?.linked) break;
        for (const id of src.linked) {
          const o = s.objects[id];
          if (!o || !onBattlefield(s, o)) continue;
          move(s, id, 'battlefield', 'exile');
          const back = s.objects[id];
          if (back && player(s, back.owner).exile.includes(id)) move(s, id, 'exile', 'battlefield');
        }
        src.linked = undefined;
        break;
      }
      case 'deliverChaos': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const n = manaValue((tObj.baseDef ?? tObj.def).cost);
        move(s, tObj.id, 'battlefield', 'exile');
        for (let k = 0; k < n; k++) borgToken(s, me.id);
        break;
      }
      case 'hughReplicate': {
        // Replicate {2}{U}: the player pays it any number of times (the engine pays once when it can).
        if (!findPayment(s, me.id, { generic: 2, U: 1 })) break;
        askMay(s, me.id, item.sourceName, 'replicate', true, { xCost: { generic: 2, U: 1 }, resume: { item, next: i + 1 } });
        return;
      }
      case 'diamond': {
        const src = selfOnField(s, item);
        const n = src?.charge ?? 0;
        if (n) runAbility(s, { ...item, ability: { effects: [{ k: 'poolAny', n }] } });
        break;
      }
      case 'topFromGy': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        move(s, tObj.id, 'graveyard', 'library');
        log(s, `puts ${tObj.def.name} on top of their library`);
        break;
      }
      case 'conquest': {
        const src = selfOnField(s, item);
        if (!src) break;
        src.charge = (src.charge ?? 0) + 1;
        const n = src.charge >= 6 ? 2 : 1;
        for (let k = 0; k < n; k++) borgToken(s, me.id);
        break;
      }
      case 'station': {
        const src = selfOnField(s, item);
        if (src) addCharge(s, src, item.x ?? 0);
        break;
      }
      case 'charge': {
        const n = e.n;
        if (e.best) {
          // Up to one target Spacecraft: the engine charges its own.
          const mine = bestChargeTarget(s, me);
          const ships = s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield).filter((id) => subs(obj(s, id)).includes('Spacecraft') && (obj(s, id).owner === me.id || !shielded(obj(s, id), me.id)));
          if (!ships.length) break;
          const best = mine && ships.includes(mine.id) ? [mine.id] : [];
          askCards(s, me.id, item.sourceName, 'chargeShip', [...best, ...ships.filter((id) => !best.includes(id))], best, 1, { n, ...rest });
          return;
        }
        const onto = e.self ? selfOnField(s, item) : tObj && onBattlefield(s, tObj) ? tObj : null;
        if (onto) addCharge(s, onto, e.double ? (onto.charge ?? 0) : n);
        break;
      }
      case 'assimilate': {
        if (!tObj) break;
        const zone = (['battlefield', 'graveyard', 'exile', 'library', 'hand'] as ZoneName[]).find((z) => player(s, tObj.owner)[z].includes(tObj.id));
        if (!zone || (zone !== 'battlefield' && tObj.def.type !== 'creature')) break;
        const a = assimilate(s, me, tObj.id, zone);
        const src = s.objects[item.source];
        if (src) src.linked = [...(src.linked ?? []), a.id];
        break;
      }
      case 'vibranium': {
        for (let k = 0; k < e.n; k++) vibraniumToken(s, me);
        break;
      }
      case 'attachToken': {
        const src = selfOnField(s, item);
        const def: CardDef = { id: `token:${e.name}`, name: e.name, type: 'creature', typeLine: `Token Creature — ${e.name}`, cost: { generic: 0 }, power: e.power, toughness: e.toughness, colors: e.colors };
        const tok = newObject(s, def, me.id, true);
        place(s, tok.id, 'battlefield', 'stack');
        if (src && onBattlefield(s, tok) && isCreature(tok)) src.attachedTo = tok.id;
        break;
      }
      case 'okoye': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        addCounters(s, tObj, 1, me.id);
        tObj.okoyeTurn = s.turn;
        break;
      }
      case 'shuri': {
        const arts = me.battlefield.filter((id) => isArtifact(obj(s, id).def)).length;
        if (arts >= 3) draw(s, me);
        if (arts >= 6) for (const c of battlefieldCreatures(s)) if (c.owner === me.id) { c.modPower += 2; c.modToughness += 2; }
        break;
      }
      case 'wakandaForever': {
        const top = me.library.slice(-e.n).reverse();
        log(s, `reveals ${top.length} cards (${item.sourceName})`);
        const perms = top.filter((id) => !['instant', 'sorcery'].includes(obj(s, id).def.type)).sort((a, b) => cardWorth(obj(s, b)) - cardWorth(obj(s, a)) || a - b);
        if (!perms.length) {
          for (const id of top) if (removeIfIn(me.library, id)) place(s, id, 'graveyard', 'library');
          break;
        }
        // A permanent card onto the battlefield (then one into your hand): the player chooses each.
        askCards(s, me.id, item.sourceName, 'wakandaField', perms, perms.slice(0, 1), 1, { looked: top, resume: { item, next: i + 1 } });
        return;
      }
      case 'millTakeArtLand': {
        const milled = millCards(s, me, e.n);
        const cards = milled.map((id) => obj(s, id)).filter((c) => (isArtifact(c.def) || c.def.type === 'land') && me.graveyard.includes(c.id)).sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id);
        if (!cards.length) break;
        askCards(s, me.id, item.sourceName, 'tchaka', cards.map((c) => c.id), [(cards[0] as GameObject).id], 1, { resume: { item, next: i + 1 } });
        return;
      }
      case 'herb': {
        // You may sacrifice a creature: the engine's pick is your best nontoken creature (a token would not come back).
        const mine = battlefieldCreatures(s).filter((x) => x.owner === me.id && (x.realOwner ?? x.owner) === me.id);
        if (!mine.length) {
          setMonarch(s, me.id);
          break;
        }
        const best = mine.filter((x) => !x.isToken).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id).slice(0, 1).map((c) => c.id);
        askCards(s, me.id, item.sourceName, 'herb', mine.map((c) => c.id), best, 1, { resume: { item, next: i + 1 } });
        return;
      }
      case 'topToField': {
        const id = me.library[me.library.length - 1];
        if (id === undefined) break;
        const c = obj(s, id);
        if (['instant', 'sorcery'].includes(c.def.type)) {
          me.library.pop();
          place(s, id, 'hand', 'library');
          log(s, `puts a card into the hand (${item.sourceName})`);
          break;
        }
        askMay(s, me.id, item.sourceName, 'toField', true, rest);
        return;
      }
      case 'martialCoup': {
        const x = item.x ?? 0;
        if (x >= 5) destroyCreatures(s, battlefieldCreatures(s));
        runAbility(s, { ...item, ability: { effects: [{ k: 'token', n: x, power: 1, toughness: 1, name: 'Soldier', colors: ['W'] }] } });
        break;
      }
      case 'copyHost': {
        const src = selfOnField(s, item);
        const host = src?.attachedTo !== undefined ? s.objects[src.attachedTo] : undefined;
        if (!host || !onBattlefield(s, host)) break;
        const printed = copiable(host);
        place(s, newObject(s, applyCopyMods({ ...printed, id: `token:${printed.name}` }, e.mods), me.id, true).id, 'battlefield', 'stack');
        log(s, `creates a token copy of ${printed.name}`);
        break;
      }
      case 'attachSubjectTo': {
        const eq = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (eq && onBattlefield(s, eq) && tObj && onBattlefield(s, tObj) && isCreature(tObj) && tObj.owner === me.id) eq.attachedTo = tObj.id;
        break;
      }
      case 'conduit': {
        if (tObj && me.graveyard.includes(tObj.id) && me.spellsTurn?.turn !== s.turn) tObj.conduitTurn = s.turn;
        break;
      }
      case 'reanimateFinal': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        move(s, tObj.id, 'graveyard', 'battlefield');
        if (onBattlefield(s, tObj)) tObj.finality = true;
        break;
      }
      case 'blinkSelf': {
        const src = selfOnField(s, item);
        if (!src) break;
        move(s, src.id, 'battlefield', 'exile');
        if (player(s, src.owner).exile.includes(src.id)) move(s, src.id, 'exile', 'battlefield');
        break;
      }
      case 'copyPerCommanderCast': {
        const src = s.objects[item.source];
        const n = me.command.concat(me.battlefield, me.graveyard, me.exile).map((id) => s.objects[id]).filter((c) => c?.isCommander).reduce((t, c) => t + (c as GameObject).castCount, 0);
        if (!src || n <= 0) break;
        const printed = copiable(src);
        for (let k = 0; k < n; k++) place(s, newObject(s, { ...printed, id: `token:${printed.name}` }, me.id, true).id, 'battlefield', 'stack');
        log(s, `creates ${n} cop${n === 1 ? 'y' : 'ies'} of ${printed.name}`);
        break;
      }
      case 'throneFight': {
        const mine = (item.with !== undefined ? s.objects[item.with] : undefined) ?? battlefieldCreatures(s).filter((c) => c.owner === me.id).sort((a, b) => creatureStats(s, b)[0] - creatureStats(s, a)[0] || a.id - b.id)[0];
        if (!mine || !onBattlefield(s, mine) || mine.owner !== me.id) break;
        addCounters(s, mine, 1, me.id);
        if (!tObj || !onBattlefield(s, tObj)) break;
        fight(s, mine, tObj);
        sba(s);
        if (!onBattlefield(s, tObj) && me.battlefield.some((id) => obj(s, id).isCommander)) setMonarch(s, me.id);
        break;
      }
      case 'treasureTapped': {
        makeTreasure(s, me, true);
        break;
      }
      case 'grahaHero': {
        const src = s.objects[item.source];
        const sp = item.spell !== undefined ? s.objects[item.spell] : undefined;
        if (!src || !sp || src.trigTurn === s.turn) break;
        const x = manaValue(sp.def.cost) + (sp.xPaid ?? 0);
        if (x < 1 || me.life <= x) break;
        // You may pay X life (the engine pays only with life to spare).
        askMay(s, me.id, item.sourceName, 'graha', me.life - x >= 15, { n: x, source: item.source, resume: { item, next: i + 1 } });
        return;
      }
      case 'partnerWith': {
        const who = tPlayer ?? me;
        const i = who.library.findIndex((id) => obj(s, id).def.name === e.name);
        if (i < 0) break;
        const id = who.library[i] as number;
        who.library.splice(i, 1);
        place(s, id, 'hand', 'library');
        shuffleInPlace(who.library, () => rand(s));
        log(s, `puts ${e.name} into the hand`);
        break;
      }
      case 'jobSelect': {
        const src = selfOnField(s, item);
        const def: CardDef = { id: 'token:Hero', name: 'Hero', type: 'creature', typeLine: 'Token Creature — Hero', cost: { generic: 0 }, power: 1, toughness: 1, colors: [] };
        const hero = newObject(s, def, me.id, true);
        place(s, hero.id, 'battlefield', 'stack');
        if (src && onBattlefield(s, hero)) src.attachedTo = hero.id;
        break;
      }
      case 'mogCopyOn': {
        me.mogCopyTurn = s.turn;
        break;
      }
      case 'countersHost': {
        const src = selfOnField(s, item);
        const host = src?.attachedTo !== undefined ? s.objects[src.attachedTo] : undefined;
        if (host && onBattlefield(s, host)) addCounters(s, host, e.n, me.id);
        break;
      }
      case 'guard': {
        const src = selfOnField(s, item);
        if (src && tObj && tObj.id !== src.id && onBattlefield(s, tObj)) src.guarding = tObj.id;
        break;
      }
      case 'blueMage': {
        const src = s.objects[item.source];
        const host = src?.attachedTo !== undefined ? s.objects[src.attachedTo] : undefined;
        const defender = host ? s.combat?.attackers.find((a) => a.id === host.id)?.target : undefined;
        if (defender === undefined) break;
        const dp = player(s, defender);
        // Up to one instant or sorcery card from the defending player's graveyard: the player chooses.
        const cards = dp.graveyard.map((id) => obj(s, id)).filter((c) => (c.def.type === 'instant' || c.def.type === 'sorcery') && freeCastable(s, me, c)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id);
        if (!cards.length) break;
        askCards(s, me.id, item.sourceName, 'blueMage', cards.map((c) => c.id), findPayment(s, me.id, { generic: 3 }) ? [(cards[0] as GameObject).id] : [], 1, { source: item.source, resume: { item, next: i + 1 } });
        return;
      }
      case 'untapTarget': {
        if (tObj && onBattlefield(s, tObj)) untap(s, tObj);
        break;
      }
      case 'fandaniel': {
        const n = 2 * me.graveyard.filter((id) => ['instant', 'sorcery'].includes(obj(s, id).def.type)).length;
        if (n === 0) break;
        for (const q of s.players) {
          if (q.id === me.id || q.eliminated) continue;
          const mine = q.battlefield.map((id) => obj(s, id)).filter((c) => isCreature(c) && !c.isToken).sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id);
          if (!mine.length) {
            if (n > 0) loseLife(s, q.id, n);
            continue;
          }
          // The player sacrifices a creature or loses the life (their choice; the engine's pick: sacrifice when the loss is large).
          const best = n >= 6 || q.life <= n ? [mine[0]!.id] : [];
          s.upToAsks.push({ player: q.id, sourceName: item.sourceName, what: 'punish', best, candidates: mine.map((c) => c.id), max: 1, n, chosen: [], loseOnly: true });
        }
        break;
      }
      case 'soulCounters': {
        const src = selfOnField(s, item);
        const n = item.x ?? s.players.filter((q) => q.lostTurn?.turn === s.turn).length;
        if (src) addCharge(s, src, n);
        break;
      }
      case 'estinien': {
        const n = me.dragonHits?.turn === s.turn ? me.dragonHits.ids.length : 0;
        for (let k = 0; k < n; k++) draw(s, me);
        if (n > 0) loseLife(s, me.id, n);
        break;
      }
      case 'krile': {
        const src = s.objects[item.source];
        const sp = item.spell !== undefined ? s.objects[item.spell] : undefined;
        if (!src || !sp || src.trigTurn === s.turn) break;
        const mv = manaValue(sp.def.cost) + (sp.xPaid ?? 0);
        const cards = me.graveyard.map((id) => obj(s, id)).filter((c) => c.def.type === 'creature' && manaValue(c.def.cost) === mv).sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id).map((c) => c.id);
        if (!cards.length) break;
        askCards(s, me.id, item.sourceName, 'krile', cards, cards.slice(0, 1), 1, { source: src.id, ...rest });
        return;
      }
      case 'uriangerLook': {
        const src = selfOnField(s, item);
        const id = me.library.pop();
        if (id === undefined || !src) break;
        place(s, id, 'exile', 'library');
        src.stash = [...(src.stash ?? []), id];
        break;
      }
      case 'uriangerPlay': {
        const src = s.objects[item.source];
        for (const id of src?.stash ?? []) {
          const c = s.objects[id];
          if (c && player(s, c.owner).exile.includes(id)) c.impulse = { until: s.turn, by: me.id, reduce: 2 };
        }
        break;
      }
      case 'landFromHand': {
        // Archaeomancer's Map: only while that opponent has more lands than you.
        const sj = item.subject !== undefined ? s.objects[item.subject] : undefined;
        const lands = (q: Player) => q.battlefield.filter((id) => obj(s, id).def.type === 'land').length;
        if (sj && lands(player(s, sj.owner)) <= lands(me)) break;
        const cards = me.hand.filter((id) => obj(s, id).def.type === 'land');
        if (!cards.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'toBattlefield', zone: 'hand', best: cards.slice(0, 1), candidates: cards, max: 1, n: 1, chosen: [], ...rest });
        return;
      }
      case 'dig': {
        // Look at the top cards and choose the ones to keep; the rest go to the bottom.
        const top = me.library.slice(-e.n).reverse();
        if (!top.length) break;
        const lands = me.battlefield.filter((id) => obj(s, id).def.type === 'land').length;
        const score = (id: number) => {
          const d = obj(s, id).def;
          if (d.type === 'land') return lands < 5 ? 20 : 0;
          return 10 + manaValue(d.cost);
        };
        const keep = [...top].sort((a, b) => score(b) - score(a) || a - b).slice(0, e.take);
        askCards(s, me.id, item.sourceName, 'dig', top, keep, Math.min(e.take, top.length), { exact: true, looked: top, resume: { item, next: i + 1 } });
        return;
      }
      case 'chekovAsk': {
        const names = ['Let the engine pick each time', 'Reveal until a land card', 'Reveal until a nonland card', 'Draw normally'];
        askName(s, me.id, item.sourceName, 'chekov', names, me.chekovMode === 'land' ? 1 : me.chekovMode === 'nonland' ? 2 : me.chekovMode === 'draw' ? 3 : 0, { resume: { item, next: i + 1 } });
        return;
      }
      case 'counterAbility': {
        // The top opposing ability is the engine's pick; your own come last, and alone they are left be.
        if (!item.aiming && item.aimed) {
          const id = item.aimed[aimKey(raw)]?.[0];
          if (id !== undefined) counterAbilityItem(s, id);
          break;
        }
        const abilities = [...s.stack].reverse().filter((it) => it.kind !== 'spell' && it.copy?.of !== 'spell' && it.id !== item.id).sort((a, b) => Number(a.controller === me.id) - Number(b.controller === me.id));
        if (!abilities.length || abilities[0]!.controller === me.id) break;
        if (item.aiming && abilities.length === 1) {
          item.aimed = { ...item.aimed, [aimKey(raw)]: [abilities[0]!.id] };
          break;
        }
        if (abilities.length === 1) {
          counterAbilityItem(s, abilities[0]!.id);
          break;
        }
        askName(s, me.id, item.sourceName, 'counterAbility', abilities.map((it) => `${it.sourceName}'s ability`), 0, { carry: abilities.map((it) => it.id), resume: { item, next: i + 1 } });
        return;
      }
      case 'castFreeExile': {
        if (!tObj || !player(s, tObj.owner).graveyard.includes(tObj.id)) break;
        if (askFreeCast(s, me, tObj.id, item.sourceName, { from: 'graveyard', no: 'graveyard', flashback: true }, rest.resume)) return;
        break;
      }
      case 'bottomSelf': {
        const src = s.objects[item.source];
        if (!src) break;
        const owner = player(s, src.owner);
        if (!removeIfIn(owner.graveyard, src.id)) break;
        place(s, src.id, 'library', 'graveyard');
        owner.library.unshift(owner.library.pop() as number);
        break;
      }
      case 'stasis': {
        const src = selfOnField(s, item);
        const host = src?.attachedTo !== undefined ? s.objects[src.attachedTo] : undefined;
        if (!host) break;
        if (s.combat) {
          s.combat.attackers = s.combat.attackers.filter((a) => a.id !== host.id);
          s.combat.blocks = s.combat.blocks.filter((b) => b.blocker !== host.id && b.attacker !== host.id);
        }
        const n = player(s, host.owner).battlefield.filter((id) => isCreature(obj(s, id)) && obj(s, id).tapped).length;
        for (let k = 0; k < n; k++) draw(s, me);
        break;
      }
      case 'addPoolAny': {
        runAbility(s, { ...item, ability: { effects: [{ k: 'addPool', mana: { [item.color ?? neededColor(s, me)]: e.n } }] } });
        break;
      }
      case 'adventureFromGy': {
        const src = s.objects[item.source];
        if (!src || !player(s, src.owner).graveyard.includes(src.id)) break;
        // Until the end of its owner's next turn.
        let k = 1;
        let seat = nextAlive(s, s.active);
        while (seat !== src.owner && k < s.players.length) {
          seat = nextAlive(s, seat);
          k++;
        }
        src.advGyUntil = s.turn + k;
        break;
      }
      case 'zemo': {
        const src = selfOnField(s, item);
        if (src && tObj && me.graveyard.includes(tObj.id)) tObj.zemoFrom = src.id;
        break;
      }
      case 'connive': {
        const c = e.who === 'self' ? selfOnField(s, item) : e.who === 'target' ? tObj : item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!c || !onBattlefield(s, c)) break;
        connive(s, me, c.id);
        break;
      }
      case 'loseSpellMv': {
        const sp = item.spell !== undefined ? s.objects[item.spell] : undefined;
        if (!sp) break;
        const n = manaValue(sp.def.cost);
        const q = player(s, sp.owner);
        if (n > 0 && !q.eliminated) loseLife(s, q.id, n);
        break;
      }
      case 'syphon': {
        let n = 0;
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id || !q.hand.length) continue;
          askDiscard(s, q, 1);
          n++;
        }
        for (let k = 0; k < n; k++) draw(s, me);
        break;
      }
      case 'shrinkAll': {
        const x = item.x ?? 0;
        if (!x) break;
        for (const c of battlefieldCreatures(s)) {
          c.modPower -= x;
          c.modToughness -= x;
        }
        log(s, `all creatures get -${x}/-${x}`);
        break;
      }
      case 'lookPut': {
        const looked = me.library.slice(-e.n).reverse();
        const hits = looked.filter((id) => matches(s, obj(s, id), e.filter)).sort((a, b) => manaValue(obj(s, b).def.cost) - manaValue(obj(s, a).def.cost) || a - b);
        if (hits.length) {
          s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'fromTop', looked, best: [hits[0] as number], candidates: hits, max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
          return;
        }
        bottomRandom(s, me, looked);
        break;
      }
      case 'copyToken': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const printed = copiable(tObj);
        const def = applyCopyMods({ ...printed, id: `token:${printed.name}` }, e.mods);
        const exileAtEnd = !!e.mods.exileEnd;
        const copies = e.onePlus ? 1 + countOf(s, me.id, e.onePlus) : e.kickedN && (item.kicked || (item.objectId !== undefined && s.objects[item.objectId]?.kicked)) ? e.kickedN : (e.copies ?? 1);
        for (let k = 0; k < copies; k++) {
          const tok = newObject(s, def, me.id, true);
          place(s, tok.id, 'battlefield', 'stack');
          if (!onBattlefield(s, tok)) continue;
          if (exileAtEnd) tok.exileStep = true;
          if (e.sacEnd) tok.sacEnd = true;
          if (e.haste) tok.tempKeywords = [...tok.tempKeywords, 'haste'];
        }
        log(s, `creates ${copies > 1 ? `${copies} token copies` : 'a token copy'} of ${printed.name}`);
        break;
      }
      case 'drawGreatestMv': {
        const n = Math.max(0, ...me.battlefield.map((id) => manaValue(obj(s, id).def.cost)));
        const who = tPlayer ?? me;
        for (let k = 0; k < n; k++) draw(s, who);
        break;
      }
      case 'copySpell': {
        const it = s.stack.find((x) => x.kind === 'spell' && x.objectId === item.spell) ?? item.copied;
        if (it) for (let k = e.perCommanderCast ? commanderCasts(s, me) : e.nX ? (item.x ?? 0) : 1; k > 0; k--) copyStackSpell(s, it, me.id);
        break;
      }
      case 'courser': {
        const cmds = me.command.filter((id) => obj(s, id).isCommander && isCreature(obj(s, id)));
        if (!cmds.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'courser', best: [cmds[0] as number], candidates: cmds, max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'stealMuted': {
        const src = selfOnField(s, item);
        if (!src || !tObj || !onBattlefield(s, tObj) || tObj.owner === me.id) break;
        gainControl(s, tObj, me.id, src.id);
        tObj.heldMute = true;
        recomputeGrants(s);
        break;
      }
      case 'territorial': {
        const src = selfOnField(s, item);
        if (!src) break;
        const last = src.lastAttack && src.lastAttack.turns === me.turns - 1 ? src.lastAttack.target : -1;
        const opts = s.players.filter((q) => !q.eliminated && q.id !== me.id && q.id !== last);
        if (!opts.length) {
          src.tapped = true;
          log(s, `${src.def.name} taps (no opponent to choose)`);
          break;
        }
        const pick = opts[Math.floor(rand(s) * opts.length)] as Player;
        src.mustAttackP = { turn: s.turn, player: pick.id };
        log(s, `${src.def.name} must attack P${pick.id}`);
        break;
      }
      case 'stampede': {
        const order = s.players.filter((q) => !q.eliminated).map((q) => q.id);
        const start = order.indexOf(me.id);
        const voters = [...order.slice(start), ...order.slice(0, start)];
        s.upToAsks.push({ player: voters[0] as number, sourceName: item.sourceName, what: 'vote', caster: me.id, voters: voters.slice(1), votes: { wild: 0, free: 0 }, candidates: [], max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'mirrorSubject': {
        const src = selfOnField(s, item);
        const subj = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!src || !subj || subj.id === src.id || !onBattlefield(s, subj)) break;
        const better = creatureValue(s, subj) > creatureValue(s, src);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'copy', source: src.id, copyMods: { name: nameOf(src), legendary: true }, copyTemp: true, best: better ? [subj.id] : [], candidates: [subj.id], max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'manifest': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const q = player(s, tObj.owner);
        move(s, tObj.id, 'battlefield', 'exile');
        const top = q.library.pop();
        if (top === undefined) break;
        const card = obj(s, top);
        // Face down: a 2/2 with no name or abilities; a creature card can be turned face up for its mana cost.
        faceDown(card, card.def.type === 'creature' ? card.def.cost : undefined, 'Manifested card');
        place(s, top, 'battlefield', 'library');
        log(s, `P${q.id} manifests the top card of their library`);
        break;
      }
      case 'meld': {
        const one = selfOnField(s, item);
        const two = one && me.battlefield.map((id) => obj(s, id)).find((o) => o.id !== one.id && !o.isToken && o.def.name === e.with && (o.realOwner ?? o.owner) === me.id);
        if (!one || !two || one.isToken || (one.realOwner ?? one.owner) !== me.id) break;
        move(s, one.id, 'battlefield', 'exile');
        move(s, two.id, 'battlefield', 'exile');
        if (!me.exile.includes(one.id) || !me.exile.includes(two.id)) break;
        s.cmdMoved = s.cmdMoved?.filter((x) => x.id !== one.id && x.id !== two.id);
        one.baseDef = one.def;
        one.def = { ...e.into, cost: { generic: manaValue(one.def.cost) + manaValue(two.def.cost) } };
        move(s, one.id, 'exile', 'battlefield');
        one.melded = two.id;
        log(s, `melds into ${e.into.name}`);
        break;
      }
      case 'faceUp': {
        const src = selfOnField(s, item);
        if (!src || !src.baseDef || src.def.id !== 'manifest') break;
        src.def = src.baseDef;
        src.baseDef = undefined;
        log(s, `turns ${src.def.name} face up`);
        break;
      }
      case 'eshki': {
        const src = selfOnField(s, item);
        if (src) addCounters(s, src, 1, me.id);
        const spell = item.spell !== undefined ? s.objects[item.spell] : undefined;
        const pw = spell && spell.def.type === 'creature' ? spell.def.power : 0;
        if (pw >= 4) draw(s, me);
        if (pw >= 6 && src && onBattlefield(s, src)) {
          const dn = Math.max(0, creatureStats(s, src)[0]);
          for (const q of s.players) if (!q.eliminated && q.id !== me.id) damagePlayer(s, q.id, dn, me.id, src.id);
        }
        break;
      }
      case 'avalanche': {
        const big = battlefieldCreatures(s).filter((c) => c.owner === me.id && creatureStats(s, c)[0] >= 4).length;
        for (let k = 0; k < big; k++) draw(s, me);
        const xv = me.hand.length;
        for (const c of battlefieldCreatures(s)) {
          if (c.owner !== me.id) continue;
          c.modPower += xv;
          c.modToughness += xv;
        }
        break;
      }
      case 'putFromHand': {
        const cap = item.x ?? 0;
        const cards = me.hand.filter((id) => { const d = obj(s, id).def; return d.type !== 'instant' && d.type !== 'sorcery' && manaValue(d.cost) <= cap; }).sort((a, b) => manaValue(obj(s, b).def.cost) - manaValue(obj(s, a).def.cost) || a - b);
        if (!cards.length) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'toBattlefield', zone: 'hand', best: [cards[0] as number], candidates: cards, max: 1, n: 1, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'steal':
        if (tObj && onBattlefield(s, tObj) && tObj.owner !== me.id) gainControl(s, tObj, me.id);
        break;
      case 'treasurePerDeath': {
        let n = item.x ?? 0;
        if (item.x === undefined) for (const q of s.players) if (q.deaths?.turn === s.turn) n += q.deaths.n;
        for (let k = 0; k < n; k++) makeTreasure(s, me, false);
        break;
      }
      case 'exertSelf': {
        const src = selfOnField(s, item);
        if (src) src.exerted = true;
        break;
      }
      case 'selfKeyword': {
        const src = selfOnField(s, item);
        if (src) src.tempKeywords = [...src.tempKeywords, e.keyword];
        break;
      }
      case 'divide': {
        dealDivided(s, item);
        break;
      }
      case 'monstrosity': {
        const src = selfOnField(s, item);
        if (!src || src.monstrous) return;
        addCounters(s, src, e.n, me.id);
        src.monstrous = true;
        log(s, `${src.def.name} becomes monstrous`);
        for (const t of src.def.triggers ?? []) if (t.on === 'monstrous') queueTrigger(s, src, src.owner, t, undefined, undefined, item.x ?? e.n);
        break;
      }
      case 'damageByHand':
        for (const q of s.players) if (!q.eliminated && q.id !== me.id && q.hand.length) damagePlayer(s, q.id, q.hand.length, me.id, item.source);
        break;
      case 'goad':
        if (tObj && onBattlefield(s, tObj) && isCreature(tObj)) {
          tObj.goaded = { by: me.id, until: nextOwnTurn(s, me.id) };
          log(s, `goads ${tObj.def.name}`);
        }
        break;
      case 'subjectKeyword': {
        const o = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (o && onBattlefield(s, o)) o.tempKeywords = [...o.tempKeywords, e.keyword];
        break;
      }
      case 'landfallDamage': {
        const land = item.subject !== undefined ? s.objects[item.subject] : undefined;
        const dn = e.n + (land && subs(land).includes('Mountain') ? e.bonus : 0);
        if (tPlayer) damagePlayer(s, tPlayer.id, dn, me.id, item.source);
        else if (tObj) hurtObject(s, tObj, dn, item.source, me.id);
        break;
      }
      case 'punish': {
        if (!tPlayer || tPlayer.eliminated) break;
        const cs = battlefieldCreatures(s).filter((c) => c.owner === tPlayer.id).sort((a, b) => creatureValue(s, a) - creatureValue(s, b) || a.id - b.id);
        if (!cs.length) {
          damagePlayer(s, tPlayer.id, e.n, me.id, item.source);
          break;
        }
        // The player chooses: a creature to sacrifice, or none and take the damage. The engine gives up a small creature.
        const cheap = creatureValue(s, cs[0]!) <= 6 || tPlayer.life <= e.n * 2;
        s.upToAsks.push({ player: tPlayer.id, sourceName: item.sourceName, what: 'punish', best: cheap ? [cs[0]!.id] : [], candidates: cs.map((c) => c.id), max: 1, n: e.n, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'payXDamage': {
        if (!tgt) break;
        const cost: Cost = { generic: 0, R: 1 };
        let max = -1;
        for (let x = 0; x <= 30; x++) {
          if (!findPayment(s, me.id, { ...cost, generic: x })) break;
          max = x;
        }
        if (max < 0) break;
        // The engine pays just enough to kill a creature, or everything at a player.
        const need = tObj && isCreature(tObj) ? Math.max(0, creatureStats(s, tObj)[1] - tObj.damage) : max;
        const best = Math.min(max, need);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'payX', xCost: cost, ...(best > 0 ? { xBest: best } : {}), candidates: [], max, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'smelt': {
        if (!tObj || !onBattlefield(s, tObj) || !isArtifact(tObj.def)) break;
        const mv = manaValue(tObj.def.cost);
        if (!savedFromDestroy(tObj)) move(s, tObj.id, 'battlefield', 'graveyard');
        const src = selfOnField(s, item);
        if (src) src.modPower += mv;
        break;
      }
      case 'damageUpToX': {
        const n = item.x ?? 0;
        if (!tPlayer || n <= 0) break;
        const cs = battlefieldCreatures(s).filter((c) => c.owner === tPlayer.id && !shielded(c, me.id)).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        if (!cs.length) break;
        const kill = cs.filter((c) => creatureStats(s, c)[1] - c.damage <= n);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'damage', best: kill.slice(0, 1).map((c) => c.id), candidates: cs.map((c) => c.id), max: 1, n, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'wheel': {
        for (const q of s.players) {
          if (q.eliminated) continue;
          const tossed = [...q.hand];
          for (const id of tossed) {
            removeFrom(q.hand, id);
            place(s, id, 'graveyard', 'hand');
          }
          discarded(s, q, tossed);
        }
        for (const q of s.players) if (!q.eliminated) for (let k = 0; k < 7; k++) draw(s, q);
        log(s, 'each player discards their hand and draws seven cards');
        break;
      }
      case 'animate': {
        const src = selfOnField(s, item);
        if (!src) break;
        src.animated = true;
        setTmpBase(s, src, [e.power, e.toughness]);
        src.tmpTypes = e.types;
        src.animColors = e.colors;
        src.tempKeywords = [...src.tempKeywords, ...e.keywords, ...(s.active === me.id ? (e.yourTurnKeywords ?? []) : [])];
        break;
      }
      case 'emblem':
        me.emblems = [...(me.emblems ?? []), e.name];
        log(s, 'gets an emblem');
        break;
      case 'fightTarget': {
        const a = e.subject ? (item.subject !== undefined ? s.objects[item.subject] : undefined) : selfOnField(s, item);
        if (a && tObj && onBattlefield(s, a) && onBattlefield(s, tObj) && isCreature(a) && isCreature(tObj)) fight(s, a, tObj);
        break;
      }
      case 'fightUpTo': {
        if (!tObj || !onBattlefield(s, tObj) || !isCreature(tObj)) break;
        const foes = battlefieldCreatures(s).filter((c) => c.owner !== me.id && !shielded(c, me.id)).sort((a, b) => creatureValue(s, b) - creatureValue(s, a) || a.id - b.id);
        if (!foes.length) break;
        // Chosen before the +X/+X of Primal Might.
        const more = item.aiming ? (item.x ?? 0) : 0;
        const p0 = creatureStats(s, tObj)[0] + more;
        const good = foes.filter((c) => wardOk(s, c, me.id) && creatureStats(s, c)[1] - c.damage <= p0 && creatureStats(s, c)[0] < creatureStats(s, tObj)[1] + more - tObj.damage);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'fight', source: tObj.id, best: good.slice(0, 1).map((c) => c.id), candidates: foes.map((c) => c.id), max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'addPool': {
        const mana = { ...poolOf(s, me) };
        for (const [c, n] of Object.entries(e.mana)) mana[c as Color] = (mana[c as Color] ?? 0) + (n as number);
        if (e.plusX) mana.C = (mana.C ?? 0) + (item.x ?? 0);
        if (e.only) {
          // Mana with a spending limit is kept apart (106.6).
          const made = Object.entries(e.mana).flatMap(([c, n]) => Array.from({ length: n as number }, (): PoolTag => ({ color: c as Color, from: item.source, only: e.only as CardFilter })));
          setPool(s, me, { ...poolOf(s, me) }, !!e.allTurn || poolAllTurn(s, me), [...poolTagged(s, me), ...made]);
          break;
        }
        setPool(s, me, mana, !!e.allTurn || poolAllTurn(s, me));
        break;
      }
      case 'drawOnDamage':
        if (tObj && onBattlefield(s, tObj)) tObj.drawDmgTurn = s.turn;
        break;
      case 'doublePower':
        if (tObj && onBattlefield(s, tObj)) tObj.modPower += Math.max(0, creatureStats(s, tObj)[0]);
        break;
      case 'loam': {
        if (!tPlayer || !tPlayer.graveyard.length) break;
        const cards = [...tPlayer.graveyard].reverse();
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'shuffleIn', zone: 'graveyard', zoneOf: tPlayer.id, best: tPlayer.id === me.id ? cards.filter((id) => obj(s, id).def.type !== 'land') : cards, candidates: cards, max: cards.length, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'moveOwnCounter': {
        // Tidus: from the first target onto the second.
        const to = livePicks(s, item)[0];
        if (tObj && to && moveCounter(s, me, item.sourceName, tObj, to, rest)) return;
        break;
      }
      case 'kimahri': {
        const src = selfOnField(s, item);
        if (!tObj || !onBattlefield(s, tObj)) break;
        tObj.tapped = true;
        if (!src || !isCreature(tObj)) break;
        const [tp, tt] = [tObj.baseDef ?? tObj.def].map((d) => [d.power ?? 0, d.toughness ?? 0])[0] as [number, number];
        const own = src.baseDef ?? src.def;
        const better = tp + tt > (own.power ?? 0) + (own.toughness ?? 0);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'copy', keepName: true, source: src.id, best: better ? [tObj.id] : [], candidates: [tObj.id], max: 1, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'sinDrain': {
        const src = selfOnField(s, item);
        if (!src) break;
        const all: GameObject[] = [];
        for (const q of s.players) {
          if (q.eliminated) continue;
          for (const id of q.battlefield) {
            const c = obj(s, id);
            const d = c.def;
            const kind = isCreature(c) || isArtifact(d) || d.type === 'enchantment' || /\bEnchantment\b/.test(d.typeLine ?? '');
            if (c.id !== src.id && kind && hasAnyCounter(c)) all.push(c);
          }
        }
        if (!all.length) break;
        // The engine's pick: opponents' permanents, and your own that only carry stun counters.
        const best = all.filter((c) => c.owner !== me.id || totalCounters(c) === c.stun);
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'drain', source: src.id, best: best.map((c) => c.id), candidates: all.map((c) => c.id), max: all.length, n: 0, chosen: [], resume: { item, next: i + 1 } });
        return;
      }
      case 'tuckSelf': {
        const card = s.objects[item.source];
        if (!card) break;
        const owner = player(s, card.owner);
        if (!removeIfIn(owner.graveyard, card.id)) break;
        place(s, card.id, 'library', 'graveyard');
        shuffleInPlace(owner.library, () => rand(s));
        log(s, `${card.def.name} is shuffled into its owner's library`);
        break;
      }
      case 'moveAllCounters': {
        const from = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!from || !tObj || from.id === tObj.id || !aimLives(s, item, from.id) || !onBattlefield(s, from) || !onBattlefield(s, tObj)) break;
        // Any number of them: one question for each kind, all of them being the engine's pick.
        for (const k of kindsOn(from)) {
          const n = countKind(from, k);
          const name = kindName(from, k);
          const names = Array.from({ length: n + 1 }, (_, j) => (j === n ? 'none' : `${n - j} ${name}${n - j === 1 ? '' : 's'}`));
          askName(s, me.id, item.sourceName, 'moveCount', names, 0, { carry: [from.id, tObj.id, n], counter: k });
        }
        break;
      }
      case 'gainToughness': {
        const subject = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (item.lki) gainLife(s, me.id, item.lki.toughness);
        else if (subject) gainLife(s, me.id, Math.max(0, creatureStats(s, subject)[1]));
        break;
      }
      case 'gainDamage':
        gainLife(s, me.id, item.x ?? 0);
        break;
      case 'surveil': {
        if (askScry(s, me, e.n, item.sourceName, true, { item, next: i + 1 })) return;
        break;
      }
      case 'fogNon':
        s.fogSubtype = e.subtype;
        break;
      case 'pickOne': {
        if (e.bothIfCommander && me.battlefield.some((id) => obj(s, id).isCommander)) {
          runAbility(s, { ...item, ability: { effects: e.options.flat() } });
          break;
        }
        const random = (e.random || (e.randomUnlessDiscarded && me.discarded?.turn !== s.turn)) && item.mode === undefined;
        const usedSrc = e.unused ? s.objects[item.source] : undefined;
        // Chosen (and noted) as it went on the stack.
        if (e.eachTurn && item.mode !== undefined) {
          runAbility(s, { ...item, ability: { effects: e.options[item.mode] ?? [] } });
          break;
        }
        const used = usedSrc?.modesUsed ?? [];
        const best = random ? Math.floor(rand(s) * e.options.length) : item.mode ?? (pickOneOrder(s, me, e.options).find((m) => !used.includes(m)) as number);
        if (best === undefined || used.includes(best)) break;
        if (usedSrc) usedSrc.modesUsed = [...used, best];
        if (e.random || random) log(s, `${item.sourceName}: option ${best + 1} at random`);
        runAbility(s, { ...item, ability: { effects: e.options[best] ?? [] } });
        break;
      }
      case 'predation': {
        for (const victim of battlefieldCreatures(s).filter((c) => c.owner !== me.id)) {
          const def: CardDef = { id: 'token:Phyrexian Beast', name: 'Phyrexian Beast', type: 'creature', typeLine: 'Token Creature — Phyrexian Beast', cost: { generic: 0 }, power: 4, toughness: 4, colors: ['G'] };
          const beast = newObject(s, def, me.id, true);
          place(s, beast.id, 'battlefield', 'stack');
          hurtObject(s, victim, 4, beast.id, me.id);
          hurtObject(s, beast, Math.max(0, creatureStats(s, victim)[0]), victim.id, victim.owner);
        }
        break;
      }
      case 'lootDig': {
        const looked = me.library.slice(-e.n).reverse();
        const cards = looked.map((id) => obj(s, id)).filter((c) => c.def.type === 'creature' && manaValue(c.def.cost) <= countLands(s, me)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id).map((c) => c.id);
        if (!cards.length) {
          bottomRandom(s, me, looked);
          break;
        }
        askCards(s, me.id, item.sourceName, 'takeField', cards, cards.slice(0, 1), 1, { looked, ...rest });
        return;
      }
      case 'freeCast': {
        const pool = me.hand
          .map((id) => obj(s, id))
          .filter((c) => manaValue(c.def.cost) <= e.maxMv && freeCastable(s, me, c))
          .sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id)
          .map((c) => c.id);
        if (!pool.length) break;
        askCards(s, me.id, item.sourceName, 'freePick', pool, pool.slice(0, 1), 1, rest);
        return;
      }
      case 'oozeEat': {
        if (!tObj) break;
        const owner = s.players.find((q) => q.graveyard.includes(tObj.id));
        if (!owner) break;
        const creature = tObj.def.type === 'creature';
        move(s, tObj.id, 'graveyard', 'exile');
        const src = selfOnField(s, item);
        if (creature && src) {
          addCounters(s, src, 1);
          gainLife(s, me.id, 1);
        }
        break;
      }
      case 'subjectBoost': {
        const subject = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!subject || !onBattlefield(s, subject)) break;
        if (e.counters) addCounters(s, subject, e.counters);
        if (e.haste) subject.tempKeywords = [...subject.tempKeywords, 'haste'];
        break;
      }
      case 'doubleAll': {
        for (const c of battlefieldCreatures(s)) {
          if (c.owner !== me.id) continue;
          const [pw, tg] = creatureStats(s, c);
          c.modPower += Math.max(0, pw);
          c.modToughness += Math.max(0, tg);
        }
        break;
      }
      case 'doubleCounters': {
        if (tObj && onBattlefield(s, tObj)) addCounters(s, tObj, Math.max(0, creatureStats(s, tObj)[0]));
        break;
      }
      case 'divideDamage': {
        dealDivided(s, item);
        break;
      }
      case 'hideaway': {
        const looked = me.library.slice(-e.n).reverse();
        if (!looked.length) break;
        // The engine's pick: the most expensive permanent card, then an instant or sorcery, then a land.
        const rank = (d: CardDef) => (d.type === 'land' ? 2 : d.type === 'instant' || d.type === 'sorcery' ? 1 : 0);
        const best = looked
          .map((id) => obj(s, id))
          .sort((a, b) => rank(a.def) - rank(b.def) || manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id)[0] as GameObject;
        askCards(s, me.id, item.sourceName, 'hideaway', looked, [best.id], 1, { exact: true, looked, source: item.source, resume: { item, next: i + 1 } });
        return;
      }
      case 'playHidden': {
        const src = selfOnField(s, item);
        const card = src?.hidden !== undefined ? s.objects[src.hidden] : undefined;
        if (!src || !card || card.faceDown === undefined || !player(s, card.owner).exile.includes(card.id)) break;
        // It is played now, as this resolves, whatever its timing; if it isn't, it stays hidden.
        card.impulse = { until: s.turn, free: true, by: me.id };
        const ask: PendingUpTo = { player: me.id, sourceName: item.sourceName, what: 'play', candidates: [card.id], max: 1, n: 0, chosen: [] };
        if (playNowActions(s, ask).length < 2) {
          card.impulse = undefined;
          log(s, `can't play the hidden card now (${item.sourceName})`);
          break;
        }
        s.upToAsks.push(ask);
        break;
      }
      case 'exileAllGraveyards': {
        for (const q of s.players) exileGraveyardOf(s, q);
        break;
      }
      case 'landDig': {
        const seen: number[] = [];
        let land: number | undefined;
        while (me.library.length) {
          const id = me.library.pop() as number;
          if (obj(s, id).def.type === 'land') {
            land = id;
            break;
          }
          seen.push(id);
        }
        shuffleInPlace(seen, () => rand(s));
        me.library.unshift(...seen);
        if (land !== undefined) {
          place(s, land, 'battlefield', 'library');
          obj(s, land).tapped = true;
        }
        break;
      }
      case 'stun': {
        const src = selfOnField(s, item);
        if (src) src.stun++;
        break;
      }
      case 'impulse':
        impulseExile(s, me, e.byTrigger ? (item.x ?? 0) : e.kickedN && (item.kicked || (item.objectId !== undefined && s.objects[item.objectId]?.kicked)) ? e.kickedN : e.n, e.until, e.burn, e.spellsOnly);
        break;
      case 'discover': {
        const skipped: number[] = [];
        let hit: GameObject | undefined;
        while (me.library.length) {
          const id = me.library.pop() as number;
          const c = obj(s, id);
          if (c.def.type !== 'land' && (e.maxMv === undefined || manaValue(c.def.cost) <= e.maxMv)) {
            hit = c;
            break;
          }
          skipped.push(id);
        }
        shuffleInPlace(skipped, () => rand(s));
        me.library.unshift(...skipped);
        if (!hit) break;
        const mv = manaValue(hit.def.cost);
        if (e.treasureDiff && mv < e.castMv) for (let k = 0; k < e.castMv - mv; k++) makeTreasure(s, me, true);
        // Cast it free, or put it into your hand.
        if (mv > e.castMv) me.hand.push(hit.id);
        else if (askFreeCast(s, me, hit.id, item.sourceName, { no: 'hand' }, rest.resume)) return;
        break;
      }
      case 'ignite': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const dn = Math.max(0, creatureStats(s, tObj)[0]);
        for (const c of battlefieldCreatures(s)) if (c.id !== tObj.id) hurtObject(s, c, dn, tObj.id, me.id);
        for (const q of s.players) if (q.id !== me.id) damagePlayer(s, q.id, dn, me.id, tObj.id);
        break;
      }
      case 'chaosWarp': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        const owner = player(s, tObj.owner);
        const token = tObj.isToken;
        move(s, tObj.id, 'battlefield', 'library');
        if (!token) shuffleInPlace(owner.library, () => rand(s));
        const top = owner.library[owner.library.length - 1];
        if (top !== undefined) {
          const t = obj(s, top);
          if (t.def.type !== 'instant' && t.def.type !== 'sorcery') {
            owner.library.pop();
            place(s, top, 'battlefield', 'library');
          }
        }
        break;
      }
      case 'spread': {
        // "Up to N other targets": opponents with the least life first, then anything else it could hit.
        const all = enumTargets(s, 'any', me.id, item.source, false).filter((x) => !tgt || !sameTarget(x, tgt)).flatMap((x) => (x.t === 'player' ? [-(x.id + 1)] : x.t === 'object' ? [x.id] : []));
        const foes = s.players.filter((q) => all.includes(-(q.id + 1)) && q.id !== me.id).sort((a, b) => a.life - b.life || a.id - b.id).map((q) => -(q.id + 1));
        const theirs = all.filter((id) => id >= 0 && obj(s, id).owner !== me.id);
        const order = [...foes, ...theirs, ...all.filter((id) => !foes.includes(id) && !theirs.includes(id))];
        if (!order.length) break;
        askCards(s, me.id, item.sourceName, 'spread', order, foes.slice(0, e.count), e.count, { source: item.source, n: e.n, ...rest });
        return;
      }
      case 'selfDragon': {
        const src = selfOnField(s, item);
        if (!src) break;
        src.tmpTypes = [...(src.tmpTypes ?? []), 'Dragon'];
        if (e.power !== undefined) setTmpBase(s, src, [e.power, e.toughness ?? e.power]);
        src.tempKeywords = [...src.tempKeywords, 'flying'];
        break;
      }
      case 'untapAttackers': {
        for (const a of s.combat?.attackers ?? []) untap(s, obj(s, a.id));
        break;
      }
      case 'extraCombat':
        s.extraCombats += 1;
        break;
      case 'putDragonAttacking': {
        if (!s.combat?.attackers.some((a) => a.id === item.source)) break;
        const cards = me.hand.map((id) => obj(s, id)).filter((c) => c.def.type === 'creature' && subs(c).includes('Dragon')).sort((a, b) => b.def.power - a.def.power || a.id - b.id).map((c) => c.id);
        if (!cards.length) break;
        askCards(s, me.id, item.sourceName, 'dragonAttack', cards, cards.slice(0, 1), 1, { source: item.source, ...rest });
        return;
      }
      case 'myriad': {
        const combat = s.combat;
        const src = s.objects[item.source];
        const att = combat?.attackers.find((a) => a.id === item.source);
        if (!combat || !src || !att) break;
        const others = s.players.filter((q) => !q.eliminated && q.id !== me.id && q.id !== att.target);
        if (!others.length) break;
        // For each other opponent: a token attacking that player or a planeswalker they control, or none.
        others.forEach((q, k) => {
          const to: { target: number; pw?: number }[] = [{ target: q.id }, ...attackablePlaneswalkers(s, q).map((pw) => ({ target: q.id, pw }))];
          askName(s, me.id, item.sourceName, 'myriad', [...to.map((x) => (x.pw !== undefined ? obj(s, x.pw).def.name : `player ${q.id + 1}`)), 'no token'], 0, { source: src.id, attack: { id: src.id, to }, ...(k === others.length - 1 ? rest : {}) });
        });
        return;
      }
      case 'destroyOppArtifact': {
        const foes = tPlayer ? [tPlayer] : s.players.filter((q) => !q.eliminated && q.id !== me.id);
        const arts = foes.flatMap((q) => q.battlefield.map((id) => obj(s, id))).filter((o) => isArtifact(o.def) && !shielded(o, me.id)).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id).map((o) => o.id);
        if (!arts.length) break;
        askCards(s, me.id, item.sourceName, 'destroyOne', arts, arts.slice(0, 1), 1, { exact: true, ...rest });
        return;
      }
      case 'burnOthers': {
        for (const q of s.players) if (q.id !== me.id && q.id !== tPlayer?.id && !q.eliminated) damagePlayer(s, q.id, e.n, me.id, item.source);
        break;
      }
      case 'dieBurn': {
        if (!tgt) break;
        let max = 0;
        while (max < 20 && findPayment(s, me.id, { generic: 0, R: max + 1 })) max++;
        if (!max) break;
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'payX', xCost: { generic: 0 }, xColor: 'R', xBest: max, candidates: [], max, n: 0, chosen: [], ...rest });
        return;
      }
      case 'lookTakeAny':
      case 'lookTake': {
        const looked = me.library.slice(-e.n).reverse();
        const cards = looked.map((id) => obj(s, id)).filter((c) => (e.k === 'lookTake' ? subtypesOf(c.def).includes(e.subtype) : matches(s, c, e.filter))).sort((a, b) => manaValue(b.def.cost) - manaValue(a.def.cost) || a.id - b.id).map((c) => c.id);
        if (!cards.length) {
          if (e.anyOrder && looked.length > 1) {
            askCards(s, me.id, item.sourceName, 'bottomOrder', looked, [], looked.length, rest);
            return;
          }
          bottomRandom(s, me, looked);
          break;
        }
        askCards(s, me.id, item.sourceName, 'take', cards, cards.slice(0, 1), 1, { looked, ...(e.anyOrder ? { anyOrder: true } : {}), ...rest });
        return;
      }
      case 'topToHand': {
        const src = selfOnField(s, item);
        const top = me.library[me.library.length - 1];
        if (top !== undefined && matches(s, obj(s, top), e.filter, src ?? undefined)) {
          me.library.pop();
          me.hand.push(top);
        }
        break;
      }
      case 'ritual': {
        const n = e.perTappedOppLand
          ? s.players.filter((q) => q.id !== me.id).reduce((t, q) => t + q.battlefield.filter((id) => obj(s, id).def.type === 'land' && obj(s, id).tapped).length, 0)
          : e.n;
        // Mana Geyser: that much red mana in your pool.
        if (n > 0) {
          const mana = { ...poolOf(s, me) };
          mana.R = (mana.R ?? 0) + n;
          setPool(s, me, mana, poolAllTurn(s, me));
          log(s, `adds ${n} red mana`);
        }
        break;
      }
      case 'toHandSelf': {
        const o = s.objects[item.source];
        if (o && me.graveyard.includes(o.id)) move(s, o.id, 'graveyard', 'hand');
        break;
      }
      case 'bounceSelf': {
        const src = selfOnField(s, item);
        if (src) move(s, src.id, 'battlefield', 'hand');
        break;
      }
      case 'beholdTreasure': {
        const has = [...me.battlefield, ...me.hand].some((id) => obj(s, id).def.type === 'creature' && subs(obj(s, id)).includes('Dragon'));
        if (has) makeTreasure(s, me, false);
        break;
      }
      case 'tokensOfSubject': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!c) break;
        const printed = c.baseDef ?? c.def;
        for (let k = 0; k < e.n; k++) place(s, newObject(s, { ...printed, id: `token:${printed.name}` }, me.id, true).id, 'battlefield', 'stack');
        log(s, `creates ${e.n} token copies of ${printed.name}`);
        break;
      }
      case 'copyCard': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        const tok = newObject(s, applyCopyMods({ ...tObj.def, id: `token:${tObj.def.name}` }, e.mods), me.id, true);
        place(s, tok.id, 'battlefield', 'stack');
        if (e.mods.sacEnd && onBattlefield(s, tok)) tok.sacEnd = true;
        log(s, `creates a token copy of ${tObj.def.name}`);
        break;
      }
      case 'sacOneThen': {
        const all = me.battlefield.map((id) => obj(s, id)).filter((c) => matches(s, c, e.filter)).sort((a, b) => sacWorth(s, a) - sacWorth(s, b) || a.id - b.id);
        // Nothing to sacrifice: the rest doesn't happen.
        if (!all.length) return;
        if (all.length > 1) {
          askCards(s, me.id, item.sourceName, 'sacOne', all.map((c) => c.id), [(all[0] as GameObject).id], 1, { exact: true, ...rest });
          return;
        }
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, all[0]);
        log(s, `sacrifices ${(all[0] as GameObject).def.name} (${item.sourceName})`);
        move(s, (all[0] as GameObject).id, 'battlefield', 'graveyard');
        break;
      }
      case 'revealUntil': {
        const seen: number[] = [];
        let hit: number | undefined;
        let shown = 0;
        while (me.library.length && hit === undefined) {
          const id = me.library.pop() as number;
          shown++;
          if (matches(s, obj(s, id), e.filter)) hit = id;
          else seen.push(id);
        }
        log(s, `reveals ${shown} card${shown === 1 ? '' : 's'} (${item.sourceName})`);
        shuffleInPlace(seen, () => rand(s));
        me.library.unshift(...seen);
        if (hit !== undefined) {
          place(s, hit, 'battlefield', 'library');
          log(s, `puts ${obj(s, hit).def.name} onto the battlefield`);
        }
        if (e.hurt && shown) damagePlayer(s, me.id, shown, me.id, item.source);
        break;
      }
      case 'cantBlockTarget': {
        if (tObj && onBattlefield(s, tObj)) tObj.tempKeywords = [...tObj.tempKeywords, 'cantBlock'];
        break;
      }
      case 'prepare': {
        const src = selfOnField(s, item);
        if (src) prepare(s, src);
        break;
      }
      case 'level': {
        const src = selfOnField(s, item);
        if (!src || (src.level ?? 1) !== e.n - 1) break;
        src.level = e.n;
        log(s, `${src.def.name} becomes level ${e.n}`);
        for (const t of src.def.triggers ?? []) if (t.on === 'levelUp' && t.cond?.level === e.n) queueTrigger(s, src, src.owner, t);
        break;
      }
      case 'echo': {
        const src = selfOnField(s, item);
        const cost = src?.def.echo;
        if (!src || !cost) break;
        if (findPayment(s, me.id, cost)) {
          // Worth it with mana to spare; its enter trigger has already happened.
          askMay(s, me.id, item.sourceName, 'echo', countLands(s, me) >= manaValue(cost) + 2, { xCost: cost, source: src.id, ...rest });
          return;
        }
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, src);
        log(s, `sacrifices ${src.def.name} (echo not paid)`);
        move(s, src.id, 'battlefield', 'graveyard');
        break;
      }
      case 'encore': {
        const src = s.objects[item.source];
        if (!src) break;
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id) continue;
          const tok = newObject(s, { ...src.def, id: `token:${src.def.name}` }, me.id, true);
          place(s, tok.id, 'battlefield', 'stack');
          if (!onBattlefield(s, tok)) continue;
          tok.tempKeywords = [...tok.tempKeywords, 'haste'];
          tok.mustAttackP = { turn: s.turn, player: q.id };
          tok.sacEnd = true;
        }
        log(s, `creates token copies of ${src.def.name} (encore)`);
        break;
      }
      case 'backup': {
        if (!tObj || !onBattlefield(s, tObj)) break;
        addCounters(s, tObj, e.n, me.id);
        if (tObj.id === item.source) break;
        if (e.keywords) tObj.tempKeywords = [...tObj.tempKeywords, ...e.keywords];
        if (e.triggers) tObj.tempTriggers = [...(tObj.tempTriggers ?? []), ...e.triggers];
        break;
      }
      case 'raiseSpirit': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        const own = tObj.def;
        const [left, right] = (own.typeLine ?? '').split(' — ');
        const head = /\bCreature\b/.test(left ?? '') ? left : `${left} Creature`;
        const kinds = (right ?? '').split(/\s+/).filter((x) => x && x !== 'Spirit');
        tObj.baseDef = own;
        tObj.def = { ...own, type: 'creature', vehicle: undefined, station: undefined, typeLine: `${head} — ${[...kinds, 'Spirit'].join(' ')}`, power: 1, toughness: 1, dynamicPT: undefined, dynamicPower: undefined,
          // An Equipment that is a creature can't be attached.
          ...(own.activated && /\bEquipment\b/.test(right ?? '') ? { activated: own.activated.filter((a) => !a.effects.some((x) => x.k === 'attach')) } : {}),
          keywords: [...new Set([...(own.keywords ?? []), 'flying' as Keyword])] };
        move(s, tObj.id, 'graveyard', 'battlefield');
        if (!onBattlefield(s, tObj)) {
          tObj.def = own;
          tObj.baseDef = undefined;
          break;
        }
        tObj.finality = true;
        log(s, `returns ${own.name} as a 1/1 Spirit with flying`);
        break;
      }
      case 'relic': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        move(s, tObj.id, 'graveyard', 'exile');
        place(s, newObject(s, { ...tObj.def, id: `token:${tObj.def.name}` }, me.id, true).id, 'battlefield', 'stack');
        log(s, `exiles ${tObj.def.name} and creates a token copy of it`);
        break;
      }
      case 'eachExileGy': {
        const order = s.players.map((_, k) => player(s, (s.active + k) % s.players.length)).filter((q) => !q.eliminated && q.graveyard.length);
        if (!order.length) break;
        askEachExile(s, me.id, item, order.map((q) => q.id), 0, i + 1);
        return;
      }
      case 'conflict': {
        const all = battlefieldCreatures(s).filter((c) => !savedFromDestroy(c));
        const lost = all.filter((c) => c.owner === me.id && !c.isToken).length;
        destroyCreatures(s, all);
        for (let k = 0; k < lost; k++) creatureToken(s, me.id, 'Spirit', 3, 2, ['R', 'W'], []);
        break;
      }
      case 'millExileRandom': {
        millCards(s, me, 1);
        if (!me.graveyard.length) break;
        const id = me.graveyard[Math.floor(rand(s) * me.graveyard.length)] as number;
        move(s, id, 'graveyard', 'exile');
        if (me.exile.includes(id)) obj(s, id).impulse = { until: s.turn };
        log(s, `exiles ${obj(s, id).def.name} from the graveyard at random and may play it this turn`);
        break;
      }
      case 'tempest': {
        const order = s.players.map((_, k) => player(s, (me.id + k) % s.players.length)).filter((q) => !q.eliminated).map((q) => q.id);
        askName(s, me.id, item.sourceName, 'voteTime', ['past', 'present'], 1, { voters: order.slice(1), carry: [0, 0], caster: me.id, ...rest });
        return;
      }
      case 'becomeLeft': {
        const src = selfOnField(s, item);
        if (!src) break;
        const models = [...new Set(item.cards ?? [])].map((id) => s.objects[id]).filter((c): c is GameObject => !!c && c.id !== src.id).filter((c) => { const d = copiable(c); return d.type === 'creature' || isArtifact(d); }).sort((a, b) => cardWorth(b) - cardWorth(a) || a.id - b.id);
        if (!models.length) break;
        const strong = models.filter((c) => copiable(c).type === 'creature' && copiable(c).power > src.def.power).slice(0, 1).map((c) => c.id);
        askCards(s, me.id, item.sourceName, 'becomeLeft', models.map((c) => c.id), strong, 1, { source: src.id, ...rest });
        return;
      }
      case 'reckoning':
        for (const c of battlefieldCreatures(s).map((c) => ({ c, n: creatureStats(s, c)[0] }))) if (c.n > 0) hurtObject(s, c.c, c.n, c.c.id, c.c.owner);
        break;
      case 'digField': {
        const looked = me.library.slice(-e.n).reverse();
        const cards = looked.filter((id) => !['land', 'instant', 'sorcery'].includes(obj(s, id).def.type) && manaValue(obj(s, id).def.cost) <= e.mv).sort((a, b) => manaValue(obj(s, b).def.cost) - manaValue(obj(s, a).def.cost) || a - b);
        if (!cards.length) {
          bottomRandom(s, me, looked);
          break;
        }
        let left = e.mv;
        const best = cards.filter((id) => {
          const mv = manaValue(obj(s, id).def.cost);
          if (mv > left) return false;
          left -= mv;
          return true;
        });
        askCards(s, me.id, item.sourceName, 'aoField', cards, best, cards.length, { looked, budget: e.mv, ...rest });
        return;
      }
      case 'countersEach':
        for (const id of e.all ? s.players.filter((q) => !q.eliminated).flatMap((q) => q.battlefield) : [...me.battlefield]) if (matches(s, obj(s, id), e.filter)) addCounters(s, obj(s, id), e.n, me.id);
        break;
      case 'catchUpPlains': {
        if (!condOk(s, me.id, { oppMoreLands: true })) break;
        const before = s.searchAsks.length;
        rampLands(s, me, { k: 'ramp', n: 1, tapped: true, types: ['Plains'] }, item.sourceName);
        if (s.searchAsks.length === before) break;
        (s.searchAsks[before] as PendingSearch).then = { item, next: i + 1 };
        return;
      }
      case 'copyIfGy': {
        const spec = item.ability.target;
        if (!item.fromGy || !spec) break;
        const target = autoTarget(s, item.ability, me.id, item.source);
        if (target) copyStackSpell(s, { ...item, target }, me.id);
        break;
      }
      case 'exileLinked': {
        if (!tObj || !(onBattlefield(s, tObj) || me.graveyard.includes(tObj.id))) break;
        const src = selfOnField(s, item);
        move(s, tObj.id, onBattlefield(s, tObj) ? 'battlefield' : 'graveyard', 'exile');
        if (src && s.objects[tObj.id] && player(s, tObj.owner).exile.includes(tObj.id)) {
          src.linked = [...(src.linked ?? []), tObj.id];
          tObj.imprintedOn = src.id;
        }
        break;
      }
      case 'illusionsForExiled':
        for (const id of item.cards ?? []) {
          const c = s.objects[id];
          if (!c || player(s, c.owner).eliminated) continue;
          const n = manaValue(c.def.cost);
          creatureToken(s, c.owner, 'Illusion', n, n, ['U'], []);
        }
        break;
      case 'exileOneDiscarded': {
        const cards = (item.cards ?? []).filter((id) => me.graveyard.includes(id)).sort((a, b) => manaValue(obj(s, a).def.cost) - manaValue(obj(s, b).def.cost) || a - b);
        if (!cards.length) break;
        askCards(s, me.id, item.sourceName, 'exilePlay', cards, cards.filter((id) => s.active === me.id && !!findPayment(s, me.id, obj(s, id).def.cost)).slice(-1), 1, rest);
        return;
      }
      case 'ghostforge': {
        const c = item.subject !== undefined ? s.objects[item.subject] : undefined;
        if (!c || !player(s, c.owner).graveyard.includes(c.id)) break;
        move(s, c.id, 'graveyard', 'exile');
        if (!player(s, c.owner).exile.includes(c.id)) break;
        const def = applyCopyMods({ ...c.def, id: `token:${c.def.name}` }, { addTypes: ['Spirit'] });
        const tok = newObject(s, { ...def, triggers: [...(def.triggers ?? []), { on: 'leaves', effects: [{ k: 'returnExiledToGy' }] }] }, me.id, true);
        tok.linked = [c.id];
        place(s, tok.id, 'battlefield', 'stack');
        if (onBattlefield(s, tok)) c.imprintedOn = tok.id;
        log(s, `exiles ${c.def.name} and creates a Spirit copy of it`);
        break;
      }
      case 'returnExiledToGy':
        for (const id of item.cards ?? []) if (s.objects[id] && player(s, obj(s, id).owner).exile.includes(id)) move(s, id, 'exile', 'graveyard');
        break;
      case 'playLinkedFree':
        if (!tObj || !player(s, tObj.owner).exile.includes(tObj.id)) break;
        tObj.impulse = { until: s.turn, free: true, by: me.id };
        tObj.bottomAfter = true;
        log(s, `may cast ${tObj.def.name} this turn without paying its mana cost`);
        break;
      case 'sacOwn': {
        const src = item.source;
        const mine = me.battlefield.map((id) => obj(s, id)).filter((c) => matches(s, c, e.filter));
        mine.sort((a, b) => Number(a.id === src) - Number(b.id === src) || Number(!!b.def.basic) - Number(!!a.def.basic) || Number(b.tapped) - Number(a.tapped) || a.id - b.id);
        payCost(s, me, item.sourceName, 'costSac', mine.map((c) => c.id), e.n);
        break;
      }
      case 'oppsSacrifice':
        for (const q of s.players) {
          if (q.eliminated || q.id === me.id) continue;
          payCost(s, q, item.sourceName, 'costSac', q.battlefield.map((id) => obj(s, id)).filter((c) => matches(s, c, e.filter)).sort((a, b) => permWorth(s, a) - permWorth(s, b) || a.id - b.id).map((c) => c.id), 1);
        }
        break;
      case 'loamSelf': {
        if (!me.graveyard.length) break;
        const cards = [...me.graveyard].reverse();
        s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'shuffleIn', zone: 'graveyard', zoneOf: me.id, best: me.library.length < 15 ? cards : [], candidates: cards, max: cards.length, n: 0, chosen: [], ...rest });
        return;
      }
      case 'bottomCard': {
        if (!tObj || !me.graveyard.includes(tObj.id)) break;
        move(s, tObj.id, 'graveyard', 'library');
        if (removeIfIn(me.library, tObj.id)) me.library.unshift(tObj.id);
        break;
      }
      case 'paragonExile': {
        const c = s.objects[item.source];
        if (c && player(s, c.owner).graveyard.includes(c.id)) move(s, c.id, 'graveyard', 'exile');
        gainLife(s, me.id, 2);
        break;
      }
      case 'demonstrate': {
        const it = s.stack.find((x) => x.kind === 'spell' && x.objectId === item.spell) ?? item.copied;
        if (!it) break;
        copyStackSpell(s, it, me.id);
        const opps = s.players.filter((q) => !q.eliminated && q.id !== me.id);
        // The engine's pick: the opponent with the least on the battlefield.
        const least = [...opps].sort((x, y) => x.battlefield.length - y.battlefield.length || x.id - y.id)[0];
        if (!least) break;
        askName(s, me.id, item.sourceName, 'demonstrateTo', opps.map((q) => `player ${q.id + 1}`), opps.indexOf(least), { seats: opps.map((q) => q.id), carry: [it.id], ...rest });
        return;
      }
      case 'returnAll': {
        const back = me.graveyard.filter((id) => matches(s, obj(s, id), e.filter) && id !== item.objectId);
        for (const id of back) {
          move(s, id, 'graveyard', 'battlefield');
          const c = s.objects[id];
          if (e.haste && c && onBattlefield(s, c)) c.tempKeywords = [...c.tempKeywords, 'haste'];
        }
        if (back.length) log(s, `returns ${back.length} card${back.length === 1 ? '' : 's'} to the battlefield`);
        break;
      }
      case 'copyAbility': {
        const it = s.stack.find((x) => x.id === item.x);
        if (!it) break;
        const copy: StackItem = { ...it, id: s.nextItemId++, controller: me.id, copy: { of: 'ability', from: it.id } };
        s.stack.push(copy);
        askCopyTarget(s, copy);
        log(s, `copies ${it.sourceName}'s ability`);
        break;
      }
      case 'returnOwn': {
        const all = me.battlefield.map((id) => obj(s, id)).filter((c) => matches(s, c, e.filter));
        if (!all.length) break;
        // The engine's pick: a tapped basic land, else another land that has already been used, never the source itself while there is another.
        const cost = (c: GameObject) => (c.id === item.source ? 8 : 0) + (c.tapped ? 0 : 4) + (c.def.entersTapped ? 2 : 0) + (c.def.basic ? 0 : 1);
        all.sort((a, b) => cost(a) - cost(b) || a.id - b.id);
        askCards(s, me.id, item.sourceName, 'returnOwn', all.map((c) => c.id), [(all[0] as GameObject).id], 1, { exact: true, ...rest });
        return;
      }
      case 'rummageAny': {
        // Celes: discard any number of cards (the player's choice), then draw that many.
        const lands = me.hand.filter((id) => obj(s, id).def.type === 'land');
        const onField = me.battlefield.filter((id) => obj(s, id).def.type === 'land').length;
        const keep = onField >= 6 ? 0 : onField >= 4 ? 1 : lands.length;
        if (!me.hand.length) break;
        const cap = Math.min(e.max ?? me.hand.length, me.hand.length);
        askCards(s, me.id, item.sourceName, 'celes', [...me.hand], lands.slice(keep).slice(0, cap), cap, { zone: 'hand', resume: { item, next: i + 1 } });
        return;
      }
    }
  }
}

/** Keep or bottom each of the top n cards: keep lands while short on them, keep affordable spells. */
function removeIfIn(list: number[], id: number): boolean {
  const i = list.indexOf(id);
  if (i < 0) return false;
  list.splice(i, 1);
  return true;
}

function exileGraveyardOf(s: GameState, q: Player): void {
  if (q.graveyard.length) exiledCards(s, q);
  leftGraveyard(s, q, [...q.graveyard]);
  for (const id of q.graveyard.splice(0)) {
    obj(s, id).moves = (obj(s, id).moves ?? 0) + 1;
    q.exile.push(id);
    if (obj(s, id).isCommander) s.cmdMoved = [...(s.cmdMoved ?? []), { id, zone: 'exile' }];
  }
}

/** Queue a generic 'cards' ask: `best` is the engine's pick (bots take it); with `exact`, the player can't stop early. */
function askCards(s: GameState, playerId: number, sourceName: string, goal: UpToGoal, candidates: number[], best: number[], max: number, extra: Partial<PendingUpTo> = {}): void {
  s.upToAsks.push({ player: playerId, sourceName, what: 'cards', goal, candidates, best, max, n: 0, chosen: [], ...extra });
}

/** Queue a yes/no ask (`yes`: the engine's answer). */
function askMay(s: GameState, playerId: number, sourceName: string, goal: UpToGoal, yes: boolean, extra: Partial<PendingUpTo> = {}): void {
  s.upToAsks.push({ player: playerId, sourceName, what: 'may', goal, candidates: [], best: yes ? [1] : [], max: 1, n: 0, chosen: [], ...extra });
}

/** Queue a choice among named options (`best`: the engine's index). */
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];

function askName(s: GameState, playerId: number, sourceName: string, goal: UpToGoal, names: string[], best: number, extra: Partial<PendingUpTo> = {}): void {
  s.upToAsks.push({ player: playerId, sourceName, what: 'name', goal, names, candidates: [], best: [best], max: 1, n: 0, chosen: [], ...extra });
}

const COLOR_NAMES: Record<Color, string> = { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' };

/** Cards still on top of a player's library among `looked`, in that order. */
function stillLooked(p: Player, looked: number[] | undefined): number[] {
  return (looked ?? []).filter((id) => p.library.includes(id));
}

/** The same ability with one of its effects replaced: an effect that goes on step by step remembers where it is. */
function withEffect(item: StackItem, at: number, e: Effect): StackItem {
  return { ...item, ability: { ...item.ability, effects: item.ability.effects.map((x, k) => (k === at ? e : x)) } };
}

/** "An opponent chooses": the ability's controller picks which one, then it goes on from `next` with `item.oppPick`. */
function askWhichOpp(s: GameState, me: Player, item: StackItem, next: number): void {
  const opps = s.players.filter((q) => !q.eliminated && q.id !== me.id);
  if (opps.length < 2) runAbility(s, { ...item, oppPick: opps[0]?.id }, next);
  else askName(s, me.id, item.sourceName, 'whichOpp', opps.map((q) => `player ${q.id + 1}`), 0, { seats: opps.map((q) => q.id), resume: { item, next } });
}

/** A creature put onto the battlefield tapped and attacking this player (508.4): it was never declared as an attacker. */
function joinAttack(s: GameState, c: GameObject, target: number): void {
  c.tapped = true;
  if (!s.combat || (s.step !== 'attackers' && s.step !== 'blockers') || player(s, target).eliminated) return;
  s.combat.attackers = [...s.combat.attackers, { id: c.id, target }];
  if (s.step === 'attackers' && !s.combat.pendingDefenders.includes(target)) s.combat.pendingDefenders.push(target);
}

/** Redoubled Stormsinger: a token copy of a token, tapped and attacking, sacrificed at the next end step. */
function attackingCopy(s: GameState, me: Player, model: GameObject, to: { target: number; pw?: number }): void {
  if (!s.combat || player(s, to.target).eliminated) return;
  const copy = newObject(s, copiable(model), me.id, true);
  place(s, copy.id, 'battlefield', 'stack');
  if (!onBattlefield(s, copy)) return;
  copy.tapped = true;
  copy.sacEnd = true;
  s.combat.attackers.push({ id: copy.id, target: to.target, ...(to.pw !== undefined ? { pw: to.pw } : {}) });
  if (!s.combat.pendingDefenders.includes(to.target)) s.combat.pendingDefenders.push(to.target);
}

/** Ghalta and Mavren: a tapped and attacking X/X Dinosaur with trample. It was never declared as an attacker (508.4). */
function attackingDinosaur(s: GameState, me: Player, x: number, to: { target: number; pw?: number }): void {
  const def: CardDef = { id: 'token:Dinosaur', name: 'Dinosaur', type: 'creature', typeLine: 'Token Creature — Dinosaur', cost: { generic: 0 }, power: x, toughness: x, colors: ['G'], keywords: ['trample'] };
  const tok = newObject(s, def, me.id, true);
  place(s, tok.id, 'battlefield', 'stack');
  log(s, `creates an attacking ${x}/${x} Dinosaur`);
  if (!onBattlefield(s, tok)) return;
  tok.tapped = true;
  if (!s.combat || player(s, to.target).eliminated) return;
  s.combat.attackers.push({ id: tok.id, target: to.target, ...(to.pw !== undefined ? { pw: to.pw } : {}) });
  if (!s.combat.pendingDefenders.includes(to.target)) s.combat.pendingDefenders.push(to.target);
}

function resumeAsk(s: GameState, a: PendingUpTo): void {
  if (a.resume) runAbility(s, a.resume.item, a.resume.next);
}

type CostGoal = 'costSac' | 'costReturn' | 'costTap' | 'costDiscard' | 'costUntap';

/** A cost paid with `n` of these permanents (the engine's order): the player chooses which when there are more. */
function payCost(s: GameState, p: Player, sourceName: string, goal: CostGoal, ids: number[], n: number): void {
  if (ids.length > n) askCards(s, p.id, sourceName, goal, ids, ids.slice(0, n), n, { exact: true });
  else payCostWith(s, p, goal, ids);
}

function payCostWith(s: GameState, p: Player, goal: CostGoal, ids: number[]): void {
  for (const id of ids) {
    const c = obj(s, id);
    if (goal === 'costUntap') {
      untap(s, c);
      continue;
    }
    if (goal === 'costTap') {
      c.tapped = true;
      becameTapped(s, c);
      continue;
    }
    if (goal === 'costDiscard') {
      move(s, id, 'hand', 'graveyard');
      discarded(s, p, [id]);
      continue;
    }
    if (goal === 'costSac') fireOn(s, p.id, 'youSacrifice', undefined, undefined, c);
    move(s, id, 'battlefield', goal === 'costSac' ? 'graveyard' : 'hand');
  }
}

/** Augusta: the next player in `order` exiles a card from their graveyard (`nonland`: nonland cards exiled so far). */
function askEachExile(s: GameState, caster: number, item: StackItem, order: number[], nonland: number, next: number): void {
  const q = player(s, order[0] as number);
  // Your own spell card feeds the counters; an opponent would rather give up a land.
  const cost = (id: number) => (obj(s, id).def.type === 'land' ? (q.id === caster ? 50 : -50) : 0) + cardWorth(obj(s, id));
  const cards = [...q.graveyard].sort((a, b) => cost(a) - cost(b) || a - b);
  askCards(s, q.id, item.sourceName, 'gyEach', cards, cards.slice(0, 1), 1, { exact: true, voters: order.slice(1), carry: [nonland], caster, resume: { item, next } });
}

/** A generic 'cards' ask is answered: do what its goal says with the chosen cards, then go on with the ability. */
/** How many counters of a kind the engine wants off a permanent: good ones of opponents, bad ones of its own. */
function stripCount(me: Player, o: GameObject, k: CounterKind): number {
  const bad = k === 'minus' || k === 'stun';
  return (o.owner === me.id) === bad ? countKind(o, k) : 0;
}
const stripWorth = (s: GameState, me: Player, o: GameObject): number => (o.def.type === 'planeswalker' ? 10 : 0) + (isCreature(o) ? creatureValue(s, o) : 1) + kindsOn(o).reduce((n, k) => n + stripCount(me, o, k), 0);

/**
 * "Remove any number of counters": how many of each kind come off, one question for each kind on each permanent (`left`: at most this many
 * in all; `pays`: then draw a card and lose 1 life for each). True when it asks.
 */
function askStrip(s: GameState, me: Player, sourceName: string, queue: (readonly [number, CounterKind])[], left: number | undefined, taken: number, pays: boolean, resume: PendingUpTo['resume']): boolean {
  let q = queue;
  while (q.length && left !== 0) {
    const [id, k] = q[0] as readonly [number, CounterKind];
    const o = s.objects[id];
    const has = o && onBattlefield(s, o) ? countKind(o, k) : 0;
    if (!o || !has) {
      q = q.slice(1);
      continue;
    }
    const most = Math.min(has, left ?? has);
    const best = Math.min(most, stripCount(me, o, k));
    askName(s, me.id, sourceName, 'stripKind', Array.from({ length: most + 1 }, (_, n) => (n === 0 ? `No ${kindName(o, k)}s` : `${n} ${kindName(o, k)}${n === 1 ? '' : 's'}`)), best, {
      source: id, counter: k, carry: [left ?? -1, taken, pays ? 1 : 0, ...q.slice(1).flatMap(([x, y]) => [x, COUNTER_KINDS.indexOf(y)])], ...(resume ? { resume } : {}),
    });
    return true;
  }
  if (pays && taken > 0) {
    log(s, `removes ${taken} counter${taken === 1 ? '' : 's'}: draws that many cards and loses that much life`);
    for (let k = 0; k < taken; k++) draw(s, me);
    loseLife(s, me.id, taken);
  }
  return false;
}

function finishCards(s: GameState, a: PendingUpTo, me: Player): void {
  newEvent(s);
  const chosen = a.chosen;
  const pick = chosen[0];
  switch (a.goal) {
    case 'blight':
      if (pick !== undefined) doBlight(s, me, obj(s, pick), a.n, a.sourceName);
      break;
    case 'minusUpTo':
      for (const id of chosen) {
        const o = s.objects[id];
        if (!o || !onBattlefield(s, o)) continue;
        log(s, `puts ${a.n} -1/-1 counter${a.n === 1 ? '' : 's'} on ${o.def.name}`);
        addMinus(s, o, a.n, me.id);
      }
      break;
    case 'tillLand': {
      const from = pick === undefined ? undefined : me.graveyard.includes(pick) ? 'graveyard' : me.hand.includes(pick) ? 'hand' : undefined;
      if (pick === undefined || !from) break;
      if (from === 'graveyard') leftGraveyard(s, me, [pick]);
      move(s, pick, from, 'battlefield');
      const land = s.objects[pick];
      if (land && onBattlefield(s, land)) land.tapped = true;
      log(s, `puts ${land?.def.name ?? 'a land'} onto the battlefield tapped (${a.sourceName})`);
      break;
    }
    case 'stripAny': {
      // One counter in all on a permanent: choosing the permanent chose it.
      let taken = 0;
      const more: (readonly [number, CounterKind])[] = [];
      for (const id of chosen) {
        const o = s.objects[id];
        if (!o || !onBattlefield(s, o)) continue;
        const kinds = kindsOn(o);
        if (kinds.length === 1 && countKind(o, kinds[0] as CounterKind) === 1) {
          log(s, `removes a ${kindName(o, kinds[0] as CounterKind)} from ${o.def.name}`);
          dropCounter(o, kinds[0] as CounterKind);
          taken++;
        } else for (const k of kinds) more.push([id, k]);
      }
      if (askStrip(s, me, a.sourceName, more, undefined, taken, true, a.resume)) return;
      break;
    }
    case 'costSac':
    case 'costReturn':
    case 'costTap':
    case 'costUntap':
    case 'costDiscard':
      log(s, `${a.goal === 'costSac' ? 'sacrifices' : a.goal === 'costDiscard' ? 'discards' : a.goal === 'costTap' ? 'taps' : a.goal === 'costUntap' ? 'untaps' : 'returns'} ${chosen.map((id) => obj(s, id).def.name).join(' and ')} (${a.sourceName})`);
      payCostWith(s, me, a.goal, chosen);
      break;
    case 'gyEach': {
      let nonland = a.carry?.[0] ?? 0;
      if (pick !== undefined && me.graveyard.includes(pick)) {
        if (obj(s, pick).def.type !== 'land') nonland++;
        log(s, `exiles ${obj(s, pick).def.name} from the graveyard (${a.sourceName})`);
        move(s, pick, 'graveyard', 'exile');
      }
      const next = (a.voters ?? []).filter((v) => !player(s, v).eliminated && player(s, v).graveyard.length);
      if (next.length && a.resume) {
        askEachExile(s, a.caster as number, a.resume.item, next, nonland, a.resume.next);
        return;
      }
      const src = a.resume ? s.objects[a.resume.item.source] : undefined;
      if (src && nonland) queueTrigger(s, src, a.caster as number, { on: 'attacks', target: 'attackingCreature', effects: [{ k: 'counters', n: nonland }] });
      break;
    }
    case 'esix': {
      const model = pick !== undefined ? s.objects[pick] : undefined;
      const def = model ? copiable(model) : undefined;
      const tokens = (a.carry ?? []).map((id) => s.objects[id]).filter((o): o is GameObject => !!o && onBattlefield(s, o));
      log(s, def ? `creates ${tokens.length === 1 ? 'a copy' : `${tokens.length} copies`} of ${def.name} instead (${a.sourceName})` : `creates the tokens as they are (${a.sourceName})`);
      for (const o of tokens) {
        o.copyPending = undefined;
        if (def) {
          o.def = { ...def, id: `token:${def.name}`, ...(def.copyFront ? { copyFront: undefined } : {}) };
          o.frontDef = def.copyFront;
          o.baseDef = undefined;
        }
        const { tapped } = o;
        entered(s, o, 'stack');
        if (tapped) o.tapped = true;
      }
      break;
    }
    case 'empathy': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (c && onBattlefield(s, c)) addCounters(s, c, 1, me.id);
      break;
    }
    case 'annihilate':
      sacTogether(s, me, chosen.filter((id) => s.objects[id] && me.battlefield.includes(id)));
      break;
    case 'monument':
      sacTogether(s, me, chosen.filter((id) => s.objects[id] && me.battlefield.includes(id)));
      break;
    case 'benthic': {
      const r = a.resume as NonNullable<PendingUpTo['resume']>;
      const e = r.item.ability.effects[r.next] as Extract<Effect, { k: 'benthic' }>;
      a.resume = { ...r, item: withEffect(r.item, r.next, { ...e, chosen: [...(e.chosen ?? []), ...chosen] }) };
      break;
    }
    case 'benthicModel':
      if (pick !== undefined) benthicToken(s, me, obj(s, pick), (a.carry ?? []).map((id) => obj(s, id)).filter((o) => onBattlefield(s, o)));
      break;
    case 'aberration': {
      const n = chosen.length;
      sacTogether(s, me, chosen.filter((id) => s.objects[id] && me.battlefield.includes(id)));
      if (n) runEffects(s, { id: -1, kind: 'trigger', source: a.source ?? -1, sourceName: a.sourceName, controller: me.id, ability: { effects: [{ k: 'token', n, power: 4, toughness: 4, name: 'Eldrazi Angel', subtypes: ['Eldrazi', 'Angel'], colors: [], keywords: ['flying', 'vigilance'] }] }, target: null }, 0);
      break;
    }
    case 'switchPT':
      for (const id of chosen) {
        const c = s.objects[id];
        if (c && onBattlefield(s, c)) c.switched = c.switched ? undefined : true;
      }
      if (chosen.length) log(s, `switches the power and toughness of ${chosen.map((id) => obj(s, id).def.name).join(', ')}`);
      break;
    case 'sower':
      for (const id of chosen) if (player(s, obj(s, id).owner).exile.includes(id)) putUnder(s, id, 'exile', me.id);
      break;
    case 'process':
      processCards(s, chosen);
      break;
    case 'handBottom':
      if (pick !== undefined && removeIfIn(me.hand, pick)) {
        me.library.unshift(pick);
        log(s, `puts a card from hand on the bottom of the library (${a.sourceName})`);
      }
      break;
    case 'urPick': {
      if (pick !== undefined && askFreeCast(s, me, pick, a.sourceName, { from: 'graveyard', no: 'graveyard' }, a.resume)) return;
      break;
    }
    case 'amassPick': {
      const army = pick !== undefined ? s.objects[pick] : undefined;
      if (army && onBattlefield(s, army)) amassOn(s, me, army, a.n, a.names?.[0] ?? 'Zombie');
      break;
    }
    case 'empowerPick': {
      const jace = pick !== undefined ? s.objects[pick] : undefined;
      if (jace && onBattlefield(s, jace)) jace.loyalty += a.n;
      break;
    }
    case 'epiphany':
      epiphany(s, me, chosen, a.sourceName);
      break;
    case 'fofSplit': {
      // The caster takes one of the two piles.
      const caster = player(s, a.caster as number);
      const looked = stillLooked(caster, a.looked);
      const one = looked.filter((id) => chosen.includes(id));
      const two = looked.filter((id) => !chosen.includes(id));
      const worth = (ids: number[]) => ids.reduce((n, id) => n + 3 + cardWorth(obj(s, id)) / 2, 0);
      const names = [one, two].map((ids, k) => `pile ${k + 1}: ${ids.map((id) => obj(s, id).def.name).join(', ') || 'no cards'}`);
      log(s, `separates them into ${names.join('; ')}`);
      if (!caster.eliminated) askName(s, caster.id, a.sourceName, 'fofPick', names, worth(two) > worth(one) ? 1 : 0, { looked: one, carry: two, ...(a.resume ? { resume: a.resume } : {}) });
      return;
    }
    case 'becomeLeft': {
      const self = a.source !== undefined ? s.objects[a.source] : undefined;
      const model = pick !== undefined ? s.objects[pick] : undefined;
      if (!self || !model || !onBattlefield(s, self)) break;
      const def = copiable(model);
      becomeCopy(s, self, model, false, undefined, true);
      log(s, `${a.sourceName} becomes a copy of ${def.name} until end of turn`);
      break;
    }
    case 'aoField':
      for (const id of chosen) if (removeIfIn(me.library, id)) place(s, id, 'battlefield', 'library');
      log(s, chosen.length ? `puts ${chosen.map((id) => obj(s, id).def.name).join(' and ')} onto the battlefield (${a.sourceName})` : `puts nothing onto the battlefield (${a.sourceName})`);
      bottomRandom(s, me, stillLooked(me, a.looked));
      break;
    case 'exilePlay':
      if (pick === undefined || !me.graveyard.includes(pick)) break;
      move(s, pick, 'graveyard', 'exile');
      if (me.exile.includes(pick)) obj(s, pick).impulse = { until: s.turn };
      log(s, `exiles ${obj(s, pick).def.name} and may cast it this turn (${a.sourceName})`);
      break;
    case 'regrow':
      if (pick !== undefined && me.graveyard.includes(pick)) {
        move(s, pick, 'graveyard', 'hand');
        log(s, `returns ${obj(s, pick).def.name} to their hand (${a.sourceName})`);
      }
      break;
    case 'myr': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      const tapped = chosen.map((id) => obj(s, id)).filter((c) => onBattlefield(s, c) && !c.tapped);
      for (const c of tapped) {
        c.tapped = true;
        becameTapped(s, c);
      }
      log(s, `taps ${tapped.length} Myr (${a.sourceName})`);
      if (!src || !onBattlefield(s, src) || !tapped.length) break;
      src.modPower += tapped.length;
      // The damage goes to the player or planeswalker it attacks.
      const atk = s.combat?.attackers.find((x) => x.id === src.id);
      const walker = atk?.pw !== undefined ? s.objects[atk.pw] : undefined;
      if (walker) {
        if (onBattlefield(s, walker)) hurtObject(s, walker, tapped.length, src.id, src.owner);
      } else if (atk) damagePlayer(s, atk.target, tapped.length, src.owner, src.id);
      break;
    }
    case 'hideaway': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      if (pick !== undefined && removeIfIn(me.library, pick)) {
        place(s, pick, 'exile', 'library');
        obj(s, pick).faceDown = me.id;
        if (src && onBattlefield(s, src)) src.hidden = pick;
        log(s, `exiles a card face down (${a.sourceName})`);
      }
      bottomRandom(s, me, a.looked ?? []);
      break;
    }
    case 'celes': {
      for (const id of chosen) move(s, id, 'hand', 'graveyard');
      discarded(s, me, chosen);
      for (let k = 0; k < chosen.length; k++) draw(s, me);
      if (chosen.length) log(s, `discards ${chosen.length} and draws as many (${a.sourceName})`);
      break;
    }
    case 'throw': {
      const victim = pick !== undefined ? s.objects[pick] : undefined;
      if (victim && onBattlefield(s, victim)) {
        const mv = victim.isToken ? 0 : manaValue(victim.def.cost);
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, victim);
        move(s, victim.id, 'battlefield', 'graveyard');
        log(s, `sacrifices ${victim.def.name} (${a.sourceName})`);
        draw(s, me);
        draw(s, me);
        for (const q of s.players) if (q.id !== me.id && !q.eliminated) loseLife(s, q.id, mv);
      }
      break;
    }
    case 'rejoin':
    case 'tragic': {
      // A chain of asks: pass the choices on to the next one; the last one acts.
      const acc = [...(a.carry ?? []), ...chosen];
      while (s.upToAsks[0]?.what === 'cards' && s.upToAsks[0].goal === a.goal && s.upToAsks[0].source === a.source) {
        const next = s.upToAsks[0];
        next.carry = acc;
        if (a.goal === 'rejoin') {
          next.candidates = next.candidates.filter((id) => !acc.includes(id));
          next.best = (next.best ?? []).filter((id) => !acc.includes(id));
          if (!next.best.length && next.candidates.length) next.best = [next.candidates[0] as number];
        }
        if (next.candidates.length) return;
        s.upToAsks.shift();
        if (next.resume) a = { ...a, resume: next.resume };
      }
      if (a.goal === 'rejoin') {
        const caster = player(s, a.caster ?? me.id);
        for (const id of acc) if (caster.graveyard.includes(id)) move(s, id, 'graveyard', 'battlefield');
      } else {
        const keep = new Set(acc);
        for (const q of s.players) {
          if (q.eliminated) continue;
          for (const id of [...q.battlefield]) {
            const c = obj(s, id);
            if (c.def.type === 'land' || keep.has(id)) continue;
            fireOn(s, q.id, 'youSacrifice', undefined, undefined, c);
            move(s, id, 'battlefield', 'graveyard');
          }
        }
      }
      break;
    }
    case 'espers': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (c) {
        const printed = c.baseDef ?? c.def;
        const legendary = printed.legendary ? 'Legendary ' : '';
        const def: CardDef = { ...printed, id: `token:${printed.name}`, type: 'artifact', typeLine: `${legendary}Artifact`, power: 0, toughness: 0, keywords: undefined };
        place(s, newObject(s, def, me.id, true).id, 'battlefield', 'stack');
        log(s, `creates an artifact copy of ${printed.name}`);
      }
      break;
    }
    case 'coinExile': {
      for (const id of chosen) if (me.graveyard.includes(id)) move(s, id, 'graveyard', 'exile');
      const opp = s.players.map((_, k) => s.players[(me.id + 1 + k) % s.players.length] as Player).find((q) => q.id !== me.id && !q.eliminated);
      const both = chosen.filter((id) => me.exile.includes(id));
      if (opp && both.length) {
        // The opponent sends one to the bottom: the engine's pick is the better card.
        const best = [...both].sort((x, y) => cardWorth(obj(s, y)) - cardWorth(obj(s, x)) || x - y)[0] as number;
        askCards(s, opp.id, a.sourceName, 'coinPick', both, [best], 1, { exact: true, caster: me.id, ...(a.resume ? { resume: a.resume } : {}) });
        return;
      }
      setMonarch(s, me.id);
      break;
    }
    case 'coinPick': {
      const caster = player(s, a.caster ?? me.id);
      for (const id of a.candidates) {
        if (!removeIfIn(caster.exile, id)) continue;
        if (id === pick) {
          place(s, id, 'library', 'exile');
          caster.library.unshift(caster.library.pop() as number);
          log(s, `${obj(s, id).def.name} goes to the bottom of the library (${a.sourceName})`);
        } else {
          place(s, id, 'battlefield', 'exile');
          obj(s, id).tapped = true;
        }
      }
      setMonarch(s, caster.id);
      break;
    }
    case 'blueMage': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      const from = c ? player(s, c.owner) : undefined;
      if (c && from && from.graveyard.includes(c.id)) {
        move(s, c.id, 'graveyard', 'exile');
        log(s, `exiles ${c.def.name} (${a.sourceName})`);
        // The card stays exiled; a copy of it may be cast by paying {3}.
        if (askFreeCast(s, me, c.id, a.sourceName, { no: 'exile', pay: { generic: 3 }, copy: true }, a.resume)) return;
      }
      break;
    }
    case 'dig':
    case 'satyr': {
      const looked = stillLooked(me, a.looked);
      for (const id of chosen) if (removeIfIn(me.library, id)) place(s, id, 'hand', 'library');
      for (const id of looked) {
        if (chosen.includes(id) || !removeIfIn(me.library, id)) continue;
        if (a.goal === 'dig') me.library.unshift(id);
        else place(s, id, 'graveyard', 'library');
      }
      log(s, `puts ${chosen.length} card${chosen.length === 1 ? '' : 's'} into the hand (${a.sourceName})`);
      const under = looked.filter((id) => !chosen.includes(id));
      if (a.goal === 'dig' && under.length > 1) {
        // The rest go to the bottom in any order.
        askCards(s, me.id, a.sourceName, 'bottomOrder', under, [], under.length, a.resume ? { resume: a.resume } : {});
        return;
      }
      break;
    }
    case 'herb': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (c && onBattlefield(s, c)) {
        move(s, c.id, 'battlefield', 'graveyard');
        if (me.graveyard.includes(c.id)) {
          c.bonusCounters = 3;
          move(s, c.id, 'graveyard', 'battlefield');
        }
      }
      setMonarch(s, me.id);
      break;
    }
    case 'wakandaField': {
      if (pick !== undefined && removeIfIn(me.library, pick)) {
        place(s, pick, 'battlefield', 'library');
        const c = obj(s, pick);
        if (onBattlefield(s, c)) c.counterKeywords = [...(c.counterKeywords ?? []), 'indestructible'];
      }
      const looked = stillLooked(me, a.looked);
      const perms = looked.filter((id) => !['instant', 'sorcery'].includes(obj(s, id).def.type));
      if (perms.length) {
        const best = [...perms].sort((x, y) => cardWorth(obj(s, y)) - cardWorth(obj(s, x)) || x - y).slice(0, 1);
        s.upToAsks.unshift({ player: me.id, sourceName: a.sourceName, what: 'cards', goal: 'wakandaHand', candidates: perms, best, max: 1, n: 0, chosen: [], looked, ...(a.resume ? { resume: a.resume } : {}) });
        return;
      }
      for (const id of looked) if (removeIfIn(me.library, id)) place(s, id, 'graveyard', 'library');
      break;
    }
    case 'wakandaHand': {
      if (pick !== undefined && removeIfIn(me.library, pick)) place(s, pick, 'hand', 'library');
      for (const id of stillLooked(me, a.looked)) if (removeIfIn(me.library, id)) place(s, id, 'graveyard', 'library');
      break;
    }
    case 'tchaka':
    case 'communion': {
      if (pick !== undefined && me.graveyard.includes(pick)) move(s, pick, 'graveyard', 'hand');
      break;
    }
    case 'heroToField': {
      if (pick !== undefined && me.hand.includes(pick)) move(s, pick, 'hand', 'battlefield');
      break;
    }
    case 'witch':
      if (pick !== undefined && me.exile.includes(pick) && askFreeCast(s, me, pick, a.sourceName, { no: 'exile' }, a.resume)) return;
      break;
    case 'freePick':
    case 'westCoast': {
      const free: FreeCast = { from: 'hand', no: 'hand', ...(a.caster !== undefined ? { copier: a.caster } : {}) };
      if (pick !== undefined && me.hand.includes(pick)) {
        if (askFreeCast(s, me, pick, a.sourceName, free, a.resume)) return;
      } else if (a.caster !== undefined && !player(s, a.caster).eliminated) draw(s, player(s, a.caster));
      break;
    }
    case 'indestructible': {
      for (const id of chosen) {
        const c = s.objects[id];
        if (c && onBattlefield(s, c)) c.tempKeywords = [...c.tempKeywords, 'indestructible'];
      }
      break;
    }
    case 'uhura': {
      const q = player(s, a.zoneOf ?? me.id);
      const under = (a.looked ?? []).filter((id) => q.exile.includes(id) && id !== pick);
      for (const id of under) removeFrom(q.exile, id);
      shuffleInPlace(under, () => rand(s));
      q.library = [...under, ...q.library];
      if (pick !== undefined && q.exile.includes(pick) && askFreeCast(s, me, pick, a.sourceName, { no: 'bottom' }, a.resume)) return;
      break;
    }
    case 'ponderOrder': {
      // The first card chosen ends on top.
      const looked = stillLooked(me, a.looked);
      const order = [...chosen, ...looked.filter((id) => !chosen.includes(id))];
      for (const id of order) removeIfIn(me.library, id);
      me.library.push(...[...order].reverse());
      break;
    }
    case 'botany':
    case 'botanyOwn': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (c && me.graveyard.includes(c.id)) {
        move(s, c.id, 'graveyard', 'exile');
        log(s, `exiles ${c.def.name} (${a.sourceName})`);
        const src = a.source !== undefined ? s.objects[a.source] : undefined;
        if (a.goal === 'botanyOwn' && src) src.linked = [...(src.linked ?? []), c.id];
      }
      break;
    }
    case 'gift': {
      for (const id of a.candidates) {
        const q = player(s, obj(s, id).owner);
        if (id === pick) continue;
        // The others go to the bottom too.
        if (removeIfIn(q.library, id)) q.library.unshift(id);
      }
      if (pick !== undefined) assimilate(s, me, pick, 'library');
      break;
    }
    case 'phaseOut':
      phaseOut(s, chosen.filter((id) => me.battlefield.includes(id)));
      log(s, `phases out ${chosen.length} permanent${chosen.length === 1 ? '' : 's'} (${a.sourceName})`);
      break;
    case 'flicker': {
      if (pick === undefined || !me.battlefield.includes(pick)) break;
      const tok = obj(s, pick).isToken;
      move(s, pick, 'battlefield', 'exile');
      if (!tok && s.objects[pick]) s.returns = [...(s.returns ?? []), pick];
      break;
    }
    case 'untapLands':
      for (const id of chosen) untap(s, obj(s, id));
      break;
    case 'expressiveHand': {
      if (pick !== undefined && removeIfIn(me.library, pick)) place(s, pick, 'hand', 'library');
      const left = stillLooked(me, a.looked);
      if (!left.length) break;
      const best = [...left].sort((x, y) => cardWorth(obj(s, y)) - cardWorth(obj(s, x)) || x - y).slice(0, 1);
      askCards(s, me.id, a.sourceName, 'expressiveExile', left, best, 1, { exact: true, looked: left, ...(a.resume ? { resume: a.resume } : {}) });
      return;
    }
    case 'expressiveExile': {
      if (pick !== undefined && removeIfIn(me.library, pick)) {
        place(s, pick, 'exile', 'library');
        obj(s, pick).impulse = { until: s.turn, by: me.id };
      }
      bottomRandom(s, me, stillLooked(me, a.looked));
      break;
    }
    case 'genesis': {
      const looked = stillLooked(me, a.looked);
      for (const id of looked) if (removeIfIn(me.library, id)) place(s, id, chosen.includes(id) ? 'battlefield' : 'hand', 'library');
      log(s, `puts ${chosen.length} onto the battlefield and ${looked.length - chosen.length} into the hand (${a.sourceName})`);
      break;
    }
    case 'meteor':
    case 'destroyOne': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (c && onBattlefield(s, c) && !savedFromDestroy(c)) {
        log(s, `destroys ${c.def.name} (${a.sourceName})`);
        move(s, c.id, 'battlefield', 'graveyard');
      }
      break;
    }
    case 'reattach': {
      const host = a.source !== undefined ? s.objects[a.source] : undefined;
      for (const id of chosen) {
        if (!me.graveyard.includes(id) || !host || !onBattlefield(s, host)) continue;
        move(s, id, 'graveyard', 'battlefield');
        const g = s.objects[id];
        if (g && onBattlefield(s, g)) g.attachedTo = host.id;
      }
      break;
    }
    case 'take':
    case 'takeField':
      if (pick !== undefined && removeIfIn(me.library, pick)) {
        place(s, pick, a.goal === 'take' ? 'hand' : 'battlefield', 'library');
        log(s, `puts ${obj(s, pick).def.name} ${a.goal === 'take' ? 'into the hand' : 'onto the battlefield'} (${a.sourceName})`);
      }
      if (a.anyOrder) {
        const under = stillLooked(me, a.looked);
        for (const id of under) removeIfIn(me.library, id);
        me.library.unshift(...under);
        if (under.length > 1) {
          askCards(s, me.id, a.sourceName, 'bottomOrder', under, [], under.length, a.resume ? { resume: a.resume } : {});
          return;
        }
        break;
      }
      bottomRandom(s, me, stillLooked(me, a.looked));
      break;
    case 'spacecraft':
      if (pick !== undefined) move(s, pick, me.hand.includes(pick) ? 'hand' : 'graveyard', 'battlefield');
      break;
    case 'commander':
      if (pick !== undefined && me.command.includes(pick)) move(s, pick, 'command', 'hand');
      break;
    case 'auraHost': {
      const aura = a.source !== undefined ? s.objects[a.source] : undefined;
      if (!aura || !onBattlefield(s, aura) || pick === undefined) break;
      if (pick < 0) aura.enchantedPlayer = -pick - 1;
      else aura.attachedTo = pick;
      break;
    }
    case 'grab':
    case 'attachTo': {
      const host = a.source !== undefined ? s.objects[a.source] : undefined;
      if (host && onBattlefield(s, host) && isCreature(host)) for (const id of chosen) if (s.objects[id] && onBattlefield(s, obj(s, id))) obj(s, id).attachedTo = host.id;
      break;
    }
    case 'shuriken': {
      const victim = pick !== undefined ? s.objects[pick] : undefined;
      const host = a.source !== undefined ? s.objects[a.source] : undefined;
      if (!victim || !onBattlefield(s, victim)) break;
      if (!victim.tapped) {
        victim.tapped = true;
        becameTapped(s, victim);
      }
      if (!host || !onBattlefield(s, host)) break;
      const diff = creatureStats(s, victim)[0] - creatureStats(s, host)[0];
      if (diff > 0) addCounters(s, host, diff);
      break;
    }
    case 'unstash': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      if (pick === undefined) break;
      if (src) src.stash = (src.stash ?? []).filter((id) => id !== pick);
      const land = obj(s, pick).def.type === 'land';
      move(s, pick, 'exile', 'graveyard');
      if (land) makeTreasure(s, me, false);
      else {
        const rogue: CardDef = { id: 'token:Rogue', name: 'Rogue', type: 'creature', typeLine: 'Token Creature — Rogue', cost: { generic: 0 }, power: 2, toughness: 2, colors: ['B'] };
        place(s, newObject(s, rogue, me.id, true).id, 'battlefield', 'stack');
      }
      break;
    }
    case 'gyExile':
      for (const id of chosen) exileGraveyardOf(s, player(s, -id - 1));
      break;
    case 'pumpPick':
      for (const id of chosen) {
        const c = s.objects[id];
        if (!c || !onBattlefield(s, c) || !a.pump) continue;
        c.modPower += a.pump.power;
        c.modToughness += a.pump.toughness;
        if (a.pump.keywords) c.tempKeywords = [...c.tempKeywords, ...a.pump.keywords];
      }
      break;
    case 'returnOwn':
      if (pick !== undefined && s.objects[pick] && onBattlefield(s, obj(s, pick))) {
        log(s, `returns ${obj(s, pick).def.name} to hand (${a.sourceName})`);
        move(s, pick, 'battlefield', 'hand');
      }
      break;
    case 'bontu': {
      let n = 0;
      for (const id of chosen) {
        if (!me.battlefield.includes(id)) continue;
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, obj(s, id));
        move(s, id, 'battlefield', 'graveyard');
        n++;
      }
      for (let k = 0; k < n; k++) draw(s, me);
      log(s, `sacrifices ${n} and draws as many (${a.sourceName})`);
      break;
    }
    case 'dragonAttack': {
      const att = s.combat?.attackers.find((x) => x.id === a.source);
      if (pick === undefined || !att || !me.hand.includes(pick)) break;
      move(s, pick, 'hand', 'battlefield');
      const c = s.objects[pick];
      if (!c || !onBattlefield(s, c) || !s.combat) break;
      c.tapped = true;
      s.combat.attackers.push({ id: c.id, target: att.target });
      break;
    }
    case 'valigarmanda': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      if (pick === undefined) break;
      move(s, pick, 'graveyard', 'exile');
      if (src) src.stash = [...(src.stash ?? []), pick];
      log(s, `exiles ${obj(s, pick).def.name} (${a.sourceName})`);
      break;
    }
    case 'populate': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (!c || !onBattlefield(s, c)) break;
      const tok = newObject(s, copiable(c), me.id, true);
      place(s, tok.id, 'battlefield', 'stack');
      if (a.n && onBattlefield(s, tok)) {
        tok.tempKeywords = [...tok.tempKeywords, 'haste'];
        tok.sacEnd = true;
      }
      log(s, `populates ${c.def.name}`);
      break;
    }
    case 'tokenModel': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (!c || !onBattlefield(s, c)) break;
      const model = copiable(c);
      for (const id of me.battlefield) {
        const o = obj(s, id);
        if (!o.isToken || id === pick) continue;
        // For good: nothing turns it back.
        o.def = model;
        o.baseDef = undefined;
        o.mirror = false;
      }
      log(s, `turns each other token into ${model.name}`);
      break;
    }
    case 'spoutsTop': {
      const r = a.resume;
      const was = r?.item.ability.effects[r.next];
      if (!r || was?.k !== 'spouts') break;
      runAbility(s, withEffect(r.item, r.next, { ...was, top: [...(was.top ?? []), ...chosen], bottom: [...(was.bottom ?? []), ...(a.looked ?? []).filter((id) => !chosen.includes(id))] }), r.next);
      return;
    }
    case 'invocation':
      bottomRandom(s, me, (a.looked ?? []).filter((id) => id !== pick));
      if (pick !== undefined && me.library.includes(pick) && askFreeCast(s, me, pick, a.sourceName, { from: 'library', no: 'bottom' }, a.resume)) return;
      break;
    case 'loreExile': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      if (src) src.copyPending = undefined;
      if (src && pick !== undefined) loreExile(s, src, pick);
      break;
    }
    case 'devilsPick':
      if (pick !== undefined && a.caster !== undefined && devilsCast(s, player(s, a.caster), pick, a.sourceName, a.resume)) return;
      break;
    case 'radiantOrder': {
      const it = s.stack.find((x) => x.id === a.carry?.[0]);
      if (it) copyAtEach(s, me, it, [...chosen, ...a.candidates.filter((id) => !chosen.includes(id))]);
      break;
    }
    case 'castAmong': {
      const r = a.resume;
      if (!r) break;
      const again = withEffect(r.item, r.next, { ...(r.item.ability.effects[r.next] as Extract<Effect, { k: 'castAmong' }>), ids: (a.looked ?? []).filter((id) => id !== pick), n: pick === undefined ? 0 : a.n - 1 });
      if (pick !== undefined && askFreeCast(s, me, pick, a.sourceName, { no: 'exile' }, { item: again, next: r.next })) return;
      runAbility(s, again, r.next);
      return;
    }
    case 'plarggPick': {
      const r = a.resume;
      if (pick !== undefined) log(s, `chooses ${obj(s, pick).def.name} (${a.sourceName})`);
      if (!r) break;
      const item = r.item;
      const effects = [...item.ability.effects.slice(0, r.next), { k: 'castAmong' as const, ids: (a.looked ?? []).filter((id) => id !== pick), n: 2 }, ...item.ability.effects.slice(r.next)];
      runAbility(s, { ...item, ability: { ...item.ability, effects } }, r.next);
      return;
    }
    case 'pileCast': {
      for (const id of a.looked ?? []) if (id !== pick && me.exile.includes(id)) move(s, id, 'exile', 'hand');
      if (pick !== undefined && askFreeCast(s, me, pick, a.sourceName, { no: 'hand' }, a.resume)) return;
      break;
    }
    case 'tokenCopy': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (!c || !onBattlefield(s, c)) break;
      const printed = copiable(c);
      place(s, newObject(s, { ...printed }, me.id, true).id, 'battlefield', 'stack');
      log(s, `creates a copy of ${printed.name}`);
      break;
    }
    case 'bounceOwn':
      if (pick !== undefined && me.battlefield.includes(pick)) {
        log(s, `${obj(s, pick).def.name} returns to its owner's hand (${a.sourceName})`);
        move(s, pick, 'battlefield', 'hand');
      }
      break;
    case 'spread': {
      const by = a.resume?.item.controller ?? me.id;
      for (const id of chosen) {
        if (id < 0) damagePlayer(s, -id - 1, a.n, by, a.source);
        else if (s.objects[id] && onBattlefield(s, obj(s, id))) hurtObject(s, obj(s, id), a.n, a.source ?? -1, by);
      }
      break;
    }
    case 'sacOne': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (c && onBattlefield(s, c)) {
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, c);
        log(s, `P${me.id} sacrifices ${c.def.name}`);
        move(s, c.id, 'battlefield', 'graveyard');
      }
      if (a.caster !== undefined) makeTreasure(s, player(s, a.caster), false);
      break;
    }
    case 'krile': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      if (pick === undefined || !me.graveyard.includes(pick)) break;
      if (src) src.trigTurn = s.turn;
      move(s, pick, 'graveyard', 'hand');
      log(s, `returns ${obj(s, pick).def.name} to hand (${a.sourceName})`);
      break;
    }
    case 'chargeShip': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (c && onBattlefield(s, c)) addCharge(s, c, a.n);
      break;
    }
    case 'delve': {
      // The mana first: a card that left the graveyard can no longer change what the lands make.
      const rest = a.max - chosen.length;
      const pay = rest > 0 ? findPayment(s, me.id, { generic: rest }, undefined, undefined, a.costFor === undefined ? undefined : s.objects[a.costFor]) : null;
      if (pay) tapForMana(s, pay);
      for (const id of chosen) if (me.graveyard.includes(id)) move(s, id, 'graveyard', 'exile');
      break;
    }
    case 'convoke':
    case 'improvise': {
      const [itemId, ...was] = a.carry ?? [];
      for (const id of was) if (s.objects[id]) untap(s, obj(s, id));
      for (const id of chosen) obj(s, id).tapped = true;
      const it = s.stack.find((x) => x.id === itemId);
      if (it && a.goal === 'convoke') it.convokers = [...chosen];
      break;
    }
    case 'bottomOrder': {
      // The first card chosen ends lowest; the others stay above them.
      for (const id of chosen) removeIfIn(me.library, id);
      me.library.unshift(...chosen);
      break;
    }
    case 'plusCost': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (c && c.counters > 0) c.counters--;
      if (a.n > 1) askPlusCost(s, me, a.sourceName, a.n - 1);
      break;
    }
    case 'hypothesis':
      if (pick !== undefined && s.objects[pick] && onBattlefield(s, obj(s, pick))) addCounters(s, obj(s, pick), 1, me.id);
      break;
    case 'doublePlus':
      for (const id of chosen) if (s.objects[id] && onBattlefield(s, obj(s, id))) addCounters(s, obj(s, id), obj(s, id).counters, me.id);
      if (chosen.length) log(s, `doubles the +1/+1 counters on ${chosen.length} creature${chosen.length === 1 ? '' : 's'} (${a.sourceName})`);
      break;
    case 'proliferate':
    case 'double': {
      for (const id of chosen) {
        if (id < 0) {
          const q = player(s, -id - 1);
          if (q.poison) q.poison++;
          if (q.experience) q.experience++;
          continue;
        }
        const c = s.objects[id];
        if (!c || !onBattlefield(s, c)) continue;
        for (const k of kindsOn(c)) anotherCounter(s, c, k, me.id, a.goal === 'double' ? countKind(c, k) : 1);
      }
      log(s, `${a.goal === 'double' ? 'doubles the counters on' : 'proliferates'} ${chosen.length} ${chosen.some((id) => id < 0) ? 'permanents and players' : `permanent${chosen.length === 1 ? '' : 's'}`} (${a.sourceName})`);
      break;
    }
    case 'sevenCharge': {
      const c = pick !== undefined ? s.objects[pick] : undefined;
      if (c && onBattlefield(s, c)) addCharge(s, c, a.n || 2);
      break;
    }
    default:
      break;
  }
  resumeAsk(s, a);
}

/** Spells and abilities that divide damage among targets: their controller chooses the targets and the division as they go on the stack (601.2d). */
function askDivisions(s: GameState): void {
  for (const it of s.stack) {
    if (it.divided) continue;
    const e = it.ability.effects.find((x) => x.k === 'divide' || x.k === 'divideDamage' || x.k === 'distribute' || x.k === 'divideCounters');
    if (!e || player(s, it.controller).eliminated) continue;
    it.divided = [];
    const me = player(s, it.controller);
    if (e.k === 'distribute') {
      // Any number of other target creatures, and as many counters as you like up to X (chosen as it goes on the stack).
      const cs = battlefieldCreatures(s).filter((c) => c.id !== it.source && !shielded(c, me.id) && !protectedFrom(c, s.objects[it.source], s));
      if (it.x && cs.length) s.upToAsks.push({ player: me.id, sourceName: it.sourceName, what: 'divide', goal: 'distribute', candidates: cs.map((c) => c.id), max: it.x, n: it.x, chosen: [], source: it.source, carry: [it.id] });
    } else if (e.k === 'divide') {
      if (!e.ofX) askDivide(s, me, it, e);
      else if (it.x) askDivide(s, me, it, { ...e, n: it.x });
    }
    else if (e.k === 'divideCounters') {
      if (it.x) askDivide(s, me, it, { n: it.x, own: true });
    } else if (e.k === 'divideDamage') {
      const n = it.x ?? greatestPower(s, me.id);
      // Any number of targets: with only your own creatures around it hits none.
      if (n > 0 && battlefieldCreatures(s).some((c) => c.owner !== me.id)) askDivide(s, me, it, { n, any: true });
    }
  }
}

/** Deal the damage divided on casting; a target that left (or came back as a new object) or can't be targeted any more takes none. */
function dealDivided(s: GameState, item: StackItem): void {
  const src = s.objects[item.source];
  for (const [id, n, moves] of item.divided ?? []) {
    if (id < 0) {
      if (!playerShielded(s, -id - 1, item.controller)) damagePlayer(s, -id - 1, n, item.controller, item.source);
      continue;
    }
    const o = s.objects[id];
    if (o && (o.moves ?? 0) === moves && onBattlefield(s, o) && !shielded(o, item.controller) && !protectedFrom(o, src, s)) hurtObject(s, o, n, item.source, item.controller);
  }
}

/** "Divided as you choose": asks how to split `n` damage among creatures (and planeswalkers, players). False when nothing can take any. */
function askDivide(s: GameState, me: Player, item: StackItem, e: { n: number; max?: number; any?: boolean; walkers?: boolean; players?: boolean; /** +1/+1 counters on your own creatures (Grove's Bounty). */ own?: boolean }): boolean {
  const src = s.objects[item.source];
  const cands: number[] = [];
  for (const c of battlefieldCreatures(s)) {
    if (e.own) {
      if (c.owner === me.id && !shielded(c, me.id) && !protectedFrom(c, src, s)) cands.push(c.id);
      continue;
    }
    if ((!e.any && c.owner === me.id) || shielded(c, me.id) || protectedFrom(c, src, s)) continue;
    cands.push(c.id);
  }
  if (e.walkers) for (const q of s.players) for (const id of q.battlefield) { const w = obj(s, id); if (!q.eliminated && w.def.type === 'planeswalker' && !w.animated && !shielded(w, me.id) && (e.any || q.id !== me.id)) cands.push(id); }
  if (e.players) for (const q of s.players) if (!q.eliminated && (e.any || q.id !== me.id)) cands.push(-(q.id + 1));
  if (!cands.length) return false;
  s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'divide', ...(e.own ? { goal: 'divideCounters' as const } : {}), candidates: cands, max: e.n, maxTargets: e.max, n: e.n, chosen: [], source: item.source, carry: [item.id] });
  return true;
}

/** Copy a triggered ability on the stack; each copy may get new targets. */
function copyTriggerItem(s: GameState, trig: StackItem, n: number): void {
  for (let k = 0; k < n; k++) {
    const copy: StackItem = { ...trig, id: s.nextItemId++, copy: { of: 'ability', from: trig.id } };
    s.stack.push(copy);
    askCopyTarget(s, copy);
  }
  log(s, `copies ${trig.sourceName}'s ability ${n === 1 ? 'once' : `${n} times`}`);
}

/** Living Lore: a card from your graveyard is exiled with it as it enters. */
function loreExile(s: GameState, src: GameObject, id: number): void {
  if (!player(s, obj(s, id).owner).graveyard.includes(id)) return;
  log(s, `exiles ${obj(s, id).def.name} (${src.def.name})`);
  move(s, id, 'graveyard', 'exile');
  if (!player(s, obj(s, id).owner).exile.includes(id)) return;
  src.linked = [id];
  obj(s, id).imprintedOn = src.id;
}

/** Counter a spell on the stack. One cast with flashback (or "if it would be put into a graveyard, exile it instead") is exiled (702.34a). */
function counterItem(s: GameState, id: number): void {
  const i = s.stack.findIndex((x) => x.id === id);
  if (i < 0 || cantCounter(s, i)) return;
  const [removed] = s.stack.splice(i, 1) as [StackItem];
  keepForCopies(s, removed);
  if (removed.kind === 'spell') place(s, removed.objectId as number, removed.flashback ? 'exile' : 'graveyard', 'stack');
}

/** Copies of a spell or ability, one aimed at each of these (players as -(seat + 1)); the first of them resolves first. */
function copyAtEach(s: GameState, me: Player, it: StackItem, ids: number[]): void {
  for (const id of [...ids].reverse()) {
    const target = toTarget(id);
    const aim = { ...(it.target ? { target } : {}), ...(it.picks ? { picks: it.picks.map(() => id) } : {}), ...(it.aimed ? { aimed: Object.fromEntries(Object.entries(it.aimed).map(([k, v]) => [k, v.map(() => id)])) } : {}) };
    if (isSpellItem(it)) copyStackSpell(s, it.kind === 'spell' ? it : { ...it, objectId: it.source }, me.id, aim);
    else {
      const copy: StackItem = { ...it, ...aim, id: s.nextItemId++, controller: me.id, copy: { of: 'ability', from: it.id }, wardDue: undefined };
      s.stack.push(copy);
      wardTargets(s, copy);
    }
  }
  log(s, `copies ${it.sourceName} for ${ids.length} other target${ids.length === 1 ? '' : 's'}`);
}

/** Wildfire Devils: this card is exiled from its owner's graveyard, and its copy may be cast free. True when that is asked. */
function devilsCast(s: GameState, me: Player, id: number, sourceName: string, resume?: PendingUpTo['resume']): boolean {
  const q = player(s, obj(s, id).owner);
  if (!q.graveyard.includes(id)) return false;
  log(s, `exiles ${obj(s, id).def.name} from P${q.id}'s graveyard (${sourceName})`);
  move(s, id, 'graveyard', 'exile');
  return !me.eliminated && q.exile.includes(id) && askFreeCast(s, me, id, sourceName, { no: 'exile', copy: true }, resume);
}

/** Counter an activated or triggered ability on the stack. */
/** Move one counter: which kind is chosen as it moves. Returns whether there is a choice to wait for. */
function moveCounter(s: GameState, me: Player, sourceName: string, from: GameObject, to: GameObject, rest: Partial<PendingUpTo>): boolean {
  const kinds = kindsOn(from);
  if (!kinds.length || !onBattlefield(s, from)) return false;
  if (kinds.length === 1) {
    moveKind(s, from, to, kinds[0] as CounterKind, me.id);
    return false;
  }
  // A good one for your own, a bad one for an opponent's.
  const likes: CounterKind[] = to.owner !== me.id ? ['stun', 'plus', 'charge', 'shield', 'loyalty', 'cell', 'lore'] : ['plus', 'charge', 'shield', 'loyalty', 'cell', 'lore', 'stun'];
  askName(s, me.id, sourceName, 'moveKind', kinds.map((k) => kindName(from, k)), kinds.indexOf(likes.find((k) => kinds.includes(k)) as CounterKind), { carry: [from.id, to.id], ...rest });
  return true;
}

function moveKind(s: GameState, from: GameObject, to: GameObject, k: CounterKind, by: number): void {
  dropCounter(from, k);
  giveCounter(s, to, k, by);
  log(s, `moves a counter from ${from.def.name} onto ${to.def.name}`);
}

function counterAbilityItem(s: GameState, id: number | undefined): void {
  const at = s.stack.findIndex((it) => it.id === id);
  if (at < 0) return;
  const [removed] = s.stack.splice(at, 1) as [StackItem];
  log(s, `counters ${removed.sourceName}'s ability`);
}

/** Creature cards Finale of Devastation can find among these, the best first. */
function finaleCards(s: GameState, ids: number[], cap: number): GameObject[] {
  return ids.map((id) => obj(s, id)).filter((c) => c.def.type === 'creature' && manaValue(c.def.cost) <= cap)
    .sort((a, b) => cardWorth(b) + creatureValue(s, b) - cardWorth(a) - creatureValue(s, a) || a.id - b.id);
}

/** Finale of Devastation: find a creature card in the graveyard, and in the library if it is searched too. True when a choice is asked. */
function askFinale(s: GameState, me: Player, item: StackItem, next: number, library: boolean): boolean {
  // The same card twice in the library is one choice.
  const seen = new Set<string>();
  const options = finaleCards(s, [...(library ? me.library : []), ...me.graveyard], item.x ?? 0).filter((c) => {
    const key = `${c.def.name}|${me.library.includes(c.id)}`;
    return !seen.has(key) && !!seen.add(key);
  }).map((c) => c.id);
  if (!options.length) {
    log(s, 'finds nothing');
    if (library) shuffleInPlace(me.library, () => rand(s));
    return false;
  }
  s.upToAsks.push({ player: me.id, sourceName: item.sourceName, what: 'search', goal: 'finale', best: options.slice(0, 1), candidates: options, max: 1, n: library ? 1 : 0, chosen: [], resume: { item, next } });
  return true;
}

/** A yes/no ('may') or named-option ('name') ask is answered (`x`: 1 for yes, or the option's index). */
function finishChoice(s: GameState, a: PendingUpTo, x: number | undefined): void {
  const me = player(s, a.player);
  const yes = x === 1;
  switch (a.goal) {
    case 'stripKind': {
      const [left, taken, pays, ...q] = (a.carry ?? []) as [number, number, number, ...number[]];
      const o = a.source !== undefined ? s.objects[a.source] : undefined;
      const n = o && a.counter && onBattlefield(s, o) ? Math.min(x ?? 0, countKind(o, a.counter)) : 0;
      if (o && a.counter && n > 0) {
        log(s, `removes ${n} ${kindName(o, a.counter)}${n === 1 ? '' : 's'} from ${o.def.name}`);
        for (let k = 0; k < n; k++) dropCounter(o, a.counter);
      }
      const queue: (readonly [number, CounterKind])[] = [];
      for (let k = 0; k < q.length; k += 2) queue.push([q[k] as number, COUNTER_KINDS[q[k + 1] as number] as CounterKind]);
      if (askStrip(s, me, a.sourceName, queue, left < 0 ? undefined : left - n, taken + n, pays === 1, a.resume)) return;
      break;
    }
    case 'clashWith': {
      const foe = a.seats?.[x ?? 0];
      if (!a.resume || foe === undefined) return;
      const e = a.resume.item.ability.effects[a.resume.next] as Extract<Effect, { k: 'greed' }>;
      runAbility(s, withEffect(a.resume.item, a.resume.next, { ...e, foe }), a.resume.next);
      return;
    }
    case 'clashBottom': {
      const id = a.looked?.[0];
      if (yes && id !== undefined && me.library[me.library.length - 1] === id) {
        me.library.pop();
        me.library.unshift(id);
      }
      log(s, `leaves the card on ${yes ? 'the bottom' : 'top'} of their library`);
      break;
    }
    case 'triggerOrder':
      placeTriggers(s, a, x ?? 0);
      return;
    case 'finaleZone':
      log(s, x === 1 ? 'searches their graveyard' : 'searches their library and graveyard');
      if (a.resume && askFinale(s, me, a.resume.item, a.resume.next, x !== 1)) return;
      break;
    case 'commandZone': {
      const c = a.source !== undefined ? s.objects[a.source] : undefined;
      if (!yes || !c) return;
      for (const z of ['graveyard', 'exile', 'hand', 'library'] as ZoneName[]) {
        if (!removeIfIn(player(s, c.owner)[z], c.id)) continue;
        c.heldBy = undefined;
        place(s, c.id, 'command', z);
        log(s, `${c.def.name} goes to the command zone`);
      }
      return;
    }
    case 'throughDamage':
      if (yes && s.combat && a.source !== undefined) s.combat.through = [...(s.combat.through ?? []), a.source];
      log(s, `${a.sourceName} assigns its damage ${yes ? "as though it weren't blocked" : 'to its blockers'}`);
      break;
    case 'mayDo': {
      const r = a.resume;
      if (!r) return;
      const src = s.objects[r.item.source];
      const e = r.item.ability.effects[r.next] as Effect;
      if (yes) {
        if (e.once && src) {
          if (src.trigTurn === s.turn) return;
          src.trigTurn = s.turn;
        }
        runAbility(s, { ...r.item, ok: r.next }, r.next);
      } else {
        log(s, `doesn't use ${a.sourceName}'s "may"`);
        // B'Elanna: no artifact revealed, so she gets the counters.
        if (e.k === 'belanna' && src && onBattlefield(s, src)) addCounters(s, src, 2, me.id);
        if (!a.skipAll) runAbility(s, r.item, r.next + 1);
      }
      return;
    }
    case 'toField': {
      if (a.zone === 'graveyard') {
        if (a.source !== undefined && me.graveyard.includes(a.source)) move(s, a.source, 'graveyard', yes ? 'battlefield' : 'hand');
        break;
      }
      const id = me.library.pop();
      if (id === undefined) break;
      place(s, id, yes ? 'battlefield' : 'hand', 'library');
      log(s, yes ? `puts ${obj(s, id).def.name} onto the battlefield (${a.sourceName})` : `puts a card into the hand (${a.sourceName})`);
      break;
    }
    case 'scholar':
      rampLands(s, me, { k: 'ramp', n: yes ? 1 : 0, toHand: yes ? 0 : 1, tapped: true, types: ['Plains'] }, a.sourceName);
      break;
    case 'drawUpTo':
      for (let k = 0; k < (x ?? 0); k++) draw(s, me);
      break;
    case 'demonstrateTo': {
      const it = s.stack.find((i) => i.id === a.carry?.[0]);
      const seat = a.seats?.[x ?? 0];
      if (!it || seat === undefined || player(s, seat).eliminated) break;
      copyStackSpell(s, it, seat);
      const copy = s.stack[s.stack.length - 1] as StackItem;
      const spec = copy.ability.target;
      // Their copy keeps the target only if it is legal for them.
      if (spec && copy.controller === seat && copy.target && !enumTargets(s, spec, seat, copy.source, true, copy.ability.targetFilter).some((t) => sameTarget(t, copy.target as Target))) copy.target = autoTarget(s, copy.ability, seat, copy.source) ?? copy.target;
      break;
    }
    case 'giftTo': {
      const it = s.stack.find((i) => i.id === a.carry?.[0]);
      const seat = a.seats?.[x ?? 0];
      if (it && seat !== undefined) it.giftTo = seat;
      break;
    }
    case 'newTargets': {
      const copy = s.stack.find((i) => i.id === a.carry?.[0]);
      if (!copy) break;
      if (!yes) {
        wardTargets(s, copy);
        break;
      }
      copy.picks = [];
      copy.aimed = undefined; // asked again by `askAims`
      if (copy.ability.target && enumTargets(s, copy.ability.target, copy.controller, copy.source, true, copy.ability.targetFilter).length > 1) {
        copy.repick = true;
        s.targetAsks.push(copy.id);
      } else {
        wardTrigger(s, copy);
        askPicks(s, copy);
      }
      break;
    }
    case 'calamity': {
      const r = a.resume;
      if (!r) break;
      const ids = a.looked ?? [];
      if (yes) {
        const id = me.library[me.library.length - 1];
        if (id !== undefined) {
          move(s, id, 'library', 'exile');
          log(s, `exiles ${obj(s, id).def.name} (${a.sourceName})`);
        }
        runAbility(s, withEffect(r.item, r.next, { k: 'calamityMore', ids: id === undefined ? ids : [...ids, id] }), r.next);
      } else runAbility(s, withEffect(r.item, r.next, { k: 'castAmong', ids: a.n <= 13 ? ids : [], n: ids.length }), r.next);
      return;
    }
    case 'jacePay': {
      const pay = yes && a.xCost ? findPayment(s, me.id, a.xCost) : null;
      if (pay) {
        tapForMana(s, pay);
        log(s, `pays {2} (${a.sourceName})`);
      } else {
        player(s, a.caster as number).jaceTurn = s.turn;
        log(s, `can't attack P${a.caster}'s Jaces this turn (${a.sourceName})`);
      }
      break;
    }
    case 'dackTo': {
      const seat = a.seats?.[x ?? 0];
      const c = a.source !== undefined ? s.objects[a.source] : undefined;
      if (seat !== undefined && c && onBattlefield(s, c)) {
        gainControl(s, c, seat);
        log(s, `P${seat} gains control of ${c.def.name} (${a.sourceName})`);
      }
      if (askDackTo(s, me, a.sourceName, (a.carry ?? []).filter((id) => id !== a.source), (a.seats ?? []).filter((q) => q !== seat), a.resume)) return;
      break;
    }
    case 'fofPick': {
      const [keep, gone] = x === 1 ? [a.carry ?? [], a.looked ?? []] : [a.looked ?? [], a.carry ?? []];
      for (const id of keep) if (me.library.includes(id)) move(s, id, 'library', 'hand');
      for (const id of gone) if (me.library.includes(id)) move(s, id, 'library', 'graveyard');
      log(s, `puts ${keep.length} card${keep.length === 1 ? '' : 's'} into the hand and ${gone.length} into the graveyard (${a.sourceName})`);
      break;
    }
    case 'whichOpp': {
      const r = a.resume;
      if (r) runAbility(s, { ...r.item, oppPick: a.seats?.[x ?? 0] }, r.next);
      return;
    }
    case 'pilePick': {
      const r = a.resume;
      const caster = a.caster !== undefined ? player(s, a.caster) : undefined;
      const piles = r?.item.piles;
      if (!r || !caster || !piles) break;
      const [gone, left] = x === 1 ? [piles[1], piles[0]] : piles;
      log(s, `puts ${x === 1 ? 'the face-up pile' : 'the face-down pile'} into the graveyard (${a.sourceName})`);
      for (const id of [...gone]) if (caster.exile.includes(id)) move(s, id, 'exile', 'graveyard');
      const cards = left.filter((id) => caster.exile.includes(id));
      for (const id of cards) obj(s, id).faceDown = undefined;
      const pool = cards.map((id) => obj(s, id)).filter((c) => freeCastable(s, caster, c)).sort((p, q) => manaValue(q.def.cost) - manaValue(p.def.cost) || p.id - q.id).map((c) => c.id);
      if (pool.length) askCards(s, caster.id, a.sourceName, 'pileCast', pool, pool.slice(0, 1), 1, { looked: cards, resume: r });
      else {
        for (const id of cards) move(s, id, 'exile', 'hand');
        resumeAsk(s, a);
      }
      return;
    }
    case 'dinoAttack': {
      const to = a.attack?.to[x ?? 0];
      if (to) attackingDinosaur(s, me, a.n, to);
      break;
    }
    case 'stormsinger': {
      const model = a.source !== undefined ? s.objects[a.source] : undefined;
      const to = a.attack?.to[x ?? 0];
      if (model && to) attackingCopy(s, me, model, to);
      break;
    }
    case 'myriad': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      const to = a.attack?.to[x ?? 0];
      if (!s.combat || !to || player(s, to.target).eliminated) break;
      if (!src) break;
      const copy = newObject(s, copiable(src), me.id, true);
      place(s, copy.id, 'battlefield', 'stack');
      copy.tapped = true;
      copy.exileEnd = true;
      s.combat.attackers.push({ id: copy.id, target: to.target, ...(to.pw !== undefined ? { pw: to.pw } : {}) });
      if (!s.combat.pendingDefenders.includes(to.target)) s.combat.pendingDefenders.push(to.target);
      break;
    }
    case 'copyTrigger': {
      const trig = s.stack.find((i) => i.id === a.carry?.[x ?? 0]);
      if (trig) copyTriggerItem(s, trig, a.n);
      break;
    }
    case 'counterKind': {
      const from = a.source !== undefined ? s.objects[a.source] : undefined;
      const k = from ? kindsOn(from)[x ?? 0] : undefined;
      if (!from || !k) break;
      dropCounter(from, k);
      const it = s.stack.find((i) => i.id === a.carry?.[0]);
      if (it) it.moved = k;
      break;
    }
    case 'triadColor':
      runAbility(s, { id: -1, kind: 'trigger', source: a.source ?? -1, sourceName: a.sourceName, controller: me.id, target: null, ability: { effects: [{ k: 'addPool', mana: { [COLORS[x ?? 0] as Color]: 1 } }] } });
      break;
    case 'wheel': {
      if (yes) {
        const tossed = [...me.hand];
        for (const id of tossed) move(s, id, 'hand', 'graveyard');
        discarded(s, me, tossed);
        for (let d = 0; d < a.n; d++) draw(s, me);
        log(s, `discards ${tossed.length} and draws ${a.n} (${a.sourceName})`);
        if (a.damage && me.id !== a.caster) damagePlayer(s, me.id, a.damage, a.caster, a.resume?.item.source);
      } else log(s, `keeps their hand (${a.sourceName})`);
      break;
    }
    case 'lumpkin': {
      if (yes) {
        draw(s, me);
        me.lumpkin = { who: a.caster ?? me.id };
      }
      break;
    }
    case 'spockLand': {
      const top = a.candidates[0];
      if (yes && top !== undefined && me.library[me.library.length - 1] === top) {
        move(s, top, 'library', 'battlefield');
        if (onBattlefield(s, obj(s, top))) obj(s, top).tapped = true;
      }
      if (top !== undefined && me.library[me.library.length - 1] === top) draw(s, me);
      break;
    }
    case 'ponderShuffle': {
      if (yes) {
        shuffleInPlace(me.library, () => rand(s));
        log(s, 'shuffles their library');
        break;
      }
      const looked = stillLooked(me, a.looked);
      if (looked.length > 1) {
        const order = [...looked].reverse();
        askCards(s, me.id, a.sourceName, 'ponderOrder', order, order, order.length, { exact: true, looked, ...(a.resume ? { resume: a.resume } : {}) });
        return;
      }
      break;
    }
    case 'replicate': {
      const item = a.resume?.item;
      const pay = yes ? findPayment(s, me.id, a.xCost ?? { generic: 2, U: 1 }) : null;
      if (pay && item) {
        tapForMana(s, pay);
        log(s, 'pays replicate');
        runAbility(s, { ...item, ability: { effects: [{ k: 'copySpell' }] } });
        // Replicate can be paid again.
        if (findPayment(s, me.id, a.xCost ?? { generic: 2, U: 1 })) {
          askMay(s, me.id, a.sourceName, 'replicate', false, { ...(a.xCost ? { xCost: a.xCost } : {}), ...(a.resume ? { resume: a.resume } : {}) });
          return;
        }
      }
      break;
    }
    case 'gearhulk': {
      const caster = player(s, a.caster ?? me.id);
      if (yes) {
        log(s, `lets the caster draw three cards (${a.sourceName})`);
        for (let k = 0; k < 3; k++) draw(s, caster);
        break;
      }
      const top = caster.library.slice(-3);
      millCards(s, caster, 3);
      const n = top.reduce((sum, id) => sum + manaValue(obj(s, id).def.cost), 0);
      damagePlayer(s, me.id, n, caster.id, a.resume?.item.source);
      log(s, `${a.sourceName} deals ${n} damage`);
      break;
    }
    case 'graha': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      if (!yes || !src || src.trigTurn === s.turn) break;
      src.trigTurn = s.turn;
      loseLife(s, me.id, a.n);
      const def: CardDef = { id: 'token:Hero', name: 'Hero', type: 'creature', typeLine: 'Token Creature — Hero', cost: { generic: 0 }, power: 1, toughness: 1, colors: [] };
      const hero = newObject(s, def, me.id, true);
      place(s, hero.id, 'battlefield', 'stack');
      addCounters(s, hero, a.n, me.id);
      log(s, `pays ${a.n} life for a Hero (${a.sourceName})`);
      break;
    }
    case 'revealLand': {
      const land = a.source !== undefined ? s.objects[a.source] : undefined;
      if (yes && land && onBattlefield(s, land)) {
        untap(s, land);
        log(s, `reveals a card for ${a.sourceName}`);
      }
      break;
    }
    case 'riot': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      if (!src || !onBattlefield(s, src)) break;
      if ((x ?? 0) === 0) addCounters(s, src, 1, me.id, true);
      else src.tempKeywords = [...src.tempKeywords, 'haste'];
      log(s, `${src.def.name} enters with ${(x ?? 0) === 0 ? 'a +1/+1 counter' : 'haste'}`);
      break;
    }
    case 'moveKind': {
      const [from, to] = (a.carry ?? []).map((id) => s.objects[id]);
      const k = from ? kindsOn(from)[x ?? 0] : undefined;
      if (from && to && k && onBattlefield(s, from) && onBattlefield(s, to)) moveKind(s, from, to, k, me.id);
      break;
    }
    case 'moveCount': {
      const [fromId, toId, all] = (a.carry ?? []) as [number, number, number];
      const from = s.objects[fromId];
      const to = s.objects[toId];
      if (!from || !to || !a.counter || !onBattlefield(s, from) || !onBattlefield(s, to)) break;
      const n = Math.min(all - (x ?? 0), countKind(from, a.counter));
      for (let k = 0; k < n; k++) dropCounter(from, a.counter);
      if (a.counter === 'plus') {
        if (n) addCounters(s, to, n, me.id);
      } else for (let k = 0; k < n; k++) giveCounter(s, to, a.counter, me.id);
      break;
    }
    case 'payTrigger': {
      const pay = yes && a.xCost ? findPayment(s, me.id, a.xCost) : null;
      if (pay && a.resume) {
        tapForMana(s, pay);
        runAbility(s, a.resume.item, 0);
      } else log(s, `doesn't pay for ${a.sourceName}`);
      return;
    }
    case 'echo': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      const pay = yes && a.xCost ? findPayment(s, me.id, a.xCost) : null;
      if (pay) {
        tapForMana(s, pay);
        log(s, `pays echo for ${a.sourceName}`);
      } else if (src && me.battlefield.includes(src.id)) {
        fireOn(s, me.id, 'youSacrifice', undefined, undefined, src);
        log(s, `sacrifices ${a.sourceName} (echo not paid)`);
        move(s, src.id, 'battlefield', 'graveyard');
      }
      break;
    }
    case 'voteTime': {
      const [past = 0, present = 0] = a.carry ?? [];
      const votes = x === 0 ? [past + 1, present] : [past, present + 1];
      log(s, `P${me.id} votes ${x === 0 ? 'past' : 'present'}`);
      const next = (a.voters ?? []).filter((v) => !player(s, v).eliminated);
      if (next.length) {
        const v = player(s, next[0] as number);
        askName(s, v.id, a.sourceName, 'voteTime', ['past', 'present'], v.life > 10 ? 0 : 1, { voters: next.slice(1), carry: votes, caster: a.caster, ...(a.resume ? { resume: a.resume } : {}) });
        return;
      }
      const caster = player(s, a.caster as number);
      const n = millCards(s, caster, votes[0] as number).reduce((sum, id) => sum + manaValue(obj(s, id).def.cost), 0);
      if (n) for (const q of s.players) if (!q.eliminated && q.id !== caster.id) damagePlayer(s, q.id, n, caster.id, a.resume?.item.source);
      impulseExile(s, caster, votes[1] as number, 'next');
      log(s, `${votes[0]} past, ${votes[1]} present: ${n} damage to each opponent (${a.sourceName})`);
      break;
    }
    case 'poolColor': {
      const c = COLORS[x ?? 0] as Color;
      if (a.n > 0) runAbility(s, { id: -1, kind: 'trigger', source: a.source ?? -1, sourceName: a.sourceName, controller: me.id, target: null, ability: { effects: [{ k: 'addPool', mana: { [c]: a.n }, ...(a.carry ? {} : { allTurn: true }) }] } });
      break;
    }
    case 'poolMix': {
      const item = a.resume?.item;
      if (item && x !== undefined && x > 0) {
        runAbility(s, { ...item, color: COLORS[x - 1] as Color, ability: { effects: [{ k: 'poolAny', n: a.n }] } });
        break;
      }
      if (item) runAbility(s, { ...item, color: undefined, ability: { effects: [{ k: 'poolAny', n: a.n, decided: true }] } });
      break;
    }
    case 'chosen': {
      const src = a.source !== undefined ? s.objects[a.source] : undefined;
      const name = a.names?.[x ?? 0];
      if (src && name) {
        src.chosen = name;
        log(s, `chooses ${COLOR_NAMES[name as Color] ?? name} for ${src.def.name}`);
      }
      break;
    }
    case 'readAhead': {
      const saga = a.source !== undefined ? s.objects[a.source] : undefined;
      if (saga && onBattlefield(s, saga)) {
        setLore(saga, (x ?? 0) + 1);
        log(s, `starts ${saga.def.name} at ${a.names?.[x ?? 0]}`);
        queueChapter(s, saga);
      }
      break;
    }
    case 'redirect': {
      const atk = s.combat?.attackers.find((q) => q.id === a.attack?.id);
      const to = a.attack?.to[x ?? 0];
      if (!atk || !to || player(s, to.target).eliminated) break;
      const name = obj(s, atk.id).def.name;
      if (!x) log(s, `${name} keeps attacking ${a.names?.[0]} (${a.sourceName})`);
      else {
        atk.target = to.target;
        atk.pw = to.pw;
        log(s, `${name} now attacks ${a.names?.[x]} (${a.sourceName})`);
      }
      break;
    }
    case 'discord':
      s.noBlockMv = [...(s.noBlockMv ?? []).filter((x) => x.turn === s.turn), { turn: s.turn, odd: x === 0 }];
      log(s, `chooses ${x === 0 ? 'odd' : 'even'}: creatures with such a mana value can't block this turn`);
      break;
    case 'obliterate': {
      const r = a.resume as NonNullable<PendingUpTo['resume']>;
      const e = r.item.ability.effects[r.next] as Extract<Effect, { k: 'obliterate' }>;
      const c = COLORS[x ?? 0] as Color;
      log(s, `P${me.id} chooses ${COLOR_NAMES[c]} (${a.sourceName})`);
      a.resume = { ...r, item: withEffect(r.item, r.next, { k: 'obliterate', chosen: [...(e.chosen ?? []), [me.id, c]] }) };
      break;
    }
    case 'parity': {
      // Zero is even; a negative number is odd or even like its positive one.
      const gone = battlefieldCreatures(s).filter((c) => (Math.abs(creatureStats(s, c)[0]) % 2 === 1) === (x === 0));
      log(s, `chooses ${x === 0 ? 'odd' : 'even'} (${a.sourceName})`);
      for (const c of gone) if (s.objects[c.id] && onBattlefield(s, c)) move(s, c.id, 'battlefield', 'hand');
      break;
    }
    case 'counterAbility':
      counterAbilityItem(s, a.carry?.[x ?? 0]);
      break;
    case 'chekov': {
      me.chekovMode = x === 1 ? 'land' : x === 2 ? 'nonland' : x === 3 ? 'draw' : undefined;
      break;
    }
    default:
      break;
  }
  resumeAsk(s, a);
}

/** "Up to max" creatures: with more candidates than that, the player chooses (returns true: wait for it). */
function askUpTo(s: GameState, p: Player, all: GameObject[], max: number, n: number, sourceName: string, resume: PendingUpTo['resume']): boolean {
  if (all.length <= max) return false;
  s.upToAsks.push({ player: p.id, sourceName, candidates: all.map((c) => c.id), max, n, chosen: [], ...(resume ? { resume } : {}) });
  return true;
}

/** Creatures still choosable for an "up to" ask, the engine's order. */
function upToLeft(s: GameState, a: PendingUpTo): number[] {
  if (a.what === 'payX' || a.what === 'vote') return [];
  if (a.what === 'fromTop') return a.candidates.filter((id) => !a.chosen.includes(id) && player(s, a.player).library.includes(id));
  if (a.what === 'courser') return a.candidates.filter((id) => !a.chosen.includes(id) && player(s, a.player).command.includes(id));
  if (a.what === 'cards') return a.candidates.filter((id) => !a.chosen.includes(id) && (id < 0 ? !player(s, -id - 1).eliminated : !!s.objects[id]) && (a.goal !== 'convoke' || convokeFits(s, a, [...a.chosen, id])) && budgetFits(s, a, [...a.chosen, id]));
  if (a.what === 'search') return a.candidates.filter((id) => !a.chosen.includes(id) && (player(s, a.player).library.includes(id) || player(s, a.player).graveyard.includes(id)));
  if (a.what === 'divide') {
    if (a.chosen.length >= a.n) return [];
    const live = (id: number) => (id < 0 ? !player(s, -id - 1).eliminated : !!s.objects[id] && onBattlefield(s, s.objects[id] as GameObject));
    const used = [...new Set(a.chosen)];
    if (a.trampleTo !== undefined) {
      // Trample: the player or planeswalker takes damage only once every blocker is assigned lethal damage (702.19b).
      const src = s.objects[a.source as number];
      const short = a.candidates.some((id) => id !== a.trampleTo && live(id) && !!src && a.chosen.filter((x) => x === id).length < lethalTo(s, obj(s, id), src));
      return a.candidates.filter((id) => live(id) && !(short && id === a.trampleTo));
    }
    return (used.length >= (a.maxTargets ?? a.n) ? used : a.candidates).filter(live);
  }
  if (a.what === 'assimilate') {
    // Cards in a graveyard or in exile: each one is looked for in its own owner's zones (Assimilation Assessor's list can mix owners).
    return a.candidates.filter((id) => !a.chosen.includes(id) && !!s.objects[id] && (['graveyard', 'exile'] as const).some((z) => player(s, obj(s, id).owner)[z].includes(id)));
  }
  if (a.zone) return a.candidates.filter((id) => !a.chosen.includes(id) && player(s, a.zoneOf ?? a.player)[a.zone as 'hand' | 'graveyard'].includes(id));
  return a.candidates.filter((id) => !a.chosen.includes(id) && !!s.objects[id] && onBattlefield(s, obj(s, id)));
}

/** The engine's scry choice for these cards (top first): which to keep on top. */
function scryKeeps(s: GameState, p: Player, cards: number[]): Set<number> {
  let landsSeen = [...p.hand, ...p.battlefield].filter((id) => obj(s, id).def.type === 'land').length;
  const keep = new Set<number>();
  for (const id of cards) {
    const d = obj(s, id).def;
    if (d.type === 'land') {
      if (landsSeen < 5) {
        keep.add(id);
        landsSeen++;
      }
    } else if (manaValue(d.cost) <= landsSeen + 2) keep.add(id);
  }
  return keep;
}

/** Scry (or surveil) n: the player places each card (see ScryChoice). Returns whether there is a choice to wait for. */
function askScry(s: GameState, p: Player, n: number, sourceName: string, toGraveyard = false, resume?: PendingScry['resume']): boolean {
  const cards = p.library.slice(Math.max(0, p.library.length - n)).reverse(); // top is the end
  if (!cards.length) return false;
  s.scryAsks.push({ player: p.id, sourceName, cards, top: [], bottom: [], ...(toGraveyard ? { toGraveyard: true } : {}), ...(resume ? { resume } : {}) });
  return true;
}

function finishScry(s: GameState, p: Player, a: PendingScry): void {
  // Only cards still in the library move (something else may have taken one meanwhile).
  const still = new Set(a.cards.filter((id) => p.library.includes(id)));
  for (const id of still) removeFrom(p.library, id);
  const bottom = a.bottom.filter((id) => still.has(id));
  const top = a.top.filter((id) => still.has(id));
  if (a.toGraveyard) p.graveyard.push(...bottom);
  else p.library.unshift(...bottom.slice().reverse());
  p.library.push(...top.slice().reverse());
  // A later scry of the same player that was queued with the same cards now looks at the new top.
  s.scryAsks = s.scryAsks.map((b) => {
    if (b.player !== p.id || b.top.length || b.bottom.length) return b;
    const cards = p.library.slice(Math.max(0, p.library.length - b.cards.length)).reverse();
    return { ...b, cards };
  });
  const empty = s.scryAsks.filter((b) => !b.cards.length);
  if (empty.length) {
    s.scryAsks = s.scryAsks.filter((b) => b.cards.length > 0);
    for (const b of empty) if (b.resume) runAbility(s, b.resume.item, b.resume.next);
  }
  const verb = a.toGraveyard ? 'into the graveyard' : 'on the bottom';
  log(s, `scries ${a.cards.length}: ${a.top.length} on top, ${a.bottom.length} ${verb}`);
}

/** Lands a search can find, the engine's pick first (the colour the player has least of), library top first. */
function searchOrder(s: GameState, p: Player, a: Pick<PendingSearch, 'types' | 'found' | 'basic' | 'share' | 'each'>): GameObject[] {
  const got = (a.found ?? []).map((id) => obj(s, id).def.landTypes ?? []);
  /** A land type for each card, all different: how `each` counts them. */
  const slots = (cards: string[][], left: string[]): boolean => !cards.length || left.some((t) => (cards[0] as string[]).includes(t) && slots(cards.slice(1), left.filter((x) => x !== t)));
  const joins = (o: GameObject) =>
    (!a.share || got.every((t) => t.some((x) => o.def.landTypes?.includes(x)))) && (!a.each || slots([...got, o.def.landTypes ?? []], a.types ?? []));
  const fits = (o: GameObject) =>
    joins(o) && !a.found?.includes(o.id) && (a.types ? o.def.type === 'land' && (!a.basic || !!o.def.basic) && (o.def.landTypes?.some((t) => a.types?.includes(t)) ?? false) : !!o.def.basic);
  const have: Record<string, number> = {};
  for (const id of p.battlefield) {
    const m = obj(s, id).def.mana;
    if (m) for (const c of m.colors) have[c] = (have[c] ?? 0) + 1;
  }
  const score = (o: GameObject) => (have[o.def.mana?.colors[0] ?? 'C'] ?? 0) + (o.def.mana?.colors.length ? 0 : 5);
  const out: { o: GameObject; k: number }[] = [];
  for (let k = p.library.length - 1; k >= 0; k--) {
    const o = obj(s, p.library[k] as number);
    if (fits(o)) out.push({ o, k });
  }
  // Stable: equal scores keep library order (top first), as the old automatic search did.
  return out.sort((x, y) => score(x.o) - score(y.o) || y.k - x.k).map((x) => x.o);
}

/** The lands a Cultivate-style search has found, the engine's pick for the battlefield first. */
function foundOrder(s: GameState, p: Player, a: PendingSearch): GameObject[] {
  const found = a.found ?? [];
  return searchOrder(s, p, { ...(a.types ? { types: a.types } : {}), ...(a.basic ? { basic: true } : {}) }).filter((o) => found.includes(o.id));
}

/** Put a land found by a search onto the battlefield (while some are still due there), else into the hand. */
function putFoundLand(s: GameState, p: Player, a: PendingSearch, id: number): void {
  removeFrom(p.library, id);
  const o = obj(s, id);
  if (a.field > 0) {
    a.field--;
    p.battlefield.push(id);
    p.landInTurn = s.turn;
    o.tapped = a.tapped || (o.def.entersTapped ?? false);
    if (a.untapIfLands !== undefined && p.battlefield.filter((x) => obj(s, x).def.type === 'land').length >= a.untapIfLands) untap(s, o);
    o.summoningSick = true;
    log(s, `puts ${o.def.name} onto the battlefield`);
    fireOn(s, p.id, 'landfall', id);
    for (const x of p.battlefield) if (obj(s, x).def.greenwarden) fireOn(s, p.id, 'landfall', id);
  } else {
    a.hand--;
    p.hand.push(id);
    log(s, `puts ${o.def.name} into their hand`);
  }
}

/** "Search your library for a land": the player chooses each land (see SearchChoice); the library is shuffled after. */
function rampLands(s: GameState, p: Player, e: Extract<Effect, { k: 'ramp' }>, sourceName: string): void {
  const a: PendingSearch = { player: p.id, sourceName, field: e.n, hand: e.toHand ?? 0, tapped: e.tapped, ...(e.types ? { types: e.types } : {}), ...(e.basic ? { basic: true } : {}), ...(e.untapIfLands !== undefined ? { untapIfLands: e.untapIfLands } : {}), ...(e.share ? { share: true } : {}), ...(e.each ? { each: true } : {}) };
  // Some to the battlefield and some to the hand (Cultivate): all are chosen first, then where each goes.
  if ((a.field > 0 && a.hand > 0) || a.share || a.each) a.found = [];
  if (a.field + a.hand > 0 && searchOrder(s, p, a).length > 0) s.searchAsks.push(a);
  else shuffleInPlace(p.library, () => rand(s));
}

// ---------------------------------------------------------------------------
// Combat damage
// ---------------------------------------------------------------------------

/** Whether a creature deals combat damage in this damage step (510.4): first or double strike in the first of two, the others and double strike in the second. */
function dealsIn(s: GameState, o: GameObject, first: boolean): boolean {
  const ds = hasKeyword(o, 'doubleStrike');
  return first ? ds || hasKeyword(o, 'firstStrike') : ds || !s.combat?.struck?.includes(o.id);
}

/** Every defending player has declared blockers: what triggers on that triggers now (509.1i). */
function blocksDeclared(s: GameState): void {
  const combat = s.combat as NonNullable<typeof s.combat>;
  combat.blocksDone = true;
  for (const b of combat.blocks) {
    const bl = obj(s, b.blocker);
    const atk = obj(s, b.attacker);
    for (const t of bl.def.triggers ?? []) if (t.on === 'blocks') queueTrigger(s, bl, bl.owner, t);
    // Extraction Integrant: a creature blocking an artifact creature of its controller's gets -1/-1 for each.
    if (isArtifact(atk.def)) for (const id of player(s, atk.owner).battlefield) if (obj(s, id).def.blockShrink) queueRule(s, atk.owner, obj(s, id), obj(s, id).def.name, 'pump', `${bl.def.name} gets -1/-1 until end of turn`, { ids: [bl.id], n: -1 });
  }
  // She-Hulk: blocked Heroes get a +1/+1 counter for each creature blocking them.
  for (const a of combat.attackers) {
    const o = obj(s, a.id);
    const n = combat.blocks.filter((b) => b.attacker === a.id).length;
    if (n && subs(o).includes('Hero')) for (const id of player(s, o.owner).battlefield) if (obj(s, id).def.heroBlockedCounters) queueRule(s, o.owner, obj(s, id), obj(s, id).def.name, 'counters', `put ${n} +1/+1 counter${n === 1 ? '' : 's'} on ${o.def.name}`, { ids: [o.id], n });
  }
  // Coveted Jewel: unblocked attackers take it (and three cards) for their controller.
  for (const q of s.players) {
    if (!combat.attackers.some((a) => a.target === q.id && !combat.blocked.includes(a.id))) continue;
    for (const id of q.battlefield) if (obj(s, id).def.jewel) queueRule(s, q.id, obj(s, id), obj(s, id).def.name, 'jewel', 'that player draws three cards, gains control of it and untaps it', { ids: [id], seat: s.active });
  }
}

/** Attackers whose damage can be divided (510.1c): their controller chooses, the engine's division first. Returns whether anyone was asked. */
/** Ruxa: each blocked attacker with no abilities may assign its damage as though it weren't blocked, chosen just before it deals damage. */
function askThrough(s: GameState, first: boolean): boolean {
  const combat = s.combat as NonNullable<typeof s.combat>;
  let asked = false;
  for (const atk of combat.attackers) {
    const a = s.objects[atk.id];
    if (!a || !onBattlefield(s, a) || !dealsIn(s, a, first) || !combat.blocked.includes(atk.id) || !noAbilities(a)) continue;
    const power = creatureStats(s, a)[0];
    if (power <= 0 || !player(s, a.owner).battlefield.some((id) => obj(s, id).def.throughDamage && !obj(s, id).blank)) continue;
    const blockers = combat.blocks.filter((b) => b.attacker === atk.id && s.objects[b.blocker] && onBattlefield(s, obj(s, b.blocker))).map((b) => obj(s, b.blocker));
    // The engine kills a blocker it can kill, unless the damage ends the game for the defender.
    const kills = blockers.some((b) => lethalTo(s, b, a) <= power && creatureStats(s, b)[0] >= 2);
    askMay(s, a.owner, a.def.name, 'throughDamage', !kills || (atk.pw === undefined && player(s, atk.target).life <= power), { source: a.id });
    asked = true;
  }
  return asked;
}

function askSplits(s: GameState, first: boolean): boolean {
  const combat = s.combat as NonNullable<typeof s.combat>;
  let asked = false;
  for (const atk of combat.attackers) {
    const a = s.objects[atk.id];
    if (!a || !onBattlefield(s, a) || !dealsIn(s, a, first) || !combat.blocked.includes(atk.id) || combat.through?.includes(atk.id)) continue;
    const power = creatureStats(s, a)[0];
    const blockers = combat.blocks.filter((b) => b.attacker === atk.id && s.objects[b.blocker] && onBattlefield(s, obj(s, b.blocker))).map((b) => obj(s, b.blocker));
    const trample = hasKeyword(a, 'trample');
    if (power <= 0 || !blockers.length || (blockers.length === 1 && (!trample || power <= lethalTo(s, blockers[0] as GameObject, a)))) continue;
    const to = atk.pw ?? -(atk.target + 1);
    s.upToAsks.push({ player: a.owner, sourceName: a.def.name, what: 'divide', goal: 'combatDamage', source: a.id, candidates: [...blockers.map((b) => b.id), ...(trample ? [to] : [])], ...(trample ? { trampleTo: to } : {}), max: power, n: power, chosen: [] });
    asked = true;
  }
  return asked;
}

/** Damage from `src` that is lethal to a creature (702.2c, 704.5g). */
function lethalTo(s: GameState, c: GameObject, src: GameObject): number {
  const left = Math.max(0, creatureStats(s, c)[1] - c.damage);
  return left > 0 && hasKeyword(src, 'deathtouch') ? 1 : left;
}

/** One combat damage step: first strike and double strike, or the regular one. */
function dealCombatDamage(s: GameState, first: boolean): void {
  newEvent(s);
  const combat = s.combat as NonNullable<typeof s.combat>;
    const onceFired = new Set<string>();
    const onField = (id: number) => player(s, obj(s, id).owner).battlefield.includes(id);
    const hits: { target: number; n: number; source: GameObject }[] = [];
    const faces: { player: number; n: number; source: GameObject }[] = [];
    // Combat damage to an attacked planeswalker removes that much loyalty (no damage to its controller).
    const pwHits: { pw: number; n: number; source: GameObject }[] = [];

    for (const atk of combat.attackers) {
      if (!onField(atk.id)) continue;
      const a = obj(s, atk.id);
      if (!dealsIn(s, a, first)) continue;
      const power = creatureStats(s, a)[0];
      if (power <= 0) continue;
      const blockers = combat.blocks
        .filter((b) => b.attacker === atk.id && onField(b.blocker))
        .map((b) => obj(s, b.blocker));
      if (!combat.blocked.includes(atk.id) || combat.through?.includes(atk.id)) {
        if (atk.pw !== undefined) pwHits.push({ pw: atk.pw, n: power, source: a });
        else faces.push({ player: atk.target, n: power, source: a });
        continue;
      }
      const trample = hasKeyword(a, 'trample');
      const split = combat.split?.[a.id];
      if (split) {
        // Divided by its controller.
        for (const [to, n] of split) {
          if (blockers.some((b) => b.id === to)) hits.push({ target: to, n, source: a });
          else if (atk.pw !== undefined) pwHits.push({ pw: atk.pw, n, source: a });
          else faces.push({ player: atk.target, n, source: a });
        }
        continue;
      }
      let remaining = power;
      blockers.forEach((b, i) => {
        const lethal = lethalTo(s, b, a);
        const last = i === blockers.length - 1;
        const assign = last && !trample ? remaining : Math.min(remaining, lethal);
        if (assign > 0) hits.push({ target: b.id, n: assign, source: a });
        remaining -= assign;
      });
      if (trample && remaining > 0) {
        if (atk.pw !== undefined) pwHits.push({ pw: atk.pw, n: remaining, source: a });
        else faces.push({ player: atk.target, n: remaining, source: a });
      }
    }

    for (const b of combat.blocks) {
      if (!onField(b.blocker) || !onField(b.attacker)) continue;
      const blocker = obj(s, b.blocker);
      if (!dealsIn(s, blocker, first)) continue;
      const power = creatureStats(s, blocker)[0];
      if (power > 0) hits.push({ target: b.attacker, n: power, source: blocker });
    }

    const dealt = new Set<GameObject>();
    const sure = inForce(s, 'noPrevent');
    const fogged = (src: GameObject) => s.fogSubtype !== null && !subs(src).includes(s.fogSubtype);
    for (const h of hits) {
      const t = obj(s, h.target);
      if (!sure && (t.def.preventCombat || (combat.attackers.some((x) => x.id === t.id) && isArtifact(t.def) && player(s, t.owner).battlefield.some((id) => obj(s, id).def.shieldsArtifactAttackers && !obj(s, id).blank)) || fogged(h.source) || protectedFrom(t, h.source, s))) continue;
      const n = h.n * doubledDamage(s, h.source.id) + (h.source.owner !== t.owner ? thorOf(s, h.source.owner, h.source.id) : 0);
      const t2 = redirectOf(s, t.owner) ?? t;
      t2.hitBy = { turn: s.turn, ids: [...(t2.hitBy?.turn === s.turn ? t2.hitBy.ids : []), h.source.id] };
      if (markDamage(s, t2, n, h.source.id)) dealt.add(h.source);
    }
    for (const h of pwHits) {
      const pw = s.objects[h.pw];
      // A planeswalker that left the battlefield (or stopped being one) takes no damage; the attacker still attacked.
      if (!pw || !onBattlefield(s, pw) || pw.def.type !== 'planeswalker' || (!sure && (fogged(h.source) || pw.def.preventCombat || protectedFrom(pw, h.source, s)))) continue;
      h.n *= doubledDamage(s, h.source.id);
      if (!markDamage(s, pw, h.n, h.source.id)) continue;
      dealt.add(h.source);
      pw.hitBy = { turn: s.turn, ids: [...(pw.hitBy?.turn === s.turn ? pw.hitBy.ids : []), h.source.id] };
      log(s, `${pw.def.name} takes ${h.n} (loyalty ${pw.loyalty})`);
      // "Deals combat damage to a player or planeswalker" (Grateful Apparition, Hunter's Insight).
      if (h.source.drawDmgTurn === s.turn) queueRule(s, h.source.owner, h.source, h.source.def.name, 'draw', `draw ${h.n} card${h.n === 1 ? '' : 's'}`, { n: h.n });
      for (const id of player(s, h.source.owner).battlefield) for (const t of obj(s, id).def.triggers ?? []) if (t.on === 'combatDamage' && t.orWalker && (!t.self || id === h.source.id) && (!t.filter || matches(s, h.source, t.filter, obj(s, id)))) queueTrigger(s, obj(s, id), h.source.owner, t, undefined, h.source.id, h.n);
    }
    // The monarch as damage is dealt (dealing it can already pass the crown on): Tamiyo, Upriser Crowned.
    const crowned = s.players.find((q) => q.monarch)?.id;
    const hitters: number[] = [];
    const crownTo = new Set<number>();
    for (const f of faces) {
      if (player(s, f.player).sealed || (!sure && (fogged(f.source) || player(s, f.player).preventDamageTurn === s.turn || typeWarded(player(s, f.player), f.source)))) continue;
      const pl = player(s, f.player);
      f.n = damageAfter(s, pl, f.n, f.source.owner, f.source.id);
      const rd = redirectOf(s, pl.id);
      if (rd) {
        markDamage(s, rd, f.n, f.source.id);
        continue;
      }
      pl.life -= f.n;
      if (f.n > 0) pl.dmgTaken += f.n;
      if (f.n > 0) dealt.add(f.source);
      lifeLost(s, pl, f.n);
      if (f.n > 0) {
        const gc = player(s, f.source.owner);
        for (const q of s.players) if (q.grilka?.turn === s.turn && q.grilka.id === f.source.id) queueRule(s, gc.id, f.source, f.source.def.name, 'treasures', `create ${f.n} tapped Treasure token${f.n === 1 ? '' : 's'}`, { n: f.n });
        if (pl.vengeanceTurn === s.turn && onBattlefield(s, f.source)) queueRule(s, pl.id, f.source, 'Right of Vengeance', 'vengeance', `destroy ${f.source.def.name} and create a 2/1 Klingon Warrior with haste`, { ids: [f.source.id] });
      }
      // Estinien: opponents dealt combat damage by a Dragon (or Estinien itself) this turn.
      if (f.n > 0 && (subs(f.source).includes('Dragon') || f.source.def.triggers?.some((t) => t.effects.some((e) => e.k === 'estinien')))) {
        const ctl = player(s, f.source.owner);
        const ids = ctl.dragonHits?.turn === s.turn ? ctl.dragonHits.ids : [];
        if (!ids.includes(pl.id)) ctl.dragonHits = { turn: s.turn, ids: [...ids, pl.id] };
      }
      if (f.n > 0 && f.source.def.toxic && !f.source.blank) {
        pl.poison = (pl.poison ?? 0) + f.source.def.toxic;
        log(s, `P${pl.id} gets ${f.source.def.toxic} poison counter${f.source.def.toxic === 1 ? '' : 's'}`);
      }
      if (f.n > 0 && pl.id === crowned) hitters.push(f.source.id);
      if (f.source.isCommander) {
        pl.commanderDamage[f.source.id] = (pl.commanderDamage[f.source.id] ?? 0) + f.n;
      }
      if (hasKeyword(f.source, 'lifelink')) gainLife(s, f.source.owner, f.n);
      // The monarch's trigger: a creature that deals combat damage to them makes its controller the monarch (726.2).
      if (pl.id === crowned && f.n > 0 && !crownTo.has(f.source.owner)) {
        crownTo.add(f.source.owner);
        queueRule(s, pl.id, undefined, 'The monarch', 'crown', `P${f.source.owner} becomes the monarch`, { seat: f.source.owner });
      }
      if (f.n > 0) {
        if (!pl.damagedBy.includes(f.source.id)) pl.damagedBy.push(f.source.id);
        // Kang Dynasty: its goaded creatures draw its controller a card when they deal combat damage to a player.
        for (const q of s.players) if (!q.eliminated && q.dynasty && q.dynasty.until >= s.turn && q.dynasty.ids.includes(f.source.id)) queueRule(s, q.id, f.source, 'Kang Dynasty', 'draw', 'draw a card', { n: 1 });
        // Surge to Victory: a copy of each exiled card, which its caster may cast free.
        {
          const q = player(s, f.source.owner);
          for (const id of q.surges?.turn === s.turn ? q.surges.ids : []) if (s.objects[id] && player(s, obj(s, id).owner).exile.includes(id)) queueTrigger(s, obj(s, id), q.id, { on: 'combatDamage', effects: [{ k: 'castCopy' }] }, undefined, id);
        }
        // Puppet Master: goaded creatures dealing combat damage to one of your opponents.
        if (f.source.goaded) {
          for (const q of s.players) {
            if (q.eliminated || q.id === pl.id) continue;
            for (const id of q.battlefield) {
              const src = obj(s, id);
              (src.def.triggers ?? []).forEach((t, ti) => {
                if (t.on !== 'goadedDamage') return;
                const key = `${src.id}:${ti}:${pl.id}:goaded`;
                if (onceFired.has(key)) return;
                onceFired.add(key);
                queueTrigger(s, src, q.id, t, { t: 'player', id: pl.id });
              });
            }
          }
        }
        // Blitzball Stadium: a card for each kind of counter on it.
        // Hunter's Insight, Hunter's Prowess: draw that many cards.
        if (f.source.drawDmgTurn === s.turn) queueRule(s, f.source.owner, f.source, f.source.def.name, 'draw', `draw ${f.n} card${f.n === 1 ? '' : 's'}`, { n: f.n });
        if (f.source.loveTurn === s.turn) queueRule(s, f.source.owner, f.source, f.source.def.name, 'counters', 'put a +1/+1 counter on it', { ids: [f.source.id], n: 1 });
        // Human Torch: that much damage to each other opponent too.
        if (f.source.torchTurn === s.turn && pl.id !== f.source.owner) queueRule(s, f.source.owner, f.source, f.source.def.name, 'burnOthers', `${f.n} damage to each other opponent`, { n: f.n, seat: pl.id });
        // Vibranium Strike Gauntlets: the equipped creature draws a card.
        for (const q of s.players) for (const id of q.battlefield) if (obj(s, id).attachedTo === f.source.id && obj(s, id).def.grants?.drawOnHit) queueRule(s, f.source.owner, obj(s, id), obj(s, id).def.name, 'draw', 'draw a card', { n: 1 });
        if (f.source.goalTurn === s.turn) {
          const kinds = (['plus', 'stun', 'shield', 'cell', 'loyalty', 'lore', 'charge'] as CounterKind[]).filter((k) => countKind(f.source, k) > 0).length + (f.source.counterKeywords?.length ?? 0) + (f.source.vowFor !== undefined ? 1 : 0);
          if (kinds) queueRule(s, f.source.owner, f.source, 'Blitzball Stadium', 'draw', `draw ${kinds} card${kinds === 1 ? '' : 's'}`, { n: kinds });
        }
        for (const q of s.players) {
          if (q.eliminated) continue;
          for (const id of q.battlefield) {
            const src = obj(s, id);
            (src.def.triggers ?? []).forEach((t, ti) => {
              if (t.on !== 'combatDamage') return;
              if (q.id !== f.source.owner) return;
              if (t.self && src.id !== f.source.id) return;
              if (t.equippedHost && src.attachedTo !== f.source.id) return;
              if (t.filter && !matches(s, f.source, t.filter, src)) return;
              if (t.once) {
                const key = `${src.id}:${ti}:${pl.id}`;
                if (onceFired.has(key)) {
                  if (t.collect) for (const pt of s.pending) if (pt.source === src.id && pt.ability.effects === t.effects && pt.preTarget?.t === 'player' && pt.preTarget.id === pl.id) pt.cards = [...(pt.cards ?? []), f.source.id];
                  if (t.sumDamage) {
                    const pend = s.pending.find((pt) => pt.source === src.id && pt.ability.effects === t.effects && pt.preTarget?.t === 'player' && pt.preTarget.id === pl.id);
                    if (pend) pend.x = (pend.x ?? 0) + f.n;
                  }
                  return;
                }
                onceFired.add(key);
              }
              if (t.mvUpToDamage) queueTrigger(s, src, q.id, { ...t, targetFilter: { ...t.targetFilter, maxMv: f.n } }, undefined, f.source.id, f.n);
              else if (t.targetOfDamaged) queueTrigger(s, src, q.id, { ...t, targetFilter: { ...t.targetFilter, controller: pl.id } }, undefined, f.source.id, f.n);
              // A trigger with its own target (a card in a graveyard, a creature) chooses it; otherwise it is about the damaged player.
              else queueTrigger(s, src, q.id, t, t.target && t.target !== 'player' && t.target !== 'opponent' ? undefined : { t: 'player', id: pl.id }, f.source.id, f.n, undefined, t.collect ? [f.source.id] : undefined);
            });
          }
        }
      }
      log(s, `P${pl.id} takes ${f.n} (life ${pl.life})`);
    }
    // Living Lore: once, however many things it dealt combat damage to at the same time.
    for (const c of dealt) for (const t of c.def.triggers ?? []) if (t.on === 'dealsCombat') queueTrigger(s, c, c.owner, t);
    if (crowned !== undefined && hitters.length) {
      for (const id of player(s, crowned).battlefield) for (const t of obj(s, id).def.triggers ?? []) if (t.on === 'monarchHit') queueTrigger(s, obj(s, id), crowned, t, undefined, undefined, undefined, undefined, [...new Set(hitters)]);
    }
  combat.split = undefined;
  combat.through = undefined;
}

// ---------------------------------------------------------------------------
// State-based actions, elimination, and settling
// ---------------------------------------------------------------------------

function eliminate(s: GameState, p: Player): void {
  // Phased-out permanents leave with their owner or controller.
  phaseIn(s, p);
  for (const q of s.players) {
    const mine = (q.phased ?? []).filter((id) => obj(s, id).owner === p.id || obj(s, id).realOwner === p.id);
    if (!mine.length) continue;
    const rest = (q.phased ?? []).filter((id) => !mine.includes(id));
    q.phased = rest.length ? rest : undefined;
    for (const id of mine) {
      obj(s, id).phasedUntil = undefined;
      player(s, obj(s, id).owner).battlefield.push(id);
    }
  }
  // Permanents the player owns but someone else controls leave the game too.
  for (const q of s.players) {
    if (q.id === p.id) continue;
    for (const id of [...q.battlefield]) {
      const o = obj(s, id);
      if (o.realOwner !== p.id) continue;
      removeFrom(q.battlefield, id);
      o.owner = p.id;
      o.realOwner = o.ctrlHeldBy = undefined;
      p.battlefield.push(id);
    }
  }
  for (const zone of ['library', 'hand', 'battlefield', 'graveyard', 'command'] as const) {
    for (const id of p[zone]) {
      const o = obj(s, id);
      if (zone === 'battlefield' && o.realOwner !== undefined && !player(s, o.realOwner).eliminated) {
        // Control effects end: the permanent goes back to its owner.
        o.owner = o.realOwner;
        o.realOwner = o.ctrlHeldBy = undefined;
        o.summoningSick = true;
        player(s, o.owner).battlefield.push(id);
        continue;
      }
      if (o.isToken) delete s.objects[id];
      else {
        o.tapped = false;
        o.damage = 0;
        o.summoningSick = false;
        o.counters = 0;
        o.loyalty = 0;
        o.attachedTo = undefined;
        if (o.baseDef) {
          o.def = o.baseDef;
          o.baseDef = undefined;
        }
        p.exile.push(id);
      }
    }
    p[zone] = [];
  }
  // Spells and abilities the player controlled leave the stack.
  s.stack = s.stack.filter((i) => {
    if (i.controller !== p.id) return true;
    // Another player's card this player was casting is exiled too, among its owner's cards (800.4a).
    if (i.kind === 'spell') player(s, obj(s, i.objectId as number).owner).exile.push(i.objectId as number);
    return false;
  });
  s.pending = s.pending.filter((t) => t.controller !== p.id);
  if (!p.eliminated) log(s, `P${p.id} is eliminated`);
  p.eliminated = true;
  // The monarch left: the active player becomes the monarch, or the next player in turn order (726.4).
  if (p.monarch) {
    p.monarch = false;
    const heir = player(s, s.active).eliminated ? nextAlive(s, s.active) : s.active;
    if (!player(s, heir).eliminated) {
      setMonarch(s, heir);
      log(s, `P${heir} becomes the monarch`);
    }
  }
}

/** Re-derive what attached Auras and Equipment give to their creatures. */
function recomputeGrants(s: GameState): void {
  // Darksteel Mutation: the creature is only an Insect artifact creature while the Aura is on it.
  for (const p of s.players) {
    for (const id of p.battlefield) {
      const o = obj(s, id);
      const aura = o.mutated ? s.objects[o.mutated.aura] : undefined;
      // For good (Vraska, Betrayal's Sting).
      if (!o.mutated || o.mutated.aura < 0 || (aura && aura.attachedTo === id && onBattlefield(s, aura))) continue;
      o.def = o.mutated.def;
      o.baseDef = o.mutated.base;
      o.mutated = undefined;
    }
  }
  for (const p of s.players) {
    for (const id of p.battlefield) {
      const a = obj(s, id);
      const pt = a.def.grants?.mutate;
      const made = a.def.grants?.remake;
      const onto = made && a.attachedTo !== undefined ? s.objects[a.attachedTo] : undefined;
      if (made && onto && !onto.mutated && onBattlefield(s, onto)) {
        // Kenrith's Transformation, Eye of Nidhogg: one colour and one creature type, in place of its own (205.1a, 205.1b).
        const was = onto.def;
        const kept = made.creature ? [] : printedSubtypes(was).filter((t) => !CREATURE_TYPES.includes(t));
        const types = made.creature ? `${was.legendary ? 'Legendary ' : ''}Creature` : (was.typeLine ?? 'Creature').split('—')[0]!.trim();
        onto.mutated = { aura: id, def: was, ...(onto.baseDef ? { base: onto.baseDef } : {}) };
        onto.baseDef ??= was;
        onto.def = { ...was, colors: [made.color], typeLine: `${types} — ${[made.subtype, ...kept].join(' ')}`, keywords: (was.keywords ?? []).filter((k) => k !== 'changeling'), ...(made.creature ? { type: 'creature' as const, vehicle: undefined, station: undefined } : {}) };
      }
      const cell = a.def.grants?.imprison && a.attachedTo !== undefined ? s.objects[a.attachedTo] : undefined;
      if (cell && !cell.mutated && onBattlefield(s, cell)) {
        // Imprisoned in the Moon: a colorless land with one ability; a land keeps its land types.
        const was = cell.def;
        const kept = was.type === 'land' ? printedSubtypes(was) : [];
        cell.mutated = { aura: id, def: was, ...(cell.baseDef ? { base: cell.baseDef } : {}) };
        cell.baseDef ??= was;
        cell.animated = undefined;
        cell.def = { id: was.id, name: was.name, type: 'land', typeLine: `${was.legendary ? 'Legendary ' : ''}${was.basic ? 'Basic ' : ''}Land${kept.length ? ` — ${kept.join(' ')}` : ''}`, cost: was.cost, power: 0, toughness: 0, colors: [], mana: { colors: [], amount: 1 }, text: `${a.def.name}: a colorless land with "{T}: Add {C}" and no other abilities.`, ...(was.legendary ? { legendary: true } : {}), ...(was.basic ? { basic: true } : {}), ...(was.identity ? { identity: was.identity } : {}), ...(was.landTypes ? { landTypes: was.landTypes } : {}) };
      }
      const host = pt && a.attachedTo !== undefined ? s.objects[a.attachedTo] : undefined;
      if (!pt || !host || host.mutated || !onBattlefield(s, host)) continue;
      const was = host.def;
      host.mutated = { aura: id, def: was, ...(host.baseDef ? { base: host.baseDef } : {}) };
      host.baseDef ??= was;
      host.def = { id: was.id, name: was.name, type: 'creature', typeLine: `${was.legendary ? 'Legendary ' : ''}Artifact Creature — Insect`, cost: was.cost, power: pt[0], toughness: pt[1], colors: colorsOf(was), keywords: ['indestructible'], text: `Darksteel Mutation: indestructible, and no other abilities.`, ...(was.legendary ? { legendary: true } : {}), ...(was.identity ? { identity: was.identity } : {}), ...('scryfallId' in was ? { scryfallId: was.scryfallId } : {}) } as CardDef;
    }
  }
  // Timestamps (613.7): when each Aura or Equipment was attached to what it is on now.
  let losers = false;
  for (const p of s.players) {
    for (const id of p.battlefield) {
      const a = obj(s, id);
      if (a.attachedTo === a.attachSeen) {
        if (a.lostSeen) losers = true;
        continue;
      }
      a.attachSeen = a.attachedTo;
      a.attachAt = s.nextItemId++;
      a.lostSeen = undefined;
      const host = a.attachedTo !== undefined ? s.objects[a.attachedTo] : undefined;
      if (!host || !a.def.grants?.loseKeywords) continue;
      a.lostSeen = Object.fromEntries(a.def.grants.loseKeywords.map((k) => [k, host.tempKeywords.filter((x) => x === k).length]));
      losers = true;
    }
  }
  /** Keywords granted while something on the battlefield takes keywords away: [creature, keyword, timestamp]. */
  const gains: [number, Keyword, number][] = [];
  const bases = new Map<number, { pt: [number, number]; at: number }>();
  /** "Base power and toughness N/M": the latest one counts (613.7). */
  const setBase = (cid: number, pt: [number, number], at: number) => {
    if (at >= (bases.get(cid)?.at ?? -1)) bases.set(cid, { pt, at });
  };
  const dynamic = new Map<number, [number, number]>();
  for (const p of s.players) {
    for (const id of p.battlefield) {
      const o = obj(s, id);
      o.blank = false;
      if (o.baseP !== undefined) o.baseP = undefined;
      if (o.grantP || o.grantT || o.grantKw || o.noAttack || o.noBlock || o.grantTypes || o.lostKw || o.grantMinBlock || o.grantMana) {
        o.grantP = o.grantT = 0;
        o.grantKw = undefined;
        o.grantTypes = undefined;
        o.noAttack = o.noBlock = false;
        o.lostKw = undefined;
        o.grantMinBlock = undefined;
        o.grantMana = undefined;
      }
      // Opportunistic Dragon: a held permanent has no abilities and can't attack or block.
      if (o.heldMute) {
        o.blank = true;
        o.noAttack = o.noBlock = true;
      }
    }
  }
  for (const p of s.players) {
    for (const id of p.battlefield) {
      const a = obj(s, id);
      const blank = a.def.grants?.blank;
      if (blank && a.attachedTo !== undefined && s.objects[a.attachedTo]) {
        (s.objects[a.attachedTo] as GameObject).blank = true;
        setBase(a.attachedTo, blank, a.attachAt ?? 0);
      }
      if (a.def.grants?.loseAll && a.attachedTo !== undefined && s.objects[a.attachedTo]) (s.objects[a.attachedTo] as GameObject).blank = true;
    }
  }
  for (const p of s.players) {
    for (const id of p.battlefield) {
      const a = obj(s, id);
      if (a.blank) continue;
      for (const an of a.def.anthem ? [a.def.anthem, ...(a.def.anthems ?? [])] : (a.def.anthems ?? [])) {
        if (an.cond?.commander && !controlsCommander(s, p.id)) continue;
        if (an.cond?.artifacts !== undefined && p.battlefield.filter((x) => isArtifact(obj(s, x).def)).length < an.cond.artifacts) continue;
        if (an.cond?.life !== undefined && p.life < an.cond.life) continue;
        if (an.cond?.corrupted && !s.players.some((q) => q.id !== p.id && !q.eliminated && (q.poison ?? 0) >= 3)) continue;
        if (an.cond?.untapped && a.tapped) continue;
        if (an.cond?.lifeOver !== undefined && p.life < s.startingLife + an.cond.lifeOver) continue;
        if (an.cond?.yourTurn && s.active !== p.id) continue;
        if (an.cond?.charge !== undefined && (a.charge ?? 0) < an.cond.charge) continue;
        if (an.cond?.plusCounters !== undefined && a.counters < an.cond.plusCounters) continue;
        // What has no abilities is known only once every ability has been given out (Ruxa).
        if (an.filter?.noAbilities) continue;
        for (const q of an.self ? [] : an.all ? s.players : [p]) {
          for (const cid of q.battlefield) {
            const c = obj(s, cid);
            if (!isCreature(c) || (an.other && cid === id) || !matches(s, c, an.filter, a)) continue;
            const per = an.perCounter ? (a.charge ?? 0) : an.perCommanderCast ? commanderCasts(s, p) : 1;
            c.grantP = (c.grantP ?? 0) + an.power * per;
            c.grantT = (c.grantT ?? 0) + an.toughness * per;
            if (an.setPT) setBase(cid, an.setPT, a.stamp ?? 0);
            if (an.addSubtype) c.grantTypes = [...(c.grantTypes ?? []), an.addSubtype];
            if (losers && an.keywords) for (const k of an.keywords) gains.push([cid, k, a.stamp ?? 0]);
            if (an.keywords) c.grantKw = [...(c.grantKw ?? []), ...an.keywords];
          }
        }
        if (an.itself && !isCreature(a) && an.keywords) a.grantKw = [...(a.grantKw ?? []), ...an.keywords];
        if (an.self) {
          const per = an.perCount ? countOf(s, p.id, an.perCount) : 1;
          a.grantP = (a.grantP ?? 0) + an.power * per;
          a.grantT = (a.grantT ?? 0) + an.toughness * per;
          if (an.keywords) a.grantKw = [...(a.grantKw ?? []), ...an.keywords];
        }
      }
      // Shalai: planeswalkers you control have hexproof (a planeswalker that is a creature has it from the line about creatures).
      if (a.def.walkersHexproof) for (const wid of p.battlefield) if (obj(s, wid).def.type === 'planeswalker') obj(s, wid).grantKw = [...(obj(s, wid).grantKw ?? []), 'hexproof'];
      if (a.def.dynamicPT) {
        const n = countOf(s, p.id, a.def.dynamicPT);
        a.grantP = (a.grantP ?? 0) + n;
        a.grantT = (a.grantT ?? 0) + n;
        dynamic.set(id, [n, n]);
      }
      if (a.def.entersExile) {
        const n = (a.linked ?? []).reduce((v, x) => v + (s.objects[x] && player(s, obj(s, x).owner).exile.includes(x) ? manaValue(obj(s, x).def.cost) : 0), 0);
        a.grantP = (a.grantP ?? 0) + n;
        a.grantT = (a.grantT ?? 0) + n;
        dynamic.set(id, [n, n]);
      }
      if (a.def.dynamicPower) {
        const n = countOf(s, p.id, a.def.dynamicPower);
        a.grantP = (a.grantP ?? 0) + n;
        dynamic.set(id, [n, 0]);
      }
      // Thancred Waters: the guarded legendary permanent is indestructible while you control both.
      if (a.guarding !== undefined) {
        const gd = s.objects[a.guarding];
        if (gd && p.battlefield.includes(gd.id)) gd.grantKw = [...(gd.grantKw ?? []), 'indestructible'];
      }
      if (a.def.keywordsAt && a.counters >= a.def.keywordsAt.counters) a.grantKw = [...(a.grantKw ?? []), ...a.def.keywordsAt.keywords];
      if (a.def.keywordsIf && p.noncreatureCast?.turn === s.turn && p.noncreatureCast.n >= a.def.keywordsIf.noncreatureSpells) a.grantKw = [...(a.grantKw ?? []), ...a.def.keywordsIf.keywords];
      const g = a.def.grants;
      if (a.attachedTo === undefined || !g) continue;
      const host = s.objects[a.attachedTo];
      if (!host) continue;
      if (g.perOwnCounter && (a.charge ?? 0) > 0) {
        host.grantP = (host.grantP ?? 0) + (a.charge ?? 0) * g.perOwnCounter[0];
        host.grantT = (host.grantT ?? 0) + (a.charge ?? 0) * g.perOwnCounter[1];
      }
      if (g.otherCommanders) {
        const oc = g.otherCommanders;
        for (const cid of p.battlefield) {
          const c = obj(s, cid);
          if (cid === host.id || !c.isCommander || !isCreature(c)) continue;
          c.grantP = (c.grantP ?? 0) + oc.power;
          c.grantT = (c.grantT ?? 0) + oc.toughness;
          if (oc.keywords) c.grantKw = [...(c.grantKw ?? []), ...oc.keywords];
        }
      }
      if (g.loseAll) host.noAttack = host.noBlock = true;
      if (g.goad && host.owner !== p.id && (host.goaded?.by !== p.id || host.goaded.until <= s.turn + 1)) host.goaded = { by: p.id, until: s.turn + s.players.length };
      if (g.perCount) {
        const n = countOf(s, p.id, g.perCount.count);
        host.grantP = (host.grantP ?? 0) + n * g.perCount.power;
        host.grantT = (host.grantT ?? 0) + n * g.perCount.toughness;
      }
      host.grantP = (host.grantP ?? 0) + (g.power ?? 0);
      host.grantT = (host.grantT ?? 0) + (g.toughness ?? 0);
      if (losers && g.keywords) for (const k of g.keywords) gains.push([host.id, k, a.attachAt ?? 0]);
      if (g.keywords) host.grantKw = [...(host.grantKw ?? []), ...g.keywords];
      if (g.addSubtype) host.grantTypes = [...(host.grantTypes ?? []), g.addSubtype];
      if (g.cantAttack) host.noAttack = true;
      if (g.cantBlock) host.noBlock = true;
      if (g.legendaryKeywords && host.def.legendary) host.grantKw = [...(host.grantKw ?? []), ...g.legendaryKeywords];
      if (g.basePT) setBase(host.id, g.basePT, a.attachAt ?? 0);
      if (g.minBlockerPower) host.grantMinBlock = Math.max(host.grantMinBlock ?? 0, g.minBlockerPower);
      if (g.mana) host.grantMana = g.mana;
    }
  }
  for (const p of s.players) for (const id of p.battlefield) {
    const a = obj(s, id);
    if (!a.blank && a.def.anthems) for (const an of a.def.anthems) if (an.filter?.noAbilities) for (const cid of p.battlefield) {
      const c = obj(s, cid);
      if (!isCreature(c) || !matches(s, c, an.filter, a)) continue;
      c.grantP = (c.grantP ?? 0) + an.power;
      c.grantT = (c.grantT ?? 0) + an.toughness;
    }
  }
  // "Loses flying": unless something gave it flying later (613.7).
  if (losers) for (const p of s.players) for (const id of p.battlefield) {
    const a = obj(s, id);
    const host = a.attachedTo !== undefined ? s.objects[a.attachedTo] : undefined;
    if (!host || !a.lostSeen || a.blank) continue;
    const seen: Record<string, number> = {};
    for (const k of a.def.grants?.loseKeywords ?? []) {
      const n = host.tempKeywords.filter((x) => x === k).length;
      seen[k] = Math.min(n, a.lostSeen[k] ?? 0);
      if (n > (seen[k] as number) || gains.some(([cid, kw, at]) => cid === host.id && kw === k && at > (a.attachAt ?? 0))) continue;
      host.lostKw = [...(host.lostKw ?? []), k];
    }
    a.lostSeen = seen;
  }
  // "Base power and toughness become N/M" replaces the printed values and a */* creature's own count (613.4b); the latest one counts.
  for (const cid of dynamic.keys()) if (obj(s, cid).tmpBase && !bases.has(cid)) bases.set(cid, { pt: obj(s, cid).tmpBase as [number, number], at: -1 });
  for (const [cid, [n]] of dynamic) if (!bases.has(cid) && !/\bgets \+/.test(obj(s, cid).def.text ?? '')) obj(s, cid).baseP = obj(s, cid).def.power + n;
  for (const [cid, b] of bases) {
    const c = obj(s, cid);
    const now = c.tmpBase ?? [c.def.power, c.fixedT ?? c.def.toughness];
    const want = c.tmpBase && (c.tmpBaseAt ?? 0) > b.at ? c.tmpBase : c.fixedT !== undefined && (c.fixedAt ?? 0) > b.at ? [b.pt[0], c.fixedT] as [number, number] : b.pt;
    // "Gets +1/+1 for each ..." is no characteristic of its own and stays (Wight of Precinct Six).
    const [dp, dt] = /\bgets \+/.test(c.def.text ?? '') ? [0, 0] : (dynamic.get(cid) ?? [0, 0]);
    c.grantP = (c.grantP ?? 0) + want[0] - now[0] - dp;
    c.baseP = want[0];
    c.grantT = (c.grantT ?? 0) + want[1] - now[1] - dt;
  }
  for (const p of s.players) {
    // Elspeth's emblem.
    for (const em of p.emblems ?? []) {
      if (em !== 'elspeth') continue;
      for (const id of p.battlefield) {
        const c = obj(s, id);
        if (!isCreature(c)) continue;
        c.grantP = (c.grantP ?? 0) + 2;
        c.grantT = (c.grantT ?? 0) + 2;
        c.grantKw = [...(c.grantKw ?? []), 'flying'];
      }
    }
    // Serra's Emissary: the chosen card types.
    const wards = p.battlefield.flatMap((id) => (obj(s, id).def.typeWard && !obj(s, id).blank && obj(s, id).chosen ? [obj(s, id).chosen as string] : []));
    if (wards.length || p.typeWards) p.typeWards = wards.length ? wards : undefined;
  }
  // Kulrath Knight: any kind of counter counts.
  for (const p of s.players) {
    if (p.eliminated || !p.battlefield.some((id) => obj(s, id).def.counterLock && !obj(s, id).blank)) continue;
    for (const c of battlefieldCreatures(s)) if (c.owner !== p.id && hasAnyCounter(c)) c.noAttack = c.noBlock = true;
  }
  // Anger: from the graveyard, with a Mountain, your creatures have haste.
  for (const p of s.players) {
    if (!p.graveyard.some((id) => obj(s, id).def.gyHaste) || !p.battlefield.some((id) => subs(obj(s, id)).includes('Mountain'))) continue;
    for (const id of p.battlefield) {
      const c = obj(s, id);
      if (isCreature(c)) c.grantKw = [...(c.grantKw ?? []), 'haste'];
    }
  }
}

/**
 * The legend rule: a player who controls two or more legendary permanents with the same name chooses one to keep;
 * the others are put into their owner's graveyard (not sacrificed). The choice is an up-to ask of exactly one card.
 */
function legendRule(s: GameState): void {
  for (const p of s.players) {
    if (p.eliminated || s.upToAsks.some((a) => a.what === 'legend' && a.player === p.id)) continue;
    const byName = new Map<string, number[]>();
    for (const id of p.battlefield) {
      const o = obj(s, id);
      if (!o.def.legendary || o.copyPending || o.phasedUntil !== undefined) continue;
      if (legendExempt(s, p, o)) continue;
      byName.set(o.def.name, [...(byName.get(o.def.name) ?? []), id]);
    }
    for (const [name, ids] of byName) {
      if (ids.length < 2) continue;
      // The engine's pick: the one that is ready to act and carries the most, then the oldest.
      const score = (o: GameObject) => (o.summoningSick ? 0 : 4) + (o.tapped ? 0 : 2) + o.counters + (o.charge ?? 0) + o.loyalty + p.battlefield.filter((x) => obj(s, x).attachedTo === o.id).length * 3;
      const sorted = [...ids].sort((a, b) => score(obj(s, b)) - score(obj(s, a)) || a - b);
      s.upToAsks.push({ player: p.id, sourceName: name, what: 'legend', best: sorted.slice(0, 1), candidates: sorted, max: 1, n: 1, chosen: [] });
      break; // one name at a time; the next is asked once this one is settled
    }
  }
}

function sba(s: GameState): boolean {
  newEvent(s);
  syncMutagens(s);
  // The Warring Triad: a creature only with eight or more cards in its controller's graveyard.
  for (const p of s.players) {
    // Mana from an earlier step: what stays (Leyline Tyrant, Omnath) is settled now, and the rest is gone for good.
    if (p.pool && !(p.pool.turn === s.turn && (p.pool.step === s.step || p.pool.allTurn))) {
      const mana = poolOf(s, p);
      const tagged = poolTagged(s, p);
      p.pool = undefined;
      if (Object.keys(mana).length || tagged.length) setPool(s, p, mana, false, tagged);
    }
    for (const id of p.battlefield) {
      const o = obj(s, id);
      // Impending: a creature once the last time counter is gone.
      if (o.dormant && o.def.altCost?.impending && !(o.charge ?? 0)) o.dormant = undefined;
      if (o.def.creatureIfGy === undefined) continue;
      const dormant = p.graveyard.length < o.def.creatureIfGy;
      if (!!o.dormant !== dormant) o.dormant = dormant || undefined;
    }
  }
  // Neither day nor night until a permanent with daybound is there (731.1).
  if (!s.dayNight && s.players.some((p) => p.battlefield.some((id) => obj(s, id).def.daybound))) setDayNight(s, 'day');
  let any = false;
  for (let guard = 0; guard < 50; guard++) {
    let changed = false;
    // A Saga is sacrificed once its last chapter has finished.
    for (const p of s.players) {
      for (const id of [...p.battlefield]) {
        const o = obj(s, id);
        if (!o.def.saga || loreOf(o) < o.def.saga.length) continue;
        if (s.stack.some((i) => i.source === id) || s.pending.some((i) => i.source === id)) continue;
        move(s, id, 'battlefield', 'graveyard');
        changed = true;
      }
    }
    // Auras fall off (and die) or Equipment unattaches when its creature is gone; planeswalkers at 0 loyalty die.
    for (const p of s.players) {
      for (const id of [...p.battlefield]) {
        const o = obj(s, id);
        // An Aura attached to nothing (704.5m), unless its host is being chosen right now.
        if ((o.def.attach || o.def.enchantOpponent) && o.attachedTo === undefined && (o.enchantedPlayer === undefined || player(s, o.enchantedPlayer).eliminated) && !o.copyPending && !s.upToAsks.some((a) => a.source === id)) {
          move(s, id, 'battlefield', 'graveyard');
          changed = true;
          continue;
        }
        if (o.attachedTo !== undefined) {
          const host = s.objects[o.attachedTo];
          // What is a creature right now: an animated artifact or a crewed Vehicle counts, and loses its Equipment when that ends.
          // Protection: an Aura or Equipment of the protected colour can't stay attached.
          const ok = attachedRight(s, o);
          if (!ok) {
            if (o.def.attach) {
              const died = !host || player(s, host.owner).graveyard.includes(host.id);
              move(s, id, 'battlefield', o.def.returnOnDeath && died ? 'hand' : 'graveyard');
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
        const ce = o.def.counterExile;
        if (ce && (o.charge ?? 0) >= ce.at) {
          move(s, id, 'battlefield', 'exile');
          gainLife(s, p.id, ce.gain);
          changed = true;
        }
      }
    }
    recomputeGrants(s);
    // A creature that Imprisoned in the Moon has just made a land loses its other Auras and its Equipment (704.3: check again).
    if (s.players.some((p) => p.battlefield.some((id) => obj(s, id).attachedTo !== undefined && !attachedRight(s, obj(s, id))))) changed = true;
    // Every creature that dies now dies at the same time, and they all see each other die (704.3).
    const dying: GameObject[] = [];
    for (const p of s.players) {
      for (const id of [...p.battlefield]) {
        const o = obj(s, id);
        if (!isCreature(o)) continue;
        if (o.damage !== o.damageSeen) {
          if (o.damage > o.damageSeen && o.def.triggers) {
            for (const tr of o.def.triggers) if (tr.on === 'dealtDamage') queueTrigger(s, o, p.id, tr, undefined, undefined, o.damage - o.damageSeen);
          }
          o.damageSeen = o.damage;
        }
        const t = creatureStats(s, o)[1];
        if (o.copyPending) continue;
        if (t <= 0 || (!hasKeyword(o, 'indestructible') && (o.damage >= t || o.withered || (o.deathtouched && o.damage > 0)))) {
          dying.push(o);
          changed = true;
        }
      }
    }
    if (dying.length) destroyCreatures(s, dying);
    // +1/+1 and -1/-1 counters come off in pairs (704.5q); what dies at the same time had them all.
    for (const p of s.players) for (const id of p.battlefield) {
      const o = obj(s, id);
      if (o.withered) o.withered = undefined;
      const n = o.def.saga && !isCreature(o) ? 0 : Math.min(o.counters, o.minus ?? 0);
      if (n <= 0) continue;
      o.counters -= n;
      o.minus = (o.minus as number) - n || undefined;
    }
    for (const p of s.players) {
      if (p.eliminated) {
        // A card returned to a player who has already lost (a delayed "return it" effect): it leaves the game too.
        if (p.library.length + p.hand.length + p.battlefield.length + p.graveyard.length + p.command.length > 0) {
          eliminate(s, p);
          changed = true;
        }
        continue;
      }
      const cmdLethal = Object.values(p.commanderDamage).some((d) => d >= COMMANDER_LETHAL);
      if (p.battlefield.some((id) => obj(s, id).def.cantLose)) {
        p.drewFromEmpty = false;
        continue;
      }
      if (p.life <= 0 || p.drewFromEmpty || cmdLethal || (p.poison ?? 0) >= 10) {
        eliminate(s, p);
        changed = true;
      }
    }
    if (!changed) break;
    any = true;
  }
  const asks = s.upToAsks.length;
  legendRule(s);
  // 903.9: the owner of a commander that just went to a graveyard, exile, a hand or a library may put it into the command zone.
  for (const { id, zone } of s.cmdMoved ?? []) {
    const o = s.objects[id];
    const q = o && player(s, o.owner);
    if (o && q && !q.eliminated && q[zone].includes(id)) askMay(s, q.id, o.def.name, 'commandZone', true, { source: id, zone });
  }
  s.cmdMoved = undefined;
  if (s.upToAsks.length > asks) any = true;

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
    s.combat.pendingDefenders = s.combat.attackers.length ? s.combat.pendingDefenders.filter(alive) : [];
  }

  const living = s.players.filter((p) => !p.eliminated);
  if (living.length <= 1 && s.status === 'playing') {
    s.status = living.length === 1 ? 'won' : 'draw';
    s.winner = living.length === 1 ? (living[0] as Player).id : null;
  }
  // Vigor: "when ~ is put into a graveyard from anywhere" triggers in the graveyard, however it got there.
  for (const q of s.players) {
    if (q.eliminated) continue;
    for (const id of q.graveyard) {
      const c = obj(s, id);
      if (!c.def.graveyardTuck || c.tuckDue) continue;
      c.tuckDue = true;
      s.pending.push({ source: id, sourceName: c.def.name, controller: q.id, ability: { effects: [{ k: 'tuckSelf' }] } });
    }
  }
  return any;
}

/** Two or more different triggers of one player at the same time: they choose the order (603.3b). Returns whether someone still has to. */
function askTriggerOrder(s: GameState): boolean {
  let waiting = false;
  for (const p of s.players) {
    if (p.eliminated) continue;
    if (s.upToAsks.some((a) => a.goal === 'triggerOrder' && a.player === p.id)) {
      waiting = true;
      continue;
    }
    // A trigger without a legal target is removed, so it needs no place in the order.
    const mine = s.pending.filter((t) => t.controller === p.id && (!t.ability.target || !!t.preTarget || t.ability.restOnDecline !== undefined || enumTargets(s, t.ability.target, p.id, t.source, true, t.ability.targetFilter).length > 0));
    if (mine.length < 2 || mine.every((t) => t.ord !== undefined)) continue;
    if (new Set(mine.map((t) => `${t.sourceName}|${JSON.stringify(t.ability.effects)}`)).size < 2) continue;
    // Last on the stack resolves first: the engine's order, first to resolve listed first.
    // What copies the other abilities (Ulalek) is worth most while they are still there.
    const copies = (t: PendingTrigger) => Number(t.ability.effects.some((e) => e.k === 'copyAllMine'));
    const order = [...mine].reverse().sort((a, b) => copies(b) - copies(a));
    for (const t of order) {
      t.key ??= s.nextItemId++;
      t.ord = undefined;
    }
    orderAsk(s, p.id, order, 0);
    waiting = true;
  }
  return waiting;
}

/** Ask which of these triggers (in the order they would resolve) resolves next; `done` of them are placed already. */
function orderAsk(s: GameState, who: number, order: PendingTrigger[], done: number): void {
  const kinds = triggerKinds(order);
  // Two abilities of one permanent are told apart by a number.
  const labels = kinds.map((g) => {
    const name = (g[0] as PendingTrigger).sourceName;
    const same = kinds.filter((h) => (h[0] as PendingTrigger).sourceName === name);
    return same.length > 1 ? `${name} (${same.indexOf(g) + 1})` : name;
  });
  const of = (t: PendingTrigger) => labels[kinds.findIndex((g) => g.includes(t))] as string;
  for (const t of order) t.label = of(t);
  const names = order.length === 2 ? [`${labels[0]}, then ${labels[1]}`, `${labels[1]}, then ${labels[0]}`] : [`Keep this order: ${order.map(of).join(', ')}`, ...labels.map((x) => `${done ? 'Next' : 'First'}: ${x}`)];
  s.upToAsks.push({ player: who, sourceName: 'Your triggers', what: 'name', goal: 'triggerOrder', names, candidates: [], best: [0], max: 1, n: done, chosen: [], keys: order.map((t) => t.key as number) });
}

/** The triggers grouped by ability: the order of identical ones doesn't matter. */
function triggerKinds(order: PendingTrigger[]): PendingTrigger[][] {
  const by = new Map<string, PendingTrigger[]>();
  for (const t of order) {
    const k = `${t.sourceName}|${JSON.stringify(t.ability.effects)}`;
    by.set(k, [...(by.get(k) ?? []), t]);
  }
  return [...by.values()];
}

/** The player's answer to `orderAsk`: option `x`. */
function placeTriggers(s: GameState, a: PendingUpTo, x: number): void {
  let order = (a.keys ?? []).map((k) => s.pending.find((t) => t.key === k)).filter((t): t is PendingTrigger => !!t);
  if (x > 0 && order.length > 2) {
    const next = triggerKinds(order)[x - 1]?.[0];
    if (next) next.ord = a.n + 1;
    order = order.filter((t) => t !== next);
    if (triggerKinds(order).length > 1) orderAsk(s, a.player, order, a.n + 1);
    else order.forEach((t, k) => (t.ord = a.n + k + 2));
    return;
  }
  (x === 0 ? order : [...order].reverse()).forEach((t, k) => (t.ord = a.n + k + 1));
}

function flushPending(s: GameState): void {
  if (askTriggerOrder(s)) return;
  const n = s.players.length;
  const order = (t: PendingTrigger) => (t.controller - s.active + n) % n;
  // Active player's triggers go on the stack first, so they resolve last (APNAP).
  const sorted = s.pending.map((t, i) => ({ t, i })).sort((a, b) => order(a.t) - order(b.t) || (a.t.ord !== undefined && b.t.ord !== undefined ? b.t.ord - a.t.ord : 0) || a.i - b.i);
  s.pending = [];
  let pushed = false;
  for (const { t } of sorted) {
    if (player(s, t.controller).eliminated) continue;
    let target: Target | null = t.preTarget ?? null;
    let ask = false;
    if (t.ability.target && !target) {
      target = autoTarget(s, t.ability, t.controller, t.source);
      if (!target && t.ability.restOnDecline !== undefined) t.ability = { effects: t.ability.effects.slice(t.ability.restOnDecline) };
      else if (!target) continue; // no legal target: the trigger is removed
      // With a real choice, the controller picks (the engine's pick is listed first).
      ask = !!t.ability.target && (!!t.ability.mayTarget || enumTargets(s, t.ability.target, t.controller, t.source, true, t.ability.targetFilter).length > 1);
    }
    s.stack.push({
      id: s.nextItemId++,
      kind: 'trigger',
      source: t.source,
      sourceName: t.sourceName,
      controller: t.controller,
      ability: t.ability,
      target,
      ...(t.subject !== undefined ? { subject: t.subject } : {}),
      ...(t.x !== undefined ? { x: t.x } : {}),
      ...(t.spell !== undefined ? { spell: t.spell } : {}),
      ...(t.cards ? { cards: t.cards } : {}),
      ...(t.lki ? { lki: t.lki } : {}),
      ...(ask ? { wardDue: true } : {}),
    });
    if (!ask) wardTrigger(s, s.stack[s.stack.length - 1] as StackItem);
    {
      const it = s.stack[s.stack.length - 1] as StackItem;
      const extra = it.ability.extraTargets;
      if (extra && !canFillKinds(s, it.controller, extra.map((x) => x.kind), new Set(), it)) {
        s.stack.pop(); // not every target can be chosen: the trigger is removed (603.3d)
        continue;
      }
      // The first target, then the others.
      if (ask) {
        s.targetAsks.push(it.id);
        if (extra) it.repick = true;
      } else askPicks(s, it);
    }
    // "Choose one" is chosen as the trigger goes on the stack.
    const po = pickOneOf(t.ability);
    if (po?.eachTurn) {
      // Every option was chosen this turn: the trigger is removed. Triggers going on the stack together ask one after the other.
      const it = s.stack[s.stack.length - 1] as StackItem;
      const waiting = s.modeAsks.filter((id) => s.stack.find((x) => x.id === id)?.source === it.source).length;
      if (usedModes(s, it, po).length + waiting >= po.options.length) {
        s.stack.pop();
        continue;
      }
    }
    if (po?.targets) {
      const it = s.stack[s.stack.length - 1] as StackItem;
      const open = openModes(s, it, po);
      if (!open.length) {
        s.stack.pop();
        continue;
      }
      if (open.length === 1) {
        setMode(s, it, po, open[0] as number);
        pushed = true;
        continue;
      }
    }
    if (po?.random) (s.stack[s.stack.length - 1] as StackItem).mode = Math.floor(rand(s) * po.options.length);
    const randomNow = po?.random || (po?.randomUnlessDiscarded && player(s, t.controller).discarded?.turn !== s.turn);
    if (po && !randomNow && !(po.bothIfCommander && player(s, t.controller).battlefield.some((id) => obj(s, id).isCommander))) s.modeAsks.push((s.stack[s.stack.length - 1] as StackItem).id);
    pushed = true;
  }
  if (pushed) {
    s.passes = 0;
    s.decider = s.active;
  }
}

/** Effects of a "you may" target that take the target away: bots don't aim them at their own permanents. */
const LOSES_TARGET = new Set<Effect['k']>(['destroy', 'exile', 'duplicate', 'damage', 'bounce', 'rescue', 'flicker', 'phaseOutTarget', 'gogo', 'fightTarget']);

/** Exact choices that are made for the player when only one answer is left. */
const NO_CHOICE_GOALS = new Set<UpToGoal>(['gyEach', 'flicker', 'meteor', 'destroyOne', 'shuriken', 'unstash', 'valigarmanda', 'tokenCopy', 'bounceOwn', 'sacOne', 'spread', 'delve', 'convoke', 'improvise', 'plusCost', 'expressiveHand', 'expressiveExile', 'regrow', 'populate', 'plarggPick', 'costDiscard', 'devilsPick', 'loreExile']);

/** Apply state-based actions, put triggers on the stack and advance automatic steps until stable. */
function settle(s: GameState): void {
  settleSteps(s);
  // Remember which object each spell and ability aims at: once it changes zones, it is another one (400.7).
  for (const it of s.stack) {
    const ids = [...(it.target?.t === 'object' ? [it.target.id] : []), ...(it.picks ?? []), ...aimedIds(it)].filter((id) => id >= 0 && it.seen?.[id] === undefined && s.objects[id]);
    if (ids.length) it.seen = { ...it.seen, ...Object.fromEntries(ids.map((id) => [id, obj(s, id).moves ?? 0])) };
  }
}

/** Whether an object an item targets is still the one it targeted. */
const sameObject = (s: GameState, item: StackItem, id: number): boolean => item.seen?.[id] === undefined || (s.objects[id]?.moves ?? 0) === item.seen[id];

/** Puts the waiting triggers on the stack while another question is open, then the ward triggers their targets set off. */
function flushAll(s: GameState): void {
  flushPending(s);
  for (let k = 0; k < 5 && s.pending.length && !s.upToAsks.some((a) => a.goal === 'triggerOrder') && s.pending.every((t) => t.ability.effects[0]?.k === 'ward'); k++) flushPending(s);
}

function settleSteps(s: GameState): void {
  for (let i = 0; i < 200; i++) {
    sba(s);
    if (s.status !== 'playing') return;
    if (s.stack.length) {
      askDivisions(s);
      askAims(s);
    }
    // A player still has to choose discards: nothing else moves until they do.
    const lost = s.discards.filter((d) => player(s, d.player).eliminated);
    if (lost.length) {
      s.discards = s.discards.filter((d) => !lost.includes(d));
      // A player who lost while discarding to hand size: their turn still ends.
      if (lost.some((d) => d.endTurn)) {
        wearOff(s);
        continue;
      }
    }
    s.searchAsks = s.searchAsks.filter((a) => !player(s, a.player).eliminated);
    s.upToAsks = s.upToAsks.filter((a) => !player(s, a.player).eliminated);
    if (s.upToAsks.length) {
      const a = s.upToAsks[0] as PendingUpTo;
      if (a.auto) {
        answerUpTo(s, { type: 'UpToChoice' });
        continue;
      }
      if (a.what === 'cards' && a.exact && a.goal && NO_CHOICE_GOALS.has(a.goal)) {
        // "Choose exactly N" with no more than N left is no question: it goes on by itself.
        const left = upToLeft(s, a);
        if (left.length <= a.max - a.chosen.length) {
          s.upToAsks.shift();
          if (a.aim) keepAim(s, a, [...a.chosen, ...left]);
          else finishCards(s, { ...a, chosen: [...a.chosen, ...left] }, player(s, a.player));
          continue;
        }
      }
      if (s.pending.length > 0) flushAll(s);
      s.decider = a.player;
      return;
    }
    s.scryAsks = s.scryAsks.filter((a) => !player(s, a.player).eliminated);
    if (s.scryAsks.length) {
      if (s.pending.length > 0) flushAll(s);
      s.decider = (s.scryAsks[0] as PendingScry).player;
      return;
    }
    if (s.searchAsks.length) {
      // Landfall from lands already found goes on the stack now.
      if (s.pending.length > 0) flushAll(s);
      s.decider = (s.searchAsks[0] as PendingSearch).player;
      return;
    }
    for (const a of s.pickAsks) {
      // An optional pick with nothing left to choose (that player's creatures untapped or left) is skipped.
      while (a.kinds.length && skippable(s, a) && s.stack.some((i) => i.id === a.item) && legalPickCount(s, a) === 0) a.kinds = a.kinds.slice(1);
    }
    s.pickAsks = s.pickAsks.filter((a) => a.kinds.length > 0 && s.stack.some((i) => i.id === a.item) && !player(s, a.player).eliminated && legalPickCount(s, a) > 0);
    if (s.pickAsks.length) {
      if (s.pending.length > 0) flushAll(s);
      s.decider = (s.pickAsks[0] as PendingPick).player;
      return;
    }
    s.tapAsks = s.tapAsks.filter((d) => !player(s, d.player).eliminated && tapCandidates(s, player(s, d.player), d.filter).length > 0);
    if (s.tapAsks.length) {
      if (s.pending.length > 0) flushAll(s);
      s.decider = (s.tapAsks[0] as PendingTap).player;
      return;
    }
    s.sacrifices = s.sacrifices.filter((d) => !player(s, d.player).eliminated && sacrificeOrder(s, player(s, d.player), d.nontoken, d.greatest).length > 0);
    if (s.sacrifices.length) {
      if (s.pending.length > 0) flushAll(s);
      s.decider = (s.sacrifices[0] as PendingSacrifice).player;
      return;
    }
    if (s.discards.length) {
      // Triggers that already happened (draws before a hand-size discard, say) go on the stack now.
      if (s.pending.length > 0) flushAll(s);
      s.decider = (s.discards[0] as PendingDiscard).player;
      return;
    }
    s.modeAsks = s.modeAsks.filter((id) => s.stack.some((i) => i.id === id));
    if (s.modeAsks.length) {
      // Triggers that already happened go on the stack too (they may ask their own choice first).
      if (s.pending.length > 0) {
        flushPending(s);
        continue;
      }
      // Every mode is used up or has no legal target: the ability is removed from the stack (700.2b).
      const asked = s.stack.find((i) => i.id === s.modeAsks[0]) as StackItem;
      const po = pickOneOf(asked.ability);
      if (po && openModes(s, asked, po).every((k) => usedModes(s, asked, po).includes(k))) {
        s.stack = s.stack.filter((i) => i !== asked);
        continue;
      }
      s.decider = asked.controller;
      return;
    }
    s.targetAsks = s.targetAsks.filter((id) => s.stack.some((i) => i.id === id));
    if (s.targetAsks.length) {
      // Triggers that already happened go on the stack too (they may ask their own choice first).
      if (s.pending.length > 0) {
        flushPending(s);
        continue;
      }
      s.decider = (s.stack.find((i) => i.id === s.targetAsks[0]) as StackItem).controller;
      return;
    }
    if (s.pending.length > 0) {
      flushPending(s);
      continue;
    }
    if (s.stack.length === 0) {
      if (player(s, s.active).eliminated && !s.window && s.step !== 'blockers') {
        // The active player left: the turn goes on without them, one phase after another (800.4j).
        if (s.step === 'attackers') skipToCombatEnd(s);
        else leaveMain(s);
        continue;
      }
      if (s.window) {
        // Players with nothing they could do are passed for; when everyone has passed, the game moves on.
        const alive = aliveCount(s);
        while (s.passes < alive && !canActInWindow(s, player(s, nthAlive(s, s.passes)))) s.passes++;
        if (s.passes >= alive) {
          closeWindow(s);
          continue;
        }
        break;
      }
      const combat = s.combat;
      if (s.step === 'blockers' && combat && combat.pendingDefenders.length === 0) {
        // Blockers are declared, first-strike damage if any, regular damage and the end of combat: priority in each step.
        const anyFirst = () => [...combat.attackers.map((a) => a.id), ...combat.blocks.map((b) => b.blocker)].some((id) => s.objects[id] && dealsIn(s, obj(s, id), true));
        if (!combat.blocksDone) {
          blocksDeclared(s);
        } else if (!combat.blockWindow) {
          combat.blockWindow = true;
          openWindow(s, 'block');
        } else if (!combat.struck && !anyFirst()) {
          combat.struck = [];
        } else if (!combat.damageDone) {
          const first = !combat.struck;
          if (!combat.throughAsked) {
            combat.throughAsked = true;
            if (askThrough(s, first)) continue;
          }
          if (!combat.splitAsked) {
            combat.splitAsked = true;
            if (askSplits(s, first)) continue;
          }
          combat.splitAsked = combat.throughAsked = undefined;
          const who = [...combat.attackers.map((a) => a.id), ...combat.blocks.map((b) => b.blocker)].filter((id) => s.objects[id] && dealsIn(s, obj(s, id), true));
          dealCombatDamage(s, first);
          if (first) combat.struck = who;
          else combat.damageDone = true;
          openWindow(s, first ? 'firstStrike' : 'damage');
        } else if (!combat.ending) {
          combat.ending = true;
          // Myriad's and other tokens exiled at end of combat.
          for (const q of s.players) {
            const gone = q.battlefield.filter((id) => obj(s, id).exileEnd);
            for (const id of gone) obj(s, id).exileEnd = false;
            if (gone.length) queueRule(s, q.id, obj(s, gone[0] as number), obj(s, gone[0] as number).def.name, 'exile', gone.length === 1 ? 'exile the token' : 'exile the tokens', { ids: gone });
          }
          // Shredder's tokens are sacrificed then.
          for (const q of s.players) {
            const gone = q.battlefield.filter((id) => obj(s, id).sacEndCombat);
            for (const id of gone) obj(s, id).sacEndCombat = undefined;
            if (gone.length) queueRule(s, q.id, obj(s, gone[0] as number), obj(s, gone[0] as number).def.name, 'sacrifice', gone.length === 1 ? 'sacrifice the token' : 'sacrifice the tokens', { ids: gone });
          }
          openWindow(s, 'endCombat');
        } else endCombatPhase(s);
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
