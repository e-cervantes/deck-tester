import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { applyAction, creatureStats, hasKeyword, isArtifact, legalActions, manaActions, manaAvailable, poolOf, type Action, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, cast, creature, find, give, giveLands, resolveAll, spell } from '../helpers/scenario';

// Strixhaven Commander decks (2021 and 2026), compiled from the shipped card data.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};
const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
const names = (s: GameState, seat: number, zone: 'battlefield' | 'hand' | 'graveyard' | 'exile') => s.players[seat]![zone].map((id) => s.objects[id]!.def.name);
const rock = (name: string, mv = 1): CardDef => ({ id: name, name, type: 'artifact', typeLine: 'Artifact', cost: { generic: mv }, power: 0, toughness: 0 });
const robot = (name: string, power: number, toughness: number, mv = 2): CardDef => ({ ...creature(name, power, toughness, { cost: { generic: mv } }), typeLine: 'Artifact Creature — Construct' });
const choose = (s: GameState, id?: number) => act(s, find(s, (a) => a.type === 'UpToChoice' && a.id === id));
const PASSES = new Set(['PassPriority', 'PassMain', 'DoneAttacking', 'DoneBlocking']);
/** Pass until this turn is over, taking the engine's pick for any choice on the way. */
function endTurn(s: GameState): GameState {
  const turn = s.turn;
  for (let n = 0; s.turn === turn && s.status === 'playing'; n++) {
    if (n > 300) throw new Error('turn never ended');
    const acts = legalActions(s);
    s = act(s, acts.find((a) => PASSES.has(a.type)) ?? (acts[0] as Action));
  }
  return s;
}
const mana = (s: GameState, id: number) => manaActions(s, 0).filter((a) => a.type === 'TapMana' && a.id === id) as Extract<Action, { type: 'TapMana' }>[];

