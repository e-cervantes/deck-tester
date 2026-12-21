import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CardLibrary } from '../../src/data/library';
import { creatureStats, enumTargets, legalActions, type CardDef, type GameState } from '../../src/engine';
import { act, attack, blankGame, creature, find, give, giveLands, resolveAll } from '../helpers/scenario';

// Limit Break (FINAL FANTASY VII) cards, compiled from the shipped card data.
const lib: CardLibrary = JSON.parse(readFileSync('public/data/cards.json', 'utf8'));
const card = (name: string): CardDef => {
  const d = lib[name];
  if (!d) throw new Error(`missing ${name}`);
  expect(d.flagged).toBeUndefined();
  return d;
};

const stats = (s: GameState, id: number) => creatureStats(s, s.objects[id]!);
/** Pass priority once so static effects are recomputed. */
const settle = (s: GameState) => act(s, { type: 'PassMain' });

describe('Limit Break: Equipment', () => {
  it('Cloud grabs an Equipment as he enters, draws per equipped attacker and makes Treasure at power 7', () => {
    let s = blankGame();
    const hammer = give(s, 0, card('Colossus Hammer'), 'battlefield');
    const cloud = give(s, 0, card('Cloud, Ex-SOLDIER'), 'hand');
    giveLands(s, 0, ['R', 'G', 'W', 'W', 'W']);
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === cloud)));
    expect(s.objects[hammer]!.attachedTo).toBe(cloud);
    expect(stats(s, cloud)).toEqual([14, 14]);
    const hand = s.players[0]!.hand.length;
    s = attack(s, [cloud], 1);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]?.def.name === 'Treasure')).toHaveLength(2);
  });

  it('grants base power, lost and legendary-only keywords, shroud and landwalk', () => {
    let s = blankGame();
    const bird = give(s, 0, creature('Bird', 1, 1, { keywords: ['flying'] }), 'battlefield');
    const hammer = give(s, 0, card('Colossus Hammer'), 'battlefield');
    s.objects[hammer]!.attachedTo = bird;
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const arm = give(s, 0, card('Wrecking Ball Arm'), 'battlefield');
    s.objects[arm]!.attachedTo = bear;
    const hero = give(s, 0, creature('Hero', 2, 2, { legendary: true }), 'battlefield');
    const helm = give(s, 0, card("Champion's Helm"), 'battlefield');
    s.objects[helm]!.attachedTo = hero;
    const greaves = give(s, 0, card('Lightning Greaves'), 'battlefield');
    const elf = give(s, 0, creature('Elf', 1, 1), 'battlefield');
    s.objects[greaves]!.attachedTo = elf;
    s = settle(s);
    expect(stats(s, bird)).toEqual([11, 11]);
    expect(s.objects[bird]!.lostKw).toEqual(['flying']);
    expect(stats(s, bear)).toEqual([7, 7]);
    expect(s.objects[bear]!.grantMinBlock).toBe(3);
    expect(s.objects[hero]!.grantKw).toContain('hexproof');
    // Shroud: not even its controller can target it.
    expect(enumTargets(s, 'ownCreature', 0).some((t) => t.t === 'object' && t.id === elf)).toBe(false);
    expect(enumTargets(s, 'ownCreature', 0).some((t) => t.t === 'object' && t.id === bear)).toBe(true);
  });

  it('Puresteel Paladin makes equip free with three artifacts; Helitrooper and Professor Hojo make it cheaper', () => {
    let s = blankGame();
    const sword = give(s, 0, card('Sword of the Animist'), 'battlefield');
    const heli = give(s, 0, card('Helitrooper'), 'battlefield');
    const equips = (st: GameState) => legalActions(st).filter((a) => a.type === 'Activate' && a.id === sword);
    // Equip {2} targeting Helitrooper costs {0}; the other creature still needs {2}.
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    expect(equips(s).map((a) => (a as { target?: { id: number } }).target?.id)).toEqual([heli]);
    give(s, 0, card('Professor Hojo'), 'battlefield');
    // Hojo: the first ability that targets your creature this turn costs {2} less.
    expect(equips(s).map((a) => (a as { target?: { id: number } }).target?.id)).toContain(bear);
    const hand = s.players[0]!.hand.length;
    s = act(s, find(s, (a) => a.type === 'Activate' && a.id === sword && (a as { target?: { id: number } }).target?.id === bear));
    s = resolveAll(s);
    expect(s.objects[sword]!.attachedTo).toBe(bear);
    expect(s.players[0]!.hand.length).toBe(hand + 1);
    // Used once this turn: moving it to the bear again costs full price (no lands).
    expect(equips(s).map((a) => (a as { target?: { id: number } }).target?.id)).toEqual([heli]);
    // Puresteel Paladin with three artifacts: equip {0} anywhere.
    give(s, 0, card('Puresteel Paladin'), 'battlefield');
    give(s, 0, card('Skullclamp'), 'battlefield');
    give(s, 0, card('Explorer\'s Scope'), 'battlefield');
    expect(equips(s).length).toBeGreaterThanOrEqual(3);
  });

  it('Skullclamp draws two when the equipped creature dies; Mask of Memory loots on combat damage', () => {
    let s = blankGame();
    const elf = give(s, 0, creature('Elf', 1, 2), 'battlefield');
    const clamp = give(s, 0, card('Skullclamp'), 'battlefield');
    s.objects[clamp]!.attachedTo = elf;
    // 1/2 with +1/-1 is a 2/1; 1 damage kills it.
    s.objects[elf]!.damage = 1;
    s = resolveAll(settle(s));
    expect(s.players[0]!.graveyard).toContain(elf);
    expect(s.players[0]!.hand.length).toBe(2);

    let t = blankGame();
    const rogue = give(t, 0, creature('Rogue', 2, 2), 'battlefield');
    const mask = give(t, 0, card('Mask of Memory'), 'battlefield');
    t.objects[mask]!.attachedTo = rogue;
    give(t, 0, creature('Junk', 1, 1), 'hand');
    t = resolveAll(attack(t, [rogue], 1));
    // Drew two, then must discard one: the discard is the player's choice.
    if (t.discards.length) t = act(t, legalActions(t)[0]!);
    expect(t.players[0]!.hand.length).toBe(2);
  });

  it('Red XIII gives modified creatures vigilance and trample; Barret makes Rebels and equips them', () => {
    let s = blankGame();
    give(s, 0, card('Red XIII, Proud Warrior'), 'battlefield');
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const plain = give(s, 0, creature('Plain', 2, 2), 'battlefield');
    s.objects[bear]!.counters = 1;
    s = settle(s);
    expect(s.objects[bear]!.grantKw).toEqual(expect.arrayContaining(['vigilance', 'trample']));
    expect(s.objects[plain]!.grantKw ?? []).not.toContain('trample');

    let t = blankGame();
    give(t, 0, card('Barret, Avalanche Leader'), 'battlefield');
    const blade = give(t, 0, card("Hero's Blade"), 'hand');
    giveLands(t, 0, ['W', 'W']);
    t = resolveAll(act(t, find(t, (a) => a.type === 'Cast' && a.id === blade)));
    const rebel = t.players[0]!.battlefield.find((id) => t.objects[id]!.def.name === 'Rebel');
    expect(rebel).toBeDefined();
    t = resolveAll(act(t, { type: 'PassMain' }));
    expect(t.objects[blade]!.attachedTo).toBeDefined();
  });

  it('Summoning Materia lets the equipped creature tap for G; Conqueror\'s Flail silences opponents on your turn', () => {
    let s = blankGame();
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    const materia = give(s, 0, card('Summoning Materia'), 'battlefield');
    s.objects[materia]!.attachedTo = bear;
    s = settle(s);
    expect(s.objects[bear]!.grantMana).toBe('G');
    expect(stats(s, bear)).toEqual([4, 4]);

    let t = blankGame();
    const ogre = give(t, 0, creature('Ogre', 3, 3, { cost: { generic: 2, R: 1 } }), 'battlefield');
    const flail = give(t, 0, card("Conqueror's Flail"), 'battlefield');
    t.objects[flail]!.attachedTo = ogre;
    giveLands(t, 1, ['U', 'U']);
    give(t, 1, { id: 'Shock', name: 'Shock', type: 'instant', cost: { generic: 0, U: 1 }, power: 0, toughness: 0, spell: { effects: [{ k: 'draw', n: 1 }] } }, 'hand');
    t = settle(t);
    // Red plus the Flail itself (colourless): one colour.
    expect(stats(t, ogre)).toEqual([4, 4]);
    t.decider = 1;
    expect(legalActions(t).some((a) => a.type === 'Cast')).toBe(false);
  });
});

