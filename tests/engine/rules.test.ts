import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { buildDeck } from '../../src/data/library';
import { createGame, creatureStats, hasKeyword, legalActions, type Action, type CardDef, type GameState, type Target } from '../../src/engine';
import { act, attack, basic, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// The general rules of docs/rules-gaps.md, with their Comprehensive Rules numbers (6 November 2026).
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  return d;
};
const at = (id: number): Target => ({ t: 'object', id });
const seat = (id: number): Target => ({ t: 'player', id });
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const free = (d: CardDef): CardDef => ({ ...d, cost: { generic: 0 } });
const pass = (s: GameState) => act(s, { type: 'PassPriority' });
const zap = (n: number): CardDef => spell(`Zap ${n}`, 'instant', { generic: 0 }, { target: 'any', effects: [{ k: 'damage', n }] });
const goal = (s: GameState) => s.upToAsks[0]?.goal;
const pickFirst = (s: GameState) => act(s, legalActions(s)[0]!);
/** Passes (and takes the engine's picks) until `stop`. */
function run(s: GameState, stop: (s: GameState) => boolean): GameState {
  for (let n = 0; n < 200 && !stop(s); n++) {
    const legal = legalActions(s);
    s = act(s, legal.find((a) => a.type === 'PassPriority' || a.type === 'DoneAttacking' || a.type === 'DoneBlocking' || a.type === 'PassMain') ?? legal[0]!);
  }
  expect(stop(s)).toBe(true);
  return s;
}
const aura = (name: string, more: Partial<CardDef> = {}): CardDef => ({ ...creature(name, 0, 0), type: 'enchantment', typeLine: 'Enchantment — Aura', cost: { generic: 0 }, attach: 'creature', ...more });

describe('damage and life', () => {
  it('702.16: protection from a colour uses the card\'s colours, from its cost too', () => {
    const s = blankGame();
    const dragon = give(s, 1, card('Stormbreath Dragon'), 'battlefield');
    const swords = give(s, 0, free(card('Swords to Plowshares')));
    expect(card('Swords to Plowshares').colors).toBeUndefined();
    s.objects[swords]!.def = card('Swords to Plowshares');
    giveLands(s, 0, ['W']);
    expect(legalActions(s).some((a) => a.type === 'Cast' && a.id === swords && JSON.stringify(a.target) === JSON.stringify(at(dragon)))).toBe(false);
  });

  it('"each opponent loses 1 life and you gain 1 life" gains it once; Gray Merchant gains the total', () => {
    let s = blankGame();
    s = cast(s, give(s, 0, spell('Drain', 'sorcery', { generic: 0 }, { effects: [{ k: 'drain', n: 1 }] })));
    expect(s.players.map((p) => p.life)).toEqual([41, 39, 39, 39]);
    s = blankGame();
    s = cast(s, give(s, 0, free({ ...card('Gray Merchant of Asphodel'), cost: { generic: 0 } })));
    const lost = 40 - s.players[1]!.life;
    expect(s.players[0]!.life).toBe(40 + 3 * lost);
  });

  it('120.3f, 702.2b: lifelink and deathtouch work on damage that is not combat damage', () => {
    let s = blankGame();
    const pinger = give(s, 0, { ...creature('Pinger', 1, 1), keywords: ['lifelink', 'deathtouch'], activated: [{ tap: true, target: 'any', effects: [{ k: 'damage', n: 1 }] }] }, 'battlefield', { ready: true });
    const big = give(s, 1, creature('Big', 9, 9), 'battlefield');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === pinger && JSON.stringify(a.target) === JSON.stringify(at(big)))));
    expect(s.players[1]!.graveyard).toContain(big);
    expect(s.players[0]!.life).toBe(41);
  });

  it('120.3c: damage to a planeswalker that is a creature marks damage and removes loyalty', () => {
    let s = blankGame();
    const pw = give(s, 1, { ...creature('Walker', 0, 0), type: 'planeswalker', typeLine: 'Legendary Planeswalker — Test', loyalty: 6 }, 'battlefield');
    s.objects[pw]!.animated = true;
    s.objects[pw]!.tmpBase = [5, 5];
    s = cast(s, give(s, 0, zap(2)), at(pw));
    expect(s.objects[pw]).toMatchObject({ damage: 2, loyalty: 4 });
  });

  it('122.1c: one shield counter prevents one damage event', () => {
    let s = blankGame();
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    s.objects[bear]!.shield = 1;
    s = cast(s, give(s, 0, zap(5)), at(bear));
    expect(s.objects[bear]).toMatchObject({ shield: 0, damage: 0 });
    s = cast(s, give(s, 0, zap(5)), at(bear));
    expect(s.players[1]!.graveyard).toContain(bear);
  });

  it('616.1: when a shield counter and another effect could both prevent damage, the shield is kept', () => {
    let s = blankGame();
    const bear = give(s, 1, creature('Bear', 2, 2), 'battlefield');
    s.objects[bear]!.shield = 1;
    s.objects[bear]!.dmgToCounters = s.turn;
    s = cast(s, give(s, 0, zap(3)), at(bear));
    expect(s.objects[bear]).toMatchObject({ shield: 1, damage: 0, counters: 3 });
  });
});