describe('Strixhaven: lands', () => {
  it('a bounce land returns a land you choose, even itself', () => {
    let s = blankGame();
    giveLands(s, 0, ['R', 'W']);
    const garrison = give(s, 0, card('Boros Garrison'), 'hand');
    s = act(s, { type: 'PlayLand', id: garrison });
    s = act(act(act(act(s, { type: 'PassPriority' }), { type: 'PassPriority' }), { type: 'PassPriority' }), { type: 'PassPriority' });
    expect(s.upToAsks[0]).toMatchObject({ goal: 'returnOwn', player: 0 });
    expect(s.upToAsks[0]!.candidates).toHaveLength(3);
    // The engine's pick is not the bounce land.
    expect(s.upToAsks[0]!.best).not.toContain(garrison);
    // The return is not optional.
    expect(legalActions(s).some((a) => a.type === 'UpToChoice' && a.id === undefined)).toBe(false);
    s = choose(s, garrison);
    expect(s.players[0]!.hand).toContain(garrison);
  });

  it('a bounce land makes one mana of each colour, not two of one', () => {
    const s = blankGame();
    const garrison = give(s, 0, card('Boros Garrison'), 'battlefield');
    const rr = give(s, 0, creature('RR', 1, 1, { cost: { generic: 0, R: 2 } }), 'hand');
    const rw = give(s, 0, creature('RW', 1, 1, { cost: { generic: 0, R: 1, W: 1 } }), 'hand');
    const one = give(s, 0, creature('W1', 1, 1, { cost: { generic: 0, W: 1 } }), 'hand');
    const casts = legalActions(s).filter((a) => a.type === 'Cast').map((a) => (a as { id: number }).id);
    expect(casts).toContain(rw);
    expect(casts).not.toContain(rr);
    expect(manaAvailable(s, 0)).toMatchObject({ total: 2, colors: { R: 1, W: 1 } });
    // Paying {W} leaves the red mana in the pool.
    const t = act(s, find(s, (a) => a.type === 'Cast' && a.id === one));
    expect(poolOf(t, t.players[0]!).R).toBe(1);
    // By hand: both at once.
    expect(mana(s, garrison)).toEqual([{ type: 'TapMana', id: garrison, color: 'R', color2: 'W' }]);
    const u = applyAction(s, mana(s, garrison)[0]!);
    expect(poolOf(u, u.players[0]!)).toMatchObject({ R: 1, W: 1 });
  });

  it('a bounce land and a Signet pay together', () => {
    const s = blankGame();
    give(s, 0, card('Boros Garrison'), 'battlefield');
    give(s, 0, card('Boros Signet'), 'battlefield');
    const c = give(s, 0, creature('RRW', 1, 1, { cost: { generic: 0, R: 2, W: 1 } }), 'hand');
    const d = give(s, 0, creature('RRR', 1, 1, { cost: { generic: 0, R: 3 } }), 'hand');
    const casts = legalActions(s).filter((a) => a.type === 'Cast').map((a) => (a as { id: number }).id);
    expect(casts).toContain(c);
    expect(casts).not.toContain(d);
  });

  it('Study Hall filters {1} into any colour, and scries when that mana casts the commander', () => {
    const boss = creature('Boss', 3, 3, { cost: { generic: 1, R: 1 }, legendary: true, identity: ['R'], colors: ['R'] });
    let s = blankGame({ commanders: [boss] });
    const cmd = s.players[0]!.command[0]!;
    const hall = give(s, 0, card('Study Hall'), 'battlefield');
    giveLands(s, 0, ['W', 'W']);
    // {1}{R} needs the hall's red: scry 1 for the first cast.
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === cmd));
    expect(s.objects[hall]!.tapped).toBe(true);
    expect(s.stack.some((i) => i.ability.effects.some((e) => e.k === 'scry' && e.n === 1))).toBe(true);
    s = resolveAll(s);
    expect(s.players[0]!.battlefield).toContain(cmd);
  });

  it('Study Hall mana made by hand scries for each cast from the command zone', () => {
    const boss = creature('Boss', 3, 3, { cost: { generic: 0, R: 1 }, legendary: true, identity: ['R'], colors: ['R'] });
    let s = blankGame({ commanders: [boss] });
    const cmd = s.players[0]!.command[0]!;
    s.objects[cmd]!.castCount = 1;
    const hall = give(s, 0, card('Study Hall'), 'battlefield');
    giveLands(s, 0, ['W', 'R', 'R']);
    const wLand = s.players[0]!.battlefield[1]!;
    s = applyAction(s, find2(s, (a) => a.type === 'TapMana' && a.id === wLand));
    const taps = mana(s, hall);
    expect(taps).toContainEqual({ type: 'TapMana', id: hall, color: 'R', pay: 'W' });
    expect(taps).toContainEqual({ type: 'TapMana', id: hall, color: 'C' });
    s = applyAction(s, { type: 'TapMana', id: hall, color: 'R', pay: 'W' });
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === cmd));
    expect(s.stack.some((i) => i.ability.effects.some((e) => e.k === 'scry' && e.n === 2))).toBe(true);
  });

  it('Opal Palace gives the commander counters instead', () => {
    const boss = creature('Boss', 3, 3, { cost: { generic: 1, R: 1 }, legendary: true, identity: ['R'], colors: ['R'] });
    let s = blankGame({ commanders: [boss] });
    const cmd = s.players[0]!.command[0]!;
    give(s, 0, card('Opal Palace'), 'battlefield');
    giveLands(s, 0, ['W', 'W']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === cmd)));
    expect(s.objects[cmd]!.counters).toBe(1);
  });
});
const find2 = (s: GameState, pred: (a: Action) => boolean): Action => manaActions(s, 0).find(pred)!;

describe('Strixhaven: demonstrate', () => {
  const setup = () => {
    const s = blankGame();
    const mine = give(s, 1, creature('One', 1, 1), 'battlefield');
    const two = give(s, 2, creature('Two', 5, 5), 'battlefield');
    const own = give(s, 0, creature('Own', 4, 4), 'battlefield');
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    return { s, mine, two, own, tech: give(s, 0, card('Excavation Technique'), 'hand') };
  };
  it('Excavation Technique: copy it, then the chosen opponent copies it with their own target', () => {
    const k = setup();
    let s = act(k.s, find(k.s, (a) => a.type === 'Cast' && a.id === k.tech && a.target?.t === 'object' && a.target.id === k.mine));
    for (let n = 0; !s.upToAsks.length && n < 8; n++) s = act(s, { type: 'PassPriority' });
    expect(s.upToAsks[0]).toMatchObject({ what: 'may', goal: 'mayDo' });
    s = act(s, { type: 'UpToChoice', x: 1 });
    expect(s.upToAsks[0]).toMatchObject({ goal: 'demonstrateTo', seats: [1, 2, 3] });
    s = act(s, { type: 'UpToChoice', x: 1 });
    // My copy may get a new target.
    s = act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'object' && a.target.id === k.two));
    // Player 3's copy: they choose, and take my creature.
    expect(s.targetAsks).toHaveLength(1);
    expect(s.stack.find((i) => i.id === s.targetAsks[0])!.controller).toBe(2);
    s = act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'object' && a.target.id === k.own));
    s = resolveAll(s);
    expect(s.players[1]!.graveyard).toContain(k.mine);
    expect(s.players[2]!.graveyard).toContain(k.two);
    expect(s.players[0]!.graveyard).toContain(k.own);
    for (const seat of [0, 1, 2]) expect(names(s, seat, 'battlefield').filter((n) => n === 'Treasure')).toHaveLength(2);
  });
  it('can be declined: nobody copies it', () => {
    const k = setup();
    let s = act(k.s, find(k.s, (a) => a.type === 'Cast' && a.id === k.tech && a.target?.t === 'object' && a.target.id === k.mine));
    for (let n = 0; !s.upToAsks.length && n < 8; n++) s = act(s, { type: 'PassPriority' });
    s = resolveAll(act(s, { type: 'UpToChoice' }));
    expect(s.players[1]!.graveyard).toContain(k.mine);
    expect(s.players[2]!.battlefield).toContain(k.two);
  });
});

