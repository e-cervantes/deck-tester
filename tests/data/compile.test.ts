import { describe, expect, it } from 'vitest';
import { compileCard, parseManaCost, type RawCard } from '../../src/data/compile';

const raw = (r: Partial<RawCard> & { name: string; type: string }): RawCard => ({ types: [], ...r });

describe('parseManaCost', () => {
  it('reads generic, coloured, hybrid and X symbols', () => {
    expect(parseManaCost('{2}{W}{W}').cost).toEqual({ generic: 2, W: 2 });
    expect(parseManaCost('{W/U}').cost).toEqual({ generic: 0, hybrid: [['W', 'U']] });
    expect(parseManaCost('{X}{R}').hasX).toBe(true);
    expect(parseManaCost(undefined).cost).toEqual({ generic: 0 });
  });
});

describe('compileCard', () => {
  it('compiles a burn spell', () => {
    const { def, issues } = compileCard(
      raw({ name: 'Lightning Bolt', type: 'Instant', types: ['Instant'], manaCost: '{R}', text: 'Lightning Bolt deals 3 damage to any target.' }),
    );
    expect(issues).toEqual([]);
    expect(def.spell).toEqual({ target: 'any', effects: [{ k: 'damage', n: 3 }] });
  });

  it('compiles keyword creatures and ignores reminder text', () => {
    const { def, issues } = compileCard(
      raw({
        name: 'Serra Angel',
        type: 'Creature — Angel',
        types: ['Creature'],
        manaCost: '{3}{W}{W}',
        power: '4',
        toughness: '4',
        text: 'Flying, vigilance',
        keywords: ['Flying', 'Vigilance'],
      }),
    );
    expect(issues).toEqual([]);
    expect(def.keywords).toEqual(['flying', 'vigilance']);
    expect([def.power, def.toughness]).toEqual([4, 4]);
  });

  it('compiles triggers, using the card name and "this creature" wording', () => {
    const a = compileCard(
      raw({ name: 'Elvish Visionary', type: 'Creature — Elf', types: ['Creature'], manaCost: '{1}{G}', power: '1', toughness: '1', text: 'When Elvish Visionary enters, draw a card.' }),
    );
    const b = compileCard(
      raw({ name: 'Elvish Visionary', type: 'Creature — Elf', types: ['Creature'], manaCost: '{1}{G}', power: '1', toughness: '1', text: 'When this creature enters, draw a card.' }),
    );
    expect(a.issues).toEqual([]);
    expect(a.def.triggers).toEqual(b.def.triggers);
    expect(a.def.triggers?.[0]).toEqual({ on: 'etb', effects: [{ k: 'draw', n: 1 }] });
  });

  it('compiles mana abilities, tapped lands and basic land types', () => {
    const elf = compileCard(raw({ name: 'Llanowar Elves', type: 'Creature — Elf', types: ['Creature'], manaCost: '{G}', power: '1', toughness: '1', text: '{T}: Add {G}.' }));
    expect(elf.def.mana).toEqual({ colors: ['G'], amount: 1 });
    const gate = compileCard(raw({ name: 'Azorius Guildgate', type: 'Land — Gate', types: ['Land'], text: 'Azorius Guildgate enters tapped.\n{T}: Add {W} or {U}.' }));
    expect(gate.issues).toEqual([]);
    expect(gate.def.entersTapped).toBe(true);
    expect(gate.def.mana?.colors).toEqual(['W', 'U']);
    const forest = compileCard(raw({ name: 'Forest', type: 'Basic Land — Forest', types: ['Land'], supertypes: ['Basic'], subtypes: ['Forest'], text: '({T}: Add {G}.)' }));
    expect(forest.def.mana?.colors).toEqual(['G']);
    expect(forest.def.basic).toBe(true);
  });

  it('compiles tokens, treasure, ramp and sacrifice fetch abilities', () => {
    const tok = compileCard(raw({ name: 'Raise the Alarm', type: 'Instant', types: ['Instant'], manaCost: '{1}{W}', text: 'Create two 1/1 white Soldier creature tokens.' }));
    expect(tok.def.spell?.effects).toEqual([{ k: 'token', n: 2, power: 1, toughness: 1, name: 'Soldier', colors: ['W'] }]);
    const lord = compileCard(raw({ name: 'Lord of the Accursed', type: 'Creature — Zombie', types: ['Creature'], manaCost: '{2}{B}', power: '2', toughness: '3', text: 'Other Zombies you control get +1/+1.' }));
    expect(lord.def.anthem?.filter).toEqual({ subtype: 'Zombie' });
    const thopter = compileCard(raw({ name: 'Thopter Call', type: 'Sorcery', types: ['Sorcery'], manaCost: '{2}', text: 'Create a 1/1 colorless Thopter artifact creature token with flying.' }));
    expect(thopter.def.spell?.effects).toEqual([{ k: 'token', n: 1, power: 1, toughness: 1, name: 'Thopter', colors: [], artifact: true, keywords: ['flying'] }]);
    const tre = compileCard(raw({ name: 'Pirate', type: 'Instant', types: ['Instant'], manaCost: '{1}', text: 'Create a Treasure token.' }));
    expect(tre.def.spell?.effects).toEqual([{ k: 'treasure', n: 1 }]);
    const wilds = compileCard(raw({ name: 'Evolving Wilds', type: 'Land', types: ['Land'], text: '{T}, Sacrifice Evolving Wilds: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.' }));
    expect(wilds.issues).toEqual([]);
    expect(wilds.def.activated?.[0]).toMatchObject({ tap: true, sacrifice: true });
    expect(wilds.def.mana).toBeUndefined();
  });

  it('flags unknown text and still returns a playable body (vanilla fallback)', () => {
    const { def, issues } = compileCard(
      raw({
        name: 'Mystery Dragon',
        type: 'Creature — Dragon',
        types: ['Creature'],
        manaCost: '{4}{R}{R}',
        power: '5',
        toughness: '5',
        text: 'Flying\nWhenever Mystery Dragon deals combat damage to a player, banana the quux.',
        keywords: ['Flying'],
      }),
    );
    expect(issues).toHaveLength(1);
    expect(def.flagged).toContain('banana');
    expect(def.keywords).toEqual(['flying']);
    expect([def.power, def.toughness]).toEqual([5, 5]);
  });

  it('flags unsupported planeswalkers, X uses and variable power instead of crashing', () => {
    expect(compileCard(raw({ name: 'Jace', type: 'Legendary Planeswalker — Jace', types: ['Planeswalker'], manaCost: '{2}{U}{U}', loyalty: '3', text: '+1: Scry 1.\n−8: You get an emblem with "Whatever."' })).def.flagged).toBeTruthy();
    expect(compileCard(raw({ name: 'Fireball', type: 'Sorcery', types: ['Sorcery'], manaCost: '{X}{R}', text: 'Fireball deals X damage divided as you choose among any number of targets.' })).def.flagged).toBeTruthy();
    expect(compileCard(raw({ name: 'Tarmogoyf', type: 'Creature', types: ['Creature'], manaCost: '{1}{G}', power: '*', toughness: '1+*', text: '' })).def.flagged).toBeTruthy();
  });
});