describe('triggers', () => {
  it('603.4: an "if" condition is checked again as the ability resolves', () => {
    const make = () => {
      const s = blankGame();
      give(s, 0, { ...creature('Watcher', 1, 1), triggers: [{ on: 'endStep', cond: { hasArtifact: true }, effects: [{ k: 'gain', n: 5 }] }] }, 'battlefield');
      const rock = give(s, 0, { ...creature('Rock', 0, 0), type: 'artifact', typeLine: 'Artifact' }, 'battlefield');
      return { s: run(s, (x) => x.stack.length > 0), rock };
    };
    expect(resolveAll(make().s).players[0]!.life).toBe(45);
    const { s, rock } = make();
    s.players[0]!.battlefield = s.players[0]!.battlefield.filter((x) => x !== rock);
    s.players[0]!.graveyard.push(rock);
    expect(resolveAll(s).players[0]!.life).toBe(40);
  });

  it('603.10a: creatures that die together all see each other die', () => {
    let s = blankGame();
    for (let k = 0; k < 3; k++) give(s, 0, card('Zulaport Cutthroat'), 'battlefield');
    s = resolveAll(cast(s, give(s, 0, spell('Sweep', 'sorcery', { generic: 0 }, { effects: [{ k: 'sweep', n: 5 }] }))));
    expect(s.players[1]!.life).toBe(40 - 9);
    expect(s.players[0]!.life).toBe(40 + 9);
  });

  it('603.6a: creatures that enter together all see each other enter', () => {
    let s = blankGame();
    const watcher = { ...creature('Watcher', 1, 1), triggers: [{ on: 'creatureEtb' as const, other: true, effects: [{ k: 'gain' as const, n: 1 }] }] };
    const [a, b] = [give(s, 0, watcher, 'graveyard'), give(s, 0, watcher, 'graveyard')];
    s = cast(s, give(s, 0, spell('Return', 'sorcery', { generic: 0 }, { effects: [{ k: 'reanimateAll' }] } as never)));
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining([a, b]));
    expect(s.players[0]!.life).toBe(42);
  });

  it('603.3b: you choose the order of your own simultaneous triggers', () => {
    let s = blankGame();
    give(s, 0, { ...creature('Lifer', 1, 1), triggers: [{ on: 'endStep', effects: [{ k: 'gain', n: 1 }] }] }, 'battlefield');
    give(s, 0, { ...creature('Drawer', 1, 1), triggers: [{ on: 'endStep', effects: [{ k: 'draw', n: 1 }] }] }, 'battlefield');
    s = run(s, (x) => goal(x) === 'triggerOrder');
    const [first, second] = s.upToAsks[0]!.names!;
    expect([first, second].sort()).toEqual(['Drawer, then Lifer', 'Lifer, then Drawer']);
    const top = (g: GameState) => g.stack.at(-1)!.sourceName;
    expect(top(act(s, { type: 'UpToChoice', x: 0 }))).toBe(first!.split(',')[0]);
    expect(top(act(s, { type: 'UpToChoice', x: 1 }))).toBe(second!.split(',')[0]);
  });

  it('603.3b: with three triggers each place is chosen; identical ones are not asked about', () => {
    let s = blankGame();
    for (const n of ['A', 'B', 'C']) give(s, 0, { ...creature(n, 1, 1), triggers: [{ on: 'endStep', effects: [{ k: 'gain', n: 1 }] }] }, 'battlefield');
    s = run(s, (x) => goal(x) === 'triggerOrder');
    const byName = (g: GameState, n: string) => act(g, { type: 'UpToChoice', x: g.upToAsks[0]!.names!.findIndex((x) => x.endsWith(`: ${n}`)) });
    s = byName(s, 'B');
    const last = s.upToAsks[0]!.names!.findIndex((x) => x.startsWith('C,'));
    s = act(s, { type: 'UpToChoice', x: last });
    expect(s.stack.map((i) => i.sourceName).reverse()).toEqual(['B', 'C', 'A']);
    s = blankGame();
    for (let k = 0; k < 2; k++) give(s, 0, { ...creature('Same', 1, 1), triggers: [{ on: 'endStep', effects: [{ k: 'gain', n: 1 }] }] }, 'battlefield');
    s = run(s, (x) => x.stack.length === 2);
    expect(s.upToAsks).toHaveLength(0);
  });

  it('726.2: the monarch draws and loses the crown through triggers; 726.4: a monarch who leaves passes it on', () => {
    let s = blankGame();
    s.players[1]!.monarch = true;
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    s = attack(s, [bear], 1);
    expect(s.players[1]!.monarch).toBe(true);
    expect(s.stack.map((i) => i.sourceName)).toEqual(['The monarch']);
    s = resolveAll(s);
    expect(s.players[0]!.monarch).toBe(true);
    s = blankGame();
    s.players[2]!.monarch = true;
    s = cast(s, give(s, 0, zap(50)), seat(2));
    expect(s.players[2]!.eliminated).toBe(true);
    expect(s.players[0]!.monarch).toBe(true);
  });

  it('603.7: "sacrifice it at the beginning of the next end step" uses the stack', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s.objects[bear]!.sacEnd = true;
    s = run(s, (x) => x.stack.length > 0);
    expect(s.players[0]!.battlefield).toContain(bear);
    s = resolveAll(s);
    expect(s.players[0]!.graveyard).toContain(bear);
  });

  it('702.62a: suspend counts down with a trigger in your upkeep, and casts with another', () => {
    let s = blankGame();
    const ogre = give(s, 1, creature('Ogre', 3, 3, { cost: { generic: 4 } }), 'hand');
    s.players[1]!.hand = [];
    s.players[1]!.exile = [ogre];
    s.players[1]!.suspended = [{ id: ogre, time: 1 }];
    s = run(s, (x) => x.active === 1 && x.stack.length > 0);
    expect(s.window).toBe('upkeep');
    s = pass(pass(pass(pass(s))));
    expect(s.players[1]!.suspended).toBeUndefined();
    expect(s.stack).toHaveLength(1);
    s = run(s, (x) => x.players[1]!.battlefield.includes(ogre));
    expect(s.objects[ogre]!.tempKeywords).toContain('haste');
  });

  it('Howling Mine draws with a trigger, for that player, only while untapped', () => {
    const s0 = blankGame();
    const mine = give(s0, 0, { ...creature('Howling Mine', 0, 0), type: 'artifact', typeLine: 'Artifact', howling: true }, 'battlefield');
    const s = run(s0, (x) => x.active === 1 && x.window === 'draw' && x.stack.length > 0);
    expect(s.players[1]!.hand).toHaveLength(1);
    expect(resolveAll(s).players[1]!.hand).toHaveLength(2);
    s.objects[mine]!.tapped = true;
    expect(resolveAll(s).players[1]!.hand).toHaveLength(1);
  });
});