describe('Limit Break: lands', () => {
  const spell = (name: string, cost: CardDef['cost']): CardDef => ({ id: name, name, type: 'sorcery', cost, power: 0, toughness: 0, spell: { effects: [{ k: 'gain', n: 0 }] } });

  it('painlands deal 1 damage only when they pay for coloured mana', () => {
    let s = blankGame();
    give(s, 0, card('Battlefield Forge'), 'battlefield');
    const red = give(s, 0, spell('Red', { generic: 0, R: 1 }), 'hand');
    s = resolveAll(act(s, find(s, (a) => a.type === 'Cast' && a.id === red)));
    expect(s.players[0]!.life).toBe(39);
    let t = blankGame();
    give(t, 0, card('Brushland'), 'battlefield');
    const grey = give(t, 0, spell('Grey', { generic: 1 }), 'hand');
    t = resolveAll(act(t, find(t, (a) => a.type === 'Cast' && a.id === grey)));
    expect(t.players[0]!.life).toBe(40);
  });

  it('Exotic Orchard makes what opposing lands make; Spire of Industry needs an artifact for colour', () => {
    let s = blankGame();
    give(s, 0, card('Exotic Orchard'), 'battlefield');
    giveLands(s, 1, ['U']);
    const blue = give(s, 0, spell('Blue', { generic: 0, U: 1 }), 'hand');
    const green = give(s, 0, spell('Green', { generic: 0, G: 1 }), 'hand');
    const casts = legalActions(s).filter((a) => a.type === 'Cast').map((a) => (a as { id: number }).id);
    expect(casts).toContain(blue);
    expect(casts).not.toContain(green);

    let t = blankGame();
    give(t, 0, card('Spire of Industry'), 'battlefield');
    const white = give(t, 0, spell('White', { generic: 0, W: 1 }), 'hand');
    expect(legalActions(t).some((a) => a.type === 'Cast' && a.id === white)).toBe(false);
    give(t, 0, card('Skullclamp'), 'battlefield');
    t = resolveAll(act(t, find(t, (a) => a.type === 'Cast' && a.id === white)));
    expect(t.players[0]!.life).toBe(39);
  });

  it('reveal lands enter untapped only with a matching basic in hand', () => {
    let s = blankGame();
    const village = give(s, 0, card('Fortified Village'), 'hand');
    s = act(s, find(s, (a) => a.type === 'PlayLand' && a.id === village));
    expect(s.objects[village]!.tapped).toBe(true);
    let t = blankGame();
    const trail = give(t, 0, card('Game Trail'), 'hand');
    give(t, 0, lib['Forest'] ?? creature('Forest', 0, 0, { type: 'land', landTypes: ['Forest'] }), 'hand');
    t = act(t, find(t, (a) => a.type === 'PlayLand' && a.id === trail));
    expect(t.objects[trail]!.tapped).toBe(false);
  });
});