describe('Lorehold Legacies: Osgir, Daretti, Alibou', () => {
  it('Osgir copies an exiled artifact card twice for X, its mana value', () => {
    let s = blankGame();
    const osgir = give(s, 0, card('Osgir, the Reconstructor'), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'W', 'W']);
    const bot = give(s, 0, robot('Bot', 3, 3, 3), 'graveyard');
    const big = give(s, 0, rock('Big', 4), 'graveyard');
    const acts = legalActions(s).filter((a) => a.type === 'Activate' && a.id === osgir && a.x !== undefined) as Extract<Action, { type: 'Activate' }>[];
    expect(acts.map((a) => [a.from, a.x])).toEqual([[bot, 3]]);
    s = act(s, acts[0]!);
    expect(s.players[0]!.exile).toContain(bot);
    s = resolveAll(s);
    expect(names(s, 0, 'battlefield').filter((n) => n === 'Bot')).toHaveLength(2);
    expect(s.players[0]!.graveyard).toContain(big);
  });

  it('Osgir sacrifices the artifact you choose, a noncreature one too', () => {
    let s = blankGame();
    const osgir = give(s, 0, card('Osgir, the Reconstructor'), 'battlefield', { ready: true });
    giveLands(s, 0, ['R']);
    const a1 = give(s, 0, rock('A'), 'battlefield');
    const a2 = give(s, 0, rock('B', 5), 'battlefield');
    const options = legalActions(s).filter((a) => a.type === 'Activate' && a.id === osgir && a.sac !== undefined) as Extract<Action, { type: 'Activate' }>[];
    expect(new Set(options.map((a) => a.sac))).toEqual(new Set([a1, a2]));
    expect(options[0]!.sac).toBe(a1);
    s = resolveAll(act(s, options.find((a) => a.sac === a2)!));
    expect(s.players[0]!.graveyard).toContain(a2);
    expect(stats(s, osgir)).toEqual([6, 4]);
  });

  it('Daretti: +2 discards up to two cards, -2 trades an artifact, the emblem brings artifacts back', () => {
    let s = blankGame();
    const daretti = give(s, 0, card('Daretti, Scrap Savant'), 'battlefield');
    s.objects[daretti]!.loyalty = 3;
    const hand = [0, 1, 2].map((k) => give(s, 0, creature(`H${k}`, 1, 1), 'hand'));
    let t = act(s, find(s, (a) => a.type === 'Activate' && a.id === daretti && a.ability === 0));
    for (let n = 0; !t.upToAsks.length && n < 8; n++) t = act(t, { type: 'PassPriority' });
    expect(t.upToAsks[0]).toMatchObject({ goal: 'celes', max: 2 });
    t = choose(choose(t, hand[0]), hand[1]);
    expect(t.upToAsks).toHaveLength(0);
    expect(t.players[0]!.graveyard).toEqual(expect.arrayContaining([hand[0], hand[1]]));
    expect(t.players[0]!.hand).toHaveLength(3);

    const back = give(s, 0, rock('Back', 7), 'graveyard');
    const a1 = give(s, 0, rock('A'), 'battlefield');
    const a2 = give(s, 0, rock('B', 5), 'battlefield');
    t = act(s, find(s, (a) => a.type === 'Activate' && a.id === daretti && a.ability === 1));
    for (let n = 0; !t.upToAsks.length && n < 8; n++) t = act(t, { type: 'PassPriority' });
    expect(t.upToAsks[0]).toMatchObject({ goal: 'sacOne' });
    t = choose(t, a2);
    expect(t.players[0]!.battlefield).toEqual(expect.arrayContaining([a1, back]));
    expect(t.players[0]!.graveyard).toContain(a2);

    s.players[0]!.emblems = ['daretti'];
    const boom = give(s, 0, spell('Boom', 'instant', { generic: 0 }, { target: 'artifact', effects: [{ k: 'destroy' }] }), 'hand');
    t = cast(s, boom, { t: 'object', id: a2 });
    expect(t.players[0]!.graveyard).toContain(a2);
    t = endTurn(t);
    expect(t.players[0]!.battlefield).toContain(a2);
  });

  it("Daretti's -2 does nothing without an artifact to sacrifice", () => {
    let s = blankGame();
    const daretti = give(s, 0, card('Daretti, Scrap Savant'), 'battlefield');
    s.objects[daretti]!.loyalty = 3;
    const back = give(s, 0, rock('Back', 7), 'graveyard');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === daretti && a.ability === 1)));
    expect(s.players[0]!.graveyard).toContain(back);
  });

  it('Alibou counts tapped artifacts once however many artifact creatures attack', () => {
    let s = blankGame();
    const alibou = give(s, 0, card('Alibou, Ancient Witness'), 'battlefield', { ready: true });
    const bot = give(s, 0, robot('Bot', 1, 1), 'battlefield');
    s = act(s, { type: 'PassMain' });
    // Other artifact creatures have haste.
    s = act(act(s, { type: 'Attack', id: alibou, target: 1 }), { type: 'Attack', id: bot, target: 1 });
    const life = s.players[2]!.life;
    s = act(s, { type: 'DoneAttacking' });
    expect(s.stack.filter((i) => i.source === alibou)).toHaveLength(1);
    s = act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'player' && a.target.id === 2));
    for (let n = 0; s.stack.length && !s.scryAsks.length && n < 8; n++) s = act(s, { type: 'PassPriority' });
    expect(s.scryAsks[0]!.cards).toHaveLength(2);
    expect(s.players[2]!.life).toBe(life - 2);
  });
});