describe('combat', () => {
  const strike = (s: GameState, id: number, blockers: number[]): GameState => {
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    for (const b of blockers) s = act(s, { type: 'Block', blocker: b, attacker: id });
    while (s.combat?.pendingDefenders.length) s = act(s, { type: 'DoneBlocking' });
    return s;
  };

  it('510.1c: the attacker divides damage among its blockers', () => {
    let s = blankGame();
    const big = give(s, 0, creature('Big', 5, 9), 'battlefield', { ready: true });
    const [a, b] = [give(s, 1, creature('A', 0, 4), 'battlefield'), give(s, 1, creature('B', 0, 4), 'battlefield')];
    s = strike(s, big, [a, b]);
    expect(s.upToAsks[0]).toMatchObject({ what: 'divide', goal: 'combatDamage', player: 0, n: 5 });
    // The engine kills one and puts the rest on the other.
    const auto = run(s, (x) => !x.upToAsks.length);
    expect(auto.players[1]!.graveyard).toHaveLength(1);
    s = act(act(s, { type: 'UpToChoice', id: a, x: 2 }), { type: 'UpToChoice', id: b, x: 3 });
    expect([a, b].map((x) => s.objects[x]!.damage)).toEqual([2, 3]);
  });

  it('702.19b: trample goes over only once each blocker has lethal damage, and may stay on the blocker', () => {
    let s = blankGame();
    const big = give(s, 0, creature('Big', 5, 9, { keywords: ['trample'] }), 'battlefield', { ready: true });
    const a = give(s, 1, creature('A', 0, 2), 'battlefield');
    s = strike(s, big, [a]);
    expect(legalActions(s).some((x) => x.type === 'UpToChoice' && x.id === -2)).toBe(false);
    expect(act(s, { type: 'UpToChoice', id: a, x: 5 }).players[1]!.life).toBe(40);
    s = act(s, { type: 'UpToChoice', id: a, x: 2 });
    s = act(s, { type: 'UpToChoice', id: -2, x: 3 });
    expect(s.players[1]!.life).toBe(37);
  });

  it('510.4: first strike has its own step, with triggers and priority before regular damage', () => {
    let s = blankGame();
    const fast = give(s, 0, { ...creature('Fast', 2, 2, { keywords: ['doubleStrike'] }), triggers: [{ on: 'combatDamage', effects: [{ k: 'countersSelf', n: 1 }] }] }, 'battlefield', { ready: true });
    s = strike(s, fast, []);
    expect(s.players[1]!.life).toBe(38);
    expect(s.window).toBe('firstStrike');
    expect(s.stack).toHaveLength(1);
    s = resolveAll(s);
    expect(s.players[1]!.life).toBe(35);
  });

  it('508.1m, 509.1i: attack and block triggers wait until the declaration is over', () => {
    let s = blankGame();
    const a = give(s, 0, { ...creature('A', 1, 1), triggers: [{ on: 'attacks', effects: [{ k: 'gain', n: 1 }] }] }, 'battlefield', { ready: true });
    const b = give(s, 0, creature('B', 1, 1), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    s = act(s, { type: 'Attack', id: a, target: 1 });
    expect(s.stack).toHaveLength(0);
    expect(legalActions(s).some((x) => x.type === 'Cast' || x.type === 'Activate')).toBe(false);
    s = act(s, { type: 'Attack', id: b, target: 1 });
    s = act(s, { type: 'DoneAttacking' });
    expect(s.stack).toHaveLength(1);
  });

  it('702.111b: a menace attacker needs two blockers; a lone one can only be taken back or joined', () => {
    let s = blankGame();
    const m = give(s, 0, creature('Menacer', 3, 3, { keywords: ['menace'] }), 'battlefield', { ready: true });
    const [x, y] = [give(s, 1, creature('X', 1, 1), 'battlefield'), give(s, 1, creature('Y', 1, 1), 'battlefield')];
    s = act(s, { type: 'PassMain' });
    s = act(act(s, { type: 'Attack', id: m, target: 1 }), { type: 'DoneAttacking' });
    s = act(s, { type: 'Block', blocker: x, attacker: m });
    expect(legalActions(s).map((a) => a.type).sort()).toEqual(['Block', 'Unblock']);
    expect(act(s, { type: 'Unblock', blocker: x } as Action).combat!.blocks).toHaveLength(0);
    s = act(s, { type: 'Block', blocker: y, attacker: m });
    expect(legalActions(s).some((a) => a.type === 'DoneBlocking')).toBe(true);
    // With one possible blocker it can't be blocked at all.
    s = blankGame();
    const n = give(s, 0, creature('Menacer', 3, 3, { keywords: ['menace'] }), 'battlefield', { ready: true });
    give(s, 1, creature('X', 1, 1), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = act(act(s, { type: 'Attack', id: n, target: 1 }), { type: 'DoneAttacking' });
    expect(s.combat?.blocks ?? []).toHaveLength(0);
    expect(legalActions(s).some((a) => a.type === 'Block')).toBe(false);
  });

  it('702.49: ninjutsu uses the stack', () => {
    let s = blankGame();
    const scout = give(s, 0, creature('Scout', 1, 1), 'battlefield', { ready: true });
    const ninja = give(s, 0, { ...creature('Ninja', 3, 3), ninjutsu: { generic: 0 } }, 'hand');
    s = strike(s, scout, []);
    s = act(s, find(s, (a) => a.type === 'Ninjutsu'));
    expect(s.players[0]!.hand).toEqual([ninja, scout]);
    expect(s.stack).toHaveLength(1);
    s = resolveAll(s);
    expect(s.players[1]!.life).toBe(37);
  });

  it('every extra combat phase happens', () => {
    let s = blankGame();
    for (let k = 0; k < 5; k++) s = cast(s, give(s, 0, spell('More', 'sorcery', { generic: 0 }, { effects: [{ k: 'extraCombat' }] } as never)));
    expect(s.extraCombats).toBe(5);
  });
});

describe('the turn', () => {
  const quick = (seatNo: number) => (s: GameState) => {
    giveLands(s, seatNo, ['R']);
    return give(s, seatNo, spell('Quick', 'instant', { generic: 0, R: 1 }, { target: 'any', effects: [{ k: 'damage', n: 3 }] }));
  };

  it('500.2: opponents get priority before a main phase ends, and at the beginning and end of combat', () => {
    let s = blankGame();
    quick(1)(s);
    const seen: string[] = [];
    const attacker = give(s, 0, creature('Bear', 2, 2), 'battlefield', { ready: true });
    s = act(s, { type: 'PassMain' });
    for (let n = 0; n < 60 && s.active === 0; n++) {
      if (s.window && s.decider === 1) seen.push(s.window);
      const legal = legalActions(s);
      s = act(s, legal.find((a) => a.type === 'Attack' && a.id === attacker && a.target === 1) ?? legal.find((a) => a.type === 'PassPriority') ?? legal.at(-1)!);
    }
    expect(seen).toEqual(['main', 'combat', 'attack', 'block', 'damage', 'endCombat', 'main', 'end']);
  });

  it('117.3: when someone acts at the end of a main phase, that phase goes on', () => {
    let s = blankGame();
    const q = quick(1)(s);
    s = act(s, { type: 'PassMain' });
    expect(s).toMatchObject({ window: 'main', decider: 1, step: 'main1' });
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === q && a.target?.t === 'player' && a.target.id === 0)));
    expect(s).toMatchObject({ step: 'main1', decider: 0 });
    expect(s.window).toBeUndefined();
    expect(legalActions(s).some((a) => a.type === 'PassMain')).toBe(true);
  });

  it('103.8c: nobody skips the first draw', () => {
    const s = createGame({ seed: 3, decks: Array.from({ length: 4 }, () => Array.from({ length: 40 }, () => basic('G'))), autoMulligan: false });
    expect(s.players[s.active]!.hand).toHaveLength(8);
  });

  it('514.1, 514.2: the discard to hand size comes before damage wears off', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 4), 'battlefield');
    s.objects[bear]!.damage = 2;
    for (let k = 0; k < 9; k++) give(s, 0, basic('G'), 'hand');
    s = run(s, (x) => x.discards.length > 0);
    expect(s.objects[bear]!.damage).toBe(2);
    s = run(s, (x) => x.active === 1);
    expect(s.objects[bear]!.damage).toBe(0);
    expect(s.players[0]!.hand).toHaveLength(7);
  });

  it('514.3a: triggers in the cleanup step resolve in that turn, and another cleanup follows', () => {
    let s = blankGame();
    give(s, 0, { ...creature('Madcap', 1, 1), triggers: [{ on: 'youDiscard', effects: [{ k: 'gain', n: 1 }] }] }, 'battlefield');
    for (let k = 0; k < 8; k++) give(s, 0, basic('G'), 'hand');
    s = run(s, (x) => x.window === 'cleanup');
    expect(s.active).toBe(0);
    expect(s.stack).toHaveLength(1);
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(41);
    expect(s.active).toBe(1);
    expect(s.players[0]!.hand).toHaveLength(7);
  });

  it('800.4j: when the active player leaves, their turn goes on without them', () => {
    let s = blankGame();
    give(s, 1, { ...creature('Watcher', 1, 1), triggers: [{ on: 'eachEndStep' as never, effects: [{ k: 'gain', n: 1 }] }] }, 'battlefield');
    quick(1)(s);
    s = act(s, { type: 'PassMain' });
    s.players[0]!.life = 3;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.target?.t === 'player' && a.target.id === 0)));
    expect(s.players[0]!.eliminated).toBe(true);
    s = run(s, (x) => x.turn === 2);
    expect(s.active).toBe(1);
  });
});