describe('Limit Break: spells', () => {
  it("Cloud's Limit Break is Tiered: higher tiers cost more and destroy more tapped creatures", () => {
    let s = blankGame();
    const a = give(s, 1, creature('A', 2, 2), 'battlefield');
    const b = give(s, 2, creature('B', 2, 2), 'battlefield');
    const c = give(s, 2, creature('C', 2, 2), 'battlefield');
    const untapped = give(s, 3, creature('D', 2, 2), 'battlefield');
    for (const id of [a, b, c]) s.objects[id]!.tapped = true;
    const lb = give(s, 0, card("Cloud's Limit Break"), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W', 'W']);
    const modes = legalActions(s).filter((x) => x.type === 'Cast' && x.id === lb).map((x) => (x as { mode?: number }).mode);
    expect(new Set(modes)).toEqual(new Set([0, 1, 2]));
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === lb && (x as { mode?: number }).mode === 2)));
    expect(s.players[0]!.battlefield.filter((id) => s.objects[id]!.def.basic && s.objects[id]!.tapped)).toHaveLength(6);
    for (const id of [a, b, c]) expect(s.players[s.objects[id]!.owner]!.graveyard).toContain(id);
    expect(s.players[3]!.battlefield).toContain(untapped);
  });

  it('Vandalblast destroys one opposing artifact, or all of them when overloaded', () => {
    let s = blankGame();
    const mine = give(s, 0, card('Sol Ring'), 'battlefield');
    const theirs = [give(s, 1, card('Sol Ring'), 'battlefield'), give(s, 2, card('Sol Ring'), 'battlefield')];
    const vb = give(s, 0, card('Vandalblast'), 'hand');
    giveLands(s, 0, ['R', 'R', 'R', 'R', 'R']);
    const overload = legalActions(s).find((x) => x.type === 'Cast' && x.id === vb && (x as { mode?: number }).mode === 1)!;
    s = resolveAll(act(s, overload));
    for (const id of theirs) expect(s.players[s.objects[id]!.owner]!.graveyard).toContain(id);
    expect(s.players[0]!.battlefield).toContain(mine);
  });

  it('foretold Ultimate Magic: Holy also prevents damage to you; cast from hand it only grants indestructible', () => {
    let s = blankGame();
    const holy = give(s, 0, card('Ultimate Magic: Holy'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    s = act(s, find(s, (x) => x.type === 'Foretell' && x.id === holy));
    expect(s.players[0]!.exile).toContain(holy);
    // Not castable the turn it was foretold.
    expect(legalActions(s).some((x) => x.type === 'Cast' && x.id === holy)).toBe(false);
    s.turn += 1;
    for (const id of s.players[0]!.battlefield) s.objects[id]!.tapped = false;
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === holy && x.gy === 'foretell')));
    expect(s.players[0]!.preventDamageTurn).toBe(s.turn);
    const bear = give(s, 0, creature('Bear', 2, 2), 'battlefield');
    expect(s.objects[bear]).toBeDefined();

    let h = blankGame();
    const holy2 = give(h, 0, card('Ultimate Magic: Holy'), 'hand');
    giveLands(h, 0, ['W', 'W', 'W', 'W', 'W']);
    h = resolveAll(act(h, find(h, (x) => x.type === 'Cast' && x.id === holy2 && x.gy === undefined)));
    expect(h.players[0]!.preventDamageTurn).not.toBe(h.turn);
  });

  it('Decimate needs all four targets; Dispatch exiles with three artifacts', () => {
    let s = blankGame();
    const dec = give(s, 0, card('Decimate'), 'hand');
    giveLands(s, 0, ['R', 'G', 'G', 'G']);
    expect(legalActions(s).some((x) => x.type === 'Cast' && x.id === dec)).toBe(false);
    const art = give(s, 1, card('Sol Ring'), 'battlefield');
    const ench = give(s, 1, { id: 'E', name: 'E', type: 'enchantment', cost: { generic: 1 }, power: 0, toughness: 0 }, 'battlefield');
    const bear = give(s, 2, creature('Bear', 2, 2), 'battlefield');
    giveLands(s, 3, ['G']);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === dec)));
    for (const id of [art, ench, bear]) expect(s.players[s.objects[id]!.owner]!.graveyard).toContain(id);
    // The opponent's land goes, not one of seat 0's own.
    expect(s.players[3]!.graveyard.some((id) => s.objects[id]!.def.basic)).toBe(true);

    let d = blankGame();
    const foe = give(d, 1, creature('Foe', 3, 3), 'battlefield');
    for (let i = 0; i < 3; i++) give(d, 0, card('Sol Ring'), 'battlefield');
    const disp = give(d, 0, card('Dispatch'), 'hand');
    giveLands(d, 0, ['W']);
    d = resolveAll(act(d, find(d, (x) => x.type === 'Cast' && x.id === disp && JSON.stringify(x.target) === JSON.stringify({ t: 'object', id: foe }))));
    expect(d.players[1]!.exile).toContain(foe);
  });

  it("Unfinished Business returns a creature with its gear; Nature's Lore fetches an untapped Forest", () => {
    let s = blankGame();
    const knight = give(s, 0, creature('Knight', 2, 2), 'graveyard');
    const sword = give(s, 0, card('Colossus Hammer'), 'graveyard');
    const ub = give(s, 0, card('Unfinished Business'), 'hand');
    giveLands(s, 0, ['W', 'W', 'W', 'W', 'W']);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === ub)));
    expect(s.players[0]!.battlefield).toContain(knight);
    expect(s.objects[sword]!.attachedTo).toBe(knight);

    let n = blankGame();
    n.players[0]!.library.push(give(n, 0, { ...card('Forest'), id: 'Forest' }, 'library'));
    n.players[0]!.library.pop();
    const lore = give(n, 0, card("Nature's Lore"), 'hand');
    giveLands(n, 0, ['G', 'G']);
    const before = n.players[0]!.battlefield.length;
    n = resolveAll(act(n, find(n, (x) => x.type === 'Cast' && x.id === lore)));
    expect(n.players[0]!.battlefield.length).toBe(before + 1);
  });

  it('Clever Concealment can be convoked and phases out your nonland permanents until your next turn', () => {
    let s = blankGame();
    const bears = [0, 1, 2].map((i) => give(s, 0, creature(`Bear${i}`, 2, 2, { colors: ['W'] }), 'battlefield'));
    const cc = give(s, 0, card('Clever Concealment'), 'hand');
    giveLands(s, 0, ['W']);
    s = resolveAll(act(s, find(s, (x) => x.type === 'Cast' && x.id === cc)));
    expect(s.players[0]!.graveyard).toContain(cc);
    for (const id of bears) expect(s.objects[id]!.phasedUntil).toBeDefined();
  });
});