describe('Lorehold Legacies: other artifact cards', () => {
  it('Digsite Engineer: pay {2} for a Construct that grows with your artifacts', () => {
    let s = blankGame();
    give(s, 0, card('Digsite Engineer'), 'battlefield');
    giveLands(s, 0, ['W', 'W', 'W']);
    const r = give(s, 0, rock('Rock'), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === r)));
    const c = s.players[0]!.battlefield.find((id) => s.objects[id]!.def.name === 'Construct')!;
    expect(stats(s, c)).toEqual([2, 2]);
  });

  it('Losheel protects attacking artifact creatures from combat damage and draws once each turn', () => {
    let s = blankGame();
    give(s, 0, card('Losheel, Clockwork Scholar'), 'battlefield');
    const bot = give(s, 0, robot('Bot', 1, 1), 'battlefield', { ready: true });
    const bear = give(s, 0, creature('Bear', 1, 1), 'battlefield', { ready: true });
    const wall = give(s, 1, creature('Wall', 5, 5), 'battlefield');
    const wall2 = give(s, 1, creature('Wall 2', 5, 5), 'battlefield');
    const hand = s.players[0]!.hand.length;
    const two = give(s, 0, spell('Two', 'sorcery', { generic: 0 }, { effects: [{ k: 'token', n: 2, power: 1, toughness: 1, name: 'Bot', artifact: true, colors: [] }] }), 'hand');
    s = cast(s, two);
    expect(s.players[0]!.hand).toHaveLength(hand + 1);
    s = attack(s, [bot, bear], 1, [[wall, bot], [wall2, bear]]);
    expect(s.players[0]!.battlefield).toContain(bot);
    expect(s.players[0]!.battlefield).not.toContain(bear);
  });

  it('Audacious Reshapers: finds an artifact and costs 1 life for each card revealed', () => {
    let s = blankGame();
    const r = give(s, 0, card('Audacious Reshapers'), 'battlefield', { ready: true });
    const a1 = give(s, 0, rock('A'), 'battlefield');
    const prize = give(s, 0, rock('Prize', 9), 'library');
    // Two cards on top of it.
    const lib0 = s.players[0]!.library;
    lib0.splice(lib0.indexOf(prize), 1);
    lib0.splice(lib0.length - 2, 0, prize);
    const life = s.players[0]!.life;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === r)));
    expect(s.players[0]!.graveyard).toContain(a1);
    expect(s.players[0]!.battlefield).toContain(prize);
    expect(s.players[0]!.life).toBe(life - 3);
  });

  it('Laelia exiles a card to play and grows once for each time cards are exiled from library or graveyard', () => {
    let s = blankGame();
    const laelia = give(s, 0, card('Laelia, the Blade Reforged'), 'battlefield');
    s = act(s, { type: 'PassMain' });
    s = resolveAll(act(act(s, { type: 'Attack', id: laelia, target: 1 }), { type: 'DoneAttacking' }));
    expect(s.players[0]!.exile).toHaveLength(1);
    expect(s.objects[laelia]!.counters).toBe(1);
    // A whole graveyard exiled at once is one trigger; another player's cards don't count.
    let t = blankGame();
    const l2 = give(t, 0, card('Laelia, the Blade Reforged'), 'battlefield');
    for (let k = 0; k < 3; k++) for (const seat of [0, 1]) give(t, seat, creature(`G${k}`, 1, 1), 'graveyard');
    const gone = give(t, 0, spell('Gone', 'sorcery', { generic: 0 }, { effects: [{ k: 'exileAllGraveyards' }] }), 'hand');
    t = cast(t, gone);
    expect(t.objects[l2]!.counters).toBe(1);
  });

  it('Triplicate Titan leaves three different Golems', () => {
    let s = blankGame();
    const titan = give(s, 0, card('Triplicate Titan'), 'battlefield');
    s = cast(s, give(s, 0, spell('Boom', 'instant', { generic: 0 }, { target: 'creature', effects: [{ k: 'destroy' }] }), 'hand'), { t: 'object', id: titan });
    const golems = s.players[0]!.battlefield.map((id) => s.objects[id]!).filter((o) => o.def.name === 'Golem');
    expect(golems.map((o) => o.def.keywords?.[0]).sort()).toEqual(['flying', 'trample', 'vigilance']);
  });

  it('Feldon: the copy is an artifact with haste, and is sacrificed at the next end step, not after combat', () => {
    let s = blankGame();
    const feldon = give(s, 0, card('Feldon of the Third Path'), 'battlefield', { ready: true });
    giveLands(s, 0, ['R', 'R', 'R']);
    const big = give(s, 0, creature('Big', 6, 6), 'graveyard');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === feldon && a.target?.t === 'object' && a.target.id === big)));
    const tok = s.players[0]!.battlefield.find((id) => s.objects[id]!.isToken)!;
    expect(isArtifact(s.objects[tok]!.def)).toBe(true);
    expect(hasKeyword(s.objects[tok]!, 'haste')).toBe(true);
    s = attack(s, [tok], 1);
    expect(s.step).toBe('main2');
    expect(s.players[0]!.battlefield).toContain(tok);
    s = endTurn(s);
    expect(s.players[0]!.battlefield).not.toContain(tok);
    expect(s.players[0]!.graveyard).toContain(big);
  });

  it('Hellkite Igniter, Pia Nalaar, Jor Kadeen', () => {
    let s = blankGame();
    const igniter = give(s, 0, card('Hellkite Igniter'), 'battlefield');
    giveLands(s, 0, ['R', 'R']);
    give(s, 0, rock('A'), 'battlefield');
    give(s, 0, rock('B'), 'battlefield');
    let t = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === igniter)));
    expect(stats(t, igniter)).toEqual([7, 5]);
    // Metalcraft.
    const jor = give(s, 0, card('Jor Kadeen, the Prevailer'), 'battlefield');
    t = act(s, { type: 'PassMain' });
    expect(stats(t, jor)).toEqual([5, 4]);
    give(s, 0, rock('C'), 'battlefield');
    t = act(s, { type: 'PassMain' });
    expect(stats(t, jor)).toEqual([8, 4]);
    // Pia Nalaar: the target can't block.
    const pia = give(s, 0, card('Pia Nalaar'), 'battlefield');
    const foe = give(s, 1, creature('Foe', 2, 2), 'battlefield');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === pia && a.sac !== undefined && a.target?.t === 'object' && a.target.id === foe)));
    s = act(s, { type: 'PassMain' });
    s = act(act(s, { type: 'Attack', id: igniter, target: 1 }), { type: 'DoneAttacking' });
    expect(legalActions(s).some((a) => a.type === 'Block')).toBe(false);
  });

  it('Bosh deals damage equal to the mana value of the artifact given up', () => {
    let s = blankGame();
    const bosh = give(s, 0, card('Bosh, Iron Golem'), 'battlefield');
    giveLands(s, 0, ['R', 'R', 'R', 'R']);
    const a5 = give(s, 0, rock('Five', 5), 'battlefield');
    const life = s.players[1]!.life;
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === bosh && a.sac === a5 && a.target?.t === 'player' && a.target.id === 1)));
    expect(s.players[1]!.life).toBe(life - 5);
  });

  it('Scrap Trawler returns an artifact card with lesser mana value, for itself too', () => {
    let s = blankGame();
    const trawler = give(s, 0, card('Scrap Trawler'), 'battlefield');
    const two = give(s, 0, rock('Two', 2), 'graveyard');
    const three = give(s, 0, rock('Three', 3), 'graveyard');
    s = cast(s, give(s, 0, spell('Boom', 'instant', { generic: 0 }, { target: 'artifact', effects: [{ k: 'destroy' }] }), 'hand'), { t: 'object', id: trawler });
    expect(s.players[0]!.hand).toContain(two);
    expect(s.players[0]!.graveyard).toEqual(expect.arrayContaining([three, trawler]));
  });

  it('Sanctum Gargoyle may return an artifact card; Quicksmith Genius may rummage', () => {
    let s = blankGame();
    const g = give(s, 0, card('Sanctum Gargoyle'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const r = give(s, 0, rock('R'), 'graveyard');
    let t = act(s, find(s, (a) => a.type === 'Cast' && a.id === g));
    for (let n = 0; !t.targetAsks.length && n < 8; n++) t = act(t, { type: 'PassPriority' });
    expect(legalActions(t).some((a) => a.type === 'DeclineTarget')).toBe(true);
    t = resolveAll(act(t, find(t, (a) => a.type === 'ChooseTarget')));
    expect(t.players[0]!.hand).toContain(r);

    give(s, 0, card('Quicksmith Genius'), 'battlefield');
    const c = give(s, 0, rock('C', 0), 'hand');
    t = act(s, find(s, (a) => a.type === 'Cast' && a.id === c));
    for (let n = 0; !t.discards.length && n < 12; n++) t = act(t, { type: 'PassPriority' });
    expect(legalActions(t).some((a) => a.type === 'DeclineDiscard')).toBe(true);
    s = act(t, find(t, (a) => a.type === 'Discard' && a.id === g));
    expect(s.players[0]!.graveyard).toContain(g);
    expect(s.players[0]!.hand).toHaveLength(t.players[0]!.hand.length);
  });

  it('Wake the Past returns every artifact with haste; Sculpting Steel among them may copy an artifact', () => {
    let s = blankGame();
    const wake = give(s, 0, card('Wake the Past'), 'hand');
    giveLands(s, 0, ['R', 'W', 'W', 'W', 'W', 'W', 'W']);
    const bot = give(s, 0, robot('Bot', 3, 3), 'graveyard');
    const steel = give(s, 0, card('Sculpting Steel'), 'graveyard');
    const foe = give(s, 1, rock('Foe Rock', 6), 'battlefield');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === wake));
    for (let n = 0; !s.upToAsks.length && n < 8; n++) s = act(s, { type: 'PassPriority' });
    expect(s.upToAsks[0]).toMatchObject({ what: 'copy' });
    s = choose(s, foe);
    expect(s.objects[steel]!.def.name).toBe('Foe Rock');
    expect(hasKeyword(s.objects[bot]!, 'haste')).toBe(true);
  });

  it('Rout costs {2} more at instant speed', () => {
    let s = blankGame();
    const rout = give(s, 0, card('Rout'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W']);
    expect(find(s, (a) => a.type === 'Cast' && a.id === rout)).not.toHaveProperty('flash');
    // With something on the stack only the dearer version is possible, and six lands are not enough.
    const zap = give(s, 0, spell('Zap', 'instant', { generic: 0 }, { effects: [{ k: 'gain', n: 1 }] }), 'hand');
    let t = act(s, find(s, (a) => a.type === 'Cast' && a.id === zap));
    expect(legalActions(t).some((a) => a.type === 'Cast' && a.id === rout)).toBe(false);
    giveLands(s, 0, ['W']);
    t = act(s, find(s, (a) => a.type === 'Cast' && a.id === zap));
    const a = find(t, (x) => x.type === 'Cast' && x.id === rout);
    expect(a).toMatchObject({ flash: true });
    s = act(t, a);
    expect(manaAvailable(s, 0).total).toBe(0);
  });

  it('Reconstruct History takes up to one card of each type and exiles itself', () => {
    let s = blankGame();
    const h = give(s, 0, card('Reconstruct History'), 'hand');
    giveLands(s, 0, ['R', 'W', 'W', 'W']);
    const art = give(s, 0, rock('Art'), 'graveyard');
    const ins = give(s, 0, spell('Ins', 'instant', { generic: 1 }, { effects: [] }), 'graveyard');
    const sor = give(s, 0, spell('Sor', 'sorcery', { generic: 1 }, { effects: [] }), 'graveyard');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === h));
    for (let n = 0; !s.upToAsks.length && n < 8; n++) s = act(s, { type: 'PassPriority' });
    s = choose(s, art);
    s = choose(s, undefined);
    s = choose(s, sor);
    expect(s.stack).toHaveLength(1); // targets, chosen as it is cast (601.2c)
    s = resolveAll(s);
    expect(s.players[0]!.hand).toEqual(expect.arrayContaining([art, sor]));
    expect(s.players[0]!.graveyard).toContain(ins);
    expect(s.players[0]!.exile).toContain(h);
  });

  it('Boros Charm makes your permanents indestructible', () => {
    let s = blankGame();
    const charm = give(s, 0, card('Boros Charm'), 'hand');
    giveLands(s, 0, ['R', 'W']);
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === charm && a.mode === 1)));
    expect(hasKeyword(s.objects[bear]!, 'indestructible')).toBe(true);
  });

  it("Battlemage's Bracers copies the equipped creature's ability for {1}, with a new target", () => {
    let s = blankGame();
    const pinger: CardDef = { ...creature('Pinger', 1, 1), activated: [{ tap: true, target: 'any', effects: [{ k: 'damage', n: 1 }] }] };
    const p = give(s, 0, pinger, 'battlefield');
    const b = give(s, 0, card("Battlemage's Bracers"), 'battlefield');
    s.objects[b]!.attachedTo = p;
    giveLands(s, 0, ['R']);
    s = cast(s, give(s, 0, spell('Nil', 'instant', { generic: 0 }, { effects: [{ k: 'gain', n: 1 }] }), 'hand'));
    // Haste from the Bracers lets it tap at once.
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === p && a.target?.t === 'player' && a.target.id === 1));
    const [l1, l2] = [s.players[1]!.life, s.players[2]!.life];
    for (let n = 0; !s.upToAsks.length && n < 8; n++) s = act(s, { type: 'PassPriority' });
    s = act(s, { type: 'UpToChoice', x: 1 });
    s = resolveAll(act(s, find(s, (a) => a.type === 'ChooseTarget' && a.target.t === 'player' && a.target.id === 2)));
    expect([s.players[1]!.life, s.players[2]!.life]).toEqual([l1 - 1, l2 - 1]);
  });

  it('Thousand-Year Elixir: new creatures can use {T} abilities but not attack', () => {
    let s = blankGame();
    const pinger: CardDef = { ...creature('Pinger', 1, 1), activated: [{ tap: true, target: 'any', effects: [{ k: 'damage', n: 1 }] }] };
    const p = give(s, 0, pinger, 'battlefield', { ready: false });
    s.objects[p]!.summoningSick = true;
    const can = (g: GameState) => legalActions(g).some((a) => a.type === 'Activate' && a.id === p);
    expect(can(s)).toBe(false);
    const elixir = give(s, 0, card('Thousand-Year Elixir'), 'battlefield');
    giveLands(s, 0, ['R']);
    expect(can(s)).toBe(true);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === p && a.target?.t === 'player')));
    expect(can(s)).toBe(false);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === elixir && a.target?.t === 'object' && a.target.id === p)));
    expect(can(s)).toBe(true);
    s = act(s, { type: 'PassMain' });
    expect(legalActions(s).some((a) => a.type === 'Attack')).toBe(false);
  });

  it('Darksteel Mutation makes an indestructible 0/1 Insect artifact creature until it leaves', () => {
    let s = blankGame();
    const foe = give(s, 1, { ...creature('Angel', 5, 5, { keywords: ['flying'] }), typeLine: 'Creature — Angel' }, 'battlefield');
    const mut = give(s, 0, card('Darksteel Mutation'), 'hand');
    giveLands(s, 0, ['W', 'W']);
    s = cast(s, mut, { t: 'object', id: foe });
    const o = s.objects[foe]!;
    expect(stats(s, foe)).toEqual([0, 1]);
    expect([hasKeyword(o, 'flying'), hasKeyword(o, 'indestructible'), isArtifact(o.def)]).toEqual([false, true, true]);
    expect(o.def.typeLine).toContain('Insect');
    s = cast(s, give(s, 0, spell('Boom', 'instant', { generic: 0 }, { target: 'enchantment', effects: [{ k: 'destroy' }] }), 'hand'), { t: 'object', id: mut });
    expect(stats(s, foe)).toEqual([5, 5]);
    expect(s.objects[foe]!.def.name).toBe('Angel');
    expect(isArtifact(s.objects[foe]!.def)).toBe(false);
  });
});