describe('permanents', () => {
  it('122.1d: untapping by an effect takes a stun counter off instead', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield', { tapped: true } as never);
    s.objects[bear]!.tapped = true;
    s.objects[bear]!.stun = 1;
    const wake = () => give(s, 0, spell('Wake', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'untapTarget' }] } as never));
    s = cast(s, wake(), at(bear));
    expect(s.objects[bear]).toMatchObject({ tapped: true, stun: 0 });
    s = cast(s, wake(), at(bear));
    expect(s.objects[bear]!.tapped).toBe(false);
  });

  it('613.4b: setting base power and toughness replaces a */* creature\'s own count', () => {
    let s = blankGame();
    const master = give(s, 0, card('Master of Etherium'), 'battlefield');
    for (let k = 0; k < 3; k++) give(s, 0, { ...creature('Rock', 0, 0), type: 'artifact', typeLine: 'Artifact' }, 'battlefield');
    s = cast(s, give(s, 0, spell('Tick', 'sorcery', { generic: 0 }, { effects: [{ k: 'gain', n: 1 }] })));
    expect(stats(s, master)).toEqual([4, 4]);
    s = cast(s, give(s, 0, aura('Small', { grants: { basePT: [1, 1] } })), at(master));
    expect(stats(s, master)).toEqual([1, 1]);
    // "Gets +1/+1 for each" is a bonus, not its size.
    const wight = give(s, 0, card('Wight of Precinct Six'), 'battlefield');
    give(s, 1, creature('Dead', 1, 1), 'graveyard');
    s = cast(s, give(s, 0, aura('Small', { grants: { basePT: [1, 1] } })), at(wight));
    expect(stats(s, wight)).toEqual([2, 2]);
  });

  it('613.7: the later of two effects that set the size wins', () => {
    const animate = (id: number, s: GameState) => act(s, find(s, (a) => a.type === 'Activate' && a.id === id));
    const changer = { ...creature('Changer', 2, 2), activated: [{ tap: false, effects: [{ k: 'animate' as const, power: 7, toughness: 7, types: [], keywords: [] }] }] };
    const small = () => aura('Small', { grants: { basePT: [1, 1] } });
    let s = blankGame();
    let c = give(s, 0, changer, 'battlefield');
    s = cast(s, give(s, 0, small()), at(c));
    s = resolveAll(animate(c, s));
    expect(stats(s, c)).toEqual([7, 7]);
    s = blankGame();
    c = give(s, 0, changer, 'battlefield');
    s = resolveAll(animate(c, s));
    s = cast(s, give(s, 0, small()), at(c));
    expect(stats(s, c)).toEqual([1, 1]);
  });

  it('613.7: a creature that gains flying after Colossus Hammer was attached flies', () => {
    let s = blankGame();
    const bird = give(s, 0, creature('Bird', 1, 1, { keywords: ['flying'] }), 'battlefield');
    const hammer = give(s, 0, card('Colossus Hammer'), 'battlefield');
    const lift = () => give(s, 0, spell('Lift', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'pump', power: 0, toughness: 0, keywords: ['flying'] }] }));
    s = cast(s, lift(), at(bird));
    s.objects[hammer]!.attachedTo = bird;
    s = cast(s, give(s, 0, spell('Tick', 'sorcery', { generic: 0 }, { effects: [{ k: 'gain', n: 1 }] })));
    expect(hasKeyword(s.objects[bird]!, 'flying')).toBe(false);
    s = cast(s, lift(), at(bird));
    expect(hasKeyword(s.objects[bird]!, 'flying')).toBe(true);
  });

  it('704.5m: an Aura attached to nothing goes to the graveyard', () => {
    let s = blankGame();
    const a = give(s, 0, aura('Loose'), 'battlefield');
    s = cast(s, give(s, 0, spell('Tick', 'sorcery', { generic: 0 }, { effects: [{ k: 'gain', n: 1 }] })));
    expect(s.players[0]!.graveyard).toContain(a);
  });

  it('303.4f: an Aura put onto the battlefield enters attached to what you choose', () => {
    let s = blankGame();
    const [a, b] = [give(s, 0, creature('A', 2, 2), 'battlefield'), give(s, 0, creature('B', 1, 1), 'battlefield')];
    const wings = give(s, 0, aura('Wings', { cost: { generic: 2 }, grants: { keywords: ['flying'] } }), 'graveyard');
    const angel = give(s, 0, free(card('Angel of Indemnity')));
    s = act(s, find(s, (x) => x.type === 'Cast' && x.id === angel));
    while (goal(s) !== 'auraHost') s = s.targetAsks.length || s.upToAsks.length ? pickFirst(s) : pass(s);
    expect(s.upToAsks[0]!.candidates).toEqual(expect.arrayContaining([a, b, angel]));
    s = act(s, { type: 'UpToChoice', id: b });
    expect(s.objects[wings]!.attachedTo).toBe(b);
  });

  it('400.7: a card that left and came back is a new object, so a spell aimed at the old one fizzles', () => {
    let s = blankGame();
    const bear = give(s, 1, { ...creature('Bear', 2, 2), activated: [{ tap: false, effects: [{ k: 'blinkSelf' }] }] }, 'battlefield');
    const bolt = give(s, 0, zap(5));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === bolt && JSON.stringify(a.target) === JSON.stringify(at(bear))));
    // In response it is exiled and comes straight back.
    s = pass(s);
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === bear));
    s = resolveAll(s);
    expect(s.players[1]!.battlefield).toContain(bear);
    expect(s.objects[bear]!.damage).toBe(0);
  });
});