describe('compileCard: X, modes, auras, equipment, planeswalkers', () => {
  it('compiles an X burn spell', () => {
    const { def, issues } = compileCard(
      raw({ name: 'Blaze', type: 'Sorcery', types: ['Sorcery'], manaCost: '{X}{R}', text: 'Blaze deals X damage to any target.' }),
    );
    expect(issues).toEqual([]);
    expect(def.xCost).toBe(true);
    expect(def.spell).toEqual({ target: 'any', effects: [{ k: 'damage', n: 0, byX: 1 }] });
  });

  it('pays {X}{X} twice and flags other X symbols', () => {
    const twice = compileCard(raw({ name: 'Twice', type: 'Sorcery', types: ['Sorcery'], manaCost: '{X}{X}{U}', text: 'Draw X cards.' }));
    expect(twice.issues).not.toContain('multiple X in mana cost');
    expect(twice.def).toMatchObject({ xCost: true, xTimes: 2 });
    const { issues } = compileCard(raw({ name: 'Both', type: 'Sorcery', types: ['Sorcery'], manaCost: '{X}{Y}{U}', text: 'Draw X cards.' }));
    expect(issues).toContain('multiple X in mana cost');
  });

  it('compiles a hydra that enters with X counters', () => {
    const { def, issues } = compileCard(
      raw({
        name: 'Hydra', type: 'Creature — Hydra', types: ['Creature'], subtypes: ['Hydra'], manaCost: '{X}{G}', power: '0', toughness: '0',
        text: 'Hydra enters with X +1/+1 counters on it.',
      }),
    );
    expect(issues).toEqual([]);
    expect(def.xCost && def.xCounters).toBe(true);
  });

  it('compiles a "choose one" instant', () => {
    const { def, issues } = compileCard(
      raw({
        name: 'Charm', type: 'Instant', types: ['Instant'], manaCost: '{1}{U}',
        text: 'Choose one —\n• Draw two cards.\n• Return target creature to its owner\'s hand.',
      }),
    );
    expect(issues).toEqual([]);
    expect(def.spell?.modes).toEqual([
      { effects: [{ k: 'draw', n: 2 }] },
      { target: 'creature', effects: [{ k: 'bounce' }] },
    ]);
  });

  it('compiles Pacifism and a stat-boost Aura', () => {
    const p = compileCard(
      raw({ name: 'Pacifism', type: 'Enchantment — Aura', types: ['Enchantment'], subtypes: ['Aura'], manaCost: '{1}{W}', text: "Enchant creature\nEnchanted creature can't attack or block." }),
    );
    expect(p.issues).toEqual([]);
    expect(p.def.attach).toBe('creature');
    expect(p.def.grants).toEqual({ cantAttack: true, cantBlock: true });
    const b = compileCard(
      raw({ name: 'Boon', type: 'Enchantment — Aura', types: ['Enchantment'], subtypes: ['Aura'], manaCost: '{1}{G}', text: 'Enchant creature you control\nEnchanted creature gets +2/+2 and has flying and trample.' }),
    );
    expect(b.issues).toEqual([]);
    expect(b.def.attach).toBe('ownCreature');
    expect(b.def.grants).toEqual({ power: 2, toughness: 2, keywords: ['flying', 'trample'] });
  });

  it('compiles Equipment with an equip cost', () => {
    const { def, issues } = compileCard(
      raw({ name: 'Blade', type: 'Artifact — Equipment', types: ['Artifact'], subtypes: ['Equipment'], manaCost: '{1}', text: 'Equipped creature gets +1/+1 and has first strike.\nEquip {2}' }),
    );
    expect(issues).toEqual([]);
    expect(def.grants).toEqual({ power: 1, toughness: 1, keywords: ['firstStrike'] });
    expect(def.activated).toEqual([{ tap: false, sorcery: true, mana: { generic: 2 }, target: 'ownCreature', effects: [{ k: 'attach' }] }]);
  });

  it('compiles a planeswalker with plus, minus (U+2212) and zero abilities', () => {
    const { def, issues } = compileCard(
      raw({
        name: 'Walker', type: 'Legendary Planeswalker — Test', types: ['Planeswalker'], supertypes: ['Legendary'], manaCost: '{2}{U}', loyalty: '4',
        text: '[+1]: Draw a card.\n[−2]: Return target creature to its owner\'s hand.\n[0]: Scry 2.',
      }),
    );
    expect(issues).toEqual([]);
    expect(def.type).toBe('planeswalker');
    expect(def.loyalty).toBe(4);
    expect(def.activated?.map((a) => a.loyalty)).toEqual([1, -2, 0]);
  });

  it('still flags auras it cannot read', () => {
    const { issues } = compileCard(
      raw({ name: 'Odd', type: 'Enchantment — Aura', types: ['Enchantment'], subtypes: ['Aura'], manaCost: '{1}{B}', text: 'Enchant land\nEnchanted land has "{T}: Add {B}{B}."' }),
    );
    expect(issues.length).toBeGreaterThan(0);
  });
});
