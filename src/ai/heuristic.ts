/**
 * Heuristic bots.
 *
 * Level 1: plays lands, ramps, casts the best spell it can, attacks when safe
 *          or favourable, blocks sensibly, counters big spells.
 * Level 2: level 1 plus threat-aware targeting: picks removal and attack
 *          targets by how dangerous each opponent is (board power, commander
 *          damage, life) and keeps blockers back against the strongest board.
 *
 * Bots only read public information: their own hand, every battlefield,
 * graveyard, exile and command zone, the stack, and life totals. They never
 * read an opponent's hand or any library order (tests scramble those and
 * check that decisions do not change).
 */
import {
  COLORS,
  creatureStats,
  creatureValue,
  hasKeyword,
  isArtifact,
  matches,
  modeOptions,
  wardPayable,
  type Action,
  type CardDef,
  type GameObject,
  type GameState,
  type Player,
  type Target,
} from '../engine';
import type { Bot } from '../engine/bot';

export type BotLevel = 1 | 2;

const mv = (d: CardDef) => d.cost.generic + (d.cost.C ?? 0) + COLORS.reduce((n, c) => n + (d.cost[c] ?? 0), 0) + (d.cost.hybrid ?? []).reduce((n, h) => n + (h.includes('2') ? 2 : 1), 0);
const obj = (s: GameState, id: number): GameObject => s.objects[id] as GameObject;
const isCreature = (o: GameObject) => o.def.type === 'creature';

const creaturesOf = (s: GameState, seat: number) =>
  (s.players[seat] as Player).battlefield.map((id) => obj(s, id)).filter(isCreature);

const power = (s: GameState, o: GameObject) => Math.max(0, creatureStats(s, o)[0]);
const toughness = (s: GameState, o: GameObject) => creatureStats(s, o)[1] - o.damage;

function boardValue(s: GameState, seat: number): number {
  return creaturesOf(s, seat).reduce((n, o) => n + creatureValue(s, o), 0);
}

/** How dangerous a player is to me (level 2 uses this for targeting). */
function threat(s: GameState, me: number, seat: number): number {
  const p = s.players[seat] as Player;
  if (p.eliminated || seat === me) return -Infinity;
  const board = creaturesOf(s, seat);
  const dmg = board.reduce((n, o) => n + power(s, o), 0);
  let v = dmg * 2 + boardValue(s, seat) * 0.5 + p.battlefield.length * 0.3;
  // A commander that has hit me before is a bigger problem.
  const mine = s.players[me] as Player;
  for (const id of board.filter((o) => o.isCommander).map((o) => o.id)) v += (mine.commanderDamage[id] ?? 0) * 1.5;
  return v;
}

function lowestLifeOpponent(s: GameState, me: number): Player | null {
  let best: Player | null = null;
  for (const p of s.players) {
    if (p.eliminated || p.id === me) continue;
    if (!best || p.life < best.life) best = p;
  }
  return best;
}

type Kind =
  | 'mana'
  | 'ramp'
  | 'creature'
  | 'removal'
  | 'burn'
  | 'draw'
  | 'wrath'
  | 'counter'
  | 'pump'
  | 'token'
  | 'permanent'
  | 'walker'
  | 'aura'
  | 'other';

function kindOf(d: CardDef): Kind {
  if (d.type === 'planeswalker') return 'walker';
  if (d.attach) return 'aura';
  const eff = d.spell?.effects ?? [];
  const has = (k: string) => eff.some((e) => e.k === k);
  if (d.type === 'instant' || d.type === 'sorcery') {
    if (has('conflict') || has('reckoning') || has('wrath') || has('destroyAll') || has('destroyAllTypes') || has('exileAllTypes')) return 'wrath';
    if (has('counter') || has('reinterpret')) return 'counter';
    if (has('destroy') || has('exile') || has('bounce')) return 'removal';
    if (has('damage')) return 'burn';
    if (has('ramp') || has('treasure')) return 'ramp';
    if (has('draw') || has('scry')) return 'draw';
    if (has('token')) return 'token';
    if (has('pump') || has('counters')) return 'pump';
    return 'other';
  }
  if (d.mana && d.type !== 'land') return 'mana';
  if (d.type === 'creature') return 'creature';
  return 'permanent';
}

/** The spell's effect list for this cast (a modal spell's chosen mode). */
function castEffects(d: CardDef, a: Extract<Action, { type: 'Cast' }>) {
  return (a.mode !== undefined ? modeOptions(d.spell)[a.mode]?.effects : d.spell?.effects) ?? [];
}

/** Damage an effect list deals with the chosen X. */
function damageOf(effects: ReturnType<typeof castEffects>, x: number | undefined): number | null {
  const dmg = effects.find((e) => e.k === 'damage');
  return dmg && dmg.k === 'damage' ? dmg.n + (dmg.byX ?? 0) * (x ?? 0) : null;
}

function lethalAgainst(s: GameState, a: Extract<Action, { type: 'Cast' }>, d: CardDef): boolean {
  if (a.target?.t !== 'player') return false;
  const dmg = damageOf(castEffects(d, a), a.x);
  return dmg !== null && dmg >= (s.players[a.target.id] as Player).life;
}

export function makeHeuristicBot(level: BotLevel = 1): Bot {
  return (s, actions) => {
    const me = s.decider;
    // Discards: the engine lists its own (least useful) pick first.
    if (s.mulligan || s.discards.length || s.sacrifices.length || s.tapAsks.length || s.pickAsks.length || s.searchAsks.length || s.scryAsks.length || s.upToAsks.length || s.modeAsks.length || s.targetAsks.length) return actions[0] as Action;
    // Spells and abilities aimed at a warded permanent the bot can't pay for would only be countered.
    const wardSafe = actions.filter((a) => {
      const tg = a.type === 'Cast' || a.type === 'Activate' ? a.target : undefined;
      const o = tg?.t === 'object' ? s.objects[tg.id] : undefined;
      return !o || wardPayable(s, o, me);
    });
    if (wardSafe.length) actions = wardSafe;
    // Phyrexian mana paid with life only while there is plenty.
    const life = s.players[me]!.life;
    actions = actions.filter((a) => !((a.type === 'Cast' || a.type === 'Activate') && a.phy && life - 2 * a.phy < 12));
    if (s.stack.length > 0) return respond(s, actions, me, level);
    if (s.window) return inWindow(s, actions, me, level);
    switch (s.step) {
      case 'main1':
      case 'main2':
        return mainPhase(s, actions, me, level);
      case 'attackers':
        return declareAttackers(s, actions, me, level);
      case 'blockers':
        return declareBlockers(s, actions, me);
    }
    return actions[0] as Action;
  };
}

// ---------------------------------------------------------------------------
// Priority responses
// ---------------------------------------------------------------------------

const isInstant = (d: CardDef): boolean => d.type === 'instant' || d.type === 'sorcery';

/** Mana a player could still make now, about: untapped sources and what is in the pool. */
function manaReady(s: GameState, p: Player): number {
  const made = p.battlefield.map((id) => obj(s, id)).filter((o) => o.def.mana && !o.tapped && !(o.summoningSick && isCreature(o))).reduce((n, o) => n + (o.def.mana?.amount ?? 1), 0);
  return made + Object.values(p.pool?.mana ?? {}).reduce((n: number, x) => n + (x ?? 0), 0);
}

/** A mode that counters: Decisive Denial, Quandrix Charm and Quandrix Command. */
const modalCounter = (s: GameState, a: Extract<Action, { type: 'Cast' }>): boolean =>
  a.mode !== undefined && (castEffects(faceOf(s, a), a).some((e) => e.k === 'counterUnless') || modeOptions(faceOf(s, a).spell)[a.mode]?.target === 'artifactOrEnchantmentSpell');

function respond(s: GameState, actions: Action[], me: number, level: BotLevel): Action {
  const pass = actions.find((a) => a.type === 'PassPriority') as Action;
  const top = s.stack[s.stack.length - 1];
  if (top?.kind === 'spell' && top.controller === me) {
    // Rootha, Mercurial Artist: copy the bot's own bigger spells.
    const copy = actions.find((a) => a.type === 'Activate' && a.target?.t === 'item' && a.target.id === top.id && obj(s, a.id).def.activated?.[a.ability]?.effects.some((e) => e.k === 'copyTargetSpell'));
    if (copy && mv(obj(s, top.objectId as number).def) >= 4 && kindOf(obj(s, top.objectId as number).def) !== 'wrath') return copy;
  }
  if (top?.kind === 'spell' && isInstant(obj(s, top.objectId as number).def)) {
    // Dualcaster Mage, Naru Meha and Radiant Performer copy the spell on top.
    const def = obj(s, top.objectId as number).def;
    const mage = mv(def) >= 3 && !['wrath', 'counter'].includes(kindOf(def)) && !def.spell?.effects.some((e) => e.k === 'spouts')
      ? actions.find((a) => a.type === 'Cast' && obj(s, a.id).def.triggers?.some((t) => t.on === 'etb' && (t.target === 'instantSpell' || (top.controller === me && t.target === 'ownInstantSpell'))))
      : undefined;
    if (mage) return mage;
  }
  if (!top || top.controller === me || top.kind !== 'spell') return pass;
  const spell = obj(s, top.objectId as number);
  const big = mv(spell.def) >= 3 || spell.isCommander || kindOf(spell.def) === 'wrath' || kindOf(spell.def) === 'removal';
  if (!big) return pass;
  if (spell.def.type === 'creature' && creatureValue(s, spell) >= 7) {
    const twin = actions.find((x) => x.type === 'Cast' && x.gy === undefined && obj(s, x.id).def.spell?.effects.some((e) => e.k === 'duplication'));
    if (twin && s.players[me]!.duplications?.turn !== s.turn) return twin;
  }
  const counter = actions.find(
    (a) => a.type === 'Cast' && a.target?.t === 'item' && a.target.id === top.id && (kindOf(faceOf(s, a)) === 'counter' || modalCounter(s, a)),
  );
  // Level 2 saves counterspells for spells that target me or are creatures worth countering.
  if (counter && (level === 1 || spell.def.type !== 'creature' || creatureValue(s, spell) >= 6)) return counter;
  return pass;
}