describe('commanders and the start of the game', () => {
  const boss = creature('Boss', 3, 3, { legendary: true, cost: { generic: 1 } });
  it('903.9a: the owner may leave their commander in the graveyard', () => {
    let s = blankGame({ commanders: [boss, boss, boss, boss] });
    const c = s.players[1]!.command[0]!;
    s.players[1]!.command = [];
    s.players[1]!.battlefield.push(c);
    s = cast(s, give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] })), at(c));
    expect(s.players[1]!.command).toContain(c);
    s = blankGame({ commanders: [boss, boss, boss, boss] });
    const d = s.players[1]!.command[0]!;
    s.players[1]!.command = [];
    s.players[1]!.battlefield.push(d);
    const kill = give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === kill && JSON.stringify(a.target) === JSON.stringify(at(d))));
    while (!s.upToAsks.length) s = pass(s);
    expect(s.upToAsks[0]).toMatchObject({ goal: 'commandZone', player: 1 });
    s = act(s, { type: 'UpToChoice' });
    expect(s.players[1]!.graveyard).toContain(d);
    // Asked once: it stays there.
    s = cast(s, give(s, 0, spell('Tick', 'sorcery', { generic: 0 }, { effects: [{ k: 'gain', n: 1 }] })));
    expect(s.players[1]!.graveyard).toContain(d);
  });

  it('702.124: a deck with partners has two commanders in the command zone', () => {
    const decks = JSON.parse(readFileSync('public/data/decks.json', 'utf8')) as { id: string; commanders: string[]; cards: [string, number][] }[];
    const built = buildDeck(decks.find((d) => d.id === 'FoodAndFellowship_LTC') as never, lib);
    expect(built.commanders.map((c) => c.name)).toEqual(['Frodo, Adventurous Hobbit', 'Sam, Loyal Attendant']);
    expect(built.cards).toHaveLength(98);
    const s = createGame({ seed: 1, decks: [built.cards, built.cards], commanders: [built.commanders, built.commanders] });
    expect(s.players[0]!.command.map((id) => s.objects[id]!.isCommander)).toEqual([true, true]);
    expect(s.players[0]!.identity).toEqual(['W', 'B', 'G']);
  });

  it('103.5: everyone decides, then all mulligans happen together; cards put back go to the bottom', () => {
    const deck = Array.from({ length: 40 }, (_, k) => creature(`Card ${k}`, 1, 1));
    let s = createGame({ seed: 5, decks: [deck, deck, deck], chooseMulligan: [0, 1, 2] });
    const first = s.decider;
    const hands = () => s.players.map((p) => p.hand.join());
    const before = hands();
    s = act0(s, { type: 'Mulligan' });
    // Nothing is drawn until everyone has decided.
    expect(hands()).toEqual(before);
    expect(s.decider).toBe((first + 1) % 3);
    s = act0(s, { type: 'Keep' });
    s = act0(s, { type: 'Mulligan' });
    expect(hands()[(first + 1) % 3]).toBe(before[(first + 1) % 3]);
    expect(hands()[first]).not.toBe(before[first]);
    expect(s.mulligan).toMatchObject({ taken: 1 });
    // A second one costs a card.
    s = act0(act0(s, { type: 'Mulligan' }), { type: 'Keep' });
    expect(s.decider).toBe(first);
    s = act0(s, { type: 'Keep' });
    const back = s.players[first]!.hand[2]!;
    s = act0(s, { type: 'PutBack', id: back });
    expect(s.players[first]!.library[0]).toBe(back);
    expect(s.mulligan).toBeNull();
  });
  const act0 = (s: GameState, a: Action) => act(s, a);
});