describe('Lorehold Legacies: costs', () => {
  it('an artifact given up for a cost cannot also be sacrificed for the mana', () => {
    const treasure: CardDef = { id: 'token:Treasure', name: 'Treasure', type: 'artifact', typeLine: 'Token Artifact — Treasure', cost: { generic: 0 }, power: 0, toughness: 0, mana: { colors: [], any: true, amount: 1, sacrifice: true } };
    let s = blankGame();
    const pia = give(s, 0, card('Pia Nalaar'), 'battlefield');
    give(s, 0, treasure, 'battlefield', { token: true });
    const sacs = (g: GameState) => legalActions(g).filter((a) => a.type === 'Activate' && a.id === pia && a.sac !== undefined);
    expect(sacs(s)).toHaveLength(0);
    // With a second one it works, and the two alike are offered once.
    give(s, 0, treasure, 'battlefield', { token: true });
    expect(sacs(s)).toHaveLength(1);
    s = act(s, sacs(s)[0]!);
    expect(names(s, 0, 'battlefield')).toEqual(['Pia Nalaar']);
  });
});

describe('Strixhaven: hybrid activation costs', () => {
  it('Boros Locket needs four red or white mana', () => {
    let s = blankGame();
    const locket = give(s, 0, card('Boros Locket'), 'battlefield');
    giveLands(s, 0, ['R', 'W', 'W', 'G']);
    const can = (g: GameState) => legalActions(g).some((a) => a.type === 'Activate' && a.id === locket);
    expect(can(s)).toBe(false);
    giveLands(s, 0, ['R']);
    const hand = s.players[0]!.hand.length;
    expect(can(s)).toBe(true);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Activate' && a.id === locket)));
    expect(s.players[0]!.hand).toHaveLength(hand + 2);
    expect(manaAvailable(s, 0).total).toBe(1);
  });
});