/**
 * A priority window with an empty stack: pass, except at the end step of the player just before this bot,
 * where it casts a flash creature or an instant that draws cards (mana it would otherwise not use this round), or
 * uses an ability that would go to waste: Cmdr. Troi's offer (a spell to copy or a card), or The Warring Triad's
 * milled card while it needs eight in the graveyard (the mana goes to the opponent with the weakest board).
 */
function inWindow(s: GameState, actions: Action[], me: number, level: BotLevel): Action {
  const pass = actions.find((a) => a.type === 'PassPriority') as Action;
  // Aetherize-style instants after blocks: when the unblocked attackers would be lethal or nearly so, send them home.
  if (s.window === 'block' && s.combat) {
    const combat = s.combat;
    const sweepAway = actions.find((a) => a.type === 'Cast' && obj(s, a.id).def.spell?.effects.some((e) => e.k === 'bounceAttackers' || e.k === 'spouts'));
    const through = combat.attackers.filter((a) => a.target === me && a.pw === undefined && !combat.blocked.includes(a.id)).reduce((n, a) => n + power(s, obj(s, a.id)), 0);
    if (sweepAway && through > 0 && (s.players[me] as Player).life - through <= 8) return sweepAway;
  }
  // Scourglass, only during your upkeep: when the others lose clearly more (on average) than this bot.
  if (s.window === 'upkeep' && s.active === me) {
    const sweep = actions.find((a) => a.type === 'Activate' && obj(s, a.id).def.activated?.[a.ability]?.effects.some((e) => e.k === 'destroyAllExcept'));
    const worth = (p: Player) => p.battlefield.map((id) => obj(s, id)).filter((o) => o.def.type === 'creature').reduce((n, o) => n + creatureValue(s, o), 0);
    const others = s.players.filter((p) => p.id !== me && !p.eliminated);
    if (sweep && others.reduce((n, p) => n + worth(p), 0) / others.length >= worth(s.players[me] as Player) + 8) return sweep;
  }
  if (s.window !== 'end' || s.active === me) return pass;
  let next = (s.active + 1) % s.players.length;
  while ((s.players[next] as Player).eliminated) next = (next + 1) % s.players.length;
  if (next !== me) return pass;
  let best: Action = pass;
  let bestScore = 0;
  for (const a of actions) {
    if (a.type === 'Activate') {
      const score = scoreWindowAbility(s, a, me);
      if (score > bestScore) {
        bestScore = score;
        best = a;
      }
      continue;
    }
    if (a.type !== 'Cast') continue;
    const k = kindOf(faceOf(s, a));
    if (k !== 'creature' && k !== 'draw') continue;
    const score = scoreCast(s, a, me, level);
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

function scoreWindowAbility(s: GameState, a: Extract<Action, { type: 'Activate' }>, me: number): number {
  const eff = obj(s, a.id).def.activated?.[a.ability]?.effects ?? [];
  if (eff.some((e) => e.k === 'troi')) return 3;
  if (!eff.some((e) => e.k === 'triadMana') || a.target?.t !== 'player') return -1;
  const p = s.players[me] as Player;
  if (p.graveyard.length >= 8 || p.library.length <= 20) return -1;
  // Less than any spell worth casting, more than passing.
  return 0.5 / (1 + creaturesOf(s, a.target.id).reduce((n, c) => n + Math.max(0, creatureValue(s, c)), 0));
}

// ---------------------------------------------------------------------------
// Main phase
// ---------------------------------------------------------------------------

function mainPhase(s: GameState, actions: Action[], me: number, level: BotLevel): Action {
  const p = s.players[me] as Player;

  // A bounce land with no other land out would only return itself.
  const landOut = p.battlefield.some((id) => obj(s, id).def.type === 'land');
  const lands = actions.filter((a): a is Extract<Action, { type: 'PlayLand' }> => a.type === 'PlayLand' && (landOut || !bounces(faceOf(s, a))));
  if (lands.length) return bestLand(s, p, lands);

  let best: Action | null = null;
  let bestScore = 0;
  for (const a of actions) {
    const score = scoreMain(s, a, me, level);
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best ?? (actions.find((a) => a.type === 'PassMain') as Action);
}

/** How much the bot wants this main phase action; 0 or less: not at all. */
export function scoreMain(s: GameState, a: Action, me: number, level: BotLevel): number {
  return a.type === 'Cast' ? scoreCast(s, a, me, level) : a.type === 'Activate' ? scoreActivate(s, a, me, level) : 0;
}

const bounces = (d: CardDef): boolean => !!d.triggers?.some((t) => t.on === 'etb' && t.effects.some((e) => e.k === 'returnOwn'));

function bestLand(s: GameState, p: Player, lands: Extract<Action, { type: 'PlayLand' }>[]): Action {
  const needs: Record<string, number> = {};
  for (const id of p.hand) {
    const d = obj(s, id).def;
    for (const c of COLORS) needs[c] = (needs[c] ?? 0) + (d.cost[c] ?? 0);
  }
  const have: Record<string, number> = {};
  for (const id of p.battlefield) {
    const m = obj(s, id).def.mana;
    if (m) for (const c of m.any ? p.identity : m.colors) have[c] = (have[c] ?? 0) + 1;
  }
  const castable = p.hand.some((id) => obj(s, id).def.type !== 'land' && mv(obj(s, id).def) <= p.battlefield.length + 1);
  let best = lands[0] as Action;
  let bestScore = -Infinity;
  for (const a of lands) {
    const d = faceOf(s, a);
    let score = 0;
    // A land that fetches a basic (Brokers Hideout) counts as the colours it can find.
    const finds = d.triggers?.some((t) => t.effects.some((e) => e.k === 'hideout')) ? p.identity : [];
    for (const c of d.mana?.any ? p.identity : (d.mana?.colors ?? finds)) {
      score += Math.max(0, (needs[c] ?? 0) - (have[c] ?? 0)) * 2 + ((have[c] ?? 0) === 0 ? 3 : 0);
    }
    if (d.entersTapped || d.entersTappedUnless) score -= castable ? 4 : 0.5;
    if (d.activated?.length) score -= 1;
    if (d.basic) score += 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

/** The face or half of the card this action casts or plays (an omen or adventure half is judged as the whole card). */
function faceOf(s: GameState, a: Extract<Action, { type: 'Cast' | 'PlayLand' }>): CardDef {
  const d = obj(s, a.id).def;
  if (a.back && d.back) return d.back;
  return a.type === 'Cast' && a.omen && d.omen?.split ? d.omen : d;
}

function scoreCast(s: GameState, a: Extract<Action, { type: 'Cast' }>, me: number, level: BotLevel): number {
  const o = obj(s, a.id);
  const base = faceOf(s, a);
  // A modal spell is scored as the mode that was chosen.
  const d: CardDef = a.mode !== undefined ? { ...base, spell: modeOptions(base.spell)[a.mode] } : base;
  const p = s.players[me] as Player;
  const lands = p.battlefield.filter((id) => obj(s, id).def.type === 'land').length;
  const kind = kindOf(d);
  const myBoard = creaturesOf(s, me);
  const cost = mv(d);
  // Exiling a graveyard (Jund Charm): never the bot's own.
  if (castEffects(base, a).some((e) => e.k === 'exileGraveyard') && a.target?.t === 'player' && a.target.id === me) return -1;
  const own = scoreSpecial(s, a, d, me);
  if (own !== null) return own;
  // Eldrazi Incursion: a kicker with something to hit, and emerge without giving up a good creature.
  const foes = s.players.filter((q) => q.id !== me && !q.eliminated);
  const kicks = a.kicks ? ((a.kicks & 1 && foes.some((q) => q.battlefield.some((id) => ['artifact', 'enchantment'].includes(obj(s, id).def.type))) ? 2.5 : 0) + (a.kicks & 2 && foes.some((q) => creaturesOf(s, q.id).length) ? 2 : 0)) || -2 : 0;
  if (a.emerge && a.sac !== undefined) {
    const given = obj(s, a.sac);
    if (given.isCommander || creatureValue(s, given) >= 9) return -1;
    return 5 + cost * 0.8 + (d.power + d.toughness) * 0.5 - creatureValue(s, given) * 0.6;
  }
  if (d.attach && d.grants?.imprison) {
    const host = a.target?.t === 'object' ? obj(s, a.target.id) : undefined;
    if (!host || host.owner === me || host.def.type === 'land') return -1;
    const val = isCreature(host) ? creatureValue(s, host) + (host.isCommander ? 3 : 0) : 9;
    return val >= 9 ? 4 + val * 0.6 : -1;
  }

  switch (kind) {
    case 'mana':
      return lands <= 5 ? 12 - cost : 3;
    case 'ramp':
      return lands <= 6 ? 11 - cost * 0.5 : 2;
    case 'creature': {
      // Prismari Performance: creatures as big as what the graveyard holds.
      if (d.entersExile && !p.graveyard.some((id) => isInstant(obj(s, id).def) && mv(obj(s, id).def) >= 3)) return -1;
      if (d.entersCounters?.of === 'graveyardMv' && p.graveyard.filter((id) => isInstant(obj(s, id).def)).reduce((n, id) => n + mv(obj(s, id).def), 0) < 4) return -1;
      let sc = 5 + cost * 0.8 + (d.power + d.toughness) * 0.5 + (d.keywords?.length ?? 0);
      if (o.isCommander) sc += 4;
      if (d.triggers?.some((t) => t.on === 'etb')) sc += 1.5;
      // The bigger the X, the better.
      if (d.xCounters) sc += (a.x ?? 0) * 0.8;
      sc += kicks;
      return sc;
    }
    case 'draw':
      return 5.5 + (p.hand.length < 4 ? 3 : 0) - (cost > lands ? 3 : 0);
    case 'token':
      // Counted-from-combat tokens (Arachnogenesis) are only worth it while being attacked.
      if (d.spell?.effects.some((e) => e.k === 'token' && e.xFrom?.of === 'attackingYou')) return -1;
      return 5 + cost * 0.3;
    case 'permanent':
      if (d.anthem) return myBoard.length >= 2 ? 6 + myBoard.length : -1;
      return 3 + cost * 0.5;
    case 'walker':
      return 6 + cost * 0.6;
    case 'aura': {
      const t = a.target;
      if (!t || t.t !== 'object') return -1;
      const host = obj(s, t.id);
      const g = d.grants ?? {};
      if (g.cantAttack || g.cantBlock || g.frozenUnlessMonarch || g.blank) {
        // Pacifism style: only worth it on a dangerous opposing creature.
        if (host.owner === me) return -1;
        const val = creatureValue(s, host) + (level === 2 ? threat(s, me, host.owner) * 0.15 : 0);
        return val >= 7 ? 4 + val * 0.7 : -1;
      }
      if (host.owner !== me) return -1;
      // Level Up: counters when it enters and whenever the creature attacks.
      const grows = d.triggers?.some((x) => x.effects.some((e) => e.k === 'countersHost' || e.k === 'doublePlus')) || g.triggers?.length ? 5 + host.counters : 0;
      const gain = (g.power ?? 0) * 2 + (g.toughness ?? 0) + (g.keywords?.length ?? 0) * 2 + grows;
      return gain > 0 ? 3.5 + gain * 0.4 + creatureValue(s, host) * 0.1 : -1;
    }
    case 'wrath': {
      // Which creatures would die: everything for a wrath, the filtered ones for a partial sweep, none for artifact-only sweeps.
      const eff = d.spell?.effects ?? [];
      const hits = (o: GameObject): boolean =>
        eff.some((e) => e.k === 'wrath' || e.k === 'conflict' || (e.k === 'reckoning' && power(s, o) >= toughness(s, o)) || (e.k === 'destroyAll' && matches(s, o, e.filter)) || ((e.k === 'destroyAllTypes' || e.k === 'exileAllTypes') && e.types.includes('creature')));
      let others = 0;
      let mine = 0;
      for (const q of s.players) {
        if (q.eliminated) continue;
        for (const o of creaturesOf(s, q.id)) {
          if (!hits(o)) continue;
          if (q.id === me) mine += creatureValue(s, o);
          else others += creatureValue(s, o);
        }
      }
      const diff = others - mine * 1.3;
      return diff > 6 ? 6 + diff / 3 : -1;
    }
    case 'removal':
    case 'burn': {
      const t = a.target;
      if (!t) return -1;
      if (lethalAgainst(s, a, d)) return 100;
      if (t.t === 'object') {
        const target = obj(s, t.id);
        if (target.owner === me) return -1;
        const dmg = damageOf(d.spell?.effects ?? [], a.x);
        if (dmg !== null && dmg < toughness(s, target)) return -1; // would not kill
        let val = creatureValue(s, target);
        if (level === 2) val += threat(s, me, target.owner) * 0.15;
        // Bounce is weaker than killing.
        if (d.spell?.effects.some((e) => e.k === 'bounce')) val *= 0.5;
        return val >= 7 ? 4 + val * 0.7 : -1;
      }
      if (t.t === 'player' && kind === 'burn') {
        const target = s.players[t.id] as Player;
        if (target.id === me) return -1;
        // Burn to the face when nothing else is worth it, aimed at the weakest opponent.
        const low = lowestLifeOpponent(s, me);
        return low && target.id === low.id && target.life <= 18 ? 3 : -1;
      }
      return -1;
    }
    case 'pump': {
      // Pump spells are only useful in combat; counters on a creature are fine any time.
      const t = a.target;
      const counters = d.spell?.effects.some((e) => e.k === 'counters');
      if (counters && t?.t === 'object' && obj(s, t.id).owner === me) return 4 + creatureValue(s, obj(s, t.id)) * 0.2;
      return -1;
    }
    case 'counter':
      return -1;
    default: {
      // Restore Relic: the best card. Wheel of Fortune: with a small hand. Fateful Tempest: whenever there is mana for it.
      const eff = d.spell?.effects ?? [];
      const card = a.target?.t === 'object' ? obj(s, a.target.id) : null;
      if (eff.some((e) => e.k === 'relic') && card) return 5 + (card.def.type === 'creature' ? creatureValue(s, card) * 0.3 : mv(card.def) * 0.5);
      if (eff.some((e) => e.k === 'wheel')) return p.hand.length <= 3 ? 7 : -1;
      if (eff.some((e) => e.k === 'tempest')) return 5;
      // Flagged or unimplemented spells are not worth the mana.
      return d.spell ? 2 : -1;
    }
  }
}

/** The worth of a player's best creature token, 0 without one. */
const bestToken = (s: GameState, me: number): number => Math.max(0, ...creaturesOf(s, me).filter((c) => c.isToken).map((c) => creatureValue(s, c)));

/** What a permanent is worth to its controller. */
const permanentValue = (s: GameState, o: GameObject): number => (isCreature(o) ? creatureValue(s, o) : o.isToken ? 1 : 2 + mv(o.def));

/** Creatures a player gladly gives up: small tokens. */
const fodder = (s: GameState, me: number): GameObject[] => creaturesOf(s, me).filter((c) => c.isToken && creatureValue(s, c) <= 4);

/** Spells of Witherbloom Pestilence: sweeps, sacrifices and copies for what died. */
function scoreWitherbloom(s: GameState, a: Extract<Action, { type: 'Cast' }>, d: CardDef, me: number): number | null {
  const p = s.players[me] as Player;
  const eff = castEffects(d, a);
  const has = (k: string) => eff.some((e) => e.k === k);
  const foes = s.players.filter((q) => q.id !== me && !q.eliminated);
  const lost = (hit: (o: GameObject) => boolean, of: Player[]) => of.flatMap((q) => q.battlefield).map((id) => obj(s, id)).filter(hit).reduce((n, o) => n + permanentValue(s, o), 0);
  if (d.sacAny === 'x') {
    const cheap = fodder(s, me);
    const prey = foes.flatMap((q) => q.battlefield).map((id) => obj(s, id)).filter((o) => (d.spell?.xTargets?.target === 'creature' ? isCreature(o) : o.def.type !== 'land')).map((o) => permanentValue(s, o)).sort((x, y) => y - x);
    const worth = prey.slice(0, cheap.length).reduce((n, v) => n + v, 0);
    return cheap.length && worth >= 7 ? 4 + worth * 0.3 : -1;
  }
  if (d.sacAny === 'copies') return s.step === 'main2' && p.life > 8 ? 4 + fodder(s, me).length : -1;
  if (d.triggers?.some((t) => t.gravestorm)) return a.target?.t === 'player' && a.target.id === me && p.life > 8 ? 2.5 + (s.fallen?.turn === s.turn ? s.fallen.n * 2 : 0) : -1;
  if (has('cullingRitual')) {
    const hit = (o: GameObject) => o.def.type !== 'land' && mv(o.def) <= 2;
    const gain = lost(hit, foes) - lost(hit, [p]);
    return gain >= 8 ? 5 + gain * 0.2 : -1;
  }
  if (has('eachSac') && has('brewBack')) return foes.some((q) => creaturesOf(s, q.id).length) && (fodder(s, me).length || !creaturesOf(s, me).length) ? 6 : -1;
  if (d.spell?.pick === 'any' && d.spell.modes?.some((m) => m.effects.some((e) => e.k === 'loseCounters'))) {
    // Final Act: with the creatures, and with everything it doesn't lose anything by.
    if (!has('wrath') || !has('loseCounters') || has('exileAllGraveyards') !== (p.graveyard.length <= Math.max(0, ...foes.map((q) => q.graveyard.length)))) return -1;
    const gain = lost((o) => isCreature(o) || (has('destroyAllTypes') && o.def.type === 'planeswalker'), foes) - lost((o) => isCreature(o) || o.def.type === 'planeswalker', [p]);
    return gain >= 12 ? 5 + gain * 0.15 + eff.length * 0.1 : -1;
  }
  if (d.spell?.pick === 'any' && d.spell.modes?.length === 5 && d.spell.modes.every((m) => m.effects[0]?.k === 'destroy')) {
    // Casualties of War: every kind of permanent an opponent has.
    const chosen = modeOptions(d.spell)[a.mode ?? 0];
    const kinds = [chosen, ...(chosen?.extraTargets ?? [])];
    const theirs = foes.flatMap((q) => q.battlefield).map((id) => obj(s, id));
    const fine = kinds.every((k) => theirs.some((o) => (k?.target === 'creature' ? isCreature(o) : k?.target === 'artifact' ? isArtifact(o.def) : o.def.type === k?.targetFilter?.type)));
    return fine && kinds.length >= 2 ? 4 + kinds.length * 1.5 : -1;
  }
  return null;
}

/** Abilities of Witherbloom Pestilence. */
function scoreBloomAbility(s: GameState, a: Extract<Action, { type: 'Activate' }>, ab: NonNullable<CardDef['activated']>[number], p: Player): number | null {
  const eff = ab.effects;
  const has = (k: string) => eff.some((e) => e.k === k);
  const given = a.sac !== undefined ? obj(s, a.sac) : null;
  const target = a.target?.t === 'object' ? obj(s, a.target.id) : null;
  // Dina, Essence Brewer: a creature it can do without for life, counters and a card.
  if (has('countersX') && has('gain') && ab.sacCreature) return given && target && target.id !== given.id && !given.isCommander && creatureValue(s, given) <= 6 ? 3 + creatureStats(s, given)[0] * 0.4 + creatureValue(s, target) * 0.02 : -1;
  // Priest of Forgotten Gods
  if (has('losePicks')) return fodder(s, p.id).length >= 2 ? 5 : -1;
  if (ab.sacCreature && eff.some((e) => e.k === 'ramp')) return given && given.isToken && creatureValue(s, given) <= 4 ? 4 : -1;
  // Feral Appetite: a creature card out of another player's graveyard for a Pest.
  if (eff[0]?.k === 'exileCard' && eff[0].ifCreature) return s.step === 'main2' && target && target.owner !== p.id && target.def.type === 'creature' ? 2.5 + mv(target.def) * 0.1 : -1;
  if (eff.length === 1 && eff[0]?.k === 'food' && ab.tap) return s.step === 'main2' ? 2 : -1;
  if (has('untapOwnLands')) {
    const tapped = p.battlefield.filter((id) => obj(s, id).def.type === 'land' && obj(s, id).tapped).length;
    return p.life >= 25 && tapped >= 5 && p.hand.some((id) => obj(s, id).def.type !== 'land' && mv(obj(s, id).def) <= tapped) ? 5 : -1;
  }
  if (ab.sacrifice && ab.targetFilter?.artifactOrEnchantment && eff[0]?.k === 'exile') return target && target.owner !== p.id && mv(target.def) >= 3 ? 3 + mv(target.def) * 0.3 : -1;
  return null;
}

/** Spells whose worth isn't in their kind (Prismari Artistry). Null: score it like any other. */
function scoreSpecial(s: GameState, a: Extract<Action, { type: 'Cast' }>, d: CardDef, me: number): number | null {
  if (d.type !== 'instant' && d.type !== 'sorcery') return null;
  const p = s.players[me] as Player;
  const eff = d.spell?.effects ?? [];
  const has = (k: string) => eff.some((e) => e.k === k);
  const target = a.target?.t === 'object' ? s.objects[a.target.id] : undefined;
  const foes = s.players.filter((q) => q.id !== me && !q.eliminated);
  // Protection from each color: for the whole team, when it attacks.
  if (has('protectColors') || d.altCost?.overload) {
    const team = creaturesOf(s, me).filter((c) => !c.tapped && !c.summoningSick);
    return a.alt && s.step === 'main1' && team.length >= 4 ? 5 + team.length * 0.3 : -1;
  }
  const bloom = scoreWitherbloom(s, a, d, me);
  if (bloom !== null) return bloom;
  // Eldrazi Confluence: +3/-3 on something it kills and two Scions, else three Scions.
  if (obj(s, a.id).def.spell?.pick === 3) {
    const kill = target && target.owner !== me && isCreature(target) && toughness(s, target) <= 3 && creatureValue(s, target) >= 7;
    return a.mode === 5 ? (kill ? 6 + creatureValue(s, target) * 0.1 : -1) : a.mode === 9 ? 4 : -1;
  }
  // Mirrorwing Dragon would copy a harmful spell onto the bot's own creatures.
  if (target?.def.triggers?.some((t) => t.on === 'onlyTargeted') && ['removal', 'burn'].includes(kindOf(d)) && creaturesOf(s, me).length) return -1;
  // Looting and Treasures aimed at a player: the bot itself.
  if (a.target?.t === 'player' && a.target.id !== me && (kindOf(d) === 'ramp' || kindOf(d) === 'draw') && eff.some((e) => (e.k === 'draw' && e.who === 'target') || (e.k === 'treasure' && e.who === 'targetOwner'))) return -1;
  if (!d.spell && d.triggers?.some((t) => t.on === 'cast' && t.castSelf && t.effects.some((e) => e.k === 'cascade'))) return 6;
  if (d.spell?.extraTargets && !a.target && has('damage')) {
    // Volcanic Salvo: at least one opposing creature worth killing.
    const n = eff.find((e) => e.k === 'damage')?.n as number;
    const best = Math.max(0, ...foes.flatMap((q) => creaturesOf(s, q.id)).filter((c) => toughness(s, c) <= n).map((c) => creatureValue(s, c)));
    return best >= 7 ? 5 + best * 0.6 : -1;
  }
  if (has('bounce') && (d.spell?.extraTargets?.length ?? 0) >= 3) {
    // Aether Gale: enough to send back without returning the bot's own.
    const theirs = foes.flatMap((q) => q.battlefield).filter((id) => obj(s, id).def.type !== 'land').length;
    return target && target.owner !== me && theirs > (d.spell?.extraTargets?.length ?? 0) ? 8 : -1;
  }
  if (has('tokenForTarget') && has('exile')) return target && target.owner !== me && (isCreature(target) ? creatureValue(s, target) : mv(target.def)) >= 12 ? 9 : -1;
  // Turtle Power!: X cards and a copy, creatures that died this turn, damage per opponent, and sweeps that spare counters.
  if (d.xCost && has('copyToken') && eff.some((e) => e.k === 'draw' && e.who === 'target')) return a.target?.t === 'player' && a.target.id === me && (a.x ?? 0) >= 2 && p.library.length > (a.x ?? 0) + 5 ? 4 + (a.x ?? 0) * 0.6 : -1;
  if (has('returnPicks')) {
    const dead = p.graveyard.map((id) => obj(s, id)).filter((c) => c.def.type === 'creature' && p.diedIds?.turn === s.turn && p.diedIds.ids.includes(c.id)).reduce((v, c) => v + mv(c.def), 0);
    return dead >= 4 ? 5 + dead * 0.4 : -1;
  }
  // Quandrix Unlimited: spells with {X}, counters and Fractals.
  const x = a.x ?? 0;
  const ready = creaturesOf(s, me).filter((c) => !c.tapped && !c.summoningSick);
  if (has('drawCasts')) return a.target?.t === 'player' && a.target.id === me && x >= 2 && p.library.length > x + 6 ? 6 + x * 0.6 : -1;
  if (has('swine')) {
    const worth = foes.flatMap((q) => creaturesOf(s, q.id)).map((c) => creatureValue(s, c)).sort((m, n) => n - m).slice(0, x).reduce((v, n) => v + n - 4, 0);
    return worth >= 6 ? 4 + worth * 0.3 : -1;
  }
  if (d.spell?.mvX) return target && target.owner !== me && creatureValue(s, target) >= 8 ? 4 + creatureValue(s, target) * 0.4 : -1;
  if (has('proliferateX')) return x >= 2 && p.battlefield.filter((id) => (obj(s, id).counters || obj(s, id).charge || obj(s, id).loyalty) ?? 0).length >= 2 ? 4 + x : -1;
  if (has('revealLands')) return x >= 2 && p.library.length > x + 10 ? 5 + x * 0.8 : -1;
  if (has('biomass')) {
    const gain = ready.reduce((n, c) => n + Math.max(0, x - (c.tmpBase?.[0] ?? c.def.power)), 0);
    return s.step === 'main1' && gain >= 8 ? 3 + gain * 0.2 : -1;
  }
  if (has('divideCounters')) return x >= 2 && creaturesOf(s, me).length ? 4 + x * 0.5 : -1;
  if (has('channel')) return p.life > 20 && p.hand.some((id) => obj(s, id).def.xCost && obj(s, id).def.type !== 'instant') ? 9 : -1;
  if (d.xCost && target?.owner === me && eff.some((e) => e.k === 'pump' && e.byX)) {
    // Primal Might with something to fight; Tyvar's Stand on an attacker that can get through.
    if (has('fightUpTo')) {
      const prey = foes.flatMap((q) => creaturesOf(s, q.id)).filter((c) => toughness(s, c) <= creatureStats(s, target)[0] + x).map((c) => creatureValue(s, c));
      return prey.length && Math.max(...prey) >= 7 ? 4 + Math.max(...prey) * 0.4 : -1;
    }
    return s.step === 'main1' && x >= 4 && ready.includes(target) && ['trample', 'flying', 'unblockable'].some((k) => hasKeyword(target, k as 'trample')) ? 3 + x * 0.4 : -1;
  }
  if (has('shellshock')) {
    const worth = foes.reduce((v, q) => v + Math.max(0, ...creaturesOf(s, q.id).filter((c) => toughness(s, c) <= (a.x ?? 0)).map((c) => creatureValue(s, c))), 0);
    return worth >= 6 ? 4 + worth * 0.3 : -1;
  }
  if (has('bounceNoPlus')) {
    const lost = (who: number) => creaturesOf(s, who).filter((c) => !c.counters).reduce((v, c) => v + (c.isToken ? creatureValue(s, c) : mv(c.def)), 0);
    const diff = foes.reduce((v, q) => v + lost(q.id), 0) - lost(me) * 1.5;
    return s.step === 'main1' && diff > 8 ? 5 + diff / 4 : -1;
  }
  if (has('copyToken') || has('twinflame')) {
    if (!target || target.owner !== me || (has('twinflame') && s.step !== 'main1')) return -1;
    // A second legendary permanent of that name would only go to the graveyard, unless the copy isn't legendary.
    if (target.def.legendary && !eff.some((e) => e.k === 'copyToken' && e.mods.nonLegendary)) return -1;
    return 3.5 + (isCreature(target) ? creatureValue(s, target) : mv(target.def)) * 0.3;
  }
  if (has('surge')) return target && s.step === 'main1' && creaturesOf(s, me).filter((c) => !c.tapped && !c.summoningSick).length >= 2 ? 4 + mv(target.def) : -1;
  if (has('refrain')) {
    const n = a.target?.t === 'player' ? (s.players[a.target.id] as Player).hand.length : 0;
    return n >= 4 && p.hand.length >= 2 ? 4 + n * 0.3 : -1;
  }
  if (has('torrent')) {
    const n = 1 + (p.spellsTurn?.turn === s.turn ? p.spellsTurn.n : 0);
    const worth = foes.flatMap((q) => creaturesOf(s, q.id)).filter((c) => toughness(s, c) <= n).reduce((v, c) => v + creatureValue(s, c), 0);
    return worth > 6 ? 5 + worth * 0.3 : -1;
  }
  if (has('flocking')) return s.step === 'main1' ? 10 : -1;
  if (has('creativeTechnique') || has('piles') || has('calamity')) return 7;
  // Multiverse Reforged.
  const mine = creaturesOf(s, me);
  if (has('factOrFiction')) return 6.5 + (p.hand.length < 4 ? 2 : 0);
  if (has('occultEpiphany')) return (a.x ?? 0) >= 2 ? 4 + (a.x ?? 0) * 0.5 : -1;
  if (has('twilight')) return (a.x ?? 0) >= 5 || (a.x ?? 0) >= 3 ? 4 + (a.x ?? 0) * 0.5 : -1;
  if (has('sunfall')) {
    const theirs = foes.flatMap((q) => creaturesOf(s, q.id)).reduce((v, c) => v + creatureValue(s, c), 0);
    const diff = theirs - mine.reduce((v, c) => v + creatureValue(s, c), 0) * 1.3;
    return diff > 6 ? 6 + diff / 3 : -1;
  }
  if (has('massPolymorph')) {
    // Tokens and small creatures for whatever the library holds.
    const paid = mine.reduce((v, c) => v + (c.isToken ? 0 : mv(c.def)), 0);
    return mine.length >= 2 && p.library.length > 15 && paid / mine.length < 3 ? 5 + mine.length : -1;
  }
  // Hatsune Miku.
  if (has('finale')) {
    const x = a.x ?? 0;
    const found = [...p.library, ...p.graveyard].map((id) => obj(s, id).def).filter((c) => c.type === 'creature' && mv(c) <= x);
    const best = Math.max(0, ...found.map(mv));
    return x >= 10 && s.step === 'main1' ? 14 : best >= 3 && best >= x - 1 ? 4 + best * 0.7 : -1;
  }
  if (has('lifeFromLibrary')) return p.library.length - p.life >= 10 ? 7 : -1;
  if (d.xTargets) return (a.x ?? 0) >= 2 ? 5 + (a.x ?? 0) * 0.5 : -1;
  if (eff.some((e) => e.k === 'gain' && e.who === 'target')) return a.target?.t === 'player' && a.target.id === me && s.players.flatMap((q) => creaturesOf(s, q.id)).length >= 5 ? 3 : -1;
  if (has('gainStat') && has('regrow')) return target && mv(target.def) >= 3 ? 3 + mv(target.def) * 0.5 : -1;
  if (eff[0]?.k === 'populate') return bestToken(s, me) >= 5 ? 3 + bestToken(s, me) * 0.15 : -1;
  if (eff.some((e) => e.k === 'token' && e.xFrom?.of === 'life')) return p.life >= 8 ? 12 : 4;
  // Prismari Performance.
  if (has('spouts')) return -1;
  if (has('poolOne')) return 11;
  if (has('desire')) return 5 + (p.spellsTurn?.turn === s.turn ? p.spellsTurn.n * 2 : 0);
  if (has('castTop')) return x >= 3 && p.library.length > x + 8 ? 4 + x * 0.7 : -1;
  if (has('encoreDiscard')) {
    const mvs = p.hand.filter((id) => id !== a.id && obj(s, id).def.type !== 'land').map((id) => mv(obj(s, id).def));
    const worth = Math.max(0, ...foes.flatMap((q) => creaturesOf(s, q.id)).filter((c) => mvs.some((n) => n >= toughness(s, c))).map((c) => creatureValue(s, c)));
    return worth >= 7 ? 4 + worth * 0.4 : -1;
  }
  if (has('regrowBlast')) {
    if (!target) return -1;
    const n = mv(target.def);
    return 3 + n * 0.4 + foes.flatMap((q) => creaturesOf(s, q.id)).filter((c) => toughness(s, c) <= n).reduce((v, c) => v + creatureValue(s, c), 0) * 0.3;
  }
  // Quantum Quandrix.
  // Theoretical Duplication: cast in answer to a creature spell (respond).
  if (has('duplication')) return -1;
  if (eff[0]?.k === 'draw' && eff[0].xFrom?.of === 'differentPowers') {
    const n = new Set(creaturesOf(s, me).map((c) => creatureStats(s, c)[0])).size;
    return n >= 2 ? 5 + n : -1;
  }
  if (eff.length === 1 && eff[0]!.k === 'addPool') {
    // Seething Song: only for a spell it makes castable this turn.
    const now = manaReady(s, p);
    const made = Object.values(eff[0]!.mana).reduce((n: number, m) => n + (m ?? 0), 0);
    return p.hand.some((id) => id !== a.id && obj(s, id).def.type !== 'land' && obj(s, id).def.type !== 'instant' && mv(obj(s, id).def) > now && mv(obj(s, id).def) <= now - mv(d) + made) ? 9 : -1;
  }
  // Its best use is in answer to something, which the bot can't judge: only with nothing better to do.
  if (has('reproach')) return p.battlefield.filter((id) => obj(s, id).def.type === 'land').length >= 8 ? 0.5 : -1;
  // Only useful against removal or a sweep.
  if (d.altCost?.commander && eff.every((e) => e.k === 'indestructibleAll' || (e.k === 'pumpAll' && !e.power && !!e.keywords?.includes('indestructible')))) return -1;
  return null;
}

function scoreActivate(s: GameState, a: Extract<Action, { type: 'Activate' }>, me: number, level: BotLevel): number {
  const o = obj(s, a.id);
  const ab = (o.def.activated as NonNullable<CardDef['activated']>)[a.ability] as NonNullable<CardDef['activated']>[number];
  const p = s.players[me] as Player;
  const lands = p.battlefield.filter((id) => obj(s, id).def.type === 'land').length;
  const eff = ab.effects;
  const own = a.target?.t === 'object' && obj(s, a.target.id).owner === me ? obj(s, a.target.id) : null;
  // Eldrazi Displacer: a creature of its own that enters again (it comes back tapped, so after combat), or an opponent's big token for good.
  if (eff.some((e) => e.k === 'blinkTarget')) {
    const c = a.target?.t === 'object' ? obj(s, a.target.id) : null;
    if (!c) return -1;
    if (c.owner !== me) return c.isToken && creatureValue(s, c) >= 7 ? 3 + creatureValue(s, c) * 0.2 : -1;
    return s.step === 'main2' && !c.isToken && !c.baseDef && c.def.triggers?.some((t) => t.on === 'etb') ? 2.5 + mv(c.def) * 0.2 : -1;
  }
  const bloom = scoreBloomAbility(s, a, ab, p);
  if (bloom !== null) return bloom;
  // Turtle Power!: its Mutagens, free Treasures, Oozes, doubled counters and the Turtle lands.
  if (ab.tap && !ab.mana && !ab.sacrifice && !ab.sacCreature && o.def.type === 'artifact' && eff.length === 1 && eff[0]!.k === 'treasure') return 6;
  if (eff.some((e) => e.k === 'doubleOn') && ab.sacCreature?.filter?.token) return own && own.counters >= 2 && a.sac !== undefined && creatureValue(s, obj(s, a.sac)) < 4 ? 2 + own.counters * 0.5 : -1;
  if (o.def.type === 'creature' && !ab.tap && !ab.sacrifice && !ab.sacCreature && ab.mana && eff.length === 1 && eff[0]!.k === 'token') return s.step === 'main2' || lands >= 8 ? 3 : -1;
  if (ab.sacCreature?.filter?.token && eff.length === 1 && eff[0]!.k === 'draw') {
    // A Food or another token that does little, never a Treasure or a real body.
    const given = a.sac === undefined ? null : obj(s, a.sac);
    return given && !given.def.mana && (!isCreature(given) || (creatureStats(s, given)[0] <= 1 && creaturesOf(s, me).length > 6)) && lands >= 5 && p.hand.length < 5 ? 2.5 : -1;
  }
  if (ab.sacCreature?.filter?.artifact && eff.length === 1 && eff[0]!.k === 'copyToken') {
    // Tempestra: a Food, Clue or Mutagen for a hasty copy of a good attacker.
    const given = a.sac === undefined ? null : obj(s, a.sac);
    return own && given?.isToken && !isCreature(given) && s.step === 'main1' && creatureValue(s, own) >= 7 ? 3 + creatureValue(s, own) * 0.2 - (given.def.mana ? 1 : 0) : -1;
  }
  if (ab.removeCounter && eff.length === 1 && eff[0]!.k === 'destroy') return a.target?.t === 'object' && !own && o.counters >= 2 && mv(obj(s, a.target.id).def) >= 3 ? 4 + mv(obj(s, a.target.id).def) * 0.4 : -1;
  if (o.def.type === 'land' && eff.length === 1 && eff[0]!.k === 'pump' && eff[0]!.keywords?.some((k) => k === 'unblockable' || k === 'lifelink') && !ab.sacrifice) {
    const least = eff[0]!.keywords.includes('unblockable') ? 4 : 6;
    return own && s.step === 'main1' && !own.tapped && !own.summoningSick && creatureStats(s, own)[0] >= least && lands >= 6 ? 1.5 + creatureStats(s, own)[0] * 0.2 : -1;
  }
  if (eff.length === 1 && eff[0]!.k === 'pumpAll' && !eff[0]!.power && (eff[0]!.keywords?.length ?? 0) >= 3 && !ab.tap) {
    return s.step === 'main1' && !hasKeyword(o, eff[0]!.keywords![0]!) && creaturesOf(s, me).filter((c) => !c.tapped && !c.summoningSick).reduce((n, c) => n + creatureStats(s, c)[0], 0) >= 12 ? 3 : -1;
  }
  if (eff.some((e) => e.k === 'attach')) {
    // Equip: only an unattached Equipment, onto the creature that benefits most.
    const t = a.target;
    if (!t || t.t !== 'object' || o.attachedTo !== undefined) return -1;
    const host = obj(s, t.id);
    const g = o.def.grants ?? {};
    const evasive = g.keywords?.some((k) => k === 'flying' || k === 'trample' || k === 'menace') ? 1 : 0;
    return 3.5 + (g.power ?? 0) * 0.5 + creatureValue(s, host) * 0.1 + evasive;
  }
  // Multiverse Reforged: face-down creatures, Incubators, Maps, Gingerbrutes, Kher Keep and Proteus Staff.
  if (eff.some((e) => e.k === 'faceUp')) return 9;
  // Quandrix Unlimited: a land from hand, cards, counters for what just arrived, and a big token that gets through.
  if (eff.length === 1 && eff[0]!.k === 'putHandUpTo' && eff[0]!.filter?.type === 'land') return p.hand.some((id) => obj(s, id).def.type === 'land') ? 8 : -1;
  if (eff.some((e) => e.k === 'drawLands')) return lands >= 6 ? 3.5 : 1;
  if (eff.some((e) => e.k === 'flashTurn')) return -1;
  if (eff.some((e) => e.k === 'countersEach' && e.filter.creatureNow)) return creaturesOf(s, me).filter((c) => c.enteredTurn === s.turn).length > s.players.flatMap((q) => (q.id === me || q.eliminated ? [] : creaturesOf(s, q.id))).filter((c) => c.enteredTurn === s.turn).length ? 3 : -1;
  if (eff.some((e) => e.k === 'countersEach' && e.all)) return creaturesOf(s, me).some((c) => (c.def.colors ?? ((c.def.cost.G ?? 0) > 0 ? ['G'] : [])).includes('G') && c.enteredTurn === s.turn) ? 3 : -1;
  if (o.def.type === 'creature' && ab.mana && !ab.tap && eff.length === 1 && eff[0]!.k === 'pump' && eff[0]!.keywords?.includes('unblockable'))
    return own && s.step === 'main1' && !own.tapped && !own.summoningSick && !hasKeyword(own, 'unblockable') && creatureStats(s, own)[0] >= 4 ? 2 + creatureStats(s, own)[0] * 0.2 : -1;
  if (eff.some((e) => e.k === 'unlock')) return 6;
  if (eff.some((e) => e.k === 'transform') && o.def.id === 'token:Incubator') return o.counters > 0 ? 4 + o.counters * 0.5 : -1;
  if (eff.some((e) => e.k === 'exploreTarget')) return a.target?.t === 'object' && obj(s, a.target.id).owner === me ? 2.5 : -1;
  if (eff.some((e) => e.k === 'hasteOnlySelf')) return s.step === 'main1' && !o.tapped && o.hasteOnlyTurn !== s.turn ? 0.5 : -1;
  if (o.def.type === 'land' && eff.some((e) => e.k === 'token')) return o.tapped ? -1 : 1;
  // Hatsune Miku: populate, token copies, Halo Fountain, Aetherflux Reservoir, Phyrexian Processor and the graveyard copies.
  if (eff.some((e) => e.k === 'winGame')) return 100;
  if (eff.some((e) => e.k === 'populate')) return bestToken(s, me) > 0 ? 3 + bestToken(s, me) * 0.2 : -1;
  if (eff.some((e) => e.k === 'copyEachToken')) return creaturesOf(s, me).filter((c) => c.isToken).length >= 2 ? 6 : -1;
  if (ab.untapCreatures) return 4;
  if (ab.xPaid) return (o.xPaid ?? 0) > 0 ? 5 : -1;
  if (eff.some((e) => e.k === 'zombieCopy')) return a.target?.t !== 'object' || mv(obj(s, a.target.id).def) >= 3 ? 5 : -1;
  if (o.def.id === 'token:Junk') return s.step === 'main1' ? 5 : -1;
  if (ab.life !== undefined && ab.life >= 20) {
    if (p.life <= ab.life) return -1;
    return a.target?.t === 'player' && a.target.id !== me ? 60 - (s.players[a.target.id] as Player).life * 0.1 : -1;
  }
  if (eff.some((e) => e.k === 'proteus')) {
    // Its own cheap creature for whatever comes next, or an opponent's best one.
    const c = a.target?.t === 'object' ? obj(s, a.target.id) : null;
    if (!c) return -1;
    if (c.owner === me) return !c.isCommander && p.library.length > 15 && (c.isToken || mv(c.def) <= 2) && creatureValue(s, c) < 7 ? 6 - creatureValue(s, c) * 0.2 : -1;
    return creatureValue(s, c) >= 14 ? 3 + creatureValue(s, c) * 0.1 : -1;
  }
  if (ab.crew !== undefined) return creatureStats(s, o)[0] >= 3 && !o.crewed ? 5 : -1;
  if (ab.cycling) return scoreCycling(s, o, ab, p, lands);
  if (ab.levelTo !== undefined) return 4.5;
  // Quantum Quandrix: levels, the Broodmaster's X, all the Nexus's counters, big Fractals, flyers shot down, Snakes and new creatures.
  if (ab.levelUp) return (o.charge ?? 0) < 2 || lands >= 5 ? ((o.charge ?? 0) < 6 ? 3 : -1) : -1;
  if (ab.xTimes && eff.some((e) => e.k === 'monstrosity')) return !o.monstrous && (a.x ?? 0) >= 2 ? 4 + (a.x ?? 0) : -1;
  if (ab.removeChargeAll) return (o.charge ?? 0) >= 4 ? 3 + (o.charge ?? 0) * 0.3 : -1;
  if (ab.xTargetMv && eff.some((e) => e.k === 'fractal')) return (a.x ?? 0) >= 2 ? 3 + (a.x ?? 0) * 0.4 : -1;
  if (ab.fromHand && eff[0]?.k === 'sweep') {
    const hit = s.players.flatMap((q) => (q.eliminated ? [] : creaturesOf(s, q.id))).filter((c) => hasKeyword(c, 'flying') && toughness(s, c) <= (a.x ?? 0));
    const worth = hit.reduce((n, c) => n + (c.owner === me ? -1.3 : 1) * creatureValue(s, c), 0);
    return worth >= 9 ? 3 + worth * 0.3 - (a.x ?? 0) * 0.05 : -1;
  }
  if (eff.some((e) => e.k === 'slither')) return own && s.step === 'main1' && !own.tapped && !own.summoningSick && !hasKeyword(own, 'unblockable') && creatureStats(s, own)[0] >= 3 ? 2 + creatureStats(s, own)[0] * 0.2 : -1;
  if (eff.length === 1 && eff[0]!.k === 'pump' && eff[0]!.keywords?.includes('shroud')) return -1;
  if (o.def.type === 'creature' && ab.tap && !ab.mana && eff.length === 1 && eff[0]!.k === 'token') return 6;
  // Prismari Performance: the Defector's gift, a goaded creature, the Summonings' cards and the Network's counters.
  if (eff.some((e) => e.k === 'giveSelf')) return p.library.length > 5 ? 4 : -1;
  if (eff.some((e) => e.k === 'goadSlip')) return a.target?.t === 'object' ? 2 + creatureValue(s, obj(s, a.target.id)) * 0.2 : -1;
  if (ab.cond?.artifacts && eff.some((e) => e.k === 'regrowAll')) return p.graveyard.filter((id) => isInstant(obj(s, id).def)).length >= 4 ? 7 : -1;
  if (ab.removeChargeX) {
    const now = manaReady(s, p);
    return p.hand.some((id) => obj(s, id).def.type !== 'land' && obj(s, id).def.type !== 'instant' && mv(obj(s, id).def) > now && mv(obj(s, id).def) <= now - 1 + (a.x ?? 0)) ? 9 : -1;
  }
  if (o.def.type === 'land' && ab.tap && eff.length === 1 && eff[0]!.k === 'charge' && o.def.activated?.some((b) => b.removeChargeX)) return s.step === 'main2' && (o.charge ?? 0) < 8 ? 0.3 : -1;
  // Hall of Oracles, Leitmotif Composer, Thunderclap Drake, Magma Opus.
  if (ab.cond?.instantCast && eff.some((e) => e.k === 'counters')) return a.target?.t === 'object' && obj(s, a.target.id).owner === me ? 3 + creatureValue(s, obj(s, a.target.id)) * 0.1 : -1;
  const named = eff.find((e) => e.k === 'unblockNamed');
  if (named?.k === 'unblockNamed') return s.step === 'main1' && s.unblockNamed?.turn !== s.turn && creaturesOf(s, me).some((c) => c.def.name === named.name && !c.tapped && !c.summoningSick) ? 4 : -1;
  if (eff.some((e) => e.k === 'copyNextSpell')) {
    const casts = [...p.command, ...p.battlefield, ...p.graveyard, ...p.exile, ...p.hand].map((id) => obj(s, id)).filter((c) => c.isCommander).reduce((n, c) => n + c.castCount, 0);
    return casts > 0 && p.hand.some((id) => ['instant', 'sorcery'].includes(obj(s, id).def.type) && mv(obj(s, id).def) >= 3 && mv(obj(s, id).def) + 3 <= lands) ? 5 : -1;
  }
  if (ab.fromHand && eff.some((e) => e.k === 'treasure')) return lands < 5 && mv(o.def) > lands + 2 ? 2.5 : -1;
  if (eff.some((e) => e.k === 'encore')) return s.step === 'main1' ? 9 : -1;
  // Quintorius, Loremaster: a spell worth more than the Spirit it costs.
  if (eff.some((e) => e.k === 'playLinkedFree')) return a.target?.t === 'object' && a.sac !== undefined && a.sac !== a.id && mv(obj(s, a.target.id).def) >= 3 ? 4 : -1;
  if (eff.some((e) => e.k === 'loamSelf')) return p.library.length < 12 && p.graveyard.length > 5 ? 6 : -1;
  if (ab.loyalty !== undefined) return scoreLoyalty(s, a, ab, o, me, level);
  if (ab.sacCreature?.permanent || eff.some((e) => ['tokensOfSubject', 'copyCard', 'revealUntil', 'untapTarget', 'pump'].includes(e.k))) {
    const own = scoreArtifactCost(s, a, ab, o, p, me);
    if (own !== null) return own;
  }
  if (eff.some((e) => e.k === 'ramp')) return 10;
  if (eff.some((e) => e.k === 'draw')) return lands >= 6 || o.def.mana ? (ab.sacrifice && o.def.mana && lands < 6 ? -1 : 3) : 3.5;
  if (eff.some((e) => e.k === 'damage')) {
    const t = a.target;
    if (!t) return -1;
    if (t.t === 'player') {
      if (t.id === me) return -1;
      const low = lowestLifeOpponent(s, me);
      return low && low.id === t.id ? 2.5 : -1;
    }
    const target = obj(s, t.id);
    if (target.owner === me) return -1;
    const dmg = eff.find((e) => e.k === 'damage');
    if (dmg && dmg.k === 'damage' && dmg.n >= toughness(s, target)) return 3 + creatureValue(s, target) * 0.3 + (level === 2 ? 1 : 0);
    return -1;
  }
  if (eff.some((e) => e.k === 'counters')) return 3;
  return -1;
}

/** Abilities that give up an artifact, copy a card from the graveyard or untap a creature (Lorehold Legacies). Null: score it like any other. */
function scoreArtifactCost(s: GameState, a: Extract<Action, { type: 'Activate' }>, ab: NonNullable<CardDef['activated']>[number], o: GameObject, p: Player, me: number): number | null {
  const eff = ab.effects;
  const target = a.target?.t === 'object' ? obj(s, a.target.id) : null;
  if (eff.some((e) => e.k === 'tokensOfSubject')) return a.from !== undefined ? 5 + mv(obj(s, a.from).def) * 0.5 : -1;
  if (eff.some((e) => e.k === 'copyCard')) return target && s.step === 'main1' ? 4 + creatureValue(s, target) * 0.3 : -1;
  // A creature that taps for an ability, not one that merely attacked.
  if (eff.some((e) => e.k === 'untapTarget')) return target && target.owner === me && target.tapped && target.def.activated?.some((x) => x.tap && !x.sacrifice) ? 3 : -1;
  // Hellkite Igniter: X is the number of artifacts, so only with enough of them.
  if (!ab.sacCreature?.permanent) return eff.some((e) => e.k === 'pump' && e.xFrom) && s.step === 'main1' && !o.tapped && p.battlefield.filter((id) => isArtifact(obj(s, id).def)).length >= 3 ? 2.5 : null;
  if (a.sac === undefined || a.sac === a.id) return -1;
  const fuel = obj(s, a.sac);
  const paid = fuel.isToken ? 1 : mv(fuel.def) + 1;
  if (eff.some((e) => e.k === 'revealUntil')) return paid <= 2 && p.life > 12 && p.library.length > 10 ? 4 : -1;
  const dmg = ab.sacCreature.mv ? mv(fuel.def) : 0;
  if (dmg && a.target?.t === 'player') return a.target.id !== me && (s.players[a.target.id] as Player).life <= dmg ? 9 : -1;
  if (dmg && target && target.owner !== me && !isArtifact(target.def) && dmg >= toughness(s, target)) return creatureValue(s, target) > paid * 2 ? 3 : -1;
  return -1;
}

/** Cycling and landcycling: only cards the bot can't use well now, and never a land it still needs. */
function scoreCycling(s: GameState, o: GameObject, ab: NonNullable<CardDef['activated']>[number], p: Player, lands: number): number {
  const landsInHand = p.hand.filter((id) => id !== o.id && obj(s, id).def.type === 'land').length;
  if (ab.effects.some((e) => e.k === 'ramp')) return lands < 6 && landsInHand === 0 ? 3 : -1;
  if (ab.effects.some((e) => e.k === 'destroyArtEnch')) {
    // Dismantling Wave: only when opponents lose clearly more artifacts and enchantments.
    const count = (q: Player) => q.battlefield.filter((id) => { const d = obj(s, id).def; return isArtifact(d) || d.type === 'enchantment'; }).length;
    const theirs = s.players.filter((q) => q.id !== p.id && !q.eliminated).reduce((n, q) => n + count(q), 0);
    return theirs >= count(p) + 3 ? 4 : -1;
  }
  if (o.def.type === 'land') return lands >= 5 && (p.landsPlayed > 0 || landsInHand > 0) ? 1.5 : -1;
  return mv(o.def) > lands + 2 ? 1.5 : -1;
}

/** Planeswalker abilities: plus abilities that do something, minus abilities that kill a threat. */
function scoreLoyalty(
  s: GameState,
  a: Extract<Action, { type: 'Activate' }>,
  ab: NonNullable<CardDef['activated']>[number],
  o: GameObject,
  me: number,
  level: BotLevel,
): number {
  const eff = ab.effects;
  const t = a.target;
  const target = t?.t === 'object' ? obj(s, t.id) : null;
  const hurts = eff.some((e) => ['damage', 'destroy', 'exile', 'bounce'].includes(e.k));
  if (eff.some((e) => e.k === 'exile') && eff.some((e) => e.k === 'revealUntil')) {
    // Jace, Multiverse Architect: a token or a small creature for the next one in the library.
    if (!target || target.isCommander || o.loyalty < 4 || (s.players[me] as Player).library.length < 15) return -1;
    return (target.isToken || mv(target.def) <= 2) && creatureValue(s, target) < 7 ? 7 - creatureValue(s, target) * 0.1 : -1;
  }
  const sweep = eff.find((e) => e.k === 'destroyAll');
  if (sweep?.k === 'destroyAll') {
    // Elspeth, Sun's Champion.
    const worth = (q: Player) => creaturesOf(s, q.id).filter((c) => matches(s, c, sweep.filter)).reduce((v, c) => v + creatureValue(s, c), 0);
    const diff = s.players.filter((q) => q.id !== me && !q.eliminated).reduce((v, q) => v + worth(q), 0) - worth(s.players[me] as Player) * 1.3;
    return diff > 14 ? 6 + diff / 6 : -1;
  }
  if (eff.some((e) => e.k === 'emblem' && e.name === 'elspeth')) return creaturesOf(s, me).length >= 3 ? 12 : 5;
  // Jaya Ballard: her mana with a spell to pay for, her emblem with something to cast, or a fresh hand.
  const mine = s.players[me] as Player;
  if (eff.some((e) => e.k === 'emblem' && e.name === 'jaya')) return mine.graveyard.filter((id) => isInstant(obj(s, id).def)).length >= 2 ? 12 : 4;
  if (eff.some((e) => e.k === 'addPool' && e.only)) return mine.hand.some((id) => isInstant(obj(s, id).def) && mv(obj(s, id).def) >= 3 && kindOf(obj(s, id).def) !== 'counter' && mv(obj(s, id).def) <= manaReady(s, mine) + 3) ? 7 : 2;
  if (eff.some((e) => e.k === 'rummageAny')) return 2.5;
  if (hurts) {
    if (t?.t === 'player') return t.id === me ? -1 : 2.5;
    if (!target || target.owner === me) return -1;
    const val = creatureValue(s, target) + (level === 2 ? threat(s, me, target.owner) * 0.15 : 0);
    const dmg = eff.find((e) => e.k === 'damage');
    if (dmg && dmg.k === 'damage' && dmg.n < toughness(s, target)) return -1;
    return val >= 6 ? 5 + val * 0.5 : -1;
  }
  if (eff.some((e) => e.k === 'draw' || e.k === 'ramp' || e.k === 'treasure' || e.k === 'token')) return 6 + (ab.loyalty ?? 0) * 0.2;
  if (eff.some((e) => e.k === 'counters' || e.k === 'pump')) return target && target.owner === me ? 4.5 : -1;
  if (eff.some((e) => e.k === 'regrow' || e.k === 'reanimate')) return 5;
  // Quintorius, History Chaser: double strike before an attack with enough Spirits.
  const all = eff.find((e) => e.k === 'pumpAll');
  if (all?.k === 'pumpAll' && all.filter && s.step === 'main1') return creaturesOf(s, me).filter((c) => !c.tapped && !c.summoningSick && matches(s, c, all.filter)).length >= 3 ? 6 : -1;
  // Anything else: use plus and zero abilities to build loyalty, but never spend loyalty on nothing.
  return (ab.loyalty ?? 0) >= 0 && o.loyalty < 8 ? 2 : -1;
}

// ---------------------------------------------------------------------------
// Combat
// ---------------------------------------------------------------------------

function canBeBlockedBy(s: GameState, atk: GameObject, blocker: GameObject): boolean {
  if (blocker.tapped) return false;
  if (hasKeyword(atk, 'unblockable')) return false;
  if (hasKeyword(atk, 'noWalls') && (blocker.def.typeLine ?? '').includes('Wall')) return false;
  if (hasKeyword(atk, 'flying') && !hasKeyword(blocker, 'flying') && !hasKeyword(blocker, 'reach')) return false;
  return true;
}

/** Would `blocker` kill `atk` in combat, and would it survive? */
function duel(s: GameState, atk: GameObject, blocker: GameObject): { kills: boolean; survives: boolean } {
  const ap = power(s, atk);
  const bp = power(s, blocker);
  const at = toughness(s, atk);
  const bt = toughness(s, blocker);
  const aFirst = hasKeyword(atk, 'firstStrike') || hasKeyword(atk, 'doubleStrike');
  const bFirst = hasKeyword(blocker, 'firstStrike') || hasKeyword(blocker, 'doubleStrike');
  const bKills = bp > 0 && (bp >= at || hasKeyword(blocker, 'deathtouch'));
  const aKills = ap > 0 && (ap >= bt || hasKeyword(atk, 'deathtouch'));
  let kills = bKills;
  let survives = !aKills;
  if (aFirst && !bFirst && aKills) kills = false; // attacker strikes first and kills the blocker
  if (bFirst && !aFirst && bKills) survives = true; // blocker strikes first and kills the attacker
  return { kills, survives };
}

/** `at`: attack this player instead of the bot's own choice (the lookahead bot compares them). */
export function declareAttackers(s: GameState, actions: Action[], me: number, level: BotLevel, at?: number): Action {
  const attacks = actions.filter((a): a is Extract<Action, { type: 'Attack' }> => a.type === 'Attack');
  // A creature that must attack (or is goaded, or Territorial Hellkite) leaves no way to stop: attack the weakest player with it.
  const done: Action =
    actions.find((a) => a.type === 'DoneAttacking') ??
    ((attacks.filter((a) => { const o = obj(s, a.id); return hasKeyword(o, 'mustAttack') || !!o.goaded || o.mustAttackP?.turn === s.turn; }).sort((x, y) => (s.players[x.target] as Player).life - (s.players[y.target] as Player).life)[0] ?? attacks[0]) as Action);
  if (attacks.length === 0) return done;

  const declared = new Set((s.combat?.attackers ?? []).map((a) => a.id));
  const p = s.players[me] as Player;

  // Choose the target first, then attackers that are safe or favourable against it.
  const attackerIds = [...new Set(attacks.map((a) => a.id))];
  const attackers = attackerIds.map((id) => obj(s, id));
  const totalPower = attackers.reduce((n, o) => n + power(s, o), 0) + [...declared].reduce((n, id) => n + power(s, obj(s, id)), 0);

  const target = at ?? chooseAttackTarget(s, me, level, totalPower);
  if (target === null) return done;
  const defender = s.players[target] as Player;
  const blockers = creaturesOf(s, target).filter((b) => !b.tapped);

  // Level 2 keeps blockers home against the strongest other board when life is low.
  let homeGuard = 0;
  if (level === 2) {
    const incoming = s.players
      .filter((q) => !q.eliminated && q.id !== me)
      .reduce((m, q) => Math.max(m, creaturesOf(s, q.id).reduce((n, o) => n + power(s, o), 0)), 0);
    if (incoming >= p.life * 0.5) homeGuard = 1;
  }
  const remaining = attackers.filter((o) => !declared.has(o.id)).sort((a, b) => power(s, b) - power(s, a));
  const mayAttack = remaining.filter((atk, i) => {
    if (power(s, atk) <= 0) return false;
    if (homeGuard && remaining.length - i <= homeGuard && !hasKeyword(atk, 'vigilance') && defender.life > totalPower) return false;
    const can = blockers.filter((b) => canBeBlockedBy(s, atk, b));
    if (can.length === 0) return true;
    // All-in when the defender would be dead or nearly so.
    if (totalPower >= defender.life) return true;
    // Safe if no blocker kills it, or any kill is a trade that costs the defender more.
    return can.every((b) => {
      const r = duel(s, atk, b);
      return !r.kills || (!r.survives && creatureValue(s, atk) <= creatureValue(s, b));
    });
  });
  const next = mayAttack[0];
  if (!next) return done;
  // Short of lethal on the player, the smallest safe attacker that can finish one of their planeswalkers attacks it instead.
  if (totalPower < defender.life) {
    const already = new Map<number, number>();
    for (const a of s.combat?.attackers ?? []) if (a.pw !== undefined) already.set(a.pw, (already.get(a.pw) ?? 0) + power(s, obj(s, a.id)));
    for (const atk of [...mayAttack].reverse()) {
      const hit = attacks.find((a) => a.id === atk.id && a.target === target && a.pw !== undefined && power(s, atk) + (already.get(a.pw) ?? 0) >= obj(s, a.pw).loyalty && (already.get(a.pw) ?? 0) < obj(s, a.pw).loyalty);
      if (hit) return hit;
    }
  }
  return attacks.find((a) => a.id === next.id && a.target === target && a.pw === undefined) ?? done;
}

function chooseAttackTarget(s: GameState, me: number, level: BotLevel, totalPower: number): number | null {
  const opponents = s.players.filter((q) => !q.eliminated && q.id !== me);
  if (opponents.length === 0) return null;
  let best = opponents[0] as Player;
  let bestScore = -Infinity;
  for (const q of opponents) {
    let score = -q.life * 0.5;
    if (totalPower >= q.life) score += 100;
    if (level === 2) {
      const open = creaturesOf(s, q.id).filter((b) => !b.tapped).length;
      score += threat(s, me, q.id) * 0.4 - open * 2;
      // Commander damage is cumulative: keep pressure on a player who has taken some.
      for (const id of (s.players[me] as Player).battlefield) {
        const o = obj(s, id);
        if (o.isCommander) score += (q.commanderDamage[o.id] ?? 0) * 0.8;
      }
    } else {
      score -= creaturesOf(s, q.id).filter((b) => !b.tapped).length * 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = q;
    }
  }
  return best.id;
}

function declareBlockers(s: GameState, actions: Action[], me: number): Action {
  // One creature on an attacker with menace: the blocks can't be finished before a second one joins or it is taken back.
  const back = actions.find((a) => a.type === 'Unblock');
  const done = (actions.find((a) => a.type === 'DoneBlocking') ?? back) as Action;
  const blocks = actions.filter((a): a is Extract<Action, { type: 'Block' }> => a.type === 'Block');
  const combat = s.combat;
  if (!combat || blocks.length === 0) return done;
  const p = s.players[me] as Player;

  const alreadyBlocked = new Set(combat.blocks.map((b) => b.attacker));
  if (back) {
    const lone = combat.blocks.find((b) => b.blocker === back.blocker)?.attacker;
    const joins = blocks.filter((b) => b.attacker === lone).sort((a, b) => power(s, obj(s, b.blocker)) - power(s, obj(s, a.blocker)) || creatureValue(s, obj(s, a.blocker)) - creatureValue(s, obj(s, b.blocker)));
    return joins[0] ?? done;
  }
  const attackers = combat.attackers.filter((a) => a.target === me).map((a) => obj(s, a.id));
  const atPw = new Set(combat.attackers.filter((a) => a.target === me && a.pw !== undefined).map((a) => a.id));
  const unblockedDamage = attackers.filter((a) => !alreadyBlocked.has(a.id) && !atPw.has(a.id)).reduce((n, a) => n + power(s, a), 0);
  const cmdDanger = (a: GameObject) => a.isCommander && (p.commanderDamage[a.id] ?? 0) + power(s, a) >= 21;
  const lethal = unblockedDamage >= p.life;

  let best: Action | null = null;
  let bestScore = 0;
  for (const b of blocks) {
    if (alreadyBlocked.has(b.attacker)) continue;
    const atk = obj(s, b.attacker);
    const blocker = obj(s, b.blocker);
    if (hasKeyword(atk, 'menace')) {
      // It takes two: worth it when they kill it together, or when the damage would be lethal.
      const second = blocks.filter((x) => x.attacker === b.attacker && x.blocker !== b.blocker).map((x) => obj(s, x.blocker)).sort((x, y) => power(s, y) - power(s, x))[0];
      if (!second) continue;
      const kills = power(s, blocker) + power(s, second) >= creatureStats(s, atk)[1] - atk.damage;
      const lost = Math.max(creatureValue(s, blocker), creatureValue(s, second));
      const score = kills ? 4 + creatureValue(s, atk) - lost : lethal || cmdDanger(atk) ? 1 + power(s, atk) - (creatureValue(s, blocker) + creatureValue(s, second)) * 0.1 : 0;
      if (score > bestScore) {
        bestScore = score;
        best = b;
      }
      continue;
    }
    const r = duel(s, atk, blocker);
    let score = 0;
    if (r.kills && r.survives) score = 10 + creatureValue(s, atk);
    else if (r.kills) {
      // Trade when the attacker is worth at least as much.
      const diff = creatureValue(s, atk) - creatureValue(s, blocker);
      if (diff >= -1) score = 4 + diff;
    } else if (r.survives) score = 2; // safe block that stops damage
    if ((lethal || cmdDanger(atk)) && score <= 0) score = 1 + power(s, atk) - creatureValue(s, blocker) * 0.1; // chump
    if (p.life - unblockedDamage <= 8 && score <= 0) score = 0.5 + power(s, atk) * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best ?? done;
}

export type { Target };