describe('mechanics', () => {
  it('107.4f: a Phyrexian symbol can be paid with 2 life', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R']);
    const gambit = give(s, 0, card("Tezzeret's Gambit"));
    expect(card("Tezzeret's Gambit").flagged).toBeUndefined();
    const casts = legalActions(s).filter((a) => a.type === 'Cast' && a.id === gambit);
    expect(casts).toEqual([expect.objectContaining({ phy: 1 })]);
    s = resolveAll(act(s, casts[0]!));
    expect(s.players[0]!.life).toBe(38);
    expect(s.players[0]!.hand).toHaveLength(2);
    const t = blankGame();
    giveLands(t, 0, ['U', 'R', 'R', 'R']);
    const g = give(t, 0, card("Tezzeret's Gambit"));
    expect(legalActions(t).filter((a) => a.type === 'Cast' && a.id === g).map((a) => (a as { phy?: number }).phy)).toEqual([undefined, 1]);
  });

  it('702.37e: turning a face-down creature face up does not use the stack', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R', 'R', 'R', 'R']);
    const akroma = give(s, 0, card('Akroma, Angel of Fury'));
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === akroma && !!a.morph)));
    expect(stats(s, akroma)).toEqual([2, 2]);
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === akroma));
    expect(s.stack).toHaveLength(0);
    expect(stats(s, akroma)).toEqual([6, 6]);
  });

  it('701.34a: proliferate can choose a player with poison counters', () => {
    let s = blankGame();
    s.players[1]!.poison = 1;
    const p = give(s, 0, spell('Spread', 'sorcery', { generic: 0 }, { effects: [{ k: 'proliferate' }] } as never));
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === p));
    while (!s.upToAsks.length) s = pass(s);
    s = act(s, { type: 'UpToChoice', id: -2 });
    s = resolveAll(s);
    expect(s.players[1]!.poison).toBe(2);
  });

  it('converge: mana tapped by hand pays with fewer colours', () => {
    const make = () => {
      const s = blankGame();
      giveLands(s, 0, ['B', 'U', 'R', 'B', 'B']);
      return { s, id: give(s, 0, card('Painful Truths')) };
    };
    const { s, id } = make();
    expect(cast(s, id).players[0]!.life).toBe(37);
    let { s: t, id: tid } = make();
    for (const land of t.players[0]!.battlefield.filter((x) => t.objects[x]!.def.name === basic('B').name)) t = act(t, { type: 'TapMana', id: land, color: 'B' } as Action);
    expect(cast(t, tid).players[0]!.life).toBe(39);
  });

  it('707.8a: a token copy of a double-faced permanent has both faces, the same one up', () => {
    let s = blankGame();
    const back: CardDef = { ...creature('Moon Side', 5, 5), id: 'moon' };
    const two = give(s, 0, { ...creature('Sun Side', 2, 2), back }, 'battlefield');
    s.objects[two]!.frontDef = s.objects[two]!.def;
    s.objects[two]!.def = back;
    s = cast(s, give(s, 0, spell('Copy', 'sorcery', { generic: 0 }, { target: 'creature', effects: [{ k: 'copyToken', mods: {} }] } as never)), at(two));
    const tok = s.players[0]!.battlefield.map((x) => s.objects[x]!).find((o) => o.isToken)!;
    expect(tok.def.name).toBe('Moon Side');
    expect(tok.frontDef?.name).toBe('Sun Side');
  });

  it('702.145, 731: day becomes night after a turn without spells, and daybound permanents turn over', () => {
    let s = blankGame();
    const wolf = give(s, 0, card("Tovolar's Huntmaster // Tovolar's Packleader"), 'battlefield');
    s = cast(s, give(s, 0, zap(1)), seat(2));
    expect(s.dayNight).toBe('day');
    s = run(s, (x) => x.active === 1);
    expect(s.dayNight).toBe('day');
    s = run(s, (x) => x.active === 2);
    expect(s.dayNight).toBe('night');
    expect(s.objects[wolf]!.def.name).toBe("Tovolar's Packleader");
    expect(stats(s, wolf)).toEqual([7, 7]);
    // Two spells in a turn bring the day back.
    s = run(s, (x) => x.active === 3 && x.step === 'main1' && !x.window);
    for (let k = 0; k < 2; k++) s = cast(s, give(s, 3, zap(1)), seat(2));
    s = run(s, (x) => x.active === 0);
    expect(s.dayNight).toBe('day');
    expect(s.objects[wolf]!.def.name).toBe("Tovolar's Huntmaster");
  });

  it('709.5: a Room enters with the door you cast unlocked, and the other can be unlocked as a sorcery', () => {
    const half = (name: string, n: number): CardDef => ({ ...creature(name, 0, 0), type: 'enchantment', typeLine: 'Enchantment — Room', cost: { generic: 1 }, triggers: [{ on: 'unlock', effects: [{ k: 'gain', n }] }] });
    const [l, r] = [half('Hall', 1), half('Cellar', 5)];
    const room: CardDef = { ...l, name: 'Hall // Cellar', triggers: undefined, room: [l, r], omen: { ...r, omenFace: true, split: true } };
    let s = blankGame();
    giveLands(s, 0, ['R', 'R']);
    const id = give(s, 0, room);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === id && !!a.omen)));
    expect(s.objects[id]!.def.name).toBe('Cellar');
    expect(s.players[0]!.life).toBe(45);
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === id));
    // A special action: only its "when you unlock" ability uses the stack.
    expect(s.objects[id]!.def.name).toBe('Hall // Cellar');
    s = resolveAll(s);
    expect(s.players[0]!.life).toBe(46);
    s = cast(s, give(s, 0, spell('Kill', 'instant', { generic: 0 }, { target: 'permanent', effects: [{ k: 'destroy' }] })), at(id));
    expect(s.objects[id]!.def.name).toBe('Hall // Cellar');
    expect(s.objects[id]!.doors).toBeUndefined();
  });

  it('712.4: Gisela and Bruna meld into Brisela, and both cards leave together', () => {
    let s = blankGame();
    const g = give(s, 0, card('Gisela, the Broken Blade // Brisela, Voice of Nightmares'), 'battlefield');
    const b = give(s, 0, card('Bruna, the Fading Light // Brisela, Voice of Nightmares'), 'battlefield');
    s = resolveAll(run(s, (x) => x.stack.length > 0));
    expect(s.objects[g]!.def.name).toBe('Brisela, Voice of Nightmares');
    expect(stats(s, g)).toEqual([9, 10]);
    expect(s.players[0]!.battlefield).not.toContain(b);
    // Opponents can't cast cheap spells.
    s = run(s, (x) => x.active === 1 && x.step === 'main1' && !x.window);
    giveLands(s, 1, ['R']);
    give(s, 1, zap(1));
    expect(legalActions(s).some((a) => a.type === 'Cast')).toBe(false);
    s.objects[g]!.def = { ...s.objects[g]!.def, oppsNoCheap: undefined };
    s = cast(s, give(s, 1, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] })), at(g));
    expect(s.players[0]!.graveyard).toEqual(expect.arrayContaining([g, b]));
    expect(s.objects[g]!.def.name).toBe('Gisela, the Broken Blade');
  });
});