describe('Strixhaven: magecraft', () => {
  it('Archmage Emeritus draws for a copy too', () => {
    expect(card('Archmage Emeritus').triggers).toMatchObject([{ on: 'cast', magecraft: true }]);
  });

  it('triggers when you cast and when you copy an instant or sorcery spell', () => {
    let s = blankGame();
    const mage: CardDef = { ...creature('Mage', 1, 1), triggers: [{ on: 'cast', filter: { typeAny: ['instant', 'sorcery'] }, magecraft: true, effects: [{ k: 'countersSelf', n: 1 }] }] };
    const mine = give(s, 0, mage, 'battlefield');
    const theirs = give(s, 1, mage, 'battlefield');
    give(s, 2, creature('Target', 2, 2), 'battlefield');
    // What the opponent's copy would rather destroy.
    give(s, 0, creature('Big', 9, 9), 'battlefield');
    giveLands(s, 0, ['W', 'W', 'W', 'W']);
    const tech = give(s, 0, card('Excavation Technique'), 'hand');
    s = act(s, find(s, (a) => a.type === 'Cast' && a.id === tech && a.target?.t === 'object' && s.objects[a.target.id]!.def.name === 'Target'));
    // Magecraft and demonstrate trigger together: their order is asked first.
    if (s.upToAsks[0]?.goal === 'triggerOrder') s = act(s, { type: 'UpToChoice', x: 0 });
    for (let n = 0; !s.upToAsks.length && n < 12; n++) s = act(s, { type: 'PassPriority' });
    s = act(s, { type: 'UpToChoice', x: 1 });
    // The opponent in seat 1 copies it too: their magecraft triggers for the copy only.
    if (s.upToAsks[0]?.goal !== 'demonstrateTo') throw new Error('no opponent asked');
    s = act(s, { type: 'UpToChoice', x: 0 });
    s = resolveAll(s);
    const counters = (id: number) => s.objects[id]!.counters;
    expect(counters(mine)).toBe(2);
    expect(counters(theirs)).toBe(1);
  });
});

describe('copies of copies', () => {
  it('a copy of a Cursed Mirror that is an Angel is an Angel, so two Mirrors cannot copy each other forever', () => {
    let s = blankGame();
    const angel = give(s, 0, { ...creature('Angel', 5, 5), id: 'angel' }, 'battlefield');
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R', 'R']);
    const mirrors = [give(s, 0, card('Cursed Mirror'), 'hand'), give(s, 0, card('Cursed Mirror'), 'hand')];
    const play = (g: GameState, id: number, copy: number) => {
      g = act(g, find(g, (a) => a.type === 'Cast' && a.id === id));
      for (let n = 0; !g.upToAsks.length && n < 12; n++) g = act(g, { type: 'PassPriority' });
      return choose(g, copy);
    };
    s = play(s, mirrors[0]!, angel);
    s = play(s, mirrors[1]!, mirrors[0]!);
    expect(s.objects[mirrors[1]!]!.def.name).toBe('Angel');
    expect(s.upToAsks).toHaveLength(0);
    expect(s.stack).toHaveLength(0);
    s = endTurn(s);
    expect(mirrors.map((id) => s.objects[id]!.def.name)).toEqual(['Cursed Mirror', 'Cursed Mirror']);
  });
});