describe('cards you play from another player', () => {
  // Enters: draw a card (so it shows whose trigger it was).
  const guide = (more: Partial<CardDef> = {}): CardDef => ({ ...creature('Guide', 2, 2), cost: { generic: 0 }, triggers: [{ on: 'etb', effects: [{ k: 'gain', n: 3 }] }], ...more });
  const lives = (s: GameState) => s.players.map((p) => p.life);

  it('608.3a, 603.3a: a permanent spell enters under its caster, who controls its enters trigger and makes its choices', () => {
    let s = blankGame();
    const foe = give(s, 0, creature('Foe', 2, 2), 'battlefield');
    // Bot 1 casts seat 0's Venser from exile (Plargg and Nassari).
    const v = give(s, 0, card('Venser, Fervent Forger'), 'exile');
    s.objects[v]!.impulse = { until: 99, by: 1, free: true };
    s = run(s, (x) => x.active === 1 && x.step === 'main1' && !x.window && x.decider === 1);
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === v));
    s = run(s, (x) => x.players[1]!.battlefield.includes(v));
    expect(s.objects[v]).toMatchObject({ owner: 1, realOwner: 0 });
    expect(s.stack.map((i) => i.controller)).toEqual([1]);
    if (s.targetAsks.length) {
      expect(s.decider).toBe(1);
      // "Target permanent an opponent controls": seat 0's creature, not its own.
      s = act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'object' && a.target.id === foe));
    }
    s = resolveAll(s);
    expect(s.players[1]!.battlefield.filter((id) => s.objects[id]!.isToken).map((id) => s.objects[id]!.def.name)).toEqual(['Foe', 'Foe']);
    expect(s.players[0]!.battlefield).toEqual([foe]);
    // It still goes to its owner's graveyard.
    s = run(s, (x) => x.active === 2 && x.step === 'main1' && !x.window && x.decider === 2);
    s = cast(s, give(s, 2, spell('Kill', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] })), at(v));
    expect(s.players[0]!.graveyard).toContain(v);
  });

  it("800.4a: a player who loses while casting another player's card leaves it in its owner's exile", () => {
    let s = blankGame();
    const zap = give(s, 1, spell('Zap', 'instant', { generic: 0 }, { effects: [{ k: 'gain', n: 1 }] }), 'exile');
    s.objects[zap]!.impulse = { until: 99, by: 0, free: true };
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === zap));
    const end = give(s, 0, spell('End', 'instant', { generic: 0 }, { effects: [{ k: 'lose', n: 99, who: 'you' }] }));
    // Seat 0 loses with Zap still on the stack.
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === end));
    s = run(s, (x) => x.players[0]!.eliminated);
    expect(s.players[1]!.exile).toContain(zap);
    expect(s.players[0]!.exile).not.toContain(zap);
    expect(s.stack).toHaveLength(0);
  });

  it('110.2a: a creature reanimated from another graveyard enters under your control', () => {
    let s = blankGame();
    const g = give(s, 1, guide(), 'graveyard');
    s = cast(s, give(s, 0, free(card('Reanimate'))), at(g));
    expect(s.objects[g]!.owner).toBe(0);
    expect(lives(s)).toEqual([43, 40, 40, 40]);
  });

  it('110.2a: Rise of the Dark Realms puts every creature card under your control', () => {
    let s = blankGame();
    const ids = [0, 1, 2].map((q) => give(s, q, guide(), 'graveyard'));
    s = resolveAll(cast(s, give(s, 0, free(card('Rise of the Dark Realms')))));
    expect(s.players[0]!.battlefield).toEqual(expect.arrayContaining(ids));
    expect(lives(s)).toEqual([49, 40, 40, 40]);
  });

  it('110.2a: a land played from another player\'s exile enters under your control', () => {
    let s = blankGame();
    const l = give(s, 1, { ...basic('R'), triggers: [{ on: 'etb', effects: [{ k: 'gain', n: 3 }] }] }, 'exile');
    s.objects[l]!.impulse = { until: 99, by: 0 };
    s = resolveAll(act(s, find(s, (a) => a.type === 'PlayLand' && a.id === l)));
    expect(s.objects[l]).toMatchObject({ owner: 0, realOwner: 1 });
    expect(lives(s)).toEqual([43, 40, 40, 40]);
  });
});
